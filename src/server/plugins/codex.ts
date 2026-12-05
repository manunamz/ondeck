/**
 * OpenAI Codex, headless: `codex exec --json` for the first order, `codex exec resume <thread>`
 * for follow-ups (each a process of its own). Items on its JSONL stream become tool and result
 * lines; `turn.completed` carries the tokens. Codex can't ask from exec, so it runs in its
 * sandbox (CODEX_SANDBOX, default workspace-write).
 */
import type { AgentSpec, Backend, Bus, Session } from '../../shared/orch.js';
import { brief, folder, parse, run, which, type Lines } from './proc.js';

export function codex(): Backend {
  const bin = which('codex', 'CODEX_BIN');
  return {
    info: () => ({
      id: 'codex', name: 'Codex', available: !!bin, can: ['send', 'stop', 'usage', 'open', 'models', 'cwd', 'resume'], models: ['gpt-5.5-codex', 'gpt-5.5', 'o4-mini'],
      blurb: 'codex exec --json; follow-ups resume the thread.',
      note: bin ? `Using ${bin}, sandbox ${process.env.CODEX_SANDBOX || 'workspace-write'}. No permission asks: exec can’t stop to ask.` : 'codex isn’t on PATH (CODEX_BIN to point at it).',
    }),
    start(spec: AgentSpec, bus: Bus): Session {
      if (!bin) throw new Error('codex isn’t installed here');
      const cwd = folder(spec.cwd);
      let thread = spec.resume || '';
      let p: Lines | null = null;
      let usage = { input: 0, output: 0 };
      const go = (args: string[]) => {
        bus.state({ status: 'thinking', tool: null });
        p = run(bin, [...args, '--json', '--sandbox', process.env.CODEX_SANDBOX || 'workspace-write', '--skip-git-repo-check', ...(spec.model ? ['-m', spec.model] : [])], cwd);
        p.onLine((line) => {
          const m = parse(line); if (!m) return;
          const type = String(m.type || '');
          if (type === 'thread.started') { thread = String(m.thread_id || ''); bus.state({ sessionId: thread }); }
          else if (type === 'item.started' || type === 'item.completed') {
            const it = m.item as { type?: string; text?: string; command?: string; aggregated_output?: string; exit_code?: number; changes?: { path: string; kind: string }[] };
            if (it.type === 'agent_message' && type === 'item.completed' && it.text) bus.state({ status: 'speaking', tool: null, report: it.text, lastSaid: brief(it.text, 400) });
            else if (it.type === 'reasoning' && type === 'item.completed' && it.text) bus.log('think', brief(it.text, 200));
            else if (it.type === 'command_execution') { if (type === 'item.started') { bus.state({ status: 'working', tool: 'Bash' }); bus.log('tool', brief(it.command || '', 160), { tool: 'Bash' }); } else bus.log(it.exit_code ? 'error' : 'result', `exit ${it.exit_code ?? 0}: ${brief(it.aggregated_output || '', 160)}`, { tool: 'Bash' }); }
            else if (it.type === 'file_change' && type === 'item.completed') { bus.state({ status: 'working', tool: 'Edit' }); bus.log('tool', (it.changes || []).map((c) => `${c.kind} ${c.path}`).join(', '), { tool: 'Edit' }); }
            else if (it.type === 'mcp_tool_call' && type === 'item.started') bus.state({ status: 'working', tool: 'MCP' });
          } else if (type === 'turn.completed') {
            const u = (m.usage || {}) as { input_tokens?: number; output_tokens?: number };
            usage = { input: usage.input + (u.input_tokens || 0), output: usage.output + (u.output_tokens || 0) };
            bus.state({ usage: { ...usage }, status: 'done', tool: null });
          } else if (type === 'turn.failed' || type === 'error') bus.state({ status: 'error', outcome: brief(String((m.error as { message?: string })?.message || m.message || 'failed'), 300) });
        });
        p.onExit((code) => { if (code && code !== 0) bus.state({ status: 'error', outcome: `codex exited ${code}` }); });
      };
      go(['exec', spec.task]);
      return {
        send: (text) => { if (!thread) throw new Error('No thread to resume yet'); bus.log('system', `Resuming thread ${thread}`); go(['exec', 'resume', thread, text]); },
        stop: () => { p?.kill('SIGTERM'); },
        open: () => (thread ? [{ label: 'Resume in terminal', command: `cd ${JSON.stringify(cwd)} && codex resume ${thread}` }] : []),
      };
    },
  };
}
