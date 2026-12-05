/**
 * The title screen over the orbiting deck: what this is, then Engage. Engaging starts the sound,
 * hands you the controls and tells everyone (`start` on ctx.events). Once you've engaged, later
 * visits can skip it (Settings → Deck, or open the page with ?title).
 */
import { DEMO, repoLink } from '../../demo';
import type { Ctx } from '../../core/context';
import type { Parts } from '../../core/parts';

export function installTitle(ctx: Ctx, parts: Pick<Parts, 'settings' | 'bridge'>) {
  const s = ctx.settings;
  const title = document.querySelector<HTMLElement>('#title')!;
  title.innerHTML = `
    <div class="title-card glass">
      <div class="logo"><img class="mark" src="${import.meta.env.BASE_URL}logo.svg" alt=""><h1>On Deck</h1></div>
      <p class="tag">A bridge for your ghosts in the machine. Each AI agent takes form as a wisp in uniform and is seated at a deck in your GPU. See what they're doing, answer when they ask, send them orders, and watch their subagents in the holo over the core.</p>
      <ul class="how">
        <li><b>Engage</b> gives someone orders: a task, a name, a division, and which runner they run on.</li>
        <li><b>Click a crew member</b> for their console; type below to talk to them. <kbd>Tab</kbd> cycles the crew.</li>
        <li><b>The screens</b> are the flow diagram, the status board, the manifest and the feed. Click one to open the denser view.</li>
      </ul>
      <button class="primary big" data-start>Engage</button>
      <div class="row"><button class="link" data-title-settings>Settings…</button></div>
      <p class="status">${DEMO ? 'Online demo: the crew runs on scripted lines.' : 'Looking for the local hub…'}</p>
      <p class="fine">${DEMO ? `<b class="demo-badge static">demo</b> This is the online demo, with the scripted crew only. The full deck, with real agents (Claude Code, Codex, Gemini CLI, any ACP agent, herdr) and the apps, is on ${repoLink()}.` : 'Runs in your browser. Agents run where you run them: Claude Code, Codex, Gemini CLI, any ACP agent, herdr, or the scripted crew.'}</p>
    </div>`;

  const status = (t: string, done?: boolean) => { const el = title.querySelector('.status'); if (el) { el.textContent = t; el.classList.toggle('done', !!done); } };
  ctx.events.on('snapshot', ({ backends }) => { const n = backends.filter((b) => b.available && b.id !== 'mock').length; status(parts.bridge.remote ? `Hub up: ${n} runner${n === 1 ? '' : 's'} found, plus the scripted crew.` : DEMO ? 'Online demo: the crew runs on scripted lines. The full deck is on GitHub.' : 'No local hub: scripted crew only (run yarn dev for runners).', true); });

  function start() {
    ctx.audio.unlock();
    ctx.audio.setAmbience(ctx.rooms.current!.ambience);
    ctx.audio.chirp();
    title.classList.add('gone');
    setTimeout(() => title.remove(), 900);
    ctx.play();
    document.body.classList.add('playing');
    ctx.events.emit('start');
  }

  title.addEventListener('click', (e) => {
    const t = (e.target as Element).closest('button');
    if (!t) return;
    if (t.hasAttribute('data-title-settings')) parts.settings.open();
    if (t.hasAttribute('data-start')) start();
  });

  if (s.autoEngage && !new URLSearchParams(location.search).has('title')) {
    title.hidden = true;
    setTimeout(start, 0);
    const wake = () => { ctx.audio.unlock(); ctx.audio.setAmbience(ctx.rooms.current!.ambience); };
    for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, wake, { once: true, capture: true });
  }

  return { status };
}
