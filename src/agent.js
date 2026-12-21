// The phone agent: say what you want, and it works the phone step by step.
// Each step: take a screenshot, ask the model for ONE action, do it on the
// phone, look again. It stops when the goal is done, when it needs to ask
// you something, or before anything that sends, pays, deletes or posts,
// where it waits for your yes.
import { PROVIDERS } from './providers.js';
import { extractJSON } from './json.js';
import { fitSize, imageSize } from './image.js';
import { pickProvider, KEY_ENV } from './keys.js';

export const PHONE_PROMPT = `You are Tapdive, an agent that operates an Android phone for its owner. You see one screenshot of the phone at a time and choose the single next action toward the owner's goal.

Rules:
- One action per answer. Prefer the most direct path: open the right app by package name instead of hunting through the home screen.
- Tap the centre of the exact element. For typing, first tap the text field if it is not focused, then use "type" in the next step.
- Before any action that sends a message or email, posts, comments, calls, pays, buys, books, subscribes, deletes, uninstalls, or changes a password, account, security or privacy setting, answer with status "confirm" and that action filled in, and a question naming exactly what will happen ("Send 'running late' to Sam on WhatsApp?"). Never skip this.
- Never type a password, PIN, card number or one-time code. When one is needed, answer status "ask" and tell the owner to enter it on the phone themselves.
- If something looks like a scam or a stranger asking for money, codes or remote access, answer status "stop" and say why.
- If the goal is reached, answer status "done" and say what you did in one short sentence.
- If you are stuck after a few tries, or the goal is unclear, answer status "ask" with one short question.
- "say" is spoken aloud to the owner: friendly, under 15 words, present tense ("Opening Settings").
- Reply in the language of the goal.

Answer with ONLY a JSON object, no prose, no code fence.`;

const ACTIONS = ['tap', 'long_press', 'type', 'swipe', 'back', 'home', 'enter', 'open_app', 'wait'];

function format(coordMode, w, h) {
  const box = coordMode === 'norm1000'
    ? `"box_2d": [ymin, xmin, ymax, xmax] of the element to tap, normalized 0-1000, or null`
    : `"box": [x1, y1, x2, y2] of the element to tap, in pixels of THIS screenshot (${w} wide, ${h} tall, origin top-left), or null`;
  return `{
  "status": "act" | "confirm" | "ask" | "done" | "stop",
  "say": "what you are doing, spoken to the owner",
  "action": ${ACTIONS.map((a) => `"${a}"`).join(' | ')},
  ${box},
  "text": "text to type, only with type",
  "direction": "up" | "down" | "left" | "right", only with swipe: the way the finger moves, so "up" shows more of the page below,
  "app": "package name from the list, only with open_app",
  "question": "only with confirm or ask"
}`;
}

export function buildPhoneText({ goal, history, apps, width, height, coordMode, note }) {
  const past = history.length ? history.map((h, i) => `${i + 1}. ${h}`).join('\n') : 'None yet.';
  return [
    `Goal: ${String(goal).slice(0, 400)}`,
    `Actions so far:\n${past}`,
    note ? `Owner says: ${String(note).slice(0, 300)}` : '',
    apps?.length ? `Installed apps (package names): ${apps.slice(0, 160).join(', ')}` : '',
    `Here is the current screen. What is the single next action?`,
    `Answer format:\n${format(coordMode, width, height)}`,
  ].filter(Boolean).join('\n\n');
}

/** Turn the model's reply into an action with a box in screen pixels. */
export function parsePhoneAnswer(text, { width, height, coordMode, scale = [1, 1] }) {
  const raw = extractJSON(text);
  const status = ['act', 'confirm', 'ask', 'done', 'stop'].includes(raw.status) ? raw.status : 'act';
  const action = ACTIONS.includes(raw.action) ? raw.action : (status === 'act' ? 'wait' : null);
  let box = null;
  const b = coordMode === 'norm1000' ? (raw.box_2d ?? raw.box) : raw.box;
  if (Array.isArray(b) && b.length === 4 && b.every((v) => Number.isFinite(+v))) {
    if (coordMode === 'norm1000') {
      const [y1, x1, y2, x2] = b.map(Number);
      box = [x1 * width / 1000, y1 * height / 1000, x2 * width / 1000, y2 * height / 1000];
    } else {
      box = b.map(Number);
      box = [box[0] * scale[0], box[1] * scale[1], box[2] * scale[0], box[3] * scale[1]];
    }
    box = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])]
      .map((v, i) => Math.round(Math.max(0, Math.min(i % 2 ? height : width, v))));
  }
  const center = box ? [Math.round((box[0] + box[2]) / 2), Math.round((box[1] + box[3]) / 2)] : null;
  return {
    status, action, box, center,
    say: String(raw.say || '').slice(0, 160),
    text: raw.text == null ? '' : String(raw.text).slice(0, 500),
    direction: ['up', 'down', 'left', 'right'].includes(raw.direction) ? raw.direction : 'up',
    app: String(raw.app || ''),
    question: String(raw.question || '').slice(0, 240),
  };
}

