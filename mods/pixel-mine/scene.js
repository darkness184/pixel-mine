import { isLightTheme } from './card-view.js';
import { projectClickPixels } from './character-click-vfx.js';
import { projectProximityPixels } from './world-proximity.js';
import { projectHeldPixels } from './world-pickup.js';
import { projectEnvironmentPixels, projectSwimPixels } from './world-swim.js';
import { projectFerryWakePixels } from './world-ferry.js';
import {
  FERRY_BOAT_RENDER_SCALE,
  INTERACT_ANCHORS,
  SEATED_FERRY_SPRITE_SCALE,
  resolveInteractPoseForActor,
} from './world-interact-art.js';
import {
  DEFAULT_WORKING_AURA_INTENSITY,
  computeWorkingAuraLayout,
  resolveWorkPoseForActor,
} from './world-work-art.js';
import { workerNameTooltip } from './character-names.js';
import { div, image } from 'gpui-kit';
import { h_flex, v_flex, Popup } from 'gpui-base';
import { atlasSprite, chibiSprite } from './chibi-sprites.js';
import { celebrationAura, conversationBubble, greetingHeart, skillPixels } from './chibi-vfx.js';
import { personalityFor } from './interaction.js';
import { WORLD_LANE_GAP, WORLD_SPRITE_SIZE } from './world-movement.js';
import { walkPose } from './world-walk.js';
import { WORLD_SHELF_HEIGHT } from './environment.js';
import { environmentReaction } from './environment-view.js';
import { STAGE_SPRITE_SIZE, spreadOverviewMarkers } from './world-stage.js';
import {
  DEFAULT_WORLD_LABEL_MODE,
  avoidWorldHud,
  computeWorldHudBounds,
  layoutStageLabels,
  resolveWorkerProviderIdentity,
} from './world-ui-layout.js';
import { CORRIDOR_BY_ID } from './world-traffic.js';
import { ACTIVITY_SITES, COOPERATIVE_ACTIVITY_SITES } from './world-activities.js';
import { WORLD_LOCATIONS, projectWorkingPixels } from './world-workplaces.js';
import { ZOOM_LEVELS } from './world-camera.js';
import {
  ISLAND_OCCLUDERS,
  buildDepthOrder,
  groundShadowGeometry,
  planSmartOcclusionVisibility,
  projectOccluder,
} from './world-depth.js';
import { computeBackgroundLayout, computeIslandPanoramaPlacement } from './world-background.js';
import {
  BASE_MAP_HEIGHT,
  BASE_MAP_WIDTH,
  FERRY_BOAT_SPEC,
  FERRY_ROUTE_WAYPOINTS,
  HIDEOUT_OBSTACLES,
  HIDEOUT_WALKABLE_REGIONS,
  HIDEOUT_WAYPOINTS,
  MAIN_DOCK_WATER_PATCH,
  QUIET_HIDEOUT_PLACEMENT,
  isExpandedWorldReady,
} from './world-terrain.js';
import {
  ANCHORS,
  GROUND_FOOTPRINT_RADIUS,
  OBSTACLES,
  WALKABLE_REGIONS,
  WAYPOINTS,
  WAYPOINT_EDGES,
  debugSampleRoutes,
} from './world-navigation.js';

const art = 'mods/pixel-mine/art/';
const experimentalIslandArt = art + 'experimental/sakura-island-v3.png';

export function minerPortrait(id, animation, key, size, interactionDecoration, { world = false, groupAura = true } = {}) {
  const state = animation.stateFor(key);
  const deco = !animation.reducedMotion ? interactionDecoration : null;
  // A plain atlas clip already has the same relative size and flex behavior
  // as the portrait wrapper. Keep the outer node when decorations need it.
  if (world && !deco && (state !== 'happy' || animation.reducedMotion)) {
    return chibiSprite(id, state, animation.frameFor(key), size);
  }
  const pers = personalityFor(id);
  const companionFrame = world && deco?.kind === 'celebration' ? deco.frame : null;
  const auraInset = world ? 4 : 0;
  return div().relative().size(size).flex_none()
    .child(chibiSprite(id, companionFrame != null ? 'happy' : state, companionFrame ?? animation.frameFor(key), size))
    .when(state === 'happy' && !animation.reducedMotion, el => el.child(celebrationAura(pers.effectColor, size, auraInset)))
    .when(deco?.kind === 'greeting', el => el.child(greetingHeart(world ? pers.effectColor : undefined)))
    .when(deco?.kind === 'conversation' && (!world || deco.speaking), el => el.child(conversationBubble(deco.extra.bubble)))
    .when(deco?.kind === 'celebration' && groupAura && state !== 'happy',
      el => el.child(celebrationAura(pers.effectColor, size, auraInset)));
}

export function sakuraBackdrop() {
  return div().absolute().inset_0().overflow_hidden()
    .child(image(art + 'sakura-night.png').size_full().opacity(0.76));
}

export function entrance(t, ambient, height = 82) {
  const glow = ambient ? div().absolute().inset_0().flex().items_center().justify_center()
    .child(div().w(22).h(28).rounded(4).bg('#FFBE73').opacity((ambient.flicker ?? 0.92) * 0.26)) : null;
  return div().relative().w_full().h(height).flex_none().rounded(6).overflow_hidden()
    .bg(t.surface).border_1().border_color(t.border)
    .when(!!glow, el => el.child(glow))
    .child(image(art + 'sakura-shelf.png').size_full());
}

// Align the standing poses to the floor once per character. Give every frame
// its full sprite viewport so limbs and effects can move around that anchor.
const footing = { thunder: 3, amber: 5, sakura: 1, lavender: 0, golden: 1, 'nao-star': 1, 'luna-moon': 1, 'prism-hanfu': 1 };

export function stageFootOffset(characterId, walk, footScale = 1) {
  return Math.round((walk?.footOffset ?? footing[characterId] ?? 0) * footScale);
}

function worldPlatform(t) {
  return div().absolute().left(0).right(0).top(85).h(8)
    .bg(t.raised).border_t_2().border_color(t.muted)
    .child(div().absolute().left(6).right(6).bottom(0).h(2).bg(t.border));
}

export function worldScene(rows, workers, animation, movement, t, ambient, objects, groupAura, trackWorker, focusWorker) {
  const platforms = rows.map(row =>
    h_flex().relative().h(137).flex_none().items_start().gap(WORLD_LANE_GAP)
      .child(worldPlatform(t))
      .children(row.map(key => {
        const worker = workers.get(key);
        if (!worker) return div().flex_1().min_w(0);
        const { character, status, active, decoration, effect, visit } = worker;
        const position = movement.position(key);
        const walk = visit ? walkPose(worker.walk, visit.facing, 0) : position && position.state !== 'idle'
          ? walkPose(worker.walk, position.facing, position.phase) : undefined;
        const sprite = walk ? atlasSprite({ ...walk, id: character.id }, WORLD_SPRITE_SIZE)
          : minerPortrait(character.id, animation, key, WORLD_SPRITE_SIZE, decoration, { world: true, groupAura });
        const badgeColor = active && status.color === t.dim
          ? (t.muted && t.muted !== t.dim ? t.muted : t.foreground) : status.color;
        return v_flex().id('world-worker-' + key).flex_1().min_w(0).items_center().gap(4)
          .rounded(6).hover(s => s.bg(t.hover)).cursor_pointer()
          .tooltip(workerNameTooltip(worker, worker.displayName ?? character.name, status.label))
          .accessibility_label(`${worker.name}, ${worker.displayName ?? character.name}, ${status.label}`)
          .on_mouse_down('left', () => trackWorker(worker))
          .on_click((_event, cx) => { focusWorker(worker); cx.notify(); })
          .child(div().w_full().h(93).flex_none().relative().flex().justify_center()
            .child(div().relative().top(5 + (walk?.footOffset ?? footing[character.id] ?? 0))
              .left(Math.round(position?.x ?? 0)).size(WORLD_SPRITE_SIZE).flex_none()
              .when(!!effect, el => el.child(skillPixels(effect, true)))
              .child(sprite)
              .when(!!visit && !visit.waiting, el => el.child(visit.cooperative && visit.type === 'lantern'
                ? greetingHeart('#FFD391') : environmentReaction(visit)))
              .when(!!effect, el => el.child(skillPixels(effect, false)))))
          .child(v_flex().max_w_full().min_w(0).items_center().px(5).py(2).rounded(4)
            .bg(active ? t.selected : t.chrome).border_1().border_color(active ? t.accent : t.border)
            .overflow_hidden().whitespace_nowrap().truncate().text_size(10)
            .child(div().min_w(0).overflow_hidden().whitespace_nowrap().text_ellipsis_middle().child(worker.displayName ?? character.name))
            .child(h_flex().min_w(0).gap(4).items_center().text_color(badgeColor)
              .child(div().size(5).flex_none().bg(badgeColor))
              .child(div().min_w(0).truncate().child(status.label))));
      })));

  return v_flex().id('pixel-mine-world').flex_1().min_h(0).gap(4).overflow_y_scrollbar()
    .child(entrance(t, objects.length ? null : ambient, WORLD_SHELF_HEIGHT).children(objects))
    .when(platforms.length === 0, el => el.child(div().p(12).rounded(6).bg(t.surface)
      .text_size(12).text_color(t.dim).child('No miners in this shaft · open a terminal')))
    .children(platforms);
}

function debugLineDots(ax, ay, bx, by, color, step = 14, size = 2, opacity = 0.85, maxDots = 12) {
  const dist = Math.hypot(bx - ax, by - ay);
  const count = Math.max(1, Math.min(maxDots, Math.ceil(dist / step)));
  const dots = [];
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    dots.push(div().absolute()
      .left(Math.round(ax + (bx - ax) * t - size / 2))
      .top(Math.round(ay + (by - ay) * t - size / 2))
      .size(size).bg(color).opacity(opacity));
  }
  return dots;
}

function isAxisAlignedRect(poly) {
  if (poly.length !== 4) return false;
  const xs = new Set(poly.map(p => p[0]));
  const ys = new Set(poly.map(p => p[1]));
  return xs.size === 2 && ys.size === 2;
}

function debugPolygonOutline(poly, stage, color, fill = null) {
  if (isAxisAlignedRect(poly)) {
    const xs = poly.map(p => p[0]);
    const ys = poly.map(p => p[1]);
    const tl = stage.mapToScreen(Math.min(...xs), Math.min(...ys));
    const br = stage.mapToScreen(Math.max(...xs), Math.max(...ys));
    const w = Math.max(2, br.x - tl.x);
    const h = Math.max(2, br.y - tl.y);
    const box = div().absolute().left(tl.x).top(tl.y).w(w).h(h).border_1().border_color(color).opacity(0.88);
    return [fill ? box.bg(fill) : box];
  }
  const els = [];
  for (let i = 0; i < poly.length; i++) {
    const a = stage.mapToScreen(poly[i][0], poly[i][1]);
    const b = stage.mapToScreen(poly[(i + 1) % poly.length][0], poly[(i + 1) % poly.length][1]);
    els.push(...debugLineDots(a.x, a.y, b.x, b.y, color, 16, 2, 0.88, 10));
  }
  return els;
}

