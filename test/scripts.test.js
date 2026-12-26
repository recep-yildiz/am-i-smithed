// The scripts behind the daily list, the release and the check of public reports.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import zlib from 'node:zlib';
import { parsePackageList, readPackageList } from '../src/packages.js';
import { problemsOf } from '../scripts/check-release.js';
import { plainText, readReport, tracesOf } from '../scripts/check-sources.js';
import { compareLists } from '../scripts/update-packages.js';
import { call, fakeComputer } from './helpers.js';

const list = (names, updated = '2026-01-01') => `# updated ${updated}\n# npm\n${names.map((name) => `${name} *\n`).join('')}# pypi\nother *\n`;
const many = Array.from({ length: 100 }, (_, index) => `bad-${index}`);

test('a new package list is described, and refused when too much is missing', () => {
  const before = parsePackageList(list(many));
  assert.deepEqual(compareLists(before, parsePackageList(list([...many.slice(1), 'new-one', 'new-two']))), ['npm: 101 packages, 2 new, 1 gone', 'pypi: 1 packages, 0 new, 0 gone']);
  assert.throws(() => compareLists(before, parsePackageList(list(many.slice(5)))), /5 packages would disappear/);
});

test('--package-list replaces the bundled list', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.project, '.mcp.json', '{"mcpServers":{"x":{"command":"npx","args":["my-own-bad-server"]}}}');
  const file = pc.write(pc.home, 'list.gz', zlib.gzipSync(list(['my-own-bad-server'], '2026-02-02')));
  assert.equal(call(pc, '--json').code, 0);
  const { code, text } = call(pc, '--json', '--package-list', file);
  assert.deepEqual([code, JSON.parse(text).packageList], [1, { updated: '2026-02-02', npm: 1, pypi: 1 }]);
  for (const wrong of [pc.write(pc.home, 'text.gz', 'hello'), pc.write(pc.home, 'empty.gz', zlib.gzipSync(''))]) {
    const answer = call(pc, '--package-list', wrong);
    assert.deepEqual([answer.code, /Not a package list/.test(answer.text)], [2, true]);
  }
  assert.equal(call(pc, '--package-list').code, 2);
});

test('the bundled list has a date and both registries', () => {
  const { updated, npm, pypi } = readPackageList();
  assert.match(updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(npm.size > 200000 && pypi.size > 10000);
});

test('a release needs the right tag, a date in the changelog and a fresh list', () => {
  const ready = { tag: 'v1.2.0', version: '1.2.0', changelog: '# Changelog\n\n## 1.2.0 (2026-01-10)\n', listDate: '2026-01-08', now: Date.parse('2026-01-10') };
  assert.deepEqual(problemsOf(ready), []);
  assert.equal(problemsOf({ ...ready, tag: 'v1.3.0', changelog: '## 1.2.0 (not released yet)', listDate: '2025-12-01' }).length, 3);
});

test('a report that does not exist fails, one that refuses programs is a note', async () => {
  const answer = (status, text = '') => async () => ({ status, ok: status === 200, text: async () => text });
  assert.equal((await readReport('https://example.com', answer(404))).ok, false);
  assert.deepEqual(await readReport('https://example.com', answer(403)), { ok: true, note: 'could not be read (403)' });
  const open = async (link) => ({ status: 200, ok: true, text: async () => (String(link).endsWith('.csv') ? 'bad.example' : '<a href="/list.csv">Hosts</a> evil<b>[.]example</b>') });
  assert.match((await readReport('https://example.com/post', open)).text, /evil\.example[\s\S]*bad\.example/);
  assert.equal(plainText('hxxps[:]//a[.]b'), 'https://a.b');
  assert.deepEqual(tracesOf({ sources: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] }), ['a', 'd', 'g']);
});

test('the package on npm holds the tool and nothing else', () => {
  const { files } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(files.filter((name) => /test|scripts|github/.test(name)), []);
});
