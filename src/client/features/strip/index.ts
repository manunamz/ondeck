/**
 * The crew strip: a little wisp for every crew member, in a row just above the requests and the
 * command line, each in their own colour with their status on it (a ring that pulses while they
 * work, goes red when they need you, dims when they're done) and their subagents counted. Click
 * one to open their log in the console; shift-click (or a tap on the ⌖) to add them to who the
 * command line talks to; the ⌖ all button talks to everyone.
 */
import type { AgentState } from '../../../shared/orch';
import { STATUS_WORD } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { lookFor } from '../crew/look';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
/** The wisp's silhouette, the flame from the logo. */
const FLAME = 'M12 2c1.2 2.6 3.8 4.6 4.8 7.4 1 2.8.4 6-1.6 8.1A6.9 6.9 0 0 1 12 20a6.9 6.9 0 0 1-3.2-2.5c-2-2.1-2.6-5.3-1.6-8.1C8.2 6.6 10.8 4.6 12 2z';

export function installStrip(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'console' | 'hud'>) {
  const cmd = document.querySelector<HTMLElement>('#hud .cmd')!;
  const root = document.createElement('div');
  root.className = 'strip'; root.hidden = true; root.setAttribute('aria-label', 'Crew');
  cmd.prepend(root);
  /** Who the command line talks to, beyond whoever's selected: picked here, or everyone. */
  const targets = new Set<string>();
  let everyone = false;

  function icon(a: AgentState, selectedId: string | null) {
    const look = lookFor(a.name, a.division, ctx.settings.era, ctx.settings.crew[a.name]);
    const kids = parts.bridge.children(a.id);
    const busy = kids.filter((k) => k.status !== 'done' && k.status !== 'error').length;
    const on = a.id === selectedId, picked = everyone || targets.has(a.id);
    return `<button class="wisp ${on ? 'on' : ''} ${picked ? 'picked' : ''}" data-id="${a.id}" data-status="${a.status}" title="${esc(a.name)}: ${esc(STATUS_WORD[a.status])}${a.tool ? ` · ${esc(a.tool)}` : ''}${a.ask ? ' · needs you' : ''} (click: their log; shift-click: talk to them)">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${FLAME}" fill="${esc(look.body)}"/></svg>
      <i class="ring"></i>${a.ask ? '<i class="hand">?</i>' : ''}${kids.length ? `<em class="kids" title="${kids.length} subagents, ${busy} busy">${busy || kids.length}</em>` : ''}
      <b>${esc(a.name)}</b>
    </button>`;
  }

  let last = '';
  function render() {
    const crew = parts.bridge.agents().filter((a) => !a.parentId);
    const sel = parts.console.selected()?.id || null;
    for (const id of targets) if (!crew.some((a) => a.id === id)) targets.delete(id);
    const key = crew.map((a) => `${a.id}:${a.status}:${a.tool}:${!!a.ask}:${parts.bridge.children(a.id).map((k) => k.status).join('')}`).join('|') + `#${sel}#${[...targets].join(',')}#${everyone}`;
    if (key === last) return;
    last = key;
    root.hidden = !crew.length;
    root.innerHTML = crew.map((a) => icon(a, sel)).join('') + (crew.length > 1 ? `<button class="all ${everyone ? 'picked' : ''}" data-all title="Talk to everyone">⌖ all</button>` : '');
  }

  root.addEventListener('click', (e) => {
    const t = (e.target as Element).closest<HTMLElement>('button');
    if (!t) return;
    if (t.hasAttribute('data-all')) { everyone = !everyone; if (everyone) targets.clear(); }
    else if (t.dataset.id) {
      if (e.shiftKey || e.metaKey || e.ctrlKey) { everyone = false; if (targets.has(t.dataset.id)) targets.delete(t.dataset.id); else targets.add(t.dataset.id); }
      else { targets.clear(); everyone = false; parts.console.select(t.dataset.id); }
    }
    last = ''; render(); parts.hud.placeholder();
  });
  for (const ev of ['agent', 'gone', 'snapshot', 'select'] as const) ctx.events.on(ev, render);
  ctx.changes.on('crew', () => { last = ''; render(); });
  render();

  return {
    render,
    /** Who the command line is talking to, picked on the strip: everyone, several, or nobody in particular. */
    targets: (): AgentState[] | 'all' | null => (everyone ? 'all' : targets.size ? parts.bridge.agents().filter((a) => targets.has(a.id)) : null),
    clearTargets: () => { targets.clear(); everyone = false; last = ''; render(); },
  };
}
