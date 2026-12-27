/**
 * Finds the folders of agents by what is inside them. New agents appear all the time, and
 * nearly all of them keep skills or MCP servers in a hidden folder. This way they are
 * covered from their first day, without a new version of this tool.
 */
import path from 'node:path';
import { expandGlob, isThere, readFile } from './files.js';
import { AGENT_SIGNS, knownAgentFolders, possibleAgentFolders } from './places.js';

/** Most agents use the first name. Goose lists its servers as extensions of the type stdio. */
const NAMES_A_SERVER = /mcp_?servers|\btype["']?[ \t]*[:=][ \t]*["']?stdio/i;

/** @returns {string[]} every agent folder on this computer and in the projects */
export function findAgentFolders(machine, projects, coverage) {
  const expand = (patterns) => patterns.flatMap((pattern) => expandGlob(pattern, coverage));
  const known = expand(knownAgentFolders(machine, projects)).filter(isThere);
  const others = expand(possibleAgentFolders(machine, projects)).filter((folder) => looksLikeAgent(folder, coverage));
  return [...new Set([...known, ...others])];
}

function looksLikeAgent(folder, coverage) {
  if (AGENT_SIGNS.folders.some((name) => isThere(path.join(folder, name)))) return true;
  return AGENT_SIGNS.files.map((name) => path.join(folder, name))
    .some((file) => isThere(file) && NAMES_A_SERVER.test(readFile(file, coverage)?.toString('latin1') ?? ''));
}
