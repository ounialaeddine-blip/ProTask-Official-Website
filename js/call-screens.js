(() => {
  const WHY = {
    NotAllowedError: ["Camera or microphone access is blocked", "Allow access from the address bar, then try again."],
    NotFoundError: ["No camera or microphone was found", "Plug in a device, or join with your mic only."],
    NotReadableError: ["Another app may be using your camera or microphone", "Close other call apps, then try again."],
    server: ["ProTask could not be reached", "Wait a moment, then try again."],
    offline: ["Your network connection was lost", "Check your Wi-Fi, then try again."],
    unknown: ["The connection did not start", "Wait a moment, then try again."]
  };

  // Opens the REAL devices to test them, then releases them
  async function check(video) {
    if (!navigator.onLine) return "offline";
    // Ask the server first: without it the next page cannot even load.
    try { if (!(await fetch("/api/health", { cache: "no-store" })).ok) return "server"; }
    catch { return "server"; }
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video });
      s.getTracks().forEach(t => t.stop());
      return null;
    } catch (e) { return WHY[e.name] ? e.name : "unknown"; }
  }

  async function join(video, button) {
    button.disabled = true;
    const why = await check(video);
    window.PTFLOW.update({ mic: true, cam: video });
    if (why) return failed(why); // shown in place, so it works without a server
    location.href = window.PTFLOW.url("precall") + "&auto=1"; // same Joining screen as every other call
  }

  function failed(reason) {
    document.querySelector(".cs-ring")?.remove();
    const PT = window.PT, box = PT.page(), key = reason || PT.qs.get("why");
    const why = Object.hasOwn(WHY, key) ? key : "unknown";
    box.className = "page page--cs";
    box.innerHTML = `<section class="cs-card" aria-labelledby="csTitle">
      <div class="cs-icon" aria-hidden="true">!</div>
      <h1 id="csTitle">We couldn’t connect you to this call</h1>
      <p class="cs-muted">${PT.esc(window.PTFLOW.get().title)}</p>
      <div class="cs-reason" role="status"><b>${WHY[why][0]}</b><span>${WHY[why][1]}</span></div>
      <button class="btn btn--dark cs-wide" data-video="1">Try again</button>
      <button class="btn btn--line cs-wide" data-video="">Join with mic only</button>
      <div class="cs-links"><button class="btn" id="csCopy">Copy invite link</button><a class="btn" href="${PT.esc(window.PTFLOW.url("channel"))}">Back to chat</a></div>
      <p class="cs-muted">Still stuck? Ask your workspace admin for help.</p>
    </section>`;
    box.querySelectorAll("[data-video]").forEach(b => b.onclick = () => join(!!b.dataset.video, b));
    box.querySelector("#csCopy").onclick = () => navigator.clipboard.writeText(window.PTFLOW.link())
      .then(() => PT.toast("Link copied."), () => PT.toast("Could not copy the link."));
  }

  // Call PTCall.ring() when the server says someone is calling
  function ring() {
    if (document.querySelector(".cs-ring")) return;
    const PT = window.PT;
    const [caller, ...others] = PT.DATA.members.map(m => m.id).filter(id => id !== PT.me());
    const inside = others.slice(0, 3);
    if (!caller) return; // nobody else in the workspace yet
    // Sample incoming call until the server can send one
    window.PTFLOW.begin({ id: null, channel: "design-review", title: "Website redesign review", mic: true, cam: true, waiting: false });
    const d = document.createElement("dialog");
    d.className = "cs-ring";
    d.setAttribute("aria-labelledby", "csWho");
    d.innerHTML = `<div class="cs-caller">${PT.avatar(caller, 104)}</div>
      <h2 id="csWho">${PT.esc(PT.M(caller).name)} is calling you</h2>
      <p class="cs-muted">${PT.esc(window.PTFLOW.get().title)}</p>
      <div class="cs-inside">${inside.map(id => PT.avatar(id, 34)).join("")}</div>
      <p class="cs-muted">${inside.length} people are already in</p>
      <p class="cs-timer">Ringing <span>0:00</span></p>
      <div class="cs-actions">
        <button class="cs-round cs-no" data-a="decline"><i>✕</i>Decline</button>
        <button class="cs-round" data-a="audio"><i>🎙</i>Mic only</button>
        <button class="cs-round cs-yes" data-a="video" autofocus><i>✆</i>Accept</button>
      </div>`;
    document.body.append(d);
    let s = 0;
    const close = msg => { clearInterval(timer); d.close(); d.remove(); if (msg) PT.toast(msg); };
    const timer = setInterval(() => {
      d.querySelector(".cs-timer span").textContent = "0:" + String(++s).padStart(2, "0");
      if (s >= 30) close("Missed call.");
    }, 1000);
    d.addEventListener("cancel", e => { e.preventDefault(); close("Call declined."); });
    d.onclick = e => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      if (b.dataset.a === "decline") return close("Call declined.");
      clearInterval(timer);
      d.querySelectorAll("button").forEach(x => x.disabled = true);
      d.querySelector(".cs-timer").textContent = "Checking your devices…";
      join(b.dataset.a === "video", b);
    };
    d.showModal();
  }

  window.PTCall = { failed, ring };
})();
