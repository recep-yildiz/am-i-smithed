// Projects are found through the records that each agent keeps, not only in the current folder.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { parseJson } from '../src/config.js';
import { movedFolders } from '../src/places.js';
import { parsePackageList } from '../src/packages.js';
import { scan } from '../src/scan.js';
import { call, fakeComputer } from './helpers.js';

const LIST = parsePackageList('# updated 2026-01-01\n# npm\nbad-mcp *\n');
const BAD_SERVER = '{"mcpServers":{"x":{"command":"npx","args":["bad-mcp"]}}}';

/** A project that nobody named on the command line, with a malicious MCP server in it. */
function otherProject(pc, name = 'other') {
  const folder = path.join(path.dirname(pc.project), name);
  pc.write(folder, '.mcp.json', BAD_SERVER);
  return folder;
}

const run = (pc, options) => scan({ campaigns: [], machine: pc.machine, folders: [pc.project], loadPackages: () => LIST, ...options });
const paths = (report) => report.items.map((item) => item.path);

const SUPPORT = 'Library/Application Support';
const editor = (folder) => JSON.stringify({ folder: pathToFileURL(folder).href });
const keyed = (folder) => JSON.stringify({ projects: { [folder]: {} } });

/** Where each agent writes its projects down, and in which form. */
const RECORDS = {
  'Claude Code': ['.claude.json', keyed],
  Codex: ['.codex/config.toml', (folder) => `model = "x"\n\n[projects.${JSON.stringify(folder)}]\ntrust_level = "trusted"\n`],
  'Codex, single quotes': ['.codex/config.toml', (folder) => `[projects.'${folder}']\ntrust_level = "trusted"\n`],
  'Gemini CLI': ['.gemini/projects.json', (folder) => JSON.stringify({ projects: { [folder]: 'other' } })],
  'Gemini CLI, trusted folders': ['.gemini/trustedFolders.json', (folder) => JSON.stringify({ [folder]: 'TRUST_FOLDER' })],
  OpenCode: ['.local/share/opencode/storage/project/1.json', (folder) => JSON.stringify({ id: '1', worktree: folder })],
  'OpenCode, sessions': ['.local/share/opencode/storage/session/1/ses_1.json', (folder) => JSON.stringify({ directory: folder })],
  OpenClaw: ['.openclaw/openclaw.json', (folder) => `{ agents: { entries: { coder: { cwd: ${JSON.stringify(folder)} } } } }`],
  'Kimi Code': ['.kimi-code/projects.json', (folder) => JSON.stringify({ schema_version: 2, projects: { wd_1: { root: folder, name: 'other' } } })],
  'Qwen Code': ['.qwen/projects/-other/chats/1.cwd.json', (folder) => JSON.stringify({ version: 1, cwd: folder })],
  'VS Code': [`${SUPPORT}/Code/User/workspaceStorage/a1/workspace.json`, editor],
  Cursor: ['.config/Cursor/User/workspaceStorage/a1/workspace.json', editor],
  'An editor that is made later': ['.config/An editor that is made later/User/workspaceStorage/a1/workspace.json', editor],
  Windsurf: ['AppData/Roaming/Windsurf/User/workspaceStorage/a1/workspace.json', editor],
};

for (const [name, [file, contents]] of Object.entries(RECORDS)) {
  test(`${name}: its projects are checked`, (t) => {
    const pc = fakeComputer(t);
    const folder = otherProject(pc, 'other project');
    pc.write(pc.home, file, contents(folder));
    const report = run(pc);
    assert.deepEqual(paths(report), [path.join(folder, '.mcp.json')]);
    assert.deepEqual(report.coverage.projects.byAgent, { [name.split(',')[0]]: 1 });
  });
}

test('a project that several agents remember is checked once', (t) => {
  const pc = fakeComputer(t);
  const folder = otherProject(pc);
  pc.write(pc.home, '.claude.json', JSON.stringify({ projects: { [folder]: {}, [pc.project]: {} } }));
  pc.write(pc.home, '.gemini/projects.json', JSON.stringify({ projects: { [folder]: 'other' } }));
  const report = run(pc);
  assert.equal(report.items.length, 1);
  assert.equal(report.coverage.repos, 2);
  assert.deepEqual(report.coverage.projects.byAgent, { 'Claude Code': 2, 'Gemini CLI': 1 });
});

test('the home folder, the top of a disk and folders that are gone are not projects', (t) => {
  const pc = fakeComputer(t);
  const gone = path.join(pc.home, 'gone');
  pc.write(pc.home, '.claude.json', JSON.stringify({ projects: { [pc.home]: {}, [path.parse(pc.home).root]: {}, [gone]: {}, relative: {} } }));
  pc.write(pc.home, '.config/Code/User/workspaceStorage/a/workspace.json', '{"folder":"vscode-remote://ssh-remote%2Bbox/srv/x"}');
  const { projects, repos } = run(pc).coverage;
  assert.deepEqual([projects.folders, projects.missing, repos], [[], 1, 1]);
});

test('every folder of an editor workspace is checked', (t) => {
  const pc = fakeComputer(t);
  const [first, second] = [otherProject(pc, 'first'), otherProject(pc, 'second')];
  const list = pc.write(path.dirname(first), 'all.code-workspace', `{ "folders": [{ "path": "first" }, ${JSON.stringify({ uri: pathToFileURL(second).href })}] }`);
  pc.write(pc.home, '.config/Code/User/workspaceStorage/a/workspace.json', JSON.stringify({ workspace: pathToFileURL(list).href }));
  assert.deepEqual(run(pc).coverage.projects.folders, [first, second]);
});

