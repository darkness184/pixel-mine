import { View, div } from 'gpui-kit';
import { v_flex, h_flex } from 'gpui-base';
import { theme, closeOverlay, shared, setShared, run } from 'herdr';
import * as herdrApi from 'herdr';

const WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON =
  'Unavailable on Windows in current Herdr Desktop (upstream opaque root canvas). Saved preferences are preserved for future host support.';

function detectAppearanceCapability() {
  let platform = null;
  let hostCapabilities = null;
  try {
    const win = typeof herdrApi.window === 'function' ? herdrApi.window() : null;
    platform = typeof win?.platform === 'string' ? win.platform.trim().toLowerCase() : null;
    hostCapabilities = win?.capabilities ?? null;
  } catch {}
  if (platform === 'windows') {
    if (hostCapabilities && hostCapabilities.desktopTransparency === true) {
      return { supported: true, platform: 'windows', reason: null };
    }
    return { supported: false, platform: 'windows', reason: WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON };
  }
  return { supported: true, platform: platform ?? 'unknown', reason: null };
}

const AMBIENT_KEY = 'pixel-mine.ambient.enabled';
const INTERACTION_KEY = 'pixel-mine.interactions.enabled';
const SKILL_VFX_KEY = 'pixel-mine.skill-vfx.enabled';
const WORLD_LABEL_MODE_KEY = 'pixel-mine.world-labels.mode';
const WORKING_AURA_ENABLED_KEY = 'pixel-mine.working-aura.enabled';
const WORKING_AURA_INTENSITY_KEY = 'pixel-mine.working-aura.intensity';
const APPEARANCE_KEY = 'pixel-mine.appearance.v1';
const APPEARANCE_PRESETS = [40, 70, 85, 100];
const LABEL_MODES = [
  { id: 'minimal', label: 'Minimal' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'full', label: 'Full' },
];
const AURA_INTENSITIES = [
  { id: 'subtle', label: 'Subtle' },
  { id: 'balanced', label: 'Balanced' },
  { id: 'strong', label: 'Strong' },
];

function parseBooleanPreference(value, fallback = true) {
  if (typeof value === 'boolean') return value;
  if (value === '0' || value === 'false') return false;
  if (value === '1' || value === 'true') return true;
  return fallback;
}

function normalizeLabelMode(value, fallback = 'minimal') {
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'minimal' || v === 'hidden' || v === 'full') return v;
  }
  return fallback;
}

function normalizeAuraIntensity(value, fallback = 'balanced') {
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    if (v === 'subtle' || v === 'balanced' || v === 'strong') return v;
  }
  return fallback;
}

function normalizeAppearance(raw) {
  if (!raw || typeof raw !== 'object') return { enabled: false, opacity: 85, blur: true };
  const enabled = raw.enabled === true;
  const num = Number(raw.opacity);
  const opacity = Number.isFinite(num) ? Math.max(40, Math.min(100, Math.round(num))) : 85;
  const blur = raw.blur === undefined ? true : Boolean(raw.blur);
  return { enabled, opacity, blur };
}

function liveHost() {
  try {
    const host = globalThis.__pixelMineHost ?? null;
    if (host && !host._closed && host.ambient && host.interactions) return host;
  } catch {}
  return null;
}

