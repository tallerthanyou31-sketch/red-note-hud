(function(){
  const $ = s => document.querySelector(s);
  const stats = [["COMBAT IQ",9.4],["REFLEXES",9.1],["DURABILITY",6.8],["STAMINA",8.5],["STEALTH",8.9]];
  const draws = [["BREACH / QUARANTINE",450],["FORESIGHT / ARCHITECT",350],["SHADOW / TRAUMA",300],["MAG-GRIP BOOTS",150],["HELMET EXPANSION",75],["H.E.L.M. ARRAY",45]];
  const CAP = 1500;
  const modes = {
    normal:{label:"NORMAL",draw:250,note:"Baseline operational load. Average 250 W."},
    recon:{label:"RECON / GHOST",draw:50,note:"Ultra-low RF and acoustic emissions. H.E.L.M. dimmed to Stealth Off lens."},
    foresight:{label:"FORESIGHT / ARCHITECT",draw:350,note:"10-Steps-Ahead engine at max overclock. Full plan on gauntlet OLED."},
    breach:{label:"BREACH & QUARANTINE",draw:450,note:"High-alert lockdown. Chokepoints and strobe compensation active."},
    shadow:{label:"SHADOW / TRAUMA",draw:300,note:"Bio-repair and thermal masking. Encrypted beacon to Apex and Stopwatch."}
  };
  let mode = "normal";
  let locks = 0;
  let nullOn = false;
  let cap = CAP;
  const blipsG = $("#blips");

  // boot sequence
  const lines = ["ZO V.2 TACTICAL OS  BOOT","> Mounting Faraday vault link .......... OK","> Calibrating H.E.L.M. array ........... OK","> Loading Chess-Engine CQC tree ........ OK","> Gauntlet OLED handshake .............. OK","> Mag-Grip coil alignment .............. OK","> Power bus 1500 Wh ................... OK","> Helmet expansion v2.4 seal ........... READY","","WELCOME, OPERATOR."];
  let li = 0, txt = "";
  const bootEl = $("#bootText");
  const timer = setInterval(() => {
    if (li < lines.length) { txt += lines[li++] + "\n"; bootEl.textContent = txt; }
    else { clearInterval(timer); setTimeout(() => { $("#boot").classList.add("hidden"); $("#hud").classList.remove("hidden"); }, 600); }
  }, 220);
  $("#boot").addEventListener("click", () => { $("#boot").classList.add("hidden"); $("#hud").classList.remove("hidden"); });

  // stats
  $("#stats").innerHTML = stats.map(([n,v]) => `<div class="stat"><div class="lbl"><span>${n}</span><span>${v.toFixed(1)}/10</span></div><div class="bar"><i style="width:${v*10}%"></i></div></div>`).join("");

  // clock
  const tick = () => { $("#clock").textContent = new Date().toLocaleTimeString("en-US",{hour12:false}); };
  tick(); setInterval(tick, 1000);

  // draws
  $("#draws").innerHTML = draws.map(([n,w]) => `<div class="draw"><span>${n}</span><span class="meter"><i style="width:${(w/450)*100}%"></i></span><span>${w} W</span></div>`).join("");

  // power sim: drains based on mode draw
  function renderPower(){
    const pct = Math.max(0, cap/CAP*100);
    $("#batFill").style.width = pct + "%";
    $("#batText").textContent = `${cap.toFixed(0)} / ${CAP} Wh  (${pct.toFixed(1)}%)`;
    const draw = modes[mode].draw;
    const hrs = cap / draw;
    const h = Math.floor(hrs), m = Math.round((hrs-h)*60);
    $("#runtime").textContent = `${h}h ${m}m at ${draw} W`;
  }
  setInterval(() => {
    cap = Math.max(0, cap - modes[mode].draw/3600);
    renderPower();
  }, 1000);
  renderPower();

  // radar blips
  function setBlips(n){
    blipsG.innerHTML = "";
    for (let i=0;i<n;i++){
      const a = Math.random()*Math.PI*2, r = 30 + Math.random()*100;
      const x = 150 + Math.cos(a)*r, y = 150 + Math.sin(a)*r;
      const c = document.createElementNS("http://www.w3.org/2000/svg","circle");
      c.setAttribute("cx",x); c.setAttribute("cy",y); c.setAttribute("r",5);
      c.setAttribute("class","blip" + (i===0?" locked":""));
      blipsG.appendChild(c);
    }
    locks = Math.min(n,3);
    $("#locks").textContent = locks;
  }
  const blipCount = {normal:2,recon:0,foresight:3,breach:4,shadow:1};
  function setMode(m){
    mode = m;
    $("#modeLabel").textContent = modes[m].label;
    $("#modeNote").textContent = modes[m].note;
    document.querySelectorAll("[data-mode]").forEach(b => b.classList.toggle("active", b.dataset.mode===m));
    setBlips(blipCount[m]);
    renderPower();
  }
  document.querySelectorAll("[data-mode]").forEach(b => b.addEventListener("click", () => setMode(b.dataset.mode)));
  setMode("normal");

  // heading
  let heading = 0;
  setInterval(() => {
    heading = (heading + 3) % 360;
    $("#heading").innerHTML = String(heading).padStart(3,"0") + "&deg;";
    const cols = "ABCDEFGH", col = cols[Math.floor(heading/45)%8];
    $("#grid").textContent = col + "-" + (Math.floor(heading/45)%8+1);
  }, 500);

  // latency sequences
  document.querySelectorAll(".lat").forEach(b => b.addEventListener("click", () => {
    const name = b.textContent.trim().split(/\s+/)[0];
    const s = parseFloat(b.dataset.lat);
    b.classList.add("firing");
    $("#latNote").textContent = `${name} deploying... ${s.toFixed(2)}s`;
    setTimeout(() => { b.classList.remove("firing"); $("#latNote").textContent = `${name} deployed in ${s.toFixed(2)}s. Status: NOMINAL.`; }, s*1000);
  }));

  // optic / audio / crt toggles
  $("#optic").addEventListener("change", e => { document.documentElement.style.setProperty("--crimson-hi", e.target.checked ? "#b81c1c" : "#7a7a7a"); });
  $("#crtToggle").addEventListener("change", e => $("#crt").classList.toggle("off", !e.target.checked));
  $("#audio").addEventListener("change", e => { $("#modeNote").textContent = e.target.checked ? modes[mode].note : "Audio channel muted."; });

  // null EMP sim
  $("#nullBtn").addEventListener("click", () => {
    nullOn = !nullOn;
    const el = $("#nullState");
    el.textContent = nullOn ? "AURA ACTIVE 30 FT" : "CLEAR";
    el.className = nullOn ? "warn" : "ok";
    $("#nullBtn").classList.toggle("active", nullOn);
    if (nullOn) { $("#latNote").textContent = "WARNING: EMP override. Rope dart reel offline."; }
  });
})();
