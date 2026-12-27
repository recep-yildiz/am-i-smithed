/** Unpacks a ZIP file in memory, which is how skills are shared and uploaded. */
import { Buffer } from './node.js';

/** A small file can unpack to an endless one, so there is a limit. */
export const MAX_UNPACKED = 200 * 1024 * 1024;
const END = 0x06054b50;
const ENTRY = 0x02014b50;
const ENCRYPTED = 1;

/** The table of contents is at the end, in front of a comment of up to 64 KB. */
function findEnd(view) {
  for (let at = view.byteLength - 22; at >= Math.max(0, view.byteLength - 22 - 65535); at--) {
    if (view.getUint32(at, true) === END) return at;
  }
  throw new Error('not a ZIP file');
}

function entriesOf(data) {
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  const end = findEnd(view);
  const entries = [];
  let at = view.getUint32(end + 16, true);
  for (let left = view.getUint16(end + 10, true); left > 0; left--) {
    if (view.getUint32(at, true) !== ENTRY) throw new Error('damaged ZIP file');
    const [nameLength, extraLength, commentLength] = [28, 30, 32].map((offset) => view.getUint16(at + offset, true));
    const local = view.getUint32(at + 42, true);
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    entries.push({
      name: Buffer.from(data.subarray(at + 46, at + 46 + nameLength)).toString(),
      encrypted: Boolean(view.getUint16(at + 8, true) & ENCRYPTED),
      method: view.getUint16(at + 10, true),
      packed: data.subarray(start, start + view.getUint32(at + 20, true)),
    });
    at += 46 + nameLength + extraLength + commentLength;
  }
  return entries;
}

/** Reads a stream up to a number of bytes, whatever the file claims about its size. */
export async function readStream(stream, limit) {
  const parts = [];
  let size = 0;
  const reader = stream.getReader();
  for (let next = await reader.read(); !next.done; next = await reader.read()) {
    size += next.value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('too large');
    }
    parts.push(next.value);
  }
  return Buffer.concat(parts);
}

/**
 * @param {Uint8Array} data
 * @returns {Promise<{ files: { name: string, data: Uint8Array }[], unread: { name: string, reason: string }[] }>}
 */
export async function unzip(data) {
  const files = [];
  const unread = [];
  let left = MAX_UNPACKED;
  for (const { name, encrypted, method, packed } of entriesOf(data)) {
    if (name.endsWith('/')) continue;
    try {
      if (encrypted) throw new Error('encrypted');
      if (method !== 0 && method !== 8) throw new Error('unknown compression');
      const content = method === 0 ? packed
        : await readStream(new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate-raw')), left);
      left -= content.length;
      files.push({ name, data: content });
    } catch (error) {
      unread.push({ name, reason: error.message });
    }
  }
  return { files, unread };
}
