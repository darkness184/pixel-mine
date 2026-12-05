# Phase 24A measurement harness

Benchmark-only tooling. No optimization or changes to the installed personal runtime.
Use Windows and the existing Python/Pillow/native Herdr E2E prerequisites; no new
dependency is introduced. Read [the report](../../../docs/phase-24/BASELINE-24A.md)
before interpreting results.

From repository root, first verify/extract the **official RC.5 archive** into
`scratch/phase24/rc5-extracted`. SHA-256 must be
`83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`.
Do not substitute a personal profile. Run native cases sequentially, without
concurrent microbenchmarks or validation jobs:

```powershell
python -m unittest discover -s tests/benchmarks/phase24 -p test_metrics.py -v
python tests/benchmarks/phase24/native_baseline.py --output scratch/phase24/native-control --counts 1,8,16,32
python tests/benchmarks/phase24/native_baseline.py --output scratch/phase24/native-multi --topology multi --counts 1,8,16,32 --seconds 6 --warmup 4
python tests/benchmarks/phase24/native_baseline.py --output scratch/phase24/native-profile --counts 8,32 --profile --seconds 6 --repeats 2
python tests/benchmarks/phase24/native_baseline.py --output scratch/phase24/native-burst --topology multi --counts 8,32 --profile --burst-only
python tests/benchmarks/phase24/native_baseline.py --output scratch/phase24/native-diagnostics --counts 8 --seconds 6 --repeats 2 --diagnostics
python tests/benchmarks/phase24/native_baseline.py --output scratch/phase24/native-lifecycle --counts 8 --lifecycle-only
node tests/benchmarks/phase24/controllers.mjs
node tests/benchmarks/phase24/controllers.mjs --fixtures-only
python tests/benchmarks/phase24/validate_baseline.py
```

`--probe` records native clock/asset/host capabilities before the matrix.
`--diagnostics` includes bounded lifecycle observations after its contrasts.
Unexpected transport failures terminate the invocation; completed rows are saved
incrementally. Existing case directories are rejected atomically, including empty
directories from failed launches. Use a new output directory for retries; do not
pool retries. Closing/stopping is scoped to the freshly created isolated profile
and core pipe. Launch and post-launch setup failures both invoke scoped cleanup;
never stop all Herdr processes.

Real disposable Python terminals emit OSC agent states, then block on stdin. They
perform no AI requests, network calls or polling. Status-burst fixtures block on
uniquely named Win32 events, then emit OSC updates when the external harness writes
their disposable state file and signals that event. A preliminary `hc send` attempt
did not finish within the harness bound and supplies no benchmark result. Requested OSC states
and observed native states can differ; the snapshots, not requested labels, are the
source of truth. Single-Space fixtures cycle eight identities; multi-Space fixtures
distribute contiguous groups across up to four Spaces. Assignments/preferences are
written only in the disposable home. Native motion randomness remains unchanged.
Node fixtures are deterministic by index, with constant `0.5` motion RNG.

Controls use the unmodified extracted production modules plus an auxiliary setup/
snapshot mod. `--profile` wraps methods only in disposable copies: bounded 4096
samples per bucket, high-resolution native `performance.now`, no new periodic
timer or per-frame persistent writes. Durations are inclusive and overlap; never
sum parent and child buckets. Record instrumentation overhead separately.

`GetProcessTimes` measures only the verified desktop HWND owner. 100% means one
logical CPU; machine percentage divides by the recorded logical CPU count.
Working set and private bytes are different measures. System busy percentage and
OS foreground PID checks accompany the samples. Core/GPU/presented FPS are not
measured. Host-active endpoints and an advancing animation clock do not prove
continuous OS foreground visibility.

Screenshot guards reject the Sakura-dark host amber fallback banner and missing
blue World coverage at the fixed benchmark geometry. They are deliberately not
universal visual acceptance tests. Inspect screenshots: native status `errors: []`
alone misses render interruptions. Earlier runs have only case-end screenshots,
not a screenshot per trial; their validation confidence is lower and recorded.

The reduced-motion diagnostic changes the animation-controller flag, not every
constructor's reduced-motion option or the OS accessibility preference. It is not
full reduced-motion acceptance. Small CPU contrasts without controlled repeated
visual verification are not optimization gains. Lifecycle samples are bounded;
cache growth or a transport timeout is not evidence of a memory leak.

Raw measurements/configuration and the report identify actual host versions, DPI,
geometry, trial order, warm-up and exclusions. CLI captures and harness setup are
not physical-device or presented-frame verification. All generated homes, raw
logs and intermediate captures remain under disposable/scratch paths; only
sanitized benchmark evidence is copied into documentation.

## Task 24B.1 investigation

Read [DENSE-WORLD-24B1.md](../../../docs/phase-24/DENSE-WORLD-24B1.md) for control
cohorts, diagnostics, limitations and the proposed fix. Preserve all24A output.
`dense_world.py` requires a **fresh parent output directory** and captures each trial.
Both initialization/remount and Cards-to-World paths are supported:

```powershell
python tests/benchmarks/phase24/dense_world.py --output scratch/phase24b1/new-control --counts 16,20,24,28,32 --paths transition,initialization --trials 3
python tests/benchmarks/phase24/dense_world.py --output scratch/phase24b1/new-trace --counts 32 --paths transition --variant trace
python tests/benchmarks/phase24/dense_world.py --output scratch/phase24b1/new-cache-diagnostic --counts 32 --paths transition --variant cached-label-layout
python tests/benchmarks/phase24/card_path_probe.py scratch/phase24b1/new-card-probe
python tests/benchmarks/phase24/list_capability_probe.py scratch/phase24b1/new-list-probe
python tests/benchmarks/phase24/validate_dense.py --output scratch/phase24b1/new-validation
```

Other one-function contrasts are `no-actor-visuals`, `no-label-visuals`, `no-aura`
and `primed-label-layout`. They are **not production optimizations** and never
establish a healthy control boundary. Cached-label diagnostics can be healthy at
the final capture while retaining an initial-fallback exclusion. Do not erase that
history. Threshold summaries separate observed, reproduced and all-trials failure.

The auxiliary overlay is serialized because `mod.open` toggles it; a second command
before native close can invalidate a harness attempt. Copy details uses targeted
Win32 posted events and reads only a newly copied diagnostic with the expected
heading. This intentionally changes the clipboard to the requested error diagnostic;
it does not read/publish prior clipboard contents. No physical-device claim is made.

`replay_labels.mjs RESULT_JSON FRESH_DIRECTORY` replays `.after.dense.labelInput`
from a recorded trace. Its individually timed Node calls and counted clone are
separate from native VM timings. `export_dense.py` assembles the recorded fixed
24B.1 cohorts into a new evidence directory; it refuses existing output and is not
needed to run new cases. Raw native console logs remain local because paths may
need sanitizing; public evidence includes the verified, normalized diagnostic text.
