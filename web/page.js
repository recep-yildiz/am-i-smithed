/**
 * The page itself: takes files and text, runs the check and shows the answer. Names and
 * contents come from strangers, so they are only ever added as text, never as HTML.
 */
import { check, shownPath } from './check.js';
import { Buffer } from './node.js';
import { readStream, unzip } from './unzip.js';
import { PAGE_TEXT } from './text.js';
import { printable, stepsFor } from '../src/render.js';
import { parsePackageList } from '../src/packages.js';
import { TEXT } from '../src/text.js';

const { document, navigator } = globalThis;
const MAX_FILES = 20000;
const MAX_LIST_BYTES = 64 * 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
const MAX_LIST_AGE = 30;
const ORDER = ['found', 'suspicious', 'look', 'unchecked', 'none'];

const byId = (id) => document.getElementById(id);
const campaigns = JSON.parse(byId('campaigns').textContent);
let lang = /^tr\b/i.test(navigator.language) ? 'tr' : 'en';
let packages;
/** Shows the last answer again, in the language that is chosen then. */
let showAnswer = () => {};

/** Builds an element. Children that are strings become text, and empty ones are left out. */
function make(tag, attributes, ...children) {
  const element = Object.assign(document.createElement(tag), attributes);
  element.append(...children.flat().filter(Boolean));
  return element;
}

