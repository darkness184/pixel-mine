export const WORLD_VIEW_KEY = 'pixel-mine.view.v1';

export function resolveWorldView({ readShared, readLocal } = {}) {
  for (const read of [readShared, readLocal]) {
    try {
      const value = read?.(WORLD_VIEW_KEY);
      if (value === 'cards' || value === 'world') return value;
    } catch {}
  }
  return 'cards';
}

export function worldMode(saved) {
  return saved === 'world' ? 'world' : 'cards';
}

export function worldSlots(ids, previous = new Map()) {
  const live = new Set(ids);
  const slots = new Map([...previous].filter(([id]) => live.has(id)));
  const occupied = new Set(slots.values());
  let free = 0;
  for (const id of [...live].sort()) {
    if (slots.has(id)) continue;
    while (occupied.has(free)) free++;
    slots.set(id, free);
    occupied.add(free);
  }
  return slots;
}

export function worldRows(slots, width) {
  const columns = worldColumns(width);
  const rows = [];
  for (const [id, slot] of slots) {
    const row = Math.floor(slot / columns);
    while (rows.length <= row) rows.push(Array(columns).fill(null));
    rows[row][slot % columns] = id;
  }
  return rows;
}

export function worldColumns(width) {
  return width >= 320 ? 3 : width >= 200 ? 2 : 1;
}
