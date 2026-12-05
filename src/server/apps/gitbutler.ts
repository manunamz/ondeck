/**
 * GitButler as an app: "Open in GitButler" shows the crew member's folder in the GitButler GUI
 * (`but gui`). And, when Settings asks for it, each new crew member gets a GitButler worktree on a
 * branch of their own (`but worktree new <name>`), so their work stays apart from yours and each
 * other's until you merge it; the deck seats them in that worktree.
 */
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { AgentState, App, AppAction } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';

const bin = () => which('but', 'BUT_BIN');
const inRepo = (cwd?: string) => !!cwd && existsSync(path.join(cwd, '.git'));

function but(cwd: string, args: string[]): Promise<string> {
  const b = bin(); if (!b) return Promise.reject(new Error('GitButler’s CLI (`but`) isn’t on PATH'));
  return new Promise((ok, no) => execFile(b, ['-C', cwd, ...args], { timeout: 30000 }, (e, out, err) => (e ? no(new Error(String(err || e.message).trim().split('\n')[0])) : ok(out))));
}

/** A worktree on a branch named for the crew member, at the workspace base; the folder they'll work in. */
export async function gitbutlerWorktree(cwd: string, name: string): Promise<{ path: string; branch: string }> {
  if (!inRepo(cwd)) throw new Error(`${cwd} isn’t a git repository, so there’s no branch to give them`);
  const slug = `deck/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'crew'}-${Date.now().toString(36).slice(-4)}`;
  const out = JSON.parse(await but(cwd, ['worktree', 'new', slug, '--json'])) as { path?: string; name?: string };
  if (!out.path) throw new Error('GitButler made no worktree');
  return { path: out.path, branch: out.name || slug };
}

export function gitbutlerApp(): App {
  return {
    info: () => ({ id: 'gitbutler', name: 'GitButler', group: 'gui', available: !!bin(), blurb: 'Their folder in GitButler; and, in Settings, a branch and worktree of their own for each new crew member.', note: bin() ? `Using ${bin()}.` : 'GitButler’s CLI isn’t on PATH (`but`, or BUT_BIN to point at it).' }),
    actions: (a: AgentState) => {
      const out: AppAction[] = [];
      if (inRepo(a.cwd)) out.push({ app: 'gitbutler', id: 'gui', label: 'Open in GitButler', hint: a.cwd });
      return out;
    },
    async act(a, action) {
      if (action !== 'gui') throw new Error(`No such GitButler action: ${action}`);
      if (!inRepo(a.cwd)) throw new Error('They have no git repository to show');
      const child = execFile(bin()!, ['-C', a.cwd!, 'gui'], () => { /* the GUI runs on its own */ });
      child.unref();
      return `GitButler: ${a.cwd}`;
    },
  };
}
