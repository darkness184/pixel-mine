import { isPointWalkable, regionAt } from './world-navigation.js';
import { corridorAt } from './world-traffic.js';

function workplace(id, name, region, facing, points) {
  const anchors = points.map(([x, y], index) => {
    if (regionAt(x, y) !== region || !isPointWalkable(x, y) || corridorAt(x, y)) {
      throw new Error('Invalid Sakura Island workplace anchor ' + id + '/' + index);
    }
    return Object.freeze({ id: 'workplace:' + id + ':' + index, x, y, region, facing });
  });
  return Object.freeze({ id, name, region, capacity: anchors.length, facing, anchors: Object.freeze(anchors) });
}

export const WORKPLACES = Object.freeze([
  workplace('workshop', 'Workshop', 'workshop-path', 'right', [[232, 406], [304, 396]]),
  workplace('torii', 'Torii Courtyard', 'torii-courtyard', 'right', [[599, 411], [852, 381], [837, 550]]),
  workplace('shrine', 'Shrine Terrace', 'shrine-terrace', 'right', [[579, 266], [878, 266]]),
  workplace('gazebo', 'Gazebo', 'gazebo-plaza', 'left', [[1160, 496], [1254, 500]]),
]);

export const WORKPLACE_ANCHORS = Object.freeze(WORKPLACES.flatMap(site => site.anchors));

// Functional world location registry (Requirement 5: Improve Location Recognition).
// Uses concise two-line tooltips ("Name\nShort role") and 20x20 readable pixel symbols.
export const WORLD_LOCATIONS = Object.freeze([
  Object.freeze({
    id: 'workshop',
    name: 'Workshop',
    role: 'Work & craft',
    category: 'work',
    x: 268,
    y: 356,
    description: 'Work & craft',
  }),
  Object.freeze({
    id: 'shrine',
    name: 'Shrine Terrace',
    role: 'Focus & study',
    category: 'shrine',
    x: 728,
    y: 230,
    description: 'Focus & study',
  }),
  Object.freeze({
    id: 'torii',
    name: 'Courtyard',
    role: 'Meet & socialize',
    category: 'social',
    x: 736,
    y: 448,
    description: 'Meet & socialize',
  }),
  Object.freeze({
    id: 'teahouse',
    name: 'Tea House',
    role: 'Rest & relax',
    category: 'rest',
    x: 232,
    y: 544,
    description: 'Rest & relax',
  }),
  Object.freeze({
    id: 'gazebo',
    name: 'Lakeside Gazebo',
    role: 'Rest & relax',
    category: 'rest',
    x: 1214,
    y: 462,
    description: 'Rest & relax',
  }),
  Object.freeze({
    id: 'mine',
    name: 'Crystal Mine',
    role: 'Mining & work',
    category: 'explore',
    x: 1188,
    y: 274,
    description: 'Mining & work',
  }),
  Object.freeze({
    id: 'main-dock',
    name: 'Ferry Dock',
    role: 'Travel between islands',
    category: 'ferry',
    x: 456,
    y: 842,
    description: 'Travel between islands',
  }),
  Object.freeze({
    id: 'hideout-dock',
    name: 'Hideout Pier',
    role: 'Travel between islands',
    category: 'ferry',
    x: 944,
    y: 1384,
    description: 'Travel between islands',
    expandedOnly: true,
  }),
  Object.freeze({
    id: 'hideout-sanctuary',
    name: 'Quiet Hideout',
    role: 'Secluded sanctuary',
    category: 'hideout',
    x: 1126,
    y: 1320,
    description: 'Secluded sanctuary',
    expandedOnly: true,
  }),
]);

// Pure pixel-art Working activity effect (P1 #4: Improve Working Animation).
// Driven strictly by the shared animation clock (`now`), zero new periodic timers,
// crisp dark-backed craft/mining sparks legible at Fit, 50%, and 100% zoom,
// and respects `reducedMotion` with a steady minimal craft accent.
export function projectWorkingPixels(pos, spriteSize = 62, now = 0, { reducedMotion = false } = {}) {
  if (!pos || !Number.isFinite(pos.screenX) || !Number.isFinite(pos.screenY)) return [];
  const scale = Math.max(0.75, Math.min(1.4, spriteSize / 62));
  const unit = Math.max(3, Math.round(3.2 * scale));
  const cx = Math.round(pos.screenX);
  const headY = Math.round(pos.screenY - spriteSize * 0.88);
  const side = pos.facing === 'left' ? -1 : 1;
  const handX = Math.round(cx + side * spriteSize * 0.30);
  const handY = Math.round(pos.screenY - spriteSize * 0.40);

  if (reducedMotion) {
    return [
      { x: handX - 1, y: handY - 1, w: unit + 2, h: unit + 2, color: '#1B122B', opacity: 0.75 },
      { x: handX, y: handY, w: unit, h: unit, color: '#FFD97D', opacity: 0.95 },
    ];
  }

  const phase = Math.floor((now || 0) / 160) % 4;
  const lift = phase * Math.max(2, Math.round(3 * scale));
  const altLift = ((phase + 2) % 4) * Math.max(2, Math.round(2.5 * scale));
  const strike = phase % 2 === 0;
  return [
    // Crisp dark-plum contrast halo behind primary craft spark so it pops over bright lanterns
    { x: handX - 1, y: handY - lift - 1, w: unit + 2, h: unit + 2, color: '#1B122B', opacity: 0.78 },
    // Rhythmic golden craft/mining spark rising from working hands
    { x: handX, y: handY - lift, w: unit, h: unit, color: strike ? '#FFF4C8' : '#FFD97D', opacity: phase === 3 ? 0.55 : 0.98 },
    // Secondary diagonal spark burst on strike frames
    { x: handX + side * (unit + 2), y: handY - Math.round(lift * 0.7) - unit, w: unit, h: unit, color: '#FFD97D', opacity: strike ? 0.95 : 0.5 },
    // Violet focus glint pulsing above shoulder/head
    { x: cx - side * Math.round(spriteSize * 0.22), y: headY - altLift, w: unit, h: unit, color: '#C9A6FF', opacity: phase === 1 || phase === 2 ? 0.95 : 0.5 },
    // Warm sakura-amber ember near work action
    { x: handX + side * unit, y: handY + unit - (strike ? 2 : 0), w: Math.max(2, unit - 1), h: Math.max(2, unit - 1), color: '#FF9AD0', opacity: 0.85 },
  ];
}
