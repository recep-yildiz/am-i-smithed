import path from 'node:path';
import { CHECK_TYPES } from './checks.js';
import { Coverage, expandGlob, findRepos } from './files.js';
import { takeInventory } from './inventory.js';
import { readPackageList } from './packages.js';
import { historyFiles, platformsToCheck } from './places.js';

/**
 * Runs every campaign check that applies to this machine.
 *
 * @param {object} input
 * @param {object[]} input.campaigns  see CONTRIBUTING.md for the format
 * @param {import('./places.js').Machine} input.machine
 * @param {string[]} input.folders    project folders chosen by the user
 * @param {() => object} [input.loadPackages]  reads the recorded malicious packages
 */
export function scan({ campaigns, machine, folders, loadPackages = readPackageList }) {
  const coverage = new Coverage();
  const repos = [...new Set(folders.flatMap((folder) => [folder, ...findRepos(folder, coverage)]))];
  const { items, skillFolders, skillFiles } = takeInventory({ machine, repos, coverage });
  const context = { machine, coverage, repos, skillFiles, items, packageList: once(loadPackages) };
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
    items: items.map((item) => describeItem(item, findings)),
    verdict: verdictOf(findings),
    coverage: {
      folders,
      repos: repos.length,
      skillFolders,
      historyFiles: countHistoryFiles(machine, coverage),
      filesRead: coverage.filesRead.size,
      skipped: [...coverage.skipped].map(([file, reason]) => ({ file, reason })),
    },
  };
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

/** "found" and "suspicious" mean a match. "none" only means that there is no known record. */
function describeItem(item, findings) {
  const own = findings.filter((finding) => (finding.item ? finding.item === item : isInside(finding.file, item.path)));
  const status = verdictOf(own);
  return { kind: item.kind, name: item.name, path: item.path, status: status === 'none' && item.opaque ? 'unchecked' : status };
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
