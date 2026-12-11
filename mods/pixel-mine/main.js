import { View, div } from 'gpui-kit';
import { v_flex, h_flex, ScrollHandle } from 'gpui-base';
import { readFile } from 'fs/promises';
import { agents, spaces, panes, terminals, machines, run, theme, props, settings, openOverlay, closeOverlay, layout, keys, appHome, checking, exec, readTextFile, writeTextFile, shared, setShared } from 'herdr';
import * as herdrApi from 'herdr';
import { crewFor, focusTarget } from './crew.js';
import { cart, focusDial, minerPortrait, sakuraBackdrop, stageFootOffset, worldScene, worldStageScene } from './scene.js';
import { EnvironmentController } from './environment.js';
import { EnvironmentVisit } from './environment-visit.js';
import { environmentObject } from './environment-view.js';
import { WORLD_VIEW_KEY, resolveWorldView, worldRows, worldSlots } from './world.js';
import { WalkController, worldLaneBounds } from './world-movement.js';
import { WorldStartup } from './world-startup.js';
import { WorldMotion2D } from './world-motion-2d.js';
import { WorldSocialController } from './world-social.js';
import { WorldActivityController } from './world-activities.js';
import { PersonalityStore, KNOWN_ZONES_EXPANDED, PERSONALITY_TRAITS, WATER_PREFERENCES, BOAT_PREFERENCES, REACTION_INTENSITIES } from './world-personality.js';
import { WorldReactionState } from './world-reactions.js';
import { WorldProximityController } from './world-proximity.js';
import { WorldPickupController } from './world-pickup.js';
import { WorldSwimController } from './world-swim.js';
import { WorldFerryController } from './world-ferry.js';
import {
  EXPANDED_WORLD_ASSETS,
  EXPANDED_WORLD_HEIGHT,
  EXPANDED_WORLD_WIDTH,
  isExpandedWorldReady,
  loadExpandedWorldAssets,
} from './world-terrain.js';
import { computeActivityCueLayout, computeCooperativeCueLayout, computeSocialExpressionLayout } from './world-expressions.js';
import { ISLAND_OCCLUDERS, isStageDepthEnabled, loadOcclusionAssets } from './world-depth.js';
import { CARD_PADDING, cardLayout } from './card-theme.js';
import { PIXEL_MINE_THEME_FAMILIES, getPixelMineTheme, getThemeFamily, detectActivePixelMineTheme, selectThemeFamily, setThemeAppearance, themePickerMetrics, themePickerSize } from './character-themes.js';
import { cardStatus, characterNameEditor, createNameInput, premiumCard, premiumCardGrid, statusColor } from './card-view.js';
import { resolveCharacterName, submitCharacterName } from './character-names.js';
import { recoverIslandAssets, windowsWorldDigestCommand } from './world-asset-digests.js';
import { ISLAND_BACKGROUND_ASSETS, loadBackgroundAssets } from './world-background.js';
import { MapPointerController, WORLD_STAGE_VIEWPORT_KEY, WORLD_STAGE_ZOOM_KEY, ZOOM_LEVELS, cameraSnapshot, restoreCameraSnapshot, resolveSavedStageZoom } from './world-camera.js';
import { STAGE_SPRITE_SIZE, WORLD_STAGE_CAMERA_KEY, WorldStageController, isExperimentalStageEnabled, isStageDebugEnabled, resolveExplicitStageCameraMode } from './world-stage.js';
import {
  DEFAULT_WORLD_LABEL_MODE,
  StageLabelLayoutCache,
  WORLD_LABEL_MODE_KEY,
  WORLD_SHELF_COMPACT_KEY,
  computeHeaderLayout,
  computeStageDimensions,
  computeWorldHudBounds,
  isCompactShelfEnabled,
  normalizeWorldLabelMode,
} from './world-ui-layout.js';
import { loadInstalledWalkAssets } from './world-walk.js';
import { loadInstalledInteractAssets } from './world-interact-art.js';
import {
  DEFAULT_WORKING_AURA_INTENSITY,
  WORKING_AURA_ENABLED_KEY,
  WORKING_AURA_INTENSITY_KEY,
  loadInstalledWorkAssets,
  normalizeWorkingAuraIntensity,
} from './world-work-art.js';
import { CharacterClickPress, CharacterClickVFX } from './character-click-vfx.js';
import { SKILL_VFX_KEY, SkillVFXController } from './skill-vfx.js';
import { chibiSprite } from './chibi-sprites.js';
import { agentAnimationStatus, AnimController } from './chibi-anim.js';
import { PACK_FRAME_MS } from './character-pack.js';
import { ROSTER, assignCharacters, pickChibi, pruneStalePicks, setPick } from './chibi-roster.js';
import { readClock, transition, displayTime, remainingFraction } from './timer.js';
import { QuotaCache, readAgyQuota, readCodexQuota, readSelectedModel, supportsAgyQuota } from './quota.js';
import { ENABLE_ANTIGRAVITY_QUOTA } from './provider-scope.js';
import { AmbientController, AMBIENT_KEY, ambientOverlay, isSakuraTheme } from './ambient.js';
import { InteractionController, INTERACTION_KEY } from './interaction.js';
import {
  APPEARANCE_KEY,
  DEFAULT_APPEARANCE,
  applyAppearanceToLayout,
  createGlobalZoomWheelHandler,
  detectDesktopTransparencyCapability,
  normalizeAppearance,
  readAppearance,
  restoreOpaqueLayout,
  surfaceBackground,
  layoutSize, layoutPointerEvent,
} from './desktop-controls.js';
import { PixelMineTabsController } from './tabs-bar.js';

const storageKey = 'pixel-mine.clock.v1';
const animationStorageKey = 'pixel-mine.animation.v1';
const ambientPreferenceKey = AMBIENT_KEY;
const interactionPreferenceKey = INTERACTION_KEY;
const actions = { ready: 'Start', running: 'Pause', paused: 'Resume' };
const crewRefreshMs = 500;
const ambientRefreshMs = 95;
const maxLiveWorldTickMs = 250;

function parseBooleanPreference(value) {
  if (typeof value === 'boolean') return value;
  if (value === '0' || value === 'false') return false;
  if (value === '1' || value === 'true') return true;
  return undefined;
}

export function readEffectPreference(key, fallback = true, { migrate = false } = {}) {
  let stored;
  try { stored = parseBooleanPreference(shared(key)); } catch {}
  if (stored !== undefined) return stored;
  let legacy;
  try {
    if (typeof localStorage !== 'undefined') legacy = parseBooleanPreference(localStorage.getItem(key));
  } catch {}
  if (legacy !== undefined) {
    if (migrate && !checking()) writeEffectPreference(key, legacy);
    return legacy;
  }
  return fallback;
}

function writeEffectPreference(key, enabled) {
  const next = !!enabled;
  if (parseBooleanPreference(shared(key)) !== next) setShared(key, next);
}

export { statusColor };

function liveCrew(agentList = agents(), space = spaces().find(space => space.active), paneList = panes()) {
  return crewFor(agentList, space?.id, paneList, space?.tabs);
}

const animationKey = worker => JSON.stringify([worker.pane, worker.address]);
function find(node, id) {
  if (node?.id === id) return node;
  for (const c of node?.children ?? []) { const f = find(c, id); if (f) return f; }
  return null;
}
const sidebarWidth = () => find(layout(), 'sidebar')?.size?.px ?? Infinity;

function button(label, callback, t, primary) {
  return div().id('timer-' + label).cursor_pointer()
    .bg(primary ? t.accent : t.raised).text_color(primary ? t.chrome : t.foreground)
    .border_1().border_color(primary ? t.accent : t.border)
    .px(12).py(4).rounded(5).text_size(12).font_semibold().on_click(callback).child(label);
}

export default class Mine extends View {
  init(_props, cx) {
    const options = props();
    const part = options?.part ?? 'mine';
    this.part = part;
    this.globalZoomWheel = createGlobalZoomWheelHandler({ runCommand: run });
    if (part === 'tabs') {
      this.tabsBar = new PixelMineTabsController();
      return;
    }
    this.showFocusBar = part === 'mine' && options?.showFocusBar === true;
    if (part === 'character-name') {
      const worker = options.worker;
      const character = pickChibi(worker.space, worker.address);
      this.nameInput = createNameInput(resolveCharacterName(worker, character, shared));
      this.nameEditorFocus = Object.fromEntries(['save', 'cancel', 'reset'].map(id => [id, cx.focus_handle()]));
      this.nameInput.on('submit', (_event, cx) => this.finishCharacterName('save', cx));
    }
    if (part === 'character-picker') {
      this.personalityFocus = new Map(['configure', 'back', 'trait', 'waterPreference', 'boatPreference', 'reactionIntensity', 'random', 'reset', ...[0, 1, 2].flatMap(z => ['favoriteZones-' + z, 'dislikedZones-' + z])].map(id => ['personality-' + id, cx.focus_handle()]));
    }
    if (part === 'world-settings') {
      this.shelfSettingsFocus = cx.focus_handle();
      this.desktopSettingsFocus = cx.focus_handle();
    }
    if (part === 'theme-picker') {
      this.themePickerScroll = ScrollHandle.new();
      this.themePickerFocus = new Map(PIXEL_MINE_THEME_FAMILIES.map(entry => [entry.id, cx.focus_handle()]));
      this.themeSettingsFocus = cx.focus_handle();
      this.themeCloseFocus = cx.focus_handle();
      this.appearanceFocus = new Map(['light', 'dark', 'system'].map(id => [id, cx.focus_handle()]));
      cx.spawn(async cx => {
        try { this.personAppearance = JSON.parse((await readTextFile(`${appHome()}/settings.json`)) ?? '{}').appearance ?? 'system'; }
        catch { this.personAppearance = null; }
        cx.notify();
      });
    }
    if (part !== 'mine' && part !== 'status' && part !== 'brand' && part !== 'footer') return;
    if (part === 'mine' || part === 'footer') {
      this.clock = readClock(sessionStorage.getItem(storageKey));
      this.update('tick', Date.now());
      if (part === 'footer' || this.showFocusBar) this.clockTimer = cx.timer.every(500, cx => {
        const clock = this.clock;
        if (clock.state !== 'running') return;
        const now = Date.now();
        const next = transition(clock, 'tick', now);
        const time = displayTime(next, now);
        if (time === this.lastTime && next === clock) return;
        this.update('tick', now);
        cx.notify();
      });
    }
    if (part === 'brand') {
      this.themeTooltipSuppressed = false;
      this.brandFocus = {
        theme: cx.focus_handle(),
        effects: cx.focus_handle(),
        settings: cx.focus_handle(),
      };
    }
    if (part === 'mine') {
      this._closed = false;
      this.mineOptions = options;
      this.viewMode = resolveWorldView({ readShared: shared, readLocal: key => localStorage.getItem(key) });
      this.worldPositions = new Map();
      this.worldMovement = new WalkController({ wander: true, repeat: true });
      this.worldMotion2D = new WorldMotion2D();
      this.worldStartup = new WorldStartup({
        observe: () => this.worldStartupInputs(),
        publish: (draft, scope) => {
          this.worldMotion2D = draft.complete(Date.now());
          this.worldMotionScope = scope;
          this.worldMotionTime = undefined;
        },
      });
      this.worldStage = new WorldStageController();
      this.worldLabelCache = new StageLabelLayoutCache();
      this.skillVFX = new SkillVFXController();
      this.characterClicks = new CharacterClickVFX();
      this.characterClickPress = new CharacterClickPress();
      this.environment = new EnvironmentController();
      this.environmentVisit = new EnvironmentVisit(this.worldMovement, this.environment);
      this.objectFocus = new Map(this.environment.definitions.map(({ id }) => [id, cx.focus_handle()]));
      this.camFocus = new Map([
        'map', 'zoom', 'fit', 'crosshair', 'explore', 'locate', 'reset',
        'pan-left', 'pan-right', 'pan-up', 'pan-down', 'region-west', 'region-courtyard', 'region-east',
        ...ZOOM_LEVELS.map((_zoom, index) => 'zoom-' + index),
      ].map(id => [id, cx.focus_handle()]));
      this.mapPointer = new MapPointerController();
      this.cameraMenuOpen = false;
      this._measuredStageBox = null;
      this.walkAssets = new Map();
      this.interactAssets = new Map();
      this.workAssets = new Map();
      this.occlusionAssets = new Set();
      this.backgroundAssets = new Set();
      this.expandedWorldAssets = new Set();
      let saved;
      try { saved = JSON.parse(sessionStorage.getItem(animationStorageKey)); } catch {}
      this.animation = new AnimController({
        reducedMotion: options?.reducedMotion === true,
        frameDurations: { ...PACK_FRAME_MS, ...options?.frameDurations },
        snapshot: saved?.snapshot,
      });
      this.animationTime = Date.now();
      if (saved) this.animation.tick(this.animationTime - saved.at);
      const ambientEnabled = readEffectPreference(ambientPreferenceKey, true, { migrate: true });
      const reducedMotion = options?.reducedMotion === true;
      const sakura = isSakuraTheme(theme());
      this.ambient = new AmbientController({
        enabled: ambientEnabled, reducedMotion, isSakura: sakura,
        seed: (Date.now() & 0xffff) ^ 0x9e37,
      });
      this.ambientTime = Date.now();
      this.syncAmbientVisibility(this.windowIsActive(), Date.now());
      const interactionEnabled = readEffectPreference(interactionPreferenceKey, true, { migrate: true });
      readEffectPreference(SKILL_VFX_KEY, true, { migrate: true });
      this.worldLabelMode = normalizeWorldLabelMode(shared(WORLD_LABEL_MODE_KEY), DEFAULT_WORLD_LABEL_MODE);
      this.workingAuraEnabled = readEffectPreference(WORKING_AURA_ENABLED_KEY, true);
      this.workingAuraIntensity = normalizeWorkingAuraIntensity(shared(WORKING_AURA_INTENSITY_KEY), DEFAULT_WORKING_AURA_INTENSITY);
      this.interactions = new InteractionController({
        enabled: interactionEnabled, reducedMotion, now: Date.now(),
        seed: (Date.now() & 0xffff) ^ 0x716,
      });
      this.worldSocial = new WorldSocialController({
        enabled: interactionEnabled, reducedMotion, now: Date.now(),
      });
      this.worldActivities = new WorldActivityController({
        enabled: interactionEnabled, reducedMotion, now: Date.now(),
      });
      this.personalityStore = new PersonalityStore({
        read: key => shared(key),
        write: (key, value) => { if (!checking()) setShared(key, value); },
      });
      this.worldReactions = new WorldReactionState({
        enabled: interactionEnabled, reducedMotion,
      });
      this.worldProximity = new WorldProximityController({
        reactions: this.worldReactions,
        personalityStore: this.personalityStore,
        enabled: interactionEnabled,
        reducedMotion,
      });
      this.stageFocus = cx.focus_handle();
      this.worldSwim = new WorldSwimController({
        reactions: this.worldReactions,
        personalityStore: this.personalityStore,
        enabled: interactionEnabled,
        reducedMotion,
        onStateChange: () => {
          // Never invoke cx.notify() during GPUI's render() phase; animationTimer / event handlers schedule re-renders.
          if (this._cx && !this._inRender) {
            try {
              this.scheduleAnimation(this._cx);
              this._cx.notify();
            } catch {}
          }
        },
      });
      this.worldFerry = new WorldFerryController({
        reactions: this.worldReactions,
        personalityStore: this.personalityStore,
        enabled: interactionEnabled,
        reducedMotion,
        onStateChange: () => {
          if (this._cx && !this._inRender) {
            try {
              this.scheduleAnimation(this._cx);
              this._cx.notify();
            } catch {}
          }
        },
      });
      this.worldPickup = new WorldPickupController({
        reactions: this.worldReactions,
        personalityStore: this.personalityStore,
        swim: this.worldSwim,
        ferry: this.worldFerry,
        enabled: interactionEnabled,
        reducedMotion,
        scheduleDeadline: (ms, fn) => (checking() ? null : this._cx?.timer?.after?.(ms, timerCx => {
          if (timerCx) this._cx = timerCx;
          fn(timerCx);
        }) ?? null),
        onSingleClickCommit: worker => this.commitWorkerFocus(worker, this._cx),
        onPickupStarted: () => {
          try { this.stageFocus?.focus?.(); } catch {}
          // Promotion immediately calls onStateChange after focusing.
        },
        onStateChange: () => {
          if (this._cx && !this._inRender) {
            this.scheduleAnimation(this._cx);
            this._cx.notify();
          }
        },
      });
      // Expose host for Effects popup to read/toggle without duplicating controllers
      try { globalThis.__pixelMineHost = this; } catch {}
      this.cardFocus = new Map();
      this._cx = cx;
    }
    if (part === 'mine' && !checking()) {
      if (this.viewMode === 'world') {
        this.prepareWalkAssets(cx);
        this.prepareInteractAssets(cx);
        this.prepareWorkAssets(cx);
      }
      this.quotaCache = new QuotaCache({
        read: key => sessionStorage.getItem(key),
        write: (key, value) => sessionStorage.setItem(key, value),
      });
      this.quotaProviders = new Set();
      this.modelTargets = [];
      this.screenModels = new Map();
      this.refreshCrew(cx);
      this.crewTimer = cx.timer.every(crewRefreshMs, cx => this.refreshCrew(cx));
      this.quotaTimer = cx.timer.every(15000, cx => {
        this.refreshQuota(cx);
        this.refreshSelectedModels(cx);
      });
    }
  }

