(() => {
  const KEY = "pt_call_notes_demo";
  const load = () => { try { const n = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(n) ? n : []; } catch { return []; } };
  const mine = n => n.call === window.PTFLOW.get().key;
  // Keeps the notes of other calls untouched
  const store = n => { try { localStorage.setItem(KEY, JSON.stringify([...load().filter(x => !mine(x)), ...n])); return true; } catch { window.PT.toast("Could not save your note."); return false; } };

  function render() {
    const PT = window.PT, box = PT.page(), esc = PT.esc;
    box.className = "page";
    if (box.querySelector(".sum")) return; // keep what is being typed
    const people = PT.DATA.members.slice(0, 4);
    let notes = load().filter(mine);
    const call = window.PTFLOW.get();
    const hm = t => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    const when = call.startedAt && call.endedAt
      ? `${new Date(call.startedAt).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long" })}, ${hm(call.startedAt)} to ${hm(call.endedAt)} (${Math.max(1, Math.round((call.endedAt - call.startedAt) / 60000))} min)`
      : "No call time was recorded";
    box.innerHTML = `<div class="sum">
      <header class="sum-head">
        <div><h1>${esc(window.PTFLOW.get().title)}</h1><p>${esc(when)}</p></div>
        <div><button class="btn btn--line" id="sumExport">Export</button> <button class="btn btn--dark" id="sumCopy">Copy for #${esc(window.PTFLOW.channelName())}</button></div>
      </header>
      <div class="sum-grid">
        <section class="card">
          <h2>Notes <span class="badge b-grey" id="sumCount"></span></h2>
          <form id="sumForm">
            <label class="sr" for="sumText">New note</label>
            <textarea id="sumText" rows="2" maxlength="500" placeholder="Write an important point from the call" required></textarea>
            <label><input type="checkbox" id="sumAction"> This is an action item</label>
            <button class="btn btn--purple">Add note</button>
          </form>
          <ul id="sumList"></ul>
        </section>
        <aside class="card">
          <h2>Participants <span class="badge b-grey">${people.length}</span></h2>
          ${people.map(m => `<p class="sum-person">${PT.avatar(m.id, 32)} ${esc(PT.M(m.id).name)}</p>`).join("")}
          <p class="sum-hint">Sample participants. Only typed notes are kept. This page records no audio or video.</p>
        </aside>
      </div>
    </div>`;
    const $ = id => box.querySelector("#" + id);

    function draw() {
      $("sumCount").textContent = notes.length;
      $("sumList").innerHTML = notes.map(n => `<li data-id="${n.id}">
        ${PT.avatar(n.by, 32)}
        <div><p>${esc(n.text)}</p><small>${esc(PT.M(n.by).name)}${n.action ? ' <span class="badge b-purple">Action item</span>' : ""}</small></div>
        ${n.action ? `<button class="btn btn--soft btn--sm" data-a="task" ${n.task ? "disabled" : ""}>${n.task ? "Task created" : "Create task"}</button>` : ""}
        <button class="btn btn--line btn--sm" data-a="del" aria-label="Delete note">✕</button>
      </li>`).join("") || '<li class="sum-hint">No notes yet. Add the first important point.</li>';
    }

    $("sumForm").onsubmit = e => {
      e.preventDefault();
      const text = $("sumText").value.trim();
      if (!text) return;
      const next = [...notes, { id: Date.now(), call: call.key, by: PT.me(), text, action: $("sumAction").checked }];
      if (!store(next)) return;
      notes = next;
      e.target.reset();
      draw();
    };

    $("sumList").onclick = e => {
      const b = e.target.closest("[data-a]");
      if (!b) return;
      const n = notes.find(x => x.id == b.closest("li").dataset.id);
      if (b.dataset.a === "del") notes = notes.filter(x => x !== n);
      else if (!n.task) {
        PT.tasks().push({ id: "n" + Date.now(), p: window.PTFLOW.projectId(), title: n.text.slice(0, 70), status: "todo", priority: "Medium", label: "Design", who: PT.me(), due: 7, upd: 0, comments: 0, files: 0 });
        PT.saveTasks();
        n.task = true;
        PT.toast("Task created.");
      }
      store(notes);
      draw();
    };

    const asText = () => "# " + window.PTFLOW.get().title + "\n\n" + (notes.map(n => `- ${n.action ? "[Action] " : ""}${n.text} (${PT.M(n.by).name})`).join("\n") || "No notes.");
    $("sumExport").onclick = () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([asText()], { type: "text/markdown" }));
      a.download = "call-notes.md";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
    $("sumCopy").onclick = () => navigator.clipboard.writeText(asText())
      .then(() => PT.toast("Notes copied. Paste them in the channel."), () => PT.toast("Could not copy."));
    draw();
  }

  window.PTSummary = { render };
})();
