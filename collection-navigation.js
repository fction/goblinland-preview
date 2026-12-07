(() => {
  const nav = document.querySelector('.collection-nav');
  if (!nav) return;
  const links = nav.querySelector('.collection-links');
  const order = nav.querySelector('.collection-order');
  const toggle = nav.querySelector('.collection-menu-toggle');
  const compact = matchMedia('(max-width:650px)');

  function setOpen(open) {
    links.hidden = compact.matches && !open;
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  }

  function syncLayout() {
    const focused = document.activeElement;
    const inLinks = links.contains(focused);
    toggle.hidden = !compact.matches;
    // Keep Tab order in reading order in both layouts, using the same links.
    if (compact.matches) toggle.after(links);
    else order.before(links);
    setOpen(false);
    if (compact.matches && inLinks) toggle.focus();
    else if (!compact.matches && inLinks) focused.focus();
    else if (!compact.matches && focused === toggle) links.querySelector('a').focus();
  }

  toggle.addEventListener('click', () => setOpen(links.hidden));
  nav.addEventListener('keydown', event => {
    if (event.key === 'Escape' && compact.matches && !links.hidden) {
      event.preventDefault();
      setOpen(false);
      toggle.focus();
    }
  });
  nav.addEventListener('focusout', event => {
    if (event.relatedTarget && !nav.contains(event.relatedTarget)) setOpen(false);
  });
  document.addEventListener('pointerdown', event => {
    if (compact.matches && !links.hidden && !toggle.contains(event.target) && !links.contains(event.target)) setOpen(false);
  });
  links.addEventListener('click', event => {
    if (compact.matches && event.target.closest('a')) setOpen(false);
  });
  window.addEventListener('pageshow', () => setOpen(false));
  compact.addEventListener('change', syncLayout);
  syncLayout();
})();
