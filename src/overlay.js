// The arrow and spotlight drawn over the frozen photo. Pure geometry plus an
// SVG string, so the same code draws in the app, in tests and in the README
// images. The SVG's viewBox is the photo's own pixel size and both use
// "contain" fitting, so model coordinates land on the photo without any maths
// in the page.

const DIRS = [
  [0, 1], [0, -1], [1, 0], [-1, 0], // below, above, right, left
  [0.7071, 0.7071], [-0.7071, 0.7071], [0.7071, -0.7071], [-0.7071, -0.7071],
];

/**
 * Where to put the arrow for a target box.
 * The tail goes where there is most room, preferring "from below" because the
 * instruction card sits at the bottom of the phone screen.
 */
export function arrowGeometry(W, H, box) {
  const [x1, y1, x2, y2] = box;
  const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
  const bw = x2 - x1, bh = y2 - y1;
  const m = Math.min(W, H);
  const len = m * 0.2;
  const pad = m * 0.04;
  let best = null;
  DIRS.forEach(([dx, dy], i) => {
    // Distance from the centre to the box edge along this direction.
    const ex = dx ? (bw / 2) / Math.abs(dx) : Infinity;
    const ey = dy ? (bh / 2) / Math.abs(dy) : Infinity;
    const edge = Math.min(ex, ey);
    const gap = m * 0.025;
    const head = [cx + dx * (edge + gap), cy + dy * (edge + gap)];
    const tail = [head[0] + dx * len, head[1] + dy * len];
    const inside = tail[0] > pad && tail[0] < W - pad && tail[1] > pad && tail[1] < H - pad;
    const room = Math.min(tail[0], W - tail[0], tail[1], H - tail[1]);
    const score = (inside ? 1000 : 0) + room * 0.02 - i * 0.5;
    if (!best || score > best.score) best = { score, head, tail, dir: [dx, dy] };
  });
  return {
    center: [cx, cy],
    box: [x1, y1, x2, y2],
    head: best.head,
    tail: best.tail,
    dir: best.dir,
    stroke: Math.max(4, m * 0.012),
    radius: Math.max(bw, bh) / 2 + m * 0.02,
  };
}

const f = (n) => Math.round(n * 10) / 10;

/** An SVG document (string) sized to the photo, with spotlight, ring and arrow. */
export function overlaySVG(W, H, step, { accent = '#ffd400', ink = '#111', good = '#2bd576' } = {}) {
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="xMidYMid meet">`;
  if (!step?.box) return `${open}</svg>`;
  const g = arrowGeometry(W, H, step.box);
  const [x1, y1, x2, y2] = g.box;
  const r = Math.min(W, H) * 0.02;
  const s = g.stroke;
  const [hx, hy] = g.head, [tx, ty] = g.tail, [dx, dy] = g.dir;
  // Arrowhead: tip at the head, base a little way back toward the tail.
  const hl = s * 3.4, hw = s * 2.6;
  const bx = hx + dx * hl, by = hy + dy * hl; // base of the head, toward the tail
  const px = -dy, py = dx; // perpendicular
  const tri = `${f(hx)},${f(hy)} ${f(bx + px * hw)},${f(by + py * hw)} ${f(bx - px * hw)},${f(by - py * hw)}`;
  const shaft = `M${f(tx)},${f(ty)} L${f(bx)},${f(by)}`;
  const pad = Math.min(W, H) * 0.012;
  const done = step.status === 'done';
  const color = done ? good : accent;
  // A finished task gets a green box and a tick instead of an arrow.
  const cs = s * 5.5;
  const right = x2 + pad + cs * 1.3;
  const cx0 = right < W - cs * 1.1 ? right : Math.max(cs * 1.1, x1 - pad - cs * 1.3);
  const cy0 = g.center[1];
  const tick = `<g class="os-done"><circle cx="${f(cx0)}" cy="${f(cy0)}" r="${f(cs)}" fill="${good}" stroke="${ink}" stroke-width="${f(s * 0.6)}"/><path d="M${f(cx0 - cs * 0.45)},${f(cy0 + cs * 0.02)} L${f(cx0 - cs * 0.1)},${f(cy0 + cs * 0.38)} L${f(cx0 + cs * 0.5)},${f(cy0 - cs * 0.35)}" fill="none" stroke="${ink}" stroke-width="${f(s * 1.1)}" stroke-linecap="round" stroke-linejoin="round"/></g>`;
  return `${open}
<defs><mask id="os-spot"><rect width="${W}" height="${H}" fill="#fff"/><rect x="${f(x1 - pad)}" y="${f(y1 - pad)}" width="${f(x2 - x1 + 2 * pad)}" height="${f(y2 - y1 + 2 * pad)}" rx="${f(r)}" fill="#000"/></mask></defs>
<rect class="os-dim" width="${W}" height="${H}" fill="#000" fill-opacity="0.38" mask="url(#os-spot)"/>
<rect class="os-box" x="${f(x1 - pad)}" y="${f(y1 - pad)}" width="${f(x2 - x1 + 2 * pad)}" height="${f(y2 - y1 + 2 * pad)}" rx="${f(r)}" fill="none" stroke="${color}" stroke-width="${f(s * 0.7)}"/>
<rect class="os-ring" x="${f(x1 - pad)}" y="${f(y1 - pad)}" width="${f(x2 - x1 + 2 * pad)}" height="${f(y2 - y1 + 2 * pad)}" rx="${f(r)}" fill="none" stroke="${color}" stroke-width="${f(s * 0.5)}" opacity="0"><animate attributeName="stroke-width" values="${f(s * 0.5)};${f(s * 4)}" dur="1.2s" repeatCount="indefinite"/><animate attributeName="opacity" values="0.8;0" dur="1.2s" repeatCount="indefinite"/></rect>
${done ? tick : `<g class="os-arrow" style="--nx:${f(-dx * s * 2.5)}px;--ny:${f(-dy * s * 2.5)}px" stroke-linecap="round" stroke-linejoin="round">
<path d="${shaft}" stroke="${ink}" stroke-width="${f(s * 1.9)}" fill="none"/>
<polygon points="${tri}" fill="${ink}" stroke="${ink}" stroke-width="${f(s * 0.9)}"/>
<path d="${shaft}" stroke="${accent}" stroke-width="${f(s)}" fill="none"/>
<polygon points="${tri}" fill="${accent}"/>
</g>`}
</svg>`;
}
