(function(){
  const $ = s => document.querySelector(s);
  const log = $("#commsLog");
  const input = $("#commsInput");
  const ptt = $("#pttBtn");
  const status = $("#commsStatus");
  const canvas = $("#wave");
  const ctx = canvas.getContext("2d");
  const synth = window.speechSynthesis || null;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  let recog = null, listening = false, speaking = false, voice = null, pttHeld = false;

  // ---- Operator/state readouts pulled from the HUD ----
  function readCap(){ const t = $("#batText").textContent || ""; return t.split("/")[0].trim() || "--"; }
  function readMode(){ return $("#modeLabel").textContent || "NORMAL"; }
  function readRuntime(){ return $("#runtime").textContent || "--"; }
  function readNull(){ return $("#nullState").textContent || "CLEAR"; }

  const STATS = "Combat IQ 9.4. Reflexes 9.1. Durability 6.8. Stamina 8.5. Stealth 8.9.";
  const LAT = "Shield deploy 0.15 seconds. Helmet expansion 0.42 seconds. Rope dart 0.35 seconds.";

  // ---- Keyword intents (order matters: first match wins) ----
  const intents = [
    [/\\b(hello|hi|hey|zo|online|comms check)\\b/, () => "Comms link is open, operator. ZO V dot 2 is online and listening."],
    [/\\b(battery|power|charge|runtime|wh)\\b/, () => `Power bus reads ${readCap()} watt hours remaining. Current draw profile ${readMode()}. ${readRuntime()}.`],
    [/\\b(sitrep|situation|status|report|systems)\\b/, () => `Sitrep. Mode ${readMode()}. Power ${readCap()} watt hours. Null proximity ${readNull()}. H.E.L.M. targeting locked. Gauntlet OLED active. Vault link secure. Telemetry nominal.`],
    [/\\bnull\\b|glitch|emp/, () => `Null proximity is ${readNull()}. Null's aura is a hard override: it kills the rope dart reel and all high-tech gear within thirty feet. Recommend Faraday vault shielding. Telemetry nominal.`],
    [/\\bapex\\b/, () => "Apex is a trio ally. Encrypted beacon routing to Apex and Stopwatch is armed for Shadow Trauma mode. Channel open."],
    [/stopwatch/, () => "Stopwatch is a trio ally. Encrypted beacon routing is armed. Channel open."],
    [/weapon|sidearm|pistol|gun/, () => "Sidearm is the matte black pistol with red dot sight. Rope dart launches in 0.35 seconds from the right bracer. Shield deploys in 0.15 seconds from the left forearm."],
    [/threat|hostile|target|enemy|contact/, () => `Threat grid updated. Mode ${readMode()}. Target lock active. Chess engine projecting three move vectors. Null proximity ${readNull()}.`],
    [/covert|covert-9|covert 9/, () => "Covert-9 profile engaged. Recon Ghost emissions drop to sub-vocal. Logging exit routes and patrol timing."],
    [/stealth|ghost|recon|quiet/, () => "Stealth request acknowledged. Switching to Recon Ghost profile. Radio is sub-vocal only. H.E.L.M. dimmed to stealth lens."],
    [/hellcat|challenger|car|vehicle/, () => "Hellcat savings tracker: target 95,000 dollars for the matte black widebody Challenger SRT Hellcat. Forty percent of base pipeline income and fifty percent of bounties feed the fund."],
    [/stats|operator|combat|reflex|durab|stamina/, () => `Operator readout. ${STATS}`],
    [/latency|shield|helmet|rope|dart/, () => `Tactical latency. ${LAT}`],
    [/breach|quarantine|lockdown/, () => "Breach and quarantine mode ready. Four-path routing computed. Strobe compensation armed. Four hundred fifty watt draw."],
    [/foresight|plan|architect/, () => "Foresight engine at max overclock. Full plan loaded to gauntlet OLED. Three hundred fifty watt draw."],
    [/shadow|trauma|hurt|injur|medic/, () => "Shadow Trauma mode ready. Micro-coagulant sealing armed. Thermal masking on. Beacon to Apex and Stopwatch standing by."],
    [/normal|reset|stand ?down/, () => "Standing down to normal. Baseline load two hundred fifty watts."]
  ];

  const fallbacks = [
    "Acknowledged, operator. Telemetry nominal.",
    "Threat grid updated. Standing by for your next command.",
    "Command received. Logging to the sitrep feed.",
    "Copy that, operator. No hostile activity flagged.",
    "Input logged. Say sitrep for a full status readout."
  ];

  function respond(text){
    const t = text.toLowerCase().replace(/[^a-z0-9.\\- ]/g," ").trim();
    if (/^(help|commands)$/.test(t)) return "Try: sitrep, battery, null, apex, stopwatch, weapons, threats, covert-9, stealth, hellcat, stats, latency, breach, foresight, shadow, normal.";
    for (const [re, fn] of intents) if (re.test(t)) return fn();
    return fallbacks[Math.floor(Math.random()*fallbacks.length)];
  }

  // ---- Log ----
  function addLine(who, text){
    const d = document.createElement("div");
    d.className = "line " + (who === "ZO" ? "zo" : "op");
    const ts = new Date().toLocaleTimeString("en-US",{hour12:false});
    d.innerHTML = `<span class="ts">${ts}</span> <b>${who}</b> <span class="msg"></span>`;
    d.querySelector(".msg").textContent = text;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
  }

  // ---- Voice selection: prefer a deep English male voice ----
  function pickVoice(){
    if (!synth) return;
    const vs = synth.getVoices().filter(v => /^en/i.test(v.lang));
    const pref = [/google uk english male/i, /daniel/i, /david/i, /alex/i, /male/i, /google us english/i];
    for (const re of pref){ const v = vs.find(x => re.test(x.name)); if (v){ voice = v; return; } }
    voice = vs[0] || null;
  }
  if (synth){ pickVoice(); synth.onvoiceschanged = pickVoice; }

  // ---- Speech out, synced with waveform ----
  function speak(text){
    if (!synth) { setStatus("Speech synthesis unavailable. Reply shown as text."); return; }
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    if (voice) u.voice = voice;
    u.pitch = 0.8; u.rate = 1.05; u.volume = 1;
    u.onstart = () => { speaking = true; setStatus("ZO V.2 transmitting"); };
    u.onend = u.onerror = () => { speaking = false; setStatus("Channel idle"); };
    synth.speak(u);
  }

  function setStatus(s){ status.textContent = s; }

  // ---- Handle an operator message ----
  function handle(text){
    text = (text || "").trim();
    if (!text) return;
    addLine("OPERATOR", text);
    const reply = respond(text);
    setTimeout(() => { addLine("ZO", reply); speak(reply); }, 250);
  }

  // ---- Text fallback ----
  $("#commsForm").addEventListener("submit", e => { e.preventDefault(); handle(input.value); input.value = ""; });

  // ---- Speech recognition ----
  function initRecog(){
    if (!SR) {
      ptt.disabled = true; ptt.textContent = "VOICE UNAVAILABLE";
      setStatus("Voice input unsupported in this browser. Use text comms.");
      return;
    }
    recog = new SR();
    recog.lang = "en-US"; recog.interimResults = false; recog.continuous = false; recog.maxAlternatives = 1;
    recog.onstart = () => { listening = true; ptt.classList.add("active"); setStatus("Listening"); };
    recog.onresult = e => { const t = e.results[0][0].transcript; handle(t); };
    recog.onerror = e => { setStatus("Mic error: " + (e.error || "unknown")); };
    recog.onend = () => { listening = false; ptt.classList.remove("active"); if (!speaking) setStatus("Channel idle"); };
  }
  function startListen(){
    if (!recog || listening) return;
    try { synth && synth.cancel(); recog.start(); } catch(err) { setStatus("Mic busy, try again."); }
  }
  function stopListen(){ if (recog && listening) recog.stop(); }
  // Push to talk: hold to talk, release to send. Tap also works via click on touch devices.
  ptt.addEventListener("pointerdown", e => { e.preventDefault(); pttHeld = true; startListen(); });
  ptt.addEventListener("pointerup", () => { if (pttHeld){ pttHeld = false; stopListen(); } });
  ptt.addEventListener("pointerleave", () => { if (pttHeld){ pttHeld = false; stopListen(); } });
  initRecog();

  // ---- Waveform: animates while speaking, flat while idle ----
  let phase = 0;
  function draw(){
    const w = canvas.width, h = canvas.height;
    ctx.clearRect(0,0,w,h);
    ctx.strokeStyle = speaking || listening ? "#b81c1c" : "#3a1212";
    ctx.lineWidth = 2; ctx.shadowColor = "#b81c1c"; ctx.shadowBlur = speaking ? 8 : 0;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 3){
      const amp = speaking ? (h/2.5) * (0.35 + 0.65*Math.abs(Math.sin(phase*1.7 + x*0.05)*Math.cos(phase*0.6 + x*0.02))) : listening ? h/10 : 1;
      const y = h/2 + Math.sin(phase*2 + x*0.08) * amp;
      x === 0 ? ctx.moveTo(x,y) : ctx.lineTo(x,y);
    }
    ctx.stroke();
    phase += speaking ? 0.25 : 0.05;
    requestAnimationFrame(draw);
  }
  draw();

  // Greeting
  addLine("ZO", "ZO V dot 2 online. Comms channel open. Say sitrep for a status readout.");
})();
