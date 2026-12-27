/**
 * The few parts of Node.js that the scanner uses, on top of files that are only in memory.
 * This lets the page run exactly the code of the command line tool. Paths use "/".
 */

/** Holds the dropped files. Folders exist because there is a file in them. */
export class Disk {
  constructor() {
    this.files = new Map();
    this.folders = new Map([['/', new Set()]]);
  }
  has(name) {
    return this.files.has(name) || this.folders.has(name);
  }
  add(name, data) {
    this.files.set(name, bytes(data));
    for (let child = name; child !== '/'; child = path.dirname(child)) {
      const parent = path.dirname(child);
      if (!this.folders.has(parent)) this.folders.set(parent, new Set());
      this.folders.get(parent).add(path.basename(child));
    }
  }
}

let disk = new Disk();
export function useDisk(next) {
  disk = next;
}

const encoder = new TextEncoder();
const HEX = Array.from({ length: 256 }, (_, value) => value.toString(16).padStart(2, '0'));

/** In a browser "latin1" means a slightly different table, so these characters are made one by one. */
function latin1(data) {
  let text = '';
  for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
  return text;
}

const DECODERS = {
  utf8: (data) => new TextDecoder('utf-8', { ignoreBOM: true }).decode(data),
  utf16le: (data) => new TextDecoder('utf-16le', { ignoreBOM: true }).decode(data),
  latin1,
  hex: (data) => Array.from(data, (value) => HEX[value]).join(''),
};
const ENCODERS = {
  utf8: (text) => encoder.encode(text),
  latin1: (text) => Uint8Array.from(text, (sign) => sign.charCodeAt(0)),
  // atob refuses a length that Node.js would shorten.
  base64(text) {
    const plain = text.replace(/=+$/, '');
    return ENCODERS.latin1(atob(plain.length % 4 === 1 ? plain.slice(0, -1) : plain));
  },
};

export class Buffer extends Uint8Array {
  static from(data, encoding = 'utf8') {
    return bytes(typeof data === 'string' ? ENCODERS[encoding](data) : data);
  }
  static alloc(length) {
    return new Buffer(length);
  }
  static concat(parts) {
    const whole = new Buffer(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
      whole.set(part, at);
      at += part.length;
    }
    return whole;
  }
  toString(encoding = 'utf8', start = 0, end = this.length) {
    return DECODERS[encoding](this.subarray(start, end));
  }
}

function bytes(data) {
  return new Buffer(data.buffer, data.byteOffset, data.byteLength);
}

function normalize(name) {
  const parts = [];
  for (const part of name.split('/')) {
    if (part === '..' && parts.length > 0 && parts[parts.length - 1] !== '..') parts.pop();
    else if (part && part !== '.' && !(part === '..' && name.startsWith('/'))) parts.push(part);
  }
  return (name.startsWith('/') ? '/' : '') + parts.join('/') || '.';
}

export const path = {
  sep: '/',
  normalize,
  join: (...parts) => normalize(parts.filter(Boolean).join('/')),
  resolve: (...parts) => normalize(parts.reduce((whole, part) => (part.startsWith('/') ? part : `${whole}/${part}`), '/')),
  isAbsolute: (name) => name.startsWith('/'),
  parse: (name) => ({ root: name.startsWith('/') ? '/' : '' }),
  dirname(name) {
    const end = name.lastIndexOf('/');
    if (end < 0) return '.';
    return end === 0 ? '/' : name.slice(0, end);
  },
  basename(name, ending = '') {
    const base = name.slice(name.lastIndexOf('/') + 1);
    return ending && base !== ending && base.endsWith(ending) ? base.slice(0, -ending.length) : base;
  },
  extname: (name) => (name.endsWith('..') ? '' : /[^/](\.[^./]*)$/.exec(name)?.[1] ?? ''),
  relative(from, to) {
    const [left, right] = [from, to].map((name) => path.resolve(name).split('/').filter(Boolean));
    let same = 0;
    while (same < left.length && left[same] === right[same]) same += 1;
    return [...left.slice(same).fill('..'), ...right.slice(same)].join('/');
  },
};

function stat(name) {
  const isFolder = disk.folders.has(name);
  if (!isFolder && !disk.files.has(name)) throw Object.assign(new Error(`No such file: ${name}`), { code: 'ENOENT' });
  return { size: disk.files.get(name)?.length ?? 0, isFile: () => !isFolder, isDirectory: () => isFolder };
}

