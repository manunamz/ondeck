/**
 * The common orchestration API: the few things every agent runner lets you do, which the deck is
 * built against. A plugin (src/server/plugins, or the mock in mock.ts) turns one runner's own
 * protocol into this. Types only: no DOM, no three.js, no node.
 */

/** What an agent is up to. The wisp's status light and glyph follow it. */
export type AgentStatus = 'idle' | 'thinking' | 'working' | 'speaking' | 'asking' | 'paused' | 'done' | 'error';

/**
 * Their place in the crew, the way multi-agent systems name it: an orchestrator plans, delegates and
 * puts the results together; a manager keeps control and calls specialists; a worker does the work.
 * Picked when you engage someone, or read off what they do (an agent with subagents is at least a manager).
 */
export type Role = 'orchestrator' | 'manager' | 'worker';
export const ROLES: { id: Role; label: string; hint: string }[] = [
  { id: 'worker', label: 'Worker', hint: 'does the work themselves' },
  { id: 'manager', label: 'Manager', hint: 'keeps control, calls specialists for parts' },
  { id: 'orchestrator', label: 'Orchestrator', hint: 'plans, delegates, puts the results together' },
];

/** Which uniform they wear: the starship's divisions, mapped onto what the agent does. */
export type Division = 'command' | 'ops' | 'science';

export const DIVISIONS: readonly Division[] = ['command', 'ops', 'science'];

/** What you ask for when you start an agent. */
export interface AgentSpec {
  name: string;
  task: string;
  /** Which runner (plugin) runs it: 'mock', 'claude-code', ... */
  backend: string;
  cwd?: string;
  model?: string;
  division?: Division;
  /** Their role in the crew (see Role); left out, it's read off what they do. */
  role?: Role;
  /** The runner's own session to pick up, when it has one. */
  resume?: string;
  /** How much to let them do without asking (runners with 'authorization'). */
  authorization?: Authorization;
  /** Keep their work apart: 'gitbutler' seats them in a GitButler worktree on a branch of their own (the server arranges it). */
  isolate?: 'gitbutler';
}

/** 'ask' for everything; 'edits' = file edits go, the rest asks; 'auto' = the runner judges; 'all' = never ask. */
export type Authorization = 'ask' | 'edits' | 'auto' | 'all';
export const AUTHORIZATION: { id: Authorization; label: string }[] = [
  { id: 'ask', label: 'Ask me each time' },
  { id: 'edits', label: 'Edits go, ask for the rest' },
  { id: 'auto', label: 'Auto: the runner judges' },
  { id: 'all', label: 'Never ask' },
];

/** A question an agent is waiting on: a tool permission, or a plain question. */
export interface Ask {
  id: string;
  kind: 'permission' | 'question';
  text: string;
  /** The choices, first is the yes. */
  options: string[];
  tool?: string;
  input?: unknown;
}

/** How much an agent has used so far, in whatever its runner counts. */
export interface Usage {
  input: number;
  output: number;
  /** Dollars, when the runner reports it. */
  cost?: number;
}

/** A way into the runner's own, denser view of this agent. */
export interface OpenLink {
  label: string;
  /** A URL to open (http, or the app's own scheme). */
  url?: string;
  /** A shell command to copy or run instead (`claude --resume …`). */
  command?: string;
}

/** An agent, as the deck sees it. The runner's plugin keeps it current. */
export interface AgentState {
  id: string;
  name: string;
  backend: string;
  /** The agent that spawned this one, when it's a subagent. */
  parentId: string | null;
  division: Division;
  /** Their role, when picked at engage; otherwise read off their subagents. */
  role?: Role;
  status: AgentStatus;
  task: string;
  cwd?: string;
  model?: string;
  startedAt: number;
  updatedAt: number;
  endedAt?: number;
  usage: Usage;
  /** Steps done of steps planned, when the runner knows. */
  progress: { done: number; total: number } | null;
  /** The runner's own count of turns or tool calls. */
  turns: number;
  /** The tool in hand while working. */
  tool: string | null;
  /** The last thing they said, for the bubble. */
  /** The full text of their latest report or result (lastSaid and outcome are the short forms). */
  report?: string;
  lastSaid: string;
  /** What they're waiting on you for. */
  ask: Ask | null;
  children: string[];
  /** The runner's own session id (`claude --resume`). */
  sessionId?: string;
  /** Ways into the runner's own view. */
  open: OpenLink[];
  /** How it ended, when it did. */
  outcome?: string;
}

export type LogKind = 'say' | 'think' | 'tool' | 'result' | 'ask' | 'answer' | 'you' | 'system' | 'error' | 'spawn';

export interface LogEntry {
  id: string;
  agentId: string;
  ts: number;
  kind: LogKind;
  text: string;
  tool?: string;
}

/**
 * An app the deck can hand an agent's session to: a view of it somewhere else (herdr's panes, a
 * terminal, the folder, GitButler). Not a runner: apps never start agents, and they're
 * picked from the console's toolbar, not the engage form.
 */
/** What an app is for; the toolbar and Settings keep each kind together. */
export type AppGroup = 'gui' | 'tui' | 'agent' | 'tools' | 'files';
export const APP_GROUPS: { id: AppGroup; label: string }[] = [
  { id: 'gui', label: 'GUI orchestrators' }, { id: 'tui', label: 'Terminal orchestrators' }, { id: 'agent', label: 'Agent apps' }, { id: 'tools', label: 'Terminal & editor' }, { id: 'files', label: 'Files' },
];

