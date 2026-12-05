/**
 * The mock runner: scripted agents that think, run tools, spawn subagents, ask before anything
 * drastic, report back and finish, on timers. It's what the hosted demo runs on (nothing here calls
 * a model), what the deck is developed against, and the plugin every other one is checked against.
 */
import type { AgentSpec, Backend, Bus, Session } from './orch.js';
import { newId } from './hub.js';

const FILES = ['src/client/main.ts', 'src/server/api.ts', 'src/shared/orch.ts', 'README.md', 'package.json', 'tests/hub.test.ts', 'src/client/features/crew/index.ts', 'docs/plugins.md', 'vite.config.ts', 'src/world/deck/room.ts'];
const GREPS = ['TODO', 'subscribe(', 'AgentState', 'import .* from', 'status ===', 'export function'];
const CMDS = ['yarn test', 'yarn typecheck', 'git diff --stat', 'yarn build', 'git log --oneline -5'];

const THOUGHTS = [
  'Reading the task again before touching anything.', 'The change is small if the types line up.', 'Two places call this; both need the new field.',
  'Checking what the tests expect first.', 'This looks like it belongs in the shared layer.', 'One subagent for the research, one for the tests.',
  'The old path can stay until the new one is proven.', 'Going to keep this change narrow.',
];
const REPORTS = [
  'Done: {task}. Two files changed, tests green.', 'Finished {task}. One thing to check: the demo build skips the server, so I left a note in the README.',
  '{task} is in. I kept the old path for one release so nothing breaks.', 'Wrapped up {task}. The typecheck passes; one test was flaky and I pinned its clock.',
  'All set on {task}. The subagents found nothing surprising.',
];
const SUBTASKS = [
  ['Scout', 'Find every place that reads the setting', 'science'], ['Tester', 'Run the test suite and report failures', 'science'], ['Reviewer', 'Review the diff for mistakes', 'science'],
  ['Builder', 'Make the edit in the client', 'ops'], ['Wrench', 'Fix the typecheck errors', 'ops'], ['Scribe', 'Update the README', 'ops'],
] as const;
const REPLIES = [
  'Aye. On it.', 'Understood. I\'ll fold that in.', 'Noted. Checking that now.', 'Makes sense. Adjusting the plan.', 'Copy that.',
];

type R = () => number;
const rng = (seed: number): R => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = <T>(r: R, arr: readonly T[]) => arr[Math.floor(r() * arr.length)];

export interface MockOptions {
  /** 1 is real time (a job takes a minute or two); 4 is four times faster. */
  speed?: number;
  /** How deep subagents go (0: none). */
  depth?: number;
  seed?: number;
}

/** One scripted run, with pause and stop. */
class Run {
  paused = false;
  stopped = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private wake: (() => void) | null = null;
  private answerWait: ((choice: string) => void) | null = null;
  private inbox: string[] = [];
  readonly r: R;
  usage = { input: 0, output: 0, cost: 0 };
  turns = 0;

  constructor(readonly bus: Bus, readonly spec: AgentSpec, readonly opts: Required<MockOptions>, readonly level: number) {
    this.r = rng(opts.seed + level * 7919 + spec.name.length * 31);
    bus.onAnswer((_id, choice) => { this.answerWait?.(choice); this.answerWait = null; });
  }

  /** Waits `secs` of script time (scaled by speed), pausing and stopping as asked. */
  wait(secs: number) {
    return new Promise<void>((resolve) => {
      const go = () => {
        if (this.stopped) return;
        if (this.paused) { this.wake = go; return; }
        this.timer = setTimeout(() => { this.timer = null; if (this.paused) { this.wake = resolve; } else resolve(); }, (secs * 1000) / this.opts.speed);
      };
      go();
    });
  }

  /** A running timer finishes, then holds (see wait); resume lets it go on. */
  pause() { this.paused = true; }
  resume() { this.paused = false; const w = this.wake; this.wake = null; w?.(); }
  stop() { this.stopped = true; if (this.timer) clearTimeout(this.timer); this.answerWait?.('Deny'); }

  spend(input: number, output: number) {
    this.usage.input += input; this.usage.output += output; this.usage.cost = +((this.usage.input * 3 + this.usage.output * 15) / 1e6).toFixed(4);
    this.bus.state({ usage: { ...this.usage }, turns: ++this.turns });
  }

