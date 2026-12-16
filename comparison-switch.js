const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const digits = '0123456789';
const symbols = '#%&@!?=+~^*/|<>:$';
const frameMs = 1000 / 60;
const shuffleTickMs = 110;
const shuffleEndMs = 2 * shuffleTickMs;
const resizeEndMs = shuffleEndMs + 140;
export const switchDurationMs = 1050;
export const trimMs = 150;
const holdMs = 60;

const peakTime = 0.45;
const rampSteepness = 3.4;
const rampRange = Math.tanh(rampSteepness);

export function easedProgress(timeFraction) {
  // Join the two ramps at their shared peak velocity.
  const braking = timeFraction > peakTime;
  const span = braking ? 1 - peakTime : peakTime;
  const t = (braking ? 1 - timeFraction : timeFraction) / span;
  const ramp = 1 - Math.tanh(rampSteepness * (1 - t)) / rampRange;
  const distance = span * (0.4 * t + 0.6 * ramp);
  return braking ? 1 - distance : distance;
}

export function cueTime(progress) {
  // Find the closest millisecond on the same curve used for Daily.
  let low = 0;
  let high = switchDurationMs;
  while (high - low > 0.25) {
    const mid = (low + high) / 2;
    if (easedProgress(mid / switchDurationMs) < progress) low = mid;
    else high = mid;
  }
  return Math.round((low + high) / 2);
}

// One sequence per physical slot, checked together with the other slots at each change.
const switchGlyphs = {
  'Card→Tap': ['NHJFJEJ', 'ogceun', 'fixhj', 'ij'],
  '$500→No': ['£¥&KHKH', '689wag', '568', '59'],
  '0%→≈1.5%': ['98572~', '$6047!', '‚․,‚', '967', '%°']
};

// Split selected simultaneous changes into two beats. For each original word
// cue, the listed slot moves one beat early; the complete original frame follows.
const leadingSlotByCue = {
  'Card→Tap': {1:0, 3:0, 4:0, 6:0},
  '$500→No': {1:0, 2:0, 3:2, 4:0, 5:0}
};

// The recorded fee frames provide the glyphs and advances for each slot.
const feeEnding = [
  [450, '89.6%', 1], [500, '67.3%', 1], [550, '49.8%', 1],
  [567, '36.5%', 3], [633, '11.5%', 4], [667, '+1.5%', 4], [700, '≈1.5%', 5]
];
const feeEndingStart = feeEnding[0][0];

// Only the marked intermediate steps of the FX fee were art-directed.
const feeGlyphsByStep = {
  0: {5:'−', 6:'~', 8:'≡', 9:'~'},
  1: {2:'§', 3:'⁄', 4:'!'},
  2: {1:'‚', 2:'․', 3:',', 4:'٫', 5:'․', 6:','},
  4: {1:'⁒'}
};

export function applyFeeGlyphs(model) {
  if (model.from !== '0%' || model.to !== '≈1.5%') return;
  for (const [index, steps] of Object.entries(feeGlyphsByStep)) {
    for (const [step, glyph] of Object.entries(steps)) {
      const event = model.rows[index][step];
      if (event?.state === 'shuffle') event.glyph = glyph;
    }
  }
}

export function scramble(slot, char, alphabet) {
  slot.dataset.glyph = randomGlyph(char, slot.dataset.glyph || '', alphabet);
}

export function randomGlyph(char, previous, alphabet) {
  alphabet ??= /\d/.test(char) ? digits : /[a-z]/i.test(char) ? letters : symbols;
  const choices = alphabet.replace(char.toUpperCase(), '').replace(previous.toUpperCase(), '');
  const glyph = choices[Math.floor(Math.random() * choices.length)];
  return /[a-z]/.test(char) ? glyph.toLowerCase() : glyph;
}

