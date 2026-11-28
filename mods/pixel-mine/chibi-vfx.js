// Lightweight VFX pools for Herdr GPUI: all presentation-only, capped counts.
// Uses div() pixel compositions (no external motion). Pink aura is a CSS-like div overlay.
import { div } from 'gpui-kit';

// Simple aura ring reused as overlay on skill state
export function pinkAura(size = 60) {
  return div().absolute().left(0).top(0).w(size).h(size).flex_none().rounded_full()
    .border_1().border_color('#ff8ab8').opacity(0.85);
}
export function heartPop() {
  return div().absolute().left(6).top(2).text_size(10).child('♡');
}
export function greetingHeart(color = '#ff8ab8') {
  return div().absolute().right(2).top(0).text_size(11).text_color(color).child('♡');
}
export function conversationBubble(text = '…') {
  return div().absolute().right(2).top(0).px(3).py(1).rounded(3)
    .bg('#241C35').border_1().border_color('#4A3B60').text_size(9).text_color('#F5F0FF').child(text);
}
export function celebrationAura(color = '#F29AC7', size = 60, inset = 0) {
  const diameter = Math.max(0, size - inset * 2);
  return div().absolute().left(inset).top(0).w(diameter).h(diameter).flex_none().rounded_full()
    .border_1().border_color(color).opacity(0.78);
}

export function skillPixels(effect, back) {
  return div().absolute().inset_0().children(effect.pieces.filter(pixel => pixel.back === back)
    .map(({ x, y, w, h, color, opacity }) =>
      div().absolute().left(x).top(y).w(w).h(h).bg(color).opacity(opacity)));
}