  async think(text = pick(this.r, THOUGHTS)) {
    if (this.stopped) return;
    this.bus.state({ status: 'thinking', tool: null });
    this.bus.log('think', text);
    await this.wait(1.5 + this.r() * 2.5);
    this.spend(800 + Math.floor(this.r() * 2000), 60 + Math.floor(this.r() * 200));
  }

  async tool(name: string, arg: string, result: string) {
    if (this.stopped) return;
    this.bus.state({ status: 'working', tool: name });
    this.bus.log('tool', arg, { tool: name });
    await this.wait(1 + this.r() * 3);
    if (this.stopped) return;
    this.bus.log('result', result, { tool: name });
    this.spend(200 + Math.floor(this.r() * 1500), 20 + Math.floor(this.r() * 80));
  }

  async say(text: string, report?: string) {
    if (this.stopped) return;
    this.bus.state({ status: 'speaking', tool: null, lastSaid: text, report });
    await this.wait(Math.min(8, 1.5 + text.length / 18));
  }

  /** Once you've said Always, they stop asking; shared down to their subagents. */
  trust = { always: false };

  /**
   * Asks, and waits for the answer: true for the yes. Engaged with authorization 'all' (never ask), or
   * after an Always, they go ahead; subagents work within their lead's permissions and never ask
   * on their own.
   */
  async ask(tool: string, text: string, input?: Record<string, unknown>): Promise<boolean> {
    if (this.stopped) return false;
    if (this.level > 0 || this.spec.authorization === 'all' || this.trust.always) { this.bus.state({ tool }); return true; }
    const ask = { id: newId('q'), kind: 'permission' as const, text, options: input ? ['Allow', 'Always', 'Deny'] : ['Allow', 'Deny'], tool, input };
    this.bus.state({ ask, tool });
    const choice = await new Promise<string>((resolve) => { this.answerWait = resolve; });
    if (choice === 'Always') this.trust.always = true;
    return choice === 'Allow' || choice === 'Always';
  }

  /** What you said, since the last check. */
  drain() { const m = this.inbox; this.inbox = []; return m; }
  tell(text: string) { this.inbox.push(text); }

  async heed() {
    for (const m of this.drain()) {
      await this.think(`They said: "${m}". Adjusting.`);
      await this.say(pick(this.r, REPLIES));
      this.bus.state({ status: 'working' });
    }
  }

  async main() {
    const { bus, spec, r } = this;
    const total = 4 + Math.floor(r() * 3);
    let done = 0;
    const step = () => bus.state({ progress: { done: ++done, total } });
    await this.think();
    await this.tool('Read', pick(r, FILES), `${40 + Math.floor(r() * 300)} lines`); step();
    await this.heed();
    await this.tool('Grep', `${pick(r, GREPS)} in src/`, `${1 + Math.floor(r() * 12)} matches`); step();
    // an orchestrator or a manager always fans out; a worker usually does, on the dice
    const leads = this.spec.role === 'orchestrator' || this.spec.role === 'manager';
    if (this.level < this.opts.depth && (leads || r() < 0.85)) await this.subagents(leads ? 2 : 1 + Math.floor(r() * 2));
    await this.heed();
    await this.think();
    const file = pick(r, FILES);
    const ok = await this.ask('Edit', `May I edit ${file}?`, { file_path: file, old_string: "const settings = loadSettings();\nconst speed = settings.mockSpeed || 2;", new_string: "const settings = loadSettings();\nconst speed = clamp(settings.mockSpeed || 2, 1, 8);" });
    if (this.stopped) return;
    if (ok) { await this.tool('Edit', file, `+${8 + Math.floor(r() * 40)} −${Math.floor(r() * 12)}`); step(); }
    else { bus.log('think', 'Leaving that file alone, as asked.'); await this.say('Understood, leaving it as it is.'); }
    await this.heed();
    const cmd = pick(r, CMDS);
    if (r() < 0.6) { const okc = await this.ask('Bash', `Run \`${cmd}\`?`, { command: cmd, description: 'Check the change holds' }); if (this.stopped) return; if (okc) { await this.tool('Bash', cmd, r() < 0.85 ? 'exit 0' : 'exit 1: 1 test failed'); step(); } }
    await this.heed();
    while (done < total) { await this.tool('Read', pick(r, FILES), 'ok'); step(); }
    if (r() < 0.08) { bus.end('error', 'The runner lost its session (a scripted failure, for the deck to show).'); return; }
    const line = pick(r, REPORTS).replace('{task}', spec.task.toLowerCase().replace(/\.$/, ''));
    // the full report behind the one-liner, the way a real runner's final message reads
    const report = `${line}\n\nWhat I did\n- Read ${pick(r, FILES)} and ${pick(r, FILES)} to see how it's wired.\n- Made the change in ${pick(r, FILES)}, keeping the existing names.\n- Ran the tests: ${r() < 0.8 ? 'all green' : 'one flaky timing test, passes on rerun'}.\n\nWhat to check\n- The demo build skips the server, so the README note about ports still stands.\n- ${r() < 0.5 ? 'The settings panel keeps its old key in localStorage; a migration is a one-liner if you want one.' : 'Nothing else; the diff is small.'}`;
    await this.say(line, report);
    bus.end('done', `Finished: ${spec.task}`);
  }

