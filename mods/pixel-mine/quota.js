export function readWindows(rateLimits) {
  const windows = codexWindows(rateLimits);
  return {
    fiveHour: windows.find(window => window.label === '5h')?.remaining ?? null,
    week: windows.find(window => window.label === 'Week')?.remaining ?? null,
  };
}

const quotaLabels = { '5h': '5h', weekly: 'Week' };
const freshMs = 600000;
const refreshMs = 120000;
const retryMs = 15000;
const storagePrefix = 'pixel-mine.quota.local-cli.v1.';

function validGroups(groups, now) {
  if (!Array.isArray(groups)) return [];
  const output = [];
  for (const group of groups) {
    if (!Array.isArray(group?.windows)) continue;
    if (group.label != null && !validLabel(group.label)) continue;
    const windows = [];
    for (const window of group.windows) {
      if (!validLabel(window?.label) || !Number.isFinite(window.remaining) ||
          window.remaining < 0 || window.remaining > 100) continue;
      const { label, remaining, expiresAt } = window;
      if (expiresAt != null && (!Number.isFinite(expiresAt) || expiresAt <= now)) continue;
      windows.push(expiresAt == null ? { label, remaining } : { label, remaining, expiresAt });
    }
    if (windows.length) output.push(group.label ? { label: group.label, windows } : { windows });
  }
  return output;
}

function validLabel(value) {
  return typeof value === 'string' && value.trim() && value.length <= 64 && !/[\x00-\x1f\x7f]/.test(value);
}

function codexWindows(rateLimits, now) {
  const windows = [];
  for (const [duration, label] of [[300, '5h'], [10080, 'Week']]) {
    for (const raw of [rateLimits?.primary, rateLimits?.secondary]) {
      if (raw?.windowDurationMins !== duration || !Number.isFinite(raw.usedPercent) ||
          raw.usedPercent < 0 || raw.usedPercent > 100) continue;
      if (now !== undefined && raw.resetsAt != null &&
          (!Number.isFinite(raw.resetsAt) || raw.resetsAt * 1000 <= now)) continue;
      const window = { label, remaining: Math.round(100 - raw.usedPercent) };
      if (now !== undefined && raw.resetsAt != null) window.expiresAt = raw.resetsAt * 1000;
      windows.push(window);
      break;
    }
  }
  return windows;
}

export function readCodexQuota(rateLimits, now = Date.now()) {
  const windows = codexWindows(rateLimits, now);
  return windows.length ? [{ windows }] : [];
}

export function supportsAgyQuota(version) {
  // Only send /usage when the installed CLI supports zero-turn command output.
  const match = typeof version === 'string' && /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) return false;
  const [, major, minor, patch] = match.map(Number);
  return major > 1 || major === 1 && (minor > 5 || minor === 5 && patch >= 17);
}

export function readAgyQuota(stdout, now = Date.now()) {
  for (const line of stdout.split(/\r?\n/)) {
    let event;
    try { event = JSON.parse(line); } catch { continue; }
    const result = event?.result;
    if (event?.event !== 'result' || result?.status !== 'SUCCESS' || result.num_turns !== 0 ||
        result.command?.name !== 'usage' || !Array.isArray(result.command.data?.groups)) continue;
    return validGroups(result.command.data.groups.map(group => ({
      label: group?.name,
      windows: (Array.isArray(group?.buckets) ? group.buckets : [])
        .filter(bucket => bucket && !bucket.disabled && Number.isFinite(bucket.remaining_fraction) &&
          bucket.remaining_fraction >= 0 && bucket.remaining_fraction <= 1)
        .map(bucket => ({
          label: Object.hasOwn(quotaLabels, bucket.window) ? quotaLabels[bucket.window] : bucket.window,
          remaining: Math.round(bucket.remaining_fraction * 100),
          expiresAt: bucket.reset_time == null ? undefined : Date.parse(bucket.reset_time),
        })),
    })), now);
  }
  return [];
}

// Each slot represents the signed-in default local CLI profile for one
// provider. Herdr's agent metadata has no account field.
export class QuotaCache {
  constructor({ read, write } = {}) {
    this.read = read;
    this.write = write;
    this.slots = new Map();
  }

  slot(provider, now) {
    if (!this.slots.has(provider)) {
      let sample;
      try { sample = JSON.parse(this.read?.(storagePrefix + provider)); } catch {}
      const groups = this.fresh(sample, now) ? validGroups(sample.groups, now) : [];
      this.slots.set(provider, {
        sample: groups.length ? { groups, fetchedAt: sample.fetchedAt } : null,
        next: 0, pending: false, failures: 0,
      });
    }
    return this.slots.get(provider);
  }

  fresh(sample, now) {
    return Number.isFinite(sample?.fetchedAt) && now >= sample.fetchedAt && now - sample.fetchedAt < freshMs;
  }

  get(provider, now) {
    const { sample } = this.slot(provider, now);
    return this.fresh(sample, now) ? validGroups(sample.groups, now) : [];
  }

  begin(provider, now) {
    const slot = this.slot(provider, now);
    if (slot.pending || now < slot.next) return false;
    slot.pending = true;
    return true;
  }

  finish(provider, groups, now) {
    const slot = this.slot(provider, now);
    slot.pending = false;
    const valid = validGroups(groups, now);
    if (!valid.length) {
      slot.next = now + Math.min(refreshMs, retryMs * 2 ** slot.failures);
      slot.failures = Math.min(3, slot.failures + 1);
      return;
    }
    slot.failures = 0;
    slot.next = now + refreshMs;
    slot.sample = { groups: valid, fetchedAt: now };
    try { this.write?.(storagePrefix + provider, JSON.stringify(slot.sample)); } catch {}
  }
}

export function readSelectedModel(provider, screen) {
  if (typeof screen !== 'string') return null;
  const footer = screen.trimEnd().split(/\r?\n/).slice(-5);
  for (const line of footer.reverse()) {
    if (provider === 'agy') {
      const match = /^\s*\? for shortcuts\s+.+?\s+·\s+([\w][\w .()+/-]{1,63}?)\s+·\s+(?:minimal|low|medium|high|extra|max|auto)\s*$/i.exec(line);
      if (match) return match[1].trim();
    } else if (provider === 'codex') {
      const match = /^\s{2,}((?:gpt-[\w.-]+|o[1-9][\w.-]*))(?:\s+(?:minimal|low|medium|high|xhigh|max))?\s+·\s+(?:[A-Z]:[\\/]|~(?:[\\/]|\s|$)|\/|\d+%\s+context\b)/i.exec(line);
      if (match) return match[1];
    }
  }
  return null;
}
