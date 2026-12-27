const modes = [
  { name: 'Red/Blue', sound: 'Plasma.mp3', volume: 0.42, colors: ['#ff153e', '#1590ff', '#ee28c9'] },
  { name: 'Mint/Cyan', sound: 'Prism.mp3', volume: 0.66, colors: ['#68ff93', '#00ecff', '#00b9ff'] },
  { name: 'Arcade', sound: 'Arcade.mp3', volume: 0.68, colors: ['#ff2138', '#ff5028', '#ffbc39'] }
];

const repeatDelay = 340;

export async function start(signal, audio) {
  if (signal.aborted) return;
  const portrait = new Image();
  portrait.src = new URL('../assets/laser-raccoon.webp', import.meta.url);
  await portrait.decode();
  if (signal.aborted) return;

  const canvas = document.createElement('canvas');
  canvas.className = 'laser-overlay';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (v, min, max) => Math.max(min, Math.min(v, max));
  let mode = 0,
    frame = 0,
    x = 0,
    dest = 0,
    aim = null,
    held = null,
    shot = null;
  let W,
    H,
    size,
    clouds = [],
    lastBurst = 0;
  const startTime = performance.now();
  let tick = startTime;

  // Decode each clip once. A blocked or missing sound never prevents a shot.
  const clips = [];
  if (audio) {
    modes.forEach(({ sound }, index) => {
      const url = new URL('../assets/laser/' + sound, import.meta.url);
      fetch(url, { signal })
        .then(response => response.arrayBuffer())
        .then(bytes => audio.decodeAudioData(bytes))
        .then(buffer => { clips[index] = buffer; })
        .catch(() => {});
    });
  }
  let muted = false;
  let playing;
  let nextPulse = 0;
  let repeating = false;

  function stopSound() {
    if (!playing) return;
    const { source, gain } = playing;
    const now = audio.currentTime;
    gain.gain.setTargetAtTime(0, now, 0.004);
    source.stop(now + 0.02);
    playing = null;
  }

  function playSound() {
    if (muted || signal.aborted || !clips[mode]) return;
    stopSound();
    if (audio.state !== 'running') audio.resume().catch(() => {});
    const source = audio.createBufferSource();
    const gain = audio.createGain();
    source.buffer = clips[mode];
    gain.gain.value = modes[mode].volume;
    source.connect(gain).connect(audio.destination);
    playing = { source, gain };
    source.onended = () => {
      if (playing?.source === source) playing = null;
    };
    source.start();
  }

  const switches = [];
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame);
      canvas.remove();
      for (const { group } of switches) group.remove();
    },
    { once: true }
  );
  document.body.append(canvas);

  for (const header of document.querySelectorAll(
    '.masthead .site-name, .compact-masthead > .container'
  )) {
    const group = document.createElement('span');
    group.className = 'laser-controls';
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'laser-switch';
    button.append(document.createElement('span'));
    button.addEventListener('click', () => {
      mode = (mode + 1) % modes.length;
      clouds = [];
      shot = held = null;
      repeating = false;
      updateSwitches();
      playSound();
      request();
    });
    const mute = document.createElement('button');
    mute.type = 'button';
    mute.className = 'laser-mute';
    mute.setAttribute('aria-label', 'Mute laser sounds');
    mute.innerHTML = `<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"
        fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 4 5 9H2v6h3l6 5z"/>
      <path class="waves" d="M15 9q3 3 0 6M18 5q7 7 0 14"/>
      <path class="silent" d="m16 9 6 6m0-6-6 6"/>
    </svg>`;
    mute.addEventListener('click', () => {
      muted = !muted;
      if (muted) stopSound();
      updateSwitches();
    });
    group.append(button, mute);
    header.append(group);
    switches.push({ group, button, mute });
  }

  function updateSwitches() {
    const { name, colors } = modes[mode];
    for (const { button, mute } of switches) {
      mute.setAttribute('aria-pressed', String(muted));
      mute.title = muted ? 'Enable laser sounds' : 'Mute laser sounds';
      button.firstElementChild.textContent = name;
      button.title =
        'Laser: ' +
        name +
        '. Switch to ' +
        modes[(mode + 1) % modes.length].name +
        ' (Esc to exit)';
      button.setAttribute('aria-label', button.title);
      button.style.setProperty('--left-eye', colors[0]);
      button.style.setProperty('--right-eye', colors[1]);
    }
  }
  function request() {
    if (!frame && !signal.aborted) frame = requestAnimationFrame(draw);
  }
  function resize() {
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    size = Math.min(W * 0.48, H * 0.36, 268);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    x = clamp(x, size / 2, W - size / 2);
    dest = clamp(dest, size / 2, W - size / 2);
    request();
  }
  updateSwitches();
  resize();
  x = dest = W / 2;
  const options = { signal, passive: true };
  window.addEventListener('resize', resize, options);
  function point(event) {
    aim = { x: event.clientX, y: event.clientY };
    dest = clamp(aim.x, size / 2, W - size / 2);
    request();
  }
  window.addEventListener(
    'pointermove',
    (event) => {
      if (held === event.pointerId && !(event.buttons & 1)) cancelFire();
      if (!event.isPrimary || event.target.closest?.('.laser-controls')) return;
      point(event);
      if (held === event.pointerId) {
        const now = performance.now();
        if (nextPulse - now > 100 && now - lastBurst > 145 && Math.hypot(aim.x - shot.x, aim.y - shot.y) > 7)
          burst(aim, now, 0.55);
        shot = { ...aim, time: now };
      }
    },
    options
  );
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (
        held !== null ||
        event.button !== 0 ||
        !event.isPrimary ||
        event.target.isContentEditable ||
        event.target.closest?.('button,input,textarea,select,.reading-progress')
      )
        return;
      point(event);
      held = event.pointerId;
      const now = performance.now();
      shot = { ...aim, time: now };
      nextPulse = now + repeatDelay;
      repeating = false;
      burst(aim, now, 1);
      // Wait for a tap or the first repeat on touch so scrolling stays quiet.
      if (event.pointerType === 'mouse') playSound();
    },
    options
  );
  function cancelFire() {
    stopSound();
    held = shot = null;
    repeating = false;
    request();
  }
  function release(event) {
    if (held !== event.pointerId) return;
    if (event.type !== 'pointerup') return cancelFire();
    if (repeating) stopSound();
    else if (event.pointerType !== 'mouse') playSound();
    held = null;
    repeating = false;
    shot.time = performance.now();
    request();
  }
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    window.addEventListener(type, release, options);
  for (const type of ['blur', 'dragstart', 'scroll'])
    window.addEventListener(type, cancelFire, options);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) cancelFire();
  }, options);
  document.documentElement.addEventListener('pointerleave', event => {
    if (held === event.pointerId) cancelFire();
  }, options);
  function dot(x, y, r, c, a = 1) {
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  function halo(x, y, r, c, a = 1) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, c);
    g.addColorStop(0.28, c + 'a0');
    g.addColorStop(1, c + '00');
    dot(x, y, r, g, a);
  }
  function line(x, y, u, v, c, width, opacity) {
    ctx.globalAlpha = opacity;
    ctx.strokeStyle = c;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(u, v);
    ctx.stroke();
  }
  // Build a small textured puff for each pigment, reused for all hits.
  const puffs = {};
  function puff(c) {
    if (puffs[c]) return puffs[c];
    const el = document.createElement('canvas');
    el.width = el.height = 144;
    const pen = el.getContext('2d');
    for (let i = 0; i < 165; i++) {
      const a = Math.random() * 6.28,
        d = 47 * Math.sqrt(Math.random()),
        r = (8 + Math.random() * 21) * (1 - d / 94);
      const cx = 72 + Math.cos(a) * d,
        cy = 72 + Math.sin(a) * d;
      const g = pen.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, c + '90');
      g.addColorStop(0.58, c + '45');
      g.addColorStop(1, c + '00');
      pen.fillStyle = g;
      pen.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    return (puffs[c] = el);
  }
  function burst(pt, now, intensity) {
    lastBurst = now;
    const count = reduce ? 12 : 88,
      scale = Math.min(1, W / 570 + 0.18) * intensity;
    const particles = Array.from({ length: count }, (_, i) => {
      const a = 6.283 * (i / count + Math.random() * 0.09),
        mist = i % 4 === 0;
      const col = modes[mode].colors[Math.random() < 0.21 ? 2 : Math.cos(a) < 0 ? 0 : 1];
      const distance =
        (mist ? 46 + Math.random() * 73 : 45 + Math.random() * 111) * scale * (reduce ? 0.42 : 1);
      return {
        a,
        dx: Math.cos(a) * distance,
        dy: Math.sin(a) * distance,
        mist,
        col,
        r: mist ? (26 + Math.random() * 38) * scale : (0.65 + Math.random() * 2.2) * scale,
        life: (mist ? 670 + Math.random() * 370 : 330 + Math.random() * 475) * (reduce ? 0.52 : 1)
      };
    });
    clouds.push({ ...pt, time: now, particles });
    if (clouds.length > 7) clouds.shift();
  }
  function paint(now) {
    clouds = clouds.filter((hit) => now - hit.time < 1050);
    for (const hit of clouds) {
      const t = Math.max(0, now - hit.time);
      for (const p of hit.particles) {
        const u = t / p.life;
        if (u >= 1) continue;
        const d = 1 - (1 - u) ** 3.65,
          px = hit.x + p.dx * d,
          py = hit.y + p.dy * d + (p.mist ? -35 : 54) * u * u;
        if (p.mist) {
          const r = p.r * (0.43 + u * 1.12);
          ctx.globalAlpha = 0.61 * (1 - u) ** 1.55;
          if (mode === 2) {
            ctx.fillStyle = p.col;
            for (let j = 0; j < 4; j++)
              ctx.fillRect(
                Math.round((px + Math.cos(p.a + j) * r * 0.63) / 6) * 6,
                Math.round((py + Math.sin(p.a + j) * r * 0.63) / 6) * 6,
                Math.ceil(r / 8) * 6,
                Math.ceil(r / 8) * 6
              );
          } else ctx.drawImage(puff(p.col), px - r, py - r, r * 2, r * 2);
        } else if (mode === 2) {
          ctx.globalAlpha = 1 - u;
          ctx.fillStyle = p.col;
          ctx.fillRect(Math.round(px / 5) * 5, Math.round(py / 5) * 5, 5, 5);
        } else {
          line(
            px,
            py,
            px - p.dx * 0.12 * (1 - u),
            py - p.dy * 0.12 * (1 - u),
            p.col,
            p.r * 0.86,
            1 - u
          );
          dot(px, py, p.r * (1 - u * 0.6), p.col, 1 - u);
        }
      }
      if (mode === 1 && t < 420) {
        ctx.strokeStyle = '#9bfff2';
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = (1 - t / 420) ** 2;
        ctx.beginPath();
        ctx.arc(hit.x, hit.y, 5 + (67 * t) / 420, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
  function draw(now) {
    frame = 0;
    if (signal.aborted) return;
    const dt = Math.max(0, now - tick);
    tick = now;
    x += (dest - x) * (reduce ? 1 : 1 - Math.exp(-dt / 163));
    if (Math.abs(dest - x) < 0.12) x = dest;
    const entry = reduce ? 1 : clamp((now - startTime) / 445, 0, 1),
      top = H - size * 0.806 * (1 - (1 - entry) ** 3);
    ctx.clearRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.lineCap = 'round';
    if (portrait.naturalWidth) {
      ctx.shadowBlur = 15;
      ctx.shadowColor = '#0009';
      ctx.drawImage(portrait, x - size / 2, top, size, (size * 1415) / 1112);
      ctx.shadowBlur = 0;
    }
    const power = shot ? (held !== null ? 1 : clamp(1 - (now - shot.time - 100) / 245, 0, 1)) : 0;
    // One clock for both effects, including a stationary finger or mouse.
    // Skip missed frames rather than queuing a backlog of shots.
    if (held !== null && now >= nextPulse) {
      repeating = true;
      nextPulse = now + repeatDelay;
      burst(shot, now, 1);
      playSound();
    }
    paint(now);
    ctx.globalCompositeOperation = 'lighter';
    const palette = modes[mode].colors;
    const target = power ? shot : aim;
    for (let i = 0; i < 2; i++) {
      const c = palette[i];
      // Pupil coordinates in the 1112 px wide portrait before WebP scaling.
      let ex = x + ((i ? 646 : 466) / 1112 - 0.5) * size,
        ey = top + (383 / 1112) * size;
      if (target) {
        const angle = Math.atan2(target.y - ey, target.x - ex);
        ex += Math.cos(angle) * size * 0.0055;
        ey += Math.sin(angle) * size * 0.0055;
      }
      const k = size / 240;
      halo(ex, ey, (12 + power * 20) * k, c, 0.6 + 0.35 * power);
      dot(ex, ey, (2.3 + 2 * power) * k, c, 0.95);
      dot(ex, ey, (1 + power * 1.7) * k, '#fff', 0.9);
      if (power) {
        const u = shot.x,
          v = shot.y;
        for (const [w, o] of [
          [24, 0.043],
          [13, 0.1],
          [7, 0.21],
          [3.6, 0.7],
          [1.45, 0.99]
        ])
          line(ex, ey, u, v, w < 2 ? '#ffffff' : c, w * (mode === 2 ? 1.26 : 1), power * o);
        line(ex - 19 * k, ey, ex + 19 * k, ey, c, 1.3, power * 0.76);
        halo(u, v, 32, c, power * 0.66);
      }
    }
    if (power) {
      const { x: u, y: v } = shot;
      dot(u, v, 5, '#fff', power);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 4 + 0.14,
          l = i % 2 ? 12 : 23;
        line(
          u - l * Math.cos(a),
          v - l * Math.sin(a),
          u + l * Math.cos(a),
          v + l * Math.sin(a),
          '#ffffff',
          1.2,
          power * 0.84
        );
      }
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (entry < 1 || x !== dest || clouds.length || power) request();
  }
}
