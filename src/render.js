/** Turns a scan report into text for people. */
import { TEXT } from './text.js';

const CODES = { bold: 1, dim: 2, red: 31, green: 32, yellow: 33 };
const VERDICT_COLOR = { found: 'red', suspicious: 'yellow', look: 'yellow', none: 'green' };
const MARK = { strong: ['✖', 'red'], medium: ['▲', 'yellow'], weak: ['•', 'dim'] };
const MAX_SHOWN = 8;

/** File names can come from an attacker, so control characters never reach the terminal. */
export const printable = (text) => String(text).replace(/[\p{Cc}\p{Cf}]/gu, '?');

export function render(report, { lang, color, home, showLimits }) {
  const t = TEXT[lang];
  const paint = (style, text) => (color ? `\u001b[${CODES[style]}m${text}\u001b[0m` : text);
  const show = (file) => printable(file.startsWith(home) ? `~${file.slice(home.length)}` : file);
  const out = ['', `  ${paint('green', '▚▞ am-i-smithed')}  ${paint('dim', t.tagline)}`, ''];

  out.push(`  ${paint('bold', paint(VERDICT_COLOR[report.verdict], t.verdict[report.verdict]))}`, '');

  out.push(...renderInventory(report.items, { t, paint, showAll: showLimits }), '');

  for (const { campaign, findings } of report.results) {
    if (findings.length === 0) {
      out.push(`  ${paint('green', '○')} ${campaign.name}  ${paint('dim', t.clean)}`);
      continue;
    }
    out.push('', `  ${paint('red', '●')} ${paint('bold', campaign.name)}`, `    ${campaign.summary[lang]}`, '');
    const serious = findings.some((finding) => finding.strength !== 'weak');
    if (campaign.warning && serious) out.push(`    ${paint('bold', paint('red', `! ${campaign.warning[lang]}`))}`, '');

    for (const finding of findings.slice(0, MAX_SHOWN)) {
      const [mark, style] = MARK[finding.strength];
      const line = finding.line ? `, ${t.line} ${finding.line}` : '';
      const detail = finding.detail ? `: ${printable(finding.detail)}` : '';
      const user = finding.item ? ` (${t.usedBy} ${t.kind[finding.item.kind]}: ${printable(finding.item.name)})` : '';
      out.push(`    ${paint(style, mark)} ${finding.about[lang]} (${t.strength[finding.strength]})`);
      out.push(`      ${show(finding.file)}${line}${detail}${user}`);
      out.push(paint('dim', `      ${t.source}: ${finding.link ?? finding.source}`));
    }
    if (findings.length > MAX_SHOWN) out.push(`    ${t.more(findings.length - MAX_SHOWN)}`);

    if (serious) {
      out.push('', `    ${paint('bold', t.steps)}`);
      stepsFor(campaign, findings)[lang].forEach((step, index) => out.push(`    ${index + 1}. ${step}`));
    }
    out.push('');
  }

  const coverage = { ...report.coverage, folders: report.coverage.folders.map(show) };
  out.push('', `  ${paint('bold', t.coverage)}`, ...t.counts(coverage).map((text) => `    ${text}`));
  if (coverage.skipped.length > 0) {
    out.push(paint('yellow', `    ${t.skipped(coverage.skipped.length)}`));
    for (const { file, reason } of coverage.skipped.slice(0, 3)) out.push(paint('dim', `      ${show(file)} (${reason})`));
    if (coverage.skipped.length > 3) out.push(paint('dim', `      ${t.more(coverage.skipped.length - 3)}`));
  }

  out.push('', `  ${paint('bold', t.limits)}`, ...t.generalLimits.map((text) => `    ${text}`));
  for (const { campaign, findings } of report.results) {
    if (!showLimits && findings.length > 0) continue;
    for (const limit of campaign.limits[lang]) out.push(`    ${campaign.name}: ${limit}`);
  }
  return `${out.join('\n')}\n`;
}

/** Every add-on gets an answer. Matches come first, the rest is grouped by kind. */
function renderInventory(items, { t, paint, showAll }) {
  if (items.length === 0) return [`  ${paint('bold', t.inventory)}`, `    ${paint('dim', t.nothingUsed)}`];
  const matches = items.filter((item) => VERDICT_COLOR[item.status] && item.status !== 'none')
    .map((item) => `    ${paint(VERDICT_COLOR[item.status], '✖')} ${t.kind[item.kind]}: ${paint('bold', printable(item.name))}, ${t.status[item.status]}`);
  const group = (kind, status, mark) => {
    const names = [...new Set(items.filter((item) => item.kind === kind && item.status === status).map((item) => printable(item.name)))];
    if (names.length === 0) return [];
    const shown = showAll ? names : names.slice(0, MAX_SHOWN);
    const rest = names.length > shown.length ? `, ${t.others(names.length - shown.length)}` : '';
    return [`    ${mark} ${t.kinds[kind]} (${names.length}): ${t.status[status]}`, paint('dim', `      ${shown.join(', ')}${rest}`)];
  };
  const kinds = Object.keys(t.kinds);
  const groups = [
    ...kinds.flatMap((kind) => group(kind, 'none', paint('green', '○'))),
    ...kinds.flatMap((kind) => group(kind, 'unchecked', paint('yellow', '?'))),
  ];
  return [`  ${paint('bold', t.inventory)}`, ...matches, ...groups];
}

/** Picks the steps for the most serious stage: it ran, it was installed, or it is only present. */
export function stepsFor(campaign, findings) {
  const serious = findings.filter((finding) => finding.strength !== 'weak');
  const stage = ['ran', 'installed', 'present'].find((name) => serious.some((finding) => finding.shows === name));
  return campaign.steps[stage] ?? null;
}
