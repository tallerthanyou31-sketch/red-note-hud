(function(){
  const $ = s => document.querySelector(s);
  const cv = $("#trackCanvas");
  if (!cv) return;
  const ctx = cv.getContext("2d");
  const stat = $("#trackStatus");
  const list = $("#trackList");
  const CRIMSON = "#7a0f0f", HI = "#b81c1c", OBS = "#0a0a0b";
  const W = cv.width, H = cv.height, R = W / 2 - 6;

  // Simulated targets. Apex: fast, erratic. Null: slow, pulse-heavy.
  const apex = { x: 0.2, y: -0.3, vx: 0, vy: 0, kind: "APEX" };
  const nul  = { x: -0.25, y: 0.2, vx: 0, vy: 0, kind: "NULL", pulse: 0 };
  let t = 0;

  function stepApex(){
    // erratic: random heading jitter plus a fast base speed
    apex.vx += (Math.random() - 0.5) * 0.06;
    apex.vy += (Math.random() - 0.5) * 0.06;
    const sp = Math.hypot(apex.vx, apex.vy) || 1;
    const max = 0.018;
    if (sp > max){ apex.vx = apex.vx / sp * max; apex.vy = apex.vy / sp * max; }
    apex.x += apex.vx; apex.y += apex.vy;
    if (Math.hypot(apex.x, apex.y) > 0.9){ apex.vx *= -1; apex.vy *= -1; }
  }
  function stepNull(){
    // slow drift, pulses in place when the pulse phase peaks
    nul.vx += (Math.random() - 0.5) * 0.004;
    nul.vy += (Math.random() - 0.5) * 0.004;
    const sp = Math.hypot(nul.vx, nul.vy) || 1;
    const max = 0.0035;
    if (sp > max){ nul.vx = nul.vx / sp * max; nul.vy = nul.vy / sp * max; }
    nul.x += nul.vx; nul.y += nul.vy;
    if (Math.hypot(nul.x, nul.y) > 0.8){ nul.vx *= -1; nul.vy *= -1; }
    nul.pulse = (Math.sin(t * 0.05) + 1) / 2;
  }

  function toPx(p){ return { x: W / 2 + p.x * R, y: H / 2 + p.y * R }; }

  function drawGrid(){
    ctx.fillStyle = OBS; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = CRIMSON; ctx.lineWidth = 1;
    for (const r of [0.33, 0.66, 1]){
      ctx.globalAlpha = r === 1 ? 0.7 : 0.35;
      ctx.beginPath(); ctx.arc(W/2, H/2, R * r, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.moveTo(W/2, 6); ctx.lineTo(W/2, H-6); ctx.moveTo(6, H/2); ctx.lineTo(W-6, H/2); ctx.stroke();
    ctx.globalAlpha = 1;
    // circuit-trace accents at corners
    ctx.strokeStyle = HI; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(10, 30); ctx.lineTo(10, 10); ctx.lineTo(40, 10); ctx.moveTo(W-10, H-30); ctx.lineTo(W-10, H-10); ctx.lineTo(W-40, H-10); ctx.stroke();
    // sweep
    const a = (t * 0.03) % (Math.PI * 2);
    const g = ctx.createLinearGradient(W/2, H/2, W/2 + Math.cos(a) * R, H/2 + Math.sin(a) * R);
    g.addColorStop(0, "rgba(184,28,28,0)"); g.addColorStop(1, "rgba(184,28,28,0.35)");
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(W/2, H/2); ctx.arc(W/2, H/2, R, a - 0.35, a); ctx.closePath(); ctx.fill();
  }

  function drawBlip(p, color, big){
    const q = toPx(p);
    if (p.kind === "NULL"){
      const rr = 6 + p.pulse * 18;
      ctx.strokeStyle = color; ctx.globalAlpha = 1 - p.pulse * 0.8; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(q.x, q.y, rr, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.arc(q.x, q.y, big ? 5 : 4, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color; ctx.font = "11px ui-monospace, monospace";
    ctx.fillText(p.kind, q.x + 9, q.y - 8);
    if (p.kind === "APEX"){
      // trail
      ctx.globalAlpha = 0.35; ctx.strokeStyle = color; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - apex.vx * 900, q.y - apex.vy * 900); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  function status(){
    const dA = Math.hypot(apex.x, apex.y), dN = Math.hypot(nul.x, nul.y);
    const lines = [];
    if (dA < 0.55) lines.push("ACQUISITION LOCKED // APEX");
    else lines.push("TRACKING // APEX");
    if (nul.pulse > 0.85) lines.push("PULSE DETECTED // NULL");
    else if (dN < 0.5) lines.push("PROXIMITY // NULL");
    else lines.push("MONITORING // NULL");
    return lines;
  }

  let lastStatusUpdate = 0;
  function frame(){
    t++;
    stepApex(); stepNull();
    drawGrid();
    drawBlip(nul, HI, false);
    drawBlip(apex, "#ff4d4d", true);
    if (t - lastStatusUpdate > 15){
      lastStatusUpdate = t;
      const s = status();
      stat.innerHTML = s.map(x => `<div class="tk-line">${x}</div>`).join("");
      list.innerHTML = `<div class="tk-row"><span>APEX</span><span>${Math.round(Math.hypot(apex.x,apex.y)*100)}% RANGE</span></div><div class="tk-row"><span>NULL</span><span>${Math.round(Math.hypot(nul.x,nul.y)*100)}% RANGE</span></div>`;
    }
    requestAnimationFrame(frame);
  }
  frame();
})();
