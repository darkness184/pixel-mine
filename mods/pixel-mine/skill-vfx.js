export const SKILL_VFX_KEY = 'pixel-mine.skill-vfx.enabled';
const STORM_PRIMARY = '#38BDF8';
const STORM_HIGHLIGHT = '#BAE6FD';
const STORM_SHADOW = '#0C2D48';
const STORM_SECONDARY = '#7DD3FC';
const RELEASE_START = 0.34;
const IMPACT_START = 0.67;

function pixel(x, y, w, h, color, opacity = 1, back = false) {
  return { x, y, w, h, color, opacity, back };
}

function ring(radius, color, opacity) {
  return [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]]
    .map(([x, y]) => {
      const step = x && y ? Math.round(radius * 0.7) : radius;
      return pixel(41 + x * step, 42 + y * step, x ? 2 : 5, y ? 2 : 4, color, opacity);
    });
}

const bolts = [
  [4, 31, 15, 3], [15, 31, 4, 12], [16, 40, 11, 3], [24, 41, 3, 9],
  [72, 55, 10, 3], [70, 44, 4, 13], [58, 43, 15, 3], [57, 34, 3, 10],
];

function thunderSkill(progress) {
  if (progress < RELEASE_START) {
    const drift = Math.floor(progress * 13);
    return { phase: 'charge', pieces: [
      pixel(19 + drift, 47 - drift, 4, 3, STORM_SHADOW), pixel(22 + drift, 45 - drift, 2, 5, STORM_PRIMARY, 0.75),
      pixel(63 - drift, 53 - drift, 4, 3, STORM_SHADOW), pixel(64 - drift, 51 - drift, 2, 5, STORM_PRIMARY, 0.8),
      pixel(31, 58 - drift, 2, 2, STORM_HIGHLIGHT, 0.75), pixel(55 - drift, 59, 2, 3, STORM_SECONDARY, 0.7),
    ] };
  }
  if (progress < IMPACT_START) {
    const sweep = (progress - RELEASE_START) / 0.33;
    return { phase: 'release', pieces: [
      ...bolts.map(([x, y, w, h]) => pixel(x, y, w + 1, h + 1, STORM_SHADOW, 0.88, true)),
      ...bolts.map(([x, y, w, h], index) => pixel(x + 1, y + 1, Math.max(1, w - 1),
        Math.max(1, h - 1), index % 2 ? STORM_HIGHLIGHT : STORM_PRIMARY, 0.95 - sweep * 0.25)),
      ...ring(19 + Math.round(13 * sweep), STORM_SECONDARY, 0.8 - sweep * 0.45),
    ] };
  }
  const spread = (progress - IMPACT_START) / 0.33;
  const distance = Math.round(8 * spread);
  return { phase: 'impact', pieces: [
    ...ring(25 + distance, STORM_SECONDARY, 0.72 * (1 - spread)),
    pixel(19 - distance, 59 + distance, 2, 4, STORM_HIGHLIGHT, 1 - spread),
    pixel(62 + distance, 54 + distance, 2, 4, STORM_HIGHLIGHT, 1 - spread),
    pixel(32 - distance, 31 - distance, 3, 2, STORM_PRIMARY, 1 - spread),
    pixel(54 + distance, 26 - distance, 3, 2, STORM_PRIMARY, 1 - spread),
  ] };
}

function stagedSkill({ charge, release, impact }) {
  return progress => {
    if (progress < RELEASE_START) return { phase: 'charge', pieces: charge(progress / RELEASE_START) };
    if (progress < IMPACT_START) {
      return { phase: 'release', pieces: release((progress - RELEASE_START) / (IMPACT_START - RELEASE_START)) };
    }
    return { phase: 'impact', pieces: impact((progress - IMPACT_START) / (1 - IMPACT_START)) };
  };
}

const GOLD = '#FFC33F';
const GOLD_LIGHT = '#FFF3A1';
const ORANGE = '#F77727';
const AMBER_LIGHT = '#FFD284';
const energySources = [[15, 58], [24, 68], [32, 61], [53, 64], [61, 69], [70, 55]];
const rays = [[-1, 0], [-0.7, -0.7], [0, -1], [0.7, -0.7], [1, 0], [0.7, 0.7], [-0.7, 0.7]];
const bladeTrail = [[43, 40, 12, 2], [53, 42, 12, 3], [63, 45, 9, 3], [70, 48, 7, 4],
  [74, 52, 5, 6], [71, 58, 6, 4], [65, 62, 8, 4], [58, 66, 9, 3]];

