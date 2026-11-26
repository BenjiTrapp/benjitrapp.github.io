# Design: compact listing cards — thumbnail beside clamped text

Date: 2026-11-26
Size: small change
Files under change: `style.scss`, `js/image-loading.js` (new), `_layouts/default.html` (one script tag)

## Intent and why

On every listing page a card's excerpt begins with the post's logo, and the
intro text wraps around it: five lines beside the image, the rest jumping back
to full width. The result is a ragged step the author called out by hand. On top
of that, the authors' inline image heights run from 80px to 200px, so no two
cards are the same shape.

## How it works today

- 104 entries across the five listings open with
  `<img height="150" align="left" src="…"> Intro text…` — the image and the
  text in **one paragraph**, the text as a bare text node with no wrapper.
- No `excerpt_separator` exists anywhere, so `{{ post.excerpt }}` is exactly
  that first paragraph, image included.
- `style.scss` only adds `.entry img[align="left"] { margin-right: 14px }`. The
  floating itself comes from the HTML `align` attribute, which the browser maps
  to `float: left`.
- Image heights in use: 200px (37×), 150px (37×), 120px (13×), 160px (8×),
  140px (3×), 180px (2×), plus 80/100/110px once each, two with `width="200"`,
  and one with no size at all.
- The five card types carry five different backgrounds: `.post` `#171e27`,
  `.memory` `#172427`, `.culture` `#0d2c40`, `.defense` `#001b4c`,
  `.attack` `#381011`.

## Goals

- Text never wraps underneath the logo.
- Cards look alike regardless of the height an author wrote into the post.
- A listing you can scan rather than scroll: 32 posts, 38 attacks, 59 memories.
- No edits to the 104 entries, and no new front-matter field.

## Non-goals

- The article pages keep the float exactly as it is. In an 820px column with a
  long article it reads fine; this is a listing problem.
- No change to the listing templates (`index.html`, `attack.md`, `defend.md`,
  `devops.md`, `pensieve.md`) — CSS only, so one rule covers all five.
- No change to excerpt generation, no `excerpt_separator` roll-out.

## Known limits, measured

The rule reaches the first excerpt paragraph. Classifying that paragraph across
all 170 entries (`shapes.py` in the throwaway harness) gives:

| Entries | First excerpt paragraph | What the card does |
|---:|---|---|
| 59 | a leading `<img align="left">` plus plain text | the compact card, as designed |
| 42 | the same, plus a link, bold run or code span | the compact card; the inline markup stays inline |
| 34 | plain text, no image | three clamped lines, full width |
| 12 | text plus inline markup, no image | same |
| 8 | a centred `<p align="center"><img width="600">` banner | **left alone** — the banner is the first paragraph there, and squeezing a 600px image into 76px makes a smear. `:not([align])` excludes it |
| 11 | a heading, list, blockquote, table or fenced code | unchanged; `p:first-of-type` matches nothing |
| 4 | an HTML comment | unchanged, so a near-empty card, exactly as today |

So "cards look alike" holds for the 147 entries whose excerpt opens with a
paragraph. The remaining 23 are unchanged rather than improved — no regression,
but not a promise this rule keeps. Two of the 147
(`_attacks/2022-05-20-edr-pennywise`, `_posts/2022-05-15-inspector-awsome`)
open with `<img> <br><br>Text`, so the breaks eat two of their lines and
the card shows less text under a gap.

## Approaches

Four were mocked up against the real markup and the real logos:

| Approach | Trade-off |
|---|---|
| Leave it | Costs nothing, keeps the ragged step and the mismatched heights. |
| **A — two columns** | Logo and text as separate columns, nothing wraps under. Honest and minimal, but cards stay as tall as the excerpt, so the list stays long. |
| **B — logo above the text** | Calmest, identical on phones, no text edges at all — but every card grows by the logo's height. |
| **C — compact card** (chosen) | a large thumbnail, smaller title, text cut after a few lines. Turns the listings into something scannable; the full intro is then only in the article. |

Chosen by the author from the interactive mockup: **C**.

## The how, as decided

**The clamp has to sit on the paragraph, and the layout has to stay inline.**
The text after the image is a bare text node. Under `display: flex` it becomes
an *anonymous* flex item, and anonymous boxes cannot be selected, so
`-webkit-line-clamp` has nothing to attach to. A first implementation therefore
used a flex row with `max-height` — and a fresh review found that this tears
54 of the 170 entries apart: every link, bold run and code span in the excerpt
is a **child element**, so flex makes each one its own column and the sentence
arrives as side-by-side fragments. The excerpt is laid out as inline text
instead: a plain block with `max-height` at a whole multiple of the line
height, so the cut lands between lines rather than through one. The whole
excerpt stays one text block, inline markup included.

**The cut carries no marker.** An earlier implementation faded the last line
out to the card's colour through an `::after`; CSS cannot ask whether anything
overflowed, so that gradient also dimmed the last line of the ~22 image-less
excerpts that were never cut, making a complete sentence look truncated. A
`-webkit-line-clamp` ellipsis solved that but needs `display: -webkit-box`,
which ignores floats — and the float is what carries the logo's aspect ratio
and the text indent. The cut is therefore clean and unmarked; READ MORE sits
right beneath it. This is also why no `--card-bg` variable exists.

**The logo floats at the size its entry wrote.** Each entry carries its own
`height="…"` or `width="…"` on the leading image; the browser applies that as
a presentational hint, and the other dimension follows the image's aspect
ratio. The CSS deliberately sets neither — a `max-width` would fight the
attribute's fixed height and squash the image rather than scale it.

