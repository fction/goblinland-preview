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
  // Only encrypted, build-addressed objects are requested from the host.
  async function download(id) {
    const url = new URL('protected/' + id + '.bin',root);
    for (let attempt = 0; ; attempt++) {
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(),15000);
      try {
        const res = await fetch(url,{credentials:'omit',signal:timeout.signal,cache:attempt ? 'reload' : 'default'});
        if (!res.ok) throw Error('Storage unavailable');
        const bytes = new Uint8Array(await res.arrayBuffer());
        if (bytes.length < 28) throw Error('Incomplete download');
        return bytes;
      } catch (err) {
        if (attempt) throw err;
      } finally {
        clearTimeout(timer);
      }
    }
  }
  function decrypt(key, name, bytes) {
    return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(0,12),
      additionalData:utf8.encode(name)},key,bytes.subarray(12));
  }
  async function openIndex(key) {
    encryptedIndex ||= await download(release);
    const plain = await decrypt(key,'catalog',encryptedIndex).catch(() => { throw error; });
    return JSON.parse(new TextDecoder().decode(plain));
  }

  function deadline(promise,ms) {
    let timer;
    const timeout = new Promise((_,reject) => {
      timer = setTimeout(() => reject(Error('Worker unavailable')),ms);
    });
    return Promise.race([promise,timeout]).finally(() => clearTimeout(timer));
  }
  async function workerPage(session,page) {
    const workers = navigator.serviceWorker;
    if (!workers) throw Error('Workers disabled');
    const registered = await deadline(workers.register(workerURL,{scope:root.href,updateViaCache:'none'}),5000);
    if (registered.scope !== root.href) throw Error('Unexpected scope');
    if (workers.controller?.scriptURL !== workerURL) {
      let ready;
      try {
        await deadline(new Promise(resolve => {
          ready = () => { if (workers.controller?.scriptURL === workerURL) resolve(); };
          workers.addEventListener('controllerchange',ready);
          registered.active?.postMessage({type:'preview-claim'});
          ready();
        }),4000);
      } finally {
        workers.removeEventListener('controllerchange',ready);
      }
    }
    const channel = new MessageChannel();
    try {
      const reply = new Promise((resolve,reject) => {
        channel.port1.onmessage = ({data}) => data?.html ? resolve(data.html) : reject(Error('No page'));
        channel.port1.onmessageerror = () => reject(Error('Worker message failed'));
        workers.controller.postMessage({...session,page},[channel.port2]);
      });
      return await deadline(reply,6500);
    } finally {
      channel.port1.close();
    }
  }

  // A worker can be unavailable even on HTTPS, or the browser can refuse
  // to clone a CryptoKey into it. In that case keep decryption in this tab.
  async function localPage({catalog,key},page) {
    const mime = {js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',
      svg:'image/svg+xml',png:'image/png',webp:'image/webp',jpg:'image/jpeg',woff2:'font/woff2',
      ttf:'font/ttf',glb:'model/gltf-binary',gz:'application/octet-stream'};
    const pageURL = new URL(page,root);
    const files = new Map();
    const objects = new Map();
    const urls = [];
    const queue = [];
    // Some controls compose image paths from a directory and a selected
    // variant. Use a local placeholder until the observer knows the full path.
    const placeholder = URL.createObjectURL(new Blob(['<svg xmlns="http://www.w3.org/2000/svg"/>'],
      {type:'image/svg+xml'}));
    urls.push(placeholder);
    const pending = placeholder + '#';
    let loading = 0;
    const type = name => mime[name.split('.').pop()] || 'application/octet-stream';
    function lookup(ref,base) {
      if (ref?.startsWith(pending)) ref = ref.slice(pending.length);
      if (!ref || ref.startsWith('#') || /^(blob|data):/i.test(ref)) return;
      const url = new URL(ref,base);
      if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname)) return;
      const name = decodeURIComponent(url.pathname.slice(root.pathname.length));
      if (Object.hasOwn(catalog,name)) return {name,hash:url.hash || (ref.endsWith('#') ? '#' : '')};
    }
    async function read(name) {
      const [id,zipped] = catalog[name];
      if (!/^[a-f0-9]{64}$/.test(id)) throw Error('Invalid resource');
      if (loading >= 8) await new Promise(resolve => queue.push(resolve));
      loading++;
      try {
        const data = await decrypt(key,name,await download(id));
        const body = zipped ? new Response(data).body.pipeThrough(new DecompressionStream('gzip')) : data;
        return new Response(body,{headers:{'Content-Type':type(name)}}).blob();
      } finally {
        loading--;
        queue.shift()?.();
      }
    }
    function file(name) {
      if (!files.has(name)) files.set(name,read(name));
      return files.get(name);
    }
    async function replace(text,pattern,substitute) {
      const values = await Promise.all([...text.matchAll(pattern)].map(substitute));
      let i = 0;
      return text.replace(pattern,() => values[i++]);
    }
    // Blob URLs have no directory. Bind relative module imports and CSS
    // resources to their original locations before passing them to the browser.
    function script(text,base) {
      const code = text.replace(/\bimport\.meta\.url\b/g,() => JSON.stringify(base.href))
        .replace(/(['"])(assets\/[\w/-]+[/-])\1/g,(_,q,path) => q + pending + path + q);
      return replace(code,
        /(['"])((?:\.{1,2}\/|assets\/)[^\s'"]+\.(?:js|svg|png|webp|jpg|json)(?:[?#][^'"\s]*)?)\1/g,
        async ([,quote,ref]) => quote + await resolve(ref,lookup(ref,base) ? base : pageURL) + quote);
    }
    function style(text,base) {
      return replace(text,/url\(\s*(['"]?)([^'")]+)\1\s*\)/g,async ([full,,ref]) => {
        if (/^(#|data:|blob:)/i.test(ref)) return full;
        const url = lookup(ref,base) ? await resolve(ref,base) : new URL(ref,base).href;
        return 'url("' + url + '")';
      });
    }
    async function object(name) {
      let blob = await file(name);
      if (name.endsWith('.css') || name.endsWith('.js')) {
        const transform = name.endsWith('.css') ? style : script;
        blob = new Blob([await transform(await blob.text(),new URL(name,root))],{type:type(name)});
      }
      const url = URL.createObjectURL(blob);
      urls.push(url);
      return url;
    }
    async function resolve(ref,base=pageURL) {
      const found = lookup(ref,base);
      if (!found || found.name.endsWith('.html')) return ref;
      const {name,hash} = found;
      if (!objects.has(name)) objects.set(name,object(name));
      return await objects.get(name) + hash;
    }

    const selector = 'script[src],img[src],source[src],video[poster],link[href],use[href],image[href],feImage[href],source[srcset],img[srcset]';
    async function bind(el) {
      for (const attr of ['src','href','poster','srcset']) {
        const ref = el.getAttribute(attr);
        if (!ref) continue;
        const value = attr === 'srcset' ? await replace(ref,/(^|,\s*)([^,\s]+)/g,
          async ([,sep,url]) => sep + await resolve(url)) : await resolve(ref);
        if (ref !== value && el.getAttribute(attr) === ref) el.setAttribute(attr,value);
      }
    }
    try {
      const html = await (await file(page)).text();
      const doc = new DOMParser().parseFromString(html,'text/html');
      await Promise.all([
        ...[...doc.querySelectorAll(selector)].map(bind),
        ...[...doc.querySelectorAll('script[type="module"]:not([src])')].map(async el => {
          el.textContent = await script(el.textContent,pageURL);
        }),
        ...[...doc.querySelectorAll('style')].map(async el => {
          el.textContent = await style(el.textContent,pageURL);
        })
      ]);
      return {
        html:'<!doctype html>\n' + doc.documentElement.outerHTML,
        start() {
          // Handle assets created by interactive controls after the first paint.
          const refresh = el => bind(el).catch(() => {});
          const observer = new MutationObserver(records => {
            for (const change of records) {
              if (change.type === 'attributes' && change.target.matches(selector)) refresh(change.target);
              for (const node of change.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.matches(selector)) refresh(node);
                node.querySelectorAll(selector).forEach(refresh);
              }
            }
          });
          observer.observe(document,{childList:true,subtree:true,attributes:true,
            attributeFilter:['src','href','srcset','poster']});
          const network = window.fetch.bind(window);
          window.fetch = async (input,options) => {
            const request = input instanceof Request ? input : null;
            const found = lookup(request?.url || String(input),pageURL);
            if (!found || (options?.method || request?.method || 'GET') !== 'GET') return network(input,options);
            return new Response(await file(found.name),{headers:{'Content-Type':type(found.name)}});
          };
        }
      };
    } catch (err) {
      for (const url of urls) URL.revokeObjectURL(url);
      throw err;
    }
  }

  async function open(saved) {
    if (busy) return;
    busy = button.disabled = true;
    label.textContent = 'Opening…';
    status.textContent = '';
    password.removeAttribute('aria-invalid');
    let stage = 'key';
    try {
      const raw = saved || await derive(password.value);
      const key = await crypto.subtle.importKey('raw',Uint8Array.from(atob(raw),c=>c.charCodeAt(0)),
        'AES-GCM',false,['decrypt']);
      stage = 'catalog';
      const catalog = await openIndex(key);
      stage = 'page';
      const page = decodeURIComponent(location.pathname.slice(root.pathname.length)).replace(/(^|\/)$/, '$1index.html');
      if (!page.endsWith('.html') || !Object.hasOwn(catalog,page)) throw Error('Unknown page');
      const session = {type:'preview-open',catalog,key};
      // A fresh link can select tab-only loading before worker startup.
      // The password check and authenticated catalog above are identical.
      let html, start;
      let direct = new URLSearchParams(location.search).get('safari') === '1';
      try { direct ||= sessionStorage.getItem(slot + ':direct') === '1'; } catch {}
      if (!direct) {
        try { html = await workerPage(session,page); } catch { direct = true; }
      }
      if (direct) {
        label.textContent = 'Loading…';
        ({html,start} = await localPage(session,page));
      }
      // Session only, per tab. Never persist the password itself.
      password.value = '';
      try {
        sessionStorage.setItem(slot,raw);
        if (direct) sessionStorage.setItem(slot + ':direct','1');
      } catch {}
      document.open();
      if (start) start();
      else navigator.serviceWorker.addEventListener('message', e => {
        if (e.source?.scriptURL === workerURL && e.data === 'preview-resume') e.ports[0]?.postMessage(session);
      });
      document.write(html);
      document.close();
    } catch (reason) {
      try { sessionStorage.removeItem(slot); sessionStorage.removeItem(slot + ':direct'); } catch {}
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
        status.textContent = {
          key:'This browser could not verify the password. Try a current version of Safari.',
          catalog:'The encrypted preview could not be downloaded. Check your connection and retry.',
          page:'A preview file could not be loaded. Please retry.'
        }[stage];
      }
    }
  }
  entry.addEventListener('submit', event => {
    event.preventDefault();
    if (!button.disabled && password.value) open();
  });
  if (!window.isSecureContext || !window.crypto?.subtle || !window.DecompressionStream) {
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