function navigationDebugOverlay(stage, projected, corridors = [], socialDebug = null, socialExpression = null, activityDebug = null, activityCue = null, coopDebug = null, coopCue = null) {
  const els = [];
  const cam = stage.camera;
  const wpById = new Map(WAYPOINTS.map(wp => [wp.id, wp]));

  // 1. Walkable polygons (green)
  for (const reg of WALKABLE_REGIONS) {
    els.push(...debugPolygonOutline(reg.polygon, stage, '#4CE88A'));
  }
  if ((stage.cam?.mapHeight ?? BASE_MAP_HEIGHT) > BASE_MAP_HEIGHT) {
    for (const reg of HIDEOUT_WALKABLE_REGIONS) {
      els.push(...debugPolygonOutline(reg.polygon, stage, '#4CE88A'));
    }
    for (const obs of HIDEOUT_OBSTACLES) {
      els.push(...debugPolygonOutline(obs.polygon, stage, '#FF5C72'));
    }
    for (const wp of HIDEOUT_WAYPOINTS) {
      const p = stage.mapToScreen(wp.x, wp.y);
      els.push(div().absolute().left(p.x - 2).top(p.y - 2).size(4).rounded_full().bg('#FFE066').opacity(0.92));
    }
    for (let i = 1; i < FERRY_ROUTE_WAYPOINTS.length; i++) {
      const a = stage.mapToScreen(FERRY_ROUTE_WAYPOINTS[i - 1].x, FERRY_ROUTE_WAYPOINTS[i - 1].y);
      const b = stage.mapToScreen(FERRY_ROUTE_WAYPOINTS[i].x, FERRY_ROUTE_WAYPOINTS[i].y);
      els.push(...debugLineDots(a.x, a.y, b.x, b.y, '#7AD7FF', 14, 3, 0.9, 12));
    }
  }
  // 1b. Active / occupied corridor locks (amber)
  let lockedCorridors = 0;
  for (const cState of corridors) {
    if (!cState.holder && (!cState.occupants || cState.occupants.length === 0)) continue;
    const def = CORRIDOR_BY_ID.get(cState.id);
    if (!def) continue;
    lockedCorridors++;
    els.push(...debugPolygonOutline(def.polygon, stage, '#FFB74D'));
  }
  // 2. Obstacle footprints (red)
  for (const obs of OBSTACLES) {
    els.push(...debugPolygonOutline(obs.polygon, stage, '#FF5C72'));
  }
  // 3. Waypoint nodes (yellow) and key edge markers
  for (const [aId, bId] of WAYPOINT_EDGES) {
    const a = wpById.get(aId);
    const b = wpById.get(bId);
    if (!a || !b) continue;
    const sa = stage.mapToScreen(a.x, a.y);
    const sb = stage.mapToScreen(b.x, b.y);
    els.push(...debugLineDots(sa.x, sa.y, sb.x, sb.y, '#FFE066', 26, 2, 0.55, 3));
  }
  for (const wp of WAYPOINTS) {
    const p = stage.mapToScreen(wp.x, wp.y);
    els.push(div().absolute().left(p.x - 2).top(p.y - 2).size(4).rounded_full().bg('#FFE066').opacity(0.92));
  }
  // 4. Sample valid (cyan) and rejected (crimson) routes
  const samples = debugSampleRoutes();
  for (const item of samples.valid) {
    if (!item.route.valid) continue;
    const pts = item.route.points;
    for (let i = 1; i < pts.length; i++) {
      const a = stage.mapToScreen(pts[i - 1].x, pts[i - 1].y);
      const b = stage.mapToScreen(pts[i].x, pts[i].y);
      els.push(...debugLineDots(a.x, a.y, b.x, b.y, '#4EF2FF', 10, 3, 0.95, 10));
    }
  }
  for (const item of samples.rejected) {
    const pts = item.route.points;
    if (pts.length >= 2) {
      const a = stage.mapToScreen(pts[0].x, pts[0].y);
      const b = stage.mapToScreen(pts[pts.length - 1].x, pts[pts.length - 1].y);
      els.push(...debugLineDots(a.x, a.y, b.x, b.y, '#FF3355', 14, 3, 0.90, 10));
    }
  }
  // 5. Anchors (cyan squares) & actor ground collision footprints
  for (const anc of ANCHORS) {
    const p = stage.mapToScreen(anc.x, anc.y);
    els.push(div().absolute().left(p.x - 3).top(p.y - 3).size(7).rounded(1).border_1().border_color('#4EF2FF').bg('#171326'));
  }
  const footRadiusPx = Math.max(4, Math.round(GROUND_FOOTPRINT_RADIUS * cam.scale));
  for (const pos of projected) {
    if (pos.route?.points?.length >= 2) {
      const pts = pos.route.points;
      for (let i = 1; i < pts.length; i++) {
        const a = stage.mapToScreen(pts[i - 1].x, pts[i - 1].y);
        const b = stage.mapToScreen(pts[i].x, pts[i].y);
        els.push(...debugLineDots(a.x, a.y, b.x, b.y, '#FF9AF2', 12, 3, 0.95, 8));
      }
      const dest = stage.mapToScreen(pts[pts.length - 1].x, pts[pts.length - 1].y);
      els.push(div().absolute().left(dest.x - 4).top(dest.y - 4).size(9).rounded(2).border_1().border_color('#FFD166').bg('#2A1B3D').opacity(0.95));
    }
    const ringColor = pos.state === 'wait' ? '#FFB74D' : '#72FF9F';
    els.push(div().absolute()
      .left(pos.screenX - footRadiusPx).top(pos.screenY - Math.round(footRadiusPx * 0.6))
      .w(footRadiusPx * 2).h(Math.max(6, Math.round(footRadiusPx * 1.2)))
      .rounded_full().border_1().border_color(ringColor).opacity(0.95));
    els.push(div().absolute().left(pos.screenX - 2).top(pos.screenY - 2).size(4).rounded_full().bg(pos.state === 'wait' ? '#FFB74D' : '#FFFFFF'));
  }

  // 5b. Foreground occluder bounds (violet) & ground depthY threshold lines (pink) in Explore/Follow mode
  let visibleOccluders = 0;
  if (cam.mode !== 'overview') {
    for (const occ of ISLAND_OCCLUDERS) {
      const proj = projectOccluder(occ, cam);
      if (!proj.visible) continue;
      visibleOccluders++;
      els.push(div().absolute().left(proj.left).top(proj.top).w(proj.width).h(proj.height)
        .border_1().border_color('#C594FF').opacity(0.72));
      els.push(div().absolute().left(proj.left).top(proj.depthScreenY).w(proj.width).h(2)
        .bg('#FF7CE5').opacity(0.88));
    }
    if (cam.mode === 'follow' && cam.deadZoneHalfX > 0 && cam.deadZoneHalfY > 0) {
      const dzW = Math.round(cam.deadZoneHalfX * 2 * cam.scale);
      const dzH = Math.round(cam.deadZoneHalfY * 2 * cam.scale);
      els.push(div().absolute()
        .left(Math.round(cam.viewWidth / 2 - dzW / 2))
        .top(Math.round(cam.viewHeight / 2 - dzH / 2))
        .w(dzW).h(dzH).border_1().border_color('#4EF2FF').opacity(0.45));
    }
  }

  // 5c. Active physical social meetup endpoints & pair link (magenta/gold)
  if (socialDebug?.endpoints?.length === 2) {
    const epA = stage.mapToScreen(socialDebug.endpoints[0].x, socialDebug.endpoints[0].y);
    const epB = stage.mapToScreen(socialDebug.endpoints[1].x, socialDebug.endpoints[1].y);
    els.push(...debugLineDots(epA.x, epA.y, epB.x, epB.y, '#FF8AC8', 10, 3, 0.95, 10));
    for (const ep of socialDebug.endpoints) {
      const p = stage.mapToScreen(ep.x, ep.y);
      const col = ep.arrived ? '#FF8AC8' : '#FFD166';
      els.push(div().absolute().left(p.x - 6).top(p.y - 6).size(12).rounded_full()
        .border_2().border_color(col).bg('#241C35').opacity(0.92));
    }
  }
  if (socialExpression?.render) {
    els.push(div().absolute().left(socialExpression.x - 1).top(socialExpression.y - 1)
      .w(socialExpression.width + 2).h(socialExpression.height + 2)
      .border_1().border_color('#4EF2FF').opacity(0.9));
  }
  // 5d. Solo & cooperative landmark activity anchors & active reservation/cue frames
  for (const site of ACTIVITY_SITES) {
    const sp = stage.mapToScreen(site.x, site.y);
    const isActSite = activityDebug?.activityId === site.id;
    els.push(div().absolute().left(sp.x - 5).top(sp.y - 5).size(10).rounded(2)
      .border_2().border_color(isActSite ? '#FFE07D' : '#7AD7FF').bg('#171326').opacity(0.9));
  }
  for (const cSite of COOPERATIVE_ACTIVITY_SITES) {
    const sa = stage.mapToScreen(cSite.a.x, cSite.a.y);
    const sb = stage.mapToScreen(cSite.b.x, cSite.b.y);
    const isCoopSite = coopDebug?.activityId === cSite.id;
    const col = isCoopSite ? '#FF8AC8' : '#72FF9F';
    els.push(...debugLineDots(sa.x, sa.y, sb.x, sb.y, col, 12, 2, isCoopSite ? 0.95 : 0.45, 10));
    els.push(div().absolute().left(sa.x - 5).top(sa.y - 5).size(10).rounded_full()
      .border_2().border_color(col).bg('#171326').opacity(0.9));
    els.push(div().absolute().left(sb.x - 5).top(sb.y - 5).size(10).rounded_full()
      .border_2().border_color(col).bg('#171326').opacity(0.9));
  }
  if (coopDebug?.endpoints?.length === 2) {
    for (const ep of coopDebug.endpoints) {
      const p = stage.mapToScreen(ep.x, ep.y);
      els.push(div().absolute().left(p.x - 6).top(p.y - 6).size(12).rounded_full()
        .border_2().border_color(ep.arrived ? '#72FF9F' : '#FFD166').bg('#241C35').opacity(0.92));
    }
  }
  if (activityCue?.render) {
    els.push(div().absolute().left(activityCue.x - 1).top(activityCue.y - 1)
      .w(activityCue.width + 2).h(activityCue.height + 2)
      .border_1().border_color('#FFE07D').opacity(0.9));
  }
  if (coopCue?.render) {
    els.push(div().absolute().left(coopCue.x - 1).top(coopCue.y - 1)
      .w(coopCue.width + 2).h(coopCue.height + 2)
      .border_1().border_color('#FF8AC8').opacity(0.95));
  }

  // Pointer-transparent debug container (no click handlers)
  const waiters = projected.filter(p => p.state === 'wait').length;
  const zoomPct = Math.round((cam.zoom ?? 1) * 100);
  const socTag = socialDebug
    ? (socialDebug.subphase
        ? ` · SOC:${socialDebug.subphase.toUpperCase()}`
        : ` · SOC:${socialDebug.phase.toUpperCase()}`)
    : '';
  const expTag = socialExpression && socialExpression.visibility !== 'none'
    ? ` · EXP:${socialExpression.visibility.toUpperCase()}`
    : '';
  const actTag = activityDebug
    ? ` · ACT:${activityDebug.activityId.split('-')[0].toUpperCase()}:${activityDebug.phase.toUpperCase()}`
    : '';
  const coopTag = coopDebug
    ? ` · COOP:${coopDebug.activityId.replace('coop-', '').split('-')[0].toUpperCase()}:${coopDebug.phase.toUpperCase()}`
    : '';
  return div().id('pixel-mine-nav-debug').absolute().inset_0().overflow_hidden()
    .children(els)
    .child(div().absolute().left(6).top(6).px(5).py(2).rounded(3).bg('#171326').opacity(0.88)
      .border_1().border_color('#4CE88A').text_size(9).text_color('#E6FFE8')
      .child(`NAV DEBUG · ${cam.mode.toUpperCase()} ${zoomPct}% · (${cam.focusX},${cam.focusY}) · LOCK:${lockedCorridors} WAIT:${waiters} OCC:${visibleOccluders}${socTag}${expTag}${actTag}${coopTag}`));
}