const golden = {
  skill: stagedSkill({
    charge: t => [
      ...ring(30 - Math.round(8 * t), GOLD, 0.25 + 0.42 * t),
      ...energySources.map(([x, y], i) => pixel(x + Math.round((41 - x) * t * 0.35),
        y - Math.round(t * (10 + i)), 2, 3, i % 2 ? GOLD : GOLD_LIGHT, 0.48 + 0.45 * t)),
    ],
    release: t => {
      const radius = 26 + Math.round(10 * t);
      const fade = 1 - t * 0.55;
      return [
        ...ring(radius, GOLD, fade),
        ...ring(radius - 6, GOLD_LIGHT, fade * 0.8),
        ...rays.map(([x, y]) => pixel(41 + Math.round(x * radius) - 2, 42 + Math.round(y * radius) - 2,
          y ? 4 : 7, x ? 3 : 7, GOLD_LIGHT, fade)),
        pixel(38, 45, 8, 2, GOLD_LIGHT, 0.86 * (1 - t) ** 2),
      ];
    },
    impact: t => [
      ...ring(29 - Math.round(t * 9), GOLD, 0.66 * (1 - t)),
      ...rays.map(([x, y], i) => pixel(41 + Math.round(x * (28 + 10 * t)), 42 + Math.round(y * (27 + 9 * t)),
        2, i % 2 ? 2 : 3, GOLD_LIGHT, 0.85 * (1 - t))),
    ],
  }),
  happy: t => ({
    phase: 'victory',
    pieces: [
      ...ring(23 + Math.round(8 * t), GOLD, 0.79 * (1 - t)),
      ...energySources.map(([x, y], i) => pixel(x, y - Math.round(t * (17 + i)), 2, 3, GOLD_LIGHT, 0.89 * (1 - t))),
    ],
  }),
};

const amber = {
  skill: stagedSkill({
    charge: t => {
      const drift = Math.round(t * 5);
      return [
        pixel(57, 64, 12, 2, ORANGE, 0.5 + 0.4 * t, true),
        pixel(63, 64, 5, 1, AMBER_LIGHT, 0.47 + 0.5 * t),
        pixel(70 - drift, 58 + drift, 2, 2, AMBER_LIGHT, 0.8),
        pixel(77 - drift, 68, 2, 2, ORANGE, 0.85),
        pixel(64, 73 - drift, 2, 2, AMBER_LIGHT, 0.75),
      ];
    },
    release: t => {
      const fall = Math.round(5 * t);
      const spread = Math.round(12 * t);
      return [
        ...bladeTrail.map(([x, y, w, h]) => pixel(x, y + fall, w + 2, h + 1, ORANGE, 0.85 - 0.35 * t, true)),
        ...bladeTrail.map(([x, y, w, h]) => pixel(x + 1, y + fall + 1, w - 1, Math.max(1, h - 2),
          AMBER_LIGHT, 0.98 - 0.45 * t)),
        pixel(52 - spread, 74, 13 + spread * 2, 1, ORANGE, 0.85 - 0.36 * t),
        pixel(59 - spread, 73, 9 + spread, 1, AMBER_LIGHT, 0.9 - 0.38 * t),
      ];
    },
    impact: t => [
      pixel(54 - Math.round(11 * t), 74, 20 + Math.round(7 * t), 1, ORANGE, 0.8 * (1 - t)),
      ...[47, 54, 61, 67, 73, 78].map((x, i) => pixel(x + Math.round((i - 2) * t),
        73 - (i % 3) * 2 - Math.round(t * (5 + i)), i % 2 ? 2 : 3, 2,
        i % 2 ? ORANGE : AMBER_LIGHT, 0.94 * (1 - t))),
    ],
  }),
  happy: t => ({
    phase: 'victory',
    pieces: [
      pixel(57, 62, 12, 3, ORANGE, 0.82 * (1 - t), true),
      pixel(59, 62, 8, 1, AMBER_LIGHT, 0.96 * (1 - t)),
      ...[21, 29, 36, 53, 63, 72].map((x, i) => pixel(x, 71 - (i % 3) * 6 - Math.round(t * (12 + i)),
        2, i % 2 ? 3 : 2, i % 2 ? ORANGE : AMBER_LIGHT, 0.92 * (1 - t))),
    ],
  }),
};

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

const LAVENDER_PINK = '#EC77CF';
const LAVENDER_VIOLET = '#B77BEE';
const LAVENDER_LIGHT = '#FFD8F5';
const LAVENDER_DEEP = '#5E2B88';
const lavenderSources = [[8, 34], [10, 64], [24, 73], [75, 32], [76, 64], [64, 73]];
const lavenderFragments = [
  [18, 22, -7, -6, 3, LAVENDER_LIGHT, false],
  [12, 39, -8, -3, 3, LAVENDER_PINK, false],
  [14, 55, -8, 2, 3, LAVENDER_VIOLET, false],
  [22, 68, -5, 5, 3, LAVENDER_PINK, false],
  [36, 73, -2, 5, 3, LAVENDER_LIGHT, false],
  [54, 73, 2, 5, 3, LAVENDER_VIOLET, false],
  [68, 67, 6, 4, 3, LAVENDER_PINK, false],
  [75, 53, 5, 1, 3, LAVENDER_LIGHT, false],
  [74, 37, 6, -4, 3, LAVENDER_VIOLET, false],
  [67, 22, 6, -6, 3, LAVENDER_PINK, false],
  [8, 48, -6, 0, 2, LAVENDER_LIGHT, false],
  [78, 45, 3, -2, 2, LAVENDER_PINK, false],
  [28, 16, -5, -5, 2, LAVENDER_VIOLET, false],
  [58, 15, 5, -5, 2, LAVENDER_LIGHT, false],
];

