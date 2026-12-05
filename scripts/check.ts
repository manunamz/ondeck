/**
 * A headless look at the deck: opens the page, engages, screenshots the title and the deck with a
 * crew on it, and prints any console errors. `yarn dev` first, then `yarn check [url] [outdir]`.
 */
import fs from 'node:fs';
import { chromium } from 'playwright';

const url = process.argv[2] || 'http://localhost:5480';
const out = process.argv[3] || 'tmp/check';
fs.mkdirSync(out, { recursive: true });

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1, colorScheme: 'dark' });
const errors: string[] = [];
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
await page.goto(`${url}/?title`, { waitUntil: 'networkidle' });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/title.png` });
await page.click('[data-start]');
await page.waitForTimeout(1200);
// the engage dialog opens on an empty deck; on a deck with crew from an earlier run, E opens it
if (!(await page.$('.engage textarea'))) await page.keyboard.press('e');
await page.waitForSelector('.engage textarea', { timeout: 5000 });
await page.fill('.engage textarea', 'Refactor the settings panel into a feature folder');
await page.click('.engage .primary');
await page.waitForTimeout(800);
await page.keyboard.press('Escape');
await page.keyboard.press('e');
await page.waitForSelector('.engage textarea');
await page.fill('.engage textarea', 'Write tests for the hub');
await page.selectOption('.engage select[name=division]', 'science');
await page.click('.engage .primary');
await page.waitForTimeout(6000);
await page.screenshot({ path: `${out}/deck.png` });
// the first crew member and their subagents in the holo
await page.keyboard.press('Escape');
await page.keyboard.press('Tab');
await page.waitForTimeout(1500);
// look at the core, where the holo floats
await page.evaluate(() => { const o = (window as unknown as { __ondeck: { ctx: { view: { yawT: number; pitchT: number; lastInput: number } } } }).__ondeck; o.ctx.view.yawT = 0; o.ctx.view.pitchT = -0.22; o.ctx.view.lastInput = 1e9; });
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/holo.png` });
await page.keyboard.press('Escape');
await page.mouse.move(640, 400);
await page.mouse.down(); await page.mouse.move(900, 380, { steps: 10 }); await page.mouse.up();
await page.waitForTimeout(1500);
await page.screenshot({ path: `${out}/deck-left.png` });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(800);
await page.screenshot({ path: `${out}/phone.png` });
type Deck = { parts: { bridge: { agents(): { name: string; status: string; children: string[] }[] } }; ctx: { rooms: { condition: string } } };
const state = await page.evaluate(() => { const o = (window as unknown as { __ondeck: Deck }).__ondeck; return { agents: o.parts.bridge.agents().map((a) => `${a.name}:${a.status}:${a.children.length}`), condition: o.ctx.rooms.condition }; });
console.log(JSON.stringify(state));
console.log(errors.length ? `console errors:\n${errors.join('\n')}` : 'no console errors');
await browser.close();
