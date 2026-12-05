/**
 * Records media/demo.mp4 and media/demo.webp from the real deck with the scripted crew (no model,
 * no cost): a vite of its own on a spare port, the headless browser on the GPU, frames captured
 * with the DevTools screencast, a cursor, click ripples and captions drawn in the page, and ffmpeg +
 * img2webp for the cut. `yarn demo:record`; KEEP=1 keeps the frames in tmp/record for checking.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';

const PORT = Number(process.env.RECORD_PORT || 5497), url = `http://localhost:${PORT}`;
const OUT = 'tmp/record', MEDIA = 'media';
rmSync(OUT, { recursive: true, force: true }); mkdirSync(`${OUT}/webp`, { recursive: true }); mkdirSync(MEDIA, { recursive: true });

// Cursor, click ripple, captions and the end card, drawn in the page since headless capture has none.
const overlay = `
  const css = \`
    #demo-cursor { position: fixed; z-index: 99999; left: 0; top: 0; width: 22px; height: 22px; pointer-events: none; transform: translate(-3px, -2px); transition: opacity .2s; }
    .demo-ripple { position: fixed; z-index: 99998; width: 36px; height: 36px; margin: -18px 0 0 -18px; border-radius: 50%; border: 2px solid #5cff8a; pointer-events: none; animation: demo-ripple .5s ease-out forwards; }
    @keyframes demo-ripple { from { transform: scale(.3); opacity: 1; } to { transform: scale(1.4); opacity: 0; } }
    #demo-caption { position: fixed; z-index: 99997; left: 16px; top: 78px; padding: 14px 18px 15px; border-radius: 14px; pointer-events: none; max-width: 440px;
      background: rgb(8 18 14 / .88); border: 1px solid rgb(92 255 138 / .35); box-shadow: 0 10px 40px rgb(0 0 0 / .45); backdrop-filter: blur(10px); opacity: 0; transform: translateY(8px); transition: opacity .25s, transform .25s; }
    #demo-caption.on { opacity: 1; transform: none; }
    #demo-caption b { display: block; font: 700 26px/1.15 ui-sans-serif, -apple-system, Inter, system-ui, sans-serif; color: #5cff8a; letter-spacing: -.01em; }
    #demo-caption span { display: block; margin-top: 6px; font: 15px/1.4 ui-sans-serif, -apple-system, Inter, system-ui, sans-serif; color: #eaf6ee; }
    #demo-end { position: fixed; inset: 0; z-index: 99996; display: grid; place-items: center; background: radial-gradient(ellipse at 50% 45%, #0f3a26, #06120b 70%); opacity: 0; transition: opacity .5s; pointer-events: none; }
    #demo-end.on { opacity: 1; }
    #demo-end.now { transition: none; }
    #demo-end div { text-align: center; }
    #demo-end img { width: 150px; height: 150px; filter: drop-shadow(0 12px 40px rgb(92 255 138 / .25)); }
    #demo-end h1 { margin: 20px 0 8px; font: 800 60px/1 ui-sans-serif, -apple-system, Inter, system-ui, sans-serif; color: #eaf6ee; letter-spacing: -.03em; }
    #demo-end p { margin: 0 auto; max-width: 620px; font: 20px/1.4 ui-sans-serif, -apple-system, Inter, system-ui, sans-serif; color: #b9e6c8; }
    #demo-end small { display: block; margin-top: 18px; font: 16px ui-monospace, Menlo, monospace; color: #5cff8a; }\`;
  addEventListener('DOMContentLoaded', () => {
    const style = Object.assign(document.createElement('style'), { textContent: css });
    const cursor = Object.assign(document.createElement('div'), { id: 'demo-cursor' });
    cursor.innerHTML = '<svg viewBox="0 0 22 22" width="22" height="22"><path d="M3 2l14 9-6 1.5L8 19z" fill="#fff" stroke="#0b1410" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    const caption = Object.assign(document.createElement('div'), { id: 'demo-caption' });
    const end = Object.assign(document.createElement('div'), { id: 'demo-end' });
    end.innerHTML = '<div><img src="/logo.svg" alt=""><h1>On Deck</h1><p>A bridge for your ghosts in the machine. Each AI agent takes form as a wisp in uniform and is seated at a deck in your GPU.</p></div>';
    document.body.append(style, cursor, caption, end);
    cursor.style.left = '640px'; cursor.style.top = '420px';
    addEventListener('mousemove', (e) => { cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px'; }, true);
    addEventListener('mousedown', (e) => { const r = Object.assign(document.createElement('div'), { className: 'demo-ripple' }); r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.append(r); setTimeout(() => r.remove(), 600); }, true);
    window.__demo = {
      caption(big, sub) { caption.innerHTML = '<b>' + big + '</b><span>' + sub + '</span>'; caption.classList.add('on'); },
      hide() { caption.classList.remove('on'); },
      end() { end.classList.add('on'); cursor.style.opacity = 0; caption.classList.remove('on'); },
      // the cold open: the card at once, then it lifts
      open(ms) { end.classList.add('now', 'on'); setTimeout(() => { end.classList.remove('now'); end.classList.remove('on'); }, ms); },
      // a walk: the stick held forward for ms
      // a walk up to the core: the stick held forward (a touch to the right, to pass the helm chair at a distance) until the feet reach z, eyes on the holo the whole way
      walk(z, at) { const v = window.__ondeck.parts.view, t0 = performance.now(); return new Promise((done) => { const step = () => { v.stick.x = 0.22; v.stick.y = -1; v.lookAtPoint(at, 0.08); v.focus = null; if (v.feet.z > z && performance.now() - t0 < 4000) requestAnimationFrame(step); else { v.stick.x = 0; v.stick.y = 0; v.lastInput = window.__ondeck.ctx.time(); done(v.feet.z); } }; step(); }); },
      // where the holo's crew are, in the world (their middle), to aim at
      minisAt() { const pts = []; window.__ondeck.parts.stage.scene.traverse((o) => { if (o.userData.mini) pts.push(o.getWorldPosition(new o.position.constructor())); }); if (!pts.length) return null; const m = pts.reduce((a, p) => a.add(p), new pts[0].constructor()).multiplyScalar(1 / pts.length); return { x: m.x, y: m.y, z: m.z, n: pts.length }; },
      // where a holo mini is on screen (css px), for the mouse
      mini(i) { const cam = window.__ondeck.ctx.camera, found = []; window.__ondeck.parts.stage.scene.traverse((o) => { if (o.userData.mini && !found.includes(o.userData.mini)) found.push(o.userData.mini); }); const id = found[i]; if (!id) return null; let obj = null; window.__ondeck.parts.stage.scene.traverse((o) => { if (!obj && o.userData.mini === id) obj = o; }); const p = obj.getWorldPosition(new obj.position.constructor()); p.y += 0.06; p.project(cam); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight, id }; },
      // the camera: a smooth turn to a yaw/pitch over ms, or a look at a point
      pan(yaw, pitch, ms) { const v = window.__ondeck.parts.view, y0 = v.yawT, p0 = v.pitchT, t0 = performance.now(); const step = () => { const k = Math.min(1, (performance.now() - t0) / ms), e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2; v.yawT = y0 + (yaw - y0) * e; v.pitchT = p0 + (pitch - p0) * e; v.lastInput = window.__ondeck.ctx.time(); if (k < 1) requestAnimationFrame(step); }; step(); },
      look(p, strength) { const v = window.__ondeck.parts.view; v.lookAtPoint(p, strength == null ? 1 : strength); v.lastInput = window.__ondeck.ctx.time(); },
      // off camera: every question answered as it comes, so the requests panel stays a panel and not a wall
      autoAnswer(on, except) { clearInterval(window.__demoAnswer); if (on) window.__demoAnswer = setInterval(() => { const b = window.__ondeck.parts.bridge; for (const a of b.agents()) if (a.ask && !(except || []).includes(a.name)) b.answer(a.id, a.ask.id, 'Allow'); }, 700); },
    };
  });`;

// a throwaway git repository for the crew's folder, so the console's app toolbar has something to open
const DEMO_REPO = '/tmp/deck-demo';
if (!existsSync(`${DEMO_REPO}/.git`)) { mkdirSync(DEMO_REPO, { recursive: true }); writeFileSync(`${DEMO_REPO}/README.md`, '# deck demo\n'); execFileSync('git', ['-C', DEMO_REPO, 'init', '-q']); execFileSync('git', ['-C', DEMO_REPO, '-c', 'user.name=deck', '-c', 'user.email=deck@example.com', 'add', '-A']); execFileSync('git', ['-C', DEMO_REPO, '-c', 'user.name=deck', '-c', 'user.email=deck@example.com', 'commit', '-qm', 'deck demo']); }

const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', env: { ...process.env, MOCK_SPEED: process.env.MOCK_SPEED || '2', MOCK_SEED: process.env.MOCK_SEED || '3', HERDR_SOCK: '/nonexistent/herdr.sock' } });
for (let i = 0; i < 60; i++) { try { if ((await fetch(`${url}/api/backends`)).ok) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); }
// a deck left over from an earlier take (a crash skips the cleanup) would film its crew on top of ours
if (((await (await fetch(`${url}/api/agents`)).json()) as unknown[]).length) { console.log(`a deck with crew is already on port ${PORT}: stop it first (lsof -nP -iTCP:${PORT})`); vite.kill(); process.exit(1); }

const browser = await chromium.launch({ args: ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=metal', '--use-gl=angle'] });
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, colorScheme: 'dark' });
await context.addInitScript(overlay);
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
// frames go straight to disk as they come (a take is a few thousand of them; in memory they'd exhaust node)
const frames: { file: string; t: number }[] = [];
cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => { const file = `f${String(frames.length).padStart(5, '0')}.jpg`; frames.push({ file, t: metadata.timestamp! }); writeFileSync(`${OUT}/${file}`, Buffer.from(data, 'base64')); await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); });

const ev = (js: string) => page.evaluate(js);
const pause = (ms: number) => page.waitForTimeout(ms);
const caption = (big: string, sub: string) => ev(`__demo.caption(${JSON.stringify(big)}, ${JSON.stringify(sub)})`);
const waitFor = async (js: string, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await ev(js)) return true; await pause(250); } return false; };
// the console re-renders its panel, so an element can go stale between the query and the box: ask again
const moveTo = async (sel: string, steps = 24) => { let b = null; for (let i = 0; i < 4 && !b; i++) { b = await page.locator(sel).first().boundingBox().catch(() => null); if (!b) await pause(200); } if (!b) { console.log(`  (nothing at ${sel})`); return null; } await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps }); return b; };
// the cursor travels there, then the click goes through playwright, which waits for the element to hold still (the strip and the console re-render as the crew changes)
const click = async (sel: string) => { if (!(await moveTo(sel))) return; await pause(150); await page.locator(sel).first().click({ timeout: 4000 }).catch((e) => console.log(`  (could not click ${sel}: ${(e as Error).message.split('\n')[0]})`)); };
const seatOf = (name: string) => `(() => { const m = __ondeck.parts.crew.members().find((x) => x.agent.name === ${JSON.stringify(name)}); return m ? { x: m.chair.position.x, y: 1.1, z: m.chair.position.z } : null; })()`;
const shots: [string, number][] = []; let t0 = 0;
const shot = (name: string) => { if (shots.length) shots[shots.length - 1][1] = (Date.now() - t0) / 1000; shots.push([name, 0]); t0 = Date.now(); console.log(`▶ ${name}`); };
let engaged = false;

try {
  await page.goto(`${url}/?title`, { waitUntil: 'networkidle' });
  await pause(800);
  // before the camera rolls: one crew member at the helm, so the first look at the deck has a wisp in a chair
  // (each wisp takes the page a second to build, which would freeze a take; the others arrive behind the log window)
  await ev(`fetch('/api/agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Grace', task: 'Trace the slow query in the reports page', backend: 'mock', cwd: '${DEMO_REPO}', authorization: 'all' }) })`);
  await waitFor(`__ondeck.parts.crew.members().some((m) => m.agent.name === 'Grace')`, 8000);
  await ev(`__demo.autoAnswer(true, ['Ada'])`);
  await page.mouse.move(640, 600);
  await ev(`__demo.look(${seatOf('Grace')} || {x:-1.3,y:1,z:-0.9}, 1)`);
  await pause(2500);

  shot('open');
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1920, maxHeight: 1080, everyNthFrame: 1 });
  const tStart = Date.now();
  await ev('__demo.open(1700)');
  await pause(2400);
  await click('[data-start]');
  await pause(700);
  if (await page.$('.engage')) { await page.keyboard.press('Escape'); await pause(300); }   // the deck offers the form; not yet

  shot('the deck');
  await caption('A bridge for your ghosts in the machine', 'Your GPU as the ops room: silicon walls, copper lanes in the floor, a glowing die, the window out front.');
  await pause(2200);
  await ev('__demo.pan(0.9, -0.02, 1800)'); await pause(1900);
  await ev('__demo.pan(-0.9, -0.02, 2400)'); await pause(2500);
  await ev('__demo.pan(0, -0.06, 900)'); await pause(900);
  await ev('__demo.hide()');

  shot('engage');
  await caption('Engage an agent', 'Claude Code, Codex, Gemini CLI, any ACP agent, or the scripted crew. A wisp in uniform takes a seat.');
  await page.keyboard.press('e'); await page.waitForSelector('.engage textarea', { timeout: 5000 });
  await page.fill('.engage input[name=name]', 'Ada');   // before the form's own suggestion is seen
  await pause(350);
  await click('.engage textarea'); await page.keyboard.type('Audit the settings panel and tighten the input validation', { delay: 12 });
  await pause(150); await page.selectOption('.engage select[name=pick]', 'mock|'); await page.selectOption('.engage select[name=role]', 'orchestrator'); await pause(350);
  await page.fill('.engage input[name=name]', 'Ada');   // again, in case a re-render took it back
  await click('.engage .primary');
  engaged = await waitFor(`__ondeck.parts.crew.members().some((m) => m.agent.name === 'Ada')`, 10000);
  if (!engaged) { console.log('Ada was not engaged; the deck has', await ev('JSON.stringify(__ondeck.parts.bridge.agents().map((a) => a.name))')); }
  await pause(300); await ev(`__demo.look(${seatOf('Ada')} || {x:0,y:1,z:-2}, 1)`); await pause(1700);
  await ev('__demo.hide()');
  await page.keyboard.press('Escape'); await pause(200);   // their console opened

  shot('a question');
  await caption('They ask before anything risky', 'The requests panel shows the tool and its input. Make it so, Always, or Deny.');
  await ev('__demo.pan(0, -0.1, 800)');
  await waitFor(`__ondeck.parts.bridge.agents().some((a) => a.name === 'Ada' && a.ask)`, 20000); await pause(1200);
  const card = page.locator('.asks .ask-card').filter({ hasText: 'Ada' }).first().locator('.acts .primary');
  const cb = await card.boundingBox().catch(() => null);
  if (cb) { await page.mouse.move(cb.x + cb.width / 2, cb.y + cb.height / 2, { steps: 24 }); await pause(150); await card.click({ timeout: 4000 }).catch(() => console.log('  (could not click the card)')); } else console.log('  (no card for Ada)');
  await pause(1100); await ev('__demo.hide()'); await ev('__demo.autoAnswer(true)');

  shot('subagents');
  await caption('Subagents fan out', 'Walk up to the holo over the core: the selected agent’s crew in miniature. Hover for who’s who, click for their log.');
  await click('.strip .wisp[title^="Ada:"]');   // the holo shows their crew
  await pause(300); await ev('__ondeck.parts.view.focus = null');
  await ev(`(() => { const o = __ondeck, r = o.parts.bridge.agents().find((a) => a.name === 'Ada'); if (r && o.parts.holo.shown() !== r.id) o.parts.console.select(r.id); })()`);
  await waitFor('!!__demo.minisAt()', 15000);   // their subagents are out
  console.log('  holo shows', await ev(`(() => { const o = __ondeck, r = o.parts.bridge.agents().find((a) => a.name === 'Ada'); return JSON.stringify({ shown: o.parts.holo.shown() === r?.id, kids: r ? o.parts.bridge.children(r.id).length : -1, status: r?.status }); })()`));
  const at = (await ev('__demo.minisAt()')) as { x: number; y: number; z: number; n: number } | null;
  console.log('  walked to z', await ev(`__demo.walk(-0.9, ${JSON.stringify(at || { x: 0, y: 1.5, z: -3.4 })})`));
  const at2 = (await ev('__demo.minisAt()')) as { x: number; y: number; z: number } | null;
  await ev(`__demo.look(${JSON.stringify(at2 || at || { x: 0, y: 1.5, z: -3.4 })}, 1)`); await pause(700);
  const mini = await ev('__demo.mini(0)') as { x: number; y: number } | null;
  if (mini) { await page.mouse.move(mini.x, mini.y, { steps: 30 }); await pause(1100); const again = await ev('__demo.mini(0)') as { x: number; y: number } | null; if (again) { await page.mouse.move(again.x, again.y, { steps: 6 }); await pause(150); await page.mouse.down(); await pause(80); await page.mouse.up(); } await ev('__ondeck.parts.view.focus = null'); await pause(400); console.log('  clicked at', ((Date.now() - tStart) / 1000).toFixed(1), 's; console shows', await page.$eval('aside.console header.who h2', (e) => e.textContent).catch(() => '?')); await pause(1400); }
  else console.log('warning: no holo mini to hover');
  await ev(`void fetch('/api/agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Linus', task: 'Mind the build and the tests', backend: 'mock', authorization: 'all' }) })`);   // not awaited: he arrives while the camera moves on
  await ev('__demo.hide()');

  shot('orders');
  await page.keyboard.press('Escape'); await ev('__ondeck.parts.view.home()'); await pause(250);   // back in the chair: a cut
  await caption('Orders from the command line', '@name or @all, and /compact, /pause, /stop, /dismiss. They turn to you when they answer.');
  await waitFor(`__ondeck.parts.crew.members().some((m) => m.agent.name === 'Linus')`, 6000);
  await click('input[name=cmd]'); await page.keyboard.type('@Linus status report', { delay: 30 }); await pause(200); await page.keyboard.press('Enter');
  await ev(`__demo.look(${seatOf('Linus')} || {x:0,y:1,z:-2}, 1)`); await pause(3000);
  await ev('__demo.hide()');

  shot('apps');
  await caption('Continue in your favorite agent orchestration app', 'From the console, hand any session on to the app you already work in, or open its folder. Apps are plugins; add your own.');
  await click('.strip .wisp[title^="Grace:"]'); await pause(400);   // engaged with a folder
  const apps = await waitFor(`document.querySelectorAll('aside.console nav.apps button').length > 0`, 6000); console.log('  apps toolbar:', await page.$$eval('aside.console nav.apps button', (bs) => bs.map((b) => b.textContent!.trim()).join(' | ')));
  if (apps) { await moveTo('aside.console nav.apps button:first-child', 16); await pause(700); await moveTo('aside.console nav.apps button:last-child', 20); await pause(900); } else await pause(2500);
  await ev('__demo.hide()');

  shot('console');
  await caption('Every log a click away', 'The orders bar: Log, Move, Compact, Dismiss, Stop, Pause. The log and reports render as markdown.');
  await pause(500);
  await click('aside.console .orders [data-act=log]'); await pause(800);
  // behind the log window, where a frozen frame is a still frame anyway: three more crew, for the banks
  for (const [name, task] of [['Barbara', 'Profile the render loop'], ['Margaret', 'Write the settings migration'], ['Ken', 'Fix the flaky timing test']]) { await ev(`fetch('/api/agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '${name}', task: '${task}', backend: 'mock', authorization: 'all' }) })`); await waitFor(`__ondeck.parts.crew.members().some((m) => m.agent.name === '${name}')`, 8000); }
  await pause(1200);
  await page.keyboard.press('Escape'); await pause(300); await page.keyboard.press('Escape'); await pause(300);
  await ev('__demo.hide()');

  shot('the banks');
  await caption('Wall banks for the rest of the crew', 'Long terminals, three to a bank, with fans that spin by status.');
  console.log('  seats now:', await ev(`JSON.stringify(__ondeck.parts.crew.members().map((m) => [m.agent.name, m.seat]))`));
  await ev(`__demo.look(${seatOf('Margaret')} || {x:5,y:1.2,z:-4}, 1)`); await pause(3600);
  await ev('__demo.hide()');

  shot('end');
  await ev('__demo.end()'); await pause(3000);
  shots[shots.length - 1][1] = (Date.now() - t0) / 1000;
  await cdp.send('Page.stopScreencast');
} finally {
  // dismiss the crew, drop the deck
  await ev(`(async () => { for (const a of __ondeck.parts.bridge.agents()) if (!a.parentId) await fetch('/api/agents/' + a.id + '/dismiss', { method: 'POST' }); })()`).catch(() => {});
  await browser.close(); vite.kill();
}

if (!engaged) console.log('warning: the engage form never seated anyone');
console.log(`${frames.length} frames over ${shots.reduce((n, s) => n + s[1], 0).toFixed(1)} s; shots:`, shots.map(([n, s]) => `${n} ${s.toFixed(1)}s`).join(', '));
// the cut: each frame for as long as the screen showed it, then 30 fps h264 and an 8 fps webp loop
const list: string[] = [];
frames.forEach((f, i) => { const d = i + 1 < frames.length ? Math.max(0.005, frames[i + 1].t - f.t) : 1 / 30; list.push(`file '${f.file}'`, `duration ${d.toFixed(4)}`); });
list.push(`file '${frames[frames.length - 1].file}'`);
writeFileSync(`${OUT}/list.txt`, list.join('\n'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', `${OUT}/list.txt`, '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '25', '-preset', 'medium', '-movflags', '+faststart', `${MEDIA}/demo.mp4`]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${MEDIA}/demo.mp4`, '-vf', 'fps=8,scale=640:-2:flags=lanczos', `${OUT}/webp/%05d.png`]);
const pngs = readdirSync(`${OUT}/webp`).filter((f) => f.endsWith('.png')).sort().map((f) => `${OUT}/webp/${f}`);
execFileSync('img2webp', ['-loop', '0', '-lossy', '-q', '50', '-m', '2', '-d', '125', ...pngs, '-o', `${MEDIA}/demo.webp`]);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', `${MEDIA}/demo.mp4`, '-vf', 'fps=1/3,scale=384:-1,tile=5x4', '-frames:v', '1', `${OUT}/sheet.png`]);
if (!process.env.KEEP) for (const f of readdirSync(OUT)) if (f.endsWith('.jpg')) rmSync(`${OUT}/${f}`);
console.log('wrote', `${MEDIA}/demo.mp4`, `${MEDIA}/demo.webp`, `and ${OUT}/sheet.png`);
process.exit(0);
