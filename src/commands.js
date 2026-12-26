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

const NPM = 'npm';
const PYPI = 'pypi';
/** What follows the name of a command: one package to run, any number of them, or a starter for "create-<name>". */
const ONE = 'one';
const MANY = 'many';
const STARTER = 'starter';
/** Runs a local file, so only the packages in its flags count. */
const FLAGS_ONLY = 'flags only';

const INSTALL = ['install', 'i', 'add'];
const COMMANDS = [
  ...['npx', 'bunx', 'pnpx', 'pnx'].map((tool) => [tool, [], ONE, NPM]),
  ...['exec', 'x'].map((verb) => ['npm', [verb], ONE, NPM]),
  ...['pnpm', 'yarn'].map((tool) => [tool, ['dlx'], ONE, NPM]),
  ['bun', ['x'], ONE, NPM],
  ...['npm', 'pnpm', 'yarn', 'bun'].flatMap((tool) => INSTALL.map((verb) => [tool, [verb], MANY, NPM])),
  ...['isntall', 'install-test', 'it'].map((verb) => ['npm', [verb], MANY, NPM]),
  ['yarn', ['global', 'add'], MANY, NPM],
  ['bun', ['a'], MANY, NPM],
  ...['npm', 'pnpm', 'yarn', 'bun'].map((tool) => [tool, ['create'], STARTER, NPM]),
  ['npm', ['init'], STARTER, NPM],
  ...['run', 'install', 'add', 'x', 'serve'].map((verb) => ['deno', [verb], MANY, NPM]),
  ['uvx', [], ONE, PYPI],
  ['uv', ['tool', 'run'], ONE, PYPI],
  ['uv', ['run'], FLAGS_ONLY, PYPI],
  ...[['tool', 'install'], ['add'], ['pip', 'install']].map((verbs) => ['uv', verbs, MANY, PYPI]),
  ['pipx', ['run'], ONE, PYPI],
  ['pipx', ['install'], MANY, PYPI],
  ...['install', 'download', 'wheel'].map((verb) => ['pip', [verb], MANY, PYPI]),
  ...['poetry', 'pdm', 'rye'].map((tool) => [tool, ['add'], MANY, PYPI]),
  ['pipenv', ['install'], MANY, PYPI],
  ['easy_install', [], MANY, PYPI],
].map(([tool, verbs, takes, ecosystem]) => ({ tool, verbs, takes, ecosystem }));

const PACKAGE_FLAGS = { npm: new Set(['--package', '-p']), pypi: new Set(['--from', '--with', '--spec']) };
const FLAGS_WITH_VALUE = new Set([
  '--registry', '--cache', '--prefix', '--python', '--index-url', '--extra-index-url', '--index', '--directory',
  '--project', '--loglevel', '--userconfig', '--workspace', '--target', '--dir', '--filter', '--requirement',
  '--node-options', '-C', '-c', '-r', '-w', '-t',
]);

/** No honest command is longer, and a hostile file must not keep the check busy. */
const MAX_WORDS = { one: 40, many: 500, starter: 40, 'flags only': 40 };
/** Words that follow "npx" or "npm install" in a sentence, although packages with these names exist. */
const SENTENCE = new Set(['a', 'an', 'and', 'are', 'as', 'at', 'by', 'can', 'for', 'from', 'in', 'is', 'it', 'of', 'on', 'or', 'the', 'then', 'to', 'was', 'will', 'with']);

const WORD = /(?:"[^"]*"|'[^']*'|[^\s"'`;&|()]+)+|[`;&|()\n]+/g;
const QUOTED = /"([^"]*)"|'([^']*)'/g;