// Record the forward switch once. Both players address these same events.
export const leadIn = 300;
export function recordSwitch(from, to, sourceDuration) {
  const key = from + '→' + to;
  const sequences = switchGlyphs[key];
  const fee = from === '0%' && to === '≈1.5%';
  const rows = Array.from({ length:Math.max(from.length, to.length) }, (_, i) =>
    [{ at:-leadIn, glyph:from[i] ?? '', base:from[i] ?? '', state:'start' }]);
  let oldCount = from.length;
  let oldTick = -1;
  for (let frame = 0; ; frame++) {
    const at = Math.min(sourceDuration, Math.round(frame * frameMs));
    if (fee && at >= Math.round(sourceDuration * feeEndingStart / 700)) break;
    const difference = to.length - from.length;
    const resize = Math.max(0, Math.min(1, (at - shuffleEndMs) / (resizeEndMs - shuffleEndMs)));
    const count = from.length + Math.sign(difference) * Math.ceil(Math.abs(difference) * resize);
    const targetLayout = count === to.length && at >= shuffleEndMs;
    const progress = Math.max(0, (at - resizeEndMs) / (sourceDuration - resizeEndMs));
    const locked = Math.floor(to.length * progress);
    const tick = Math.floor(at / shuffleTickMs);
    rows.forEach((row, i) => {
      const last = row.at(-1);
      const base = i >= count ? '' : targetLayout ? to[i] : from[i] ?? to[i];
      const state = !base ? 'empty' : i >= to.length - locked && locked > 0 ? 'end' : 'shuffle';
      let glyph = base;
      if (state === 'shuffle') {
        glyph = count !== oldCount || tick !== oldTick || last.state !== 'shuffle'
          ? sequences?.[i]?.[row.length - 1] ?? randomGlyph(base, last.state === 'shuffle' ? last.glyph : '') : last.glyph;
      }
      if (last.glyph !== glyph || last.base !== base || (base && last.state !== state)) {
        row.push({ at, glyph, base, state });
      }
    });
    if (at === sourceDuration) break;
    oldCount = count;
    oldTick = tick;
  }
  if (fee) {
    for (const event of rows[0]) {
      if (event.base === '≈' && /\d/.test(event.glyph)) event.base = event.glyph;
    }
    // During expansion the old percent slot now displays a digit. Reserve the
    // digit's own advance so the following decimal stays next to it.
    for (const event of rows[1]) {
      if (event.at > shuffleEndMs && event.base === '%') event.base = event.glyph;
    }
    for (const [time, word, locked] of feeEnding) {
      rows.forEach((row, i) => {
        const glyph = word[i];
        const state = i >= word.length - locked ? 'end' : 'shuffle';
        const last = row.at(-1);
        if (last.glyph !== glyph || last.base !== glyph || last.state !== state) {
          row.push({at:Math.round(time * sourceDuration / 700), glyph, base:glyph, state});
        }
      });
    }
  }
  // Schedule each state when the eased clock reaches its share of the sequence.
  const cues = [...new Set(rows.flatMap(row => row.slice(1).map(event => event.at)))].sort((a, b) => a - b);
  const beats = new Map();
  const earlySlots = new Map();
  let beat = 0;
  cues.forEach((cue, index) => {
    const leadingSlot = leadingSlotByCue[key]?.[index];
    if (leadingSlot !== undefined) {
      earlySlots.set(cue, leadingSlot);
      beat++;
    }
    beats.set(cue, beat++);
  });
  const lastBeat = beats.get(cues.at(-1));
  const times = Array.from({length:lastBeat + 1}, (_, i) => cueTime(i / lastBeat));
  const reverseCues = Object.fromEntries(times.map((at, i) => [at, times[lastBeat - i]]));
  const timeAt = (cue, early = false) => times[beats.get(cue) - Number(early)];
  const resizeAt = timeAt(cues.find(cue => cue > shuffleEndMs));
  const feeEndingAt = fee ? timeAt(Math.round(sourceDuration * feeEndingStart / 700)) : undefined;
  for (const [slot, row] of rows.entries()) {
    for (const event of row) {
      if (event.at >= 0) {
        const early = earlySlots.get(event.at) === slot;
        event.at = timeAt(event.at, early);
      }
    }
  }
  return { from, to, duration:switchDurationMs, rows, resizeAt, feeEndingAt, reverseCues };
}

// While shortening, retain the outer signs of the fee and the middle of the
// ATM amount. The other outgoing characters have no replacement to wait for.
export function retainedSlots(count, target) {
  if (count > target.length && target === '0%') return [0, count - 1];
  if (count > target.length && target === 'No') return [1, 2];
  return Array.from({length:target.length}, (_, i) => i);
}

export function playbackRows(model, reverse, sourceLength = (reverse ? model.to : model.from).length) {
  const target = reverse ? model.from : model.to;
  // Clear surplus characters before the first replacement, never at the final frame.
  const trim = sourceLength > target.length ? trimMs : 0;
  const ticks = model.rows.slice(0, target.length).reduce((sum, row) => sum + row.length - 2, 0);
  const available = model.duration - trim - holdMs * (target.length - 1);
  let start = trim;
  return model.rows.map((row, slot) => {
    const steps = reverse ? row.map((event, i) => ({
      at:i === row.length - 1 ? -leadIn : model.reverseCues[row[i + 1].at], event
    })).reverse() : row.map(event => ({ at:event.at, event }));

    if (slot >= target.length) return [steps[0], { at:trim, event:steps.at(-1).event }];
    const first = steps[1].at;
    const last = steps.at(-1).at;
    const count = steps.length - 2;
    // Give even short sequences time to read without speeding up the denser ones.
    const span = available * (0.7 * count / ticks + 0.3 / target.length);
    const gap = Math.min(frameMs, span / count);
    // Use the original eased cue spacing for any time left after the minimum gaps.
    for (let i = 1; i < steps.length; i++) {
      const progress = (steps[i].at - first) / (last - first);
      steps[i].at = Math.round(start + (i - 1) * gap + progress * (span - count * gap));
    }
    start += span + holdMs;
    return steps;
  });
}
