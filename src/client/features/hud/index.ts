/**
 * The HUD: the strip along the top (the deck's name, the condition, the link to the hub), the
 * command line along the bottom (type to the selected crew member, or engage a new one), toasts,
 * and the demo note. Enter jumps to the command line, L opens the log, M mutes, Escape clears.
 */
import { DEMO, demoBadge, demoNote, installDemoLinks } from '../../demo';
import type { AgentState } from '../../../shared/orch';
import { ORDERS, orderOf, parseRecipients } from './recipients';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export function installHud(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'console' | 'settings' | 'strip'>) {
  const s = ctx.settings;
  const root = document.querySelector<HTMLElement>('#hud')!;
  root.innerHTML = `
    <div class="hud-top">
      <div class="brand glass"><img class="mark" src="${import.meta.env.BASE_URL}favicon.svg" alt=""><b>On Deck</b>${demoBadge()}<span class="cond"><i></i><span class="cond-word">condition green</span></span><span class="link" title="Where the crew runs"></span></div>
      <div class="tools">
        <button class="glass" data-roster title="Crew roster (R)">⌬ <span>Crew</span></button>
        <button class="glass" data-log title="Log (L)">▤ <span>Log</span></button>
        <button class="glass" data-mute title="Mute (M)">🔊</button>
        <button class="glass" data-settings title="Settings (,)">⚙ <span>Settings</span></button>
      </div>
    </div>
    <div class="toasts" aria-live="polite"></div>
    <div class="demo-hint glass" hidden>${DEMO ? `<span>${demoNote()} <button type="button" class="live-link" data-live="Putting real agents on deck">⚡ How to run the live deck</button></span>` : '<span>No local server: the crew is on <b>scripted lines</b>. Run <code>yarn dev</code> to put real agents on deck.</span>'}<button data-dismiss aria-label="Dismiss">✕</button></div>
    <div class="stick" aria-hidden="true"><div class="nub"></div></div>
    <div class="cmd">
      <div class="chips"></div>
      <form class="bar glass" autocomplete="off">
        <span class="prompt">›</span>
        <input name="cmd" placeholder="Give an order… (Enter to engage a new crew member)" maxlength="2000" aria-label="Command line">
        <button type="submit" class="send">Send</button>
      </form>
    </div>`;
  // the thumbstick (phones): push to walk, tap to sit back down
  const stick = root.querySelector<HTMLElement>('.stick')!, nub = stick.querySelector<HTMLElement>('.nub')!;
  let stickFrom: { x: number; y: number; moved: number } | null = null;
  stick.addEventListener('pointerdown', (e) => { stickFrom = { x: e.clientX, y: e.clientY, moved: 0 }; stick.setPointerCapture(e.pointerId); });
  stick.addEventListener('pointermove', (e) => {
    if (!stickFrom) return;
    const dx = e.clientX - stickFrom.x, dy = e.clientY - stickFrom.y, r = 40;
    stickFrom.moved = Math.max(stickFrom.moved, Math.hypot(dx, dy));
    const len = Math.hypot(dx, dy), k = len > r ? r / len : 1;
    nub.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
    ctx.view.stick = { x: (dx * k) / r, y: (dy * k) / r };
  });
  const stickUp = () => { if (stickFrom && stickFrom.moved < 6) { ctx.view.home(); ctx.audio.blip(); } stickFrom = null; nub.style.transform = ''; ctx.view.stick = { x: 0, y: 0 }; };
  stick.addEventListener('pointerup', stickUp); stick.addEventListener('pointercancel', stickUp);
  const input = root.querySelector<HTMLInputElement>('input[name=cmd]')!;
  const form = root.querySelector<HTMLFormElement>('form')!;
  const chips = root.querySelector<HTMLElement>('.chips')!;
  let muted = !!s.audio.muted;
  const setMuted = (m: boolean) => { muted = m; root.querySelector('[data-mute]')!.textContent = m ? '🔇' : '🔊'; ctx.audio.setMuted(m); s.audio.muted = m; ctx.save(); };
  if (muted) setMuted(true);

  function toast(msg: string, kind = 'info', ms = kind === 'error' ? 8000 : 4000) {
    const box = root.querySelector('.toasts')!;
    for (const el of box.children) if ((el as HTMLElement).dataset.msg === msg) return;
    const el = document.createElement('div');
    el.className = `toast glass ${kind}`; el.dataset.msg = msg; el.textContent = msg;
    while (box.children.length >= 3) box.firstElementChild?.remove();
    el.addEventListener('click', () => el.remove());
    box.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms);
  }

  /** Who a line goes to: `@Name`s in it (several for several, `@all` for everyone), else who's picked on the strip, else who's selected. */
  function recipients(text: string): { to: AgentState[]; rest: string; everyone: boolean } {
    const crew = parts.bridge.agents().filter((a) => !a.parentId);
    const named = parseRecipients(text, crew);
    const rest = named.rest;
    if (named.named) return { to: named.to, rest, everyone: named.everyone };
    const picked = parts.strip?.targets();
    if (picked === 'all') return { to: crew, rest, everyone: true };
    if (picked?.length) return { to: picked, rest, everyone: false };
    const a = parts.console.selected();
    return { to: a ? [a] : [], rest, everyone: false };
  }

  /** The command line goes to whoever's picked or selected; with nobody, it's a new order. */
  function placeholder() {
    const { to, everyone } = recipients('');
    const a = to.length === 1 ? to[0] : null;
    input.placeholder = everyone ? 'Tell everyone something…' : to.length > 1 ? `Tell ${to.map((x) => x.name).join(', ')} something…` : a ? `Tell ${a.name} something… (@Name or @all for others; /compact, /stop, /dismiss)` : 'Give an order… (Enter to engage a new crew member; @Name talks to someone)';
    chips.innerHTML = to.length
      ? ['Status report.', 'Hold there, what are you doing?', 'Good. Carry on.', 'Belay that, try another way.'].map((c) => `<button type="button" data-chip="${esc(c)}">${esc(c)}</button>`).join('')
      : (s.recentTasks.slice(0, 3).map((c) => `<button type="button" data-chip="${esc(c)}">${esc(c)}</button>`).join('') + '<button type="button" data-engage>+ Engage</button>');
  }

  /** A line to one or more of the crew, or an order: /compact, /stop, /dismiss, /pause, /resume. */
  async function tell(to: AgentState[], text: string) {
    const order = orderOf(text);
    // an order to the finished crew is moot; they sit it out (dismiss is the one they take)
    const takers = order && order !== 'dismiss' ? to.filter((a) => a.status !== 'done' && a.status !== 'error') : to;
    for (const a of takers) {
      try {
        if (order === 'compact') await parts.bridge.compact(a.id);
        else if (order === 'stop') await parts.bridge.stop(a.id);
        else if (order === 'pause') await parts.bridge.pause(a.id);
        else if (order === 'resume') await parts.bridge.resume(a.id);
        else if (order === 'dismiss') { await parts.bridge.dismiss(a.id); if (parts.console.selected()?.id === a.id) parts.console.select(null); }
        else await parts.bridge.send(a.id, text);
      } catch (err) { toast(`${a.name}: ${(err as Error).message}`, 'error'); }
    }
    if (order) toast(takers.length ? `${ORDERS[order]}: ${takers.map((a) => a.name).join(', ')}` : `${ORDERS[order]}: nobody still running`);
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = input.value.trim();
    const { to, rest } = recipients(v);
    if (!v) { if (!to.length) parts.console.engage(); return; }
    input.value = '';
    if (to.length) void tell(to, rest || v);
    else parts.console.engage(v);
    ctx.audio.blip();
  });
  root.addEventListener('click', (e) => {
    const t = (e.target as Element).closest('button');
    if (!t) return;
    if (t.hasAttribute('data-log')) parts.console.toggleLog();
    if (t.hasAttribute('data-roster')) parts.console.toggleRoster();
    if (t.hasAttribute('data-settings')) parts.settings.open();
    if (t.hasAttribute('data-mute')) setMuted(!muted);
    if (t.hasAttribute('data-engage')) parts.console.engage();
    if (t.hasAttribute('data-dismiss')) root.querySelector<HTMLElement>('.demo-hint')!.hidden = true;
    if (t.dataset.chip) { const { to } = recipients(''); if (to.length) void tell(to, t.dataset.chip); else parts.console.engage(t.dataset.chip); }
  });

  // the console and anything else on the right keep clear of the command block, whatever it holds (strip, requests, pills, the line)
  const cmdBlock = root.querySelector<HTMLElement>('.cmd')!;
  const measure = () => document.documentElement.style.setProperty('--cmd-h', `${Math.ceil(cmdBlock.getBoundingClientRect().height)}px`);
  new ResizeObserver(measure).observe(cmdBlock);
  measure();

  installDemoLinks();
  const cond = root.querySelector<HTMLElement>('.cond')!;
  ctx.ticks.add('hud', () => {
    const c = ctx.rooms.condition;
    if (cond.dataset.c !== c) { cond.dataset.c = c; cond.querySelector('.cond-word')!.textContent = `condition ${c}`; }
  });
  const link = root.querySelector<HTMLElement>('.link')!;
  const showLink = () => { link.textContent = parts.bridge.remote ? (parts.bridge.linked() ? '● hub' : '○ hub lost') : '◌ in-page crew'; link.classList.toggle('down', parts.bridge.remote && !parts.bridge.linked()); };
  ctx.events.on('link', showLink);
  ctx.events.on('start', () => { showLink(); placeholder(); root.querySelector<HTMLElement>('.demo-hint')!.hidden = parts.bridge.remote; });
  ctx.events.on('select', placeholder);
  ctx.events.on('ask', ({ agent, ask }) => toast(`${agent.name} asks: ${ask.text}`, 'ask', 6000));
  ctx.events.on('agent', (a) => { if (a.status === 'done' && !a.parentId) toast(`${a.name}: ${a.outcome || 'done'}`); if (a.status === 'error') toast(`${a.name}: ${a.outcome || 'error'}`, 'error'); });
  ctx.events.on('log', (e) => { if (e.kind === 'error' && !e.agentId) toast(e.text, 'error'); });

  ctx.keys.bind({ key: 'Enter', preventDefault: true, run: () => input.focus() });
  ctx.keys.bind({ key: ['l', 'L'], run: () => parts.console.toggleLog() });
  ctx.keys.bind({ key: ['r', 'R'], run: () => parts.console.toggleRoster() });
  ctx.keys.bind({ key: ['m', 'M'], run: () => setMuted(!muted) });
  ctx.keys.bind({ key: ',', run: () => parts.settings.open() });

  return { toast, focusInput: () => input.focus(), placeholder };
}
