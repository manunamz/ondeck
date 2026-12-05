/**
 * Claude Code, headless: `claude -p` with stream-json both ways, so one process takes the first
 * order and every follow-up. Tool permissions come back over the same stream (control requests)
 * and are answered from the deck; subagents (the Agent tool) show by their parent_tool_use_id;
 * cost and tokens come with each result. See docs/plugins.md for the message shapes this reads.
 */
import type { AgentSpec, Backend, Bus, Session } from '../../shared/orch.js';
import { newId } from '../../shared/hub.js';
import { brief, folder, parse, run, which } from './proc.js';

interface Block { type: string; text?: string; name?: string; id?: string; input?: Record<string, unknown>; tool_use_id?: string; content?: unknown; is_error?: boolean }

const AUTH_MODE: Record<string, string | undefined> = { ask: undefined, edits: 'acceptEdits', auto: 'auto', all: 'bypassPermissions' };

const MODELS = ['opus', 'sonnet', 'haiku', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5'];

export function claudeCode(): Backend {
  const bin = which('claude', 'CLAUDE_BIN');
  return {
    info: () => ({
      id: 'claude-code', name: 'Claude Code', available: !!bin, can: ['send', 'stop', 'answer', 'subagents', 'usage', 'open', 'models', 'cwd', 'resume', 'authorization', 'compact'], models: MODELS,
      blurb: 'claude -p with stream-json: permissions, subagents and cost all on the stream.',
      note: bin ? `Using ${bin}. Each tool permission is asked on the deck unless you authorize more; Always teaches it the command.` : 'claude isn’t on PATH (CLAUDE_BIN to point at it).',
    }),
    start(spec: AgentSpec, bus: Bus): Session {
      if (!bin) throw new Error('claude isn’t installed here');
      const args = ['-p', '--output-format', 'stream-json', '--input-format', 'stream-json', '--verbose'];
      // asks come over the stream unless they're authorized for everything (bypassPermissions never asks)
      const mode = process.env.CLAUDE_PERMISSION_MODE || AUTH_MODE[spec.authorization || 'ask'];
      if (mode) args.push('--permission-mode', mode);
      if (mode !== 'bypassPermissions') args.push('--permission-prompt-tool', 'stdio');
      if (spec.model) args.push('--model', spec.model);
      if (spec.resume) args.push('--resume', spec.resume);
      const cwd = folder(spec.cwd);
      const p = run(bin, args, cwd);
      const kids = new Map<string, Bus>();          // tool_use id of an Agent call → its bus
      const asks = new Map<string, { rid: string; rules?: unknown[] }>();   // ask id → control request id + the rules 'Always' would add
      let sessionId = '';
      let errLines: string[] = [];
      const say = (text: string) => bus.state({ status: 'speaking', tool: null, lastSaid: brief(text, 400), report: text });
      const busFor = (parent: string | null | undefined) => (parent && kids.get(parent)) || bus;
      const send = (text: string) => p.write(JSON.stringify({ type: 'user', message: { role: 'user', content: [{ type: 'text', text }] } }));

      p.onErr((l) => { errLines.push(l); if (errLines.length > 20) errLines.shift(); });
      p.onLine((line) => {
        const m = parse(line); if (!m) return;
        const type = m.type as string;
        if (type === 'system' && m.subtype === 'init') {
          sessionId = String(m.session_id || '');
          bus.state({ sessionId, model: String(m.model || spec.model || ''), status: 'thinking' });
          bus.log('system', `Session ${sessionId} on ${m.model}`);
        } else if (type === 'assistant') {
          const b = busFor(m.parent_tool_use_id as string | undefined);
          const msg = m.message as { content?: Block[]; usage?: { input_tokens?: number; output_tokens?: number } };
          for (const c of msg.content || []) {
            if (c.type === 'text' && c.text?.trim()) (b === bus ? say : (t: string) => b.state({ status: 'speaking', lastSaid: brief(t, 300), report: t }))(c.text);
            else if (c.type === 'tool_use') {
              const name = c.name || 'tool';
              if ((name === 'Agent' || name === 'Task') && c.id) {
                const input = c.input || {};
                const child = b.spawn({ id: `${bus.id}.${c.id}`, name: brief(String(input.description || input.subagent_type || 'Subagent'), 24), task: brief(String(input.prompt || input.description || ''), 300), division: /review|research|explore|search|read/i.test(String(input.subagent_type || input.description || '')) ? 'science' : 'ops' });
                kids.set(c.id, child);
              } else {
                const arg = brief(String((c.input && (c.input.command || c.input.file_path || c.input.pattern || c.input.query || c.input.description)) || JSON.stringify(c.input || {})), 160);
                b.state({ status: 'working', tool: name });
                b.log('tool', arg, { tool: name });
              }
            }
          }
        } else if (type === 'user') {
          const b = busFor(m.parent_tool_use_id as string | undefined);
          const msg = m.message as { content?: Block[] | string };
          for (const c of Array.isArray(msg.content) ? msg.content : []) {
            if (c.type !== 'tool_result') continue;
            const text = typeof c.content === 'string' ? c.content : Array.isArray(c.content) ? (c.content as Block[]).map((x) => x.text || '').join(' ') : '';
            const child = c.tool_use_id ? kids.get(c.tool_use_id) : null;
            if (child) { child.end('done', brief(text, 300)); kids.delete(c.tool_use_id!); }
            else b.log(c.is_error ? 'error' : 'result', brief(text, 200) || (c.is_error ? 'error' : 'ok'));
          }
          if (b.id !== bus.id) b.state({ status: 'thinking', tool: null });
        } else if (type === 'result') {
          const u = (m.usage || {}) as { input_tokens?: number; output_tokens?: number; cache_read_input_tokens?: number };
          bus.state({ usage: { input: (u.input_tokens || 0) + (u.cache_read_input_tokens || 0), output: u.output_tokens || 0, cost: Number(m.total_cost_usd || 0) || undefined }, turns: Number(m.num_turns || 0) });
          if (m.is_error || m.subtype !== 'success') bus.state({ status: 'error', outcome: brief(String(m.result || m.subtype || 'error'), 300), tool: null });
          else bus.state({ status: 'done', outcome: brief(String(m.result || ''), 300), report: String(m.result || '') || undefined, tool: null, ask: null });
          for (const k of kids.values()) k.end('done'); kids.clear();
        } else if (type === 'control_request') {
          const req = m.request as { subtype?: string; tool_name?: string; input?: Record<string, unknown>; permission_suggestions?: unknown[] };
          if (req.subtype === 'can_use_tool') {
            const askId = newId('q');
            const rules = Array.isArray(req.permission_suggestions) ? req.permission_suggestions : undefined;
            asks.set(askId, { rid: String(m.request_id), rules });
            const what = brief(String((req.input && (req.input.command || req.input.file_path || req.input.description)) || JSON.stringify(req.input || {})), 160);
            bus.state({ ask: { id: askId, kind: 'permission', text: `May I use ${req.tool_name}? ${what}`, options: rules?.length ? ['Allow', 'Always', 'Deny'] : ['Allow', 'Deny'], tool: req.tool_name, input: req.input } });
          }
        } else if (type === 'stream_event') { /* partial messages, not asked for */ }
      });
      bus.onAnswer((askId, choice) => {
        const q = asks.get(askId); if (!q) return; asks.delete(askId);
        // 'Always' allows and adds the rules Claude Code suggested (the same ones its own "don't ask again" adds), so the next such command doesn't ask
        const response = choice === 'Deny' ? { behavior: 'deny', message: 'Denied from the deck.' }
          : choice === 'Always' && q.rules?.length ? { behavior: 'allow', updatedPermissions: q.rules } : { behavior: 'allow' };
        p.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: q.rid, response } }));
        bus.state({ status: 'working' });
      });
      p.onExit((code) => {
        for (const k of kids.values()) k.end('done');
        if (code === 0 || code === null) bus.end('done'); else bus.end('error', `claude exited ${code}: ${brief(errLines.join(' '), 300)}`);
      });
      send(spec.task);
      return {
        send: (text) => { bus.state({ status: 'thinking', tool: null }); send(text); },
        stop: () => p.kill('SIGTERM'),
        compact: () => { send('/compact'); },   // Claude Code's own command, on its input stream
        open: () => (sessionId ? [{ label: 'Resume in terminal', command: `cd ${JSON.stringify(cwd)} && claude --resume ${sessionId}` }] : []),
      };
    },
  };
}
