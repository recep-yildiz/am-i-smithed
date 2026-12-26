/**
 * Lists the add-ons that agents on this computer use.
 *
 * @typedef {object} Item
 * @property {'skill'|'agent'|'command'|'plugin'|'mcp'|'connector'|'hook'} kind
 * @property {string} name
 * @property {string} [installedFrom]  the registry entry it came from, if its installer wrote that down
 * @property {string} path  the folder or file that defines it
 * @property {import('./commands.js').PackageUse[]} packages  what it downloads and runs
 * @property {string[]} files    the files of it that were read
 * @property {string[]} gaps     why a part of it could not be checked
 * @property {string} [command]  what a hook or an MCP server runs. Never reported, it can hold secrets
 */
import path from 'node:path';
import { readConfig } from './config.js';
import { examineCommand, examineFiles } from './examine.js';
import { expandGlob, readFile, statPath, understand, walk } from './files.js';
import { accountFiles, addOnRoots, configFiles, pluginRecords } from './places.js';

const PLUGIN_CONFIGS = new Set(['.mcp.json', 'hooks.json', 'plugin.json']);
const PLUGIN_PATH = /^(.*[\\/]plugins[\\/]cache[\\/]([^\\/]+)[\\/]([^\\/]+)[\\/][^\\/]+)[\\/]/;
const PLUGIN_MANIFEST = /^(.*)[\\/]\.(?:claude|codex|cursor)-plugin[\\/]plugin\.json$/;
/** Plugins that were turned on in a claude.ai account. */
const SYNCED = /[\\/]plugins[\\/]synced[\\/]/;
/** Copies of whole marketplaces, not add-ons in use. They are still searched for traces. */
const NOT_IN_USE = /[\\/]plugins[\\/](?:marketplaces|\.trash|data)[\\/]/;

/** @returns {{ items: Item[], skillFolders: string[], skillFiles: string[] }} */
export function takeInventory({ machine, repos, extraSkillFolders = [], coverage }) {
  const records = installedPlugins(machine, coverage);
  const skillFolders = existing([...addOnRoots('skill', machine, repos), ...extraSkillFolders, ...records.map(({ folder }) => folder)], coverage);
  const skillFiles = filesIn(skillFolders, coverage);
  const used = skillFiles.filter((file) => !NOT_IN_USE.test(file));
  const folders = pluginFolders(used, records, coverage);
  const items = [
    ...plugins(used, folders, coverage),
    ...skills(used.filter((file) => !folderOf(file, folders)), coverage),
    ...['agent', 'command'].flatMap((kind) => filesIn(existing(addOnRoots(kind, machine, repos), coverage), coverage)
      .filter((file) => /\.(md|mdc|toml)$/.test(file))
      .map((file) => ({ kind, name: path.basename(file, path.extname(file)), path: file, ...examineFiles([file], coverage) }))),
    ...existing(configFiles(machine, repos), coverage).flatMap((file) => configItems(file, { machine, coverage })),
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

/** Groups files by the outermost of the given folders around them. */
function groupByFolder(files, folders) {
  const groups = new Map();
  for (const file of files) {
    const folder = folderOf(file, folders);
    if (folder) groups.set(folder, [...(groups.get(folder) ?? []), file]);
  }
  return groups;
}

function folderOf(file, folders) {
  let outermost;
  for (let dir = path.dirname(file); dir !== path.dirname(dir); dir = path.dirname(dir)) {
    if (folders.has(dir)) outermost = dir;
  }
  return outermost;
}

function skills(files, coverage) {
  const folders = new Set(files.filter((file) => path.basename(file) === 'SKILL.md').map((file) => path.dirname(file)));
  return [...groupByFolder(files, folders)]
    .map(([folder, own]) => ({ kind: 'skill', name: path.basename(folder), path: folder, installedFrom: clawHubOrigin(own, coverage), ...examineFiles(own, coverage) }));
}

/** ClawHub leaves a small record in each skill that it installs. */
function clawHubOrigin(files, coverage) {
  const record = files.find((file) => /[\\/]\.claw(?:d)?hub[\\/]origin\.json$/.test(file));
  const { slug, ownerHandle, installedVersion } = record ? parseObject(readFile(record, coverage)) : {};
  if (typeof slug !== 'string') return undefined;
  return `ClawHub ${ownerHandle ? `${ownerHandle}/` : ''}${slug}${installedVersion ? ` ${installedVersion}` : ''}`;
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

/** A plugin is one item. Its skills, agents, commands, servers and hooks belong to it. */
function plugins(files, folders, coverage) {
  return [...groupByFolder(files, folders)].map(([folder, own]) => {
    const parts = own.filter((file) => PLUGIN_CONFIGS.has(path.basename(file))).flatMap((file) => configItems(file, { root: folder, coverage }));
    const inside = examineFiles(own, coverage);
    return {
      kind: 'plugin', name: folders.get(folder), path: folder, files: own,
      packages: [...inside.packages, ...parts.flatMap((part) => part.packages)],
      gaps: [...new Set([...inside.gaps, ...parts.flatMap((part) => part.gaps)])],
    };
  });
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
      .map((name) => ({ kind: 'connector', name, path: file, packages: [], files: [], gaps: ['remote'] }));
  });
}

function parseObject(data) {
  try {
    return JSON.parse(data) ?? {};
  } catch {
    return {};
  }
}

/**
 * @param {string} [root]  the plugin folder, when the file belongs to a plugin
 */
function configItems(file, { machine, root, coverage }) {
  const text = readFile(file, coverage)?.toString('utf8');
  if (!text) return [];
  const entries = understand(file, coverage, () => readConfig(text, file.endsWith('.toml')), []);
  if (!entries) {
    coverage.skip(file, 'not valid');
    return [];
  }
  if (/["']?\$include["']?\s*:/.test(text)) coverage.skip(file, 'the files it includes were not read');
  const project = root ?? projectOf(file);
  const home = machine?.home ?? '~';
  const variables = {
    HOME: home, USERPROFILE: home, CLAUDE_PLUGIN_ROOT: project, CLAUDE_PROJECT_DIR: project, workspaceFolder: project, GEMINI_PROJECT_DIR: project,
  };
  const folders = [project, path.dirname(file)];
  return entries.map(({ kind, name, words }) => ({
    kind, name, path: file, command: words.filter((word) => typeof word === 'string').join(' '),
    ...examineCommand(words, { folders, variables, coverage }),
  }));
}

/** Settings lie in the project itself or in a hidden folder such as .claude inside it. */
function projectOf(file) {
  const folder = path.dirname(file);
  return path.basename(folder).startsWith('.') ? path.dirname(folder) : folder;
}
