/* RAM pour iPhone : garde la page de départ, RAM crypté et pdf.js pour marcher sans réseau.
   Avec du réseau : toujours la dernière version (réponse en moins de 4 s, sinon la copie gardée). */
const C='ram-web-1';
const PRE=['./','index.html','ram.bin','demo.bin','version.txt','lib/pdf.min.mjs','lib/pdf.worker.min.mjs'];   /* 503 : la pré-démo */
const BASE=new URL('./',self.location).pathname;
self.addEventListener('install',e=>{ self.skipWaiting(); e.waitUntil(caches.open(C).then(c=>Promise.all(PRE.map(u=>c.add(new Request(u,{cache:'no-cache'})).catch(()=>{}))))); });
self.addEventListener('activate',e=>{ e.waitUntil((async()=>{ for(const k of await caches.keys()) if(k!==C) await caches.delete(k); await self.clients.claim(); })()); });
self.addEventListener('fetch',e=>{ const r=e.request; if(r.method!=='GET') return; const u=new URL(r.url);
  if(u.origin!==self.location.origin||!u.pathname.startsWith(BASE)) return;
  const key=u.origin+(u.pathname===BASE?BASE+'index.html':u.pathname);
  e.respondWith((async()=>{ const c=await caches.open(C);
    const net=fetch(u.origin+u.pathname+u.search,{cache:'no-cache',credentials:'same-origin'}).then(n=>{ if(n&&n.ok) c.put(key,n.clone()).catch(()=>{}); return n; });
    try{ const n=await Promise.race([net,new Promise((_,no)=>setTimeout(()=>no(0),4000))]); if(n&&n.ok) return n; throw 0; }
    catch(err){ const hit=await c.match(key); if(hit) return hit; return net; } })()); });
