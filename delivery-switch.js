const control = document.querySelector('#guide-delivery-step .delivery-switch');
const thumb = control.querySelector('.delivery-thumb');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const canHover = matchMedia('(hover: hover)');
const firstDelay = 1600;
const cycle = 400 + 480 + 840 + 2000; // Rise, travel, sink, then time at rest.
const locked = () => control.getAttribute('aria-checked') === 'true';
let inView = false, manual = false, first = true, timer;
let start = null, dragged = false;

function setLock(value, source = 'click') {
  control.classList.toggle('demonstrating', source === 'demo');
  control.classList.toggle('from-drag', source === 'drag');
  control.setAttribute('aria-checked', String(value));
  if (source !== 'demo') {
    manual = true;
    clearTimeout(timer);
  }
}

function schedule() {
  clearTimeout(timer);
  if (!inView || document.hidden || reducedMotion.matches || manual || start ||
      control.matches(':focus-visible') || (canHover.matches && control.matches(':hover'))) return;
  timer = setTimeout(() => {
    first = false;
    setLock(!locked(), 'demo');
    schedule();
  }, first ? firstDelay : cycle);
}

// Keep the user's choice until the switch leaves the viewport.
if ('IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    const entry = entries[entries.length - 1];
    inView = entry.intersectionRatio >= 0.75;
    if (!entry.isIntersecting) manual = false;
    schedule();
  }, {threshold: [0, 0.75]});

  // The first WebGL upload can block a slide on a direct link to How it works.
  // Only defer autoplay. Input stays live even if the scene never starts.
  const { heroRendered, graphics } = document.documentElement.dataset;
  if (heroRendered || graphics === 'unavailable' || !document.getElementById('stage')) {
    observer.observe(control);
  } else {
    const fallback = setTimeout(observe, 4000);
    function observe() {
      clearTimeout(fallback);
      window.removeEventListener('goblin-ready', observe);
      window.removeEventListener('goblin-error', observe);
      observer.observe(control);
    }
    window.addEventListener('goblin-ready', observe);
    window.addEventListener('goblin-error', observe);
  }
}
control.addEventListener('pointerenter', schedule);
control.addEventListener('pointerleave', schedule);
control.addEventListener('focus', schedule);
control.addEventListener('blur', schedule);
reducedMotion.addEventListener('change', schedule);
document.addEventListener('visibilitychange', schedule);
window.addEventListener('pagehide', () => clearTimeout(timer));
window.addEventListener('pageshow', event => { if (event.persisted) schedule(); });

control.addEventListener('click', event => {
  if (!dragged || event.detail === 0) setLock(!locked());
  dragged = false;
});
control.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary) return;
  clearTimeout(timer);
  dragged = false;
  // A drag can catch the knob halfway through an automatic slide.
  const offset = new DOMMatrixReadOnly(getComputedStyle(thumb).transform).m41;
  start = { id:event.pointerId, x:event.clientX, offset };
  control.setPointerCapture(start.id);
});
control.addEventListener('pointermove', event => {
  if (!start || start.id !== event.pointerId) return;
  const dx = event.clientX - start.x;
  if (Math.abs(dx)<3 && !dragged) return;
  dragged = true;
  control.classList.add('dragging');
  control.style.setProperty('--delivery-offset',Math.min(54,Math.max(0,start.offset+dx))+'px');
});
function finish(event) {
  if (!start || start.id !== event.pointerId) return;
  if (dragged) {
    const target = event.type === 'pointerup' ? start.offset + event.clientX - start.x >= 27 : locked();
    setLock(target, 'drag');
  }
  start = null;
  control.classList.remove('dragging');
  control.style.removeProperty('--delivery-offset');
  schedule();
}
control.addEventListener('pointerup',finish);
control.addEventListener('pointercancel',finish);
control.addEventListener('lostpointercapture',finish);