const hudIcons = {
  map: [
    '###..##...#', '#..##..###', '#..#...#.#', '#..#...#.#', '#..#.###.#',
    '#..#.#.#.#', '#..###.#.#', '#..#...#.#', '###....###',
  ],
  fit: [
    '###...###', '#.......#', '#.......#', '...###...', '...#.#...',
    '...###...', '#.......#', '#.......#', '###...###',
  ],
  lantern: [
    '...###...', '..#####..', '...###...', '..#####..', '..#*#*#..',
    '..#***#..', '..#***#..', '..#####..', '...###...',
  ],
  sakura: [
    '...###...', '...#*#...', '.###*###.', '##*****##', '#***#***#',
    '.##***##.', '..#*#*#..', '..##.##..', '.........',
  ],
  crosshair: [
    '....#....', '..#####..', '.#..#..#.', '.#.....#.', '###.*.###',
    '.#.....#.', '.#..#..#.', '..#####..', '....#....',
  ],
};

function hudIcon(name, color, accent) {
  const rows = hudIcons[name];
  const unit = 2;
  const width = Math.max(...rows.map(row => row.length));
  return div().relative().w(width * unit).h(rows.length * unit).children(rows.flatMap((row, y) =>
    [...row].flatMap((ink, x) => ink === '.' ? [] : [
      div().absolute().left(x * unit).top(y * unit).size(unit).bg(ink === '*' ? accent : color),
    ])));
}

function stageWorldHud(stage, t, bounds, {
  projected, workers, shelfControls, camFocus, onCameraAction, menuOpen, setMenuOpen,
}) {
  const isOverview = stage.mode === 'overview';
  const isFollowing = stage.mode === 'follow';
  const zoomPct = Math.round((stage.zoom ?? 1) * 100);
  const target = projected.find(pos => workers.get(pos.key)?.active)
    ?? projected.find(pos => pos.key === stage.followedKey) ?? projected[0];
  const targetWorker = workers.get(target?.key);
  const targetName = targetWorker?.displayName ?? targetWorker?.character?.name ?? 'worker';
  const targetDetail = targetWorker && targetName !== targetWorker.name ? targetName + ' · ' + targetWorker.name : targetName;
  const locate = { type: 'locate', key: target?.key };

  const fire = (action, cx) => {
    onCameraAction(action);
    cx.notify();
  };
  const stop = (_event, cx) => cx.stop_propagation();
  const bind = (el, handle, activate, extraKey) => el
    .role('button')
    .on_mouse_down('left', stop)
    .on_click((_event, cx) => {
      cx.stop_propagation();
      handle?.focus();
      activate(cx);
    })
    .when(!!handle, e => e.track_focus(handle).tab_stop(true).focus(s => s.border_color(t.accent))
      .on_key_down((event, cx) => {
        if (event.keystroke === 'enter' || event.keystroke === 'space') {
          cx.stop_propagation();
          activate(cx);
        } else {
          extraKey?.(event, cx);
        }
      }));

  const light = isLightTheme(t);
  // Floating HUD buttons sit on dark translucent night-island chrome; keep glyphs & zoom text high-contrast on light themes.
  const hudFg = light ? '#F5F0FF' : t.foreground;
  const hudDim = light ? '#A79BB8' : t.dim;
  const hudSize = bounds.map.w;
  const chip = (id, tip, glyph, activate, {
    width = hudSize, active = false, disabled = false, accent = t.accent, handle = camFocus?.get(id), secondary, extraKey,
  } = {}) => div().id('world-hud-' + id).w(width).h(hudSize).flex_none().flex().items_center().justify_center()
    .rounded(6).border_1().border_color(active ? accent : '#5c486d')
    .bg(active ? '#49335bea' : '#21172bea')
    .text_color(disabled ? hudDim : hudFg).text_size(11).font_semibold()
    .opacity(disabled ? 0.58 : 1)
    .tooltip(tip).accessibility_label(tip)
    .when(!disabled, e => bind(e.cursor_pointer().hover(s => s.bg('#49335bfa')), handle, activate, extraKey))
    .when(!!secondary && !disabled, e => e.on_mouse_down('right', stop).on_mouse_up('right', (_event, cx) => {
      cx.stop_propagation();
      secondary(cx);
    }))
    .child(glyph);

  const place = (rect, content) => h_flex().absolute().left(rect.x).top(rect.y).w(rect.w).h(rect.h)
    .gap(4).children(content);

  const mapTip = isOverview ? 'Leave island overview' : 'Show island overview';
  const map = chip('map', mapTip, hudIcon('map', hudFg, t.accent),
    cx => fire({ type: 'overview' }, cx), { active: isOverview });
  const fit = chip('fit', 'Fit entire island', hudIcon('fit', hudFg, t.accent),
    cx => fire({ type: 'fitIsland' }, cx), { active: !isOverview && !!stage.cam?.fitActive });

  const crossTip = !target ? 'Follow unavailable until a worker joins'
    : (isFollowing ? 'Stop following' : 'Follow ' + targetDetail) + ' / right-click to locate';
  const crosshair = chip('crosshair', crossTip, hudIcon('crosshair', hudFg, t.accent),
    cx => fire({ type: 'mode', mode: isFollowing ? 'explore' : 'follow', targetKey: target?.key }, cx),
    { active: isFollowing && !!target, disabled: !target, secondary: cx => fire(locate, cx) });

  const shelf = ['lantern', 'sakura'].map(type => {
    const ctrl = shelfControls?.find(item => item.type === (type === 'sakura' ? 'tree' : type));
    const lantern = type === 'lantern';
    const active = lantern ? !!ctrl?.lit : (ctrl?.petals?.length ?? 0) > 0;
    const accent = lantern ? '#ffbd74' : '#f79bc6';
    const label = lantern ? (active ? 'Turn lantern off' : 'Turn lantern on') : 'Release sakura blossoms';
    const glyph = div().relative().size(Math.min(30, hudSize)).flex().items_center().justify_center().overflow_hidden()
      .child(hudIcon(type, !lantern || active ? accent : hudDim, '#ffe1ed'))
      .children((ctrl?.petals ?? []).map(petal =>
        div().absolute().left(petal.x / 4).top(petal.y / 4).size(petal.size / 2)
          .bg(petal.color).opacity(petal.opacity)));
    return chip(type, label, glyph, cx => ctrl?.activate(ctrl.id, cx),
      { active, disabled: !ctrl?.focus, accent, handle: ctrl?.focus });
  });

  const pans = {
    left: { type: 'pan', dx: -180, dy: 0 }, right: { type: 'pan', dx: 180, dy: 0 },
    up: { type: 'pan', dx: 0, dy: -140 }, down: { type: 'pan', dx: 0, dy: 140 },
  };
  const zoomKey = (event, cx) => {
    const action = pans[event.keystroke];
    if (!action) return;
    cx.stop_propagation();
    fire(action, cx);
  };
  const toggleMenu = cx => {
    setMenuOpen(!menuOpen);
    if (!menuOpen) camFocus?.get('zoom-0')?.focus();
    cx.notify();
  };
  const zoom = chip('zoom', 'Camera menu / zoom presets and arrow-key pan', zoomPct + '%',
    toggleMenu, { width: 52, active: menuOpen, extraKey: zoomKey });
  const dismiss = cx => {
    setMenuOpen(false);
    camFocus?.get('zoom')?.focus();
    cx.notify();
  };
  const menuChip = (id, label, tip, action, { active = false, disabled = false, width = 32 } = {}) => {
    const item = div().id('world-camera-' + id).h(25).w(width).flex_none().flex().items_center().justify_center()
      .rounded(4).border_1().border_color(active ? t.accent : t.border).bg(active ? t.selected : t.surface)
      .text_size(10).text_color(disabled ? t.dim : t.foreground)
      .accessibility_label(tip).tooltip(tip).child(label);
    return disabled ? item : bind(item.cursor_pointer().hover(s => s.bg(t.hover)), camFocus?.get(id), cx => {
      dismiss(cx);
      fire(action, cx);
    });
  };
  const menu = () => v_flex().w(204).gap(5).p(6).rounded(6)
    .bg(light ? t.chrome : '#23182ffb').border_1().border_color(t.accent)
    .on_mouse_down_out((_event, cx) => { setMenuOpen(false); cx.notify(); })
    .on_key_down((event, cx) => {
      if (event.keystroke !== 'escape') return;
      cx.stop_propagation();
      dismiss(cx);
    })
    .child(h_flex().gap(3).children(ZOOM_LEVELS.map((level, index) => {
      const label = Math.round(level * 100) + '%';
      return menuChip('zoom-' + index, label, 'Zoom to ' + label, { type: 'zoom', level },
        { active: !isOverview && zoomPct === Math.round(level * 100), width: 29 });
    })))
    .child(h_flex().gap(3)
      .child(menuChip('explore', 'Explore', 'Enter free exploration', { type: 'mode', mode: 'explore' }, { width: 60 }))
      .child(menuChip('locate', 'Locate', 'Locate ' + targetDetail, locate, { width: 64, disabled: !target }))
      .child(menuChip('reset', 'Reset', 'Reset zoom to 100 percent', { type: 'resetZoom' }, { width: 60 })))
    .child(h_flex().gap(3).children(Object.entries(pans).map(([dir, action], i) =>
      menuChip('pan-' + dir, ['←', '→', '↑', '↓'][i], 'Pan ' + dir, action, { width: 45 }))))
    .child(h_flex().gap(3).children([
      ['west', 'Workshop'], ['courtyard', 'Courtyard'], ['east', 'Bridge'],
    ].map(([preset, label]) => menuChip('region-' + preset, label, 'Center on ' + label, { type: 'preset', preset }, { width: 60 }))));
  const zoomPopup = Popup.new('world-camera-menu', zoom).w(52).h(hudSize).flex_none().anchor('top_right')
    .when(menuOpen, e => e.content(menu()));

  return [
    place(bounds.map, [map]), place(bounds.zoom, [zoomPopup, fit]),
    place(bounds.shelf, shelf), place(bounds.crosshair, [crosshair]),
  ];
}

function groundContactShadow(pos, spriteSize, cam) {
  const geom = groundShadowGeometry(pos, spriteSize, cam);
  if (!geom) return null;
  return div().absolute().left(geom.left).top(geom.top).w(geom.width).h(geom.height)
    .rounded_full().bg('#120B1E').opacity(0.34)
    .child(div().absolute().left(geom.innerLeft).top(geom.innerTop).w(geom.innerWidth).h(geom.innerHeight)
      .rounded_full().bg('#090512').opacity(0.38));
}

