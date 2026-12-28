// Upgrades the side panel of the live call (chat, notes, people). Load after live-call.js, before app.js.
(() => {
  const NOTES = "pt_call_notes_demo"; // same store as the call summary
  const TITLES = { chat: "Call chat", notes: "Notes", people: "People" };
  const base = window.PTLive.render;
  window.PTLive.render = () => { base(); mount(); };

  function mount() {
    const PT = window.PT, root = PT.page().querySelector(".lc");
    if (!root || root.querySelector(".cp")) return;
    const esc = PT.esc, me = PT.me(), name = id => esc(PT.M(id).name);
    const ids = [me, ...PT.DATA.members.map(m => m.id).filter(id => id !== me).slice(0, 5)];
    const invited = PT.DATA.members.map(m => m.id).filter(id => !ids.includes(id)).slice(0, 1);
    const now = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    // Sample messages: replaced by the API later.
    const messages = [
      { by: ids[1], at: "10:34", text: "Let’s start with the hero section, I pushed the new mockups.", file: "Website redesign mockups.pdf", reacts: {} },
      { by: ids[2] || me, at: "10:36", text: "The mobile spacing looks much better now.", reacts: { "👍": 3, "🎉": 2 } }
    ];
    let tab = "";

    root.querySelector(".lc-main").insertAdjacentHTML("beforeend", `<aside class="cp" hidden aria-label="Call panel">
      <header><h2></h2><button class="icon-btn" type="button" data-cp="close" aria-label="Close panel">${PT.icon("close", 20)}</button></header>
      <div class="cp-tabs">${Object.keys(TITLES).map(k => `<button type="button" data-tab="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join("")}</div>
      <section data-view="chat">
        <div class="cm-list cp-list" aria-live="polite" tabindex="0" aria-label="Messages"></div>
        <form class="cp-send composer" novalidate>
          <p class="cp-file" hidden></p>
          <textarea name="text" rows="2" maxlength="500" placeholder="Message the call" aria-label="Message the call"></textarea>
          <div class="cp-bar"><div class="cp-tools">
            <button type="button" data-cp="attach" aria-label="Attach a file" title="Attach a file">${PT.icon("drive", 18)}</button><input type="file" hidden>
            <button type="button" data-cp="at" aria-label="Mention someone" title="Mention someone">@</button>
            <button type="button" data-cp="emoji" aria-label="Emoji" title="Emoji">☺</button>
          </div><button class="btn btn--dark" type="submit">Send</button></div>
          <label class="cp-channel"><input type="checkbox" name="channel"> Also send to #${esc(window.PTFLOW.channelName())}</label>
        </form>
      </section>
      <section data-view="notes">
        <ul class="cp-list"></ul>
        <form class="cp-note"><div class="cp-box"><input name="text" maxlength="500" placeholder="Write a note" aria-label="Write a note" required><button>Add</button></div>
        <label><input type="checkbox" name="action"> Action item</label><small>Saved notes appear in the call summary.</small></form>
      </section>
      <section data-view="people">
        <input type="search" placeholder="Search people" aria-label="Search people">
        <ul class="cp-list"></ul>
        <div class="cp-invite"><button data-cp="copy">Copy invite link</button><button data-cp="end">End call for everyone</button><small>Demo: only an admin will be able to do this.</small></div>
      </section>
    </aside>`);

    const side = root.querySelector(".cp"), q = s => side.querySelector(s);
    const list = v => q(`[data-view="${v}"] .cp-list`);
    const readNotes = () => { try { const n = JSON.parse(localStorage.getItem(NOTES)); return Array.isArray(n) ? n : []; } catch { return []; } };
    const item = (id, at, body) => `<li>${PT.avatar(id, 32)}<div><b>${id === me ? "You" : name(id)}</b> <small>${esc(at)}</small>${body}</div></li>`;

    function drawChat() {
      const box = q('[data-view="chat"] .cp-list');
      box.innerHTML = '<div class="day"><span>Today</span></div>' + messages.map((m, i) => `<article class="cm"><span class="cm-av">${PT.avatar(m.by, 40)}</span><div class="cm-b">
        <div class="cm-h"><b>${m.by === me ? "You" : name(m.by)}</b><time>${esc(m.at)}</time></div>
        ${m.text ? `<p class="cm-t">${esc(m.text)}</p>` : ""}
        ${m.file ? `<div class="fcard"><span class="fi">${PT.icon("drive", 20)}</span><div><b>${esc(m.file)}</b><small>ProTask file · sample</small></div><button class="btn btn--line btn--sm" type="button" data-cp="files">Open</button></div>` : ""}
        <div class="rx">${[...new Set([...Object.keys(m.reacts), "👍"])].map(e => `<button type="button" class="rx-b ${m.mine === e ? "me" : ""}" data-react="${e}" data-i="${i}" aria-pressed="${m.mine === e}">${e} ${m.reacts[e] || ""}</button>`).join("")}</div></div></article>`).join("");
      box.scrollTop = box.scrollHeight;
    }
    function drawNotes() {
      list("notes").innerHTML = readNotes().filter(n => n.call === window.PTFLOW.get().key).map(n => item(n.by, "", `<p>${esc(n.text)}</p>${n.action ? '<span class="cp-tag">Action item</span>' : ""}`)).join("") || "<li>No notes yet. Write the first one below.</li>";
    }
    function drawPeople() {
      const find = q('[type="search"]').value.trim().toLowerCase();
      const rows = (group, label) => group.filter(id => PT.M(id).name.toLowerCase().includes(find)).map(id => {
        const tile = root.querySelector(`.lc-tile[data-id="${id}"]`);
        const mic = root.querySelector('nav [data-act="mic"]').getAttribute("aria-pressed") === "true";
        const state = label || (id === me ? (mic ? "Mic on" : "Mic off") : "In the call");
        const hand = tile?.querySelector(".lc-flag").textContent || "";
        return `<li>${PT.avatar(id, 32)}<div><b>${name(id)}${id === me ? " (you)" : ""}</b> ${hand}<br><small>${state}</small></div></li>`;
      }).join("");
      list("people").innerHTML = `<li class="cp-group">In the call (${ids.length})</li>${rows(ids)}<li class="cp-group">Invited</li>${rows(invited, "Invitation sent")}`;
    }

    function open(next) {
      tab = next;
      side.hidden = !tab;
      root.querySelectorAll("nav [data-act]").forEach(b => { if (TITLES[b.dataset.act]) b.setAttribute("aria-pressed", b.dataset.act === tab); });
      if (!tab) return;
      q("h2").textContent = TITLES[tab];
      side.querySelectorAll("[data-view]").forEach(v => v.hidden = v.dataset.view !== tab);
      side.querySelectorAll("[data-tab]").forEach(b => { b.setAttribute("aria-pressed", b.dataset.tab === tab); b.classList.toggle("is-active", b.dataset.tab === tab); });
      ({ chat: drawChat, notes: drawNotes, people: drawPeople })[tab]();
    }

    root.addEventListener("keydown", e => { if (e.key === "Escape" && tab && !root.querySelector("dialog").open) open(""); });

    // Capture phase: these buttons open the new panel instead of the old one.
    root.addEventListener("click", e => {
      const b = e.target.closest("button");
      if (!b) return;
      const act = b.closest("nav") && b.dataset.act;
      if (TITLES[act]) { e.stopPropagation(); return open(tab === act ? "" : act); }
      if (!side.contains(b)) return;
      e.stopPropagation();
      const { cp, react, i } = b.dataset;
      if (b.dataset.tab) open(b.dataset.tab);
      else if (cp === "close") open("");
      else if (cp === "emoji" || cp === "at") { const t = q(".cp-send textarea"); t.value += cp === "at" ? "@" : "🙂"; t.focus(); }
      else if (cp === "attach") file.click();
      else if (cp === "copy") navigator.clipboard?.writeText(window.PTFLOW.link()).then(() => PT.toast("Link copied."), () => PT.toast("Could not copy the link."));
      else if (cp === "files") PT.toast("Demo: this file is not uploaded yet.");
      else if (cp === "end") root.querySelector("dialog").showModal(); // demo: reuses the leave dialog
      else if (react) {
        const m = messages[i];
        if (m.mine) m.reacts[m.mine]--;
        m.mine = m.mine === react ? "" : react;
        if (m.mine) m.reacts[react] = (m.reacts[react] || 0) + 1;
        const box = q('[data-view="chat"] .cp-list'), top = box.scrollTop;
        drawChat();
        box.scrollTop = top;
      }
    }, true);

    const file = q('[type="file"]'), chip = q(".cp-file");
    file.onchange = () => { chip.textContent = file.files[0]?.name || ""; chip.hidden = !file.files[0]; };
    q('[type="search"]').oninput = drawPeople;
    q(".cp-send textarea").onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); q(".cp-send").requestSubmit(); } };
    q(".cp-send").onsubmit = e => {
      e.preventDefault();
      const f = e.target, text = f.elements.text.value.trim(), attached = file.files[0]?.name;
      if (!text && !attached) return;
      messages.push({ by: me, at: now(), text, file: attached, reacts: {} });
      if (f.elements.channel.checked) PT.toast("Demo: nothing was sent to the channel.");
      f.reset(); chip.hidden = true; drawChat();
    };
    q(".cp-note").onsubmit = e => {
      e.preventDefault();
      const f = e.target, text = f.elements.text.value.trim();
      if (!text) return;
      try { localStorage.setItem(NOTES, JSON.stringify([...readNotes(), { id: Date.now(), call: window.PTFLOW.get().key, by: me, text, action: f.elements.action.checked }])); }
      catch { return PT.toast("Could not save your note."); }
      f.reset(); drawNotes();
    };
  }
})();
