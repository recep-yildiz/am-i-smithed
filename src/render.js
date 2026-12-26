/** Turns a scan report into text for people. */
import { TEXT } from './text.js';

const CODES = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33 };
const VERDICT_COLOR = { found: 'red', suspicious: 'yellow', look: 'yellow', none: 'green' };
const MARK = { strong: ['✖', 'red'], medium: ['▲', 'yellow'], weak: ['•', 'dim'] };
const MAX_SHOWN = 8;
const DAY = 24 * 60 * 60 * 1000;
const MAX_LIST_AGE = 30;

/** File names can come from an attacker, so control characters never reach the terminal. */
export const printable = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, '?');

export function render(report, { lang, color, home, details, now = Date.now() }) {
  const t = TEXT[lang];
  const paint = (style, text) => (color ? `\u001b[${CODES[style]}m${text}\u001b[0m` : text);
  const show = (file) => printable(file.startsWith(home) ? `~${file.slice(home.length)}` : file);
  const tools = { t, paint, show, lang, details };
  return `${[
    '', `  ${paint('green', '▚▞ am-i-smithed')}  ${paint('dim', t.tagline)}`, '',
    `  ${paint('bold', paint(VERDICT_COLOR[report.verdict], t.verdict[report.verdict]))}`, '',
    ...renderInventory(report.items, tools), '',
    ...report.results.flatMap((result) => renderCampaign(result, tools)), '',
    ...renderCoverage(report, now, tools), '',
    ...renderLimits(report.results, tools),
  ].join('\n')}\n`;
}

function renderCampaign({ campaign, findings }, { t, paint, show, lang }) {
  if (findings.length === 0) return [`  ${paint('green', '○')} ${campaign.name}  ${paint('dim', t.clean)}`];
  const serious = findings.some((finding) => finding.strength !== 'weak');
  const warning = campaign.warning && serious ? [`    ${paint('bold', paint('red', `! ${campaign.warning[lang]}`))}`, ''] : [];
  const steps = serious ? stepsFor(campaign, findings)[lang].map((step, index) => `    ${index + 1}. ${step}`) : [];
  return [
    '', `  ${paint('red', '●')} ${paint('bold', campaign.name)}`, `    ${campaign.summary[lang]}`, '',
    ...warning,
    ...findings.slice(0, MAX_SHOWN).flatMap((finding) => renderFinding(finding, { t, paint, show, lang })),
    ...(findings.length > MAX_SHOWN ? [`    ${t.more(findings.length - MAX_SHOWN)}`] : []),
    ...(steps.length > 0 ? ['', `    ${paint('bold', t.steps)}`, ...steps] : []), '',
  ];
}

function renderFinding(finding, { t, paint, show, lang }) {
  const [mark, style] = MARK[finding.strength];
  const line = finding.line ? `, ${t.line} ${finding.line}` : '';
  const detail = finding.detail ? `: ${printable(finding.detail)}` : '';
  const user = finding.item ? ` (${t.usedBy} ${t.kind[finding.item.kind]}: ${printable(finding.item.name)})` : '';
  return [
    `    ${paint(style, mark)} ${finding.about[lang]} (${t.strength[finding.strength]})`,
    `      ${show(finding.file)}${line}${detail}${user}`,
    paint('dim', `      ${t.source}: ${finding.link ?? finding.source}`),
  ];
}

function renderCoverage({ coverage, packageList }, now, { t, paint, show, details }) {
  const { skipped } = coverage;
  const age = Math.floor((now - Date.parse(packageList.updated)) / DAY);
  const { projects } = coverage;
  const counts = [...t.counts({ ...coverage, folders: coverage.folders.map(show) }), ...describeProjects(projects, { t, show, details }), t.listDate(packageList)];
  return [
    `  ${paint('bold', t.coverage)}`, ...counts.map((text) => `    ${text}`),
    ...(age > MAX_LIST_AGE ? [paint('yellow', `    ${t.listOld(age)}`)] : []),
    ...(skipped.length > 0 ? [paint('yellow', `    ${t.skipped(skipped.length)}`)] : []),
    ...skipped.slice(0, 3).map(({ file, reason }) => paint('dim', `      ${show(file)} (${reason})`)),
    ...(skipped.length > 3 ? [paint('dim', `      ${t.more(skipped.length - 3)}`)] : []),
  ];
}

