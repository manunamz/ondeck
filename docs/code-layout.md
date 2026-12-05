# Code layout

Back to the [README](../README.md).

The layout is [Watercooler](https://github.com/manunamz/watercooler)'s, which is [Agent Office](https://github.com/AgentSystemLabs/agent-office)'s: a feature is a folder of its own that plugs into a few registries, and `main.ts` is the list that installs them. There are three parts: `src/client` (the page, built by Vite, with three.js), `src/server` (Node: the hub's API and the runner plugins) and `src/shared` (the API's types, the hub and the scripted crew, with no DOM, no three.js and no node).

## Client

`src/client/main.ts` makes the context, installs the deck's own parts, then each feature's `install…(ctx, parts)` in turn. The order is the order everything registers in. Every part gets `ctx` (`core/context.ts`): the scene, camera and renderer, the sound, the settings, the hub (`orch`), the mode, the clock, the view, the room, and the registries (`core/registry.ts`: `ticks` by frame phase, `keys`, `interactions` for what you can click, `changes` from Settings, `events` for what happens on deck). When a part needs another, it takes a `Pick` of `Parts` (`core/parts.ts`) and only reads it when something happens.

- **`core/`**: the context, the registries, the frame loop, the renderer (`scene.ts`), the view (`view.ts`: your chair, walking with W/A/S/D or the thumbstick, the orbit on the title screen), the room (`rooms.ts`: the deck and its condition).
- **`input/`**: the keyboard and the pointer.
- **`world/deck/`**: the scenery: the layout (`layout.ts`: the walls, the core and every seat, numbers only, so it's tested on its own), the room (`room.ts`: the bridge layout, `seatAt` for where each chair stands, the walls and screens, the core), the fixtures (`fixtures.ts`: the fan (dark, over its fin stack, with a gaming rig's RGB ring that the condition takes over), the skirting components, the step and rail, the screen mounts, the door, the memory stacks, the motes over the core, the shared materials), the tulip-on-a-chip chairs (`chairs.ts`), the current running along the floor's traces, through the walls' silicon and down the lanes to the chairs (`circuit.ts`: one shader material, driven for all of them by `tickCircuits`), the canvas art (`textures.ts`: the board's routes drawn once for the floor and once as the glow map, the silicon, the wood panelling). `world/toon.ts` and `world/util.ts` are shared helpers.
- **`features/`**, each with its `install…` in `index.ts`:
  - `bridge`: the deck's copy of the hub (agents, logs, backends, apps) and the commands; the auto alert.
  - `crew`: a wisp in uniform per top-level agent, in a chair; tags and bubbles (`bubbles.ts`); looks from the name's seed (`look.ts`); who sits where (`seating.ts`) and roles read off subagents (`roles.ts`), both pure and tested. `crew/wisp/` is the crew body's face (`body.ts`), the wrapper that loads the author's wisps from `vendor/wisp/` when they're there (`import.meta.glob`, never a static import, so the repo builds without them) and otherwise makes the deck's own ghosts (`crew/bean/`, ours), and the uniform, badge and pips (`uniform.ts`).ts`) and the uniform (`uniform.ts`, dressed on through the wisp's `onBuild`). The wisp itself is `vendor/wisp/wisp.js`, a single built file from the wisp project with its own types (`wisp.d.ts`) and license (all rights reserved, not this project's MIT). To update it, run `yarn build` in the wisp project (`~/projects/wikibonsai/brand/wisp/`) and copy `dist/wisp.js`, `dist/wisp.d.ts` and `dist/wisp-LICENSE.txt` (as `LICENSE`) into `vendor/wisp/`.
  - `holo`: the selected agent's subagents as a miniature deck over the core, recursively.
  - `crew/console.ts`: the console in front of each chair, and the banks of wall terminals (`buildWallBank`) (a PCB desk on a heat-sink pedestal, SMD parts, a ribbon cable, the LCARS screen in a chip package drawn from the agent's state, a status lamp); `console/folders.ts`: the folder browser behind the engage form's Browse button (server side: `src/server/folders.ts`).
  - `screens`: draws the wall screens (`draw.ts`) from what the bridge knows.
  - `hud`: the top strip, the command line (`recipients.ts` parses the @names and the slash orders), toasts.
  - `console`: the glass panel for one agent (with the apps toolbar), the roster, the all-hands log (`panel.ts`), and the engage (one model picker, grouped by runner) and confirm dialogs (`dialogs.ts`); `markdown.ts` renders reports (markdown-it with the GitHub plugins and KaTeX, loaded only when a report window opens).
  - `strip`: the crew strip above the requests panel, a wisp per crew member with their status; clicks open their log, shift-clicks pick who the command line talks to.
  - `asks`: the requests panel above the command line, a card per open question with the tool's input laid out (`blocks.ts`, pure) and the answers.
  - `pet`: Bit, drifting about the deck, with its yes and its no.
  - `settings`, `title`.
- **`sound/audio.ts`**: synthesized hum, music and blips.
- `net.ts` reaches the server's hub (or makes one in the page); `demo.ts` is what the hosted demo does differently; `settings.ts` loads and saves.

## Shared

`orch.ts` is the common API (types only; see [plugins.md](plugins.md)). `hub.ts` is the hub: every agent, every plugin, the event stream, the `Bus` plugins report through. `mock.ts` is the scripted crew. `types.ts` is the saved settings and a wisp's look.

## Server

`api.ts` serves the hub over `/api/*` (requests and a server-sent event stream), shared by vite's dev server and `server.ts` (`yarn start`, localhost only); `env.ts` reads `.env` into the process first. `plugins/` has one file per runner, `index.ts` loads them, `proc.ts` runs commands line by line. `apps/` has one file per app a session can be handed to (terminal, folder, herdr, GitButler), with its own `index.ts`; `herdr-sock.ts` is the socket link the herdr runner and app share.

## Tests

`tests/` are node's own test runner over the hub, the pure pieces (layout, seating, roles, recipients, request blocks, markdown, the `.env` reader), the apps, the herdr socket against a stand-in server, and the code's shape. `scripts/e2e.ts` is the deck end to end in a headless browser on a vite of its own (`yarn e2e`). `.github/workflows/ci.yml` runs typecheck, tests, the build and the e2e on every push.

## The size guard

`tests/size.test.ts` holds every `.ts` and `.css` file under `src/` to 600 lines. Split along the seams rather than raise it.
