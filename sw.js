const version='yonsei-1-e6f18ea99adf', base=self.registration.scope;
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','./manifest.webmanifest','./icon.png'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('yonsei-1-')&&k!==version).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(base))return;
 const key=e.request.mode==='navigate'?base:e.request.url;
 e.respondWith((async()=>{
  const c=await caches.open(version);
  try{const res=await fetch(e.request);if(res.ok)await c.put(key,res.clone());return res}
  catch(error){return (await c.match(key))||Response.error()}
 })());
});