export default class EffectsPanel extends View {
  init(_props, cx) {
    this._cx = cx;
    this._lastZoomWheelAt = 0;
  }
  async close() {
    this._cx = null;
  }
  currentPreferences() {
    const host = liveHost();
    if (host) {
      try {
        if (typeof host.effectPreferences === 'function') {
          const prefs = host.effectPreferences();
          if (prefs) {
            return {
              available: true,
              ambient: !!prefs.ambient,
              interactions: !!prefs.interactions,
              skillVfx: !!prefs.skillVfx,
              labelMode: normalizeLabelMode(prefs.labelMode, 'minimal'),
              workingAura: prefs.workingAura !== undefined ? !!prefs.workingAura : parseBooleanPreference(shared(WORKING_AURA_ENABLED_KEY), true),
              workingAuraIntensity: normalizeAuraIntensity(prefs.workingAuraIntensity ?? shared(WORKING_AURA_INTENSITY_KEY), 'balanced'),
              appearance: normalizeAppearance(prefs.appearance ?? shared(APPEARANCE_KEY)),
              appearanceCapability: prefs.appearanceCapability ?? detectAppearanceCapability(),
              ...(prefs.appearanceRestoration ? { appearanceRestoration: prefs.appearanceRestoration } : {}),
            };
          }
        }
      } catch {}
      return {
        available: true,
        ambient: !!host.ambient.enabled,
        interactions: !!host.interactions.enabled,
        skillVfx: parseBooleanPreference(shared(SKILL_VFX_KEY), true),
        labelMode: normalizeLabelMode(host.worldLabelMode ?? shared(WORLD_LABEL_MODE_KEY), 'minimal'),
        workingAura: host.workingAuraEnabled != null ? !!host.workingAuraEnabled : parseBooleanPreference(shared(WORKING_AURA_ENABLED_KEY), true),
        workingAuraIntensity: normalizeAuraIntensity(host.workingAuraIntensity ?? shared(WORKING_AURA_INTENSITY_KEY), 'balanced'),
        appearance: normalizeAppearance(shared(APPEARANCE_KEY)),
        appearanceCapability: typeof host.appearanceCapability === 'function' ? host.appearanceCapability() : detectAppearanceCapability(),
      };
    }
    return {
      available: false,
      ambient: parseBooleanPreference(shared(AMBIENT_KEY), true),
      interactions: parseBooleanPreference(shared(INTERACTION_KEY), true),
      skillVfx: parseBooleanPreference(shared(SKILL_VFX_KEY), true),
      labelMode: normalizeLabelMode(shared(WORLD_LABEL_MODE_KEY), 'minimal'),
      workingAura: parseBooleanPreference(shared(WORKING_AURA_ENABLED_KEY), true),
      workingAuraIntensity: normalizeAuraIntensity(shared(WORKING_AURA_INTENSITY_KEY), 'balanced'),
      appearance: normalizeAppearance(shared(APPEARANCE_KEY)),
      appearanceCapability: detectAppearanceCapability(),
    };
  }
  applyHostToggle(method, next, cx) {
    const host = liveHost();
    if (!host || typeof host[method] !== 'function') {
      cx?.notify?.();
      return false;
    }
    let applied = false;
    try {
      applied = host[method](!!next, host._cx ?? { notify() {} }) === true;
    } catch {
      applied = false;
    }
    cx?.notify?.();
    return applied;
  }
  setLabelMode(mode, cx) {
    const next = normalizeLabelMode(mode, 'minimal');
    const host = liveHost();
    if (!host || typeof host.setWorldLabelMode !== 'function') {
      cx?.notify?.();
      return false;
    }
    let applied = false;
    try {
      applied = host.setWorldLabelMode(next, host._cx ?? { notify() {} }) === true;
    } catch {
      applied = false;
    }
    cx?.notify?.();
    return applied;
  }
  toggleWorkingAura(next, cx) {
    return this.applyHostToggle('setWorkingAuraEnabled', next, cx);
  }
  setWorkingAuraIntensity(intensity, cx) {
    const next = normalizeAuraIntensity(intensity, 'balanced');
    const host = liveHost();
    if (!host || typeof host.setWorkingAuraIntensity !== 'function') {
      cx?.notify?.();
      return false;
    }
    let applied = false;
    try {
      applied = host.setWorkingAuraIntensity(next, host._cx ?? { notify() {} }) === true;
    } catch {
      applied = false;
    }
    cx?.notify?.();
    return applied;
  }
  setAppearance(partial, cx) {
    const cap = this.currentPreferences().appearanceCapability;
    if (!cap?.supported) {
      cx?.notify?.();
      return false;
    }
    const host = liveHost();
    if (host && typeof host.setAppearancePreference === 'function') {
      try {
        const applied = host.setAppearancePreference(partial, host._cx ?? { notify() {} }) === true;
        cx?.notify?.();
        return applied;
      } catch {}
    }
    const prev = normalizeAppearance(shared(APPEARANCE_KEY));
    setShared(APPEARANCE_KEY, normalizeAppearance({ ...prev, ...(partial ?? {}) }));
    cx?.notify?.();
    return true;
  }
  resetAppearance(cx) {
    const host = liveHost();
    if (host && typeof host.resetAppearancePreference === 'function') {
      try {
        // Use this event's live context, not the host's captured context.
        const applied = host.resetAppearancePreference(cx) === true;
        cx?.notify?.();
        return applied;
      } catch { cx?.notify?.(); return false; }
    }
    if (!this.currentPreferences().appearanceCapability?.supported) {
      cx?.notify?.();
      return false; // No layout owner: never claim that changing a preference restored it.
    }
    setShared(APPEARANCE_KEY, { enabled: false, opacity: 85, blur: true });
    cx?.notify?.();
    return true;
  }
  toggleAmbient(next, cx) {
    return this.applyHostToggle('setAmbientEnabled', next, cx);
  }
  toggleInteract(next, cx) {
    return this.applyHostToggle('setInteractionsEnabled', next, cx);
  }
  toggleSkillVfx(next, cx) {
    return this.applyHostToggle('setSkillVfxEnabled', next, cx);
  }
  render() {
    const t = theme();
    const { ambient, interactions: interact, skillVfx, labelMode, workingAura, workingAuraIntensity, appearance, appearanceCapability, appearanceRestoration } = this.currentPreferences();
    const row = (title, sub, id, enabled, onToggle) => v_flex().gap(4).p(7).rounded(6).bg(t.surface).border_1().border_color(t.border)
      .child(h_flex().justify_between().items_center().gap(8)
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().text_size(12).font_semibold().text_color(t.foreground).child(title))
          .child(div().text_size(11).text_color(t.dim).child(sub)))
        .child(div().id(id).px(10).py(4).rounded(5).border_1()
          .bg(enabled ? t.accent : t.raised).border_color(enabled ? t.accent : t.border)
          .text_color(enabled ? '#ffffff' : t.foreground).text_size(12).font_semibold().cursor_pointer()
          .hover(s => s.bg(enabled ? t.accent : t.hover))
          .on_click((_e, cx) => onToggle(!enabled, cx))
          .child(enabled ? 'Enabled' : 'Disabled')));

    const labelRow = v_flex().gap(5).p(7).rounded(6).bg(t.surface).border_1().border_color(t.border)
      .child(v_flex().gap(1)
        .child(div().text_size(12).font_semibold().text_color(t.foreground).child('World Character Labels'))
        .child(div().text_size(11).text_color(t.dim).child('Minimal shows provider code + status dot; hover reveals details; alerts always show.')))
      .child(h_flex().gap(6).children(LABEL_MODES.map(opt => {
        const active = labelMode === opt.id;
        return div().id('popup-label-mode-' + opt.id).flex_1().px(8).py(4).rounded(5).border_1()
          .flex().items_center().justify_center()
          .bg(active ? t.accent : t.raised).border_color(active ? t.accent : t.border)
          .text_color(active ? '#ffffff' : t.foreground).text_size(11).font_semibold().cursor_pointer()
          .hover(s => s.bg(active ? t.accent : t.hover))
          .on_click((_e, cx) => this.setLabelMode(opt.id, cx))
          .child(opt.label);
      })));

    const auraRow = v_flex().gap(5).p(7).rounded(6).bg(t.surface).border_1().border_color(t.border)
      .child(h_flex().justify_between().items_center().gap(8)
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().text_size(12).font_semibold().text_color(t.foreground).child('Working Aura'))
          .child(div().text_size(11).text_color(t.dim).child('Soft color halo, ground ring & particles for genuine Working agents')))
        .child(div().id('popup-working-aura-toggle').px(10).py(4).rounded(5).border_1()
          .bg(workingAura ? t.accent : t.raised).border_color(workingAura ? t.accent : t.border)
          .text_color(workingAura ? '#ffffff' : t.foreground).text_size(12).font_semibold().cursor_pointer()
          .hover(s => s.bg(workingAura ? t.accent : t.hover))
          .on_click((_e, cx) => this.toggleWorkingAura(!workingAura, cx))
          .child(workingAura ? 'Enabled' : 'Disabled')))
      .child(h_flex().gap(6).children(AURA_INTENSITIES.map(opt => {
        const active = workingAuraIntensity === opt.id;
        return div().id('popup-aura-intensity-' + opt.id).flex_1().px(8).py(3).rounded(5).border_1()
          .flex().items_center().justify_center()
          .bg(active && workingAura ? t.accent : t.raised).border_color(active && workingAura ? t.accent : t.border)
          .text_color(active && workingAura ? '#ffffff' : t.foreground).text_size(11).font_semibold().cursor_pointer()
          .opacity(workingAura ? 1 : 0.55)
          .hover(s => s.bg(active && workingAura ? t.accent : t.hover))
          .on_click((_e, cx) => this.setWorkingAuraIntensity(opt.id, cx))
          .child(opt.label);
      })));

    const appSupported = appearanceCapability?.supported !== false;
    const appEnabled = appSupported && appearance.enabled;
    const appOpacity = appearance.opacity;
    const appBlur = appearance.blur;
    const supportedAppearanceRow = () => v_flex().gap(6).p(7).rounded(6).bg(t.surface).border_1().border_color(t.border)
      .child(h_flex().justify_between().items_center().gap(8)
        .child(v_flex().flex_1().min_w(0).gap(1)
          .child(div().text_size(12).font_semibold().text_color(t.foreground).child('Window Transparency'))
          .child(div().text_size(11).text_color(t.dim).child(
            appSupported
              ? 'Host-dependent desktop glass; text, sprites & badges stay opaque'
              : 'Disabled on Windows in current Herdr Desktop (opaque root canvas)')))
        .child(div().id('popup-appearance-transparency').px(10).py(4).rounded(5).border_1()
          .bg(appEnabled ? t.accent : t.raised).border_color(appEnabled ? t.accent : t.border)
          .text_color(appEnabled ? '#ffffff' : (appSupported ? t.foreground : t.dim)).text_size(12).font_semibold()
          .opacity(appSupported ? 1 : 0.48)
          .when(appSupported, el => el.cursor_pointer().hover(s => s.bg(appEnabled ? t.accent : t.hover))
            .on_click((_e, cx) => this.setAppearance({ enabled: !appEnabled }, cx)))
          .when(!appSupported, el => el.cursor_default())
          .child(appSupported ? (appEnabled ? 'Enabled' : 'Disabled') : 'Unavailable')))
      .when(!appSupported, el => el.child(div().id('popup-appearance-unsupported-note').px(7).py(5).rounded(5)
        .bg(t.raised).border_1().border_color(t.border).text_size(10.5).text_color(t.muted ?? t.dim)
        .child(appearanceCapability?.reason ?? WINDOWS_TRANSPARENCY_UNSUPPORTED_REASON)))
      .child(h_flex().items_center().justify_between().gap(6).opacity(appSupported ? (appEnabled ? 1 : 0.55) : 0.42)
        .child(div().text_size(11).text_color(t.muted ?? t.foreground).child(
          appSupported ? `Background opacity: ${appOpacity}%` : `Saved opacity preference: ${appOpacity}%`))
        .child(h_flex().gap(4).items_center()
          .child(div().id('popup-appearance-opacity-dec').px(7).py(2).rounded(4).bg(t.raised).border_1().border_color(t.border)
            .text_size(11).font_semibold().text_color(appSupported ? t.foreground : t.dim)
            .when(appSupported, el => el.cursor_pointer().hover(s => s.bg(t.hover))
              .on_click((_e, cx) => this.setAppearance({ enabled: true, opacity: Math.max(40, appOpacity - 5) }, cx)))
            .when(!appSupported, el => el.cursor_default())
            .child('−'))
          .child(div().id('popup-appearance-opacity-inc').px(7).py(2).rounded(4).bg(t.raised).border_1().border_color(t.border)
            .text_size(11).font_semibold().text_color(appSupported ? t.foreground : t.dim)
            .when(appSupported, el => el.cursor_pointer().hover(s => s.bg(t.hover))
              .on_click((_e, cx) => this.setAppearance({ enabled: true, opacity: Math.min(100, appOpacity + 5) }, cx)))
            .when(!appSupported, el => el.cursor_default())
            .child('+'))))
      .child(h_flex().gap(5).opacity(appSupported ? (appEnabled ? 1 : 0.55) : 0.42).children(APPEARANCE_PRESETS.map(pct => {
        const active = appEnabled && appOpacity === pct;
        return div().id('popup-appearance-preset-' + pct).flex_1().px(6).py(3).rounded(5).border_1()
          .flex().items_center().justify_center()
          .bg(active ? t.accent : t.raised).border_color(active ? t.accent : t.border)
          .text_color(active ? '#ffffff' : (appSupported ? t.foreground : t.dim)).text_size(11).font_semibold()
          .when(appSupported, el => el.cursor_pointer().hover(s => s.bg(active ? t.accent : t.hover))
            .on_click((_e, cx) => this.setAppearance({ enabled: pct < 100, opacity: pct }, cx)))
          .when(!appSupported, el => el.cursor_default())
          .child(pct + '%');
      })))
      .child(h_flex().justify_between().items_center().gap(6)
        .child(div().id('popup-appearance-blur').flex_1().px(8).py(4).rounded(5).border_1()
          .flex().items_center().justify_center()
          .bg(appBlur && appEnabled ? t.accent : t.raised).border_color(appBlur && appEnabled ? t.accent : t.border)
          .text_color(appBlur && appEnabled ? '#ffffff' : (appSupported ? t.foreground : t.dim)).text_size(11).font_semibold()
          .opacity(appSupported ? (appEnabled ? 1 : 0.55) : 0.42)
          .when(appSupported, el => el.cursor_pointer().hover(s => s.bg(appBlur && appEnabled ? t.accent : t.hover))
            .on_click((_e, cx) => this.setAppearance({ blur: !appBlur }, cx)))
          .when(!appSupported, el => el.cursor_default())
          .child(appSupported ? (appBlur ? 'Background Blur: Enabled' : 'Background Blur: Disabled') : 'Background Blur: Unavailable'))
        .child(div().id('popup-appearance-reset').px(8).py(4).rounded(5).border_1()
          .bg(t.raised).border_color(t.border).text_color(t.muted ?? t.foreground)
          .text_size(11).font_semibold().cursor_pointer().hover(s => s.bg(t.hover))
          .on_click((_e, cx) => this.resetAppearance(cx))
          .child(appSupported ? 'Reset' : 'Restore Opaque')));
    const restoration = appearanceRestoration ?? { available: false, needed: false };
    const appearanceRow = appSupported ? supportedAppearanceRow() : v_flex().gap(6).p(7).rounded(6)
      .bg(t.surface).border_1().border_color(t.border)
      .child(div().text_size(12).font_semibold().child('Window Appearance'))
      .child(div().id('popup-appearance-unsupported-note').text_size(11).text_color(t.dim)
        .child('Windows transparency and blur require upstream Herdr support. Preferences are saved.'))
      .child(div().id('popup-appearance-opaque-status').text_size(11).text_color(t.foreground)
        .child(!restoration.available ? 'Open the Pixel Mine view to inspect appearance.'
          : restoration.needed ? 'Legacy transparency settings remain in this layout.' : 'Layout is already opaque.'))
      .when(restoration.available && restoration.needed, el => el.child(
        div().id('popup-appearance-reset').px(8).py(4).rounded(5).border_1()
          .bg(t.raised).border_color(t.border).text_color(t.foreground).text_size(11)
          .cursor_pointer().hover(s => s.bg(t.hover))
          .on_click((_e, cx) => this.resetAppearance(cx)).child('Restore Opaque')));


    return v_flex().size_full().gap(7).p(10).bg(t.popover ?? t.chrome).text_color(t.foreground)
      .on_scroll_wheel((e, cx) => {
        if (!e?.modifiers?.control || e.modifiers.alt) return;
        const now = Date.now();
        if (now - this._lastZoomWheelAt < 90) { cx.stop_propagation(); return; }
        const dy = Number.isFinite(e.delta_lines?.y) && e.delta_lines.y !== 0 ? e.delta_lines.y : (e.delta?.y ?? 0);
        if (!dy) return;
        this._lastZoomWheelAt = now;
        cx.stop_propagation();
        run(dy > 0 ? 'app.zoom_in' : 'app.zoom_out');
      })
      .child(h_flex().justify_between().items_center().flex_none()
        .child(div().text_size(15).font_semibold().text_color(t.foreground).child('Visual Effects & Appearance'))
        .child(div().id('effects-close').px(8).py(4).rounded(5).bg(t.surface).border_1().border_color(t.border)
          .text_color(t.dim).text_size(12).cursor_pointer().hover(s => s.bg(t.hover))
          .on_click(() => closeOverlay()).child('Close')))
      .child(v_flex().flex_1().min_h(0).gap(7).overflow_y_scrollbar()
        .child(labelRow)
        .child(auraRow)
        .child(appearanceRow)
        .child(row('Ambient Effects', 'Petals, sparkles, lantern', 'popup-ambient-toggle', ambient, (v, cx) => this.toggleAmbient(v, cx)))
        .child(row('Character Interactions', 'Proximity, pickup, swimming and ferry reactions', 'popup-interaction-toggle', interact, (v, cx) => this.toggleInteract(v, cx)))
        .child(row('World Skill Effects', 'Skill bursts and victory effects', 'popup-skill-vfx-toggle', skillVfx, (v, cx) => this.toggleSkillVfx(v, cx))))
      .child(div().flex_none().text_size(10).text_color(t.dim).child('Decorative only — real agent work always wins. Closes on outside click or Esc.'));
  }
}
