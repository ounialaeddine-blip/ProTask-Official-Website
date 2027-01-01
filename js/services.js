// The light that runs around the card, and the colour wave in the title when it passes.
(function () {
  const card = document.querySelector('.svc__card');
  if (!card || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const beam = card.querySelector('.svc__ring i');
  const text = card.querySelector('.svc__title b');
  const box = card.querySelector('.svc__title span');

  function frame(time) {
    const c = card.getBoundingClientRect();
    const t = box.getBoundingClientRect();
    const W = c.width, H = c.height;
    const d = ((time / 8000) % 1) * 2 * (W + H); // one lap every 8 seconds
    let x, y;
    if (d < W) { x = d; y = 0; }
    else if (d < W + H) { x = W; y = d - W; }
    else if (d < 2 * W + H) { x = 2 * W + H - d; y = H; }
    else { x = 0; y = 2 * (W + H) - d; }
    beam.style.transform = `translate(${x}px, ${y}px)`;

    const p = (d - (t.left - c.left)) / t.width;
    text.style.backgroundPosition = p >= 0 && p <= 1 ? `${95 - p * 90}% 0` : '0 0';
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
