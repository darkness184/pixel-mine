// Renderer-independent layout & visibility computation for Sakura Island social expressions.
// Pure geometry only (no GPUI-kit/DOM imports) so scene rendering, telemetry, and automated
// tests share identical bubble coordinates, viewport clamping, and offscreen gating.

export const EXPRESSION_SUBPHASES = Object.freeze([
  'greet',
  'converse_a',
  'converse_b',
  'react',
]);

export const EXPRESSION_KINDS = Object.freeze({
  greet: 'greet_heart',
  converse_a: 'converse_dots',
  converse_b: 'converse_dots',
  react: 'react_sparkle',
});

const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

export function bubbleDimensions(kind, stageWidth) {
  const narrow = stageWidth < 290;
  if (kind === 'converse_dots') {
    return narrow
      ? { width: 38, height: 24, tailH: 4, compact: true }
      : { width: 44, height: 28, tailH: 5, compact: false };
  }
  return narrow
    ? { width: 34, height: 24, tailH: 4, compact: true }
    : { width: 38, height: 28, tailH: 5, compact: false };
}

export function rectsOverlap(a, b, pad = 0) {
  if (!a || !b) return false;
  return !(
    a.x + a.width + pad <= b.x ||
    b.x + b.width + pad <= a.x ||
    a.y + a.height + pad <= b.y ||
    b.y + b.height + pad <= a.y
  );
}

