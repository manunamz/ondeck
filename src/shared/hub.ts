/**
 * The hub: every agent on the deck, every plugin that runs one, and who's listening. It's the
 * Orchestrator the page talks to, and the Bus each plugin reports through. Pure: it runs in the
 * browser for the demo (with the mock plugin) and under node for the local server (with the rest).
 */
import type { AgentSpec, AgentState, App, AppAction, AppInfo, Ask, Backend, BackendInfo, Bus, Division, LogEntry, LogKind, OrchEvent, Orchestrator, Session } from './orch.js';

let seq = 0;
export const newId = (prefix = 'a') => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

const LOG_KEEP = 2000;

export class Hub implements Orchestrator {
  readonly backends_ = new Map<string, Backend>();
  readonly agents = new Map<string, AgentState>();
  readonly sessions = new Map<string, Session>();
  readonly answers = new Map<string, (askId: string, choice: string) => void>();
  readonly entries: LogEntry[] = [];
  private readonly listeners = new Set<(e: OrchEvent) => void>();
  private infos: BackendInfo[] | null = null;

  readonly apps_ = new Map<string, App>();
  private appInfos: AppInfo[] | null = null;

  use(id: string, b: Backend) { this.backends_.set(id, b); this.infos = null; return this; }
  useApp(id: string, app: App) { this.apps_.set(id, app); this.appInfos = null; return this; }

  async apps() {
    if (!this.appInfos) this.appInfos = await Promise.all([...this.apps_].map(async ([id, a]) => ({ ...(await a.info()), id })));
    return this.appInfos;
  }

  /** What every available app offers for this agent, in the order the apps were added. */
  async actions(id: string) {
    const a = this.agents.get(id); if (!a) throw new Error(`No agent ${id}`);
    const out: AppAction[] = [];
    for (const [appId, app] of this.apps_) {
      if (!(await app.info()).available) continue;
      try { for (const x of await app.actions(a)) out.push({ ...x, app: appId }); } catch { /* an app that can't answer offers nothing */ }
    }
    return out;
  }

  async act(id: string, appId: string, action: string) {
    const a = this.agents.get(id); if (!a) throw new Error(`No agent ${id}`);
    const app = this.apps_.get(appId); if (!app) throw new Error(`No such app: ${appId}`);
    const note = await app.act(a, action, { stop: (x) => this.stop(x), note: (x, text) => this.add(x, 'system', text) });
    return note || `Opened in ${(await app.info()).name}`;
  }

  async backends() {
    if (!this.infos) this.infos = await Promise.all([...this.backends_].map(async ([id, b]) => ({ ...(await b.info()), id })));
    return this.infos;
  }

  async list() { return [...this.agents.values()]; }

  async snapshot(): Promise<OrchEvent> {
    return { type: 'snapshot', agents: [...this.agents.values()], log: this.entries.slice(-400), backends: await this.backends() };
  }

  subscribe(fn: (e: OrchEvent) => void) {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  }

  private emit(e: OrchEvent) { for (const fn of this.listeners) fn(e); }

  /** A fresh agent on the deck, not yet running. */
  private make(spec: AgentSpec, parentId: string | null, id = newId()): AgentState {
    const a: AgentState = {
      id, name: spec.name || 'Ensign', backend: spec.backend, parentId, division: spec.division || (parentId ? 'ops' : 'command'), ...(spec.role ? { role: spec.role } : {}),
      status: 'idle', task: spec.task, cwd: spec.cwd, model: spec.model,
      startedAt: Date.now(), updatedAt: Date.now(), usage: { input: 0, output: 0 }, progress: null, turns: 0, tool: null, lastSaid: '', ask: null, children: [], open: [],
    };
    this.agents.set(id, a);
    if (parentId) { const p = this.agents.get(parentId); if (p && !p.children.includes(id)) { p.children.push(id); this.touch(p); } }
    this.emit({ type: 'agent', agent: a });
    return a;
  }

  private touch(a: AgentState) { a.updatedAt = Date.now(); this.emit({ type: 'agent', agent: a }); }

  private add(agentId: string, kind: LogKind, text: string, tool?: string) {
    const entry: LogEntry = { id: newId('l'), agentId, ts: Date.now(), kind, text, ...(tool ? { tool } : {}) };
    this.entries.push(entry);
    if (this.entries.length > LOG_KEEP) this.entries.splice(0, this.entries.length - LOG_KEEP);
    this.emit({ type: 'log', entry });
  }