  syncAmbientAppearance(t, active, now) {
    const visibilityChanged = this.syncAmbientVisibility(active, now, t);
    const themeChanged = this.ambient?.setSakura(isSakuraTheme(t));
    if (themeChanged) this.ambientTime = now;
    return visibilityChanged || themeChanged;
  }

  syncAmbientVisibility(active, now, t = undefined) {
    // Only legacy World shows the animated backdrop.
    const legacyWorld = this.viewMode === 'world' && !(this.worldMotion2D && this.isExperimentalStage(t));
    const changed = this.ambient?.setVisible(!!active && legacyWorld);
    if (changed) this.ambientTime = now;
    return changed;
  }

  ambientDelay(now) {
    return this.ambient?.shouldRun() ? Math.max(0, this.ambientTime + ambientRefreshMs - now) : null;
  }

  tickAmbient(now) {
    const dt = now - this.ambientTime;
    this.ambientTime = now;
    return this.ambient.tick(dt);
  }

  isSkillVfxEnabled() {
    return readEffectPreference(SKILL_VFX_KEY, true);
  }

  isExperimentalStage() {
    return isExperimentalStageEnabled({
      options: this.mineOptions,
      readShared: shared,
      readLocal: key => (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : undefined),
    });
  }

  saveCameraPreference(space = this.worldStage?.space) {
    if (!space || !this.worldStage || checking()) return;
    const key = WORLD_STAGE_VIEWPORT_KEY + '.' + space;
    const snapshot = cameraSnapshot(this.worldStage, space);
    try {
      if (JSON.stringify(shared(key)) !== JSON.stringify(snapshot)) setShared(key, snapshot);
    } catch {}
  }

  // Unconditionally verify and clean up Island controllers (does not depend solely on visible flag)
  // so theme fallback or view hiding never leaves active/pending activities, routes, reservations, or corridor locks.
  suspendIslandStage(reason = 'hidden', now = Date.now()) {
    this.characterClicks?.clear();
    this.characterClickPress?.cancel();
    this.worldProximity?.clearApproachState(now);
    this.worldPickup?.cancelAll(reason, { motion: this.worldMotion2D, now });
    this.worldSwim?.settleAll(reason, { motion: this.worldMotion2D, now });
    this.worldFerry?.settleAll(reason, { motion: this.worldMotion2D, now });
    this.worldReactions?.settleAll(reason, now);
    const hasActivityState = !!(
      this.worldActivities && (
        this.worldActivities.visible ||
        this.worldActivities.active ||
        this.worldActivities.coopActive ||
        this.worldActivities.coopPending
      )
    );
    const hasSocialState = !!(
      this.worldSocial && (
        this.worldSocial.visible ||
        this.worldSocial.active ||
        this.worldSocial.pendingOpportunity
      )
    );
    const hasMotionState = !!(
      this.worldMotion2D && (
        this.worldMotion2D.visible ||
        this.worldMotion2D.activeMoverCount() > 0 ||
        this.worldMotion2D.reservations?.size > 0 ||
        this.worldMotion2D.socialSlotReserve > 0 ||
        this.worldMotion2D.corridors?.snapshot?.(this.worldMotion2D.actors)?.some(c => c.holder || c.waiters?.length)
      )
    );
    const hasStageState = !!this.worldStage?.cam?.visible;
    if (!hasActivityState && !hasSocialState && !hasMotionState && !hasStageState) return false;
    this.saveCameraPreference();
    this.worldActivities?.cancelAll(reason, now, this.worldMotion2D, { interrupted: false, social: this.worldSocial });
    if (this.worldActivities) this.worldActivities.visible = false;
    this.worldSocial?.cancelActive(reason, now, this.worldMotion2D, { interrupted: false });
    if (this.worldSocial) this.worldSocial.visible = false;
    this.worldMotion2D?.suspend(now);
    this.worldStage?.setVisible?.(false);
    this.worldLabelCache?.clear();
    this.worldLabelLayout = null;
    this.mapPointer?.cancel?.();
    this._stageCameraInitialized = false;
    this._restoredCameraSpace = undefined;
    this.worldMotionTime = undefined;
    return true;
  }

  appearanceCapability() {
    let platform = null;
    let hostCapabilities = null;
    try {
      const win = typeof herdrApi.window === 'function' ? herdrApi.window() : null;
      platform = win?.platform ?? null;
      hostCapabilities = win?.capabilities ?? null;
    } catch {}
    return detectDesktopTransparencyCapability({ platform, hostCapabilities });
  }

  appearanceRestorationState() {
    if (checking() || shared('layout') !== 'pixel-mine') return { available: false, needed: false };
    try { return { available: true, needed: restoreOpaqueLayout(layout(), theme()).changed }; }
    catch { return { available: false, needed: false }; }
  }

  effectPreferences() {
    if (this._closed) return null;
    return {
      ambient: this.ambient ? !!this.ambient.enabled : readEffectPreference(ambientPreferenceKey, true),
      interactions: this.interactions ? !!this.interactions.enabled : readEffectPreference(interactionPreferenceKey, true),
      skillVfx: this.isSkillVfxEnabled(),
      labelMode: normalizeWorldLabelMode(this.worldLabelMode ?? shared(WORLD_LABEL_MODE_KEY), DEFAULT_WORLD_LABEL_MODE),
      workingAura: this.workingAuraEnabled != null ? !!this.workingAuraEnabled : readEffectPreference(WORKING_AURA_ENABLED_KEY, true),
      workingAuraIntensity: normalizeWorkingAuraIntensity(this.workingAuraIntensity ?? shared(WORKING_AURA_INTENSITY_KEY), DEFAULT_WORKING_AURA_INTENSITY),
      appearance: readAppearance(shared),
      appearanceCapability: this.appearanceCapability(),
      ...(!this.appearanceCapability().supported ? { appearanceRestoration: this.appearanceRestorationState() } : {}),
    };
  }

  syncAppearanceLayout(t = theme()) {
    if (checking()) return false;
    try {
      if (shared('layout') !== 'pixel-mine') return false;
      const capability = this.appearanceCapability();
      if (!capability.supported) return false;
      const app = readAppearance(shared);
      const sig = JSON.stringify([app.enabled, app.opacity, app.blur, t?.canvas, t?.chrome, t?.background]);
      if (this._lastAppearanceSig === sig) return false;
      const curLayout = layout();
      const { layout: nextLayout, changed } = applyAppearanceToLayout(curLayout, app, t, { capability });
      this._lastAppearanceSig = sig;
      if (changed && nextLayout) {
        run('layout.set', { layout: nextLayout });
        return true;
      }
    } catch {}
    return false;
  }

  setAppearancePreference(partial, cx) {
    if (this._closed) return false;
    if (!this.appearanceCapability().supported) return false;
    const prev = readAppearance(shared);
    const next = normalizeAppearance({ ...prev, ...(partial ?? {}) });
    setShared(APPEARANCE_KEY, next);
    this._lastAppearanceSig = null;
    this.syncAppearanceLayout(theme());
    cx?.notify?.();
    return true;
  }

  resetAppearancePreference(cx) {
    if (this._closed) return false;
    const capability = this.appearanceCapability();
    if (!capability.supported) {
      if (!this.appearanceRestorationState().available) return false;
      // The capability guard ignores saved transparency preferences on this host.
      // Keep the entire profile for future supported hosts; clean only the layout.
      const { layout: nextLayout, changed } = restoreOpaqueLayout(layout(), theme());
      if (changed && nextLayout) run('layout.set', { layout: nextLayout });
      cx?.notify?.();
      return true;
    }
    const next = { ...DEFAULT_APPEARANCE };
    setShared(APPEARANCE_KEY, next);
    this._lastAppearanceSig = null;
    this.syncAppearanceLayout(theme());
    cx?.notify?.();
    return true;
  }

  setWorkingAuraEnabled(enabled, cx) {
    if (this._closed) return false;
    const next = !!enabled;
    const prev = this.workingAuraEnabled != null ? !!this.workingAuraEnabled : readEffectPreference(WORKING_AURA_ENABLED_KEY, true);
    this.workingAuraEnabled = next;
    writeEffectPreference(WORKING_AURA_ENABLED_KEY, next);
    if (prev !== next) (cx ?? this._cx)?.notify?.();
    return true;
  }

  setWorkingAuraIntensity(intensity, cx) {
    if (this._closed) return false;
    const next = normalizeWorkingAuraIntensity(intensity, DEFAULT_WORKING_AURA_INTENSITY);
    const prev = normalizeWorkingAuraIntensity(this.workingAuraIntensity ?? shared(WORKING_AURA_INTENSITY_KEY), DEFAULT_WORKING_AURA_INTENSITY);
    this.workingAuraIntensity = next;
    try { setShared(WORKING_AURA_INTENSITY_KEY, next); } catch {}
    if (prev !== next) (cx ?? this._cx)?.notify?.();
    return true;
  }

  setWorldLabelMode(mode, cx) {
    if (this._closed) return false;
    const next = normalizeWorldLabelMode(mode, DEFAULT_WORLD_LABEL_MODE);
    const prev = normalizeWorldLabelMode(this.worldLabelMode ?? shared(WORLD_LABEL_MODE_KEY), DEFAULT_WORLD_LABEL_MODE);
    this.worldLabelMode = next;
    try { setShared(WORLD_LABEL_MODE_KEY, next); } catch {}
    if (prev !== next) (cx ?? this._cx)?.notify?.();
    return true;
  }

  setAmbientEnabled(enabled, cx) {
    if (this._closed || !this.ambient) return false;
    const next = !!enabled;
    const changed = this.ambient.setEnabled(next);
    writeEffectPreference(ambientPreferenceKey, next);
    if (changed) {
      this.ambientTime = Date.now();
      (cx ?? this._cx)?.notify?.();
    }
    return true;
  }

  setInteractionsEnabled(enabled, cx) {
    if (this._closed || !this.interactions) return false;
    const next = !!enabled;
    const now = Date.now();
    const changed = this.interactions.setEnabled(next, now);
    this.worldSocial?.setEnabled(next, now, this.worldMotion2D);
    this.worldActivities?.setEnabled(next, now, this.worldMotion2D, this.worldSocial);
    this.worldProximity?.setEnabled(next, now);
    this.worldPickup?.setEnabled(next, { motion: this.worldMotion2D, now });
    this.worldSwim?.setEnabled(next, { motion: this.worldMotion2D, now });
    this.worldFerry?.setEnabled(next, { motion: this.worldMotion2D, now });
    this.worldReactions?.setEnabled(next, now);
    if (!next) {
      this.environmentVisit?.suspend(now);
      this.characterClicks?.clear();
    }
    writeEffectPreference(interactionPreferenceKey, next);
    if (changed) (cx ?? this._cx)?.notify?.();
    return true;
  }

  setSkillVfxEnabled(enabled, cx) {
    if (this._closed || !this.skillVFX) return false;
    const next = !!enabled;
    const prev = this.isSkillVfxEnabled();
    if (!next) this.skillVFX.clear();
    writeEffectPreference(SKILL_VFX_KEY, next);
    if (prev !== next) (cx ?? this._cx)?.notify?.();
    return true;
  }

  async close() {
    this._closed = true;
    this.worldStartup?.retire();
    this.worldLabelCache?.clear();
    this.worldLabelLayout = null;
    this.nameInput?.release();
    for (const handle of this.personalityFocus?.values() ?? []) handle.release();
    for (const handle of Object.values(this.nameEditorFocus ?? {})) handle.release();
    this.syncCardFocus([], null);
    this.animationTimer?.cancel();
    this.environmentVisit?.close();
    this.worldMovement?.close();
    this.worldActivities?.close(this.worldMotion2D, this.worldSocial);
    this.worldSocial?.close(this.worldMotion2D);
    this.worldProximity?.close(Date.now());
    this.worldPickup?.close(this.worldMotion2D, Date.now());
    this.worldSwim?.close({ motion: this.worldMotion2D, now: Date.now() });
    this.worldFerry?.close({ motion: this.worldMotion2D, now: Date.now() });
    this.stageFocus?.release?.();
    this.worldReactions?.close(Date.now());
    this.personalityStore?.clearCache();
    this.worldMotion2D?.close();
    this.worldStage?.close();
    this.mapPointer?.cancel?.();
    this.skillVFX?.close();
    this.characterClicks?.close();
    this.characterClickPress?.cancel();
    this.environment?.close();
    for (const handle of this.objectFocus?.values() ?? []) handle.release();
    for (const handle of this.camFocus?.values() ?? []) handle.release();
    this.shelfSettingsFocus?.release();
    this.desktopSettingsFocus?.release();
    if (this.brandFocus) {
      for (const handle of Object.values(this.brandFocus)) handle.release();
    }
    this.walkAssets = null;
    this.interactAssets = null;
    this.workAssets = null;
    this.occlusionAssets = null;
    this.backgroundAssets = null;
    this.expandedWorldAssets = null;
    this.crewTimer?.cancel();
    this.quotaTimer?.cancel();
    this.clockTimer?.cancel();
    if (this.part === 'mine') {
      try { if (globalThis.__pixelMineHost === this) globalThis.__pixelMineHost = null; } catch {}
      this._cx = null;
    }
    if (this.animation && !checking()) {
      const at = Date.now();
      try { sessionStorage.setItem(animationStorageKey, JSON.stringify({ at, snapshot: this.animation.snapshot() })); } catch {}
      this.animation.reset();
    }
    if (this.ambient) this.ambient.reset();
    if (this.interactions) this.interactions.reset();
  }

