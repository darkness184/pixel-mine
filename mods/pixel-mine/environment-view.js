import { div } from 'gpui-kit';
import { WORLD_SHELF_HEIGHT, shelfArtworkHeight } from './environment.js';

export function environmentReaction(visit) {
  const color = visit.type === 'lantern' ? '#FFD391' : '#F29AC7';
  return div().absolute().top(7)
    .left(visit.facing === 'left' ? 8 : 65)
    .child(div().absolute().left(3).w(2).h(8).bg(color))
    .child(div().absolute().top(3).w(8).h(2).bg(color))
    .child(div().absolute().left(3).top(3).size(2).bg('#FFF3DE'));
}

function rectangle([x, y, w, h], height, maxHeight = Infinity) {
  const top = y * height / 100;
  return div().absolute().left(x + '%').top(top).w(w + '%')
    .h(Math.max(0, Math.min(h * height / 100, maxHeight - top)));
}

function lantern(object, lit, height) {
  const glass = rectangle(object.window, height);
  const glassHeight = object.window[3] * height / 100;
  if (!lit) return glass.bg('#34263E')
    .child(rectangle([10, 8, 80, 84], glassHeight).bg('#241C35'))
    .child(rectangle([22, 16, 9, 66], glassHeight).bg('#4B354B'));
  return glass.bg('#FFBE73').opacity(0.35)
    .child(rectangle([24, 12, 52, 76], glassHeight).bg('#FFE0A3'));
}

function blossom(petals) {
  return div().absolute().inset_0().overflow_hidden().children(petals.map(petal =>
    div().absolute().left(petal.x + '%').top(petal.y + '%').opacity(petal.opacity)
      .child(div().w(petal.size).h(petal.size - 1).bg(petal.color))
      .child(div().absolute().left(1).top(petal.size - 1).w(2).h(1).bg(petal.color))));
}

export function environmentObject(object, { lit, petals, focus, activate, width }, t) {
  const isLantern = object.type === 'lantern';
  const hint = isLantern ? `Lantern is ${lit ? 'on' : 'off'} · turn ${lit ? 'off' : 'on'}`
    : object.label + ' · release blossoms';
  const height = shelfArtworkHeight(width);
  const target = rectangle(object.bounds, height, WORLD_SHELF_HEIGHT - 2)
    .id('world-object-' + object.id).rounded(3)
    .children(isLantern ? [lantern(object, lit, object.bounds[3] * height / 100)] : petals.length ? [blossom(petals)] : []);
  if (!focus) return target;
  // GPUI delivers Enter and Space on the tab stop through this same click handler.
  return target.track_focus(focus).tab_stop(true).cursor_pointer().tooltip(hint).accessibility_label(hint)
    .border_1().border_color('#00000000')
    .hover(s => s.border_color(isLantern ? '#FFBE73' : '#F29AC7'))
    .focus(s => s.border_color(t.accent))
    .on_click((_event, cx) => { focus.focus(); activate(object.id, cx); });
}
