import { test } from 'node:test';
import assert from 'node:assert/strict';
import { escapeText, Phone } from '../src/adb.js';
import { parsePhoneAnswer, buildPhoneText, runGoal, perform } from '../src/agent.js';
import { handle } from '../src/mcp.js';
import { PROVIDERS } from '../src/providers.js';

// A 1080x2400 PNG header is all the agent reads; the pixels never matter here.
function fakePng(w = 1080, h = 2400) {
  const b = Buffer.alloc(200);
  b.writeUInt32BE(0x89504e47, 0); b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20);
  return b;
}

function fakePhone() {
  const calls = [];
  const exec = async (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'devices') return 'List of devices attached\nABC123  device usb:1 model:Pixel_8\n';
    if (args.includes('screencap')) return fakePng();
    if (args.join(' ').includes('pm list packages -3')) return 'package:com.whatsapp\npackage:com.spotify.music\n';
    if (args.join(' ').includes('pm list packages')) return 'package:com.android.settings\npackage:com.android.chrome\npackage:com.android.systemui\n';
    return '';
  };
  return { phone: new Phone({ exec }), calls };
}

test('escapes text for adb input', () => {
  assert.equal(escapeText("it's 5 & up"), "it\\'s%s5%s\\&%sup");
});

test('finds the one connected phone and lists apps people ask for', async () => {
  const { phone } = fakePhone();
  assert.equal(await phone.ensure(), 'ABC123');
  assert.deepEqual(await phone.packages(), ['com.android.chrome', 'com.android.settings', 'com.spotify.music', 'com.whatsapp']);
});

test('parses a 0-1000 box into screen pixels', () => {
  const s = parsePhoneAnswer('{"status":"act","say":"Opening Wi-Fi","action":"tap","box_2d":[100,0,200,1000]}', { width: 1080, height: 2400, coordMode: 'norm1000' });
  assert.deepEqual(s.box, [0, 240, 1080, 480]);
  assert.deepEqual(s.center, [540, 360]);
});

test('prompt lists apps and asks for one action', () => {
  const t = buildPhoneText({ goal: 'dark mode', history: [], apps: ['com.android.settings'], width: 1080, height: 2400, coordMode: 'norm1000' });
  assert.match(t, /com\.android\.settings/);
  assert.match(t, /box_2d/);
});

test('runs a goal: open app, tap, done', async () => {
  const { phone, calls } = fakePhone();
  const replies = [
    '{"status":"act","say":"Opening Settings","action":"open_app","app":"com.android.settings"}',
    '{"status":"act","say":"Tapping Display","action":"tap","box_2d":[400,100,450,900]}',
    '{"status":"done","say":"Dark mode is on."}',
  ];
  const fake = { ...PROVIDERS.gemini, ask: async () => replies.shift() };
  const events = [];
  const r = await runGoal({ phone, goal: 'turn on dark mode', env: { GEMINI_API_KEY: 'k' }, providers: { gemini: fake }, onEvent: (e) => events.push(e.type), settleMs: 0 });
  assert.equal(r.status, 'done');
  assert.ok(calls.some((c) => c.includes('monkey -p com.android.settings')));
  assert.ok(calls.some((c) => c.endsWith('input tap 540 1020')));
  assert.deepEqual(events.filter((e) => e !== 'screen'), ['start', 'step', 'step', 'step', 'end']);
});

test('stops before a send until the owner says yes', async () => {
  const { phone, calls } = fakePhone();
  const fake = { ...PROVIDERS.gemini, ask: async () => '{"status":"confirm","say":"Sending","action":"tap","box_2d":[900,800,950,950],"question":"Send \'late\' to Sam?"}' };
  const r = await runGoal({ phone, goal: 'tell Sam I am late', env: { GEMINI_API_KEY: 'k' }, providers: { gemini: fake }, ask: async () => false, settleMs: 0 });
  assert.equal(r.status, 'declined');
  assert.ok(!calls.some((c) => c.includes('input tap')));
});

test('swipe up moves the finger up the screen', async () => {
  const { phone, calls } = fakePhone();
  await perform(phone, { action: 'swipe', direction: 'up' }, { width: 1000, height: 2000 });
  assert.ok(calls.at(-1).endsWith('input swipe 500 1600 500 400 350'));
});

test('MCP: lists tools, takes a screenshot and taps', async () => {
  const { phone, calls } = fakePhone();
  const list = await handle({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
  assert.ok(list.result.tools.some((t) => t.name === 'phone_do'));
  const shot = await handle({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'phone_screenshot', arguments: {} } }, { phone });
  assert.equal(shot.result.content[0].type, 'image');
  assert.match(shot.result.content[1].text, /1080x2400/);
  const tap = await handle({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'phone_tap', arguments: { x: 10, y: 20 } } }, { phone });
  assert.equal(tap.result.isError, false);
  assert.ok(calls.at(-1).endsWith('input tap 10 20'));
  const bad = await handle({ jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'phone_key', arguments: { key: 'rm -rf' } } }, { phone });
  assert.equal(bad.result.isError, true);
});
