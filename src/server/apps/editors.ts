/**
 * The editor: the agent's folder opened in a new window of *your* editor. Which one is read off
 * $VISUAL or $EDITOR (code, cursor, zed, subl, idea…; a terminal editor like vim opens in your
 * terminal), DECK_EDITOR picks one by name, and failing those it's the first of the known editors
 * that's installed. With VS Code and its Claude Code extension, a Claude Code session is resumed
 * in the editor itself. Found on PATH or as a macOS bundle, so an editor counts even when its
 * shell command was never installed.
 */
import { existsSync, readdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AgentState, App, AppAction } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';
import { binary, detach, mac, macApp, openUrl, sq } from './launch.js';
import { openInTerminal } from './terminal.js';

interface Editor {
  id: string;
  name: string;
  /** The shell commands that mean this editor, as $EDITOR or DECK_EDITOR would say. */
  aka: string[];
  find(): string | null;
  /** Opens `cwd` in a new window. */
  open(cwd: string): Promise<void>;
  /** Offered only when the folder has this (Xcode wants a project). */
  wants?(cwd: string): boolean;
}

/** The JetBrains Toolbox puts its launchers here when they're not on PATH. */
const toolbox = path.join(os.homedir(), 'Library', 'Application Support', 'JetBrains', 'Toolbox', 'scripts');
const jetbrains = (bin: string, app: string): Editor => ({
  id: bin, name: app, aka: [bin],
  find: () => which(bin) || (existsSync(path.join(toolbox, bin)) ? path.join(toolbox, bin) : null) || macApp(app),
  open: (cwd) => { const b = which(bin) || (existsSync(path.join(toolbox, bin)) ? path.join(toolbox, bin) : null); return b ? detach(b, [cwd]) : detach('open', ['-na', `${app}.app`, '--args', cwd]); },
});

/** The VS Code family: the CLI on PATH, else the one inside the bundle. */
const codeLike = (bins: string[], app: string): string | null => binary(bins, undefined, { app, inside: `Contents/Resources/app/bin/${bins[0]}` });

export const EDITORS: Editor[] = [
  { id: 'vscode', name: 'VS Code', aka: ['code', 'code-insiders', 'vscode'], find: () => codeLike(['code'], 'Visual Studio Code'), open: (cwd) => detach(codeLike(['code'], 'Visual Studio Code')!, ['-n', cwd]) },
  { id: 'cursor', name: 'Cursor', aka: ['cursor'], find: () => codeLike(['cursor'], 'Cursor'), open: (cwd) => detach(codeLike(['cursor'], 'Cursor')!, ['-n', cwd]) },
  { id: 'devin', name: 'Devin Desktop', aka: ['devin-desktop', 'windsurf', 'surf'], find: () => binary(['devin-desktop', 'windsurf', 'surf']) || macApp('Devin') || macApp('Windsurf'), open: (cwd) => { const b = binary(['devin-desktop', 'windsurf', 'surf']); return b ? detach(b, [cwd]) : detach('open', ['-na', macApp('Devin') ? 'Devin.app' : 'Windsurf.app', '--args', cwd]); } },
  { id: 'zed', name: 'Zed', aka: ['zed'], find: () => binary(['zed'], undefined, { app: 'Zed', inside: 'Contents/MacOS/cli' }), open: (cwd) => detach(binary(['zed'], undefined, { app: 'Zed', inside: 'Contents/MacOS/cli' })!, ['-n', cwd]) },
  { id: 'sublime', name: 'Sublime Text', aka: ['subl', 'sublime', 'sublime_text'], find: () => binary(['subl'], undefined, { app: 'Sublime Text', inside: 'Contents/SharedSupport/bin/subl' }), open: (cwd) => detach(binary(['subl'], undefined, { app: 'Sublime Text', inside: 'Contents/SharedSupport/bin/subl' })!, ['-n', cwd]) },
  jetbrains('idea', 'IntelliJ IDEA'), jetbrains('webstorm', 'WebStorm'), jetbrains('pycharm', 'PyCharm'), jetbrains('goland', 'GoLand'), jetbrains('rider', 'Rider'), jetbrains('clion', 'CLion'), jetbrains('phpstorm', 'PhpStorm'), jetbrains('rubymine', 'RubyMine'),
  { id: 'xcode', name: 'Xcode', aka: ['xed', 'xcode'], find: () => (mac && which('xed') && macApp('Xcode') ? which('xed') : null), wants: (cwd) => { try { return readdirSync(cwd).some((n) => /\.(xcodeproj|xcworkspace)$/.test(n) || n === 'Package.swift'); } catch { return false; } }, open: (cwd) => detach(which('xed')!, [cwd]) },
  { id: 'emacs', name: 'Emacs', aka: ['emacsclient', 'emacs'], find: () => which('emacsclient'), open: (cwd) => detach(which('emacsclient')!, ['-n', cwd]) },
];

