/** Reads MCP servers and hooks from the settings files of AI agents. */
import { splitCommand } from './commands.js';

const SERVER_KEYS = new Set(['mcpServers', 'mcp_servers', 'servers', 'context_servers', 'mcp']);
const HOOK_KEYS = new Set(['hooks', 'statusLine']);

/**
 * @typedef {object} ConfigEntry
 * @property {'mcp'|'hook'} kind
 * @property {string} name
 * @property {(string|symbol)[]} words  the command it runs, empty for remote servers
 */

/** @returns {ConfigEntry[]|null} null when the file cannot be understood */
export function readConfig(text, isToml) {
  const config = isToml ? parseToml(text) : parseJson(text);
  return config ? collect(config) : null;
}

function collect(node) {
  if (!isObject(node)) return [];
  return Object.entries(node).flatMap(([key, value]) => {
    if (HOOK_KEYS.has(key)) return hooksIn(value, key);
    if (SERVER_KEYS.has(key) && isObject(value)) return [...serversIn(value), ...collect(value)];
    return collect(value);
  });
}

function serversIn(servers) {
  return Object.entries(servers)
    .filter(([, server]) => isObject(server) && (server.command || server.url || server.serverUrl || server.httpUrl))
    .map(([name, server]) => ({ kind: 'mcp', name, words: commandWords(server) }));
}

function hooksIn(node, name) {
  if (Array.isArray(node)) return node.flatMap((entry) => hooksIn(entry, name));
  if (!isObject(node)) return [];
  const own = node.command ? [{ kind: 'hook', name, words: commandWords(node) }] : [];
  const nested = Object.entries(node)
    .filter(([, value]) => typeof value === 'object')
    .flatMap(([key, value]) => hooksIn(value, key === 'hooks' ? name : key));
  return [...own, ...nested];
}

function commandWords({ command, args }) {
  const parts = Array.isArray(command) ? command : splitCommand(String(command ?? ''));
  const extra = Array.isArray(args) ? args.filter((arg) => typeof arg === 'string') : [];
  return [...parts, ...extra].filter((part) => ['string', 'symbol'].includes(typeof part)).flatMap((part) => (typeof part === 'string' && /\s/.test(part) ? splitCommand(part) : [part]));
}

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Editors allow comments and trailing commas in their JSON files. */
export function parseJson(text) {
  const plain = text.replace(/^\uFEFF/, '');
  for (const candidate of [() => plain, () => withoutComments(plain), () => withoutComments(fromJson5(plain))]) {
    try {
      return JSON.parse(candidate());
    } catch {
      // Try the next form.
    }
  }
  return null;
}

function withoutComments(text) {
  return text
    .replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, string) => string ?? '')
    .replace(/("(?:[^"\\]|\\.)*")|,(?=\s*[}\]])/g, (_, string) => string ?? '');
}

/** OpenClaw allows names without quotes and strings in single quotes as well. */
function fromJson5(text) {
  return text.replace(/"(?:[^"\\]|\\.)*"|\/\/[^\n]*|\/\*[\s\S]*?\*\/|'((?:[^'\\]|\\.)*)'|(?<![\w$])([A-Za-z_$][\w$]*)(?=\s*:)/g, (whole, single, name) => {
    if (single !== undefined) return JSON.stringify(single.replace(/\\(['\\])/g, '$1'));
    return name ? `"${name}"` : whole;
  });
}

/** Reads only what Codex needs for MCP servers, hooks and projects: tables, strings and string lists. */
export function parseToml(text) {
  const root = {};
  let table = root;
  const line = /^[ \t]*\[{1,2}([^\]\n]+)\]|^[ \t]*([\w-]+)[ \t]*=[ \t]*("(?:[^"\\]|\\.)*"|'[^']*'|\[[^\]]*\])/gm;
  for (const [, header, key, value] of text.matchAll(line)) {
    if (header) {
      table = root;
      const path = [...header.matchAll(/"([^"]*)"|'([^']*)'|([\w-]+)/g)].map((part) => part[1] ?? part[2] ?? part[3]);
      for (const part of path) {
        if (!Object.hasOwn(table, part) || !isObject(table[part])) Object.defineProperty(table, part, { value: {}, enumerable: true, configurable: true, writable: true });
        table = table[part];
      }
    } else {
      const strings = [...value.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'/g)].map((part) => part[1] ?? part[2]);
      Object.defineProperty(table, key, { value: value.startsWith('[') ? strings : strings[0], enumerable: true, configurable: true, writable: true });
    }
  }
  return root;
}
