(() => {
  const NOTES = "pt_call_notes_demo"; // same store as the call summary
  const svg = d => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const I = {
    mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
    cam: "M3 7h12v10H3zM15 10l6-3v10l-6-3",
    share: "M3 5h18v12H3zM8 21h8M12 14V8M9 11l3-3 3 3",
    hand: "M8 12V5a1.5 1.5 0 0 1 3 0v6V4a1.5 1.5 0 0 1 3 0v7V6a1.5 1.5 0 0 1 3 0v9a6 6 0 0 1-11 3l-3-5a1.5 1.5 0 0 1 3-1z",
    react: "M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01",
    people: "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 7M18 14a7 7 0 0 1 4 7",
    chat: "M4 5h16v11H9l-5 4z",
    notes: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3"
  };
  const btn = (act, label, extra = "") => `<button class="lc-b" data-act="${act}" ${extra}>${svg(I[act])}<span>${label}</span></button>`;

  function render() {
    const PT = window.PT, box = PT.page(), esc = PT.esc, me = PT.me();
    box.className = "page page--lc";
    if (box.querySelector(".lc")) return;
    document.querySelector(".shell")?.classList.add("is-collapsed");
    const others = PT.DATA.members.map(m => m.id).filter(id => id !== me).slice(0, 5); // sample people
    const name = id => esc(PT.M(id).name);
    const tile = id => `<figure class="lc-tile" data-id="${id}">${id === me ? '<video autoplay muted playsinline hidden></video>' : ""}${PT.avatar(id, 96)}<figcaption>${id === me ? "You" : name(id)} <b class="lc-flag"></b></figcaption></figure>`;
    box.innerHTML = `<div class="lc">
      <header><h1>${esc(window.PTFLOW.get().title)}</h1><time>0:00</time><button class="lc-copy">Copy link</button><button data-act="full" aria-pressed="false">Full screen</button></header>
      <div class="lc-main">
        <div class="lc-grid"><figure class="lc-tile lc-screen" hidden><video autoplay muted playsinline></video><figcaption>You are presenting</figcaption><button data-act="zoom">Enlarge screen</button></figure>${[...others, me].map(tile).join("")}</div>
        <aside class="lc-side" hidden>
          <header><h2></h2><button data-act="close" aria-label="Close panel">✕</button></header>
          <ul data-panel="people">${[me, ...others].map(id => `<li>${PT.avatar(id, 32)} ${name(id)}${id === me ? " (you)" : ""}</li>`).join("")}</ul>
          <ul data-panel="chat"></ul><ul data-panel="notes"></ul>
          <form><input maxlength="500" aria-label="Message or note" required><label><input type="checkbox"> Action item</label><button>Add</button></form>
        </aside>
      </div>
      <div class="lc-emojis" hidden>${["👍", "👏", "❤️", "😂", "🎉"].map(e => `<button data-emoji="${e}">${e}</button>`).join("")}</div>
      <nav aria-label="Call controls">
        ${btn("mic", "Mic", 'aria-pressed="false"')}${btn("cam", "Camera", 'aria-pressed="false"')}${btn("share", "Share", 'aria-pressed="false"')}${btn("hand", "Raise", 'aria-pressed="false"')}${btn("react", "React", 'aria-expanded="false"')}${btn("people", "People")}${btn("chat", "Chat")}${btn("notes", "Notes")}
        <button class="lc-leave">Leave</button>
      </nav>
      <dialog aria-label="Leave the call"><p>Leave the call?</p><form method="dialog"><button value="stay" autofocus>Stay</button><button value="leave" class="lc-leave">Leave</button></form></dialog>
    </div>`;

    const q = s => box.querySelector(s), all = s => box.querySelectorAll(s);
    const mine = q(`.lc-tile[data-id="${me}"]`), side = q(".lc-side"), form = q(".lc-side form"), dialog = q("dialog");
    const media = { mic: null, cam: null, share: null };
    let ctx, frame, panel = "", left = false;
    const start = window.PTFLOW.start().startedAt;
    window.PTACT.enter(); // updates the call card in the chat
    setInterval(() => {
      const s = Math.floor((Date.now() - start) / 1000);
      q("time").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    }, 1000);

    function paint(kind) {
      const on = !!media[kind];
      q(`[data-act="${kind}"]`).setAttribute("aria-pressed", on);
      if (kind === "cam") { mine.querySelector("video").srcObject = media.cam; mine.querySelector("video").hidden = !on; mine.querySelector(".avatar").hidden = on; }
      if (kind === "share") { q(".lc-screen video").srcObject = media.share; q(".lc-screen").hidden = !on;
        q(".lc-grid").classList.toggle("is-presenting", on);
        q('[data-act="share"] span').textContent = on ? "Stop presenting" : "Share";
        if (!on && document.fullscreenElement === q(".lc-screen")) document.exitFullscreen();
      }
      if (kind === "mic") { cancelAnimationFrame(frame); ctx?.close(); ctx = null; mine.classList.remove("is-speaking"); if (on) listen(media.mic); }
    }
    // Highlights your own tile while your voice is heard. Nothing is recorded.
    function listen(stream) {
      ctx = new AudioContext();
      const an = ctx.createAnalyser(), data = new Uint8Array(an.fftSize);
      ctx.createMediaStreamSource(stream).connect(an);
      (function loop() {
        an.getByteTimeDomainData(data);
        mine.classList.toggle("is-speaking", data.some(v => Math.abs(v - 128) > 12));
        frame = requestAnimationFrame(loop);
      })();
    }
    function stop(kind) { media[kind]?.getTracks().forEach(t => t.stop()); media[kind] = null; paint(kind); }

    async function toggle(kind) {
      if (media[kind]) return stop(kind);
      const b = q(`[data-act="${kind}"]`);
      b.disabled = true;
      try {
        const stream = kind === "share" ? await navigator.mediaDevices.getDisplayMedia({ video: true })
          : await navigator.mediaDevices.getUserMedia(kind === "mic" ? { audio: true } : { video: true });
        if (left) return stream.getTracks().forEach(t => t.stop());
        media[kind] = stream;
        stream.getTracks()[0].onended = () => stop(kind);
        paint(kind);
      } catch {
        PT.toast(kind === "share" ? "Screen sharing did not start." : "Access failed. Check your browser permissions.");
      } finally { b.disabled = false; }
    }

    const notes = () => { try { const n = JSON.parse(localStorage.getItem(NOTES)); return Array.isArray(n) ? n : []; } catch { return []; } };
    const line = (who, text, tag) => `<li><div><small>${name(who)}${tag ? " · Action item" : ""}</small><p>${esc(text)}</p></div></li>`;
    const drawNotes = () => q('[data-panel="notes"]').innerHTML = notes().filter(n => n.call === window.PTFLOW.get().key).map(n => line(n.by, n.text, n.action)).join("");

    function open(next) {
      panel = panel === next ? "" : next;
      side.hidden = !panel;
      all("[data-panel]").forEach(u => u.hidden = u.dataset.panel !== panel);
      ["people", "chat", "notes"].forEach(p => q(`nav [data-act="${p}"]`).setAttribute("aria-pressed", p === panel));
      q(".lc-side h2").textContent = { people: "People", chat: "Call chat", notes: "Notes" }[panel] || "";
      form.hidden = panel === "people";
      form.querySelector("label").hidden = panel !== "notes";
      form.reset();
      if (panel === "notes") drawNotes();
    }

    // The CSS class fills the page even where the browser has no full screen (iPhone)
    function setFull(on, fromBrowser) {
      q(".lc").classList.toggle("is-full", on);
      const b = q('[data-act="full"]');
      b.setAttribute("aria-pressed", on);
      b.textContent = on ? "Exit full screen" : "Full screen";
      if (fromBrowser) return;
      const root = document.documentElement;
      if (on) root.requestFullscreen?.().catch(() => {});
      else if (document.fullscreenElement) document.exitFullscreen();
    }
    document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement) setFull(false, true); });
    addEventListener("keydown", e => { if (e.key === "Escape" && !dialog.open) setFull(false); });

    function leave() {
      left = true;
      Object.keys(media).forEach(stop);
      window.PTFLOW.end();
      window.PTACT.leave();
      location.href = "call-summary.html";
    }

    form.onsubmit = e => {
      e.preventDefault();
      const [input, check] = form.querySelectorAll("input"), text = input.value.trim();
      if (!text) return;
      if (panel === "chat") q('[data-panel="chat"]').insertAdjacentHTML("beforeend", line(me, text));
      else try {
        localStorage.setItem(NOTES, JSON.stringify([...notes(), { id: Date.now(), call: window.PTFLOW.get().key, by: me, text, action: check.checked }]));
        drawNotes();
      } catch { return PT.toast("Could not save your note."); }
      form.reset();
    };

    q(".lc").addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      const { act, emoji } = b.dataset;
      if (act === "mic" || act === "cam" || act === "share") toggle(act);
      else if (act === "people" || act === "chat" || act === "notes") open(act);
      else if (act === "close") open(panel);
      else if (act === "full") setFull(!q(".lc").classList.contains("is-full"));
      else if (act === "zoom") {
        const screen = q(".lc-screen");
        if (document.fullscreenElement === screen) document.exitFullscreen();
        else if (screen.requestFullscreen) screen.requestFullscreen().catch(() => PT.toast("Full screen is not available."));
        else PT.toast("Full screen is not available on this device.");
      }
      else if (act === "hand") {
        const up = b.getAttribute("aria-pressed") !== "true";
        b.setAttribute("aria-pressed", up);
        mine.querySelector(".lc-flag").textContent = up ? "✋" : "";
      } else if (act === "react") {
        q(".lc-emojis").hidden = !q(".lc-emojis").hidden;
        b.setAttribute("aria-expanded", !q(".lc-emojis").hidden);
      } else if (emoji) {
        const pop = Object.assign(document.createElement("span"), { className: "lc-pop", textContent: emoji });
        (media.share ? q(".lc-screen") : mine).append(pop);
        setTimeout(() => pop.remove(), 2000);
        q(".lc-emojis").hidden = true;
        q('[data-act="react"]').setAttribute("aria-expanded", false);
      }
    });
    q(".lc-copy").onclick = () => navigator.clipboard.writeText(window.PTFLOW.link())
      .then(() => PT.toast("Link copied."), () => PT.toast("Could not copy the link."));
    q("nav .lc-leave").onclick = () => { dialog.returnValue = ""; dialog.showModal(); };
    dialog.onclose = () => { if (dialog.returnValue === "leave") leave(); };
    addEventListener("pagehide", () => Object.values(media).forEach(s => s?.getTracks().forEach(t => t.stop())));

    if (PT.qs.get("mic")) toggle("mic");
    if (PT.qs.get("cam")) toggle("cam");
  }

  window.PTLive = { render };
})();
