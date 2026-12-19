// A word drawn as an electron cloud: pixel-sized dots gather into the letters, shimmer, and drift away from the cursor.
const COUNT = 2600;
const STEP = 5; // spacing of the letter samples, in CSS pixels
const CYAN = '94, 231, 255'; // bonding electrons, as in the electron cloud view
const MAGENTA = '230, 107, 255'; // lone pairs

export function createCloud(canvas) {
  const ctx = canvas.getContext('2d');
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const mouse = { x: -9999, y: -9999 };
  const dots = Array.from({ length: COUNT }, () => ({
    x: 0, y: 0, tx: 0, ty: 0,
    magenta: Math.random() > 0.72,
    a: 0.5 + Math.random() * 0.5,
    ph: Math.random() * 6.28,
  }));
  let w = 0;
  let h = 0;
  let word = '';
  let samples = [];
  let raf = 0;
  let last = 0;

  window.addEventListener('pointermove', e => { mouse.x = e.clientX; mouse.y = e.clientY; });
  window.addEventListener('resize', () => { if (raf) { resize(); sample(); } });

  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 2);
    w = innerWidth;
    h = innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  // Rasterises the word off screen and keeps the filled pixels as dot targets.
  function sample() {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const o = off.getContext('2d');
    const font = '800 100px -apple-system, "Helvetica Neue", Arial, sans-serif';
    o.font = font;
    const size = Math.min((0.52 * w) / o.measureText(word).width * 100, h * 0.5);
    o.font = font.replace('100px', `${size}px`);
    o.textAlign = 'center';
    o.textBaseline = 'middle';
    o.fillText(word, 0.62 * w, 0.5 * h);
    const data = o.getImageData(0, 0, w, h).data;
    samples = [];
    for (let y = 0; y < h; y += STEP) {
      for (let x = 0; x < w; x += STEP) if (data[(y * w + x) * 4 + 3] > 128) samples.push([x, y]);
    }
    for (let i = samples.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [samples[i], samples[j]] = [samples[j], samples[i]];
    }
    dots.forEach((d, i) => {
      const s = samples[i % samples.length];
      d.tx = s[0] + (Math.random() - 0.5) * STEP;
      d.ty = s[1] + (Math.random() - 0.5) * STEP;
    });
  }

  function paint(dt) {
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';
    const ease = still ? 1 : Math.min(1, dt * 3.5);
    for (const d of dots) {
      d.ph += dt * 2;
      const tx = d.tx + (still ? 0 : Math.sin(d.ph) * 1.8);
      const ty = d.ty + (still ? 0 : Math.cos(d.ph * 1.3) * 1.8);
      d.x += (tx - d.x) * ease;
      d.y += (ty - d.y) * ease;
      const dx = d.x - mouse.x;
      const dy = d.y - mouse.y;
      const dist = Math.hypot(dx, dy);
      if (!still && dist < 120 && dist > 0.1) {
        d.x += (dx / dist) * (120 - dist) * 0.1;
        d.y += (dy / dist) * (120 - dist) * 0.1;
      }
    }
    // Faint large squares for the glow, then small bright ones for the electrons themselves.
    for (const [size, gain] of [[8, 0.16], [3, 1]]) {
      for (const color of [CYAN, MAGENTA]) {
        ctx.fillStyle = `rgb(${color})`;
        for (const d of dots) {
          if ((color === MAGENTA) !== d.magenta) continue;
          ctx.globalAlpha = d.a * gain * (0.6 + 0.4 * Math.sin(d.ph * 0.7));
          ctx.fillRect(Math.round(d.x / 3) * 3, Math.round(d.y / 3) * 3, size, size);
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    raf = requestAnimationFrame(loop);
    paint(Math.min((now - last) / 1000, 0.1));
    last = now;
  }

  return {
    // Dots start scattered over the page, so the first word forms out of loose electrons.
    start() {
      resize();
      word = '';
      dots.forEach(d => { d.x = Math.random() * w; d.y = Math.random() * h; d.tx = d.x; d.ty = d.y; });
      last = performance.now();
      if (!raf) raf = requestAnimationFrame(loop);
    },
    stop() {
      cancelAnimationFrame(raf);
      raf = 0;
      ctx.clearRect(0, 0, w, h);
    },
    setWord(text) {
      if (text === word) return;
      word = text;
      sample();
    },
  };
}
