/**
 * The requests panel: just above the command line, one card for every open question on deck,
 * whoever asked it (crew or their subagents): who, the tool, the whole request with the tool's
 * input laid out (the command, the file and the change, the pattern…), and the answers, Make it so,
 * Always and Deny, in the same places every time. ⤢ opens the request in a window of its own. It
 * shows only while someone is waiting on you.
 */
import type { AgentState } from '../../../shared/orch';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';
import { showReport } from '../console/dialogs';
import { blocks, requestMarkdown } from './blocks';

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' } as Record<string, string>)[c]);

export function installAsks(ctx: Ctx, parts: Pick<Parts, 'bridge' | 'console'>) {
  const cmd = document.querySelector<HTMLElement>('#hud .cmd')!;
  const root = document.createElement('div');
  root.className = 'asks'; root.hidden = true; root.setAttribute('aria-label', 'Requests waiting on you');
  cmd.prepend(root);
  const opened = new Set<string>();   // cards opened out, by ask id

  function card(a: AgentState) {
    const ask = a.ask!;
    const parent = a.parentId ? parts.bridge.agent(a.parentId) : null;
    const standard = ask.kind === 'permission' || ask.options.every((o) => ['Allow', 'Always', 'Deny'].includes(o));
    const answer = (o: string) => `data-answer="${a.id}:${ask.id}:${encodeURIComponent(o)}"`;
    const acts = standard
      ? [['Allow', 'Make it so', 'primary'], ['Always', 'Always', 'ghost'], ['Deny', 'Deny', 'ghost']].map(([o, label, cls]) => `<button class="${cls}" ${answer(o)} ${ask.options.includes(o) ? '' : 'disabled'}>${label}</button>`).join('')
      : ask.options.map((o, i) => `<button class="${i === 0 ? 'primary' : 'ghost'}" ${answer(o)}>${esc(o)}</button>`).join('');
    const bl = blocks(ask), open = opened.has(ask.id);
    const detail = bl.map((b) => `<div class="blk ${b.kind || ''}"><small>${esc(b.label)}</small>${b.kind ? `<pre>${esc(b.body)}</pre>` : `<span>${esc(b.body)}</span>`}</div>`).join('');
    return `<article class="ask-card glass ${open ? 'open' : ''}" data-id="${a.id}" data-division="${a.division}">
      <header>
        <button class="who" data-select="${a.id}" title="Their console"><i class="dot"></i><b>${esc(a.name)}</b>${parent ? `<small>${esc(parent.name)}’s crew</small>` : ''}</button>
        ${ask.tool ? `<code>${esc(ask.tool)}</code>` : ''}
        <span class="text">${esc(ask.text)}</span>
        <button class="peek" data-peek="${a.id}" title="Open in a window">⤢</button>
      </header>
      ${detail ? `<div class="detail">${detail}</div><button class="more" data-more="${ask.id}">${open ? 'less' : 'more'}</button>` : ''}
      <div class="acts">${acts}</div>
    </article>`;
  }

  let last = '';
  function render() {
    const asking = parts.bridge.agents().filter((a) => a.ask);
    const key = asking.map((a) => `${a.id}:${a.ask!.id}:${opened.has(a.ask!.id)}`).join('|');
    if (key === last) return;
    last = key;
    root.hidden = !asking.length;
    root.innerHTML = asking.map(card).join('');
  }

  root.addEventListener('click', async (e) => {
    const t = (e.target as Element).closest<HTMLElement>('[data-answer],[data-select],[data-peek],[data-more]');
    if (!t) return;
    try {
      if (t.dataset.answer) { const [id, askId, choice] = t.dataset.answer.split(':'); await parts.bridge.answer(id, askId, decodeURIComponent(choice)); ctx.audio.blip(); }
      else if (t.dataset.select) parts.console.select(t.dataset.select);
      else if (t.dataset.more) { const k = t.dataset.more; if (opened.has(k)) opened.delete(k); else opened.add(k); last = ''; render(); }
      else if (t.dataset.peek) { const a = parts.bridge.agent(t.dataset.peek); if (a?.ask) showReport(document.querySelector<HTMLElement>('#console')!, `${a.name} asks`, requestMarkdown(a, a.ask)); }
    } catch (err) { ctx.events.emit('log', { id: 'err', agentId: '', ts: Date.now(), kind: 'error', text: (err as Error).message }); }
  });

  for (const ev of ['agent', 'gone', 'snapshot'] as const) ctx.events.on(ev, render);
  render();
  return { render };
}
