// Agents that this tool has never heard of are recognised by what their folder holds.
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { parsePackageList } from '../src/packages.js';
import { scan } from '../src/scan.js';
import { parseToml } from '../src/toml.js';
import { call, fakeComputer } from './helpers.js';

const LIST = parsePackageList('# updated 2026-01-01\n# npm\nbad-mcp *\n');
const BAD_SERVER = '{"mcpServers":{"x":{"command":"npx","args":["bad-mcp"]}}}';
const run = (pc) => scan({ campaigns: [], machine: pc.machine, folders: [pc.project], loadPackages: () => LIST });
const summary = (report) => report.items.map(({ kind, name }) => `${kind}:${name}`).sort();

test('an unknown agent is found by its skills or by its MCP servers', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.future-agent/skills/a/SKILL.md', '# A');
  pc.write(pc.home, '.future-agent/commands/deploy.md', 'npx bad-mcp');
  pc.write(pc.home, '.config/later/mcp.json', BAD_SERVER);
  pc.write(pc.project, '.next-year/config.toml', '[mcp_servers.y]\ncommand = "npx"\nargs = ["bad-mcp"]');
  const report = run(pc);
  assert.deepEqual(summary(report), ['command:deploy', 'mcp:x', 'mcp:y', 'skill:a']);
  assert.deepEqual(report.coverage.agentFolders, ['.future-agent', '.next-year', 'later']);
  assert.match(call(pc, '--lang', 'en').text, /agent folders: \.future-agent, \.next-year, later/);
});

test('folders of other programs are neither listed nor reported', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.other/config.json', '{"broken":');
  pc.write(pc.home, '.other/commands/x.md', 'npx bad-mcp');
  pc.write(pc.home, '.config/thing/settings.json', '{"hooks":{"a":{"command":"npx bad-mcp"}}}');
  const { items, coverage } = run(pc);
  assert.deepEqual([items, coverage.agentFolders, coverage.skipped], [[], [], []]);
});

test('extensions of editors for VS Code, such as Cline, bring their own MCP settings', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.config/Code/User/globalStorage/someone.agent/settings/cline_mcp_settings.json', BAD_SERVER);
  assert.deepEqual(summary(run(pc)), ['mcp:x']);
});

test('YAML settings are searched for commands and named as a gap', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.yaml-agent/skills/a/SKILL.md', '# A');
  pc.write(pc.project, '.yaml-agent/mcp.yml', 'extensions:\n  x:\n    type: stdio\n    cmd: npx\n    timeout: 3\n    args:\n      - -y\n      - "bad-mcp"\n');
  const file = pc.write(pc.home, '.yaml-agent/config.yaml', 'mcp_servers:\n  x:\n    command: npx\n    args: ["-y", "bad-mcp"]\n');
  const report = run(pc);
  assert.deepEqual(summary(report), ['mcp:config.yaml', 'mcp:mcp.yml', 'skill:a']);
  assert.ok(report.coverage.skipped.some((gap) => gap.file === file));
});

test('a skill that is a single file is an add-on too', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.kimi-code/skills/short.md', 'npx bad-mcp');
  pc.write(pc.home, '.kimi-code/skills/README.md', '# About');
  pc.write(pc.home, '.kimi-code/skills/long/SKILL.md', '# Long');
  pc.write(pc.home, '.kimi-code/skills/long/more.md', '# More');
  assert.deepEqual(summary(run(pc)), ['skill:long', 'skill:short']);
});

