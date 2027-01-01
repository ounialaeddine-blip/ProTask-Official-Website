// Each column scrolls up forever and slows to half speed on hover
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  document.querySelectorAll('.rcol').forEach((col, i) => {
    col.innerHTML += col.innerHTML;   // second copy makes the loop seamless
    [...col.children].slice(col.children.length / 2).forEach(e => e.setAttribute('aria-hidden', 'true'));
    const run = col.animate([{transform: 'translateY(0)'}, {transform: 'translateY(-50%)'}],
      {duration: [28000, 18000, 24000][i], iterations: Infinity});
    col.onpointerenter = () => run.updatePlaybackRate(.5);
    col.onpointerleave = () => run.updatePlaybackRate(1);
  });
}
