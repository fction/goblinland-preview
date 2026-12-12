import { recordSwitch, playbackRows, scramble } from './comparison-switch.js';

const panel = document.querySelector('.compare-panel');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const dailySlot = panel.querySelector('.compare-daily');
const dailyWord = dailySlot.querySelector('.compare-daily-word');
const dailyLine = dailySlot.parentElement;
const atm = dailyLine.querySelector('.compare-atm');
let fields = [];
let daily = null;
let frame = 0;
const switches = new WeakMap();

// Anchor the first letter once; reserve enough room for the complete pair even on narrow screens.
function measureLabel() {
  dailyLine.style.setProperty('--daily-width', dailyWord.getBoundingClientRect().width + 'px');
  dailyLine.style.setProperty('--atm-width', atm.getBoundingClientRect().width + 'px');
  if (daily) daily.visibleCount = -1;
}
dailyLine.classList.add('is-measured');
measureLabel();
const labelObserver = new ResizeObserver(measureLabel);
labelObserver.observe(dailyWord);
labelObserver.observe(atm);

function prepareField(target, duration, rows) {
  // The real copy keeps its line breaks, layout and accessible text during the reveal.
  const source = document.createElement('span');
  source.className = 'compare-resolve-source';
  source.append(...target.childNodes);
  const layer = document.createElement('span');
  layer.className = 'compare-resolve-layer';
  layer.setAttribute('aria-hidden', 'true');
  const result = Array.from(source.textContent);
  const slots = [];
  for (const char of rows ? rows.map(row => row[0].event.base) : result) {
    if (!rows && /\s/.test(char)) {
      layer.append(char);
      continue;
    }
    const slot = document.createElement('span');
    slot.textContent = char;
    slot.dataset.pending = '';
    layer.append(slot);
    slots.push(slot);
  }
  target.append(source, layer);
  target.classList.toggle('is-switching', Boolean(rows));
  return { target, source, slots, rows, duration, step:duration / slots.length, offset:0, time:0, settled:0, phase:-1 };
}

function restore(field) {
  field.target.replaceChildren(...field.source.childNodes);
  field.target.classList.remove('is-switching');
}

function finishDaily() {
  restore(daily.field);
  dailyLine.style.removeProperty('--typed-width');
  dailySlot.classList.remove('is-resolving');
  dailySlot.removeAttribute('aria-hidden');
  daily = null;
}

function stop() {
  cancelAnimationFrame(frame);
  fields.forEach(restore);
  fields = [];
  if (daily) finishDaily();
}

function paint(field, position) {
  const { slots } = field;
  const index = Math.floor(position);
  const phase = Math.floor(position * 2) % 2;
  if (index !== field.settled && field.settled < slots.length) {
    delete slots[field.settled].dataset.glyph;
  }
  while (field.settled > index) {
    slots[--field.settled].dataset.pending = '';
  }
  while (field.settled < index) {
    const slot = slots[field.settled++];
    delete slot.dataset.pending;
  }
  if (index === slots.length) return;
  const slot = slots[index];
  if (slot.hasAttribute('data-glyph') && phase === field.phase) return;
  field.phase = phase;
  scramble(slot, slot.textContent);
}

function advance(field, elapsed) {
  field.time = field.offset + elapsed;
  if (field.time >= field.duration) {
    restore(field);
    return false;
  }
  if (field.rows) {
    field.rows.forEach((row, i) => {
      const {event} = row.findLast(step => step.at <= field.time);
      const slot = field.slots[i];
      slot.hidden = !event.base;
      if (slot.textContent !== event.base) slot.textContent = event.base;
      if (event.state === 'shuffle') {
        slot.dataset.pending = '';
        slot.dataset.glyph = event.glyph;
      } else {
        delete slot.dataset.pending;
        delete slot.dataset.glyph;
      }
    });
  } else paint(field, elapsed / field.step);
  return true;
}

function animate(physical, firstAppearance = false) {
  const from = daily ? daily.progress : Number(!firstAppearance && !physical);
  const interrupted = new Map(fields.filter(field => field.rows).map(field =>
    [field.target.parentElement, field.duration - field.time]));
  stop();
  if (reducedMotion.matches) return;
  const variant = physical ? 'firstElementChild' : 'lastElementChild';
  fields = Array.from(panel.querySelectorAll('.compare-values .compare-swap'), pair => {
    const duration = Number(pair.dataset.resolveMs);
    if (firstAppearance) return prepareField(pair[variant], duration);
    if (!switches.has(pair)) {
      switches.set(pair, recordSwitch(pair.firstElementChild.textContent, pair.lastElementChild.textContent, duration));
    }
    const model = switches.get(pair);
    const field = prepareField(pair[variant], model.duration, playbackRows(model, physical));
    field.offset = interrupted.get(pair) ?? 0;
    return field;
  });
  if (physical || from > 0) {
    dailySlot.classList.add('is-resolving');
    dailySlot.setAttribute('aria-hidden', String(!physical));
    daily = { field:prepareField(dailyWord, 600), progress:from, visibleCount:-1 };
  }
  const start = performance.now();
  function draw(now) {
    const elapsed = Math.max(0, now - start);
    fields = fields.filter(field => advance(field, elapsed));
    if (daily) {
      const { field } = daily;
      const distance = elapsed / (field.slots.length * field.step);
      daily.progress = physical ? Math.min(1, from + distance) : Math.max(0, from - distance);
      const position = field.slots.length * daily.progress;
      paint(field, position);
      const count = Math.min(field.slots.length, Math.floor(position) + 1);
      if (count !== daily.visibleCount) {
        // The width of the visible prefix plus the real space before ATM.
        const right = field.slots[count - 1].getBoundingClientRect().right;
        const lastRight = field.slots.at(-1).getBoundingClientRect().right;
        const width = dailyWord.getBoundingClientRect().width - (lastRight - right);
        dailyLine.style.setProperty('--typed-width', width + 'px');
        daily.visibleCount = count;
      }
      if (daily.progress === Number(physical)) finishDaily();
    }
    if (fields.length || daily) frame = requestAnimationFrame(draw);
  }
  draw(start);
}

const entrance = new IntersectionObserver(entries => {
  if (!entries.some(entry => entry.isIntersecting) || !panel.classList.contains('awaiting-entrance')) return;
  finishWaiting();
  animate(panel.querySelector('.compare-switch input:checked').value === 'physical', true);
});

function finishWaiting() {
  entrance.disconnect();
  panel.classList.remove('awaiting-entrance');
}

if (!reducedMotion.matches) {
  panel.classList.add('awaiting-entrance');
  entrance.observe(panel.querySelector('.compare-values'));
}

panel.querySelector('.compare-switch').addEventListener('change', event => {
  finishWaiting();
  animate(event.target.value === 'physical');
});

reducedMotion.addEventListener('change', () => {
  finishWaiting();
  stop();
});
window.addEventListener('pagehide', stop);
