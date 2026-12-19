import assert from 'node:assert/strict'
import {mkdtempSync,mkdirSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {webkit} from '../../order-26-event-planner/node_modules/playwright-core/index.mjs'
import {start} from '../backend/server.js'
import {chat,click,result} from './bench.mjs'

const dir=mkdtempSync(join(tmpdir(),'tt8-webkit-'))
const out=process.argv[2]||mkdtempSync(join(tmpdir(),'tt8-screens-'))
mkdirSync(out,{recursive:true})
const app=await start({testOwner:true,port:8749,dir,env:{DEMO_FALLBACK:'1'},silent:true})
let browser
try{
 browser=await webkit.launch()
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2,locale:'zh-CN',
   ...(process.argv.includes('--video')?{recordVideo:{dir:out,size:{width:390,height:844}}}:{})})
 const page=await context.newPage()
 page.setDefaultTimeout(6000)
 page.on('pageerror',e=>console.error(e.message))
 await page.goto('http://127.0.0.1:8749/app')
 const shot=async name=>{
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()))})
   await page.screenshot({path:join(out,name+'.png'),animations:'disabled',scale:'css'})
 }
 const text='今天中午12:00找人帮我带个饭 从食堂送到图书馆门口'
 const first=await chat(page,text)
 await page.locator('.draft-preview').waitFor()
 assert.equal(await page.locator('form.task').count(),0)
 assert.equal(first.task_card.item,'带饭')
 await shot('draft')
 const reply=await chat(page,'收到了')
 assert.notEqual(reply.reply,first.reply)
 await chat(page,'二食堂的黄焖鸡米饭吧，微辣，给7积分')
 await page.locator('form.task').waitFor()
 const field=name=>page.locator('form.task [name='+name+']')
 for(const [key,value] of Object.entries({item:'黄焖鸡米饭',from_place:'二食堂',to_place:'图书馆门口',deadline:'12:00',notes:'微辣',fee:'7'}))assert.equal(await field(key).inputValue(),value)
 await shot('card')
 const bounds=await page.evaluate(()=>{
   const rect=s=>document.querySelector(s).getBoundingClientRect()
   const gap=(a,b)=>rect('[name='+b+']').left-rect('[name='+a+']').right
   return {pickupGap:gap('from_place','to_place'),timeGap:gap('deadline','fee'),
     bottomGap:rect('#composer').top-rect('form.task button').bottom,
     notesGap:rect('form.task button').top-rect('[name=notes]').bottom,
     titleGap:rect('form.task h3').top-rect('.chat-head').bottom,overflow:document.querySelector('.conversations').scrollWidth-document.querySelector('.conversations').clientWidth}
 })
 console.log('WebKit',browser.version(),out,bounds)
 assert.ok(bounds.pickupGap>=12&&bounds.timeGap>=12&&bounds.bottomGap>=12&&bounds.notesGap>=10&&bounds.titleGap>=0&&!bounds.overflow)
 await click(page,'newChat')
 await chat(page,text)
 await click(page,'openDraft')
 assert.equal(await field('fee').inputValue(),'')
 await click(page,'newChat')
 await chat(page,text)
 await result(page,'/chat',()=>click(page,'quickReply'))
 assert.equal(await field('fee').inputValue(),'6')
 assert.equal(await field('item').inputValue(),'热干面')
 console.log('PASS 390×844 草稿、三轮补全、手动填卡、快捷补全和原生控件间距')
 await context.close()
}finally{
 await browser?.close()
 await app.close()
 execFileSync('/usr/bin/trash',[dir])
}
