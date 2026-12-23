(function(){
  const $ = s => document.querySelector(s);
  const grid = $('#telGrid');
  const stamp = $('#telStamp');
  const refreshBtn = $('#telRefresh');
  let ac = null;
  let openKey = null;
  let lastBatt = undefined;
  let lastNet = null;

  // Tactical lore and diagnostics per stat. Filled from live readings.
  const LORE = {
    os: 'OS fingerprint from the user agent string. Useful to confirm which platform the HUD is running on. Spoofable, so treat as a hint.',
    browser: 'Browser family inferred from the user agent. Feature support (battery, network) depends on this.',
    screen: 'Viewport resolution in CSS pixels. Sets how much of the grid and comms panel you can see at once.',
    dpr: 'Pixel density. Higher values mean sharper canvas rendering but more GPU load on the tracker.',
    net: 'Effective connection class reported by the browser. 4G or better is needed for smooth Neural Uplink audio.',
    down: 'Estimated downlink throughput. Low values can stall voice replies from the comms engine.',
    rtt: 'Round trip time estimate in milliseconds. Lower is better. Above 300 ms expect lag between your speech and the reply.',
    save: 'Data saver is on. The browser may limit background traffic and some media.',
    link: 'Whether the browser currently has a network link. Offline means voice and comms replies cannot reach the engine.',
    batt: 'Remaining cell charge of this device. Below 20 percent the tracker and uplink should be treated as limited-power.',
    cores: 'Logical CPU cores. The tracker animation and the orb run on the main thread, so few cores can cause dropped frames.',
    mem: 'Approximate device memory in GB. Low memory limits how many panels and canvases stay smooth at once.',
    touch: 'Touch points available. If yes, blips and controls respond to taps as well as the mouse.',
    lang: 'Preferred language. Speech recognition in the uplink is set to en-US, so other languages may not transcribe.',
    tz: 'Time zone of this device. Used for the HUD clock and any timestamped logs.'
  };

  function ensureAudio(){
    try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); } catch(_){ ac = null; }
    return ac;
  }
  function tick(freq){
    const a = ensureAudio();
    if (!a) return;
    try {
      const o = a.createOscillator(), g = a.createGain();
      o.type = 'square'; o.frequency.value = freq || 640;
      g.gain.value = 0.03;
      o.connect(g); g.connect(a.destination);
      o.start(); o.stop(a.currentTime + 0.05);
    } catch(_){}
  }
  function haptic(ms){ if (navigator.vibrate) navigator.vibrate(ms || 10); }
  function glitch(el){
    el.classList.remove('glitch');
    void el.offsetWidth;
    el.classList.add('glitch');
  }

  function row(key, label, value, cls){
    return '<div class="tel-card" data-key="' + key + '" role="button" tabindex="0">' +
      '<div class="tel-row"><span class="tel-k">' + label + '</span><span class="tel-v ' + (cls || '') + '">' + value + '</span></div>' +
      (openKey === key ? '<div class="tel-detail">' + detailText(key) + '</div>' : '') +
      '</div>';
  }

  function detailText(key){
    const lore = LORE[key] || '';
    let live = '';
    if (key === 'net' && lastNet){
      live = '<div class="tel-live">PACKET LATENCY ~' + (lastNet.rtt ?? '--') + ' MS // DOWNLINK ~' + (lastNet.down ?? '--') + ' MBPS</div>';
    }
    if (key === 'batt' && lastBatt){
      const pct = Math.round(lastBatt.level * 100);
      const reserve = Math.round(pct / 100 * 1500);
      live = '<div class="tel-live">POWER RESERVE ~' + reserve + ' WH OF 1500 WH BUS // ' + (lastBatt.charging ? 'CHARGING' : 'DISCHARGING') + '</div>';
    }
    return live + '<p class="tel-lore">' + lore + '</p>';
  }

  function osFromUA(ua){
    let os = 'UNKNOWN OS';
    if (/Windows NT 10/.test(ua)) os = 'WINDOWS 10/11';
    else if (/Windows/.test(ua)) os = 'WINDOWS';
    else if (/Android (\d+(\.\d+)?)/.test(ua)) os = 'ANDROID ' + ua.match(/Android (\d+(\.\d+)?)/)[1];
    else if (/iPhone|iPad|iPod/.test(ua)) { const m = ua.match(/OS (\d+[_.]\d+)/); os = 'iOS ' + (m ? m[1].replace('_', '.') : ''); }
    else if (/Mac OS X/.test(ua)) os = 'MACOS';
    else if (/CrOS/.test(ua)) os = 'CHROME OS';
    else if (/Linux/.test(ua)) os = 'LINUX';
    return os.trim();
  }
  function browserFromUA(ua){
    if (/Edg\//.test(ua)) return 'EDGE';
    if (/OPR\//.test(ua)) return 'OPERA';
    if (/Firefox\//.test(ua)) return 'FIREFOX';
    if (/Chrome\//.test(ua)) return 'CHROME';
    if (/Safari\//.test(ua)) return 'SAFARI';
    return 'UNKNOWN';
  }
  function netInfo(){
    const c = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    if (!c) return { type: 'NOT EXPOSED', down: null, rtt: null, save: '--' };
    return {
      type: (c.effectiveType || 'UNKNOWN').toUpperCase(),
      down: c.downlink != null ? c.downlink : null,
      rtt: c.rtt != null ? c.rtt : null,
      save: c.saveData ? 'ON' : 'OFF'
    };
  }

  function render(batt){
    lastBatt = batt;
    const ua = navigator.userAgent || '';
    const sw = window.screen ? window.screen.width : 0;
    const sh = window.screen ? window.screen.height : 0;
    const dpr = window.devicePixelRatio || 1;
    const n = netInfo();
    lastNet = n;
    const cores = navigator.hardwareConcurrency || '--';
    const mem = navigator.deviceMemory ? navigator.deviceMemory + ' GB' : 'NOT EXPOSED';
    const touch = (navigator.maxTouchPoints || 0) > 0 ? 'YES' : 'NO';
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '--';
    let battHtml;
    if (batt === null) battHtml = row('batt', 'BATTERY', 'NOT SUPPORTED', 'dim');
    else if (batt === undefined) battHtml = row('batt', 'BATTERY', 'PENDING', 'dim');
    else {
      const pct = Math.round(batt.level * 100);
      battHtml = row('batt', 'CELL CHARGE', pct + '%', pct <= 20 ? 'warn' : 'ok');
    }
    grid.innerHTML = [
      row('os', 'OPERATING SYSTEM', osFromUA(ua)),
      row('browser', 'BROWSER', browserFromUA(ua)),
      row('screen', 'SCREEN', sw + ' x ' + sh),
      row('dpr', 'PIXEL RATIO', dpr + 'x'),
      row('net', 'NETWORK', n.type, n.type === 'NOT EXPOSED' ? 'dim' : 'ok'),
      row('down', 'DOWNLINK', n.down != null ? n.down + ' Mbps' : '--'),
      row('rtt', 'RTT', n.rtt != null ? n.rtt + ' ms' : '--'),
      row('save', 'DATA SAVER', n.save),
      row('link', 'LINK STATE', navigator.onLine ? 'ONLINE' : 'OFFLINE', navigator.onLine ? 'ok' : 'warn'),
      battHtml,
      row('cores', 'CORES', cores),
      row('mem', 'DEVICE MEMORY', mem),
      row('touch', 'TOUCH POINTS', touch),
      row('lang', 'LANGUAGE', navigator.language || '--'),
      row('tz', 'TIME ZONE', tz)
    ].join('');
    stamp.textContent = 'SYNC ' + new Date().toLocaleTimeString('en-US', { hour12: false });
  }

  let battRef = undefined;
  async function loadBattery(){
    if (!navigator.getBattery) { battRef = null; return; }
    try {
      const b = await navigator.getBattery();
      const snap = () => ({ level: b.level, charging: b.charging });
      battRef = snap();
      b.addEventListener('levelchange', () => { battRef = snap(); render(battRef); });
      b.addEventListener('chargingchange', () => { battRef = snap(); render(battRef); });
    } catch(e) { battRef = null; }
  }
  async function refresh(){ await loadBattery(); render(battRef); }

  // Delegated click: expand or collapse a stat card, with glitch, tick, and haptic feedback
  grid.addEventListener('click', e => {
    const card = e.target.closest('.tel-card');
    if (!card) return;
    const key = card.dataset.key;
    openKey = openKey === key ? null : key;
    glitch(card);
    tick(openKey ? 960 : 420);
    haptic(openKey ? 14 : 8);
    render(battRef);
  });
  grid.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('tel-card')){
      e.preventDefault(); e.target.click();
    }
  });

  refreshBtn.addEventListener('click', refresh);
  const conn = navigator.connection;
  if (conn && conn.addEventListener) conn.addEventListener('change', () => render(battRef));
  window.addEventListener('online', () => render(battRef));
  window.addEventListener('offline', () => render(battRef));
  refresh();
})();
