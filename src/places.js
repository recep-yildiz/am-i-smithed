/**
 * Knows where agents, shells and Windows keep their files.
 *
 * @typedef {object} Machine
 * @property {'windows'|'macos'|'linux'} platform
 * @property {string} home
 * @property {string} [localAppData]
 * @property {string} [appData]
 * @property {string} [histFile]  custom shell history location
 * @property {string[]} packageDirs  shared folders of installed npm packages
 * @property {string[]} drives    Windows system drives reachable from here
 * @property {Record<string, string>} [moved]  folders in the home folder that were moved, and where to
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

/** Folders that agents read, inside a home folder or a project. */
const AGENT_DIRS = [
  '.agents', '.claude', '.codex', '.cursor', '.gemini', '.opencode', '.config/opencode',
  '.openclaw', '.openclaw/workspace',
];

/** Subfolders of an agent folder and the kind of add-on each one holds. */
const ADD_ON_DIRS = {
  skill: ['skills', 'skill', 'plugins'],
  agent: ['agents', 'agent'],
  command: ['commands', 'command', 'prompts'],
};

/** Settings files that can start MCP servers or hooks, for the user and in projects. */
const CONFIG_FILES = [
  '.mcp.json', '.claude.json', '.claude/settings.json', '.claude/settings.local.json',
  '.cursor/mcp.json', '.cursor/hooks.json', '.vscode/mcp.json', '.codex/config.toml', '.codex/hooks.json',
  '.gemini/settings.json', 'opencode.json', 'opencode.jsonc', '.config/opencode/opencode.json',
  '.config/opencode/opencode.jsonc', '.codeium/windsurf/mcp_config.json', '.openclaw/openclaw.json',
];

/** The same for desktop apps, which keep their settings in a folder of the system. */
const APP_CONFIG_FILES = ['Claude/claude_desktop_config.json', 'Code/User/mcp.json', 'Cursor/User/mcp.json'];
const APP_DATA_DIRS = ['Library/Application Support', '.config', 'AppData/Roaming'];

/** Records of where skills and plugins were installed from. */
const SOURCE_FILES = ['.agents/.skill-lock.json', 'skills-lock.json', '.claude/plugins/known_marketplaces.json',
  '.clawhub/lock.json', '.clawdhub/lock.json', '.openclaw/workspace/.clawhub/lock.json'];

/** Records that name the projects an agent was used in, the reader in projects.js for each, and the column in a database. */
const PROJECT_RECORDS = [
  ['Claude Code', 'claude', '.claude.json'],
  ['Codex', 'codex', '.codex/config.toml'],
  ['Gemini CLI', 'geminiProjects', '.gemini/projects.json'],
  ['Gemini CLI', 'geminiTrust', '.gemini/trustedFolders.json'],
  ['OpenCode', 'openCodeProject', '.local/share/opencode/storage/project/*.json'],
  ['OpenCode', 'openCodeSession', '.local/share/opencode/storage/session/*/*.json'],
  ['Codex', 'database', '.codex/state_*.sqlite', 'threads.cwd'],
  ['OpenCode', 'database', '.local/share/opencode/opencode*.db', 'project.worktree'],
  ['OpenCode', 'database', '.local/share/opencode/opencode*.db', 'session.directory'],
  ['OpenClaw', 'openClaw', '.openclaw/openclaw.json'],
];
const EDITORS = { Code: 'VS Code', 'Code - Insiders': 'VS Code', VSCodium: 'VSCodium', Cursor: 'Cursor', Windsurf: 'Windsurf' };

/** What Claude Code remembers about installed plugins and about the account. */
const PLUGIN_RECORDS = ['.claude/plugins/installed_plugins.json'];
const ACCOUNT_FILES = ['.claude.json'];

