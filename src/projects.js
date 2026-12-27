/**
 * Finds the projects on this computer from the records that agents and editors keep,
 * so that one run covers all of them and not only the current folder.
 *
 * @typedef {object} KnownProjects
 * @property {{ folder: string, agents: string[] }[]} found
 * @property {number} missing        recorded folders that are deleted or on another computer
 * @property {string[]} skillFolders  extra skill folders named in the settings of OpenClaw and Kimi Code
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseJson } from './config.js';
import { expandGlob, readFile, statPath, understand } from './files.js';
import { editorName, homes, projectRecords } from './places.js';
import { readColumn } from './sqlite.js';
import { parseToml } from './toml.js';

const WINDOWS_PATH = /^([a-z]):[\\/](.*)$/i;

const keysOf = (value) => (value && typeof value === 'object' ? Object.keys(value) : []);
const valuesOf = (value) => (value && typeof value === 'object' ? Object.values(value) : []);

/** Editors record a window by its address. Folders on other computers have no file address. */
function localPath(address) {
  try {
    return fileURLToPath(address);
  } catch {
    return null;
  }
}

/** A window shows one folder, or a workspace file that lists several. */
function editorFolders({ folder, workspace }, coverage) {
  const list = workspace ? localPath(workspace) : null;
  if (!list) return [localPath(folder)];
  return valuesOf(readRecord(list, coverage).folders)
    .map((entry) => (entry?.path ? path.resolve(path.dirname(list), entry.path) : localPath(entry?.uri)));
}

function openClawAgents({ agents }) {
  return [agents?.defaults, ...valuesOf(agents?.entries), ...valuesOf(agents?.list)];
}

/** How to get the folders out of each kind of record. The files are listed in places.js. */
const READERS = {
  claude: (record) => keysOf(record.projects),
  codex: (record) => keysOf(record.projects),
  geminiProjects: (record) => keysOf(record.projects),
  geminiTrust: (record) => keysOf(record),
  openCodeProject: ({ worktree }) => [worktree],
  openCodeSession: ({ directory }) => [directory],
  openClaw: (record) => openClawAgents(record).flatMap((agent) => [agent?.workspace, agent?.cwd]),
  editor: editorFolders,
  anyFolders,
  kimiSettings: () => [],
};

/** Settings that name more folders with skills. */
const SKILL_FOLDERS = {
  openClaw: openClawSkillFolders,
  kimiSettings: (record, machine) => valuesOf(record.extra_skill_dirs).map((folder) => localFolder(folder, machine)).filter(Boolean),
};

/** Agents name this field differently from version to version, so any of the usual names will do. */
const FOLDER_FIELDS = new Set(['root', 'path', 'cwd', 'folder', 'directory', 'worktree', 'workDir', 'projectRoot', 'workspace']);

function anyFolders(record) {
  return Object.entries(record).flatMap(([key, value]) => {
    if (value && typeof value === 'object') return [...(path.isAbsolute(key) ? [key] : []), ...anyFolders(value)];
    return FOLDER_FIELDS.has(key) ? [value] : [];
  });
}

/** @returns {KnownProjects} */
export function knownProjects(machine, coverage) {
  const places = homes(machine).flatMap((home) => expandGlob(home, coverage));
  const agentsByFolder = new Map();
  const missing = new Set();
  const skillFolders = new Set();

  for (const { agent, reader, pattern, column } of projectRecords(machine)) {
    for (const file of expandGlob(pattern, coverage)) {
      const record = reader === 'database' ? null : readRecord(file, coverage);
      const folders = record ? understand(file, coverage, () => READERS[reader](record, coverage), []) : readColumn(file, ...column.split('.'), coverage);
      for (const recorded of folders) {
        const folder = localFolder(recorded, machine);
        if (!folder || isTooWide(folder, places)) continue;
        const real = realFolder(folder, coverage);
        if (real) agentsByFolder.set(real, (agentsByFolder.get(real) ?? new Set()).add(agent || editorName(file)));
        else missing.add(folder);
      }
      if (SKILL_FOLDERS[reader]) understand(file, coverage, () => SKILL_FOLDERS[reader](record, machine), []).forEach((folder) => skillFolders.add(folder));
    }
  }
  return {
    found: [...agentsByFolder].map(([folder, agents]) => ({ folder, agents: [...agents] })),
    missing: missing.size,
    skillFolders: [...skillFolders],
  };
}

function readRecord(file, coverage) {
  const text = readFile(file, coverage)?.toString('utf8');
  if (!text) return {};
  const record = file.endsWith('.toml') ? parseToml(text) : parseJson(text);
  if (!record || typeof record !== 'object') {
    coverage.skip(file, 'not valid');
    return {};
  }
  return record;
}

/** Turns a recorded path into one that can be opened here, or null when there is none. */
function localFolder(recorded, machine) {
  if (typeof recorded !== 'string') return null;
  const folder = recorded.replace(/^~(?=$|[\\/])/, () => machine.home);
  const [, letter, rest] = WINDOWS_PATH.exec(folder) ?? [];
  if (letter && process.platform !== 'win32') {
    // Linux inside Windows sees the C: drive as a folder.
    const drive = letter.toLowerCase() === 'c' ? machine.drives[0] : undefined;
    return drive ? path.join(drive, ...rest.split(/[\\/]+/)) : folder;
  }
  return path.isAbsolute(folder) ? path.normalize(folder) : null;
}

/** An agent that was started in the home folder or at the top of a disk has no project there. */
function isTooWide(folder, places) {
  return path.parse(folder).root === folder || places.some((home) => path.relative(home, folder) === '');
}

function realFolder(folder, coverage) {
  if (!path.isAbsolute(folder) || !statPath(folder, coverage)?.isDirectory()) return null;
  try {
    return fs.realpathSync(folder);
  } catch {
    return folder;
  }
}

/** OpenClaw reads skills from the top of its workspace and from any folder in its settings. */
function openClawSkillFolders(record, machine) {
  const workspaces = openClawAgents(record).map((agent) => localFolder(agent?.workspace, machine))
    .filter(Boolean).map((folder) => path.join(folder, 'skills'));
  const extra = valuesOf(record.skills?.load?.extraDirs).map((folder) => localFolder(folder, machine));
  return [...workspaces, ...extra].filter((folder) => folder && path.isAbsolute(folder));
}
