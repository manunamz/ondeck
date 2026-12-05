/**
 * The agent orchestration apps that take a hand-off from outside, each its own app: Claude Desktop
 * (the deck's Claude Code session carried over whole) and the Codex app (its thread) as the agent
 * apps; Conductor (a workspace on the folder with the orders as the prompt) as the GUI
 * orchestrator; Claude Squad, CCManager and Xum (in your terminal, on the folder) as the terminal
 * ones. Apps with no way in from outside (Emdash, Nimbalyst, Vibe Kanban's
 * UI, Paradev's workspaces) aren't here; the README says why.
 */
import { existsSync } from 'node:fs';
import path from 'node:path';
import type { AgentState, App, AppAction, Deck } from '../../shared/orch.js';
import { isLive } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';
import { detach, macApp, openUrl } from './launch.js';
import { openInTerminal } from './terminal.js';

const inRepo = (cwd?: string) => !!cwd && existsSync(path.join(cwd, '.git'));
const enc = encodeURIComponent;

/** A window of your terminal on the folder, running a TUI. */
const inTerminal = (cwd: string | undefined, command: string) => openInTerminal(cwd, command);

/** The deck's own process has the session; hand it over whole by stopping that first. */
async function release(a: AgentState, deck: Deck) { if (isLive(a.status)) { await deck.stop(a.id); deck.note(a.id, 'Handed over: the deck let go of the session.'); } }