/** Where npm and npx keep packages outside of projects. */
const GLOBAL_PACKAGE_DIRS = [
  '.npm/_npx/*/node_modules', 'AppData/Local/npm-cache/_npx/*/node_modules', 'AppData/Roaming/npm/node_modules',
  '.nvm/versions/node/*/lib/node_modules', '.npm-global/lib/node_modules', '.bun/install/global/node_modules',
  '.config/yarn/global/node_modules', '.volta/tools/image/packages/*/lib/node_modules',
  '.local/share/fnm/node_versions/*/installation/lib/node_modules', '.local/share/mise/installs/node/*/lib/node_modules',
  '.asdf/installs/nodejs/*/lib/node_modules', '.local/share/pnpm/global/*/node_modules', 'Library/pnpm/global/*/node_modules',
  'AppData/Local/pnpm/global/*/node_modules',
];
/** Where uv and pipx keep the programs they run. */
const PYTHON_PACKAGE_DIRS = [
  '.local/share/uv/tools/*/lib/*/site-packages', 'AppData/Roaming/uv/tools/*/Lib/site-packages',
  '.cache/uv/archive-v0/*', '.cache/uv/archive-v0/*/lib/*/site-packages', 'AppData/Local/uv/cache/archive-v0/*',
  '.local/share/pipx/venvs/*/lib/*/site-packages', '.local/pipx/venvs/*/lib/*/site-packages',
];
const SYSTEM_PACKAGE_DIRS = ['/usr/local/lib/node_modules', '/opt/homebrew/lib/node_modules', '/usr/lib/node_modules'];

const HISTORY_FILES = [
  '.bash_history', '.zsh_history', '.local/share/fish/fish_history',
  '.local/share/powershell/PSReadLine/ConsoleHost_history.txt',
  'AppData/Roaming/Microsoft/Windows/PowerShell/PSReadLine/ConsoleHost_history.txt',
];

/** On WSL the Windows disk is mounted inside Linux, so Windows traces can be checked from there. */
function mountedWindowsDrives() {
  return ['/mnt/c', '/c', '/host/c'].filter((drive) => fs.existsSync(path.join(drive, 'Windows', 'System32')));
}

/**
 * Settings folders that were moved with an environment variable. The usual places are
 * still checked as well, because older files can remain there.
 */
export function movedFolders(env) {
  const claude = env.CLAUDE_CONFIG_DIR;
  const moved = {
    '.claude': claude,
    '.claude.json': claude && path.join(claude, '.claude.json'),
    '.codex': env.CODEX_HOME,
    '.gemini': env.GEMINI_CLI_HOME && path.join(env.GEMINI_CLI_HOME, '.gemini'),
    '.openclaw': env.OPENCLAW_STATE_DIR,
    '.openclaw/workspace': env.OPENCLAW_WORKSPACE_DIR,
    '.config/opencode': env.XDG_CONFIG_HOME && path.join(env.XDG_CONFIG_HOME, 'opencode'),
    '.local/share/opencode': env.XDG_DATA_HOME && path.join(env.XDG_DATA_HOME, 'opencode'),
  };
  return Object.fromEntries(Object.entries(moved).filter(([, folder]) => folder).map(([name, folder]) => [name, path.resolve(folder)]));
}

/** @returns {Machine} */
export function currentMachine() {
  const windows = process.platform === 'win32';
  return {
    platform: windows ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux',
    home: os.homedir(),
    localAppData: process.env.LOCALAPPDATA,
    appData: process.env.APPDATA,
    histFile: process.env.HISTFILE,
    packageDirs: windows ? [] : SYSTEM_PACKAGE_DIRS,
    moved: movedFolders(process.env),
    drives: windows ? [`${process.env.SystemDrive ?? 'C:'}\\`] : mountedWindowsDrives(),
  };
}

/** Linux with a mounted Windows drive needs the Windows checks as well. */
export function platformsToCheck(machine) {
  return machine.drives.length > 0 ? new Set([machine.platform, 'windows']) : new Set([machine.platform]);
}

function windowsHomes(machine) {
  if (machine.platform === 'windows') return [];
  return machine.drives.map((drive) => path.join(drive, 'Users', '*'));
}

