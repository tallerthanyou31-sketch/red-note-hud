(function(){
  const $ = s => document.querySelector(s);
  const grid = $("#telGrid");
  const stamp = $("#telStamp");
  const refreshBtn = $("#telRefresh");

  function row(label, value, cls){
    return `<div class="tel-row"><span class="tel-k">${label}</span><span class="tel-v ${cls||""}">${value}</span></div>`;
  }

  function osFromUA(ua){
    let os = "UNKNOWN OS";
    if (/Windows NT 10/.test(ua)) os = "WINDOWS 10/11";
    else if (/Windows/.test(ua)) os = "WINDOWS";
    else if (/Android (\d+(\.\d+)?)/.test(ua)) os = "ANDROID " + ua.match(/Android (\d+(\.\d+)?)/)[1];
    else if (/iPhone|iPad|iPod/.test(ua)) { const m = ua.match(/OS (\d+[_.]\d+)/); os = "iOS " + (m ? m[1].replace("_",".") : ""); }
    else if (/Mac OS X/.test(ua)) os = "MACOS";
    else if (/CrOS/.test(ua)) os = "CHROME OS";
    else if (/Linux/.test(ua)) os = "LINUX";
    return os.trim();
  }

  function browserFromUA(ua){
    if (/Edg\//.test(ua)) return "EDGE";
    if (/OPR\//.test(ua)) return "OPERA";
    if (/Firefox\//.test(ua)) return "FIREFOX";
    if (/Chrome\//.test(ua)) return "CHROME";
    if (/Safari\//.test(ua)) return "SAFARI";
    return "UNKNOWN";
  }

  function netInfo(){
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return { type: "NOT EXPOSED", down: "--", rtt: "--", save: "--" };
    return {
      type: (c.effectiveType || "UNKNOWN").toUpperCase(),
      down: c.downlink != null ? c.downlink + " Mbps" : "--",
      rtt: c.rtt != null ? c.rtt + " ms" : "--",
      save: c.saveData ? "ON" : "OFF"
    };
  }

  function render(batt){
    const ua = navigator.userAgent || "";
    const sw = window.screen ? window.screen.width : 0;
    const sh = window.screen ? window.screen.height : 0;
    const dpr = window.devicePixelRatio || 1;
    const n = netInfo();
    const online = navigator.onLine ? "ONLINE" : "OFFLINE";
    const lang = navigator.language || "--";
    const cores = navigator.hardwareConcurrency || "--";
    const mem = navigator.deviceMemory ? navigator.deviceMemory + " GB" : "NOT EXPOSED";
    const touch = (navigator.maxTouchPoints || 0) > 0 ? "YES" : "NO";
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "--";

    let battHtml;
    if (batt === null) battHtml = row("BATTERY", "NOT SUPPORTED", "dim");
    else if (batt === undefined) battHtml = row("BATTERY", "PENDING", "dim");
    else {
      const pct = Math.round(batt.level * 100);
      const cls = pct <= 20 ? "warn" : "ok";
      battHtml = row("CELL CHARGE", pct + "%", cls) + row("CHARGING", batt.charging ? "YES" : "NO");
    }

    grid.innerHTML = [
      row("OPERATING SYSTEM", osFromUA(ua)),
      row("BROWSER", browserFromUA(ua)),
      row("SCREEN", sw + " x " + sh),
      row("PIXEL RATIO", dpr + "x"),
      row("NETWORK", n.type, n.type === "NOT EXPOSED" ? "dim" : "ok"),
      row("DOWNLINK", n.down),
      row("RTT", n.rtt),
      row("DATA SAVER", n.save),
      row("LINK STATE", online, navigator.onLine ? "ok" : "warn"),
      battHtml,
      row("CORES", cores),
      row("DEVICE MEMORY", mem),
      row("TOUCH POINTS", touch),
      row("LANGUAGE", lang),
      row("TIME ZONE", tz)
    ].join("");
    stamp.textContent = "SYNC " + new Date().toLocaleTimeString("en-US",{hour12:false});
  }

  let battRef = undefined;
  async function loadBattery(){
    if (!navigator.getBattery) { battRef = null; return; }
    try {
      const b = await navigator.getBattery();
      const snap = () => ({ level: b.level, charging: b.charging });
      battRef = snap();
      b.addEventListener("levelchange", () => { battRef = snap(); render(battRef); });
      b.addEventListener("chargingchange", () => { battRef = snap(); render(battRef); });
    } catch(e) { battRef = null; }
  }

  async function refresh(){
    await loadBattery();
    render(battRef);
  }

  refreshBtn.addEventListener("click", refresh);
  const conn = navigator.connection;
  if (conn && conn.addEventListener) conn.addEventListener("change", () => render(battRef));
  window.addEventListener("online", () => render(battRef));
  window.addEventListener("offline", () => render(battRef));
  refresh();
})();