  scheduleAnimation(cx) {
    // The crew refresh already advances the default idle cadence.
    const now = Date.now();
    const windowActive = this.windowIsActive();
    this.syncAmbientVisibility(windowActive, now);
    if (!windowActive && this.interactions?.isActive()) this.interactions.onSpaceSwitch(now);
    const experimentalWorld = this.viewMode === 'world' && !!this.worldMotion2D && this.isExperimentalStage();
    if (!experimentalWorld || !windowActive || this.animation.reducedMotion) this.characterClicks?.clear();
    const clickDelay = this.characterClicks?.nextFrameDelay(now);
    const socialDelay = this.viewMode === 'world' && windowActive
      ? (experimentalWorld
          ? (this.interactions?.active?.kind === 'celebration'
              ? this.interactions.nextWorldFrameDelay(now, this.animation.durations.happy) : null)
          : this.interactions?.nextWorldFrameDelay(now, this.animation.durations.happy))
      : null;
    let motionDelay = this.movementDelay(now);
    let environmentDelay = this.environment?.nextFrameDelay(now);
    let visitDelay = this.environmentVisit?.nextFrameDelay(now);
    if ((motionDelay !== null || this.skillVFX?.nextFrameDelay() != null || environmentDelay != null ||
         visitDelay != null || this.environmentVisit?.active) &&
        !this.worldIsVisible()) {
      this.pauseWorldMovement();
      this.skillVFX?.clear();
      this.environment?.cancelBlossom();
      this.environmentVisit?.suspend(now);
      motionDelay = null;
      environmentDelay = null;
      visitDelay = null;
    }
    const animationDelay = windowActive
      ? this.animation.nextFrameDelay({ includeIdle: this.animation.durations.idle !== crewRefreshMs }) : null;
    const delay = Math.min(motionDelay ?? Infinity, animationDelay ?? Infinity,
      this.skillVFX?.nextFrameDelay() ?? Infinity, environmentDelay ?? Infinity, visitDelay ?? Infinity,
      socialDelay ?? Infinity, clickDelay ?? Infinity, this.ambientDelay(now) ?? Infinity);
    if (!Number.isFinite(delay)) {
      this.animationTimer?.cancel();
      this.animationTimer = null;
      return;
    }
    const wait = Math.max(1, Math.ceil(delay));
    const due = now + wait;
    if (this.animationTimer && this.animationDue <= due) return;
    this.animationTimer?.cancel();
    this.animationDue = due;
    this.animationTimer = cx.timer.after(wait, cx => {
      this.animationTimer = null;
      const now = Date.now();
      const active = this.windowIsActive();
      const visibilityChanged = this.syncAmbientVisibility(active, now);
      const ambientChanged = this.ambientDelay(now) === 0 && this.tickAmbient(now);
      const environmentChanged = this.environment?.tick(now);
      const visitDue = active && this.environmentVisit?.nextFrameDelay(now) === 0;
      const motionDue = active && this.movementDelay(now) === 0;
      const animationChanged = this.advanceAnimation();
      const clickChanged = active && this.characterClicks?.tick(now);
      const proximityChanged = active && this.worldReactions?.tick(now);
      if (visibilityChanged || active && (animationChanged || ambientChanged || environmentChanged || motionDue ||
          this.skillVFX?.nextFrameDelay() != null || visitDue || clickChanged || proximityChanged ||
          (socialDelay != null && wait >= socialDelay))) cx.notify();
      // The World render advances the motion cursor and resolves due visits before re-arming.
      if (!visitDue && !motionDue) this.scheduleAnimation(cx);
    });
  }

  movementDelay(now) {
    let delay;
    if (this.worldMotion2D && this.isExperimentalStage()) {
      const mDelay = this.worldMotion2D.nextFrameDelay(now);
      const cDelay = this.worldStage?.cameraNextFrameDelay?.() ?? null;
      const sDelay = this.worldSocial?.nextFrameDelay?.(now) ?? null;
      const aDelay = this.worldActivities?.nextFrameDelay?.(now) ?? null;
      const pDelay = this.worldProximity?.nextFrameDelay?.(now) ?? null;
      const hDelay = this.worldPickup?.nextFrameDelay?.() ?? null;
      const swDelay = this.worldSwim?.nextFrameDelay?.(now) ?? null;
      const fDelay = this.worldFerry?.nextFrameDelay?.() ?? null;
      delay = [mDelay, cDelay, sDelay, aDelay, pDelay, hDelay, swDelay, fDelay].reduce(
        (acc, v) => (v === null ? acc : (acc === null ? v : Math.min(acc, v))),
        null,
      );
    } else {
      delay = this.worldMovement.nextFrameDelay();
    }
    return delay === null || this.worldMotionTime === undefined
      ? delay : Math.max(0, this.worldMotionTime + delay - now);
  }

  advanceAnimation() {
    const now = Date.now();
    const elapsed = now - this.animationTime;
    this.animationTime = now;
    return this.animation.tick(elapsed);
  }

  worldIsVisible() {
    return this.viewMode === 'world' && this.windowIsActive();
  }

  windowIsActive() {
    try {
      if (typeof window.is_window_active === 'function') return window.is_window_active();
      return window.active !== false;
    } catch { return true; }
  }

  pauseWorldMovement() {
    this.worldMovement.setVisible(false);
    this.suspendIslandStage('hidden', Date.now());
    this.mapPointer?.cancel?.();
    this.worldMotionTime = undefined;
  }

  syncCardFocus(crew, cx) {
    if (!this.cardFocus) return;
    const keys = new Set(crew.map(animationKey));
    for (const [key, handles] of this.cardFocus) {
      if (keys.has(key)) continue;
      handles.editFocus.release();
      handles.pickFocus.release();
      this.cardFocus.delete(key);
    }
    for (const key of keys) {
      if (!this.cardFocus.has(key)) this.cardFocus.set(key, {
        editFocus: cx.focus_handle(), pickFocus: cx.focus_handle(),
      });
    }
  }

  readInstalledWorldDigests() {
    const home = appHome();
    if (!/^[a-z]:[\\/]/i.test(home)) return null;
    this.installedWorldDigests ??= exec('powershell.exe',
      ['-NoProfile', '-NonInteractive', '-Command', windowsWorldDigestCommand()],
      { cwd: home, timeout: 8000 }).then(result =>
      result?.code === 0 ? JSON.parse(result.stdout) : null).catch(() => null);
    return this.installedWorldDigests;
  }

  prepareWalkAssets(cx) {
    if (this.walkAssetsRequested || this.animation.reducedMotion || checking()) return;
    this.walkAssetsRequested = true;
    cx.spawn(async cx => {
      const home = appHome();
      const verifyWindows = async () => {
        const digests = await this.readInstalledWorldDigests();
        return Object.fromEntries(ROSTER.map(({ id }) =>
          [id, digests?.['mods/pixel-mine/sprites/chibi/' + id + '/walk.png']]));
      };
      const assets = await loadInstalledWalkAssets(path => readFile(home + '/' + path), verifyWindows);
      if (!this.walkAssets) return;
      this.walkAssets = assets;
      this.walkAssetsSettled = true;
      if (this.viewMode === 'world') {
        this.worldStartup?.reconcile(cx);
        cx.notify();
      }
    });
  }

  prepareInteractAssets(cx) {
    if (this.interactAssetsRequested || checking()) return;
    this.interactAssetsRequested = true;
    cx.spawn(async cx => {
      const home = appHome();
      const assets = await loadInstalledInteractAssets(
        path => readFile(home + '/' + path),
        () => this.readInstalledWorldDigests(),
        { ids: ROSTER.map(entry => entry.id) },
      );
      if (!this.interactAssets) return;
      this.interactAssets = assets;
      if (this.viewMode === 'world') cx.notify();
    });
  }

  prepareWorkAssets(cx) {
    if (this.workAssetsRequested || checking()) return;
    this.workAssetsRequested = true;
    cx.spawn(async cx => {
      const home = appHome();
      const assets = await loadInstalledWorkAssets(
        ROSTER,
        path => readFile(home + '/' + path),
        undefined,
        () => this.readInstalledWorldDigests(),
      );
      if (!this.workAssets) return;
      this.workAssets = assets;
      if (this.viewMode === 'world') cx.notify();
    });
  }

  prepareOcclusionAssets(cx) {
    if (this.occlusionAssetsRequested || checking()) return;
    this.occlusionAssetsRequested = true;
    cx.spawn(async cx => {
      const verified = await recoverIslandAssets(loadOcclusionAssets, ISLAND_OCCLUDERS,
        path => readFile(appHome() + '/' + path), () => this.readInstalledWorldDigests());
      if (!this.occlusionAssets) return;
      this.occlusionAssets = verified;
      if (this.viewMode === 'world') cx.notify();
    });
  }

  prepareBackgroundAssets(cx) {
    if (this.backgroundAssetsRequested || checking()) return;
    this.backgroundAssetsRequested = true;
    cx.spawn(async cx => {
      const verified = await recoverIslandAssets(loadBackgroundAssets, ISLAND_BACKGROUND_ASSETS,
        path => readFile(appHome() + '/' + path), () => this.readInstalledWorldDigests());
      if (!this.backgroundAssets) return;
      this.backgroundAssets = verified;
      if (this.viewMode === 'world') cx.notify();
    });
  }

  prepareExpandedWorldAssets(cx) {
    if (this.expandedWorldAssetsRequested || checking()) return;
    this.expandedWorldAssetsRequested = true;
    cx.spawn(async cx => {
      const verified = await recoverIslandAssets(loadExpandedWorldAssets, EXPANDED_WORLD_ASSETS,
        path => readFile(appHome() + '/' + path), () => this.readInstalledWorldDigests());
      if (!this.expandedWorldAssets) return;
      this.expandedWorldAssets = verified;
      if (isExpandedWorldReady(verified)) {
        this.worldStage?.setWorldBounds(EXPANDED_WORLD_WIDTH, EXPANDED_WORLD_HEIGHT);
        this.personalityStore?.setKnownZones(KNOWN_ZONES_EXPANDED);
        this.worldFerry?.setExpandedReady(true);
        const spaceId = this.worldStage?.space;
        if (spaceId) {
          try {
            restoreCameraSnapshot(this.worldStage, shared(WORLD_STAGE_VIEWPORT_KEY + '.' + spaceId), spaceId);
          } catch {}
        }
      }
      if (this.viewMode === 'world') cx.notify();
    });
  }

  syncAnimations(agentList, crew, { includeModels = false } = {}) {
    // The terminal snapshot retains explicit outcomes even when the agent list folds them into UI status.
    const outcomes = new Map();
    const reportedModels = includeModels ? new Map() : null;
    for (const terminal of terminals()) {
      const labels = includeModels ? terminal.labels : null;
      if (labels) {
        const model = labels['codex.model'] || (ENABLE_ANTIGRAVITY_QUOTA ? labels['agy.model'] : null);
        if (typeof model === 'string' && /^[\w][\w .()+/-]{1,63}$/.test(model) &&
            !/^(?:codex|agy|antigravity)$/i.test(model)) reportedModels.set(terminal.address, model);
      }
      if (terminal.status === 'error' || terminal.status === 'done') outcomes.set(terminal.address, terminal.status);
    }
    const live = new Set();
    const vfxVisible = this.worldIsVisible() && !checking();
    const vfxEnabled = vfxVisible && !this.animation.reducedMotion && this.isSkillVfxEnabled();
    const worldWorkers = new Map(vfxEnabled
      ? crew.map(worker => [animationKey(worker), pickChibi(worker.space, worker.address).id]) : []);
    const effectScope = { space: crew[0]?.space, workers: worldWorkers, animation: this.animation,
      visible: vfxVisible, enabled: vfxEnabled, reducedMotion: this.animation.reducedMotion };
    this.skillVFX.sync(effectScope);
    let changed = false;
    for (const worker of agentList) {
      if (!worker.pane || !worker.address) continue;
      const key = animationKey(worker);
      live.add(key);
      const id = worldWorkers.get(key);
      if (this.animation.applyStatus(key, agentAnimationStatus(worker.status, outcomes.get(worker.address)),
        id && (state => this.skillVFX.trigger(key, id, state)))) changed = true;
    }
    for (const worker of crew) {
      const key = animationKey(worker);
      if (live.has(key)) continue;
      live.add(key);
      if (this.animation.applyStatus(key, worker.status)) changed = true;
    }
    this.animation.retain(live);
    this.animation.setVisible(new Set(crew.map(animationKey)));
    if (this.animation.applyPomodoro(this.clock, Date.now())) changed = true;
    // The first sync clears disabled effects. Only enabled effects can have
    // been created or invalidated by the animation changes above.
    if (vfxEnabled) this.skillVFX.sync(effectScope);
    return { outcomes, changed, reportedModels };
  }

  refreshInteractions(crew, agentList, outcomes, spaceChanged) {
    const now = Date.now();
    if (spaceChanged) this.interactions.onSpaceSwitch(now);
    const reducedChanged = this.interactions.setReducedMotion(props()?.reducedMotion === true);
    const statuses = new Map(agentList.filter(agent => agent.pane && agent.address).map(agent =>
      [animationKey(agent), agentAnimationStatus(agent.status, outcomes.get(agent.address))]));
    const completions = this.interactions.observeCompletions(statuses);
    const allKeys = new Set(crew.map(animationKey));
    const idleKeys = new Set([...allKeys].filter(key => this.animation.isIdle(key)));
    const visible = this.windowIsActive();
    const pomodoroActive = this.clock.state === 'running';
    let changed = spaceChanged || reducedChanged;
    if (visible && !pomodoroActive && !spaceChanged) {
      for (const address of completions) {
        if (allKeys.has(address) && this.interactions.onAgentDone({ address, idleKeys, allKeys, now })) changed = true;
      }
    }
    const roster = new Map(crew.map(worker => [animationKey(worker), pickChibi(worker.space, worker.address).id]));
    if (this.viewMode === 'world' && this.isExperimentalStage()) {
      // In experimental Sakura Island mode, WorldSocialController owns physical 2D meetups;
      // keep legacy InteractionController limited to real completion celebrations only.
      if (this.interactions.active && this.interactions.active.kind !== 'celebration') {
        this.interactions.clearActive();
        changed = true;
      }
      if (this.interactions.active?.kind === 'celebration' && now >= this.interactions.active.until) {
        this.interactions.clearActive();
        changed = true;
      }
      return changed;
    }
    return this.interactions.tick({ idleKeys, allKeys, statuses, roster, now, visible, pomodoroActive }) || changed;
  }

