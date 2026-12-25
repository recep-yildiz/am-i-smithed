/**
 * Lists the add-ons that agents on this computer use.
 *
 * @typedef {object} Item
 * @property {'skill'|'agent'|'command'|'plugin'|'mcp'|'hook'} kind
 * @property {string} name
 * @property {string} path  the folder or file that defines it
 * @property {import('./commands.js').PackageUse[]} packages  what it downloads and runs
 */
import path from 'node:path';
import { packagesIn, splitCommand } from './commands.js';
import { readConfig } from './config.js';
import { expandGlob, readFile, statPath, walk } from './files.js';
import { addOnRoots, configFiles } from './places.js';

const PLUGIN_CONFIGS = new Set(['.mcp.json', 'hooks.json', 'plugin.json']);
const PLUGIN_PATH = /^(.*[\\/]plugins[\\/]cache[\\/]([^\\/]+)[\\/]([^\\/]+)[\\/][^\\/]+)[\\/]/;
/** Copies of whole marketplaces, not add-ons in use. They are still searched for traces. */
const NOT_IN_USE = /[\\/]plugins[\\/](?:marketplaces|\.trash|data)[\\/]/;

/** @returns {{ items: Item[], skillFolders: string[], skillFiles: string[] }} */
export function takeInventory({ machine, repos, coverage }) {
  const skillFolders = existing(addOnRoots('skill', machine, repos), coverage);
  const skillFiles = filesIn(skillFolders, coverage);
  const used = skillFiles.filter((file) => !NOT_IN_USE.test(file));
  const items = [
    ...plugins(used, coverage),
    ...skills(used.filter((file) => !PLUGIN_PATH.test(file)), coverage),
    ...['agent', 'command'].flatMap((kind) => filesIn(existing(addOnRoots(kind, machine, repos), coverage), coverage)
      .filter((file) => /\.(md|mdc|toml)$/.test(file))
      .map((file) => ({ kind, name: path.basename(file, path.extname(file)), path: file, packages: documentPackages(file, coverage) }))),
    ...existing(configFiles(machine, repos), coverage).flatMap((file) => configItems(file, coverage)),
  ];
  return { items, skillFolders, skillFiles };
}

function existing(patterns, coverage) {
  return [...new Set(patterns)]
    .flatMap((pattern) => expandGlob(pattern, coverage))
    .filter((file) => statPath(file, coverage));
}

function filesIn(folders, coverage) {
  const files = new Set();
  for (const folder of folders) walk(folder, coverage, (file) => files.add(file));
  return [...files];
}

function skills(files, coverage) {
  return files
    .filter((file) => path.basename(file) === 'SKILL.md')
    .map((file) => ({
      kind: 'skill',
      name: path.basename(path.dirname(file)),
      path: path.dirname(file),
      packages: documentPackages(file, coverage),
    }));
}

/** A plugin is one item. Its skills, servers and hooks belong to it. */
function plugins(files, coverage) {
  const found = new Map();
  for (const file of files) {
    const [, folder, marketplace, name] = PLUGIN_PATH.exec(file) ?? [];
    if (!folder) continue;
    if (!found.has(folder)) found.set(folder, { kind: 'plugin', name: `${name}@${marketplace}`, path: folder, packages: [] });
    const { packages } = found.get(folder);
    if (path.basename(file) === 'SKILL.md') packages.push(...documentPackages(file, coverage));
    else if (PLUGIN_CONFIGS.has(path.basename(file))) packages.push(...configItems(file, coverage).flatMap((item) => item.packages));
  }
  return [...found.values()];
}

function configItems(file, coverage) {
  const text = readFile(file, coverage)?.toString('utf8');
  if (!text) return [];
  const entries = readConfig(text, file.endsWith('.toml'));
  if (!entries) {
    coverage.skip(file, 'not valid');
    return [];
  }
  return entries.map(({ kind, name, words }) => ({ kind, name, path: file, packages: packagesIn(words) }));
}

/**
 * Commands written in instructions. They are advice to the agent, so a match is
 * less certain than one in a settings file.
 */
function documentPackages(file, coverage) {
  const lines = readFile(file, coverage)?.toString('utf8').split(/\r?\n/) ?? [];
  return lines.flatMap((line) => packagesIn(splitCommand(line))).map((use) => ({ ...use, advice: true }));
}
