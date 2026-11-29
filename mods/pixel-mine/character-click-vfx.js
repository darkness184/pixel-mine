import { DRAG_THRESHOLD_PX } from './world-camera.js';

const COOLDOWN_MS = 400;
const FRAME_MS = 42;

const shapes = {
  bolt: [[2, 0, 3, 2], [1, 2, 3, 2], [2, 4, 2, 2], [0, 6, 2, 2]],
  pulse: [[1, 0, 2, 1], [0, 1, 4, 2], [1, 3, 2, 1]],
  trail: [[6, 0, 4, 1], [3, 1, 6, 2], [0, 3, 5, 1]],
  digital: [[0, 0, 4, 2], [2, 2, 2, 2], [5, 0, 2, 2]],
  petal: [[2, 0, 3, 2], [1, 2, 4, 2], [0, 4, 2, 1]],
  star: [[2, 0, 2, 6], [0, 2, 6, 2], [2, 2, 2, 2]],
  crescent: [[2, 0, 4, 1], [1, 1, 2, 2], [0, 3, 2, 2], [1, 5, 3, 1], [3, 6, 3, 1]],
  butterfly: [[0, 0, 2, 2], [4, 0, 2, 2], [2, 2, 2, 2], [0, 3, 2, 1], [4, 3, 2, 1]],
};

const spray = [
  [-29, -29, -11, -11], [26, -34, 11, -14], [-32, -10, -12, -5],
  [28, -13, 13, -7], [-18, -46, -8, -9], [19, -48, 8, -11],
];

function effect(duration, shape, colors, particles = spray, ring = false) {
  return Object.freeze({ duration, shape, colors, particles, ring });
}

export const CLICK_EFFECTS = Object.freeze({
  thunder: effect(540, 'bolt', ['#BA71FF', '#F2CFFF']),
  golden: effect(620, 'pulse', ['#FBBF24', '#FEF08A'], spray, true),
  amber: effect(490, 'trail', ['#FF914A', '#FFD196'], [
    [17, -14, 10, -8], [21, -24, 13, -10], [26, -32, 14, -11],
    [28, -43, 12, -8], [14, -49, 11, -10],
  ]),
  lavender: effect(550, 'digital', ['#A989FF', '#B4F3F5']),
  sakura: effect(680, 'petal', ['#F58FBD', '#FFE1F3'], [
    [-24, -52, -13, 18], [23, -47, 12, 20], [-29, -33, -4, 15],
    [28, -25, 9, 16], [-23, -14, 0, 11], [20, -10, 10, 8],
  ]),
  'nao-star': effect(600, 'star', ['#FFBD49', '#FFF0AD']),
  'luna-moon': effect(660, 'crescent', ['#91D6FF', '#E7FAFF']),
  'prism-hanfu': effect(640, 'butterfly', [
    '#FF6B8B', '#FF9F43', '#FFD166', '#7AE582', '#38BDF8', '#818CF8', '#C084FC',
  ], [
    [-28, -28, -12, -16], [26, -30, 12, -18], [-31, -12, -11, -12],
    [29, -14, 11, -13], [-17, -45, -7, -14], [18, -46, 8, -15],
  ], true),
});

export class CharacterClickPress {
  begin(key, position) {
    this.press = Number.isFinite(position?.x) && Number.isFinite(position?.y)
      ? { key, x: position.x, y: position.y } : null;
  }

  move(position) {
    if (this.press && position &&
        Math.hypot(position.x - this.press.x, position.y - this.press.y) >= DRAG_THRESHOLD_PX) this.cancel();
  }

  confirm(key) {
    const matches = this.press != null && this.press.key === key;
    this.cancel();
    return matches;
  }

  cancel() { this.press = null; }
}

export class CharacterClickVFX {
  constructor() {
    this.active = new Map();
    this.enabled = false;
  }

  sync({ space, visible, enabled, reducedMotion, workers }) {
    this.enabled = !!visible && !!enabled && !reducedMotion;
    if (space !== this.space || !this.enabled) this.clear();
    this.space = space;
    for (const [key, click] of this.active) {
      if (workers.get(key)?.character?.id !== click.character) this.active.delete(key);
    }
  }

  trigger(key, character, now) {
    const definition = Object.hasOwn(CLICK_EFFECTS, character) ? CLICK_EFFECTS[character] : null;
    const current = this.active.get(key);
    if (!this.enabled || !definition || current && now - current.start < COOLDOWN_MS) return false;
    this.active.set(key, { character, start: now, end: now + definition.duration });
    return true;
  }

  sample(key, now) {
    const click = this.active.get(key);
    if (!click || now >= click.end) return undefined;
    const definition = CLICK_EFFECTS[click.character];
    return { definition, progress: Math.max(0, now - click.start) / definition.duration };
  }

  nextFrameDelay(now) {
    let delay = Infinity;
    for (const click of this.active.values()) delay = Math.min(delay, FRAME_MS, Math.max(0, click.end - now));
    return Number.isFinite(delay) ? delay : null;
  }

  tick(now) {
    if (!this.active.size) return false;
    for (const [key, click] of this.active) if (now >= click.end) this.active.delete(key);
    return true;
  }

  clear() { this.active.clear(); }
  close() { this.clear(); this.enabled = false; }
}

export function projectClickPixels({ definition, progress }, pos, spriteSize) {
  const scale = Math.max(0.42, spriteSize / 62);
  const { particles, colors, shape, ring } = definition;
  const opacity = 0.96 * (1 - progress) ** 1.25;
  const travel = 1 - (1 - progress) ** 2;
  const facing = shape === 'trail' && pos.facing === 'left' ? -1 : 1;
  const pixels = [];
  const pixel = (x, y, w, h, color, alpha = opacity) => ({
    x: Math.round(pos.screenX + x * scale), y: Math.round(pos.screenY + y * scale),
    w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)), color, opacity: alpha,
  });
  const palette = Array.isArray(colors) && colors.length > 0 ? colors : ['#F5F0FF'];
  const colorAt = n => palette[n % palette.length];
  for (const [index, [x, y, dx, dy]] of particles.entries()) {
    const px = x + dx * travel;
    const py = y + dy * travel;
    for (const [i, [ox, oy, w, h]] of shapes[shape].entries()) {
      pixels.push(pixel((px + ox) * facing - (facing < 0 ? w : 0), py + oy, w, h, colorAt(index + i)));
    }
  }
  if (ring) {
    const rx = 11 + 16 * travel;
    const ry = 3 + 5 * travel;
    for (const [ri, [x, y]] of [[-1, 0], [-.65, -.8], [.65, -.8], [1, 0], [.65, .8], [-.65, .8]].entries()) {
      pixels.push(pixel(x * rx - 2, y * ry - 1, 4, 2, palette.length > 2 ? colorAt(ri) : palette[0], opacity * 0.65));
    }
  }
  return pixels;
}
