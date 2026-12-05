// The project's `.env`, read once into process.env (what's already set wins). Vite doesn't load
// it for server code, and server.ts has no dotenv: this is the whole of it.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';

let loaded = false;
export function loadEnv(file = path.join(process.cwd(), '.env')) {
  if (loaded) return;
  loaded = true;
  if (!existsSync(file)) return;
  for (const raw of readFileSync(file, 'utf8').split('\n')) {
    const line = raw.replace(/\s+#.*$/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const m = line.match(/^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}
