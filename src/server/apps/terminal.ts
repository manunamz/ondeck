// The terminal: the runner's own way back into a session (`claude --resume …`, `codex resume …`),
// opened in a new terminal window on this computer. macOS: Terminal.app through osascript;
// Linux: the first terminal emulator found; Windows: a new cmd window.
import { execFile } from 'node:child_process';
import type { AgentState, App } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';

/** The links that go back into the session (`claude --resume …`), not herdr's own commands or a `cd`. */
const resumes = (a: AgentState) => a.open.filter((l) => l.command && /\b(resume|attach)\b/.test(l.command));

const LINUX_TERMS = ['x-terminal-emulator', 'gnome-terminal', 'konsole', 'xfce4-terminal', 'kitty', 'alacritty', 'xterm'];

function opener(): ((command: string) => Promise<void>) | null {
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

export function terminalApp(): App {
  const open = opener();
  return {
    info: () => ({ id: 'terminal', name: 'Terminal', available: !!open, blurb: 'The runner’s own session, resumed in a terminal window.', note: open ? undefined : 'No terminal emulator found on this computer.' }),
    actions: (a: AgentState) => resumes(a).map((l, i) => ({ app: 'terminal', id: `open:${i}`, label: l.label, hint: l.command })),
    async act(a, action) {
      const link = resumes(a)[Number(action.split(':')[1])];
      if (!link?.command || !open) throw new Error('Nothing to open in a terminal');
      try { await open(link.command); } catch (e) {
        const msg = String((e as Error).message || e);
        if (msg.includes('-1743')) throw new Error('macOS blocked the deck from controlling Terminal: allow it under System Settings → Privacy & Security → Automation, for the app you ran the deck from.');
        throw new Error(`Couldn’t open a terminal: ${msg.split('\n')[0]}`);
      }
      return `Terminal: ${link.command}`;
    },
  };
}