export interface AppInfo {
  id: string;
  name: string;
  /** Whether it can be reached from here (installed, running). */
  available: boolean;
  group: AppGroup;
  blurb?: string;
  /** Why it isn't available, or how it's hooked up. */
  note?: string;
}

/** One thing an app offers for one agent: a button on the console's toolbar. */
export interface AppAction {
  app: string;
  id: string;
  label: string;
  hint?: string;
  /** A page to open (the deck opens it itself); otherwise the server performs the action. */
  url?: string;
}

/** What a plugin can do for its runner; the console greys out the rest. */
export type Capability = 'send' | 'stop' | 'pause' | 'answer' | 'subagents' | 'usage' | 'open' | 'models' | 'cwd' | 'resume' | 'authorization' | 'compact';

export interface BackendInfo {
  id: string;
  name: string;
  /** Whether it can run here (the CLI is installed, the app is up). */
  available: boolean;
  can: Capability[];
  models?: string[];
  /** The agent's default division, by role. */
  blurb?: string;
  /** Why it isn't available, or how it's hooked up. */
  note?: string;
  /** Agents arrive from the app (herdr's panes), not the engage form. */
  adoptOnly?: boolean;
}

/** What the deck hears from the hub. */
export type OrchEvent =
  | { type: 'snapshot'; agents: AgentState[]; log: LogEntry[]; backends: BackendInfo[] }
  | { type: 'agent'; agent: AgentState }
  | { type: 'log'; entry: LogEntry }
  | { type: 'gone'; id: string };

/** The deck's side of the API: what the console and the crew call. */
export interface Orchestrator {
  backends(): Promise<BackendInfo[]>;
  list(): Promise<AgentState[]>;
  start(spec: AgentSpec): Promise<AgentState>;
  send(id: string, text: string): Promise<void>;
  stop(id: string): Promise<void>;
  pause(id: string): Promise<void>;
  resume(id: string): Promise<void>;
  /** Has the runner fold the agent's context so far into a summary (runners with 'compact'). */
  compact(id: string): Promise<void>;
  answer(id: string, askId: string, choice: string): Promise<void>;
  /** Takes a finished agent off the deck. */
  dismiss(id: string): Promise<void>;
  log(id: string, limit?: number): Promise<LogEntry[]>;
  subscribe(fn: (e: OrchEvent) => void): () => void;
  /** The apps a session can be handed to, and what each offers for one agent. */
  apps(): Promise<AppInfo[]>;
  actions(id: string): Promise<AppAction[]>;
  /** Performs an app's action for an agent; resolves to a line for the toast. */
  act(id: string, app: string, action: string): Promise<string>;
}

// ---- The plugin side ----------------------------------------------------------------------------

/** What a running agent's plugin code reports through. One per agent, subagents included. */
export interface Bus {
  readonly id: string;
  /** Changes some of the agent's state (status, tool, usage, progress, lastSaid, ask, sessionId…). */
  state(patch: Partial<AgentState>): void;
  log(kind: LogKind, text: string, extra?: { tool?: string }): void;
  /** A subagent of this one: its own bus, with the state already on the deck. */
  spawn(spec: Omit<AgentSpec, 'backend'> & { backend?: string; id?: string }): Bus;
  /** The agent is finished: `done`, or `error` with why. */
  end(status: 'done' | 'error', outcome?: string): void;
  /** What this agent asked and what you answered (the plugin asked through `state({ ask })`). */
  onAnswer(fn: (askId: string, choice: string) => void): void;
}

/** What a plugin gives back for a started agent: how to drive it. */
export interface Session {
  send?(text: string): Promise<void> | void;
  stop(): Promise<void> | void;
  pause?(): Promise<void> | void;
  resume?(): Promise<void> | void;
  /** Folds the context so far into a summary, to go on with room to spare. */
  compact?(): Promise<void> | void;
  /** Ways into the runner's own view, asked for when the console opens. */
  open?(): OpenLink[];
}

/** A runner's plugin: says what it can do, and starts agents on it. */
export interface Backend {
  info(): Promise<BackendInfo> | BackendInfo;
  start(spec: AgentSpec, bus: Bus): Promise<Session> | Session;
  /** Called once with the hub, for plugins that watch a runner for agents already going. */
  attach?(hub: { adopt(spec: AgentSpec, session: Session, id?: string): Bus; has(id: string): boolean }): void;
}

/** What an app's action may do to the deck's side of the agent on the way. */
export interface Deck {
  stop(id: string): Promise<void>;
  note(id: string, text: string): void;
}

/** An app's plugin: says whether it's here, what it offers for an agent, and does it. */
export interface App {
  info(): Promise<AppInfo> | AppInfo;
  actions(a: AgentState): Promise<AppAction[]> | AppAction[];
  /** Performs `action` for the agent; what comes back is shown as a toast. */
  act(a: AgentState, action: string, deck: Deck): Promise<string | void> | string | void;
}

export const STATUS_WORD: Record<AgentStatus, string> = {
  idle: 'standing by', thinking: 'thinking', working: 'working', speaking: 'reporting', asking: 'needs you', paused: 'paused', done: 'done', error: 'error',
};

/** Agents still on a job, as opposed to done, errored or paused. */
export const isLive = (s: AgentStatus) => s === 'thinking' || s === 'working' || s === 'speaking' || s === 'asking' || s === 'idle';
