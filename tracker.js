(function(){
  const $ = s => document.querySelector(s);
  const cv = $('#trackCanvas');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const stat = $('#trackStatus');
  const list = $('#trackList');
  const CRIMSON = '#7a0f0f', HI = '#b81c1c', OBS = '#0a0a0b', HOT = '#ff4d4d';
  const W = cv.width, H = cv.height, R = W / 2 - 6;

  // Simulated targets. Apex: fast, erratic. Null: slow, pulse-heavy.
  const apex = { x: 0.2, y: -0.3, vx: 0, vy: 0, kind: 'APEX', field: 800 };
  const nul = { x: -0.25, y: 0.2, vx: 0, vy: 0, kind: 'NULL', pulse: 0 };
  const TARGETS = [apex, nul];
  let t = 0, sweep = 0, sweepRate = 0.03, locked = null, ac = null;

  // Controls and intel box, injected under the canvas
  const ctrl = document.createElement('div');
  ctrl.className = 'tk-ctrl';
  ctrl.innerHTML = '<button type="button" id="tkCycle">CYCLE TARGET</button>' +
    '<button type="button" id="tkClear">CLEAR LOCK</button>' +
    '<label class="tk-speed">SWEEP <input type="range" id="tkSpeed" min="0" max="0.12" step="0.005" value="0.03"></label>';
  const intel = document.createElement('div');
  intel.className = 'tk-intel';
  intel.innerHTML = '<div class="tk-intel-h">LOCKED TARGET INTEL</div><div id="tkIntelBody"></div>';
  cv.insertAdjacentElement('afterend', ctrl);
  ctrl.insertAdjacentElement('afterend', intel);

  function feedback(freq){
    try {
      ac = ac || new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = 'square'; o.frequency.value = freq;
      g.gain.value = 0.04;
      o.connect(g); g.connect(ac.destination);
      o.start(); o.stop(ac.currentTime + 0.07);
    } catch (_) {}
    if (navigator.vibrate) navigator.vibrate(12);
  }

  function lock(p){ locked = p; feedback(p.kind === 'APEX' ? 880 : 520); renderIntel(); }
  function clearLock(){ locked = null; feedback(300); renderIntel(); }
  function cycle(){
    if (locked === null) lock(apex);
    else if (locked === apex) lock(nul);
    else clearLock();
  }

  $('#tkCycle').addEventListener('click', cycle);
  $('#tkClear').addEventListener('click', clearLock);
  $('#tkSpeed').addEventListener('input', e => { sweepRate = parseFloat(e.target.value); });

  // Pointer hit testing (mouse and touch)
  cv.style.touchAction = 'none';
  cv.style.cursor = 'crosshair';
  function toCanvas(e){
    const r = cv.getBoundingClientRect();
    return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
  }
  function blipPx(p){ return { x: W / 2 + p.x * R, y: H / 2 + p.y * R }; }
  cv.addEventListener('pointerdown', e => {
    const m = toCanvas(e);
    let hit = null, best = 24;
    for (const p of TARGETS){
      const q = blipPx(p);
      const d = Math.hypot(q.x - m.x, q.y - m.y);
      if (d < best){ best = d; hit = p; }
    }
    if (hit) lock(hit);
  });

  function stepApex(){
    apex.vx += (Math.random() - 0.5) * 0.06;
    apex.vy += (Math.random() - 0.5) * 0.06;
    const sp = Math.hypot(apex.vx, apex.vy) || 1;
    const max = 0.018;
    if (sp > max){ apex.vx = apex.vx / sp * max; apex.vy = apex.vy / sp * max; }
    apex.x += apex.vx; apex.y += apex.vy;
    if (Math.hypot(apex.x, apex.y) > 0.9){ apex.vx *= -1; apex.vy *= -1; }
    apex.field = Math.round(500 + ((Math.sin(t * 0.05) + 1) / 2) * 1000);
  }
  function stepNull(){
    nul.vx += (Math.random() - 0.5) * 0.004;
    nul.vy += (Math.random() - 0.5) * 0.004;
    const sp = Math.hypot(nul.vx, nul.vy) || 1;
    const max = 0.0035;
    if (sp > max){ nul.vx = nul.vx / sp * max; nul.vy = nul.vy / sp * max; }
    nul.x += nul.vx; nul.y += nul.vy;
    if (Math.hypot(nul.x, nul.y) > 0.8){ nul.vx *= -1; nul.vy *= -1; }
    nul.pulse = (Math.sin(t * 0.05) + 1) / 2;
  }

  function dist(p){ return Math.round(Math.hypot(p.x, p.y) * 500 + 20); }
  function threat(p){
    if (p.kind === 'APEX') return Math.hypot(p.x, p.y) < 0.4 ? 'CRITICAL' : 'HIGH';
    if (nul.pulse > 0.85) return 'CRITICAL';
    return Math.hypot(p.x, p.y) < 0.5 ? 'ELEVATED' : 'MODERATE';
  }
  function renderIntel(){
    const body = $('#tkIntelBody');
    if (!locked){
      body.innerHTML = '<div class="tk-none">NO LOCK. Tap a blip on the grid, or use CYCLE TARGET.</div>';
      return;
    }
    const p = locked;
    const sig = p.kind === 'APEX'
      ? 'ELECTRICAL FIELD OUTPUT ' + p.field + ' W (range 500 to 1500 W)'
      : 'EMP RADIUS ' + (nul.pulse > 0.85 ? '100 FT (PULSE)' : '30 FT (PASSIVE)');
    body.innerHTML =
      '<div class="tk-r"><span>TARGET</span><b>' + p.kind + '</b></div>' +
      '<div class="tk-r"><span>SIM RANGE</span><b>' + dist(p) + ' M</b></div>' +
      '<div class="tk-r"><span>THREAT</span><b class="tk-threat">' + threat(p) + '</b></div>' +
      '<div class="tk-sig">' + sig + '</div>';
  }

  function drawGrid(){
    ctx.fillStyle = OBS; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = CRIMSON; ctx.lineWidth = 1;
    for (const r of [0.33, 0.66, 1]){
      ctx.globalAlpha = r === 1 ? 0.7 : 0.35;
      ctx.beginPath(); ctx.arc(W / 2, H / 2, R * r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.moveTo(W / 2, 6); ctx.lineTo(W / 2, H - 6); ctx.moveTo(6, H / 2); ctx.lineTo(W - 6, H / 2); ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = HI; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(10, 30); ctx.lineTo(10, 10); ctx.lineTo(40, 10); ctx.moveTo(W - 10, H - 30); ctx.lineTo(W - 10, H - 10); ctx.lineTo(W - 40, H - 10); ctx.stroke();
    const a = sweep;
    const g = ctx.createLinearGradient(W / 2, H / 2, W / 2 + Math.cos(a) * R, H / 2 + Math.sin(a) * R);
    g.addColorStop(0, 'rgba(184,28,28,0)'); g.addColorStop(1, 'rgba(184,28,28,0.35)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(W / 2, H / 2); ctx.arc(W / 2, H / 2, R, a - 0.35, a); ctx.closePath(); ctx.fill();
  }

  function drawBlip(p, color){
    const q = blipPx(p);
    if (p.kind === 'NULL'){
      const rr = 6 + p.pulse * 18;
      ctx.strokeStyle = color; ctx.globalAlpha = 1 - p.pulse * 0.8; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(q.x, q.y, p.kind === 'APEX' ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.font = '11px ui-monospace, monospace';
    ctx.fillText(p.kind, q.x + 9, q.y - 8);
    if (p.kind === 'APEX'){
      ctx.globalAlpha = 0.35; ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - p.vx * 900, q.y - p.vy * 900); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function drawReticle(p){
    const q = blipPx(p);
    const pulse = (Math.sin(t * 0.15) + 1) / 2;
    ctx.strokeStyle = HI; ctx.lineWidth = 2; ctx.globalAlpha = 0.6 + pulse * 0.4;
    ctx.beginPath(); ctx.arc(q.x, q.y, 16 + pulse * 3, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(q.x - 26, q.y); ctx.lineTo(q.x - 12, q.y);
    ctx.moveTo(q.x + 12, q.y); ctx.lineTo(q.x + 26, q.y);
    ctx.moveTo(q.x, q.y - 26); ctx.lineTo(q.x, q.y - 12);
    ctx.moveTo(q.x, q.y + 12); ctx.lineTo(q.x, q.y + 26);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function updateText(){
    const dA = Math.hypot(apex.x, apex.y), dN = Math.hypot(nul.x, nul.y);
    const lines = [];
    lines.push(dA < 0.55 ? 'ACQUISITION LOCKED // APEX' : 'TRACKING // APEX');
    if (nul.pulse > 0.85) lines.push('PULSE DETECTED // NULL');
    else if (dN < 0.5) lines.push('PROXIMITY // NULL');
    else lines.push('MONITORING // NULL');
    if (locked) lines.push('MANUAL LOCK // ' + locked.kind);
    stat.innerHTML = lines.map(x => '<div class="tk-line">' + x + '</div>').join('');
    list.innerHTML =
      '<div class="tk-row"><span>APEX</span><span>' + Math.round(dA * 100) + '% RANGE</span></div>' +
      '<div class="tk-row"><span>NULL</span><span>' + Math.round(dN * 100) + '% RANGE</span></div>';
  }

  function frame(){
    t++;
    sweep = (sweep + sweepRate) % (Math.PI * 2);
    stepApex(); stepNull();
    drawGrid();
    drawBlip(nul, HI);
    drawBlip(apex, HOT);
    if (locked) drawReticle(locked);
    if (t % 10 === 0){ updateText(); renderIntel(); }
    requestAnimationFrame(frame);
  }
  renderIntel();
  frame();
})();
