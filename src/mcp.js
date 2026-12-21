// MCP server over stdio, no dependencies. Two ways to use it:
//  1. Your agent is the brain: phone_screenshot to look, then phone_tap,
//     phone_type, phone_swipe, phone_key and phone_open_app to act. No extra AI key.
//  2. Hand off a whole task: phone_do runs Tapdive's own loop with the AI key
//     in the environment, and stops to ask before anything sensitive.
import { Phone } from './adb.js';
import { runGoal } from './agent.js';
import { imageSize } from './image.js';

const XY = { x: { type: 'number', description: 'Pixels from the left of the screenshot' }, y: { type: 'number', description: 'Pixels from the top of the screenshot' } };
const CAREFUL = ' Before anything that sends, posts, pays, buys, deletes or changes account or security settings, ask the person first.';

export const TOOLS = [
  { name: 'phone_screenshot', title: 'Look at the phone', description: 'Take a screenshot of the connected Android phone. Coordinates for the other tools are in pixels of this image.', inputSchema: { type: 'object', properties: {} } },
  { name: 'phone_tap', title: 'Tap', description: 'Tap a point on the phone screen.' + CAREFUL, inputSchema: { type: 'object', properties: { ...XY, long: { type: 'boolean', description: 'Long-press instead of tap' } }, required: ['x', 'y'] } },
  { name: 'phone_type', title: 'Type', description: 'Type text into the focused field (tap the field first). ASCII only. Never use it for passwords, PINs or one-time codes: the person types those.', inputSchema: { type: 'object', properties: { text: { type: 'string' }, enter: { type: 'boolean', description: 'Press Enter afterwards' } }, required: ['text'] } },
  { name: 'phone_swipe', title: 'Swipe', description: 'Swipe the screen. direction is the way the finger moves: "up" shows more of the page below. Or give exact x1, y1, x2, y2.', inputSchema: { type: 'object', properties: { direction: { type: 'string', enum: ['up', 'down', 'left', 'right'] }, x1: { type: 'number' }, y1: { type: 'number' }, x2: { type: 'number' }, y2: { type: 'number' } } } },
  { name: 'phone_key', title: 'Press a key', description: 'Press back, home, enter, recents, or an Android KEYCODE_ name.', inputSchema: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] } },
  { name: 'phone_apps', title: 'List apps', description: 'Package names of the apps on the phone, for phone_open_app.', inputSchema: { type: 'object', properties: {} } },
  { name: 'phone_open_app', title: 'Open an app', description: 'Open an app by package name, e.g. com.android.settings.', inputSchema: { type: 'object', properties: { package: { type: 'string' } }, required: ['package'] } },
  { name: 'phone_do', title: 'Do a whole task', description: 'Hand Tapdive a whole goal ("turn on dark mode") and it works the phone step by step with its own AI (needs GEMINI_API_KEY or another key in the environment). If it reaches something that sends, pays or deletes, it stops and returns the question; ask the person, then call again with the same goal and approve: true.', inputSchema: { type: 'object', properties: { goal: { type: 'string' }, approve: { type: 'boolean', description: 'The person said yes to the question from the last call' }, max_steps: { type: 'number' } }, required: ['goal'] } },
];

const KEYS = { back: 'KEYCODE_BACK', home: 'KEYCODE_HOME', enter: 'KEYCODE_ENTER', recents: 'KEYCODE_APP_SWITCH', recent: 'KEYCODE_APP_SWITCH' };

