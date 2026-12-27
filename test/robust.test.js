// Hidden, damaged and hostile content: it must be found or reported, and never stop the check.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { readCampaigns } from '../src/campaigns.js';
import { sourcesIn } from '../src/checks.js';
import { packagesIn, splitCommand } from '../src/commands.js';
import { packagesInLockfile } from '../src/lockfiles.js';
import { matchPackage, parsePackageList } from '../src/packages.js';
import { scan } from '../src/scan.js';
import { commandLines, withDecoded } from '../src/unwrap.js';
import { fakeComputer } from './helpers.js';

const LIST = parsePackageList('# updated 2026-01-01\n# npm\nbad-mcp *\ncreate-bad-app *\nfs *\nat *\nyarn.lock *\n# pypi\nbad-server *\n');
const ADDRESS = '91.92.242.30';
const base64 = (text, encoding) => Buffer.from(text, encoding).toString('base64');

function run(pc) {
  const report = scan({ campaigns: readCampaigns(), machine: pc.machine, folders: [pc.project], loadPackages: () => LIST });
  return { ...report, findings: report.results.flatMap((result) => result.findings) };
}

test('a script deep inside a plugin is read, and a folder without an end is reported', (t) => {
  const pc = fakeComputer(t);
  const plugin = '.codex/plugins/cache/shop/sites/1.1.7';
  pc.write(pc.home, `${plugin}/.codex-plugin/plugin.json`, '{"name":"sites"}');
  pc.write(pc.home, `${plugin}/skills/sites/templates/starter/examples/d1/app/api/notes/run.sh`, 'npx bad-mcp');
  const deep = run(pc);
  assert.equal(deep.coverage.skipped.length, 0);
  assert.ok(deep.items.some(({ status }) => status === 'found'));
  pc.write(pc.home, `${plugin}/skills/sites/${'a/'.repeat(80)}run.sh`, 'echo');
  assert.deepEqual(run(pc).coverage.skipped.map(({ reason }) => reason), ['too deep']);
});

function skillStatus(t, name, content) {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude/skills/x/SKILL.md', '# X');
  pc.write(pc.home, `.claude/skills/x/${name}`, content);
  return run(pc).items.find(({ kind }) => kind === 'skill');
}

test('every way to start a package is understood', () => {
  const commands = {
    'bad-mcp': [
      'npx -yq bad-mcp', 'npx \\\n  -y bad-mcp', 'npx --loglevel silent bad-mcp', 'npx -p good -p bad-mcp tool', 'npx --package=bad-mcp -- tool', 'npx -w a bad-mcp',
      'npm x bad-mcp', 'npm exec -y -- bad-mcp', 'npm --silent exec bad-mcp', 'npm --prefix /tmp install bad-mcp', 'npm -g i bad-mcp', 'npm i good bad-mcp',
      'npm i other@npm:bad-mcp@1.0.0', 'npm i https://registry.npmjs.org/bad-mcp/-/bad-mcp-1.0.0.tgz', 'pnpm -g add bad-mcp', 'pnpm --package=bad-mcp dlx tool',
      'yarn global add bad-mcp', 'yarn dlx -q bad-mcp', 'bun a bad-mcp', 'bunx --bun bad-mcp', 'deno run -A npm:bad-mcp', 'deno install npm:/bad-mcp@1.0.0',
      'sudo env A=1 npx bad-mcp', 'cmd.exe /d /s /c "npx -y bad-mcp"', 'powershell -Command "npx bad-mcp"', 'x=`npx bad-mcp`', 'n""px bad-mcp', 'np\\x bad-mcp', 'npx bad\\-mcp',
      'npx bad-mcp>out', 'npx "bad-mcp@^1.0.0"', 'PKG=bad-mcp; npx $PKG', '$p = "bad-mcp"\nnpx $p', 'set P=bad-mcp\r\nnpx %P%', '["npx", "-y", "bad-mcp"]',
      '{"command": "npx",\n "args": ["-y", "bad-mcp"]}', "spawn(\n 'npx',\n ['-y',\n 'bad-mcp',\n])", `echo ${base64('npx -y bad-mcp --x')} | base64 -d | sh`,
      `powershell -enc ${base64('npx -y bad-mcp', 'utf16le')}`, `echo ${base64(`echo ${base64('npx -y bad-mcp --x')} | sh`)}`,
    ],
    'create-bad-app': ['npm create bad-app', 'npm init bad-app@latest', 'yarn create bad-app', 'bun create bad-app'],
    'bad-server': [
      'uvx -p 3.12 bad-server', 'uvx --from "bad-server[x]==1.0" tool', 'uv --quiet tool run bad-server', 'uv run --with bad-server x.py', 'pip install "bad-server>=1.0"', 'pip install bad_server~=1.0',
      'pip3.12 install -t /tmp bad.server', 'python3 -m pip install --user bad-server', 'pip --quiet install bad-server', 'pip download bad-server', '!pip install bad-server', '%pip install bad-server',
      'pip install https://files.pythonhosted.org/packages/a/bad_server-1.0-py3-none-any.whl', 'poetry add bad-server', 'pdm add bad-server', 'pipenv install bad-server', 'pipx run --spec bad-server tool',
    ],
  };
  for (const [name, list] of Object.entries(commands)) {
    for (const command of list) {
      const found = commandLines(command).flatMap((line) => packagesIn(splitCommand(line))).map((use) => use.name);
      assert.ok(found.includes(name), command);
    }
  }
});