/** Splits a command line into words. Quoted commands inside it are split as well. */
export function splitCommand(line) {
  const words = [];
  for (const [raw] of line.matchAll(WORD)) {
    const word = raw.replace(QUOTED, (_, double, single) => double ?? single);
    const isProgram = /\.(cmd|exe|ps1)$/i.test(word);
    // A comment starts a new sentence, so "bun install # Creates yarn.lock" installs nothing.
    if (/^(?:[`;&|()\n]|#|\/\/$)/.test(raw)) words.push(END);
    else if (/\s/.test(word) && !isProgram) words.push(END, ...splitCommand(word), END);
    else words.push(word);
  }
  return words;
}

/** @returns {PackageUse[]} */
export function packagesIn(words) {
  return words.flatMap((word, start) => {
    const tool = programName(word);
    return COMMANDS.filter((command) => command.tool === tool).flatMap((command) => {
      const next = afterVerbs(words, start + 1, command.verbs);
      return next < 0 ? [] : packagesAfter(words, start + 1, next, command);
    });
  });
}

/** Finds the place after "tool run" in "uv --quiet tool run", or -1. Flags may stand before each word. */
function afterVerbs(words, start, verbs) {
  let place = start;
  for (const verb of verbs) {
    while (isFlag(words[place])) place += FLAGS_WITH_VALUE.has(words[place]) ? 2 : 1;
    if (words[place] !== verb) return -1;
    place += 1;
  }
  return place;
}

const isFlag = (word) => typeof word === 'string' && word.startsWith('-');

/**
 * "C:\\Program Files\\nodejs\\npx.cmd", "/usr/bin/npx" and the start of a list in a script,
 * such as ["npx", are all npx. Notebooks write "!pip" and shells accept "np\\x".
 */
export function programName(word) {
  if (typeof word !== 'string') return undefined;
  const name = word.replace(/^[*_!%[({]+/, '');
  const plain = /^[a-z\\]+$/.test(name) ? name.replaceAll('\\', '') : name;
  return plain.replace(/^.*[\\/]/, '').replace(/\.(cmd|exe|ps1)$/i, '').replace(/^pip[\d.]+$/, 'pip');
}

/** Flags count from `first` on, because "pnpm --package=name dlx tool" puts one before the verb. */
function packagesAfter(words, first, start, { takes, ecosystem, tool }) {
  const named = [];
  const plain = [];
  for (let i = first; i < Math.min(words.length, start + MAX_WORDS[takes]) && words[i] !== END; i++) {
    const [flag, value] = words[i].split(/=(.*)/s);
    if (PACKAGE_FLAGS[ecosystem].has(flag)) named.push(value ?? words[++i]);
    else if (FLAGS_WITH_VALUE.has(flag) || (flag === '-p' && ecosystem === PYPI)) i += value === undefined ? 1 : 0;
    else if (i >= start && !isFlag(words[i])) {
      if (tool !== 'deno' || /^(npm|jsr):/.test(words[i])) plain.push(words[i]);
      if (takes !== MANY && plain.length > 0) break;
    }
  }
  if (takes === FLAGS_ONLY) plain.length = 0;
  // With --package or --from, the first plain word is a program name, not a package.
  const specs = named.length > 0 && takes !== MANY ? named : [...named, ...plain];
  return specs.map((spec) => parsePackage(spec, ecosystem))
    .filter((use) => use && !SENTENCE.has(use.name))
    .map((use) => (takes === STARTER ? { ...use, name: starterName(use.name) } : use));
}

/** "npm create vite" runs create-vite, and "npm create @scope/x" runs @scope/create-x. */
function starterName(name) {
  const [scope, rest] = name.startsWith('@') ? name.split('/') : [null, name];
  return scope ? `${scope}/create-${rest}` : `create-${rest}`;
}

const NPM_ARCHIVE = /^https?:\/\/registry\.(?:npmjs\.org|yarnpkg\.com)\/((?:@[\w.~-]+\/)?[\w.~-]+)\/-\/[^/]*?-(\d[\w.+-]*)\.tgz/;
const PYPI_ARCHIVE = /^https?:\/\/files\.pythonhosted\.org\/.*\/([\w.]+?)-(\d[^-/]*?)(?:-[^/]*\.whl|\.tar\.gz|\.zip)(?:#|$)/;
const NPM_SPEC = /^((?:@[\w.~-]+\/)?[\w][\w.~-]*)(?:@(.*))?$/;
const PYPI_SPEC = /^([A-Za-z0-9](?:[\w.-]*[A-Za-z0-9])?)(?:\[[^\]]*\])?\s*(?:(?:==|@)\s*(.*)|[<>=!~;].*)?$/;

/** @returns {PackageUse|null} for one word such as "name@1.0.0", "alias@npm:name" or "name[extra]>=2" */
export function parsePackage(spec, ecosystem) {
  if (typeof spec !== 'string') return null;
  // In a sentence, a comma or a full stop may follow the name.
  const word = spec.replaceAll('\\', '').replace(/[.,;:!?*)}"']+$/, '').replace(/^([^[]*)\]+$/, '$1');
  const match = ecosystem === NPM
    ? NPM_ARCHIVE.exec(word) ?? NPM_SPEC.exec(word.replace(/^(?:.+@)?npm:\/?/, '').replace(/\d?[<>].*$/, ''))
    : PYPI_ARCHIVE.exec(word) ?? PYPI_SPEC.exec(word);
  if (!match) return null;
  const version = /^\d[\w.+-]*$/.test(match[2] ?? '') ? match[2] : undefined;
  return { ecosystem, name: normalName(match[1], ecosystem), version };
}

/** PyPI treats "-", "_" and "." as the same character, and both registries ignore case here. */
export function normalName(name, ecosystem) {
  return ecosystem === 'pypi' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name.toLowerCase();
}
