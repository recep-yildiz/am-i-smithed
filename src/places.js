/**
 * Knows where agents, shells and Windows keep their files.
 *
 * @typedef {object} Machine
 * @property {'windows'|'macos'|'linux'} platform
 * @property {string} home
 * @property {string} [localAppData]
 * @property {string} [histFile]  custom shell history location
 * @property {string[]} drives    Windows system drives reachable from here
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const SKILL_DIRS = [
  '.agents/skills', '.claude/skills', '.claude/plugins', '.codex/skills',
  '.cursor/skills', '.gemini/skills', '.opencode/skills', '.config/opencode/skills',
];

const HISTORY_FILES = [
  '.bash_history', '.zsh_history', '.local/share/fish/fish_history',
  '.local/share/powershell/PSReadLine/ConsoleHost_history.txt',
  'AppData/Roaming/Microsoft/Windows/PowerShell/PSReadLine/ConsoleHost_history.txt',
];

/** On WSL the Windows disk is mounted inside Linux, so Windows traces can be checked from there. */
function mountedWindowsDrives() {
  return ['/mnt/c', '/c', '/host/c'].filter((drive) => fs.existsSync(path.join(drive, 'Windows', 'System32')));
}

/** @returns {Machine} */
export function currentMachine() {
  const windows = process.platform === 'win32';
  return {
    platform: windows ? 'windows' : process.platform === 'darwin' ? 'macos' : 'linux',
    home: os.homedir(),
    localAppData: process.env.LOCALAPPDATA,
    histFile: process.env.HISTFILE,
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
function homes(machine) {
  return [machine.home, ...windowsHomes(machine)];
}

/** Turns a path from a campaign file into absolute path patterns for this machine. */
export function resolvePath(pattern, machine) {
  if (pattern.startsWith('~/')) return homes(machine).map((home) => path.join(home, pattern.slice(2)));
  if (pattern.startsWith('%LOCALAPPDATA%/')) {
    const rest = pattern.slice('%LOCALAPPDATA%/'.length);
    const bases = machine.platform === 'windows'
      ? [machine.localAppData ?? path.join(machine.home, 'AppData', 'Local')]
      : windowsHomes(machine).map((home) => path.join(home, 'AppData', 'Local'));
    return bases.map((base) => path.join(base, rest));
  }
  if (pattern.startsWith('C:/')) return machine.drives.map((drive) => path.join(drive, pattern.slice(3)));
  throw new Error(`Unsupported path: ${pattern}`);
}

/** Every place where agents load skills from, for the user and for each project. */
export function skillRoots(machine, folders) {
  return [...homes(machine), ...folders].flatMap((base) => SKILL_DIRS.map((dir) => path.join(base, dir)));
}

/** Command history files of the common shells, as patterns. */
export function historyFiles(machine) {
  const files = homes(machine).flatMap((home) => HISTORY_FILES.map((file) => path.join(home, file)));
  if (machine.histFile) files.push(machine.histFile);
  return [...new Set(files)];
}
