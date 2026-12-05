// The agent's folder, revealed in the file manager. (The editors are apps of their own: editors.ts.)
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { AgentState, App, AppAction } from '../../shared/orch.js';
import { which } from '../plugins/proc.js';

const run = (bin: string, args: string[]) => new Promise<void>((ok, no) => { const c = execFile(bin, args, (e) => (e ? no(e) : ok())); c.unref(); setTimeout(ok, 500); });

export function folderApp(): App {
  const reveal = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'explorer' : which('xdg-open');
  return {
    info: () => ({ id: 'folder', name: 'Folder', group: 'files', available: !!reveal, blurb: 'The folder they work in, in the file manager.' }),
    actions: (a: AgentState) => {
      if (!a.cwd || !existsSync(a.cwd)) return [];
      const out: AppAction[] = [];
      if (reveal) out.push({ app: 'folder', id: 'reveal', label: 'Reveal folder', hint: a.cwd });
      return out;
    },
    async act(a, action) {
      if (!a.cwd) throw new Error('They have no folder');
      if (action !== 'reveal') throw new Error(`No such folder action: ${action}`);
      if (!reveal) throw new Error('No file manager found');
      await run(reveal, [a.cwd]); return `Revealed ${a.cwd}`;
    },
  };
}
