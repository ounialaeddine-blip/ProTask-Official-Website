(() => {
  const HTML = `<div class="wr">
  <header class="wr-head">
    <h2 class="wr-meeting"></h2>
    <button class="btn wr-btn" id="wrHelp" aria-expanded="false" aria-controls="wrHelpText" data-i18n="help"></button>
    <p class="wr-help" id="wrHelpText" data-i18n="helpText" hidden></p>
  </header>

  <section class="wr-stage">
    <h1 data-i18n="title"></h1>
    <p class="wr-sub" data-i18n="sub"></p>

    <div class="wr-preview">
      <video id="wrVideo" autoplay muted playsinline hidden></video>
      <div id="wrOff"></div>
      <span class="wr-time" id="wrTime"></span>
      <meter id="wrMeter" min="0" max="1" value="0" hidden></meter>
    </div>

    <div class="wr-controls">
      <button class="btn wr-btn" id="wrMic" aria-pressed="false"></button>
      <button class="btn wr-btn" id="wrCam" aria-pressed="false"></button>
      <button class="btn wr-btn wr-leave" id="wrLeave" data-i18n="leave"></button>
    </div>
    <p class="wr-status" id="wrStatus" role="status"></p>
  </section>

  <aside class="wr-panel">
    <h3><span data-i18n="inCall"></span> <span class="wr-count">1</span></h3>
    <ul id="wrIn"></ul>
    <h3><span data-i18n="waiting"></span> <span class="wr-count">2</span></h3>
    <ul id="wrQueue"></ul>
    <p class="wr-note" data-i18n="notified"></p>
  </aside>

  <dialog id="wrDialog" aria-labelledby="wrAsk">
    <p id="wrAsk" data-i18n="ask"></p>
    <form method="dialog">
      <button class="btn wr-btn" value="stay" data-i18n="stay" autofocus></button>
      <button class="btn wr-btn wr-leave" value="leave" data-i18n="leave"></button>
    </form>
  </dialog>
</div>`;

  function render() {
    const PT = window.PT, box = PT.page();
    box.className = "page page--wr";
    if (box.querySelector(".wr")) return; // app.js can refresh: keep camera and timer
    box.innerHTML = HTML;
    box.querySelector('.wr-meeting').textContent = window.PTFLOW.get().title;
    mount(box);
  }

  function mount(box) {
    const PT = window.PT;
  // Move these texts into your translation files later
  const T = {
    fr: { title: "Vous êtes dans la salle d’attente", sub: "Aladdin Aouini va bientôt vous faire entrer.", help: "Besoin d’aide ?", helpText: "Autorisez le micro et la caméra dans la barre d’adresse du navigateur.", micOn: "Micro activé", micOff: "Activer le micro", camOn: "Caméra activée", camOff: "Activer la caméra", leave: "Quitter", stay: "Rester", ask: "Quitter la salle d’attente ?", inCall: "Dans l’appel", waiting: "En attente", host: "Hôte", joined: "Arrivé à", since: "Attend depuis", notified: "L’hôte a été prévenu de votre arrivée.", denied: "Accès impossible. Vérifiez les autorisations et l’appareil.", left: "Vous avez quitté la salle d’attente.", admitted: "L’hôte vous a fait entrer." },
    en: { title: "You’re in the waiting room", sub: "Aladdin Aouini will let you in soon.", help: "Need help?", helpText: "Allow the microphone and camera from your browser’s address bar.", micOn: "Mic on", micOff: "Turn on mic", camOn: "Camera on", camOff: "Turn on camera", leave: "Leave", stay: "Stay", ask: "Leave the waiting room?", inCall: "In the call", waiting: "Waiting", host: "Host", joined: "Joined", since: "Waiting since", notified: "The host has been notified that you’re here.", denied: "Couldn’t access it. Check permissions and your device.", left: "You left the waiting room.", admitted: "The host let you in." }
  };
  const lang = PT.qs.get("lang") === "fr" ? "fr" : "en"; // the app is English for now
  const t = T[lang];
  const $ = id => document.getElementById(id);
  box.querySelector(".wr").lang = lang;
  // Sample call until there is a calls API
  const me = PT.me();
  const [first, other] = PT.DATA.members.map(m => m.id).filter(id => id !== me);
  const host = first || me; // you can be alone in a new project
  const name = id => PT.esc(PT.M(id).name);
  const row = (id, time, isHost) => `<li>${PT.avatar(id, 42)}<div><b>${name(id)}</b> ${isHost ? '<span class="badge b-purple" data-i18n="host"></span>' : ""}<small><span data-i18n="${isHost ? "joined" : "since"}"></span> ${time}</small></div></li>`;
  $("wrIn").innerHTML = row(host, "10:28", true);
  $("wrQueue").innerHTML = row(me, "10:31") + (other ? row(other, "10:32") : "");
  box.querySelectorAll(".wr-count")[1].textContent = other ? 2 : 1;
  $("wrOff").innerHTML = PT.avatar(me, 84);
  t.sub = t.sub.replace("Aladdin Aouini", () => PT.M(host).name);
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t[el.dataset.i18n]);

  const media = { audio: null, video: null };
  let audioCtx, frame, done = false;
  const start = Date.now();

  const tick = () => {
    const s = Math.floor((Date.now() - start) / 1000);
    $("wrTime").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  };
  tick();
  const timer = setInterval(tick, 1000);

  function paint() {
    const mic = !!media.audio, cam = !!media.video;
    $("wrMic").textContent = mic ? t.micOn : t.micOff;
    $("wrMic").setAttribute("aria-pressed", mic);
    $("wrCam").textContent = cam ? t.camOn : t.camOff;
    $("wrCam").setAttribute("aria-pressed", cam);
    $("wrVideo").hidden = !cam;
    $("wrOff").hidden = cam;
    $("wrMeter").hidden = !mic;
  }

  function stop(kind) {
    media[kind]?.getTracks().forEach(track => track.stop());
    media[kind] = null;
    if (kind === "audio") {
      cancelAnimationFrame(frame);
      audioCtx?.close();
      audioCtx = null;
    } else $("wrVideo").srcObject = null;
  }

  function meter(stream) {
    audioCtx = new AudioContext();
    const analyser = audioCtx.createAnalyser();
    audioCtx.createMediaStreamSource(stream).connect(analyser);
    const data = new Uint8Array(analyser.fftSize);
    (function draw() {
      analyser.getByteTimeDomainData(data);
      $("wrMeter").value = Math.min(1, Math.max(...data.map(v => Math.abs(v - 128))) / 64);
      frame = requestAnimationFrame(draw);
    })();
  }

  async function toggle(kind, button) {
    $("wrStatus").textContent = "";
    if (media[kind]) { stop(kind); return paint(); }
    button.disabled = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ [kind]: true });
      if (done) return stream.getTracks().forEach(track => track.stop());
      media[kind] = stream;
      if (kind === "video") $("wrVideo").srcObject = stream;
      else meter(stream);
    } catch {
      $("wrStatus").textContent = t.denied;
    } finally {
      button.disabled = done;
    }
    paint();
  }

  // state: "left" or "admitted". Listen for the "waitingroom" event to change page.
  function finish(state) {
    if (done) return;
    done = true;
    const wanted = { wrMic: !!media.audio, wrCam: !!media.video };
    stop("audio");
    stop("video");
    paint();
    clearInterval(timer);
    $("wrDialog").close();
    ["wrMic", "wrCam", "wrLeave"].forEach(id => $(id).disabled = true);
    $("wrStatus").textContent = t[state];
    document.dispatchEvent(new CustomEvent("waitingroom", { detail: state }));
    if (state === "admitted") window.PTFLOW.update({ mic: wanted.wrMic, cam: wanted.wrCam });
    if (state === "left") location.href = window.PTFLOW.url("channel");
    if (state === "admitted") location.href = "live-call.html?" + ["wrMic:mic=1", "wrCam:cam=1"].map(x => x.split(":")).filter(([id]) => wanted[id]).map(([, v]) => v).join("&");
  }

  $("wrMic").onclick = e => toggle("audio", e.currentTarget);
  $("wrCam").onclick = e => toggle("video", e.currentTarget);
  $("wrHelp").onclick = e => {
    const open = $("wrHelpText").hidden;
    $("wrHelpText").hidden = !open;
    e.currentTarget.setAttribute("aria-expanded", open);
  };
  $("wrLeave").onclick = () => { $("wrDialog").returnValue = ""; $("wrDialog").showModal(); };
  $("wrDialog").onclose = () => { if ($("wrDialog").returnValue === "leave") finish("left"); };
  window.addEventListener("pagehide", () => { stop("audio"); stop("video"); });

  window.PTWaiting = { admit: () => finish("admitted") }; // simulation until there is a backend
  // Demo: the host lets you in after a few seconds, but not while you are deciding to leave.
  const DEMO_ADMIT_MS = 6000;
  const demoAdmit = () => { if ($("wrDialog").open) return setTimeout(demoAdmit, 1000); finish("admitted"); };
  setTimeout(demoAdmit, DEMO_ADMIT_MS);
  paint();
  // Keep the choice made on the previous screen
  if (PT.qs.get("mic")) $("wrMic").click();
  if (PT.qs.get("cam")) $("wrCam").click();
  }

  window.PTWR = { render };
})();
