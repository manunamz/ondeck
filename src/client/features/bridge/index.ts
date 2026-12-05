/**
 * The bridge: the deck's copy of what the hub knows (every agent, their logs), kept current from
 * its event stream, and the commands everything else sends it. What changes goes out on
 * ctx.events (`snapshot`, `agent`, `gone`, `log`, `ask`) so the crew, the screens and the console
 * each draw their part.
 */
import type { AgentState, AppInfo, BackendInfo, LogEntry } from '../../../shared/orch';
import { isLive } from '../../../shared/orch';
import type { Ctx } from '../../core/context';

export function installBridge(ctx: Ctx, { remote }: { remote: boolean }) {
  const agents = new Map<string, AgentState>();
  const logs = new Map<string, LogEntry[]>();
  let backends: BackendInfo[] = [];
  let apps: AppInfo[] = [];
  let linked = remote;

  const addLog = (e: LogEntry) => {
    const l = logs.get(e.agentId) || [];
    l.push(e); if (l.length > 400) l.shift();
    logs.set(e.agentId, l);
  };

  ctx.orch.subscribe((e) => {
    if (e.type === 'snapshot') {
      agents.clear(); for (const a of e.agents) agents.set(a.id, a);
      logs.clear(); for (const l of e.log) addLog(l);
      backends = e.backends;
      ctx.events.emit('snapshot', { agents: e.agents, backends });
    } else if (e.type === 'agent') {
      const was = agents.get(e.agent.id);
      agents.set(e.agent.id, e.agent);
      ctx.events.emit('agent', e.agent);
      if (e.agent.ask && e.agent.ask.id !== was?.ask?.id) ctx.events.emit('ask', { agent: e.agent, ask: e.agent.ask });
    } else if (e.type === 'gone') {
      agents.delete(e.id); logs.delete(e.id);
      ctx.events.emit('gone', e.id);
    } else if (e.type === 'log') {
      addLog(e.entry);
      ctx.events.emit('log', e.entry);
    }
  });

  // the page's hub has no stream to open: ask it for everyone once; and the apps, which don't change
  (async () => {
    const [list, bs] = await Promise.all([ctx.orch.list(), ctx.orch.backends()]);
    if (!agents.size) { for (const a of list) agents.set(a.id, a); backends = bs; ctx.events.emit('snapshot', { agents: list, backends }); }
  })().catch(() => { /* the stream's snapshot will do */ });
  ctx.orch.apps().then((list) => { apps = list; ctx.events.emit('apps', list); }).catch(() => { /* an older server: no apps */ });

  // auto alert: red when someone's in trouble or waiting on you, yellow while anyone's working
  ctx.ticks.add('world', () => {
    if (ctx.settings.alert !== 'auto') return;
    const all = [...agents.values()];
    const c = all.some((a) => a.status === 'error' || (a.status === 'asking' && !a.parentId)) ? 'red' : all.some((a) => isLive(a.status) && a.status !== 'idle') ? 'yellow' : 'green';
    ctx.rooms.setCondition(c);
  });

  const guard = <T>(p: Promise<T>) => p.catch((e: Error) => { ctx.events.emit('log', { id: 'err', agentId: '', ts: Date.now(), kind: 'error', text: e.message }); throw e; });

  return {
    remote,
    linked: () => linked,
    setLinked(up: boolean) { if (up !== linked) { linked = up; ctx.events.emit('link', up); } },
    agents: () => [...agents.values()].sort((a, b) => a.startedAt - b.startedAt),
    agent: (id: string) => agents.get(id) || null,
    children: (id: string) => (agents.get(id)?.children || []).map((c) => agents.get(c)).filter((a): a is AgentState => !!a),
    log: (id: string) => logs.get(id) || [],
    allLog: () => [...logs.values()].flat().sort((a, b) => a.ts - b.ts).slice(-300),
    backends: () => backends,
    apps: () => apps,
    actions: (id: string) => ctx.orch.actions(id),
    act: (id: string, app: string, action: string) => guard(ctx.orch.act(id, app, action)),
    start: (spec: Parameters<typeof ctx.orch.start>[0]) => guard(ctx.orch.start(spec)),
    send: (id: string, text: string) => guard(ctx.orch.send(id, text)),
    stop: (id: string) => guard(ctx.orch.stop(id)),
    pause: (id: string) => guard(ctx.orch.pause(id)),
    resume: (id: string) => guard(ctx.orch.resume(id)),
    compact: (id: string) => guard(ctx.orch.compact(id)),
    answer: (id: string, askId: string, choice: string) => guard(ctx.orch.answer(id, askId, choice)),
    dismiss: (id: string) => guard(ctx.orch.dismiss(id)),
  };
}
