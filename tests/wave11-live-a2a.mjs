import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {start} from '../backend/server.js'
import {validate} from '../backend/core/protocol.js'

import {chromium} from '../../order-26-event-planner/node_modules/playwright-core/index.mjs'
import {chat,result} from './bench.mjs'
import {mkdirSync} from 'node:fs'
mkdirSync('/tmp/tuntun-w12-run',{recursive:true})
const dir=mkdtempSync('/tmp/tuntun-w12-run/live-')
const url='http://127.0.0.1:8746',json=JSON.stringify
const modelNotes={
 helper:'6 积分我接受，刚好顺路去二食堂，热干面我来带啦！',
 requester:'谢谢你愿意帮忙，咱们 22:00 前再核对一下交接安排吧。',
 dialogue:'你的消息我看到啦，咱们按刚商量好的安排碰头吧。'
}
const stages={'确认见面安排':'我确认好见面安排啦，等你也点一下就出发！','取到物品，开始配送':'热干面拿好啦，正往竹园走呢。','已送达交接点':'到竹园啦，快来趁热拿面吧！'}
let fallback=false,repeat=false
const contexts=[]
const stub=createServer(async(req,res)=>{
 let raw=''
 for await(const part of req)raw+=part
 const input=JSON.parse(raw).messages.at(-1).content
 const data=input==='ping'?{}:JSON.parse(input)
 if(data.role==='dialogue')contexts.push(data)
 const content=modelNotes[data.role]?{suggestion:data.role==='helper'?'accept_if_rules_allow':'request_owner_confirm',note:stages[data.event]||modelNotes[data.role]}:{intent:'chitchat_or_clarify',reply:'我来帮你核对一下。'}
 if(data.event?.startsWith('收到担保系统'))content.note='收到积分啦，谢谢你这么快就确认！'
 if(repeat&&data.event==='确认见面安排')content.note=modelNotes.helper
 if(data.stars)content.note='谢谢你的评价，今天合作超愉快！'
 if(fallback&&data.role==='dialogue')content.note='已放款，请查收。'
 res.end(json({choices:[{finish_reason:'stop',message:{content:json(content)}}]}))
})
async function client(page,ns='main'){
 const cookie=(await fetch(url+'/'+page+'?namespace='+ns)).headers.getSetCookie().map(s=>s.split(';')[0]).join('; ')
 return async(path,b,method=b?'POST':'GET')=>{
   const r=await fetch(url+'/api/'+path+'?namespace='+ns,{method,headers:{cookie,'content-type':'application/json'},body:b&&json({...b,request_id:'req-'+randomUUID()})})
   const result=await r.json()
   assert.equal(r.status,200,path+' '+result.error?.code)
   return result.data
 }
}
async function until(fn,label){
 for(let i=0;i<120;i++){if(fn())return;await delay(60)}
 assert.fail(label)
}
async function mobileReview(orderId){
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
   page.setDefaultTimeout(6500)
   await page.goto(url+'/app')
   assert.equal((await chat(page,orderId+' 确认收货')).action_card?.kind,'release_escrow')
   const confirm=kind=>result(page,'/chat/confirm',()=>page.locator('form[data-kind="'+kind+'"] button.primary').tap())
   await confirm('release_escrow')
   const f=page.locator('form[data-kind=rate_order]')
   await f.locator('select').selectOption('2')
   assert.equal(await f.locator('.lit').count(),2)
   for(const n of [4,5]){
     await f.locator('[data-stars="'+n+'"]').tap()
     assert.equal(await f.locator('select').inputValue(),String(n))
     assert.match(await f.locator('.rating-hint').innerText(),new RegExp(n+' 星'))
   }
   assert.equal(await f.locator('.review-tags label').count(),4)
   for(const tag of ['守时靠谱','物品完好'])await f.getByText(tag).tap()
   await f.locator('[name=comment]').fill('面还是热的')
   assert.ok(await f.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
   await confirm('rate_order')
   console.log('PASS Chrome',browser.version(),'390×844 放款、点星、标签和评语提交')
 }finally{await browser.close()}
}
let app,db
try{
 await new Promise((ok,fail)=>stub.once('error',fail).listen(8748,'127.0.0.1',ok))
 app=await start({port:8746,dir,testOwner:true,silent:true,testHooks:{},env:{LLM_PROVIDER:'deepseek',DEEPSEEK_API_BASE:'http://127.0.0.1:8748',DEEPSEEK_API_KEY:randomUUID(),TUNTUN_VIRTUAL_KEEPALIVE:'1'}})
 db=new DatabaseSync(dir+'/tuntun.db',{readOnly:true})
 const u=await client('app')
 const card={item:'热干面',from_place:'二食堂',to_place:'竹园',deadline:'12:30',fee_cents:600}
 for(const mode of ['auto','ownerFirst','确认收货','已经收到了啊 我靠','送达了啊','详情']){
   const session_key=randomUUID(),t=await u('tasks',{card,session_key})
   const o=await u('tasks/'+t.task_id+'/submit',{session_key,task_version:t.task_version,confirmed:true,decision_mode:['auto','ownerFirst'].includes(mode)?'rehearsal':'manual'})
   const path='orders/'+o.order_id
   const status=()=>db.prepare('SELECT status FROM orders WHERE order_id=?').get(o.order_id).status
   const messages=()=>db.prepare('SELECT envelope_json FROM a2a_messages WHERE order_id=? ORDER BY id').all(o.order_id).map(x=>validate(JSON.parse(x.envelope_json)))
   const has=note=>messages().some(m=>m.summary===note&&m.extensions['x-decision-source']==='agent_model')
   const say=(text,extra)=>u('chat',{text,session_key,task_id:t.task_id,...extra})
   if(mode==='ownerFirst'){
     await until(()=>status()==='ACCEPTED','先签接单')
     fallback=true
     await u(path+'/meetup-confirm',{confirmed:true})
     await until(()=>status()==='MEETUP_CONFIRMED','主人先签后自动回签')
     fallback=false
     const signatures=messages().filter(m=>m.action==='tasks/confirm_meetup')
     assert.equal(signatures.length,2)
     assert.match(signatures[1].summary,/热干面/)
     assert.doesNotMatch(signatures[1].summary,/已放款/)
     await u(path+'/release',{confirmed:true,in_person:true})
   }else if(mode==='auto'){
     await until(()=>status()==='ACCEPTED','自动接单')
     assert.ok(has(modelNotes.helper))
     await until(()=>has(modelNotes.requester),'自动接单后发单侧回应')
     const detail=await u(path)
     for(let i=0;i<2;i++)await u('auth/tokens',{order_id:o.order_id,kind:'share_location',grantee_agent_id:detail.helper_agent_id,confirmed:true,fields:['coarse_area']})
     assert.equal(messages().filter(m=>m.summary==='已确认交接区域。').length,1)
     const count=messages().length
     assert.ok((await say('电话是13800001234',{agent_room:true})).blocked)
     assert.equal(messages().length,count)
     assert.match((await say('请问还要多久呀？',{agent_room:true})).reply,/转达/)
     await until(()=>has(modelNotes.dialogue),'双向对话')
     const out=messages().find(m=>m.summary.includes('还要多久')),back=messages().find(m=>m.summary===modelNotes.dialogue)
     assert.equal(out.sender.agent_id,back.receiver.agent_id)
     assert.equal(back.sender.agent_id,out.receiver.agent_id)
     for(const m of [out,back]){
       assert.equal(m.action,'tasks/status')
       assert.deepEqual(m.payload,{task_state:'matched'})
     }
     assert.ok(contexts.some(d=>d.message===out.summary&&!d.history&&!d.style_hints))
     await until(()=>has(stages['确认见面安排']),'自动回签')
     assert.equal(status(),'ACCEPTED')
     await u(path+'/meetup-confirm',{confirmed:true})
     assert.equal(status(),'MEETUP_CONFIRMED')
     await until(()=>status()==='IN_DELIVERY','配送')
     await until(()=>status()==='DELIVERED','送达')
     for(const note of Object.values(stages))assert.ok(has(note))
     const screens=messages().filter(m=>m.action==='tasks/screen')
     assert.equal(screens.length,3)
     assert.equal(new Set(screens.map(m=>m.summary)).size,3)
     const accepted=messages().find(m=>m.action==='tasks/accept')
     const helper=accepted.sender.agent_id
     const signed=messages().find(m=>m.action==='tasks/confirm_meetup'&&m.sender.agent_id===helper)
     assert.notEqual(accepted.summary,signed.summary)
     assert.doesNotMatch(accepted.summary,/确认|核对|对一下/)
     assert.deepEqual(contexts.find(d=>d.event==='确认见面安排').recent_lines,[accepted.summary,modelNotes.dialogue])
     for(const m of screens.filter(m=>m.sender.agent_id!==helper)){
       const answer=messages().find(x=>x.sender.agent_id===m.sender.agent_id&&['tasks/reject','tasks/counter','tasks/status'].includes(x.action))
       assert.match(answer?.summary,/课|路程|积分|赶不上|不抢单|有人接单/)
     }
     await mobileReview(o.order_id)
     const completed=()=>messages().filter(m=>m.action==='tasks/status'&&m.payload.task_state==='completed')
     await until(()=>messages().filter(m=>m.action==='tasks/review').length===2,'双方评价')
     assert.deepEqual(completed().map(m=>m.sender.agent_id),[accepted.receiver.agent_id,helper,helper])
     assert.match(completed()[0].summary,/6 积分/)
     assert.match(completed()[1].summary,/收到/)
     assert.match(completed()[2].summary,/谢谢/)
     const [mine,backReview]=messages().filter(m=>m.action==='tasks/review')
     assert.equal(mine.summary,'提交了 5 星评价（守时靠谱、物品完好）：面还是热的')
     const admin=await client('admin')
     assert.ok(!json(await admin(path)).includes('面还是热的'))
     assert.equal(backReview.sender.agent_id,helper)
     assert.equal(backReview.payload.stars,5)
     assert.deepEqual(backReview.payload.tags,['沟通顺畅','确认及时'])
     assert.equal(db.prepare('SELECT COUNT(*) n FROM reviews WHERE order_id=?').get(o.order_id).n,2)
     assert.deepEqual(contexts.find(d=>d.stars),{role:'dialogue',event:'感谢发单同学的评价',...mine.payload})
   }else{
     if(mode==='确认收货'){
       // Manual invitations must not broadcast the stub's premature promise.
       await until(()=>messages().filter(m=>m.action==='tasks/status'&&m.sender.role==='peer_agent').length===3,'三位候选待确认')
       assert.equal(status(),'NEGOTIATING')
       assert.ok(!has(modelNotes.helper)&&!has(modelNotes.requester))
       assert.ok(!messages().some(m=>m.action==='tasks/accept'))
     }
     const p=o.branches.find(x=>x.status==='negotiating')
     if(mode==='确认收货'){
       const branch=p.owner_id.replace(/^stu_/,'')
       await say('问问对方大概几点到呀？',{branch})
       const sent=messages().find(m=>m.summary.includes('大概几点'))
       assert.equal(sent.receiver.owner_id,p.owner_id)
       await until(()=>has(modelNotes.dialogue),'指定协商分支回话')
     }
     const admin=await client('admin')
     await admin('admin/simulate-peer',{owner_id:p.owner_id})
     await admin(path+'/accept',{accepted_cents:600})
     assert.equal(status(),'ACCEPTED')
     if(mode==='详情'){
       for(const text of ['确认收到','确定收货','当面收到了','已当面收货',o.order_id+' 麻烦确认收货']){
         assert.equal((await say(text)).action_card?.kind,'release_escrow',text)
       }
       for(const text of ['餐拿到手啦','帮我把积分转给接单同学','我已经取到了饭']){
         const r=await say(text)
         assert.ok(!r.action_card&&!r.task_card)
         assert.match(r.reply,/确认收货/)
       }
       for(const text of ['没收到','确认收货，先别付','送达了吗？'])assert.notEqual((await say(text)).action_card?.kind,'release_escrow',text)
       await u(path+'/release',{confirmed:true,in_person:true,order_version:(await u(path)).version})
     }else{
       const first=await say('收到了')
       assert.ok(!first.action_card)
       assert.match(first.reply,/确认收货/)
       assert.deepEqual(first.quick_replies,['确认收货'])
       const {action_card:a}=await say(mode,{quick_reply:mode==='确认收货'})
       assert.equal(a?.kind,'release_escrow')
       assert.equal(status(),'ACCEPTED')
       await u('chat/confirm',{session_key,proposal_id:a.proposal_id,kind:a.kind,order_id:a.order_id,confirmed:true})
     }
   }
   assert.equal(status(),'RELEASED')
   const r=await u('escrow/reconcile')
   assert.ok(r.ok&&r.diff_cents===0&&Object.keys(r.checks).length===4&&Object.values(r.checks).every(Boolean))
   console.log('PASS',mode,messages().length,'envelopes, diff=0')
 }
 // Independent namespace with all three candidates eligible and an exact model repeat.
 const demo=await client('app','demo'),admin=await client('admin','demo')
 for(const p of (await admin('admin/peers')).peers){
   if(p.is_virtual&&p.agent_id!=='tt_me')await admin('admin/peers/'+p.agent_id,{peer_policy:'auto_accept_if_rule',min_points_cents:400},'PATCH')
 }
 repeat=true
 const session_key=randomUUID(),task=await demo('tasks',{card,session_key})
 const order=await demo('tasks/'+task.task_id+'/submit',{session_key,task_version:task.task_version,confirmed:true,decision_mode:'rehearsal'})
 const demoDb=new DatabaseSync(dir+'/demo.db',{readOnly:true})
 const all=store=>store.prepare('SELECT envelope_json FROM a2a_messages ORDER BY id').all().map(x=>validate(JSON.parse(x.envelope_json)))
 let rows
 try{
   const feed=()=>all(demoDb).filter(m=>m.order_id===order.order_id)
   await until(()=>feed().some(m=>m.action==='tasks/confirm_meetup'),'复读回退')
   const m=feed(),winner=m.find(x=>x.action==='tasks/accept'),sign=m.find(x=>x.action==='tasks/confirm_meetup')
   assert.equal(winner.summary,modelNotes.helper)
   assert.match(sign.summary,/已确认.*12:30.*竹园.*确认见面.*取热干面/)
   const exits=m.filter(x=>x.action==='tasks/status'&&x.sender.role==='peer_agent'&&x.sender.agent_id!==winner.sender.agent_id)
   assert.equal(new Set(exits.map(x=>x.sender.agent_id)).size,2)
   assert.equal(new Set(exits.map(x=>x.summary)).size,2)
   for(const x of exits)assert.deepEqual(x.payload,{task_state:'matched'})
   assert.ok((await demo('escrow/reconcile')).ok)
   console.log('PASS 重复接单文案回退、两条不同退场消息')
   rows=[...all(db),...all(demoDb)]
 }finally{demoDb.close()}
 execFileSync('uv',['run','--offline','--no-project','--with','jsonschema','python','-c',`
import json,sys
from jsonschema import Draft202012Validator
v=Draft202012Validator(json.load(open('docs/schema/a2a-message.schema.json')))
for msg in json.load(sys.stdin): v.validate(msg)
`],{input:json(rows)})
 console.log('PASS protocol.validate + Draft 2020-12',rows.length)
}finally{
 db?.close()
 await app?.close()
 stub.close()
 execFileSync('/usr/bin/trash',[dir])
}
