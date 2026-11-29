export const CHARACTER_NAME_KEY = 'pixel-mine.character-names.v1';
export const MAX_CHARACTER_NAME_LENGTH = 32;

const segmenter = typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

function visibleLength(value) {
  if (segmenter) return Array.from(segmenter.segment(value)).length;
  // The embedded JS host may lack Intl. Keep combining marks, emoji modifiers,
  // joined emoji, and regional-indicator pairs attached to their base glyphs.
  return (value.match(/(?:\p{Regional_Indicator}{2}|[^\p{M}\u200d])(?:\p{M}|\p{Emoji_Modifier}|[\u{e0020}-\u{e007f}])*(?:\u200d[^\p{M}\u200d](?:\p{M}|\p{Emoji_Modifier}|[\u{e0020}-\u{e007f}])*)*|[^]/gu) ?? []).length;
}

export function validateCharacterName(raw) {
  if (typeof raw !== 'string') return { error: 'Enter a display name.' };
  // Keep joiners used in emoji and writing systems. Reject line separators,
  // unpaired surrogates, and formatting controls that can disguise a name.
  if (/[\p{Cc}\p{Cs}\u061c\u200e\u200f\u2028-\u202e\u2066-\u2069]/u.test(raw)) {
    return { error: 'Use a single line without control characters.' };
  }
  const value = raw.trim();
  if (!value || /^[\p{M}\p{Cf}]+$/u.test(value)) return { error: 'Enter a display name.' };
  if (value.length > MAX_CHARACTER_NAME_LENGTH && visibleLength(value) > MAX_CHARACTER_NAME_LENGTH) return { error: 'Use at most 32 characters.' };
  return { value };
}

export function characterNameKey(worker) {
  const { space, address } = worker ?? {};
  return typeof space === 'string' && space && typeof address === 'string' && address
    ? CHARACTER_NAME_KEY + '.' + JSON.stringify([space, address]) : null;
}

export function resolveCharacterName(worker, character, read) {
  const key = characterNameKey(worker);
  try {
    if (key) return validateCharacterName(read(key)).value ?? character.name;
  } catch {}
  return character.name;
}

export function submitCharacterName(action, raw, worker, write) {
  if (action === 'cancel') return {};
  const key = characterNameKey(worker);
  if (!key) return { error: 'This worker is no longer available.' };
  const result = action === 'reset' ? { value: null } : validateCharacterName(raw);
  if (result.error) return result;
  try {
    write(key, result.value);
    return result;
  } catch {
    return { error: 'Herdr could not save the display name.' };
  }
}

export function workerNameTooltip(worker, displayName, status) {
  return [displayName, worker.name, worker.address, status].filter(Boolean).join(' · ');
}
