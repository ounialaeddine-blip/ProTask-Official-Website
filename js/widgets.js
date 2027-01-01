(() => {
  const grid = document.querySelector('.wg');
  if (!grid) return;
  const heat = grid.querySelector('.heat');
  const colors = ['#f0eff3','#ddd8fb','#bcb1f8','#9280f4','#6647f0'];
  let total = 0;
  for (let i = 0; i < 52 * 7; i++) {           // 52 weeks of sample data
    const c = document.createElement('i');
    const n = (i * 7 + (i >> 3) * 3) % 11 % 5; total += n;
    c.style.background = colors[n];
    heat.append(c);
  }
  grid.querySelector('[data-total]').textContent = total;
  grid.querySelector('[data-week]').textContent = Math.round(total / 52);
  // Move cards, then animate each one from its old spot to its new one
  function move(card, target) {
    const all = [...grid.children];
    const old = new Map(all.map(e => [e, e.getBoundingClientRect()]));
    all.indexOf(card) < all.indexOf(target) ? target.after(card) : target.before(card);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    all.filter(e => e !== card).forEach(e => {
      const a = old.get(e), b = e.getBoundingClientRect();
      e.animate([{transform:`translate(${a.left-b.left}px,${a.top-b.top}px)`},{transform:'none'}], {duration:250, easing:'ease-out'});
    });
  }
  let card, start, last;
  grid.addEventListener('pointerdown', e => {
    card = e.target.closest('.w');
    if (!card || e.button) return (card = null);
    const r = card.getBoundingClientRect();
    start = {x: e.clientX - r.left, y: e.clientY - r.top};
    card.classList.add('drag');
    card.setPointerCapture(e.pointerId);
  });
  grid.addEventListener('pointermove', e => {
    if (!card) return;
    const over = document.elementsFromPoint(e.clientX, e.clientY)
      .find(el => el.matches('.w') && el !== card);
    if (over && over !== last) move(card, over);
    last = over;
    card.style.transform = 'none';
    const r = card.getBoundingClientRect();
    card.style.transform = `translate(${e.clientX-start.x-r.left}px,${e.clientY-start.y-r.top}px)`;
  });
  const drop = () => { if (card) { card.classList.remove('drag'); card.style.transform = ''; card = last = null; } };
  grid.addEventListener('pointerup', drop);
  grid.addEventListener('pointercancel', drop);
  grid.addEventListener('keydown', e => {      // Alt + arrows
    const c = e.target.closest('.w');
    const t = e.key === 'ArrowLeft' ? c?.previousElementSibling : e.key === 'ArrowRight' ? c?.nextElementSibling : null;
    if (e.altKey && t) { e.preventDefault(); move(c, t); c.focus(); }
  });
})();