  refreshCrew(cx) {
    if (cx) this._cx = cx;
    const space = spaces().find(space => space.active);
    const activeSpaceId = space?.id;
    const agentList = agents();
    const crew = liveCrew(agentList, space);
    const prevSpaceId = this._lastActiveSpaceId;
    const spaceChanged = prevSpaceId != null && prevSpaceId !== activeSpaceId;
    if (spaceChanged) {
      this.characterClicks?.clear();
      this.characterClickPress?.cancel();
    }
    this._lastActiveSpaceId = activeSpaceId;
    assignCharacters(crew);
    if (this.personalityStore) {
      const seenChars = new Set();
      for (const worker of crew) {
        const charId = pickChibi(worker.space, worker.address).id;
        if (!seenChars.has(charId)) {
          seenChars.add(charId);
          this.personalityStore.ensureInitialized(charId);
        }
      }
    }
    this.syncCardFocus(crew, cx);
    this.observeQuotaProviders(space?.machine ? [] : crew, cx);
    this.observeModelTargets(space?.machine ? [] : crew, cx);
    const advanced = this.advanceAnimation();
    const { outcomes, changed } = this.syncAnimations(agentList, crew);
    if (this.worldReactions) {
      const rxNow = Date.now();
      const liveKeys = crew.map(animationKey);
      this.worldReactions.syncActors(activeSpaceId, liveKeys, rxNow);
      this.worldProximity?.syncActors(activeSpaceId, liveKeys, rxNow);
      for (const worker of crew) {
        const kind = outcomes.get(worker.address) === 'error' ? 'error' : worker.status;
        if (kind === 'blocked' || kind === 'error') {
          this.worldReactions.interruptActor(animationKey(worker), 'status-' + kind, rxNow);
        }
      }
      if (this.worldPickup) {
        const crewMap = new Map(crew.map(w => [animationKey(w), {
          ...w,
          agentStatus: outcomes.get(w.address) === 'error' ? 'error' : w.status,
          character: pickChibi(w.space, w.address),
        }]));
        this.worldPickup.sync({
          spaceId: activeSpaceId,
          workers: crewMap,
          motion: this.worldMotion2D,
          windowActive: this.windowIsActive(),
          now: rxNow,
        });
        this.worldSwim?.sync({
          spaceId: activeSpaceId,
          workers: crewMap,
          motion: this.worldMotion2D,
          now: rxNow,
        });
        this.worldFerry?.sync({
          spaceId: activeSpaceId,
          workers: crewMap,
          motion: this.worldMotion2D,
          now: rxNow,
        });
      }
    }
    const windowActive = this.windowIsActive();
    const appearanceChanged = this.syncAmbientAppearance(theme(), windowActive, Date.now());
    const interactionsChanged = this.refreshInteractions(crew, agentList, outcomes, spaceChanged);
    if (this.viewMode === 'world') this.worldStartup?.reconcile(cx);
    if (appearanceChanged || changed || interactionsChanged || windowActive && advanced) cx.notify();
    this.scheduleAnimation(cx);

    const now = Date.now();
    if (now < (this.nextPickCleanup ?? 0)) return;
    this.nextPickCleanup = now + 5000;
    cx.spawn(async () => {
      // The host exposes individual shared values, so read its snapshot only to enumerate keys.
      const snapshot = await readTextFile(`${appHome()}/shared.json`).catch(() => null);
      if (!snapshot) return;
      let pickKeys;
      try { pickKeys = Object.keys(JSON.parse(snapshot)); } catch { return; }
      const connected = machines();
      if (!connected.length || connected.some(machine => machine.layout !== 'ready')) return;
      pruneStalePicks(pickKeys, spaces(), agents(), panes());
    });
  }

  observeQuotaProviders(crew, cx) {
    if (!this.quotaCache) return;
    const providers = new Set(crew.map(worker => worker.quotaProvider).filter(Boolean));
    if (providers.size === this.quotaProviders.size &&
        [...providers].every(provider => this.quotaProviders.has(provider))) return;
    this.quotaProviders = providers;
    this.refreshQuota(cx);
  }

  observeModelTargets(crew, cx) {
    if (!this.screenModels) return;
    const targets = crew.filter(worker => worker.quotaProvider && /^t[0-9a-z]+$/i.test(worker.address));
    const signature = JSON.stringify(targets.map(worker => [worker.space, worker.pane, worker.address, worker.quotaProvider]));
    if (signature === this.modelScope) return;
    this.modelScope = signature;
    this.modelTargets = targets;
    this.screenModels.clear();
    this.refreshSelectedModels(cx);
  }

  refreshSelectedModels(cx) {
    if (this._closed || this.viewMode === 'world' || !this.modelTargets?.length || this.modelReadPending) return;
    const scope = this.modelScope;
    this.modelReadPending = true;
    cx.spawn(async cx => {
      const entries = await Promise.all(this.modelTargets.map(async worker => {
        let model;
        try {
          const read = await exec('hc', ['read', '--lines', '0', worker.address], { timeout: 3000 });
          if (read?.code === 0) model = readSelectedModel(worker.quotaProvider, read.stdout);
        } catch {}
        return [animationKey(worker), model];
      }));
      this.modelReadPending = false;
      if (this._closed) return;
      if (scope !== this.modelScope) {
        this.refreshSelectedModels(cx);
        return;
      }
      const models = new Map(entries.filter(([, model]) => model));
      const changed = models.size !== this.screenModels.size ||
        [...models].some(([key, model]) => this.screenModels.get(key) !== model);
      this.screenModels = models;
      if (changed && this.viewMode !== 'world') cx.notify();
    });
  }

  publishQuota(cx, now) {
    const visible = Object.fromEntries([...this.quotaProviders].map(provider =>
      [provider, this.quotaCache.get(provider, now)]));
    const signature = JSON.stringify(visible);
    if (this.quotaSignature === signature) return;
    this.quotaSignature = signature;
    this.visibleQuota = visible;
    if (this.viewMode !== 'world') cx.notify();
  }

  refreshQuota(cx) {
    if (!this.quotaCache || this._closed) return;
    const now = Date.now();
    this.publishQuota(cx, now);
    for (const provider of this.quotaProviders) {
      if (!this.quotaCache.begin(provider, now)) continue;
      cx.spawn(async cx => {
        let groups = [];
        try {
          if (provider === 'agy') {
            if (ENABLE_ANTIGRAVITY_QUOTA) {
              if (!this.agyQuotaSupported) {
                const version = await exec('agy', ['--version'], { timeout: 3000 });
                if (version?.code === 0) this.agyQuotaSupported = supportsAgyQuota(version.stdout);
              }
              if (this.agyQuotaSupported) {
                const result = await exec('agy', ['--print', '/usage', '--print-timeout', '8s',
                  '--output-format', 'stream-json', '--settings', '{"disableSlashCommands":false}'],
                  { timeout: 15000 });
                if (result?.code === 0) groups = readAgyQuota(result.stdout);
              }
            }
          } else {
            const path = `${appHome()}/mods/pixel-mine/codex-quota.py`;
            const opts = { timeout: 15000 };
            const result = await exec('python', [path], opts).catch(() => null)
              ?? await exec('python3', [path], opts).catch(() => null);
            if (result?.code === 0) groups = readCodexQuota(JSON.parse(result.stdout));
          }
        } catch {}
        if (this._closed) return;
        const completed = Date.now();
        this.quotaCache.finish(provider, groups, completed);
        this.publishQuota(cx, completed);
      });
    }
  }

  update(action, now) {
    const clock = this.clock;
    const next = transition(clock, action, now);
    if (next === clock) return;
    this.clock = next;
    try { sessionStorage.setItem(storageKey, JSON.stringify(next)); } catch {}
  }

  // ---- parts ----
  brandView() {
    const t = theme();
    const width = sidebarWidth();
    const hl = computeHeaderLayout(width);
    const openThemePicker = (_event, cx) => {
      if (cx) {
        this.themeTooltipSuppressed = true;
        cx.notify();
      }
      const size = themePickerSize(globalThis.window?.viewport_size?.());
      openOverlay({ mod: 'pixel-mine', kind: 'dialog', ...size, props: { part: 'theme-picker' } });
    };
    const openEffects = () => { run('mod.open', { name: 'pixel-mine-effects' }); };
    const openSettings = () => {
      const mine = globalThis.__pixelMineHost;
      if (mine?.viewMode === 'world' && mine.isExperimentalStage(t)) {
        openOverlay({ mod: 'pixel-mine', kind: 'dialog', width: 290, height: 144, props: { part: 'world-settings' } });
      } else {
        run('app.settings');
      }
    };
    const bindKey = fn => (event, cx) => {
      if (event.keystroke !== 'enter' && event.keystroke !== 'space') return;
      cx.stop_propagation();
      fn();
    };
    const focusable = (el, handle, fn) => (handle
      ? el.track_focus(handle).tab_stop(true).focus(s => s.border_color(t.accent)).on_key_down(bindKey(fn))
      : el);

    const stopDrag = (_e, cx) => cx.stop_propagation();
    const logo = div().size(hl.logoSize).flex_none().rounded(6).bg(t.selected).border_1()
      .border_color(t.accent).flex().items_center().justify_center()
      .text_color(t.done).text_size(hl.logoSize >= 32 ? 17 : 14).child('⛏');
    const brandBg = surfaceBackground(t.chrome, readAppearance(shared), this.appearanceCapability());
    const onWheelZoom = (e, cx) => { if (this.globalZoomWheel?.(e)) cx.stop_propagation(); };
    if (hl.mode === 'rail') {
      return h_flex().size_full().items_center().justify_center().gap(4).bg(brandBg)
        .on_scroll_wheel(onWheelZoom)
        .child(focusable(logo.cursor_pointer().when(!this.themeTooltipSuppressed, el => el.tooltip('Change theme'))
          .accessibility_label('Change theme')
          .on_hover((hovered, cx) => { if (!hovered && this.themeTooltipSuppressed) { this.themeTooltipSuppressed = false; cx.notify(); } })
          .on_mouse_down('left', (_e, cx) => { cx.stop_propagation(); if (!this.themeTooltipSuppressed) { this.themeTooltipSuppressed = true; cx.notify(); } })
          .on_click(openThemePicker), this.brandFocus?.theme, openThemePicker))
        .child(focusable(div().id('mine-effects-collapsed').size(26).flex_none().flex().items_center().justify_center()
          .rounded(5).bg(t.surface).border_1().border_color(t.border).text_color(t.foreground).text_size(11)
          .hover(s => s.bg(t.hover)).cursor_pointer().tooltip('Visual effects').accessibility_label('Visual effects')
          .on_mouse_down('left', stopDrag).on_click(openEffects).child('✦'), this.brandFocus?.effects, openEffects));
    }
    return h_flex().size_full().bg(brandBg).px(hl.padX).gap(hl.gap).items_center().overflow_hidden()
      .on_scroll_wheel(onWheelZoom)
      .child(logo)
      .child(v_flex().flex_1().min_w(0).gap(1).justify_center()
        .child(div().min_w(0).whitespace_nowrap().truncate().font_semibold().text_size(hl.titleSize)
          .text_color(t.foreground).tooltip('Pixel Mine').child('Pixel Mine'))
        .when(hl.showSubtitle, el => el.child(div().min_w(0).whitespace_nowrap().truncate()
          .text_size(11).text_color(t.dim).child('wibu shafts · pomodoro'))))
      .child(focusable(div().id('mine-theme').h(hl.btnH).px(hl.btnPadX).flex_none().flex().items_center().rounded(5)
        .bg(t.surface).border_1().border_color(t.border).text_color(t.foreground).text_size(hl.btnTextSize)
        .hover(s => s.bg(t.hover)).cursor_pointer().when(!this.themeTooltipSuppressed, el => el.tooltip('Pixel Mine themes'))
        .accessibility_label('Pixel Mine themes')
        .on_hover((hovered, cx) => { if (!hovered && this.themeTooltipSuppressed) { this.themeTooltipSuppressed = false; cx.notify(); } })
        .on_mouse_down('left', (_e, cx) => { cx.stop_propagation(); if (!this.themeTooltipSuppressed) { this.themeTooltipSuppressed = true; cx.notify(); } })
        .on_click(openThemePicker).child(hl.themeLabel), this.brandFocus?.theme, openThemePicker))
      .child(focusable(div().id('mine-effects').h(hl.btnH).px(hl.btnPadX).flex_none().flex().items_center().rounded(5)
        .bg(t.surface).border_1().border_color(t.border).text_color(t.foreground).text_size(hl.btnTextSize)
        .hover(s => s.bg(t.hover)).cursor_pointer().tooltip('Visual effects').accessibility_label('Visual effects')
        .on_mouse_down('left', stopDrag).on_click(openEffects).child(hl.effectsLabel), this.brandFocus?.effects, openEffects))
      .child(focusable(div().id('mine-settings').size(hl.settingsSize).flex_none().flex().items_center().justify_center()
        .rounded(5).bg(t.surface).border_1().border_color(t.border).text_color(t.done)
        .hover(s => s.bg(t.hover)).cursor_pointer().tooltip('Settings').accessibility_label('Settings')
        .on_mouse_down('left', stopDrag).on_click(openSettings).child('⚙'), this.brandFocus?.settings, openSettings));
  }

  footerView() {
    const t = theme();
    const collapsed = sidebarWidth() < 265;
    const now = Date.now();
    this.update('tick', now);
    const clock = this.clock;
    const time = displayTime(clock, now);
    this.lastTime = time;
    const onControl = label => (_event, cx) => {
      if (this.clock === clock) this.update(label.toLowerCase(), Date.now());
      cx.notify();
    };
    const action = actions[clock.state];
    const footerBg = surfaceBackground(t.chrome, readAppearance(shared), this.appearanceCapability());
    const onWheelZoom = (e, cx) => { if (this.globalZoomWheel?.(e)) cx.stop_propagation(); };
    if (collapsed) {
      return v_flex().size_full().bg(footerBg).gap(4).items_center().justify_center()
        .on_scroll_wheel(onWheelZoom)
        .child(div().text_size(11).font_bold().text_color(t.foreground).tooltip(clock.phase).child(time))
        .child(div().size(25).flex().items_center().justify_center().rounded(4).bg(t.accent)
          .text_color(t.chrome).tooltip(action).cursor_pointer()
          .on_click(onControl(action)).child(clock.state === 'running' ? 'Ⅱ' : '▶'))
        .when(clock.state !== 'ready', el => el.child(div().cursor_pointer().tooltip('Reset')
          .text_color(t.foreground).on_click(onControl('Reset')).child('↺')))
        .child(div().text_size(10).text_color(t.blocked).child(clock.ore + ' ore'));
    }
    return div().size_full().bg(footerBg).px(8).pb(8)
      .on_scroll_wheel(onWheelZoom)
      .child(h_flex().size_full().px(12).gap(12).items_center().rounded(8)
        .bg(t.surface).border_1().border_color(t.border).text_color(t.foreground)
        .child(focusDial(time, remainingFraction(clock, now), t))
        .child(v_flex().flex_1().min_w(0).gap(6)
          .child(div().text_size(14).font_semibold().truncate().child(clock.phase))
          .child(h_flex().gap(6).items_center()
            .child(button(action, onControl(action), t, true))
            .when(clock.state !== 'ready', el => el.child(button('Reset', onControl('Reset'), t, false)))))
        .child(h_flex().flex_none().gap(4).items_center().text_color(t.blocked)
          .child(cart(clock.ore, t)).child(div().text_size(12).child(clock.ore + ' ore'))));
  }