A float is what makes this work: it indents the text itself, so there is no
`padding-left` to compute from a width CSS cannot know, and `overflow: hidden`
on the paragraph makes it a block formatting context, so the float is contained
and the paragraph is never shorter than the logo. The arc is worth recording:
the float was the original problem (text wrapping back underneath it), and it
is the solution — once the clamp guarantees the text never reaches past the
logo's bottom.

**Why a square thumbnail was wrong.** The first version put every logo in a
square box with `object-fit: contain`. Measuring all 101 excerpt images shows
why that failed:

| Images | How much of a square box they fill |
|---:|---|
| 60 | ≥85% — square-ish logos, the box was fine |
| 13 | 60–85% — noticeable bars |
| 19 | <60% — a strip in a mostly empty box |
| 9 | on external repos, not measurable here |

The 19 are 16:9 screenshots, ten of them exactly 1408×768, filling 55% of
their box. Those are the cards the author called out. With the float they
render at their own ratio — a 1408×768 image written as `height="150"` is a
275×150 banner, no bars at all.

**Each logo size is paired with a clamp at least as tall as it.** Two reasons,
both learned from a defect: `overflow: hidden` would otherwise clip the float,
and every visible line has to *start* within the float's vertical span, which
is what keeps the text from wrapping back underneath — the ragged step this
whole rule exists to remove.

| Logo | Clamp | Lines | Last line starts at |
|---:|---:|---:|---:|
| 200px | 11.9em = 214.2px | 7 | 183.6px |
| 180px | 10.2em = 183.6px | 6 | 153.0px |
| 160px | 10.2em = 183.6px | 6 | 153.0px |
| 150px | 8.5em = 153.0px | 5 | 122.4px |
| 140px | 8.5em = 153.0px | 5 | 122.4px |
| 120px | 6.8em = 122.4px | 4 | 91.8px |
| 110px | 6.8em = 122.4px | 4 | 91.8px |
| 100px | 6.8em = 122.4px | 4 | 91.8px |

**Two entries write a width instead of a height**
(`trashpandapaws`, `vipertunnel`). CSS cannot know what height that produces,
so the clamp could not be paired with it and the text wrapped back under the
logo. Those two are given `height: 150px; width: auto` instead, which keeps
the ratio and makes the geometry knowable.

**On a phone the logo goes above the text.** Beside it, a 16:9 banner capped to
40% of a 390px card is only about 68px tall, so the text wrapped back under it
after three lines. Stacked, there is nothing to wrap around: the logo is capped
at 110px tall, and the clamp grows to 13.6em to hold the logo, a 12px gap and
four lines of text.

Behind the logo sits a spotlight: a radial gradient in the area's own colour,
darkened towards the edges, read from a `--thumb-glow` variable set on each of
the five `article.*` rules (blog green, pensieve lime, culture teal, defense
blue, offense red). **79 of the 103 excerpt logos are PNGs with an alpha
channel**, so the light shows through the artwork rather than hiding behind it.
The selector is `> img[align="left"]:first-child`: narrow enough that a centred
hero banner and any future image placed after the text are left alone.

**A shimmer stands in while the image loads.** The excerpt images are large —
`splunk-cheatsheet.png` alone is 2.3 MB — and the browser paints them line by
line from the top, which is visible for seconds. `js/image-loading.js` wraps
each listing thumbnail in a `.thumb-frame`; the stylesheet holds the image at
`opacity: 0` until the frame gets `is-loaded`, and fills the frame with a light
sweep in the area's own colour meanwhile. The half-painted image therefore
never reaches the screen.

Measured against a throttled server (0.6s per 64 KB chunk, so the 2.3 MB
screenshot takes 21.9s):

| Time | Frame | Shimmer | Image opacity |
|---|---|---|---|
| 1ms | 263×150 | on | 0 |
| 600ms | 263×150 | on | 0 |
| 3000ms | 263×150 | on | 0 |
| 21904ms (loaded) | 263×150 | off | fading to 1 |

The frame is already the right size in the first frame of the page, because the
image's header arrives in the first chunk and `opacity: 0` does not affect
layout — so there is no reflow when the image appears either.

The wrapper is added by script rather than in the layout because the excerpt is
generated from each entry's own markup, which this change must not touch. Every
rule is therefore written for both shapes — a bare image and a wrapped one — so
with JavaScript off the card looks exactly as it does now, only without the
shimmer. `prefers-reduced-motion` gets the plain plate with no sweep.

The author chose to keep the spotlight's intensity as it was, having seen
stronger variants side by side.

**Compact means the title too**, scoped to listings: `h1` from 32px to 22px,
card padding from `24px 28px` to `18px 20px`, `.read-more` from 14px to 12px.
Without this the card is a small thumbnail under a huge headline.

**Scope.** One shared rule for the five listing wrappers —
`.posts > .post`, `.attacks > .attack`, `.defenses > .defense`,
`.cultures > .culture`, `.memories > .memory` — never bare `article.post`,
which the article page also uses.

**Phones get five lines and one logo size** (my call): below 640px the text
column is roughly half as wide, and a 200px logo would leave a sliver for the
text.

**`:has()` is the one modern feature used**, to indent the text only when a
logo is actually there. Where it is unsupported, an image-less excerpt keeps
the full width and an excerpt with a logo has its first lines overlap the logo
— so the degradation is real but limited to engines older than 2023. The clamp
itself does not depend on it.

## What is left to the builder

- The fade's height: 1.1em was tested and reads well; anything up to ~1.4em is
  defensible.
- Whether the thumbnail gets the border and tint at all, or sits bare on the
  card.
- Verification: rebuild the preview harness (expanded layout + `npx sass`),
  check the five card types plus the two awkward cases — an excerpt shorter than
  the clamp, and an entry with no image — at 1400px, 800px and 390px.
