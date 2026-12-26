/**
 * Brings a script or a settings file into a form in which commands and addresses can be
 * found. Attackers hide them in encoded text, and honest authors break long commands into
 * several lines or write them as a list.
 */
const ENCODED = /(?<![\w+/=])[A-Za-z0-9+/]{20,8192}={0,2}(?![\w+/=])/g;
const PRINTABLE = /^[\t\r\n\x20-\x7e]+$/;
const NEXT_LINE = /(?:\\|`|\^)\r?\n[ \t]*/g;
/** "command": "npx", "args": ["-y", "name"] and spawn('npx', ['-y', 'name']) both become one command. */
const ARGUMENTS = /(["'`])\s*,\s*["']?args["']?\s*:\s*\[\s*(?=["'`])/g;
const LIST_SEPARATOR = /(["'`])\s*,\s*\[?\s*\1/g;
/** Keeps the first word of a quoted text apart from the brackets and names in front of it. */
const BEFORE_TEXT = /([:[{])[ \t]*(?=")/g;
const LIST_END = /(["'`])\s*,?\s*\]/g;
const ASSIGNMENT = /(?:^|;|&&)[ \t]*(?:export[ \t]+|set[ \t]+|const[ \t]+|let[ \t]+|\$(?:env:)?)?(\w+)[ \t]*=[ \t]*(["']?)([\w@./:-]+)\2(?=[ \t]*(?:;|&&|$))/gm;

/** Text that is written in Base64, as "echo ... | base64 -d | sh" and "powershell -enc" use it. */
function decoded(text) {
  return [...text.matchAll(ENCODED)].flatMap(([run]) => {
    const data = Buffer.from(run, 'base64');
    const wide = data.length > 3 && data[1] === 0 && data[3] === 0;
    const plain = data.toString(wide ? 'utf16le' : 'latin1');
    return PRINTABLE.test(plain) ? [plain] : [];
  });
}

/** The text itself, and after it everything that was encoded in it. Encoded text can hold more of it. */
export function withDecoded(text, depth = 3) {
  const parts = depth > 0 ? decoded(text) : [];
  return parts.length > 0 ? `${text}\n${withDecoded(parts.join('\n'), depth - 1)}` : text;
}

/** One command on each line, with the simple variables of the script filled in. */
export function commandLines(text) {
  const joined = withDecoded(text)
    .replace(NEXT_LINE, ' ')
    .replace(ARGUMENTS, '$1, [')
    .replace(LIST_SEPARATOR, ' ')
    .replace(LIST_END, '$1 ')
    .replace(BEFORE_TEXT, '$1 ');
  const values = new Map([...joined.matchAll(ASSIGNMENT)].map(([, name, , value]) => [name, value]));
  const filled = values.size === 0 ? joined
    : joined.replace(/\$\{?(\w+)\}?|%(\w+)%/g, (whole, name, other) => values.get(name ?? other) ?? whole);
  return filled.split(/\r?\n/);
}
