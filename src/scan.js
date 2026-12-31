import fs from 'node:fs';
import path from 'node:path';
import { CHECK_TYPES, findMentions, fingerprintOf } from './checks.js';
import { findAgentFolders } from './discover.js';
import { Coverage, expandGlob, findRepos } from './files.js';
import { takeInventory } from './inventory.js';
import { readPackageList } from './packages.js';
import { knownProjects } from './projects.js';
import { historyFiles, platformsToCheck } from './places.js';

/**
 * Runs every campaign check that applies to this machine.
 *
 * @param {object} input
 * @param {object[]} input.campaigns  see CONTRIBUTING.md for the format
 * @param {import('./places.js').Machine} input.machine
 * @param {string[]} input.folders    project folders chosen by the user
 * @param {boolean} [input.here]      leave out the projects that agents remember
 * @param {() => object} [input.loadPackages]  reads the recorded malicious packages
 */
export function scan({ campaigns, machine, folders, here = false, loadPackages = readPackageList }) {
  const coverage = new Coverage();
  const known = knownProjects(machine, coverage);
  const projects = here ? [] : known.found;
  const repos = distinct([...folders.flatMap((folder) => [folder, ...findRepos(folder, coverage)]), ...projects.map(({ folder }) => folder)]);
  const agentFolders = findAgentFolders(machine, repos, coverage);
  const { items, skillFolders, skillFiles } = takeInventory({ machine, repos, agentFolders, extraSkillFolders: known.skillFolders, coverage });
  const context = { machine, coverage, repos, skillFiles, items, packageList: once(loadPackages), hashes: new Map() };
  const sources = campaigns.flatMap((campaign) => campaign.checks.flatMap((check) => check.sources ?? []));
  context.mentions = once(() => findMentions(context, sources));
  const platforms = platformsToCheck(machine);

  const results = campaigns.map((campaign) => ({
    campaign,
    findings: campaign.checks
      .filter((check) => check.os.some((name) => platforms.has(name)))
      .flatMap((check) => runCheck(check, context)),
  }));
  const findings = results.flatMap((result) => result.findings);

  return {
    results,
    items: items.map((item) => ({ ...describeItem(item, item, findings), fingerprint: fingerprintOf(item.files, context) })),
    verdict: verdictOf(findings),
    packageList: { updated: context.packageList().updated, npm: context.packageList().npm.size, pypi: context.packageList().pypi.size },
    coverage: {
      folders,
      repos: repos.length,
      projects: here ? null : { byAgent: countByAgent(projects), missing: known.missing, folders: projects.map(({ folder }) => folder) },
      agentFolders: namesOf(agentFolders),
      skillFolders,
      historyFiles: countHistoryFiles(machine, coverage),
      filesRead: coverage.filesRead.size,
      skipped: [...coverage.skipped].map(([file, reason]) => ({ file, reason })),
    },
  };
}

/** The same folder can be reached by different paths. It is checked once, under the first one. */
function distinct(folders) {
  const byRealPath = new Map();
  for (const folder of folders) {
    const real = fs.realpathSync(folder);
    if (!byRealPath.has(real)) byRealPath.set(real, folder);
  }
  return [...byRealPath.values()];
}

/** ".claude" in a hundred projects is still one agent. */
function namesOf(agentFolders) {
  return [...new Set(agentFolders.map((folder) => path.basename(folder)))].sort();
}

function countByAgent(projects) {
  const counts = {};
  for (const agent of projects.flatMap(({ agents }) => agents)) counts[agent] = (counts[agent] ?? 0) + 1;
  return counts;
}

/** The package list is large, so it is read only when a check needs it, and only once. */
function once(load) {
  let value;
  return () => {
    value ??= load();
    return value;
  };
}

function runCheck(check, context) {
  const { id, strength, shows, about, source } = check;
  return CHECK_TYPES[check.type](check, context)
    .map((hit) => ({ check: id, strength, shows, about, source, ...hit }));
}

/**
 * "found" and "suspicious" mean a match. "none" means that something was compared and
 * has no known record. "unchecked" means that there was nothing to compare.
 */
function describeItem({ kind, name, path: place, installedFrom, packages, files, gaps }, item, findings) {
  const own = findings.filter((finding) => (finding.item ? finding.item === item : files.includes(finding.file) || isInside(finding.file, place)));
  const status = verdictOf(own);
  const compared = files.length > 0 || packages.length > 0;
  return {
    kind, name, path: place, installedFrom,
    status: status === 'none' && !compared ? 'unchecked' : status,
    filesCompared: files.length,
    packages: [...new Set(packages.map((use) => `${use.ecosystem}:${use.name}${use.version ? `@${use.version}` : ''}`))],
    notChecked: gaps,
  };
}

function isInside(file, folder) {
  const relative = path.relative(folder, file);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function countHistoryFiles(machine, coverage) {
  return historyFiles(machine)
    .flatMap((pattern) => expandGlob(pattern, coverage))
    .filter((file) => coverage.filesRead.has(file)).length;
}

/** The strongest finding decides the verdict. There is deliberately no "safe". */
export function verdictOf(findings) {
  const strengths = new Set(findings.map((finding) => finding.strength));
  if (strengths.has('strong')) return 'found';
  if (strengths.has('medium')) return 'suspicious';
  return strengths.has('weak') ? 'look' : 'none';
}
