// Draws docs/img/hero.png (the README banner and social preview, 1280x640).
// Usage: DEV_DEPS=/path/with/@resvg/resvg-js node tools/hero.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(join(process.env.DEV_DEPS || process.cwd(), 'noop.js'));
const { Resvg } = require('@resvg/resvg-js');

const W = 1280, H = 640;
const Y = '#ffd400', INK = '#f3f1ea', DIM = '#8a93a3', BG = '#0b0d10', LINE = '#22262d';
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

// The phone, drawn at its own scale and placed on the right.
const PX = 840, PY = 70, PW = 270, PH = 560, R = 38;
const sx = PX + 14, sy = PY + 14, sw = PW - 28, sh = PH - 28;
const rows = [
  ['Network & internet', 'Wi-Fi, mobile data', '#4f8cff'],
  ['Connected devices', 'Bluetooth, pairing', '#2bd576'],
  ['Apps', 'Recent apps, default apps', '#ff9f43'],
  ['Notifications', 'Notification history', '#ff6b5b'],
  ['Battery', '82%', '#2bd576'],
  ['Display', 'Dark theme, font size', '#b388ff'],
  ['Sound & vibration', 'Volume, haptics', '#4fd1c5'],
];
const rowY0 = sy + 150, rowH = 50;
const target = 5; // Display
const ty = rowY0 + target * rowH;
const phone = `
<g>
  <rect x="${PX}" y="${PY}" width="${PW}" height="${PH}" rx="${R}" fill="#050607" stroke="#2c3038" stroke-width="2"/>
  <rect x="${sx}" y="${sy}" width="${sw}" height="${sh}" rx="${R - 12}" fill="#121417"/>
  <circle cx="${PX + PW / 2}" cy="${sy + 14}" r="5" fill="#000"/>
  <text x="${sx + 20}" y="${sy + 19}" font-size="11" fill="${DIM}" font-weight="600">9:41</text>
  <text x="${sx + sw - 20}" y="${sy + 19}" font-size="11" fill="${DIM}" font-weight="600" text-anchor="end">82%</text>
  <text x="${sx + 20}" y="${sy + 78}" font-size="28" font-weight="700" fill="${INK}" letter-spacing="-0.5">Settings</text>
  <rect x="${sx + 16}" y="${sy + 96}" width="${sw - 32}" height="36" rx="18" fill="#1d2025"/>
  <text x="${sx + 36}" y="${sy + 119}" font-size="12.5" fill="${DIM}">Search settings</text>
  ${rows.map(([t, s, c], i) => {
    const y = rowY0 + i * rowH;
    return `<circle cx="${sx + 34}" cy="${y + 22}" r="14" fill="${c}" fill-opacity="0.22"/><circle cx="${sx + 34}" cy="${y + 22}" r="5" fill="${c}"/>
  <text x="${sx + 60}" y="${y + 19}" font-size="13.5" font-weight="600" fill="${INK}">${esc(t)}</text>
  <text x="${sx + 60}" y="${y + 36}" font-size="11" fill="${DIM}">${esc(s)}</text>`;
  }).join('\n  ')}
  <rect x="${sx + 8}" y="${ty - 2}" width="${sw - 16}" height="${rowH - 4}" rx="14" fill="none" stroke="${Y}" stroke-width="3"/>
  <circle cx="${sx + sw - 44}" cy="${ty + 22}" r="34" fill="${Y}" fill-opacity="0.10"/>
  <circle cx="${sx + sw - 44}" cy="${ty + 22}" r="20" fill="${Y}" fill-opacity="0.22"/>
  <circle cx="${sx + sw - 44}" cy="${ty + 22}" r="8" fill="${Y}"/>
</g>`;

// What you said, above the phone, and what it is doing, beside it.
const bubble = `
<g transform="translate(560 96)">
  <rect width="268" height="58" rx="29" fill="${Y}"/>
  <circle cx="30" cy="29" r="15" fill="#111"/>
  <rect x="26" y="19" width="8" height="13" rx="4" fill="${Y}"/>
  <path d="M23 28 a7 7 0 0 0 14 0" fill="none" stroke="${Y}" stroke-width="2"/>
  <text x="56" y="36" font-size="19" font-weight="700" fill="#111">“Turn on dark mode”</text>
</g>
<path d="M828 140 C 846 150, 852 170, 858 196" fill="none" stroke="${Y}" stroke-width="2" stroke-dasharray="4 6"/>`;