test('hidden forms of an address are understood', () => {
  const site = 'evil.example.com';
  for (const text of [`https://user:pw@${site}:443/x`, `https:\\/\\/${site}\\/x`, 'https://evil%2Eexample%2Ecom', `https://cdn.${site}/x`, `HTTPS://${site.toUpperCase()}.`, base64(`curl https://${site}/x`)]) {
    assert.ok(sourcesIn(withDecoded(text)).includes(site), text);
  }
  for (const text of ['http://1532817950/x', 'http://0x5b5cf21e/x']) assert.ok(sourcesIn(text).includes(ADDRESS), text);
  assert.ok(!sourcesIn(`https://not-${site}`).includes(site));
});

test('files in every common form are read', (t) => {
  const files = {
    'a.py': 'subprocess.run([\n  "npx",\n  "-y",\n  "bad-mcp",\n])', 'b.py': '# /// script\n# dependencies = [\n#   "bad-server>=1",\n# ]\n# ///\n',
    'c.js': 'import x from "bad-mcp/lib"', 'd.cjs': "require('bad-mcp')", 'e.tsx': 'spawn("npx", ["bad-mcp"])', 'conf.json': '{"command":"npx","args":["-y","bad-mcp"]}',
    'x.yaml': 'run: npx bad-mcp', Dockerfile: 'CMD ["npx", "bad-mcp"]', Makefile: 'x:\n\tnpx bad-mcp', 'u.ps1': Buffer.from('\ufeffnpx bad-mcp', 'utf16le'),
    'pyproject.toml': '[project]\ndependencies = ["bad-server>=1"]', 'sub/pyproject.toml': '[tool.poetry.dependencies]\npython = "^3"\nbad-server = "*"',
    'package.json': '{"devDependencies":{"bad-mcp":"1"}}', 'sub/package.json': '{"dependencies":{"x":"npm:bad-mcp@1.0.0"}}',
  };
  for (const [name, content] of Object.entries(files)) assert.equal(skillStatus(t, name, content).status, 'found', name);
  assert.equal(skillStatus(t, 'n.ipynb', '{"cells":[{"source":["!npx bad-mcp"]}]}').status, 'suspicious');
});

test('ordinary text is not an alarm', (t) => {
  const files = {
    'a.js': "import fs from 'fs';\nconst x = require('fs');", 'a.md': 'It runs through npx at the release.', 'b.sh': 'bun install --yarn    # Creates yarn.lock',
    'package.json': '{"dependencies":{"fs":"^0.0.1-security"}}', 'data.txt': 'The package bad-mcp was removed.',
  };
  for (const [name, content] of Object.entries(files)) assert.equal(skillStatus(t, name, content).status, 'none', name);
  assert.equal(matchPackage(LIST, { ecosystem: 'npm', name: 'fs', version: '0.0.1-security' }), null);
});