// Compute the deterministic top-layer expression bubble or Overview indicator for an active greeting.
// Never mutates canonical actor coordinates or projected arrays.
export function computeSocialExpressionLayout({
  presentation = null,
  projected = [],
  stageWidth = 377,
  stageHeight = 400,
  spriteSize = 62,
  cam = null,
  reducedMotion = false,
  footOffsetFor = null,
} = {}) {
  if (!presentation || presentation.phase !== 'greet' || !presentation.subphase) {
    return {
      render: false,
      mode: cam?.mode ?? 'explore',
      kind: null,
      subphase: null,
      eventId: presentation?.eventId ?? null,
      visibility: 'none',
      missReason: null,
    };
  }

  if (reducedMotion) {
    return {
      render: false,
      mode: cam?.mode ?? 'explore',
      kind: presentation.kind,
      subphase: presentation.subphase,
      eventId: presentation.eventId,
      visibility: 'offscreen',
      missReason: 'reduced-motion',
    };
  }

  const [kA, kB] = presentation.participants ?? [];
  const pA = projected.find(p => p.key === kA);
  const pB = projected.find(p => p.key === kB);
  if (!pA || !pB) {
    return {
      render: false,
      mode: cam?.mode ?? 'explore',
      kind: presentation.kind,
      subphase: presentation.subphase,
      eventId: presentation.eventId,
      visibility: 'offscreen',
      missReason: 'participant-missing',
    };
  }

  const mode = cam?.mode ?? 'explore';
  if (mode === 'overview') {
    const insideIsland = p => {
      if (!cam) return !!p.visible;
      return (
        p.screenX >= cam.offsetX &&
        p.screenX <= cam.offsetX + cam.mapW &&
        p.screenY >= cam.offsetY &&
        p.screenY <= cam.offsetY + cam.mapH
      );
    };
    if (!insideIsland(pA) || !insideIsland(pB)) {
      return {
        render: false,
        mode: 'overview',
        kind: 'overview_link',
        subphase: presentation.subphase,
        eventId: presentation.eventId,
        visibility: 'offscreen',
        missReason: 'overview-marker-hidden',
      };
    }
    const width = 18;
    const height = 16;
    const midX = Math.round(((pA.displayX ?? pA.screenX) + (pB.displayX ?? pB.screenX)) / 2);
    const midY = Math.round(Math.min(pA.displayY ?? pA.screenY, pB.displayY ?? pB.screenY));
    const minX = cam ? Math.round(cam.offsetX + 4) : 4;
    const maxX = cam ? Math.round(cam.offsetX + cam.mapW - width - 4) : Math.max(4, stageWidth - width - 4);
    const minY = cam ? Math.round(cam.offsetY + 4) : 4;
    const maxY = cam ? Math.round(cam.offsetY + cam.mapH - height - 4) : Math.max(4, stageHeight - height - 4);
    const rawX = Math.round(midX - width / 2);
    const rawY = Math.round(midY - height - 8);
    const x = clamp(rawX, minX, Math.max(minX, maxX));
    const y = clamp(rawY, minY, Math.max(minY, maxY));
    const clamped = x !== rawX || y !== rawY;
    return {
      render: true,
      mode: 'overview',
      kind: 'overview_link',
      subphase: presentation.subphase,
      eventId: presentation.eventId,
      speakerKey: presentation.speakerKey ?? null,
      x,
      y,
      width,
      height,
      tailH: 0,
      tailX: Math.round(width / 2),
      rawX,
      rawY,
      clamped,
      visibility: clamped ? 'partial' : 'full',
      missReason: null,
    };
  }

  // Explore / Follow mode: anchor above actual sprite bounds (never covering faces or labels below).
  const footPx = p => (typeof footOffsetFor === 'function' ? footOffsetFor(p) : 0);
  const spriteTop = p => Math.round(p.screenY - spriteSize + footPx(p));
  const kind = presentation.kind ?? EXPRESSION_KINDS[presentation.subphase] ?? 'greet_heart';
  const dims = bubbleDimensions(kind, stageWidth);
  const isSpeakerCue = kind === 'converse_dots' && !!presentation.speakerKey;

  let anchorX;
  let anchorTopY;
  let anchorVisible;
  let missReason;

  if (isSpeakerCue) {
    const sp = presentation.speakerKey === kA ? pA : pB;
    anchorX = Math.round(sp.screenX);
    anchorTopY = spriteTop(sp);
    anchorVisible =
      sp.screenX >= -8 &&
      sp.screenX <= stageWidth + 8 &&
      sp.screenY >= 12 &&
      sp.screenY <= stageHeight + 36;
    missReason = 'anchor-offscreen';
  } else {
    anchorX = Math.round((pA.screenX + pB.screenX) / 2);
    anchorTopY = Math.min(spriteTop(pA), spriteTop(pB));
    const eitherVisible =
      (pA.screenX >= -12 && pA.screenX <= stageWidth + 12 && pA.screenY >= 12 && pA.screenY <= stageHeight + 36) ||
      (pB.screenX >= -12 && pB.screenX <= stageWidth + 12 && pB.screenY >= 12 && pB.screenY <= stageHeight + 36);
    anchorVisible =
      eitherVisible &&
      anchorX >= -14 &&
      anchorX <= stageWidth + 14 &&
      anchorTopY >= -20 &&
      anchorTopY <= stageHeight + 24;
    missReason = 'pair-offscreen';
  }

  const rawX = Math.round(anchorX - dims.width / 2);
  const rawY = Math.round(anchorTopY - dims.height - dims.tailH - 4);

  if (!anchorVisible) {
    return {
      render: false,
      mode,
      kind,
      subphase: presentation.subphase,
      eventId: presentation.eventId,
      speakerKey: presentation.speakerKey ?? null,
      rawX,
      rawY,
      width: dims.width,
      height: dims.height,
      tailH: dims.tailH,
      visibility: 'offscreen',
      missReason,
    };
  }

  const pad = 4;
  const maxX = Math.max(pad, stageWidth - dims.width - pad);
  const maxY = Math.max(pad, stageHeight - dims.height - dims.tailH - pad);
  const x = clamp(rawX, pad, maxX);
  const y = clamp(rawY, pad, maxY);
  const clamped = x !== rawX || y !== rawY;
  const tailX = clamp(anchorX - x - 4, 6, Math.max(6, dims.width - 14));
  const fullyInsideRaw =
    rawX >= 0 &&
    rawX + dims.width <= stageWidth &&
    rawY >= 0 &&
    rawY + dims.height + dims.tailH <= stageHeight;

  return {
    render: true,
    mode,
    kind,
    subphase: presentation.subphase,
    eventId: presentation.eventId,
    speakerKey: presentation.speakerKey ?? null,
    compact: dims.compact,
    x,
    y,
    width: dims.width,
    height: dims.height,
    tailH: dims.tailH,
    tailX,
    rawX,
    rawY,
    clamped,
    visibility: (!clamped && fullyInsideRaw) ? 'full' : 'partial',
    missReason: null,
  };
}

