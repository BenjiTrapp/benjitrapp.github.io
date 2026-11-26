# Design: compact listing cards — thumbnail beside clamped text

Date: 2026-11-26
Size: small change
Files under change: `style.scss` only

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
instead: `display: -webkit-box` with `-webkit-line-clamp`, the thumbnail
taken out of flow with `position: absolute` and the text indented past it with
`padding-left`. The whole excerpt stays one text block, inline markup included.
`max-height`, a whole multiple of the line height, rides along as the hard limit for any engine without
line-clamp.

**The cut shows an ellipsis, not a gradient.** The first implementation faded
the last line out to the card's colour through an `::after`. CSS cannot ask
whether anything overflowed, so that gradient also dimmed the last line of the
~22 image-less excerpts that were never cut, which made a complete sentence
look truncated. `-webkit-line-clamp`'s ellipsis only appears when text really
was removed. This is why the card's background does not need to be readable
from inside the paragraph, and why no `--card-bg` variable exists.

**The logo keeps the size its entry wrote.** Each entry carries its own
`height="…"` or `width="…"` on the leading image, and the listing honours it
rather than flattening everything to one number: eight sizes are in use across
the 101 entries that open with a logo — 150px (36×), 200px (35×), 120px (13×),
160px (8×), 140px (3×), 180px (2×), 110px and 100px (1× each), plus two
entries that write `width="200"`. `object-fit: contain` letterboxes each one
into its square so a non-square logo is never cropped.

Behind it sits a spotlight: a radial gradient in the area's own colour,
darkened towards the edges, read from a `--thumb-glow` variable set on each of
the five `article.*` rules (blog green, pensieve lime, culture teal, defense
blue, offense red). This is worth doing because **79 of the 103 excerpt logos
are PNGs with an alpha channel and 31 are not square**, so the light shows
through the artwork and in the letterbox bars instead of hiding behind it. The
selector is `> img[align="left"]:first-child`: narrow enough that a centred
hero banner and any future image placed after the text are left alone.

**Each logo size is paired with a line count.** The logo's height is reserved
with `min-height` on the very paragraph that `overflow: hidden` clips, so a
logo taller than the clamped text makes the box clip *lower* than line-clamp
cuts — and the next line peeks out from under the ellipsis. That is a real
defect, seen twice during this work: first with a 128px logo against three
lines, then while honouring the entries' own sizes. So every size gets the
smallest whole number of lines that is at least as tall as it:

| Logo | Lines | Text block | Slack |
|---:|---:|---:|---:|
| 200px | 7 | 214.2px | +14.2px |
| 180px | 6 | 183.6px | +3.6px |
| 160px | 6 | 183.6px | +23.6px |
| 150px | 5 | 153.0px | +3.0px |
| 140px | 5 | 153.0px | +13.0px |
| 120px | 4 | 122.4px | +2.4px |
| 110px | 4 | 122.4px | +12.4px |
| 100px | 4 | 122.4px | +22.4px |

A logo therefore comes with as much text beside it as it has room for. Where an
excerpt is shorter than that, the card simply has space to its right — the
author asked for the logo to win that trade.

**The size rules live above the mobile breakpoint only.** A 200px logo on a
390px phone leaves a sliver for the text, so phones use one size for all of
them: 96px with five lines. The size rules are scoped into
`@media screen and (min-width: 641px)` rather than overridden, because
`:has(> img[height="200"]:first-child)` outranks any later selector that does
not repeat the same `:has()` — the first attempt left the phone with a 200px
logo and a 112px indent, so the text ran underneath it.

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
