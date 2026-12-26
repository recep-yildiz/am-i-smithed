/**
 * Stops a release that is not ready.
 *
 *   node scripts/check-release.js <tag>
 */
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { readPackageList } from '../src/packages.js';

const DAY = 24 * 60 * 60 * 1000;
const MAX_LIST_AGE = 7;

/** @returns {string[]} what is still missing */
export function problemsOf({ tag, version, changelog, listDate, now }) {
  const problems = [];
  if (tag !== `v${version}`) problems.push(`The tag is ${tag}, but package.json says ${version}`);
  if (!new RegExp(`^## ${version.replaceAll('.', '\\.')} \\(\\d{4}-\\d{2}-\\d{2}\\)$`, 'm').test(changelog)) {
    problems.push(`CHANGELOG.md has no release date for ${version}`);
  }
  if ((now - Date.parse(listDate)) / DAY > MAX_LIST_AGE) problems.push(`The package list is from ${listDate}. Refresh it, see data/README.md`);
  return problems;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const problems = problemsOf({
    tag: process.argv[2], version: JSON.parse(read('package.json')).version, changelog: read('CHANGELOG.md'), listDate: readPackageList().updated, now: Date.now(),
  });
  problems.forEach((problem) => console.error(problem));
  process.exitCode = problems.length > 0 ? 1 : 0;
}