const lavender = {
  skill: stagedSkill({
    charge: t => [
      pixel(40, 46, 24, 3, LAVENDER_DEEP, 0.78 + 0.18 * t, true),
      pixel(42, 46, 20, 2, LAVENDER_LIGHT, 0.7 + 0.25 * t, true),
      pixel(38, 46, 3, 5, LAVENDER_PINK, 0.85 + 0.15 * t),
      pixel(63, 46, 3, 5, LAVENDER_PINK, 0.85 + 0.15 * t),
      pixel(8, 48, 7, 2, LAVENDER_VIOLET, 0.88 + 0.12 * t),
      pixel(6, 51, 3, 5, LAVENDER_LIGHT, 0.88 + 0.12 * t),
      pixel(9, 56, 7, 2, LAVENDER_PINK, 0.88 + 0.12 * t),
      pixel(68, 46, 7, 2, LAVENDER_VIOLET, 0.88 + 0.12 * t),
      pixel(74, 49, 3, 5, LAVENDER_LIGHT, 0.88 + 0.12 * t),
      pixel(67, 54, 7, 2, LAVENDER_PINK, 0.88 + 0.12 * t),
      ...lavenderSources.map(([x, y], i) => pixel(
        x + Math.round((52 - x) * t * 0.35),
        y + Math.round((58 - y) * t * 0.35),
        3, 3, i % 2 ? LAVENDER_LIGHT : LAVENDER_PINK, 0.72 + 0.25 * t,
      )),
    ],
    release: t => {
      const rx = 22 + Math.round(8 * t);
      const ry = 11 + Math.round(4 * t);
      const fade = 0.98 - 0.24 * t;
      const cx = Math.round(rx * 0.85);
      const cy = Math.round(ry * 0.85);
      return [
        pixel(43, 58 - ry, 18, 2, LAVENDER_LIGHT, fade, true),
        pixel(42, 58 + ry, 20, 2, LAVENDER_VIOLET, fade),
        pixel(45, 58 + ry, 14, 1, LAVENDER_LIGHT, fade),
        pixel(52 - rx, 51, 3, 12, LAVENDER_PINK, fade),
        pixel(52 + rx - 3, 51, 3, 12, LAVENDER_PINK, fade),
        pixel(52 - cx, 58 - cy, 4, 2, LAVENDER_LIGHT, fade, true),
        pixel(52 + cx - 4, 58 - cy, 4, 2, LAVENDER_LIGHT, fade, true),
        pixel(52 - cx, 58 + cy, 4, 2, LAVENDER_LIGHT, fade),
        pixel(52 + cx - 4, 58 + cy, 4, 2, LAVENDER_LIGHT, fade),
        pixel(12 - Math.round(8 * t), 46, 6, 2, LAVENDER_PINK, fade),
        pixel(9 - Math.round(6 * t), 50, 3, 5, LAVENDER_LIGHT, fade),
        pixel(68 + Math.round(7 * t), 44, 6, 2, LAVENDER_PINK, fade),
        pixel(74 + Math.round(5 * t), 48, 3, 5, LAVENDER_LIGHT, fade),
        pixel(16 - Math.round(8 * t), 24 - Math.round(6 * t), 6, 2, LAVENDER_VIOLET, fade),
        pixel(64 + Math.round(8 * t), 22 - Math.round(6 * t), 6, 2, LAVENDER_VIOLET, fade),
        pixel(27 - Math.round(6 * t), 57, 7, 3, LAVENDER_LIGHT, fade),
        pixel(66 + Math.round(6 * t), 57, 7, 3, LAVENDER_LIGHT, fade),
      ];
    },
    impact: t => lavenderFragments.map(([x, y, dx, dy, size, color, back]) =>
      pixel(x + Math.round(dx * t), y + Math.round(dy * t), size, size, color, 0.96 * (1 - t), back)),
  }),
  happy: t => {
    const fade = 1 - t;
    const rise = Math.round(8 * t);
    return {
      phase: 'victory',
      pieces: [
        pixel(65, 12, 15, 13, LAVENDER_DEEP, 0.92 * fade),
        pixel(65, 12, 15, 2, LAVENDER_VIOLET, 0.96 * fade),
        pixel(65, 23, 15, 2, LAVENDER_VIOLET, 0.96 * fade),
        pixel(68, 18, 2, 3, LAVENDER_LIGHT, 0.98 * fade),
        pixel(70, 20, 2, 2, LAVENDER_LIGHT, 0.98 * fade),
        pixel(72, 16, 4, 2, LAVENDER_LIGHT, 0.98 * fade),
        pixel(8, 38 - rise, 3, 2, LAVENDER_PINK, 0.95 * fade),
        pixel(11, 35 - rise, 2, 3, LAVENDER_LIGHT, 0.98 * fade),
        pixel(13, 38 - rise, 3, 2, LAVENDER_PINK, 0.95 * fade),
        pixel(69, 44 - rise, 3, 2, LAVENDER_PINK, 0.95 * fade),
        pixel(72, 41 - rise, 2, 3, LAVENDER_LIGHT, 0.98 * fade),
        pixel(74, 44 - rise, 3, 2, LAVENDER_PINK, 0.95 * fade),
        pixel(6, 58 - rise, 3, 3, LAVENDER_VIOLET, 0.92 * fade),
        pixel(16, 22 - rise, 3, 3, LAVENDER_LIGHT, 0.92 * fade),
        pixel(71, 60 - rise, 3, 3, LAVENDER_VIOLET, 0.92 * fade),
      ],
    };
  },
};

