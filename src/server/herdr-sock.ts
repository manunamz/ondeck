// herdr's socket (NDJSON JSON-RPC at ~/.config/herdr/herdr.sock, protocol 22). herdr answers one
// request per connection and hangs up, so every call opens its own; a subscription is the one
// connection kept open, and the events it pushes ({event, data}) go to `onEvent`. Shared by the
// herdr runner (agents already in its panes) and the herdr app (handing a session to a pane).
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

export type Json = Record<string, unknown>;

export const herdrSock = () => (process.env.HERDR_SOCK || path.join(os.homedir(), '.config', 'herdr', 'herdr.sock')).replace(/^~/, os.homedir());

export class HerdrLink {
  onEvent?: (kind: string, data: Json) => void;
  private listener: net.Socket | null = null;

  /** One request on a connection of its own: the result, or herdr's error. */
  call(method: string, params: Json = {}, timeoutMs = 15000) {
    return new Promise<Json>((ok, no) => {
      const s = net.createConnection(herdrSock());
      let done = false;
      const finish = (f: () => void) => { if (done) return; done = true; clearTimeout(timer); f(); s.destroy(); };
      const timer = setTimeout(() => finish(() => no(new Error(`herdr didn’t answer ${method}`))), timeoutMs);
      s.on('error', (e) => finish(() => no(e)));
      s.on('close', () => finish(() => no(new Error('herdr went away'))));
      const rl = readline.createInterface({ input: s });
      rl.on('error', () => { /* the socket's error, passed on by readline: the socket's own handler has it */ });
      rl.on('line', (line) => {
        let m: Json; try { m = JSON.parse(line); } catch { return; }
        if (m.error) finish(() => no(new Error(String((m.error as Json).message || 'herdr error'))));
        else if (m.result !== undefined) finish(() => ok(m.result as Json));
      });
      s.on('connect', () => s.write(`${JSON.stringify({ id: 'deck', method, params })}\n`));
    });
  }

  /** Subscribes on a connection kept open; events arrive on `onEvent`. Listening again replaces the last subscription. */
  listen(subscriptions: Json[]) {
    this.stopListening();
    return new Promise<void>((ok, no) => {
      const s = net.createConnection(herdrSock());
      this.listener = s;
      let subscribed = false;
      s.on('error', (e) => { if (!subscribed) no(e); if (this.listener === s) this.listener = null; });
      s.on('close', () => { if (!subscribed) no(new Error('herdr went away')); if (this.listener === s) this.listener = null; });
      const rl = readline.createInterface({ input: s });
      rl.on('error', () => { /* as above */ });
      rl.on('line', (line) => {
        let m: Json; try { m = JSON.parse(line); } catch { return; }
        if (!subscribed && m.error) { subscribed = true; no(new Error(String((m.error as Json).message || 'herdr error'))); s.destroy(); }
        else if (!subscribed && m.result !== undefined) { subscribed = true; ok(); }
        else if (typeof m.event === 'string') this.onEvent?.(m.event, (m.data || {}) as Json);
      });
      s.on('connect', () => s.write(`${JSON.stringify({ id: 'deck-events', method: 'events.subscribe', params: { subscriptions } })}\n`));
    });
  }

  get listening() { return !!this.listener; }
  stopListening() { const s = this.listener; this.listener = null; s?.destroy(); }
}

let shared: HerdrLink | null = null;
/** The one link the server keeps to herdr. */
export const herdrLink = () => (shared ||= new HerdrLink());
