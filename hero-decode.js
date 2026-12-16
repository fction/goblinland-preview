// PP Telegraf 800, visible [left, width, height] in thousandths of an em.
// Measured once at 1000px so the shuffle needs no canvas or per-frame layout reads.
const ink = {
  A:[28,725,665], B:[54,599,665], C:[40,704,698], D:[54,651,665],
  E:[54,535,665], F:[54,527,665], G:[40,695,698], H:[54,630,665],
  I:[54,410,665], J:[32,383,665], K:[54,647,665], L:[54,477,665],
  M:[54,870,665], N:[54,674,665], O:[40,715,698], P:[54,586,665],
  Q:[40,731,682], R:[54,591,665], S:[35,600,699], T:[31,604,665],
  U:[50,619,681], V:[31,692,665], W:[41,1027,665], X:[30,740,665],
  Y:[21,675,665], Z:[51,603,665], a:[38,510,529], b:[49,577,716],
  c:[33,558,532], d:[31,577,716], e:[33,545,532], f:[13,405,700],
  g:[37,575,726], h:[51,540,700], i:[48,178,665], j:[-90,325,865],
  k:[51,576,700], l:[51,172,700], m:[51,875,516], n:[51,540,516],
  o:[33,573,532], p:[49,577,716], q:[31,577,716], r:[51,351,508],
  s:[22,500,532], t:[8,396,621], u:[47,539,516], v:[3,578,500],
  w:[12,899,500], x:[-1,573,500], y:[6,582,700], z:[35,480,500]
};

// Keep the closest outlines that fit the tight kerning of this heading.
// A reserved last letter leaves room for neighbouring letters as they lock.
const shapes = {
  Y:{ letters:'VKTXRP' }, K:{ letters:'YTVXZ' }, C:{ letters:'GOQVND' },
  n:{ letters:'uecasz' }, u:{ letters:'necaoxv' }, e:{ letters:'cnaou' },
  r:{ letters:'tzsaf', finish:'t' }, m:{ letters:'wvoxn', finish:'w' },
  y:{ letters:'pqgbdhxv', finish:'xv' },
  s:{ letters:'azec', finish:'za' },
  // Wide shapes on opposite sides of the space in "Your terms" take turns.
  t:{ letters:'frsza', firstHalf:'fr' }
};

function profileFor(slot) {
  const char = slot.textContent;
  const previous = slot.previousSibling?.textContent;
  if (char === 'o' && previous === 'Y') return { letters:'ceasz' };
  if (char === 'Y' && previous === 'K') return { letters:'GCOQ' };
  if (char === 'r' && previous === 'u') return { letters:'sztfa', firstHalf:'sza', finish:'t', spacing:{s:25, z:28, a:28} };
  if (char === 'e' && slot.nextSibling?.textContent === 'y') {
    return { letters:'uasz', finish:'sa', spacing:{ u:-40, a:-22, s:-20, z:-5 } };
  }
  return shapes[char] ?? {};
}

function closest(char, profile) {
  const sameCase = /^[A-Z]$/.test(char) ? /^[A-Z]$/ : /^[a-z]$/;
  const [, width, height] = ink[char];
  const distance = c => (ink[c][1] - width) ** 2 + (ink[c][2] - height) ** 2;
  return Object.keys(ink)
    .filter(c => sameCase.test(c) && c !== char && (!profile.letters || profile.letters.includes(c)))
    .sort((a, b) => distance(a) - distance(b))
    .slice(0, 8).join('');
}

// Optical spacing in the same units as ink. The first letter is the target.
// Only the temporary layer translates. All letters retain their natural size.
const corrections = {
  YK:-10, YX:-43, YR:-36, YP:-30, YG:-14, YC:-14, YO:-14, YQ:-14,
  KT:-60, KV:-64, KX:-14, KY:-14, KZ:-55, oz:45,
  rt:-7, rz:38, rs:54, ra:56, ts:-68, tz:-50, ta:-73,
  nu:-20, ne:-20, nc:-20, en:4, eu:2,
  yx:-16, yp:-4, yb:-4, yq:-15, yd:-15, yg:-16, se:-16, sc:-16
};

function glyphOffset(slot, glyph, profile, frame) {
  const char = slot.textContent;
  const [left, width] = ink[char];
  const [start, size] = ink[glyph];
  let spacing = profile.spacing?.[glyph] ?? corrections[char + glyph] ?? 0;
  if (char === 'm' && size < width) {
    // Keep the narrower replacements close to the rest of "money" or "terms".
    spacing = slot.previousSibling?.textContent === 'r' ? 25 : 118;
  }
  if (char === 's' && frame < 2) spacing = -60;
  return (left - start + (width - size) / 2 + spacing) / 1000 + 'em';
}

const heading = document.getElementById('collection-heading');
const usage = new Map();

