/** Renders the favicon into apple-touch-icon.png and the share card into og.png, with a browser. */
import fs from 'node:fs';
import { chromium } from 'playwright';

const svg = fs.readFileSync('public/favicon.svg', 'utf8');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 180, height: 180 } });
await page.setContent(`<body style="margin:0;background:#07111a">${svg.replace('<svg ', '<svg width="180" height="180" ')}</body>`);
await page.screenshot({ path: 'public/apple-touch-icon.png' });
await page.setViewportSize({ width: 1200, height: 630 });
await page.setContent(`<body style="margin:0;background:radial-gradient(ellipse at 50% 40%,#0e2a36,#05090e);font-family:Inter,system-ui,sans-serif;color:#e6f1ec;display:grid;place-items:center;height:630px">
  <div style="display:flex;align-items:center;gap:40px">${svg.replace('<svg ', '<svg width="220" height="220" ')}<div><div style="font-size:92px;font-weight:800;letter-spacing:-2px">On Deck</div><div style="font-size:30px;color:#93a8a0;max-width:620px;line-height:1.3">A bridge for your AI agents: wisps in uniform, seated on a deck inside a GPU.</div></div></div></body>`);
await page.screenshot({ path: 'public/og.png' });
await browser.close();
