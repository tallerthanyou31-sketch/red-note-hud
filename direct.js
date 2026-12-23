(function(){
  const $ = s => document.querySelector(s);
  const overlay = $("#direct"), openBtn = $("#directOpen"), closeBtn = $("#directClose");
  const orb = $("#orb"), live = $("#liveText"), feed = $("#directFeed"), tap = $("#tapBtn");
  const state = $("#directState"), dForm = $("#directForm"), dInput = $("#directInput");
  const logSrc = $("#commsLog"), statusSrc = $("#commsStatus");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const synth = window.speechSynthesis || null;
  const SILENCE_MS = 1300;

  // ---- Operator profiles ----
  const OPERATORS = {
    zo:        { name: "ZO V.2",    accent: "#7a0f0f", hi: "#b81c1c", glow: "184,28,28",   pitch: 0.8, rate: 1.05, tag: "DEEP TACTICAL" },
    stopwatch: { name: "STOPWATCH", accent: "#1d4f9c", hi: "#3d8bff", glow: "61,139,255",  pitch: 1.0, rate: 1.0,  tag: "RESONANCE SUPPORT" },
    apex:      { name: "APEX",      accent: "#9c7a00", hi: "#ffd23f", glow: "255,210,63",  pitch: 1.15, rate: 1.2, tag: "BOLT HUD COMBAT" }
  };
  // Persona replies, used by the comms engine for each operator
  const PERSONA = {
    zo: null,
    stopwatch: {
      greet: "Stopwatch on the resonance channel. Signal is clean. What do you need, friend?",
      fallback: ["Got it. Let me check the resonance logs and get back to you.", "Copy. Systems are steady on my end.", "Easy, one step at a time. I have your back."],
      intents: [
        [/\b(hello|hi|hey|stopwatch)\b/, "Hey, it is Stopwatch. Resonance channel is open and I am listening."],
        [/\b(help|fix|broken|error|bug|tech|support)\b/, "Let's troubleshoot it. Tell me what the HUD is doing and what you expected instead."],
        [/\b(battery|power)\b/, "Power bus is the first thing I would check. Watch the draw profile and keep an eye on the cell charge."],
        [/\b(null)\b/, "Null's pulse is a real threat to electronics. Keep the Faraday shielding on and stay out of the aura."],
        [/\b(apex)\b/, "Apex is on a different channel right now. Switch over to Apex if you need him on the line."]
      ]
    },
    apex: {
      greet: "Apex here. Bolt HUD is live. Talk to me, what are we hitting?",
      fallback: ["Move! Give me the next target.", "Hit it hard and keep moving.", "Bolt HUD is ready. Say the word."],
      intents: [
        [/\b(hello|hi|hey|apex)\b/, "Apex on the line. Bolt HUD is hot. Let's go!"],
        [/\b(fight|combat|attack|hit|target|enemy)\b/, "Target acquired. Lock in and go in fast. Keep your shield up on the approach."],
        [/\b(null)\b/, "Null! Hold the Faraday line and keep your distance from the aura. We take him down together."],
        [/\b(stopwatch)\b/, "Stopwatch is on the resonance line. He's solid, ask him for the tech side."],
        [/\b(battery|power)\b/, "Power is fine for a sprint. Keep the draw under control and we are good."]
      ]
    }
  };

  let operator = "zo";
  let rec = null, active = false, listening = false, zoBusy = false, holding = false;
  let lastText = "", silenceTimer = null;

  function setState(s){ state.textContent = s; }

  function applyOperator(key){
    operator = key;
    const o = OPERATORS[key];
    const r = document.documentElement.style;
    r.setProperty("--op-accent", o.accent);
    r.setProperty("--op-hi", o.hi);
    r.setProperty("--op-glow", o.glow);
    overlay.dataset.op = key;
    document.querySelectorAll(".op-tab").forEach(b => {
      const on = b.dataset.op === key;
      b.classList.toggle("active", on);
      b.setAttribute("aria-pressed", on ? "true" : "false");
    });
    $("#opTag").textContent = o.name + " // " + o.tag;
    const w = $("#wave");
    if (w) w.dataset.op = key;
  }

  function typeInto(el, text, speed){
    clearInterval(el._t);
    let i = 0; el.textContent = "";
    el._t = setInterval(() => {
      el.textContent = text.slice(0, ++i);
      if (i >= text.length) clearInterval(el._t);
    }, speed || 18);
  }

  function addFeed(who, text, typewriter){
    const d = document.createElement("div");
    d.className = "dl " + (who === "OPERATOR" ? "op" : "zo");
    const w = document.createElement("span"); w.className = "who";
    w.textContent = who === "OPERATOR" ? "OPERATOR >>" : OPERATORS[who.toLowerCase()].name + " >>";
    const t = document.createElement("span"); t.className = "txt";
    d.appendChild(w); d.appendChild(t);
    feed.appendChild(d); feed.scrollTop = feed.scrollHeight;
    if (typewriter) typeInto(t, text, 18); else t.textContent = text;
  }

  // Persona replies for Stopwatch and Apex. ZO replies still come from the comms engine.
  function personaReply(key, text){
    const p = PERSONA[key];
    const t = text.toLowerCase().replace(/[^a-z0-9 ]/g," ").replace(/\s+/g," ").trim();
    for (const [re, reply] of p.intents) if (re.test(t)) return reply;
    return p.fallback[Math.floor(Math.random()*p.fallback.length)];
  }

  function speakAs(key, text){
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const o = OPERATORS[key];
    const vs = synth.getVoices().filter(v => /^en/i.test(v.lang));
    u.voice = vs[0] || null;
    u.pitch = o.pitch; u.rate = o.rate; u.volume = 1;
    u.onstart = () => { zoBusy = true; orb.classList.add("speaking"); setState(o.name + " TRANSMITTING"); if (listening && rec) { try { rec.stop(); } catch(_){} } };
    u.onend = u.onerror = () => { zoBusy = false; orb.classList.remove("speaking"); if (active && !holding) { setState("RESUMING LISTEN"); startListen(); } else if (!active) setState("STANDBY"); };
    synth.speak(u);
  }

  // Mirror ZO replies from the existing comms engine (only when ZO is the selected operator)
  new MutationObserver(muts => {
    muts.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType === 1 && n.classList.contains("zo") && !n.dataset.seen){
        n.dataset.seen = "1";
        const msg = n.querySelector(".msg");
        if (msg && operator === "zo") addFeed("zo", msg.textContent, true);
      }
    }));
  }).observe(logSrc, { childList: true });

  // Track ZO speaking state from the existing status line (ZO only)
  new MutationObserver(() => {
    if (operator !== "zo") return;
    const t = statusSrc.textContent || "";
    if (/transmitting/i.test(t)){
      zoBusy = true;
      orb.classList.add("speaking");
      setState("ZO V.2 TRANSMITTING");
      if (listening && rec) { try { rec.stop(); } catch(_){} }
    } else if (zoBusy){
      zoBusy = false;
      orb.classList.remove("speaking");
      if (active && !holding) { setState("RESUMING LISTEN"); startListen(); }
      else if (!active) setState("STANDBY");
    }
  }).observe(statusSrc, { childList: true, characterData: true, subtree: true });

  function send(text){
    text = (text || "").trim();
    if (!text) return;
    addFeed("OPERATOR", text, false);
    live.textContent = "";
    if (operator === "zo"){
      const inp = $("#commsInput"), form = $("#commsForm");
      inp.value = text;
      form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
    } else {
      const reply = personaReply(operator, text);
      setTimeout(() => { addFeed(operator, reply, true); speakAs(operator, reply); }, 250);
    }
  }

  function commit(){
    clearTimeout(silenceTimer);
    const t = lastText.trim();
    lastText = "";
    if (!t) return;
    if (listening && rec) { try { rec.stop(); } catch(_){} }
    send(t);
  }

  function startListen(){
    if (!rec || !active || zoBusy || listening || holding) return;
    try { rec.start(); } catch(err) { setState("MIC BUSY"); }
  }

  function initRec(){
    if (!SR){
      tap.disabled = true; tap.textContent = "VOICE UNAVAILABLE";
      setState("TEXT ONLY");
      return;
    }
    rec = new SR();
    rec.lang = "en-US"; rec.continuous = true; rec.interimResults = true; rec.maxAlternatives = 1;
    rec.onstart = () => { listening = true; orb.classList.add("listening"); if (!holding) setState("LISTENING"); };
    rec.onresult = e => {
      if (holding) return;
      let interim = "", fin = "";
      for (let i = e.resultIndex; i < e.results.length; i++){
        const r = e.results[i];
        if (r.isFinal) fin += r[0].transcript; else interim += r[0].transcript;
      }
      const cur = (fin + interim).trim();
      live.textContent = cur;
      lastText = cur;
      orb.classList.add("hot");
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(commit, SILENCE_MS);
    };
    rec.onerror = e => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      setState("MIC ERROR: " + (e.error || "unknown").toUpperCase());
      active = false; tap.textContent = "TAP TO ENGAGE"; tap.classList.remove("on");
    };
    rec.onend = () => {
      listening = false;
      orb.classList.remove("listening", "hot");
      if (active && !zoBusy && !holding) { try { rec.start(); } catch(_){} }
      else if (!active) setState("STANDBY");
    };
  }

  function engage(){
    active = true;
    tap.textContent = "DISENGAGE"; tap.classList.add("on");
    if (synth && synth.speaking) synth.cancel();
    startListen();
  }
  function disengage(){
    active = false;
    tap.textContent = "TAP TO ENGAGE"; tap.classList.remove("on");
    clearTimeout(silenceTimer);
    lastText = "";
    if (listening && rec) { try { rec.stop(); } catch(_){} }
    setState("STANDBY");
  }

  // ---- Manual override: hold the orb to interrupt voice output and clear the buffer ----
  function overrideStart(e){
    if (e) e.preventDefault();
    holding = true;
    orb.classList.add("override");
    // Interrupt any active TTS, including ZO voice output and persona speech
    if (synth) { try { synth.cancel(); } catch(_){} }
    zoBusy = false;
    // Reset the voice engine state and clear the current buffer
    clearTimeout(silenceTimer);
    lastText = "";
    live.textContent = "";
    orb.classList.remove("speaking", "hot");
    if (listening && rec) { try { rec.abort ? rec.abort() : rec.stop(); } catch(_){} }
    setState("OVERRIDE HELD");
  }
  function overrideEnd(){
    if (!holding) return;
    holding = false;
    orb.classList.remove("override");
    if (active){ setState("RESUMING LISTEN"); startListen(); }
    else setState("STANDBY");
  }
  orb.addEventListener("pointerdown", overrideStart);
  document.addEventListener("pointerup", overrideEnd);
  document.addEventListener("pointercancel", overrideEnd);
  orb.addEventListener("contextmenu", e => e.preventDefault());

  tap.addEventListener("click", () => { if (tap.disabled) return; active ? disengage() : engage(); });
  dForm.addEventListener("submit", e => { e.preventDefault(); send(dInput.value); dInput.value = ""; });

  document.querySelectorAll(".op-tab").forEach(b => b.addEventListener("click", () => {
    const key = b.dataset.op;
    if (!OPERATORS[key] || key === operator) return;
    if (synth) synth.cancel();
    zoBusy = false; orb.classList.remove("speaking");
    applyOperator(key);
    feed.innerHTML = "";
    const greet = key === "zo" ? "Operator channel switched to ZO V.2. Tap to engage." : PERSONA[key].greet;
    addFeed(key, greet, true);
    if (key !== "zo") speakAs(key, greet);
    setState(active ? "LISTENING" : "STANDBY");
  }));

  openBtn.addEventListener("click", () => {
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setState("STANDBY");
    applyOperator(operator);
    if (!feed.children.length) addFeed("zo", "Neural uplink open. Select an operator, tap to engage, then speak. I will answer when you pause.", true);
  });
  closeBtn.addEventListener("click", () => {
    disengage();
    overlay.classList.add("hidden");
    document.body.style.overflow = "";
  });

  initRec();
  applyOperator("zo");
})();