// Compute the deterministic top-layer solo landmark activity cue bubble (or compact Overview pip).
// Shares the exact same sprite-top anchoring, viewport clamping, and offscreen gating as social expressions.
export function computeActivityCueLayout({
  presentation = null,
  projected = [],
  stageWidth = 377,
  stageHeight = 400,
  spriteSize = 62,
  cam = null,
  reducedMotion = false,
  footOffsetFor = null,
} = {}) {
  if (!presentation || presentation.phase !== 'activity' || !presentation.actorKey) {
    return {
      render: false,
      mode: cam?.mode ?? 'explore',
      kind: null,
      activityId: presentation?.activityId ?? null,
      eventId: presentation?.eventId ?? null,
      visibility: 'none',
      missReason: null,
    };
  }

  const mode = cam?.mode ?? 'explore';
  if (reducedMotion) {
    return {
      render: false,
      mode,
      kind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      visibility: 'offscreen',
      missReason: 'reduced-motion',
    };
  }

  const actor = projected.find(p => p.key === presentation.actorKey);
  if (!actor) {
    return {
      render: false,
      mode,
      kind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      visibility: 'offscreen',
      missReason: 'actor-missing',
    };
  }

  if (mode === 'overview') {
    const insideIsland = cam
      ? (actor.screenX >= cam.offsetX && actor.screenX <= cam.offsetX + cam.mapW &&
         actor.screenY >= cam.offsetY && actor.screenY <= cam.offsetY + cam.mapH)
      : !!actor.visible;
    if (!insideIsland) {
      return {
        render: false,
        mode: 'overview',
        kind: 'overview_activity_pip',
        activityId: presentation.activityId,
        eventId: presentation.eventId,
        visibility: 'offscreen',
        missReason: 'overview-marker-hidden',
      };
    }
    const width = 16;
    const height = 14;
    const ax = actor.displayX ?? actor.screenX;
    const ay = actor.displayY ?? actor.screenY;
    const minX = cam ? Math.round(cam.offsetX + 4) : 4;
    const maxX = cam ? Math.round(cam.offsetX + cam.mapW - width - 4) : Math.max(4, stageWidth - width - 4);
    const minY = cam ? Math.round(cam.offsetY + 4) : 4;
    const maxY = cam ? Math.round(cam.offsetY + cam.mapH - height - 4) : Math.max(4, stageHeight - height - 4);
    const rawX = Math.round(ax - width / 2);
    const rawY = Math.round(ay - height - 10);
    const x = clamp(rawX, minX, Math.max(minX, maxX));
    const y = clamp(rawY, minY, Math.max(minY, maxY));
    const clamped = x !== rawX || y !== rawY;
    return {
      render: true,
      mode: 'overview',
      kind: 'overview_activity_pip',
      cueKind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      actorKey: presentation.actorKey,
      tooltip: presentation.tooltip ?? presentation.label,
      x,
      y,
      width,
      height,
      tailH: 0,
      tailX: Math.round(width / 2),
      rawX,
      rawY,
      clamped,
      visibility: clamped ? 'partial' : 'full',
      missReason: null,
    };
  }

  const narrow = stageWidth < 290;
  const width = narrow ? 34 : 38;
  const height = narrow ? 24 : 28;
  const tailH = narrow ? 4 : 5;
  const footPx = typeof footOffsetFor === 'function' ? footOffsetFor(actor) : 0;
  const spriteTop = Math.round(actor.screenY - spriteSize + footPx);

  const anchorVisible =
    actor.screenX >= -8 &&
    actor.screenX <= stageWidth + 8 &&
    actor.screenY >= 12 &&
    actor.screenY <= stageHeight + 36;

  const rawX = Math.round(actor.screenX - width / 2);
  const rawY = Math.round(spriteTop - height - tailH - 4);

  if (!anchorVisible) {
    return {
      render: false,
      mode,
      kind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      actorKey: presentation.actorKey,
      rawX,
      rawY,
      width,
      height,
      tailH,
      visibility: 'offscreen',
      missReason: 'anchor-offscreen',
    };
  }

  const pad = 4;
  const maxX = Math.max(pad, stageWidth - width - pad);
  const maxY = Math.max(pad, stageHeight - height - tailH - pad);
  const x = clamp(rawX, pad, maxX);
  const y = clamp(rawY, pad, maxY);
  const clamped = x !== rawX || y !== rawY;
  const tailX = clamp(Math.round(actor.screenX) - x - 4, 6, Math.max(6, width - 14));
  const fullyInsideRaw =
    rawX >= 0 &&
    rawX + width <= stageWidth &&
    rawY >= 0 &&
    rawY + height + tailH <= stageHeight;

  return {
    render: true,
    mode,
    kind: presentation.cueKind,
    activityId: presentation.activityId,
    eventId: presentation.eventId,
    actorKey: presentation.actorKey,
    tooltip: presentation.tooltip ?? presentation.label,
    compact: narrow,
    x,
    y,
    width,
    height,
    tailH,
    tailX,
    rawX,
    rawY,
    clamped,
    visibility: (!clamped && fullyInsideRaw) ? 'full' : 'partial',
    missReason: null,
  };
}

