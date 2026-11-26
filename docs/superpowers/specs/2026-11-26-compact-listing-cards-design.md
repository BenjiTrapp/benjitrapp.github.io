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

## Approaches

Four were mocked up against the real markup and the real logos:

| Approach | Trade-off |
|---|---|
| Leave it | Costs nothing, keeps the ragged step and the mismatched heights. |
| **A — two columns** | Logo and text as separate columns, nothing wraps under. Honest and minimal, but cards stay as tall as the excerpt, so the list stays long. |
| **B — logo above the text** | Calmest, identical on phones, no text edges at all — but every card grows by the logo's height. |
| **C — compact card** (chosen) | 76px thumbnail, smaller title, text cut after three lines. Turns the listings into something scannable; the full intro is then only in the article. |

Chosen by the author from the interactive mockup: **C**.

## The how, as decided

**The clamp has to sit on the paragraph.** The text after the image is a bare
text node. Under `display: flex` it becomes an *anonymous* flex item, and
anonymous boxes cannot be selected, so `-webkit-line-clamp` has nothing to
attach to. Instead the paragraph itself gets `max-height` at an exact multiple
of its line box (3 lines) plus `overflow: hidden`, which cuts between lines
rather than through one. Verified against the real markup shape, not against the
mockup's convenience wrapper.

**Two columns via flex.** `.entry > p:first-of-type { display: flex; gap: 16px;
align-items: flex-start }` makes the image one item and the text the other, so
nothing wraps under the logo. `float: none !important` is needed to beat the
`align` attribute's presentational float.

**The thumbnail is normalised**, 76×76 with `object-fit: contain`, a faint
border, small padding and a dark tint behind it. The authors' 80–200px heights
stop mattering, and non-square logos are letterboxed rather than cropped.

**The fade is an `::after`, confined to the text column.** A `mask-image` on the
paragraph was tried first and rejected: it fades the logo too, which is plainly
visible on a card whose excerpt is shorter than the clamp. The replacement is an
absolutely positioned `::after` with `linear-gradient(transparent,
var(--card-bg))`, `left: 92px` when the paragraph has an image
(`p:has(> img)`), `left: 0` when it does not. `--card-bg` is a new variable set
on each of the five `article.*` rules beside their existing
`background-color`, so each card type fades to its own colour.

**Compact means the title too**, scoped to listings: `h1` from 32px to 22px,
card padding from `24px 28px` to `18px 20px`, `.read-more` from 14px to 12px.
Without this the card is a small thumbnail under a huge headline.

**Scope.** One shared rule for the five listing wrappers —
`.posts > .post`, `.attacks > .attack`, `.defenses > .defense`,
`.cultures > .culture`, `.memories > .memory` — never bare `article.post`,
which the article page also uses.

**Phones get five lines, not three** (my call): below 640px the text column is
roughly half as wide, so three lines carry about twelve words. The thumbnail
drops to 64px there.

**`:has()` is the one modern feature used.** Where it is unsupported the fade
starts at the paragraph's left edge and clips the thumbnail's bottom edge —
cosmetic, and the clamp and the two columns still work.

## What is left to the builder

- The fade's height: 1.1em was tested and reads well; anything up to ~1.4em is
  defensible.
- Whether the thumbnail gets the border and tint at all, or sits bare on the
  card.
- Verification: rebuild the preview harness (expanded layout + `npx sass`),
  check the five card types plus the two awkward cases — an excerpt shorter than
  the clamp, and an entry with no image — at 1400px, 800px and 390px.
