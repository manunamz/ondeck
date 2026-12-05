/**
 * A crew member on a model, any model: a local one (Ollama, LM Studio, llama.cpp, anything
 * OpenAI-compatible), the Claude API or the OpenAI API. The deck runs the agent loop itself with
 * the AI SDK: the model reads, lists and searches the folder on its own, and asks before it edits
 * a file or runs a command, through the same requests panel as everyone else. It's the same switch
 * the manunamz kit uses (`@manunamz/kit/models`): MODEL_ENGINE picks the engine (local | anthropic
 * | openai), MODEL_NAME the model, MODEL_BASE_URL the local server (Ollama's by default), and the
 * kit itself is used for the model object when it's installed.
 */
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { generateText, stepCountIs, tool, type LanguageModel, type ModelMessage } from 'ai';
import { z } from 'zod';
import type { AgentSpec, Backend, BackendInfo, Bus, Session } from '../../shared/orch.js';
import { brief, folder } from './proc.js';

type Engine = 'local' | 'anthropic' | 'openai';
const BASE_URL = () => process.env.MODEL_BASE_URL || 'http://127.0.0.1:11434/v1';
const ENGINE = (): Engine | null => { const e = process.env.MODEL_ENGINE; return e === 'local' || e === 'anthropic' || e === 'openai' ? e : null; };

/** The models a local server offers, if one answers (Ollama, LM Studio and llama.cpp all list them). */
async function localModels(): Promise<string[]> {
  try {
    const r = await fetch(`${BASE_URL()}/models`, { signal: AbortSignal.timeout(800) });
    if (!r.ok) return [];
    const j = (await r.json()) as { data?: { id: string }[] };
    return (j.data || []).map((m) => m.id);
  } catch { return []; }
}

