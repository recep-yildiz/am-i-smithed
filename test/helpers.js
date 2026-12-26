import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main } from '../src/cli.js';

/** Builds a throwaway computer: a home folder, a project folder and, if asked, a Windows drive. */
export function fakeComputer(t, { platform = 'linux', windowsDrive = false } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'smithed-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const home = path.join(root, 'home');
  const project = path.join(root, 'project');
  const drive = path.join(root, 'drive');
  for (const dir of [home, project, drive]) fs.mkdirSync(dir);
  const hasDrive = platform === 'windows' || windowsDrive;
  return {
    home, project, drive,
    machine: {
      platform, home, histFile: undefined, packageDirs: [],
      localAppData: path.join(home, 'AppData', 'Local'),
      drives: hasDrive ? [drive] : [],
    },
    write(base, file, content = '') {
      const full = path.join(base, file);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, content);
      return full;
    },
  };
}

/** Runs the command on a fake computer and returns what it prints. */
export function call(pc, ...args) {
  let text = '';
  const stream = { write: (chunk) => { text += chunk; } };
  const code = main([pc.project, ...args], { stdout: stream, stderr: stream, machine: pc.machine });
  return { code, text };
}
