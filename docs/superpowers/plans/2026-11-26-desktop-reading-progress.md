# Desktop Reading Progress Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Above the mobile breakpoint, slide a compact masthead in from the top once the big header has scrolled away, carrying the same reading progress bar the smartphone layout already has.

**Architecture:** A new `.compact-masthead` element, sibling of `.wrapper-masthead` and direct child of `<body>`, holding a small avatar, the site name, the nav links and its own `.reading-progress`. The existing header stays untouched in normal flow, so no height needs compensating. `js/reading-progress.js` grows from one bar to all bars and toggles the compact masthead's visibility inside its existing rAF-throttled scroll handler.

**Tech Stack:** Jekyll (Liquid includes), SCSS compiled by Jekyll's sass converter, plain ES5 browser JS (no build step, no framework).

**Spec:** `docs/superpowers/specs/2026-11-26-desktop-reading-progress-design.md`

## Global Constraints

- Mobile (`@include mobile`, ≤ 640px) behaviour must not change at all: the pinned `.wrapper-masthead` and its own progress bar stay as they are, and `.compact-masthead` is `display: none` there.
- The compact masthead is a **sibling** of `.wrapper-masthead`, never a descendant: `page-transitions.js` puts a `translateY` reveal on the masthead, and a transformed ancestor becomes the containing block for `position: fixed` children.
- No new `<script>` tag, no new dependency, no build step. ES5 only (`var`, `function`), matching the existing files.
- Design values, verbatim: bar height `3px`, track `rgba(48, 54, 61, 0.5)`, fill `linear-gradient(90deg, #58a6ff 0%, #7ee787 55%, #17fe33 100%)` with `background-size: 100vw 100%`, glow `0 0 8px rgba(23, 254, 51, 0.5)`, bar background `rgba(13, 17, 23, 0.92)` with `backdrop-filter: blur(10px)`, `z-index: 1000`.
- Variant confirmed in the mockup: small avatar + site name on the left, nav right, progress bar along the **bottom** edge. No tagline.
- Only `_layouts/default.html` carries a `<nav>`; every other layout inherits from it.

## Review Focus

