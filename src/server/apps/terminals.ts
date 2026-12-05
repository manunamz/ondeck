/**
 * The terminals the deck knows how to open a window in, straight from their own docs: iTerm2,
 * Ghostty, kitty, WezTerm, Alacritty, Warp, tmux, Zellij and Hyper (the system terminal is in
 * terminal.ts, which is also the app: it picks the one you use).
 */
import { execFile } from 'node:child_process';
import { which } from '../plugins/proc.js';
import { binary, detach, mac, macApp, openUrl, osascript, shellArgv, shellLine } from './launch.js';

export interface Terminal {
  id: string;
  name: string;
  /** Where it is, or null when it isn't here. */
  find(): string | null;
  /** A new window (or pane) in `cwd` running `command`, left at a shell after. */
  launch(cwd: string | undefined, command: string, title: string): Promise<string | void>;
  /** Can't run a command: it opens on the folder and the command is for pasting. */
  folderOnly?: boolean;
  note?: string;
}

const run = (bin: string, args: string[]) => new Promise<string>((ok, no) => execFile(bin, args, { timeout: 5000 }, (e, out) => (e ? no(e) : ok(out))));

export const TERMINALS: Terminal[] = [
  {
    id: 'iterm', name: 'iTerm2',
    find: () => macApp('iTerm'),
    // the AppleScript dictionary: a window with the default profile, then the line typed into its shell
    launch: (cwd, command) => osascript(['tell application "iTerm2"', 'activate', 'set w to (create window with default profile)', `tell current session of w to write text ${JSON.stringify(shellLine(cwd, command, false))}`, 'end tell']),
  },
  {
    id: 'ghostty', name: 'Ghostty',
    find: () => (mac ? macApp('Ghostty') : which('ghostty')),
    // macOS: a new instance through `open` (the bundled binary's -e isn't supported); Linux: the CLI
    launch: (cwd, command) => mac
      ? detach('open', ['-na', 'Ghostty.app', '--args', ...(cwd ? [`--working-directory=${cwd}`] : []), '--wait-after-command=true', '--quit-after-last-window-closed=true', '-e', ...shellArgv(cwd, command)])
      : detach(which('ghostty')!, [...(cwd ? [`--working-directory=${cwd}`] : []), '--wait-after-command=true', '-e', ...shellArgv(cwd, command)]),
  },
  {
    id: 'kitty', name: 'kitty',
    find: () => binary(['kitty'], undefined, { app: 'kitty', inside: 'Contents/MacOS/kitty' }),
    launch: (cwd, command) => detach(binary(['kitty'], undefined, { app: 'kitty', inside: 'Contents/MacOS/kitty' })!, [...(cwd ? ['--directory', cwd] : []), '--hold', ...shellArgv(cwd, command, false)]),
  },
  {
    id: 'wezterm', name: 'WezTerm',
    find: () => binary(['wezterm'], undefined, { app: 'WezTerm', inside: 'Contents/MacOS/wezterm' }),
    launch: (cwd, command) => detach(binary(['wezterm'], undefined, { app: 'WezTerm', inside: 'Contents/MacOS/wezterm' })!, ['start', ...(cwd ? ['--cwd', cwd] : []), '--', ...shellArgv(cwd, command)]),
  },
  {
    id: 'alacritty', name: 'Alacritty',
    find: () => binary(['alacritty'], undefined, { app: 'Alacritty', inside: 'Contents/MacOS/alacritty' }),
    launch: (cwd, command) => detach(binary(['alacritty'], undefined, { app: 'Alacritty', inside: 'Contents/MacOS/alacritty' })!, [...(cwd ? ['--working-directory', cwd] : []), '--hold', '-e', ...shellArgv(cwd, command, false)]),
  },
  {
    id: 'warp', name: 'Warp', folderOnly: true, note: 'Warp’s URL scheme opens a tab on a folder; it can’t run a command, so the command is given to paste.',
    find: () => (mac ? macApp('Warp') : which('warp-terminal')),
    launch: async (cwd, command) => { await openUrl(`warp://action/new_tab?path=${encodeURIComponent(cwd || process.cwd())}`); return `Warp opened on the folder. Paste: ${command}`; },
  },
  {
    id: 'tmux', name: 'tmux', note: 'A new window in the running tmux server (the one attached in your terminal).',
    find: () => which('tmux'),
    launch: async (cwd, command) => {
      try { await run(which('tmux')!, ['ls']); } catch { throw new Error('No tmux server is running'); }
      await detach(which('tmux')!, ['new-window', ...(cwd ? ['-c', cwd] : []), shellLine(cwd, command)]);
    },
  },
  {
    id: 'zellij', name: 'Zellij', note: 'A new pane in the first running Zellij session.',
    find: () => which('zellij'),
    launch: async (cwd, command) => {
      let session = '';
      try { session = (await run(which('zellij')!, ['list-sessions', '--short'])).split('\n').map((l) => l.trim().split(/\s+/)[0]).find(Boolean) || ''; } catch { /* none */ }
      if (!session) throw new Error('No Zellij session is running');
      await detach(which('zellij')!, ['--session', session, 'action', 'new-pane', ...(cwd ? ['--cwd', cwd] : []), '--', ...shellArgv(cwd, command, false)]);
    },
  },
  {
    id: 'hyper', name: 'Hyper', folderOnly: true, note: 'Hyper takes a folder and no command, so the command is given to paste.',
    find: () => which('hyper') || macApp('Hyper'),
    launch: async (cwd, command) => { if (which('hyper')) await detach(which('hyper')!, [cwd || process.cwd()]); else await detach('open', ['-b', 'co.zeit.hyper', cwd || process.cwd()]); return `Hyper opened on the folder. Paste: ${command}`; },
  },
];
