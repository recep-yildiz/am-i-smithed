/**
 * One function per check type. Each takes the check from a campaign file and
 * the scan context, and returns the places where the trace was found.
 *
 * @typedef {object} Context
 * @property {import('./places.js').Machine} machine
 * @property {import('./files.js').Coverage} coverage
 * @property {string[]} repos       project folders to look in
 * @property {string[]} skillFiles  every file inside every skill folder
 * @property {import('./inventory.js').Item[]} items  the add-ons in use
 * @property {() => object} packageList  the recorded malicious packages
 *
 * @typedef {object} Hit
 * @property {string} file
 * @property {number} [line]      only for command history
 * @property {string} [detail]    the known source or package that was matched
 * @property {import('./inventory.js').Item} [item]  the add-on it belongs to
 * @property {string} [link]      a page about exactly this match
 * @property {string} [strength]  overrides the strength given by the campaign
 */
import crypto from 'node:crypto';
import path from 'node:path';
import { packagesIn, splitCommand } from './commands.js';
import { expandGlob, installedPackages, readFile, statPath } from './files.js';
import { matchPackage } from './packages.js';
import { historyFiles, packageDirs, resolvePath, sourceFiles } from './places.js';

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

/** Every command in the shell history, except searches. */
function* pastCommands({ machine, coverage }) {
  for (const file of historyFiles(machine).flatMap((pattern) => expandGlob(pattern, coverage))) {
    const commands = readFile(file, coverage)?.toString('utf8').split(/\r?\n/) ?? [];
    for (const [index, command] of commands.entries()) {
      if (command && !SEARCH_COMMAND.test(command)) yield { file, line: index + 1, command };
    }
  }
}

/** The command itself is never reported, because history can hold passwords. */
function checkHistory(check, context) {
  const known = new Set(check.sources);
  return [...pastCommands(context)].flatMap(({ file, line, command }) => {
    const detail = sourcesIn(command).find((source) => known.has(source));
    if (!detail) return [];
    return [{ file, line, detail, strength: FETCH_COMMAND.test(command) ? check.strength : 'weak' }];
  });
}

/** Looks for known sources in the records that installers keep. */
function checkInstallRecords(check, { machine, repos, coverage }) {
  const known = new Set(check.sources);
  return sourceFiles(machine, repos).flatMap((pattern) => expandGlob(pattern, coverage)).flatMap((file) => {
    const text = readFile(file, coverage)?.toString('utf8') ?? '';
    return [...new Set(sourcesIn(text))].filter((source) => known.has(source)).map((detail) => ({ file, detail }));
  });
}

/**
 * Compares the packages that add-ons and past commands run with the recorded ones.
 * Popular packages had a few bad versions, so a command or instruction that names one
 * without a version says nothing. Only settings that start it now are worth a look.
 */
function checkPackageUse(check, context) {
  const uses = [
    ...context.items.flatMap((item) => item.packages.map((use) => ({ use, item, file: item.path }))),
    ...[...pastCommands(context)].flatMap(({ file, line, command }) => packagesIn(splitCommand(command))
      .map((use) => ({ use, file, line, past: true }))),
  ];
  return uses.flatMap(({ use, past, ...place }) => {
    const match = matchPackage(context.packageList(), use);
    if (!match || (match === 'weak' && (past || use.advice))) return [];
    const strength = match === 'strong' && use.advice ? 'medium' : match;
    return [{ ...place, ...describePackage(use), strength }];
  });
}

/** Finds recorded packages that are installed on this computer or in a project. */
function checkInstalledPackages(check, { machine, repos, coverage, packageList }) {
  const folders = packageDirs(machine, repos).flatMap((pattern) => expandGlob(pattern, coverage));
  return folders.flatMap((folder) => installedPackages(folder, coverage)
    .filter((name) => packageList().npm.has(name))
    .flatMap((name) => {
      const file = path.join(folder, name);
      const version = installedVersion(file, coverage);
      const use = { ecosystem: 'npm', name, version };
      // npm replaces removed packages with an empty one that has a version like this.
      if (!version || version.includes('-security')) return [];
      const strength = matchPackage(packageList(), use);
      return strength ? [{ file, ...describePackage(use), strength }] : [];
    }));
}

function installedVersion(folder, coverage) {
  try {
    return JSON.parse(readFile(path.join(folder, 'package.json'), coverage)).version;
  } catch {
    return undefined;
  }
}

function describePackage({ ecosystem, name, version }) {
  const registry = ecosystem === 'npm' ? 'npm' : 'PyPI';
  return {
    detail: `${registry} ${name}${version ? ` ${version}` : ''}`,
    link: `https://osv.dev/list?ecosystem=${registry}&q=${encodeURIComponent(name)}`,
  };
}

function checkPaths(check, { machine, repos, coverage }) {
  const candidates = check.scope === 'repo' ? inRepos(repos, check.paths) : onComputer(check.paths, machine, coverage);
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

/** Tests the contents of the files a check names, in projects, in skills or anywhere else. */
function filesNamed(check, { machine, repos, skillFiles, coverage }, matches) {
  const candidates = {
    repo: () => inRepos(repos, check.names),
    computer: () => onComputer(check.paths, machine, coverage),
    skills: () => skillFiles.filter((file) => check.names.includes(path.basename(file))),
  }[check.scope ?? 'skills']();

  return candidates
    .filter((file) => {
      const data = readFile(file, coverage);
      return data && matches(data);
    })
    .map((file) => ({ file }));
}

function onComputer(patterns, machine, coverage) {
  return patterns
    .flatMap((pattern) => resolvePath(pattern, machine))
    .flatMap((pattern) => expandGlob(pattern, coverage));
}

function inRepos(repos, names) {
  return repos.flatMap((repo) => names.map((name) => path.join(repo, name)));
}

/** Maps the "type" field of a campaign check to its implementation. */
export const CHECK_TYPES = {
  shell_history: checkHistory,
  install_records: checkInstallRecords,
  package_use: checkPackageUse,
  installed_packages: checkInstalledPackages,
  path_exists: checkPaths,
  file_contains: checkContents,
  file_sha256: checkSha256,
  git_blob_sha1: checkGitBlobs,
};
