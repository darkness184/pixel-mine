// Ambient Sakura effects: petals, sparkles, lantern flicker, moonlight.
// GPUI-native, low CPU ~10 FPS, bounded particles, theme-aware.
import { div } from 'gpui-kit';

export const AMBIENT_KEY = 'pixel-mine.ambient.enabled';
export const PETAL_COLORS = ['#F29AC7', '#FFABCA', '#FFCF9F', '#F5F0FF', '#F29AC7'];
const SPARKLE_COLORS = ['#F5F0FF', '#FFCF9F', '#F29AC7'];
const MAX_PETALS = 12;
const MIN_PETALS = 6;
const MAX_SPARKLES = 3;
const PETAL_SIZES = [3, 4, 5];

function mulberry32(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }

export function isSakuraTheme(t) {
  if (!t || !t.chrome) return false;
  // Pixel Mine is Sakura Night; other themes (classic/thunder/shipped) are not.
  // Use chrome as stable discriminator: Sakura Night uses deep plum #171326.
  return String(t.chrome).toLowerCase() === '#171326';
}

export class AmbientController {
  constructor({ enabled = true, reducedMotion = false, isSakura = true, seed = 1, width = 380, height = 520 } = {}) {
    this.enabled = enabled;
    this.reducedMotion = reducedMotion;
    this.isSakura = isSakura;
    this.visible = true;
    this.seed = seed >>> 0;
    this.prng = mulberry32(this.seed);
    this.width = width;
    this.height = height;
    this.time = 0;
    this.petals = [];
    this.sparkles = [];
    this.flicker = 0.92;
    this.moonOpacity = 0.045;
    this._spawnAccum = 0;
    if (this.shouldRun()) this.ensurePetals();
  }

  setEnabled(v) {
    const next = !!v;
    if (this.enabled === next) return false;
    this.enabled = next;
    if (!next) {
      this.petals = [];
      this.sparkles = [];
    } else if (this.shouldRun()) {
      this.ensurePetals();
    }
    return true;
  }

  setReducedMotion(v) {
    const next = !!v;
    if (this.reducedMotion === next) return false;
    this.reducedMotion = next;
    if (next) {
      this.petals = [];
      this.sparkles = [];
    } else if (this.shouldRun()) {
      this.ensurePetals();
    }
    return true;
  }

  setSakura(v) {
    const next = !!v;
    if (this.isSakura === next) return false;
    this.isSakura = next;
    if (!next) {
      this.petals = [];
      this.sparkles = [];
    } else if (this.shouldRun()) {
      this.ensurePetals();
    }
    return true;
  }

  setVisible(v) {
    const next = !!v;
    if (this.visible === next) return false;
    this.visible = next;
    // when hidden, keep particles but stop ticking (caller checks shouldRun)
    return true;
  }

  setSize(w, h) {
    this.width = w;
    this.height = h;
  }

  shouldRun() {
    return this.enabled && !this.reducedMotion && this.isSakura && this.visible;
  }

  shouldRender() {
    return this.shouldRun();
  }

  ensurePetals() {
    if (!this.shouldRun()) return;
    const target = MIN_PETALS + Math.floor(this.prng() * (MAX_PETALS - MIN_PETALS + 1));
    // fill to target with random y distribution
    while (this.petals.length < target) {
      this.petals.push(this.spawnPetal(false));
    }
    // trim excess
    if (this.petals.length > MAX_PETALS) this.petals.length = MAX_PETALS;
  }

  spawnPetal(fromTop = true) {
    const x = this.prng() * 100; // percent
    const y = fromTop ? -8 - this.prng() * 12 : this.prng() * 95;
    const size = PETAL_SIZES[Math.floor(this.prng() * PETAL_SIZES.length)];
    const color = PETAL_COLORS[Math.floor(this.prng() * PETAL_COLORS.length)];
    const vy = 14 + this.prng() * 22; // px per second (slow)
    const vx = (this.prng() - 0.5) * 10;
    const wobblePhase = this.prng() * Math.PI * 2;
    const wobbleSpeed = 0.0009 + this.prng() * 0.0016;
    const wobbleAmp = 1.2 + this.prng() * 2.8;
    const opacity = 0.62 + this.prng() * 0.36;
    const rot = this.prng() * 360;
    const rotSpeed = (this.prng() - 0.5) * 18;
    return { x, y, size, color, vy, vx, wobblePhase, wobbleSpeed, wobbleAmp, opacity, rot, rotSpeed };
  }

  spawnSparkle() {
    const x = 6 + this.prng() * 88;
    const y = 8 + this.prng() * 42; // keep sparkles near top/moon area, not over controls
    const size = 2 + (this.prng() > 0.7 ? 1 : 0);
    const color = SPARKLE_COLORS[Math.floor(this.prng() * SPARKLE_COLORS.length)];
    const life = 1400 + this.prng() * 1400;
    const twinkleSpeed = 0.003 + this.prng() * 0.004;
    const phase = this.prng() * Math.PI * 2;
    return { x, y, size, color, life, maxLife: life, twinkleSpeed, phase };
  }