const SAKURA_ROSE = '#E85E96';
const SAKURA_PINK = '#F29AC7';
const SAKURA_LIGHT = '#FFE3F1';
const SAKURA_DEEP = '#C94A82';
const sakuraPalette = [SAKURA_PINK, SAKURA_ROSE, SAKURA_LIGHT];
const sakuraSparkles = [[14, 22], [30, 12], [58, 12], [72, 22]];
const sakuraShower = [[6, 24], [12, 40], [16, 56], [30, 14], [56, 14], [70, 28], [74, 48]];

const sakura = {
  skill: stagedSkill({
    charge: t => [
      ...Array.from({ length: 8 }, (_, i) => {
        const angle = i * (Math.PI / 4);
        const rx = 16 + Math.round(9 * t);
        return pixel(
          44 + Math.round(Math.cos(angle) * rx) - 2,
          69 + Math.round(Math.sin(angle) * 4) - 1,
          4, 2, i % 2 ? SAKURA_LIGHT : SAKURA_ROSE, 0.65 + 0.35 * t, Math.sin(angle) < 0,
        );
      }),
      ...Array.from({ length: 6 }, (_, i) => {
        const theta = i * (Math.PI / 3) + t * 0.8;
        const radius = Math.round(18 * (1 - 0.45 * t));
        return pixel(
          64 + Math.round(Math.cos(theta) * radius) - 1,
          42 + Math.round(Math.sin(theta) * radius * 0.85) - 1,
          i % 2 ? 4 : 3, i % 2 ? 3 : 3, sakuraPalette[i % 3], 0.72 + 0.25 * t,
        );
      }),
      pixel(62, 40, 4, 3, SAKURA_LIGHT, 0.75 + 0.24 * t),
      pixel(66, 36, 3, 2, SAKURA_LIGHT, 0.7 + 0.28 * t),
      pixel(59, 43, 3, 3, SAKURA_ROSE, 0.72 + 0.25 * t),
    ],
    release: t => {
      const petals = Array.from({ length: 10 }, (_, i) => {
        const theta = i * (Math.PI / 5) + t * 1.65;
        const radius = 22 + Math.round((13 + (i % 2) * 3) * t);
        const x = clamp(44 + Math.round(Math.cos(theta) * radius) - 2, 2, 78);
        const y = clamp(43 + Math.round(Math.sin(theta) * radius * 0.82) - 1, 8, 72);
        return pixel(x, y, i % 2 ? 4 : 3, i % 2 ? 3 : 2, sakuraPalette[i % 3], 0.98 - 0.18 * t,
          Math.sin(theta) < -0.35 && radius < 25);
      });
      const wave = Array.from({ length: 5 }, (_, k) => {
        const angle = k * (2 * Math.PI / 5) - Math.PI / 2 + t * 0.35;
        const radius = 21 + Math.round(11 * t);
        const x = clamp(44 + Math.round(Math.cos(angle) * radius) - 2, 2, 78);
        const y = clamp(43 + Math.round(Math.sin(angle) * radius * 0.85) - 1, 8, 72);
        return pixel(x, y, 4, 3, k % 2 ? SAKURA_ROSE : SAKURA_LIGHT, 0.95 - 0.25 * t);
      });
      return [
        ...petals,
        ...wave,
        pixel(62, 40, 4, 3, SAKURA_LIGHT, 0.98 - 0.25 * t),
        pixel(59, 37, 3, 2, SAKURA_ROSE, 0.92 - 0.25 * t),
        pixel(66, 43, 3, 2, SAKURA_PINK, 0.92 - 0.25 * t),
      ];
    },
    impact: t => {
      const fade = 1 - t;
      return [
        ...Array.from({ length: 8 }, (_, i) => {
          const theta = i * (Math.PI / 4) + 1.65 + t * 0.7;
          const radius = 30 + Math.round(7 * t);
          const x = clamp(44 + Math.round(Math.cos(theta) * radius) - 2, 2, 78);
          const y = clamp(43 + Math.round(Math.sin(theta) * radius * 0.82) - 1, 8, 72);
          return pixel(x, y, i % 2 ? 4 : 3, i % 2 ? 3 : 2, sakuraPalette[i % 3], 0.95 * fade);
        }),
        ...Array.from({ length: 6 }, (_, i) => {
          const angle = i * (Math.PI / 3) + t * 0.2;
          return pixel(
            44 + Math.round(Math.cos(angle) * (24 + Math.round(5 * t))) - 2,
            69 + Math.round(Math.sin(angle) * 4) - 1,
            4, 2, i % 2 ? SAKURA_PINK : SAKURA_DEEP, 0.85 * fade, Math.sin(angle) < 0,
          );
        }),
        ...sakuraSparkles.map(([x, y]) => pixel(x, y - Math.round(4 * t), 3, 2, SAKURA_LIGHT, 0.95 * fade)),
      ];
    },
  }),
  happy: t => {
    const fade = 1 - t;
    return {
      phase: 'victory',
      pieces: [
        ...Array.from({ length: 5 }, (_, k) => {
          const angle = -Math.PI * 0.88 + k * (Math.PI * 0.76 / 4);
          const radius = 28 + Math.round(6 * t);
          return pixel(
            43 + Math.round(Math.cos(angle) * radius) - 2,
            40 + Math.round(Math.sin(angle) * radius * 0.9) - 1,
            4, 3, k % 2 ? SAKURA_LIGHT : SAKURA_ROSE, 0.96 * fade,
          );
        }),
        ...sakuraShower.map(([x, y], i) => pixel(
          x + Math.round(Math.sin(t * 3 + i) * 3),
          y + Math.round(8 * t),
          i % 2 ? 4 : 3, i % 2 ? 3 : 2, sakuraPalette[i % 3], 0.95 * fade,
        )),
      ],
    };
  },
};

