const wall = document.querySelector('#reviews .review-wall');
const grid = wall.querySelector('.review-grid');
const columns = [...grid.children];
const reduced = matchMedia('(prefers-reduced-motion:reduce)');
const columnTime = 29000;

let animations = [];
let inView = false;

function syncPlayback() {
  for (const animation of animations) {
    if (inView && !document.hidden) animation.play();
    else animation.pause();
  }
}

function layout() {
  for (const animation of animations) animation.cancel();
  animations = [];
  grid.classList.toggle('is-looping', !reduced.matches);
  if (reduced.matches) return;
  wall.scrollLeft = 0;

  // The gutter is part of the column width. Keep fractional positions so the
  // browser can advance every frame, even below one pixel per refresh.
  const count = columns.length;
  const position = x => ({
    transform: `scale(calc(1 / var(--review-detail, 1))) translateX(${x * 100}%)`
  });
  const path = [position(count - 2), position(-2)];
  // Stagger one shared path by a column. Both endpoints are outside the mask.
  animations = columns.map((column, i) => column.animate(path, {
    duration: count * columnTime,
    delay: -((2 * count - 2 - i) % count) * columnTime,
    easing: 'linear',
    iterations: Infinity
  }));
  syncPlayback();
}

wall.addEventListener('focusin', event => {
  if (!animations.length || !event.target.matches(':focus-visible')) return;
  const bounds = wall.getBoundingClientRect();
  const box = event.target.getBoundingClientRect();
  if (box.left >= bounds.left + 4 && box.right <= bounds.right - 4) return;
  // Give keyboard users time to read a clipped post as it moves left.
  const index = columns.indexOf(event.target.closest('.review-column'));
  const visible = Number(getComputedStyle(grid).getPropertyValue('--review-columns'));
  const center = (visible - 1) / 2;
  const phase = (index - center + animations.length) % animations.length;
  for (const animation of animations) animation.currentTime = phase * columnTime;
});

new IntersectionObserver(entries => {
  // A jump to #reviews can queue both an exit and an entry before one paint.
  inView = entries[entries.length - 1].isIntersecting;
  syncPlayback();
}).observe(wall);
document.addEventListener('visibilitychange', syncPlayback);
reduced.addEventListener('change', layout);
layout();
