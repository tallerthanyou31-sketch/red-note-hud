(function(){
  const $ = s => document.querySelector(s);
  const overlay = $("#direct"), openBtn = $("#directOpen"), closeBtn = $("#directClose");
  const orb = $("#orb"), live = $("#liveText"), feed = $("#directFeed"), tap = $("#tapBtn");
  const state = $("#directState"), dForm = $("#directForm"), dInput = $("#directInput");
  const logSrc = $("#commsLog"), statusSrc = $("#commsStatus");
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const synth = window.speechSynthesis || null;
  const SILENCE_MS = 1300;

  let rec = null, active = false, listening = false, zoBusy = false;
  let lastText = "", silenceTimer = null;

  function setState(s){ state.textContent = s; }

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
    d.className = "dl " + (who === "ZO" ? "zo" : "op");
    const w = document.createElement("span"); w.className = "who";
    w.textContent = who === "ZO" ? "ZO V.2 >>" : "OPERATOR >>";
    const t = document.createElement("span"); t.className = "txt";
    d.appendChild(w); d.appendChild(t);
    feed.appendChild(d); feed.scrollTop = feed.scrollHeight;
    if (typewriter) typeInto(t, text, 18); else t.textContent = text;
  }

  // Mirror ZO replies produced by the existing comms engine
  new MutationObserver(muts => {
    muts.forEach(m => m.addedNodes.forEach(n => {
      if (n.nodeType === 1 && n.classList.contains("zo") && !n.dataset.seen){
        n.dataset.seen = "1";
        const msg = n.querySelector(".msg");
        if (msg) addFeed("ZO", msg.textContent, true);
      }
    }));
  }).observe(logSrc, { childList: true });

  // Track ZO speaking state from the existing status line
  new MutationObserver(() => {
    const t = statusSrc.textContent || "";
    if (/transmitting/i.test(t)){
      zoBusy = true;
      orb.classList.add("speaking");
      setState("ZO V.2 TRANSMITTING");
      if (listening && rec) { try { rec.stop(); } catch(_){} }
    } else if (zoBusy){
      zoBusy = false;
      orb.classList.remove("speaking");
      if (active) { setState("RESUMING LISTEN"); startListen(); }
      else setState("STANDBY");
    }
  }).observe(statusSrc, { childList: true, characterData: true, subtree: true });

  function send(text){
    text = (text || "").trim();
    if (!text) return;
    addFeed("OPERATOR", text, false);
    live.textContent = "";
    const inp = $("#commsInput"), form = $("#commsForm");
    inp.value = text;
    form.dispatchEvent(new Event("submit", { cancelable: true, bubbles: true }));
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
    if (!rec || !active || zoBusy || listening) return;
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
    rec.onstart = () => { listening = true; orb.classList.add("listening"); setState("LISTENING"); };
    rec.onresult = e => {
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
      if (active && !zoBusy) { try { rec.start(); } catch(_){} }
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

  tap.addEventListener("click", () => { if (tap.disabled) return; active ? disengage() : engage(); });
  dForm.addEventListener("submit", e => { e.preventDefault(); send(dInput.value); dInput.value = ""; });

  openBtn.addEventListener("click", () => {
    overlay.classList.remove("hidden");
    document.body.style.overflow = "hidden";
    setState("STANDBY");
    if (!feed.children.length) addFeed("ZO", "Neural uplink open. Tap to engage, then speak. I will answer when you pause.", true);
  });
  closeBtn.addEventListener("click", () => {
    disengage();
    overlay.classList.add("hidden");
    document.body.style.overflow = "";
  });

  initRec();
})();
