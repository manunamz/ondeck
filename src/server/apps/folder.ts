// The agent's folder: revealed in the file manager, or opened in an editor that's on PATH.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { AgentState, App, AppAction } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';

const run = (bin: string, args: string[]) => new Promise<void>((ok, no) => { const c = execFile(bin, args, (e) => (e ? no(e) : ok())); c.unref(); setTimeout(ok, 500); });

export function folderApp(): App {
  const reveal = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : which('xdg-open');
  const editors = [['code', 'VS Code'], ['cursor', 'Cursor'], ['zed', 'Zed'], ['subl', 'Sublime Text']].filter(([bin]) => which(bin));
  return {
    info: () => ({ id: 'folder', name: 'Folder', available: !!reveal || editors.length > 0, blurb: 'The folder they work in, in the file manager or an editor.' }),
    actions: (a: AgentState) => {
      if (!a.cwd || !existsSync(a.cwd)) return [];
      const out: AppAction[] = [];
      if (reveal) out.push({ app: 'folder', id: 'reveal', label: 'Reveal folder', hint: a.cwd });
      for (const [bin, name] of editors) out.push({ app: 'folder', id: `editor:${bin}`, label: `Open in ${name}`, hint: a.cwd });
      return out;
    },
    async act(a, action) {
      if (!a.cwd) throw new Error('They have no folder');
      if (action === 'reveal') { if (!reveal) throw new Error('No file manager found'); await run(reveal, [a.cwd]); return `Revealed ${a.cwd}`; }
      const bin = action.replace(/^editor:/, '');
      const ed = editors.find(([b]) => b === bin); if (!ed) throw new Error(`No editor ${bin}`);
      await run(which(bin)!, [a.cwd]);
      return `${ed[1]}: ${a.cwd}`;
    },
  };
}
