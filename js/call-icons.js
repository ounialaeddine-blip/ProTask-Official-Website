// One icon style for every call page: 24px grid, 1.75 stroke, accent dot. Load before app.js.
(() => {
  const dot = (x, y, r = 1.5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="var(--accent)" stroke="none"/>`;
  const NEW = {
    mic: `<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>${dot(12, 8.5)}`,
    cam: `<rect x="3" y="6.5" width="12.5" height="11" rx="2.5"/><path d="m15.5 10.5 5.5-3v9l-5.5-3"/>${dot(9.2, 12)}`,
    share: `<rect x="3" y="4.5" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M9 9.5l3-2.5 3 2.5"/>${dot(12, 12.5)}`,
    hand: `<path d="M8 12.5V6a1.5 1.5 0 0 1 3 0v5V4.5a1.5 1.5 0 0 1 3 0V11V6a1.5 1.5 0 0 1 3 0v8.5a6.5 6.5 0 0 1-12 3.4L3.4 14a1.5 1.5 0 0 1 2.4-1.7z"/>${dot(12.3, 15.5)}`,
    react: `<circle cx="12" cy="12" r="8.5"/><path d="M8 13.5c1 1.6 2.4 2.4 4 2.4s3-.8 4-2.4M9 9.5h.01"/>${dot(15, 9.5, 1.4)}`,
    phone: `<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>${dot(17, 6.5)}`,
    full: `<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>${dot(12, 12)}`
  };
  document.body.insertAdjacentHTML("afterbegin", `<svg width="0" height="0" style="position:absolute" aria-hidden="true">${Object.entries(NEW).map(([n, d]) =>
    `<symbol id="i-call-${n}" viewBox="0 0 24 24"><g fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">${d}</g></symbol>`).join("")}</svg>`);

  const ico = (name, size = 20) => `<svg class="call-ico" width="${size}" height="${size}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  // [selector, icon, mode]: "swap" replaces the drawing, "add" puts it before the text.
  const MAP = [
    ...[["mic", "call-mic"], ["cam", "call-cam"], ["share", "call-share"], ["hand", "call-hand"], ["react", "call-react"], ["people", "members"], ["chat", "chat"], ["notes", "ai-notes"]]
      .map(([act, name]) => [`.lc nav [data-act="${act}"] > svg`, name, "swap"]),
    [".lc nav .lc-leave", "call-phone", "add"], [".lc .lc-copy", "link", "add"], [".lc header [data-act=full]", "call-full", "add"],
    ["#wrMic", "call-mic", "add"], ["#wrCam", "call-cam", "add"], ["#wrLeave", "call-phone", "add"], ["#wrHelp", "info", "add"],
    [".cs-round[data-a=decline] i", "close", "fill"], [".cs-round[data-a=audio] i", "call-mic", "fill"], [".cs-round[data-a=video] i", "call-cam", "fill"],
    [".cs-icon", "warning", "fill"], ["[data-a=del]", "delete", "fill"],
    ["#jn-help", "info", "add"], ["#pc-help", "info", "add"], ["#jn-cancel", "close", "add"], ["#jn-cam", "call-cam", "add"]
  ];
  function paint() {
    for (const [sel, name, mode] of MAP) document.querySelectorAll(sel).forEach(el => {
      if (mode === "swap") {
        if (el.dataset.ico) return;
        el.dataset.ico = name;
        el.setAttribute("stroke", "none");
        el.innerHTML = `<use href="#i-${name}"/>`;
      } else if (!el.querySelector(".call-ico")) {
        if (mode === "fill") el.innerHTML = ico(name);
        else el.insertAdjacentHTML("afterbegin", ico(name, 18));
      }
    });
  }
  new MutationObserver(paint).observe(document.body, { childList: true, subtree: true });
  paint();
})();
