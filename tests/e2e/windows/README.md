# Pixel Mine — Windows Native UI E2E Test Suite (`tests/e2e/windows/`)

Reusable OS-level Windows native UI end-to-end test suite for **Pixel Mine on Herdr Desktop (`0.1.18+`)**.

## How It Works

- Launches a **completely isolated** Herdr Desktop instance (`HERDR_APP_HOME`, `XDG_*`, and unique `HC_SOCKET` named pipe under `%TEMP%`).
- Targets ONLY that isolated window's `HWND` using Win32 `PostMessageW` (`WM_MOUSEMOVE`, `WM_LBUTTONDOWN`, `WM_LBUTTONUP`, `WM_MOUSEWHEEL`, `WM_KEYDOWN`, `WM_KEYUP`).
- Exercises the real GPUI hit-testing, event-dispatch, and rendering pipeline without invoking production controllers directly.
- Never moves the user's physical mouse cursor, never modifies the personal Herdr installation (`$HOME/.config/herdr-app`), never restarts personal Herdr/terminals, and never consumes AI provider quota.
- Excluded from the public runtime release package (`scripts/package-release.py` strict allowlist).

## Dependencies

- Windows 10/11 with **Herdr Desktop `0.1.18+`** (`herdr-app` and `hc` on `PATH`)
- **Python 3.10+** with **Pillow** (`pip install pillow`)
- Extracted public candidate package (built via `python scripts/package-release.py --profile public ...`)

## Running the Suite

### Run all test groups against the extracted public candidate

```powershell
python tests/e2e/windows/run_native_e2e.py `
  --package-dir scratch/phase23/package/extracted `
  --output-dir scratch/phase23/qa-23j3a1
```

### Run individual test groups

Available groups: `pointer`, `environment`, `ferry`, `camera`, `settings`, `rc4`, `lifecycle`, `custom-fallback`, or `all`.

```powershell
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group pointer
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group environment
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group ferry
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group camera
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group settings
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group rc4
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group lifecycle
python tests/e2e/windows/run_native_e2e.py --package-dir scratch/phase23/package/extracted --output-dir scratch/phase23/qa-23j3a1 --group custom-fallback
```

## Outputs (Kept Outside Version Control)

- `<output-dir>/native-e2e-results.json` — machine-readable report (Test ID, group, preconditions, input sequence & coordinates, expected/observed, `PASS`/`FAIL`/`BLOCKED`/`DEFERRED`, screenshots, native host state)
- `<output-dir>/shots/*.png` — captured native screenshots
- `<output-dir>/native-e2e-demo.gif` — consolidated demonstration GIF