const steps = [
  ['Opening Settings', 'open_app · com.android.settings', 'done'],
  ['Tapping Display', 'tap · 540, 1508', 'now'],
  ['Turning on Dark theme', 'next', 'todo'],
];
const log = `
<g transform="translate(560 300)">
  ${steps.map(([t, s, st], i) => {
    const y = i * 64;
    const dot = st === 'done' ? `<circle cx="16" cy="${y + 20}" r="12" fill="#2bd576"/><path d="M10 ${y + 20} l4 4 l8 -8" stroke="#0b0d10" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`
      : st === 'now' ? `<circle cx="16" cy="${y + 20}" r="12" fill="${Y}"/><text x="16" y="${y + 25}" font-size="13" font-weight="800" fill="#111" text-anchor="middle">${i + 1}</text>`
      : `<circle cx="16" cy="${y + 20}" r="11" fill="none" stroke="${LINE}" stroke-width="2"/><text x="16" y="${y + 25}" font-size="12" font-weight="700" fill="${DIM}" text-anchor="middle">${i + 1}</text>`;
    return `${dot}<text x="40" y="${y + 18}" font-size="16" font-weight="600" fill="${st === 'todo' ? DIM : INK}">${esc(t)}</text><text x="40" y="${y + 38}" font-size="12" fill="${DIM}" font-family="JetBrains Mono, ui-monospace, monospace">${esc(s)}</text>`;
  }).join('\n  ')}
  <path d="M16 34 v20 M16 98 v20" stroke="${LINE}" stroke-width="2"/>
</g>
`;

const left = `
<g transform="translate(72 0)">
  <text x="0" y="128" font-size="15" font-weight="700" fill="${Y}" letter-spacing="2.4">OPEN-SOURCE SKYDIVE FOR ANDROID</text>
  <text x="0" y="236" font-size="104" font-weight="800" fill="${INK}" letter-spacing="-4">Talk.</text>
  <text x="0" y="346" font-size="104" font-weight="800" fill="${Y}" letter-spacing="-4">It taps.</text>
  <text x="2" y="398" font-size="21" fill="${DIM}">Say it, and your phone does it. Nothing to install</text>
  <text x="2" y="426" font-size="21" fill="${DIM}">on the phone. It asks before it sends or pays.</text>
  <rect x="0" y="462" width="372" height="50" rx="12" fill="#15181d" stroke="${LINE}"/>
  <text x="20" y="494" font-size="19" fill="${INK}" font-family="JetBrains Mono, ui-monospace, monospace"><tspan fill="${DIM}">$</tspan> npx github:web3wikis/tapdive</text>
  <text x="2" y="556" font-size="14" fill="${DIM}" letter-spacing="0.3">Gemini (free) · GPT · Groq · Ollama · local · MCP server</text>
</g>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, ui-sans-serif, system-ui, sans-serif">
<defs>
  <pattern id="g" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#14171b" stroke-width="1"/></pattern>
  <radialGradient id="glow" cx="76%" cy="50%" r="45%"><stop offset="0" stop-color="${Y}" stop-opacity="0.10"/><stop offset="1" stop-color="${Y}" stop-opacity="0"/></radialGradient>
</defs>
<rect width="${W}" height="${H}" fill="${BG}"/>
<rect width="${W}" height="${H}" fill="url(#g)"/>
<rect width="${W}" height="${H}" fill="url(#glow)"/>
${left}
${bubble}
${log}
${phone}
</svg>`;

mkdirSync('docs/img', { recursive: true });
writeFileSync('docs/img/hero.svg', svg);
const png = new Resvg(svg, { fitTo: { mode: 'width', value: W * 2 }, font: { loadSystemFonts: true, defaultFontFamily: 'Inter' } }).render().asPng();
writeFileSync('docs/img/hero.png', png);
console.log('wrote docs/img/hero.png');
