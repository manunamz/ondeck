// The console panel's three faces: one crew member, the roster, and the all-hands log.
import type { AgentState, AppAction, LogEntry } from '../../../shared/orch';
import { APP_GROUPS, STATUS_WORD } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { installBridge } from '../bridge';

type Bridge = ReturnType<typeof installBridge>;
type Face = 'agent' | 'roster' | 'log';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);
const ago = (ts: number) => { const s = Math.max(0, (Date.now() - ts) / 1000); return s < 60 ? `${Math.floor(s)}s` : s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h`; };
const fmt = (n: number) => (n > 999999 ? `${(n / 1e6).toFixed(1)}M` : n > 999 ? `${(n / 1e3).toFixed(1)}k` : `${n}`);
const KIND_MARK: Record<string, string> = { say: '💬', think: '💭', tool: '⚙', result: '↳', ask: '❓', answer: '✓', you: '›', system: '·', error: '✕', spawn: '＋' };

function line(e: LogEntry, names?: Map<string, string>, unfolded?: Set<string>) {
  const long = e.text.length > 200 || e.text.split('\n').length > 3, full = long && unfolded?.has(`${e.agentId}:${e.ts}`);
  return `<li class="k-${e.kind}${long ? ' long' : ''}${full ? ' full' : ''}" data-entry="${e.agentId}:${e.ts}"><span class="mark">${KIND_MARK[e.kind] || '·'}</span>${names ? `<b>${esc(names.get(e.agentId) || 'deck')}</b> ` : ''}${e.tool ? `<code>${esc(e.tool)}</code> ` : ''}<span class="t">${esc(e.text)}</span>${long ? `<button class="more" data-act="more">${full ? 'less' : 'more'}</button>` : ''}<time>${ago(e.ts)}</time><button class="peek" data-act="peek" title="Open in a window">⤢</button></li>`;
}

/**
 * The orders bar: three rows that never move. Log, Move and Compact on top; Dismiss, Stop and
 * Pause beneath; the answers last, Deny, Always and Make it so (the open question's own choices,
 * greyed out when there's no question or a choice isn't offered). Anything that doesn't apply is
 * greyed out. A plain question with choices of its own puts those in the last row instead.
 */
function orders(a: AgentState, can: string[]) {
  const live = a.status !== 'done' && a.status !== 'error';
  const ask = a.ask;
  const standard = !ask || ask.kind === 'permission' || ask.options.every((o) => ['Allow', 'Always', 'Deny'].includes(o));
  const answer = (o: string) => `answer:${ask ? ask.id : ''}:${encodeURIComponent(o)}`;
  const answers = standard
    ? [['Deny', 'Deny', 'ghost'], ['Always', 'Always', 'ghost'], ['Allow', 'Make it so', 'primary']].map(([o, label, cls]) => `<button class="${cls}" data-act="${answer(o)}" ${ask && ask.options.includes(o) ? '' : 'disabled'}>${label}</button>`).join('')
    : ask!.options.map((o, i) => `<button class="${i === 0 ? 'primary' : 'ghost'}" data-act="${answer(o)}">${esc(o)}</button>`).join('');
  const pause = a.status === 'paused' ? '<button data-act="resume">▶ Resume</button>' : `<button data-act="pause" ${live && can.includes('pause') ? '' : 'disabled'}>❚❚ Pause</button>`;
  return `<div class="row">
        <button data-act="log" title="Their whole log, in a window">▤ Log</button>
        <button data-act="move" ${a.parentId ? 'disabled' : ''} title="Move them to another chair or pane: click it next">⇄ Move</button>
        <button data-act="compact" ${live && can.includes('compact') ? '' : 'disabled'} title="Fold their context so far into a summary">⇣ Compact</button>
      </div><div class="row">
        <button class="ghost" data-act="dismiss">Dismiss</button>
        <button data-act="stop" ${live && can.includes('stop') ? '' : 'disabled'}>■ Stop</button>${pause}
      </div><div class="row answers">${answers}</div>`;
}

export class Panel {
  face: Face = 'agent';
  id: string | null = null;
  onAct?: (act: string, a: AgentState) => void;
  onSelect?: (id: string) => void;
  /** A log line opened in a window of its own. */
  onPeek?: (entry: LogEntry, a: AgentState | null) => void;

  /** Long log lines opened out, by agent:ts, so a refresh keeps them open. */
  private readonly unfolded = new Set<string>();
  /** What the apps offer the agent on show, fetched when it changes (by agent, session, folder, end). */
  private actions: { key: string; list: AppAction[] } | null = null;

  constructor(private readonly root: HTMLElement, private readonly ctx: Ctx, private readonly bridge: Bridge) {
    root.innerHTML = '<aside class="console glass" hidden></aside>';
    root.querySelector('aside')!.addEventListener('click', (e) => {
      const t = (e.target as Element).closest<HTMLElement>('[data-act],[data-select],[data-face]');
      if (!t) {
        // the text of a long line opens it out, and closes it again
        const li = (e.target as Element).closest<HTMLElement>('li.long'); const more = li?.querySelector<HTMLElement>('[data-act=more]');
        if (more && window.getSelection()?.toString() === '') more.click();
        return;
      }
      if (t.dataset.select) { this.onSelect?.(t.dataset.select); return; }
      if (t.dataset.face) { this.face = t.dataset.face as Face; this.refresh(); return; }
      if (t.dataset.act === 'peek') { const li = t.closest<HTMLElement>('li')!; const e = this.entry(li.dataset.entry!); if (e) this.onPeek?.(e, this.id ? bridge.agent(this.id) : null); return; }
      if (t.dataset.act === 'more') { const li = t.closest<HTMLElement>('li')!; const k = li.dataset.entry!; if (this.unfolded.has(k)) this.unfolded.delete(k); else this.unfolded.add(k); li.classList.toggle('full'); t.textContent = li.classList.contains('full') ? 'less' : 'more'; return; }
      const a = this.id ? bridge.agent(this.id) : null;
      if (t.dataset.act === 'close' || t.dataset.act === 'engage' || a) this.onAct?.(t.dataset.act!, a || ({} as AgentState));
    });
  }

  /** The log entry a line stands for, by its agent:ts key. */
  private entry(key: string) { const [agentId, ts] = key.split(':'); return (agentId ? this.bridge.log(agentId) : this.bridge.allLog()).find((e) => e.ts === Number(ts)) || this.bridge.allLog().find((e) => e.ts === Number(ts)) || null; }

  get el() { return this.root.querySelector<HTMLElement>('aside')!; }
  get isOpen() { return !this.el.hidden; }
  showsLog() { return this.isOpen && this.face === 'log'; }
  showsRoster() { return this.isOpen && this.face === 'roster'; }

  /** The toolbar's buttons for `a`: cached by what they depend on, fetched when that moves. */
  private toolbar(a: AgentState) {
    const key = `${a.id}:${a.sessionId || ''}:${a.cwd || ''}:${a.open.length}:${a.status === 'done' || a.status === 'error'}`;
    if (this.actions?.key !== key) {
      const want = key;
      this.actions = { key, list: this.actions?.key.startsWith(`${a.id}:`) ? this.actions.list : [] };
      this.bridge.actions(a.id).then((list) => { if (this.actions?.key === want) { this.actions.list = list; this.refresh(); } }).catch(() => { /* no server, or an older one */ });
    }
    const hidden = new Set(this.ctx.settings.hiddenApps);
    const list = this.actions.list.filter((x) => !hidden.has(x.app));
    if (!list.length) return '';
    // a row per kind of app, in the groups' order
    const groupOf = new Map(this.bridge.apps().map((i) => [i.id, i.group]));
    const rows = APP_GROUPS.map((g) => ({ g, acts: list.filter((x) => (groupOf.get(x.app) || 'files') === g.id) })).filter((r) => r.acts.length);
    return `<nav class="apps" aria-label="Open in">${rows.map((r) => `<div class="app-group"><small>${esc(r.g.label)}</small>${r.acts.map((x) => `<button data-act="app:${esc(x.app)}:${esc(x.id)}" title="${esc(x.hint || x.label)}">${x.url ? '↗' : '⇥'} ${esc(x.label)}</button>`).join('')}</div>`).join('')}</nav>`;
  }

  show(id: string | null) {
    this.id = id;
    if (id) this.face = 'agent';
    this.el.hidden = !id && this.face === 'agent';
    this.refresh();
  }

  toggle(face: Face) {
    if (this.isOpen && this.face === face) { this.el.hidden = true; this.face = 'agent'; if (!this.id) return; this.el.hidden = false; this.refresh(); return; }
    this.face = face; this.el.hidden = false; this.refresh();
  }

  refresh() {
    if (this.el.hidden) return;
    const a = this.id ? this.bridge.agent(this.id) : null;
    const tabs = `<nav class="faces"><button data-face="agent" class="${this.face === 'agent' ? 'on' : ''}" ${a ? '' : 'disabled'}>${a ? esc(a.name) : 'Crew member'}</button><button data-face="roster" class="${this.face === 'roster' ? 'on' : ''}">Roster</button><button data-face="log" class="${this.face === 'log' ? 'on' : ''}">All hands</button><button class="x" data-act="close" aria-label="Close">✕</button></nav>`;
    const log = this.el.querySelector('.log');
    const atBottom = !log || log.scrollTop + log.clientHeight >= log.scrollHeight - 30;
    this.el.innerHTML = tabs + (this.face === 'roster' ? this.roster() : this.face === 'log' ? this.allHands() : a ? this.agent(a) : '<p class="empty">Nobody selected.</p>');
    const l = this.el.querySelector('.log');
    if (l && atBottom) l.scrollTop = l.scrollHeight;
  }

  private agent(a: AgentState) {
    const b = this.bridge;
    const kids = b.children(a.id);
    const parent = a.parentId ? b.agent(a.parentId) : null;
    const can = (b.backends().find((x) => x.id === a.backend)?.can || []) as string[];
    const live = a.status !== 'done' && a.status !== 'error';
    const u = a.usage;
    return `
      <header class="who" data-status="${a.status}" data-division="${a.division}">
        ${parent ? `<button class="crumb" data-act="parent">↖ ${esc(parent.name)}</button>` : ''}
        <h2><i class="dot"></i>${esc(a.name)} <small>${esc(a.division)} · ${esc(a.backend)}${a.role ? ` · ${esc(a.role)}` : ''}</small></h2>
        <p class="status">${esc(STATUS_WORD[a.status])}${a.tool ? ` · <code>${esc(a.tool)}</code>` : ''}${a.progress ? ` · ${a.progress.done}/${a.progress.total}` : ''}</p>
        <p class="task">${esc(a.task)}</p>
      </header>
      <div class="stats">
        <span><b>${fmt(u.input + u.output)}</b> tokens</span>
        ${u.cost ? `<span><b>$${u.cost.toFixed(3)}</b></span>` : ''}
        <span><b>${a.turns}</b> turns</span>
        <span><b>${ago(a.startedAt)}</b> on deck</span>
        ${a.model ? `<span><b>${esc(a.model)}</b></span>` : ''}
        ${a.cwd ? `<span title="${esc(a.cwd)}"><b>${esc(a.cwd.split('/').slice(-1)[0])}</b></span>` : ''}
      </div>
      ${this.toolbar(a)}
      ${kids.length ? `<section class="crew"><h3>Their crew <small>(in the holo over the core)</small></h3><ul>${kids.map((k) => `<li><button data-select="${k.id}" data-status="${k.status}"><i class="dot"></i><b>${esc(k.name)}</b> <span>${esc(k.status === 'working' && k.tool ? k.tool : STATUS_WORD[k.status])}</span><small>${esc(k.task)}</small></button></li>`).join('')}</ul></section>` : ''}
      <ol class="log">${b.log(a.id).slice(-120).map((e) => line(e, undefined, this.unfolded)).join('')}</ol>
      ${a.ask ? `<div class="ask"><b>${esc(a.ask.text)}</b></div>` : ''}
      <footer class="orders">${orders(a, can)}</footer>`;
  }

  private roster() {
    const tops = this.bridge.agents().filter((a) => !a.parentId);
    return `<ul class="roster">${tops.map((a) => `<li><button data-select="${a.id}" data-status="${a.status}" data-division="${a.division}" class="${a.id === this.id ? 'on' : ''}"><i class="dot"></i><b>${esc(a.name)}</b><span>${esc(a.status === 'working' && a.tool ? a.tool : STATUS_WORD[a.status])}${a.children.length ? ` · ${a.children.length} sub` : ''}</span><small>${esc(a.task)}</small></button></li>`).join('')}</ul>
      ${tops.length ? '' : '<p class="empty">Nobody on deck.</p>'}<footer class="orders"><button class="primary" data-act="engage">+ Engage</button></footer>`;
  }

  private allHands() {
    const names = new Map(this.bridge.agents().map((a) => [a.id, a.name]));
    const log = this.bridge.allLog().filter((e) => this.ctx.settings.showThoughts || e.kind !== 'think');
    return `<ol class="log all">${log.map((e) => line(e, names, this.unfolded)).join('')}</ol>${log.length ? '' : '<p class="empty">Quiet so far.</p>'}`;
  }
}
