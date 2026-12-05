/**
 * The console: the glass panel for one crew member (what they're on, their log, their crew,
 * what they've used, the orders you can give), the engage dialog for a new one, the roster, the
 * all-hands log, and confirmations ("Make it so"). Opening it on an agent selects them: the main
 * viewer and the holo follow, and the command line talks to them.
 */
import type { AgentSpec, AgentState, LogEntry } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { Panel } from './panel';
import { confirm, engageForm, showReport } from './dialogs';

/** An agent's whole log as markdown: what they said in full, the rest as lines. */
function logMarkdown(entries: LogEntry[], a: AgentState) {
  const MARK: Record<string, string> = { tool: '⚙', result: '↳', ask: '❓', answer: '✓', you: '›', system: '·', error: '✕', spawn: '＋' };
  const lines = entries.map((e) => {
    const when = new Date(e.ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    if (e.kind === 'say') return `**${when}** ${a.name}:\n\n${e.text}`;
    if (e.kind === 'think') return `**${when}** _${e.text}_`;
    return `**${when}** ${MARK[e.kind] || '·'} ${e.tool ? `\`${e.tool}\` ` : ''}${e.text.includes('\n') ? `\n\n\`\`\`\n${e.text}\n\`\`\`` : e.text}`;
  });
  return `# ${a.name}\n\n${a.task}\n\n---\n\n${lines.join('\n\n')}`;
}

export function installConsole(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'hud' | 'crew'>) {
  const s = ctx.settings;
  let selectedId: string | null = null;
  const root = document.querySelector<HTMLElement>('#console')!;
  const panel = new Panel(root, ctx, parts.bridge);

  const selected = () => (selectedId ? parts.bridge.agent(selectedId) : null);

  function select(id: string | null, keepHolo = false) {
    if (id === selectedId && id) { panel.show(id); return; }
    selectedId = id;
    panel.show(id);
    const a = selected();
    // the holo shows the top-level agent's crew even when you pick a subagent out of it
    const top = a && keepHolo ? topOf(a) : a;
    ctx.events.emit('select', top);
    if (a && top !== a) ctx.events.emit('select', a);
    if (a) ctx.view.focus = parts.crew.member(top?.id || a.id)?.wisp.headWorld() ?? null;
  }
  const topOf = (a: AgentState): AgentState => { let x = a; while (x.parentId) { const p = parts.bridge.agent(x.parentId); if (!p) break; x = p; } return x; };

  async function engage(task = '') {
    const spec = await engageForm(root, { ctx, backends: parts.bridge.backends(), task });
    if (!spec) return;
    if (!s.recentTasks.includes(spec.task)) { s.recentTasks.unshift(spec.task); s.recentTasks = s.recentTasks.slice(0, 6); }
    if (spec.cwd) s.recentFolders = [spec.cwd, ...s.recentFolders.filter((f) => f !== spec.cwd)].slice(0, 8);
    s.backend = spec.backend; s.cwd = spec.cwd || ''; s.model = spec.model || ''; if (spec.authorization) s.authorization = spec.authorization; ctx.save();
    ctx.audio.chirp();
    try {
      const a = await parts.bridge.start(spec as AgentSpec);
      select(a.id);
    } catch (e) { parts.hud.toast((e as Error).message, 'error'); }
  }

  panel.onAct = async (act, a) => {
    try {
      if (act === 'stop') { if (await confirm(root, `Stop ${a.name}?`, 'Their subagents stop with them.')) { await parts.bridge.stop(a.id); ctx.audio.blip(); } }
      else if (act === 'pause') await parts.bridge.pause(a.id);
      else if (act === 'resume') await parts.bridge.resume(a.id);
      else if (act === 'compact') { await parts.bridge.compact(a.id); parts.hud.toast(`Compacting ${a.name}’s context`); }
      else if (act === 'move') { parts.crew.move(a.id); select(null); }   // the console closes so the deck is clear to click
      else if (act === 'dismiss') { if (a.status !== 'done' && a.status !== 'error' ? await confirm(root, `Dismiss ${a.name}?`, 'They stop and leave the deck.') : true) { await parts.bridge.dismiss(a.id); if (selectedId === a.id) select(null); } }
      else if (act === 'engage') engage();
      else if (act === 'close') select(null);
      else if (act === 'parent' && a.parentId) select(a.parentId);
      else if (act.startsWith('child:')) select(act.slice(6), true);
      else if (act === 'report') { if (a.report) showReport(root, `${a.name}: report`, a.report); }
      else if (act === 'log') showReport(root, `${a.name}: log`, logMarkdown(parts.bridge.log(a.id), a));
      else if (act.startsWith('answer:')) { const [, askId, choice] = act.split(':'); await parts.bridge.answer(a.id, askId, decodeURIComponent(choice)); ctx.audio.blip(); }
      else if (act.startsWith('app:')) {
        // the toolbar: a page the deck opens itself, or an action the server performs
        const [, app, ...rest] = act.split(':'); const action = rest.join(':');
        const known = (await parts.bridge.actions(a.id)).find((x) => x.app === app && x.id === action);
        if (known?.url) { window.open(known.url, '_blank', 'noopener'); return; }
        parts.hud.toast(await parts.bridge.act(a.id, app, action));
        ctx.audio.blip();
      }
    } catch (e) { parts.hud.toast((e as Error).message, 'error'); }
  };
  panel.onSelect = (id) => select(id, true);
  panel.onPeek = (e, a) => showReport(root, `${a?.name || parts.bridge.agent(e.agentId)?.name || 'deck'}: ${e.kind === 'ask' ? 'asks' : e.kind}${e.tool ? ` · ${e.tool}` : ''}`, e.text);

  ctx.events.on('agent', (a) => { if (a.id === selectedId) panel.refresh(); else if (selectedId && (a.parentId === selectedId || panel.showsRoster())) panel.refresh(); });
  ctx.events.on('log', (e) => { if (e.agentId === selectedId || panel.showsLog()) panel.refresh(); });
  ctx.events.on('gone', (id) => { if (id === selectedId) select(null); else panel.refresh(); });
  ctx.events.on('snapshot', () => panel.refresh());
  ctx.events.on('apps', () => panel.refresh());
  ctx.events.on('start', () => { if (!parts.bridge.agents().length) setTimeout(() => engage(), 600); });

  ctx.keys.add('window', (e) => {
    if (e.key !== 'Escape') return false;
    if (root.querySelector('.dialog')) return false;
    if (panel.isOpen) { select(null); return true; }
    return false;
  });
  ctx.keys.bind({ key: ['e', 'E'], run: () => engage() });
  ctx.keys.bind({ key: 'Tab', preventDefault: true, run: () => { const tops = parts.bridge.agents().filter((a) => !a.parentId); if (!tops.length) return; const i = tops.findIndex((a) => a.id === selectedId); select(tops[(i + 1) % tops.length].id); } });

  return {
    select,
    selected,
    engage,
    toggleLog: () => panel.toggle('log'),
    toggleRoster: () => panel.toggle('roster'),
  };
}
