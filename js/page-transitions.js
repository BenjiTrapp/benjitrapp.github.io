(function () {
  var LEAVE_DURATION = 260; // must match CSS .page-leaving transition (ms)

  var prefersReducedMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // The entry animations live in style.scss and run from the first painted
  // frame. This file must not add a class that cancels them: an earlier
  // version set `body.page-loaded` about 7ms in, which replaced the running
  // fade with `opacity: 1` before anything had been painted, so the page
  // popped instead of fading. `page-loaded` is now set only once the fade has
  // finished, because the leave transition needs a painted value to animate
  // away from.
  function markLoaded() {
    document.body.classList.add('page-loaded');
  }

  if (prefersReducedMotion) {
    markLoaded();
  } else {
    var armed = true;
    var finish = function (e) {
      // Only the body's own fade, not an animation bubbling up from a card.
      if (e && e.target !== document.body) return;
      if (!armed) return;
      armed = false;
      markLoaded();
    };
    document.addEventListener('animationend', finish);
    // Belt and braces: if the animation never reports (hidden tab, an engine
    // that skipped it), the page must still become leavable.
    window.setTimeout(function () { finish(null); }, 1200);
  }

  // Below-the-fold content is still revealed on scroll. Unlike the entry
  // animation this may be assigned from script: these elements are off screen
  // when the class lands, so the step to the hidden state is never seen.
  function assignScrollReveal() {
    var main = document.getElementById('main');
    if (main) {
      var cards = main.querySelectorAll(
        '.posts > .post, .attacks > .attack, .defenses > .defense,' +
        '.cultures > .culture, .memories > .memory'
      );
      // The first four animate from CSS; the rest wait for the viewport.
      for (var i = 4; i < cards.length; i++) {
        cards[i].classList.add('scroll-reveal');
      }
    }

    var footer = document.querySelector('.wrapper-footer');
    if (footer) {
      footer.classList.add('scroll-reveal');
    }
  }

  function showEverything() {
    var els = document.querySelectorAll('.scroll-reveal');
    for (var i = 0; i < els.length; i++) {
      els[i].classList.add('visible');
    }
  }

  function initScrollReveal() {
    var scrollElements = document.querySelectorAll('.scroll-reveal');
    if (!scrollElements.length) return;

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      }, {
        threshold: 0.15,
        rootMargin: '0px 0px -50px 0px'
      });

      scrollElements.forEach(function (el) {
        observer.observe(el);
      });
    } else {
      showEverything();
    }
  }

  function start() {
    if (prefersReducedMotion) return;
    assignScrollReveal();
    initScrollReveal();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }

  // Fade out before leaving (internal navigation only)
  document.addEventListener('click', function (e) {
    var link = e.target.closest('a[href]');
    if (!link) return;

    var href = link.getAttribute('href');

    // Skip: external, hash-only, new-tab, or modifier-key combos
    if (link.hostname !== window.location.hostname) return;
    if (href.charAt(0) === '#') return;
    if (link.target === '_blank') return;
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;

    // No motion preference: navigate straight away, no artificial delay
    if (prefersReducedMotion) return;

    e.preventDefault();

    document.body.classList.add('page-loaded', 'page-leaving');

    setTimeout(function () {
      window.location.href = href;
    }, LEAVE_DURATION);
  });

  // Re-fade-in when navigating back via browser history (bfcache restore)
  window.addEventListener('pageshow', function (e) {
    if (e.persisted) {
      document.body.classList.remove('page-leaving');
      document.body.classList.add('page-loaded');
      showEverything();
    }
  });
}());
