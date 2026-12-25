(() => {
  const button = document.querySelector('.benji-about .signature button');
  const image = button.querySelector('img');
  const still = document.createElement('canvas');
  still.setAttribute('aria-hidden', 'true');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  function setPaused(paused) {
    if (paused) {
      still.getContext('2d').drawImage(image, 0, 0, still.width, still.height);
    }
    button.replaceChildren(paused ? still : image);
    button.classList.toggle('paused', paused);
    button.title = paused ? 'Play animation' : 'Pause animation';
    button.setAttribute('aria-label', button.title);
  }
  function start() {
    still.width = image.naturalWidth;
    still.height = image.naturalHeight;
    setPaused(reduced.matches);
    button.addEventListener('click', () => setPaused(!button.contains(still)));
    reduced.addEventListener('change', () => setPaused(reduced.matches));
  }
  if (image.complete && image.naturalWidth) start();
  else image.addEventListener('load', start, {once:true});
})();
