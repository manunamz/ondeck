/**
 * The local server's API: the hub over plain requests and a server-sent event stream, shared by
 * vite's dev server and server.ts. Binds to localhost only (see server.ts), and refuses requests
 * from other origins, since the hub can start processes on this computer.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Hub } from '../shared/hub.js';
import type { AgentSpec } from '../shared/orch.js';
import { gitbutlerWorktree } from './apps/gitbutler.js';
import { loadApps } from './apps/index.js';
import { loadEnv } from './env.js';
import { listFolders, pickFolder } from './folders.js';
import { loadPlugins } from './plugins/index.js';

type Next = (err?: unknown) => void;

const json = (res: ServerResponse, status: number, body: unknown) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const text = (res: ServerResponse, status: number, body: string) => { res.writeHead(status, { 'content-type': 'text/plain' }); res.end(body); };

async function readBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8');
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

/** The hub, made once per process. */
let hub: Hub | null = null;
export function getHub() {
  if (!hub) { loadEnv(); hub = new Hub(); loadPlugins(hub); loadApps(hub); }
  return hub;
}

const sameSite = (req: IncomingMessage) => {
  const origin = req.headers.origin;
  if (!origin) return true; // same-origin fetches and EventSource send none, or their own
  try { const h = new URL(origin).hostname; return h === 'localhost' || h === '127.0.0.1' || h === '[::1]'; } catch { return false; }
};

export function apiMiddleware() {
  const h = getHub();
  return async (req: IncomingMessage, res: ServerResponse, next: Next) => {
    const url = new URL(req.url || '/', 'http://localhost');
    if (!url.pathname.startsWith('/api/')) return next();
    if (!sameSite(req)) return text(res, 403, 'cross-site requests are refused');
    const path = url.pathname.slice(5);
    try {
      if (path === 'backends') return json(res, 200, await h.backends());
      if (path === 'apps') return json(res, 200, await h.apps());
      if (path === 'folders') return json(res, 200, listFolders(url.searchParams.get('path') || undefined));
      if (path === 'folders/pick') { const body = await readBody(req); const picked = await pickFolder(String(body.start || '')); return json(res, 200, picked === 'unsupported' ? { path: null, unsupported: true } : { path: picked }); }
      if (path === 'agents' && req.method === 'GET') return json(res, 200, await h.list());
      if (path === 'agents' && req.method === 'POST') {
        const spec = (await readBody(req)) as unknown as AgentSpec;
        if (!spec.task || !spec.backend) return text(res, 400, 'task and backend are needed');
        // a branch of their own: a GitButler worktree becomes their folder
        let branch: { path: string; branch: string } | null = null;
        if (spec.isolate === 'gitbutler' && spec.cwd) { branch = await gitbutlerWorktree(spec.cwd, spec.name || 'crew'); spec.cwd = branch.path; }
        const a = await h.start(spec);
        if (branch) h.bus(a.id).log('system', `On GitButler branch ${branch.branch}, in ${branch.path}`);
        return json(res, 200, a);
      }
      if (path === 'events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
        const send = (e: unknown) => res.write(`data: ${JSON.stringify(e)}\n\n`);
        send(await h.snapshot());
        const off = h.subscribe(send);
        const ping = setInterval(() => res.write(': ping\n\n'), 15000);
        req.on('close', () => { off(); clearInterval(ping); });
        return;
      }
      const m = path.match(/^agents\/([^/]+)\/(send|stop|pause|resume|compact|answer|dismiss|log|actions|act)$/);
      if (m) {
        const [, id, act] = m;
        if (act === 'log') return json(res, 200, await h.log(id, Number(url.searchParams.get('limit') || 200)));
        if (act === 'actions') return json(res, 200, await h.actions(id));
        const body = await readBody(req);
        if (act === 'send') await h.send(id, String(body.text || ''));
        else if (act === 'stop') await h.stop(id);
        else if (act === 'pause') await h.pause(id);
        else if (act === 'resume') await h.resume(id);
        else if (act === 'compact') await h.compact(id);
        else if (act === 'answer') await h.answer(id, String(body.askId), String(body.choice));
        else if (act === 'dismiss') await h.dismiss(id);
        else if (act === 'act') return json(res, 200, { ok: true, note: await h.act(id, String(body.app), String(body.action)) });
        return json(res, 200, { ok: true });
      }
      text(res, 404, 'no such route');
    } catch (e) {
      text(res, 400, (e as Error).message);
    }
  };
}
