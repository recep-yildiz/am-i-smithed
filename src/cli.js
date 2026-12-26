import fs from 'node:fs';
import path from 'node:path';
import { readCampaigns } from './campaigns.js';
import { readPackageList } from './packages.js';
import { currentMachine } from './places.js';
import { render, stepsFor } from './render.js';
import { scan } from './scan.js';
import { LANGUAGES, TEXT, detectLanguage } from './text.js';

function parse(args) {
  const options = { folders: [], lang: detectLanguage(), color: undefined };
  const flags = { '--json': 'json', '--red-pill': 'details', '--details': 'details', '--list': 'list', '--here': 'here', '--version': 'version', '-v': 'version', '--help': 'help', '-h': 'help' };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (flags[arg]) options[flags[arg]] = true;
    else if (arg === '--no-color') options.color = false;
    else if (arg === '--lang' || arg.startsWith('--lang=')) {
      const lang = arg === '--lang' ? args[++i] : arg.slice('--lang='.length);
      if (!LANGUAGES.includes(lang)) throw new Error(TEXT[options.lang].badLang);
      options.lang = lang;
    } else if (arg === '--package-list') {
      options.packageList = args[++i];
      if (!options.packageList) throw new Error(TEXT[options.lang].noList);
    } else if (arg.startsWith('-')) throw new Error(TEXT[options.lang].unknown(arg));
    else options.folders.push(path.resolve(arg));
  }
  for (const dir of options.folders) {
    if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(TEXT[options.lang].notFolder(dir));
  }
  if (options.folders.length === 0) options.folders.push(process.cwd());
  return options;
}

/** "none" would read like a clean bill of health, so the JSON output spells it out. */
const ITEM_STATUS = { found: 'match', suspicious: 'suspicious', look: 'weak_match', none: 'no_known_record', unchecked: 'not_checked' };

function toJson(report, version) {
  return {
    version,
    verdict: report.verdict,
    packageList: report.packageList,
    items: report.items.map((item) => ({ ...item, status: ITEM_STATUS[item.status] })),
    campaigns: report.results.map(({ campaign, findings }) => ({
      id: campaign.id,
      ...(findings.length > 0 && { warning: campaign.warning, steps: stepsFor(campaign, findings) }),
      // The item is shortened, because its command can hold passwords.
      findings: findings.map(({ item, ...finding }) => ({ ...finding, item: item && { kind: item.kind, name: item.name } })),
    })),
    coverage: { ...report.coverage, projects: withoutFolders(report.coverage.projects) },
  };
}

/** An agent that reads this output has no need for the names of all projects. */
function withoutFolders(projects) {
  return projects && { byAgent: projects.byAgent, missing: projects.missing };
}

function describeCampaigns(campaigns, lang) {
  return campaigns.map(({ name, reported, summary, references }) => `${name} (${reported})\n  ${summary[lang]}\n  ${references[0]}\n`).join('');
}

function readVersion() {
  return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

/**
 * Runs the command and returns its exit code: 0 nothing or only weak traces,
 * 1 traces found, 2 the check failed.
 *
 * The standalone builds pass in their campaigns, package list and version, because they have no
 * files next to them to read.
 */
export function main(args, {
  stdout = process.stdout,
  stderr = process.stderr,
  machine = currentMachine(),
  loadCampaigns = readCampaigns,
  loadPackages = readPackageList,
  version = readVersion,
} = {}) {
  try {
    const options = parse(args);
    if (options.help) {
      stdout.write(`${TEXT[options.lang].help}\n`);
      return 0;
    }
    if (options.version) {
      stdout.write(`${version()}\n`);
      return 0;
    }
    const campaigns = loadCampaigns();
    if (options.list) {
      stdout.write(describeCampaigns(campaigns, options.lang));
      return 0;
    }
    const report = scan({ campaigns, machine, folders: options.folders, here: options.here, loadPackages: () => loadPackages(options.packageList) });
    if (options.json) {
      stdout.write(`${JSON.stringify(toJson(report, version()), null, 2)}\n`);
    } else {
      const color = options.color ?? (Boolean(stdout.isTTY) && !process.env.NO_COLOR);
      stdout.write(render(report, { ...options, color, home: machine.home }));
    }
    return report.verdict === 'found' || report.verdict === 'suspicious' ? 1 : 0;
  } catch (error) {
    stderr.write(`am-i-smithed: ${error.message}\n`);
    return 2;
  }
}
