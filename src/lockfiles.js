/**
 * Reads the packages and exact versions from the files that package managers write.
 * Everything happens on this computer. "npm audit" would send the same list to a server.
 */
import path from 'node:path';
import { normalName } from './commands.js';
import { parseJson } from './config.js';

/** package-lock.json, versions 1 to 3. */
function npmLock(text) {
  const { packages, dependencies } = parseJson(text) ?? {};
  if (packages) {
    return Object.entries(packages)
      .filter(([place, entry]) => place.includes('node_modules/') && !entry.link)
      .map(([place, entry]) => [entry.name ?? place.slice(place.lastIndexOf('node_modules/') + 13), entry.version]);
  }
  const nested = (list) => Object.entries(list ?? {})
    .flatMap(([name, entry]) => [[name, entry.version], ...nested(entry.dependencies)]);
  return nested(dependencies);
}

/** Runs a pattern whose first two groups are a name and a version. */
const pairs = (pattern) => (text) => [...text.matchAll(pattern)].map(([, name, version]) => [name, version]);

const yarnLock = pairs(/^"?((?:@[^/\s"]+\/)?[^@\s",]+)@[^\n]*:\n(?: +(?!version)[^\n]*\n)* +version:? "?([^"\s]+)/gm);
const pnpmLock = pairs(/^ {2}'?\/?((?:@[^/\s]+\/)?[^@/\s'(]+)[@/](\d[^\s:'(]*)[^\n]*:\s*$/gm);
const tomlLock = pairs(/^\[\[package\]\]\nname = "([^"]+)"\nversion = "([^"]+)"/gm);
const requirements = pairs(/^([A-Za-z0-9][\w.-]*)(?:\[[^\]]*\])?[ \t]*(?:==[ \t]*([\w.+!-]+))?/gm);

function bunLock(text) {
  return Object.values((parseJson(text) ?? {}).packages ?? {})
    .map(([spec]) => /^(.+)@(\d[^@]*)$/.exec(spec)?.slice(1)).filter(Boolean);
}

function pipfileLock(text) {
  const { default: main, develop } = parseJson(text) ?? {};
  return Object.entries({ ...develop, ...main }).map(([name, entry]) => [name, entry.version?.replace(/^==/, '')]);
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
};

export const LOCKFILES = Object.keys(READERS);

/** @returns {import('./commands.js').PackageUse[]|null} null when the file is not a lockfile */
export function packagesInLockfile(file, text) {
  const [ecosystem, read] = READERS[path.basename(file)] ?? [];
  if (!read) return null;
  return read(text.replaceAll('\r\n', '\n')).map(([name, version]) => ({ ecosystem, name: normalName(name, ecosystem), version }));
}
