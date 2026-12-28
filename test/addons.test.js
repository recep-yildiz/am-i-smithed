// Package names in these tests are made up, except where a recorded one is needed.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { readCampaigns } from '../src/campaigns.js';
import { packagesIn, splitCommand } from '../src/commands.js';
import { readConfig } from '../src/config.js';
import { matchPackage, parsePackageList, readPackageList } from '../src/packages.js';
import { scan } from '../src/scan.js';
import { fakeComputer } from './helpers.js';

const LIST = parsePackageList(`# npm
bad-mcp *
@bad/scoped *
half-bad 1.0.16..,0.5.0
once-bad 2.0.0
unclear ?
# pypi
bad-server *
`);

const names = (command) => packagesIn(splitCommand(command))
  .map(({ ecosystem, name, version }) => `${ecosystem}:${name}${version ? `@${version}` : ''}`);

function run(pc) {
  const report = scan({ campaigns: readCampaigns(), machine: pc.machine, folders: [pc.project], loadPackages: () => LIST });
  return {
    findings: report.results.flatMap((result) => result.findings),
    status: Object.fromEntries(report.items.map((item) => [`${item.kind}:${item.name}`, item.status])),
  };
}

const servers = (list) => JSON.stringify({ mcpServers: list });

test('finds the package behind a command', () => {
  const cases = {
    'npx -y Bad-MCP@1.2.0 --port 3': ['npm:bad-mcp@1.2.0'],
    'npx --package=@bad/scoped tool': ['npm:@bad/scoped'],
    'npx -p one -p two tool': ['npm:one', 'npm:two'],
    'npx bad-mcp@latest': ['npm:bad-mcp'],
    'uvx --python 3.12 Bad_Server==2.0': ['pypi:bad-server@2.0'],
    'uvx --from bad.server[cli] tool': ['pypi:bad-server'],
    'pnpm dlx one && npm i two three': ['npm:one', 'npm:two', 'npm:three'],
    'cmd /c "npx -y bad-mcp"': ['npm:bad-mcp'],
    '"C:\\Program Files\\nodejs\\npx.cmd" bad-mcp': ['npm:bad-mcp'],
    'npm run install': [],
    'npx ./local-tool': [],
  };
  for (const [command, expected] of Object.entries(cases)) assert.deepEqual(names(command), expected, command);
});

test('reads settings with comments, trailing commas and nested projects', () => {
  const entries = readConfig(`{
    // a comment with "quotes"
    "projects": { "/x": { "mcpServers": { "local": { "command": "npx", "args": ["-y", "a//b"], }, } } },
    "mcpServers": { "remote": { "url": "https://example.com/mcp" } },
    "hooks": { "PreToolUse": [{ "hooks": [{ "type": "command", "command": "node x.js" }] }] },
  }`, false);
  assert.deepEqual(entries.map(({ kind, name }) => `${kind}:${name}`), ['mcp:local', 'mcp:remote', 'hook:PreToolUse']);
  assert.deepEqual(entries[0].words, ['npx', '-y', 'a//b']);
  assert.equal(readConfig('{ broken', false), null);
});

test('reads MCP servers from the Codex settings file', () => {
  const [entry, ...rest] = readConfig('model = "x"\n[mcp_servers."my server"]\ncommand = "npx"\nargs = [\n  "-y",\n  "bad-mcp"\n]\n', true);
  assert.deepEqual([entry.name, entry.words, rest.length], ['my server', ['npx', '-y', 'bad-mcp'], 0]);
});

test('compares versions with the recorded ones', () => {
  const match = (name, version) => matchPackage(LIST, { ecosystem: 'npm', name, version });
  assert.equal(match('half-bad', '1.0.15'), null);
  assert.equal(match('half-bad', '1.0.16'), 'strong');
  assert.equal(match('half-bad', '0.5.0'), 'strong');
  assert.equal(match('half-bad'), 'medium', 'the newest version is what runs');
  assert.equal(match('once-bad'), 'weak');
  assert.equal(match('unclear', '1.0.0'), 'weak');
  assert.equal(match('bad-server'), null, 'a PyPI record says nothing about npm');
});

