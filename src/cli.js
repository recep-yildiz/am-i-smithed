import fs from 'node:fs';
import path from 'node:path';
import { loadCampaigns } from './campaigns.js';
import { currentMachine } from './places.js';
import { render } from './render.js';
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

/**
 * Runs the command and returns its exit code: 0 nothing or only weak traces,
 * 1 traces found, 2 the check failed.
 */
export function main(args, { stdout = process.stdout, stderr = process.stderr, machine = currentMachine() } = {}) {
  try {
    const options = parse(args);
    if (options.help) {
      stdout.write(`${TEXT[options.lang].help}\n`);
      return 0;
    }
    if (options.version) {
      const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
      stdout.write(`${pkg.version}\n`);
      return 0;
    }
    const campaigns = loadCampaigns();
    if (options.list) {
      for (const c of campaigns) stdout.write(`${c.name} (${c.reported})\n  ${c.summary[options.lang]}\n  ${c.references[0]}\n`);
      return 0;
    }
    const report = scan({ campaigns, machine, folders: options.folders });
    if (options.json) {
      stdout.write(`${JSON.stringify({
        verdict: report.verdict,
        campaigns: report.results.map(({ campaign, findings }) => ({ id: campaign.id, findings })),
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
