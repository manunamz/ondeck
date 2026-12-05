/**
 * Fetches the wisps for a build that should have them (the demo): `WISP_URL` is the address of
 * wisp.js (a private one), saved to vendor/wisp/wisp.js if it isn't there. Without WISP_URL, or
 * with the file already in place, it does nothing, and the build gets whichever crew is there.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const url = process.env.WISP_URL;
const dir = path.join(process.cwd(), 'vendor', 'wisp'), file = path.join(dir, 'wisp.js');
if (!url) console.log('fetch-wisp: no WISP_URL; the crew are the ghosts unless vendor/wisp/wisp.js is here');
else if (existsSync(file)) console.log('fetch-wisp: vendor/wisp/wisp.js is here already');
else {
  const r = await fetch(url);
  if (!r.ok) { console.error(`fetch-wisp: ${url} answered ${r.status}`); process.exit(1); }
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  console.log('fetch-wisp: saved vendor/wisp/wisp.js');
}