test('Kimi Code: plugins from its record and extra skill folders are checked', (t) => {
  const pc = fakeComputer(t);
  const plugin = path.join(pc.home, 'work/plugin');
  pc.write(plugin, 'kimi.plugin.json', '{"name":"helper","mcpServers":{"s":{"command":"node","args":["${KIMI_PLUGIN_ROOT}/s.js"]}}}');
  pc.write(plugin, 's.js', 'import "bad-mcp";');
  pc.write(pc.home, '.kimi-code/plugins/installed.json', JSON.stringify({ version: 1, plugins: [{ id: 'helper', root: plugin }, null, { id: 'x', root: 'relative' }] }));
  pc.write(pc.home, '.kimi-code/config.toml', 'extra_skill_dirs = ["~/team"]\n[[hooks]]\nevent = "Stop"\ncommand = "npx bad-mcp"\n[[hooks]]\nevent = "PreToolUse"\ncommand = "echo ok"\n');
  pc.write(pc.home, 'team/a/SKILL.md', '# A');
  const { items } = run(pc);
  assert.deepEqual(items.map(({ kind, name }) => `${kind}:${name}`).sort(), ['hook:hooks', 'hook:hooks', 'plugin:helper', 'skill:a']);
  assert.deepEqual(items.filter(({ packages }) => packages.includes('npm:bad-mcp')).map(({ kind }) => kind).sort(), ['hook', 'plugin']);
});

for (const [folder, manifest] of [['.qwen', 'qwen-extension.json'], ['.gemini', 'gemini-extension.json']]) {
  test(`${manifest}: an extension is one add-on`, (t) => {
    const pc = fakeComputer(t);
    pc.write(pc.home, `${folder}/extensions/demo/${manifest}`, '{"name":"demo","mcpServers":{"s":{"command":"node","args":["${extensionPath}/s.js"]}}}');
    pc.write(pc.home, `${folder}/extensions/demo/s.js`, 'import "bad-mcp";');
    pc.write(pc.home, `${folder}/extensions/demo/skills/a/SKILL.md`, '# A');
    const { items } = run(pc);
    assert.deepEqual(items.map(({ kind, name, notChecked }) => [kind, name, notChecked]), [['plugin', 'demo', []]]);
    assert.deepEqual(items[0].packages, ['npm:bad-mcp']);
  });
}

test('TOML is read in every form that can name a server or a hook', () => {
  const plain = (text) => JSON.parse(JSON.stringify(parseToml(text)));
  const server = { mcp_servers: { x: { command: 'npx', args: ['bad-mcp'] } } };
  for (const text of [
    '[mcp_servers.x]\ncommand = "npx"\nargs = ["bad-mcp"]',
    'mcp_servers = { x = { command = "npx", args = [ "bad-mcp" ] } }',
    'mcp_servers.x.command = "npx" # why\nmcp_servers . "x" . args = [\n  # a comment, with "quotes" ]\n  \'bad-mcp\',\n]',
    '[mcp_servers]\nx.command = """\nn\\\n   px"""\nx.args = [\'\'\'bad-mcp\'\'\']\n',
    'nonsense\n= 1\n[mcp_servers.x]\nenabled = true\ncommand = "\\u006epx"\nargs = [12, "bad-mcp"]\n[broken\n"open = 1',
  ]) assert.deepEqual(plain(text), server, text);
  assert.deepEqual(plain('[[a]]\nb = "1"\n[a.c]\nd = "2"\n[[a]]\nb = "3"'), { a: [{ b: '1', c: { d: '2' } }, { b: '3' }] });
  assert.deepEqual(plain('[projects."C:\\\\work"]\nx = "y"'), { projects: { 'C:\\work': { x: 'y' } } });
  assert.equal({}.polluted, undefined, parseToml('[__proto__]\npolluted = "yes"'));
});

test('TOML that is made to keep the reader busy is read in time', () => {
  const started = Date.now();
  for (const piece of ['[', '{', '"', '"""\\', "'''", 'a.', 'a={', 'a=[', '[[a]]\n', 'a="', ' \t', '#', '\\', 'a=[1,', '=']) {
    try {
      parseToml(piece.repeat(200000));
    } catch (error) {
      assert.ok(error instanceof RangeError, piece);
    }
  }
  assert.ok(Date.now() - started < 5000, `${Date.now() - started} ms`);
});