/** Do one action on the phone. */
export async function perform(phone, step, { width, height }) {
  const needsBox = step.action === 'tap' || step.action === 'long_press';
  if (needsBox && !step.center) throw new Error(`The model asked to ${step.action} without saying where.`);
  const [cx, cy] = step.center || [width / 2, height / 2];
  switch (step.action) {
    case 'tap': return phone.tap(cx, cy);
    case 'long_press': return phone.longPress(cx, cy);
    case 'type':
      if (step.center) await phone.tap(cx, cy);
      return phone.type(step.text);
    case 'swipe': {
      const mx = width / 2, my = height / 2, dy = height * 0.3, dx = width * 0.35;
      const v = { up: [mx, my + dy, mx, my - dy], down: [mx, my - dy, mx, my + dy], left: [mx + dx, my, mx - dx, my], right: [mx - dx, my, mx + dx, my] }[step.direction];
      return phone.swipe(...v);
    }
    case 'back': return phone.back();
    case 'home': return phone.home();
    case 'enter': return phone.enter();
    case 'open_app': return phone.openApp(step.app);
    case 'wait': return new Promise((r) => setTimeout(r, 1200));
    default: throw new Error(`Unknown action ${step.action}`);
  }
}

const describe = (s) => {
  const where = s.center ? ` at ${s.center.join(',')}` : '';
  switch (s.action) {
    case 'type': return `typed "${s.text}"${where}`;
    case 'swipe': return `swiped ${s.direction}`;
    case 'open_app': return `opened ${s.app}`;
    default: return `${s.action}${where}${s.say ? ` (${s.say})` : ''}`;
  }
};

/**
 * Run a goal on the phone.
 * @param {object} o
 * @param {import('./adb.mjs').Phone} o.phone
 * @param {string} o.goal
 * @param {(event:object)=>void} [o.onEvent]  every screenshot, step, question and result
 * @param {(question:string, step:object)=>Promise<boolean|string>} [o.ask]  confirm / ask hook; return true, false or the owner's words
 * @param {number} [o.maxSteps]
 */
export async function runGoal({ phone, goal, onEvent = () => {}, ask = async () => false, maxSteps = 30, provider, model, env = process.env, providers = PROVIDERS, signal, settleMs = 900 }) {
  const id = pickProvider(env, provider);
  const p = providers[id];
  const usedModel = model || env.TAPDIVE_MODEL || p.defaultModel;
  const key = env[KEY_ENV[id]] || '';
  await phone.ensure();
  let apps = [];
  try { apps = await phone.packages(); } catch { /* not fatal */ }
  const history = [];
  let note = '';
  onEvent({ type: 'start', goal, provider: id, model: usedModel });
  for (let i = 0; i < maxSteps; i++) {
    if (signal?.aborted) return finish('stopped', 'Stopped.');
    const png = await phone.screenshot();
    const { width, height } = imageSize(png);
    const pixel = id === 'anthropic';
    const seen = pixel ? fitSize(width, height, p.limits) : { width, height };
    const coordMode = pixel ? 'pixel' : 'norm1000';
    const base64 = png.toString('base64');
    const image = { base64, mediaType: 'image/png', dataUrl: `data:image/png;base64,${base64}` };
    onEvent({ type: 'screen', png: base64, width, height, step: i + 1 });
    const userText = buildPhoneText({ goal, history, apps: i === 0 ? apps : [], width: seen.width, height: seen.height, coordMode, note });
    note = '';
    const reply = await p.ask({ system: PHONE_PROMPT, userText, image, width: seen.width, height: seen.height, model: usedModel, key, baseUrl: env.CUSTOM_BASE_URL || '', signal });
    const raw = typeof reply === 'string' ? reply : reply.text;
    const step = parsePhoneAnswer(raw, { width, height, coordMode, scale: [width / seen.width, height / seen.height] });
    onEvent({ type: 'step', step, width, height, n: i + 1 });
    if (step.status === 'done') return finish('done', step.say || 'Done.');
    if (step.status === 'stop') return finish('stopped', step.say || step.question || 'Stopped for safety.');
    if (step.status === 'ask') {
      const answer = await ask(step.question || step.say, step);
      if (answer === false || answer == null || answer === '') return finish('waiting', step.question || step.say);
      note = String(answer);
      history.push(`asked "${step.question}", owner said "${note}"`);
      continue;
    }
    if (step.status === 'confirm') {
      const yes = await ask(step.question || `Go ahead: ${describe(step)}?`, step);
      if (yes !== true) {
        history.push(`owner said no to: ${describe(step)}`);
        return finish('declined', 'Okay, I left it there.');
      }
    }
    try {
      await perform(phone, step, { width, height });
      history.push(describe(step));
    } catch (e) {
      history.push(`failed to ${describe(step)}: ${e.message}`);
      onEvent({ type: 'error', message: e.message });
    }
    await new Promise((r) => setTimeout(r, settleMs));
  }
  return finish('gave_up', `I stopped after ${maxSteps} steps.`);

  function finish(status, say) {
    const result = { status, say, steps: history.length, history };
    onEvent({ type: 'end', ...result });
    return result;
  }
}
