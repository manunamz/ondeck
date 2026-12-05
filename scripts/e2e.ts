/**
 * The deck, end to end, in a headless browser: boots its own vite on a port of its own (so a deck you
 * have open is never touched), walks through what a captain does with the scripted crew, and
 * fails loudly on anything that doesn't hold. `yarn e2e` (needs the playwright browsers:
 * `npx playwright install chromium`).
 */
import { spawn } from 'node:child_process';
import { chromium, type Page } from 'playwright';

const PORT = Number(process.env.E2E_PORT || 5493);
const url = `http://localhost:${PORT}`;
let failed = 0;
const check = (name: string, ok: unknown, detail = '') => { if (ok) console.log(`ok   ${name}`); else { failed++; console.log(`FAIL ${name} ${detail}`); } };

// a vite of its own, with no herdr (a herdr on this computer would seat its agents on the test deck) and a brisk scripted crew
const vite = spawn('npx', ['vite', '--port', String(PORT), '--strictPort'], { stdio: 'ignore', env: { ...process.env, MOCK_SPEED: '4', HERDR_SOCK: '/nonexistent/herdr.sock' } });
const up = async () => { for (let i = 0; i < 60; i++) { try { if ((await fetch(`${url}/api/backends`)).ok) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 500)); } throw new Error('vite never answered'); };

const answerAll = (page: Page) => page.evaluate(() => { const o = (window as any).__ondeck; for (const a of o.parts.bridge.agents()) if (a.ask) o.parts.bridge.answer(a.id, a.ask.id, 'Allow'); });
const waitFor = async (page: Page, fn: () => unknown, ms = 60000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await page.evaluate(fn)) return true; await page.waitForTimeout(300); } return false; };

