/**
 * Reads TOML as far as agents use it for settings: tables, lists of tables, inline tables,
 * strings and lists. Other values, such as numbers, are left out. A line that makes no
 * sense is skipped, because the rest of the file can still name a server or a hook.
 */
const SPACE = /(?:[ \t\r\n]+|#[^\n]*)+/y;
const BLANK = /[ \t]*/y;
const LINE = /[^\n]*/y;
const BARE_KEY = /[\w-]+/y;
const STRING = /"((?:[^"\\\n]|\\[^\n])*)"|'([^'\n]*)'/y;
const OTHER = /[^\s,\]}#]+/y;
const LONG_QUOTES = ['"""', "'''"];
const ESCAPES = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', e: '\x1b' };

const isTable = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Has no prototype, so that no name in a file has a special meaning. */
const newTable = () => Object.create(null);

class Reader {
  constructor(text) {
    this.text = text;
    this.at = 0;
  }
  match(pattern) {
    pattern.lastIndex = this.at;
    const found = pattern.exec(this.text);
    if (found) this.at = pattern.lastIndex;
    return found;
  }
  take(word) {
    const found = this.text.startsWith(word, this.at);
    if (found) this.at += word.length;
    return found;
  }

  string() {
    const quotes = LONG_QUOTES.find((mark) => this.text.startsWith(mark, this.at));
    if (quotes) return this.longString(quotes);
    const [, basic, literal] = this.match(STRING) ?? [];
    return basic === undefined ? literal : unescape(basic);
  }
  longString(quotes) {
    const start = this.at + 3;
    let end = this.text.indexOf(quotes, start);
    while (quotes === '"""' && end > 0 && this.text[end - 1] === '\\') end = this.text.indexOf(quotes, end + 1);
    if (end < 0) return undefined;
    this.at = end + 3;
    const inside = this.text.slice(start, end).replace(/^\r?\n/, '');
    return quotes === '"""' ? unescape(inside.replace(/\\[ \t]*\r?\n\s*/g, '')) : inside;
  }

  /** A name such as mcp_servers."my server", as a list of its parts. */
  key() {
    const parts = [];
    do {
      this.match(BLANK);
      const part = this.match(BARE_KEY)?.[0] ?? this.string();
      if (part === undefined) return null;
      parts.push(part);
      this.match(BLANK);
    } while (this.take('.'));
    return parts;
  }

  value() {
    if (this.take('[')) return this.list();
    if (this.take('{')) return this.inlineTable();
    const string = this.string();
    if (string === undefined) this.match(OTHER);
    return string;
  }
  list() {
    const values = [];
    for (;;) {
      this.match(SPACE);
      if (this.take(']') || this.at >= this.text.length) return values;
      const before = this.at;
      const value = this.value();
      if (value !== undefined) values.push(value);
      this.match(SPACE);
      if (!this.take(',') && this.at === before) this.at += 1;
    }
  }
  inlineTable() {
    const table = newTable();
    for (;;) {
      this.match(SPACE);
      if (this.take('}') || this.at >= this.text.length) return table;
      const before = this.at;
      this.pairInto(table);
      this.match(SPACE);
      if (!this.take(',') && this.at === before) this.at += 1;
    }
  }
  pairInto(table) {
    const parts = this.key();
    if (!parts || !this.take('=')) return;
    this.match(BLANK);
    const value = this.value();
    const name = parts.pop();
    if (value !== undefined) open(table, parts)[name] = value;
  }
}

function unescape(text) {
  return text.replace(/\\(?:u([\da-f]{4})|U([\da-f]{8})|(.))/gi, (whole, short, long, sign) => {
    if (sign) return ESCAPES[sign] ?? sign;
    const code = parseInt(short ?? long, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });
}

/** Walks to a table and creates what is missing. In a list of tables, the last one is meant. */
function open(root, parts) {
  let table = root;
  for (const part of parts) {
    const next = Array.isArray(table[part]) ? table[part][table[part].length - 1] : table[part];
    table = isTable(next) ? next : (table[part] = newTable());
  }
  return table;
}

function openInList(root, parts) {
  const table = open(root, parts.slice(0, -1));
  const name = parts[parts.length - 1];
  if (!Array.isArray(table[name])) table[name] = [];
  table[name].push(newTable());
  return table[name][table[name].length - 1];
}

export function parseToml(text) {
  const reader = new Reader(text);
  const root = newTable();
  let table = root;
  for (reader.match(SPACE); reader.at < text.length; reader.match(SPACE)) {
    if (reader.take('[')) {
      const inList = reader.take('[');
      const parts = reader.key();
      if (parts && reader.take(']')) table = inList ? openInList(root, parts) : open(root, parts);
    } else {
      reader.pairInto(table);
    }
    reader.match(LINE);
  }
  return root;
}
