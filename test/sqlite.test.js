// Newer agents keep their project list in a SQLite database.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';
import { Coverage } from '../src/files.js';
import { scan } from '../src/scan.js';
import { readColumn } from '../src/sqlite.js';
import { fakeComputer } from './helpers.js';

/** Made with SQLite: tables "project" (one row) and "session" (20 rows on several pages, one of them long). */
const DATABASE = zlib.gunzipSync(Buffer.from(
  'H4sIAAAAAAAC/+2WP2/TQBjG7/WfJC0JJoB1Q4RyW0GkNJf/2RJKBlAlaMlaRS65Ijeu3ToOuCNCTBU7A2x8BSY+AQsDXwIxsiFVSNxdDIRDghURP7J1599zuovvfS7J/e0tN2JkPwgPnYjUkYYAUI'
  + '8QhJDO7yz6KY3fxsIzoL9LRzdevSjAF975iuAA3vHm39FEz+JSCZ6sR86ex6ZsOnUDP2mMzZ1Bfzggw/7NrQFJILnqjknE4qhC/IBvm+iSMdt3Zl5E1pzK3lqFjN2QPYiC8GTu8nHEn3netV2YL1aU'
  + 'ix2FwQEfljTaL4sl8MdiHLiHDp9wwk4q5HEQTqKQMWX6dS2D+yVArj9m8fTY41UdObMokM+jZMoRTTqitjmxBQVRSPiM+JVqGVQA3SrT3r2du3cGm8Peqqz/GeJXquWSoVsr1EzqL77r4Qxew3N4BC'
  + 'N0iiK0i26h6wvjcd4olq9QGn/XxsPAZxuU4nPSqKpG1V41rHKpq/CuvSJwR8GdZ7dzpnVqltrx/yG+ZaadFa/aUl61ZWcEbiq4aZsCNxTcsA2B6wqu27rANQXXbE3g36pkg8CLNeKfL5MXhY1TLZ/m'
  + 'sWiL3/88P+bwCT7A2/T8L9H5F7gq6p+DDoKP8B7ewEt4yv+lb3OQ6o/Cl2Xm1WzTLr4kDTXdtIMvSqOtGm1clIYaEtrCF6ShxoQ2sSUNNSi0gc9LQ40KreOCNNSw0No3p17u5wAOAAA=',
  'base64',
));
const { DatabaseSync } = await import('node:sqlite').catch(() => ({}));
const loadPackages = () => ({ updated: '2026-01-01', npm: new Map(), pypi: new Map() });

function read(file, table, column) {
  const coverage = new Coverage();
  return { values: readColumn(file, table, column, coverage), skipped: [...coverage.skipped.values()] };
}

test('a column is read from every page of a table', (t) => {
  const pc = fakeComputer(t);
  const file = pc.write(pc.home, 'x.db', DATABASE);
  assert.deepEqual(read(file, 'project', 'worktree'), { values: ['@PROJECT@'], skipped: [] });
  const { values } = read(file, 'session', 'directory');
  assert.deepEqual(values.sort(), Array.from({ length: 20 }, (_, index) => `/gone/${index}`).sort());
});

test('missing, damaged and unknown databases do not stop the check', (t) => {
  const pc = fakeComputer(t);
  const file = (data) => pc.write(pc.home, 'x.db', data);
  assert.deepEqual(read(path.join(pc.home, 'none.db'), 'project', 'worktree'), { values: [], skipped: [] });
  assert.deepEqual(read(file('hello'), 'project', 'worktree').skipped, ['unknown format']);
  assert.deepEqual(read(file(DATABASE), 'project', 'folder').skipped, ['unknown format']);
  for (let end = 100; end < DATABASE.length; end += 97) read(file(DATABASE.subarray(0, end)), 'session', 'directory');
  const looping = Buffer.from(DATABASE);
  for (let at = 512; at < looping.length; at += 1) if (looping[at] > 3) looping[at] = 5;
  assert.equal(read(file(looping), 'session', 'directory').values.length, 0);
});

const PLACES = {
  Codex: ['.codex/state_5.sqlite', 'threads', 'cwd'],
  OpenCode: ['.local/share/opencode/opencode.db', 'session', 'directory'],
};

for (const [agent, [place, table, column]] of Object.entries(PLACES)) {
  test(`${agent}: projects are found in its database, also before the log is merged`, { skip: !DatabaseSync }, (t) => {
    const pc = fakeComputer(t);
    const file = pc.write(pc.home, place);
    const database = new DatabaseSync(file);
    database.exec(`PRAGMA journal_mode = WAL; CREATE TABLE project (id TEXT, worktree TEXT); CREATE TABLE ${table} (id TEXT PRIMARY KEY, ${column} TEXT)`);
    database.prepare(`INSERT INTO ${table} VALUES (?, ?)`).run('1', pc.project);
    assert.ok(fs.statSync(`${file}-wal`).size > 0);
    const { coverage } = scan({ campaigns: [], machine: pc.machine, folders: [], loadPackages });
    database.close();
    assert.deepEqual([coverage.projects.folders, coverage.projects.byAgent, coverage.skipped], [[pc.project], { [agent]: 1 }, []]);
  });
}