  worldSettingsView() {
    const t = theme();
    const compact = isCompactShelfEnabled({
      readShared: shared, readLocal: key => localStorage.getItem(key), experimentalStage: true,
    });
    const row = (id, text, focus, activate) => div().id(id).h(32).px(9).flex().items_center()
      .rounded(5).border_1().border_color(t.border).bg(t.surface).text_size(12)
      .role('button').accessibility_label(text).cursor_pointer().hover(s => s.bg(t.hover))
      .track_focus(focus).tab_stop(true).focus(s => s.border_color(t.accent))
      .on_click((_e, cx) => activate(cx))
      .on_key_down((event, cx) => {
        if (event.keystroke !== 'enter' && event.keystroke !== 'space') return;
        cx.stop_propagation();
        activate(cx);
      }).child(text);
    return v_flex().size_full().p(12).gap(7).bg(t.chrome).text_color(t.foreground)
      .child(div().font_semibold().text_size(14).child('World Settings'))
      .child(row('world-settings-shelf', compact ? 'Decorative shelf: Hidden' : 'Decorative shelf: Shown',
        this.shelfSettingsFocus, cx => {
          setShared(WORLD_SHELF_COMPACT_KEY, !compact);
          cx.notify();
        }))
      .child(row('world-settings-desktop', 'Herdr Settings', this.desktopSettingsFocus, () => {
        closeOverlay(props().overlay);
        run('app.settings');
      }));
  }

  statusView() {
    const t = theme();
    const knownSpaces = spaces();
    const agentList = agents();
    const paneList = panes();
    const list = knownSpaces.flatMap(space => liveCrew(agentList, space, paneList));
    const n = status => list.filter(worker => worker.status === status).length;
    const blocked = n('blocked'), working = n('working'), done = n('done'), idle = n('idle');
    const cur = knownSpaces.find(space => space.active);
    const pill = (c, text) => h_flex().gap(4).items_center().child(div().size(6).bg(c)).child(div().text_size(11).child(text.toUpperCase()));
    const mono = 'JetBrains Mono, monospace';
    const paletteHint = (() => {
      const k = keys().find(x => x.action === 'app.palette');
      if (!k) return 'COMMANDS';
      return k.keys.replace('ctrl', 'Ctrl').replace('cmd', '⌘').toUpperCase() + ' COMMANDS';
    })();
    const statusBg = surfaceBackground(t.chrome, readAppearance(shared), this.appearanceCapability());
    return h_flex().size_full().overflow_hidden().px(12).gap(10).items_center().bg(statusBg).font_family(mono).text_size(11).text_color(t.muted)
      .on_scroll_wheel((e, cx) => { if (this.globalZoomWheel?.(e)) cx.stop_propagation(); })
      .child(div().font_bold().text_color(t.foreground).child('PIXEL MINE'))
      .child(div().min_w(0).truncate().text_color(t.dim).child(cur?.name ?? ''))
      .child(div().text_color(t.dim).tooltip("Pane-bound agents across all Spaces and in the active Space. Hierarchy can also show pane-less workers. World shows the current camera viewport.")
        .child(`${list.length} total · ${list.filter(worker => worker.space === cur?.id).length} in Space`))
      .when(working > 0, el => el.child(pill(t.working, `${working} mining`)))
      .when(blocked > 0, el => el.child(pill(t.blocked, `${blocked} needs you`)))
      .when(done > 0, el => el.child(pill(t.done, `${done} shipped`)))
      .when(idle > 0, el => el.child(pill(t.dim, `${idle} idle`)))
      .child(div().flex_1())
      .child(h_flex().gap(6).items_center()
        .child(div().id('btn-palette').px(8).py(3).rounded(6).bg(t.raised).border_1().border_color(t.border)
          .cursor_pointer().hover(s => s.bg(t.hover)).on_click(() => run('app.palette')).child(paletteHint))
        .child(div().id('btn-settings').px(8).py(3).rounded(6).bg(t.raised).border_1().border_color(t.border)
          .cursor_pointer().hover(s => s.bg(t.hover)).on_click(() => run('app.settings')).child('SETTINGS'))
        .child(div().id('btn-switcher').px(8).py(3).rounded(6).bg(t.raised).border_1().border_color(t.border)
          .cursor_pointer().hover(s => s.bg(t.hover)).on_click(() => run('mod.open', { name: 'company-switcher' })).child('SWITCHER')));
  }

  // Inline toggles removed — now in Effects popup. Keep legacy id aliases for tests.
  appearanceTogglesView() { return v_flex().gap(0); }
  ambientToggleView() { return this.appearanceTogglesView(); }

  finishCharacterName(action, cx) {
    const { worker, overlay } = props();
    if (action !== 'cancel' && !focusTarget(worker, liveCrew())) {
      this.nameError = 'This worker is no longer available.';
      cx.notify();
      return;
    }
    const result = submitCharacterName(action, this.nameInput.value(), worker, setShared);
    if (result.error) {
      this.nameError = result.error;
      cx.notify();
      return;
    }
    closeOverlay(overlay);
  }

  characterNameView() {
    const { worker } = props();
    return characterNameEditor({
      input: this.nameInput, error: this.nameError, worker, t: theme(), focus: this.nameEditorFocus,
      character: pickChibi(worker.space, worker.address),
      save: cx => this.finishCharacterName('save', cx),
      cancel: cx => this.finishCharacterName('cancel', cx),
      reset: cx => this.finishCharacterName('reset', cx),
    });
  }

  cardControls(worker) {
    const open = action => {
      if (!focusTarget(worker, liveCrew())) return;
      const edit = action === 'edit';
      openOverlay({ mod: 'pixel-mine', kind: 'dialog', width: edit ? 306 : 280, height: edit ? 162 : Math.max(240, Math.min(600, (globalThis.window?.viewport_size?.()?.height ?? 680) - 80)),
        props: { part: edit ? 'character-name' : 'character-picker', worker } });
    };
    function matches(pressed, action) {
      return pressed?.action === action && focusTarget(pressed.worker, [worker]);
    }
    return {
      ...this.cardFocus?.get(animationKey(worker)),
      pressCard: () => { this.cardPress = { action: 'focus', worker }; },
      clickCard: (_event, cx) => {
        const pressed = this.cardPress;
        this.cardPress = null;
        if (!matches(pressed, 'focus')) return;
        const pane = focusTarget(pressed.worker, liveCrew());
        if (pane) run('pane.focus', { pane });
        cx.notify();
      },
      press: action => { this.cardPress = { action, worker }; },
      click: action => {
        const pressed = this.cardPress;
        this.cardPress = null;
        if (matches(pressed, action)) open(action);
      },
      activate: open,
    };
  }

  themePickerView() {
    const { overlay } = props() ?? {};
    const t = theme();
    const native = settings();
    const activeId = detectActivePixelMineTheme(t, native.theme);
    const activeFamily = getThemeFamily(activeId);
    const light = native.dark === false;
    const metrics = themePickerMetrics(this.themePickerSize?.width, this.themePickerSize?.height);
    const close = () => { if (overlay) closeOverlay(overlay); };
    const changeAppearance = (mode, cx) => {
      if (this.themeApplying) return;
      this.themeApplying = true;
      this.themeError = null;
      cx.spawn(async cx => {
        try {
          const file = `${appHome()}/settings.json`;
          await setThemeAppearance(mode, activeFamily?.id, {
            read: () => readTextFile(file),
            write: (next, raw) => writeTextFile(file, next, raw),
            run,
          });
          this.personAppearance = mode;
        } catch { this.themeError = 'Could not apply appearance. Please try again.'; }
        finally { this.themeApplying = false; cx.notify(); }
      });
    };
    const choose = (id, cx) => {
      if (this.themeApplying) return;
      selectThemeFamily(id, run);
      cx.notify();
    };
    const reveal = (index, cx) => {
      if (index < 0) this.appearanceFocus?.get('system')?.focus();
      else if (index >= PIXEL_MINE_THEME_FAMILIES.length) this.themeSettingsFocus?.focus();
      else {
        this.themePickerFocus?.get(PIXEL_MINE_THEME_FAMILIES[index].id)?.focus();
        this.themePickerScroll?.scroll_to_item(Math.floor(index / metrics.columns));
      }
      cx.notify();
    };
    const keyHandler = action => (event, cx) => {
      if (event.keystroke === 'enter' || event.keystroke === 'space') { cx.stop_propagation(); action(cx); }
      else if (event.keystroke === 'escape') { cx.stop_propagation(); close(); }
    };
    const focusable = (el, handle, action) => handle
      ? el.track_focus(handle).tab_stop(true).focus(s => s.border_color(t.accent))
        .on_key_down(keyHandler(cx => action(null, cx))) : el;
    const tile = (family, index) => {
      const entry = getPixelMineTheme(family.variants[light ? 'light' : 'dark']);
      const selected = family.id === activeFamily?.id;
      return v_flex().id('theme-family-' + family.id).flex_1().w(0).min_w(0).h(72).p(7).gap(5)
        .rounded(6).cursor_pointer().role('button')
        .tooltip(`${family.name} — ${family.characterName}`)
        .accessibility_label(`${family.name}, ${family.characterName}${selected ? ', active' : ''}`)
        .bg(selected ? t.selected : t.surface).border_1().border_color(selected ? t.accent : t.border)
        .hover(s => s.bg(t.hover).border_color(t.accent))
        .track_focus(this.themePickerFocus?.get(family.id)).tab_stop(true).focus(s => s.border_color(t.accent))
        .on_click((_e, cx) => { cx.stop_propagation(); choose(family.id, cx); })
        .on_key_down((event, cx) => {
          const key = event.keystroke;
          if (['tab', 'shift-tab', 'down', 'up', 'left', 'right', 'home', 'end'].includes(key)) {
            cx.stop_propagation();
            const next = key === 'home' ? 0 : key === 'end' ? 7 : index
              + (key === 'up' ? -metrics.columns : key === 'down' ? metrics.columns
                : key === 'left' || key === 'shift-tab' ? -1 : 1);
            reveal(next, cx);
          } else keyHandler(cx => choose(family.id, cx))(event, cx);
        })
        .child(h_flex().gap(7).items_center()
          .child(h_flex().size(30).flex_none().rounded(5).items_center().justify_center()
            .bg(entry.surface).border_1().border_color(entry.accent)
            .child(chibiSprite(family.characterId, 'idle', 0, 28)))
          .child(v_flex().flex_1().min_w(0).gap(2)
            .child(div().truncate().text_size(12).font_semibold().text_color(t.foreground).child(family.name))
            .child(div().truncate().text_size(10).text_color(t.muted).child(family.characterName))))
        .child(h_flex().items_center().justify_between()
          .child(h_flex().gap(3).children(entry.swatches.map(hex => div().w(14).h(8).rounded(2).bg(hex).border_1().border_color(t.border))))
          .when(selected, el => el.child(div().text_size(9).font_semibold().text_color(t.accent).child('Active'))));
    };
    const rows = [];
    for (let i = 0; i < PIXEL_MINE_THEME_FAMILIES.length; i += metrics.columns) {
      rows.push(h_flex().flex_none().w_full().gap(6)
        .children(PIXEL_MINE_THEME_FAMILIES.slice(i, i + metrics.columns).map((f, j) => tile(f, i + j))));
    }
    const appearanceButton = (mode, label) => {
      const selected = mode === 'system' ? this.personAppearance === 'system'
        : this.personAppearance !== 'system' && (mode === 'light') === light;
      return focusable(h_flex().id('theme-appearance-' + mode).h(28).px(9).rounded(5).items_center().justify_center()
        .cursor_pointer().role('button').accessibility_label(`${label}${selected ? ', active' : ''}`)
        .bg(selected ? t.selected : t.surface).border_1().border_color(selected ? t.accent : t.border)
        .text_size(11).text_color(t.foreground).hover(s => s.bg(t.hover))
        .on_click((_e, cx) => { cx.stop_propagation(); changeAppearance(mode, cx); })
        .child(label), this.appearanceFocus?.get(mode), (_e, cx) => changeAppearance(mode, cx));
    };
    const openHostThemes = () => { close(); run('app.settings', { section: 'look' }); };
    let moreBtn = h_flex().id('theme-picker-host-settings').w_full().h(30).flex_none().rounded(6)
      .items_center().justify_center().cursor_pointer().role('button').accessibility_label('All Herdr Themes')
      .bg(t.surface).border_1().border_color(t.border).text_size(11.5).text_color(t.foreground).hover(s => s.bg(t.hover))
      .on_click((_e, cx) => { cx.stop_propagation(); openHostThemes(); })
      .on_key_down((event, cx) => {
        if (event.keystroke === 'shift-tab') { cx.stop_propagation(); reveal(7, cx); }
        else keyHandler(openHostThemes)(event, cx);
      }).child('All Herdr Themes (Settings → Look)');
    if (this.themeSettingsFocus) moreBtn = moreBtn.track_focus(this.themeSettingsFocus).tab_stop(true).focus(s => s.border_color(t.accent));
    return v_flex().id('pixel-mine-theme-picker').w_full().h_full().min_w(0).p(12).gap(8).rounded(8)
      .border_1().border_color(t.border).bg(t.chrome).text_color(t.foreground)
      .on_size_change((size, cx) => {
        if (size.width !== this.themePickerSize?.width || size.height !== this.themePickerSize?.height) {
          this.themePickerSize = size; cx.notify();
        }
      })
      .on_key_down(keyHandler(() => {}))
      .child(h_flex().flex_none().items_center().justify_between().gap(8)
        .child(v_flex().flex_1().min_w(0).gap(2)
          .child(div().text_size(13).font_semibold().child('Character Themes'))
          .child(div().truncate().text_size(10.5).text_color(t.muted).child('8 families · Light & Dark')))
        .child(focusable(div().id('theme-picker-close').size(24).flex_none().rounded(5).flex().items_center().justify_center()
          .cursor_pointer().role('button').accessibility_label('Close').text_size(12).text_color(t.dim)
          .on_click((_e, cx) => { cx.stop_propagation(); close(); }).child('×'), this.themeCloseFocus, close)))
      .child(h_flex().flex_none().flex_wrap().gap(5).items_center()
        .child(appearanceButton('light', '☀ Light')).child(appearanceButton('dark', '☾ Dark')).child(appearanceButton('system', 'System')))
      .child(v_flex().id('theme-picker-list').w_full().flex_1().min_h(0).gap(6).overflow_y_scrollbar()
        .track_scroll(this.themePickerScroll).children(rows))
      .when(Boolean(this.themeError), el => el.child(div().flex_none().text_size(10).text_color(t.error).child(this.themeError)))
      .child(moreBtn);
  }

