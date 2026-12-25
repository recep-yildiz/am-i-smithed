/**
 * One function per check type. Each takes the check from a campaign file and
 * the scan context, and returns the places where the trace was found.
 *
 * @typedef {object} Context
 * @property {import('./places.js').Machine} machine
 * @property {import('./files.js').Coverage} coverage
 * @property {string[]} repos       project folders to look in
 * @property {string[]} skillFiles  every file inside every skill folder
 *
 * @typedef {object} Hit
 * @property {string} file
 * @property {number} [line]      only for command history
 * @property {string} [detail]    the known source that was matched
 * @property {string} [strength]  overrides the strength given by the campaign
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { expandGlob, readFile, statPath } from './files.js';
import { historyFiles, resolvePath } from './places.js';

const FETCH_COMMAND = /\b(add|install|clone|degit|curl|wget|iwr|irm|npx|bunx|pnpx|dlx)\b/i;

/** People search their history for these names after reading the news. That is not a trace. */
const SEARCH_COMMAND = /^(?:: \d+:\d+;|- cmd: )?\s*(?:sudo\s+)?(?:grep|egrep|zgrep|rg|ag|findstr|select-string|sls)\b/i;

const sha256 = (data) => crypto.createHash('sha256').update(data).digest('hex');
const gitBlobId = (data) => crypto.createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');

/** Git on Windows may check files out with CRLF line endings, which changes the id. */
function gitBlobIds(data) {
  const withUnixEndings = Buffer.from(data.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
  return [gitBlobId(data), gitBlobId(withUnixEndings)];
}

/**
 * Lists every complete host name and owner/repo pair in a command.
 * Comparing complete names keeps "my-next-sdk.surge.sh" from matching "next-sdk.surge.sh".
 */
export function sourcesIn(command) {
  const runs = command.toLowerCase().match(/[\w./-]+/g) ?? [];
  return runs.flatMap((run) => {
    const parts = run.split('/').filter(Boolean).map((part) => part.replace(/(\.git|\.)$/, ''));
    const pairs = parts.slice(1).map((part, index) => `${parts[index]}/${part}`);
    return [...parts, ...pairs];
  });
}

function checkHistory(check, { machine, coverage }) {
  const known = new Set(check.sources);
  const files = historyFiles(machine).flatMap((pattern) => expandGlob(pattern, coverage));

  return files.flatMap((file) => {
    const commands = readFile(file, coverage)?.toString('utf8').split(/\r?\n/) ?? [];
    return commands.flatMap((command, index) => {
      if (SEARCH_COMMAND.test(command)) return [];
      const detail = sourcesIn(command).find((source) => known.has(source));
      if (!detail) return [];
      const strength = FETCH_COMMAND.test(command) ? check.strength : 'weak';
      // The command itself is left out on purpose, because history can hold passwords.
      return [{ file, line: index + 1, detail, strength }];
    });
  });
}

function checkPaths(check, { machine, repos, coverage }) {
  const candidates = check.scope === 'repo'
    ? inRepos(repos, check.paths)
    : check.paths
      .flatMap((pattern) => resolvePath(pattern, machine))
      .flatMap((pattern) => expandGlob(pattern, coverage));

  return candidates
    .filter((file) => {
      const stat = statPath(file, coverage);
      return stat && stat.size >= (check.min_size_bytes ?? 0);
    })
    .map((file) => ({ file }));
}

function checkContents(check, context) {
  return filesNamed(check, context, (data) => check.contains_all.every((text) => data.includes(text)));
}

function checkSha256(check, context) {
  return filesNamed(check, context, (data) => check.sha256.includes(sha256(data)));
}

function checkGitBlobs(check, { repos, coverage }) {
  return Object.entries(check.blobs).flatMap(([name, id]) => inRepos(repos, [name])
    .filter((file) => {
      const data = readFile(file, coverage);
      return data && gitBlobIds(data).includes(id);
    })
    .map((file) => ({ file })));
}

/** Tests the contents of the files a check names, in projects or in skills. */
function filesNamed(check, { repos, skillFiles, coverage }, matches) {
  const candidates = check.scope === 'repo'
    ? inRepos(repos, check.names)
    : skillFiles.filter((file) => check.names.includes(path.basename(file)));

  return candidates
    .filter((file) => {
      const data = readFile(file, coverage);
      return data && matches(data);
    })
    .map((file) => ({ file }));
}

function inRepos(repos, names) {
  return repos.flatMap((repo) => names.map((name) => path.join(repo, name)));
}

/** Maps the "type" field of a campaign check to its implementation. */
export const CHECK_TYPES = {
  shell_history: checkHistory,
  path_exists: checkPaths,
  file_contains: checkContents,
  file_sha256: checkSha256,
  git_blob_sha1: checkGitBlobs,
};