const NAO_GOLD = '#FFB125';
const NAO_STARLIGHT = '#FFF6B8';
const NAO_AMBER = '#FF8F1F';
const NAO_DEEP = '#C8640A';

const LUNA_CYAN = '#55C0F4';
const LUNA_SILVER = '#D6F4FF';
const LUNA_GLOW = '#8AD8FF';
const LUNA_ECLIPSE = '#1E4E79';

function boundedPixel(x, y, w, h, color, opacity = 1, back = false) {
  const bx = clamp(Math.round(x), 0, 82);
  const by = clamp(Math.round(y), 0, 74);
  const bw = clamp(Math.round(w), 1, 84 - bx);
  const bh = clamp(Math.round(h), 1, 76 - by);
  return pixel(bx, by, bw, bh, color, opacity, back);
}

function star5(cx, cy, radius, color, opacity = 1, back = false) {
  const s = Math.max(4, Math.round(radius));
  return [
    boundedPixel(cx - Math.max(1, Math.round(s * 0.16)), cy - s, Math.max(2, Math.round(s * 0.34)), Math.max(2, Math.round(s * 0.56)), color, opacity, back),
    boundedPixel(cx - s, cy - Math.max(1, Math.round(s * 0.42)), s * 2, Math.max(2, Math.round(s * 0.38)), color, opacity, back),
    boundedPixel(cx - Math.round(s * 0.56), cy - Math.round(s * 0.06), Math.max(4, Math.round(s * 1.12)), Math.max(2, Math.round(s * 0.42)), color, opacity, back),
    boundedPixel(cx - Math.round(s * 0.68), cy + Math.round(s * 0.34), Math.max(2, Math.round(s * 0.38)), Math.max(2, Math.round(s * 0.62)), color, opacity, back),
    boundedPixel(cx + Math.round(s * 0.30), cy + Math.round(s * 0.34), Math.max(2, Math.round(s * 0.38)), Math.max(2, Math.round(s * 0.62)), color, opacity, back),
  ];
}

function crescentArc(cx, cy, rx, ry, startRad, endRad, steps, maxThick, color, opacity = 1, back = false) {
  const pieces = [];
  const count = Math.max(2, steps);
  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const theta = startRad + (endRad - startRad) * u;
    const taper = Math.sin(Math.PI * u);
    const size = Math.max(2, Math.round(2 + (maxThick - 2) * taper));
    const px = cx + Math.cos(theta) * rx - size / 2;
    const py = cy + Math.sin(theta) * ry - size / 2;
    pieces.push(boundedPixel(px, py, size, size, color, opacity, back));
  }
  return pieces;
}

const NAO_NODES = [
  [10, 34],
  [20, 14],
  [42, 5],
  [64, 14],
  [74, 34],
];

