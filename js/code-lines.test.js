const test = require('node:test');
const assert = require('node:assert/strict');
const { splitLines } = require('./code-lines.js');

test('flat spans stay on their line', () => {
  assert.deepEqual(
    splitLines('<span class="k">import</span> os\n<span class="k">import</span> sys\n'),
    ['<span class="k">import</span> os', '<span class="k">import</span> sys']
  );
});

test('multi-line span is reopened on the next line', () => {
  assert.deepEqual(
    splitLines('<span class="s">"""a\nb"""</span>\n'),
    ['<span class="s">"""a</span>', '<span class="s">b"""</span>']
  );
});

test('nested spans are reopened in order', () => {
  assert.deepEqual(
    splitLines('<span class="a"><span class="b">x\ny</span>z</span>\n'),
    ['<span class="a"><span class="b">x</span></span>', '<span class="a"><span class="b">y</span>z</span>']
  );
});

test('entities are kept intact', () => {
  assert.deepEqual(splitLines('a &lt; b &amp;&amp; c\n'), ['a &lt; b &amp;&amp; c']);
});

test('blank middle line is kept as an empty string', () => {
  assert.deepEqual(splitLines('a\n\nb\n'), ['a', '', 'b']);
});

test('trailing empty source line is kept, only the final newline is dropped', () => {
  assert.deepEqual(splitLines('a\n\n'), ['a', '']);
});

test('input without final newline keeps its last line', () => {
  assert.deepEqual(splitLines('a\nb'), ['a', 'b']);
});

test('span closing after the final newline adds no empty line', () => {
  assert.deepEqual(splitLines('<span class="s">a\n</span>'), ['<span class="s">a</span>']);
});

test('empty input yields one empty line', () => {
  assert.deepEqual(splitLines(''), ['']);
});

test('a stray "<" in text does not break the tokenizer', () => {
  assert.deepEqual(splitLines('a < b\n'), ['a < b']);
});
