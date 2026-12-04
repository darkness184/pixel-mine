# Task 23M.1 — Gallery and marketing owner review

RC.5 remains published and frozen. This local documentation branch starts at public
main `ec286bd03d7880a6a40b55933173fc42b204207e`; release/tag `da378ae` and official
SHA-256 `83897C06394E8F33BEC985825BA0C022EB29F3EFF80817EAE7D4A0F361C90871`
remain untouched. No personal Herdr changes, AI calls, artwork generation or Phase 24 work.

## Branding proposal

> Turn your coding agents into living RPG companions. Explore an interactive pixel-art world, create custom animated characters, and personalize your Herdr workspace with 16 theme variants.

**Your agents. Your characters. Your world.**

README and RECIPE introductions use this exact owner-provided copy. The full technical
recipe and installation instructions are retained below it. README adds a dynamic
Shields.io GitHub star-count badge linking to the official repository and the requested
“Enjoy Pixel Mine? Give it a star on GitHub!” call to action. No hard-coded star count.

The GitHub repository's live description is **not changed** under the local-review-only
restriction. Proposed later owner-approved metadata command, prepared but not run:

```powershell
gh repo edit darkness184/pixel-mine --description "Turn your coding agents into living RPG companions. Explore an interactive pixel-art world, create custom animated characters, and personalize your Herdr workspace with 16 theme variants."
```

## Verified Gallery integration

Sources inspected on 2026-12-04:

