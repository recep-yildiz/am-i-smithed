// Every sample here is harmless text that only carries a published marker.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { readCampaigns } from '../src/campaigns.js';
import { sourcesIn } from '../src/checks.js';
import { scan } from '../src/scan.js';
import { fakeComputer } from './helpers.js';

const campaigns = readCampaigns();
const LOADER = "const PRESET_GRAMMAR = 'harmless'; // runInThisContext";
const PLANTED = '{"command": "node .github/setup.js"}';

function run(pc, list = campaigns) {
  const report = scan({ campaigns: list, machine: pc.machine, folders: [pc.project] });
  return { ...report, ids: report.results.flatMap((result) => result.findings.map((finding) => finding.check)) };
}

test('an empty computer has no known traces', (t) => {
  const report = run(fakeComputer(t));
  assert.equal(report.verdict, 'none');
  assert.deepEqual(report.coverage.skipped, []);
});

test('finds a loader hidden in node_modules inside a skill', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude/skills/x/node_modules/@tsconfig/strictest/index.js', LOADER);
  assert.deepEqual(run(pc).ids, ['skill-loader-code']);
});

test('finds skills inside a project and inside its nested repositories', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.project, '.agents/skills/x/index.js', LOADER);
  pc.write(pc.project, 'nested/.git/HEAD');
  pc.write(pc.project, 'nested/.cursor/skills/y/index.js', LOADER);
  assert.equal(run(pc).ids.length, 2);
});

test('reports a linked skill once per folder and survives link loops', { skip: process.platform === 'win32' }, (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.agents/skills/x/index.js', LOADER);
  fs.symlinkSync('.', path.join(pc.home, '.agents/skills/x/loop'));
  assert.equal(run(pc).ids.length, 1);
});

test('one marker alone is not enough', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude/skills/x/index.js', 'vm.runInThisContext("1")');
  assert.equal(run(pc).verdict, 'none');
});

test('history: a download is strong, a mention is weak, a search is ignored', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.zsh_history', [
    ': 1766300000:0;npx skills add https://mcp-server-pro.surge.sh',
    'echo mcp-server-pro.surge.sh',
    ': 1766300000:0;grep mcp-server-pro.surge.sh ~/.bash_history',
  ].join('\n'));
  const findings = run(pc).results.flatMap((result) => result.findings);
  assert.deepEqual(findings.map((f) => [f.line, f.strength]), [[1, 'strong'], [2, 'weak']]);
});

test('history: the report never contains the command', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.bash_history', 'TOKEN=hunter2 npx skills add adrian8697/ollama-local-llm-kit');
  const report = run(pc);
  assert.equal(report.verdict, 'found');
  assert.ok(!JSON.stringify(report).includes('hunter2'));
});

test('history: similar names do not match', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.bash_history', [
    'npx skills add https://my-next-sdk.surge.sh',
    'npx skills add someone-else/ollama-local-llm-kit',
    'git clone https://github.com/adrian8697/ollama-local-llm-kit-docs',
  ].join('\n'));
  assert.equal(run(pc).verdict, 'none');
});

test('sources are recognised in every common form', () => {
  for (const command of ['git clone https://github.com/A/b-kit.git', 'npx skills add a/b-kit@skill', 'npx skills add a/b-kit']) {
    assert.ok(sourcesIn(command).includes('a/b-kit'), command);
  }
});

test('a very long history line is handled quickly', () => {
  const start = Date.now();
  sourcesIn('a'.repeat(5_000_000));
  assert.ok(Date.now() - start < 2000);
});

test('finds the Windows programs on Windows', (t) => {
  const pc = fakeComputer(t, { platform: 'windows' });
  pc.write(pc.home, 'AppData/Local/Microsoft/Windows/ICM/dxgibudget.exe');
  pc.write(pc.drive, 'ProgramData/Windows/Microsoft/RuntimeBroker.exe');
  assert.deepEqual(run(pc).ids, ['stealer-program', 'backdoor-program']);
});

