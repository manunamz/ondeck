# Plugins: the common orchestration API, and what each runner gives it

Back to the [README](../README.md).

The deck doesn't know Claude Code from Codex. It drives one small API, `src/shared/orch.ts`, and a plugin per runner turns that runner's own protocol into it. This page is the API, the research it rests on (a December 2026 survey of ~30 agent runners and orchestrators), and the shape of every plugin that ships.

## The common API

What the deck calls (`Orchestrator`):

| call | what it does |
|---|---|
| `backends()` | the runners the hub has, each with what it `can` do (`send`, `stop`, `pause`, `answer`, `subagents`, `usage`, `open`, `models`, `cwd`, `resume`) |
| `start(spec)` | engage: a `task`, a `name`, a `division`, which `backend`, and for runners that take them a `cwd`, a `model`, a session to `resume` |
| `send(id, text)` | a follow-up order to a running agent |
| `stop(id)` | end it (its subagents go with it) |
| `pause(id)` / `resume(id)` | hold a run, let it go on |
| `answer(id, askId, choice)` | answer a permission request or a question |
| `dismiss(id)` | take a finished agent off the deck |
| `log(id)` | its lines so far |
| `subscribe(fn)` | the stream: a `snapshot`, then `agent` (an agent's state changed), `log` (a line), `gone` |

What every agent looks like (`AgentState`): id, name, backend, `parentId` (for a subagent), `division` (command / ops / science: the uniform), `status` (idle, thinking, working, speaking, asking, paused, done, error), the task, cwd and model, `usage` (input and output tokens, cost when the runner reports it), `progress` (steps done of planned, when known), `turns`, the `tool` in hand, `lastSaid`, the open `ask` (a permission or a question, with its options), `children`, the runner's own `sessionId`, and `open` links into the runner's own view (a URL, or a command like `claude --resume …` to copy).

What a plugin implements (`Backend`): `info()` and `start(spec, bus)`, returning a `Session` with `stop` and whichever of `send`, `pause`, `resume`, `open` it can do. It reports through the `Bus`: `state(patch)`, `log(kind, text)`, `spawn(subagent)` (a bus for the child, already on the deck), `end(status, outcome)`, and `onAnswer(fn)` for the asks it raised. A plugin that watches a runner for agents already going gets `attach(hub)` and `hub.adopt(...)`.

## What the survey found

The operations below are ranked by how many of the ~30 tools expose them. The deck's API covers the first fourteen; the rest are the runner's own view (the `open` link).

| # | operation | tools | how it's usually exposed |
|---|---|---|---|
| 1 | start a session with a prompt and a folder | all | `-p` / `exec` / `run`, `POST /sessions`, ACP `session/new` + `session/prompt`, SDK `query()` |
| 2 | stream output and events | 28 | NDJSON on stdout (Claude, Codex, Gemini, Copilot, Goose, Droid), JSON-RPC notifications (ACP, Codex app-server), SSE / WebSocket (LangGraph, OpenHands, herdr-core) |
| 3 | status: idle / working / needs input / done / error | 27 | native enums in the cloud APIs; derived from hooks (agent-office) or screen-reading (herdr, Claude Squad) for terminal CLIs |
| 4 | stop / cancel | 26 | a signal, `session/cancel`, `turn/interrupt`, `POST …/cancel` |
| 5 | follow-up to a running session | 26 | `--resume <id> "msg"`, `--input-format stream-json`, `turn/steer`, `POST …/messages` |
| 6 | history / transcript | 25 | JSONL on disk (`~/.claude/projects`, `~/.codex/sessions`), `thread/read`, `GET …/transcript` |
| 7 | model (and effort) selection | 24 | `--model`, `model` in the create body |
| 8 | list sessions | 22 | `claude agents --json`, `codex resume --all`, `gemini --list-sessions`, `goose session list`, herdr `agent.list` |
| 9 | cwd / repo / branch / worktree | 22 | cwd everywhere; worktree-per-task in Claude `--bg`, agent-office, Conductor, Claude Squad, herdr `worktree.*` |
| 10 | token usage (dollars rarer) | 20 | Claude `result.usage` + `total_cost_usd`, Codex `turn.completed.usage`, ACP `usage_update` |
| 11 | approve / deny a tool permission from outside | 16 | Claude control requests / `PermissionRequest` hook / SDK `canUseTool`; ACP `session/request_permission`; Codex app-server `requestApproval`; Gemini and Droid hooks; OpenHands `respond_to_confirmation` |
| 12 | diff / files touched | 15 | Codex `file_change` items, ACP `tool_call` diffs, Jules patches; else `git diff` in the worktree |
| 13 | subagents as a tree | 14 | Claude `parent_tool_use_id`, Codex `parentThreadId`, Copilot SDK `subagent.*`, ACP `subagent_update`, Devin `child_session_ids`, herdr-core parent/child terminals |
| 14 | pause / resume (not kill) | 11 | OpenHands `pause()`, LangGraph `interrupt`, Mastra `suspend`, Devin / Conductor sleep |
| 15 | attach a live terminal | 10 | herdr `agent.attach`, agent-office PTY frames, Claude Squad tmux, `claude attach` |
| 16 | assign from a queue / kanban / issue | 9 | agent-office `queue.json`, vibe-kanban, Copilot `gh agent-task`, Jules; herdr-sim's planned task list |
| 17 | rename / tag a session | 8 | `claude -n`, Devin tags, herdr `agent.rename` |

Where the API bends to fit: permissions can't be answered from outside for Cursor/Grok cloud, Devin, Aider or any pure-PTY tool (there it's typing `y`); steering mid-turn only exists in Codex, Cursor and Claude's streaming input (others queue the message for the next turn); pause is only real in OpenHands, LangGraph, Mastra and the sleep states of cloud tools (elsewhere it's a stop and a later resume); diffs are native in Codex, ACP and Jules and `git diff` everywhere else; dollars come only from Claude, OpenHands, ACP's `usage_update` and Aider. Tasks and kanbans are deliberately not in the core: most runners have no task object, so a task list is the GUI's own table keyed by session (as herdr-sim's farm plans it).

Two vocabularies worth matching if the API grows: AG-UI's event names (`RunStarted`, `ToolCallStart`, `StateSnapshot`…) and A2A's task states (`SUBMITTED`, `WORKING`, `INPUT_REQUIRED`, `COMPLETED`, `FAILED`, `CANCELED`).

## The plugins that ship

They live in `src/server/plugins/`. Each is a function returning a `Backend`; `index.ts` loads them. Only `mock` runs in the browser (the hosted demo); the rest need the local server (`yarn dev` or `yarn start`), which binds to localhost and refuses cross-site requests, since these start processes on your computer.

**mock** (`src/shared/mock.ts`): scripted agents that think, read, grep, spawn one or two subagents (who may spawn their own), ask before an edit and before a shell command, report and finish; they heed what you send them. Deterministic from a seed, speed 1 to 8. Every other plugin is held to the same shape.

**claude-code**: `claude -p --output-format stream-json --input-format stream-json --verbose --permission-prompt-tool stdio`, one process per agent, the first order and every follow-up written to its stdin as `user` messages. Read from the stream: `system/init` (session id, model), `assistant` text (what they say) and `tool_use` blocks (the tool in hand; an `Agent`/`Task` call spawns a subagent on the deck, and messages carrying that call's id as `parent_tool_use_id` are the subagent's), `user` tool results, `result` (tokens, `total_cost_usd`, `num_turns`, the outcome), and `control_request` / `can_use_tool` (a permission ask, answered with a `control_response`). The ask offers Allow, Always (allow plus `updatedPermissions` = the request's `permission_suggestions`, which Claude Code persists to the project's `.claude/settings.local.json`) and Deny. The spec's `authorization` maps to `--permission-mode` (`edits` → acceptEdits, `auto` → auto, `all` → bypassPermissions, which also drops the prompt tool); `CLAUDE_PERMISSION_MODE` overrides it for every agent. Open link: `claude --resume <id>`.

**codex**: `codex exec --json "<task>"` in a sandbox (`CODEX_SANDBOX`, default `workspace-write`); follow-ups run `codex exec resume <thread> "<text>"`. Items on the stream become lines: `agent_message` (said), `reasoning` (thought), `command_execution` (Bash), `file_change` (Edit), `turn.completed` (tokens). Codex can't stop to ask from exec, so there are no permission asks; the sandbox is the guard.

**gemini, goose, copilot, opencode** (one adapter, `acp.ts`): the Agent Client Protocol over stdio (`gemini --experimental-acp`, `goose acp`, `copilot --acp --stdio`, `opencode acp`). JSON-RPC: `initialize`, `session/new` in the folder, `session/prompt` per order; `session/update` notifications carry what they say (`agent_message_chunk`), think, and do (`tool_call`, `tool_call_update`, `plan` for progress, `usage_update` when offered); `session/request_permission` is an ask, answered by option id; `session/cancel` stops. Experimental: these runners' ACP support moves quickly, and the deck offers them no filesystem or terminal of its own.

**herdr** (the runner; see the apps below for the other half): herdr's socket (`~/.config/herdr/herdr.sock`, NDJSON JSON-RPC, protocol 22, shapes from `herdr api schema --json`), `adoptOnly`, so it isn't in the engage form. Status subscriptions are per pane (`pane.agent_status_changed` needs a `pane_id`), and the agent list is polled every 10 s as well, since `pane.agent_detected` doesn't always arrive. On load it lists the agents herdr already sees (`agent.list`) and puts them on deck, then follows `pane.agent_status_changed` (herdr's statuses idle / working / blocked / done become idle / working / asking / done). `agent.prompt` sends; stop sends `C-c`; engaging a new one splits a pane (`pane.split`) and runs `agent.start` in it with the kind you gave as the model (claude, codex, gemini…). herdr reads status off the screen and has no words API, so what they say stays in the terminal: the open link focuses the pane. This is the plugin herdr-sim's farm would use (dogs are herdr agents).