const naoStar = {
  skill: stagedSkill({
    charge(t) {
      const glow = 0.58 + t * 0.42;
      const lineOp = 0.55 + t * 0.4;
      const lines = [];
      for (let i = 0; i < NAO_NODES.length - 1; i += 1) {
        const [ax, ay] = NAO_NODES[i];
        const [bx, by] = NAO_NODES[i + 1];
        for (const u of [0.33, 0.67]) {
          const lx = ax + (bx - ax) * u;
          const ly = ay + (by - ay) * u;
          lines.push(boundedPixel(lx - 1, ly, 3, 2, i % 2 === 0 ? NAO_GOLD : NAO_STARLIGHT, lineOp, true));
        }
      }
      const anchors = NAO_NODES.flatMap(([nx, ny], idx) => {
        const outer = idx === 2 ? NAO_AMBER : NAO_GOLD;
        return [
          boundedPixel(nx - 2, ny - 1, 4, 4, outer, glow, false),
          boundedPixel(nx - 1, ny, 2, 2, NAO_STARLIGHT, glow, false),
        ];
      });
      const gathering = [
        [10, 48],
        [72, 46],
        [20, 32],
        [64, 30],
        [42, 22],
      ].map(([sx, sy], idx) => {
        const gx = sx + (42 - sx) * t * 0.78;
        const gy = sy + (8 - sy) * t * 0.78;
        return boundedPixel(gx - 1, gy - 1, 3, 3, idx % 2 === 0 ? NAO_STARLIGHT : NAO_GOLD, glow, false);
      });
      return [...lines, ...anchors, ...gathering];
    },
    release(t) {
      const starRadius = 6 + Math.round(t * 5);
      const starCx = 15;
      const starCy = 20;
      const mx = 44 + t * 32;
      const my = 4 + t * 34;
      const trail = [];
      for (let k = 1; k <= 7; k += 1) {
        const tx = mx - k * 3.8;
        const ty = my - k * 3.6;
        const col = k <= 2 ? NAO_STARLIGHT : k <= 5 ? NAO_GOLD : NAO_AMBER;
        const sz = k <= 3 ? 3 : 2;
        trail.push(boundedPixel(tx, ty, sz, sz, col, clamp(0.98 - k * 0.09, 0.35, 1), false));
      }
      return [
        ...star5(starCx, starCy, starRadius, NAO_GOLD, 0.96, false),
        boundedPixel(starCx - 2, starCy - 2, 4, 4, NAO_STARLIGHT, 0.96, false),
        boundedPixel(starCx - 1, starCy - 1, 2, 2, '#FFFFFF', 0.96, false),
        boundedPixel(mx - 3, my - 3, 6, 6, NAO_GOLD, 0.94, false),
        boundedPixel(mx - 2, my - 2, 4, 4, NAO_STARLIGHT, 1, false),
        ...trail,
        boundedPixel(starCx - starRadius - 2, starCy - 1, 3, 2, NAO_AMBER, 0.9, false),
        boundedPixel(starCx + starRadius + 1, starCy - 1, 3, 2, NAO_STARLIGHT, 0.92, false),
        boundedPixel(starCx - 1, starCy - starRadius - 3, 2, 3, NAO_STARLIGHT, 0.9, false),
        boundedPixel(starCx - 1, starCy + starRadius + 1, 2, 3, NAO_DEEP, 0.88, false),
      ];
    },
    impact(t) {
      const fade = clamp(0.95 * (1 - t), 0.08, 1);
      const drift = t * 14;
      const meteorShards = [
        [-1, -1], [1, -1], [-1, 1], [1, 1],
        [-1.3, 0], [1.3, 0], [0, -1.3], [0, 1.3],
      ].map(([dx, dy], idx) => {
        const col = idx % 3 === 0 ? NAO_STARLIGHT : idx % 3 === 1 ? NAO_GOLD : NAO_AMBER;
        return boundedPixel(72 + dx * (3 + drift * 0.7), 36 + dy * (3 + drift * 0.8), 3, 3, col, fade, false);
      });
      const starShards = [
        [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1.4], [0, 1.4],
      ].map(([dx, dy], idx) =>
        boundedPixel(15 + dx * (5 + drift * 0.8), 20 + dy * (5 + drift * 0.8), 3, 3, idx % 2 === 0 ? NAO_GOLD : NAO_STARLIGHT, fade * 0.95, false),
      );
      const embers = [
        [28, 10], [52, 8], [32, 46], [58, 52],
      ].map(([sx, sy], idx) =>
        boundedPixel(sx + (idx % 2 === 0 ? -t * 7 : t * 7), sy + (idx < 2 ? -t * 5 : t * 6), 2, 2, idx % 2 === 0 ? NAO_STARLIGHT : NAO_DEEP, fade * 0.85, false),
      );
      return [...meteorShards, ...starShards, ...embers];
    },
  }),
  happy(progress) {
    const glow = clamp(1 - progress * 0.45, 0.35, 1);
    const lift = Math.round(progress * 11);
    const rise = Math.round(progress * 2);
    return {
      phase: 'victory',
      pieces: [
        boundedPixel(24, 7 - rise, 4, 4, NAO_GOLD, glow, false),
        boundedPixel(25, 8 - rise, 2, 2, NAO_STARLIGHT, glow, false),
        boundedPixel(40, 2 - rise, 5, 5, NAO_GOLD, glow, false),
        boundedPixel(41, 3 - rise, 3, 3, NAO_STARLIGHT, glow, false),
        boundedPixel(56, 7 - rise, 4, 4, NAO_GOLD, glow, false),
        boundedPixel(57, 8 - rise, 2, 2, NAO_STARLIGHT, glow, false),
        boundedPixel(30, 5 - rise, 6, 2, NAO_AMBER, glow * 0.9, false),
        boundedPixel(48, 5 - rise, 6, 2, NAO_AMBER, glow * 0.9, false),
        boundedPixel(7, 36 - lift, 4, 4, NAO_GOLD, glow, false),
        boundedPixel(12, 24 - lift, 3, 3, NAO_STARLIGHT, glow, false),
        boundedPixel(16, 14 - Math.round(lift * 0.6), 3, 3, NAO_AMBER, glow * 0.95, false),
        boundedPixel(72, 34 - lift, 4, 4, NAO_GOLD, glow, false),
        boundedPixel(68, 22 - lift, 3, 3, NAO_STARLIGHT, glow, false),
        boundedPixel(63, 12 - Math.round(lift * 0.6), 3, 3, NAO_AMBER, glow * 0.95, false),
      ],
    };
  },
};