  characterPickerView() {
    const { worker, overlay } = props();
    const t = theme();
    const selection = pickChibi(worker.space, worker.address);
    const choices = ROSTER.map(({ id, name }) => {
      const selected = id === selection.id;
      return h_flex().id('character-' + id).flex_none().items_center().gap(8).p(6).rounded(6)
        .bg(selected ? t.selected : t.surface).border_1().border_color(selected ? t.accent : t.border)
        .cursor_pointer().hover(s => s.bg(t.hover))
        .on_click(() => {
          if (focusTarget(worker, liveCrew())) setPick(worker.space, worker.address, id);
          closeOverlay(overlay);
        })
        .child(chibiSprite(id, 'idle', 0, 32))
        .child(div().flex_1().child(name))
        .when(selected, el => el.child(div().text_size(11).child('Selected')));
    });

    const store = globalThis.__pixelMineHost?.personalityStore;
    const profile = store?.get(selection.id);
    const apply = (method, value, cx) => {
      const result = store?.[method]?.(selection.id, value);
      this.personalityError = result?.ok ? null : (result?.error ?? 'Profile unavailable');
      globalThis.__pixelMineHost?._cx?.notify?.();
      cx.notify();
    };
    const button = (id, label, action) => div().id(id).px(6).py(3).rounded(4)
      .bg(t.surface).text_size(11).cursor_pointer().tooltip(label).accessibility_label(label)
      .track_focus(this.personalityFocus.get(id)).tab_stop(true).focus(el => el.bg(t.selected))
      .on_key_down((ev, cx) => { if (ev.keystroke === 'enter' || ev.keystroke === 'space') { cx.stop_propagation(); action(cx); } })
      .on_click((_e, cx) => action(cx)).child(label);
    const cycle = (field, title, values) => button('personality-' + field,
      title + ': ' + profile[field], cx => apply('customize', {
        [field]: values[(values.indexOf(profile[field]) + 1) % values.length],
      }, cx));
    const zones = (field, title) => v_flex().gap(3).child(div().text_size(11).child(title))
      .children([0, 1, 2].map(slot => button('personality-' + field + '-' + slot,
        (slot + 1) + ': ' + (profile[field][slot] ?? 'None'), cx => {
          const current = profile[field][slot] ?? null;
          const pool = [null, ...KNOWN_ZONES_EXPANDED.filter(z => z === current || !profile[field].includes(z))];
          const chosen = pool[(pool.indexOf(current) + 1) % pool.length];
          const next = [...profile[field]];
          next[slot] = chosen;
          const valid = next.filter(Boolean);
          const opposite = field === 'favoriteZones' ? 'dislikedZones' : 'favoriteZones';
          apply('customize', { [field]: valid, [opposite]: profile[opposite].filter(z => !valid.includes(z)) }, cx);
        })));
    const editor = profile ? v_flex().gap(4)
      .child(button('personality-back', 'Back to characters', cx => { this.editPersonality = false; cx.notify(); }))
      .child(div().font_semibold().text_size(12).child('Character personality'))
      .child(div().text_size(10).text_color(t.dim).child('Shared by agents with this character definition.'))
      .child(cycle('trait', 'Personality', PERSONALITY_TRAITS))
      .child(cycle('waterPreference', 'Water', WATER_PREFERENCES))
      .child(cycle('boatPreference', 'Boat', BOAT_PREFERENCES))
      .child(cycle('reactionIntensity', 'Intensity', REACTION_INTENSITIES))
      .child(zones('favoriteZones', 'Favorite locations'))
      .child(zones('dislikedZones', 'Disliked locations'))
      .child(h_flex().gap(4)
        .child(button('personality-random', 'Random Personality', cx => apply('reroll', undefined, cx)))
        .child(button('personality-reset', 'Reset', cx => apply('reset', undefined, cx))))
      .when(!!this.personalityError, el => el.child(div().text_size(11).child(this.personalityError))) : null;

    return v_flex().size_full().p(12).gap(6).bg(t.chrome).text_color(t.foreground)
      .child(div().font_semibold().child('Choose character'))
      .child(div().truncate().text_size(11).child(worker.name))
      .child(v_flex().id('character-choices').flex_1().min_h(0).gap(6)
        .overflow_y_scrollbar()
        .when(!this.editPersonality, el => el.children(choices).when(!!editor, el => el.child(button('personality-configure', 'Configure personality', cx => { this.editPersonality = true; cx.notify(); }))))
        .when(!!this.editPersonality && !!editor, el => el.child(editor)));
  }

  setMineView(mode, cx) {
    if (this.viewMode === mode) return;
    this.cameraMenuOpen = false;
    this.interactions.onSpaceSwitch(Date.now());
    this.viewMode = mode;
    try { setShared(WORLD_VIEW_KEY, mode); } catch {}
    if (mode === 'world') {
      this.prepareWalkAssets(cx);
      this.prepareInteractAssets(cx);
      this.prepareWorkAssets(cx);
    }
    else {
      this.worldStartup?.retire();
      this.worldLabelCache?.clear();
      this.worldLabelLayout = null;
      this.refreshSelectedModels(cx);
      this.pauseWorldMovement();
      this.skillVFX.clear();
      this.environment.cancelBlossom();
      this.environmentVisit.suspend(Date.now());
    }
    this.pressedWorldWorker = null;
    this.cardPress = null;
    try { localStorage.setItem(WORLD_VIEW_KEY, mode); } catch {}
    if (mode === 'world') this.worldStartup?.reconcile(cx);
    cx.notify();
  }

  worldStartupScope(space, crew) {
    if (!space?.id || !crew.length || checking()) return null;
    const scope = JSON.stringify([space.machine ?? null, space.id]);
    return this.worldMotionScope !== scope || this.worldMotion2D.space !== space.id ||
      !this.worldMotion2D.actors.size ? scope : null;
  }

  worldStartupInputs() {
    if (this._closed || this.viewMode !== 'world') return {};
    const space = spaces().find(space => space.active);
    const crew = liveCrew(agents(), space);
    if (!this.isExperimentalStage()) return {};
    const scope = this.worldStartupScope(space, crew);
    if (!scope) return {};
    const reducedMotion = this.animation.reducedMotion;
    if (!reducedMotion && !this.walkAssetsSettled) {
      return { scope };
    }

    const visible = this.worldIsVisible();
    const pomodoroActive = this.clock.state === 'running';
    const terminalByAddress = new Map(terminals().map(terminal => [terminal.address, terminal]));
    const now = Date.now();
    const presentation = crew.map(worker => {
      const terminal = terminalByAddress.get(worker.address);
      const key = animationKey(worker);
      const status = terminal?.status === 'error' ? 'error' : worker.status;
      const animation = this.animation.stateFor(key);
      const character = pickChibi(worker.space, worker.address);
      const walk = this.walkAssets.get(character.id);
      const decoration = visible && !pomodoroActive &&
        this.interactions.active?.kind === 'celebration' &&
        this.interactions.worldDecoration(key, now, this.animation.durations.happy, this.animation.isIdle(key));
      return {
        worker: { key, status, animation, walk, decoration },
        signature: [key, terminal?.created_at, terminal?.pid, character.id, status,
          status === 'idle' && animation === 'idle', status === 'working' && animation === 'skill',
          status === 'idle' && !!decoration, !!walk, walk?.frameDurationMs],
      };
    });
    return {
      scope, motion: this.worldMotion2D,
      input: { space: space.id, workers: presentation.map(item => item.worker),
        visible, reducedMotion, workplaces: true, pomodoroActive },
      key: JSON.stringify([visible, reducedMotion, pomodoroActive, presentation.map(item => item.signature)]),
    };
  }

  worldStartupBody(scope, t) {
    const failed = this.worldStartup.activation?.scope === scope && this.worldStartup.activation.failed;
    const message = failed ? 'Could not prepare World.' : 'Preparing World\u2026';
    const body = v_flex().flex_1().min_h(0).p(6).gap(4).text_size(11).text_color(t.foreground)
      .child(div().child(message));
    if (!failed) return body;
    const button = (label, id, action) => div().id(id).rounded(4).px(4).py(2)
      .cursor_pointer().bg(t.surface).hover(style => style.bg(t.hover))
      .accessibility_label(label).on_click((_event, cx) => action(cx)).child(label);
    return body.child(h_flex().flex_wrap().gap(4)
      .child(button('Retry', 'world-prepare-retry', cx => {
        this.worldStartup.retire();
        this.worldStartup.reconcile(cx);
        cx.notify();
      }))
      .child(button('Return to Cards', 'world-prepare-cards', cx => this.setMineView('cards', cx))));
  }

  mineHeading(name, t, width, spaceWorkerCount = 0) {
    const toggle = mode => {
      const selected = this.viewMode === mode;
      const label = mode === 'world' ? 'World' : 'Cards';
      return div().id('mine-mode-' + mode).flex_none().px(width < 140 ? 3 : 7).py(3)
        .rounded(4).text_size(10).font_semibold().cursor_pointer()
        .bg(selected ? t.selected : t.surface).text_color(selected ? t.foreground : t.dim)
        .hover(s => s.bg(t.hover)).tooltip(mode === 'world'
          ? `${spaceWorkerCount} workers in this Space · ${this.worldVisibleCount ?? 0} in the camera viewport. World registers all Space workers; spawn points may be shared.`
          : label + ' view')
        .accessibility_label(selected ? `${label} view, selected` : `${label} view`)
        .on_click((_event, cx) => {
          this.setMineView(mode, cx);
        }).child(width < 140 ? label[0] : label);
    };
    return h_flex().flex_none().justify_between().gap(4).px(4).py(3).rounded(5).bg(t.surface)
      .child(div().flex_1().min_w(0).truncate().px(4).text_size(13).font_semibold().tooltip(name).child(name))
      .child(h_flex().flex_none().gap(2).child(toggle('cards')).child(toggle('world')));
  }

  commitWorkerFocus(worker, cx2) {
    if (!worker) return;
    const pane = focusTarget(worker, liveCrew());
    if (!pane) return;
    run('pane.focus', { pane });
    if (this.isExperimentalStage() && this.worldIsVisible() && !this.animation.reducedMotion &&
        readEffectPreference(interactionPreferenceKey, this.interactions.enabled) &&
        this.characterClicks.trigger(animationKey(worker), worker.character.id, Date.now())) {
      this.scheduleAnimation(cx2 ?? this._cx);
    }
    (cx2 ?? this._cx)?.notify?.();
  }

