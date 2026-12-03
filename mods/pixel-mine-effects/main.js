import { View, div } from 'gpui-kit';
import { v_flex, h_flex } from 'gpui-base';
import { theme, closeOverlay, shared } from 'herdr';

const AMBIENT_KEY = 'pixel-mine.ambient.enabled';
const INTERACTION_KEY = 'pixel-mine.interactions.enabled';
const SKILL_VFX_KEY = 'pixel-mine.skill-vfx.enabled';
const WORLD_LABEL_MODE_KEY = 'pixel-mine.world-labels.mode';
const LABEL_MODES = [
  { id: 'minimal', label: 'Minimal' },
  { id: 'hidden', label: 'Hidden' },
  { id: 'full', label: 'Full' },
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
      };
    }
    return {
      available: false,
      ambient: parseBooleanPreference(shared(AMBIENT_KEY), true),
      interactions: parseBooleanPreference(shared(INTERACTION_KEY), true),
      skillVfx: parseBooleanPreference(shared(SKILL_VFX_KEY), true),
      labelMode: normalizeLabelMode(shared(WORLD_LABEL_MODE_KEY), 'minimal'),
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
    const { ambient, interactions: interact, skillVfx, labelMode } = this.currentPreferences();
    const row = (title, sub, id, enabled, onToggle) => v_flex().gap(4).p(8).rounded(6).bg(t.surface).border_1().border_color(t.border)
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

    const labelRow = v_flex().gap(6).p(8).rounded(6).bg(t.surface).border_1().border_color(t.border)
      .child(v_flex().gap(1)
        .child(div().text_size(12).font_semibold().text_color(t.foreground).child('World Character Labels'))
        .child(div().text_size(11).text_color(t.dim).child('Minimal shows provider icon + status dot; hover reveals details; alerts always show.')))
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

    return v_flex().size_full().gap(10).p(12).bg(t.popover ?? t.chrome).text_color(t.foreground)
      .child(h_flex().justify_between().items_center()
        .child(div().text_size(15).font_semibold().text_color(t.foreground).child('Visual Effects'))
        .child(div().id('effects-close').px(8).py(4).rounded(5).bg(t.surface).border_1().border_color(t.border)
          .text_color(t.dim).text_size(12).cursor_pointer().hover(s => s.bg(t.hover))
          .on_click(() => closeOverlay()).child('Close')))
      .child(labelRow)
      .child(row('Ambient Effects', 'Petals, sparkles, lantern', 'popup-ambient-toggle', ambient, (v, cx) => this.toggleAmbient(v, cx)))
      .child(row('Character Interactions', 'Proximity, pickup, swimming and ferry reactions', 'popup-interaction-toggle', interact, (v, cx) => this.toggleInteract(v, cx)))
      .child(row('World Skill Effects', 'Skill bursts and victory effects', 'popup-skill-vfx-toggle', skillVfx, (v, cx) => this.toggleSkillVfx(v, cx)))
      .child(div().text_size(10).text_color(t.dim).child('Decorative only — real agent work always wins. Closes on outside click or Esc.'))
      .child(div().flex_1());
  }
}
