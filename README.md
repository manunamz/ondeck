# <img src="logo/logo.svg" width="32" height="32" alt="" align="top"> On Deck

[![underhood: model optional](https://underhood-badge.netlify.app/badges/model-optional.svg)](https://underhood-badge.netlify.app)

[![Opens on the On Deck card, then the title screen, then the deck from the captain's chair with a wisp in uniform at the helm; a pan over the green silicon room; the engage form; a new wisp taking a helm chair; a question in the requests panel answered with Make it so; a walk up to the holo over the core, a hover over one of the miniature subagents and a click that opens its log; an order typed to one crew member by @name; a crew member's console and log window; the console's app toolbar for handing a session on; the end card. The crew are the scripted stand-ins, so every line and file in it is staged.](media/demo.webp)](media/demo.mp4)

A bridge for your ghosts in the machine. Each AI agent takes form as a wisp in a Starfleet uniform and is seated at a deck in your GPU: silicon walls, copper lanes in the floor, a glowing die in the middle, a slow fan overhead. You see what each one is doing from their status light and the wall screens, answer when they ask ("Make it so"), open any of them in your favorite app from their console (your terminal or editor, Claude Desktop, the Codex app, Conductor, herdr, GitButler and more), give them orders from the command line, and watch their subagents in a miniature deck floating over the core. It's the room from Project Cybersyn with the crew from the Enterprise.

The deck drives one small orchestration API, and a plugin per runner feeds it: Claude Code, Codex, any ACP agent (Gemini CLI, Goose, Copilot CLI, OpenCode), herdr, any model at all (a local one through Ollama, LM Studio or llama.cpp, or the Claude and OpenAI APIs), and a scripted crew that needs nothing. Everything core runs with no model at all: the scripted crew thinks, reads, spawns subagents, asks and reports on their own.

## Run it

```sh
yarn
yarn dev            # http://localhost:5480, with the hub and every runner found on this computer
yarn demo           # http://localhost:5481, the hosted demo: scripted crew only, no server
```

or, for a production build:

```sh
yarn build && yarn start   # http://127.0.0.1:5480 (PORT / HOST override)
```

`yarn dev` and `yarn start` run the hub inside the local server (`src/server/api.ts`), which starts the runners as processes on this computer. It binds to localhost and refuses cross-site requests; don't expose it to a network. The hosted demo (`netlify.toml`, `VITE_DEMO=1`) has no server: the hub runs in the page with the scripted crew.

## On deck

1. **Engage.** The title screen says what this is; Engage takes you to your chair. On an empty deck the engage dialog opens: orders (the task), a name, a division (command, ops or science: their uniform), which runner, and for runners that take them a folder (pick one from the dropdown of recent and usual places, or **Browse…** for the computer's own folder picker, with the deck's own browser as the fallback; `~` works; it has to exist on this computer), a model, and the authorization. Authorization is Claude Code's permission mode: ask each time, let edits through, let it judge (auto), or never ask. When they do ask, **Make it so** allows once, **Always** allows and teaches the runner that command (Claude Code writes the rule to the project's `.claude/settings.local.json`, the same as its own "don't ask again"), **Deny** refuses. <kbd>E</kbd> opens it any time; so does the empty chair, and the command line with nobody selected.
2. **The deck.** It's laid out like a bridge: the window forward, with the status of everything on it over a view across the rest of the die; four chairs on a wide arc in front of you, the helm, their consoles making the curve and every one facing the core and the window; past those, banks of terminals on the walls, each one long graphics card on its edge with one screen band in three panes, a keyboard shelf and a cooler of three fans along the top, each fan's ring lit in the colour of whoever floats at that pane and turning as fast as they work, so the deck takes thirty-seven; the helm fills first, then the banks beside the window, beside you, and on the back walls, unless you click an empty chair or pane first, which seats the next crew member there; click a taken one for their console; a chair runs hot with its crew member's work, its fins, heat pipes and chip glowing more the busier they are and the more subagents they have, and cooling slowly after; the chairs are the ops room's tulips with their orange cushions and glyph pads, in the green of the wisp chip and cooled like one: a stack of fins up the back, following the shell's flare, with two copper heat pipes rising through them, the back rising in the middle the way a bridge chair's does, standing on that chip (a green package on copper pins) seated in a socket with its grid of gold pads; each has a console in front that is a small circuit board on a heat-sink pedestal, with a ribbon cable to the floor, an LCARS strip along its edge and an LCARS screen in a chip package (dark yellow, teal and blue); the walls are wood-panelled to the waist with a copper strip, etched silicon above; the floor is a circuit board with current running along its traces, through the walls' silicon and down the lanes from the core to each chair; your chair is the larger tulip with a glyph pad on each arm; your chair center-back on a step behind the rail; the core (and the holo over it) between the front row and the window. <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> walk you around (the thumbstick on a phone); <kbd>H</kbd>, your chair, or a tap on the thumbstick sits you back down. The crew work facing the console in front of their chair, and swivel round to you when you hover them (or their tag), when they need you (a hand goes up until you answer), while they're talking to you (and for a few seconds after a line), for a few seconds after they finish, or when you click them; then they turn back to work. Left standing by, done or paused for a while (one to five minutes, their own), they nod off; a hover wakes them with a start.
3. **The crew.** Each agent sits in a chair, status light and glyph over their head: thinking (amber, dots), working (blue, the tool's name on their tag), reporting (green, the line types out in a bubble), needs you (orange, a `?`), done (a hop), error (red, a `!`), paused (asleep). Click one, or their tag, for their console; <kbd>Tab</kbd> cycles the crew. When someone asks, the question sits in their bubble with **Make it so** and **Deny**.
4. **The console.** The glass panel on the right (or the left, from Settings → Deck → Menu): what they're on, the tool in hand, progress, tokens and cost, their log, their crew, and the orders: Pause, Stop, Dismiss, and the runner's own view (`↗ Resume in terminal` copies `claude --resume …`; herdr focuses the pane). The command line at the bottom talks to whoever's selected; chips offer the usual orders. Long log lines fold to three lines (**more** unfolds them), and **▤ Report** opens their latest report or result in full, with a copy button. Bit, the little polyhedron from Tron, drifts about the deck as its pet, a ribbon of its light behind it: blue at rest, yellow "yes", red spiky "no". It carries news: when someone finishes or fails it zips to them, says its word beside them, then comes to you and says it again; when someone is waiting on you it hovers by them and nags. Hover it and it spins up and edges closer; click it and it answers you, one word or the other, in its own mind. The tunic on a crew member is lit from inside, breathing with the flame and flaring with the work; the combadge is the arrowhead on its oval; and the pips on the collar are their role, the way multi-agent systems name them: three for an orchestrator (plans, delegates, puts the results together), two for a manager (keeps control, calls specialists), one for a worker. Pick the role when you engage someone, or leave it and it's read off what they do: a first subagent makes a manager of them, subagents with subagents an orchestrator. The badge is the deck's own mark, a flame in a ring, not Starfleet's arrowhead, which is a trademark. The crew strip above the command line has a little wisp per crew member in their own colour, with their status on it and their subagents counted: click one for their log, shift-click to pick who the command line talks to, ⌖ all for everyone. `@Name` in a line talks to someone, several `@Name`s to each of them, `@all` to everyone; `/compact`, `/stop`, `/pause`, `/resume` and `/dismiss` are orders to whoever a line is for. Every open question is also a card in the requests panel just above the command line, whoever asked it: who, the tool, the whole request with the tool's input laid out (the command, the file and the change), ⤢ for a window of its own, and Make it so, Always and Deny. In the console, a question waits at the foot of the log, where the latest lines are, and the orders bar beneath never moves: Log (their whole log in a window, rendered), Move and Compact (folds their context so far into a summary, on runners that can) on top; Dismiss, Stop and Pause beneath; Deny, Always and Make it so last (greyed out until a question is open and a choice is offered). Anything that doesn't apply is greyed out. Long lines open out on a click (or "more"), and the ⤢ on any line opens it in a window of its own (reports render as markdown, GitHub flavour with tables, task lists, footnotes, alerts and KaTeX math; Plain shows the text as it came); hovering a speech bubble shows the whole report, and clicking it opens their console.
5. **The holo.** Select an agent with subagents and their crew appears in miniature over the core: a tiny ring of chairs, a tiny wisp in each, their own subagents in a smaller ring around them. The agent stays in their chair for you to talk to. Click a tiny wisp to put the console on it.
6. **The screens.** The window shows everyone: condition, each crew member's status and what they're doing, the totals, the last of the feed. The main viewer (front right) follows the selected agent's stream. The flow diagram (front left) is the whole crew as a tree, the lamp board (right) one lamp per agent, the manifest every job, the feed everyone's last lines, and three consoles count the crew, the tokens and who's waiting on you. Click a screen to open the denser view (the all-hands log, the roster).
7. **Condition.** The deck's lights follow the crew: green when all's quiet, yellow while anyone's working, red when someone errors or needs you. Settings → Deck pins it.

## Controls

| action | desktop | mobile |
|---|---|---|
| look around | drag, or arrow keys | drag |
| walk the deck | <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> | the thumbstick, bottom left |
| back to your chair | <kbd>H</kbd>, or click your chair | tap the thumbstick |
| zoom | scroll | pinch (two fingers) |
| select a crew member | click them or their tag | tap |
| talk to them | type and Enter (Enter focuses the box) | the command line |
| engage someone new | <kbd>E</kbd>, or the empty chair | ⊕ Engage chip, or the empty chair |
| cycle the crew | <kbd>Tab</kbd> | the Crew button |
| answer an ask | Make it so / Deny in the bubble or console | the same |
| roster / log | <kbd>R</kbd> / <kbd>L</kbd>, or click the flow or main screen | Crew / Log buttons |
| close a panel | <kbd>Escape</kbd> | ✕ |
| mute | <kbd>M</kbd> | 🔊 button |
| settings | <kbd>,</kbd> | ⚙ button |

## Settings

**Deck.** The alert (auto, or pinned), the uniform era (TNG: red command, gold ops, blue science; TOS: gold command, red ops, blue science), theme (system, dark, light), graphics, sound, and whether the crew's thoughts show in the log.

**Crew.** Each crew member's look is rolled from their name, so the same name always gets the same wisp, and you can dress them: body shape (eight), flame color, division, eyes, glasses, head piece, status light, neck, what they carry, how they stand, height and build. Looks are kept by name, so "Riker" looks the same next time.

**Runners and Apps.** Which runners the hub found on this computer and what each can do; which apps the console's toolbar offers; the scripted crew's speed.

## Runners and the API

The deck is built against a small common API (`src/shared/orch.ts`): start, send, stop, pause/resume, answer, dismiss, log, and a stream of agent states and lines. Each agent carries its status, task, tool in hand, progress, usage, the open ask, its subagents and a link into the runner's own view. [docs/plugins.md](docs/plugins.md) has the API, a survey of ~30 agent runners and orchestrators that it was cut to fit (what they have in common, ranked), and how each shipped plugin maps its runner:

| runner | how | asks | subagents | usage |
|---|---|---|---|---|
| scripted crew | in the page or on the server | yes | yes | yes (made up) |
| Claude Code | `claude -p` stream-json in and out; `/compact` on its input stream for Compact | yes, over the stream | yes, by `parent_tool_use_id` | tokens and dollars |
| Codex | `codex exec --json`, follow-ups resume the thread | no (sandboxed) | no | tokens |
| Gemini CLI, Goose, Copilot CLI, OpenCode | the Agent Client Protocol over stdio | yes | no | when offered |
| herdr | its socket API: agents already in its panes, and new ones in a split | no (status only) | no | no |
| Model (API or local) | the deck's own agent loop on the AI SDK, on any model: a local one (Ollama, LM Studio, llama.cpp, anything OpenAI-compatible), the Claude API or the OpenAI API; the model reads, lists and searches the folder, and asks before edits and commands. The same switch as the manunamz kit (`MODEL_ENGINE`, `MODEL_NAME`, `MODEL_BASE_URL`), and the kit's own model object when the kit is installed | yes | no | tokens |

Writing a plugin is one file in `src/server/plugins/`: `info()` says what it can do, `start(spec, bus)` runs the agent and reports through the bus (`state`, `log`, `spawn`, `end`, `onAnswer`). Engaging picks a model, and the model picks the runner: the engage form's one picker lists every model under the runner it runs on (the scripted crew is an entry of its own); herdr isn't in it, since agents come to the deck from its panes rather than the other way.

## The crew's bodies

The wisps are the author's own characters, from the [wisp](https://github.com/manunamz/wisp) project, and they are not in this repository: `vendor/wisp/` is ignored, the author drops the built file in locally, and the demo build fetches it from a private address in `WISP_URL`. Clone the deck and your crew are its ghosts instead: beans in the style of Watercooler's coworkers, a capsule in their colour floating on a scalloped hem, with big eyes, brows, a mouth that moves as they talk, rosy cheeks, stubby arms and a status light on an antenna. They wear the same uniform, badge and pips, sit in the same chairs, and answer to the same face in the code (`src/client/features/crew/wisp/body.ts`), so nothing else on the deck knows which crew it has. The look options follow the body: the wisps' nine shapes, or the ghosts' three. With the wisps on hand, Settings → Crew → Crew shows the ghosts instead, to see what a clone sees.

## Apps

Setting an agent up and pointing at other apps are two different things, so they're two different plugin kinds. A runner starts an agent; an app is somewhere the agent's session can be handed to, from the toolbar on their console. The server performs the action, so it actually opens, and says what it did in a toast.

Every app belongs to a group, and the toolbar and Settings keep the groups together.

| group | app | what the toolbar offers | needs |
|---|---|---|---|
| GUI orchestrators | Conductor | a workspace on their repository with their orders as the prompt | Conductor, with the repository already added to it |
| GUI orchestrators | herdr | "Hand to herdr": a pane split in their folder with the session resumed there, herdr watching it (the deck stops its own process first); "Show in herdr" for an agent that came from a pane | herdr running (`~/.config/herdr/herdr.sock`, or `HERDR_SOCK`) |
| GUI orchestrators | GitButler | "Open in GitButler": their folder in the GitButler GUI (`but gui`); and, with Settings → Apps → GitButler on, each new crew member engaged in a git repository gets a GitButler worktree on a branch of their own (`but worktree new`), which becomes their folder | `but` on PATH, or `BUT_BIN` |
| Terminal orchestrators | Claude Squad, CCManager | the TUI in a window of your terminal on their repository (Claude Squad gets `claude --resume …` as its program) | `cs` and tmux; `ccmanager` |
| Terminal orchestrators | Xum (was Mux) | their orders run by Xum in a window of your terminal on their folder | `xum` |
| Agent apps | Claude Desktop | their Claude Code session carried over whole (`claude --desktop --resume`; the deck lets go of it first), or their folder as a new one | Claude Desktop, Claude Code 2.1.285+ and a Claude subscription |
| Agent apps | Codex app | their Codex thread opened in the Codex (ChatGPT) desktop app, or their folder as a new one | the app |
| Terminal & editor | Terminal | the runner's own way back in (`claude --resume …`, `codex resume …`) in a new window of your terminal, or a shell in their folder. Your terminal is the one the deck was started from (iTerm2, Ghostty, kitty, WezTerm, Alacritty, Warp, Hyper, a tmux window or a Zellij pane), `DECK_TERMINAL` to pick another, else the system terminal | a terminal |
| Terminal & editor | Editor | their folder in a new window of your editor: `$VISUAL` or `$EDITOR` (VS Code, Cursor, Devin Desktop, Zed, Sublime Text, the JetBrains IDEs, Xcode, Emacs, or a terminal editor in your terminal), `DECK_EDITOR` to pick another, else the first one found. With VS Code and the Claude Code extension, their Claude Code session resumed in it | an editor |
| Files | Folder | reveal the folder they work in | a file manager |

Every app shows in Settings → Runners and Apps as ready or not found, and any can be kept off the toolbar there. Not here, because they take nothing from outside: Emdash, Nimbalyst (was Crystal), Paradev (was Superset: its CLI wants a workspace of its own first) and Vibe Kanban (an MCP server, for agents rather than for a hand-off).

Writing an app is one file in `src/server/apps/`: `info()`, `actions(agent)` (the buttons, given the agent's state), `act(agent, action, deck)` (does it; `deck.stop` and `deck.note` for what it has to do on the deck's side). Settings → Runners and Apps unticks any app off the toolbar.

## Tests

- `yarn typecheck`: TypeScript, strict, over the page, the server, and the scripts and tests.
- `yarn test`: the hub with the scripted crew (engage, ask and answer, subagents, pause, stop, send, apps), the deck's layout (every seat inside the room, nobody on top of anyone), seating, roles, @mentions, requests laid out, the markdown renderer, the `.env` reader, the apps' offers, the herdr socket against a stand-in, the registries, and the code's shape (every feature installed once, nothing imports `main.ts`, the shared code free of three.js, the DOM and node, every plugin loaded, no file over 600 lines).
- `yarn e2e`: the deck end to end in a headless browser, on a vite of its own: engage through the form, a question answered from the requests panel, the orders bar, the log window, @mentions and /compact, a move, the apps and settings, dismissal. Needs the browser once: `npx playwright install chromium`.
- `yarn demo:record`: re-cuts `media/demo.mp4` and `media/demo.webp` from the real deck with the scripted crew, on a vite of its own, with the browser on the GPU. Check `tmp/record/sheet.png` after.
- `yarn check` (with `yarn dev` running): a headless browser engages two crew members, screenshots the title, the deck, the holo and a phone, and prints any console errors (`tmp/check/`).

## Layout

TypeScript throughout, laid out like [Watercooler](https://github.com/manunamz/watercooler) and [Agent Office](https://github.com/AgentSystemLabs/agent-office): each feature is a folder that plugs into a few registries, and `main.ts` is the list that installs them. [docs/code-layout.md](docs/code-layout.md) has the details. The wisp is one built file, `vendor/wisp/wisp.js`, from the wisp project; `src/client/features/crew/wisp/` wraps it in types and adds the uniform.

## Credits & license

MIT ([LICENSE](LICENSE)), except `vendor/wisp/`: the Wisp character and `wisp.js` are © manunamz, all rights reserved, and are not covered by this project's license. See [vendor/wisp/LICENSE](vendor/wisp/LICENSE). Forks must remove that folder and give the crew a body of their own. The room is after the Cybersyn Ops Room (Gui Bonsiepe, 1972; the chairs, the flow diagram and the lamp board), the uniforms after Star Trek's divisions. The code layout follows Agent Office (MIT). [three.js](https://threejs.org) (MIT) draws everything; `wisp.js` bundles [Delaunator](https://github.com/mapbox/delaunator) (ISC). Type: [Inter](https://rsms.me/inter/) and [JetBrains Mono](https://www.jetbrains.com/lp/mono/), both under the SIL Open Font License, from Google Fonts. All art is procedural and all sound synthesized; there are no assets.