export async function callTool(name, a = {}, { phone = new Phone(), env = process.env, providers } = {}) {
  const text = (t) => ({ content: [{ type: 'text', text: typeof t === 'string' ? t : JSON.stringify(t, null, 2) }] });
  await phone.ensure();
  switch (name) {
    case 'phone_screenshot': {
      const png = await phone.screenshot();
      const { width, height } = imageSize(png);
      return { content: [{ type: 'image', data: png.toString('base64'), mimeType: 'image/png' }, { type: 'text', text: `Screen is ${width}x${height} pixels.` }] };
    }
    case 'phone_tap':
      await (a.long ? phone.longPress(a.x, a.y) : phone.tap(a.x, a.y));
      return text(`${a.long ? 'Long-pressed' : 'Tapped'} ${Math.round(a.x)}, ${Math.round(a.y)}.`);
    case 'phone_type':
      await phone.type(a.text);
      if (a.enter) await phone.enter();
      return text(`Typed ${JSON.stringify(a.text)}${a.enter ? ' and pressed Enter' : ''}.`);
    case 'phone_swipe': {
      if ([a.x1, a.y1, a.x2, a.y2].every(Number.isFinite)) await phone.swipe(a.x1, a.y1, a.x2, a.y2);
      else {
        const { width, height } = imageSize(await phone.screenshot());
        const mx = width / 2, my = height / 2, dy = height * 0.3, dx = width * 0.35;
        const v = { up: [mx, my + dy, mx, my - dy], down: [mx, my - dy, mx, my + dy], left: [mx + dx, my, mx - dx, my], right: [mx - dx, my, mx + dx, my] }[a.direction || 'up'];
        await phone.swipe(...v);
      }
      return text('Swiped.');
    }
    case 'phone_key': {
      const k = KEYS[String(a.key).toLowerCase()] || String(a.key).toUpperCase();
      if (!/^KEYCODE_[A-Z0-9_]+$/.test(k)) throw new Error(`Unknown key ${a.key}`);
      await phone.key(k);
      return text(`Pressed ${k}.`);
    }
    case 'phone_apps':
      return text((await phone.packages()).join('\n'));
    case 'phone_open_app':
      await phone.openApp(a.package);
      return text(`Opened ${a.package}.`);
    case 'phone_do': {
      let approved = Boolean(a.approve);
      let question = null;
      const result = await runGoal({
        phone, goal: a.goal, env, providers, maxSteps: Math.min(Number(a.max_steps) || 25, 60),
        ask: async (q, step) => {
          if (step.status === 'confirm' && approved) { approved = false; return true; }
          question = q;
          return false;
        },
      });
      return text({ ...result, question });
    }
    default:
      throw new Error(`Unknown tool ${name}`);
  }
}

export async function handle(msg, opts) {
  const { id, method, params = {} } = msg;
  const ok = (result) => ({ jsonrpc: '2.0', id, result });
  switch (method) {
    case 'initialize':
      return ok({
        protocolVersion: params.protocolVersion || '2025-06-18',
        capabilities: { tools: {} },
        serverInfo: { name: 'tapdive', version: '0.1.0' },
        instructions: 'Tapdive controls an Android phone over adb. Look with phone_screenshot before every action. Ask the person before sending, paying, buying, deleting or changing account settings, and never type their passwords or codes.',
      });
    case 'ping': return ok({});
    case 'tools/list': return ok({ tools: TOOLS });
    case 'tools/call':
      if (!TOOLS.find((t) => t.name === params.name)) return { jsonrpc: '2.0', id, error: { code: -32602, message: `Unknown tool ${params.name}` } };
      try {
        return ok({ ...(await callTool(params.name, params.arguments || {}, opts)), isError: false });
      } catch (e) {
        return ok({ content: [{ type: 'text', text: e.message }], isError: true });
      }
    default:
      if (id === undefined) return null;
      return { jsonrpc: '2.0', id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
}

export function serve({ input = process.stdin, output = process.stdout, ...opts } = {}) {
  let buf = '';
  input.setEncoding('utf8');
  input.on('data', (chunk) => {
    buf += chunk;
    let nl;
    while ((nl = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let msg;
      try { msg = JSON.parse(line); } catch {
        output.write(JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Parse error' } }) + '\n');
        continue;
      }
      handle(msg, opts).then((res) => { if (res) output.write(JSON.stringify(res) + '\n'); });
    }
  });
}
