/**
 * Finds the packages that a command downloads and runs, such as
 * "npx -y some-server@1.2.0" or "uvx --from some-package tool".
 *
 * @typedef {object} PackageUse
 * @property {'npm'|'pypi'} ecosystem
 * @property {string} name
 * @property {string} [version]  only when an exact version is given
 */

export const END = Symbol('end of command');

const NPM = { ecosystem: 'npm', packageFlags: ['--package', '-p'] };
const PYPI = { ecosystem: 'pypi', packageFlags: ['--from', '--with'] };

/** Commands that run one package, and commands that install every package named. */
const RUNNERS = [
  { words: ['npx'], ...NPM },
  { words: ['bunx'], ...NPM },
  { words: ['pnpx'], ...NPM },
  { words: ['npm', 'exec'], ...NPM },
  { words: ['pnpm', 'dlx'], ...NPM },
  { words: ['yarn', 'dlx'], ...NPM },
  { words: ['bun', 'x'], ...NPM },
  { words: ['uvx'], ...PYPI },
  { words: ['uv', 'tool', 'run'], ...PYPI },
  { words: ['pipx', 'run'], ...PYPI },
  ...['npm', 'pnpm', 'yarn', 'bun'].flatMap((tool) => ['install', 'i', 'add']
    .map((verb) => ({ words: [tool, verb], ...NPM, packageFlags: [], every: true }))),
  ...[['uv', 'tool', 'install'], ['uv', 'add'], ['uv', 'pip', 'install'], ['pipx', 'install'], ['pip', 'install'], ['pip3', 'install']]
    .map((words) => ({ words, ...PYPI, packageFlags: [], every: true })),
];

const FLAGS_WITH_VALUE = new Set([
  '--registry', '--cache', '--prefix', '--python', '--index-url', '--extra-index-url',
  '--index', '--directory', '--project', '-c', '-r', '--requirement',
]);

const WORD = /(?:"[^"]*"|'[^']*'|[^\s"'`;&|()]+)+|[`;&|()\n]+/g;
const QUOTED = /"([^"]*)"|'([^']*)'/g;

/** Splits a command line into words. Quoted commands inside it are split as well. */
export function splitCommand(line) {
  const words = [];
  for (const [raw] of line.matchAll(WORD)) {
    const word = raw.replace(QUOTED, (_, double, single) => double ?? single);
    const isProgram = /\.(cmd|exe|ps1)$/i.test(word);
    if (/^[`;&|()\n]/.test(raw)) words.push(END);
    else if (/\s/.test(word) && !isProgram) words.push(END, ...splitCommand(word), END);
    else words.push(word);
  }
  return words;
}

/** @returns {PackageUse[]} */
export function packagesIn(words) {
  return words.flatMap((_, start) => {
    const runner = RUNNERS.find((candidate) => candidate.words
      .every((word, offset) => programName(words[start + offset]) === word));
    return runner ? packagesAfter(words.slice(start + runner.words.length), runner) : [];
  });
}

/** "C:\\Program Files\\nodejs\\npx.cmd" and "/usr/bin/npx" are both npx. */
export function programName(word) {
  return typeof word === 'string' ? word.replace(/^[*_]+|^.*[\\/]/g, '').replace(/\.(cmd|exe|ps1)$/i, '') : undefined;
}

function packagesAfter(words, { ecosystem, packageFlags, every }) {
  const named = [];
  const positional = [];
  for (let i = 0; i < words.length && words[i] !== END; i++) {
    const [flag, value] = words[i].split(/=(.*)/s);
    if (packageFlags.includes(flag)) named.push(value ?? words[++i]);
    else if (FLAGS_WITH_VALUE.has(flag)) i += value === undefined ? 1 : 0;
    else if (!words[i].startsWith('-')) {
      positional.push(words[i]);
      if (!every) break;
    }
  }
  // With --package or --from, the first plain word is a program name, not a package.
  const specs = named.length > 0 ? named : positional;
  return specs.map((spec) => parsePackage(spec, ecosystem)).filter(Boolean);
}

function parsePackage(spec, ecosystem) {
  if (typeof spec !== 'string') return null;
  const pattern = ecosystem === 'npm'
    ? /^(?:npm:)?((?:@[\w.~-]+\/)?[\w][\w.~-]*)(?:@(.+))?$/
    : /^([A-Za-z0-9][\w.-]*?)(?:\[[^\]]*\])?(?:(?:==|@)(.+))?$/;
  // In a sentence, a comma or a full stop may follow the name.
  const match = pattern.exec(spec.replace(/[.,;:!?*]+$/, ''));
  if (!match) return null;
  const version = /^\d[\w.+-]*$/.test(match[2] ?? '') ? match[2] : undefined;
  return { ecosystem, name: normalName(match[1], ecosystem), version };
}

/** PyPI treats "-", "_" and "." as the same character, and both registries ignore case here. */
export function normalName(name, ecosystem) {
  return ecosystem === 'pypi' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name.toLowerCase();
}
