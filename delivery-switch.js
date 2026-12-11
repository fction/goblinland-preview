const control = document.querySelector('#guide-delivery-step .delivery-switch');
const locked = () => control.getAttribute('aria-checked') === 'true';
function setLock(value) { control.setAttribute('aria-checked', String(value)); }
let start = null, dragged = false;
control.addEventListener('click', event => {
  if (!dragged || event.detail === 0) setLock(!locked());
  dragged = false;
});
control.addEventListener('pointerdown', event => {
  if (event.button !== 0 || !event.isPrimary) return;
  dragged = false;
  start = { id:event.pointerId, x:event.clientX, offset:locked()?54:0 };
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
  if (dragged && event.type==='pointerup') setLock(start.offset+event.clientX-start.x>=27);
  start = null;
  control.classList.remove('dragging');
  control.style.removeProperty('--delivery-offset');
}
control.addEventListener('pointerup',finish);
control.addEventListener('pointercancel',finish);
control.addEventListener('lostpointercapture',finish);
