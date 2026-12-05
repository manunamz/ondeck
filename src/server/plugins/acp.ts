/**
 * Any agent that speaks the Agent Client Protocol (agentclientprotocol.com) over stdio: Gemini
 * CLI, Goose, Copilot CLI, OpenCode and others. JSON-RPC, newline-delimited: we `initialize`,
 * open a session in the folder, send the order as a prompt, and read `session/update`
 * notifications for what they say and do; permission requests come back as asks. One adapter,
 * several runners (see ACP_RUNNERS).
 */
import type { AgentSpec, Backend, Bus, Session } from '../../shared/orch.js';
import { newId } from '../../shared/hub.js';
import { brief, folder, parse, run, which, type Lines } from './proc.js';

export interface AcpRunner { id: string; name: string; bin: string; env: string; args: string[]; blurb: string }

export const ACP_RUNNERS: AcpRunner[] = [
  { id: 'gemini', name: 'Gemini CLI', bin: 'gemini', env: 'GEMINI_BIN', args: ['--experimental-acp'], blurb: 'Gemini CLI over ACP.' },
  { id: 'goose', name: 'Goose', bin: 'goose', env: 'GOOSE_BIN', args: ['acp'], blurb: 'Block’s Goose over ACP.' },
  { id: 'copilot', name: 'Copilot CLI', bin: 'copilot', env: 'COPILOT_BIN', args: ['--acp', '--stdio'], blurb: 'GitHub Copilot CLI over ACP.' },
  { id: 'opencode', name: 'OpenCode', bin: 'opencode', env: 'OPENCODE_BIN', args: ['acp'], blurb: 'OpenCode over ACP.' },
];

type Json = Record<string, unknown>;

export function acp(r: AcpRunner): Backend {
  const bin = which(r.bin, r.env);
  return {
    info: () => ({ id: r.id, name: r.name, available: !!bin, can: ['send', 'stop', 'answer', 'cwd'], blurb: r.blurb, note: bin ? `Using ${bin} ${r.args.join(' ')} (ACP, experimental).` : `${r.bin} isn’t on PATH (${r.env} to point at it).` }),
    async start(spec: AgentSpec, bus: Bus): Promise<Session> {
      if (!bin) throw new Error(`${r.bin} isn’t installed here`);
      const cwd = folder(spec.cwd);
      const p: Lines = run(bin, r.args, cwd);
      let seq = 0;
      const pending = new Map<number, { ok: (v: Json) => void; no: (e: Error) => void }>();
      const asks = new Map<string, number>();
      let sessionId = '';
      let said = '';
      const call = (method: string, params: Json) => new Promise<Json>((ok, no) => { const id = ++seq; pending.set(id, { ok, no }); p.write(JSON.stringify({ jsonrpc: '2.0', id, method, params })); });
      const notify = (method: string, params: Json) => p.write(JSON.stringify({ jsonrpc: '2.0', method, params }));
      const reply = (id: unknown, result: Json) => p.write(JSON.stringify({ jsonrpc: '2.0', id, result }));

      p.onLine((line) => {
        const m = parse(line); if (!m) return;
        if (m.id !== undefined && (m.result !== undefined || m.error !== undefined) && !m.method) {
          const w = pending.get(Number(m.id)); pending.delete(Number(m.id));
          if (!w) return;
          if (m.error) w.no(new Error(String((m.error as Json).message || 'error'))); else w.ok((m.result || {}) as Json);
          return;
        }
        const method = String(m.method || ''), params = (m.params || {}) as Json;
        if (method === 'session/update') {
          const u = params.update as Json;
          const kind = String(u.sessionUpdate || '');
          const content = u.content as Json | undefined;
          if (kind === 'agent_message_chunk' && content?.type === 'text') { said += String(content.text); bus.state({ status: 'speaking', tool: null, report: said, lastSaid: brief(said, 400) }); }
          else if (kind === 'agent_thought_chunk' && content?.type === 'text') bus.log('think', brief(String(content.text), 200));
          else if (kind === 'tool_call') { said = ''; const title = String(u.title || u.kind || 'tool'); bus.state({ status: 'working', tool: String(u.kind || 'tool') }); bus.log('tool', brief(title, 160), { tool: String(u.kind || 'tool') }); }
          else if (kind === 'tool_call_update' && (u.status === 'completed' || u.status === 'failed')) bus.log(u.status === 'failed' ? 'error' : 'result', `${u.status}${u.title ? `: ${brief(String(u.title), 120)}` : ''}`);
          else if (kind === 'plan') { const entries = (u.entries as Json[]) || []; const done = entries.filter((e) => e.status === 'completed').length; bus.state({ progress: { done, total: entries.length } }); }
          else if (kind === 'usage_update') { const usage = u as { inputTokens?: number; outputTokens?: number; cost?: { amount?: number } }; bus.state({ usage: { input: usage.inputTokens || 0, output: usage.outputTokens || 0, cost: usage.cost?.amount } }); }
        } else if (method === 'session/request_permission') {
          const askId = newId('q');
          asks.set(askId, Number(m.id));
          const tc = params.toolCall as Json | undefined;
          const options = ((params.options as Json[]) || []).map((o) => ({ id: String(o.optionId), name: String(o.name || o.kind), kind: String(o.kind || '') }));
          const allow = options.find((o) => o.kind === 'allow_once') || options[0];
          const deny = options.find((o) => o.kind === 'reject_once') || options[options.length - 1];
          (bus as Bus & { _opts?: Record<string, typeof options> })._opts = { [askId]: [allow, deny] };
          bus.state({ ask: { id: askId, kind: 'permission', text: `May I ${brief(String(tc?.title || 'use a tool'), 160)}?`, options: ['Allow', 'Deny'], tool: String(tc?.kind || 'tool') } });
          bus.onAnswer((id, choice) => {
            const rid = asks.get(id); if (rid === undefined) return; asks.delete(id);
            const pick = choice === 'Allow' ? allow : deny;
            reply(rid, { outcome: pick ? { outcome: 'selected', optionId: pick.id } : { outcome: 'cancelled' } });
            bus.state({ status: 'working' });
          });
        } else if (m.id !== undefined && method) {
          // something we don't provide (fs, terminal): say so
          p.write(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: `${method} isn't offered by the deck` } }));
        }
      });
      p.onExit((code) => { for (const w of pending.values()) w.no(new Error('agent exited')); bus.end(code ? 'error' : 'done', code ? `${r.bin} exited ${code}` : undefined); });

      await call('initialize', { protocolVersion: 1, clientCapabilities: { fs: { readTextFile: false, writeTextFile: false } } });
      const s = await call('session/new', { cwd, mcpServers: [] });
      sessionId = String(s.sessionId || '');
      bus.state({ sessionId, status: 'thinking' });
      const prompt = (text: string) => { said = ''; bus.state({ status: 'thinking', tool: null }); call('session/prompt', { sessionId, prompt: [{ type: 'text', text }] }).then((res) => bus.state({ status: res.stopReason === 'cancelled' ? 'done' : 'done', tool: null, outcome: said ? brief(said, 300) : `stopped: ${res.stopReason}` })).catch((e: Error) => bus.state({ status: 'error', outcome: e.message })); };
      prompt(spec.task);
      return {
        send: (text) => prompt(text),
        stop: () => { if (sessionId) notify('session/cancel', { sessionId }); setTimeout(() => p.kill('SIGTERM'), 800); },
      };
    },
  };
}
