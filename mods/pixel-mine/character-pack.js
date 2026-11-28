// Shared 4x6 portrait sprite atlas contract for all Pixel Mine characters.
export const PACK_SHEET = { columns: 4, rows: 6, frameSize: 128 };
const columns = [0, 1, 2, 3];
export const PACK_ANIMATIONS = {
  idle: { row: 0, columns, duration: 350, loop: true },
  work_loop: { row: 1, columns, duration: 250, loop: true },
  skill_burst: { row: 2, columns, duration: 170, loop: false },
  happy: { row: 3, columns, duration: 200, loop: false },
  blocked: { row: 4, columns, duration: 300, loop: true },
  error: { row: 5, columns, duration: 380, loop: false },
};

export const PACK_FRAME_MS = Object.fromEntries(
  Object.entries({ idle: 'idle', work: 'work_loop', skill: 'skill_burst',
    happy: 'happy', blocked: 'blocked', error: 'error' })
    .map(([state, animation]) => [state, PACK_ANIMATIONS[animation].duration]),
);
