# Design: reading progress on desktop — a slim bar that slides in

Date: 2026-11-26
Size: small change
Files under change: `_layouts/default.html`, `style.scss`,
`js/reading-progress.js`, new `_includes/nav-links.html`

## Intent and why

On a smartphone the header is pinned and carries a reading progress bar along
its bottom edge. On desktop and tablet that bar is hidden, so there is no sense
of how far through a long page you are — and the cheatsheets and posts this site
is made of are long. The author wants the same progress indication "oben" while
scrolling in the large layout.

## How it works today

- `js/reading-progress.js` already computes the percentage on every screen size.
  Nothing is mobile-specific in the JS; the bar is purely hidden by CSS.
- `style.scss`: `.reading-progress { display: none }` globally, turned back on
  inside `@include mobile` (≤ 640px) as a 3px bar at the bottom edge of the
  fixed `.wrapper-masthead`, doubling as a scrubber (tap/drag to jump).
- Above 640px `.wrapper-masthead` is in normal flow and scrolls away, so there is
  nothing at the top of the viewport for a bar to hang on. That is the whole
  problem to solve.
- `js/page-transitions.js` adds `.reveal` to `.wrapper-masthead`, which animates
  a `translateY`. The file already carries a warning comment: a transformed
  ancestor becomes the containing block for `position: fixed` descendants.

## Goals

- Reading progress visible at the top of the viewport while scrolling, on every
  screen wider than the mobile breakpoint.
- The navigation stays reachable once the real header has scrolled away.
- No layout shift: the page content must not jump when the bar appears.

## Non-goals

- The mobile layout (≤ 640px) stays exactly as it is, byte for byte in behaviour.
- No change to the large header at the top of the page, nor to its reveal
  animation.
- No "hide on scroll down, show on scroll up" header pattern. A progress bar that
  disappears while you read defeats its own purpose.

## Approaches

| Approach | Trade-off |
|---|---|
| Thin fixed line at the viewport edge only | Cheapest, nothing moves — but a naked 3px line floating over the page, and the navigation stays gone once scrolled away. |
| **Slim bar that slides in on scroll** (chosen) | The large header scrolls away as it does now; past it, a compact bar with avatar, name, nav and the progress bar at its bottom edge slides down from the top. Mirrors the smartphone, keeps the nav reachable. Costs one new element and a scroll threshold. |
| Pin the existing desktop header permanently | Closest to 1:1 mobile, but eats ~120px of height on every page, and fighting the `.reveal` transform on `.wrapper-masthead` while pinning it is fiddly. |

Chosen in conversation: the slim bar that slides in.

Three looks for that bar were then mocked up interactively — avatar + name + nav,
avatar + nav without the name, and nav centred — each with the progress bar at
the bottom edge or along the very top edge of the screen. Confirmed: **avatar +
name + nav, progress bar at the bottom edge**, i.e. the smartphone treatment
scaled up. The author saw the slide-in and the running bar in the mockup, so the
motion and the gradient are confirmed as they are today.

## The how, as decided

**A separate element, sibling of `.wrapper-masthead`.** The slim bar is its own
`<div class="sticky-bar">`, a direct child of `<body>`, not nested inside the
masthead. Two reasons, both forced by the existing code: the masthead carries a
`translateY` reveal animation, which would become the containing block for a
fixed child and break the positioning mid-animation; and keeping the real header
untouched in normal flow means there is no height to compensate and therefore no
content jump.

**Markup duplication avoided via an include.** The nav links move into
`_includes/nav-links.html` and are included in both the masthead nav and the
slim bar, so there stays one source of truth for the six links.

**Shown and hidden by CSS class, driven by one scroll handler.** The bar sits at
`transform: translateY(-100%)`, `visibility: hidden`; `body.is-scrolled` (or a
class on the bar itself) slides it to `0` and makes it visible. `visibility`
rather than opacity alone, so the duplicated nav links are not keyboard
focusable while the bar is off-screen. The threshold is the measured height of
`.wrapper-masthead` (re-measured on resize), not a hardcoded pixel value.

**Reuses the existing scroll listener.** `reading-progress.js` already has a
`requestAnimationFrame`-throttled scroll handler; the pinned/unpinned class
toggle rides along in the same `update()` rather than adding a second listener.

**Two progress elements, one generalised script.** The slim bar gets its own
`.reading-progress` child so each header is self-contained. `reading-progress.js`
switches from `querySelector` to `querySelectorAll` and updates every bar it
finds, attaching the existing scrubber logic to each track. The `rect.width <= 0`
guard already handles a hidden track.

**Layout of the slim bar.** Small round avatar, site name, nav links inline on
the right, the 3px gradient progress bar along the bottom edge — the same
gradient, glow and scrub affordance as mobile. Tagline dropped, as on mobile.
Background `rgba(13, 17, 23, 0.92)` with the same `backdrop-filter: blur(10px)`
as the mobile header, `z-index: 1000` to match.

**Breakpoints.** Visible from 641px up: `display: none` inside `@include mobile`
so the smartphone keeps its own pinned header, and in the tablet range (641–960px)
the nav links shrink (smaller font, tighter padding) and the site name is dropped
below roughly 760px so six links plus avatar still fit on one line. My call, to
avoid a second hamburger and leaving `js/mobile-nav.js` untouched.

**Reduced motion.** Under `prefers-reduced-motion: reduce` the bar appears
without the slide, consistent with the existing block at the top of `style.scss`.

## What is left to the builder

- Exact slim-bar height, paddings and nav font sizes per breakpoint — match the
  mobile bar's proportions by eye.
- Whether the threshold gets a small hysteresis so the bar does not flicker when
  scrolling right at the boundary.
- Verification: `./dev.sh` (or `dev.ps1`), then check a long page such as the
  tmux cheatsheet at desktop width, tablet width and ≤ 640px, plus keyboard
  tabbing from the top of the page.