export const fs = {
  statSync: stat,
  existsSync: (name) => disk.has(name),
  realpathSync(name) {
    stat(name);
    return name;
  },
  readFileSync(name) {
    stat(name);
    return disk.files.get(name);
  },
  readdirSync(name) {
    stat(name);
    return [...disk.folders.get(name)].map((child) => {
      const { isFile, isDirectory } = stat(path.join(name, child));
      return { name: child, isFile, isDirectory, isSymbolicLink: () => false };
    });
  },
  openSync: (name) => name,
  closeSync() {},
  readSync(name, target, offset, length, position) {
    const part = disk.files.get(name).subarray(position, position + length);
    target.set(part, offset);
    return part.length;
  },
};

export const os = { homedir: () => '/home' };
export const process = { platform: 'linux', env: {} };
export const zlib = {};
export const fileURLToPath = (address) => decodeURIComponent(new URL(address).pathname);

const rotate = (value, by) => (value >>> by) | (value << (32 - by));

/** The first 32 bits behind the point of a root of each prime, which is how SHA-256 defines its constants. */
const PRIMES = Array.from({ length: 312 }, (_, i) => i).filter((n) => n > 1 && Array.from({ length: n - 2 }, (_, i) => i + 2).every((d) => n % d));
const fraction = (value) => ((value - Math.floor(value)) * 2 ** 32) | 0;
const ROUNDS = PRIMES.slice(0, 64).map((prime) => fraction(Math.cbrt(prime)));

function sha256Block(state, words) {
  const w = new Int32Array(64);
  w.set(words);
  for (let i = 16; i < 64; i++) {
    const [a, b] = [w[i - 15], w[i - 2]];
    w[i] = w[i - 16] + (rotate(a, 7) ^ rotate(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotate(b, 17) ^ rotate(b, 19) ^ (b >>> 10));
  }
  let [a, b, c, d, e, f, g, h] = state;
  for (let i = 0; i < 64; i++) {
    const one = (h + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + ROUNDS[i] + w[i]) | 0;
    const two = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    [h, g, f, e, d, c, b, a] = [g, f, e, (d + one) | 0, c, b, a, (one + two) | 0];
  }
  return [a, b, c, d, e, f, g, h];
}

const SHA1_STEPS = [
  [0x5a827999, (b, c, d) => (b & c) | (~b & d)], [0x6ed9eba1, (b, c, d) => b ^ c ^ d],
  [0x8f1bbcdc, (b, c, d) => (b & c) | (b & d) | (c & d)], [0xca62c1d6, (b, c, d) => b ^ c ^ d],
];

function sha1Block(state, words) {
  const w = new Int32Array(80);
  w.set(words);
  for (let i = 16; i < 80; i++) w[i] = rotate(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 31);
  let [a, b, c, d, e] = state;
  for (let i = 0; i < 80; i++) {
    const [constant, mix] = SHA1_STEPS[Math.floor(i / 20)];
    [e, d, c, b, a] = [d, c, rotate(b, 2), a, (rotate(a, 27) + mix(b, c, d) + e + constant + w[i]) | 0];
  }
  return [a, b, c, d, e];
}

const HASHES = {
  sha256: { start: PRIMES.slice(0, 8).map((prime) => fraction(Math.sqrt(prime))), block: sha256Block },
  sha1: { start: [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0], block: sha1Block },
};

/** The browser has its own hashes, but they answer later, and the scanner cannot wait. */
function digest(name, data) {
  const { start, block } = HASHES[name];
  const padded = new Uint8Array(Math.ceil((data.length + 9) / 64) * 64);
  padded.set(data);
  padded[data.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(data.length / 2 ** 29));
  view.setUint32(padded.length - 4, (data.length * 8) >>> 0);
  let state = start;
  const words = new Int32Array(16);
  for (let at = 0; at < padded.length; at += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getInt32(at + i * 4);
    state = block(state, words).map((value, i) => (value + state[i]) | 0);
  }
  return state.map((value) => (value >>> 0).toString(16).padStart(8, '0')).join('');
}

export const crypto = {
  createHash(name) {
    const parts = [];
    const hash = {
      update(data) {
        parts.push(typeof data === 'string' ? Buffer.from(data) : data);
        return hash;
      },
      digest: () => digest(name, Buffer.concat(parts)),
    };
    return hash;
  },
};
