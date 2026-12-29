const version='yonsei-1-ce5e73491461',base=self.registration.scope;
const voicePrefix=new URL('ko/hy1/',base).href;
const retiredPrefix=new URL('ko/v1/',base).href;
const voiceCache='ykr-audio-v1',pending=new Map();
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','./manifest.webmanifest','./icon.png'])).then(()=>self.skipWaiting())));
// Both voice sets shared a cache. Preserve Hyunsu recordings for offline use.
async function retireOldAudio(){
 if(!(await caches.has(voiceCache)))return;
 const c=await caches.open(voiceCache);
 const stale=(await c.keys()).filter(req=>req.url.startsWith(retiredPrefix));
 for(let i=0;i<stale.length;i+=32){
  await Promise.all(stale.slice(i,i+32).map(req=>c.delete(req,{ignoreVary:true})))
 }
}
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await Promise.all((await caches.keys()).filter(k=>k.startsWith('yonsei-1-')&&k!==version).map(k=>caches.delete(k)));
 await retireOldAudio().catch(()=>{});
 await self.clients.claim()
})()));
async function loadVoice(url){
 const c=await caches.open(voiceCache).catch(()=>null);
 const saved=c&&await c.match(url).catch(()=>null);if(saved&&saved.status===200)return saved.arrayBuffer();
 const resp=await fetch(url);
 if(resp.status!==200)throw Error('audio unavailable');
 const data=await resp.arrayBuffer(),b=new Uint8Array(data);
 if(data.byteLength<=240||!(b[0]===0xff||b[0]===0x49))throw Error('invalid audio');
 if(c)await c.put(url,new Response(data,{headers:{'Content-Type':'audio/mpeg'}})).catch(()=>{});
 return data
}
async function clip(e){
 const url=e.request.url;
 if(!pending.has(url))pending.set(url,loadVoice(url).finally(()=>pending.delete(url)));
 const data=await pending.get(url),n=data.byteLength;
 const headers={'Content-Type':'audio/mpeg','Accept-Ranges':'bytes','Cache-Control':'public, max-age=604800'};
 const range=e.request.headers.get('range'),match=range&&/^bytes=(\d*)-(\d*)$/i.exec(range.trim());
 if(!match)return new Response(data,{status:200,headers:{...headers,'Content-Length':String(n)}});
 const start=match[1]?Number(match[1]):Math.max(0,n-Number(match[2]));
 const end=!match[1]||!match[2]?n-1:Math.min(n-1,Number(match[2]));
 if(start>=n||end<start)return new Response(null,{status:416,headers:{...headers,'Content-Range':'bytes */'+n}});
 return new Response(data.slice(start,end+1),{status:206,headers:{...headers,'Content-Length':String(end-start+1),'Content-Range':'bytes '+start+'-'+end+'/'+n}})
}
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET'||!e.request.url.startsWith(base))return;
 if(e.request.url.startsWith(retiredPrefix)){e.respondWith(new Response(null,{status:410,headers:{'Cache-Control':'no-store'}}));return}
 if(e.request.url.startsWith(voicePrefix)){e.respondWith(clip(e).catch(()=>new Response(null,{status:503})));return}
 const url=new URL(e.request.url);
 const home=new URL(base);
 // Keep the course and the standalone voice comparison separate offline.
 const key=e.request.mode!=='navigate'?e.request.url:
  (url.pathname===home.pathname||url.pathname===home.pathname+'index.html')?base:
  new URL(url.pathname,base).href;
 e.respondWith((async()=>{
  const c=await caches.open(version);
  try{const res=await fetch(e.request);if(res.ok&&res.status===200)await c.put(key,res.clone()).catch(()=>{});return res}
  catch(error){return (await c.match(key))||Response.error()}
 })());
});
