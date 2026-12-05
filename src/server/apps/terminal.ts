/**
 * The terminal: the runner's own way back into a session (`claude --resume …`, `codex resume …`),
 * or a shell in the agent's folder, in a new window of *your* terminal. Which one is read off the
 * environment the deck was started in (TERM_PROGRAM, TMUX, ZELLIJ…), DECK_TERMINAL picks another
 * by name, and failing all that it's the system terminal: Terminal.app, the first emulator found
 * on Linux, cmd on Windows. The terminals themselves are catalogued in terminals.ts.
 */
import { execFile } from 'node:child_process';
import type { AgentState, App } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';
import { resumeLinks } from './launch.js';
import { TERMINALS, type Terminal } from './terminals.js';

const LINUX_TERMS = ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xfce4-terminal', 'kitty', 'alacritty', 'xterm'];

/** The system terminal's opener: a new window running the command, or null when there's no terminal here. */
export function systemTerminal(): ((command: string) => Promise<void>) | null {
  if (process.platform === 'darwin') {
    return (command) => new Promise((ok, no) => execFile('osascript', ['-e', 'tell application "Terminal"', '-e', 'activate', '-e', `do script ${JSON.stringify(command)}`, '-e', 'end tell'], (e) => (e ? no(e) : ok())));
  }
  if (process.platform === 'win32') {
    return (command) => new Promise((ok, no) => execFile('cmd', ['/c', 'start', 'cmd', '/k', command], (e) => (e ? no(e) : ok())));
  }
  const term = LINUX_TERMS.map((t) => which(t)).find((t): t is string => !!t);
  if (!term) return null;
  return (command) => new Promise((ok, no) => {
    const shell = `${command}; exec $SHELL`;   // the window stays open once the session ends
    const args = /gnome-terminal|xfce4-terminal/.test(term) ? ['--', 'sh', '-c', shell] : ['-e', 'sh', '-c', shell];
    const child = execFile(term, args, (e) => (e ? no(e) : ok()));
    child.unref();
    setTimeout(ok, 300);   // most emulators stay attached: count the launch as done once it's up
  });
}

const SYSTEM: Terminal = {
  id: 'system', name: process.platform === 'darwin' ? 'Terminal' : process.platform === 'win32' ? 'cmd' : 'the terminal',
  find: () => (systemTerminal() ? 'system' : null),
  launch: async (cwd, command) => { const open = systemTerminal(); if (!open) throw new Error('No terminal emulator found on this computer'); await open(cwd ? `cd ${JSON.stringify(cwd)} && ${command}` : command); },
};

/** The terminal the deck was started from, going by what terminals leave in the environment. */
function fromEnvironment(): string | null {
  const env = process.env;
  if (env.TMUX) return 'tmux';
  if (env.ZELLIJ) return 'zellij';
  const tp = env.TERM_PROGRAM || '';
  if (tp === 'iTerm.app') return 'iterm';
  if (tp === 'ghostty') return 'ghostty';
  if (tp === 'WezTerm') return 'wezterm';
  if (tp === 'WarpTerminal') return 'warp';
  if (tp === 'Hyper') return 'hyper';
  if (tp === 'Apple_Terminal') return 'system';
  if (env.TERM === 'xterm-kitty' || env.KITTY_WINDOW_ID) return 'kitty';
  if (env.TERM === 'alacritty' || env.ALACRITTY_WINDOW_ID) return 'alacritty';
  return null;
}

/** Your terminal: DECK_TERMINAL by name, else the one the deck runs in, else the system's. */
export function pickTerminal(): { term: Terminal; how: string } {
  const all = [...TERMINALS, SYSTEM];
  const byId = (id: string | null) => (id ? all.find((t) => t.id === id || (id === 'terminal' && t.id === 'system')) : undefined);
  const chosen = byId(process.env.DECK_TERMINAL || null);
  if (chosen && chosen.find()) return { term: chosen, how: `DECK_TERMINAL=${process.env.DECK_TERMINAL}` };
  const mine = byId(fromEnvironment());
  if (mine && mine.find()) return { term: mine, how: 'the terminal the deck was started from' };
  return { term: SYSTEM, how: 'the system terminal' };
}

/** A window in your terminal, in `cwd`, running `command`; for the apps that are TUIs. */
export async function openInTerminal(cwd: string | undefined, command: string): Promise<string | void> {
  const { term } = pickTerminal();
  if (!term.find()) throw new Error('No terminal emulator found to run that in');
  return term.launch(cwd, command, '');
}

export function terminalApp(): App {
  return {
    info: () => {
      const { term, how } = pickTerminal();
      const names = all().map((t) => t.id).join(', ');
      return { id: 'terminal', name: 'Terminal', group: 'tools', available: !!term.find(), blurb: 'Their session resumed in a new window of your terminal, or a shell in their folder.', note: term.find() ? `Using ${term.name} (${how}). DECK_TERMINAL picks another: ${names}.${term.note ? ` ${term.note}` : ''}` : 'No terminal emulator found on this computer.' };
    },
    actions: (a: AgentState) => {
      const { term } = pickTerminal();
      const out = resumeLinks(a.open).map((l, i) => ({ app: 'terminal', id: `resume:${i}`, label: term.folderOnly ? `Open in ${term.name}` : `Resume in ${term.name}`, hint: l.command }));
      if (!out.length && a.cwd) out.push({ app: 'terminal', id: 'shell', label: term.folderOnly ? `Open in ${term.name}` : `Shell in ${term.name}`, hint: a.cwd });
      return out;
    },
    async act(a, action) {
      const { term } = pickTerminal();
      if (!term.find()) throw new Error('No terminal emulator found on this computer');
      const link = action.startsWith('resume:') ? resumeLinks(a.open)[Number(action.split(':')[1])] : null;
      if (action.startsWith('resume:') && !link?.command) throw new Error('Nothing to open in a terminal');
      try {
        // the links already `cd` where they need to; a plain shell starts in the folder
        const said = await term.launch(link ? undefined : a.cwd, link?.command || 'true', a.name);
        return said || `${term.name}: ${link?.command || a.cwd}`;
      } catch (e) {
        const msg = String((e as Error).message || e);
        if (msg.includes('-1743')) throw new Error('macOS blocked the deck from controlling the terminal: allow it under System Settings → Privacy & Security → Automation, for the app you ran the deck from.');
        throw new Error(`Couldn’t open ${term.name}: ${msg.split('\n')[0]}`);
      }
    },
  };
  function all() { return [...TERMINALS, SYSTEM]; }
}
