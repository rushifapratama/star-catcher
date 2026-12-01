// Star Catcher — a tiny browser game built from one prompt:
// "catch falling stars with a basket, 60 seconds on the clock, score counter,
//  stars fall faster as you score. Make it bright, juicy and fun."
//
// Plain canvas, no dependencies. Move the basket with the mouse, touch, or
// arrow keys. Catch stars to score; a missed star costs a life. 60 seconds.

(() => {
  'use strict';

  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');

  const GAME_SECONDS = 60;
  const START_LIVES = 3;

  let W = 0, H = 0, DPR = 1;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width = W + 'px';
    canvas.style.height = H + 'px';
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    basket.w = Math.max(110, W * 0.17);
    basket.y = H - Math.max(90, H * 0.07);
  }

  // Twinkling background stars, fixed once per resize.
  let skyStars = [];
  function seedSky() {
    skyStars = [];
    const n = Math.floor((W * H) / 9000);
    for (let i = 0; i < n; i++) {
      skyStars.push({
        x: Math.random() * W,
        y: Math.random() * H * 0.75,
        r: 1 + Math.random() * 2.2,
        phase: Math.random() * Math.PI * 2,
        speed: 0.6 + Math.random() * 1.8,
      });
    }
  }

  const basket = { x: 0, w: 150, y: 0, targetX: 0, speed: 0 };
  const state = {
    mode: 'ready', // ready | playing | over
    score: 0,
    lives: START_LIVES,
    timeLeft: GAME_SECONDS,
    elapsed: 0,
    spawnIn: 0,
    shake: 0,
    flash: 0,
  };
  let stars = [];
  let particles = [];
  let floaters = [];

  function starKind() {
    const roll = Math.random();
    if (roll < 0.12) return { kind: 'super', points: 25, r: 30, color: '#ff5fa2' };
    if (roll < 0.30) return { kind: 'big', points: 20, r: 24, color: '#4dd8ff' };
    return { kind: 'star', points: 10, r: 18, color: '#ffd94d' };
  }

  function spawnStar() {
    const k = starKind();
    const speed = 240 + state.score * 3.5 + Math.random() * 90;
    stars.push({
      x: 40 + Math.random() * (W - 80),
      y: -40,
      r: k.r,
      vy: Math.min(speed, 720),
      vx: (Math.random() - 0.5) * 60,
      rot: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 2.4,
      color: k.color,
      points: k.points,
      kind: k.kind,
    });
  }

  function burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 120 + Math.random() * 260;
      particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: 0.5 + Math.random() * 0.35,
        age: 0,
        r: 2 + Math.random() * 4,
        color,
      });
    }
  }

  function startGame() {
    state.mode = 'playing';
    state.score = 0;
    state.lives = START_LIVES;
    state.timeLeft = GAME_SECONDS;
    state.elapsed = 0;
    state.spawnIn = 0.2;
    stars = [];
    particles = [];
    floaters = [];
    basket.x = W / 2;
    basket.targetX = W / 2;
  }

  function drawStarShape(x, y, r, rot, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rad = i % 2 === 0 ? r : r * 0.45;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBasket() {
    const { x, w, y } = basket;
    const h = 30;
    ctx.save();
    ctx.shadowColor = '#ff9d00';
    ctx.shadowBlur = 16;
    // Basket body: a warm trapezoid.
    ctx.fillStyle = '#ff9d00';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + w / 2 - 14, y + h);
    ctx.lineTo(x - w / 2 + 14, y + h);
    ctx.closePath();
    ctx.fill();
    // Rim.
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffcf5c';
    ctx.fillRect(x - w / 2 - 6, y - 8, w + 12, 12);
    // Weave lines.
    ctx.strokeStyle = 'rgba(120, 60, 0, 0.45)';
    ctx.lineWidth = 3;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(x + i * (w / 4), y + 2);
      ctx.lineTo(x + i * (w / 4) - 6, y + h - 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBackground(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#160b33');
    g.addColorStop(0.55, '#3b1d5e');
    g.addColorStop(1, '#0b0620');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Moon.
    ctx.save();
    ctx.fillStyle = '#fff7d6';
    ctx.shadowColor = '#fff7d6';
    ctx.shadowBlur = 40;
    ctx.beginPath();
    ctx.arc(W * 0.82, H * 0.12, Math.min(64, W * 0.07), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    // Twinkles.
    for (const s of skyStars) {
      const a = 0.35 + 0.65 * Math.abs(Math.sin(t * s.speed + s.phase));
      ctx.globalAlpha = a;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawHud() {
    ctx.save();
    ctx.textBaseline = 'top';
    // Score.
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(W * 0.055)}px system-ui, sans-serif`;
    ctx.fillText('⭐ ' + state.score, 24, 22);
    // Timer.
    const t = Math.max(0, Math.ceil(state.timeLeft));
    ctx.fillStyle = t <= 10 ? '#ff5f6d' : '#ffffff';
    ctx.textAlign = 'right';
    ctx.fillText('⏱ ' + t + 's', W - 24, 22);
    ctx.textAlign = 'left';
    // Lives.
    ctx.font = `${Math.round(W * 0.05)}px system-ui, sans-serif`;
    ctx.fillText('❤'.repeat(state.lives) + '🖤'.repeat(START_LIVES - state.lives), 24, 22 + Math.round(W * 0.075));
    ctx.restore();
  }

  function drawOverlay(title, lines, cta) {
    ctx.save();
    ctx.fillStyle = 'rgba(10, 5, 28, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(W * 0.085)}px system-ui, sans-serif`;
    ctx.fillText(title, W / 2, H * 0.30);
    ctx.font = `500 ${Math.round(W * 0.042)}px system-ui, sans-serif`;
    ctx.fillStyle = '#e8ddff';
    lines.forEach((ln, i) => ctx.fillText(ln, W / 2, H * 0.40 + i * Math.round(W * 0.06)));
    if (cta) {
      const bw = Math.min(W * 0.62, 560);
      const bh = Math.round(W * 0.11);
      const bx = (W - bw) / 2;
      const by = H * 0.58;
      ctx.fillStyle = '#ff5fa2';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, bh / 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(W * 0.05)}px system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.fillText(cta, W / 2, by + bh / 2 + 2);
      ctx.textBaseline = 'alphabetic';
    }
    ctx.restore();
  }

  function update(dt) {
    if (state.mode !== 'playing') return;
    state.elapsed += dt;
    state.timeLeft = Math.max(0, GAME_SECONDS - state.elapsed);
    if (state.timeLeft <= 0) {
      state.mode = 'over';
      return;
    }
    // Spawn faster as the score grows.
    state.spawnIn -= dt;
    if (state.spawnIn <= 0) {
      spawnStar();
      const interval = Math.max(0.18, 0.5 - state.score * 0.0035);
      state.spawnIn = interval * (0.7 + Math.random() * 0.6);
    }
    // Basket eases toward the pointer.
    const dx = basket.targetX - basket.x;
    basket.x += dx * Math.min(1, dt * 14);
    basket.x = Math.max(basket.w / 2, Math.min(W - basket.w / 2, basket.x));

    const basketTop = basket.y;
    for (let i = stars.length - 1; i >= 0; i--) {
      const s = stars[i];
      s.y += s.vy * dt;
      s.x += s.vx * dt;
      s.rot += s.vr * dt;
      const caught =
        s.y + s.r >= basketTop &&
        s.y < basketTop + 40 &&
        Math.abs(s.x - basket.x) < basket.w / 2 + s.r * 0.5;
      if (caught) {
        state.score += s.points;
        burst(s.x, s.y, s.color, s.kind === 'super' ? 22 : 12);
        floaters.push({ x: s.x, y: s.y, text: '+' + s.points, age: 0, color: s.color });
        stars.splice(i, 1);
        continue;
      }
      if (s.y - s.r > H) {
        stars.splice(i, 1);
        state.lives -= 1;
        state.flash = 0.35;
        state.shake = 10;
        if (state.lives <= 0) state.mode = 'over';
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 500 * dt;
      if (p.age >= p.life) particles.splice(i, 1);
    }
    for (let i = floaters.length - 1; i >= 0; i--) {
      const f = floaters[i];
      f.age += dt;
      f.y -= 60 * dt;
      if (f.age > 0.9) floaters.splice(i, 1);
    }
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 30);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt);
  }

  function render(t) {
    ctx.save();
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake, (Math.random() - 0.5) * state.shake);
    }
    drawBackground(t);
    if (state.mode === 'ready') {
      drawBasket();
      drawHud();
      drawOverlay('⭐ STAR CATCHER', [
        'Catch falling stars with the basket.',
        '60 seconds · 3 lives · stars speed up as you score.',
        'Move with mouse, touch or arrow keys.',
      ], '▶ TAP TO PLAY');
    } else {
      for (const s of stars) drawStarShape(s.x, s.y, s.r, s.rot, s.color);
      for (const p of particles) {
        ctx.globalAlpha = 1 - p.age / p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      drawBasket();
      for (const f of floaters) {
        ctx.globalAlpha = 1 - f.age / 0.9;
        ctx.fillStyle = f.color;
        ctx.font = `800 ${Math.round(W * 0.05)}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText(f.text, f.x, f.y);
      }
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
      drawHud();
      if (state.flash > 0) {
        ctx.fillStyle = `rgba(255, 60, 80, ${state.flash * 0.5})`;
        ctx.fillRect(0, 0, W, H);
      }
      if (state.mode === 'over') {
        drawOverlay(state.lives <= 0 ? '💫 OUT OF LIVES' : '⏰ TIME UP!', [
          `Final score: ${state.score}`,
          state.score >= 200 ? 'Superstar catcher! 🌟' : 'Nice run — one more go?',
        ], '↻ PLAY AGAIN');
      }
    }
    ctx.restore();
  }

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    render(now / 1000);
    requestAnimationFrame(frame);
  }

  function pointerX(clientX) {
    basket.targetX = clientX;
  }
  window.addEventListener('pointermove', (e) => pointerX(e.clientX));
  window.addEventListener('pointerdown', (e) => {
    pointerX(e.clientX);
    if (state.mode !== 'playing') startGame();
  });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') basket.targetX = Math.max(basket.w / 2, basket.targetX - 70);
    if (e.key === 'ArrowRight') basket.targetX = Math.min(W - basket.w / 2, basket.targetX + 70);
    if ((e.key === ' ' || e.key === 'Enter') && state.mode !== 'playing') startGame();
  });
  window.addEventListener('resize', () => {
    resize();
    seedSky();
  });

  // Handle for the video capture driver: real game state, real input.
  window.__game = {
    get state() { return state.mode; },
    get score() { return state.score; },
    get timeLeft() { return state.timeLeft; },
    get lives() { return state.lives; },
    get stars() { return stars.map((s) => ({ x: s.x, y: s.y })); },
    get basketX() { return basket.x; },
    start: startGame,
  };

  resize();
  seedSky();
  basket.x = W / 2;
  basket.targetX = W / 2;
  if (new URLSearchParams(location.search).has('autoplay')) {
    setTimeout(startGame, 600);
  }
  requestAnimationFrame(frame);
})();
