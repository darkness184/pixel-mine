import { div, image } from 'gpui-kit';
import * as base from 'gpui-base';
import { CARD_EMBLEMS, CARD_GAP, cardMetrics, cardRows, cardTheme, cardThemeIds } from './card-theme.js';
import { workerNameTooltip } from './character-names.js';

const { v_flex, h_flex } = base;

const labels = {
  idle: 'Idle', working: 'Working', blocked: 'Blocked',
  done: 'Completed', error: 'Error', unknown: 'Unknown',
};

export function isLightTheme(t) {
  if (!t || typeof t !== 'object') return false;
  if (typeof t.light === 'boolean') return t.light;
  const raw = String(t.chrome ?? t.background ?? t.surface ?? '').trim();
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(raw);
  if (!match) return false;
  let hex = match[1];
  if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return (0.299 * r + 0.587 * g + 0.114 * b) >= 140;
}

export function statusColor(kind, t) {
  return t[kind] ?? (kind === 'error' ? t.ansi1 ?? t.foreground : t.dim);
}

export function cardStatus(status, t) {
  const kind = Object.hasOwn(labels, status) ? status : 'unknown';
  return { kind, label: labels[kind], color: statusColor(kind, t) };
}

export function quotaPresentation(value) {
  return Number.isFinite(value) && value >= 0 && value <= 100
    ? { text: value + '%', fill: value } : null;
}

const windowOrder = { '5h': 0, Week: 1 };

function quotaMeters(groups, headingSlots, t, { fg = t.foreground, muted = t.muted ?? t.dim, track = t.border } = {}) {
  function meter(window, groupName, color) {
    const { text, fill } = quotaPresentation(window.remaining);
    const tip = [groupName, window.label, text + ' remaining'].filter(Boolean).join(' · ');
    return v_flex().flex_1().min_w(0).gap(3).tooltip(tip).accessibility_label(tip)
      .child(h_flex().justify_between().gap(2).text_size(10)
        .child(textLine(window.label).text_color(muted))
        .child(div().flex_none().text_color(fg).child(text)))
      .child(div().w_full().h(3).rounded(1).overflow_hidden().bg(track)
        .when(fill > 0, el => el.child(div().w(fill + '%').h_full().rounded(1).bg(color))));
  }
  return v_flex().w_full().gap(4).flex_none().children(groups.map((group, index) => {
    const windows = [...group.windows].sort((a, b) =>
      (windowOrder[a.label] ?? 2) - (windowOrder[b.label] ?? 2));
    return v_flex().gap(2)
      .when((groups.length > 1 && !!group.label) || !!headingSlots?.[index], el => el.child(
        div().h(14).flex_none().when(groups.length > 1 && !!group.label, heading =>
          heading.child(textLine(group.label).text_size(10).text_color(muted)))))
      .children(cardRows(windows, 2).map(row =>
        h_flex().gap(9).children(row.map(window =>
          meter(window, group.label, window.label === 'Week' ? t.done ?? t.accent : t.accent)))));
  }));
}

function textLine(value) {
  return div().min_w(0).overflow_hidden().whitespace_nowrap().text_ellipsis_middle().child(value);
}

function stop(_event, cx) { cx.stop_propagation(); }

function activateWithKeyboard(event, cx, action) {
  if (event.keystroke !== 'enter' && event.keystroke !== 'space') return;
  cx.stop_propagation();
  action(cx);
}

function childControl(el, id, label, t, focus, onMouseDown, onClick, onActivate) {
  return el.id(id).role('button').tooltip(label).accessibility_label(label)
    .cursor_pointer().hover(s => s.bg(t.hover))
    .when(!!focus, el => el.track_focus(focus).tab_stop(true).focus(s => s.border_color(t.accent)))
    .on_mouse_down('left', (event, cx) => { stop(event, cx); onMouseDown(); })
    .on_click((event, cx) => { stop(event, cx); onClick(); })
    .on_key_down((event, cx) => activateWithKeyboard(event, cx, onActivate));
}

function frameCaps(asset, width) {
  const imageWidth = Math.max(0, width - 2);
  // The native image loader preserves aspect ratio. Clip the two edge strips
  // separately so the bevel stays on the edge as the card changes proportions.
  const imageHeight = Math.round(imageWidth * 194 / 160);
  return ['top', 'bottom'].map(edge =>
    div().absolute().left(0).right(0)[edge](0).h(12).overflow_hidden()
      .child(image(asset).absolute().left(0)[edge](0).w(imageWidth).h(imageHeight)));
}

function portraitStage(palette, portrait, hero, cellWidth) {
  const w = Math.max(0, Math.min(cellWidth - 14, hero ? 214 : 230));
  const h = cardMetrics({ hero }).stageHeight;
  const art = div().relative().w(w).h(h).flex_none()
    .when(!!palette.art, el => el.child(image(palette.art).absolute().left(0).top(0).w(w).h(h)));
  return art.child(div().absolute().inset_0().flex().items_end().justify_center().pb(2).child(portrait));
}

function cardEmblem(palette) {
  const emblem = palette.emblemIndex < 0 || palette.emblemIndex >= cardThemeIds.length ? palette.emblem
    : div().relative().size(13).overflow_hidden().child(image(CARD_EMBLEMS).absolute().top(0)
        .left(-13 * palette.emblemIndex).w(13 * cardThemeIds.length).h(13));
  return div().id('card-element-emblem').absolute().top(6).left(6)
      .child(div().size(19).flex().items_center().justify_center().rounded(5)
        .border_1().border_color(palette.primary).bg(palette.surface)
        .text_size(14).text_color(palette.secondary).child(emblem));
}