  tick(dtMs) {
    if (!Number.isFinite(dtMs) || dtMs <= 0) return false;
    if (!this.shouldRun()) return false;
    this.time += dtMs;
    let changed = false;

    // Petals: move and recycle
    for (let i = 0; i < this.petals.length; i++) {
      const p = this.petals[i];
      const dtSec = dtMs / 1000;
      p.y += p.vy * dtSec;
      // horizontal drift + wobble
      p.x += p.vx * dtSec + Math.sin(this.time * p.wobbleSpeed + p.wobblePhase) * p.wobbleAmp * dtSec;
      p.rot += p.rotSpeed * dtSec;
      // clamp x wrap gently
      if (p.x < -5) p.x = 102;
      if (p.x > 105) p.x = -2;
      if (p.y > 106) {
        // recycle to top with fresh attributes to avoid repetition
        const fresh = this.spawnPetal(true);
        // keep some horizontal continuity? no, fresh random x
        this.petals[i] = fresh;
        changed = true;
      } else {
        changed = true;
      }
    }

    // Ensure bounded count: if too few (e.g., after resize), top up; if too many, trim
    if (this.petals.length < MIN_PETALS) {
      this.ensurePetals();
      changed = true;
    }
    if (this.petals.length > MAX_PETALS) {
      this.petals.length = MAX_PETALS;
      changed = true;
    }

    // Sparkles: low density, limited lifetime, occasional spawn
    this._spawnAccum += dtMs;
    // probabilistic spawn ~0.9 per second max, but cap 3
    if (this.sparkles.length < MAX_SPARKLES && this._spawnAccum > 420) {
      if (this.prng() < 0.38) {
        this.sparkles.push(this.spawnSparkle());
        changed = true;
      }
      this._spawnAccum = 0;
    }
    // age sparkles
    for (let i = this.sparkles.length - 1; i >= 0; i--) {
      const s = this.sparkles[i];
      s.life -= dtMs;
      if (s.life <= 0) {
        this.sparkles.splice(i, 1);
        changed = true;
      } else {
        changed = true;
      }
    }

    // Lantern flicker: slow natural variation 0.84-0.98, avoid flashing
    const base = 0.88 + Math.sin(this.time * 0.0011) * 0.045 + Math.sin(this.time * 0.0027 + 1.7) * 0.025;
    const jitter = (this.prng() - 0.5) * 0.018;
    this.flicker = clamp(base + jitter, 0.82, 0.98);
    // subtle moon shimmer 0.04-0.06
    this.moonOpacity = 0.045 + Math.sin(this.time * 0.00055) * 0.012;
    changed = true;
    return changed;
  }

  // For testing: allow injecting prng deterministic steps
  petalCount() { return this.petals.length; }
  sparkleCount() { return this.sparkles.length; }

  snapshot() {
    return {
      enabled: this.enabled, reducedMotion: this.reducedMotion, isSakura: this.isSakura,
      visible: this.visible, seed: this.seed, time: this.time,
      petals: this.petals.map(p => ({ ...p })), sparkles: this.sparkles.map(s => ({ ...s })),
      flicker: this.flicker, moonOpacity: this.moonOpacity,
    };
  }

  reset() {
    this.petals = [];
    this.sparkles = [];
    this.time = 0;
    this.flicker = 0.92;
    this.moonOpacity = 0.045;
    this._spawnAccum = 0;
    this.prng = mulberry32(this.seed);
  }
}

// Rendering helpers: pure GPUI div compositions, no pointer handlers, behind content.
export function ambientOverlay(controller, t, { showLantern = true } = {}) {
  if (!controller.shouldRender()) return null;
  const moon = div().absolute().inset_0().overflow_hidden()
    .child(div().absolute().top(0).left(0).right(0).h(88).opacity(controller.moonOpacity).bg('#F5F0FF'));
  const petals = controller.petals.map((p, i) => {
    const fade = p.y > 82 ? Math.max(0, 1 - (p.y - 82) / 24) : 1;
    const opacity = p.opacity * fade * 0.92;
    // small pixel petal: use rounded square + slight rotation via opacity variation
    return div().absolute()
      .left(`${p.x}%`).top(`${p.y}%`)
      .w(p.size).h(p.size).rounded(1).bg(p.color).opacity(opacity);
  });
  const sparkles = controller.sparkles.map((s, i) => {
    const lifeFrac = s.life / s.maxLife;
    const tw = 0.5 + 0.5 * Math.sin(controller.time * s.twinkleSpeed + s.phase);
    const opacity = 0.22 + tw * 0.55 * lifeFrac;
    return div().absolute()
      .left(`${s.x}%`).top(`${s.y}%`)
      .w(s.size).h(s.size).rounded_full().bg(s.color).opacity(opacity);
  });
  // Lantern glow near center of shelf (entrance). Position approx 46% from left, 36px from top of mine area.
  // We place it as absolute within overlay; entrance itself will also show shelf image behind.
  const lanternGlow = div().absolute()
    .left('46%').top(54).w(18).h(24).rounded(4).bg('#FFBE73').opacity(controller.flicker * 0.22);
  const lanternCore = div().absolute()
    .left('46%').top(58).w(10).h(14).rounded(2).bg('#FFBE73').opacity(controller.flicker * 0.38);
  return div().absolute().inset_0().overflow_hidden()
    .children([moon, ...petals, ...sparkles])
    .when(showLantern, el => el.children([lanternGlow, lanternCore]));
}