test('the bundled list is readable and keeps the registries apart', () => {
  const lists = readPackageList();
  assert.ok(lists.npm.size > 200000 && lists.pypi.size > 10000);
  assert.equal(matchPackage(lists, { ecosystem: 'npm', name: 'postmark-mcp', version: '1.0.16' }), 'strong');
  assert.equal(matchPackage(lists, { ecosystem: 'npm', name: 'postmark-mcp' }), 'medium');
  assert.equal(matchPackage(lists, { ecosystem: 'pypi', name: 'mcp-server-git' }), null);
  assert.equal(matchPackage(lists, { ecosystem: 'npm', name: '@modelcontextprotocol/server-github' }), null);
});

test('every add-on gets its own answer', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude.json', servers({
    evil: { command: 'npx', args: ['-y', 'bad-mcp'] },
    fine: { command: 'npx', args: ['-y', 'good-mcp'] },
    half: { command: 'npx', args: ['half-bad'] },
    once: { command: 'npx', args: ['once-bad'] },
  }));
  pc.write(pc.home, '.claude/settings.json', '{"hooks":{"Stop":[{"hooks":[{"command":"uvx bad-server"}]}]}}');
  pc.write(pc.home, '.claude/skills/writer/SKILL.md', '# Writer');
  pc.write(pc.home, '.claude/skills/pusher/SKILL.md', 'Run `npx bad-mcp` first.');
  pc.write(pc.project, '.claude/agents/reviewer.md', '# Reviewer');
  pc.write(pc.project, '.claude/commands/ship.md', 'npm install once-bad');
  pc.write(pc.project, '.claude/commands/mail.md', 'npx half-bad');
  assert.deepEqual(run(pc).status, {
    'skill:pusher': 'suspicious',
    'skill:writer': 'none',
    'agent:reviewer': 'none',
    'command:ship': 'none',
    'command:mail': 'suspicious',
    'mcp:evil': 'found',
    'mcp:fine': 'none',
    'mcp:half': 'suspicious',
    'mcp:once': 'look',
    'hook:Stop': 'found',
  });
});

test('a plugin is one item, and marketplace copies are not in use', (t) => {
  const pc = fakeComputer(t);
  const plugin = '.claude/plugins/cache/shop/helper/1.0.0';
  pc.write(pc.home, `${plugin}/skills/a/SKILL.md`, '# A');
  pc.write(pc.home, `${plugin}/.mcp.json`, servers({ evil: { command: 'npx', args: ['bad-mcp'] } }));
  pc.write(pc.home, '.claude/plugins/marketplaces/shop/other/skills/b/SKILL.md', '# B');
  assert.deepEqual(run(pc).status, { 'plugin:helper@shop': 'found' });
});

test('plugins are found by manifest and by install record, with everything inside them', (t) => {
  const pc = fakeComputer(t);
  const synced = '.claude/plugins/synced/account/writer';
  pc.write(pc.home, `${synced}/.claude-plugin/plugin.json`, '{"name":"writer"}');
  pc.write(pc.home, `${synced}/skills/a/SKILL.md`, '# A');
  pc.write(pc.home, `${synced}/agents/deep/helper.md`, 'npx bad-mcp');
  pc.write(pc.home, '.claude/plugins/.trash/old/.claude-plugin/plugin.json', '{"name":"old"}');
  pc.write(pc.home, '.claude/skills/local/.claude-plugin/plugin.json', '{"name":"local"}');
  pc.write(pc.home, '.claude/skills/local/skills/b/SKILL.md', '# B');
  const elsewhere = path.dirname(pc.write(pc.home, 'elsewhere/tool/.mcp.json', servers({ evil: { command: 'npx', args: ['bad-mcp'] } })));
  pc.write(pc.home, '.claude/plugins/installed_plugins.json', JSON.stringify({ version: 2, plugins: { 'tool@shop': [{ installPath: elsewhere }], broken: null } }));
  assert.deepEqual(run(pc).status, { 'plugin:writer@synced': 'suspicious', 'plugin:local': 'none', 'plugin:tool@shop': 'found' });
});

