// Offline build only. Render our original vector directly at each target size.
import {readFileSync,writeFileSync} from 'node:fs'
import {chromium} from '../../order-26-event-planner/node_modules/playwright-core/index.mjs'
const assets=new URL('../frontend/assets/',import.meta.url)
const svg=readFileSync(new URL('avatar-my-tuntun.svg',assets),'utf8')
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
  const page=await browser.newPage()
  for(const size of [180,192,512]){
    const png=await page.evaluate(async({size,svg})=>{
      const canvas=document.createElement('canvas')
      canvas.width=canvas.height=size
      const ctx=canvas.getContext('2d',{alpha:false})
      ctx.scale(size/512,size/512)
      const ground=ctx.createLinearGradient(0,0,100,512)
      ground.addColorStop(0,'#f2fbff')
      ground.addColorStop(1,'#a5cdff')
      ctx.fillStyle=ground
      ctx.fillRect(0,0,512,512)
      ctx.fillStyle='#ffffff38'
      ctx.beginPath()
      ctx.roundRect(5,5,502,502,112)
      ctx.fill()
      const icon=new Image()
      icon.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.replace('width="96" height="96"','width="1024" height="1024"'))
      await icon.decode()
      ctx.drawImage(icon,6,6,500,500)
      return canvas.toDataURL().split(',')[1]
    },{size,svg})
    writeFileSync(new URL('pwa-icon-'+size+'.png',assets),Buffer.from(png,'base64'))
  }
}finally{await browser.close()}
