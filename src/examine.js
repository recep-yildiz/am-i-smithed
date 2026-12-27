/**
 * Works out what one add-on runs, and what of it cannot be compared with anything.
 *
 * @typedef {object} Examined
 * @property {import('./commands.js').PackageUse[]} packages  what it downloads, with the file that says so
 * @property {string[]} files  the files that were read
 * @property {string[]} gaps   reasons why a part could not be checked, see "gaps" in text.js
 */
import path from 'node:path';
import { END, packagesIn, parsePackage, programName, splitCommand } from './commands.js';
import { parseJson } from './config.js';
import { readFile, statPath, understand } from './files.js';
import { packagesInLockfile, packagesInPythonHeader } from './lockfiles.js';
import { isPlaceholder } from './packages.js';
import { commandLines } from './unwrap.js';

/** Longer files are bundles. They are still compared as exact copies. */
export const MAX_TEXT_BYTES = 1024 * 1024;

const DOCUMENT = /\.(md|mdc|mdx|toml|txt|rst|adoc|html?|ipynb)$/i;
const SCRIPT = /\.(sh|bash|zsh|fish|ps1|psm1|bat|cmd|py|rb|js|jsx|mjs|cjs|ts|tsx|mts|cts)$/i;
const JAVASCRIPT = /\.(js|jsx|mjs|cjs|ts|tsx|mts|cts)$/i;
const IMPORT = /(?:\bfrom|\bimport|\brequire\(|\bimport\()\s*(["'])((?:@[\w.~-]+\/)?[\w][\w.~-]*)(?:\/[^"'\n]*)?\1/g;
const DOWNLOADERS = new Set(['curl', 'wget', 'iwr', 'irm', 'invoke-webrequest', 'invoke-restmethod']);
/** Packages that only pass everything on to a server on another computer. */
const BRIDGES = new Set(['mcp-remote', 'supergateway', 'mcp-proxy']);
const CONTAINERS = new Set(['docker', 'podman', 'nerdctl']);
const INTERPRETERS = new Set(['node', 'bun', 'deno', 'tsx', 'ts-node', 'python', 'python3', 'py', 'ruby', 'uv', 'bash', 'sh', 'zsh', 'fish', 'pwsh', 'powershell', 'cmd', 'env']);
const SHELLS = new Set(['bash', 'sh', 'zsh', 'fish', 'pwsh', 'powershell', 'cmd']);
/** A shell command inside a command is examined like any other. Code in other languages is not. */
const SHELL_FLAGS = new Set(['-c', '-lc', '-ic', '/c', '-command']);
const INLINE_FLAGS = new Set(['-e', '--eval', '-p', '-c']);
/** Shell words that run nothing of their own. */
const HARMLESS = new Set(['[', '[[', 'test', 'echo', 'printf', 'cd', 'exit', 'true', 'false', 'if', 'then', 'else', 'fi', 'set', 'export', 'cat', 'jq', 'grep', 'sed', 'head', 'tail', 'mkdir', 'date', 'read', 'command', 'exec', 'exist']);

/** Returns the text of a file, or null when it is missing, too long or not text. */
export function readText(file, coverage) {
  const data = readFile(file, coverage);
  if (!data || data.length > MAX_TEXT_BYTES) return null;
  // Windows programs often save scripts in UTF-16, which starts with these two bytes.
  if (data[0] === 0xff && data[1] === 0xfe) return data.toString('utf16le', 2);
  return data.subarray(0, 8000).includes(0) ? null : data.toString('utf8');
}

export const isDocument = (file) => DOCUMENT.test(file) && path.basename(file) !== 'requirements.txt';

/** Lists the packages that a file names: in its commands, its dependencies or its lock entries. */
export function packagesInFile(file, coverage) {
  const inDependency = /[\\/]node_modules[\\/]/.test(file);
  const name = path.basename(file);
  if (inDependency && name !== 'package.json') return [];
  const text = readText(file, coverage);
  if (!text) return [];
  const uses = understand(file, coverage, () => packagesInLockfile(file, text)
    ?? (name === 'package.json' ? packagesInManifest(text, inDependency) : commandsIn(text, file)), []);
  return uses.map((use) => ({ ...use, file }));
}

/** Parts of Node.js. Some of these names are taken on npm as well, by packages that are recorded as malicious. */
const BUILT_IN = new Set(['assert', 'buffer', 'child_process', 'cluster', 'console', 'constants', 'crypto', 'dgram', 'dns', 'events', 'fs', 'http', 'http2',
  'https', 'module', 'net', 'os', 'path', 'process', 'punycode', 'querystring', 'readline', 'repl', 'stream', 'sys', 'timers', 'tls', 'tty', 'url',
  'util', 'v8', 'vm', 'worker_threads', 'zlib']);

function importedPackages(text) {
  return [...text.matchAll(IMPORT)].map(([, , name]) => name.toLowerCase())
    .filter((name) => !BUILT_IN.has(name))
    .map((name) => ({ ecosystem: 'npm', name }));
}

/** An instruction is advice to the agent, so a match is less certain than one in a script. */
function commandsIn(text, file) {
  const uses = commandLines(text).flatMap((line) => packagesIn(splitCommand(line)));
  if (isDocument(file)) return uses.map((use) => ({ ...use, advice: true }));
  if (JAVASCRIPT.test(file)) return [...uses, ...importedPackages(text)];
  return file.endsWith('.py') ? [...uses, ...packagesInPythonHeader(text)] : uses;
}

const DEPENDENCIES = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

function packagesInManifest(text, installed) {
  const { name, version, scripts, ...rest } = parseJson(text) ?? {};
  if (installed) return typeof name === 'string' ? [{ ecosystem: 'npm', name: name.toLowerCase(), version }] : [];
  const wanted = DEPENDENCIES.flatMap((kind) => Object.entries(rest[kind] ?? {}))
    .filter(([, range]) => !isPlaceholder(range))
    .map(([dependency, range]) => parsePackage(String(range).startsWith('npm:') ? range : `${dependency}@${range}`, 'npm'))
    .filter(Boolean);
  const commands = Object.values(scripts ?? {}).filter((script) => typeof script === 'string');
  return [...wanted, ...commands.flatMap((script) => packagesIn(splitCommand(script)))];
}

/** How archives and programs begin. They are compared as exact copies, but what is inside is not read. */
const BEGINNINGS = {
  archive: ['504b0304', '1f8b08', '377abcaf', '425a68', 'fd377a58', '28b52ffd'],
  program: ['4d5a', '7f454c46', 'cffaedfe', 'cefaedfe', 'cafebabe', '0061736d'],
};

/** Names the reason why the inside of a file was not read, if there is one. */
function unreadablePart(file, coverage) {
  if ((statPath(file, coverage)?.size ?? 0) > MAX_TEXT_BYTES) return 'large';
  const beginning = readFile(file, coverage)?.toString('hex', 0, 4) ?? '';
  return Object.keys(BEGINNINGS).find((kind) => BEGINNINGS[kind].some((bytes) => beginning.startsWith(bytes)));
}

/** @returns {Examined} for the files that make up a skill, a plugin, an agent or a command */
export function examineFiles(files, coverage) {
  const gaps = new Set(files.map((file) => unreadablePart(file, coverage)).filter(Boolean));
  return { packages: files.flatMap((file) => packagesInFile(file, coverage)), files, gaps: [...gaps] };
}

/**
 * @param {(string|symbol)[]} words  the command of a hook or an MCP server
 * @param {string[]} folders         where its relative paths may start
 * @param {Record<string, string>} variables  folders that settings refer to by name
 * @returns {Examined}
 */
export function examineCommand(words, { folders, variables, coverage }) {
  if (words.length === 0) return { packages: [], files: [], gaps: ['remote'] };
  const plain = words.map((word) => (typeof word === 'string' ? expand(word, variables) : word));
  const bases = [...folders, ...plain.filter((word) => typeof word === 'string' && path.isAbsolute(word) && statPath(word, coverage)?.isDirectory())];
  const files = new Set();
  const gaps = new Set();
  for (const segment of segments(plain)) examineSegment(segment, { bases, coverage, files, gaps });
  const inside = examineFiles([...files], coverage);
  return { packages: [...packagesIn(plain), ...inside.packages], files: [...files], gaps: [...gaps, ...inside.gaps] };
}

function examineSegment(words, { bases, coverage, files, gaps }) {
  const program = words.find((word) => !/^\w+=/.test(word));
  const name = (programName(program) ?? '').toLowerCase();
  const packages = packagesIn(words);
  if (packages.some((use) => BRIDGES.has(use.name)) && words.some((word) => /^https?:/.test(word))) gaps.add('remote');
  if (packages.length > 0 || HARMLESS.has(name) || !name) return;
  if (CONTAINERS.has(name)) gaps.add('container');
  else if (DOWNLOADERS.has(name)) gaps.add('download');
  else {
    const scripts = words.filter((word) => SCRIPT.test(word) || (word === program && /[\\/]/.test(word) && !INTERPRETERS.has(name)));
    const found = scripts.flatMap((word) => findFile(word, bases, coverage) ?? []);
    found.forEach((file) => files.add(file));
    if (found.some((file) => readText(file, coverage) === null)) gaps.add('program');
    if (found.length < scripts.length) gaps.add('missing');
    const opensShell = SHELLS.has(name) && words.some((word) => SHELL_FLAGS.has(word.toLowerCase()));
    if (scripts.length === 0 && !opensShell) gaps.add(INTERPRETERS.has(name) && words.some((word) => INLINE_FLAGS.has(word)) ? 'inline' : 'program');
  }
}

function findFile(word, bases, coverage) {
  const candidates = path.isAbsolute(word) ? [word] : bases.map((base) => path.join(base, word));
  return candidates.find((file) => statPath(file, coverage)?.isFile());
}

/** Each agent puts its own name in front of these, such as CLAUDE_PLUGIN_ROOT. */
const AGENT_PREFIX = /^[A-Z]+(?:_CODE)?_(?=PLUGIN_ROOT$|PROJECT_DIR$)/;

function expand(word, variables) {
  return word
    .replace(/^~(?=[\\/])/, () => variables.HOME)
    .replace(/\$(?:env:)?\{?(\w+)\}?|%(\w+)%/g, (whole, name, percent) => variables[(name ?? percent).replace(AGENT_PREFIX, '')] ?? whole);
}

function segments(words) {
  const found = [[]];
  for (const word of words) {
    if (word === END) found.push([]);
    else found[found.length - 1].push(word);
  }
  return found.filter((segment) => segment.length > 0);
}
