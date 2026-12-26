// Leave-call window. Load after the other call scripts, before app.js.
(() => {
  const CAN_END = false; // demo. Later: true only if the server says this user is an admin.
  const base = window.PTLive.render;
  window.PTLive.render = () => { base(); mount(); };

  function mount() {
    const PT = window.PT, root = PT.page().querySelector(".lc");
    if (!root || root.querySelector(".cl")) return;
    const old = root.querySelector("dialog"); // live-call.js still does the real leaving
    root.insertAdjacentHTML("beforeend", `<dialog class="cl" aria-labelledby="cl-title" aria-describedby="cl-text">
      <form novalidate>
        <div class="cl-top"><span class="cl-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg></span>
          <h2 id="cl-title">Leave this call?</h2><p id="cl-text"></p><small class="cl-time"></small></div>
        <fieldset><legend class="sr">How to leave</legend>
          <label><input type="radio" name="how" value="me" checked><span><b>Leave for me</b><small>The others stay in the call.</small></span></label>
          <label class="${CAN_END ? "" : "is-locked"}"><input type="radio" name="how" value="all" ${CAN_END ? "" : "disabled"}><span><b>End call for everyone</b><small>${CAN_END ? "The call stops for all participants." : "Only an admin can do this. 🔒"}</small></span></label>
        </fieldset>
        <label class="cl-tell"><input type="checkbox" name="tell" checked><span>Tell everyone I’m leaving</span></label>
        <div class="cl-actions"><button type="button" class="cl-stay" autofocus>Stay in the call</button><button type="submit" class="cl-go">Leave call</button></div>
        <p class="cl-foot">Demo call: nothing is recorded.</p>
      </form></dialog>`);

    const box = root.querySelector(".cl"), form = box.querySelector("form"), go = box.querySelector(".cl-go");
    const TEXT = { me: "The call will keep running for everyone else.", all: "Everyone will be disconnected." };
    const sync = () => {
      const how = form.elements.how.value;
      box.querySelector("#cl-text").textContent = TEXT[how];
      go.textContent = how === "all" ? "End call" : "Leave call";
      form.elements.tell.closest("label").hidden = how === "all";
    };
    // Both the Leave button and "End call for everyone" call old.showModal().
    old.showModal = () => {
      if (box.open) return;
      form.reset(); sync(); go.disabled = false;
      box.querySelector(".cl-time").textContent = "You’ve been here " + root.querySelector("header time").textContent;
      box.showModal();
    };
    form.onchange = sync;
    box.querySelector(".cl-stay").onclick = () => box.close();
    box.onclick = e => { if (e.target === box) box.close(); }; // click outside = stay
    form.onsubmit = e => {
      e.preventDefault();
      go.disabled = true;
      const tell = form.elements.how.value === "me" && form.elements.tell.checked;
      if (tell) PT.toast("Demo: the others would be told you left.");
      setTimeout(() => { old.returnValue = "leave"; old.onclose(); }, tell ? 900 : 0);
    };
  }
})();
