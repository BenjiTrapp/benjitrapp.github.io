# Code blocks: line numbers, header bar, Synthwave '84

## Why

Code blocks are hard to read: Rouge emits `div.highlight > pre.highlight` and
`style.scss` styles both, so every block is a box inside a box with a 40px empty
strip on top. There are no line numbers, the background `#1c2128` barely stands
out from the category cards (`#381011` on attacks), and long lines run off to the
right without any hint. The model is r0bit.io (TaskHound part 2): a line-number
gutter, Synthwave '84 colours, a capped height. The copy button stays.

## Goals

- One box per block, with a header bar: language label left, wrap toggle and
  Copy right.
- Line-number gutter, not selectable and never included in the copied text.
- Synthwave '84 token colours inside the block (r0bit palette).
- Long lines scroll sideways by default; the wrap toggle switches the block to
  wrapping, with line numbers still aligned to their logical line.
- Blocks taller than ~500px scroll inside themselves.
- The header buttons (Copy, wrap) take the accent of the page's category:
  attack `#ff7b72`, defense `#79c0ff`, culture `#4fc08d`, memory/pensieve
  `#7ee787`, blog post `#17fe33`; anything else (e.g. `article.page`) Synthwave
  cyan `#36f9f6`.

## Non-goals

- No change to the ~2,900 fenced blocks in the content; it all happens in
  layout, CSS and JS.
- Inline `code` in running text stays as it is. *(my call: you didn't pick; it
  keeps the page's colour climate)*
- Mermaid diagrams (`<pre class="mermaid">`) stay untouched and must not be
  picked up by the new script. *(my call, same reason)*

## Approaches

1. **Keep Rouge, restructure on the client (chosen).** `js/code-copy.js` already
   wraps every block; it grows into building the header, the gutter and the wrap
   toggle around Rouge's existing token markup. CSS gets Synthwave token colours
   for Rouge's classes. No new dependency, all 30 languages Rouge handles today
   (nasm, spl, nim, yara …) keep working. Without JS the block still reads fine,
   just without numbers.
2. **Rouge's own `line_numbers` option in `_config.yml`.** Server-side, but it
   renders a `<table>` per block: copy and selection pick up the numbers,
   wrapping breaks the row alignment, and there is no header bar. Ruled out.
3. **Switch to Prism.js like r0bit.** Same look out of the box, but it adds a CDN
   dependency, highlights everything a second time in the browser, and Prism
   lacks several languages used here. Ruled out.

## Decided

- Variant B from the mockups: header bar + gutter.
- Palette: Synthwave '84 (`#1a1426` block, `#241b2f` header, `#150f20` gutter,
  `#495495` numbers/comments, `#ae81ff` keywords, `#36f9f6` strings,
  `#ff7edb` functions, `#f97e72` numbers/attributes, `#fede5d` variables).
- Long lines: scroll + wrap toggle per block.
- Max height ~500px, then scroll inside the block.
- Button accent per category, as listed above.
- Blocks without a language show a dimmed `text` label.

## Left to the builder

- Splitting Rouge's HTML into lines for the wrap mode: a token span can cross a
  line break (multi-line strings, block comments), so open spans have to be
  closed at the end of a line and reopened on the next.
- Copy must read the original text (e.g. kept from `code.textContent` before
  restructuring), never the gutter.
- Remove the old double-box rules (`.highlight` / `pre.highlight` padding-top
  40px, borders on both) and the light-theme leftovers in `_sass/_highlights.scss`
  that the new colours replace.
- Mobile: header and buttons must stay usable at 360px; hover-only states are
  not allowed.
- Check one post per category plus a raw `<pre>` page and a Mermaid page locally
  (`dev.sh`).
