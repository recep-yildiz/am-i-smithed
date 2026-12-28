/**
 * Refuses text that does not belong in this repository: typographic characters,
 * lines that tools add to advertise themselves, and personal data.
 *
 *   node scripts/check-text.js            every file
 *   node scripts/check-text.js <range>    also the commits, for example main..HEAD
 *
 * A pull request is read from the variables PR_TITLE and PR_BODY.
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const TOOLS = '(?:claude|codex|chatgpt|openai|copilot|cursor|gemini|devin|aider|windsurf|amp|kimi|qwen)';
const RULES = [
  ['typographic dash, quote, ellipsis or arrow', /[\u2010-\u2015\u2018-\u201f\u2026\u2190-\u21ff\u2212]/u],
  ['line added by a tool', new RegExp(`(?<![a-z])(?:generated|created|written|made|assisted)[ -](?:by|with):?[ \\t]+\\[?${TOOLS}(?![a-z])`, 'i')],
  ['line added by a tool', new RegExp(`^co-authored-by:.*\\b(?:${TOOLS}|anthropic)\\b`, 'im')],
  ['link to a private session', /claude\.ai\/code\/session|chatgpt\.com\/(?:c|codex)\/|\bsession_0[0-9A-Za-z]{20}/i],
  ['home folder with a user name', /(?:\/Users\/|\/home\/|\b[A-Z]:\\+Users\\+)(?!(?:me|you|user|runner|public)\b)[\w.-]+(?=[\\/])/i],
];
const EMAIL = /[\w.%+-]+(?:\[bot\])?@(?:[a-z0-9-]+\.)+[a-z]{2,}/gi;
const PUBLIC_EMAIL = /@users\.noreply\.github\.com$|^noreply@github\.com$|^git@|@(?:[a-z0-9-]+\.)*example\.(?:com|org|net)$/i;

/** Hides the found address, because the log of a public repository is public too. */
const personalEmail = (text) => (text.match(EMAIL) ?? []).some((email) => !PUBLIC_EMAIL.test(email));

/**
 * @param {string} place where the text is from, for the message
 * @param {string} text
 * @returns {string[]} what has to be changed
 */
export function problemsOfText(place, text) {
  return text.split('\n').flatMap((line, index) => {
    const found = RULES.filter(([, pattern]) => pattern.test(line)).map(([name]) => name);
    if (personalEmail(line)) found.push('personal e-mail address');
    return [...new Set(found)].map((name) => `${place}, line ${index + 1}: ${name}`);
  });
}

/** @returns {string[]} problems of the author, committer and message of one commit */
export function problemsOfCommit({ id, author, committer, message }) {
  const place = `commit ${id.slice(0, 7)}`;
  const people = Object.entries({ author, committer }).filter(([, email]) => !PUBLIC_EMAIL.test(email));
  return [
    ...people.map(([role]) => `${place}: the ${role} has a personal e-mail address. Use the noreply address from https://github.com/settings/emails`),
    ...problemsOfText(place, message),
  ];
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 28 });

/** @returns {string[]} problems of every text file that git knows */
export function problemsOfFiles() {
  const root = new URL('../', import.meta.url);
  const files = execFileSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean);
  return files.flatMap((file) => {
    const url = new URL(file.split('/').map(encodeURIComponent).join('/'), root);
    const bytes = fs.existsSync(url) ? fs.readFileSync(url) : Buffer.alloc(0);
    return bytes.includes(0) ? [] : problemsOfText(file, bytes.toString('utf8'));
  });
}

/** @returns {string[]} problems of every commit in the range */
function problemsOfRange(range) {
  const records = git('log', '--format=%H%x00%ae%x00%ce%x00%B%x01', range, '--').split('\x01').map((record) => record.trim()).filter(Boolean);
  return records.flatMap((record) => {
    const [id, author, committer, message] = record.split('\0');
    return problemsOfCommit({ id, author, committer, message });
  });
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { PR_TITLE = '', PR_BODY = '' } = process.env;
  const problems = [
    ...problemsOfFiles(),
    ...(process.argv[2] ? problemsOfRange(process.argv[2]) : []),
    ...problemsOfText('title of the pull request', PR_TITLE),
    ...problemsOfText('text of the pull request', PR_BODY),
  ];
  problems.forEach((problem) => console.error(problem));
  process.exitCode = problems.length > 0 ? 1 : 0;
}