function bindCharacterPress(el, worker, trackWorker, focusWorker, _onMouseUp, { fromLabel = false } = {}) {
  return el.on_mouse_down('left', (event, cx) => {
    cx.stop_propagation();
    trackWorker(worker, event, { fromLabel, cx });
  }).on_click((event, cx) => {
    cx.stop_propagation();
    focusWorker(worker, cx, { fromLabel, event });
    cx.notify();
  });
}

function pixelProviderGlyph(provider, t) {
  const px = (x, y, w, h, color) => div().absolute().left(x).top(y).w(w).h(h).bg(color);
  const c = provider?.accent ?? t.muted ?? t.foreground ?? '#CFC4E6';
  const hi = isLightTheme(t) ? '#2C1F4A' : '#FFFFFF';
  const id = provider?.id ?? 'neutral';
  if (id === 'codex') {
    // Distinct square terminal prompt >_ silhouette (9x9)
    return div().relative().w(9).h(9).flex_none()
      .child(px(0, 1, 2, 1, c)).child(px(1, 2, 2, 1, c)).child(px(2, 3, 2, 2, hi))
      .child(px(1, 5, 2, 1, c)).child(px(0, 6, 2, 1, c))
      .child(px(5, 6, 4, 2, c));
  }
  if (id === 'antigravity') {
    // Distinct tall pointed "A" orbital chevron silhouette with bright apex star (9x9)
    return div().relative().w(9).h(9).flex_none()
      .child(px(4, 0, 1, 2, hi))
      .child(px(3, 1, 3, 2, c))
      .child(px(2, 3, 2, 2, c)).child(px(5, 3, 2, 2, c))
      .child(px(1, 5, 7, 1, hi))
      .child(px(1, 6, 2, 3, c)).child(px(6, 6, 2, 3, c));
  }
  if (id === 'claude') {
    // Distinct 8-ray sunburst spark (9x9)
    return div().relative().w(9).h(9).flex_none()
      .child(px(4, 0, 1, 9, c)).child(px(0, 4, 9, 1, c))
      .child(px(1, 1, 2, 2, c)).child(px(6, 1, 2, 2, c))
      .child(px(1, 6, 2, 2, c)).child(px(6, 6, 2, 2, c))
      .child(px(3, 3, 3, 3, hi));
  }
  if (id === 'gemini') {
    // Distinct 4-point diamond star (9x9)
    return div().relative().w(9).h(9).flex_none()
      .child(px(4, 0, 1, 9, c)).child(px(0, 4, 9, 1, c))
      .child(px(3, 2, 3, 5, c)).child(px(2, 3, 5, 3, c))
      .child(px(4, 4, 1, 1, hi));
  }
  if (id === 'opencode') {
    // Distinct code brackets <> silhouette (9x9)
    return div().relative().w(9).h(9).flex_none()
      .child(px(2, 2, 1, 1, c)).child(px(1, 3, 1, 1, c)).child(px(0, 4, 1, 1, hi)).child(px(1, 5, 1, 1, c)).child(px(2, 6, 1, 1, c))
      .child(px(6, 2, 1, 1, c)).child(px(7, 3, 1, 1, c)).child(px(8, 4, 1, 1, hi)).child(px(7, 5, 1, 1, c)).child(px(6, 6, 1, 1, c))
      .child(px(4, 2, 1, 5, c));
  }
  // Neutral hollow pixel ring for unknown/generic terminal sessions (distinct from all provider icons)
  return div().relative().w(9).h(9).flex_none()
    .child(px(3, 1, 3, 1, c)).child(px(3, 7, 3, 1, c))
    .child(px(1, 3, 1, 3, c)).child(px(7, 3, 1, 3, c))
    .child(px(2, 2, 1, 1, c)).child(px(6, 2, 1, 1, c))
    .child(px(2, 6, 1, 1, c)).child(px(6, 6, 1, 1, c));
}

function stageActorLabel(pos, worker, placed, t, trackWorker, focusWorker, onMouseUp, onHover) {
  const { character, status, active } = worker;
  const provider = resolveWorkerProviderIdentity(worker);
  const statusKind = placed.statusKind ?? (status.kind ?? status.label ?? '').toLowerCase();
  const isError = statusKind === 'error';
  const isBlocked = statusKind === 'blocked';
  const isWorking = statusKind === 'working';
  const badgeColor = active && status.color === t.dim
    ? (t.muted && t.muted !== t.dim ? t.muted : t.foreground) : status.color;
  // Context-aware compact Smart Labels during swimming & ferry riding (never hides Blocked/Error alerts or intentional hover!)
  const mode = ((pos.swimming || pos.aboard) && !isError && !isBlocked && !worker.hovered && placed.mode !== 'indicator' && placed.mode !== 'minimal')
    ? 'compact'
    : placed.mode;
  const compactText = placed.shortText ?? (placed.displayName ?? worker.displayName ?? character.name).split(/\s+/)[0];
  let labelEl;
  if (mode === 'minimal') {
    const light = isLightTheme(t);
    const dotColor = isWorking ? (status.color ?? t.accent ?? '#B88CFF') : badgeColor;
    const pillBg = light ? (provider.lightBg ?? '#EFEBF7') : (provider.badgeBg ?? '#241D35');
    const codeFg = light ? (provider.lightFg ?? '#4B3E6B') : (provider.accent ?? '#D4CBE8');
    const providerBorder = light ? (provider.lightBorder ?? '#7D6FA3') : (provider.badgeBorder ?? '#8D80AD');
    const borderCol = active || pos.isFollowed ? t.accent : providerBorder;
    const dotRim = light ? '#FFFFFF' : '#140E21';
    labelEl = h_flex().items_center().justify_center().gap(4).px(5).py(2).rounded(4)
      .bg(pillBg).opacity(0.96).border_1().border_color(borderCol).hover(s => s.border_color(t.accent))
      .whitespace_nowrap()
      .child(div().text_size(10).font_bold().text_color(codeFg).child(provider.short ?? '?'))
      .child(div().size(6).flex_none().rounded_full().bg(dotColor).border_1().border_color(dotRim));
  } else if (mode === 'indicator') {
    const dotColor = isWorking ? (status.color ?? t.accent ?? '#B88CFF') : (t.muted ?? t.dim ?? '#9E93B8');
    const ringColor = isWorking ? (status.color ?? t.accent ?? '#B88CFF') : (t.border ?? '#4A3F66');
    labelEl = div().size(14).rounded_full().flex().items_center().justify_center()
      .bg(t.chrome).opacity(0.92).border_1().border_color(ringColor).hover(s => s.border_color(t.accent))
      .child(div().size(6).flex_none().rounded_full().bg(dotColor));
  } else if (mode === 'warning' || mode === 'warning-compact') {
    const light = isLightTheme(t);
    const warnColor = isError ? (status.color ?? '#FF6B8B') : (status.color ?? '#FFBE73');
    const warnBg = light ? (isError ? '#FFF1F3' : '#FFF8E6') : (isError ? '#331221' : '#312110');
    labelEl = h_flex().max_w_full().min_w(0).items_center().justify_center().gap(4).px(6).py(1).rounded(5)
      .bg(warnBg).opacity(0.96).border_1().border_color(warnColor).hover(s => s.border_color(t.foreground))
      .overflow_hidden().whitespace_nowrap().text_size(9).font_semibold().text_color(warnColor)
      .child(div().size(5).flex_none().rounded_full().bg(warnColor))
      .child(div().min_w(0).overflow_hidden().whitespace_nowrap().truncate().child(placed.shortText));
  } else if (mode === 'compact') {
    labelEl = h_flex().max_w_full().min_w(0).items_center().gap(4).px(5).py(1).rounded(4)
      .bg(t.chrome).opacity(0.92).border_1().border_color(t.border).hover(s => s.border_color(t.accent))
      .overflow_hidden().whitespace_nowrap().text_size(9).text_color(t.muted ?? t.foreground)
      .child(div().size(4).flex_none().rounded_full().bg(badgeColor))
      .child(div().min_w(0).overflow_hidden().whitespace_nowrap().truncate().child(compactText));
  } else {
    const fullName = placed.displayName ?? worker.displayName ?? character.name;
    const borderCol = isError || isBlocked ? status.color : (active || pos.isFollowed ? t.accent : status.color);
    const statusText = provider.id !== 'neutral' ? `${status.label} · ${provider.label}` : status.label;
    labelEl = v_flex().max_w_full().min_w(0).items_center().px(6).py(2).rounded(5)
      .bg(t.chrome).opacity(0.97)
      .border_1().border_color(borderCol).hover(s => s.border_color(t.accent))
      .overflow_hidden().whitespace_nowrap().text_size(10)
      .child(div().min_w(0).overflow_hidden().whitespace_nowrap().truncate()
        .font_semibold().text_color(t.foreground).child(fullName))
      .child(h_flex().min_w(0).gap(4).items_center().text_color(badgeColor)
        .child(div().size(5).flex_none().rounded_full().bg(badgeColor))
        .child(div().min_w(0).truncate().child(statusText)));
  }

  const label = v_flex().id('world-label-' + pos.key).absolute()
    .left(placed.left).top(placed.top).w(placed.width).items_center()
    .on_hover((hovered, cx) => onHover?.(pos.key, hovered, cx))
    .cursor_pointer().tooltip(workerNameTooltip(worker, placed.displayName ?? worker.displayName ?? character.name, status.label))
    .accessibility_label(`${worker.name}, ${placed.displayName ?? worker.displayName ?? character.name}, ${status.label}`)
    .child(labelEl);
  return bindCharacterPress(label, worker, trackWorker, focusWorker, onMouseUp, { fromLabel: true });
}

// Crisp pixel-art icon primitives built on native GPUI-kit div() rectangles (zero DOM/CSS).
function pixelHeartIcon(compact = false) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const pink = '#FF8AC8';
  const hi = '#FFD6EC';
  const w = 7 * s;
  const h = 6 * s;
  return div().relative().w(w).h(h).flex_none()
    .child(px(1, 0, 2, 1, pink))
    .child(px(4, 0, 2, 1, pink))
    .child(px(0, 1, 7, 2, pink))
    .child(px(1, 1, 1, 1, hi))
    .child(px(1, 3, 5, 1, pink))
    .child(px(2, 4, 3, 1, pink))
    .child(px(3, 5, 1, 1, pink));
}

function pixelDotsIcon(compact = false) {
  const dotSize = compact ? 4 : 5;
  const gap = compact ? 4 : 5;
  const dot = () => div().size(dotSize).flex_none().rounded_full().bg('#F5F0FF');
  return h_flex().items_center().justify_center().gap(gap)
    .child(dot()).child(dot()).child(dot());
}

function pixelSparkleIcon(compact = false) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const gold = '#FFE07D';
  const core = '#FFF9E0';
  const size = 7 * s;
  return div().relative().w(size).h(size).flex_none()
    .child(px(3, 0, 1, 7, gold))
    .child(px(0, 3, 7, 1, gold))
    .child(px(2, 2, 3, 3, gold))
    .child(px(3, 1, 1, 5, core))
    .child(px(1, 3, 5, 1, core));
}

