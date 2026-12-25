/**
 * Builds the programs that run without Node.js, one archive per system, into dist/.
 *
 *   node scripts/build.js                every system
 *   node scripts/build.js linux-x64      only the named ones
 *
 * Needs Bun, which packs the code and a runtime into one file and can do so for
 * every system from any machine. Also needs tar and zip.
 */
import { execFileSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const TARGETS = {
  'linux-x64': 'bun-linux-x64-baseline',
  'linux-arm64': 'bun-linux-arm64',
  'linux-x64-musl': 'bun-linux-x64-musl-baseline',
  'linux-arm64-musl': 'bun-linux-arm64-musl',
  'macos-x64': 'bun-darwin-x64',
  'macos-arm64': 'bun-darwin-arm64',
  'windows-x64': 'bun-windows-x64-baseline',
};

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DIST = path.join(ROOT, 'dist');

export function archiveName(target) {
  return `am-i-smithed-${target}.${target.startsWith('windows') ? 'zip' : 'tar.gz'}`;
}

/** Packs the program together with the license and returns the archive path. */
function pack(target, program) {
  const archive = path.join(DIST, archiveName(target));
  const files = [program, path.join(ROOT, 'LICENSE')];
  if (archive.endsWith('.zip')) {
    execFileSync('zip', ['-qj', archive, ...files]);
  } else {
    const members = files.flatMap((file) => ['-C', path.dirname(file), path.basename(file)]);
    execFileSync('tar', ['-czf', archive, ...members]);
  }
  return archive;
}

/** Writes an entry file that embeds the campaigns, since a single program has no folder to read. */
function writeEntry() {
  const names = fs.readdirSync(path.join(ROOT, 'campaigns')).sort();
  const imports = names.map((name, index) => {
    const type = name.endsWith('.json') ? 'json' : 'text';
    return `import file${index} from '../campaigns/${name}' with { type: '${type}' };`;
  });
  const entries = names.map((name, index) => `  '${name}': file${index},`);
  const entry = path.join(DIST, 'entry.js');
  fs.writeFileSync(entry, `${imports.join('\n')}
import packageList from '../data/malicious-packages.txt.gz' with { type: 'file' };
import pkg from '../package.json' with { type: 'json' };
import { withSources } from '../src/campaigns.js';
import { main } from '../src/cli.js';
import { readPackageList } from '../src/packages.js';

const files = {
${entries.join('\n')}
};
const loadCampaigns = () => Object.keys(files)
  .filter((name) => name.endsWith('.json'))
  .map((name) => withSources(files[name], (text) => files[text]));

process.exitCode = main(process.argv.slice(2), {
  loadCampaigns,
  loadPackages: () => readPackageList(packageList),
  version: () => pkg.version,
});
`);
  return entry;
}

function build(targets) {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST);
  const entry = writeEntry();
  const sums = targets.map((target) => {
    const program = path.join(DIST, target.startsWith('windows') ? 'am-i-smithed.exe' : 'am-i-smithed');
    // The program must not load settings from the folder it is started in, which may be hostile.
    execFileSync('bun', [
      'build', '--compile', '--minify', `--target=${TARGETS[target]}`,
      '--no-compile-autoload-dotenv', '--no-compile-autoload-bunfig',
      entry, '--outfile', program,
    ], { cwd: ROOT, stdio: 'inherit' });
    const archive = pack(target, program);
    fs.rmSync(program);
    const hash = crypto.createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
    return `${hash}  ${archiveName(target)}\n`;
  });
  fs.rmSync(entry);
  fs.writeFileSync(path.join(DIST, 'SHA256SUMS'), sums.join(''));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const chosen = process.argv.slice(2);
  const unknown = chosen.filter((target) => !TARGETS[target]);
  if (unknown.length > 0) throw new Error(`Unknown target: ${unknown.join(', ')}`);
  build(chosen.length > 0 ? chosen : Object.keys(TARGETS));
}
