/**
 * Read-only file helpers. All disk access for the scan goes through this module.
 * Nothing in this project writes files, starts programs or opens connections.
 */
import fs from 'node:fs';
import path from 'node:path';

export const MAX_FILE_BYTES = 32 * 1024 * 1024;
/** Real plugins with sample projects go deeper than 12. Links cannot loop, so this only stops folders made to exhaust the check. */
const MAX_DEPTH = 64;
const MISSING = new Set(['ENOENT', 'ENOTDIR']);

/** Records what was read and what could not be, so the report never hides a gap. */
export class Coverage {
  constructor() {
    this.filesRead = new Set();
    this.skipped = new Map();
  }
  skip(file, reason) {
    this.skipped.set(file, reason);
  }
  /** A missing file is a normal answer. Any other error is a gap in the check. */
  failed(file, error) {
    if (!MISSING.has(error.code)) this.skip(file, error.code ?? error.message);
  }
}

/**
 * Runs `read` on the contents of a file. A damaged or hostile file can make it fail in ways
 * nobody thought of. That is a gap in the report, and must never stop the whole check.
 */
export function understand(file, coverage, read, otherwise) {
  try {
    return read();
  } catch {
    coverage.skip(file, 'could not be understood');
    return otherwise;
  }
}

/** Returns the contents, or null if the file is missing, unreadable or too large. */
export function readFile(file, coverage) {
  try {
    const stat = fs.statSync(file);
    if (!stat.isFile()) return null;
    if (stat.size > MAX_FILE_BYTES) {
      coverage.skip(file, 'too large');
      return null;
    }
    const data = fs.readFileSync(file);
    coverage.filesRead.add(file);
    return data;
  } catch (error) {
    coverage.failed(file, error);
    return null;
  }
}

/**
 * Opens a file that may be too large to read as a whole, and passes a function to `use`
 * that reads a part of it. Returns what `use` returns, or null when that fails.
 *
 * @param {(read: (position: number, length: number) => Buffer) => any} use
 * @param {() => any} [missing]  called instead when there is no such file
 */
export function withFile(file, coverage, use, missing) {
  let handle;
  try {
    // Opening something other than a file, such as a pipe, could wait forever.
    if (!fs.statSync(file).isFile()) return null;
    handle = fs.openSync(file, 'r');
  } catch (error) {
    coverage.failed(file, error);
    return missing && MISSING.has(error.code) ? use(missing()) : null;
  }
  try {
    const result = use((position, length) => {
      const data = Buffer.alloc(length);
      return data.subarray(0, fs.readSync(handle, data, 0, length, position));
    });
    coverage.filesRead.add(file);
    return result;
  } catch (error) {
    coverage.skip(file, error.code ?? error.message);
    return null;
  } finally {
    fs.closeSync(handle);
  }
}

/** Returns the file's stats, or null if it is missing or unreadable. */
export function statPath(file, coverage) {
  try {
    return fs.statSync(file);
  } catch (error) {
    coverage.failed(file, error);
    return null;
  }
}

/**
 * Looks whether something is there, and stays silent when it cannot. This is only for
 * places that may have nothing to do with agents, where an error is not a gap.
 */
export function isThere(file) {
  try {
    fs.statSync(file);
    return true;
  } catch {
    return false;
  }
}

function listDir(dir, coverage) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true });
  } catch (error) {
    coverage.failed(dir, error);
    return [];
  }
}

/** Expands "*" in an absolute path. Each "*" stands for any part of one name. */
export function expandGlob(pattern, coverage) {
  const root = path.parse(pattern).root;
  let found = [root];
  for (const segment of pattern.slice(root.length).split(/[\\/]+/).filter(Boolean)) {
    found = segment.includes('*')
      ? found.flatMap((dir) => listDir(dir, coverage)
        .filter((entry) => matchesSegment(segment, entry.name))
        .map((entry) => path.join(dir, entry.name)))
      : found.map((dir) => path.join(dir, segment));
  }
  return found;
}