// Top-layer, pointer-transparent social expression bubble anchored above projected sprite bounds.
function socialExpressionOverlay(expr) {
  if (!expr || !expr.render) return null;
  if (expr.mode === 'overview') {
    return div().id('world-social-overview-cue').absolute()
      .left(expr.x).top(expr.y).w(expr.width).h(expr.height).rounded(5)
      .bg('#1E1530').opacity(0.95).border_1().border_color('#F5A4D0')
      .flex().items_center().justify_center()
      .child(pixelHeartIcon(true));
  }

  const isHeart = expr.kind === 'greet_heart';
  const isSparkle = expr.kind === 'react_sparkle';
  const rimColor = isHeart ? '#F5A4D0' : (isSparkle ? '#FFD97D' : '#D8C6FF');
  const icon = isHeart
    ? pixelHeartIcon(!!expr.compact)
    : (isSparkle ? pixelSparkleIcon(!!expr.compact) : pixelDotsIcon(!!expr.compact));
  const tailH = expr.tailH ?? 5;
  const tailX = expr.tailX ?? Math.round(expr.width / 2 - 4);

  return div().id('world-social-expression').absolute()
    .left(expr.x).top(expr.y).w(expr.width).h(expr.height + tailH)
    .child(div().absolute().left(0).top(0).w(expr.width).h(expr.height).rounded(6)
      .bg('#1E1530').opacity(0.96).border_2().border_color(rimColor)
      .flex().items_center().justify_center()
      .child(icon))
    .child(div().absolute().left(tailX).top(expr.height - 2).w(8).h(3).bg('#1E1530'))
    .child(div().absolute().left(tailX + 1).top(expr.height).w(6).h(2).bg(rimColor))
    .child(div().absolute().left(tailX + 2).top(expr.height + 2).w(4).h(2).bg(rimColor));
}

function pixelTeaIcon(compact = false) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const steam = '#E8D4FF';
  const cup = '#F5EEFF';
  const tea = '#FF8AC8';
  return div().relative().w(7 * s).h(6 * s).flex_none()
    .child(px(1, 0, 1, 2, steam))
    .child(px(3, 0, 1, 1, steam))
    .child(px(0, 2, 5, 1, tea))
    .child(px(0, 3, 5, 2, cup))
    .child(px(1, 5, 3, 1, cup))
    .child(px(5, 3, 2, 1, cup))
    .child(px(6, 3, 1, 2, cup))
    .child(px(5, 4, 1, 1, cup));
}

function pixelWorkshopIcon(compact = false) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const gear = '#D8C6FF';
  const hi = '#F5F0FF';
  const hole = '#1E1530';
  return div().relative().w(7 * s).h(7 * s).flex_none()
    .child(px(3, 0, 1, 7, gear))
    .child(px(0, 3, 7, 1, gear))
    .child(px(1, 1, 5, 5, gear))
    .child(px(2, 1, 2, 1, hi))
    .child(px(2, 2, 3, 3, hole))
    .child(px(3, 3, 1, 1, hi));
}

function pixelHarborIcon(compact = false) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const wave = '#7AD7FF';
  const foam = '#E0F7FF';
  return div().relative().w(7 * s).h(6 * s).flex_none()
    .child(px(1, 1, 2, 1, foam))
    .child(px(5, 1, 1, 1, foam))
    .child(px(0, 2, 3, 1, wave))
    .child(px(3, 3, 2, 1, wave))
    .child(px(5, 2, 2, 1, wave))
    .child(px(0, 4, 2, 1, wave))
    .child(px(2, 5, 3, 1, wave))
    .child(px(5, 4, 2, 1, wave));
}

function pixelCoopTeaIcon(compact = false, elapsedMs = 0) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const pulse = Math.floor((elapsedMs ?? 0) / 500) % 2;
  const steam = '#FFD6EC';
  const steamHi = '#FFF4FA';
  const cup = '#F5EEFF';
  const tea = '#FF8AC8';
  // Warm pink steaming teacup with subtle 2-frame rising steam drift
  return div().relative().w(8 * s).h(7 * s).flex_none()
    .child(px(1 + pulse, 0, 1, 1, steamHi))
    .child(px(2 - pulse, 1, 1, 1, steam))
    .child(px(4 + (1 - pulse), 0, 1, 1, steam))
    .child(px(4, 1, 1, 1, steamHi))
    .child(px(1, 3, 5, 1, tea))
    .child(px(1, 4, 5, 2, cup))
    .child(px(2, 6, 3, 1, cup))
    .child(px(6, 4, 2, 1, cup))
    .child(px(7, 4, 1, 2, cup))
    .child(px(6, 5, 1, 1, cup));
}

function pixelCoopHarborIcon(compact = false, elapsedMs = 0) {
  const s = compact ? 1 : 2;
  const px = (x, y, w, h, color) => div().absolute().left(x * s).top(y * s).w(w * s).h(h * s).bg(color);
  const pulse = Math.floor((elapsedMs ?? 0) / 500) % 2;
  const wave = '#7AD7FF';
  const foam = '#E0F7FF';
  const star = '#FFF6C8';
  // Cyan sea waves with subtle 2-frame water sparkle
  return div().relative().w(8 * s).h(7 * s).flex_none()
    .child(px(pulse ? 5 : 2, 0, 1, 1, star))
    .child(px(pulse ? 1 : 6, 1, 1, 1, foam))
    .child(px(1, 2, 2, 1, foam))
    .child(px(5, 2, 2, 1, foam))
    .child(px(0, 3, 3, 1, wave))
    .child(px(3, 4, 2, 1, wave))
    .child(px(5, 3, 3, 1, wave))
    .child(px(0, 5, 2, 1, wave))
    .child(px(2, 6, 4, 1, wave))
    .child(px(6, 5, 2, 1, wave));
}

function activityCueTheme(kind, elapsedMs = 0) {
  switch (kind) {
    case 'activity_shrine': return { rim: '#FFD97D', icon: c => pixelSparkleIcon(c) };
    case 'activity_tea': return { rim: '#F5A4D0', icon: c => pixelTeaIcon(c) };
    case 'activity_workshop': return { rim: '#C9B6FF', icon: c => pixelWorkshopIcon(c) };
    case 'activity_dock': return { rim: '#7AD7FF', icon: c => pixelHarborIcon(c) };
    case 'coop_tea': return { rim: '#FF9AD0', icon: c => pixelCoopTeaIcon(c, elapsedMs) };
    case 'coop_harbor': return { rim: '#7AD7FF', icon: c => pixelCoopHarborIcon(c, elapsedMs) };
    default: return { rim: '#FFD97D', icon: c => pixelSparkleIcon(c) };
  }
}

// Top-layer, pointer-transparent solo/cooperative landmark activity cue bubble (or compact Overview pip).
function activityCueOverlay(cue, idPrefix = 'world-activity') {
  if (!cue || !cue.render) return null;
  const spec = activityCueTheme(cue.cueKind ?? cue.kind, cue.elapsedMs ?? 0);
  if (cue.mode === 'overview') {
    return div().id(idPrefix + '-overview-pip').absolute()
      .left(cue.x).top(cue.y).w(cue.width).h(cue.height).rounded(4)
      .bg('#1E1530').opacity(0.95).border_1().border_color(spec.rim)
      .flex().items_center().justify_center()
      .child(spec.icon(true));
  }
  const tailH = cue.tailH ?? 5;
  const tailX = cue.tailX ?? Math.round(cue.width / 2 - 4);
  return div().id(idPrefix + '-cue').absolute()
    .left(cue.x).top(cue.y).w(cue.width).h(cue.height + tailH)
    .tooltip(cue.tooltip ?? 'Island activity (decorative)')
    .accessibility_label(cue.tooltip ?? 'Island activity (decorative)')
    .child(div().absolute().left(0).top(0).w(cue.width).h(cue.height).rounded(6)
      .bg('#1E1530').opacity(0.96).border_2().border_color(spec.rim)
      .flex().items_center().justify_center()
      .child(spec.icon(!!cue.compact)))
    .child(div().absolute().left(tailX).top(cue.height - 2).w(8).h(3).bg('#1E1530'))
    .child(div().absolute().left(tailX + 1).top(cue.height).w(6).h(2).bg(spec.rim))
    .child(div().absolute().left(tailX + 2).top(cue.height + 2).w(4).h(2).bg(spec.rim));
}

function buildActorSpriteContent(pos, worker, animation, spriteSize, footScale, groupAura) {
  const { character, status, decoration, effect } = worker;
  // Only render walk.png during actual movement ('walk'). Stationary arrival, social interactions,
  // and landmark activities MUST use stationary atlas poses (never frozen mid-stride walk Frame 0).
  const walk = pos.state === 'walk'
    ? walkPose(worker.walk, pos.facing, pos.phase ?? 0)
    : undefined;
  const socialDeco = (!decoration && pos.social?.greeting && status.label === 'Idle')
    ? { kind: 'conversation' }
    : decoration;
  const sprite = walk
    ? atlasSprite({ ...walk, id: character.id }, spriteSize)
    : minerPortrait(character.id, animation, pos.key, spriteSize, socialDeco, { world: true, groupAura });
  const footShift = Math.round((walk?.footOffset ?? footing[character.id] ?? 0) * footScale);
  return { sprite, effect, footShift };
}

