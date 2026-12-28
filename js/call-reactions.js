// Call reactions. Load after live-call.js (and call-panels.js), before app.js.
(() => {
  const LIST = [["👍","Like","#8b73ff"],["❤️","Love","#ff6b8a"],["🎉","Celebrate","#ffd34d"],["😆","Laugh","#ffb347"],["👏","Applause","#6fa8ff"]];
  const DEMO_PEERS = true; // simulated colleagues; set to false when real events exist
  const base = window.PTLive.render;
  window.PTLive.render = () => { base(); mount(); };

  function mount() {
    const PT = window.PT, root = PT.page().querySelector(".lc");
    if (!root || root.querySelector(".cr-tray")) return;
    const make = (tag, cls, text) => Object.assign(document.createElement(tag), { className: cls, textContent: text || "" });
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    const nav = root.querySelector("nav"), opener = nav.querySelector('[data-act="react"]'), handBtn = nav.querySelector('[data-act="hand"]');
    const mine = root.querySelector(`.lc-tile[data-id="${PT.me()}"]`);
    const tiles = [...root.querySelectorAll(".lc-tile[data-id]")];
    const layer = make("div", "cr-layer"), tray = make("div", "cr-tray"), banner = make("div", "cr-banner"), live = make("p", "cr-sr");
    layer.setAttribute("aria-hidden", "true");
    live.setAttribute("role", "status");
    tray.setAttribute("role", "toolbar");
    tray.setAttribute("aria-label", "Reactions");
    tray.hidden = banner.hidden = true;
    let recent = [], lastParty = 0, last = 0;

    [...LIST, ["✋", "Raise hand"]].forEach(([emoji, label], n) => {
      const b = make("button", "", emoji);
      b.type = "button";
      b.dataset.n = n;
      b.title = `${label} (${n + 1})`;
      b.setAttribute("aria-label", label);
      tray.append(b);
    });
    const lower = make("button", "", "Lower hand");
    lower.type = "button";
    banner.append(make("span", "cr-badge", "✋"), make("span", "", "Your hand is raised"), lower);
    root.append(layer, tray, banner, live);

    function place(box) { box.style.insetBlockEnd = root.getBoundingClientRect().bottom - nav.getBoundingClientRect().top + 10 + "px"; }
    function toggleTray(show) {
      tray.hidden = !show;
      opener.setAttribute("aria-expanded", show);
      opener.setAttribute("aria-pressed", show);
      if (show) { banner.hidden = true; place(tray); tray.firstChild.focus(); }
      else showBanner();
    }
    function showBanner() {
      banner.hidden = handBtn.getAttribute("aria-pressed") !== "true" || !tray.hidden;
      if (!banner.hidden) place(banner);
    }
    function setHand(tile, up) {
      tile.querySelector(".cr-hand")?.remove();
      if (up) tile.append(make("span", "cr-hand", "✋"));
      tile.querySelector(".lc-flag").textContent = up ? "✋" : "";
      if (tile !== mine) return;
      handBtn.setAttribute("aria-pressed", up);
      live.textContent = up ? "Your hand is raised" : "Your hand is lowered";
      showBanner();
    }

    // One bubble rises from the sender's tile, with their first name.
    function fly(tile, [emoji, label, color]) {
      if (layer.childElementCount > 40) return;
      const r = root.getBoundingClientRect(), t = tile.getBoundingClientRect();
      const who = tile === mine ? "You" : tile.querySelector("figcaption").textContent.replace("✋", "").trim().split(" ")[0];
      const bubble = make("div", "cr-bubble");
      bubble.append(make("span", "", emoji), make("small", "", who));
      bubble.style.cssText = `left:${t.left - r.left + t.width * (.25 + Math.random() * .5)}px;top:${t.top - r.top + t.height * .6}px;--c:${color}`;
      layer.append(bubble);
      const sway = (Math.random() - .5) * 90, rise = Math.min(360, t.top - r.top + t.height * .6 - 40);
      bubble.animate(calm.matches ? [{ opacity: 1 }, { opacity: 1, offset: .8 }, { opacity: 0 }] : [
        { transform: "translate(-50%,0) scale(.2)", opacity: 0 },
        { transform: "translate(-50%,-30px) scale(1.2)", opacity: 1, offset: .12 },
        { transform: `translate(calc(-50% + ${sway}px),${-rise * .55}px) scale(1)`, opacity: 1, offset: .6 },
        { transform: `translate(calc(-50% - ${sway / 2}px),${-rise}px) scale(.85)`, opacity: 0 }
      ], { duration: 2800, easing: "ease-out", fill: "forwards" }).onfinish = () => bubble.remove();
      tile.style.setProperty("--c", color);
      tile.classList.remove("cr-glow");
      void tile.offsetWidth; // restarts the glow
      tile.classList.add("cr-glow");

      // Surprise: three different people with the same reaction in 4 s = team moment.
      const now = Date.now();
      recent = [...recent.filter(x => now - x.at < 4000), { at: now, emoji, tile }];
      if (new Set(recent.filter(x => x.emoji === emoji).map(x => x.tile)).size >= 3 && now - lastParty > 8000) party(emoji, label, now);
    }
    function party(emoji, label, now) {
      lastParty = now;
      const msg = make("div", "cr-party", `${emoji} Team ${label.toLowerCase()}!`);
      layer.append(msg);
      live.textContent = msg.textContent;
      setTimeout(() => msg.remove(), 2400);
      if (calm.matches) return;
      for (let i = 0; i < 60; i++) {
        const bit = make("i", "cr-bit");
        bit.style.cssText = `left:${Math.random() * 100}%;background:hsl(${Math.random() * 360} 90% 65%)`;
        layer.append(bit);
        bit.animate([{ transform: "translateY(0) rotate(0)" }, { transform: `translate(${Math.random() * 120 - 60}px,${root.clientHeight}px) rotate(${Math.random() * 720}deg)`, opacity: .2 }],
          { duration: 1400 + Math.random() * 1200, delay: Math.random() * 300, fill: "forwards" }).onfinish = () => bit.remove();
      }
    }
    function send(n) {
      if (n === LIST.length) return setHand(mine, handBtn.getAttribute("aria-pressed") !== "true");
      if (Date.now() - last < 250) return; // no spam
      last = Date.now();
      fly(mine, LIST[n]);
      live.textContent = "You reacted: " + LIST[n][1];
      if (DEMO_PEERS) tiles.filter(t => t !== mine).sort(() => Math.random() - .5).slice(0, 2)
        .forEach((t, i) => setTimeout(() => fly(t, LIST[n]), 500 + i * 450));
    }

    // Capture phase: replaces the old React and Raise behaviour.
    root.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (b === opener) { e.stopPropagation(); toggleTray(tray.hidden); }
      else if (b === handBtn) { e.stopPropagation(); setHand(mine, b.getAttribute("aria-pressed") !== "true"); }
      else if (b === lower) setHand(mine, false);
      else if (b && tray.contains(b)) send(Number(b.dataset.n));
      else if (!tray.hidden && !tray.contains(e.target)) toggleTray(false);
    }, true);
    document.addEventListener("keydown", e => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest("input, textarea, dialog")) return;
      if (e.key === "Escape" && !tray.hidden) { toggleTray(false); opener.focus(); }
      else if (/^[1-6]$/.test(e.key)) send(Number(e.key) - 1);
    });
    addEventListener("resize", () => { if (!tray.hidden) place(tray); showBanner(); });
  }
})();
