/**
 * herdr as an app: a deck session handed to one of its panes. For an agent that came from herdr
 * ("Show in herdr") it focuses the pane. For one the deck is running, "Open in herdr" splits a
 * pane in their folder, resumes the runner's own session there (`claude --resume …`), and focuses
 * it; the deck's own process on that session is stopped first, since two can't share it, so from
 * then on the agent is herdr's to watch (the deck shows them as handed over).
 */
import { existsSync } from 'node:fs';
import type { AgentState, App, AppAction } from '../../shared/orch.js';
import { herdrLink, herdrSock, type Json } from '../herdr-sock.js';

export function herdrApp(): App {
  let available = existsSync(herdrSock());
  let checked = false;
  const link = herdrLink();
  const probe = async () => {
    if (checked || !available) return available;
    checked = true;
    try { await link.call('ping', {}); } catch { available = false; }
    return available;
  };
  const resume = (a: AgentState) => a.open.find((l) => l.command && /\b(resume|attach)\b/.test(l.command))?.command;
  return {
    async info() {
      await probe();
      return { id: 'herdr', name: 'herdr', group: 'gui', available, blurb: 'A session in one of herdr’s panes: the terminal itself, with herdr watching it.', note: available ? `Socket ${herdrSock()}.` : 'herdr isn’t running: launch `herdr`, then restart the deck (HERDR_SOCK if its socket is elsewhere).' };
    },
    actions: (a: AgentState) => {
      const out: AppAction[] = [];
      if (a.backend === 'herdr' && a.sessionId) out.push({ app: 'herdr', id: 'focus', label: 'Show in herdr', hint: `pane ${a.sessionId}` });
      else if (resume(a)) out.push({ app: 'herdr', id: 'open', label: a.status === 'done' || a.status === 'error' ? 'Open in herdr' : 'Hand to herdr', hint: resume(a) });
      return out;
    },
    async act(a, action, deck) {
      if (!(await probe())) throw new Error('herdr isn’t running');
      if (action === 'focus') {
        if (a.backend !== 'herdr' || !a.sessionId) throw new Error(`${a.name} isn’t in a herdr pane`);
        await link.call('agent.focus', { target: a.sessionId }); return `herdr: pane ${a.sessionId}`;
      }
      const command = resume(a);
      if (!command) throw new Error('This session has no way to resume');
      const live = a.status !== 'done' && a.status !== 'error';
      if (live) { await deck.stop(a.id); deck.note(a.id, 'Handed to herdr'); }
      const split = await link.call('pane.split', { direction: 'right', cwd: a.cwd || null, focus: true });
      const pane = String((split.pane as Json)?.pane_id || split.pane_id || '');
      if (!pane) throw new Error('herdr gave no pane');
      await link.call('pane.send_text', { pane_id: pane, text: `${command}\n` });
      await link.call('pane.focus', { pane_id: pane }).catch(() => { /* older herdr: the split already focused it */ });
      return `herdr: ${command}`;
    },
  };
}
