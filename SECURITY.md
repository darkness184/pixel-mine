# Security Policy

## Supported Scope

- Security support applies to the **latest published public release** of Pixel Mine.
- Pre-release snapshots and third-party forks are outside formal support guarantees.
- Upstream host and CLI binaries (**Herdr Desktop**, **Herdr Core**, **Codex CLI**, **Node.js**, **Python**, **Git**) are maintained by their respective vendors; report vulnerabilities in those tools directly to their upstream security teams.

## Reporting a Vulnerability

**Do not open public GitHub issues for suspected security or privacy vulnerabilities.**

1. Submit reports privately through GitHub **Security → Advisories → Report a vulnerability** (Private Vulnerability Reporting) on the public repository.
2. Include:
   - Affected release version or commit SHA and OS / Herdr Desktop version.
   - Impact description and minimal **sanitized** reproduction steps using synthetic data.
3. Exclude real credentials, API tokens, live provider quota payloads, private terminal scrollback, `shared.json`, and local filesystem paths from all reports and attachments.

## Disclosure & Review

- Security reports are coordinated privately by `@darkness184` (see [.github/OWNER.md](.github/OWNER.md)).
- Please allow reasonable time to verify, remediate, and publish a SHA-256-verified release package before public disclosure.
- For external program execution disclosures and third-party dependency boundaries, see [RECIPE.md](RECIPE.md) and [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
