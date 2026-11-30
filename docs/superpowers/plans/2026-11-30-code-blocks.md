# Code Blocks Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rouge code blocks get a header bar (language, wrap toggle, Copy), a sticky line-number gutter, Synthwave '84 colours, a 500px height cap and a category-coloured button accent.

**Architecture:** Rouge keeps highlighting at build time. `js/code-copy.js` rewrites each block's `<code>` into a two-column CSS grid of line-number and line cells (one structure serves both scroll and wrap mode; wrap only flips `white-space`). Splitting Rouge HTML into lines is a pure string function, tested in Node. All styling sits in one SCSS section at the bottom of `style.scss`.

**Tech Stack:** Jekyll/Rouge (GitHub Pages, no Gemfile locally), SCSS verified with `npx sass`, vanilla JS tested with `node --test`, visual check through a static fixture page in the browser panel.

**Spec:** `docs/superpowers/specs/2026-11-30-code-blocks-design.md`

## Global Constraints

- Palette: block `#1a1426`, header `#241b2f`, gutter `#150f20`, borders `#2a2139`/`#332a45`, text `#e0d3f5`, numbers/comments `#495495`, keywords `#ae81ff`, strings `#36f9f6`, functions `#ff7edb`, numbers/attributes `#f97e72`, variables `#fede5d`, language label `#b893ce`.
- Accent per article: attack `#ff7b72`, defense `#79c0ff`, culture `#4fc08d`, memory `#7ee787`, post `#17fe33`, otherwise `#36f9f6`.
- Max body height `500px`. Default is horizontal scroll; wrap is per block.
- Unlabelled blocks (`language-plaintext`) show `text`, dimmed.
- Inline `code` and `<pre class="mermaid">` stay untouched. No content files change.
- No hover-only controls; usable at 360px.

## Review Focus

1. A multi-line Rouge token (docstring, block comment): every line must keep its colour. Tested in Task 1 (`multi-line span is reopened`).
2. Copy must return the exact original source, without line numbers and without an extra trailing newline. Tested in Task 1 (`textOf`) and checked in Task 3.
3. HTML entities (`&lt;`, `&amp;`) must not be split or double-escaped. Tested in Task 1.
4. A block with a trailing empty line in the source keeps that line; only Rouge's final `\n` is dropped. Tested in Task 1.
5. The script running twice (page transitions) must not wrap a block twice. Guarded by a `data-enhanced` attribute, checked in Task 3.

---

### Task 1: Line splitter (pure, tested)

**Files:**
- Create: `js/code-lines.js` (UMD-ish: assigns `window.CodeLines` in the browser, `module.exports` in Node)
- Test: `js/code-lines.test.js`

**Interfaces:**
- Produces: `CodeLines.splitLines(html: string) -> string[]` — one balanced HTML fragment per line; open spans are closed at `\n` and reopened on the next line; a single trailing `\n` produces no extra line.

- [ ] Step 1: tests for: flat spans (`<span class="k">import</span> os\n` → `['<span class="k">import</span> os']`), multi-line span (`<span class="s">"""a\nb"""</span>` → `['<span class="s">"""a</span>', '<span class="s">b"""</span>']`), nested spans reopened in order, entities kept (`a &lt; b`), blank middle line kept as `''`, trailing empty source line kept (`a\n\n` → `['a', '']`), empty input → `['']`.
- [ ] Step 2: `node --test js/code-lines.test.js` → FAIL (module missing).
- [ ] Step 3: implement with one tokenizer regex `/<span\b[^>]*>|<\/span>|[^<]+|</g` and a stack of open tags.
- [ ] Step 4: `node --test js/code-lines.test.js` → all pass.
- [ ] Step 5: commit.

### Task 2: Block enhancer

**Files:**
- Modify: `js/code-copy.js` (rewrite)
- Modify: `_layouts/default.html:70` (load `code-lines.js` before `code-copy.js`)

**Interfaces:**
- Consumes: `CodeLines.splitLines`.
- Produces DOM per block, replacing the old `.highlight-wrapper`:
  `div.code-block[data-lang]` > `div.code-block__bar` (`span.code-block__lang`, `button.code-block__wrap[aria-pressed]`, `button.copy-code-button`) + the original `div.highlight` whose `code` holds `span.code-block__ln` / `span.code-block__lc` pairs.

- [ ] Step 1: select `div.highlight > pre.highlight`, skip if `.closest('.code-block')` or `pre.dataset.enhanced`; lang from the nearest `[class*="language-"]` ancestor (`plaintext` → `text`, class `is-plain`).
- [ ] Step 2: store `code.textContent` minus one trailing `\n` as the copy source before rewriting.
- [ ] Step 3: keep the existing Copy/Copied!/Error feedback and SVGs; wrap toggle flips `.is-wrapped` on `.code-block` and `aria-pressed`, label `Zeilen umbrechen` via `aria-label`/`title`.
- [ ] Step 4: commit.

### Task 3: Styles + fixture check

**Files:**
- Modify: `style.scss:1530-1671` (replace old wrapper/button/highlight/token rules with the new section), `style.scss:224-317` (add `--code-accent` to `article.post/.memory/.culture/.defense/.attack`)
- Delete: `_sass/_highlights.scss` and its `@import` (light Solarized leftovers, fully overridden)
- Create (temp, not committed): fixture `index.html` under `$TMPDIR/opencode/codeblocks/` with real kramdown/Rouge markup for python (incl. docstring + long line), powershell, plaintext, one per article class, plus one Mermaid `<pre>`.

- [ ] Step 1: `.code-block` box, bar, `.highlight` reset (no padding-top, single border), grid `code { display:grid; grid-template-columns:auto minmax(0,1fr) }`, gutter cells `position:sticky; left:0`, body `max-height:500px; overflow:auto`, `.is-wrapped` → `pre-wrap` + `overflow-wrap:anywhere`, buttons coloured from `--code-accent` via `color-mix`.
- [ ] Step 2: token colours for Rouge classes in the Synthwave palette.
- [ ] Step 3: `npx --yes sass` compile (front matter stripped) → no errors.
- [ ] Step 4: open fixture in browser panel: numbers align in both modes, gutter sticks while scrolling sideways, Copy pastes the clean source, Mermaid untouched, running enhance twice adds nothing, 360px width usable.
- [ ] Step 5: commit.