  async subagents(n: number) {
    const picks = [...SUBTASKS].sort(() => this.r() - 0.5).slice(0, n);
    this.bus.state({ status: 'working', tool: 'Agent' });
    const kids = picks.map(([name, task, division]) => {
      const cb = this.bus.spawn({ name, task, division });
      const run = new Run(cb, { ...this.spec, name, task, division }, this.opts, this.level + 1);
      run.trust = this.trust;
      runs.set(cb.id, run);
      return run.sub().finally(() => runs.delete(cb.id));
    });
    this.bus.log('tool', `${n} subagent${n > 1 ? 's' : ''}: ${picks.map((p) => p[0]).join(', ')}`, { tool: 'Agent' });
    await Promise.all(kids);
    if (!this.stopped) { this.bus.log('result', 'Subagents reported back.', { tool: 'Agent' }); this.spend(3000, 400); }
  }

  /** A subagent's shorter script: a look around, maybe its own helpers, a report. */
  async sub() {
    const { r } = this;
    await this.think();
    await this.tool(pick(r, ['Read', 'Grep']), pick(r, FILES), 'ok');
    if (this.level < this.opts.depth && r() < 0.45) await this.subagents(1 + Math.floor(r() * 2));
    if (r() < 0.3) { const c = pick(r, CMDS); const ok = await this.ask('Bash', `Run \`${c}\`?`, { command: c }); if (this.stopped) return; if (ok) await this.tool('Bash', 'ran', 'exit 0'); }
    await this.tool('Read', pick(r, FILES), 'ok');
    await this.say(pick(r, ['Found it: the setting is read in three places.', 'Tests pass, one warning.', 'Diff looks right to me; one name could be clearer.', 'README updated.', 'Edit made; types line up.']));
    this.bus.end('done', 'Reported back.');
  }
}

const runs = new Map<string, Run>();

export function mockBackend(opts: MockOptions = {}): Backend {
  const o: Required<MockOptions> = { speed: opts.speed ?? 1, depth: opts.depth ?? 2, seed: opts.seed ?? Math.floor(Math.random() * 1e9) };
  return {
    info: () => ({ id: 'mock', name: 'Scripted crew', available: true, can: ['send', 'stop', 'pause', 'answer', 'subagents', 'usage', 'compact', 'authorization'], blurb: 'Agents on scripted lines: no model, nothing to set up.' }),
    start(spec: AgentSpec, bus: Bus): Session {
      const run = new Run(bus, spec, o, 0);
      runs.set(bus.id, run);
      run.main().catch((e) => bus.end('error', String(e))).finally(() => runs.delete(bus.id));
      return {
        send: (text) => { run.tell(text); if (run.stopped) { /* finished: a quick word back */ bus.state({ status: 'speaking', lastSaid: 'I\'m done here, but noted. Engage me again for more.' }); } },
        stop: () => { run.stop(); },
        pause: () => { run.pause(); },
        resume: () => { run.resume(); },
        compact: () => { bus.log('system', 'Compacted: what came before is a summary now'); },
      };
    },
  };
}

/** The runs under way, for tests. */
export const mockRuns = runs;
