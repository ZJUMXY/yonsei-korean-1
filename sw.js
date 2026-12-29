const version='yonsei-1-9a7e4e8d93f9',base=self.registration.scope;
const voicePrefixes=['ko/hy1/','ko/duo1/','dialogue-audio/'].map(path=>new URL(path,base).href);
const replaced=new Set([6372,6376,6377,6379,6381,6384,6386,6397,6399,6400,6402,6404,6406,6422,6424,6425,6433,6434,6436,6444,6446,6449,6451,6452,6453,6455,6456,6458,6460,6461,6464,6467,6469,6472,6474,6475,6477,6479,6481,6483,6485,6487,6489,6492,6494,6496,6498,6500,6502,6505,6507,6509,6512,6514,6515,6517,6519,6521,6523,6526,6528,6530,6532,6534,6536,6538,6540,6542,6545,6547,6549,6551,6553,6555,6557,6559,6561,6562,6563,6565,6567,6571,6573,6574,6577,6579,6581,6584,6586,6588,6590,6591,6593,6594,6596,6598,6599,6601,6602,6603,6606,6607,6608,6612,6621,6625,6627,6630,6631,6651,6665,6666,6668,6674,6681,6683,6690,6694,6697,6698,6700,6701,6703,6704,6707,6709,6710,6713,7063,7064,7068,7760,7763,8141,8142,8245,8314,8320,8358,8377,8462,8668,8669,8672,8679,8680,8712,8728,8738,8900,8901,11942,11943,11944,11947,11948,11952,11954,11956,11957,11958,11959,11960,11961,11962,11963,11964,11965,11966,11967,11968,11969,11970,11971,11972,11973,11974,11975,11976,11977,11978,11979,11980,11981,11982,11983,11985,11986,11990,11992,11993,11994,11995,11996,11997,11998,11999]);
function retired(url){
 if(url.startsWith(retiredPrefix))return true;
 if(!url.startsWith(voicePrefixes[0]))return false;
 const m=/[/]([0-9]{5})[.]mp3$/.exec(new URL(url).pathname);
 return !!m&&replaced.has(Number(m[1]))
}
const retiredPrefix=new URL('ko/v1/',base).href;
const voiceCache='ykr-audio-v1',pending=new Map();
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(['./','./manifest.webmanifest','./icon.png'])).then(()=>self.skipWaiting())));
// Remove superseded recordings only. Keep current lessons and shared clips offline.
async function retireOldAudio(){
 if(!(await caches.has(voiceCache)))return;
 const c=await caches.open(voiceCache);
 const stale=(await c.keys()).filter(req=>retired(req.url));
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
 if(retired(e.request.url)){e.respondWith(new Response(null,{status:410,headers:{'Cache-Control':'no-store'}}));return}
 if(voicePrefixes.some(prefix=>e.request.url.startsWith(prefix))){e.respondWith(clip(e).catch(()=>new Response(null,{status:503})));return}
 const url=new URL(e.request.url);
 const home=new URL(base);
 // Keep the course and the dialogue practice separate offline.
 const key=e.request.mode!=='navigate'?e.request.url:
  (url.pathname===home.pathname||url.pathname===home.pathname+'index.html')?base:
  new URL(url.pathname,base).href;
 e.respondWith((async()=>{
  const c=await caches.open(version);
  try{const res=await fetch(e.request);if(res.ok&&res.status===200)await c.put(key,res.clone()).catch(()=>{});return res}
  catch(error){return (await c.match(key))||Response.error()}
 })());
});
