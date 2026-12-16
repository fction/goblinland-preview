const values = document.querySelector('.compare-values');

if (values && 'IntersectionObserver' in window && matchMedia('(prefers-reduced-motion: no-preference)').matches) {
  const entrance = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    entrance.disconnect();
    values.classList.remove('awaiting-entrance');
  });

  values.classList.add('awaiting-entrance');
  entrance.observe(values);
}
