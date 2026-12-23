'use strict';
(() => {
  const shell = document.documentElement.dataset;
  const root = new URL(shell.root,location.href);
  const release = shell.release;
  const workerURL = new URL('preview-sw.js',root).href;
  const slot = 'preview:' + root.pathname + release;
  const entry = document.querySelector('#entry');
  const password = document.querySelector('#password');
  const toggle = document.querySelector('#toggle');
  const button = document.querySelector('#submit');
  const label = button.querySelector('span');
  const status = document.querySelector('#status');
  const utf8 = new TextEncoder();
  const fromHex = text => Uint8Array.from(text.match(/../g), pair => parseInt(pair,16));
  let busy = false;
  let encryptedIndex;

  toggle.addEventListener('click', () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed',String(show));
    toggle.setAttribute('aria-label',show ? 'Hide password' : 'Show password');
    password.focus();
  });
  password.addEventListener('input', () => {
    password.removeAttribute('aria-invalid');
    status.textContent = '';
  });
  const error = new Error('Password mismatch');
  async function derive(value) {
    const material = await crypto.subtle.importKey('raw',utf8.encode(value),'PBKDF2',false,['deriveBits']);
    const bits = await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,
      salt:fromHex(release)},material,256);
    return btoa(String.fromCharCode(...new Uint8Array(bits)));
  }
  async function openIndex(key) {
    if (!encryptedIndex) {
      const res = await fetch(new URL('protected/' + release + '.bin',root), {credentials:'omit'});
      if (!res.ok) throw Error('Storage unavailable');
      encryptedIndex = new Uint8Array(await res.arrayBuffer());
    }
    const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:encryptedIndex.subarray(0,12),
      additionalData:utf8.encode('catalog')}, key, encryptedIndex.subarray(12)).catch(() => { throw error; });
    return JSON.parse(new TextDecoder().decode(plain));
  }
  async function connect() {
    const workers = navigator.serviceWorker;
    const registered = await workers.register(workerURL,{scope:root.href,updateViaCache:'none'});
    if (registered.scope !== root.href) throw Error('Unexpected scope');
    if (workers.controller?.scriptURL !== workerURL) {
      await new Promise((resolve,reject) => {
        const timer = setTimeout(() => { clean(); reject(Error('Activation timeout')); }, 15000);
        const clean = () => { clearTimeout(timer); workers.removeEventListener('controllerchange',ready); };
        const ready = () => {
          if (workers.controller?.scriptURL === workerURL) { clean(); resolve(); }
        };
        workers.addEventListener('controllerchange',ready);
        registered.active?.postMessage({type:'preview-claim'});
        ready();
      });
    }
    return workers.controller;
  }
  async function open(saved) {
    if (busy) return;
    busy = button.disabled = true;
    label.textContent = 'Opening…';
    status.textContent = '';
    password.removeAttribute('aria-invalid');
    try {
      const raw = saved || await derive(password.value);
      const key = await crypto.subtle.importKey('raw',Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),
        'AES-GCM',false,['decrypt']);
      const catalog = await openIndex(key);
      const worker = await connect();
      const page = decodeURIComponent(location.pathname.slice(root.pathname.length)).replace(/(^|\/)$/, '$1index.html');
      if (!page.endsWith('.html') || !Object.hasOwn(catalog,page)) throw Error('Unknown page');
      const session = {type:'preview-open',catalog,key};
      const html = await new Promise((resolve,reject) => {
        const channel = new MessageChannel();
        const timer = setTimeout(() => { channel.port1.close(); reject(Error('Page unavailable')); },30000);
        channel.port1.onmessage = ({data}) => {
          clearTimeout(timer);
          channel.port1.close();
          data.html ? resolve(data.html) : reject(Error('Unable to open'));
        };
        worker.postMessage({...session,page},[channel.port2]);
      });
      // Session only, per tab. Never persist the password itself.
      password.value = '';
      try { sessionStorage.setItem(slot,raw); } catch {}
      // A fresh document keeps the original URL and normal relative imports.
      // Only authenticated HTML from this site's build is used here.
      document.open();
      navigator.serviceWorker.addEventListener('message', e => {
        if (e.source?.scriptURL === workerURL && e.data === 'preview-resume') e.ports[0]?.postMessage(session);
      });
      document.write(html);
      document.close();
    } catch (reason) {
      try { sessionStorage.removeItem(slot); } catch {}
      delete document.documentElement.dataset.resuming;
      busy = button.disabled = false;
      label.textContent = 'Continue';
      if (reason === error) {
        if (!saved) {
          status.textContent = 'Incorrect password. Please try again.';
          password.setAttribute('aria-invalid','true');
          password.select();
          password.focus();
        }
      } else {
        status.textContent = 'Could not open the preview. Check your connection and allow site data, then try again.';
      }
    }
  }
  entry.addEventListener('submit', event => {
    event.preventDefault();
    if (!button.disabled && password.value) open();
  });
  if (!window.isSecureContext || !window.crypto?.subtle || !navigator.serviceWorker || !window.DecompressionStream) {
    delete document.documentElement.dataset.resuming;
    status.textContent = 'Open this link over HTTPS in a current browser with site data enabled.';
    return;
  }
  button.disabled = false;
  let saved;
  try { saved = sessionStorage.getItem(slot); } catch {}
  if (saved) open(saved);
  else delete document.documentElement.dataset.resuming;
})();