/** Home folders worth checking, as patterns that may contain "*". */
export function homes(machine) {
  return [machine.home, ...windowsHomes(machine)];
}

/** Turns names inside a home folder into path patterns, in the usual place and where they were moved to. */
export function inHomes(machine, names) {
  const moved = Object.entries(machine.moved ?? {}).flatMap(([from, to]) => names
    .filter((name) => name === from || name.startsWith(`${from}/`))
    .map((name) => path.join(to, name.slice(from.length))));
  return [...new Set([...homes(machine).flatMap((home) => names.map((name) => path.join(home, name))), ...moved])];
}

/** Turns a path from a campaign file into absolute path patterns for this machine. */
export function resolvePath(pattern, machine) {
  if (pattern.startsWith('~/')) return inHomes(machine, [pattern.slice(2)]);
  if (pattern.startsWith('%LOCALAPPDATA%/')) {
    return inAppData(pattern.slice('%LOCALAPPDATA%/'.length), 'Local', machine.localAppData, machine);
  }
  if (pattern.startsWith('%APPDATA%/')) {
    return inAppData(pattern.slice('%APPDATA%/'.length), 'Roaming', machine.appData, machine);
  }
  if (pattern.startsWith('C:/')) return machine.drives.map((drive) => path.join(drive, pattern.slice(3)));
  throw new Error(`Unsupported path: ${pattern}`);
}

function inAppData(rest, folder, known, machine) {
  const bases = machine.platform === 'windows'
    ? [known ?? path.join(machine.home, 'AppData', folder)]
    : windowsHomes(machine).map((home) => path.join(home, 'AppData', folder));
  return bases.map((base) => path.join(base, rest));
}

function inEveryBase(machine, projects, names) {
  return [...inHomes(machine, names), ...projects.flatMap((project) => names.map((name) => path.join(project, name)))];
}

/** Folders that hold one kind of add-on, for the user and for each project. */
export function addOnRoots(kind, machine, projects) {
  return inEveryBase(machine, projects, AGENT_DIRS.flatMap((dir) => ADD_ON_DIRS[kind].map((sub) => `${dir}/${sub}`)));
}

function inAppFolders(names) {
  return APP_DATA_DIRS.flatMap((dir) => names.map((name) => `${dir}/${name}`));
}

/** @returns {{ agent: string, reader: string, pattern: string, column?: string }[]} */
export function projectRecords(machine) {
  const editors = Object.entries(EDITORS)
    .flatMap(([folder, agent]) => inAppFolders([`${folder}/User/workspaceStorage/*/workspace.json`]).map((name) => [agent, 'editor', name]));
  return [...PROJECT_RECORDS, ...editors]
    .flatMap(([agent, reader, name, column]) => inHomes(machine, [name]).map((pattern) => ({ agent, reader, pattern, column })));
}

export function configFiles(machine, projects) {
  return [...inEveryBase(machine, projects, CONFIG_FILES), ...inHomes(machine, inAppFolders(APP_CONFIG_FILES))];
}

export function sourceFiles(machine, projects) {
  return inEveryBase(machine, projects, SOURCE_FILES);
}

export function pluginRecords(machine) {
  return inHomes(machine, PLUGIN_RECORDS);
}

export function accountFiles(machine) {
  return inHomes(machine, ACCOUNT_FILES);
}

export function packageDirs(machine, projects) {
  return [
    ...inHomes(machine, GLOBAL_PACKAGE_DIRS),
    ...projects.map((project) => path.join(project, 'node_modules')),
    ...machine.packageDirs,
  ];
}

export function pythonPackageDirs(machine) {
  return inHomes(machine, PYTHON_PACKAGE_DIRS);
}

/** Command history files of the common shells, as patterns. */
export function historyFiles(machine) {
  const files = homes(machine).flatMap((home) => HISTORY_FILES.map((file) => path.join(home, file)));
  if (machine.histFile) files.push(machine.histFile);
  return [...new Set(files)];
}
