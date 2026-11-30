// Code blocks: header bar (language, wrap toggle, copy) and a line-number gutter
// around Rouge's output. Needs js/code-lines.js loaded first.
(function () {
  var ICONS = {
    copy: '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 010 1.5h-1.5a.25.25 0 00-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 00.25-.25v-1.5a.75.75 0 011.5 0v1.5A1.75 1.75 0 019.25 16h-7.5A1.75 1.75 0 010 14.25v-7.5z"/><path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0114.25 11h-7.5A1.75 1.75 0 015 9.25v-7.5zm1.75-.25a.25.25 0 00-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 00.25-.25v-7.5a.25.25 0 00-.25-.25h-7.5z"/></svg>',
    check: '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.78 4.22a.75.75 0 010 1.06l-7.25 7.25a.75.75 0 01-1.06 0L2.22 9.28a.75.75 0 011.06-1.06L6 10.94l6.72-6.72a.75.75 0 011.06 0z"/></svg>',
    error: '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M3.72 3.72a.75.75 0 011.06 0L8 6.94l3.22-3.22a.75.75 0 111.06 1.06L9.06 8l3.22 3.22a.75.75 0 11-1.06 1.06L8 9.06l-3.22 3.22a.75.75 0 01-1.06-1.06L6.94 8 3.72 4.78a.75.75 0 010-1.06z"/></svg>',
    wrap: '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M1.75 3h12.5a.75.75 0 010 1.5H1.75a.75.75 0 010-1.5zm0 4h10a2.75 2.75 0 010 5.5H9.56l.72.72a.75.75 0 11-1.06 1.06l-2-2a.75.75 0 010-1.06l2-2a.75.75 0 111.06 1.06l-.72.72h2.19a1.25 1.25 0 000-2.5h-10a.75.75 0 010-1.5zm0 4h3.5a.75.75 0 010 1.5h-3.5a.75.75 0 010-1.5z"/></svg>',
    unfold: '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="m8.177.677 2.896 2.896a.25.25 0 0 1-.177.427H8.75v1.25a.75.75 0 0 1-1.5 0V4H5.104a.25.25 0 0 1-.177-.427L7.823.677a.25.25 0 0 1 .354 0ZM7.25 10.75a.75.75 0 0 1 1.5 0V12h2.146a.25.25 0 0 1 .177.427l-2.896 2.896a.25.25 0 0 1-.354 0l-2.896-2.896A.25.25 0 0 1 5.104 12H7.25v-1.25Zm-5-2a.75.75 0 0 0 0-1.5h-.5a.75.75 0 0 0 0 1.5h.5ZM6 8a.75.75 0 0 1-.75.75h-.5a.75.75 0 0 1 0-1.5h.5A.75.75 0 0 1 6 8Zm2.25.75a.75.75 0 0 0 0-1.5h-.5a.75.75 0 0 0 0 1.5h.5ZM12 8a.75.75 0 0 1-.75.75h-.5a.75.75 0 0 1 0-1.5h.5A.75.75 0 0 1 12 8Zm2.25.75a.75.75 0 0 0 0-1.5h-.5a.75.75 0 0 0 0 1.5h.5Z"/></svg>',
    fold: '<svg viewBox="0 0 16 16" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M10.896 2H8.75V.75a.75.75 0 0 0-1.5 0V2H5.104a.25.25 0 0 0-.177.427l2.896 2.896a.25.25 0 0 0 .354 0l2.896-2.896A.25.25 0 0 0 10.896 2ZM8.75 15.25a.75.75 0 0 1-1.5 0V14H5.104a.25.25 0 0 1-.177-.427l2.896-2.896a.25.25 0 0 1 .354 0l2.896 2.896a.25.25 0 0 1-.177.427H8.75v1.25Zm-6.5-6.5a.75.75 0 0 0 0-1.5h-.5a.75.75 0 0 0 0 1.5h.5ZM6 8a.75.75 0 0 1-.75.75h-.5a.75.75 0 0 1 0-1.5h.5A.75.75 0 0 1 6 8Zm2.25.75a.75.75 0 0 0 0-1.5h-.5a.75.75 0 0 0 0 1.5h.5ZM12 8a.75.75 0 0 1-.75.75h-.5a.75.75 0 0 1 0-1.5h.5A.75.75 0 0 1 12 8Zm2.25.75a.75.75 0 0 0 0-1.5h-.5a.75.75 0 0 0 0 1.5h.5Z"/></svg>'
  };

  function languageOf(pre) {
    var holder = pre.closest('[class*="language-"]');
    var match = holder && holder.className.match(/(?:^|\s)language-([\w+#-]+)/);
    var lang = match ? match[1] : 'plaintext';
    return lang === 'plaintext' ? '' : lang;
  }

  function copyButton(text) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-code-button';
    button.setAttribute('aria-label', 'Copy code');

    function show(icon, label) {
      button.innerHTML = ICONS[icon] + '<span>' + label + '</span>';
    }
    show('copy', 'Copy');

    var timer;
    function settle(icon, label, cls) {
      show(icon, label);
      if (cls) button.classList.add(cls);
      clearTimeout(timer);
      timer = setTimeout(function () {
        show('copy', 'Copy');
        button.classList.remove('copied', 'failed');
      }, 2000);
    }

    button.addEventListener('click', function () {
      var ok = function () { settle('check', 'Copied!', 'copied'); };
      var fail = function (err) {
        if (fallbackCopy(text)) return ok();
        if (err) console.error('Failed to copy code: ', err);
        settle('error', 'Error', 'failed');
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(ok, fail);
      } else {
        fail();
      }
    });
    return button;
  }

  function fallbackCopy(text) {
    var area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.top = '-1000px';
    document.body.appendChild(area);
    area.select();
    var done = false;
    try {
      done = document.execCommand('copy');
    } catch (e) {
      done = false;
    }
    document.body.removeChild(area);
    return done;
  }

  function wrapButton(block) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-block__wrap';
    button.title = 'Zeilen umbrechen';
    button.setAttribute('aria-label', 'Zeilen umbrechen');
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = ICONS.wrap;
    button.addEventListener('click', function () {
      var on = block.classList.toggle('is-wrapped');
      button.setAttribute('aria-pressed', String(on));
    });
    return button;
  }

  // Only blocks taller than the 500px cap get the button; it hides again when
  // a block fits, e.g. after turning wrapping off.
  function expandButton(block, pre) {
    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'code-block__expand';
    button.hidden = true;

    function render(open) {
      var label = open ? 'Collapse' : 'Expand';
      button.innerHTML = ICONS[open ? 'fold' : 'unfold'] + '<span>' + label + '</span>';
      button.title = open ? 'Code einklappen' : 'Code in voller Länge anzeigen';
      button.setAttribute('aria-expanded', String(open));
    }
    render(false);

    button.addEventListener('click', function () {
      var open = block.classList.toggle('is-expanded');
      render(open);
      if (!open && block.getBoundingClientRect().top < 0) {
        block.scrollIntoView({ block: 'start', behavior: 'instant' });
      }
    });

    function update() {
      if (block.classList.contains('is-expanded')) return;
      button.hidden = pre.scrollHeight <= pre.clientHeight + 1;
    }

    if (window.ResizeObserver) {
      new ResizeObserver(update).observe(pre.querySelector('code') || pre);
    }
    window.addEventListener('load', update);
    return { button: button, update: update };
  }

  function numberLines(code) {
    var lines = window.CodeLines.splitLines(code.innerHTML);
    var html = '';
    for (var i = 0; i < lines.length; i++) {
      html += '<span class="code-block__ln" aria-hidden="true"></span>' +
              '<span class="code-block__lc">' + (lines[i] || ' ') + '</span>';
    }
    code.innerHTML = html;
  }

  function enhance(pre) {
    var highlight = pre.parentElement;
    var code = pre.querySelector('code') || pre;
    var text = code.textContent.replace(/\n$/, '');
    var lang = languageOf(pre);

    var block = document.createElement('div');
    block.className = 'code-block' + (lang ? '' : ' is-plain');
    block.dataset.lang = lang || 'text';

    var bar = document.createElement('div');
    bar.className = 'code-block__bar';
    var label = document.createElement('span');
    label.className = 'code-block__lang';
    label.textContent = lang || 'text';
    bar.appendChild(label);
    var expand = expandButton(block, pre);
    bar.appendChild(expand.button);
    bar.appendChild(wrapButton(block));
    bar.appendChild(copyButton(text));

    numberLines(code);
    pre.dataset.enhanced = 'true';

    highlight.parentNode.insertBefore(block, highlight);
    block.appendChild(bar);
    block.appendChild(highlight);
    expand.update();
  }

  function enhanceAll() {
    if (!window.CodeLines) return;
    var blocks = document.querySelectorAll('div.highlight > pre.highlight');
    for (var i = 0; i < blocks.length; i++) {
      var pre = blocks[i];
      if (pre.dataset.enhanced || pre.closest('.code-block')) continue;
      enhance(pre);
    }
  }

  window.enhanceCodeBlocks = enhanceAll;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', enhanceAll);
  } else {
    enhanceAll();
  }
})();
