const loadingMs = 4000;
const maxAttempts = 3;
const sliceMs = 6;

export class WorldStartup {
  constructor({ observe, publish, now = () => performance.now() }) {
    this.observe = observe;
    this.publish = publish;
    this.now = now;
  }

  retire() {
    const old = this.activation;
    this.activation = null;
    old?.work?.cancel();
    old?.watchdog?.cancel();
  }

  fail(activation, cx) {
    activation.failed = true;
    activation.work?.cancel();
    activation.watchdog?.cancel();
    cx.notify();
  }

  reconcile(cx, snapshot = this.observe()) {
    const { scope, input, key, motion } = snapshot;
    if (!scope) return this.retire();
    if (this.activation?.scope !== scope) {
      this.retire();
      const activation = { scope, deadline: this.now() + loadingMs, attempts: 0 };
      this.activation = activation;
      activation.watchdog = cx.spawn(async task => {
        await task.sleep(Math.max(0, activation.deadline - this.now()));
        if (this.activation === activation && !activation.failed) this.fail(activation, task);
      });
    }

    const activation = this.activation;
    if (activation.failed) return;
    if (this.now() >= activation.deadline) return this.fail(activation, cx);
    if (!input || activation.attempt?.key === key && activation.attempt.motion === motion) return;
    if (activation.attempts >= maxAttempts) return this.fail(activation, cx);

    const attempt = { key, motion };
    activation.attempt = attempt;
    activation.attempts++;
    activation.work?.cancel();
    activation.work = cx.spawn(async task => {
      const current = () => this.activation === activation && activation.attempt === attempt && !activation.failed;
      const valid = () => {
        if (!current()) return false;
        if (this.now() >= activation.deadline) {
          this.fail(activation, task);
          return false;
        }
        const latest = this.observe();
        if (this.now() >= activation.deadline) {
          this.fail(activation, task);
          return false;
        }
        if (latest.scope !== scope || latest.motion !== motion || latest.key !== key) {
          // Only the current attempt may hand ownership to a replacement.
          activation.attempt = null;
          activation.work = null;
          this.reconcile(task, latest);
          return false;
        }
        return true;
      };
      try {
        if (!valid()) return;
        const draft = motion.coldDraft(input);
        for (;;) {
          const start = this.now();
          let done;
          do { done = draft.steps.next().done; } while (!done && this.now() - start < sliceMs);
          if (done) break;
          await task.sleep(1);
          if (!valid()) return;
        }
        if (!valid()) return;
        this.publish(draft, scope);
        activation.work = null;
        this.retire();
        task.notify();
      } catch {
        if (current()) this.fail(activation, task);
      }
    });
  }
}
