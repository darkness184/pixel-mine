import { div, image } from 'gpui-kit';
import { PACK_ANIMATIONS, PACK_SHEET } from './character-pack.js';
import { ROSTER } from './chibi-roster.js';

export const ANIMS = Object.keys(PACK_ANIMATIONS);
const STATE_ALIASES = {
  working: 'work_loop', work: 'work_loop', done: 'happy', skill: 'skill_burst',
  mining: 'work_loop', walk: 'idle', thinking: 'idle', sleep: 'idle',
};

export function animFor(state) {
  const requested = Object.hasOwn(STATE_ALIASES, state) ? STATE_ALIASES[state] : state;
  return Object.hasOwn(PACK_ANIMATIONS, requested) ? requested : 'idle';
}

export function spriteFrame(character, state, frame) {
  const id = ROSTER.some(entry => entry.id === character) ? character : ROSTER[0].id;
  const animation = animFor(state);
  const { row, columns } = PACK_ANIMATIONS[animation];
  const count = columns.length;
  const index = columns[Number.isInteger(frame) ? ((frame % count) + count) % count : 0];
  return { id, index, animation, row, sheet: 'atlas.png', ...PACK_SHEET };
}

export function chibiSprite(character, state, frame, size = 60) {
  return atlasSprite(spriteFrame(character, state, frame), size);
}

export function atlasSprite({ id, index, sheet, row, rows, columns }, size) {
  // One cached image holds all frames for this character. Clip it to the selected frame.
  return div().relative().size(size).flex_none().overflow_hidden()
    .child(image('mods/pixel-mine/sprites/chibi/' + id + '/' + sheet).absolute()
      .left(-index * size).top(-row * size)
      .w(size * columns).h(size * rows));
}
