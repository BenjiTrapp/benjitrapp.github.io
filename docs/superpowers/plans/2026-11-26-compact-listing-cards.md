# Compact Listing Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the five listing pages' cards into a 76px thumbnail beside three clamped lines of text, so nothing wraps under the logo and every card has the same shape regardless of the image height an author wrote into the post.

**Architecture:** CSS only, in `style.scss`. One shared rule for the five listing wrappers targets `.entry > p:first-of-type` — the excerpt paragraph that holds the floated image and a bare text node. `display: flex` splits it into two columns, `max-height` at an exact multiple of the line box clamps it, and an `::after` gradient fading to a new `--card-bg` variable marks the cut without touching the thumbnail.

**Tech Stack:** SCSS compiled by Jekyll's sass converter (verified locally with `npx sass`; no Gemfile exists in this repo).

**Spec:** `docs/superpowers/specs/2026-11-26-compact-listing-cards-design.md`

## Global Constraints

- **CSS only.** No edits to the 104 entries that open with `<img align="left">`, no template changes, no new front-matter field, no `excerpt_separator`.
- **The article pages must not change.** `article.post` is used by both `index.html` and `_layouts/post.html`; every new rule is scoped through the listing wrapper (`.posts > .post`, `.attacks > .attack`, `.defenses > .defense`, `.cultures > .culture`, `.memories > .memory`), never through bare `article.post`.
- Card backgrounds, verbatim: `.post` `#171e27`, `.memory` `#172427`, `.culture` `#0d2c40`, `.defense` `#001b4c`, `.attack` `#381011`. After Task 1 these values must appear unchanged in the compiled CSS.
- Design values, verbatim: thumbnail `76px` square (`64px` below 640px), `object-fit: contain`, `gap: 16px`, clamp `4.8em` = 3 lines at `line-height: 1.6` (5 lines below 640px), fade height `1.1em`, fade offset `left: 92px` with an image and `left: 0` without, listing `h1` `22px`, card padding `18px 20px`, `.read-more` `12px`.
- **The excerpt keeps the site's own 18px — no `font-size` on the paragraph.** The mockup the author approved used 15px, which does not work: at 15px the three-line clamp is 72px while the thumbnail is 76px, so the rule would cut the logo. Measured in the browser at 18px: `line-height` 28.8px, clamp 86.4px = exactly 3.00 lines, thumbnail box 76×76, not clipped, with 10px to spare. Both a tall logo (608×411 natural) and a wide one (444×393) letterbox into the square.
- `box-sizing: border-box` is global (`_sass/_reset.scss:52`), so the thumbnail's `padding: 5px` and `1px` border sit **inside** the 76px, not on top of it.
- `float: none !important` is required on the thumbnail: the `align="left"` HTML attribute is a presentational float that a plain declaration does not beat.

## Review Focus

1. The rule leaking onto the article pages — a selector written as `article.post .entry > p:first-of-type` instead of `.posts > .post …` would clamp a real article's opening paragraph to three lines and hide the rest of it behind a gradient. The worst possible outcome of this change. Checked in Task 2.
2. An entry with **no image**: the row must not collapse and the fade must start at the left edge, not 92px in. 1 post in 32 and several collection entries are like this. Checked in Task 2.
3. An excerpt **shorter than the clamp**: the thumbnail must stay crisp. This is what killed the first `mask-image` attempt, and it is only visible on such a card. Checked in Task 2.
4. A **non-square or wide logo** (two entries use `width="200"`, one has no size at all): `object-fit: contain` must letterbox it inside the 76px box rather than crop or stretch it. Checked in Task 2.
5. `.page > .entry > p:first-of-type` at `style.scss:1513` already styles a first paragraph with padding, a background and a left border. It lives under `.page` (the About-style layout), so it cannot collide — but a selector written one level looser would fight it. Checked in Task 2 by confirming that rule's output is untouched.

---

### Task 1: A `--card-bg` variable on the five card types

**Files:**
- Modify: `style.scss` — `article.post:185`, `article.memory:202`, `article.culture:219`, `article.defense:236`, `article.attack:253`

**Interfaces:**
- Produces: `--card-bg`, readable from inside each card. Task 2's fade gradient consumes it.

- [ ] **Step 1: Confirm the colours before the change**

```bash
grep -A2 -E '^article\.(post|memory|culture|defense|attack) \{' style.scss | grep background-color
```
Expected: the five values from the Global Constraints, in that order. Record them.

- [ ] **Step 2: Introduce the variable**

In each of the five rules, replace `background-color: <hex>;` with a `--card-bg: <hex>;` declaration followed by `background-color: var(--card-bg);`. Same hex, same order, nothing else in those rules changes.

- [ ] **Step 3: Verify the compiled colours are identical**

```bash
tail -n +3 style.scss > /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.scss
npx --yes sass /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.scss /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css --load-path=_sass --no-source-map
grep -c -- '--card-bg' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css
grep -E '^\s*(--card-bg|background-color): #(171e27|172427|0d2c40|001b4c|381011)' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css | wc -l
```
Expected: the compile exits 0, `--card-bg` appears 5 times, and all five original hex values are still present.

- [ ] **Step 4: Commit**

```bash
git add style.scss
git commit -m "refactor(style): expose each card type's background as --card-bg"
```

---

### Task 2: The compact listing card

**Files:**
- Modify: `style.scss` — a new block after `article.attack`'s closing brace (around `:270`)

**Interfaces:**
- Consumes: `--card-bg` from Task 1.
- Produces: the listing-card rule Task 3 narrows for phones and Task 4 inspects.

- [ ] **Step 1: Capture the failing state**