function stageActorSprite(pos, worker, animation, spriteSize, footScale, groupAura, t, trackWorker, focusWorker, onMouseUp, onHover, proximitySample = null, heldSample = null, swimSample = null, envSample = null, now = 0, ferryBobY = 0, reducedMotion = false) {
  const { character, status } = worker;
  const statusKind = worker.agentStatus ?? status?.kind ?? 'idle';
  const effectiveSize = pos.aboard ? Math.max(24, Math.round(spriteSize * SEATED_FERRY_SPRITE_SCALE)) : spriteSize;
  const interact = resolveInteractPoseForActor({
    interactSpec: worker.interact,
    statusKind,
    heldSample,
    swimSample,
    proximitySample,
    envSample,
    aboard: !!pos.aboard,
    facing: pos.facing,
    now,
  });
  const dedicatedWork = !interact ? resolveWorkPoseForActor({
    workSpec: worker.work,
    statusKind,
    state: pos.state,
    held: !!pos.held || !!heldSample,
    swimming: !!pos.swimming || !!swimSample,
    aboard: !!pos.aboard,
    socialActive: !!(pos.social?.greeting || pos.social?.waitingPartner),
    now,
    reducedMotion,
  }) : null;

  let sprite;
  let effect;
  let footShift;
  if (interact) {
    sprite = atlasSprite({ ...interact, id: character.id }, effectiveSize);
    effect = worker.effect;
    footShift = 0;
  } else if (dedicatedWork) {
    sprite = atlasSprite({ ...dedicatedWork, id: character.id }, effectiveSize);
    effect = worker.effect;
    // Align dedicated work.png anchor y=123/128 cleanly to ground contact
    footShift = Math.round(effectiveSize * ((128 - (dedicatedWork.anchor?.[1] ?? 123)) / 128));
  } else {
    ({ sprite, effect, footShift } = buildActorSpriteContent(pos, worker, animation, effectiveSize, effectiveSize / STAGE_SPRITE_SIZE, groupAura));
  }

  const offsetX = heldSample?.offsetX ?? 0;
  const offsetY = (proximitySample?.offsetY ?? 0) + (heldSample?.liftY ?? 0) + (swimSample?.bobY ?? 0) + (pos.aboard ? ferryBobY : 0);

  // Avoid double-cropping dedicated pre-cropped swimming frames (y=82/80 inside 128x128 cell);
  // retain 62% overflow_hidden waterline crop for fallback atlas.png sprites.
  // For seated ferry passengers, align INTERACT_ANCHORS.seated[1] (118/128) to the cockpit bench
  // with subtle gunwale rim tuck (114/128) so boots sit inside the wooden hull.
  let boxH = effectiveSize;
  let spriteBody = sprite;
  let topPx;
  if (swimSample && interact?.preCroppedWaterline) {
    // Dedicated swim_happy / swim_fearful: align cell waterline (~64%) to pos.screenY without double cropping
    const waterlineOffset = Math.round(effectiveSize * (swimSample.panic ? 80 / 128 : 82 / 128));
    topPx = Math.round(pos.screenY - waterlineOffset + offsetY);
  } else if (swimSample) {
    boxH = Math.max(12, Math.round(effectiveSize * (swimSample.clipRatio ?? 0.62)));
    spriteBody = div().w(effectiveSize).h(boxH).overflow_hidden().child(sprite);
    topPx = Math.round(pos.screenY - boxH + offsetY);
  } else if (pos.aboard && interact?.seated) {
    const seatedAnchorOffset = Math.round(effectiveSize * (INTERACT_ANCHORS.seated[1] / 128));
    boxH = Math.max(16, Math.round(effectiveSize * (114 / 128)));
    spriteBody = div().w(effectiveSize).h(boxH).overflow_hidden().child(sprite);
    topPx = Math.round(pos.screenY - seatedAnchorOffset + offsetY);
  } else {
    topPx = Math.round(pos.screenY - effectiveSize + footShift + offsetY);
  }

  // No hover background, ring, or opacity shift on the sprite wrapper: preserves crisp pixel silhouette.
  const tile = div().id('world-worker-' + pos.key).absolute()
    .on_hover((hovered, cx) => onHover?.(pos.key, hovered, cx))
    .left(Math.round(pos.screenX - effectiveSize / 2 + offsetX))
    .top(topPx)
    .w(effectiveSize).h(boxH).cursor_pointer()
    .tooltip(workerNameTooltip(worker, worker.displayName ?? character.name, status.label))
    .accessibility_label(`${worker.name}, ${worker.displayName ?? character.name}, ${status.label}`)
    .when(!!effect, el => el.child(skillPixels(effect, true)))
    .child(spriteBody)
    .when(!!effect, el => el.child(skillPixels(effect, false)));
  return bindCharacterPress(tile, worker, trackWorker, focusWorker, onMouseUp, { fromLabel: false });
}

// Pointer-transparent visibility pass rendered above foreground occluders ONLY for priority workers
// (Working, Blocked, Error, Completed, or focused/followed) whose sprite meaningfully overlaps an occluder.
function stageActorVisibilityPass(pos, worker, animation, spriteSize, footScale, groupAura, opacity) {
  const { sprite, effect, footShift } = buildActorSpriteContent(pos, worker, animation, spriteSize, footScale, groupAura);
  return div().absolute()
    .left(Math.round(pos.screenX - spriteSize / 2))
    .top(Math.round(pos.screenY - spriteSize + footShift))
    .size(spriteSize).opacity(opacity)
    .when(!!effect, el => el.child(skillPixels(effect, true)))
    .child(sprite)
    .when(!!effect, el => el.child(skillPixels(effect, false)));
}

