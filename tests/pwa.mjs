import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {bench,base,click,see} from './bench.mjs'

// Independent system decoder reads rendered pixels, not the anchor href.
const decoder=`
import CoreImage
import Foundation
let detector=CIDetector(ofType:CIDetectorTypeQRCode,context:nil,options:[CIDetectorAccuracy:CIDetectorAccuracyHigh])!
while let line=readLine(){
  let image=CIImage(data:Data(base64Encoded:line)!)!
  print((detector.features(in:image).first as? CIQRCodeFeature)?.messageString ?? "unreadable")
}`
await bench(async({page,pass})=>{
  const p=await page('/app',true)
  await p.locator('#draft').waitFor()
  const manifest=await p.evaluate(async()=>{
    const r=await fetch(document.querySelector('link[rel="manifest"]').href)
    return {type:r.headers.get('content-type'),body:await r.json()}
  })
  assert.match(manifest.type,/application\/manifest\+json/)
  const {icons,...meta}=manifest.body
  assert.deepEqual(meta,{name:'豚豚 TUNTUN',short_name:'豚豚',lang:'zh-CN',start_url:'/app',scope:'/',display:'standalone',
    orientation:'portrait',background_color:'#EEF6FF',theme_color:'#DCEBFF'})
  assert.deepEqual(icons.map(i=>i.sizes),['192x192','512x512','any'])
  for(const [name,expected] of Object.entries({'apple-mobile-web-app-capable':'yes',
    'apple-mobile-web-app-status-bar-style':'default','apple-mobile-web-app-title':'豚豚','mobile-web-app-capable':'yes'}))
    assert.equal(await p.locator('meta[name="'+name+'"]').getAttribute('content'),expected)
  assert.match(await p.locator('meta[name="viewport"]').getAttribute('content'),/maximum-scale=1, viewport-fit=cover/)
  assert.equal(await p.locator('link[rel="apple-touch-icon"][sizes="180x180"]').getAttribute('href'),'/assets/pwa-icon-180.png')
  for(const n of [180,192,512]){
    const dimensions=await p.evaluate(async n=>{
      const image=new Image()
      image.src='/assets/pwa-icon-'+n+'.png'
      await image.decode()
      const c=document.createElement('canvas');c.width=c.height=n
      const ctx=c.getContext('2d');ctx.drawImage(image,0,0)
      const pixels=ctx.getImageData(0,0,n,n).data
      return [image.naturalWidth,image.naturalHeight,pixels.every((b,i)=>i%4!==3||b===255)]
    },n)
    assert.deepEqual(dimensions,[n,n,true])
  }
  pass('主屏清单、iOS 元数据、三种原图尺寸与全幅不透明像素')
  const css=await (await p.request.get(base+'/app/style.css')).text()
  assert.ok(css.includes('max(12px, env(safe-area-inset-top))')&&css.includes('max(8px, env(safe-area-inset-bottom))')&&css.includes('100dvh'))
  await p.locator('#draft').focus()
  for(const [width,height] of [[320,568],[390,412],[390,844],[430,932]]){
    await p.setViewportSize({width,height})
    await p.waitForFunction(()=>document.getElementById('root').offsetHeight===Math.round(visualViewport.height))
    const layout=await p.evaluate(()=>{
      const el=s=>document.querySelector(s)
      return [parseFloat(getComputedStyle(el('#root')).paddingTop),parseFloat(getComputedStyle(el('nav')).paddingBottom),
        el('#draft').getBoundingClientRect().bottom<=visualViewport.height,el('.chat-head').scrollWidth<=innerWidth,el('nav').children.length]
    })
    assert.deepEqual(layout,[12,8,true,true,4])
  }
  pass('四种竖屏高度与窄屏输入布局、安全区和四入口')
  await p.waitForFunction(()=>navigator.serviceWorker.controller?.scriptURL.endsWith('/app/sw.js'))
  const keys=await p.evaluate(async()=>{
    await fetch('/app/style.css')
    await fetch('/api/health')
    const cachesForApp=await Promise.all((await caches.keys()).map(k=>caches.open(k)))
    return (await Promise.all(cachesForApp.map(c=>c.keys()))).flat().map(r=>new URL(r.url).pathname)
  })
  assert.ok(keys.includes('/app/main.js')&&keys.every(x=>/^\/(app|assets|shared)\/.+\.(js|css|svg)$/.test(x)))
  await p.context().setOffline(true)
  try{
    const offline=await p.evaluate(async()=>Promise.all(['/app/style.css','/api/health','/api/events'].map(async u=>{
      try{return (await fetch(u,{cache:'no-store',signal:AbortSignal.timeout(1500)})).ok}catch{return false}
    })))
    assert.deepEqual(offline,[true,false,false])
  }finally{await p.context().setOffline(false)}
  pass('Service Worker 控制 /app，断网时仅命中静态资源，健康与 SSE 无缓存')
  const demoApp=await page('/app?ns=demo',true)
  await demoApp.locator('#draft').waitFor()
  const installed=await demoApp.evaluate(async()=>{
    const manifest=await (await fetch(document.querySelector('link[rel=manifest]').href)).json()
    const session=await (await fetch('/api/session?namespace=demo&ui=app')).json()
    return [manifest.start_url,session.data.namespace]
  })
  assert.deepEqual(installed,['/app?ns=demo','demo'])
  pass('演示二维码打开、安装后重启均指向隔离演示空间')
  const d=await page('/demo')
  await d.locator('#qr-codes svg').first().waitFor()
  await click(d,'probe')
  await see(d,'已开启强制离线')
  const encoded=[],expected=[]
  const input=d.locator('#server-address')
  for(const origin of [base,'https://tuntun.example.org','http://192.168.10.5:8745','https://'+'a'.repeat(50)+'.example.org','https://'+'a'.repeat(56)+'.'+'b'.repeat(56)+'.example.org']){
    if(origin!==base)await input.fill(origin)
    for(const [n,path] of ['/app','/app?ns=demo'].entries()){
      const tile=d.locator('#qr-codes a').nth(n)
      assert.equal(await tile.getAttribute('href'),origin+path)
      expected.push(origin+path)
      encoded.push((await tile.locator('svg').screenshot()).toString('base64'))
    }
  }
  assert.deepEqual(execFileSync('/usr/bin/swift',['-e',decoder],{input:encoded.join('\n')+'\n',encoding:'utf8'}).trim().split('\n'),expected)
  await input.fill('javascript:alert(1)')
  assert.equal(await d.locator('#qr-codes svg').count(),0)
  await input.fill('192.168.10.5:8745')
  assert.equal(await d.locator('#qr-codes a').first().getAttribute('href'),'http://192.168.10.5:8745/app')
  await input.fill('tuntun.example.org')
  assert.equal(await d.locator('#qr-codes a').first().getAttribute('href'),'https://tuntun.example.org/app')
  pass('演示台重测，系统解码 10 个实际二维码像素，域名即时更新与无效地址拦截')
})
