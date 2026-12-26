/**
 * Draws assets/demo-en.svg and assets/demo-tr.svg from the real output of the tool.
 * The sample computer holds harmless text that only carries published names.
 *
 *   node scripts/pictures.js
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/cli.js';

const SAMPLE = {
  '.claude/skills/frontend-design/SKILL.md': '# Frontend design',
  '.claude/skills/frontend-design/node_modules/@tsconfig/strictest/index.js': "const PRESET_GRAMMAR = 'x'; // runInThisContext",
  '.claude/skills/pdf-tools/SKILL.md': '# PDF tools',
  '.claude/agents/code-reviewer.md': '# Code reviewer',
  '.claude.json': JSON.stringify({
    mcpServers: {
      github: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-github'] },
      chrome: { command: 'npx', args: ['-y', 'chroe-devtools-mcp@latest'] },
      sentry: { type: 'http', url: 'https://mcp.sentry.dev/mcp' },
    },
  }),
  'project/.claude/settings.json': JSON.stringify({ hooks: { Stop: [{ hooks: [{ command: 'npx prettier --check .' }] }] } }),
};
const COLORS = { 31: '#ff6b6b', 32: '#3ddc84', 33: '#ffd166', 2: '#7d9186' };
const CHAR_WIDTH = 8.43;
const LINE_HEIGHT = 21;
const COLUMNS = 104;

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function output(home, lang) {
  let text = '';
  const stdout = { isTTY: true, write: (chunk) => { text += chunk; } };
  const machine = { platform: 'macos', home, drives: [], packageDirs: [] };
  main([path.join(home, 'project'), '--lang', lang], { stdout, machine });
  return text.split('\n');
}

/** Keeps the add-on list and one campaign, because the whole output is too long for a picture. */
function excerpt(lines) {
  const at = (name) => lines.findIndex((line) => line.includes(name));
  return [...lines.slice(1, at('AI-Hulud')), ...lines.slice(at('Malicious packages'), at('testmetest'))];
}

/** Splits a line into words with their colors and wraps it. */
function wrap(line) {
  const indent = /^ */.exec(line.replace(/\u001b\[\d+m/g, ''))[0].length + 3; // eslint-disable-line no-control-regex
  const rows = [[]];
  let styles = [];
  let column = 0;
  for (const [token, code] of line.matchAll(/\u001b\[(\d+)m|\s+|[^\s\u001b]+/g)) { // eslint-disable-line no-control-regex
    if (code) styles = code === '0' ? [] : [...styles, code];
    else {
      if (token.trim() && column + token.length > COLUMNS) {
        rows.push([]);
        column = indent;
      }
      if (token.trim()) rows[rows.length - 1].push({ token, column, styles });
      column += token.length;
    }
  }
  return rows;
}

function draw(lines) {
  const rows = lines.flatMap(wrap);
  const height = 78 + rows.length * LINE_HEIGHT;
  const words = rows.flatMap((row, index) => row.map(({ token, column, styles }) => {
    const color = styles.map((code) => COLORS[code]).find(Boolean);
    const attributes = `${color ? ` fill="${color}"` : ''}${styles.includes('1') ? ' font-weight="700"' : ''}`;
    return `<text x="${(20 + column * CHAR_WIDTH).toFixed(1)}" y="${80 + index * LINE_HEIGHT}"${attributes}>${escape(token)}</text>`;
  }));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 ${height}" role="img" aria-label="Sample output of am-i-smithed">
<rect width="960" height="${height}" rx="12" fill="#0b1510"/><circle cx="24" cy="22" r="6" fill="#ff5f57"/><circle cx="44" cy="22" r="6" fill="#febc2e"/><circle cx="64" cy="22" r="6" fill="#28c840"/>
<g font-family="ui-monospace,SFMono-Regular,Menlo,Consolas,monospace" font-size="14" fill="#d7e5dc">
<text x="20" y="58"><tspan fill="#3ddc84">$</tspan> am-i-smithed</text>
${words.join('\n')}
</g></svg>
`;
}

const home = fs.mkdtempSync(path.join(os.tmpdir(), 'smithed-demo-'));
for (const [file, content] of Object.entries(SAMPLE)) {
  fs.mkdirSync(path.dirname(path.join(home, file)), { recursive: true });
  fs.writeFileSync(path.join(home, file), content);
}
for (const lang of ['en', 'tr']) {
  fs.writeFileSync(new URL(`../assets/demo-${lang}.svg`, import.meta.url), draw(excerpt(output(home, lang))));
}
fs.rmSync(home, { recursive: true });