try {
  await up();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, colorScheme: 'dark' });
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('server responded with a status')) errors.push(m.text()); });
  // a refused request, with what the server said and what was sent
  page.on('response', (r) => { if (r.status() >= 400) r.text().then((t) => errors.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().replace(url, '')} ${r.request().postData()?.slice(0, 120) || ''} -> ${t.slice(0, 160)}`)).catch(() => {}); });
  await page.goto(`${url}/?title`, { waitUntil: 'load' });
  await page.waitForSelector('[data-start]', { timeout: 60000 }); await page.waitForTimeout(1200);
  check('title screen shows', !!(await page.$('[data-start]')));
  await page.click('[data-start]'); await page.waitForTimeout(1200);

  // engage through the form: one model picker, grouped by runner, no herdr in it
  if (!(await page.$('.engage textarea'))) await page.keyboard.press('e');
  await page.waitForSelector('.engage textarea', { timeout: 5000 });
  const groups = await page.$$eval('.engage select[name=pick] optgroup', (gs) => gs.map((g) => (g as HTMLOptGroupElement).label));
  check('engage form groups models by runner', groups[0] === 'Scripted crew' && groups.some((g) => g.startsWith('Claude Code')), groups.join(','));
  check('herdr is not a runner to pick', !groups.some((g) => g.startsWith('herdr')));
  check('engage form offers a role', (await page.$$('.engage select[name=role] option')).length === 3);
  await page.fill('.engage textarea', 'Audit the settings panel'); await page.selectOption('.engage select[name=pick]', 'mock|'); await page.selectOption('.engage select[name=role]', 'orchestrator'); await page.click('.engage .primary');
  check('the form engages someone', await waitFor(page, () => (window as any).__ondeck.parts.bridge.agents().some((a: any) => a.name === 'Riker'), 10000));
  const riker = await page.evaluate(() => (window as any).__ondeck.parts.bridge.agents().find((a: any) => a.name === 'Riker'));
  check('a crew member is engaged with the picked role', riker && riker.role === 'orchestrator', JSON.stringify(riker?.role));
  check('they sit at the helm with three pips', await page.evaluate(() => { const m = (window as any).__ondeck.parts.crew.members().find((x: any) => x.agent.name === 'Riker'); let n = 0; m.wisp.upper.traverse((o: any) => { if (o.name === 'pips') n = o.children.length; }); return m.seat === 1 && n === 3; }));
  await page.keyboard.press('Escape');
  for (const n of ['Data', 'Worf']) await page.evaluate((n) => fetch('/api/agents', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n, task: `Mind the ${n} station`, backend: 'mock' }) }), n);
  check('the crew strip shows everyone', await waitFor(page, () => document.querySelectorAll('.strip .wisp').length === 3, 10000), String((await page.$$('.strip .wisp')).length));

  // a question: the requests panel, with the input laid out, and Make it so clears it
  check('a question arrives', await waitFor(page, () => (window as any).__ondeck.parts.bridge.agents().some((a: any) => a.ask)));
  await page.waitForTimeout(600);
  check('the requests panel shows a card with the tool and a block', await page.evaluate(() => { const c = document.querySelector('.asks .ask-card'); return !!c && !!c.querySelector('header code') && c.querySelectorAll('.blk').length >= 1; }));
  const askId = await page.$eval('.asks .ask-card .acts .primary', (b) => (b as HTMLElement).dataset.answer!.split(':')[1]);
  await page.click('.asks .ask-card .acts .primary');
  check('Make it so answers it', await waitFor(page, () => !(window as any).__ondeck.parts.bridge.agents().some((a: any) => a.ask && a.ask.id === (window as any).__askId), 5000) || await page.evaluate((id) => !(window as any).__ondeck.parts.bridge.agents().some((a: any) => a.ask && a.ask.id === id), askId));

  // the console: orders in three fixed rows, the log window, a report rendered
  await page.click('.strip .wisp:nth-child(1)'); await page.waitForTimeout(700);
  const rows = await page.$$eval('aside.console .orders .row', (rs) => rs.map((r) => [...r.querySelectorAll('button')].map((b) => b.textContent!.trim()).join('|')));
  check('the orders bar has its three rows', rows.length === 3 && rows[0].includes('Log') && rows[2].includes('Make it so'), rows.join(' // '));
  await page.click('aside.console .orders [data-act=log]');
  check('the log window renders', await waitFor(page, () => !!document.querySelector('.dialog .report.md h1'), 20000));
  await page.keyboard.press('Escape');

  // the command line: @mentions, picks, /compact
  await page.fill('input[name=cmd]', '@Data @Worf status report'); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  check('@mentions reach exactly those named', await page.evaluate(() => { const o = (window as any).__ondeck; const got = o.parts.bridge.agents().filter((a: any) => o.parts.bridge.log(a.id).some((e: any) => e.kind === 'you' && e.text === 'status report')).map((a: any) => a.name).sort(); return JSON.stringify(got) === '["Data","Worf"]'; }));
  await page.fill('input[name=cmd]', '@all /compact'); await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  check('/compact reaches everyone still running', await page.evaluate(() => { const o = (window as any).__ondeck; const live = o.parts.bridge.agents().filter((a: any) => !a.parentId && a.status !== 'done' && a.status !== 'error'); return live.length > 0 && live.every((a: any) => o.parts.bridge.log(a.id).some((e: any) => /Compact/.test(e.text))); }));

  // move a crew member to a wall pane by its seat; the swap partner takes the old seat
  await page.evaluate(() => { const o = (window as any).__ondeck; const m = o.parts.crew.members().find((x: any) => x.agent.name === 'Riker'); o.parts.crew.move(m.agent.id); const kind = [...o.ctx.interactions.kinds.items].find((k: any) => k.name === 'chair'); kind.spec.use(7); });
  await page.waitForTimeout(800);
  check('Move seats them at the clicked pane', await page.evaluate(() => (window as any).__ondeck.parts.crew.members().find((x: any) => x.agent.name === 'Riker').seat === 7));

  // apps and settings
  const apps = await (await fetch(`${url}/api/apps`)).json() as { id: string }[];
  check('the apps list the four that ship', ['terminal', 'folder', 'herdr', 'gitbutler'].every((id) => apps.some((a) => a.id === id)));
  await page.click('button:has-text("Settings")'); await page.waitForTimeout(400); await page.click('[data-tab=apps]'); await page.waitForTimeout(400);
  check('settings list the apps with their switches', (await page.$$('.runners.apps input[data-app]')).length === apps.length);
  await page.click('[data-tab=deck]'); await page.waitForTimeout(300); await page.click('[data-chips=menuSide] [data-v=left]'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  check('the menu can go left', (await page.$eval('html', (h) => h.dataset.menu)) === 'left');

  // dismiss: the deck empties
  await page.evaluate(async () => { for (const a of (window as any).__ondeck.parts.bridge.agents()) if (!a.parentId) await fetch(`/api/agents/${a.id}/dismiss`, { method: 'POST' }); });
  await page.waitForTimeout(800);
  check('dismissed crew leave the deck', (await page.$$('.strip .wisp')).length === 0);
  // the console keeps clear of the command block, whatever it holds
  await page.evaluate(() => (window as any).__ondeck.parts.console.select((window as any).__ondeck.parts.bridge.agents().find((a: any) => !a.parentId)?.id)); await page.waitForTimeout(500);
  check('the console does not overlap the command block', await page.evaluate(() => { const c = document.querySelector('aside.console')!.getBoundingClientRect(), b = document.querySelector('#hud .cmd')!.getBoundingClientRect(); return c.bottom <= b.top; }));
  check('no errors in the browser', errors.length === 0, errors.join(' | '));
  await browser.close();
} catch (e) { failed++; console.log('FAIL', (e as Error).message.split('\n').filter((l) => l.trim()).slice(0, 3).join(' | ')); }
finally { vite.kill(); }
console.log(failed ? `\n${failed} failed` : '\nall good');
process.exit(failed ? 1 : 0);
