/**
 * Builds the page that checks skills and MCP settings in a browser, as one file:
 *
 *   node scripts/build-page.js                  writes dist/page/index.html
 *   node scripts/build-page.js newer.txt.gz     with a newer package list
 *
 * Everything is inside the file, and its security policy forbids every connection. So it
 * also works without a network, and nobody has to believe that nothing is sent.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readCampaigns } from '../src/campaigns.js';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const IMPORT = /^import (?:(\w+)|(\{[^}]+\})) from '([^']+)';$/gm;
const EXPORT = /^export (async function|function|class|const) (\w+)/gm;
/** What the scanner takes from Node.js comes from here instead. */
const NODE = path.join(ROOT, 'web/node.js');

/**
 * Joins modules into one script. Each one becomes a function that returns what it exports.
 * This only understands the forms of import and export that this project uses.
 */
export function bundle(entry) {
  const modules = new Map();
  const nameOf = (file) => path.relative(ROOT, file).split(path.sep).join('/');
  const add = (file) => {
    const name = nameOf(file);
    if (modules.has(name)) {
      if (modules.get(name) === null) throw new Error(`${name} is part of a circle of imports`);
      return name;
    }
    modules.set(name, null);
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const exported = [...text.matchAll(EXPORT)].map((found) => found[2]);
    const body = text
      .replace(IMPORT, (_, whole, some, from) => {
        const inNode = from.startsWith('node:');
        const source = add(inNode ? NODE : path.resolve(path.dirname(file), from));
        return `const ${whole ? `{ ${whole} }` : some.replace(/ as /g, ': ')} = modules['${source}'];`;
      })
      .replace(EXPORT, '$1 $2')
      .replaceAll('import.meta.url', "'file:///page/x/'");
    if (/^(?:import|export)\b/m.test(body)) throw new Error(`${name} has an import or export that cannot be bundled`);
    const globals = file === NODE ? '' : `const { Buffer, process } = modules['${add(NODE)}'];\n`;
    modules.delete(name);
    modules.set(name, `modules['${name}'] = (() => {\n${globals && !/import \{[^}]*Buffer/.test(text) ? globals : ''}${body}\nreturn { ${exported.join(', ')} };\n})();`);
    return name;
  };
  const last = add(path.join(ROOT, entry));
  return `'use strict';\nconst modules = {};\n${[...modules.values()].join('\n')}\nconst entry = modules['${last}'];\n`;
}

const hashOf = (text) => `'sha256-${crypto.createHash('sha256').update(text).digest('base64')}'`;
/** Keeps data from ending the element that it is in. */
const asData = (value) => JSON.stringify(value).replace(/</g, '\\u003c');

export function buildPage(packageList = path.join(ROOT, 'data/malicious-packages.txt.gz')) {
  const read = (name) => fs.readFileSync(path.join(ROOT, name), 'utf8').replace(/\r\n/g, '\n');
  const script = bundle('web/page.js');
  if (script.includes('</script')) throw new Error('The script would end too early');
  const style = read('web/page.css');
  const policy = `default-src 'none'; script-src ${hashOf(script)}; style-src ${hashOf(style)}; img-src data:; base-uri 'none'; form-action 'none'`;
  const { version, repository } = JSON.parse(read('package.json'));
  const parts = {
    POLICY: policy, STYLE: style, SCRIPT: script,
    VERSION: version, SOURCE: repository.url.replace(/^git\+|\.git$/g, ''),
    CAMPAIGNS: asData(readCampaigns()),
    PACKAGES: fs.readFileSync(packageList).toString('base64'),
  };
  return read('web/page.html').replace(/%([A-Z]+)%/g, (_, name) => parts[name]);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const target = path.join(ROOT, 'dist/page/index.html');
  const page = buildPage(process.argv[2]);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, page);
  console.log(`${target}: ${(page.length / 1024 / 1024).toFixed(1)} MB`);
}