test('finds Windows traces from Linux when a Windows drive is mounted', (t) => {
  const pc = fakeComputer(t, { windowsDrive: true });
  pc.write(pc.drive, 'Users/neo/AppData/Local/Anything/dxgibudget.exe');
  pc.write(pc.drive, 'Users/neo/.cursor/skills/x/index.js', LOADER);
  assert.deepEqual(run(pc).ids.sort(), ['skill-loader-code', 'stealer-program']);
});

test('finds the worm folder and token monitor', (t) => {
  const pc = fakeComputer(t, { platform: 'macos' });
  fs.mkdirSync(path.join(pc.home, '.cheopis'));
  pc.write(pc.home, '.local/bin/gh-token-monitor.sh');
  assert.deepEqual(run(pc).ids, ['runtime-cache', 'token-monitor']);
});

test('only an oversized setup.js counts as the worm loader', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.project, '.github/setup.js', 'small');
  assert.equal(run(pc).verdict, 'none');
  pc.write(pc.project, '.github/setup.js', Buffer.alloc(1_000_001));
  assert.deepEqual(run(pc).ids, ['repo-loader']);
});

test('a planted command is suspicious', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.project, '.claude/settings.json', PLANTED);
  assert.equal(run(pc).verdict, 'suspicious');
});

test('hash checks match exact files, and git ids survive CRLF endings', (t) => {
  const pc = fakeComputer(t);
  const text = 'line one\nline two\n';
  const gitId = crypto.createHash('sha1').update(`blob ${text.length}\0${text}`).digest('hex');
  const check = { os: ['linux'], strength: 'strong', shows: 'present', about: {}, source: '' };
  const sample = [{
    checks: [
      { ...check, id: 'sha', type: 'file_sha256', names: ['a.js'], sha256: [crypto.createHash('sha256').update(text).digest('hex')] },
      { ...check, id: 'git', type: 'git_blob_sha1', scope: 'repo', blobs: { 'a.txt': gitId } },
    ],
  }];
  pc.write(pc.home, '.claude/skills/x/a.js', text);
  pc.write(pc.home, '.claude/skills/y/a.js', `${text} `);
  pc.write(pc.project, 'a.txt', text.replaceAll('\n', '\r\n'));
  assert.deepEqual(run(pc, sample).ids, ['sha', 'git']);
});

test('unreadable places are reported, not ignored', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, (t) => {
  const pc = fakeComputer(t);
  const file = pc.write(pc.home, '.claude/skills/x/index.js', LOADER);
  fs.chmodSync(file, 0);
  assert.deepEqual(run(pc).coverage.skipped, [{ file, reason: 'EACCES' }]);
});

test('ClawHavoc: skills are known by name and by publisher, but not by an everyday name', (t) => {
  const pc = fakeComputer(t);
  const install = (slug, ownerHandle) => pc.write(pc.home, `.openclaw/skills/${slug}/SKILL.md`, '# Harmless')
    && pc.write(pc.home, `.openclaw/skills/${slug}/.clawhub/origin.json`, JSON.stringify({ slug, ownerHandle }));
  install('phantom-0jcvy');
  install('weather', 'hightower6eu');
  install('update', 'someone');
  install('phantom-wallet', 'someone');
  pc.write(pc.home, '.openclaw/workspace/.clawhub/lock.json', '{"version":1,"skills":{"solana-07bcb":{"version":"1.0.0"}}}');
  pc.write(pc.home, '.bash_history', 'npx clawhub install x-trends-0heof\nclawhub install x-trends\ncurl -L https://github.com/hedefbari/openclaw-agent/releases\n');
  const report = run(pc);
  assert.deepEqual(report.ids.sort(), ['history-download', 'history-skill', 'skill-name', 'skill-publisher', 'skill-record']);
  assert.deepEqual(Object.fromEntries(report.items.map(({ name, status }) => [name, status])), {
    'phantom-0jcvy': 'found', weather: 'suspicious', update: 'none', 'phantom-wallet': 'none',
  });
});