const lunaMoon = {
  skill: stagedSkill({
    charge(t) {
      const glow = 0.58 + t * 0.42;
      const smallCrescent = [
        ...crescentArc(67, 19, 7 + t * 2, 10 + t * 2, -1.85, 1.85, 7, 5, LUNA_CYAN, glow, false),
        boundedPixel(68, 13, 3, 3, LUNA_ECLIPSE, glow * 0.9, true),
        boundedPixel(68, 22, 3, 3, LUNA_ECLIPSE, glow * 0.9, true),
      ];
      const softRing = [];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + t * 0.9;
        const r = 22 + t * 4;
        softRing.push(
          boundedPixel(42 + Math.cos(a) * r - 1, 36 + Math.sin(a) * r - 1, 3, 3, i % 2 === 0 ? LUNA_GLOW : LUNA_ECLIPSE, 0.45 + t * 0.4, true),
        );
      }
      const orbiters = [];
      for (let i = 0; i < 6; i += 1) {
        const a = (i / 6) * Math.PI * 2 + t * Math.PI * 0.7;
        const ox = 42 + Math.cos(a) * 28;
        const oy = 34 + Math.sin(a) * 18;
        orbiters.push(boundedPixel(ox - 1, oy - 1, 3, 3, i % 2 === 0 ? LUNA_SILVER : LUNA_CYAN, glow, false));
      }
      return [...smallCrescent, ...softRing, ...orbiters];
    },
    release(t) {
      const arcCx = 40 + t * 7;
      const arcCy = 35 - t * 3;
      const sweepRx = 24 + t * 8;
      const sweepRy = 24 + t * 6;
      const outerSweep = crescentArc(arcCx, arcCy, sweepRx, sweepRy, -1.95, 1.55, 9, 6, LUNA_CYAN, 0.98, false);
      const eclipseRim = crescentArc(arcCx - 3, arcCy + 1, sweepRx - 3, sweepRy - 3, -1.65, 1.25, 4, 4, LUNA_ECLIPSE, 0.92, false);
      const pulseCurve = Math.sin(Math.min(1, t * 1.4) * Math.PI);
      const pulseRadius = 15 + t * 14;
      const lunarPulse = [];
      for (let i = 0; i < 4; i += 1) {
        const a = 2.3 + (i / 3) * 1.7;
        lunarPulse.push(
          boundedPixel(38 + Math.cos(a) * pulseRadius - 1, 32 + Math.sin(a) * pulseRadius - 1, 3, 3, LUNA_SILVER, Math.max(0.35, pulseCurve), false),
        );
      }
      const radiating = [];
      for (let i = 0; i < 6; i += 1) {
        const a = -1.2 + (i / 5) * 2.4;
        const dist = 20 + t * 15;
        radiating.push(
          boundedPixel(42 + Math.cos(a) * dist - 1, 34 + Math.sin(a) * dist - 1, 3, 3, i % 2 === 0 ? LUNA_SILVER : LUNA_GLOW, clamp(1 - t * 0.2, 0.45, 1), false),
        );
      }
      return [...outerSweep, ...eclipseRim, ...lunarPulse, ...radiating];
    },
    impact(t) {
      const fade = clamp(0.92 * (1 - t), 0.08, 1);
      const shards = [];
      for (let i = 0; i < 8; i += 1) {
        const theta = -1.7 + (i / 7) * 3.4;
        const r = 28 + t * 8;
        const col = i % 3 === 0 ? LUNA_SILVER : i % 3 === 1 ? LUNA_CYAN : LUNA_ECLIPSE;
        shards.push(boundedPixel(48 + Math.cos(theta) * r - 1, 32 + Math.sin(theta) * r - 1, 3, 3, col, fade, false));
      }
      const lingeringOrbit = [];
      for (let i = 0; i < 8; i += 1) {
        const theta = (i / 8) * Math.PI * 2 + t * 0.75;
        const r = 22 + t * 9;
        lingeringOrbit.push(
          boundedPixel(42 + Math.cos(theta) * r - 1, 34 + Math.sin(theta) * (r * 0.75) - 1, 2, 2, i % 2 === 0 ? LUNA_GLOW : LUNA_SILVER, fade * 0.9, false),
        );
      }
      return [...shards, ...lingeringOrbit];
    },
  }),
  happy(progress) {
    const glow = clamp(1 - progress * 0.45, 0.35, 1);
    const lift = Math.round(progress * 11);
    const sway = Math.sin(progress * Math.PI * 2) * 2;
    const halo = crescentArc(42, 7 - Math.round(progress * 2), 16, 5, -0.88 * Math.PI, -0.12 * Math.PI, 7, 4, LUNA_CYAN, glow, false);
    const haloTips = [
      boundedPixel(40, 1, 4, 2, LUNA_SILVER, glow, false),
      boundedPixel(33, 2, 3, 2, LUNA_SILVER, glow * 0.95, false),
      boundedPixel(49, 2, 3, 2, LUNA_SILVER, glow * 0.95, false),
      boundedPixel(26, 5 - Math.round(progress * 2), 3, 3, LUNA_ECLIPSE, glow * 0.9, false),
      boundedPixel(55, 5 - Math.round(progress * 2), 3, 3, LUNA_ECLIPSE, glow * 0.9, false),
    ];
    const rising = [
      [8, 36], [14, 24], [10, 14], [70, 34],
      [74, 22], [68, 12], [20, 11], [62, 10],
    ].map(([rx, ry], idx) =>
      boundedPixel(rx + (idx % 2 === 0 ? sway : -sway), ry - lift, 3, 3, idx % 3 === 0 ? LUNA_SILVER : idx % 3 === 1 ? LUNA_CYAN : LUNA_GLOW, glow, false),
    );
    return {
      phase: 'victory',
      pieces: [...halo, ...haloTips, ...rising],
    };
  },
};

const PRISM_RAINBOW = ['#FF6B8B', '#FF9F43', '#FFD166', '#7AE582', '#38BDF8', '#818CF8', '#C084FC'];
const PRISM_LIGHT = '#A5F3FC';

