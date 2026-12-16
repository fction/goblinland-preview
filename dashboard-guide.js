import { createDashboardWallet } from './dashboard-wallet.js';

(() => {
  const section = document.querySelector('.dashboard-showcase');
  if (!section) return;

  const picker = section.querySelector('.dashboard-picker');
  const trigger = picker.querySelector('.dashboard-trigger');
  const menu = picker.querySelector('.dashboard-questions');
  const choices = [...menu.querySelectorAll('button')];
  const stage = section.querySelector('.dashboard-stage');
  const device = stage.querySelector('.dashboard-device');
  const mobile = matchMedia('(max-width:700px)');
  const mobileDisplay = device.querySelector('.ip-display');
  const screen = stage.querySelector('.dashboard-screen');
  const focusFilter = stage.querySelector('#dashboard-guide-focus');
  const displayRegion = focusFilter.querySelector('[result="display"]');
  const [horizontal, vertical] = focusFilter.querySelectorAll('feFlood');
  const corners = [...focusFilter.querySelectorAll('feImage')];
  const mobileArt = mobileDisplay.querySelector('.ip-content');
  const desktopArt = device.querySelector('.dashboard-art');
  const viewportBlur = document.querySelector('.viewport-blur');
  const target = screen.querySelector('.dashboard-target');
  const phone = screen.querySelector('.dashboard-phone-action');
  const note = screen.querySelector('.dashboard-note');
  const close = note.querySelector('.dashboard-dismiss');
  const backStep = note.querySelector('[data-guide-step="back"]');
  const nextStep = note.querySelector('[data-guide-step="next"]');
  const reduced = matchMedia('(prefers-reduced-motion:reduce)');
  const wallet = createDashboardWallet(mobileArt);
  mobileArt.inert = false;
  let codeTarget = null;
  const activity = mobileArt.querySelector('.ip-activity');
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

  let topic = null;
  let irisFrame = 0;
  let focusShape = null;

  function setMenu(open) {
    menu.hidden = !open;
    trigger.setAttribute('aria-expanded', String(open));
  }

  function position(element, x, y, width, height) {
    Object.assign(element.style, { left:x+'px', top:y+'px', width:width+'px', height:height+'px' });
  }

  function boundsInScreen(element) {
    const rect = element.getBoundingClientRect(), frame = screen.getBoundingClientRect();
    return {x:rect.left-frame.left, y:rect.top-frame.top, w:rect.width, h:rect.height};
  }

  function targetBox(width, height, inset) {
    if (topic === 'phone') {
      const w = Math.min(width - 2*inset, 226);
      return { x:(width - w)/2, y:clamp(height*.27, 8, height-note.offsetHeight-74), w, h:55 };
    }
    const anchor = topic === 'codes' ? codeTarget : mobileArt.querySelector('[data-phone-target="'+topic+'"]');
    const aperture = boundsInScreen(anchor);
    const {w:scaledWidth,h:scaledHeight} = aperture;
    const visibleLeft = Math.max(inset, aperture.x);
    const visibleRight = Math.min(width-inset, aperture.x+scaledWidth);
    const visibleWidth = visibleRight-visibleLeft;
    const enlarge = width < 600;
    const boxH = Math.max(44, scaledHeight);
    const boxW = Math.min(width - 2*inset, enlarge && topic !== 'codes' ? Math.max(visibleWidth, 86) : visibleWidth);
    return {
      x:clamp(visibleLeft + (visibleWidth-boxW)/2, inset, width-boxW-inset),
      y:clamp(aperture.y + (scaledHeight-boxH)/2, 4, height-boxH-4),
      w:boxW, h:boxH, aperture
    };
  }

  function setRegion(node, x, y, w, h) {
    node.setAttribute('x',x);
    node.setAttribute('y',y);
    node.setAttribute('width',Math.max(0,w));
    node.setAttribute('height',Math.max(0,h));
  }

  function transactionAperture(row) {
    // The row stretches to fill the panel. Frame its actual contents so the
    // oval does not reveal fragments of the toolbar or the following row.
    const cells = [...activity.querySelector('[data-phone-target="deposit"]').children]
      .map(boundsInScreen).filter(cell => cell.h > 0);
    const top = Math.min(...cells.map(cell => cell.y));
    const bottom = Math.max(...cells.map(cell => cell.y+cell.h));
    return {...row,y:top,h:bottom-top};
  }

  function focusArea(box, width, height) {
    if (topic === 'deposit') box = transactionAperture(box);
    const atCode = topic === 'codes';
    device.setAttribute('data-spotlight','');
    const art = (mobile.matches ? mobileArt : desktopArt).getBoundingClientRect();
    const frame = screen.getBoundingClientRect();
    const left = frame.left-art.left, top = frame.top-art.top;
    setRegion(displayRegion,left,top,width,height);

    // Store the last painted shape in display-relative coordinates so an interrupted
    // transition or a resized mockup can continue from the visible aperture.
    const atSettings = topic === 'security' && !mobile.matches;
    const padX = atSettings ? 0 : atCode ? 10 : clamp(box.h*.4,12,26);
    const padY = atCode ? 7 : 8;
    const w = box.w+2*padX, h = box.h+2*padY;
    // The iPhone shortcut is drawn above the laptop. Leave the app underneath blurred.
    const end = topic === 'phone' && !mobile.matches ? {
      x:.5, y:(box.y+box.h/2)/height, w:0, h:0, rx:0, ry:0
    } : {
      x:(box.x-padX)/width, y:(box.y-padY)/height, w:w/width, h:h/height,
      rx:Math.min(w/2,h*(atCode ? .55 : .9))/width, ry:h/2/height
    };
    const start = focusShape || {x:-.05,y:-.05,w:1.1,h:1.1,rx:0,ry:0};
    const began = performance.now();
    cancelAnimationFrame(irisFrame);
    function draw(now) {
      const t = reduced.matches ? 1 : clamp((now-began)/420,0,1);
      const eased = 1-(1-t)**3;
      focusShape = {};
      for (const key of Object.keys(end)) focusShape[key] = start[key]+(end[key]-start[key])*eased;
      const x = left+focusShape.x*width, y = top+focusShape.y*height;
      const w = focusShape.w*width, h = focusShape.h*height;
      const dx = Math.min(2*focusShape.rx*width,w), dy = Math.min(2*focusShape.ry*height,h);
      // The two strips and elliptical ends share one crisp aperture.
      setRegion(horizontal,x+dx/2,y,w-dx,h);
      setRegion(vertical,x,y+dy/2,w,h-dy);
      setRegion(corners[0],x,y,dx,dy);
      setRegion(corners[1],x+w-dx,y,dx,dy);
      setRegion(corners[2],x,y+h-dy,dx,dy);
      setRegion(corners[3],x+w-dx,y+h-dy,dx,dy);
      if (t<1) irisFrame = requestAnimationFrame(draw);
    }
    draw(began);
    return {x:box.x-padX,y:box.y-padY,w,h};
  }

  function placeNote(box, bounds, minTop) {
    const inset = 8, gap = mobile.matches ? 20 : 24;
    const noteW = note.offsetWidth, noteH = note.offsetHeight;
    const bottom = bounds.height-inset;
    const visibleTop = clamp(inset-bounds.top,minTop,bottom);
    const visibleBottom = clamp(innerHeight-(viewportBlur?.offsetHeight || 0)-inset-bounds.top,minTop,bottom);
    const aboveEnd = box.y-gap, belowStart = box.y+box.h+gap;
    const roomAbove = Math.max(0,Math.min(aboveEnd,visibleBottom)-visibleTop);
    const roomBelow = Math.max(0,visibleBottom-Math.max(belowStart,visibleTop));
    const preferAbove = roomAbove === roomBelow ? aboveEnd-minTop > bottom-belowStart : roomAbove > roomBelow;
    // A partly scrolled laptop can have more visible space on the side that crosses the bezel.
    const fitsAbove = aboveEnd - minTop >= noteH;
    const fitsBelow = bottom - belowStart >= noteH;
    const above = !mobile.matches && fitsAbove !== fitsBelow ? fitsAbove : preferAbove;
    const y = above
      ? Math.min(aboveEnd-noteH,Math.max(minTop,visibleBottom-noteH))
      : Math.max(belowStart,Math.min(bottom-noteH,visibleTop));
    const x = mobile.matches || topic === 'phone' ? box.x+(box.w-noteW)/2 : box.x;
    note.style.left = clamp(x,inset,bounds.width-inset-noteW)+'px';
    note.style.top = y+'px';
  }

  function arrangePhone() {
    screen.removeAttribute('data-enlarge');
    note.style.removeProperty('width');
    const bounds = screen.getBoundingClientRect();
    const {width,height} = bounds;
    // The guide follows the actual DOM row, including changes to type and viewport size.
    const anchor = topic === 'codes' ? codeTarget : mobileDisplay.querySelector('[data-phone-target="'+topic+'"]');
    const box = anchor ? boundsInScreen(anchor) : {x:width*.10, y:height*.64, w:width*.80, h:55};
    const aperture = focusArea(box,width,height);
    const hitH = Math.max(box.h,44);
    position(anchor ? target : phone,box.x,box.y-(hitH-box.h)/2,box.w,hitH);
    const statusBottom = mobileArt.querySelector('.ip-status').getBoundingClientRect().bottom-bounds.top;
    placeNote(aperture,bounds,Math.max(8,statusBottom+2));
  }

  function arrange() {
    const parent = mobile.matches ? mobileDisplay : device;
    if (screen.parentElement !== parent) {
      const focused = screen.contains(document.activeElement) ? document.activeElement : null;
      parent.append(screen);
      focused?.focus({preventScroll:true});
    }

    if (mobile.matches) { arrangePhone(); return; }
    const bounds = screen.getBoundingClientRect();
    const { width, height } = bounds;
    const inset = 6;
    note.style.removeProperty('width');
    const box = targetBox(width, height, inset);
    screen.toggleAttribute('data-enlarge', width < 600 && topic === 'deposit');
    position(topic === 'phone' ? phone : target, box.x, box.y, box.w, box.h);
    // Keep the artwork sharp at its own size, independently of its larger tap target.
    const aperture = focusArea(box.aperture || box,width,height);
    if (topic === 'security') {
      // Place the note next to Settings, aligned to the first column beside the sidebar.
      const overview = boundsInScreen(mobileArt.querySelector('.wallet-overview'));
      note.style.left = overview.x+'px';
      note.style.top = clamp(aperture.y+(aperture.h-note.offsetHeight)/2,8,height-note.offsetHeight-8)+'px';
      return;
    }
    placeNote(aperture,bounds,8);
  }

  function presentStep(first) {
    arrange();
    if (!reduced.matches) {
      note.animate([{opacity:0,transform:'translateY(3px)'},{opacity:1,transform:'none'}],
        {duration:170,delay:first ? 165 : 80,fill:'backwards',easing:'ease-out'});
    }
    note.focus({preventScroll:true});
  }

  function endGuide(restoreFocus) {
    cancelAnimationFrame(irisFrame);
    wallet.close(false);
    codeTarget = null;
    focusShape = null;
    device.removeAttribute('data-spotlight');
    mobileArt.inert = false;
    setMenu(false);
    topic = null;
    delete device.dataset.topic;
    screen.hidden = true;
    choices.forEach(item => item.setAttribute('aria-pressed','false'));
    if (restoreFocus) trigger.focus({preventScroll:true});
  }

  function choose(button) {
    setMenu(false);
    if (topic === button.dataset.topic) { endGuide(true); return; }
    wallet.close(false);
    const first = !topic;
    topic = button.dataset.topic;
    mobileArt.inert = true;
    backStep.disabled = button === choices[0];
    nextStep.disabled = button === choices[choices.length-1];
    device.dataset.topic = topic;
    codeTarget = topic === 'codes' ? wallet.revealAuth() : null;
    const content = document.getElementById(button.getAttribute('aria-controls'));
    for (const article of note.querySelectorAll(':scope > div')) article.hidden = article !== content;
    for (const item of choices) item.setAttribute('aria-pressed', String(item === button));
    for (const fragment of target.children) fragment.hidden = fragment.dataset.fragment !== topic;
    phone.hidden = topic !== 'phone';
    target.hidden = !phone.hidden;
    note.setAttribute('aria-labelledby', content.querySelector('h3').id);
    screen.hidden = note.hidden = false;
    note.getAnimations().forEach(animation => animation.cancel());
    presentStep(first);
  }

  for (const item of choices) {
    document.getElementById(item.getAttribute('aria-controls')).querySelector('h3').id = 'guide-title-'+item.dataset.topic;
    item.setAttribute('aria-pressed','false');
    item.addEventListener('click', () => choose(item));
  }
  function moveStep(offset) {
    const index = choices.findIndex(item => item.dataset.topic === topic);
    const button = choices[index + offset];
    if (button) choose(button);
  }
  backStep.addEventListener('click', () => moveStep(-1));
  nextStep.addEventListener('click', () => moveStep(1));
  close.addEventListener('click', () => endGuide(true));
  trigger.addEventListener('click', () => setMenu(menu.hidden));
  picker.addEventListener('keydown', event => {
    if (!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    event.preventDefault();
    setMenu(true);
    const index = choices.indexOf(document.activeElement);
    let next = index + (event.key === 'ArrowDown' ? 1 : -1);
    if (index < 0) next = event.key === 'ArrowUp' ? choices.length-1 : 0;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = choices.length-1;
    choices[(next+choices.length)%choices.length].focus({preventScroll:true});
  });
  picker.addEventListener('focusout', event => {
    if (!picker.contains(event.relatedTarget)) setMenu(false);
  });
  document.addEventListener('pointerdown', event => {
    if (!picker.contains(event.target)) setMenu(false);
  });
  // A swipe, mouse wheel or scrollbar drag must leave the current guide in place.
  document.addEventListener('click', event => {
    if (!topic || event.target === document.documentElement || picker.contains(event.target)) return;
    if (!device.contains(event.target)) endGuide(false);
  });
  section.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!menu.hidden) { setMenu(false); trigger.focus({preventScroll:true}); }
    else if (topic) close.click();
  });
  mobile.addEventListener('change', () => {
    if (topic) arrange();
  });
  window.addEventListener('resize', () => {
    if (topic) arrange();
  });
  picker.hidden = false;
})();