  mineWorld(cx, crew, spaceId, knownSpaces, focusedPanes, outcomes, t, width) {
    const now = Date.now();
    const visible = this.worldIsVisible();
    const experimentalStage = this.isExperimentalStage();
    const social = this.interactions.active;
    const socialVisible = visible && !!social && this.clock.state !== 'running' &&
      (social.kind === 'celebration' || (!experimentalStage && social.participants.every(key => this.animation.isIdle(key))));
    const workers = new Map(crew.map(worker => {
      const key = animationKey(worker);
      const kind = outcomes.get(worker.address) === 'error' ? 'error' : worker.status;
      const character = pickChibi(worker.space, worker.address);
      const rawDecoration = this.interactions.worldDecoration(key, now, this.animation.durations.happy,
        socialVisible && this.animation.isIdle(key));
      return [key, {
        ...worker, character, displayName: resolveCharacterName(worker, character, shared),
        walk: this.walkAssets?.get(character.id), interact: this.interactAssets?.get(character.id), work: this.workAssets?.get(character.id), agentStatus: kind,
        visitStatus: agentAnimationStatus(worker.status, outcomes.get(worker.address)),
        status: cardStatus(kind, t), active: focusedPanes.has(worker.pane), hovered: this.hoveredWorldWorker === key,
        decoration: experimentalStage && rawDecoration?.kind !== 'celebration' ? null : rawDecoration,
        effect: this.skillVFX.sample(key, this.animation),
      }];
    }));
    const openSpaces = new Set(knownSpaces.map(space => space.id));
    for (const id of this.worldPositions.keys()) {
      if (!openSpaces.has(id)) this.worldPositions.delete(id);
    }
    const objects = this.environment.objects.map(object => environmentObject(object, {
      width: experimentalStage ? 50 * 576 / 141 + 18 : width,
      lit: this.environment.isLit(object.id),
      petals: this.environment.particles(object.id, now),
      focus: !experimentalStage && this.environment.visible && (!object.animation || !this.animation.reducedMotion)
        ? this.objectFocus.get(object.id) : null,
      activate: (id, cx) => {
        const currentSpace = spaces().find(space => space.active)?.id;
        this.syncEnvironment(currentSpace, theme());
        if (currentSpace !== spaceId || !this.environment.activate(id, Date.now())) return;
        this.scheduleAnimation(cx);
        cx.notify();
      },
    }, t));
    const trackWorker = (worker, event, opts = {}) => {
      event = layoutPointerEvent(event, settings().zoom);
      if (opts.cx) this._cx = opts.cx;
      this.pressedWorldWorker = worker;
      if (experimentalStage) {
        this.characterClickPress.begin(animationKey(worker), event?.position);
        const res = this.worldPickup?.onActorMouseDown({
          actorKey: animationKey(worker),
          worker,
          event,
          stage: this.worldStage,
          motion: this.worldMotion2D,
          isOverview: this.worldStage.mode === 'overview',
          fromLabel: !!opts.fromLabel,
          now: Date.now(),
        });
        this._lastPickupDownMode = res?.mode ?? 'immediate-focus';
      }
    };
    const commitFocusOnce = (worker, cx2) => {
      const key = animationKey(worker);
      const ts = Date.now();
      if (this._lastFocusCommit?.key === key && ts - this._lastFocusCommit.at < 140) return;
      this._lastFocusCommit = { key, at: ts };
      this.commitWorkerFocus(worker, cx2);
    };
    const focusWorker = (worker, cx2, opts = {}) => {
      opts = { ...opts, event: layoutPointerEvent(opts.event, settings().zoom) };
      if (cx2) this._cx = cx2;
      const pressed = this.pressedWorldWorker;
      this.pressedWorldWorker = null;
      if (experimentalStage && !opts.fromLabel) {
        if (this.worldPickup?.isHeld()) {
          // Active drag pickup cancels terminal focus.
          return;
        }
        if (this.worldPickup?.phase === 'pressed') {
          // Single-click release without dragging: resolve immediately (zero timeout delay!).
          this.characterClickPress.move(opts.event?.position);
          const upRes = this.worldPickup.onActorMouseUp({
            actorKey: animationKey(worker),
            event: opts.event,
            now: Date.now(),
          });
          if (upRes?.mode !== 'click-focus') {
            return;
          }
          commitFocusOnce(worker, cx2);
          return;
        }
        // If window_mouse_up already resolved this click immediately, avoid duplicate focus.
        const key = animationKey(worker);
        if (this._lastFocusCommit?.key === key && Date.now() - this._lastFocusCommit.at < 140) {
          return;
        }
      }
      if (experimentalStage && !this.characterClickPress.confirm(animationKey(worker))) return;
      if (!pressed || !focusTarget(pressed, [worker])) return;
      commitFocusOnce(pressed, cx2);
    };

    if (experimentalStage) {
      // Experimental 2D stage suspends legacy lane movement and lane-based shelf visits.
      this.worldMovement.setVisible(false);
      this.environmentVisit.suspend(now);
      this.worldStage.setVisible(visible);
      const motionWorkers = [...workers].map(([key, worker]) => ({
        key, status: worker.agentStatus, decoration: worker.decoration,
        animation: this.animation.stateFor(key), walk: worker.walk,
      }));
      const priorMotionDelay = this.worldMotion2D.nextFrameDelay(now);
      const priorCamDelay = this.worldStage.cameraNextFrameDelay();
      const priorSocialDelay = this.worldSocial?.nextFrameDelay(now) ?? null;
      const priorActivityDelay = this.worldActivities?.nextFrameDelay(now) ?? null;
      const priorDelay = [priorMotionDelay, priorCamDelay, priorSocialDelay, priorActivityDelay].reduce(
        (acc, v) => (v === null ? acc : (acc === null ? v : Math.min(acc, v))),
        null,
      );
      const socialEnabled = readEffectPreference(interactionPreferenceKey, this.interactions.enabled) && !checking();
      let tickElapsed = 0;
      this.worldMotion2D.beginRenderRouteBudget();
      try {
        const priorSocialDeferred = this.worldMotion2D.hadDeferredSubsystem('social');
        const priorActivityDeferred = this.worldMotion2D.hadDeferredSubsystem('activity') || this.worldMotion2D.hadDeferredSubsystem('coop');
        this.worldMotion2D.sync({
          space: spaceId,
          workers: motionWorkers,
          visible,
          reducedMotion: this.animation.reducedMotion,
          workplaces: true,
          pomodoroActive: this.clock.state === 'running',
          now,
        });
        this.characterClicks.sync({ space: spaceId, visible, enabled: socialEnabled,
          reducedMotion: this.animation.reducedMotion, workers });
        this.worldSocial?.sync({
          space: spaceId,
          workers: motionWorkers,
          motion: this.worldMotion2D,
          activities: this.worldActivities,
          visible,
          enabled: socialEnabled,
          reducedMotion: this.animation.reducedMotion,
          pomodoroActive: this.clock.state === 'running',
          now,
        });
        this.worldActivities?.sync({
          space: spaceId,
          workers: motionWorkers,
          motion: this.worldMotion2D,
          social: this.worldSocial,
          visible,
          enabled: socialEnabled,
          reducedMotion: this.animation.reducedMotion,
          pomodoroActive: this.clock.state === 'running',
          now,
        });
        const nextMotionDelay = this.worldMotion2D.nextFrameDelay(now);
        const nextSocialDelay = this.worldSocial?.nextFrameDelay(now) ?? null;
        const nextActivityDelay = this.worldActivities?.nextFrameDelay(now) ?? null;
        const simDelay = [nextMotionDelay, nextSocialDelay, nextActivityDelay].reduce(
          (acc, v) => (v === null ? acc : (acc === null ? v : Math.min(acc, v))),
          null,
        );
        const runSubsystems = () => {
          if (priorActivityDeferred && !priorSocialDeferred) {
            this.worldActivities?.tick(now, this.worldMotion2D, this.worldSocial);
            this.worldSocial?.tick(now, this.worldMotion2D, this.worldActivities);
          } else {
            this.worldSocial?.tick(now, this.worldMotion2D, this.worldActivities);
            this.worldActivities?.tick(now, this.worldMotion2D, this.worldSocial);
          }
        };
        if (simDelay !== null && priorDelay !== null && this.worldMotionTime !== undefined && now - this.worldMotionTime >= simDelay) {
          // Bound per-render simulation catch-up (e.g. after display sleep or host stall) and advance
          // the cursor immediately so a single QuickJS render never executes unbounded substeps.
          tickElapsed = Math.min(now - this.worldMotionTime, maxLiveWorldTickMs);
          this.worldMotionTime = now;
          if (priorSocialDeferred || priorActivityDeferred) {
            runSubsystems();
            this.worldMotion2D.tick(tickElapsed, now);
          } else {
            this.worldMotion2D.tick(tickElapsed, now);
            runSubsystems();
          }
        } else {
          if (priorActivityDeferred && !priorSocialDeferred) {
            if (nextActivityDelay === 0) this.worldActivities?.tick(now, this.worldMotion2D, this.worldSocial);
            if (nextSocialDelay === 0) this.worldSocial?.tick(now, this.worldMotion2D, this.worldActivities);
          } else {
            if (nextSocialDelay === 0) this.worldSocial?.tick(now, this.worldMotion2D, this.worldActivities);
            if (nextActivityDelay === 0) this.worldActivities?.tick(now, this.worldMotion2D, this.worldSocial);
          }
        }
      } finally {
        this.worldMotion2D.endRenderRouteBudget();
      }
      const rootLayout = layout();
      const localReader = key => (typeof localStorage !== 'undefined' ? localStorage.getItem(key) : undefined);
      const compactShelf = isCompactShelfEnabled({
        options: this.mineOptions,
        readShared: shared,
        readLocal: localReader,
        experimentalStage: true,
      });
      const spacesH = find(rootLayout, 'spaces')?.size?.px ?? 184;
      const stageDims = computeStageDimensions({
        measuredBox: layoutSize(this._measuredStageBox, settings().zoom),
        fallbackWidth: width,
        spacesH,
        toolbarH: 0,
        shelfH: compactShelf ? 0 : 50,
        mode: this.worldStage.mode,
      });
      const stageWidth = stageDims.width;
      const stageHeight = stageDims.height;
      const savedPref = resolveExplicitStageCameraMode({ options: this.mineOptions, readShared: shared, readLocal: localReader });
      const savedZoom = resolveSavedStageZoom({ options: this.mineOptions, readShared: shared, readLocal: localReader });
      if (!this._stageCameraInitialized) {
        this._stageCameraInitialized = true;
        if (savedZoom !== undefined) this.worldStage.setZoom(savedZoom, { allowFitRange: true });
        if (savedPref) this.worldStage.setMode(savedPref, { explicit: true });
      }
      if (this.worldStage.space !== spaceId) {
        this.mapPointer?.cancel();
        this.cameraMenuOpen = false;
      }
      this.prepareOcclusionAssets(cx);
      this.prepareBackgroundAssets(cx);
      this.prepareExpandedWorldAssets(cx);
      const debug = isStageDebugEnabled({ options: this.mineOptions, readShared: shared, readLocal: localReader });
      const depthEnabled = isStageDepthEnabled({ options: this.mineOptions, readShared: shared, readLocal: localReader });
      this._inRender = true;
      try {
        this.worldSwim?.tick(now, { motion: this.worldMotion2D });
        this.worldFerry?.tick(now, { motion: this.worldMotion2D });
      } finally {
        this._inRender = false;
      }
      let projected = this.worldStage.sync({
        space: spaceId,
        keys: workers.keys(),
        width: stageWidth,
        height: stageHeight,
        motion: this.worldMotion2D,
        social: this.worldSocial,
        activities: this.worldActivities,
        savedPreference: savedPref,
      });
      if (this._restoredCameraSpace !== spaceId) {
        this._restoredCameraSpace = spaceId;
        try {
          if (restoreCameraSnapshot(this.worldStage, shared(WORLD_STAGE_VIEWPORT_KEY + '.' + spaceId), spaceId)) {
            projected = this.worldStage.projected();
          }
        } catch {}
      }
      // Advance Follow camera using the exact same shared animation tick cursor (no extra timer).
      const nextCamDelay = this.worldStage.cameraNextFrameDelay();
      const postMotionDelay = this.worldMotion2D.nextFrameDelay(now);
      const postSocialDelay = this.worldSocial?.nextFrameDelay(now) ?? null;
      const postActivityDelay = this.worldActivities?.nextFrameDelay(now) ?? null;
      const combinedDelay = [postMotionDelay, nextCamDelay, postSocialDelay, postActivityDelay].reduce(
        (acc, v) => (v === null ? acc : (acc === null ? v : Math.min(acc, v))),
        null,
      );
      if (combinedDelay === null) {
        this.worldMotionTime = undefined;
      } else if (priorDelay === null || this.worldMotionTime === undefined) {
        this.worldMotionTime = now;
      } else if (tickElapsed > 0 || now - this.worldMotionTime >= combinedDelay) {
        const dt = tickElapsed > 0 ? tickElapsed : Math.min(now - this.worldMotionTime, maxLiveWorldTickMs);
        this.worldMotionTime = now;
        if (this.worldStage.tickCamera(dt, { reducedMotion: this.animation.reducedMotion })) {
          projected = this.worldStage.projected();
        }
      }
      const presentation = this.worldSocial?.presentationSnapshot(now) ?? null;
      const activityPresentation = this.worldActivities?.presentationSnapshot(now) ?? null;
      const coopPresentation = this.worldActivities?.coopPresentationSnapshot(now) ?? null;
      const spriteSize = this.worldStage.spriteSize ?? STAGE_SPRITE_SIZE;
      const footScale = spriteSize / STAGE_SPRITE_SIZE;
      const footOffsetFn = pos => {
        const w = workers.get(pos.key);
        return stageFootOffset(w?.character?.id, w?.walk, footScale);
      };
      const socialExpression = computeSocialExpressionLayout({
        presentation,
        projected,
        stageWidth: this.worldStage.width,
        stageHeight: this.worldStage.height,
        spriteSize,
        cam: this.worldStage.camera,
        reducedMotion: this.animation.reducedMotion,
        footOffsetFor: footOffsetFn,
      });
      if (this.worldSocial && presentation) {
        this.worldSocial.recordPresentationSample(socialExpression);
      }
      const activityCue = computeActivityCueLayout({
        presentation: activityPresentation,
        projected,
        stageWidth: this.worldStage.width,
        stageHeight: this.worldStage.height,
        spriteSize,
        cam: this.worldStage.camera,
        reducedMotion: this.animation.reducedMotion,
        footOffsetFor: footOffsetFn,
      });
      if (this.worldActivities && activityPresentation) {
        this.worldActivities.recordPresentationSample(activityCue);
      }
      const coopCue = computeCooperativeCueLayout({
        presentation: coopPresentation,
        projected,
        stageWidth: this.worldStage.width,
        stageHeight: this.worldStage.height,
        spriteSize,
        cam: this.worldStage.camera,
        reducedMotion: this.animation.reducedMotion,
        footOffsetFor: footOffsetFn,
      });
      if (this.worldActivities && coopPresentation) {
        this.worldActivities.recordCoopPresentationSample(coopCue);
      }
      if (shared('pixel-mine.world-motion-telemetry.v1') === true && now - (this._lastTelemetryAt ?? 0) >= 1000) {
        this._lastTelemetryAt = now;
        try {
          console.log('[pixel-mine-motion]', JSON.stringify({
            t: now,
            ...this.worldMotion2D.telemetry(),
            camera: this.worldStage.cameraTelemetry(),
            social: this.worldSocial?.telemetry(now) ?? null,
            activities: this.worldActivities?.telemetry() ?? null,
            expression: socialExpression.visibility !== 'none' ? socialExpression : null,
            activityCue: activityCue.visibility !== 'none' ? activityCue : null,
            coopCue: coopCue.visibility !== 'none' ? coopCue : null,
          }));
        } catch {}
      }
      this.scheduleAnimation(cx);
      this.worldVisibleCount = projected.filter(pos => pos.visible).length;
      const shelfControls = this.environment.objects.map(object => ({
        id: object.id,
        type: object.type,
        lit: this.environment.isLit(object.id),
        petals: this.environment.particles(object.id, now),
        focus: !object.animation || !this.animation.reducedMotion ? this.objectFocus.get(object.id) : null,
        activate: (id, cx2) => {
          const currentSpace = spaces().find(space => space.active)?.id;
          this.syncEnvironment(currentSpace, theme());
          if (currentSpace !== spaceId || !this.environment.activate(id, Date.now())) return;
          this.scheduleAnimation(cx2);
          cx2.notify();
        },
      }));
      return worldStageScene(projected, this.worldStage, workers, this.animation, t, this.ambient, objects,
        this.isSkillVfxEnabled(), trackWorker, focusWorker, {
          debug,
          depthEnabled,
          occlusionAssets: this.occlusionAssets,
          backgroundAssets: this.backgroundAssets,
          expandedWorldAssets: this.expandedWorldAssets,
          clickReactionFor: this.characterClicks.active.size ? key => this.characterClicks.sample(key, now) : null,
          proximityReactionFor: (socialEnabled && this.worldReactions?.active.size) ? key => this.worldProximity?.sampleFor(key, now) : null,
          heldReactionFor: this.worldPickup?.isHeld() ? key => this.worldPickup.sampleFor(key, now) : null,
          swimSampleFor: this.worldSwim?.isSwimming() ? key => this.worldSwim.sampleFor(key, now) : null,
          envSampleFor: this.worldSwim?.hasActiveVisuals(now) ? key => this.worldSwim.environmentSampleFor(key, now) : null,
          ferrySnapshot: this.worldFerry?.snapshot(now) ?? null,
          now,
          stageFocus: this.stageFocus,
          onCharacterMouseUp: (event, opts) => {
            event = layoutPointerEvent(event, settings().zoom);
            if (opts?.cx) this._cx = opts.cx;
            this.characterClickPress.move(event?.position);
            if (opts?.worker && !opts?.fromLabel) {
              this.worldPickup?.onActorMouseUp({ actorKey: animationKey(opts.worker), event, now: Date.now() });
            }
          },
          corridors: debug ? this.worldMotion2D.corridors.snapshot(this.worldMotion2D.actors) : [],
          socialDebug: debug ? this.worldSocial?.debugSnapshot(now) : null,
          socialExpression,
          activityDebug: debug ? this.worldActivities?.debugSnapshot() : null,
          activityCue,
          coopDebug: debug ? this.worldActivities?.coopDebugSnapshot() : null,
          coopCue,
          compactShelf,
          previousLabels: this.worldLabelLayout,
          onLabelLayout: labels => { this.worldLabelLayout = labels; },
          labelCache: this.worldLabelCache,
          onCharacterHover: (key, hovered, ctx) => {
            const next = hovered ? key : (this.hoveredWorldWorker === key ? null : this.hoveredWorldWorker);
            if (next === this.hoveredWorldWorker) return;
            this.hoveredWorldWorker = next;
            ctx.notify();
          },
          shelfControls,
          labelMode: normalizeWorldLabelMode(this.worldLabelMode ?? shared(WORLD_LABEL_MODE_KEY), DEFAULT_WORLD_LABEL_MODE),
          workingAuraEnabled: this.workingAuraEnabled != null ? !!this.workingAuraEnabled : readEffectPreference(WORKING_AURA_ENABLED_KEY, true),
          workingAuraIntensity: normalizeWorkingAuraIntensity(this.workingAuraIntensity ?? shared(WORKING_AURA_INTENSITY_KEY), DEFAULT_WORKING_AURA_INTENSITY),
          menuOpen: this.cameraMenuOpen,
          setMenuOpen: open => { this.cameraMenuOpen = open; },
          camFocus: this.camFocus,
          onStageResize: (size, cx2) => {
            if (!size || !Number.isFinite(size.width) || !Number.isFinite(size.height)) return;
            const nw = size.width;
            const nh = size.height;
            if (nw <= 0 || nh <= 0) return;
            const prev = this._measuredStageBox;
            if (!prev || Math.abs(prev.width - nw) >= 0.5 || Math.abs(prev.height - nh) >= 0.5) {
              this._measuredStageBox = { width: nw, height: nh };
              cx2.notify();
            }
          },
          onCameraAction: action => {
            this.characterClickPress.cancel();
            if (action.type === 'overview') {
              this.mapPointer?.cancel();
              if (this.worldStage.mode === 'overview') {
                const saved = this.overviewReturn ?? { mode: 'explore' };
                this.worldStage.setMode(saved.mode, { explicit: true, targetKey: saved.key });
              } else {
                this.overviewReturn = { mode: this.worldStage.mode, key: this.worldStage.followedKey };
                this.worldStage.setMode('overview', { explicit: true });
              }
              try { setShared(WORLD_STAGE_CAMERA_KEY, this.worldStage.mode); } catch {}
            } else if (action.type === 'mode') {
              this.mapPointer?.cancel();
              this.worldStage.setMode(action.mode, { explicit: true, targetKey: action.targetKey });
              try { setShared(WORLD_STAGE_CAMERA_KEY, this.worldStage.mode); } catch {}
            } else if (action.type === 'pan') {
              this.worldStage.panBy(action.dx, action.dy);
              try { setShared(WORLD_STAGE_CAMERA_KEY, 'explore'); } catch {}
            } else if (action.type === 'preset') {
              this.worldStage.setPreset(action.preset);
              try { setShared(WORLD_STAGE_CAMERA_KEY, 'explore'); } catch {}
            } else if (action.type === 'zoom' || action.type === 'resetZoom') {
              const changed = action.type === 'zoom' ? this.worldStage.setZoom(action.level) : this.worldStage.resetZoom();
              if (changed) {
                try { setShared(WORLD_STAGE_CAMERA_KEY, this.worldStage.mode); } catch {}
                try { setShared(WORLD_STAGE_ZOOM_KEY, this.worldStage.zoom); } catch {}
              }
            } else if (action.type === 'fitIsland') {
              this.mapPointer?.cancel();
              if (this.worldStage.fitIsland()) {
                try { setShared(WORLD_STAGE_CAMERA_KEY, 'explore'); } catch {}
                try { setShared(WORLD_STAGE_ZOOM_KEY, this.worldStage.zoom); } catch {}
              }
            } else if (action.type === 'locate' && action.key) {
              if (this.worldStage.locateActor(action.key)) {
                try { setShared(WORLD_STAGE_CAMERA_KEY, this.worldStage.mode); } catch {}
              }
            }
            this.saveCameraPreference(spaceId);
          },
          isDraggingMap: !!this.mapPointer?.isDragging(),
          onStageMouseDown: (event, cx2) => {
            event = layoutPointerEvent(event, settings().zoom);
            this.characterClickPress.cancel();
            this.pressedWorldWorker = null;
            const pos = event?.position;
            if (!pos) return;
            if (this.mapPointer?.beginDrag(pos.x, pos.y)) {
              cx2.stop_propagation();
            }
          },
          onStageMouseMove: (event, cx2) => {
            event = layoutPointerEvent(event, settings().zoom);
            this.characterClickPress.move(event?.position);
            if (!this.mapPointer?.isActive()) {
              if (this.worldProximity && event?.local_position && !this.pressedWorldWorker) {
                const hudBounds = Object.values(computeWorldHudBounds(this.worldStage.width, this.worldStage.height));
                const res = this.worldProximity.handlePointerMove({
                  localPos: event.local_position,
                  stage: this.worldStage,
                  workers,
                  motion: this.worldMotion2D,
                  hudBounds,
                  verifiedOccluders: this.occlusionAssets,
                  visible: this.worldIsVisible(),
                  isDraggingMap: false,
                  menuOpen: this.cameraMenuOpen,
                  now: Date.now(),
                });
                if (res.triggered) {
                  this.scheduleAnimation(cx2);
                  cx2.notify();
                }
              }
              return;
            }
            const pos = event?.position;
            if (!pos) return;
            const res = this.mapPointer.moveDrag(pos.x, pos.y, {
              pressedButton: event.pressed_button,
              scale: this.worldStage.camera?.scale ?? 1,
            });
            if (!res) return;
            if (res.cancelled) {
              cx2.notify();
              return;
            }
            if (res.dragging) {
              this.worldStage.panBy(res.dxMap, res.dyMap);
              if (res.started) {
                try { setShared(WORLD_STAGE_CAMERA_KEY, 'explore'); } catch {}
              }
              cx2.notify();
            }
          },
          onStageMouseUp: (event, cx2) => {
            event = layoutPointerEvent(event, settings().zoom);
            if (event) this.characterClickPress.move(event.position);
            else {
              this.characterClickPress.cancel();
              this.worldProximity?.onPointerLeave();
            }
            if (!this.mapPointer?.isActive()) return;
            const { wasDragging } = this.mapPointer.endDrag();
            if (wasDragging) { this.saveCameraPreference(spaceId); cx2.notify(); }
          },
          onStageWindowMouseMove: (event, cx2) => {
            event = layoutPointerEvent(event, settings().zoom);
            if (cx2) this._cx = cx2;
            if (!this.worldPickup?.isGestureActive()) return;
            const res = this.worldPickup.onWindowMouseMove({
              event,
              stage: this.worldStage,
              motion: this.worldMotion2D,
              now: Date.now(),
            });
            if (res.changed) {
              this.scheduleAnimation(cx2);
              cx2.notify();
            }
          },
          onStageWindowMouseUp: (event, cx2) => {
            event = layoutPointerEvent(event, settings().zoom);
            if (cx2) this._cx = cx2;
            if (!this.worldPickup?.isGestureActive()) return;
            const res = this.worldPickup.releaseDrop({
              event,
              stage: this.worldStage,
              motion: this.worldMotion2D,
              now: Date.now(),
            });
            this.pressedWorldWorker = null;
            if (res.action === 'click-focus' && res.worker) {
              // GPUI delivers window_mouse_up before on_click (and for moving sprites whose hitbox shifted).
              // Commit single-click terminal focus immediately when released below the drag threshold.
              const live = workers.get(animationKey(res.worker));
              if (live && focusTarget(res.worker, [live])) {
                commitFocusOnce(live, cx2);
              }
              return;
            }
            if (res.changed) {
              this.scheduleAnimation(cx2);
              cx2.notify();
            }
          },
          onStageEscape: cx2 => {
            const pickupActive = !!this.worldPickup?.isGestureActive();
            const swimActive = !!this.worldSwim?.isSwimming();
            const ferryActive = !!this.worldFerry?.isActive();
            if (!pickupActive && !swimActive && !ferryActive) return;
            cx2.stop_propagation();
            const ts = Date.now();
            const res = this.worldPickup?.cancelAll('escape', { motion: this.worldMotion2D, now: ts });
            const settledSwim = this.worldSwim?.settleAll('escape', { motion: this.worldMotion2D, now: ts }) ?? 0;
            const settledFerry = this.worldFerry?.settleAll('escape', { motion: this.worldMotion2D, now: ts }) ?? 0;
            if (res?.cancelled || settledSwim > 0 || settledFerry > 0) {
              this.scheduleAnimation(cx2);
              cx2.notify();
            }
          },
          onStageWheel: (event, cx2) => {
            event = layoutPointerEvent(event, settings().zoom);
            if (!event) return;
            if (this.globalZoomWheel?.(event)) {
              cx2.stop_propagation();
              return;
            }
            this.characterClickPress.cancel();
            const dir = this.mapPointer?.handleWheel({
              deltaY: event.delta?.y ?? 0,
              deltaLinesY: event.delta_lines?.y ?? null,
              touchPhase: event.touch_phase ?? null,
              now: Date.now(),
            }) ?? 0;
            if (dir === 0) return;
            cx2.stop_propagation();
            const cursorLocal = event.local_position ?? null;
            const changed = dir > 0
              ? this.worldStage.zoomIn({ cursorLocal })
              : this.worldStage.zoomOut({ cursorLocal });
            if (changed) {
              try { setShared(WORLD_STAGE_CAMERA_KEY, this.worldStage.mode); } catch {}
              try { setShared(WORLD_STAGE_ZOOM_KEY, this.worldStage.zoom); } catch {}
              this.saveCameraPreference(spaceId);
              cx2.notify();
            }
          },
        });
    }

    this.suspendIslandStage('theme-fallback', now);

    const slots = worldSlots(workers.keys(), this.worldPositions.get(spaceId));
    if (spaceId) this.worldPositions.set(spaceId, slots);
    const moving = this.worldMovement.nextFrameDelay();
    const motionWorkers = new Map([...workers].map(([key, worker]) => [key, {
      key, status: worker.agentStatus, decoration: worker.decoration,
      visitStatus: worker.visitStatus, animation: this.animation.stateFor(key), walk: worker.walk,
    }]));
    this.worldMovement.sync({ space: spaceId, limit: worldLaneBounds(width).limit,
      visible, reducedMotion: this.animation.reducedMotion, now, workers: [...motionWorkers.values()],
    });
    const visitScope = { space: spaceId, width, now, visible, workers: motionWorkers, slots,
      sakura: isSakuraTheme(t), enabled: this.interactions.enabled && !checking(),
      ambientEnabled: this.ambient.enabled, reducedMotion: this.animation.reducedMotion,
      pomodoroActive: this.clock.state === 'running', peerActive: this.interactions.isActive(),
    };
    this.environmentVisit.sync(visitScope);
    const delay = this.worldMovement.nextFrameDelay();
    if (delay === null) this.worldMotionTime = undefined;
    else {
      if (moving === null || this.worldMotionTime === undefined) this.worldMotionTime = now;
      else if (now - this.worldMotionTime >= delay) {
        this.worldMovement.tick(now - this.worldMotionTime);
        this.worldMotionTime = now;
        const phase = this.environmentVisit.active?.phase;
        if (phase === 'approach' || phase === 'wait') this.environmentVisit.sync(visitScope);
      }
    }
    for (const { key } of this.environmentVisit.active?.participants ?? []) {
      workers.get(key).visit = this.environmentVisit.reactionFor(key);
    }
    this.scheduleAnimation(cx);
    return worldScene(worldRows(slots, width), workers, this.animation, this.worldMovement, t, this.ambient, objects,
      this.isSkillVfxEnabled(), trackWorker, focusWorker);
  }

