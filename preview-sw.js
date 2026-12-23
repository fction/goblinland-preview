'use strict';
const root = new URL(self.registration.scope);
const clientsById = new Map();
const utf8 = new TextEncoder();
const mime = {js:'text/javascript',css:'text/css',html:'text/html',json:'application/json',
  svg:'image/svg+xml',png:'image/png',webp:'image/webp',jpg:'image/jpeg',woff2:'font/woff2',
  ttf:'font/ttf',glb:'model/gltf-binary',gz:'application/octet-stream'};
const inScope = u => u.origin === root.origin && u.pathname.startsWith(root.pathname);
self.addEventListener('install', e => e.waitUntil(self.skipWaiting()));
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

async function resource(session, name) {
  if (!Object.hasOwn(session.catalog,name)) throw Error('Missing file');
  const [id, zipped] = session.catalog[name];
  if (!/^[a-f0-9]{64}$/.test(id)) throw Error('Invalid file id');
  const result = await fetch(new URL('protected/'+id+'.bin',root),{credentials:'omit'});
  if (!result.ok) throw Error('Fetch failed');
  const box = new Uint8Array(await result.arrayBuffer());
  const data = await crypto.subtle.decrypt({name:'AES-GCM',iv:box.subarray(0,12),
    additionalData:utf8.encode(name)},session.key,box.subarray(12));
  return zipped ? new Response(data).body.pipeThrough(new DecompressionStream('gzip')) : data;
}

self.addEventListener('message', event => {
  const source = event.source;
  if (!source?.id || !inScope(new URL(source.url))) return;
  if (event.data?.type === 'preview-claim') {
    event.waitUntil(self.clients.claim());
    return;
  }
  if (event.data?.type !== 'preview-open') return;
  event.waitUntil((async () => {
    try {
      const {key,catalog,page} = event.data;
      if (!page.endsWith('.html')) throw Error('Expected a page');
      const session = {key,catalog};
      const html = await new Response(await resource(session,page)).text();
      const open = await self.clients.matchAll({type:'window'});
      const ids = new Set(open.map(item=>item.id));
      for (const id of clientsById.keys()) if (!ids.has(id)) clientsById.delete(id);
      clientsById.set(source.id,session);
      event.ports[0].postMessage({html});
    } catch {
      event.ports[0].postMessage({error:true});
    }
  })());
});

// A browser may stop an idle worker. Ask only the requesting tab for its key.
async function resume(id) {
  const tab = await self.clients.get(id);
  if (!tab || !inScope(new URL(tab.url))) throw Error('Missing tab');
  return new Promise((resolve,reject)=>{
    const channel = new MessageChannel();
    const timer = setTimeout(()=>{ channel.port1.close(); reject(Error('Session expired')); },4000);
    channel.port1.onmessage = ({data})=>{
      clearTimeout(timer);
      channel.port1.close();
      resolve(data);
    };
    tab.postMessage('preview-resume',[channel.port2]);
  });
}

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.mode === 'navigate' || !event.clientId) return;
  const url = new URL(request.url);
  if (!inScope(url)) return;
  const name = decodeURIComponent(url.pathname.slice(root.pathname.length));
  if (name.startsWith('protected/') || ['collection-mark.svg','fonts/brand/Telegraf-800.woff2',
      'fonts/brand/Poppins-400.woff2','unlock.js','preview-sw.js','robots.txt','VERSION.json'].includes(name)) return;
  const id = event.clientId;
  event.respondWith((async () => {
    try {
      if (!clientsById.has(id)) clientsById.set(id,resume(id));
      const session = await clientsById.get(id);
      if (!Object.hasOwn(session.catalog,name)) return new Response(null,{status:404});
      return new Response(await resource(session,name), {headers:{
        'Content-Type':mime[name.split('.').pop()] || 'application/octet-stream',
        'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'
      }});
    } catch {
      clientsById.delete(id);
      return new Response(null,{status:503});
    }
  })());
});
