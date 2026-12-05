/**
 * Folders for the engage form's Folder field: what's on this computer (a listing the deck can
 * browse), and the computer's own folder picker where there is one (macOS's choose folder,
 * Windows' folder dialog, zenity or kdialog on Linux). Localhost only, like the rest of the API.
 */
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { which } from './plugins/proc.js';

export interface FolderEntry { name: string; path: string }
export interface FolderList {
  path: string;
  parent: string | null;
  home: string;
  dirs: FolderEntry[];
  /** Likely places to start: home, the usual code folders that exist here. */
  suggestions: FolderEntry[];
}

/** `~` expanded, resolved. */
export const expand = (p: string) => {
  const raw = (p || '').trim();
  if (!raw || raw === '~') return os.homedir();
  return path.resolve(raw.startsWith('~/') ? path.join(os.homedir(), raw.slice(2)) : raw);
};

const isDir = (p: string) => { try { return statSync(p).isDirectory(); } catch { return false; } };

/** The folders under `at` (home when empty or missing), without the hidden ones. */
export function listFolders(at?: string): FolderList {
  const home = os.homedir();
  let dir = expand(at || '');
  if (!isDir(dir)) dir = home;
  let dirs: FolderEntry[] = [];
  try {
    dirs = readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory() && !d.name.startsWith('.') && d.name !== 'node_modules')
      .map((d) => ({ name: d.name, path: path.join(dir, d.name) }))
      .sort((a, b) => a.name.localeCompare(b.name))
      .slice(0, 500);
  } catch { /* not readable: an empty list */ }
  const parent = path.dirname(dir);
  const roots = ['projects', 'code', 'src', 'dev', 'work', 'repos', 'git', 'Developer', 'Documents', 'Desktop'];
  const suggestions: FolderEntry[] = [{ name: 'Home', path: home }, ...roots.map((r) => ({ name: r, path: path.join(home, r) })).filter((e) => existsSync(e.path))];
  const cwd = process.cwd();
  if (cwd !== home && !suggestions.some((s) => s.path === cwd)) suggestions.push({ name: 'This deck', path: cwd });
  return { path: dir, parent: parent === dir ? null : parent, home, dirs, suggestions };
}

const run = (bin: string, args: string[]) => new Promise<{ code: number; out: string }>((resolve) => {
  execFile(bin, args, { timeout: 10 * 60 * 1000 }, (err, stdout) => resolve({ code: err ? (typeof (err as { code?: unknown }).code === 'number' ? (err as { code: number }).code : 1) : 0, out: String(stdout || '').trim() }));
});

/** The computer's own folder dialog: the path picked, null when cancelled, 'unsupported' when there isn't one here. */
export async function pickFolder(start?: string): Promise<string | null | 'unsupported'> {
  const from = start && isDir(expand(start)) ? expand(start) : os.homedir();
  if (process.platform === 'darwin') {
    const r = await run('osascript', ['-e', `POSIX path of (choose folder with prompt "Pick the folder they'll work in" default location (POSIX file ${JSON.stringify(from)}))`]);
    return r.code === 0 && r.out ? r.out.replace(/\/$/, '') : null;
  }
  if (process.platform === 'win32') {
    const script = `Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; $d.Description = 'Pick the folder they will work in'; $d.SelectedPath = ${JSON.stringify(from)}; if ($d.ShowDialog() -eq 'OK') { Write-Output $d.SelectedPath }`;
    const r = await run('powershell', ['-NoProfile', '-STA', '-Command', script]);
    return r.code === 0 && r.out ? r.out : null;
  }
  if (which('zenity')) { const r = await run('zenity', ['--file-selection', '--directory', '--title=Pick the folder they’ll work in', `--filename=${from}/`]); return r.code === 0 && r.out ? r.out : null; }
  if (which('kdialog')) { const r = await run('kdialog', ['--getexistingdirectory', from, '--title', 'Pick the folder they’ll work in']); return r.code === 0 && r.out ? r.out : null; }
  return 'unsupported';
}
