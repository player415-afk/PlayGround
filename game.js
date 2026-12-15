(() => {
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const $ = (selector) => document.querySelector(selector);
  const W = 900, H = 590, BASE = 83, MAX = 6;
  const scoreNode = $('#score'), countNode = $('#stack-count'), bestNode = $('#best');
  const startCard = $('#start-card'), resultCard = $('#result-card'), dropButton = $('#drop-button');
  const aimReadout = $('#aim-readout'), sizeStatus = $('#size-status'), centerStatus = $('#center-status');
  let state = 'ready', score = 0, best = Number(localStorage.getItem('snowman-stack-best') || 0);
  let balls = [{ x: W / 2, y: 510 - BASE, r: BASE, base: true }];
  let candidate = null, elapsed = 0, lastTime = 0, fallTime = 0;
  let flakes = Array.from({ length: 54 }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2.2, speed: 9 + Math.random() * 22, phase: Math.random() * 6.28 }));
  const fmt = (n) => String(n).padStart(4, '0');
  bestNode.textContent = fmt(best);

  function resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * ratio; canvas.height = H * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0); draw();
  }
  window.addEventListener('resize', resize);

  function reset() {
    balls = [{ x: W / 2, y: 510 - BASE, r: BASE, base: true }];
    score = 0; elapsed = 0; fallTime = 0; state = 'playing';
    startCard.classList.add('hidden'); resultCard.classList.add('hidden');
    aimReadout.classList.add('visible'); dropButton.disabled = false;
    scoreNode.textContent = fmt(score); countNode.innerHTML = `0 <small>/ ${MAX}</small>`;
    $('#tip-text').innerHTML = 'Watch the guides — wait for <b>both</b> to turn mint!';
    makeCandidate(); draw();
  }

  function makeCandidate() {
    const below = balls[balls.length - 1], r = below.r * .72;
    candidate = { targetX: below.x, targetY: below.y - below.r - r + 1, targetR: r, x: below.x, r, phase: Math.random() * 6.28, sizePhase: Math.random() * 6.28, falling: false, velocity: 0 };
    candidate.y = candidate.targetY;
    elapsed = 0;
  }

  function update(dt) {
    flakes.forEach(f => { f.y += f.speed * dt; f.x += Math.sin(elapsed + f.phase) * dt * 2; if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; } });
    if (state === 'playing' && candidate) {
      elapsed += dt;
      if (!candidate.falling) {
        const sweep = Math.max(34, 128 - (balls.length - 1) * 13);
        candidate.x = candidate.targetX + Math.sin(elapsed * 1.15 + candidate.phase) * sweep;
        candidate.r = candidate.targetR * (1 + Math.sin(elapsed * 1.68 + candidate.sizePhase) * .24);
        candidate.y = candidate.targetY + candidate.targetR - candidate.r;
        const sg = Math.abs(candidate.r - candidate.targetR) <= candidate.targetR * .085;
        const cg = Math.abs(candidate.x - candidate.targetX) <= Math.max(8, candidate.targetR * .22);
        sizeStatus.classList.toggle('good', sg); centerStatus.classList.toggle('good', cg);
      } else if (candidate.success) {
        candidate.x += (candidate.snapX - candidate.x) * .27;
        candidate.y += (candidate.snapY - candidate.y) * .3;
        candidate.r += (candidate.snapR - candidate.r) * .3;
        if (Math.abs(candidate.y - candidate.snapY) < 1.2) {
          balls.push({ x: candidate.snapX, y: candidate.snapY, r: candidate.snapR });
          countNode.innerHTML = `${balls.length - 1} <small>/ ${MAX}</small>`;
          candidate = null;
          if (balls.length - 1 >= MAX) {
            $('#result-kicker').textContent = 'THE PERFECT TOWER!'; $('#result-icon').textContent = '👑';
            $('#result-title').textContent = 'A winter wonder!';
            $('#result-message').textContent = 'Six snowballs, perfectly balanced. You’re a snowman pro!';
            finish();
          } else { makeCandidate(); dropButton.disabled = false; }
        }
      } else {
        candidate.velocity += 760 * dt; candidate.y += candidate.velocity * dt;
        if (candidate.y - candidate.r > H) { state = 'falling'; fallTime = 0; }
      }
    } else if (state === 'falling') {
      fallTime += dt;
      if (fallTime > 2.15) finish();
    }
  }

  function drop() {
    if (state !== 'playing' || !candidate || candidate.falling) return;
    const sizeError = Math.abs(candidate.r - candidate.targetR) / candidate.targetR;
    const centerError = Math.abs(candidate.x - candidate.targetX);
    const sizeGood = sizeError <= .085, centerLimit = Math.max(8, candidate.targetR * .22);
    const centerGood = centerError <= centerLimit;
    candidate.falling = true; candidate.velocity = 0; dropButton.disabled = true;
    if (sizeGood && centerGood) {
      candidate.success = true; candidate.snapX = candidate.targetX; candidate.snapY = candidate.targetY; candidate.snapR = candidate.targetR;
      score += 100 + Math.round((1 - sizeError / .085) * 35) + Math.round((1 - centerError / centerLimit) * 35);
      scoreNode.textContent = fmt(score);
      $('#toast').textContent = sizeError < .025 && centerError < 8 ? 'Perfectly balanced! +170' : 'Nice and steady! +100';
      $('#toast').classList.remove('hidden'); setTimeout(() => $('#toast').classList.add('hidden'), 850);
    } else {
      candidate.success = false;
      candidate.failReason = !sizeGood && !centerGood ? 'size and center' : (!sizeGood ? 'size' : 'center');
      $('#result-message').textContent = `The ${candidate.failReason} was off — ${balls.length - 1} snowballs made it!`;
    }
  }

  function finish() {
    if (state === 'over') return;
    state = 'over'; candidate = null; aimReadout.classList.remove('visible'); dropButton.disabled = true;
    const record = score > best;
    if (record) { best = score; localStorage.setItem('snowman-stack-best', String(best)); bestNode.textContent = fmt(best); }
    if (record) {
      $('#result-kicker').textContent = 'NEW PERSONAL BEST!'; $('#result-icon').textContent = '🏆';
      $('#result-title').textContent = 'Snow way — amazing!';
      $('#result-message').textContent = `${balls.length - 1} snowballs and one seriously steady snowman.`;
    } else if (balls.length - 1 < MAX) {
      $('#result-kicker').textContent = 'OH, SNOW!'; $('#result-icon').textContent = '☃️'; $('#result-title').textContent = 'What a tumble!';
      $('#result-message').textContent = `You stacked ${balls.length - 1} snowballs. Ready for another go?`;
    }
    $('#final-score').textContent = fmt(score);
    setTimeout(() => resultCard.classList.remove('hidden'), 230);
  }

  function frame(t) { const dt = lastTime ? Math.min((t - lastTime) / 1000, .04) : 0; lastTime = t; update(dt); draw(); requestAnimationFrame(frame); }

  function draw() {
    ctx.clearRect(0, 0, W, H); background(); ground(); drawSnowman();
    if (state === 'playing' && candidate) drawCandidate();
    if (state === 'falling') drawFall();
    ctx.save(); flakes.forEach(f => { ctx.globalAlpha = .45 + Math.sin(f.phase + elapsed) * .2; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.28); ctx.fillStyle = '#fff'; ctx.fill(); }); ctx.restore();
  }

  function background() {
    const sky = ctx.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#b8e3ec'); sky.addColorStop(.52, '#d7eff2'); sky.addColorStop(1, '#eef8f7');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
    const glow = ctx.createRadialGradient(690, 90, 8, 690, 90, 230); glow.addColorStop(0, '#fff7ddaa'); glow.addColorStop(1, '#fff7dd00'); ctx.fillStyle = glow; ctx.fillRect(440, 0, 460, 360);
    ctx.beginPath(); ctx.arc(690, 91, 39, 0, 6.28); ctx.fillStyle = '#fff9e7'; ctx.fill();
    ctx.beginPath(); ctx.arc(705, 82, 35, 0, 6.28); ctx.fillStyle = '#bfe5ed'; ctx.fill();
    pine(95, 335, 1.1, '#7ab8b8', '#4b9297'); pine(183, 368, .78, '#98caca', '#66a7a5');
    pine(795, 349, 1.02, '#83bcbc', '#55999d'); pine(860, 375, .72, '#9bceca', '#68a8a2');
    hill(387, .23, '#b4dfe2'); hill(423, .55, '#d0ebeb'); hill(457, .1, '#e1f1ef'); cabin(755, 374);
  }

  function pine(x, y, s, light, dark) {
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = '#a77859'; ctx.fillRect(-5, -12, 10, 28);
    for (let i = 0; i < 3; i++) {
      const yy = -98 + i * 31; ctx.beginPath(); ctx.moveTo(0, yy - 42); ctx.lineTo(-34 + i * 5, yy + 13); ctx.quadraticCurveTo(0, yy + 2, 34 - i * 5, yy + 13); ctx.closePath(); ctx.fillStyle = i % 2 ? light : dark; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-20 + i * 4, yy + 4); ctx.quadraticCurveTo(0, yy + 17, 20 - i * 4, yy + 4); ctx.strokeStyle = '#d7f0e9'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.stroke();
    }
    ctx.restore();
  }

  function hill(y, phase, color) {
    ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(0, y);
    for (let x = 0; x <= W; x += 40) ctx.lineTo(x, y + Math.sin(x / 108 + phase) * 18 + Math.sin(x / 53 + phase) * 5);
    ctx.lineTo(W, H); ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  }

  function cabin(x, y) {
    ctx.save(); ctx.translate(x, y); ctx.fillStyle = '#ae8069'; ctx.fillRect(-37, -31, 74, 44);
    ctx.beginPath(); ctx.moveTo(-47, -29); ctx.lineTo(0, -63); ctx.lineTo(48, -29); ctx.closePath(); ctx.fillStyle = '#718f91'; ctx.fill();
    ctx.beginPath(); ctx.moveTo(-52, -28); ctx.lineTo(0, -65); ctx.lineTo(50, -27); ctx.lineTo(43, -26); ctx.lineTo(0, -57); ctx.lineTo(-46, -23); ctx.closePath(); ctx.fillStyle = '#f6ffff'; ctx.fill();
    ctx.fillStyle = '#f5cb88'; ctx.fillRect(-25, -19, 13, 14); ctx.fillRect(12, -19, 13, 14); ctx.fillStyle = '#dfb17a'; ctx.fillRect(-5, -9, 12, 22); ctx.restore();
  }

  function ground() {
    const grad = ctx.createLinearGradient(0, 440, 0, H); grad.addColorStop(0, '#f2fbf8'); grad.addColorStop(1, '#d8efed');
    ctx.fillStyle = grad; ctx.beginPath(); ctx.moveTo(0, 450); ctx.quadraticCurveTo(170, 424, 330, 455); ctx.quadraticCurveTo(590, 490, 900, 439); ctx.lineTo(900, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; for (let i = 0; i < 17; i++) { const x = (i * 73 + 21) % W, y = 481 + (i * 31) % 95; ctx.beginPath(); ctx.ellipse(x, y, 20 + i % 4 * 8, 3 + i % 3, 0, 0, 6.28); ctx.fill(); }
  }

  function snowball(x, y, r) {
    ctx.save(); ctx.shadowColor = '#53899a35'; ctx.shadowBlur = 11; ctx.shadowOffsetY = 7;
    const g = ctx.createRadialGradient(x - r * .34, y - r * .42, r * .08, x, y, r * 1.1); g.addColorStop(0, '#fff'); g.addColorStop(.63, '#f8ffff'); g.addColorStop(1, '#c6e2e8');
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28); ctx.fillStyle = g; ctx.fill(); ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    ctx.beginPath(); ctx.ellipse(x - r * .23, y - r * .42, r * .24, r * .11, -.45, 0, 6.28); ctx.fillStyle = '#ffffffab'; ctx.fill(); ctx.restore();
  }

  function drawSnowman() {
    ctx.save(); ctx.translate(W / 2, 510); if (state === 'falling') ctx.rotate(Math.sin(fallTime * 15) * Math.min(1, fallTime * 1.6) * .15); ctx.translate(-W / 2, -510);
    balls.forEach((b, i) => { if (!i) { snowball(b.x, b.y, b.r); ctx.beginPath(); ctx.ellipse(b.x - 8, b.y + b.r * .67, b.r * .58, b.r * .15, 0, 0, 6.28); ctx.fillStyle = '#acd2dc36'; ctx.fill(); } else snowball(b.x, b.y, b.r); });
    arms(); face(); ctx.restore();
  }

  function arms() {
    if (balls.length < 2) return;
    const b = balls[1], s = Math.max(.55, b.r / 59);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#906344'; ctx.lineWidth = 7 * s;
    ctx.beginPath(); ctx.moveTo(b.x - b.r * .82, b.y - 2); ctx.lineTo(b.x - b.r - 28 * s, b.y - 24 * s); ctx.lineTo(b.x - b.r - 47 * s, b.y - 19 * s);
    ctx.moveTo(b.x - b.r - 28 * s, b.y - 24 * s); ctx.lineTo(b.x - b.r - 31 * s, b.y - 44 * s);
    ctx.moveTo(b.x + b.r * .82, b.y - 2); ctx.lineTo(b.x + b.r + 28 * s, b.y - 24 * s); ctx.lineTo(b.x + b.r + 47 * s, b.y - 19 * s);
    ctx.moveTo(b.x + b.r + 28 * s, b.y - 24 * s); ctx.lineTo(b.x + b.r + 31 * s, b.y - 44 * s); ctx.stroke(); ctx.restore();
  }

  function face() {
    if (balls.length < 2) return;
    const head = balls[balls.length - 1], s = Math.max(.52, head.r / 43);
    if (balls.length >= 3) {
      const neck = balls[balls.length - 2]; ctx.save(); ctx.strokeStyle = '#d95550'; ctx.lineWidth = Math.max(5, 10 * s); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(neck.x - neck.r * .72, neck.y - neck.r * .6); ctx.quadraticCurveTo(neck.x, neck.y - neck.r * .44, neck.x + neck.r * .74, neck.y - neck.r * .58); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(neck.x + neck.r * .48, neck.y - neck.r * .55); ctx.lineTo(neck.x + neck.r * .62, neck.y - neck.r * .1); ctx.lineTo(neck.x + neck.r * .83, neck.y - neck.r * .28); ctx.stroke(); ctx.restore();
      if (head.r > 18) {
        ctx.save();
        for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(head.x + side * head.r * .31, head.y - head.r * .13, 3.2 * s, 0, 6.28); ctx.fillStyle = '#304e55'; ctx.fill(); ctx.beginPath(); ctx.arc(head.x + side * head.r * .31 - 1, head.y - head.r * .15, .9 * s, 0, 6.28); ctx.fillStyle = '#fff'; ctx.fill(); }
        ctx.beginPath(); ctx.moveTo(head.x + head.r * .04, head.y + head.r * .01); ctx.lineTo(head.x + head.r * .75, head.y + head.r * .1); ctx.lineTo(head.x + head.r * .05, head.y + head.r * .18); ctx.closePath(); ctx.fillStyle = '#ed9b52'; ctx.fill();
        ctx.beginPath(); ctx.arc(head.x + head.r * .15, head.y + head.r * .37, head.r * .14, .2, 2.9); ctx.strokeStyle = '#a65f58'; ctx.lineWidth = 1.8 * s; ctx.stroke();
        const chest = balls[balls.length - 2]; for (let i = 0; i < 2; i++) { ctx.beginPath(); ctx.arc(chest.x + chest.r * .09, chest.y + (i - .1) * chest.r * .42, 3 * s, 0, 6.28); ctx.fillStyle = '#526b70'; ctx.fill(); }
        ctx.restore();
      }
    }
  }

  function drawCandidate() {
    const below = balls[balls.length - 1];
    ctx.save();

    // Target guide: a soft ring and a center crosshair show the exact landing zone.
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = '#58aeb1';
    ctx.globalAlpha = .72;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(candidate.targetX, candidate.targetY, candidate.targetR + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#77a6a8';
    ctx.globalAlpha = .48;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(candidate.targetX - 13, candidate.targetY); ctx.lineTo(candidate.targetX + 13, candidate.targetY);
    ctx.moveTo(candidate.targetX, candidate.targetY - 13); ctx.lineTo(candidate.targetX, candidate.targetY + 13);
    ctx.stroke();

    ctx.restore();

    // A dashed line from the top of the ball to the candidate keeps the drop readable.
    ctx.save();
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = '#7eabb2';
    ctx.globalAlpha = .42;
    ctx.beginPath();
    ctx.moveTo(candidate.x, candidate.y - candidate.r - 4);
    ctx.lineTo(candidate.x, Math.max(82, below.y - below.r - candidate.targetR * 2.2));
    ctx.stroke();
    ctx.restore();

    snowball(candidate.x, candidate.y, candidate.r);
  }

  function drawFall() {
    // Let the completed stack topple as one group, with a few loose snowballs.
    ctx.save();
    ctx.translate(W / 2, 510);
    ctx.rotate(Math.min(1.25, fallTime * .65));
    ctx.translate(-W / 2, -510);

    balls.forEach((ball, i) => {
      ctx.save();
      ctx.translate(ball.x, ball.y);
      ctx.translate((i - 1) * fallTime * 9, fallTime * fallTime * 38);
      ctx.rotate(fallTime * (.45 + i * .08) * (i % 2 ? 1 : -1));
      ctx.translate(-ball.x, -ball.y);
      snowball(ball.x, ball.y, ball.r);
      ctx.restore();
    });

    ctx.restore();

    if (candidate && !candidate.success) {
      snowball(candidate.x, candidate.y, candidate.r);
      ctx.save();
      ctx.translate(candidate.x, candidate.y);
      ctx.strokeStyle = '#b9dce2';
      ctx.globalAlpha = .5;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, candidate.r + 9 + fallTime * 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function bindControls() {
    $('#start-button').addEventListener('click', reset);
    $('#again-button').addEventListener('click', reset);
    dropButton.addEventListener('click', drop);
    canvas.addEventListener('pointerdown', (event) => {
      if (state === 'playing') {
        event.preventDefault();
        drop();
      }
    });
    window.addEventListener('keydown', (event) => {
      if (event.code !== 'Space') return;
      event.preventDefault();
      if (state === 'ready') reset();
      else if (state === 'over') reset();
      else drop();
    });
  }

  bindControls();
  resize();
  requestAnimationFrame(frame);
})();