export function worldStageScene(projected, stage, workers, animation, t, ambient, objects, groupAura, trackWorker, focusWorker, {
  debug = false,
  corridors = [],
  socialDebug = null,
  socialExpression = null,
  activityDebug = null,
  activityCue = null,
  coopDebug = null,
  coopCue = null,
  depthEnabled = true,
  occlusionAssets = null,
  backgroundAssets = null,
  expandedWorldAssets = null,
  compactShelf = true,
  shelfControls = null,
  menuOpen = false,
  setMenuOpen = () => {},
  camFocus = null,
  stageFocus = null,
  onStageResize = null,
  clickReactionFor = null,
  proximityReactionFor = null,
  heldReactionFor = null,
  swimSampleFor = null,
  envSampleFor = null,
  ferrySnapshot = null,
  now = Date.now(),
  onCharacterMouseUp = null,
  onCharacterHover = null,
  previousLabels = null,
  onLabelLayout = null,
  labelCache = null,
  labelMode = DEFAULT_WORLD_LABEL_MODE,
  workingAuraEnabled = true,
  workingAuraIntensity = DEFAULT_WORKING_AURA_INTENSITY,
  onCameraAction = () => {},
  isDraggingMap = false,
  onStageMouseDown = null,
  onStageMouseMove = null,
  onStageMouseUp = null,
  onStageWindowMouseMove = null,
  onStageWindowMouseUp = null,
  onStageEscape = null,
  onStageWheel = null,
} = {}) {
  const cam = stage.camera;
  const isOverview = cam.mode === 'overview';
  const tileW = stage.tileWidth();
  const spriteSize = stage.spriteSize ?? STAGE_SPRITE_SIZE;
  const footScale = spriteSize / STAGE_SPRITE_SIZE;
  const markerSize = stage.width < 300 ? 18 : 22;
  const bounds = computeWorldHudBounds(stage.width, stage.height);
  const hudBounds = Object.values(bounds);
  const clearCue = cue => {
    if (!cue?.render) return cue;
    const rect = avoidWorldHud({ x: cue.x, y: cue.y, w: cue.width, h: cue.height + (cue.tailH ?? 5) },
      hudBounds, stage.width, stage.height);
    return rect ? { ...cue, x: rect.x, y: rect.y } : { ...cue, render: false };
  };
  socialExpression = clearCue(socialExpression);
  activityCue = clearCue(activityCue);
  coopCue = clearCue(coopCue);
  const visibleProjected = projected.filter(pos => pos.visible);

  let worldLayers = [];
  let labelLayers = [];

  if (isOverview) {
    // Overview bypasses sprites, ground shadows, and foreground occluders: lightweight markers only.
    const overviewList = spreadOverviewMarkers(visibleProjected, cam, markerSize);
    worldLayers = overviewList.map(pos => {
      const worker = workers.get(pos.key);
      if (!worker) return null;
      const { character, status, active } = worker;
      const badgeColor = active && status.color === t.dim
        ? (t.muted && t.muted !== t.dim ? t.muted : t.foreground) : status.color;
      const initial = Array.from(worker.displayName ?? character.name)[0]?.toUpperCase();
      const box = avoidWorldHud({
        x: Math.round(pos.displayX - markerSize / 2), y: Math.round(pos.displayY - markerSize / 2),
        w: markerSize, h: markerSize,
      }, hudBounds, stage.width, stage.height);
      if (!box) return null;
      const marker = div().id('world-marker-' + pos.key).absolute().left(box.x).top(box.y)
        .size(markerSize).rounded_full().flex().items_center().justify_center()
        .bg(active ? t.selected : t.chrome).border_2().border_color(active ? t.accent : status.color)
        .text_size(10).font_bold().text_color(badgeColor)
        .cursor_pointer().hover(s => s.border_color(t.foreground))
        .tooltip(`${workerNameTooltip(worker, worker.displayName ?? character.name, status.label)} (click to focus)`)
        .accessibility_label(`${worker.name}, ${worker.displayName ?? character.name}, ${status.label}`)
        .child(initial);
      return bindCharacterPress(marker, worker, trackWorker, focusWorker, onCharacterMouseUp);
    }).filter(Boolean);
  } else {
    // Explore/Follow mode: Layer 1 interleaves ground shadows, actor sprites, and foreground occluder masks in canonical depthY order.
    const verifiedIds = depthEnabled ? occlusionAssets : new Set();
    const depthItems = buildDepthOrder(visibleProjected, cam, { verifiedIds });
    for (const item of depthItems) {
      if (item.kind === 'occluder') {
        // Pointer-transparent foreground mask derived from sakura-island-v3.png
        worldLayers.push(image(item.occluder.asset).absolute()
          .left(item.proj.left).top(item.proj.top).w(item.proj.width).h(item.proj.height));
      } else {
        const worker = workers.get(item.pos.key);
        if (!worker) continue;
        const swimSample = swimSampleFor?.(item.pos.key) ?? null;
        const envSample = envSampleFor?.(item.pos.key) ?? null;
        const heldSample = heldReactionFor?.(item.pos.key) ?? null;
        if (depthEnabled && !swimSample && !item.pos.aboard) {
          const shadow = groundContactShadow(item.pos, spriteSize, cam);
          if (shadow) worldLayers.push(shadow);
        }
        // Working Aura back layer (soft 2-band halo + ground-contact energy ring strictly BEHIND sprite)
        const auraLayout = computeWorkingAuraLayout(item.pos, {
          charId: worker.character?.id,
          statusKind: worker.agentStatus ?? worker.status?.kind ?? 'idle',
          enabled: workingAuraEnabled,
          intensity: workingAuraIntensity,
          spriteSize,
          held: !!item.pos.held || !!heldSample,
          swimming: !!item.pos.swimming || !!swimSample,
          aboard: !!item.pos.aboard,
          socialActive: !!(item.pos.social?.greeting || item.pos.social?.waitingPartner),
          reducedMotion: !!ambient?.reducedMotion,
          now,
        });
        if (auraLayout) {
          worldLayers.push(
            div().absolute().left(auraLayout.halo.left).top(auraLayout.halo.top)
              .w(auraLayout.halo.width).h(auraLayout.halo.height).rounded_full()
              .bg(auraLayout.color).opacity(auraLayout.halo.opacity),
            div().absolute().left(auraLayout.innerHalo.left).top(auraLayout.innerHalo.top)
              .w(auraLayout.innerHalo.width).h(auraLayout.innerHalo.height).rounded_full()
              .bg(auraLayout.color).border_1().border_color('#FFFFFF').opacity(auraLayout.innerHalo.opacity),
            div().absolute().left(auraLayout.ringContrast.left).top(auraLayout.ringContrast.top)
              .w(auraLayout.ringContrast.width).h(auraLayout.ringContrast.height).rounded_full()
              .bg(auraLayout.ringContrast.color).opacity(auraLayout.ringContrast.opacity),
            div().absolute().left(auraLayout.ring.left).top(auraLayout.ring.top)
              .w(auraLayout.ring.width).h(auraLayout.ring.height).rounded_full()
              .bg(auraLayout.color).opacity(auraLayout.ring.fillOpacity),
            div().absolute().left(auraLayout.ring.left).top(auraLayout.ring.top)
              .w(auraLayout.ring.width).h(auraLayout.ring.height).rounded_full()
              .border_2().border_color(auraLayout.color).opacity(auraLayout.ring.opacity),
          );
        }
        worldLayers.push(stageActorSprite(item.pos, worker, animation, spriteSize, footScale, groupAura, t, trackWorker, focusWorker, onCharacterMouseUp, onCharacterHover, proximityReactionFor?.(item.pos.key) ?? null, heldSample, swimSample, envSample, now, ferrySnapshot?.bobY ?? 0, !!ambient?.reducedMotion));
        if (auraLayout?.particles?.length) {
          for (const p of auraLayout.particles) {
            if (hudBounds.some(rect => p.x < rect.x + rect.w && p.x + p.w > rect.x && p.y < rect.y + rect.h && p.y + p.h > rect.y)) continue;
            worldLayers.push(
              div().absolute().left(p.x).top(p.y).w(p.w).h(p.h)
                .bg(p.color).border_1().border_color(p.borderColor ?? '#160E26').opacity(p.opacity),
            );
          }
        }
      }
    }
    // Layer 1.5: Smart per-actor visibility pass above foreground occluders ONLY for priority workers
    // (Working, Blocked, Error, Completed, or focused/followed) meaningfully overlapped by a foreground mask.
    const smartVisibility = planSmartOcclusionVisibility(visibleProjected, workers, cam, {
      spriteSize,
      footOffsetFor: (_pos, w) => stageFootOffset(w?.character?.id, w?.walk, footScale),
      animationStateFor: key => animation.stateFor(key),
      verifiedIds,
      depthEnabled,
    });
    for (const pos of visibleProjected) {
      const boost = smartVisibility.get(pos.key);
      if (!boost) continue;
      const worker = workers.get(pos.key);
      if (!worker) continue;
      worldLayers.push(stageActorVisibilityPass(pos, worker, animation, spriteSize, footScale, groupAura, boost.opacity));
    }
    // Layer 2: Deterministic bounded screen-space status labels remain readable and clickable above foreground occluders.
    const occupiedRects = [];
    for (const cue of [socialExpression, activityCue, coopCue]) {
      if (cue?.render && cue.mode !== 'overview') {
        occupiedRects.push({ x: cue.x, y: cue.y, w: cue.width, h: cue.height + (cue.tailH ?? 5) });
      }
    }
    const labelOptions = {
      stageWidth: stage.width,
      stageHeight: stage.height,
      spriteSize,
      tileW,
      zoom: stage.zoom,
      occupiedRects,
      hudBounds,
      previousLabels,
      labelMode,
    };
    const placedLabels = labelCache
      ? labelCache.resolve(visibleProjected, workers, labelOptions)
      : layoutStageLabels(visibleProjected, workers, labelOptions);
    onLabelLayout?.(placedLabels);
    // Render low-priority labels first so higher-priority focused/busy labels paint on top if dense.
    const orderedForPaint = [...visibleProjected].sort((a, b) =>
      ((placedLabels.get(a.key)?.priority ?? 0) - (placedLabels.get(b.key)?.priority ?? 0)) || a.key.localeCompare(b.key)
    );
    labelLayers = orderedForPaint.map(pos => {
      const worker = workers.get(pos.key);
      const placed = placedLabels.get(pos.key);
      return worker && placed ? stageActorLabel(pos, worker, placed, t, trackWorker, focusWorker, onCharacterMouseUp, onCharacterHover) : null;
    }).filter(Boolean);
  }

  const expandedReady = isExpandedWorldReady(expandedWorldAssets);

  const workingLayers = !isOverview ? visibleProjected.flatMap(pos => {
    const worker = workers.get(pos.key);
    if (!worker || (worker.agentStatus ?? worker.status?.kind) !== 'working') return [];
    if (pos.state === 'walk' || pos.held || pos.swimming || pos.aboard) return [];
    const pixels = projectWorkingPixels(pos, spriteSize, now, { reducedMotion: !!ambient?.reducedMotion });
    return pixels.filter(({ x, y, w, h }) =>
      !hudBounds.some(rect => x < rect.x + rect.w && x + w > rect.x && y < rect.y + rect.h && y + h > rect.y))
      .map(({ x, y, w, h, color, opacity }) =>
        div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity));
  }) : [];

  // Readable 20x20 functional landmark symbols with concise two-line hover tooltips (P1 #5).
  const locationLayers = !isOverview ? WORLD_LOCATIONS.map(loc => {
    if (loc.expandedOnly && !expandedReady) return null;
    const iconBox = 20;
    const half = 10;
    const lx = Math.round(cam.offsetX + loc.x * cam.scale) - half;
    const ly = Math.round(cam.offsetY + loc.y * cam.scale) - half;
    if (lx < 4 || ly < 4 || lx + iconBox > stage.width - 4 || ly + iconBox > stage.height - 4) return null;
    if (hudBounds.some(rect => lx < rect.x + rect.w + 2 && lx + iconBox > rect.x - 2 && ly < rect.y + rect.h + 2 && ly + iconBox > rect.y - 2)) {
      return null;
    }
    const palette = loc.category === 'work'
      ? { rim: '#FFD97D', glyph: '#FFE8A3', hi: '#FFF8DF' }
      : loc.category === 'shrine'
        ? { rim: '#FFBE73', glyph: '#FFE0A8', hi: '#FFF6E0' }
        : loc.category === 'social'
          ? { rim: '#FF9AD0', glyph: '#FFC4E5', hi: '#FFF0F8' }
          : loc.category === 'rest'
            ? { rim: '#C9B6FF', glyph: '#E6DAFF', hi: '#FFFFFF' }
            : loc.category === 'ferry'
              ? { rim: '#7AD7FF', glyph: '#BFEAFF', hi: '#F0FAFF' }
              : loc.category === 'hideout'
                ? { rim: '#F29AC7', glyph: '#FFD6EC', hi: '#FFF4FA' }
                : { rim: '#8AE6B8', glyph: '#C4FFE0', hi: '#F0FFF7' };
    const px = (x, y, w, h, col = palette.glyph) => div().absolute().left(x).top(y).w(w).h(h).bg(col);
    let glyph;
    if (loc.category === 'work') {
      // Crisp 10x10 workshop hammer icon
      glyph = div().relative().w(10).h(10)
        .child(px(1, 1, 7, 3, palette.hi))
        .child(px(2, 2, 5, 1, palette.glyph))
        .child(px(4, 4, 2, 5, palette.glyph));
    } else if (loc.category === 'shrine') {
      // Crisp 10x10 mini torii gate icon
      glyph = div().relative().w(10).h(10)
        .child(px(0, 1, 10, 2, palette.hi))
        .child(px(1, 4, 8, 1, palette.glyph))
        .child(px(2, 3, 2, 6, palette.glyph))
        .child(px(6, 3, 2, 6, palette.glyph));
    } else if (loc.category === 'social') {
      // Crisp 10x10 pixel heart/chat social icon
      glyph = div().relative().w(10).h(10)
        .child(px(1, 1, 3, 2, palette.hi)).child(px(6, 1, 3, 2, palette.hi))
        .child(px(0, 3, 10, 3, palette.glyph))
        .child(px(2, 6, 6, 2, palette.glyph))
        .child(px(4, 8, 2, 1, palette.glyph));
    } else if (loc.category === 'rest') {
      // Crisp 10x10 steaming teacup icon
      glyph = div().relative().w(10).h(10)
        .child(px(2, 0, 1, 2, palette.hi)).child(px(5, 0, 1, 2, palette.hi))
        .child(px(1, 3, 6, 5, palette.glyph))
        .child(px(7, 4, 2, 3, palette.glyph))
        .child(px(2, 8, 4, 1, palette.hi));
    } else if (loc.category === 'ferry') {
      // Crisp 10x10 wooden boat + wave icon
      glyph = div().relative().w(10).h(10)
        .child(px(4, 1, 1, 4, palette.hi))
        .child(px(5, 1, 3, 3, palette.glyph))
        .child(px(1, 5, 8, 2, palette.hi))
        .child(px(2, 7, 6, 1, palette.glyph))
        .child(px(0, 9, 10, 1, palette.rim));
    } else if (loc.category === 'hideout') {
      // Crisp 10x10 sakura blossom icon
      glyph = div().relative().w(10).h(10)
        .child(px(4, 0, 2, 3, palette.glyph))
        .child(px(4, 7, 2, 3, palette.glyph))
        .child(px(0, 4, 3, 2, palette.glyph))
        .child(px(7, 4, 3, 2, palette.glyph))
        .child(px(3, 3, 4, 4, palette.hi));
    } else {
      // Crisp 10x10 crystal mine pickaxe/gem icon
      glyph = div().relative().w(10).h(10)
        .child(px(4, 0, 2, 2, palette.hi))
        .child(px(2, 2, 6, 3, palette.glyph))
        .child(px(1, 5, 8, 2, palette.hi))
        .child(px(3, 7, 4, 2, palette.glyph));
    }
    return div().id('world-loc-' + loc.id).absolute().left(lx).top(ly).size(iconBox).rounded(5)
      .bg('#1A132B').opacity(0.76).border_1().border_color(palette.rim)
      .hover(s => s.opacity(0.98).border_color('#FFFFFF'))
      .flex().items_center().justify_center()
      .tooltip(`${loc.name}\n${loc.role}`)
      .accessibility_label(`${loc.name}: ${loc.role}`)
      .child(glyph);
  }).filter(Boolean) : [];

  const proximityLayers = (!isOverview && proximityReactionFor) ? visibleProjected.flatMap(pos => {
    const sample = proximityReactionFor(pos.key);
    if (!sample) return [];
    const pixels = projectProximityPixels(sample, pos, spriteSize);
    return pixels.filter(({ x, y, w, h }) =>
      !hudBounds.some(rect => x < rect.x + rect.w && x + w > rect.x && y < rect.y + rect.h && y + h > rect.y))
      .map(({ x, y, w, h, color, opacity }) =>
        div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity));
  }) : [];

  const heldLayers = (!isOverview && heldReactionFor) ? visibleProjected.flatMap(pos => {
    const sample = heldReactionFor(pos.key);
    if (!sample) return [];
    const pixels = projectHeldPixels(sample, pos, spriteSize);
    return pixels.filter(({ x, y, w, h }) =>
      !hudBounds.some(rect => x < rect.x + rect.w && x + w > rect.x && y < rect.y + rect.h && y + h > rect.y))
      .map(({ x, y, w, h, color, opacity }) =>
        div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity));
  }) : [];

  const swimLayers = (!isOverview && swimSampleFor) ? visibleProjected.flatMap(pos => {
    const sample = swimSampleFor(pos.key);
    if (!sample) return [];
    const pixels = projectSwimPixels(sample, pos, spriteSize);
    return pixels.filter(({ x, y, w, h }) =>
      !hudBounds.some(rect => x < rect.x + rect.w && x + w > rect.x && y < rect.y + rect.h && y + h > rect.y))
      .map(({ x, y, w, h, color, opacity }) =>
        div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity));
  }) : [];

  const envLayers = (!isOverview && envSampleFor) ? visibleProjected.flatMap(pos => {
    const sample = envSampleFor(pos.key);
    if (!sample) return [];
    const pixels = projectEnvironmentPixels(sample, pos, spriteSize);
    return pixels.filter(({ x, y, w, h }) =>
      !hudBounds.some(rect => x < rect.x + rect.w && x + w > rect.x && y < rect.y + rect.h && y + h > rect.y))
      .map(({ x, y, w, h, color, opacity }) =>
        div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity));
  }) : [];

  // The additive pixels stay readable above foreground art. Nameplates,
  // activity cues and the HUD keep their established top layers.
  const clickLayers = clickReactionFor ? visibleProjected.flatMap(pos => {
    const sample = clickReactionFor(pos.key);
    if (!sample) return [];
    const pixels = projectClickPixels(sample, pos, isOverview ? markerSize : spriteSize);
    return pixels.filter(({ x, y, w, h }) =>
      !hudBounds.some(rect => x < rect.x + rect.w && x + w > rect.x && y < rect.y + rect.h && y + h > rect.y))
      .map(({ x, y, w, h, color, opacity }) =>
        div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity));
  }) : [];

  const overviewCue = isOverview && socialExpression?.render ? socialExpressionOverlay(socialExpression) : null;
  const exploreCue = !isOverview && socialExpression?.render ? socialExpressionOverlay(socialExpression) : null;
  const overviewActCue = isOverview && activityCue?.render ? activityCueOverlay(activityCue, 'world-activity') : null;
  const exploreActCue = !isOverview && activityCue?.render ? activityCueOverlay(activityCue, 'world-activity') : null;
  const overviewCoopCue = isOverview && coopCue?.render ? activityCueOverlay(coopCue, 'world-coop') : null;
  const exploreCoopCue = !isOverview && coopCue?.render ? activityCueOverlay(coopCue, 'world-coop') : null;

  const bgLayout = computeBackgroundLayout(cam, { verifiedAssets: backgroundAssets });
  const panoPlacement = computeIslandPanoramaPlacement(cam, { verifiedAssets: backgroundAssets });
  const bgHasOcean = bgLayout.visible && bgLayout.pieces.some(p => p.kind === 'ocean');
  const backgroundLayers = bgLayout.visible ? [
    ...bgLayout.fills.map(f =>
      div().absolute().left(f.left).top(f.top).w(f.width).h(f.height).bg(f.color)
    ),
    ...bgLayout.pieces.map(p =>
      image(p.asset).absolute().left(p.left).top(p.top).w(p.width).h(p.height)
    ),
  ] : [];
  const seamBlendLayers = bgLayout.visible && Array.isArray(bgLayout.seamBlends) ? bgLayout.seamBlends.map(s =>
    div().absolute().left(s.left).top(s.top).w(s.width).h(s.height).bg(s.color).opacity(s.opacity)
  ) : [];

  const mapLeft = Math.round(cam.offsetX);
  const mapTop = Math.round(cam.offsetY);
  const baseMapW = Math.max(1, Math.round(BASE_MAP_WIDTH * cam.scale));
  const baseMapH = Math.max(1, Math.round(BASE_MAP_HEIGHT * cam.scale));

  const expandedMapLayers = [];
  if (expandedReady) {
    // Lower navigable ocean extension: when backgroundLayers already spans ocean.png across the
    // full viewport width below y=1024, reuse it directly to avoid duplicate overlapping tiles and
    // any hard clipping seam at mapRight. Otherwise (e.g. high zoom with zero gaps) render it here.
    if (!bgHasOcean) {
      const lowerOceanTop = mapTop + baseMapH - 1;
      const lowerOceanH = Math.max(1, cam.mapH - baseMapH + 2);
      expandedMapLayers.push(
        div().absolute().left(mapLeft).top(lowerOceanTop).w(baseMapW).h(lowerOceanH).overflow_hidden()
          .child(image(art + 'experimental/island-background/ocean.png').absolute().left(0).top(0).w(baseMapW).h(baseMapH)),
      );
    }
    // Approved water-repair patch removes baked boat without modifying sakura-island-v3.png
    const px = Math.round(cam.offsetX + MAIN_DOCK_WATER_PATCH.x * cam.scale);
    const py = Math.round(cam.offsetY + MAIN_DOCK_WATER_PATCH.y * cam.scale);
    const pw = Math.max(1, Math.round(MAIN_DOCK_WATER_PATCH.w * cam.scale));
    const ph = Math.max(1, Math.round(MAIN_DOCK_WATER_PATCH.h * cam.scale));
    expandedMapLayers.push(
      image(MAIN_DOCK_WATER_PATCH.asset).absolute().left(px).top(py).w(pw).h(ph),
    );
    // Approved Quiet Hideout Island at lower-right (928, 1168)
    const hx = Math.round(cam.offsetX + QUIET_HIDEOUT_PLACEMENT.x * cam.scale);
    const hy = Math.round(cam.offsetY + QUIET_HIDEOUT_PLACEMENT.y * cam.scale);
    const hw = Math.max(1, Math.round(QUIET_HIDEOUT_PLACEMENT.w * cam.scale));
    const hh = Math.max(1, Math.round(QUIET_HIDEOUT_PLACEMENT.h * cam.scale));
    expandedMapLayers.push(
      image(QUIET_HIDEOUT_PLACEMENT.asset).absolute().left(hx).top(hy).w(hw).h(hh),
    );
    // Exactly one dynamic ferry boat per Space (docked at F0/F3 or sailing along F0..F3 with East/West cell & wake)
    const ferryPos = ferrySnapshot ?? FERRY_ROUTE_WAYPOINTS[0];
    const ferryBob = ferrySnapshot?.bobY ?? 0;
    const ferryCellIdx = ferrySnapshot?.cellIndex === 1 ? 1 : 0;
    if (ferrySnapshot?.moving) {
      const wakePixels = projectFerryWakePixels(ferrySnapshot, stage);
      for (const wp of wakePixels) {
        expandedMapLayers.push(
          div().absolute().left(wp.x).top(wp.y).w(wp.w).h(wp.h).bg(wp.color).opacity(wp.opacity),
        );
      }
    }
    const boatScale = cam.scale * FERRY_BOAT_RENDER_SCALE;
    const boatCellW = Math.max(1, Math.round(FERRY_BOAT_SPEC.cellW * boatScale));
    const boatCellH = Math.max(1, Math.round(FERRY_BOAT_SPEC.cellH * boatScale));
    const boatLeft = Math.round(cam.offsetX + ferryPos.x * cam.scale - FERRY_BOAT_SPEC.pivotX * boatScale);
    const boatTop = Math.round(cam.offsetY + ferryPos.y * cam.scale - FERRY_BOAT_SPEC.pivotY * boatScale + ferryBob);
    expandedMapLayers.push(
      div().id('world-ferry-boat').absolute().left(boatLeft).top(boatTop).w(boatCellW).h(boatCellH).overflow_hidden()
        .child(image(FERRY_BOAT_SPEC.asset).absolute().left(ferryCellIdx === 1 ? -boatCellW : 0).top(0).w(boatCellW * 2).h(boatCellH)),
    );
  }

  const stageHost = v_flex().id('pixel-mine-stage-host').flex_1().min_h(0).w_full().overflow_hidden()
    .when(!!onStageResize, el => el.on_size_change((size, cx) => onStageResize(size, cx)))
    .child(
      div().id('pixel-mine-stage-canvas').relative().w_full().h(stage.height).flex_none().rounded(6).overflow_hidden()
        .bg(t.chrome).border_1().border_color(t.border)
        .when(!!stageFocus, el2 => el2.track_focus(stageFocus).on_key_down((event, cx) => {
          if (event.keystroke === 'escape' && onStageEscape) {
            onStageEscape(cx);
          }
        }))
        .when(!isOverview && isDraggingMap, el2 => el2.cursor_grabbing())
        .when(!isOverview && !isDraggingMap, el2 => el2.cursor_grab())
        .when(!!onStageMouseDown, el2 => el2.on_mouse_down('left', (event, cx) => onStageMouseDown(event, cx)))
        .when(!!onStageMouseMove, el2 => el2.on_mouse_move((event, cx) => onStageMouseMove(event, cx)))
        .when(!!onStageWindowMouseMove, el2 => el2.on_window_mouse_move((event, cx) => onStageWindowMouseMove(event, cx)))
        .when(!!onStageWindowMouseUp, el2 => el2.on_window_mouse_up('left', (event, cx) => onStageWindowMouseUp(event, cx)))
        .when(!!onStageMouseUp, el2 => el2
          .on_mouse_up('left', (event, cx) => onStageMouseUp(event, cx))
          // Herdr 0.1.16 delivers mouse movement only over the canvas.
          // End the gesture on exit so a release outside cannot leave it active.
          .on_hover((hovered, cx) => {
            if (!hovered) onStageMouseUp(null, cx);
          }))
        .when(!!onStageWheel, el2 => el2.on_scroll_wheel((event, cx) => onStageWheel(event, cx)))
        .children(backgroundLayers)
        .child(panoPlacement.usePanorama
          ? image(panoPlacement.asset).absolute().left(panoPlacement.left).top(panoPlacement.top)
              .w(panoPlacement.width).h(panoPlacement.height)
          : image(experimentalIslandArt).absolute().left(mapLeft).top(mapTop)
              .w(expandedReady ? baseMapW : cam.mapW).h(expandedReady ? baseMapH : cam.mapH))
        .children(seamBlendLayers)
        .children(expandedMapLayers)
        .children(locationLayers)
        .children(worldLayers)
        .children(workingLayers)
        .children(proximityLayers)
        .children(heldLayers)
        .children(swimLayers)
        .children(envLayers)
        .children(clickLayers)
        .children(labelLayers)
        .when(!!overviewCue, el2 => el2.child(overviewCue))
        .when(!!exploreCue, el2 => el2.child(exploreCue))
        .when(!!overviewActCue, el2 => el2.child(overviewActCue))
        .when(!!exploreActCue, el2 => el2.child(exploreActCue))
        .when(!!overviewCoopCue, el2 => el2.child(overviewCoopCue))
        .when(!!exploreCoopCue, el2 => el2.child(exploreCoopCue))
        .when(debug, el2 => el2.child(navigationDebugOverlay(stage, projected, corridors, socialDebug, socialExpression, activityDebug, activityCue, coopDebug, coopCue)))
        .when(projected.length === 0, el2 => el2.child(div().absolute().left(12).top(50).px(8).py(5)
          .rounded(5).bg(t.chrome).text_size(11).text_color(t.dim).child('No miners in this shaft')))
        .children(stageWorldHud(stage, t, bounds, {
          projected, workers, shelfControls, camFocus, onCameraAction, menuOpen, setMenuOpen,
        })));

  return v_flex().id('pixel-mine-world-stage').flex_1().min_h(0).gap(4).overflow_hidden()
    .when(!compactShelf, el => el.child(div().w_full().h(50).flex_none().flex().justify_center()
      .child(entrance(t, ambient, 50).w(50 * 576 / 141).children(objects))))
    .child(stageHost);
}

