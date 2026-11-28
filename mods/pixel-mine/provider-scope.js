// Public release provider scope boundary (see THIRD_PARTY_NOTICES.md).
// Public builds keep unsupported third-party CLI quota probes disabled while
// every agent reporting Herdr OSC 7501 status animates normally.
export const PUBLIC_RELEASE_BUILD = true;
export const ENABLE_ANTIGRAVITY_QUOTA = !PUBLIC_RELEASE_BUILD;
