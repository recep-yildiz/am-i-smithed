/**
 * Lists the add-ons that agents on this computer use.
 *
 * @typedef {object} Item
 * @property {'skill'|'agent'|'command'|'plugin'|'mcp'|'connector'|'hook'} kind
 * @property {string} name
 * @property {string} path  the folder or file that defines it
 * @property {import('./commands.js').PackageUse[]} packages  what it downloads and runs
 * @property {boolean} [opaque]  only a name or an address is known, so nothing can be compared
 */
import path from 'node:path';
import { packagesIn, splitCommand } from './commands.js';
import { readConfig } from './config.js';
import { expandGlob, readFile, statPath, walk } from './files.js';
import { accountFiles, addOnRoots, configFiles, pluginRecords } from './places.js';

const PLUGIN_CONFIGS = new Set(['.mcp.json', 'hooks.json', 'plugin.json']);
const PLUGIN_PATH = /^(.*[\\/]plugins[\\/]cache[\\/]([^\\/]+)[\\/]([^\\/]+)[\\/][^\\/]+)[\\/]/;
const PLUGIN_MANIFEST = /^(.*)[\\/]\.(?:claude|codex|cursor)-plugin[\\/]plugin\.json$/;
/** Plugins that were turned on in a claude.ai account. */
const SYNCED = /[\\/]plugins[\\/]synced[\\/]/;
const PLUGIN_DOCUMENT = /[\\/](?:SKILL\.md|(?:agents|commands)[\\/](?:.*[\\/])?[^\\/]+\.md)$/;
/** Copies of whole marketplaces, not add-ons in use. They are still searched for traces. */
const NOT_IN_USE = /[\\/]plugins[\\/](?:marketplaces|\.trash|data)[\\/]/;

/** @returns {{ items: Item[], skillFolders: string[], skillFiles: string[] }} */
export function takeInventory({ machine, repos, coverage }) {
  const records = installedPlugins(machine, coverage);
  const skillFolders = existing([...addOnRoots('skill', machine, repos), ...records.map(({ folder }) => folder)], coverage);
  const skillFiles = filesIn(skillFolders, coverage);
  const used = skillFiles.filter((file) => !NOT_IN_USE.test(file));
  const folders = pluginFolders(used, records, coverage);
  const items = [
    ...plugins(used, folders, coverage),
    ...skills(used.filter((file) => !pluginOf(file, folders)), coverage),
    ...['agent', 'command'].flatMap((kind) => filesIn(existing(addOnRoots(kind, machine, repos), coverage), coverage)
      .filter((file) => /\.(md|mdc|toml)$/.test(file))
      .map((file) => ({ kind, name: path.basename(file, path.extname(file)), path: file, packages: documentPackages(file, coverage) }))),
    ...existing(configFiles(machine, repos), coverage).flatMap((file) => configItems(file, coverage)),
    ...connectors(machine, coverage),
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

/**
 * Finds the folders that hold a plugin and the name of each one. A plugin is known by
 * its install record, by its place in the plugin cache or by its manifest.
 */
function pluginFolders(files, records, coverage) {
  const folders = new Map(records.map(({ id, folder }) => [folder, id]));
  for (const file of files) {
    const [, cached, marketplace, plugin] = PLUGIN_PATH.exec(file) ?? [];
    if (cached) folders.set(cached, `${plugin}@${marketplace}`);
    const [, folder] = PLUGIN_MANIFEST.exec(file) ?? [];
    if (folder && !cached && !folders.has(folder)) folders.set(folder, manifestName(file, folder, coverage));
  }
  return folders;
}

function manifestName(file, folder, coverage) {
  const name = parseObject(readFile(file, coverage)).name ?? path.basename(folder);
  return SYNCED.test(file) ? `${name}@synced` : String(name);
}

/** The outermost plugin folder around a file, if there is one. */
function pluginOf(file, folders) {
  let owner;
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (folders.has(dir)) owner = dir;
  }
  return owner;
}

/** A plugin is one item. Its skills, agents, commands, servers and hooks belong to it. */
function plugins(files, folders, coverage) {
  const found = new Map();
  for (const file of files) {
    const folder = pluginOf(file, folders);
    if (!folder) continue;
    if (!found.has(folder)) found.set(folder, { kind: 'plugin', name: folders.get(folder), path: folder, packages: [] });
    const { packages } = found.get(folder);
    if (PLUGIN_DOCUMENT.test(file)) packages.push(...documentPackages(file, coverage));
    else if (PLUGIN_CONFIGS.has(path.basename(file))) packages.push(...configItems(file, coverage).flatMap((item) => item.packages));
  }
  return [...found.values()];
}

/** Claude Code records where it installed each plugin, which may be outside of its own folder. */
function installedPlugins(machine, coverage) {
  return existing(pluginRecords(machine), coverage).flatMap((file) => Object.entries(parseObject(readFile(file, coverage)).plugins ?? {})
    .flatMap(([id, installs]) => (Array.isArray(installs) ? installs : [])
      .filter((install) => typeof install?.installPath === 'string')
      .map((install) => ({ id, folder: path.normalize(install.installPath) }))));
}

/**
 * Connectors from a claude.ai account run on other computers. Claude Code only keeps
 * the names of those it has used, so they can be listed but not checked.
 */
function connectors(machine, coverage) {
  return existing(accountFiles(machine), coverage).flatMap((file) => {
    const names = parseObject(readFile(file, coverage)).claudeAiMcpEverConnected;
    return (Array.isArray(names) ? names : [])
      .filter((name) => typeof name === 'string')
      .map((name) => ({ kind: 'connector', name, path: file, packages: [], opaque: true }));
  });
}

function parseObject(data) {
  try {
    return JSON.parse(data) ?? {};
  } catch {
    return {};
  }
}

function configItems(file, coverage) {
  const text = readFile(file, coverage)?.toString('utf8');
  if (!text) return [];
  const entries = readConfig(text, file.endsWith('.toml'));
  if (!entries) {
    coverage.skip(file, 'not valid');
    return [];
  }
  return entries.map(({ kind, name, words }) => ({ kind, name, path: file, packages: packagesIn(words), opaque: words.length === 0 }));
}

/**
 * Commands written in instructions. They are advice to the agent, so a match is
 * less certain than one in a settings file.
 */
function documentPackages(file, coverage) {
  const lines = readFile(file, coverage)?.toString('utf8').split(/\r?\n/) ?? [];
  return lines.flatMap((line) => packagesIn(splitCommand(line))).map((use) => ({ ...use, advice: true }));
}
