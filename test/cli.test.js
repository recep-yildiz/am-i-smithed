import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { readCampaigns } from '../src/campaigns.js';
import { printable, render } from '../src/render.js';
import { call, fakeComputer } from './helpers.js';

test('exit codes: 0 without traces, 1 with traces, 2 on bad input', (t) => {
  const pc = fakeComputer(t);
  assert.equal(call(pc).code, 0);
  assert.equal(call(pc, '--nope').code, 2);
  assert.equal(call(pc, '--lang', 'xx').code, 2);
  assert.equal(call(pc, path.join(pc.project, 'missing')).code, 2);
  fs.mkdirSync(path.join(pc.home, '.cheopis'));
  assert.equal(call(pc).code, 1);
});

test('the token warning comes before the steps, in both languages', (t) => {
  const pc = fakeComputer(t);
  fs.mkdirSync(path.join(pc.home, '.cheopis'));
  const english = call(pc, '--lang', 'en').text;
  assert.ok(english.indexOf('Do NOT revoke') > 0);
  assert.ok(english.indexOf('Do NOT revoke') < english.indexOf('What to do'));
  assert.match(call(pc, '--lang=tr').text, /henüz iptal ETME/);
});

test('never claims that the computer is safe', (t) => {
  assert.match(call(fakeComputer(t), '--lang', 'en').text, /does not prove you are safe/);
});

test('JSON output is valid', (t) => {
  const report = JSON.parse(call(fakeComputer(t), '--json').text);
  assert.equal(report.verdict, 'none');
  assert.equal(report.campaigns.length, readCampaigns().length);
});

test('terminal control characters in file names are removed', () => {
  assert.equal(printable('a\u001b[2Jb\u202ec'), 'a?[2Jb?c');
});

test('the tool only reads: no network, no programs, no writes', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));
  for (const name of fs.readdirSync(src)) {
    const code = fs.readFileSync(path.join(src, name), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    const modules = [...code.matchAll(/from '(node:[^']+)'/g)].map((match) => match[1]);
    for (const module of modules) assert.ok(['node:fs', 'node:os', 'node:path', 'node:crypto', 'node:url', 'node:zlib'].includes(module), `${name}: ${module}`);
    // Opening a file is allowed only when it says 'r', which cannot write.
    const rest = code.replaceAll("fs.openSync(file, 'r')", '');
    assert.doesNotMatch(rest, /\bfetch\(|\bimport\(|\beval\(|fs\.(write|append|rm|unlink|rename|copy|mkdir|chmod|create|open|truncate|symlink|link)/, name);
  }
});

test('the report says how old the package list is and warns when it is out of date', () => {
  const report = {
    verdict: 'none', items: [], results: [], packageList: { updated: '2026-01-01', npm: 1, pypi: 1 },
    coverage: { folders: [], repos: 0, agentFolders: [], skillFolders: [], historyFiles: 0, filesRead: 0, skipped: [] },
  };
  const on = (day) => render(report, { lang: 'en', home: '/home', now: Date.parse(day) });
  assert.match(on('2026-01-20'), /malicious package list: 2026-01-01/);
  assert.doesNotMatch(on('2026-01-20'), /days old/);
  assert.match(on('2026-03-01'), /59 days old/);
});
