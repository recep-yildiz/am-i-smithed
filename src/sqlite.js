/**
 * Reads one text column from a table in a SQLite database, without any program or module.
 * Some agents keep the list of their projects in such a file. The format is described in
 * https://www.sqlite.org/fileformat2.html
 *
 * Only the pages of the wanted table are read, because these files can be very large.
 * Changes that the agent has not merged yet are in a second file, the write-ahead log.
 */
import { withFile } from './files.js';

const INTERIOR = 5;
const LEAF = 13;
/** Bytes used by the first ten kinds of values: null, integers, a float and constants. */
const FIXED_SIZES = [0, 1, 2, 3, 4, 6, 8, 8, 0, 0];

/** @returns {string[]} the different values, or none when the file is missing or cannot be understood */
export function readColumn(file, table, column, coverage) {
  return withFile(file, coverage, (read) => withFile(`${file}-wal`, coverage, (readLog) => {
    const database = openDatabase(read, readLog);
    const [schema] = [...rows(database, 1, [1, 3, 4])].filter(([name]) => name === table);
    const position = schema ? columnNames(schema[2]).indexOf(column) : -1;
    if (position < 0) throw new Error('unknown format');
    return [...new Set([...rows(database, schema[1], [position])].map(([value]) => value))].filter((value) => typeof value === 'string');
  }, () => null)) ?? [];
}

function openDatabase(read, readLog) {
  const header = read(0, 100);
  if (header.toString('latin1', 0, 15) !== 'SQLite format 3' || header.readUInt32BE(56) > 1) throw new Error('unknown format');
  const size = header.readUInt16BE(16) === 1 ? 65536 : header.readUInt16BE(16);
  const newer = readLog ? pagesInLog(readLog, size) : new Map();
  return {
    usable: size - header[20],
    page: (number) => (newer.has(number) ? readLog(newer.get(number), size) : read((number - 1) * size, size)),
  };
}

/** Where the log holds a newer copy of a page. Only finished changes count. */
function pagesInLog(readLog, size) {
  const pages = new Map();
  const header = readLog(0, 32);
  if (header.length < 32) return pages;
  const salts = header.subarray(16, 24);
  let pending = [];
  for (let position = 32; ; position += 24 + size) {
    const frame = readLog(position, 24);
    if (frame.length < 24 || !frame.subarray(8, 16).equals(salts)) return pages;
    pending.push([frame.readUInt32BE(0), position + 24]);
    if (frame.readUInt32BE(4) > 0) {
      pending.forEach(([number, place]) => pages.set(number, place));
      pending = [];
    }
  }
}

/** Visits every row of a table and yields the values at the given positions. */
function* rows(database, root, positions) {
  const seen = new Set();
  const waiting = [root];
  while (waiting.length > 0) {
    const number = waiting.pop();
    if (seen.has(number)) throw new Error('damaged');
    seen.add(number);
    const page = database.page(number);
    const start = number === 1 ? 100 : 0;
    const kind = page[start];
    if (kind !== INTERIOR && kind !== LEAF) throw new Error('damaged');
    const list = start + (kind === INTERIOR ? 12 : 8);
    const cells = Array.from({ length: page.readUInt16BE(start + 3) }, (_, index) => page.readUInt16BE(list + 2 * index));
    if (kind === INTERIOR) waiting.push(page.readUInt32BE(start + 8), ...cells.map((cell) => page.readUInt32BE(cell)));
    else for (const cell of cells) yield readRow(database, page, cell, positions);
  }
}

function readRow(database, page, cell, positions) {
  const [length, afterLength] = varint(page, cell);
  const [, start] = varint(page, afterLength);
  const row = openRow(database, page, start, length);
  const [headerSize, first] = varint(row(9), 0);
  const header = row(headerSize);
  const values = [];
  let offset = headerSize;
  for (let at = first; at < headerSize && values.length <= Math.max(...positions);) {
    const [kind, next] = varint(header, at);
    const size = kind < 12 ? FIXED_SIZES[kind] : Math.floor((kind - 12) / 2);
    values.push({ kind, offset, size });
    offset += size;
    at = next;
  }
  return positions.map((position) => valueOf(values[position], row));
}

function valueOf(value, row) {
  if (!value) return null;
  const data = row(value.offset + value.size).subarray(value.offset, value.offset + value.size);
  if (value.kind >= 13 && value.kind % 2 === 1) return data.toString('utf8');
  if (value.kind === 9) return 1;
  return value.kind >= 1 && value.kind <= 5 ? data.readIntBE(0, value.size) : null;
}

/** Returns a function that gives at least the first bytes of a row. Long rows continue on other pages. */
function openRow({ usable, page: readPage }, page, start, length) {
  const most = usable - 35;
  const least = Math.floor(((usable - 12) * 32) / 255) - 23;
  const wanted = least + ((length - least) % (usable - 4));
  const local = wanted <= most ? wanted : least;
  if (length <= most) return () => page.subarray(start, start + length);
  let data = page.subarray(start, start + local);
  let next = page.readUInt32BE(start + local);
  return (count) => {
    while (data.length < Math.min(count, length) && next > 0) {
      const more = readPage(next);
      data = Buffer.concat([data, more.subarray(4, Math.min(usable, 4 + length - data.length))]);
      next = more.readUInt32BE(0);
    }
    return data;
  };
}

/** Numbers take one to nine bytes. The first bit of a byte says whether another one follows. */
function varint(data, position) {
  let value = 0;
  for (let index = 0; index < 8; index++) {
    const byte = data[position + index];
    if (byte === undefined) throw new Error('damaged');
    value = value * 128 + (byte & 127);
    if (byte < 128) return [value, position + index + 1];
  }
  return [value * 256 + data[position + 8], position + 9];
}

/** The columns in the order of a CREATE TABLE command. Commas inside brackets separate nothing. */
function columnNames(command) {
  const body = command.slice(command.indexOf('(') + 1, command.lastIndexOf(')'));
  const parts = [''];
  let depth = 0;
  for (const [token] of body.matchAll(/'(?:[^']|'')*'|[\s\S]/g)) {
    if (token === '(') depth += 1;
    if (token === ')') depth -= 1;
    if (token === ',' && depth === 0) parts.push('');
    else parts[parts.length - 1] += token;
  }
  return parts.map((part) => /^\s*["`[]?(\w+)/.exec(part)?.[1]);
}