/** Editors that live in the terminal: the folder opens in a window of your terminal running them. */
const TERMINAL_EDITORS = ['vim', 'nvim', 'vi', 'nano', 'micro', 'hx', 'helix', 'kak'];

const claudeExtension = () => { const d = path.join(os.homedir(), '.vscode', 'extensions'); try { return readdirSync(d).some((n) => n.startsWith('anthropic.claude-code')); } catch { return false; } };

/** Your editor: DECK_EDITOR, else $VISUAL / $EDITOR, else the first known editor installed. */
export function pickEditor(): { editor: Editor; how: string } | { terminal: string; how: string } | null {
  const named = (value: string | undefined, how: string) => {
    const word = (value || '').trim().split(/\s+/)[0]; if (!word) return null;
    const base = path.basename(word);
    const e = EDITORS.find((x) => x.id === base || x.aka.includes(base));
    if (e && e.find()) return { editor: e, how };
    if (TERMINAL_EDITORS.includes(base) && which(base)) return { terminal: base, how };
    return null;
  };
  return named(process.env.DECK_EDITOR, 'DECK_EDITOR') || named(process.env.VISUAL, '$VISUAL') || named(process.env.EDITOR, '$EDITOR')
    || (() => { const e = EDITORS.find((x) => x.find()); return e ? { editor: e, how: 'the first editor found' } : null; })();
}

export function editorApp(): App {
  return {
    info: () => {
      const pick = pickEditor();
      const name = pick ? ('editor' in pick ? pick.editor.name : pick.terminal) : null;
      return { id: 'editor', name: 'Editor', group: 'tools', available: !!pick, blurb: 'Their folder in a new window of your editor. With VS Code and the Claude Code extension: their session, resumed there.', note: pick ? `Using ${name} (${pick.how}). DECK_EDITOR, $VISUAL or $EDITOR pick another: ${EDITORS.map((e) => e.aka[0]).join(', ')}, or a terminal editor.` : 'No editor found: set $EDITOR, or install one.' };
    },
    actions: (a: AgentState) => {
      const pick = pickEditor();
      if (!pick || !a.cwd || !existsSync(a.cwd)) return [];
      if ('terminal' in pick) return [{ app: 'editor', id: 'open', label: `Open in ${pick.terminal}`, hint: a.cwd }];
      if (pick.editor.wants && !pick.editor.wants(a.cwd)) return [];
      const out: AppAction[] = [{ app: 'editor', id: 'open', label: `Open in ${pick.editor.name}`, hint: a.cwd }];
      if (pick.editor.id === 'vscode' && a.backend === 'claude-code' && a.sessionId && claudeExtension()) out.unshift({ app: 'editor', id: 'claude', label: 'Resume in VS Code', hint: `Claude Code extension, session ${a.sessionId}` });
      return out;
    },
    async act(a, action) {
      if (!a.cwd) throw new Error('They have no folder');
      const pick = pickEditor(); if (!pick) throw new Error('No editor found');
      if ('terminal' in pick) { await openInTerminal(a.cwd, `${pick.terminal} ${sq(a.cwd)}`); return `${pick.terminal}: ${a.cwd}`; }
      await pick.editor.open(a.cwd);
      if (action === 'claude' && a.sessionId) {
        // the extension's link resumes a session of the folder open in that window, so the window first
        await new Promise((r) => setTimeout(r, 1500));
        await openUrl(`vscode://anthropic.claude-code/open?session=${encodeURIComponent(a.sessionId)}`);
        return `VS Code: Claude Code on session ${a.sessionId}`;
      }
      return `${pick.editor.name}: ${a.cwd}`;
    },
  };
}
