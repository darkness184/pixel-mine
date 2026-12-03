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

// Functional world location registry (Requirement 6: Make World Locations Recognizable).
// Uses existing artwork & subtle contextual landmark icons + hover descriptions (zero large text overlays).
export const WORLD_LOCATIONS = Object.freeze([
  Object.freeze({
    id: 'workshop',
    name: 'Forge & Workshop',
    role: 'Working Area',
    category: 'work',
    x: 268,
    y: 356,
    description: 'Primary workstation where active Working agents focus',
  }),
  Object.freeze({
    id: 'shrine',
    name: 'Shrine Terrace',
    role: 'Working Area',
    category: 'work',
    x: 728,
    y: 230,
    description: 'High focus terrace for quiet concentration and shrine visits',
  }),
  Object.freeze({
    id: 'torii',
    name: 'Torii Courtyard',
    role: 'Social Area',
    category: 'social',
    x: 736,
    y: 448,
    description: 'Central gathering plaza where idle characters greet and chat',
  }),
  Object.freeze({
    id: 'teahouse',
    name: 'Sakura Teahouse',
    role: 'Rest Area',
    category: 'rest',
    x: 232,
    y: 544,
    description: 'Warm tea courtyard for idle breaks and calm conversation',
  }),
  Object.freeze({
    id: 'gazebo',
    name: 'Lakeside Gazebo',
    role: 'Rest Area',
    category: 'rest',
    x: 1214,
    y: 462,
    description: 'Peaceful waterside pavilion for resting and reflection',
  }),
  Object.freeze({
    id: 'mine',
    name: 'Crystal Mine Trail',
    role: 'Exploration Area',
    category: 'explore',
    x: 1188,
    y: 274,
    description: 'Lantern-lit hillside path for curious island exploration',
  }),
  Object.freeze({
    id: 'main-dock',
    name: 'Sakura Ferry Dock',
    role: 'Ferry Dock',
    category: 'ferry',
    x: 456,
    y: 842,
    description: 'Main island pier connecting to Quiet Hideout by ferry',
  }),
  Object.freeze({
    id: 'hideout-dock',
    name: 'Quiet Hideout Pier',
    role: 'Ferry Dock',
    category: 'ferry',
    x: 944,
    y: 1384,
    description: 'Hideout boarding dock — summons the ferry back to Sakura Island',
    expandedOnly: true,
  }),
  Object.freeze({
    id: 'hideout-sanctuary',
    name: 'Quiet Hideout',
    role: 'Quiet Hideout',
    category: 'hideout',
    x: 1126,
    y: 1320,
    description: 'Secluded sakura sanctuary for peaceful strolling and shelter',
    expandedOnly: true,
  }),
]);

// Pure pixel-art Working activity effect (Requirement 4: Make Working Visually Distinct).
// Driven strictly by the shared animation clock (`now`), zero new periodic timers,
// and respects `reducedMotion` with a steady minimal accent.
export function projectWorkingPixels(pos, spriteSize = 62, now = 0, { reducedMotion = false } = {}) {
  if (!pos || !Number.isFinite(pos.screenX) || !Number.isFinite(pos.screenY)) return [];
  const scale = Math.max(0.65, Math.min(1.4, spriteSize / 62));
  const unit = Math.max(2, Math.round(2.5 * scale));
  const cx = Math.round(pos.screenX);
  const headY = Math.round(pos.screenY - spriteSize * 0.78);
  const side = pos.facing === 'left' ? -1 : 1;
  const handX = Math.round(cx + side * spriteSize * 0.28);
  const handY = Math.round(pos.screenY - spriteSize * 0.36);

  if (reducedMotion) {
    return [
      { x: handX, y: handY, w: unit, h: unit, color: '#FFD97D', opacity: 0.9 },
      { x: handX + side * (unit + 1), y: handY - unit, w: unit, h: unit, color: '#C9A6FF', opacity: 0.78 },
    ];
  }

  const phase = Math.floor((now || 0) / 180) % 4;
  const lift = phase * Math.max(1, Math.round(2 * scale));
  const altLift = ((phase + 2) % 4) * Math.max(1, Math.round(2 * scale));
  return [
    // Rhythmic warm craft spark rising from working hands
    { x: handX, y: handY - lift, w: unit, h: unit, color: '#FFD97D', opacity: phase === 3 ? 0.45 : 0.95 },
    { x: handX + side * (unit + 2), y: handY - Math.round(lift * 0.6) - unit, w: unit, h: unit, color: '#FFF3C4', opacity: phase % 2 === 0 ? 0.92 : 0.55 },
    // Secondary violet focus glint pulsing subtly near head/shoulder
    { x: cx - side * Math.round(spriteSize * 0.22), y: headY - altLift, w: unit, h: unit, color: '#C9A6FF', opacity: phase === 1 ? 0.9 : 0.48 },
    { x: handX + side * unit, y: handY + unit - (phase % 2), w: Math.max(2, unit - 1), h: Math.max(2, unit - 1), color: '#FF9AD0', opacity: 0.75 },
  ];
}
