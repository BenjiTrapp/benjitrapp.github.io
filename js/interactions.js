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
  const code = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft',
    'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
  let position = 0;
  let session;

  function stop() {
    position = 0;
    session?.abort();
    session = null;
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
    if (key === code[position]) {
      position++;
    } else {
      position = key === 'ArrowUp' ? (position === 2 ? 2 : 1) : 0;
    }
    // Leave normal arrow-key scrolling alone until the distinctive sequence.
    if (position >= 3) event.preventDefault();
    if (position !== code.length) return;
    position = 0;
    session = new AbortController();
    const { signal } = session;
    import('./laser-raccoon.js').then(module => module.start(signal)).catch(error => {
      if (signal.aborted) return;
      stop();
      console.warn('Could not load the laser raccoon', error);
    });
  });
})();