export function premiumCardGrid(workers, layout, quotaFor, renderCard, modelFor = () => null) {
  return v_flex().id('miner-grid').flex_1().min_h(0).gap(CARD_GAP).overflow_y_scrollbar()
    .children(cardRows(workers, layout.columns).map(row => {
      const limits = row.map(quotaFor);
      const models = row.map(modelFor);
      const showModelSlot = models.some(Boolean);
      const headingSlots = [];
      for (const groups of limits) {
        if (!(groups?.length > 1)) continue;
        groups.forEach((group, index) => { if (group.label) headingSlots[index] = true; });
      }
      return h_flex().flex_none().items_stretch().gap(CARD_GAP).children(row.map((worker, index) =>
        renderCard(worker, { limits: limits[index], headingSlots, model: models[index], showModelSlot })));
    }));
}

export function premiumCard({ worker, character, name, status, portrait, width, hero, active, limits, headingSlots, model, showModelSlot,
  t, controls }) {
  const palette = cardTheme(character.id);
  const light = isLightTheme(t);
  // Character RPG cards always use dark elemental artwork surfaces; keep card text legible on light host themes.
  const cardFg = light ? '#F5F0FF' : t.foreground;
  const cardMuted = light ? '#C8BFE0' : (t.muted ?? t.dim);
  const cardTrack = light ? '#46385C' : t.border;
  const tip = workerNameTooltip(worker, name, status.label);
  const edit = childControl(
    div().size(20).flex_none().flex().items_center().justify_center().rounded(4)
      .border_1().border_color(palette.line).text_size(13).text_color(palette.secondary),
    'edit-character-' + worker.address, 'Edit display name · ' + name, t, controls.editFocus,
    () => controls.press('edit'), () => controls.click('edit'), () => controls.activate('edit')).child('✎');
  const selector = childControl(
    h_flex().h(22).w_full().min_w(0).flex_none().mt_auto().justify_between().items_center().gap(4).px(5)
      .rounded(4).bg(t.chrome).border_1().border_color(palette.line).text_size(10).text_color(t.foreground),
    'pick-character-' + worker.address, 'Choose character · ' + character.name, t, controls.pickFocus,
    () => controls.press('pick'), () => controls.click('pick'), () => controls.activate('pick'))
    .child(textLine(character.name))
    .child(div().flex_none().text_color(light ? t.muted ?? t.foreground : palette.secondary).child('▾'));

  return v_flex().id('cell-' + worker.address).relative().w(width).flex_none().min_w(0)
    .p(5).gap(3).items_center().rounded(8).bg(palette.surface)
    .border_1().border_color(active ? palette.secondary : palette.line)
    .hover(s => s.border_color(palette.secondary))
    .when(!!palette.frame, el => el.children(frameCaps(palette.frame, width)))
    .cursor_pointer().tooltip(tip).accessibility_label(tip)
    .on_mouse_down('left', controls.pressCard).on_click(controls.clickCard)
    .child(portraitStage(palette, portrait, hero, width))
    .child(h_flex().w_full().min_w(0).items_center().justify_center().gap(4).px(1)
      .child(textLine(name).font_semibold().text_size(13).text_color(cardFg).tooltip(tip))
      .child(edit))
    .child(h_flex().flex_none().items_center().gap(4).px(6).h(16).rounded(6).bg(t.chrome)
      .text_size(10).font_semibold().text_color(status.color)
      .tooltip(status.kind === 'unknown' ? 'Status unknown' : status.label)
      .child(div().size(5).flex_none().rounded_full().bg(status.color))
      .child(status.label))
    .when(!!model || (!!limits?.length && showModelSlot), el => el.child(
      div().w_full().h(14).flex_none().when(!!model, row =>
        row.child(textLine(model).tooltip(model).text_size(10).text_color(cardMuted)))))
    .when(!!limits?.length, el => el.child(quotaMeters(limits, headingSlots, t, { fg: cardFg, muted: cardMuted, track: cardTrack })))
    .child(selector)
    .child(cardEmblem(palette));
}

export function createNameInput(value) {
  return base.InputState.new({ value, placeholder: 'Display name' });
}

export function characterNameEditor({ input, error, worker, character, t, save, cancel, reset, focus }) {
  const button = (id, label, action, primary = false) =>
    div().id('name-' + id).h(28).px(9).flex().items_center().rounded(5)
      .border_1().border_color(primary ? t.accent : t.border)
      .bg(primary ? t.selected : t.surface).text_size(11).role('button').accessibility_label(label)
      .cursor_pointer().hover(s => s.bg(t.hover)).track_focus(focus[id]).tab_stop(true)
      .focus(s => s.border_color(t.accent)).on_click((_event, cx) => action(cx))
      .on_key_down((event, cx) => activateWithKeyboard(event, cx, action)).child(label);

  return v_flex().size_full().p(12).gap(7).bg(t.chrome).text_color(t.foreground)
    .child(div().text_size(14).font_semibold().child('Edit display name'))
    .child(textLine(character.name + ' · ' + worker.name).text_size(11)
      .text_color(t.muted ?? t.foreground).tooltip(character.name + ' · ' + worker.name))
    .child(base.Input.new(input).w_full().h(30).flex_none().px(8).rounded(5)
      .border_1().border_color(t.border).bg(t.surface).text_size(13).text_color(t.foreground)
      .accessibility_label('Character display name'))
    .child(div().text_size(11).text_color(error ? statusColor('error', t) : t.muted ?? t.dim)
      .child(error ?? 'Up to 32 characters'))
    .child(h_flex().justify_between().gap(4)
      .child(button('reset', 'Reset to default', reset))
      .child(h_flex().gap(4).child(button('cancel', 'Cancel', cancel)).child(button('save', 'Save', save, true))));
}
