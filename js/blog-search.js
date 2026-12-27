(() => {
  const box = document.querySelector('.blog-search');
  const input = box.querySelector('input');
  const panel = box.querySelector('.search-panel');
  const filters = box.querySelector('.filters');
  const status = box.querySelector('.search-status');
  const results = box.querySelector('ul');
  const more = box.querySelector('.more-results');
  const expanded = box.hasAttribute('data-expanded');
  const pageSize = 8;
  let section = 'All';
  let posts;
  let loading = false;
  let matches = [];

  function appendPage() {
    const start = results.childElementCount;
    for (const post of matches.slice(start, start + pageSize)) {
      const row = document.createElement('li');
      const link = document.createElement('a');
      const label = document.createElement('small');
      label.textContent = post.section;
      link.href = post.url;
      if (post.thumb) {
        const image = new Image(60, 48);
        image.alt = '';
        image.loading = 'lazy';
        image.onerror = () => image.remove();
        image.src = post.thumb;
        link.append(image);
      }
      const text = document.createElement('span');
      link.append(text);
      text.append(label);
      const query = input.value.trim().toLowerCase();
      const pos = query ? post.key.indexOf(query) : -1;
      if (pos < 0) {
        text.append(post.title);
      } else {
        const mark = document.createElement('mark');
        mark.textContent = post.title.slice(pos, pos + query.length);
        text.append(post.title.slice(0, pos), mark, post.title.slice(pos + query.length));
      }
      row.append(link);
      results.append(row);
    }
    more.hidden = results.childElementCount >= matches.length;
  }

  function render() {
    const query = input.value.trim().toLowerCase();
    panel.hidden = !expanded && !query && section === 'All' && !box.contains(document.activeElement);
    if (panel.hidden) return;
    if (!posts) {
      loadIndex();
      return;
    }
    const terms = query.split(/\s+/);
    matches = posts.filter(post => (section === 'All' || section === post.section) &&
      terms.every(term => post.key.includes(term)));
    // Rank "AWS" at the beginning of a title above a partial hit in "Paws".
    if (query) {
      const rank = post => post.key === query ? 0 : post.key.startsWith(query) ? 1 :
        post.key.includes(' ' + query) ? 2 : 3;
      matches.sort((a, b) => rank(a) - rank(b));
    }
    status.textContent = matches.length ? matches.length + ' / ' + posts.length + ' posts' :
      'No matches. Try another title or section.';
    for (const button of filters.children) {
      button.setAttribute('aria-pressed', String(button.textContent === section));
    }
    results.replaceChildren();
    appendPage();
  }

  async function loadIndex() {
    if (loading) return;
    loading = true;
    status.textContent = 'Loading titles…';
    try {
      const response = await fetch(box.dataset.index);
      if (!response.ok) throw new Error(response.status);
      const data = await response.json();
      posts = data.map(post => ({...post, key: post.title.toLowerCase()}));
      const sections = new Set(posts.map(post => post.section));
      for (const label of ['All', ...sections]) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.onclick = () => { section = label; render(); };
        filters.append(button);
      }
      render();
    } catch {
      status.textContent = 'Could not load titles. Type to retry.';
    } finally {
      loading = false;
    }
  }

  more.onclick = () => {
    const next = results.childElementCount;
    appendPage();
    results.children[next].firstChild.focus({preventScroll:true});
  };
  input.addEventListener('focus', render);
  input.addEventListener('input', render);
  box.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    section = 'All';
    input.value = '';
    input.focus();
    render();
    panel.hidden = !expanded;
    if (!expanded) input.blur();
  });
  document.addEventListener('click', event => {
    if (!expanded && !box.contains(event.target) && !input.value && section === 'All') panel.hidden = true;
  });
  if (expanded || input.value) render();
})();