function pixel(x, y, width, height, color) {
  return div().absolute().left(x * 2).top(y * 2).w(width * 2).h(height * 2).bg(color);
}

export function cart(oreCount, t) {
  const icon = div().relative().w(23).h(18).flex_none();
  if (oreCount) icon.children([pixel(3, 0, 3, 3, t.accent), pixel(6, 1, 3, 2, t.done)]);
  return icon.children([
    pixel(1, 3, 10, 1, t.dim), pixel(2, 4, 8, 3, t.border),
    pixel(3, 7, 2, 2, t.blocked), pixel(7, 7, 2, 2, t.blocked),
  ]);
}

const ticks = Array.from({ length: 28 }, (_, index) => {
  const angle = index * 2 * Math.PI / 28 - Math.PI / 2;
  return [Math.round(35 + Math.cos(angle) * 34), Math.round(35 + Math.sin(angle) * 34)];
});

export function focusDial(time, fraction, t) {
  return div().relative().size(74).flex_none().flex().items_center().justify_center()
    .children(ticks.map(([x, y], i) => div().absolute().left(x).top(y).size(4).rounded(1)
      .bg(i < Math.ceil(fraction * ticks.length) ? t.accent : t.border)))
    .child(div().font_family('JetBrains Mono').text_size(17).font_semibold().child(time));
}