1. A second `id="main-nav"` or a second `.menu-toggle` — `js/mobile-nav.js` resolves both by `getElementById` / `querySelector`, so a duplicate silently breaks the mobile menu. Pinned in Task 1, checked by an id-uniqueness grep.
2. The global `nav` rules reaching the new nav: `nav` is currently unscoped, and its tablet branch is `display: none`, which would blank the compact nav between 641px and 960px. Scoped in Task 2, checked in Task 4's 800px frame.
3. An anchor jump (`#session` in the cheatsheets' table of contents) landing the heading underneath the pinned bar. `scroll-padding-top` in Task 2, checked in Task 4.
4. Keyboard focus walking into the six duplicated nav links while the bar is off-screen. `visibility: hidden` in Task 2, checked in Task 4 by tabbing from the top of the page.
5. A page shorter than the viewport (`404.md`, a thin index): the scrollable height is 0, so the percentage must not become `NaN` and the bar must never appear. Covered in Task 3's guard and Task 4's short-page frame.

---

### Task 1: Nav links include and the compact masthead markup

**Files:**
- Create: `_includes/nav-links.html`
- Modify: `_layouts/default.html:36-48`

**Interfaces:**
- Produces: `_includes/nav-links.html` (the six `<a>` tags, nothing else), and the DOM contract the next two tasks style and drive:
  `div.compact-masthead > div.container > (img.compact-avatar, span.compact-name, nav.compact-nav)` plus `div.reading-progress > span` as the compact masthead's second child.

- [ ] **Step 1: Create `_includes/nav-links.html`**

The six anchors exactly as they stand in `_layouts/default.html:37-42`, same order, same `{{ site.baseurl }}` prefixes, one per line, no wrapping element.

- [ ] **Step 2: Use the include in the masthead nav**

In `_layouts/default.html`, replace the six anchors inside `<nav id="main-nav">` with `{% include nav-links.html %}`. The `<nav id="main-nav">` element itself stays unchanged.

- [ ] **Step 3: Add the compact masthead after `.wrapper-masthead`**

Insert it as a sibling of `div.wrapper-masthead`, immediately after its closing `</div>` and before `<div id="main">`:

```html
<!-- Compact masthead: slides in once the big header has scrolled away.
     A sibling of .wrapper-masthead on purpose — the masthead's reveal
     transform would capture a fixed-position child. -->
<div class="compact-masthead" aria-hidden="true">
  <div class="container">
    <img class="compact-avatar" src="{{ site.avatar }}" alt="" />
    <span class="compact-name"><a href="{{ site.baseurl }}/">{{ site.name }}</a></span>
    <nav class="compact-nav" aria-label="Compact navigation">{% include nav-links.html %}</nav>
  </div>
  <div class="reading-progress"><span></span></div>
</div>
```

`aria-hidden="true"` is the resting state; Task 3 flips it.

- [ ] **Step 4: Verify the markup**

```bash
grep -c 'include nav-links.html' _layouts/default.html          # 2
grep -o 'id="[^"]*"' _layouts/default.html | sort | uniq -d      # no output
grep -n 'menu-toggle' _layouts/default.html | wc -l              # 1
grep -n -A1 '</div>$' _layouts/default.html | grep -c 'compact-masthead'  # ≥1
```
Expected: `2`, no duplicate ids, one `.menu-toggle`, and the compact masthead following a closing `</div>`.

- [ ] **Step 5: Verify the compact masthead is not inside the masthead wrapper**

Run: `python3 -c "import re,sys;h=open('_layouts/default.html').read();i=h.index('wrapper-masthead');j=h.index('compact-masthead');print('OK' if h.count('<div id=\"main\"')==1 and i<j else 'CHECK')"`
Expected: `OK`, then read lines 44-52 to confirm by eye that `.compact-masthead` opens after the wrapper closes.

- [ ] **Step 6: Commit**

```bash
git add _includes/nav-links.html _layouts/default.html
git commit -m "feat(layout): add compact masthead and share nav links via include"
```

---

### Task 2: Styles for the compact masthead

**Files:**
- Modify: `style.scss` — scope the nav rules at `:655` and `:802`, add the new block after the `.reading-progress` rule at `:721`, add the mobile override inside `@include mobile` at `:731`, add `scroll-padding-top` to `html` at `:111`

**Interfaces:**
- Consumes: the DOM contract from Task 1.
- Produces: `.compact-masthead` hidden at rest, visible under `.compact-masthead.is-visible` — the class name Task 3 toggles.

- [ ] **Step 1: Scope the existing nav rules to the masthead**

Change the global `nav {` selector (`style.scss:655`) to `.masthead nav {`, and the `nav {` inside the mobile block (`style.scss:802`) to `.masthead nav {`. Nothing else in those blocks changes. Both only ever matched `#main-nav`, so this is behaviour-preserving and keeps the tablet `display: none` away from the compact nav.

- [ ] **Step 2: Verify no other nav lost its styling**

Run: `grep -rn '<nav' _layouts _includes *.html *.md`
Expected: only `_layouts/default.html` — the masthead nav and the compact nav from Task 1.

- [ ] **Step 3: Add the `.compact-masthead` block**

After the `.reading-progress { display: none; }` rule. Resting state `transform: translateY(-100%)` with `visibility: hidden` (so the duplicated links are not focusable), `.is-visible` state `transform: translateY(0)` with `visibility: visible`, transition on `transform` and `visibility` using the file's `$reveal-ease`:

```scss
.compact-masthead {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 1000;
  background: rgba(13, 17, 23, 0.92);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  border-bottom: 1px solid $gray-border;
  transform: translateY(-100%);
  visibility: hidden;
  transition: transform 0.28s $reveal-ease, visibility 0.28s $reveal-ease;

  &.is-visible {
    transform: translateY(0);
    visibility: visible;
  }

  > .container {
    display: flex;
    align-items: center;
    padding: 8px 20px;
  }
}
```

Then, nested in the same block: `.compact-avatar` 32×32, `border-radius: 50%`, `border: 1px solid $gray-border`, `margin-right: 12px`, `flex: 0 0 auto`; `.compact-name` `$helveticaNeue`, 17px, `font-weight: 700`, colour `$green-accent`, `white-space: nowrap`, its `a` inheriting the colour; `.compact-nav` `margin-left: auto`, `white-space: nowrap`, its `a` 15px `$helveticaNeue`, colour `#8b949e`, `margin-left: 18px`, `padding: 6px 10px`, `border-radius: 6px`, and the same hover as the masthead nav (`color: $green-accent; background: rgba(23, 254, 51, 0.1)`).

- [ ] **Step 4: Add the progress bar inside the compact masthead**

A `.reading-progress` rule nested in `.compact-masthead`, which also has to undo the global `display: none`: `display: block; position: absolute; left: 0; bottom: -1px; width: 100%; height: 3px; background: rgba(48, 54, 61, 0.5); cursor: pointer; touch-action: none;` and its `> span` with the gradient, `background-size: 100vw 100%`, `background-repeat: no-repeat`, `box-shadow: 0 0 8px rgba(23, 254, 51, 0.5)`, `width: 0`. `bottom: -1px` so it sits over the 1px border rather than above it. No `::before` hit area — that one exists for fingers and would swallow pointer events over the page on desktop.

- [ ] **Step 5: Squeeze the tablet range**

Inside `@include tablet` (641–960px, nested in `.compact-masthead`): nav links to 13px with `margin-left: 12px; padding: 6px 8px`, and `.compact-name { display: none; }` below 760px via a `@media screen and (max-width: 760px)` branch, so six links plus the avatar still fit on one line.

- [ ] **Step 6: Hide it on smartphones**

Inside the existing `@include mobile` block: `.compact-masthead { display: none; }`. The smartphone keeps its own pinned header.

- [ ] **Step 7: Keep anchor jumps clear of the bar**

On `html` (`style.scss:111`, beside `scroll-behavior: smooth`): `scroll-padding-top: 56px`. Guard it to above the mobile breakpoint with `@media screen and (min-width: 641px)` so the smartphone layout is untouched.

- [ ] **Step 8: Respect reduced motion**

In the existing `@media (prefers-reduced-motion: reduce)` block (`style.scss:81`): `.compact-masthead { transition: none !important; }`. It still appears and disappears, just without the slide.

- [ ] **Step 9: Verify the SCSS compiles and the rules land**

```bash
mkdir -p /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp
tail -n +3 style.scss > /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.scss
npx --yes sass /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.scss /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css --load-path=_sass --no-source-map
grep -c 'compact-masthead' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css
```
Expected: the compile exits 0 with no errors, and the count is above 10.

- [ ] **Step 10: Verify the mobile override survives the cascade**

Run: `awk '/max-width: 640px/,/^}/' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css | grep -A2 'compact-masthead'`
Expected: a `display: none` for `.compact-masthead` inside the 640px query.

- [ ] **Step 11: Commit**

```bash
git add style.scss
git commit -m "feat(style): compact masthead with reading progress above the mobile breakpoint"
```

---

### Task 3: Drive every progress bar and the compact masthead

**Files:**
- Modify: `js/reading-progress.js` (whole file)

**Interfaces:**
- Consumes: `.compact-masthead` / `.is-visible` from Task 2, `.reading-progress > span` from Task 1.
- Produces: nothing other tasks call — this is the last code task.

- [ ] **Step 1: Update the file's header comment**

It currently claims the element is hidden everywhere but mobile. State what is true after this change: every `.reading-progress` on the page is driven, and the compact masthead's visibility rides along in the same handler.

- [ ] **Step 2: Collect all bars instead of one**

Replace the `querySelector` lookups with `document.querySelectorAll('.reading-progress > span')` and `document.querySelectorAll('.reading-progress')`, bail out when the first is empty, and set the width on every element in `update()`. Keep the `requestAnimationFrame` throttle and the `ticking` flag exactly as they are.

- [ ] **Step 3: Guard the zero-height page**

In `update()`, the existing `height > 0 ? ... : 0` ternary already covers it; confirm it is preserved so a page shorter than the viewport yields `0%`, not `NaN%`.

- [ ] **Step 4: Toggle the compact masthead in the same update**

Look up `.compact-masthead` and `.wrapper-masthead` once. In `update()`, after the percentage: show the bar when `scrollTop > threshold`, hide it when `scrollTop < threshold - 24` (hysteresis, so it does not flicker at the boundary), where `threshold` is `masthead.offsetHeight`. Add the `is-visible` class and set `aria-hidden="false"` when showing, remove and set `"true"` when hiding; skip the write when the state has not changed. Re-read `offsetHeight` in the existing `resize` handler, not on every scroll frame. Do nothing when either element is missing.

- [ ] **Step 5: Attach the scrubber to every track**

Loop the tracks and attach the existing `pointerdown` / `pointermove` / `pointerup` / `pointercancel` logic to each, with `dragging` and `scrubTo` per track so two tracks cannot fight. The `rect.width <= 0` guard stays — it is what makes the hidden track inert.

- [ ] **Step 6: Verify the file parses and says what it should**

```bash
node --check js/reading-progress.js
grep -c 'querySelectorAll' js/reading-progress.js   # ≥2
grep -n 'is-visible\|aria-hidden\|offsetHeight' js/reading-progress.js
grep -c '=>' js/reading-progress.js                 # 0, ES5 only
```
Expected: parses clean, both `querySelectorAll` calls present, the toggle and the measurement present, no arrow functions.

- [ ] **Step 7: Commit**

```bash
git add js/reading-progress.js
git commit -m "feat(progress): drive every reading bar and pin the compact masthead on scroll"
```

---

### Task 4: Verification in a real browser at three widths

No Gemfile and no `jekyll` binary exist here, so the check runs against a throwaway static harness built from the real CSS and the real JS. Everything it writes lives outside the repo, under `/private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/`.

**Files:**
- Create (outside the repo): `…/rp/style.css`, `…/rp/page.html`, `…/rp/short.html`, `…/rp/frames.html`
- Reads: `_layouts/default.html`, `js/*.js`, `style.scss`

- [ ] **Step 1: Build the harness**

Compile the SCSS as in Task 2 Step 9. Write `page.html` as the expanded `_layouts/default.html` body — Liquid replaced by literals (`site.name` → `Der Benji`, `site.avatar` → `https://avatars.githubusercontent.com/u/8672357`, `site.baseurl` → `#`, the six nav links inline) — linking `style.css` and loading `js/mobile-nav.js`, `js/reading-progress.js`, `js/page-transitions.js` by absolute path. Content: a long `.entry` with several `<h2>` headings, one of them `id="session"`, and a table of contents linking `#session`, so the page scrolls for a few screens. `short.html` is the same shell with a single paragraph.

- [ ] **Step 2: Three breakpoints in one view**

Write `frames.html` with three `<iframe src="page.html">`, `width` 1280, 800 and 390, each 700 tall, side by side with a label above each. Media queries resolve against the iframe width, so desktop, tablet and smartphone all render at once.

- [ ] **Step 3: Look at it**

Open `frames.html` in the browser panel. Scroll each frame past its header and confirm: the compact bar slides in at 1280 and 800 with avatar, name (1280) and all six links readable on one line; the progress bar sits on its bottom edge and grows; the 390 frame shows the unchanged smartphone header with its own bar and **no** compact bar; nothing jumps when the bar appears.

- [ ] **Step 4: The four Review Focus checks in the browser**

In the 1280 frame: click the table-of-contents link and confirm the `Session` heading lands below the bar, not under it (Review Focus 3). Press Tab from the top of the page and confirm focus goes to the masthead links, never into the compact nav while it is off-screen (Review Focus 4). In the 800 frame confirm the compact nav is visible, not blanked by the old tablet rule (Review Focus 2). Open `short.html` and confirm no bar appears and the fill stays at `0%`, with nothing logged to the console (Review Focus 5).

- [ ] **Step 5: Confirm the smartphone layout is unchanged**

Run: `git diff master -- style.scss | grep -E '^[-+]' | grep -v compact | grep -v scroll-padding`
Expected: only the two `nav` → `.masthead nav` selector lines, nothing else from inside the mobile block.

- [ ] **Step 6: Commit the spec and plan, then report**

```bash
git add docs/superpowers
git commit -m "docs: design and plan for the desktop reading progress bar"
```

Report what the three frames looked like, and name anything the harness could not prove (Jekyll's own sass output, the real `site.avatar` fetch).
