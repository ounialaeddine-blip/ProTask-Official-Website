// Footer globe on the landing page. Uses cobe (MIT), copied into js/vendor/.
import createGlobe from './vendor/cobe.js';

const SPEED = 0.06;              // radians per second: one full turn in about 105 s
const DRAG = 1 / 200;            // how far a drag turns the globe
const START = 4.55;              // Tunisia faces the visitor on load

const box = document.querySelector('.globe');
const canvas = box && box.querySelector('canvas');

function start() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  let size = canvas.offsetWidth;
  let phi = START;
  let dragFrom = null;
  let last = 0;
  let frame = 0;

  const globe = createGlobe(canvas, {
    devicePixelRatio: ratio,
    width: size,
    height: size,
    phi,
    theta: 0.3,
    dark: 0,
    diffuse: 0.4,
    mapSamples: 16000,
    mapBrightness: 1.2,
    baseColor: [1, 1, 1],
    markerColor: [102 / 255, 71 / 255, 240 / 255],   // ProTask purple
    glowColor: [0.93, 0.93, 0.96],
    markers: [
      { location: [36.8065, 10.1815], size: 0.09 },  // Tunis
      { location: [48.8566, 2.3522], size: 0.05 },
      { location: [30.0444, 31.2357], size: 0.05 },
      { location: [25.2048, 55.2708], size: 0.05 },
      { location: [19.076, 72.8777], size: 0.05 },
      { location: [35.6762, 139.6503], size: 0.05 },
      { location: [40.7128, -74.006], size: 0.05 },
      { location: [-23.5505, -46.6333], size: 0.05 },
      { location: [-1.2921, 36.8219], size: 0.05 },
    ],
  });

  const draw = () => globe.update({ phi, width: size, height: size });

  function tick(time) {
    const seconds = last ? Math.min((time - last) / 1000, 0.1) : 0;
    last = time;
    if (dragFrom === null && !still.matches) phi += SPEED * seconds;
    draw();
    frame = requestAnimationFrame(tick);
  }

  // Only animate while the footer is on screen (saves battery).
  new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    last = 0;
    if (entry.isIntersecting) frame = requestAnimationFrame(tick);
  }).observe(box);

  new ResizeObserver(() => { size = canvas.offsetWidth; draw(); }).observe(canvas);

  canvas.addEventListener('pointerdown', (e) => { dragFrom = e.clientX; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => {
    if (dragFrom === null) return;
    phi += (e.clientX - dragFrom) * DRAG;
    dragFrom = e.clientX;
  });
  ['pointerup', 'pointercancel'].forEach((name) => canvas.addEventListener(name, () => { dragFrom = null; }));

  box.classList.add('is-ready');
}

if (canvas) {
  try { start(); } catch (e) { box.hidden = true; }   // no WebGL: hide the globe
}
