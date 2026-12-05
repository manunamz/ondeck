/**
 * herdr (herdr.dev): the terminal multiplexer that watches agents in its panes. Over its socket
 * (src/server/herdr-sock.ts: NDJSON JSON-RPC at ~/.config/herdr/herdr.sock, protocol 22) the deck lists the agents herdr
 * already sees and puts them on deck, follows `pane.agent_status_changed`, prompts them with
 * `agent.prompt`, and starts new ones in a fresh pane (`pane.split` then `agent.start`). herdr
 * reads status off the screen, so what it knows is idle / working / blocked / done; what the
 * agent says isn't on this API (use the console's "open in herdr" for the terminal itself).
 * Agents don't start here from the engage form (adoptOnly): they come from herdr's panes, or a
 * deck session is handed to herdr by the herdr app (src/server/apps/herdr.ts).
 */
import { existsSync } from 'node:fs';
import type { AgentSpec, Backend, Bus, Session } from '../../shared/orch.js';
import { herdrLink, herdrSock, type Json } from '../herdr-sock.js';
import { brief } from './proc.js';

interface AgentInfo { pane_id: string; name?: string | null; agent?: string | null; display_agent?: string | null; agent_status: 'idle' | 'working' | 'blocked' | 'done' | 'unknown'; cwd?: string | null; agent_session?: { kind: string; value: string } | null }
const STATUS: Record<AgentInfo['agent_status'], 'idle' | 'working' | 'asking' | 'done'> = { idle: 'idle', working: 'working', blocked: 'asking', done: 'done', unknown: 'idle' };

export function herdr(): Backend {
  let available = existsSync(herdrSock());
  const link = herdrLink();
  const buses = new Map<string, Bus>(); // pane id → bus
  const session = (pane: string, cwd?: string | null): Session => ({
    send: async (text) => { await link.call('agent.prompt', { target: pane, text }); },
    stop: async () => { await link.call('agent.send_keys', { target: pane, keys: ['C-c'] }).catch(() => { /* herdr may have no agent there any more */ }); },
    open: () => [{ label: 'Show in herdr', command: `herdr agent focus ${pane}` }],   // the herdr app does this from the toolbar; the link is for the record
  });
  return {
    info: () => ({ id: 'herdr', name: 'herdr', available, can: ['send', 'stop', 'open', 'cwd', 'models'], models: ['claude', 'codex', 'gemini', 'aider', 'goose'], adoptOnly: true, blurb: 'Agents in herdr’s panes, status read off their screens.', note: available ? `Socket ${herdrSock()}. Statuses from herdr (idle / working / blocked / done); their words stay in the terminal.` : 'herdr isn’t running (no socket; HERDR_SOCK to point at it).' }),
    attach(hub) {
      if (!available) return;
      link.onEvent = (kind, data) => {
        if (kind === 'pane.agent_detected') { void adopt(); return; }
        if (kind !== 'pane.agent_status_changed') return;
        const b = buses.get(String(data.pane_id));
        if (b) b.state({ status: STATUS[(data.agent_status as AgentInfo['agent_status']) || 'unknown'], tool: null, ...(data.title ? { lastSaid: brief(String(data.title), 200) } : {}) });
      };
      // the agents herdr sees come on deck; status changes come per pane, so each new pane is subscribed to
      const adopt = async () => {
        const r = await link.call('agent.list');
        for (const a of (r.agents as AgentInfo[]) || []) {
          const id = `herdr-${a.pane_id}`;
          if (hub.has(id) || buses.has(a.pane_id)) continue;
          const bus = hub.adopt({ name: a.name || a.display_agent || a.agent || `pane ${a.pane_id}`, task: `${a.display_agent || a.agent || 'agent'} in ${a.cwd || 'a pane'}`, backend: 'herdr', cwd: a.cwd || undefined }, session(a.pane_id, a.cwd), id);
          bus.state({ status: STATUS[a.agent_status], sessionId: a.agent_session?.value || a.pane_id });
          buses.set(a.pane_id, bus);
        }
        await link.listen([{ type: 'pane.agent_detected' }, ...[...buses.keys()].map((pane_id) => ({ type: 'pane.agent_status_changed', pane_id }))]);
      };
      adopt().catch(() => { available = false; /* herdr not answering: it shows as not here */ });
      const poll = setInterval(() => { if (available) adopt().catch(() => { /* herdr busy or gone: next time */ }); }, 10000);   // belt and braces: the detected-event doesn't always arrive
      poll.unref();
    },
    async start(spec: AgentSpec, bus: Bus): Promise<Session> {
      if (!available) throw new Error('herdr isn’t running');
      const split = await link.call('pane.split', { direction: 'right', cwd: spec.cwd || null, focus: false });
      const pane = String((split.pane as Json)?.pane_id || '');
      if (!pane) throw new Error('herdr gave no pane');
      const kind = spec.model || 'claude';
      await link.call('agent.start', { name: spec.name, kind, pane_id: pane, args: [] });
      buses.set(pane, bus);
      bus.state({ status: 'working', sessionId: pane });
      await link.call('agent.prompt', { target: pane, text: spec.task });
      return session(pane, spec.cwd);
    },
  };
}
