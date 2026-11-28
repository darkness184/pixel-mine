import test from 'node:test';
import assert from 'node:assert/strict';
import { readWindows, readAgyQuota, readCodexQuota, QuotaCache } from '../mods/pixel-mine/quota.js';

test('matches usage windows by duration and preserves an exhausted limit', () => {
  assert.deepEqual(readWindows({
    primary: { usedPercent: 100, windowDurationMins: 10080 },
    secondary: { usedPercent: 22.5, windowDurationMins: 300 },
  }), { fiveHour: 78, week: 0 });
});

test('unreported and invalid limits stay unavailable', () => {
  assert.deepEqual(readWindows({
    primary: { usedPercent: 20, windowDurationMins: 60 },
    secondary: { usedPercent: null, windowDurationMins: 10080 },
  }), { fiveHour: null, week: null });
});

test('a malformed primary window does not hide a valid secondary window of the same duration', () => {
  assert.deepEqual(readWindows({
    primary: { usedPercent: 101, windowDurationMins: 300 },
    secondary: { usedPercent: 0, windowDurationMins: 300 },
  }), { fiveHour: 100, week: null });
});

test('reads only verified AGY command results and preserves provider windows and zero', () => {
  const command = { name: 'usage', data: { groups: [{ name: 'Gemini Models', buckets: [
    { window: 'weekly', remaining_fraction: 0 },
    { window: 'monthly', remaining_fraction: .42 },
    { window: '5h', remaining_fraction: .8, disabled: true },
    { window: 'daily', remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z' },
    { window: 'invalid', remaining_fraction: 3 },
  ] }] } };
  const data = (overrides = {}) => JSON.stringify({ event: 'result', result: {
    status: 'SUCCESS', num_turns: 0, command, ...overrides,
  } });
  assert.deepEqual(readAgyQuota('noise\n' + data(), 20000), [{ label: 'Gemini Models', windows: [
    { label: 'Week', remaining: 0 }, { label: 'monthly', remaining: 42 },
  ] }]);
  assert.deepEqual(readAgyQuota(data({ num_turns: 1 }), 20000), []);
  assert.deepEqual(readAgyQuota(data({ status: 'ERROR' }), 20000), []);
  assert.deepEqual(readAgyQuota(JSON.stringify(command), 20000), []);
});

test('Codex meter input includes only reported windows and retains 0 percent', () => {
  assert.deepEqual(readCodexQuota({ primary: { usedPercent: 100, windowDurationMins: 10080 } }), [
    { windows: [{ label: 'Week', remaining: 0 }] },
  ]);
  assert.deepEqual(readCodexQuota(null), []);
});

test('provider cache deduplicates requests, retries with backoff and retains valid samples', () => {
  const memory = new Map();
  const make = () => new QuotaCache({ read: key => memory.get(key), write: (key, value) => memory.set(key, value) });
  const quota = make();
  const groups = [{ windows: [{ label: '5h', remaining: 30 }] }];
  const start = 1000;
  assert.equal(quota.begin('codex', start), true);
  assert.equal(quota.begin('codex', start), false);
  assert.equal(quota.begin('agy', start), true);
  quota.finish('codex', groups, start);
  quota.finish('agy', [], start);
  assert.deepEqual(make().get('codex', start), groups);
  assert.equal(quota.begin('codex', start + 119999), false);
  assert.equal(quota.begin('codex', start + 120000), true);
  quota.finish('codex', [], start + 120001);
  assert.deepEqual(quota.get('codex', start + 120002), groups);
  assert.equal(quota.begin('codex', start + 135000), false);
  assert.equal(quota.begin('codex', start + 135001), true);
  quota.finish('codex', [], start + 135001);
  assert.equal(quota.begin('codex', start + 150001), false);
  assert.equal(quota.begin('codex', start + 165001), true);
  assert.deepEqual(quota.get('codex', start + 600000), []);
  assert.deepEqual(quota.get('agy', start), []);
});

test('expired quota windows disappear independently from still-valid windows', () => {
  const quota = new QuotaCache();
  quota.begin('codex', 10);
  quota.finish('codex', [{ windows: [{ label: '5h', remaining: 0, expiresAt: 40 },
    { label: 'Week', remaining: 70, expiresAt: 70 }] }], 10);
  assert.deepEqual(quota.get('codex', 41), [{ windows: [{ label: 'Week', remaining: 70, expiresAt: 70 }] }]);
  assert.deepEqual(quota.get('codex', 71), []);
});

test('AGY command compatibility gate accepts the verified CLI version and rejects unknown builds', async () => {
  const { supportsAgyQuota } = await import('../mods/pixel-mine/quota.js');
  for (const v of ['1.5.17\n', '1.5.20', '1.6.0']) assert.equal(supportsAgyQuota(v), true);
  for (const v of [undefined, 1, '1.5.1', '1.5.16', '1.5.17-preview']) assert.equal(supportsAgyQuota(v), false);
});

test('reads the selected model only from the provider status line', async () => {
  const { readSelectedModel } = await import('../mods/pixel-mine/quota.js');
  assert.equal(readSelectedModel('agy', '? for shortcuts     auto · Gemini 4 Neon · high'), 'Gemini 4 Neon');
  assert.equal(readSelectedModel('codex', '  GPT-6.2-Sol medium · E:\\workspace\\mine · Task'), 'GPT-6.2-Sol');
  assert.equal(readSelectedModel('codex', 'GPT-6.2-Sol is the model I recommend.\nType help for shortcuts'), null);
  assert.equal(readSelectedModel('agy', 'Gemini Models\n? for shortcuts'), null);
  assert.equal(readSelectedModel('agy', '? for shortcuts     auto · Gemini 4 Neon · high\n' + '\n'.repeat(10) + 'Prompt'), null);
});
