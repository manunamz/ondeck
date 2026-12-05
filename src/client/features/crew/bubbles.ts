// Name tags and speech bubbles over the crew's heads, in the glass style. A tag names them, their
// division and what they're up to; the bubble shows what they're saying (typed out), their
// thinking dots, or the question they're waiting on, with its buttons.
import type { Ask } from '../../../shared/orch';
import { STATUS_WORD } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { Member } from './index';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export class Bubbles {
  members: Member[] = [];
  hovered: Member | null = null;
  onTag?: (m: Member) => void;
  onAnswer?: (m: Member, ask: Ask, choice: string) => void;

  constructor(private readonly ctx: Ctx, private readonly root: HTMLElement) {
    root.addEventListener('click', (e) => {
      const t = e.target as HTMLElement;
      const el = t.closest<HTMLElement>('.agent-ui');
      if (!el) return;
      const m = this.members.find((x) => x.agent.id === el.dataset.id);
      if (!m) return;
      const b = t.closest<HTMLButtonElement>('button[data-choice]');
      if (b && m.agent.ask) { this.onAnswer?.(m, m.agent.ask, b.dataset.choice!); return; }
      if (t.closest('.tag')) this.onTag?.(m);
    });
  }

  setMembers(ms: Member[]) {
    this.members = ms;
    for (const el of [...this.root.children]) if (!ms.some((m) => m.agent.id === (el as HTMLElement).dataset.id)) el.remove();
    for (const m of ms) {
      // a member can be a fresh object for an agent that already has its element (the chairs were rebuilt)
      let el = this.root.querySelector<HTMLElement>(`[data-id="${m.agent.id}"]`);
      if (!el) {
        el = document.createElement('div');
        el.className = 'agent-ui'; el.dataset.id = m.agent.id;
        el.innerHTML = '<div class="bubble"></div><div class="tag"><i></i><b></b><small></small></div>';
        el.querySelector('.bubble')!.addEventListener('click', (e) => { if (!(e.target as Element).closest('button')) this.onTag?.(m); });   // the bubble opens their console, like the tag
        this.root.appendChild(el);
      }
      m.el = el;
    }
  }

  hover(m: Member | null) {
    this.hovered = m;
    for (const x of this.members) x.el?.classList.toggle('hover', x === m);
  }

  update() {
    const t = this.ctx.time();
    for (const m of this.members) {
      const el = m.el; if (!el) continue;
      const a = m.agent, w = m.wisp;
      const p = this.ctx.project(w.topWorld());
      el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      el.style.opacity = p.visible ? '1' : '0';
      el.classList.toggle('selected', m.selected);
      el.classList.toggle('front', p.visible && !p.behind);
      const tagKey = `${a.name}|${a.status}|${a.division}|${a.tool || ''}`;
      if (m.tagKey !== tagKey) {
        m.tagKey = tagKey;
        el.querySelector('.tag b')!.textContent = a.name;
        el.querySelector('.tag small')!.textContent = a.status === 'working' && a.tool ? a.tool : STATUS_WORD[a.status];
        el.dataset.division = a.division; el.dataset.status = a.status;
      }
      // the bubble: the line typing out while they report (and a while after), the question, or the dots
      const said = a.status === 'speaking' ? w.shown : t - m.saidAt < 6 ? a.lastSaid : '';
      const bubKey = a.ask ? `ask|${a.ask.id}` : said ? `say|${said}` : a.status === 'thinking' ? 'think' : '';
      if (m.bubKey !== bubKey) {
        m.bubKey = bubKey;
        const bub = el.querySelector<HTMLElement>('.bubble')!;
        if (a.ask) bub.innerHTML = `<div class="ask">${esc(a.ask.text)}</div><div class="acts">${a.ask.options.map((o, i) => `<button type="button" class="${i === 0 ? 'ok' : ''}" data-choice="${esc(o)}">${i === 0 ? 'Make it so' : esc(o)}</button>`).join('')}</div>`;
        else if (said) bub.innerHTML = a.report && a.report.length > said.length ? `<span class="said">${esc(said)}</span><span class="full">${esc(a.report)}</span>` : esc(said);   // hover shows the whole report
        else if (a.status === 'thinking') bub.innerHTML = '<span class="dots"><b></b><b></b><b></b></span>';
        bub.classList.toggle('on', !!bubKey);
        bub.classList.toggle('asking', !!a.ask);
      }
    }
  }
}
