import assert from 'node:assert/strict';
import test from 'node:test';
import { WorldStartup } from '../mods/pixel-mine/world-startup.js';

function fixture() {
  let now = 0;
  let key = 'initial';
  let scope = 'space';
  let ready = true;
  let commits = 0;
  let notifications = 0;
  const jobs = [];
  const sleeps = [];
  const motion = {
    coldDraft() {
      return {
        steps: (function* () { now += 7; yield; })(),
      };
    },
  };
  const cx = {
    spawn(run) {
      const job = { run, cancel() { job.cancelled = true; } };
      jobs.push(job);
      return job;
    },
    sleep(ms) {
      return new Promise(resolve => sleeps.push({ ms, resolve }));
    },
    notify() { notifications++; },
  };
  const startup = new WorldStartup({
    now: () => now,
    observe: () => ({ scope, motion, input: ready ? {} : undefined, key: ready ? key : undefined }),
    publish: () => { commits++; },
  });
  return { cx, startup, jobs, sleeps, commits: () => commits, notifications: () => notifications,
    clock: value => { now = value; }, key: value => { key = value; },
    scope: value => { scope = value; }, ready: value => { ready = value; } };
}

test('World startup deduplicates requests and publishes one complete draft', async () => {
  const h = fixture();
  h.startup.reconcile(h.cx);
  h.startup.reconcile(h.cx);
  assert.equal(h.jobs.length, 2);
  const work = h.jobs[1].run(h.cx);
  assert.equal(h.commits(), 0);
  h.sleeps[0].resolve();
  await work;
  assert.equal(h.commits(), 1);
  assert.equal(h.notifications(), 1);
  assert.equal(h.startup.activation, null);
  assert.equal(h.jobs[0].cancelled, true);
});

test('World startup rejects an obsolete continuation even if cancelled work wakes', async () => {
  const h = fixture();
  h.startup.reconcile(h.cx);
  const oldWork = h.jobs[1].run(h.cx);
  h.scope('new-space');
  h.startup.reconcile(h.cx);
  assert.ok(h.jobs[1].cancelled);
  h.sleeps[0].resolve();
  await oldWork;
  assert.equal(h.commits(), 0);
  assert.equal(h.startup.activation.scope, 'new-space');
});

test('World startup uses one deadline during retries and stops after three attempts', async () => {
  const h = fixture();
  h.startup.reconcile(h.cx);
  for (let i = 1; i <= 3; i++) {
    const work = h.jobs[i].run(h.cx);
    h.key('changed-' + i);
    h.sleeps.shift().resolve();
    await work;
    assert.equal(h.startup.activation.deadline, 4000);
  }
  assert.equal(h.startup.activation.failed, true);
  assert.equal(h.startup.activation.attempts, 3);
  assert.equal(h.jobs.length, 4);
  assert.equal(h.commits(), 0);

  h.startup.retire();
  h.clock(5000);
  h.startup.reconcile(h.cx);
  assert.equal(h.startup.activation.deadline, 9000);
  assert.equal(h.startup.activation.attempts, 1);
});

test('World startup times out while awaiting inputs and cannot publish a late draft', async () => {
  const h = fixture();
  h.ready(false);
  h.startup.reconcile(h.cx);
  const watch = h.jobs[0].run(h.cx);
  assert.equal(h.sleeps[0].ms, 4000);
  h.clock(4000);
  h.sleeps.shift().resolve();
  await watch;
  assert.equal(h.startup.activation.failed, true);
  h.ready(true);
  h.startup.reconcile(h.cx);
  assert.equal(h.jobs.length, 1);
  assert.equal(h.commits(), 0);

  h.startup.retire();
  h.startup.reconcile(h.cx);
  const work = h.jobs[2].run(h.cx);
  h.clock(8001);
  h.sleeps.shift().resolve();
  await work;
  assert.equal(h.startup.activation.failed, true);
  assert.equal(h.commits(), 0);
});

test('World startup fails closed when publication throws', async () => {
  const h = fixture();
  h.startup.publish = () => { throw new Error('failed before swap'); };
  h.startup.reconcile(h.cx);
  const work = h.jobs[1].run(h.cx);
  h.sleeps.shift().resolve();
  await work;
  assert.equal(h.startup.activation.failed, true);
  assert.equal(h.startup.activation.attempts, 1);
  assert.equal(h.commits(), 0);
  assert.equal(h.notifications(), 1);
});

test('World startup retires without committing on Return to Cards', async () => {
  const h = fixture();
  h.startup.reconcile(h.cx);
  const work = h.jobs[1].run(h.cx);
  h.scope(null);
  h.startup.reconcile(h.cx);
  h.sleeps.shift().resolve();
  await work;
  assert.equal(h.startup.activation, null);
  assert.equal(h.commits(), 0);
  assert.ok(h.jobs.every(job => job.cancelled));
});

test('input revalidation cannot carry a draft past its absolute deadline', async () => {
  const h = fixture();
  h.startup.reconcile(h.cx);
  const work = h.jobs[1].run(h.cx);
  const observe = h.startup.observe;
  h.startup.observe = () => {
    h.clock(4001);
    return observe();
  };
  h.sleeps.shift().resolve();
  await work;
  assert.equal(h.startup.activation.failed, true);
  assert.equal(h.commits(), 0);
});
