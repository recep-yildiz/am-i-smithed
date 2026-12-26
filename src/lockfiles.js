/**
 * Reads the packages and exact versions from the files that package managers write.
 * Everything happens on this computer. "npm audit" would send the same list to a server.
 */
import path from 'node:path';
import { normalName, parsePackage } from './commands.js';
import { parseJson } from './config.js';

/** The named objects in a list. Anything else in it is damaged and says nothing. */
const entriesOf = (list) => Object.entries(list ?? {}).filter(([, entry]) => typeof entry === 'object' && entry !== null);

/** package-lock.json, versions 1 to 3. */
function npmLock(text) {
  const { packages, dependencies } = parseJson(text) ?? {};
  if (packages) {
    return entriesOf(packages)
      .filter(([place, entry]) => place.includes('node_modules/') && !entry.link)
      .map(([place, entry]) => [entry.name ?? place.slice(place.lastIndexOf('node_modules/') + 13), entry.version]);
  }
  const nested = (list) => entriesOf(list)
    .flatMap(([name, entry]) => [[name, entry.version], ...nested(entry.dependencies)]);
  return nested(dependencies);
}

/** Runs a pattern whose first two groups are a name and a version. */
const pairs = (pattern) => (text) => [...text.matchAll(pattern)].map(([, name, version]) => [name, version]);

/** An entry starts with its name at the margin, and its version is on one of the lines below. */
function yarnLock(text) {
  const found = [];
  let name;
  for (const line of text.split('\n')) {
    if (/^\S/.test(line)) name = /^"?((?:@[^/\s"]+\/)?[^@\s",]+)@/.exec(line)?.[1];
    const version = name && /^ {2}version:? "?([^"\s]+)/.exec(line)?.[1];
    if (version) found.push([name, version]);
  }
  return found;
}
const pnpmLock = pairs(/^ {2}'?\/?((?:@[^/\s]+\/)?[^@/\s'(]+)[@/](\d[^\s:'(]*)[^\n]*:\s*$/gm);
const tomlLock = pairs(/^\[\[package\]\]\nname = "([^"]+)"\nversion = "([^"]+)"/gm);
const requirements = pairs(/^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?[ \t]*(?:==[ \t]*([\w.+!-]+))?/gm);

function bunLock(text) {
  return Object.values((parseJson(text) ?? {}).packages ?? {})
    .map((entry) => /^(.+)@(\d[^@]*)$/.exec(Array.isArray(entry) ? entry[0] : '')?.slice(1)).filter(Boolean);
}

function pipfileLock(text) {
  const { default: main, develop } = parseJson(text) ?? {};
  return entriesOf({ ...develop, ...main }).map(([name, entry]) => [name, String(entry.version ?? '').replace(/^==/, '') || undefined]);
}

const PYTHON_LIST = /^[ \t]*([\w.-]+)[ \t]*=[ \t]*\[((?:\s|"[^"\n]*"|'[^'\n]*'|,|#[^\n]*)*)\]/gm;

function namedInLists(text, wanted) {
  return [...text.matchAll(PYTHON_LIST)].filter(([, key]) => wanted(key))
    .flatMap(([, , list]) => [...list.replace(/#.*$/gm, '').matchAll(/"([^"]+)"|'([^']+)'/g)].map(([, double, single]) => double ?? single));
}

/** pyproject.toml names packages in lists, and Poetry in tables of its own. */
function pyproject(text) {
  return text.split(/^(?=\[)/m).flatMap((table) => {
    const [, name = ''] = /^\[{1,2}([^\]\n]+)\]/.exec(table) ?? [];
    if (/^tool\.poetry\.(.+\.)?(dev-)?dependencies$/.test(name)) return [...table.matchAll(/^([\w.-]+)[ \t]*=/gm)].map(([, key]) => key);
    const everyList = name === 'project.optional-dependencies' || name === 'dependency-groups';
    return name === 'project' || everyList ? namedInLists(table, (key) => everyList || key === 'dependencies') : [];
  }).map((spec) => parsePackage(spec, 'pypi')).filter(Boolean).map(({ name, version }) => [name, version]);
}

/** uv installs what the comment block "# /// script" at the top of a Python file names. */
export function packagesInPythonHeader(text) {
  const [, block] = /^# \/\/\/ script[^\n]*\n((?:#[^\n]*\n)*?)# \/\/\//m.exec(text.replaceAll('\r\n', '\n')) ?? [];
  return block ? namedInLists(block.replace(/^# ?/gm, ''), (key) => key === 'dependencies').map((spec) => parsePackage(spec, 'pypi')).filter(Boolean) : [];
}

const READERS = {
  'package-lock.json': ['npm', npmLock],
  'npm-shrinkwrap.json': ['npm', npmLock],
  'yarn.lock': ['npm', yarnLock],
  'pnpm-lock.yaml': ['npm', pnpmLock],
  'bun.lock': ['npm', bunLock],
  'uv.lock': ['pypi', tomlLock],
  'poetry.lock': ['pypi', tomlLock],
  'Pipfile.lock': ['pypi', pipfileLock],
  'requirements.txt': ['pypi', requirements],
  'pyproject.toml': ['pypi', pyproject],
};

export const LOCKFILES = Object.keys(READERS);

/** @returns {import('./commands.js').PackageUse[]|null} null when the file is not a lockfile */
export function packagesInLockfile(file, text) {
  const [ecosystem, read] = READERS[path.basename(file)] ?? [];
  if (!read) return null;
  return read(text.replaceAll('\r\n', '\n')).filter(([name, version]) => typeof name === 'string' && ['string', 'undefined'].includes(typeof version)).map(([name, version]) => ({ ecosystem, name: normalName(name, ecosystem), version }));
}
