/**
 * Rebuilds data/malicious-packages.txt.gz from the public OSV database.
 *
 *   node scripts/update-packages.js <folder with npm.zip and PyPI.zip>
 *
 * Download the two files first, as data/README.md explains. A daily job does the same,
 * see .github/workflows/package-list.yml.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { normalName } from '../src/commands.js';
import { parsePackageList, readPackageList } from '../src/packages.js';

const SOURCES = { npm: 'npm.zip', pypi: 'PyPI.zip' };
/** OSV withdraws a few records now and then. Losing more than this means that something went wrong. */
const MAX_LOSS = 0.02;
const OUTPUT = new URL('../data/malicious-packages.txt.gz', import.meta.url);
/** npm keeps the name of a removed package busy with a version like this. */
const PLACEHOLDER = /-(security|stage)\b/;
const AGENT_NAME = /(^|[-_/.@])(mcp|claude|codex|cursor|copilot|openclaw|agents?|skills?|gemini|anthropic|openai|llm)([-_/.]|$)/;

/** Every record sits on one line when the files are streamed one after another. */
function readRecords(archive) {
  const text = execFileSync('unzip', ['-p', archive, 'MAL-*'], { maxBuffer: 2 ** 30, encoding: 'utf8' });
  return text.split(/(?<=\})\n?(?=\{"id":|\{"schema_version":|\{"modified":)/).map((record) => JSON.parse(record));
}

function versionsOf(affected) {
  const parts = [...(affected.versions ?? [])];
  for (const { events = [] } of affected.ranges ?? []) {
    let from;
    for (const event of events) {
      if (event.introduced !== undefined) from = event.introduced;
      else if (from !== undefined) {
        parts.push(event.fixed ? `${from}..${event.fixed}` : `${from}..=${event.last_affected}`);
        from = undefined;
      }
    }
    if (from === '0') return ['*'];
    if (from !== undefined) parts.push(`${from}..`);
  }
  return parts;
}

function collect(records, ecosystem) {
  const found = new Map();
  for (const record of records) {
    if (record.withdrawn) continue;
    for (const affected of record.affected) {
      const name = normalName(affected.package.name, ecosystem);
      if (/\s/.test(name)) continue;
      const versions = found.get(name) ?? new Set();
      versionsOf(affected).forEach((version) => versions.add(version));
      found.set(name, versions);
    }
  }
  return found;
}

/**
 * Some records cover all versions of an honest package that was only hijacked for a
 * while. If the registry still serves real versions, the record is marked unclear.
 */
async function markUnclear(found) {
  const names = [...found].filter(([name, versions]) => versions.has('*') && AGENT_NAME.test(name)).map(([name]) => name);
  const check = async (name) => {
    const response = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`);
    if (!response.ok) return;
    const { versions = {} } = await response.json();
    if (Object.keys(versions).some((version) => !PLACEHOLDER.test(version))) found.set(name, new Set(['?']));
  };
  while (names.length > 0) await Promise.all(names.splice(0, 20).map(check));
}

/**
 * Compares the new list with the previous one, and refuses it when too many names are gone.
 *
 * @returns {string[]} one line for each registry
 */
export function compareLists(before, after) {
  return Object.keys(SOURCES).map((ecosystem) => {
    const added = [...after[ecosystem].keys()].filter((name) => !before[ecosystem].has(name)).length;
    const gone = [...before[ecosystem].keys()].filter((name) => !after[ecosystem].has(name)).length;
    if (gone > before[ecosystem].size * MAX_LOSS) throw new Error(`${ecosystem}: ${gone} packages would disappear from the list`);
    return `${ecosystem}: ${after[ecosystem].size} packages, ${added} new, ${gone} gone`;
  });
}

async function update(folder) {
  if (!folder) throw new Error('Name the folder that holds npm.zip and PyPI.zip');
  let output = `# updated ${new Date().toISOString().slice(0, 10)}\n`;
  for (const [ecosystem, file] of Object.entries(SOURCES)) {
    const found = collect(readRecords(path.join(folder, file)), ecosystem);
    if (ecosystem === 'npm') await markUnclear(found);
    const lines = [...found].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, versions]) => {
      if (versions.has('*')) return `${name} *`;
      return `${name} ${versions.size > 0 ? [...versions].sort().join(',') : '?'}`;
    });
    output += `# ${ecosystem}\n${lines.join('\n')}\n`;
  }
  compareLists(readPackageList(OUTPUT), parsePackageList(output)).forEach((line) => console.log(line));
  fs.writeFileSync(OUTPUT, zlib.gzipSync(output, { level: 9 }));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await update(process.argv[2]);
