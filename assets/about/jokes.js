(() => {
  const panel = document.querySelector('.benji-about details');
  const line = panel.querySelector('p');
  const jokes = [
    line.textContent,
    'There are 10 types of people in the world. Those who understand binary and those who don’t.',
    'I would tell you a UDP joke, but you might not get it.',
    'A SQL query walks into a bar, approaches two tables and asks, “Can I join you?”'
  ];

  panel.addEventListener('toggle', () => {
    if (!panel.open) return;
    const choices = jokes.filter(joke => joke !== line.textContent);
    line.textContent = choices[Math.floor(Math.random() * choices.length)];
  });
})();
