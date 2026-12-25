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
  const flags = { '--json': 'json', '--red-pill': 'showLimits', '--list': 'list', '--version': 'version', '-v': 'version', '--help': 'help', '-h': 'help' };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (flags[arg]) options[flags[arg]] = true;
    else if (arg === '--no-color') options.color = false;
    else if (arg === '--lang' || arg.startsWith('--lang=')) {
      const lang = arg === '--lang' ? args[++i] : arg.slice('--lang='.length);
      if (!LANGUAGES.includes(lang)) throw new Error(TEXT[options.lang].badLang);
      options.lang = lang;
    } else if (arg.startsWith('-')) throw new Error(TEXT[options.lang].unknown(arg));
    else options.folders.push(path.resolve(arg));
  }
  for (const dir of options.folders) {
    if (!fs.statSync(dir, { throwIfNoEntry: false })?.isDirectory()) throw new Error(TEXT[options.lang].notFolder(dir));
  }
  if (options.folders.length === 0) options.folders.push(process.cwd());
  return options;
}

function readVersion() {
  return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
}

/**
 * Runs the command and returns its exit code: 0 nothing or only weak traces,
 * 1 traces found, 2 the check failed.
 *
 * The standalone builds pass in their campaigns and version, because they have no
 * files next to them to read.
 */
/** "none" would read like a clean bill of health, so the JSON output spells it out. */
const ITEM_STATUS = { found: 'match', suspicious: 'suspicious', look: 'weak_match', none: 'no_known_record', unchecked: 'not_checked' };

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
      for (const c of campaigns) stdout.write(`${c.name} (${c.reported})\n  ${c.summary[options.lang]}\n  ${c.references[0]}\n`);
      return 0;
    }
    const report = scan({ campaigns, machine, folders: options.folders, loadPackages });
    if (options.json) {
      stdout.write(`${JSON.stringify({
        verdict: report.verdict,
        items: report.items.map((item) => ({ ...item, status: ITEM_STATUS[item.status] })),
        campaigns: report.results.map(({ campaign, findings }) => ({
          id: campaign.id,
          warning: findings.length > 0 ? campaign.warning : undefined,
          steps: findings.length > 0 ? stepsFor(campaign, findings) : undefined,
          findings: findings.map(({ item, ...finding }) => ({ ...finding, item: item && { kind: item.kind, name: item.name } })),
        })),
        coverage: report.coverage,
      }, null, 2)}\n`);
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
