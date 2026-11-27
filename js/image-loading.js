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

    // The listings are served the thumbnail from images/thumbs/, written by
    // ./thumbs.sh. An entry added without running it has no thumbnail, and a
    // missing one must not leave a hole in the card: fall back to the original
    // the template kept in data-full. Only ever once, so a genuinely broken
    // image still settles instead of looping.
    function failed() {
      var full = img.getAttribute('data-full');
      if (full && !img.hasAttribute('data-fell-back')) {
        img.setAttribute('data-fell-back', '');
        img.src = full;
        return;
      }
      done();
    }

    img.addEventListener('load', done);
    img.addEventListener('error', failed);
  }
}());