  /** The bus a plugin reports an agent through. Once the agent's been dismissed, it hears nothing. */
  bus(id: string): Bus {
    const hub = this;
    const get = () => hub.agents.get(id) || null;
    return {
      id,
      state(patch) {
        const a = get(); if (!a) return;
        const wasSaid = a.lastSaid;
        Object.assign(a, patch);
        if (patch.ask !== undefined) { a.status = patch.ask ? 'asking' : a.status === 'asking' ? 'working' : a.status; if (patch.ask) hub.add(id, 'ask', patch.ask.text, patch.ask.tool); }
        if (patch.lastSaid && patch.lastSaid !== wasSaid) hub.add(id, 'say', patch.report || patch.lastSaid);
        const s = hub.sessions.get(id); if (s?.open) a.open = s.open();   // links can appear once the runner has a session id
        hub.touch(a);
      },
      log(kind, text, extra) { if (get()) hub.add(id, kind, text, extra?.tool); },
      spawn(spec) {
        const parent = get();
        if (!parent) return hub.bus(spec.id || newId());
        const child = hub.make({ backend: parent.backend, ...spec, division: spec.division || 'ops' }, id, spec.id);
        hub.add(id, 'spawn', `${child.name}: ${spec.task}`);
        child.status = 'thinking';
        hub.touch(child);
        return hub.bus(child.id);
      },
      end(status, outcome) {
        const a = get(); if (!a) return;
        if (a.status === 'done' || a.status === 'error') { hub.sessions.delete(id); return; }   // stopped from the deck: the process's exit code is no news
        a.status = status; a.endedAt = Date.now(); a.ask = null; a.tool = null;
        if (outcome) { a.outcome = outcome; hub.add(id, status === 'error' ? 'error' : 'result', outcome); }
        hub.touch(a);
        hub.sessions.delete(id);
      },
      onAnswer(fn) { hub.answers.set(id, fn); },
    };
  }

  async start(spec: AgentSpec) {
    const b = this.backends_.get(spec.backend);
    if (!b) throw new Error(`No such backend: ${spec.backend}`);
    const a = this.make(spec, null);
    a.status = 'thinking';
    this.add(a.id, 'system', `Engaged on ${spec.backend}: ${spec.task}`);
    this.touch(a);
    try {
      const s = await b.start(spec, this.bus(a.id));
      this.sessions.set(a.id, s);
      if (s.open) { a.open = s.open(); this.touch(a); }
    } catch (e) {
      this.bus(a.id).end('error', (e as Error).message);
    }
    return a;
  }

  /** An agent a plugin found already running (herdr's panes): on the deck, with its session, no start. */
  adopt(spec: AgentSpec, session: Session, id?: string): Bus {
    const a = this.make(spec, null, id);
    a.status = 'idle';
    this.sessions.set(a.id, session);
    if (session.open) a.open = session.open();
    this.add(a.id, 'system', `Found on ${spec.backend}`);
    this.touch(a);
    return this.bus(a.id);
  }

  private session(id: string) { const s = this.sessions.get(id); if (!s) throw new Error(`${id} isn't running`); return s; }

  async send(id: string, text: string) {
    const a = this.agents.get(id); if (!a) throw new Error(`No agent ${id}`);
    this.add(id, 'you', text);
    const s = this.session(id);
    if (!s.send) throw new Error(`${a.backend} can't take messages mid-run`);
    await s.send(text);
  }

  async stop(id: string) {
    const s = this.sessions.get(id);
    const a = this.agents.get(id);
    if (!a) return;
    // their subagents go with them
    for (const c of a.children) await this.stop(c);
    if (s) { await s.stop(); this.sessions.delete(id); }
    if (a.status !== 'done' && a.status !== 'error') { a.status = 'done'; a.outcome = a.outcome || 'Stopped'; a.endedAt = Date.now(); a.ask = null; a.tool = null; this.add(id, 'system', 'Stopped'); this.touch(a); }
  }

  async pause(id: string) {
    const s = this.session(id); const a = this.agents.get(id)!;
    if (!s.pause) throw new Error(`${a.backend} can't pause`);
    await s.pause(); a.status = 'paused'; this.add(id, 'system', 'Paused'); this.touch(a);
  }

  async resume(id: string) {
    const s = this.session(id); const a = this.agents.get(id)!;
    if (!s.resume) throw new Error(`${a.backend} can't resume`);
    await s.resume(); a.status = 'working'; this.add(id, 'system', 'Resumed'); this.touch(a);
  }

  async compact(id: string) {
    const s = this.session(id); const a = this.agents.get(id)!;
    if (!s.compact) throw new Error(`${a.backend} can't compact`);
    this.add(id, 'system', 'Compacting: the context so far folds into a summary');
    await s.compact(); this.touch(a);
  }

  async answer(id: string, askId: string, choice: string) {
    const a = this.agents.get(id); if (!a) throw new Error(`No agent ${id}`);
    if (!a.ask || a.ask.id !== askId) throw new Error('That question has passed');
    this.add(id, 'answer', choice);
    a.ask = null; a.status = 'working'; this.touch(a);
    this.answers.get(id)?.(askId, choice);
  }

  async dismiss(id: string) {
    const a = this.agents.get(id); if (!a) return;
    if (this.sessions.has(id)) await this.stop(id);
    for (const c of [...a.children]) await this.dismiss(c);
    this.agents.delete(id);
    const p = a.parentId ? this.agents.get(a.parentId) : null;
    if (p) { p.children = p.children.filter((c) => c !== id); this.touch(p); }
    this.emit({ type: 'gone', id });
  }

  async log(id: string, limit = 200) {
    return this.entries.filter((e) => e.agentId === id).slice(-limit);
  }
}

/** A permission question, the way most runners put one. */
export const permissionAsk = (tool: string, text: string, input?: unknown): Ask => ({ id: newId('q'), kind: 'permission', text, options: ['Allow', 'Deny'], tool, input });

export const divisionFor = (role: string): Division => (/research|review|read|audit|test|science|analy/i.test(role) ? 'science' : /lead|plan|command|orchestr|captain/i.test(role) ? 'command' : 'ops');
