(() => {
  const tiles = '.posts > article, .attacks > article, .defenses > article, ' +
    '.cultures > article, .memories > article, .benji-about .card';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');

  // Delegate real clicks so scrolling never opens a post. Leave controls,
  // selected text and links inside the excerpt to the browser.
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey) return;
    const target = event.target;
    const card = target.closest(tiles);
    if (!card || target.isContentEditable ||
        target.closest('button,input,textarea,select,label,summary,audio,video,[role="button"]')) return;

    const link = target.closest('a');
    const articleLink = card.querySelector('a.read-more[href]');
    if (!articleLink || (link && link.href !== articleLink.href)) return;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && selection.containsNode(card, true)) return;

    // Forward only the empty areas. The real link uses the normal page fade,
    // or immediate navigation with reduced motion. Do not pulse twice.
    if (event.isTrusted && !reduced.matches && !card.matches('.memory')) {
      pulse(card, event);
    }
    if (!link) articleLink.click();
  });

  function pulse(card, event) {
    const rect = card.getBoundingClientRect();
    const flash = document.createElement('span');
    flash.className = 'tile-pulse';
    flash.setAttribute('aria-hidden', 'true');
    if (event.detail) {
      flash.style.setProperty('--x', event.clientX - rect.left + card.scrollLeft + 'px');
      flash.style.setProperty('--y', event.clientY - rect.top + card.scrollTop + 'px');
    }
    card.querySelector('.tile-pulse')?.remove();
    card.append(flash);
    flash.addEventListener('animationend', () => flash.remove(), {once:true});
    flash.addEventListener('animationcancel', () => flash.remove(), {once:true});
  }

  // Only article pages get heading links, never excerpts or the About card.
  const article = document.querySelector('#main > article:not(.page)');
  if (!article) return;
  // Wide tables scroll independently, keeping the rest of the article in place.
  for (const table of article.querySelectorAll('.entry > table')) {
    const scroller = document.createElement('div');
    scroller.className = 'table-scroll';
    table.before(scroller);
    scroller.append(table);
  }

  const top = document.createElement('a');
  top.href = '#top';
  top.className = 'back-to-top';
  top.textContent = 'Back to top ↑';
  article.append(top);

  for (const heading of article.querySelectorAll('.entry :is(h2,h3,h4)[id]')) {
    if (!heading.id) continue;
    const link = document.createElement('a');
    const label = 'Copy link to ' + heading.textContent.trim();
    link.href = '#' + encodeURIComponent(heading.id);
    link.className = 'heading-link';
    link.setAttribute('aria-label', label);
    link.title = label;
    let timer;
    link.addEventListener('click', async event => {
      if (!navigator.clipboard || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      try {
        await navigator.clipboard.writeText(link.href);
        link.classList.add('is-copied');
        link.setAttribute('aria-label', 'Link copied');
        clearTimeout(timer);
        timer = setTimeout(() => {
          link.classList.remove('is-copied');
          link.setAttribute('aria-label', label);
        }, 1700);
      } catch {
        // With clipboard permission denied the URL is still usable in the address bar.
        location.hash = link.hash;
      }
    });
    heading.append(link);
  }
})();