const prismHanfu = {
  skill: stagedSkill({
    charge(t) {
      const glow = 0.56 + 0.42 * t;
      const dots = PRISM_RAINBOW.map((color, i) => {
        const a = (i / PRISM_RAINBOW.length) * Math.PI * 2 + t * 1.1;
        const r = 27 - 9 * t;
        return boundedPixel(42 + Math.cos(a) * r - 1, 44 + Math.sin(a) * (r * 0.65) - 1, 3, 3, color, glow, Math.sin(a) < 0);
      });
      return [
        ...dots,
        boundedPixel(16 + Math.round(t * 6), 24, 3, 2, PRISM_LIGHT, glow, false),
        boundedPixel(66 - Math.round(t * 6), 24, 3, 2, PRISM_RAINBOW[4], glow, false),
      ];
    },
    release(t) {
      const fade = clamp(0.98 - 0.18 * t, 0.45, 1);
      const halo = PRISM_RAINBOW.map((color, i) => {
        const a = (i / PRISM_RAINBOW.length) * Math.PI * 2 + t * 1.8;
        const rx = 24 + t * 11;
        const ry = 17 + t * 8;
        return boundedPixel(42 + Math.cos(a) * rx - 2, 38 + Math.sin(a) * ry - 1, 4, 3, color, fade, Math.sin(a) < -0.4);
      });
      const butterflies = [
        [12, 18, -6, -8], [70, 18, 6, -8], [10, 48, -7, -4], [72, 46, 7, -4], [42, 8, 0, -6],
      ].flatMap(([bx, by, dx, dy], idx) => {
        const x = bx + dx * t;
        const y = by + dy * t;
        const c = PRISM_RAINBOW[(idx * 2) % PRISM_RAINBOW.length];
        return [
          boundedPixel(x - 2, y, 2, 2, c, fade, false),
          boundedPixel(x + 1, y, 2, 2, PRISM_LIGHT, fade, false),
        ];
      });
      return [...halo, ...butterflies];
    },
    impact(t) {
      const fade = clamp(0.95 * (1 - t), 0.08, 1);
      const shards = PRISM_RAINBOW.map((color, i) => {
        const a = (i / PRISM_RAINBOW.length) * Math.PI * 2 + 1.8 + t * 0.7;
        const r = 30 + t * 9;
        return boundedPixel(42 + Math.cos(a) * r - 1, 38 + Math.sin(a) * (r * 0.72) - 1, 3, 3, color, fade, false);
      });
      const sparkles = [[14, 14], [68, 14], [20, 58], [64, 58]].map(([sx, sy], idx) =>
        boundedPixel(sx, sy - Math.round(t * 7), 2, 2, idx % 2 ? PRISM_LIGHT : PRISM_RAINBOW[idx], fade, false),
      );
      return [...shards, ...sparkles];
    },
  }),
  happy(progress) {
    const fade = clamp(1 - progress * 0.5, 0.3, 1);
    const rise = Math.round(progress * 11);
    const arc = PRISM_RAINBOW.map((color, i) => {
      const u = i / (PRISM_RAINBOW.length - 1);
      const angle = -Math.PI * 0.88 + u * (Math.PI * 0.76);
      const r = 27 + Math.round(6 * progress);
      return boundedPixel(42 + Math.cos(angle) * r - 2, 34 + Math.sin(angle) * (r * 0.82) - 1, 4, 3, color, fade, false);
    });
    const flutter = [[12, 30], [70, 28], [20, 14], [62, 14]].map(([x, y], i) =>
      boundedPixel(x + Math.round(Math.sin(progress * 4 + i) * 3), y - rise, 3, 2, i % 2 ? PRISM_LIGHT : PRISM_RAINBOW[i * 2], fade, false),
    );
    return { phase: 'victory', pieces: [...arc, ...flutter] };
  },
};

const DEFINITIONS = {
  thunder: {
    skill: thunderSkill,
    happy: progress => ({
      phase: 'victory',
      pieces: ring(19 + Math.round(progress * 10), STORM_SECONDARY, 0.9 * (1 - progress)),
    }),
  },
  golden,
  amber,
  lavender,
  sakura,
  'nao-star': naoStar,
  'luna-moon': lunaMoon,
  'prism-hanfu': prismHanfu,
};

export class SkillVFXController {
  constructor(definitions = DEFINITIONS) {
    this.definitions = definitions;
    this.active = new Map();
  }

  sync({ space, visible, enabled, reducedMotion, workers, animation }) {
    this.enabled = !!visible && !!enabled && !reducedMotion;
    if (space !== this.space || !this.enabled) this.clear();
    this.space = space;
    for (const [key, effect] of this.active) {
      if (workers.get(key) !== effect.character || animation.stateFor(key) !== effect.state) this.active.delete(key);
    }
  }

  trigger(key, character, state) {
    const definition = Object.hasOwn(this.definitions, character) ? this.definitions[character] : null;
    if (!this.enabled || !definition || !Object.hasOwn(definition, state)) return false;
    const current = this.active.get(key);
    if (current?.character === character && current.state === state) return false;
    this.active.set(key, { character, state, sample: definition[state] });
    return true;
  }

  sample(key, animation) {
    const effect = this.active.get(key);
    if (!effect || animation.stateFor(key) !== effect.state) return undefined;
    return effect.sample(animation.progressFor(key));
  }

  nextFrameDelay() { return this.active.size ? 45 : null; }
  clear() { this.active.clear(); }
  close() { this.clear(); this.enabled = false; }
}