Build the preview harness (expanded layout + compiled CSS, as in `docs/superpowers/plans/2026-11-26-desktop-reading-progress.md` Task 4) with a listing page containing the five card types, one entry whose excerpt is shorter than the clamp, and one with no image. Confirm by eye that the text currently wraps under the logo and the card heights differ.

- [ ] **Step 2: Write the shared rule**

One selector list covering the five listings, applied to the excerpt paragraph:

```scss
// Compact listing cards: thumbnail beside a three-line excerpt. Scoped through
// the listing wrappers on purpose — `article.post` is also the article page.
.posts > .post,
.attacks > .attack,
.defenses > .defense,
.cultures > .culture,
.memories > .memory {
  padding: 18px 20px;

  h1 { font-size: 22px; }

  .read-more { font-size: 12px; padding: 6px 12px; }

  .entry > p:first-of-type {
    position: relative;
    display: flex;
    align-items: flex-start;
    gap: 16px;
    max-height: 4.8em; // three lines at line-height 1.6
    overflow: hidden;

    > img {
      // `align="left"` is a presentational float; only !important beats it.
      float: none !important;
      flex: 0 0 76px;
      width: 76px;
      height: 76px;
      object-fit: contain;
      background: rgba(0, 0, 0, 0.25);
      border: 1px solid rgba(255, 255, 255, 0.08);
      border-radius: 6px;
      padding: 5px;
      margin: 0;
    }

    &::after {
      content: '';
      position: absolute;
      right: 0;
      bottom: 0;
      left: 0;
      height: 1.1em;
      background: linear-gradient(to bottom, transparent, var(--card-bg));
      pointer-events: none;
    }

    &:has(> img)::after { left: 92px; } // clear of the 76px thumb + 16px gap
  }
}
```

- [ ] **Step 3: Verify the article page is untouched**

```bash
tail -n +3 style.scss > /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.scss
npx --yes sass /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.scss /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css --load-path=_sass --no-source-map
grep -n 'max-height: 4.8em' -B8 /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css | grep -E '^\S+[-:]\.' | sort -u
```
Expected: every selector carrying the clamp starts with `.posts >`, `.attacks >`, `.defenses >`, `.cultures >` or `.memories >`. **No selector may be a bare `article.post`, `.post` or `.entry`** (Review Focus 1).

- [ ] **Step 4: Verify the `.page` intro rule still stands**

Run: `grep -A4 '^\.page > \.entry > p:first-of-type' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css`
Expected: its `padding: 24px`, `background: #161b22` and `border-left` are intact, with no clamp added (Review Focus 5).

- [ ] **Step 5: Look at the four awkward cases**

Rebuild the harness and confirm in the browser at 1400px: text in two columns with nothing under the logo; a short excerpt keeps a **crisp** thumbnail (Review Focus 3); a card with no image fills the full width and fades from the left edge (Review Focus 2); a `width="200"` logo is letterboxed inside the 76px box, neither cropped nor stretched (Review Focus 4). Capture the view.

- [ ] **Step 6: Measure the clamp against the thumbnail**

Read back, in the browser, the paragraph's computed `max-height` and `line-height` and the thumbnail's rendered box.
Expected: `max-height` 86.4px, `line-height` 28.8px, ratio exactly 3.00, thumbnail 76×76, and its bottom edge above the paragraph's bottom edge (not clipped).

- [ ] **Step 7: Commit**

```bash
git add style.scss
git commit -m "feat(style): compact listing cards with a thumbnail beside clamped text"
```

---

### Task 3: Phones get five lines

**Files:**
- Modify: `style.scss` — a `@include mobile` branch nested in the Task 2 block

**Interfaces:**
- Consumes: the rule from Task 2.

- [ ] **Step 1: Write the branch**

Inside the Task 2 block, an `@include mobile` (≤ 640px) branch: `.entry > p:first-of-type { max-height: 8em; }` (five lines), its `> img { flex-basis: 64px; width: 64px; height: 64px; }`, and `&:has(> img)::after { left: 80px; }` to follow the narrower thumb plus the 16px gap.

- [ ] **Step 2: Verify it lands inside the mobile query**

Run: `awk '/max-width: 640px/,0' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css | grep -E 'max-height: 8em|64px|left: 80px' | head`
Expected: all three values present inside the 640px query, after recompiling.

- [ ] **Step 3: Verify the desktop clamp is unchanged**

Run: `grep -c 'max-height: 4.8em' /private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/style.css`
Expected: 5 — one per listing selector, none of them replaced.

- [ ] **Step 4: Commit**

```bash
git add style.scss
git commit -m "feat(style): five excerpt lines and a 64px thumb on phones"
```

---

### Task 4: Verification across the matrix

**Files:**
- Create (outside the repo): the preview harness under `/private/var/folders/z1/5108m1hd4lx_m3__94n64bz40000gn/T/opencode/rp/`

- [ ] **Step 1: Build a listing preview with every case**

Five cards, one per type, with their real backgrounds; plus a short-excerpt card, a no-image card, and a `width="200"` logo card. Use the real logos (`images/vipertunnel_logo.gif`, `images/trashpandapaws_logo.png`, and the two live project logos).

- [ ] **Step 2: Three widths**

Render it at 1400px, 800px and 390px (iframes at fixed widths, as in the previous plan) and capture each.

- [ ] **Step 3: Read the captures**

Confirm per width: nothing wraps under a logo; the five card types each fade to their own background; thumbnails are crisp on short cards; no-image cards fade from the left; the phone view shows five lines against a 64px thumb.

- [ ] **Step 4: Confirm the article page by eye**

Open a real article in the preview (`_layouts/post.html` path) and confirm its opening paragraph still has the full float layout, no clamp, no gradient.

- [ ] **Step 5: Commit the spec and plan**

```bash
git add docs/superpowers
git commit -m "docs: design and plan for the compact listing cards"
```