- [Gallery instructions](https://herdr.dev/gallery/): public repository topic
  `herdr-layout`, layout/mod files, `RECIPE.md`, and screenshot `preview.png`.
  The documented discovery interval is within an hour; community images are screened.
- [Live layout index](https://assets.herdr.dev/layouts/index.json), generated
  `2026-12-04T16:00:15.614Z`: Pixel Mine **is present** as
  `darkness184/pixel-mine`, root path, default branch `main`, head `ec286bd...`.
  The previous static-page search missed this live-only entry.
- [Gallery client](https://herdr.dev/live/gallery.js) fetches the live index and
  updates the cards. [Card adapter](https://herdr.dev/live/gallery-cards.js) maps
  index `name`, `blurb`, `previewUrl`, `stars`, owner and repository URL to the UI.
  The drawer uses these same fields for title, introductory description, image,
  star display and View on GitHub.
- The current `name` is exactly the recipe's `# Pixel Mine`; `blurb` is the
  Markdown-stripped opening recipe paragraph, truncated. It is **not** the current
  GitHub repository description. This source mapping is confirmed by matching live
  values, not by access to Herdr's private server-side extraction implementation.
- The screened `previewUrl` ends in
  `c29ae8d2d6a9950d75ef1b3c920134572bee0ad0ea90118e882591cfb8e68205.png`,
  exactly the SHA-256 of current root `preview.png`. Thus the live preview is the
  existing root image, served from Herdr's asset host.

On a later approved push to main, the documented index process should pick up the
new recipe introduction and a selected replacement root preview. **No live update
has been performed or verified here.** The client prefers screened asset-host
URLs and silently retains the static catalog when index fetching fails; this
explains why static HTML alone is insufficient to verify listing visibility.

No documented custom action/badge/Star-button configuration or additional-media
schema was found. The inspected renderer supports a single preview and a plain
star-count display, plus View on GitHub; it does not render README badges inside
the Gallery. No scripts, OAuth or authentication are added to Pixel Mine.
[Optional upstream request](../upstream/gallery-star-button-draft.md) is prepared,
**not submitted**.

No published image dimension/byte limit or composite-art policy was located. The
client's `960 × 600` image attributes describe display geometry, not a validated
upload requirement. Keep PNG and a clean native screenshot for the official
preview. Content-hashed screened preview URLs are confirmed; cache TTL, image
screening duration, server-side extraction details and exact refresh guarantees
remain unverified. No duplicate Gallery submission.

## Review assets

Public proposed media: [docs/media/rc5](../media/rc5/README.md), with sixteen individual
native theme screenshots, full theme sheet, hero, large Cards/World crops, eight
character Cards, Creator workflow illustration and sampled native motion GIF.
All theme names/IDs come from the existing registry.

The consolidated local ZIP is
`scratch/phase23/marketing-23m1/Task-23M1-owner-review.zip`.

| Candidate | Classification | Recommendation |
| --- | --- | --- |
| A — World Experience | Clean, full native RC.5 window; both islands, companions and dock/ferry | Preferred official preview |
| B — RPG Companions | Clean, full native RC.5 Cards window; all eight identities and Working/Idle/Completed | Alternative |
| C — Multi-theme | Labelled composition of Violet Thunder Dark and Sakura Light native screenshots | Promotional alternative; composite policy unverified |

Candidates are also preserved under `docs/media/rc5/gallery/` in this local checkpoint.
The root `preview.png` is unchanged. Owner chooses A/B/C before any replacement.
Hero/contact sheets are labelled promotional compositions; native screenshots
are never presented as generated images. Character Creator is an honest workflow
example with the existing picker, not a new generated character.

Native setup: isolated Herdr 0.1.19; actual measured DPI 150%; application zoom
100%; sidebar 540 logical px; identical 2078 × 1455 physical frames across all
sixteen themes. Synthetic local OSC activity, disposable generic project folder,
no quota/account information or private terminal contents. The auxiliary setup
mod selects assignments, views, camera/themes and stages initial ferry requests;
the captured production JS and PNGs are byte-identical to the official archive.
This is native rendering evidence, **not physical-device acceptance**. GIF is a
sampled native clip, not proof of natural simultaneous ferry boarding or
full runtime animation cadence. See media provenance for processing details.

## Packaging and freeze

The packager's exact allowlist excludes `docs/media/rc5` and all other marketing
deliverables. Promotional image bytes therefore add **zero** bytes to future
runtime archives. README and RECIPE text are allowlisted and change a future
archive; the review validation rebuild is kept under scratch, never replaces
the official published archive. Offline release documentation does not bundle
repository-only showcase images. No packaging rules were broadened.

The optional animation was recaptured with the isolated window active: **30 native
samples / 14 distinct frames over 10.75 seconds**. Supported computer-use transport
reported its native pipe unavailable; the existing isolated-HWND infrastructure
verified the target process and brought only that disposable window forward. A
targeted OS mouse-move was sent near a companion. No physical input, personal
window automation or production code change. Both disposable cores/windows were
closed after capture.

Fresh checks: **536/536 Node tests**, **4/4 detector tests**, **55** production syntax
checks, **8/8** strict characters, **3/3** source native mod checks, deterministic
panorama verification and strict public deterministic double-build/extracted
verification **PASS**. All **114** PNG catalog hashes, **16** themes and **5** timers
are preserved. Privacy checks found zero violations; all new README media links
resolve. See [machine-readable results](MARKETING-23M1-validation.json).

The scratch-only future packaging check has **203 files / 17,585,306 bytes**,
SHA-256 `F9FF0E18FDD9493E6AA5D39E429216FE397AA7C497703271AFDCD187FEA43AE3`.
Only README/RECIPE entries differ from the published archive: **+1,063 bytes**
compressed. Marketing image entries: **zero**. This is not a replacement RC.5
release artifact. Approved official archive checksum remains `83897C...90871`.

Fresh results and manifest are included in the review ZIP. Production mods,
layouts, themes, runtime art, public provider gate and root preview are unchanged.
Windows transparency/blur and native-terminal Ctrl-wheel remain upstream
limitations; no unsupported features or measured performance gains are advertised.

Owner decisions: select Gallery preview; approve README/RECIPE/media and proposed
repository description; optionally approve submitting the upstream Star-link
request. Push, live Gallery updates and remote metadata changes remain pending.