// A shared beat drives both green layers and the white pass. Plan in beats,
// including the half-beat during which the two green letters crossfade.
function sequence(letters, frames, profile, shown, index) {
  const costs = frames.map(({from, to}) => {
    const cost = {};
    for (const c of letters) {
      let penalty = 0;
      for (const other of shown.get(c) ?? []) {
        if (from < other.to && other.from < to) penalty += Math.abs(other.index - index) === 1 ? 1000 : 20;
      }
      cost[c] = penalty + (usage.get(c) ?? 0) + letters.indexOf(c) / 2 + Math.random();
    }
    return cost;
  });

  // A small pool can be reused, but never put the same letter on consecutive beats.
  const finish = profile.finish ?? '';
  const canRepeat = letters.length < frames.length;
  const cheapest = new Map();
  let bestCost = Infinity, best = '';
  function choose(text, cost, used) {
    if (cost >= bestCost) return;
    const frame = text.length;
    if (frame === frames.length) {
      bestCost = cost;
      best = text;
      return;
    }
    // With enough distinct letters, all paths using the same set share a tail.
    if (!canRepeat) {
      if (cheapest.get(used) <= cost) return;
      cheapest.set(used, cost);
    }
    const reserved = finish[frame - (frames.length - finish.length)];
    for (const c of letters) {
      if (reserved && c !== reserved) continue;
      if (profile.firstHalf && (frame < frames.length / 2) !== profile.firstHalf.includes(c)) continue;
      if (!profile.firstHalf && c === finish && !reserved) continue;
      const last = text.lastIndexOf(c);
      if (last >= 0 && (!canRepeat || last === frame - 1 || text.indexOf(c) !== last)) continue;
      const repeat = last < 0 ? 0 : 50 + 60 / (frame - last);
      choose(text + c, cost + costs[frame][c] + repeat, used | (1 << letters.indexOf(c)));
    }
  }
  choose('', 0, 0);
  return best;
}

function preparePhrase(phrase) {
  const length = Number(getComputedStyle(phrase).getPropertyValue('--glyph-count'));
  if (!length) return; // Reduced motion keeps the original text.
  const shown = new Map();

  // Plan the most constrained positions first, keeping their original timing.
  const slots = [...phrase.children].flatMap((slot, index) => {
    if (!ink[slot.textContent]) return [];
    const profile = profileFor(slot);
    return [{ slot, index, profile, letters:closest(slot.textContent, profile) }];
  });
  slots.sort((a, b) => a.letters.length - b.letters.length);
  for (const {slot, index, profile, letters} of slots) {
    const char = slot.textContent;
    const frames = Array.from({length}, (_, i) => ({
      from:index + i,
      to:index + i + 1.5
    }));
    const order = sequence(letters, frames, profile, shown, index);
    frames.forEach((timing, frame) => {
      const glyph = order[frame];
      usage.set(glyph, (usage.get(glyph) ?? 0) + 1);
      if (!shown.has(glyph)) shown.set(glyph, []);
      shown.get(glyph).push({ ...timing, index });
      slot.style.setProperty(`--shift-${frame + 1}`, glyphOffset(slot, glyph, profile, frame));
      if (frame === 0) slot.dataset.glyph = glyph;
      else if (frame === 1) slot.dataset.next = glyph;
      else slot.style.setProperty(`--glyph-${frame + 1}`, JSON.stringify(glyph));
    });
    if (!shown.has(char)) shown.set(char, []);
    shown.get(char).push({from:index + length, to:Infinity, index});
  }
}

// The initial WebGL upload can block several beats. Use the first rendered
// scene frame when available, bounded by the title's existing CSS fallback.
function startHeading() {
  window.removeEventListener('goblin-ready', startHeading);
  heading.classList.add('is-decoding');
}

// In the local comparison, the shared reveal player owns this heading.
if (document.documentElement.hasAttribute('data-reveal-preview')) heading.classList.add('is-static');
else document.fonts.load('800 1em "PP Telegraf"').then(() => {
  for (const phrase of heading.children) preparePhrase(phrase);
  const pending = heading.getAnimations().find(a => a.animationName === 'hero-type');
  const { heroRendered, graphics } = document.documentElement.dataset;
  if (!pending || heroRendered || graphics === 'unavailable' || !document.getElementById('stage')) {
    startHeading();
    return;
  }
  window.addEventListener('goblin-ready', startHeading);
  pending.finished.then(startHeading, () => {});
}, () => heading.classList.add('is-static'));

// Each pair of green layers holds its last frame until the white letter is opaque.
// Release those effects when the period finishes, without touching other animations.
heading.addEventListener('animationend', ({ animationName, target }) => {
  if (animationName !== 'hero-resolve' || target.nextElementSibling) return;
  for (const animation of target.parentElement.getAnimations({ subtree:true })) {
    if (['hero-odd', 'hero-even', 'hero-blend'].includes(animation.animationName)) animation.cancel();
  }
});