function matchesSegment(segment, name) {
  const [start, end] = segment.split('*');
  return name.length >= start.length + end.length && name.startsWith(start) && name.endsWith(end);
}

/**
 * The npm packages in a node_modules folder. pnpm keeps the indirect ones in a
 * ".pnpm" folder, where each folder is named after its package and version.
 *
 * @returns {{ name: string, folder: string }[]}
 */
export function npmPackagesIn(folder, coverage) {
  const direct = listDir(folder, coverage).flatMap(({ name }) => (name.startsWith('@')
    ? listDir(path.join(folder, name), coverage).map((entry) => `${name}/${entry.name}`)
    : [name]));
  const store = path.join(folder, '.pnpm');
  const indirect = direct.includes('.pnpm') ? listDir(store, coverage).flatMap((entry) => {
    const name = /^(@[^+@]+\+)?[^@]+(?=@)/.exec(entry.name)?.[0].replace('+', '/');
    return name ? [{ name, folder: path.join(store, entry.name, 'node_modules', name) }] : [];
  }) : [];
  return [...direct.map((name) => ({ name, folder: path.join(folder, name) })), ...indirect];
}

/** The Python packages in a site-packages folder, from the records that installers leave. */
export function pythonPackagesIn(folder, coverage) {
  return listDir(folder, coverage).flatMap(({ name }) => {
    const [, distribution, version] = /^(.+?)-(\d[^-]*)\.dist-info$/.exec(name) ?? [];
    return distribution ? [{ name: distribution, version, folder: path.join(folder, name) }] : [];
  });
}

const SYSTEM_FOLDER = /^\/(?:proc|sys|dev)(?:\/|$)/;

/** A link to a folder around the add-on, such as the home folder, would drag in the whole disk. */
function leadsAway(real, top) {
  return SYSTEM_FOLDER.test(real) || (real !== top && top.startsWith(real.endsWith(path.sep) ? real : real + path.sep));
}

/**
 * Visits every file in a folder, hidden files and node_modules included, because
 * that is where real campaigns hid their loaders. Links are followed, each target once.
 */
export function walk(root, coverage, visit) {
  const seen = new Set();
  let top;
  const step = (dir, depth) => {
    let real;
    try {
      real = fs.realpathSync(dir);
    } catch (error) {
      coverage.failed(dir, error);
      return;
    }
    top ??= real;
    if (leadsAway(real, top)) {
      coverage.skip(dir, 'a link to a much larger folder');
      return;
    }
    if (seen.has(real)) return;
    seen.add(real);
    for (const entry of listDir(dir, coverage)) {
      const full = path.join(dir, entry.name);
      let isDir = entry.isDirectory();
      let isFile = entry.isFile();
      if (entry.isSymbolicLink()) {
        const stat = statPath(full, coverage);
        isDir = Boolean(stat?.isDirectory());
        isFile = Boolean(stat?.isFile());
      }
      if (isDir) {
        if (depth >= MAX_DEPTH) coverage.skip(full, 'too deep');
        else step(full, depth + 1);
      } else if (isFile) {
        visit(full);
      }
    }
  };
  if (statPath(root, coverage)?.isDirectory()) step(root, 0);
}

/** Finds git repositories in a folder, down to a limited depth. */
export function findRepos(root, coverage, maxDepth = 5) {
  const repos = [];
  const step = (dir, depth) => {
    const entries = listDir(dir, coverage);
    if (entries.some((entry) => entry.name === '.git')) repos.push(dir);
    if (depth >= maxDepth) return;
    for (const entry of entries) {
      if (entry.isDirectory() && entry.name !== '.git' && entry.name !== 'node_modules') {
        step(path.join(dir, entry.name), depth + 1);
      }
    }
  };
  step(root, 0);
  return repos;
}
