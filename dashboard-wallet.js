const walletAssets = 'assets/dashboard-wallet/';
const artwork = 'assets/section/iphone/';
const cardData = {
  graphite:{ edition:'Graphite', kind:'Physical', network:'Mastercard', digits:'3710', balance:'24,580.00', currency:'MXN', code:'583194', expiry:'08/29' },
  silver:{ edition:'Silver', kind:'Virtual', network:'Visa', digits:'9016', balance:'1,264.80', currency:'USD', code:'076283', expiry:'04/30' },
  acid:{ edition:'Acid Green', kind:'Virtual', network:'Visa', digits:'6428', balance:'638.40', currency:'USD', code:'461702', expiry:'11/29' },
};
const icon = name => `<svg aria-hidden="true"><use href="${walletAssets}symbols.svg#${name}"/></svg>`;
const chevron = `<svg aria-hidden="true"><use href="${artwork}glyphs.svg#chevron"/></svg>`;

// All amounts and codes here belong to the local product demonstration.
export function createDashboardWallet(content) {
  const layer = content.querySelector('.wallet-layer');
  const sheet = layer.querySelector('.wallet-sheet');
  const body = sheet.querySelector('.wallet-sheet-body');
  const closeButton = sheet.querySelector('.wallet-close');
  const launches = [...content.querySelectorAll('[data-wallet-card]')];
  const activity = [...content.querySelectorAll('.ip-activity li')].map(row => ({
    merchant:row.querySelector('.ip-tx-name').firstChild.textContent,
    digits:row.querySelector('.ip-tx-name small span').textContent.match(/\d{4}/)[0],
    amount:row.querySelector('.ip-amount b').textContent,
    mxn:row.querySelector('.ip-amount small').textContent,
    declined:!!row.querySelector('.ip-amount.declined'),
  }));
  const frozen = new Set(['silver']);
  let selected = null;
  let opener = null;
  let flipped = false;
  let swipeStart = null;
  let lastSwipe = -Infinity;

  function open(from, tour = false) {
    if (layer.hidden) opener = from;
    layer.hidden = false;
    layer.toggleAttribute('data-tour', tour);
    for (const sibling of content.children) {
      if (sibling !== layer && !sibling.matches('.ip-status,.ip-home')) sibling.inert = true;
    }
    sheet.scrollTop = 0;
    if (!tour) closeButton.focus({preventScroll:true});
  }

  function close(restore = true) {
    if (layer.hidden) return;
    layer.hidden = true;
    for (const sibling of content.children) sibling.inert = false;
    if (restore) opener?.focus({preventScroll:true});
    selected = opener = swipeStart = null;
    flipped = false;
  }

  function flip(value) {
    flipped = value;
    const full = body.querySelector('.wallet-full');
    full.setAttribute('aria-pressed', String(value));
    full.querySelector('.wallet-card-id').hidden = value;
    full.querySelector('.wallet-flip-data').hidden = !value;
    full.querySelector('img.wallet-full-art').style.opacity = value ? '.18' : '1';
    const prompt = value ? 'Tap to see card front' : 'Swipe or tap to see details';
    full.setAttribute('aria-label', prompt);
    body.querySelector('.wallet-flip-hint span').textContent = prompt;
  }

  function freezeButton() {
    return frozen.has(selected) ? 'Unfreeze' : 'Freeze';
  }

  function totalSpent(currentRows, card) {
    return currentRows.reduce((sum, row) => {
      const billed = card.currency === 'MXN' ? row.mxn : row.amount;
      const value = parseFloat(billed.replace('−','-').replaceAll(',',''));
      return sum + (value < 0 && !row.declined ? -value : 0);
    }, 0);
  }

  function showCard(id, from, tour = false) {
    selected = id;
    const card = cardData[id];
    const currentRows = activity.filter(row => row.digits === card.digits);
    const spend = totalSpent(currentRows, card);
    body.innerHTML = `<h3 id="wallet-sheet-title" class="wallet-sheet-title">$${card.balance} <small>${card.currency}</small></h3>
      <p class="wallet-sheet-sub">${card.edition} · ${card.kind} card</p>
      <div class="wallet-card-layout"><div class="wallet-card-visual">
      <button type="button" class="wallet-full" data-wallet-action="flip" data-edition="${id}">
       <img class="wallet-full-art" src="${artwork}card-${id}.svg" alt="">
       <span class="wallet-card-id"><span><small>${card.kind} card</small><span class="wallet-full-last"><img class="wallet-status-mark" src="${walletAssets}icons/${frozen.has(id) ? 'snowflake' : 'apple-pay-original'}.svg" alt="">${card.digits}</span></span><img src="${artwork}${card.network.toLowerCase()}-mark.svg" alt="${card.network}"></span>
       <span class="wallet-flip-data" hidden><small>${card.network} · ${card.kind}</small><strong>•••• •••• •••• ${card.digits}</strong>
       <small>Expires ${card.expiry}</small><span class="wallet-auth">Auth code <b>${card.code}</b></span></span>
      </button>
      <button type="button" data-wallet-action="flip" class="wallet-flip-hint">${icon('tap')}<span></span></button>
      </div><div class="wallet-card-tools">
      <div class="wallet-tiles">
       <button type="button" data-wallet-action="freeze">${icon('snowflake')}<span>${freezeButton()}</span></button>
       <button type="button" data-wallet-action="reissue">${icon('reissue')}Reissue</button>
       <button type="button" data-wallet-action="discard">${icon('discard')}Discard</button>
      </div>
      <button type="button" class="wallet-surface wallet-spend" data-wallet-action="activity"><span><strong>Transactions</strong><small>${spend.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})} ${card.currency} spent in November</small></span><i class="spend-mark" aria-hidden="true"></i></button>
      <div class="wallet-surface"><h4>Settings</h4>
       <button type="button" class="wallet-setting" data-wallet-action="pin">Show PIN ${chevron}</button>
       <button type="button" class="wallet-setting" data-wallet-action="change-pin">Change PIN ${chevron}</button>
      </div></div></div>`;
    flip(false);
    open(from, tour);
  }

  function list(rows) {
    return '<div class="wallet-sheet-mini wallet-transactions">' + rows.map(row =>
      `<div><span>${row.merchant}<small>•• ${row.digits}</small></span><b class="${row.declined ? 'declined' : row.amount.startsWith('+') ? 'deposit' : ''}">${row.amount}<small>${row.mxn}</small></b></div>`).join('') + '</div>';
  }

  function showPage(title, description, extra = '') {
    body.innerHTML = `<h3 class="wallet-sheet-title" id="wallet-sheet-title">${title}</h3>
      <p class="wallet-sheet-sub">${description}</p>${extra}`;
    if (selected) body.insertAdjacentHTML('beforeend','<button type="button" class="wallet-back" data-wallet-action="return">Back to card</button>');
    sheet.scrollTop = 0;
    closeButton.focus({preventScroll:true});
  }

  function limitRows(id) {
    const rows = cardData[id].kind === 'Physical'
      ? [['Per purchase', '$2,500'], ['Daily purchases', '$5,000'], ['Daily ATM withdrawals', '$500']]
      : [['Tap · per purchase and per day', '$20,000'], ['Online · per purchase and per day', '$200,000']];
    const card = cardData[id];
    const spend = totalSpent(activity.filter(row => row.digits === card.digits), card);
    return '<div><span>Spent in November</span><b>' + spend.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) + ' ' + card.currency + '</b></div>' + rows.map(([label, amount]) => '<div><span>' + label + '</span><b>' + amount + ' USD</b></div>').join('');
  }

  function showLimits() {
    const cards = Object.entries(cardData);
    const options = cards.map(([id, c]) => '<option value="' + id + '">' + c.edition + ' · ' + c.network + ' •• ' + c.digits + '</option>').join('');
    showPage('Limits', 'Purchase and withdrawal limits by card.',
      '<label class="wallet-limit-card">Card<select data-wallet-limit-card>' + options +
      '</select></label><div class="wallet-sheet-mini" data-wallet-limits>' + limitRows(cards[0][0]) + '</div>');
  }

  function showCodes() {
    const rows = Object.entries(cardData).filter(([, card]) => card.code).map(([id, card]) =>
      '<div><span>' + card.network + ' •• ' + card.digits + '<small>' + card.code +
      '</small></span><button type="button" class="wallet-back wallet-copy" data-copy-card="' + id +
      '" aria-label="Copy code for card ending in ' + card.digits + '">Copy</button></div>');
    showPage('Codes', 'Example payment confirmation codes.',
      rows.length ? '<div class="wallet-sheet-mini">' + rows.join('') +
      '</div><p role="status" data-copy-status></p>' : '<p>No active codes</p>');
  }

  body.addEventListener('change', event => {
    if (event.target.matches('[data-wallet-limit-card]')) {
      body.querySelector('[data-wallet-limits]').innerHTML = limitRows(event.target.value);
    }
  });

  function showAccount(view, from) {
    selected = null;
    if (view === 'limits') showLimits();
    else if (view === 'codes') showCodes();
    else if (view === 'report') {
      const lines = Object.values(cardData).map(c => `<div><span>${c.network} •• ${c.digits}</span><b>$${c.balance} ${c.currency}</b></div>`);
      showPage('Balance report', 'Balances by card and billing currency.', '<div class="wallet-sheet-mini">' + lines.join('') + '</div>');
    } else if (view === 'order') {
      showPage('Order a card', 'Physical Mastercard and virtual Visa.', '<a class="wallet-back" href="https://app.goblincards.com/order">Get your cards ↗</a>');
    } else if (view === 'top-up') {
      showPage('Top-up', 'Your most recent deposit.', list(activity.filter(row => row.amount.startsWith('+'))));
    } else if (view === 'notifications') {
      showPage('Notifications', 'Declined payments', list(activity.filter(row => row.declined)));
    } else if (view === 'security') {
      showPage('Security', 'Protect your account with a passkey, a YubiKey or two-factor authentication.');
    } else showPage('Transactions', 'Recent activity across your cards.', list(activity));
    open(from);
  }

  content.addEventListener('click', async event => {
    const button = event.target.closest('button');
    if (!button || content.inert) return;
    if (button.dataset.walletCard) return showCard(button.dataset.walletCard, button);
    if (button.dataset.walletView) return showAccount(button.dataset.walletView, button);
    if (button.dataset.copyCard) {
      const card = cardData[button.dataset.copyCard];
      const status = body.querySelector('[data-copy-status]');
      try {
        await navigator.clipboard.writeText(card.code);
        status.textContent = 'Copied code for •• ' + card.digits;
      } catch {
        status.textContent = 'Copy unavailable. Select the code to copy it manually.';
      }
      return;
    }
    if (button === closeButton) return close();
    const action = button.dataset.walletAction;
    if (!action || !selected) return;
    const card = cardData[selected];
    if (action === 'flip') {
      if (performance.now() - lastSwipe > 350) flip(!flipped);
    } else if (action === 'freeze') {
      if (frozen.has(selected)) frozen.delete(selected); else frozen.add(selected);
      const isFrozen = frozen.has(selected);
      const launch = launches.find(item => item.dataset.walletCard === selected);
      launch.querySelector('img').src = walletAssets + selected + (isFrozen ? '-frozen' : '') + '.svg';
      launch.setAttribute('aria-label', `${card.kind} ${card.network} ending in ${card.digits}${isFrozen ? ', frozen' : ''}`);
      body.querySelector('.wallet-status-mark').src = walletAssets + 'icons/' + (isFrozen ? 'snowflake' : 'apple-pay-original') + '.svg';
      button.querySelector('span').textContent = freezeButton();
    } else if (action === 'return') showCard(selected, opener);
    else if (action === 'activity') showPage('Transactions', `${card.network} •• ${card.digits}`, list(activity.filter(row => row.digits === card.digits)));
    else {
      const actions = {
        reissue:['Reissue card', 'Order a replacement for this card in your account.'],
        discard:['Discard card', 'Close this card from your account settings.'],
        pin:['Show PIN', 'Example PIN · 2580'],
        'change-pin':['Change PIN', 'Set a new four-digit PIN in your account.'],
      };
      showPage(...actions[action]);
    }
  });

  layer.addEventListener('click', event => {
    if (event.target === layer && !content.inert) close();
  });
  sheet.addEventListener('pointerdown', event => {
    if (!event.isPrimary || !event.target.closest('.wallet-full')) return;
    swipeStart = {id:event.pointerId, x:event.clientX, y:event.clientY};
  });
  sheet.addEventListener('pointercancel', () => { swipeStart = null; });
  sheet.addEventListener('pointerup', event => {
    if (!swipeStart || event.pointerId !== swipeStart.id) return;
    const dx = Math.abs(event.clientX - swipeStart.x), dy = Math.abs(event.clientY - swipeStart.y);
    swipeStart = null;
    if (dx > 24 && dx > dy * 1.5) { flip(!flipped); lastSwipe = performance.now(); }
  });
  sheet.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.stopPropagation(); close(); }
  });

  return {
    close,
    revealAuth() {
      const trigger = launches.find(item => item.dataset.walletCard === 'silver');
      showCard('silver', trigger, true);
      flip(true);
      return body.querySelector('.wallet-auth');
    },
  };
}
