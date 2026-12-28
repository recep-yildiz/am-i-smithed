// The rules for text in files, commits and pull requests.
import assert from 'node:assert/strict';
import test from 'node:test';
import { problemsOfCommit, problemsOfFiles, problemsOfText } from '../scripts/check-text.js';

// Put together here, so that this file follows the rules itself.
const at = (name, host) => `${name}@${host}`;
const NOREPLY = at('1+someone', 'users.noreply.github.com');

test('every file follows the rules for text', () => {
  assert.deepEqual(problemsOfFiles(), []);
});

test('typographic characters, tool lines and personal data are refused', () => {
  const refused = [
    'one \u2014 two', '1\u20132', '\u201cquoted\u201d', 'it\u2019s', 'more\u2026', 'a \u2192 b',
    `Generated ${'with'} [Claude Code](https://example.com)`, `_Generated ${'by'} Codex_`, `Assisted-${'by'}: Copilot`,
    `Co-Authored-${'By'}: Claude <${at('noreply', 'anthropic.com')}>`, `https://claude.ai/${'code'}/session_1`,
    `Write to ${at('someone', 'gmail.com')}`, `/Users/${'ada'}/work`, `C:\\Users\\${'ada'}\\work`,
  ];
  for (const text of refused) assert.equal(problemsOfText('x', `fine\n${text}`).length > 0, true, text);
  assert.match(problemsOfText('x', `fine\n${refused[0]}`)[0], /^x, line 2: /);
});

test('names of agents, Turkish and public addresses are fine', () => {
  const fine = ['Works in Claude Code, Codex and Cursor - and more', 'Güçlü iz: ığşçöü', `git clone ${at('git', 'github.com')}:a/b`, NOREPLY, 'npx pnpm@12.30.1', '~/.claude/skills'];
  for (const text of fine) assert.deepEqual(problemsOfText('x', text), [], text);
});

test('a commit needs a noreply address, and the message does not repeat a private one', () => {
  const commit = { id: '0123456789', author: NOREPLY, committer: at('noreply', 'github.com'), message: 'Add a check' };
  assert.deepEqual(problemsOfCommit(commit), []);
  const problems = problemsOfCommit({ ...commit, author: at('ada', 'gmail.com') });
  assert.equal(problems.length, 1);
  assert.equal(problems[0].includes('ada'), false);
});
