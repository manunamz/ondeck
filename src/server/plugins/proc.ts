// Helpers for plugins that drive a command-line runner: is it installed, run it, read it a line
// at a time.
import { spawn, type ChildProcess } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

/** Where `name` is on PATH (or the env override), or null. */
export function which(name: string, env?: string): string | null {
  const pick = env && process.env[env];
  if (pick) return pick;
  for (const dir of (process.env.PATH || '').split(path.delimiter)) {
    const p = path.join(dir, name);
    try { accessSync(p, constants.X_OK); return p; } catch { /* not here */ }
  }
  return null;
}

export interface Lines {
  proc: ChildProcess;
  /** Each line of stdout, as it comes. */
  onLine(fn: (line: string) => void): void;
  onErr(fn: (line: string) => void): void;
  onExit(fn: (code: number | null) => void): void;
  write(line: string): void;
  kill(signal?: NodeJS.Signals): void;
}

/** `cwd` as a real folder on this computer (`~` expanded; empty → here), or throws a plain message. */
export function folder(cwd?: string): string {
  const raw = (cwd || '').trim();
  if (!raw) return process.cwd();
  const full = path.resolve(raw === '~' ? os.homedir() : raw.startsWith('~/') ? path.join(os.homedir(), raw.slice(2)) : raw);
  try { if (statSync(full).isDirectory()) return full; } catch { /* missing */ }
  throw new Error(`No folder ${full} on this computer`);
}

/** Runs `bin args` in `cwd`, line-buffered both ways. Throws before spawning when `cwd` isn't a folder. */
export function run(bin: string, args: string[], cwd?: string, env: Record<string, string> = {}): Lines {
  const proc = spawn(bin, args, { cwd: folder(cwd), env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  const out = readline.createInterface({ input: proc.stdout! });
  const err = readline.createInterface({ input: proc.stderr! });
  const lines: ((l: string) => void)[] = [], errs: ((l: string) => void)[] = [], exits: ((c: number | null) => void)[] = [];
  out.on('line', (l) => { for (const fn of lines) fn(l); });
  err.on('line', (l) => { for (const fn of errs) fn(l); });
  proc.on('exit', (c) => { for (const fn of exits) fn(c); });
  proc.on('error', (e: NodeJS.ErrnoException) => {
    const why = `${path.basename(bin)} couldn’t start${e.code ? ` (${e.code})` : ''}: ${e.message}`;
    for (const fn of errs) fn(why);
    for (const fn of exits) fn(-1);
  });
  return {
    proc,
    onLine: (fn) => lines.push(fn),
    onErr: (fn) => errs.push(fn),
    onExit: (fn) => exits.push(fn),
    write: (line) => { try { proc.stdin!.write(`${line}\n`); } catch { /* gone */ } },
    kill: (signal = 'SIGTERM') => { try { proc.kill(signal); } catch { /* gone */ } },
  };
}

/** `line` as JSON, or null when it isn't. */
export function parse(line: string): Record<string, unknown> | null {
  const t = line.trim();
  if (!t.startsWith('{')) return null;
  try { return JSON.parse(t) as Record<string, unknown>; } catch { return null; }
}

/** The first `n` characters of a block of text, on one line. */
export const brief = (s: string, n = 220) => { const t = s.replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; };
