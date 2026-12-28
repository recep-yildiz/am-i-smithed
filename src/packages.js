/**
 * The bundled list of packages that OSV records as malicious. See data/README.md.
 *
 * The first line is "# updated <date>". After that, each line is "<name> <versions>",
 * grouped under "# npm" and "# pypi". Versions are "*" for all, "?" when unclear, or a comma separated list of exact versions and
 * ranges: "1.0..2.0" stops before 2.0, "1.0..=2.0" includes it, "1.0.." never ends.
 */
import fs from 'node:fs';
import zlib from 'node:zlib';

export function parsePackageList(text) {
  const lists = { npm: new Map(), pypi: new Map() };
  let current;
  for (const line of text.split('\n')) {
    if (line.startsWith('# updated ')) lists.updated = line.slice(10);
    else if (line.startsWith('# ')) current = lists[line.slice(2)];
    else if (line) {
      const space = line.lastIndexOf(' ');
      current.set(line.slice(0, space), line.slice(space + 1));
    }
  }
  return lists;
}

const LIST_FILE = new URL('../data/malicious-packages.txt.gz', import.meta.url);

/** @param {string|URL} [file]  a newer list than the one that comes with the tool */
export function readPackageList(file = LIST_FILE) {
  const data = fs.readFileSync(file);
  try {
    const lists = parsePackageList(zlib.gunzipSync(data).toString('utf8'));
    if (lists.updated && lists.npm.size > 0 && lists.pypi.size > 0) return lists;
  } catch {
    // The message below says all there is to say.
  }
  throw new Error(`Not a package list: ${file}`);
}

/** npm replaces a removed package with an empty one, whose version says "-security". It does no harm. */
export const isPlaceholder = (version) => String(version).includes('-security');

/**
 * Compares a package with the list.
 *
 * @returns {'strong'|'medium'|'weak'|null} strong when this version is recorded. When the used
 *   version is not known: medium when every newer version is recorded too, because the newest
 *   one is what usually runs, and weak when only some versions are.
 */
export function matchPackage(lists, { ecosystem, name, version }) {
  const recorded = lists[ecosystem].get(name);
  if (!recorded || isPlaceholder(version)) return null;
  if (recorded === '*') return 'strong';
  if (recorded === '?') return 'weak';
  const parts = recorded.split(',');
  if (!version) return parts.some((part) => part.endsWith('..')) ? 'medium' : 'weak';
  return parts.some((part) => covers(part, version)) ? 'strong' : null;
}

function covers(part, version) {
  const [from, to] = part.split('..');
  if (to === undefined) return part === version;
  if (compareVersions(version, from) < 0) return false;
  if (to === '') return true;
  return to.startsWith('=')
    ? compareVersions(version, to.slice(1)) <= 0
    : compareVersions(version, to) < 0;
}

/** Compares the numeric parts, which is all the recorded ranges need. */
function compareVersions(a, b) {
  const numbers = (version) => version.split(/[-+]/)[0].split('.').map((part) => Number.parseInt(part, 10) || 0);
  const [left, right] = [numbers(a), numbers(b)];
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}