/** Where the projects came from. Their folders are only listed on request. */
function describeProjects(projects, { t, show, details }) {
  if (!projects) return [t.projectsLeftOut];
  const agents = Object.entries(projects.byAgent).map(([agent, count]) => `${agent} ${count}`);
  return [
    t.projects(projects.folders.length, agents),
    ...(details ? projects.folders.map((folder) => `  ${show(folder)}`) : []),
    ...(projects.missing > 0 ? [t.projectsMissing(projects.missing)] : []),
    ...projects.unreadable.map(t.projectsUnreadable),
  ];
}

function renderLimits(results, { t, paint, lang, details }) {
  const relevant = results.filter(({ findings }) => details || findings.length > 0);
  return [
    `  ${paint('bold', t.limits)}`, ...t.generalLimits.map((text) => `    ${text}`),
    ...relevant.flatMap(({ campaign }) => campaign.limits[lang].map((limit) => `    ${campaign.name}: ${limit}`)),
  ];
}

const MARKS = { found: ['✖', 'red'], suspicious: ['✖', 'yellow'], look: ['✖', 'yellow'], none: ['○', 'green'], unchecked: ['?', 'yellow'] };

/** Every add-on gets an answer. Matches come first, the rest is grouped by kind. */
function renderInventory(items, { t, paint, show, details }) {
  const title = `  ${paint('bold', t.inventory)}`;
  if (items.length === 0) return [title, `    ${paint('dim', t.nothingUsed)}`];
  const mark = (status) => paint(MARKS[status][1], MARKS[status][0]);
  const oneByOne = (item) => `    ${mark(item.status)} ${t.kind[item.kind]}: ${paint('bold', printable(item.name))}, ${t.status[item.status]}`;
  if (details) {
    return [title, ...items.flatMap((item) => [oneByOne(item), ...describe(item, { t, show }).map((text) => paint('dim', `      ${text}`))])];
  }
  const isMatch = (item) => !['none', 'unchecked'].includes(item.status);
  const group = (kind, status) => {
    const own = items.filter((item) => item.kind === kind && item.status === status);
    const names = [...new Set(own.map((item) => printable(item.name)))];
    if (names.length === 0) return [];
    const rest = names.length > MAX_SHOWN ? `, ${t.others(names.length - MAX_SHOWN)}` : '';
    return [`    ${mark(status)} ${t.kinds[kind]} (${names.length}): ${t.status[status]}`, paint('dim', `      ${names.slice(0, MAX_SHOWN).join(', ')}${rest}`)];
  };
  const kinds = Object.keys(t.kinds);
  const partly = items.filter((item) => item.status === 'none' && item.notChecked.length > 0).length;
  return [
    title, ...items.filter(isMatch).map(oneByOne),
    ...['none', 'unchecked'].flatMap((status) => kinds.flatMap((kind) => group(kind, status))),
    ...(partly > 0 ? [paint('dim', `    ${t.partly(partly)}`)] : []),
  ];
}

/** The technical lines about one add-on: where it is, what was compared and what was not. */
function describe(item, { t, show }) {
  return [
    show(item.path),
    ...(item.installedFrom ? [`${t.installedFrom}: ${printable(item.installedFrom)}`] : []),
    ...(item.filesCompared > 0 || item.packages.length > 0 ? [t.comparedFiles(item.filesCompared), printable(t.comparedPackages(item.packages))] : []),
    ...item.notChecked.map((gap) => `${t.notChecked}: ${t.gaps[gap]}`),
  ];
}

/** Picks the steps for the most serious stage: it ran, it was installed, or it is only present. */
export function stepsFor(campaign, findings) {
  const serious = findings.filter((finding) => finding.strength !== 'weak');
  const stage = ['ran', 'installed', 'present'].find((name) => serious.some((finding) => finding.shows === name));
  return campaign.steps[stage] ?? null;
}