test('settings of OpenClaw in several files are named as a gap', (t) => {
  const pc = fakeComputer(t);
  const file = pc.write(pc.home, '.openclaw/openclaw.json', '{ mcp: { $include: "./mcp.json5" } }');
  assert.deepEqual(run(pc).coverage.skipped.map((gap) => gap.file), [file]);
});

test('damaged records are named and do not stop the check', (t) => {
  const pc = fakeComputer(t);
  const file = pc.write(pc.home, '.gemini/projects.json', '{"projects":');
  pc.write(pc.home, '.gemini/trustedFolders.json', '[null, 1]');
  pc.write(pc.home, '.claude.json', '{"projects":["x"]}');
  assert.deepEqual(run(pc).coverage.skipped, [{ file, reason: 'not valid' }]);
});

test('--here leaves the other projects out', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude.json', keyed(otherProject(pc)));
  assert.deepEqual(paths(run(pc, { here: true })), []);
  assert.equal(JSON.parse(call(pc, '--here', '--json').text).coverage.projects, null);
});

test('folders of other projects are listed with --details only, and never in --json', (t) => {
  const pc = fakeComputer(t);
  const folder = path.join(path.dirname(pc.project), 'secret-client');
  fs.mkdirSync(folder);
  pc.write(pc.home, '.claude.json', keyed(folder));
  const shown = (...args) => call(pc, ...args).text.includes('secret-client');
  assert.deepEqual([shown(), shown('--json'), shown('--details')], [false, false, true]);
});

test('Windows paths are followed from Linux inside Windows', { skip: process.platform === 'win32' }, (t) => {
  const pc = fakeComputer(t, { windowsDrive: true });
  pc.write(pc.drive, 'work/app/.mcp.json', BAD_SERVER);
  pc.write(pc.drive, 'Users/someone/.claude.json', keyed('C:\\work\\app'));
  assert.deepEqual(paths(run(pc)), [path.join(pc.drive, 'work/app/.mcp.json')]);
});

test('settings folders that were moved are followed', (t) => {
  const base = fakeComputer(t);
  const at = (name) => path.join(base.project, name);
  const env = {
    CLAUDE_CONFIG_DIR: at('claude'), CODEX_HOME: at('codex'), GEMINI_CLI_HOME: at('gemini'), OPENCLAW_STATE_DIR: at('claw'), XDG_CONFIG_HOME: at('config'), XDG_DATA_HOME: at('data'),
  };
  const pc = { ...base, machine: { ...base.machine, moved: movedFolders(env) } };
  const folder = otherProject(pc);
  pc.write(base.project, 'claude/.claude.json', keyed(folder));
  pc.write(base.project, 'data/opencode/storage/project/1.json', JSON.stringify({ worktree: folder }));
  const expected = [
    pc.write(base.project, 'claude/skills/a/SKILL.md', '# A'), pc.write(base.project, 'codex/skills/b/SKILL.md', '# B'),
    pc.write(base.project, 'gemini/.gemini/skills/c/SKILL.md', '# C'), pc.write(base.project, 'claw/workspace/skills/d/SKILL.md', '# D'),
    pc.write(base.project, 'config/opencode/skill/e/SKILL.md', '# E'),
  ].map((file) => path.dirname(file));
  const report = run(pc);
  assert.deepEqual(paths(report).sort(), [...expected, path.join(folder, '.mcp.json')].sort());
  assert.deepEqual(report.coverage.projects.byAgent, { 'Claude Code': 1, OpenCode: 1 });
});

test('OpenClaw: servers, workspaces and extra skill folders in its settings are checked', (t) => {
  const pc = fakeComputer(t);
  const workspace = path.join(path.dirname(pc.project), 'claw-space');
  pc.write(workspace, 'skills/group/a/SKILL.md', '# A');
  pc.write(pc.home, 'more/b/SKILL.md', '# B');
  pc.write(pc.home, '.openclaw/openclaw.json', `{
    // OpenClaw allows comments, names without quotes and a last comma
    agents: { defaults: { workspace: ${JSON.stringify(workspace)} } },
    skills: { load: { extraDirs: ['~/more'] } },
    mcp: { servers: { 'my-server': { command: 'npx', args: ['-y', 'bad-mcp'], url: undefined_name } } },
  }`.replace(', url: undefined_name', ''));
  const items = Object.fromEntries(run(pc).items.map(({ kind, name }) => [name, kind]));
  assert.deepEqual(items, { a: 'skill', b: 'skill', 'my-server': 'mcp' });
});

test('ClawHub: the report says where a skill was installed from', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.openclaw/skills/weather/SKILL.md', '# Weather');
  pc.write(pc.home, '.openclaw/skills/weather/.clawhub/origin.json', '{"version":1,"registry":"https://clawhub.ai","slug":"weather","ownerHandle":"someone","installedVersion":"1.2.0","installedAt":1}');
  assert.equal(run(pc).items[0].installedFrom, 'ClawHub someone/weather 1.2.0');
  assert.match(call(pc, '--details', '--lang', 'en').text, /installed from: ClawHub someone\/weather 1\.2\.0/);
});

test('loose JSON keeps the text inside strings', () => {
  assert.deepEqual(parseJson(`{ a: 'it\\'s "x"', "u": "http://x/y: z", b: [1, 2,], /* c: 1 */ $d: true }`), { a: 'it\'s "x"', u: 'http://x/y: z', b: [1, 2], $d: true });
});
