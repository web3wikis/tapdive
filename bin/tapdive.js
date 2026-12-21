#!/usr/bin/env node
// tapdive                 open the control page on your computer
// tapdive "<goal>"        do it from the terminal
// tapdive mcp             run as an MCP server for your coding agent
// tapdive devices         list connected phones
import { createInterface } from 'node:readline/promises';
import { exec } from 'node:child_process';
import { Phone } from '../src/adb.js';
import { runGoal } from '../src/agent.js';

const HELP = `Tapdive: talk, and your Android phone does it.

  tapdive                 open the control page (voice or text) at http://127.0.0.1:8790
  tapdive "<goal>"        run a goal from the terminal, e.g. tapdive "turn on dark mode"
  tapdive mcp             MCP server: any coding agent can see and drive the phone
  tapdive devices         list connected phones

Setup
  1. On the phone: Settings > About phone > tap Build number 7 times, then
     Developer options > USB debugging (or Wireless debugging + "adb pair").
  2. Install adb (Android platform-tools) and plug the phone in.
  3. Set one AI key: GEMINI_API_KEY (free at aistudio.google.com/apikey),
     or ANTHROPIC_API_KEY, OPENAI_API_KEY, GROQ_API_KEY, OPENROUTER_API_KEY,
     or CUSTOM_BASE_URL for Ollama / LM Studio.

Options: --provider <id>  --model <name>  --max-steps <n>  --yes (skip confirmations: not recommended)
`;

function args(argv) {
  const o = { pos: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') o.help = true;
    else if (a === '--provider' || a === '-p') o.provider = argv[++i];
    else if (a === '--model' || a === '-m') o.model = argv[++i];
    else if (a === '--max-steps') o.maxSteps = Number(argv[++i]);
    else if (a === '--yes') o.yes = true;
    else if (a === '--no-open') o.noOpen = true;
    else o.pos.push(a);
  }
  return o;
}

async function main() {
  const o = args(process.argv.slice(2));
  const [cmd] = o.pos;
  if (o.help) return void process.stdout.write(HELP);
  if (cmd === 'mcp') return (await import('../src/mcp.js')).serve();
  if (cmd === 'devices') {
    const list = await new Phone().devices();
    process.stdout.write(list.length ? list.map((d) => `${d.serial}\t${d.state}\t${d.model}`).join('\n') + '\n' : 'No phones connected.\n');
    return;
  }
  if (!cmd) {
    const { startPhoneServer } = await import('../src/server.js');
    const { url } = await startPhoneServer();
    process.stdout.write(`Tapdive is running at ${url}\nPress Ctrl+C to stop.\n`);
    if (!o.noOpen) {
      const opener = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'start ""' : 'xdg-open';
      exec(`${opener} ${url}`, () => {});
    }
    return;
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const result = await runGoal({
    phone: new Phone(), goal: o.pos.join(' '), provider: o.provider, model: o.model, maxSteps: o.maxSteps || 30,
    onEvent: (ev) => {
      if (ev.type === 'start') process.stdout.write(`Goal: ${ev.goal}  (${ev.provider} · ${ev.model})\n`);
      if (ev.type === 'step' && (ev.step.status === 'act' || ev.step.status === 'confirm')) {
        const s = ev.step;
        process.stdout.write(`${String(ev.n).padStart(2)}. ${s.say || s.action}  [${s.action}${s.center ? ` ${s.center.join(',')}` : ''}${s.text ? ` "${s.text}"` : ''}${s.app ? ` ${s.app}` : ''}]\n`);
      }
      if (ev.type === 'error') process.stdout.write(`    ! ${ev.message}\n`);
    },
    ask: async (question, step) => {
      if (step.status === 'confirm' && o.yes) return true;
      const a = (await rl.question(`? ${question} ${step.status === 'confirm' ? '[y/N] ' : ''}`)).trim();
      if (step.status === 'confirm') return /^y(es)?$/i.test(a);
      return a;
    },
  });
  rl.close();
  process.stdout.write(`${result.status === 'done' ? '✓' : '·'} ${result.say}\n`);
}

main().catch((e) => {
  process.stderr.write(`tapdive: ${e.message}\n`);
  process.exitCode = 1;
});
