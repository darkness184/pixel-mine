"""Task 24B.2.3 disposable Task-scope planning preflight diagnostic."""
import argparse
import hashlib
import json
from pathlib import Path
from unittest.mock import patch

import optimized_world as runner
from metrics import reserve_output, summary

APPROVED_SHA = '633760F42B247B40050FCDC5D16928DF4F16D37B476C5F6C6E8F29BA4E1150FA'
PROBE = """
Mine.prototype.prepareWorldPreflightProbe = function () {
  const results = globalThis.__worldPreflight ??= [];
  const record = { started: performance.now(), complete: false };
  results.push(record);
  const knownSpaces = spaces();
  const space = knownSpaces.find(s => s.active);
  const agentsNow = agents();
  const crew = liveCrew(agentsNow, space, panes());
  this.advanceAnimation();
  const { outcomes } = this.syncAnimations(agentsNow, crew);
  const workers = crew.map(worker => {
    const key = animationKey(worker);
    const character = pickChibi(worker.space, worker.address);
    return { key, status: outcomes.get(worker.address) === 'error' ? 'error' : worker.status,
      animation: this.animation.stateFor(key), walk: this.walkAssets?.get(character.id) };
  });
  this.worldMotion2D.sync({ space: space?.id, workers, visible: this.windowIsActive(),
    reducedMotion: this.animation.reducedMotion, workplaces: true,
    pomodoroActive: this.clock.state === 'running', now: Date.now() });
  record.actors = this.worldMotion2D.actors.size;
  record.ms = performance.now() - record.started;
  record.complete = true;
};
"""

class PreflightRun(runner.OptimizedRun):
    def launch_runtime(self):
        path = self.s.home / 'mods/pixel-mine/main.js'
        path.write_text(path.read_text(encoding='utf-8') + PROBE, encoding='utf-8')
        setup = runner.SETUP.replace(
            "if(a.view){h.viewMode=a.view;",
            "if(a.view){if(a.view==='world'&&h.viewMode!=='world')h.prepareWorldPreflightProbe();h.viewMode=a.view;",
        ).replace(
            'effects:h.effectPreferences()',
            'preflight:globalThis.__worldPreflight??[],effects:h.effectPreferences()',
        )
        assert 'h.prepareWorldPreflightProbe()' in setup
        with patch.object(runner, 'SETUP', setup):
            super().launch_runtime()

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--archive', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--variant', choices=('both', 'baseline', 'preflight'), default='both')
    args = parser.parse_args()
    assert hashlib.sha256(args.archive.read_bytes()).hexdigest().upper() == APPROVED_SHA
    reserve_output(args.output)
    package = runner.verified_extract(args.archive, args.output / 'extracted')
    rows = []
    variants = ('baseline', 'preflight') if args.variant == 'both' else (args.variant,)
    for variant in variants:
        cls = runner.OptimizedRun if variant == 'baseline' else PreflightRun
        for trial in range(1, 4):
            # Profile the third trial separately. Earlier trials have no timing wrappers.
            with patch.object(runner, 'OptimizedRun', cls):
                row = runner.run_case(args.output / f'{variant}-{trial}', package, 32,
                                      'transition', trial + (3 if variant == 'preflight' else 0),
                                      profile='deep' if trial == 3 else False,
                                      seconds=4, warmup=5)
            rows.append({'variant': variant, **row})
            (args.output / 'results.json').write_text(json.dumps(rows, indent=2) + '\n', encoding='utf-8')

if __name__ == '__main__':
    main()
