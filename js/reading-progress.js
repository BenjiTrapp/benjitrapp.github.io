// Reading progress bar. Every `.reading-progress` on the page is driven from
// one throttled scroll handler: the one in the pinned smartphone header, and
// the one in the compact masthead that covers every wider screen. The compact
// masthead's own visibility rides along in the same update, so both jobs share
// a single scroll listener. A track that CSS has hidden measures zero width,
// which is what makes its scrubber inert without this file knowing about
// breakpoints.
(function () {
  var bars = document.querySelectorAll('.reading-progress > span');
  if (!bars.length) return;

  var tracks = document.querySelectorAll('.reading-progress');
  var compact = document.querySelector('.compact-masthead');
  var masthead = document.querySelector('.wrapper-masthead');

  // The compact masthead takes over once the real header is out of the way.
  // It is released a little later than it appears, so scrolling back and
  // forth across the edge cannot flicker it.
  var HYSTERESIS = 24;
  var threshold = masthead ? masthead.offsetHeight : 0;
  var pinned = false;
  var ticking = false;

  function setPinned(next) {
    if (next === pinned) return;
    pinned = next;
    if (next) {
      compact.classList.add('is-visible');
      compact.setAttribute('aria-hidden', 'false');
    } else {
      compact.classList.remove('is-visible');
      compact.setAttribute('aria-hidden', 'true');
    }
  }

  function update() {
    var doc = document.documentElement;
    var scrollTop = doc.scrollTop || document.body.scrollTop || 0;
    var height = doc.scrollHeight - doc.clientHeight;
    var pct = height > 0 ? (scrollTop / height) * 100 : 0;
    if (pct < 0) pct = 0;
    if (pct > 100) pct = 100;
    for (var i = 0; i < bars.length; i++) {
      bars[i].style.width = pct + '%';
    }

    if (compact && masthead) {
      if (scrollTop > threshold) setPinned(true);
      else if (scrollTop < threshold - HYSTERESIS) setPinned(false);
    }

    ticking = false;
  }

  function onScroll() {
    if (!ticking) {
      window.requestAnimationFrame(update);
      ticking = true;
    }
  }

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () {
    if (masthead) threshold = masthead.offsetHeight;
    onScroll();
  });
  update();

  // Scrubbing: tap or drag along a bar to jump to that point in the page.
  // Each track keeps its own drag state, so two of them cannot fight.
  function attachScrub(track) {
    var dragging = false;

    function scrubTo(clientX) {
      var rect = track.getBoundingClientRect();
      if (rect.width <= 0) return; // hidden at this breakpoint
      var frac = (clientX - rect.left) / rect.width;
      if (frac < 0) frac = 0;
      if (frac > 1) frac = 1;
      var doc = document.documentElement;
      var height = doc.scrollHeight - doc.clientHeight;
      // behavior:'instant' overrides the page's `scroll-behavior: smooth`, so the
      // scrub tracks the finger immediately instead of animating behind it.
      window.scrollTo({ top: frac * height, behavior: 'instant' });
      update();
    }

    track.addEventListener('pointerdown', function (e) {
      dragging = true;
      if (track.setPointerCapture) {
        try { track.setPointerCapture(e.pointerId); } catch (err) {}
      }
      scrubTo(e.clientX);
      e.preventDefault();
    });

    track.addEventListener('pointermove', function (e) {
      if (dragging) scrubTo(e.clientX);
    });

    function endDrag() { dragging = false; }
    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);
  }

  for (var t = 0; t < tracks.length; t++) {
    attachScrub(tracks[t]);
  }
}());