async function loadPackages() {
  const packed = Buffer.from(byId('packages').textContent, 'base64');
  const plain = await readStream(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip')), MAX_LIST_BYTES);
  return parsePackageList(plain.toString('utf8'));
}

/** A browser hands out dropped folders piece by piece. */
async function filesInEntry(entry, prefix = '') {
  const name = prefix + entry.name;
  if (entry.isFile) return [{ name, file: await new Promise((resolve, reject) => { entry.file(resolve, reject); }) }];
  const reader = entry.createReader();
  const found = [];
  for (;;) {
    const some = await new Promise((resolve, reject) => { reader.readEntries(resolve, reject); });
    if (some.length === 0) return found;
    for (const child of some) found.push(...await filesInEntry(child, `${name}/`));
    if (found.length > MAX_FILES) throw new Error(`> ${MAX_FILES}`);
  }
}

const read = async ({ name, file }) => ({ name, data: new Buffer(await file.arrayBuffer()) });

/** Archives often hold one folder with everything in it, whose name is the better one. */
function withoutOuterFolder({ name, files }) {
  const outer = files[0]?.name.split('/')[0];
  if (!outer || !files.every((file) => file.name.startsWith(`${outer}/`)) || outer.startsWith('.')) return { name, files };
  return { name: outer, files: files.map((file) => ({ ...file, name: file.name.slice(outer.length + 1) })) };
}

/** Sorts what was dropped into add-ons: each folder, each archive and each settings file is one. */
async function sortFiles(found) {
  const dropped = [];
  const unread = [];
  const loose = [];
  const folders = new Map();
  for (const one of found) {
    const { name, data } = await read(one);
    const slash = name.indexOf('/');
    if (slash > 0) {
      const folder = name.slice(0, slash);
      folders.set(folder, [...(folders.get(folder) ?? []), { name: name.slice(slash + 1), data }]);
    } else if (/\.(zip|skill|mcpb|dxt)$/i.test(name)) {
      const archive = await unzip(data);
      dropped.push(withoutOuterFolder({ name: name.replace(/\.\w+$/, ''), files: archive.files }));
      unread.push(...archive.unread.map((gap) => ({ file: gap.name, reason: gap.reason })));
    } else if (/\.(json|jsonc|toml|ya?ml)$/i.test(name)) dropped.push({ name, files: [{ name, data }] });
    else loose.push({ name, data });
  }
  for (const [name, files] of folders) dropped.push({ name, files });
  if (loose.length > 0) dropped.push({ name: loose.length === 1 ? loose[0].name : PAGE_TEXT[lang].looseFiles, files: loose });
  return { dropped: dropped.filter(({ files }) => files.length > 0), unread };
}

/** What pasted text looks like, and the ending that a file with it would have. The first match counts. */
const FORMS = [
  [/^\[+\w[\w."-]*\]+[ \t]*$|^\w[\w."-]*[ \t]*=[ \t]*[{["']/m, 'toml'],
  [/^[{["]/, 'json'],
  [/^(?:---|#+ )/, 'md'],
];

/** Pasted text is the address of an MCP server, a settings file, a document or a command. */
function sortText(text) {
  const plain = text.trim();
  let content = plain;
  if (/^https?:\/\/\S+$/.test(plain)) content = JSON.stringify({ mcpServers: { [plain.split('/')[2]]: { url: plain } } });
  // Settings are often copied without the outer brackets.
  else if (plain.startsWith('"')) content = `{${plain.replace(/,$/, '')}}`;
  const ending = FORMS.find(([form]) => form.test(content))?.[1] ?? 'sh';
  return { dropped: [{ name: PAGE_TEXT[lang].pasted, files: [{ name: `text.${ending}`, data: Buffer.from(content) }] }], unread: [], isCommand: ending === 'sh' };
}

function link(address) {
  return /^https:\/\//.test(address ?? '') ? make('a', { href: address, rel: 'noreferrer', target: '_blank' }, address) : address;
}

function showFinding(finding) {
  const t = TEXT[lang];
  const place = printable(shownPath(finding.file)) + (finding.line ? `, ${t.line} ${finding.line}` : '');
  return make('li', {}, `${finding.about[lang]} (${t.strength[finding.strength]})`, finding.detail && `: ${printable(finding.detail)}`,
    make('div', { className: 'small' }, `${place}. ${t.source}: `, link(finding.link ?? finding.source)));
}

/** One campaign that matched, with what to do for people who have already used the add-on. */
function showCampaign({ campaign, findings }) {
  const serious = findings.some((finding) => finding.strength !== 'weak');
  const steps = serious ? stepsFor(campaign, findings)?.[lang] ?? [] : [];
  return make('div', {},
    make('p', {}, make('b', {}, campaign.name), `: ${campaign.summary[lang]}`),
    make('ul', {}, findings.map(showFinding)),
    steps.length > 0 && make('details', {}, make('summary', {}, PAGE_TEXT[lang].already),
      campaign.warning && make('p', { className: 'warning' }, campaign.warning[lang]),
      make('ol', {}, steps.map((step) => make('li', {}, step))),
      make('p', {}, `${PAGE_TEXT[lang].whole} `, make('code', {}, 'npx am-i-smithed@latest'))));
}

function showItem(item) {
  const t = TEXT[lang];
  return make('li', {}, `${t.kind[item.kind]}: `, make('b', {}, printable(item.name)), `, ${t.status[item.status]}`,
    item.packages.length > 0 && make('div', { className: 'small' }, printable(item.packages.join(', '))),
    item.notChecked.map((gap) => make('div', { className: 'small' }, `${PAGE_TEXT[lang].gap}: ${t.gaps[gap]}`)));
}

function showReport(report, { dropped, unread, isCommand }) {
  const t = PAGE_TEXT[lang];
  const amount = dropped.reduce((sum, { files }) => sum + files.length, 0);
  // A command that names no package has nothing to compare, so "no known record" would mislead.
  const items = isCommand && report.verdict === 'none' ? report.items.filter((item) => item.packages.length > 0) : report.items;
  const statuses = [report.verdict, ...items.map((item) => item.status)].filter((status) => status !== 'none' || items.some((item) => item.status === 'none'));
  const verdict = ORDER.find((status) => statuses.includes(status)) ?? 'unchecked';
  const names = new Set(items.flatMap((item) => item.packages));
  const gaps = [...unread, ...report.coverage.skipped];
  return make('div', { className: `verdict ${verdict}` },
    make('h2', {}, t.verdict[verdict]),
    make('p', { className: 'small' }, items.length > 0 ? t.compared(amount, names.size) : t.nothing),
    report.results.filter(({ findings }) => findings.length > 0).map(showCampaign),
    items.length > 0 && make('ul', {}, items.map(showItem)),
    gaps.length > 0 && make('p', { className: 'small' }, `${t.unread}: ${gaps.map(({ file, reason }) => `${printable(shownPath(file))} (${reason})`).join(', ')}`));
}

/** Only one check runs at a time. The page is drawn once before it, so that it says so. */
async function run(collect) {
  const t = PAGE_TEXT[lang];
  const button = byId('check');
  if (button.disabled) return;
  button.disabled = true;
  byId('result').replaceChildren(make('p', {}, t.busy));
  try {
    const input = await collect();
    packages ??= await loadPackages();
    await new Promise((resolve) => { setTimeout(resolve, 20); });
    const report = check(input.dropped, { campaigns, packages });
    showAnswer = () => byId('result').replaceChildren(showReport(report, input));
  } catch (error) {
    showAnswer = () => byId('result').replaceChildren(make('div', { className: 'verdict unchecked' },
      make('h2', {}, PAGE_TEXT[lang].verdict.unchecked), make('p', {}, PAGE_TEXT[lang].failed(printable(error.message)))));
  }
  button.disabled = false;
  showAnswer();
  byId('result').scrollIntoView({ block: 'nearest' });
}

function showLists() {
  if (!packages) return;
  const t = PAGE_TEXT[lang];
  const age = Math.floor((Date.now() - Date.parse(packages.updated)) / DAY);
  byId('lists').replaceChildren(
    `${t.list({ npm: packages.npm.size, pypi: packages.pypi.size, updated: packages.updated })} ${campaigns.map(({ name }) => name).join(', ')}.`,
    ...(age > MAX_LIST_AGE ? [make('span', { className: 'warning' }, ` ${t.old(age)}`)] : []),
  );
}

function showLanguage() {
  const t = PAGE_TEXT[lang];
  document.documentElement.lang = lang;
  for (const element of document.querySelectorAll('[data-text]')) element.textContent = t[element.dataset.text];
  byId('paste').placeholder = t.placeholder;
  byId('language').textContent = t.other;
  showLists();
  showAnswer();
}

function listen() {
  const drop = byId('drop');
  byId('language').addEventListener('click', () => {
    lang = lang === 'tr' ? 'en' : 'tr';
    showLanguage();
  });
  byId('check').addEventListener('click', () => {
    const text = byId('paste').value;
    if (text.trim()) run(async () => sortText(text));
  });
  for (const id of ['files', 'folder']) {
    byId(id).addEventListener('change', ({ target }) => {
      const chosen = [...target.files].map((file) => ({ name: file.webkitRelativePath || file.name, file }));
      target.value = '';
      if (chosen.length > 0) run(() => sortFiles(chosen));
    });
  }
  // A file that misses the box would otherwise replace the page.
  for (const kind of ['dragover', 'drop']) document.addEventListener(kind, (event) => event.preventDefault());
  document.addEventListener('dragover', () => drop.classList.add('over'));
  for (const kind of ['dragleave', 'drop']) document.addEventListener(kind, () => drop.classList.remove('over'));
  document.addEventListener('drop', ({ dataTransfer }) => {
    const entries = [...dataTransfer.items].map((item) => item.webkitGetAsEntry?.()).filter(Boolean);
    if (entries.length > 0) run(async () => sortFiles((await Promise.all(entries.map((entry) => filesInEntry(entry)))).flat()));
  });
}

listen();
showLanguage();
loadPackages().then((lists) => {
  packages = lists;
  showLists();
}, () => {});
