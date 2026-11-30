// Listing thumbnails: show a shimmer where the image will be, and reveal the
// image only once it has fully decoded.
//
// Without this the browser paints a large excerpt image line by line from the
// top — visible for seconds on the 2 MB screenshots in this repo. The image is
// held at `opacity: 0` by the stylesheet until its frame gets `is-loaded`, so
// the half-painted state is never on screen.
//
// The frame is added here rather than in the layout because the excerpt is
// generated from each entry's own markup, which this code must not touch. With
// JavaScript off the stylesheet styles the bare image instead, and the only
// thing missing is the shimmer.
(function () {
  var LISTINGS = ['.posts', '.attacks', '.defenses', '.cultures', '.memories'];
  var selector = LISTINGS.map(function (l) {
    return l + ' > article > .entry > p:first-of-type > img[align="left"]:first-child';
  }).join(', ');

  // The listings are served the thumbnail from images/thumbs/, written by
  // ./thumbs.sh. An entry added without running it has no thumbnail, and a
  // missing one must not leave a hole in the card: fall back to the original
  // the template kept in data-full. That covers every excerpt image, centred
  // banners included, not only the framed logos. A 404 can arrive before this
  // script runs, so an image that has already failed is switched right away.
  // Only ever once, so a genuinely broken image still settles.
  var thumbs = document.querySelectorAll(LISTINGS.map(function (l) {
    return l + ' img[data-full]';
  }).join(', '));
  for (var t = 0; t < thumbs.length; t++) {
    watchFallback(thumbs[t]);
  }

  function fallBack(img) {
    if (img.hasAttribute('data-fell-back')) return false;
    img.setAttribute('data-fell-back', '');
    img.src = img.getAttribute('data-full');
    return true;
  }

  function watchFallback(img) {
    if (img.complete && !img.naturalWidth) {
      fallBack(img);
      return;
    }
    img.addEventListener('error', function onError() {
      if (!fallBack(img)) img.removeEventListener('error', onError);
    });
  }

  var images = document.querySelectorAll(selector);
  if (!images.length) return;

  var reduced = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  for (var i = 0; i < images.length; i++) {
    frame(images[i]);
  }

  function frame(img) {
    var span = document.createElement('span');
    span.className = 'thumb-frame';
    img.parentNode.insertBefore(span, img);
    span.appendChild(img);

    // A cached image is already decoded; reveal it without a flash of shimmer.
    if (img.complete && img.naturalWidth) {
      span.classList.add('is-loaded', 'was-cached');
      return;
    }

    if (reduced) span.classList.add('no-shimmer');

    function done() {
      span.classList.add('is-loaded');
      img.removeEventListener('load', done);
      img.removeEventListener('error', failed);
    }

    // The fallback above runs first and sets a new src, which makes the image
    // incomplete again; a failure that leaves it complete is final.
    function failed() {
      if (img.complete) done();
    }

    img.addEventListener('load', done);
    img.addEventListener('error', failed);
  }
}());