export const ORCHESTRATORS: [string, App][] = [
  ['claude-desktop', {
    info: () => ({ id: 'claude-desktop', name: 'Claude Desktop', group: 'agent', available: !!macApp('Claude') && !!which('claude', 'CLAUDE_BIN'), blurb: 'Their Claude Code session opened in Claude Desktop (claude --desktop --resume), or the folder as a new one.', note: macApp('Claude') ? 'Needs Claude Code 2.1.285+ and a Claude subscription for --desktop.' : 'Claude Desktop isn’t here.' }),
    actions: (a: AgentState) => {
      if (!macApp('Claude')) return [];
      const out: AppAction[] = [];
      if (a.backend === 'claude-code' && a.sessionId && which('claude', 'CLAUDE_BIN')) out.push({ app: 'claude-desktop', id: 'resume', label: 'Resume in Claude Desktop', hint: `claude --desktop --resume ${a.sessionId}` });
      if (a.cwd) out.push({ app: 'claude-desktop', id: 'new', label: 'Open folder in Claude Desktop', hint: a.cwd });
      return out;
    },
    async act(a, action, deck) {
      if (action === 'resume' && a.sessionId) { await release(a, deck); await detach(which('claude', 'CLAUDE_BIN')!, ['--desktop', '--resume', a.sessionId], a.cwd); return `Claude Desktop: session ${a.sessionId}`; }
      if (!a.cwd) throw new Error('They have no folder');
      await openUrl(`claude://code/new?folder=${enc(a.cwd)}`); return `Claude Desktop: ${a.cwd}`;
    },
  }],
  ['codex-app', {
    info: () => ({ id: 'codex-app', name: 'Codex app', group: 'agent', available: !!(macApp('Codex') || macApp('ChatGPT')), blurb: 'Their Codex thread opened in the Codex (ChatGPT) desktop app, or the folder as a new one.', note: macApp('Codex') || macApp('ChatGPT') ? undefined : 'The Codex / ChatGPT desktop app isn’t here.' }),
    actions: (a: AgentState) => {
      if (!(macApp('Codex') || macApp('ChatGPT'))) return [];
      const out: AppAction[] = [];
      if (a.backend === 'codex' && a.sessionId) out.push({ app: 'codex-app', id: 'thread', label: 'Open in Codex app', hint: `codex://threads/${a.sessionId}` });
      else if (a.cwd) out.push({ app: 'codex-app', id: 'new', label: 'Open folder in Codex app', hint: a.cwd });
      return out;
    },
    async act(a, action, deck) {
      if (action === 'thread' && a.sessionId) { await release(a, deck); await openUrl(`codex://threads/${enc(a.sessionId)}`); return `Codex app: thread ${a.sessionId}`; }
      if (!a.cwd) throw new Error('They have no folder');
      await openUrl(`codex://threads/new?path=${enc(a.cwd)}${a.task ? `&prompt=${enc(a.task)}` : ''}`); return `Codex app: ${a.cwd}`;
    },
  }],
  ['conductor', {
    info: () => ({ id: 'conductor', name: 'Conductor', group: 'gui', available: !!macApp('Conductor'), blurb: 'A Conductor workspace on their repository, with their orders as the prompt (the repository has to be in Conductor already).', note: macApp('Conductor') ? undefined : 'Conductor isn’t here.' }),
    actions: (a: AgentState) => (macApp('Conductor') && inRepo(a.cwd) ? [{ app: 'conductor', id: 'workspace', label: 'Open in Conductor', hint: a.cwd }] : []),
    async act(a) {
      if (!inRepo(a.cwd)) throw new Error('They have no git repository');
      await openUrl(`conductor://prompt=${enc(a.task)}&path=${enc(a.cwd!)}`); return `Conductor: ${a.cwd}`;
    },
  }],
  ['claude-squad', {
    info: () => ({ id: 'claude-squad', name: 'Claude Squad', group: 'tui', available: !!which('cs') && !!which('tmux'), blurb: 'Claude Squad in a terminal on their repository; a Claude Code session is given as the program to run.', note: which('cs') ? (which('tmux') ? undefined : 'Needs tmux.') : 'cs isn’t on PATH (brew install claude-squad).' }),
    actions: (a: AgentState) => (which('cs') && which('tmux') && inRepo(a.cwd) ? [{ app: 'claude-squad', id: 'open', label: 'Open in Claude Squad', hint: a.cwd }] : []),
    async act(a, _action, deck) {
      if (!inRepo(a.cwd)) throw new Error('They have no git repository');
      const program = a.backend === 'claude-code' && a.sessionId ? ` -p ${JSON.stringify(`claude --resume ${a.sessionId}`)}` : '';
      if (program) await release(a, deck);
      await inTerminal(a.cwd, `cs${program}`); return `Claude Squad: ${a.cwd}`;
    },
  }],
  ['ccmanager', {
    info: () => ({ id: 'ccmanager', name: 'CCManager', group: 'tui', available: !!which('ccmanager'), blurb: 'CCManager in a terminal on their repository.', note: which('ccmanager') ? undefined : 'ccmanager isn’t on PATH (npm i -g ccmanager).' }),
    actions: (a: AgentState) => (which('ccmanager') && inRepo(a.cwd) ? [{ app: 'ccmanager', id: 'open', label: 'Open in CCManager', hint: a.cwd }] : []),
    async act(a) { if (!inRepo(a.cwd)) throw new Error('They have no git repository'); await inTerminal(a.cwd, 'ccmanager'); return `CCManager: ${a.cwd}`; },
  }],
  ['xum', {
    info: () => ({ id: 'xum', name: 'Xum', group: 'tui', available: !!(which('xum') || which('mux')), blurb: 'Their orders run by Xum (was Mux) in a terminal, on their folder.', note: which('xum') || which('mux') ? undefined : 'xum isn’t on PATH (npm i -g @coder/xum).' }),
    actions: (a: AgentState) => ((which('xum') || which('mux')) && a.cwd ? [{ app: 'xum', id: 'run', label: 'Run in Xum', hint: a.task }] : []),
    async act(a) { if (!a.cwd) throw new Error('They have no folder'); await inTerminal(a.cwd, `${which('xum') ? 'xum' : 'mux'} run --dir ${JSON.stringify(a.cwd)} ${JSON.stringify(a.task)}`); return `Xum: ${a.task}`; },
  }],
];