// Load the Easter egg only after the Konami code. Keep the two headers and
// the article navigation independent of the animation.
(() => {
  const version = new URL(document.currentScript.src).search;
  const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft',
    'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let position = 0;
  let session;

  const menu = document.querySelector('.menu-toggle');
  const nav = document.getElementById('main-nav');
  let sheet;
  let holdTimer;
  let finishTimer;
  let origin;
  let suppressClick = false;
  const exit = document.createElement('button');
  exit.type = 'button';
  exit.className = 'laser-exit';
  exit.textContent = 'Turn off lasers';
  exit.addEventListener('click', stop);

  function closeMenu() {
    nav?.classList.remove('nav-open');
    menu?.classList.remove('active');
    menu?.setAttribute('aria-expanded', 'false');
  }

  function cancelHold() {
    clearTimeout(holdTimer);
    origin = null;
    menu?.classList.remove('konami-hold');
  }

  function dismiss() {
    clearTimeout(finishTimer);
    if (sheet?.open) sheet.close();
    position = 0;
  }

  function stop() {
    cancelHold();
    dismiss();
    if (session) closeMenu();
    session?.abort();
    session = null;
    exit.remove();
  }

  function activate() {
    if (session) return;
    session = new AbortController();
    const { signal } = session;

    // Unlock sound during the last key or tap, before the controller delay.
    let audio;
    try {
      audio = new AudioContext();
      audio.resume().catch(() => {});
      signal.addEventListener('abort', () => audio.close().catch(() => {}), { once: true });
    } catch {
      // The canvas also works when the browser has disabled Web Audio.
    }

    function launch() {
      dismiss();
      if (nav) nav.append(exit);
      import('./laser-raccoon.js' + version).then(module => module.start(signal, audio)).catch(error => {
        if (signal.aborted) return;
        stop();
        console.warn('Could not load the laser raccoon', error);
      });
    }
    if (sheet?.open) finishTimer = setTimeout(launch, 200);
    else launch();
  }

  const symbols = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', a: 'A', b: 'B' };

  function render(miss = false) {
    sheet.querySelectorAll('.slots i').forEach((lamp, i) => {
      lamp.textContent = i < position ? symbols[code[i]] : i === position ? '_' : '·';
      lamp.className = i < position ? 'ok' : i === position ? 'next' : '';
    });
    const status = sheet.querySelector('.feedback');
    status.classList.toggle('wrong', miss);
    status.textContent = miss ? 'Try again' : position === code.length ? 'Unlocked!' : 'Enter code';
    sheet.querySelector('.count').textContent = String(position).padStart(2, '0') + ' / ' + code.length;
  }

  // Touch and keyboard share the same sequence, including overlapping starts.
  function press(key) {
    if (position === code.length || session) return;
    const miss = key !== code[position];
    if (!miss) position++;
    else position = key === 'ArrowUp' ? (position === 2 ? 2 : 1) : 0;
    if (sheet?.open) render(miss);
    if (position === code.length) activate();
  }

  function openPad() {
    closeMenu();
    if (session) return stop();
    position = 0;
    if (!sheet) {
      sheet = document.createElement('dialog');
      sheet.className = 'konami-pad';
      sheet.setAttribute('aria-label', 'Konami controller');
      sheet.innerHTML = `
        <div class="bar"><strong><b>$</b> konami</strong><button type="button" class="close" aria-label="Close">×</button></div>
        <div class="slots" aria-hidden="true"></div>
        <div class="pad">
          <div class="cross"><div class="center"></div></div>
          <div class="ab">
            <button type="button" data-key="b"><span>B</span></button>
            <button type="button" data-key="a"><span>A</span></button>
          </div>
        </div>
        <div class="status" role="status"><span class="feedback"></span><span class="count"></span></div>`;
      const slots = sheet.querySelector('.slots');
      code.forEach(() => slots.append(document.createElement('i')));
      const cross = sheet.querySelector('.cross');
      for (const [direction, row, column, angle] of [
        ['Up', 1, 2, 0], ['Left', 2, 1, -90], ['Right', 2, 3, 90], ['Down', 3, 2, 180]
      ]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.key = 'Arrow' + direction;
        button.setAttribute('aria-label', direction);
        button.style.gridArea = row + ' / ' + column;
        button.innerHTML = `<svg style="transform:rotate(${angle}deg)" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M5 11 12 4 19 11M12 5V20" fill="none" stroke="#e4f2ff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        cross.append(button);
      }
      sheet.querySelector('.pad').addEventListener('click', event => {
        const key = event.target.closest('[data-key]')?.dataset.key;
        if (key) press(key);
      });
      sheet.querySelector('.close').addEventListener('click', stop);
      sheet.addEventListener('cancel', stop);
      sheet.addEventListener('pointerdown', event => {
        if (event.target === sheet && event.clientY < sheet.getBoundingClientRect().top) stop();
      });
      document.body.append(sheet);
    }
    render();
    sheet.showModal();
  }

  if (menu && 'showModal' in document.createElement('dialog')) {
    menu.insertAdjacentHTML('beforeend', '<svg class="hold-ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" /></svg>');
    menu.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      suppressClick = false;
      origin = [event.clientX, event.clientY];
      menu.setPointerCapture(event.pointerId);
      menu.classList.add('konami-hold');
      holdTimer = setTimeout(() => {
        suppressClick = true;
        cancelHold();
        openPad();
      }, 800);
    });
    menu.addEventListener('pointermove', event => {
      if (origin && Math.hypot(event.clientX - origin[0], event.clientY - origin[1]) > 16) {
        suppressClick = true;
        cancelHold();
      }
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      menu.addEventListener(type, cancelHold);
    }
    menu.addEventListener('contextmenu', event => event.preventDefault());
    // Consume only the synthetic click following a hold or cancelled gesture.
    menu.addEventListener('click', event => {
      if (suppressClick && event.detail) {
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
    window.addEventListener('blur', cancelHold);
  }

  window.addEventListener('pagehide', stop);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') return stop();
    if (session || event.repeat) return;
    if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey ||
        event.metaKey || event.target.isContentEditable ||
        event.target.closest?.('input, textarea, select, [role="textbox"]')) {
      position = 0;
      return;
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
    if (sheet?.open && !Object.hasOwn(symbols, key)) return;
    press(key);
    if (position >= 3 || sheet?.open) event.preventDefault();
  });
})();
