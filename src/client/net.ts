/**
 * The way to the local server's hub (src/server/api.ts): plain requests for the commands, and a
 * server-sent event stream for what happens. `connect` tries the server and falls back to a hub
 * in the page (scripted crew only) when there isn't one, as on the hosted demo.
 */
import { Hub } from '../shared/hub';
import { mockBackend } from '../shared/mock';
import type { AgentSpec, AppAction, AppInfo, BackendInfo, LogEntry, OrchEvent, Orchestrator } from '../shared/orch';
import { DEMO } from './demo';

class Remote implements Orchestrator {
  private listeners = new Set<(e: OrchEvent) => void>();
  private es: EventSource | null = null;
  onLink?: (up: boolean) => void;

  private async call<T>(path: string, body?: unknown): Promise<T> {
    const r = await fetch(`/api/${path}`, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : undefined);
    if (!r.ok) throw new Error((await r.text()) || `${r.status}`);
    return r.json();
  }

  backends() { return this.call<BackendInfo[]>('backends'); }
  list() { return this.call<import('../shared/orch').AgentState[]>('agents'); }
  start(spec: AgentSpec) { return this.call<import('../shared/orch').AgentState>('agents', spec); }
  send(id: string, text: string) { return this.call<void>(`agents/${id}/send`, { text }); }
  stop(id: string) { return this.call<void>(`agents/${id}/stop`, {}); }
  pause(id: string) { return this.call<void>(`agents/${id}/pause`, {}); }
  resume(id: string) { return this.call<void>(`agents/${id}/resume`, {}); }
  compact(id: string) { return this.call<void>(`agents/${id}/compact`, {}); }
  answer(id: string, askId: string, choice: string) { return this.call<void>(`agents/${id}/answer`, { askId, choice }); }
  dismiss(id: string) { return this.call<void>(`agents/${id}/dismiss`, {}); }
  log(id: string, limit = 200) { return this.call<LogEntry[]>(`agents/${id}/log?limit=${limit}`); }
  apps() { return this.call<AppInfo[]>('apps'); }
  actions(id: string) { return this.call<AppAction[]>(`agents/${id}/actions`); }
  async act(id: string, app: string, action: string) { return (await this.call<{ note: string }>(`agents/${id}/act`, { app, action })).note; }

  subscribe(fn: (e: OrchEvent) => void) {
    this.listeners.add(fn);
    if (!this.es) this.open();
    return () => { this.listeners.delete(fn); };
  }

  private open() {
    this.es = new EventSource('/api/events');
    this.es.onmessage = (ev) => { const e = JSON.parse(ev.data) as OrchEvent; for (const fn of this.listeners) fn(e); };
    this.es.onopen = () => this.onLink?.(true);
    this.es.onerror = () => this.onLink?.(false);
  }
}

/** A hub in the page: the scripted crew, nothing else. */
export function localHub(speed = 2): Hub {
  return new Hub().use('mock', mockBackend({ speed }));
}

/** The server's hub if there is one, else a hub in the page. */
export async function connect(speed: number): Promise<{ orch: Orchestrator; remote: boolean }> {
  if (DEMO) return { orch: localHub(speed), remote: false };
  try {
    const r = await fetch('/api/backends', { signal: AbortSignal.timeout(1500) });
    if (r.ok) return { orch: new Remote(), remote: true };
  } catch { /* no server: vite preview, or the page opened on its own */ }
  return { orch: localHub(speed), remote: false };
}
