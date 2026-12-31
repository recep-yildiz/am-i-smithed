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
 * @property {Map<string, string>} hashes  SHA-256 by file, filled while checking
 * @property {() => Hit[]} mentions  where add-ons name an address from any campaign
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
import { normalName, packagesIn, splitCommand } from './commands.js';
import { isDocument, packagesInFile, readText } from './examine.js';
import { expandGlob, npmPackagesIn, pythonPackagesIn, readFile, statPath, understand } from './files.js';
import { LOCKFILES, packagesInLockfile } from './lockfiles.js';
import { matchPackage } from './packages.js';
import { historyFiles, packageDirs, pythonPackageDirs, resolvePath, sourceFiles } from './places.js';
import { withDecoded } from './unwrap.js';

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
  const runs = command.toLowerCase().replaceAll('%2e', '.').replaceAll('\\/', '/').match(/[\w./-]+/g) ?? [];
  return runs.flatMap((run) => {
    const parts = run.split('/').filter(Boolean).map((part) => part.replace(/(\.git|\.)$/, ''));
    const pairs = parts.slice(1).map((part, index) => `${parts[index]}/${part}`);
    return [...parts, ...parts.flatMap(otherNames), ...pairs];
  });
}

/** Real host names have a few parts. A longer row of dots is not one. */
const MAX_LABELS = 12;

/** The domains above a host name, and the usual form of an address that is written as one number. */
function otherNames(part) {
  if (/^(0x[0-9a-f]{8}|\d{8,10})$/.test(part) && Number(part) < 2 ** 32) {
    return [[24, 16, 8, 0].map((shift) => Math.floor(Number(part) / 2 ** shift) % 256).join('.')];
  }
  const labels = part.split('.');
  return /[a-z]$/.test(part) && labels.length <= MAX_LABELS ? labels.slice(1, -1).map((_, index) => labels.slice(index + 1).join('.')) : [];
}

/**
 * Reads every file and command of the add-ons once and lists the known sources in them.
 * A command is reported by its settings file only, because it can hold passwords.
 */
export function findMentions({ items, skillFiles, coverage }, sources) {
  const known = new Set(sources);
  const inText = (text) => [...new Set(sourcesIn(text))].filter((source) => known.has(source));
  const files = new Set([...skillFiles, ...items.flatMap((item) => item.files)]);
  return [
    ...items.filter((item) => item.command).flatMap((item) => inText(withDecoded(item.command)).map((detail) => ({ file: item.path, item, detail }))),
    ...[...files].flatMap((file) => inText(withDecoded(readText(file, coverage) ?? '')).map((detail) => ({ file, detail }))),
  ];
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
 * It is different when the newest versions are recorded, as with postmark-mcp.
 */
function checkPackageUse(check, context) {
  const uses = [
    ...context.items.flatMap((item) => item.packages.map(({ file = item.path, ...use }) => ({ use, item, file }))),
    ...[...pastCommands(context)].flatMap(({ file, line, command }) => packagesIn(splitCommand(command))
      .map((use) => ({ use, file, line, past: true }))),
  ];
  return uses.flatMap(({ use, past, ...place }) => {
    const match = matchPackage(context.packageList(), use);
    if (!match || (match === 'weak' && (past || use.advice))) return [];
    const strength = { strong: use.advice ? 'medium' : 'strong', medium: past ? 'weak' : 'medium' }[match] ?? match;
    return [{ ...place, ...describePackage(use), strength }];
  });
}

/** Finds recorded packages that are installed on this computer or in a project. */
function checkInstalledPackages(check, context) {
  const { machine, repos, coverage } = context;
  const expand = (patterns) => patterns.flatMap((pattern) => expandGlob(pattern, coverage));
  const npm = expand(packageDirs(machine, repos)).flatMap((folder) => npmPackagesIn(folder, coverage))
    .filter(({ name }) => context.packageList().npm.has(name))
    .map(({ name, folder }) => ({ ecosystem: 'npm', name, version: installedVersion(folder, coverage), file: folder }))
    .filter(({ version }) => version);
  const python = expand(pythonPackageDirs(machine)).flatMap((folder) => pythonPackagesIn(folder, coverage))
    .map(({ name, version, folder }) => ({ ecosystem: 'pypi', name: normalName(name, 'pypi'), version, file: folder }));
  return recorded([...npm, ...python], context);
}

/** Finds recorded packages in the lockfiles of projects, indirect dependencies included. */
function checkProjectPackages(check, context) {
  const manifests = inRepos(context.repos, ['package.json']).flatMap((file) => packagesInFile(file, context.coverage));
  const uses = inRepos(context.repos, LOCKFILES).flatMap((file) => {
    const text = readFile(file, context.coverage)?.toString('utf8');
    return text ? understand(file, context.coverage, () => packagesInLockfile(file, text), []).map((use) => ({ ...use, file })) : [];
  });
  return recorded([...manifests, ...uses], context).filter((hit) => hit.strength === 'strong');
}

function recorded(uses, { packageList }) {
  return uses.flatMap(({ file, ...use }) => {
    const strength = matchPackage(packageList(), use);
    return strength ? [{ file, ...describePackage(use), strength }] : [];
  });
}

/** Finds add-ons whose files or commands name an address that a known attack used. */
function checkAddOnSources(check, { mentions }) {
  const known = new Set(check.sources);
  return mentions().filter(({ detail }) => known.has(detail))
    .map((mention) => (isDocument(mention.file) ? { ...mention, strength: 'medium' } : mention));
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
  return filesNamed(check, context, (data, file) => check.sha256.includes(hashOf(file, data, context)));
}

/** Several campaigns compare the same files, so each file is hashed once. */
function hashOf(file, data, { hashes }) {
  if (!hashes.has(file)) hashes.set(file, sha256(data));
  return hashes.get(file);
}

/** Tells whether the files of an add-on are still the same as in an earlier report. */
export function fingerprintOf(files, context) {
  const lines = [...files].sort().flatMap((file) => {
    const data = context.hashes.has(file) ? null : readFile(file, context.coverage);
    return data || context.hashes.has(file) ? [`${file}\0${hashOf(file, data, context)}\n`] : [];
  });
  return lines.length > 0 ? sha256(lines.join('')) : null;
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
    skills: () => skillFiles.filter((file) => !check.names || check.names.includes(path.basename(file))),
  }[check.scope ?? 'skills']();

  return candidates
    .filter((file) => {
      const data = readFile(file, coverage);
      return data && matches(data, file);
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
  project_packages: checkProjectPackages,
  addon_sources: checkAddOnSources,
  path_exists: checkPaths,
  file_contains: checkContents,
  file_sha256: checkSha256,
  git_blob_sha1: checkGitBlobs,
};
