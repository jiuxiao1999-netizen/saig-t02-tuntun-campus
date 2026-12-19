const cacheName='tuntun-static-v2'
const core=['/app/account.js','/app/main.js','/app/chat.js','/app/style.css','/app/credit.js','/app/profile.js',
  '/app/campus.js','/app/poster.js','/shared/base.css','/shared/api.js','/shared/ui.js',
  '/assets/avatar-my-tuntun.svg','/assets/mascot-tuntun-hero.svg','/assets/design-tokens.css','/assets/icons.js']
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(cacheName)
  await cache.addAll(core)
  await self.skipWaiting()
})()))
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const name of await caches.keys())if(name.startsWith('tuntun-static-')&&name!==cacheName)await caches.delete(name)
  await self.clients.claim()
})()))
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url)
  // Strict static allowlist. Never intercept navigation, account data, writes or event streams.
  if(request.method!=='GET'||url.origin!==self.location.origin||url.search||
    !/^\/(app|shared|assets)\/[\w-]+\.(svg|css|js)$/.test(url.pathname)||url.pathname==='/app/sw.js')return
  event.respondWith((async()=>{
    let response
    try{response=await fetch(request)}
    catch(error){
      const cached=await caches.match(request,{cacheName})
      if(cached)return cached
      throw error
    }
    if(response.ok&&!response.redirected&&/^(image\/svg\+xml|text\/(css|javascript))\b/.test(response.headers.get('Content-Type'))){
      const copy=response.clone()
      event.waitUntil(caches.open(cacheName).then(cache=>cache.put(request,copy)).catch(()=>{}))
    }
    return response
  })())
})