// Compute the deterministic top-layer shared cooperative activity cue anchored to the projected pair midpoint.
// Full visibility requires both participants on screen and an unclamped bubble; offscreen pairs are suppressed.
export function computeCooperativeCueLayout({
  presentation = null,
  projected = [],
  stageWidth = 377,
  stageHeight = 400,
  spriteSize = 62,
  cam = null,
  reducedMotion = false,
  footOffsetFor = null,
} = {}) {
  if (!presentation || presentation.phase !== 'activity' || !Array.isArray(presentation.participants) || presentation.participants.length !== 2) {
    return {
      render: false,
      mode: cam?.mode ?? 'explore',
      kind: null,
      activityId: presentation?.activityId ?? null,
      eventId: presentation?.eventId ?? null,
      visibility: 'none',
      missReason: null,
    };
  }

  const mode = cam?.mode ?? 'explore';
  if (reducedMotion) {
    return {
      render: false,
      mode,
      kind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      visibility: 'offscreen',
      missReason: 'reduced-motion',
    };
  }

  const [kA, kB] = presentation.participants;
  const pA = projected.find(p => p.key === kA);
  const pB = projected.find(p => p.key === kB);
  if (!pA || !pB) {
    return {
      render: false,
      mode,
      kind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      visibility: 'offscreen',
      missReason: 'participant-missing',
    };
  }

  if (mode === 'overview') {
    const insideIsland = p => {
      if (!cam) return !!p.visible;
      return (
        p.screenX >= cam.offsetX &&
        p.screenX <= cam.offsetX + cam.mapW &&
        p.screenY >= cam.offsetY &&
        p.screenY <= cam.offsetY + cam.mapH
      );
    };
    if (!insideIsland(pA) || !insideIsland(pB)) {
      return {
        render: false,
        mode: 'overview',
        kind: 'overview_coop_pip',
        cueKind: presentation.cueKind,
        activityId: presentation.activityId,
        eventId: presentation.eventId,
        visibility: 'offscreen',
        missReason: 'overview-marker-hidden',
      };
    }
    const width = 18;
    const height = 16;
    const midX = Math.round(((pA.displayX ?? pA.screenX) + (pB.displayX ?? pB.screenX)) / 2);
    const midY = Math.round(Math.min(pA.displayY ?? pA.screenY, pB.displayY ?? pB.screenY));
    const minX = cam ? Math.round(cam.offsetX + 4) : 4;
    const maxX = cam ? Math.round(cam.offsetX + cam.mapW - width - 4) : Math.max(4, stageWidth - width - 4);
    const minY = cam ? Math.round(cam.offsetY + 4) : 4;
    const maxY = cam ? Math.round(cam.offsetY + cam.mapH - height - 4) : Math.max(4, stageHeight - height - 4);
    const rawX = Math.round(midX - width / 2);
    const rawY = Math.round(midY - height - 9);
    const x = clamp(rawX, minX, Math.max(minX, maxX));
    const y = clamp(rawY, minY, Math.max(minY, maxY));
    const clamped = x !== rawX || y !== rawY;
    return {
      render: true,
      mode: 'overview',
      kind: 'overview_coop_pip',
      cueKind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      participants: presentation.participants,
      elapsedMs: presentation.elapsedMs ?? 0,
      tooltip: presentation.tooltip ?? presentation.label,
      x,
      y,
      width,
      height,
      tailH: 0,
      tailX: Math.round(width / 2),
      rawX,
      rawY,
      clamped,
      visibility: clamped ? 'partial' : 'full',
      missReason: null,
    };
  }

  const narrow = stageWidth < 290;
  const width = narrow ? 34 : 38;
  const height = narrow ? 24 : 28;
  const tailH = narrow ? 4 : 5;
  const footPx = p => (typeof footOffsetFor === 'function' ? footOffsetFor(p) : 0);
  const spriteTop = p => Math.round(p.screenY - spriteSize + footPx(p));

  const onScreen = p =>
    p.screenX >= -8 &&
    p.screenX <= stageWidth + 8 &&
    p.screenY >= 12 &&
    p.screenY <= stageHeight + 36;

  const aVisible = onScreen(pA);
  const bVisible = onScreen(pB);
  const anchorX = Math.round((pA.screenX + pB.screenX) / 2);
  const anchorTopY = Math.min(spriteTop(pA), spriteTop(pB));
  const rawX = Math.round(anchorX - width / 2);
  const rawY = Math.round(anchorTopY - height - tailH - 4);

  const midpointNearView =
    anchorX >= -14 &&
    anchorX <= stageWidth + 14 &&
    anchorTopY >= -20 &&
    anchorTopY <= stageHeight + 24;

  if ((!aVisible && !bVisible) || !midpointNearView) {
    return {
      render: false,
      mode,
      kind: presentation.cueKind,
      cueKind: presentation.cueKind,
      activityId: presentation.activityId,
      eventId: presentation.eventId,
      participants: presentation.participants,
      rawX,
      rawY,
      width,
      height,
      tailH,
      visibility: 'offscreen',
      missReason: 'pair-offscreen',
    };
  }

  const pad = 4;
  const maxX = Math.max(pad, stageWidth - width - pad);
  const maxY = Math.max(pad, stageHeight - height - tailH - pad);
  const x = clamp(rawX, pad, maxX);
  const y = clamp(rawY, pad, maxY);
  const clamped = x !== rawX || y !== rawY;
  const tailX = clamp(anchorX - x - 4, 6, Math.max(6, width - 14));
  const fullyInsideRaw =
    rawX >= 0 &&
    rawX + width <= stageWidth &&
    rawY >= 0 &&
    rawY + height + tailH <= stageHeight;
  const bothVisible = aVisible && bVisible;

  return {
    render: true,
    mode,
    kind: presentation.cueKind,
    cueKind: presentation.cueKind,
    activityId: presentation.activityId,
    eventId: presentation.eventId,
    participants: presentation.participants,
    elapsedMs: presentation.elapsedMs ?? 0,
    tooltip: presentation.tooltip ?? presentation.label,
    compact: narrow,
    x,
    y,
    width,
    height,
    tailH,
    tailX,
    rawX,
    rawY,
    clamped,
    bothVisible,
    visibility: (bothVisible && !clamped && fullyInsideRaw) ? 'full' : 'partial',
    missReason: null,
  };
}