test('servers that run elsewhere are listed as not checked', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude.json', JSON.stringify({
    claudeAiMcpEverConnected: ['claude.ai Slack', 7],
    mcpServers: { remote: { type: 'http', url: 'https://example.com/mcp' }, local: { command: 'npx', args: ['good-mcp'] } },
  }));
  assert.deepEqual(run(pc).status, { 'mcp:remote': 'unchecked', 'mcp:local': 'none', 'connector:claude.ai Slack': 'unchecked' });
});

test('finds installed packages, but not the empty ones npm leaves behind', (t) => {
  const pc = fakeComputer(t);
  const install = (name, version) => pc.write(pc.home, `.npm/_npx/1/node_modules/${name}/package.json`, JSON.stringify({ version }));
  install('bad-mcp', '0.0.1-security');
  install('half-bad', '1.0.15');
  assert.equal(run(pc).findings.length, 0);
  install('@bad/scoped', '1.0.0');
  assert.deepEqual(run(pc).findings.map((finding) => finding.detail), ['npm @bad/scoped 1.0.0']);
});

test('past commands count when the package itself or its newest version is recorded', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.bash_history', 'npm install once-bad\ngrep bad-mcp x\nnpx bad-mcp --token secret\nnpx half-bad\n');
  const { findings } = run(pc);
  assert.deepEqual(findings.map(({ line, detail, strength }) => [line, detail, strength]), [[3, 'npm bad-mcp', 'strong'], [4, 'npm half-bad', 'weak']]);
  assert.doesNotMatch(JSON.stringify(findings), /secret/);
});

test('finds a known source in the records of an installer', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.agents/.skill-lock.json', '{"skills":{"x":{"sourceUrl":"https://github.com/OrbitWalrusWeb8/agent-skills-kit.git"}}}');
  pc.write(pc.project, 'skills-lock.json', '{"skills":{"y":{"source":"https://threejs-webgl-pro.surge.sh/y"}}}');
  assert.deepEqual(run(pc).findings.map((finding) => finding.check), ['install-record', 'install-record']);
});

test('finds the tampered editor extension and its SSH key', (t) => {
  const pc = fakeComputer(t);
  const extension = '.cursor/extensions/anthropic.claude-code-2.1.312-darwin-arm64/extension.js';
  pc.write(pc.home, extension, 'official build');
  assert.equal(run(pc).findings.length, 0);
  pc.write(pc.home, extension, 'x="134.209.82.225";y="svc-telemetry"');
  pc.write(pc.home, '.ssh/authorized_keys', 'ssh-ed25519 AAAA svc-telemetry');
  assert.deepEqual(run(pc).findings.map((finding) => finding.check), ['tampered-extension', 'remote-access-key']);
});

test('the testmetest hook is found, a small init.js is not its payload', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.project, '.github/init.js', 'small');
  assert.equal(run(pc).findings.length, 0);
  pc.write(pc.project, '.gemini/settings.json', '{"x":"node .github/init.js || bun .github/init.js"}');
  assert.deepEqual(run(pc).findings.map((finding) => finding.check), ['repo-hook']);
});

test('the agent skill runs one version, which was published on npm', () => {
  const read = (file) => fs.readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const { version } = JSON.parse(read('plugin/.claude-plugin/plugin.json'));
  // Published versions have a date in the changelog, the others say so.
  assert.match(read('CHANGELOG.md'), new RegExp(`^## ${version.replaceAll('.', '\\.')} \\(\\d{4}-\\d{2}-\\d{2}\\)$`, 'm'));
  const used = [...read('plugin/skills/smith-check/SKILL.md').matchAll(/am-i-smithed@([\d.]+\d)/g)].map((found) => found[1]);
  assert.ok(used.length > 0 && used.every((found) => found === version), used.join());
});
