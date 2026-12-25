import { CHECK_TYPES } from './checks.js';
import { Coverage, expandGlob, findRepos, statPath, walk } from './files.js';
import { historyFiles, platformsToCheck, skillRoots } from './places.js';

/**
 * Runs every campaign check that applies to this machine.
 *
 * @param {object} input
 * @param {object[]} input.campaigns  see CONTRIBUTING.md for the format
 * @param {import('./places.js').Machine} input.machine
 * @param {string[]} input.folders    project folders chosen by the user
 */
export function scan({ campaigns, machine, folders }) {
  const coverage = new Coverage();
  const repos = [...new Set(folders.flatMap((folder) => [folder, ...findRepos(folder, coverage)]))];
  const { skillFolders, skillFiles } = collectSkills(machine, repos, coverage);
  const context = { machine, coverage, repos, skillFiles };
  const platforms = platformsToCheck(machine);

  const results = campaigns.map((campaign) => ({
    campaign,
    findings: campaign.checks
      .filter((check) => check.os.some((name) => platforms.has(name)))
      .flatMap((check) => runCheck(check, context)),
  }));

  return {
    results,
    verdict: verdictOf(results.flatMap((result) => result.findings)),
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

function runCheck(check, context) {
  const { id, strength, shows, about, source } = check;
  return CHECK_TYPES[check.type](check, context)
    .map((hit) => ({ check: id, strength, shows, about, source, ...hit }));
}

function collectSkills(machine, repos, coverage) {
  const skillFolders = skillRoots(machine, repos)
    .flatMap((pattern) => expandGlob(pattern, coverage))
    .filter((folder) => statPath(folder, coverage)?.isDirectory());
  const files = new Set();
  for (const folder of skillFolders) walk(folder, coverage, (file) => files.add(file));
  return { skillFolders, skillFiles: [...files] };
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
