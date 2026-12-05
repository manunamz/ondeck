// What the app plugins share: finding an app (a binary on PATH, or a macOS bundle), starting one
// without waiting on it, AppleScript, and the one-line shell command that goes into a terminal.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { which } from '../plugins/proc.js';

export const mac = process.platform === 'darwin', linux = process.platform === 'linux';

/** The macOS app bundle, if it's installed: /Applications or ~/Applications. */
export function macApp(name: string): string | null {
  if (!mac) return null;
  for (const dir of ['/Applications', path.join(os.homedir(), 'Applications')]) { const p = path.join(dir, `${name}.app`); if (existsSync(p)) return p; }
  return null;
}

/** A binary: on PATH (or named by an env var), else inside a macOS bundle. */
export function binary(names: string[], env?: string, bundle?: { app: string; inside: string }): string | null {
  for (const n of names) { const b = which(n, env); if (b) return b; }
  if (bundle) { const app = macApp(bundle.app); if (app) { const p = path.join(app, bundle.inside); if (existsSync(p)) return p; } }
  return null;
}

/** Starts a program and lets go of it; settled once it's up (or at once if it fails to start). */
export function detach(bin: string, args: string[], cwd?: string): Promise<void> {
  return new Promise((ok, no) => {
    let done = false;
    const settle = (e?: Error | null) => { if (done) return; done = true; if (e) no(e); else ok(); };
    try { const c = execFile(bin, args, { cwd }, (e) => settle(e && !done ? e : null)); c.on('error', (e) => settle(e)); c.unref(); } catch (e) { settle(e as Error); return; }
    setTimeout(() => settle(null), 400);
  });
}

/** Runs AppleScript lines; -1743 is macOS refusing the deck control of the app. */
export function osascript(lines: string[]): Promise<void> {
  return new Promise((ok, no) => execFile('osascript', lines.flatMap((l) => ['-e', l]), (e, _out, err) => {
    if (!e) return ok();
    const msg = String(err || e.message);
    if (msg.includes('-1743')) return no(new Error('macOS blocked the deck from controlling that app: allow it under System Settings → Privacy & Security → Automation, for the app you ran the deck from.'));
    no(new Error(msg.trim().split('\n')[0]));
  }));
}

/** Opens a URL or a file with the system opener. */
export const openUrl = (url: string) => detach(mac ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open', process.platform === 'win32' ? ['/c', 'start', '', url] : [url]);

/** `'…'` for a POSIX shell. */
export const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;

/** The line a terminal types or runs: into the folder, the command, then a shell to stay in. */
export const shellLine = (cwd: string | undefined, command: string, stay = true) => `${cwd ? `cd ${sq(cwd)} && ` : ''}${command}${stay ? '; exec "$SHELL"' : ''}`;

/** The user's login shell running that line, as argv for terminals that exec a program directly (so PATH is theirs). */
export const shellArgv = (cwd: string | undefined, command: string, stay = true) => [process.env.SHELL || '/bin/sh', '-lc', shellLine(cwd, command, stay)];

/** The links on an agent that go back into its session (`claude --resume …`), not a `cd` or an app's own command. */
export const resumeLinks = (open: { label: string; command?: string; url?: string }[]) => open.filter((l) => l.command && /\b(resume|attach|--continue)\b/.test(l.command));