  syncEnvironment(space, t) {
    this.environment.sync({ space, sakura: this.viewMode === 'world' && (this.isExperimentalStage() || isSakuraTheme(t)),
      visible: this.worldIsVisible(), reducedMotion: this.animation.reducedMotion });
  }

  mineView(cx) {
    const t = theme();
    this.syncAppearanceLayout(t);
    this.syncAmbientAppearance(t, this.windowIsActive(), Date.now());
    const knownSpaces = spaces();
    const space = knownSpaces.find(s => s.active);
    const agentList = agents();
    const paneList = panes();
    const crew = liveCrew(agentList, space, paneList);
    this.advanceAnimation();
    const { outcomes, reportedModels } = this.syncAnimations(agentList, crew, {
      includeModels: this.viewMode !== 'world',
    });
    this.syncEnvironment(space?.id, t);
    if (this.viewMode !== 'world') this.scheduleAnimation(cx);
    const name = space?.name || 'Pixel Mine';
    const width = sidebarWidth();
    const focusedPanes = new Set(paneList.filter(p => p.focused).map(p => p.pane));

    const world = this.viewMode === 'world';
    const legacyWorld = world && !this.isExperimentalStage();
    const moonAndPetals = legacyWorld && this.ambient ? ambientOverlay(this.ambient, t, {
      showLantern: false,
    }) : null;
    const content = v_flex().relative().size_full().min_h(0).gap(world && !legacyWorld ? 5 : 8)
      .p(world && !legacyWorld ? 6 : CARD_PADDING).text_color(t.foreground)
      .child(this.mineHeading(name, t, width, crew.length));
    const mineBg = surfaceBackground(t.chrome, readAppearance(shared), this.appearanceCapability());
    const root = div().relative().size_full().min_h(0).overflow_hidden().bg(mineBg)
      .on_scroll_wheel((e, cx2) => { if (this.globalZoomWheel?.(e)) cx2.stop_propagation(); })
      .when(legacyWorld, el => el.child(sakuraBackdrop()))
      .when(!!moonAndPetals, el => el.child(moonAndPetals));
    if (world) {
      const scope = !legacyWorld && this.worldStartupScope(space, crew);
      if (scope) return root.child(content.child(this.worldStartupBody(scope, t)));
      return root.child(content.child(this.mineWorld(cx, crew, space?.id, knownSpaces, focusedPanes, outcomes, t, width)));
    }

    if (!crew.length) return root.child(content.child(div().id('mine-empty').p(12).rounded(6)
      .bg(t.surface).text_size(12).text_color(t.muted ?? t.dim).child('No miners in this shaft · open a terminal')));

    const fallback = Number.isFinite(width) ? width : 395;
    const grid = cardLayout((this.cardContentWidth != null
      ? this.cardContentWidth / (settings().zoom || 1) : fallback - 2 * CARD_PADDING) - 8, crew.length);
    const quotaFor = worker => space?.machine ? null : this.visibleQuota?.[worker.quotaProvider];
    const modelFor = worker => this.screenModels?.get(animationKey(worker)) ?? reportedModels.get(worker.address);
    return root.child(content.child(v_flex().id('miner-grid-area').w_full().flex_1().min_h(0)
      .on_size_change((size, ctx) => {
        if (!Number.isFinite(size?.width)) return;
        const measured = size.width;
        if (measured <= 0 || measured === this.cardContentWidth) return;
        this.cardContentWidth = measured;
        ctx.notify();
      })
      .child(premiumCardGrid(crew, grid, quotaFor, (worker, quota) => {
        const character = pickChibi(worker.space, worker.address);
        const key = animationKey(worker);
        const outcome = outcomes.get(worker.address);
        return premiumCard({
          worker, character, name: resolveCharacterName(worker, character, shared),
          status: cardStatus(agentAnimationStatus(worker.status, outcome), t),
          portrait: minerPortrait(character.id, this.animation, key, grid.hero ? 96 : 80, this.interactions?.decorationsFor(key)),
          width: grid.cellWidth, hero: grid.hero, active: focusedPanes.has(worker.pane),
          ...quota, t,
          controls: this.cardControls(worker),
        });
      }, modelFor))));
  }

  render(cx) {
    const part = this.part;
    if (part === 'tabs') return this.tabsBar.render();
    if (part === 'theme-picker') return this.themePickerView();
    if (part === 'character-picker') return this.characterPickerView();
    if (part === 'character-name') return this.characterNameView();
    if (part === 'world-settings') return this.worldSettingsView();
    if (part === 'brand') return this.brandView();
    if (part === 'footer') return this.footerView();
    if (part === 'status') return this.statusView();
    if (!this.showFocusBar) return this.mineView(cx);
    const footer = this.footerView();
    return v_flex().size_full().min_h(0)
      .child(div().flex_1().min_h(0).child(this.mineView(cx)))
      .child(div().h(109).flex_none().border_t_1().border_color(theme().border).child(footer));
  }
}