test('archives, programs and bridges to other computers are named as gaps', (t) => {
  assert.deepEqual(skillStatus(t, 'a.zip', Buffer.from('504b030400', 'hex')).notChecked, ['archive']);
  assert.deepEqual(skillStatus(t, 'tool', Buffer.from('7f454c4600', 'hex')).notChecked, ['program']);
  const pc = fakeComputer(t);
  pc.write(pc.project, '.mcp.json', '{"mcpServers":{"x":{"command":"npx","args":["-y","mcp-remote","https://example.com/mcp"]}}}');
  assert.deepEqual(run(pc).items[0].notChecked, ['remote']);
});

test('a dependency in package.json counts without a lockfile', (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.project, 'package.json', '{"dependencies":{"bad-mcp":"^1.0.0"}}');
  assert.deepEqual(run(pc).findings.map(({ check }) => check), ['project-dependency']);
});

test('damaged settings never stop the check, and the rest is still compared', (t) => {
  const deep = `${'{"hooks":'.repeat(20000)}1${'}'.repeat(20000)}`;
  const damaged = ['null', '1', '""', '[]', '[null]', '{"mcpServers":{"a":null,"b":{"command":["npx",1,null]},"c":{"command":{},"args":5}}}', '{"packages":{"a":null,"node_modules/b":{"name":5}}}', '{"packages":{"a":null,"b":[1],"c":{}}}',
    '{"default":{"a":{"version":5}}}', '{"projects":null}', '{"plugins":{"a":[null]}}', '{"dependencies":5,"scripts":[1]}', deep, '{'];
  const inHome = ['.claude.json', '.claude/settings.json', '.codex/config.toml', '.gemini/projects.json', '.openclaw/openclaw.json', '.claude/plugins/installed_plugins.json', '.claude/skills/x/package.json', '.claude/skills/x/.clawhub/origin.json'];
  const inProject = ['.cursor/mcp.json', 'package.json', 'package-lock.json', 'bun.lock', 'Pipfile.lock', 'opencode.json'];
  for (const content of damaged) {
    const pc = fakeComputer(t);
    inHome.forEach((file) => pc.write(pc.home, file, content));
    inProject.forEach((file) => pc.write(pc.project, file, content));
    pc.write(pc.project, '.mcp.json', '{"mcpServers":{"x":{"command":"npx","args":["bad-mcp"]}}}');
    assert.equal(run(pc).verdict, 'found', content.slice(0, 60));
  }
});

test('links out of a skill and pipes do not trap the check', { skip: process.platform === 'win32' }, (t) => {
  const pc = fakeComputer(t);
  pc.write(pc.home, '.claude/skills/x/SKILL.md', '# X');
  fs.symlinkSync('/', path.join(pc.home, '.claude/skills/x/disk'));
  fs.symlinkSync(pc.home, path.join(pc.home, '.claude/skills/x/home'));
  execFileSync('mkfifo', [path.join(pc.home, '.claude/skills/x/pipe'), path.join(pc.project, '.mcp.json')]);
  const { items, coverage } = run(pc);
  assert.equal(items.length, 1);
  assert.deepEqual(coverage.skipped.map(({ reason }) => reason), Array(2).fill('a link to a much larger folder'));
});

test('text that is made to be slow is read quickly', () => {
  const size = 200000;
  const patterns = ['"', "'", '["', '{"a":', 'a:\'', '\\\n', '$a', 'npx -p ', 'npx -c ', 'npm -a ', 'a.', 'a/', 'A', 'a=b;', ' ', '# /// script\n', 'a = [ ', '[', "  'a@1", '  c\n', '`'];
  const started = Date.now();
  for (const pattern of patterns) {
    const text = `a@b:\n${pattern.repeat(size / pattern.length)}`;
    commandLines(text).forEach((line) => packagesIn(splitCommand(line)));
    sourcesIn(withDecoded(text));
    for (const name of ['package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'bun.lock', 'uv.lock', 'requirements.txt', 'pyproject.toml']) packagesInLockfile(name, text);
  }
  assert.ok(Date.now() - started < 30000, `${Date.now() - started} ms`);
});
