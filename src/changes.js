/**
 * Compares a report with an earlier one, so that a check that runs every week can say
 * what is new instead of repeating itself. Both are in the form that --json prints.
 *
 * @typedef {object} Changes
 * @property {string} since      when the earlier report was made
 * @property {object[]} added    add-ons that were not there before
 * @property {object[]} changed  add-ons whose files or packages are not the same any more
 * @property {object[]} removed  add-ons that are gone
 * @property {number} known      findings that were in the earlier report as well, without the weak ones
 * @property {{ id: string, findings: object[] }[]} campaigns  only the findings that are new
 */
const placeOf = ({ kind, name, path }) => JSON.stringify([kind, name, path]);
const contentOf = ({ fingerprint, packages }) => JSON.stringify([fingerprint, [...packages].sort()]);
const traceOf = (id, { check, file, detail }) => JSON.stringify([id, check, file, detail]);

/** Returns the earlier report, or throws when the text is something else. */
export function parseReport(text) {
  const report = JSON.parse(text);
  if (!report.created || !Array.isArray(report.items) || !Array.isArray(report.campaigns)) throw new Error('not a report');
  return report;
}

/** @returns {Changes} */
export function compareReports(before, after) {
  const { added, changed, removed } = compareItems(before.items, after.items);
  const seen = new Set(before.campaigns.flatMap(({ id, findings }) => findings.map((finding) => traceOf(id, finding))));
  const isNew = (id) => (finding) => !seen.has(traceOf(id, finding));
  return {
    since: before.created,
    added, changed, removed,
    known: after.campaigns.flatMap(({ id, findings }) => findings.filter((finding) => !isNew(id)(finding) && finding.strength !== 'weak')).length,
    campaigns: after.campaigns.map(({ id, findings }) => ({ id, findings: findings.filter(isNew(id)) })).filter(({ findings }) => findings.length > 0),
  };
}

/**
 * One settings file can hold several hooks with the same name. Those that did not change
 * are paired first, and what is left over under the same name has changed.
 */
function compareItems(before, after) {
  const left = new Map();
  for (const item of before) left.set(placeOf(item), [...(left.get(placeOf(item)) ?? []), item]);
  const pair = (item, matches) => {
    const candidates = left.get(placeOf(item)) ?? [];
    const index = candidates.findIndex(matches);
    if (index >= 0) candidates.splice(index, 1);
    return index >= 0;
  };
  const different = after.filter((item) => !pair(item, (old) => contentOf(old) === contentOf(item)));
  const changed = different.filter((item) => pair(item, () => true));
  return { added: different.filter((item) => !changed.includes(item)), changed, removed: [...left.values()].flat() };
}