## The apps that ship

Apps are the other plugin kind (`src/server/apps/`, loaded by its `index.ts`): not runners, places a session is handed to from the console's toolbar. Each returns an `App`: `info()` (here or not), `actions(agent)` (buttons for that agent), `act(agent, action, deck)`. Actions with a `url` are opened by the page; the rest run on the server and come back as a toast.

**terminal**: opens the runner's resume command (what `Session.open()` gives back) in a new terminal window: Terminal.app through osascript, the first of x-terminal-emulator / gnome-terminal / konsole / xfce4-terminal / kitty / alacritty / xterm on Linux, `cmd /k` on Windows.

**folder**: `open` / `xdg-open` / `explorer` on the agent's folder; "Open in <editor>" for whichever of `code`, `cursor`, `zed`, `subl` is on PATH.

**herdr** (`src/server/herdr-sock.ts` is the socket link both the runner and the app use): for an agent from a pane, `agent.focus`; for a deck session with a resume command, `pane.split` (in the folder, focused), `pane.send_text` with the command, `pane.focus`. A live deck process is stopped first, since two processes can't share one session: the deck logs "Handed to herdr" and the agent shows as done.

**gitbutler**: `but -C <folder> gui` opens their folder in the GUI. With the GitButler setting on, the engage spec carries `isolate: 'gitbutler'` and the server's start route runs `but -C <folder> worktree new deck/<name>-<id> --json` first, seating the agent in the worktree it returns and logging the branch.

## What's next on this list

In the order the survey suggests: the Codex app-server (JSON-RPC with `turn/steer`, thread trees for subagents and token events, better than exec); the cloud REST shape (Cursor/Grok Cloud Agents as the template, then Devin and Jules, which poll a status enum and send messages); a diff view (`git diff` in the agent's cwd). Conductor (no local API), Claude Squad and ccmanager (replace, don't wrap) and the discontinued Terragon and vibe-kanban are not on it.
