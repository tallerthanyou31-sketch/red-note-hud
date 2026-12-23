(function(){
  const $ = s => document.querySelector(s);
  const feed = $("#directFeed"), logSrc = $("#commsLog"), foot = $("#directFeed");

  // Build the raw transcript from the neural uplink feed and the comms log
  function transcript(){
    const lines = [];
    const stamp = new Date().toISOString();
    lines.push("RED NOTE // H.E.L.M. TRANSCRIPT");
    lines.push("Exported: " + stamp);
    lines.push("");
    lines.push("-- NEURAL UPLINK --");
    feed.querySelectorAll(".dl").forEach(d => {
      const who = (d.querySelector(".who") || {}).textContent || "";
      const txt = (d.querySelector(".txt") || {}).textContent || "";
      lines.push(who.trim() + " " + txt.trim());
    });
    lines.push("");
    lines.push("-- COMMS LOG --");
    logSrc.querySelectorAll(".msg").forEach(m => lines.push(m.textContent.trim()));
    return lines.join("\n");
  }

  function flash(btn, text){
    const prev = btn.dataset.label || btn.textContent;
    btn.dataset.label = prev;
    btn.textContent = text;
    btn.classList.add("copied");
    setTimeout(() => { btn.textContent = prev; btn.classList.remove("copied"); }, 1400);
  }

  function download(text){
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "red-note-transcript-" + new Date().toISOString().replace(/[:.]/g, "-") + ".txt";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function copyText(text){
    if (navigator.clipboard && window.isSecureContext){
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }

  // Add the button to the comms feed panel (under the uplink open button)
  const btn = document.createElement("button");
  btn.id = "saveTranscript";
  btn.type = "button";
  btn.textContent = "SAVE TRANSCRIPT";
  const anchor = $("#directOpen");
  if (anchor) anchor.insertAdjacentElement("afterend", btn);

  btn.addEventListener("click", async () => {
    const text = transcript();
    // Copy to clipboard with a COPIED flash; fall back to a .txt download if copy is blocked
    try {
      const ok = await copyText(text);
      if (ok) { flash(btn, "COPIED"); return; }
    } catch (_) {}
    download(text);
    flash(btn, "SAVED .TXT");
  });
})();