/** Which engine a model name belongs to, when MODEL_ENGINE doesn't say. */
function engineFor(name: string, local: string[]): Engine | null {
  const e = ENGINE(); if (e) return e;
  if (local.includes(name)) return 'local';
  if (/^claude/.test(name) && process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (/^(gpt|o\d|chatgpt)/.test(name) && process.env.OPENAI_API_KEY) return 'openai';
  if (local.length) return 'local';
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

/** The AI SDK model: the kit's, when it's installed, else the provider straight. */
async function loadModel(engine: Engine, name: string): Promise<LanguageModel> {
  try {
    const kit = (await import('@manunamz/kit/models' as string)) as { model(opts: { engine: string; model: string }): Promise<LanguageModel> };
    return await kit.model({ engine, model: name });
  } catch { /* no kit here: the providers directly, the same way */ }
  if (engine === 'local') { const { createOpenAICompatible } = await import('@ai-sdk/openai-compatible'); return createOpenAICompatible({ name: 'local', baseURL: BASE_URL(), apiKey: process.env.MODEL_API_KEY })(name); }
  if (engine === 'anthropic') { const { anthropic } = await import('@ai-sdk/anthropic'); return anthropic(name); }
  const { openai } = await import('@ai-sdk/openai'); return openai(name);
}

const DEFAULTS: Record<Engine, string> = { local: 'llama3.2', anthropic: 'claude-sonnet-5-5', openai: 'gpt-5.5' };
const MAX_STEPS = 40, MAX_OUT = 12000;
// short on purpose: small local models narrate instead of acting when the instructions run long
const SYSTEM = (cwd: string) => `You work in the folder ${cwd}. Use the tools to do the work: look first, change little. Call done at the end with a short report (what you did, what to check).`;

export function modelRunner(): Backend {
  let local: string[] = [];
  return {
    async info(): Promise<BackendInfo> {
      local = await localModels();
      const engine = ENGINE();
      const keys = { anthropic: !!process.env.ANTHROPIC_API_KEY, openai: !!process.env.OPENAI_API_KEY };
      const available = engine === 'local' ? local.length > 0 : engine ? keys[engine] : local.length > 0 || keys.anthropic || keys.openai;
      const models = [...local, ...(keys.anthropic ? ['claude-sonnet-5-5', 'claude-haiku-5-5'] : []), ...(keys.openai ? ['gpt-5.5', 'gpt-5.5-mini'] : [])];
      const where = [local.length ? `${local.length} local model${local.length === 1 ? '' : 's'} at ${BASE_URL()}` : null, keys.anthropic ? 'the Claude API' : null, keys.openai ? 'the OpenAI API' : null].filter(Boolean).join(', ');
      return {
        id: 'model', name: 'Model (API or local)', available, can: ['send', 'stop', 'answer', 'usage', 'models', 'cwd', 'authorization'],
        models: models.length ? models : [process.env.MODEL_NAME || DEFAULTS[engine || 'local']],
        blurb: 'Any model, as a crew member: a local one (Ollama, LM Studio, llama.cpp), the Claude API or the OpenAI API. The deck runs the agent loop and the asks.',
        note: available ? `Found: ${where}.${engine ? ` MODEL_ENGINE=${engine}.` : ''}` : `No model found: run a local server (Ollama at ${BASE_URL()}, or MODEL_BASE_URL), or set ANTHROPIC_API_KEY or OPENAI_API_KEY.`,
      };
    },
    start(spec: AgentSpec, bus: Bus): Session {
      const cwd = folder(spec.cwd);
      const name = spec.model || process.env.MODEL_NAME || DEFAULTS[ENGINE() || (local.length ? 'local' : process.env.ANTHROPIC_API_KEY ? 'anthropic' : 'openai')];
      const engine = engineFor(name, local);
      if (!engine) throw new Error('No model to run on: start a local server, or set MODEL_ENGINE and a key');
      const messages: ModelMessage[] = [{ role: 'user', content: spec.task }];
      let abort = new AbortController(), trust = spec.authorization === 'all' || spec.authorization === 'auto', edits = trust || spec.authorization === 'edits';
      let usage = { input: 0, output: 0 }, report = '', busy = false;
      const answers = new Map<string, (choice: string) => void>();
      bus.onAnswer((askId, choice) => { answers.get(askId)?.(choice); answers.delete(askId); });

      // the folder is theirs; nothing outside it
      const inside = (p: string) => { const full = path.resolve(cwd, p); if (full !== cwd && !full.startsWith(`${cwd}${path.sep}`)) throw new Error(`${p} is outside the folder`); return full; };
      const ask = (tool: string, text: string, input: Record<string, unknown>) => new Promise<boolean>((resolve) => {
        const id = `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
        answers.set(id, (choice) => { if (choice === 'Always') trust = true; bus.state({ ask: null, status: 'working' }); resolve(choice === 'Allow' || choice === 'Always'); });
        bus.state({ status: 'asking', ask: { id, kind: 'permission', text, options: ['Allow', 'Always', 'Deny'], tool, input } });
      });
      const using = (t: string, line: string) => { bus.state({ status: 'working', tool: t }); bus.log('tool', brief(line, 200), { tool: t }); };
      const sh = (command: string) => new Promise<string>((ok) => execFile('/bin/sh', ['-c', command], { cwd, timeout: 60000, maxBuffer: 4 * 1024 * 1024 }, (e, out, err) => ok(`${out}${err ? `\n${err}` : ''}${e && (e as { code?: number }).code ? `\nexit ${(e as { code?: number }).code}` : ''}`.slice(0, MAX_OUT))));

      const tools = {
        read_file: tool({ description: 'Read a file in the folder.', inputSchema: z.object({ path: z.string() }), execute: async ({ path: p }) => { using('Read', p); return readFileSync(inside(p), 'utf8').slice(0, MAX_OUT); } }),
        list_dir: tool({ description: 'List a folder (names; folders end with /).', inputSchema: z.object({ path: z.string().default('.') }), execute: async ({ path: p }) => { using('List', p); const d = inside(p); return readdirSync(d).filter((n) => n !== 'node_modules' && n !== '.git').map((n) => (statSync(path.join(d, n)).isDirectory() ? `${n}/` : n)).join('\n'); } }),
        search: tool({ description: 'Search the folder for a regular expression (grep -rn); returns matching lines.', inputSchema: z.object({ pattern: z.string(), path: z.string().default('.') }), execute: async ({ pattern, path: p }) => { using('Grep', pattern); return sh(`grep -rn --exclude-dir=node_modules --exclude-dir=.git -e ${JSON.stringify(pattern)} ${JSON.stringify(path.relative(cwd, inside(p)) || '.')} | head -200`); } }),
        edit_file: tool({ description: 'Replace one exact passage of a file with another. The old text must occur exactly once.', inputSchema: z.object({ path: z.string(), old_string: z.string(), new_string: z.string() }), execute: async ({ path: p, old_string, new_string }) => {
          const full = inside(p); const text = readFileSync(full, 'utf8');
          const n = text.split(old_string).length - 1; if (n !== 1) return `The old text occurs ${n} times; it must occur exactly once.`;
          if (!trust && !edits && !(await ask('Edit', `May I edit ${p}?`, { file_path: p, old_string, new_string }))) return 'Denied. Leave this file as it is.';
          using('Edit', p); writeFileSync(full, text.replace(old_string, () => new_string)); return `Edited ${p}.`;
        } }),
        write_file: tool({ description: 'Write a whole file (new or replaced).', inputSchema: z.object({ path: z.string(), content: z.string() }), execute: async ({ path: p, content }) => {
          const full = inside(p);
          if (!trust && !edits && !(await ask('Write', `May I write ${p}?`, { file_path: p, content }))) return 'Denied. Leave this file as it is.';
          using('Write', p); writeFileSync(full, content); return `Wrote ${p}.`;
        } }),
        bash: tool({ description: 'Run a shell command in the folder (60 s limit). Say why in `description`.', inputSchema: z.object({ command: z.string(), description: z.string().default('') }), execute: async ({ command, description }) => {
          if (!trust && !(await ask('Bash', `Run \`${brief(command, 120)}\`?`, { command, description }))) return 'Denied. Find another way, or stop.';
          using('Bash', command); return sh(command);
        } }),
        done: tool({ description: 'Finish, with a short report in markdown: what you did and what to check.', inputSchema: z.object({ report: z.string() }), execute: async ({ report: r }) => { report = r; return 'Reported.'; } }),
      };

      const turn = async () => {
        if (busy) return; busy = true; report = '';
        bus.state({ status: 'thinking', tool: null, model: name });
        try {
          const model = await loadModel(engine, name);
          const result = await generateText({
            model, system: SYSTEM(cwd), messages, tools, stopWhen: stepCountIs(MAX_STEPS), abortSignal: abort.signal,
            onStepFinish: (step) => { if (step.text?.trim()) { bus.state({ status: 'speaking', tool: null, lastSaid: brief(step.text, 400) }); } if (step.usage) { usage = { input: usage.input + (step.usage.inputTokens || 0), output: usage.output + (step.usage.outputTokens || 0) }; bus.state({ usage: { ...usage } }); } },
          });
          messages.push(...result.response.messages);
          const said = report || result.text || '(no report)';
          bus.state({ status: 'done', tool: null, report: said, lastSaid: brief(said, 400), usage: { ...usage } });
        } catch (e) {
          if (abort.signal.aborted) bus.state({ status: 'done', tool: null, outcome: 'stopped' });
          else bus.state({ status: 'error', tool: null, outcome: brief(String((e as Error).message || e), 300) });
        } finally { busy = false; }
      };
      void turn();
      return {
        send: (text) => { messages.push({ role: 'user', content: text }); bus.log('you', text); abort = new AbortController(); void turn(); },
        stop: () => { abort.abort(); },
        open: () => [],
      };
    },
  };
}
