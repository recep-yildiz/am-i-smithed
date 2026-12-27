/** Puts dropped files where the scanner looks for them, and runs it. */
import { Disk, path, useDisk } from './node.js';
import { readConfig } from '../src/config.js';
import { scan } from '../src/scan.js';

/**
 * @typedef {object} Dropped  one skill, plugin, project, settings file or pasted text
 * @property {string} name
 * @property {{ name: string, data: Uint8Array }[]} files  names relative to it, such as "scripts/run.sh"
 */

const MACHINE = { platform: 'linux', home: '/home', drives: [], packageDirs: [] };
/** The file that makes the folder around it a skill or a plugin. */
const DESCRIPTION = /^(.*\/)?(?:SKILL\.md|\.[\w-]+-plugin\/plugin\.json|\w+\.plugin\.json)$/;
const EXTENSION = /^\w+-extension\.json$/;
const SETTINGS = { json: 'mcp.json', jsonc: 'mcp.json', toml: 'config.toml', yaml: 'config.yaml', yml: 'config.yaml' };

/** A single file with MCP servers or hooks in it is a settings file, whatever its name is. */
function settingsName({ name, data }) {
  const type = path.extname(name).slice(1).toLowerCase();
  if (!SETTINGS[type]) return null;
  if (type.startsWith('y')) return SETTINGS[type];
  try {
    return readConfig(data.toString('utf8'), type === 'toml')?.length > 0 ? SETTINGS[type] : null;
  } catch {
    return null;
  }
}

/** Two files in an archive can have the same name, to show one and hide the other. Both are kept. */
function freeName(disk, wanted) {
  const free = path.join(freeFolder(disk, path.dirname(wanted)), path.basename(wanted));
  let name = free;
  for (let copy = 2; disk.has(name); copy++) name = `${free} (${copy})`;
  return name;
}

/** The same for a file whose name is also the name of a folder. */
function freeFolder(disk, folder) {
  if (folder === '/') return folder;
  const name = path.join(freeFolder(disk, path.dirname(folder)), path.basename(folder));
  return disk.files.has(name) ? `${name} (folder)` : name;
}

/** Puts one dropped thing on the disk and returns the folders that the scanner treats as projects. */
function place({ name, files }, base, disk) {
  const settings = files.length === 1 && settingsName(files[0]);
  if (settings) {
    disk.add(`${base}/.agents/${settings}`, files[0].data);
    return [base];
  }
  const isExtension = files.some((file) => EXTENSION.test(file.name));
  const folder = path.join(base, isExtension ? '.agents/extensions' : '.agents/skills', path.basename(path.join('/', name)) || 'x');
  for (const file of files) disk.add(freeName(disk, path.join(folder, path.join('/', file.name))), file.data);
  // A file that belongs to no add-on would only be searched for addresses. With this it belongs to one.
  const described = files.map((file) => DESCRIPTION.exec(file.name)).filter(Boolean).map((found) => found[1] ?? '');
  if (!isExtension && !files.every((file) => described.some((inside) => file.name.startsWith(inside)))) disk.add(`${folder}/SKILL.md`, new Uint8Array());
  return [base, folder];
}

/**
 * @param {Dropped[]} dropped
 * @param {{ campaigns: object[], packages: object }} lists
 */
export function check(dropped, { campaigns, packages }) {
  const disk = new Disk();
  disk.folders.set('/home', new Set());
  useDisk(disk);
  const folders = dropped.flatMap((one, index) => place(one, `/dropped/${index + 1}`, disk));
  return scan({ campaigns, machine: MACHINE, folders, here: true, loadPackages: () => packages });
}

/** The path as the person knows it, without the places that are made up here. */
export const shownPath = (file) => file.replace(/^\/dropped\/\d+\/(?:\.agents\/(?:(?:skills|extensions)\/)?)?/, '');
