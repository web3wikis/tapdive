// "tapdive": a local page on your computer that mirrors the phone,
// takes your goal by voice or text, and shows every step as the agent works.
// Listens on 127.0.0.1 only. Nothing leaves your machine except the
// screenshots sent to the AI you chose.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { Phone } from './adb.js';
import { runGoal } from './agent.js';

export function startPhoneServer({ port = Number(process.env.PORT) || 8790, phone = new Phone(), env = process.env, providers } = {}) {
  const clients = new Set();
  let last = null; // the newest screen, for clients that join late
  let running = null;
  let pending = null; // { resolve, question }

  const send = (ev) => {
    if (ev.type === 'screen') last = ev;
    const line = `data: ${JSON.stringify(ev)}\n\n`;
    for (const res of clients) res.write(line);
  };

  const body = (req) => new Promise((resolve) => {
    let b = '';
    req.on('data', (c) => { b += c; if (b.length > 1e5) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(b || '{}')); } catch { resolve({}); } });
  });

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    try {
      if (req.method === 'GET' && url.pathname === '/') {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
        return res.end(await readFile(new URL('./ui.html', import.meta.url)));
      }
      if (req.method === 'GET' && url.pathname === '/overlay.js') {
        res.writeHead(200, { 'content-type': 'text/javascript' });
        return res.end(await readFile(new URL('./overlay.js', import.meta.url)));
      }
      if (req.method === 'GET' && url.pathname === '/events') {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store', connection: 'keep-alive' });
        res.write(': hi\n\n');
        clients.add(res);
        if (last) res.write(`data: ${JSON.stringify(last)}\n\n`);
        if (pending) res.write(`data: ${JSON.stringify({ type: 'question', question: pending.question, confirm: pending.confirm })}\n\n`);
        req.on('close', () => clients.delete(res));
        return;
      }
      if (req.method === 'POST' && url.pathname === '/look') {
        await phone.ensure();
        const png = await phone.screenshot();
        send({ type: 'screen', png: png.toString('base64'), width: png.readUInt32BE(16), height: png.readUInt32BE(20) });
        return json(res, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/run') {
        const { goal } = await body(req);
        if (!goal || !String(goal).trim()) return json(res, { error: 'Say what you want the phone to do.' }, 400);
        if (running) return json(res, { error: 'Already working on something. Stop it first.' }, 409);
        const ctrl = new AbortController();
        running = ctrl;
        json(res, { ok: true });
        runGoal({
          phone, goal: String(goal).slice(0, 400), env, providers, signal: ctrl.signal, onEvent: send,
          ask: (question, step) => new Promise((resolve) => {
            pending = { resolve, question, confirm: step.status === 'confirm' };
            send({ type: 'question', question, confirm: step.status === 'confirm' });
          }),
        }).catch((e) => send({ type: 'end', status: 'error', say: e.message }))
          .finally(() => { running = null; pending = null; });
        return;
      }
      if (req.method === 'POST' && url.pathname === '/answer') {
        const { yes, text } = await body(req);
        if (!pending) return json(res, { error: 'Nothing is waiting for an answer.' }, 409);
        const p = pending; pending = null;
        p.resolve(text ? String(text).slice(0, 300) : yes === true);
        return json(res, { ok: true });
      }
      if (req.method === 'POST' && url.pathname === '/stop') {
        running?.abort();
        if (pending) { pending.resolve(false); pending = null; }
        return json(res, { ok: true });
      }
      res.writeHead(404); res.end();
    } catch (e) {
      json(res, { error: e.message }, 500);
    }
  });

  return new Promise((resolve) => server.listen(port, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` })));
}

function json(res, data, status = 200) {
  if (res.headersSent) return;
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(data));
}
