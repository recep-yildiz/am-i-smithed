/**
 * Works out what one add-on runs, and what of it cannot be compared with anything.
 *
 * @typedef {object} Examined
 * @property {import('./commands.js').PackageUse[]} packages  what it downloads, with the file that says so
 * @property {string[]} files  the files that were read
 * @property {string[]} gaps   reasons why a part could not be checked, see "gaps" in text.js
 */
import path from 'node:path';
import { END, packagesIn, programName, splitCommand } from './commands.js';
import { parseJson } from './config.js';
import { readFile, statPath } from './files.js';
import { packagesInLockfile } from './lockfiles.js';

/** Longer files are bundles. They are still compared as exact copies. */
export const MAX_TEXT_BYTES = 1024 * 1024;

const DOCUMENT = /\.(md|mdc|toml|txt)$/i;
const SCRIPT = /\.(sh|bash|zsh|fish|ps1|psm1|bat|cmd|py|rb|js|mjs|cjs|ts|mts|cts)$/i;
const DOWNLOADERS = new Set(['curl', 'wget', 'iwr', 'irm', 'invoke-webrequest', 'invoke-restmethod']);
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
  if (!data || data.length > MAX_TEXT_BYTES || data.subarray(0, 8000).includes(0)) return null;
  return data.toString('utf8');
}

export const isDocument = (file) => DOCUMENT.test(file) && path.basename(file) !== 'requirements.txt';

/** Lists the packages that a file names: in its commands, its dependencies or its lock entries. */
export function packagesInFile(file, coverage) {
  const inDependency = /[\\/]node_modules[\\/]/.test(file);
  const name = path.basename(file);
  const isScript = SCRIPT.test(file) || !name.includes('.');
  const readable = name === 'package.json' || isDocument(file) || isScript || packagesInLockfile(file, '');
  if (!readable || (inDependency && name !== 'package.json')) return [];
  const text = readText(file, coverage);
  if (!text) return [];
  const uses = packagesInLockfile(file, text)
    ?? (name === 'package.json' ? packagesInManifest(text, inDependency) : commandsIn(text, isDocument(file)));
  return uses.map((use) => ({ ...use, file }));
}

/** Programs often pass a command as a list: spawn('npx', ['-y', 'name']). */
const LIST_SEPARATOR = /(["'])\s*,\s*\[?\s*\1/g;
const LIST_END = /(["'])\s*\]/g;

/** An instruction is advice to the agent, so a match is less certain than one in a script. */
function commandsIn(text, advice) {
  return text.split(/\r?\n/).flatMap((line) => packagesIn(splitCommand(line.replace(LIST_SEPARATOR, ' ').replace(LIST_END, '$1 '))))
    .map((use) => (advice ? { ...use, advice } : use));
}

function packagesInManifest(text, installed) {
  const { name, version, dependencies = {}, optionalDependencies = {}, scripts = {} } = parseJson(text) ?? {};
  if (installed) return typeof name === 'string' ? [{ ecosystem: 'npm', name: name.toLowerCase(), version }] : [];
  const wanted = Object.entries({ ...dependencies, ...optionalDependencies }).map(([dependency, range]) => ({
    ecosystem: 'npm', name: dependency.toLowerCase(), version: /^\d[\w.+-]*$/.test(range) ? range : undefined,
  }));
  const commands = Object.values(scripts).filter((script) => typeof script === 'string');
  return [...wanted, ...commands.flatMap((script) => packagesIn(splitCommand(script)))];
}

/** @returns {Examined} for the files that make up a skill, a plugin, an agent or a command */
export function examineFiles(files, coverage) {
  const large = files.some((file) => (statPath(file, coverage)?.size ?? 0) > MAX_TEXT_BYTES);
  return { packages: files.flatMap((file) => packagesInFile(file, coverage)), files, gaps: large ? ['large'] : [] };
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
  if (packagesIn(words).length > 0 || HARMLESS.has(name) || !name) return;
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

function expand(word, variables) {
  return word
    .replace(/^~(?=[\\/])/, () => variables.HOME)
    .replace(/\$(?:env:)?\{?(\w+)\}?|%(\w+)%/g, (whole, name, percent) => variables[name ?? percent] ?? whole);
}

function segments(words) {
  const found = [[]];
  for (const word of words) {
    if (word === END) found.push([]);
    else found[found.length - 1].push(word);
  }
  return found.filter((segment) => segment.length > 0);
}
