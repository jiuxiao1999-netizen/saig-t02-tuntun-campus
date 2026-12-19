// Isolated Wave 10 acceptance. All identities and model replies are synthetic.
import assert from 'node:assert/strict'
import {start} from '../backend/server.js'
import {createServer} from 'node:http'
import {Store} from '../backend/db/store.js'
import {seed} from '../backend/db/seeds.js'
import {peers,editPeer} from '../backend/core/roster.js'
import {rank} from '../backend/core/matching.js'
import {check as egress} from '../backend/core/egress.js'
import {mkdtempSync,existsSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'
import {probes} from '../backend/core/privacy.js'
const base='http://127.0.0.1:8746'
const dir=mkdtempSync('tests/run-')
const id=()=>'req-'+randomUUID(),json=JSON.stringify
const route='http://127.0.0.1:8748',marker=randomUUID()
const env={LLM_PROVIDER:'deepseek',DEEPSEEK_API_BASE:route,DEEPSEEK_API_KEY:marker,TUNTUN_LLM_TIMEOUT_MS:'650'}
const wire=[],hooks=[],guards=[]
const choices=(content,finish_reason='stop')=>({choices:[{finish_reason,message:{content}}]})
const response=(reply,intent='chitchat_or_clarify',slots)=>choices(json({reply,intent,slots}))
let app,db,folder,behavior,seq=0,passed=0,leaks=0
const normal=data=>response(({warm:'好呀，',lively:'来啦！',efficient:'重点是，'})[data.personality]+'我们聊聊第'+(++seq)+'个话题。')
const stub=createServer(async(req,res)=>{
 let raw=''
 for await(const buf of req)raw+=buf
 const {messages}=JSON.parse(raw)
 if(raw.includes(marker)||guards.some(v=>raw.includes(v)))leaks++
 if(messages.at(-1).content==='ping')return res.end(json(response('pong')))
 const data=JSON.parse(messages.findLast(m=>m.role==='user').content)
 wire.push({messages,data})
 const value=await behavior?.(data,messages)??normal(data)
 if(value==='timeout')return
 if(value==='disconnect')return res.destroy()
 if(value.status)res.writeHead(value.status)
 res.end(json(value))
})
const onEgress=(raw,meta)=>{
 if(raw.includes(marker)||guards.some(v=>raw.includes(v)))leaks++
 if(meta.purpose!=='probe')hooks.push({...meta,raw})
}
const one=(sql,...args)=>db.prepare(sql).get(...args)
const count=table=>one('SELECT count(*) n FROM '+table).n
const until=async(test,ms=5000)=>{
 const deadline=Date.now()+ms
 while(Date.now()<deadline){const v=await test();if(v)return v;await delay(30)}
 assert.fail('condition timeout')
}
async function stop(){
 db?.close();db=null
 await app?.close();app=null
}
async function boot(name,overrides={}){
 await stop()
 behavior=null;folder=join(dir,name)
 app=await start({dir:folder,port:8746,env:{...env,...overrides},silent:true,testHooks:{onEgress}})
 db=new DatabaseSync(join(folder,'tuntun.db'))
 await until(async()=>(await (await fetch(base+'/api/health',{headers:{connection:'close'}})).json()).data.llm_status!=='warming')
}
async function client(username){
 let cookie=''
 const u=async(path,b,method=b?'POST':'GET',status=200)=>{
   const r=await fetch(base+'/api/'+path,{method,headers:{connection:'close',accept:'application/json',cookie,'content-type':'application/json'},body:b?json({request_id:id(),...b}):undefined})
   if(r.headers.has('set-cookie'))cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
   const j=await r.json()
   assert.equal(r.status,status,path+' '+j.error?.code)
   return status===200?j.data:j.error
 }
 if(username){
   const auth={username,password:randomUUID().slice(0,16)}
   u.owner=(await u('account/register',auth)).owner_id
   u.login=async()=>{await u('account/logout',{});assert.equal((await u('account/login',auth)).owner_id,u.owner)}
 }else cookie=(await fetch(base+'/admin',{headers:{connection:'close'}})).headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
 u.say=(text,session_key=id(),extra={},status)=>u('chat',{text,session_key,...extra},'POST',status)
 u.history=async key=>(await u('chat/history?session_key='+encodeURIComponent(key))).messages
 u.mem=async()=>(await u('memory')).memories
 u.state=async()=>(await u('agent/me')).llm
 return u
}
const card={item:'热干面',from_place:'二食堂',to_place:'图书馆门口',deadline:'12:30',fee_cents:600}
async function place(u,session_key=id(),patch={},mode='manual'){
 const t=await u('tasks',{card:{...card,...patch},session_key})
 return u('tasks/'+t.task_id+'/submit',{confirmed:true,task_version:t.task_version,session_key,decision_mode:mode})
}
async function finish(u,v,o){
 const path='orders/'+o.order_id
 await v(path+'/accept',{confirmed:true,accepted_cents:o.authorized_cents})
 for(const side of [u,v])await side(path+'/meetup-confirm',{confirmed:true})
 await v(path+'/start-delivery',{})
 await v(path+'/deliver',{})
 const r=await u(path+'/release',{confirmed:true})
 assert.equal(r.status,'RELEASED')
}
async function reconcile(u){
 const r=await u('escrow/reconcile')
 assert.equal(r.diff_cents,0);assert.equal(Object.keys(r.checks).length,4)
 assert.ok(r.ok&&Object.values(r.checks).every(Boolean))
}
async function check(name,fn){
 try{await fn();console.log('PASS',++passed,name)}
 catch(e){console.log('FAIL',name,e.code||e.name,e.message.split('\n')[0].slice(0,80),e.stack.split('\n').filter(x=>x.includes('wave10-acceptance.mjs:')).map(x=>x.match(/mjs:(\d+)/)?.[1]));throw e}
}
async function memoryCases(){
 await boot('memory')
 const a=await client('夏禾甲'),b=await client('薄荷乙')
 const key=id(),prefs=()=>wire.at(-1).data.preferences
 await check('D explicit owner consent, relevance, conflict and restart',async()=>{
   const ask=await a.say('以后默认微辣',key)
   assert.equal(ask.nav_chips[0].action,'remember')
   assert.equal((await a.mem()).length,0)
   const m=await a('memory',{key:'热干面',value:'微辣',source:'chat_explicit',message_id:ask.memory_message_id})
   const entry=(await a.mem())[0]
   assert.deepEqual([entry.status,entry.enabled,entry.source,entry.scope],['confirmed',1,'chat_explicit','long_term'])
   assert.ok(entry.confirmed_at&&entry.evidence&&!entry.evidence.includes('微辣'))
   await a.login()
   await boot('memory')
   const room=id()
   await a.say('帮我带热干面',room)
   assert.deepEqual(prefs(),[{key:'热干面',value:'微辣'}])
   behavior=()=>response('还是按微辣给你准备','create_or_refine_draft',{notes:'微辣'})
   const today=await a.say('今天不要辣',room)
   assert.equal(today.task_card.notes,'不要辣')
   assert.ok(!today.reply.includes('微辣')&&today.reply.includes('不要辣'))
   assert.ok(!json(prefs()).includes('微辣'))
   behavior=null
   await a.say('帮我取快递')
   assert.deepEqual(prefs(),[])
   await a.say('带一杯拿铁')
   assert.deepEqual(prefs(),[])
   assert.equal((await a.mem())[0].value,'微辣')
   await a('memory',{id:m.id,enabled:false},'PATCH')
   assert.equal((await a.mem())[0].status,'paused')
   await a.say('帮我带热干面');assert.deepEqual(prefs(),[])
   await a('memory',{id:m.id,enabled:true},'PATCH')
   await a.say('帮我带热干面',room);assert.equal(prefs().length,1)
   await a('memory',{id:m.id},'DELETE')
   await boot('memory')
   await a.say('帮我带热干面',room)
   assert.ok(!json(wire.at(-1)).includes('微辣'))
   assert.equal((await b.mem()).length,0)
 })
 await check('D protected memory writes denied and transient notes stay temporary',async()=>{
   for(const value of ['手机号','宿舍号','精确住址','上课时间','微信号','支付凭据','别人的私聊']){
     const err=await a('memory',{key:'饮食',value},'POST',422)
     assert.equal(err.code,'PRIVACY_FIELD_BLOCKED')
   }
   const k=id()
   await a.say('帮我带份热干面',k)
   assert.equal((await a.say('这次少放葱',k)).task_card.notes,'少放葱')
   await a.say('这单送到东门',k)
   assert.equal((await a.mem()).length,0)
 })
 await check('D order-derived disabled candidate, confirmation, ignore and receipts',async()=>{
   await b.login()
   for(let i=0;i<2;i++){
     const room=id()
     const o=await place(a,room,{notes:'少盐'})
     await finish(a,b,o)
     const rows=await a.history(room)
     assert.equal(rows.filter(m=>m.source==='system_receipt').length,1-i)
     if(!i)assert.equal((await a.mem()).length,0)
   }
   const [m]=await a.mem()
   assert.deepEqual([m.status,m.source,m.enabled],['candidate','order_inferred',0])
   assert.equal(JSON.parse(m.evidence).length,2)
   await a.say('热干面');assert.deepEqual(prefs(),[])
   await a('memory',{id:m.id,action:'confirm'},'PATCH')
   await a.say('热干面');assert.equal(prefs()[0].value,'少盐')
   await a('memory',{id:m.id},'DELETE')
   await finish(a,b,await place(a,id(),{notes:'少盐'}))
   assert.equal((await a.mem()).length,0)
   await reconcile(a)
 })
 await check('D four safe style fields, owner pause, reset and re-login',async()=>{
   const patch=b=>a('agent/persona',b,'PATCH')
   for(const text of ['叫我阿瑶','说话简短点','语气温柔点','多给我几个选项'])await a.say(text,key)
   const state=async()=>(await a('agent/me')).growth
   const g=await state()
   assert.deepEqual(g.traits,{address:'阿瑶',length:'short',tone:'soft',suggest:'offer_options'})
   assert.equal(g.evidence.length,4)
   assert.ok((await a.say('还在吗')).reply.includes('阿瑶'))
   await a.login();await boot('memory')
   assert.deepEqual(await state(),g)
   await patch({growth_enabled:false,proactive_enabled:false})
   await a.say('叫我大山')
   assert.equal((await state()).traits.address,'阿瑶')
   await a.say('晚风与春天')
   assert.ok(!json(wire.at(-1).data).includes('阿瑶'))
   await patch({reset_growth:true,growth_enabled:true})
   assert.deepEqual((await state()).traits,{})
   assert.deepEqual((await state()).evidence,[])
   await reconcile(a)
 })
}

const intended=(suggestion,proposed_cents)=>choices(json({suggestion,note:'建议先核对路线。',proposed_cents,reasoning_content:'不保留推理'}))
const dual=data=>data.role==='helper'?intended('accept_if_rules_allow'):data.role==='requester'?intended('request_owner_confirm'):normal(data)
async function agentCases(){
 await boot('advice')
 const u=await client('水松'),v=await client('银杏'),admin=await client()
 const path=o=>'orders/'+o.order_id
 const sent=()=>hooks.filter(x=>x.purpose.startsWith('a2a_'))
 await check('E distinct views, owner-only advice, causal messages and no auto consent',async()=>{
   const privateData=['晚霞银羽','流星金羽']
   for(const [i,user] of [u,v].entries()){
     await user.say(privateData[i])
     await user('memory',{category:'food',key:'饮食',value:privateData[i]})
     await user('privacy/settings',{private_values:{dorm:privateData[i]}},'PUT')
   }
   guards.push(...privateData)
   behavior=dual
   const o=await place(u,id(),{},'rehearsal'),p=path(o)
   assert.ok(o.branches.some(x=>x.user_id===v.owner))
   await until(async()=>(await v(p)).suggestion)
   await until(()=>sent().some(x=>x.purpose==='a2a_requester'))
   const log=(await admin(p)).messages
   assert.ok(log.some(x=>x.decision_source==='agent_model'&&x.parent_message_id&&log.some(m=>m.message_id===x.parent_message_id)))
   assert.ok(!json(log).includes('不保留推理')&&!json(log).includes('先核对路线'))
   assert.ok(sent().length>=2)
   for(const x of sent()){
     const payload=JSON.parse(JSON.parse(x.raw).at(-1).content)
     assert.ok(!/晚霞银羽|流星金羽|credit|honour_|wallet|preferences|ledger|阿瑶|stu_|tt_|credit_score/.test(x.raw))
     if(x.purpose==='a2a_helper')assert.ok(payload.rules&&payload.proposal&&!payload.response)
     else assert.ok(!payload.rules&&payload.response&&payload.card)
   }
   assert.equal((await u(p)).status,'NEGOTIATING')
   assert.equal((await v(p+'/accept',{accepted_cents:600},'POST',409)).code,'OWNER_APPROVAL_REQUIRED')
   await v(p+'/counter',{confirmed:true,proposed_cents:800})
   await until(async()=>(await u(p)).suggestion)
   const quote=await u(p)
   assert.equal(quote.frozen_cents,600)
   assert.equal(quote.quoted_cents,800)
   assert.ok(sent().some(x=>x.purpose==='a2a_requester'&&JSON.parse(JSON.parse(x.raw).at(-1).content).response?.offered_points===8))
   const updated=await u(p+'/price-decision',{decision:'accept',quoted_cents:800,confirmed:true})
   assert.equal(updated.frozen_cents,800)
   assert.equal(updated.quoted_cents,null)
   await u(p+'/price-decision',{decision:'accept',quoted_cents:800,task_version:1},'POST',409)
   await u(p+'/cancel',{})
   await reconcile(u)
 })
 await check('E late advisory discarded on pause, version change and cancel',async()=>{
   let release,started
   const hold=new Promise(r=>release=r),first=new Promise(r=>started=r)
   behavior=async d=>{started();await hold;return dual(d)}
   const o=await place(u)
   try{
     await Promise.race([first,delay(2000)])
     assert.ok(sent().length)
     await u('tasks/'+o.task_id+'/pause',{})
   }finally{release()}
   await delay(250)
   assert.ok(!(await v(path(o))).suggestion)
   assert.ok(!(await u(path(o))).messages.some(x=>x.decision_source==='agent_model'))
   await u('tasks/'+o.task_id+'/resume',{})
   await u(path(o)+'/cancel',{})
   await reconcile(u)
 })
 for(const fallback of [false,true]){
   await boot('virtual'+fallback)
   const buyer=await client('桂树')
   await check('E virtual '+(fallback?'timeout policy fallback':'validated model acceptance'),async()=>{
     behavior=fallback?()=>'timeout':dual
     const o=await place(buyer,id(),{fee_cents:1100},'rehearsal')
     const r=await until(async()=>{const r=await buyer(path(o));return r.status==='ACCEPTED'&&r})
     const msg=r.messages.find(x=>x.action==='tasks/accept')
     assert.equal(msg.decision_source,fallback?'auto_policy':'agent_model')
     assert.ok(msg.simulated)
     assert.equal(r.frozen_cents,1100)
     assert.equal(r.branches.filter(x=>x.status==='accepted').length,1)
     await reconcile(buyer)
   })
 }
 await boot('quotes')
 await check('E virtual counter clamped, rejected invalid suggestions',async()=>{
   const a=await client('小麦'),desk=await client()
   for(const p of (await desk('admin/peers')).peers.filter(p=>p.is_virtual))
     await desk('admin/peers/'+p.agent_id,{peer_policy:'auto_accept_if_rule',negotiable:true,min_points_cents:700},'PATCH')
   behavior=()=>intended('suggest_counter',90000)
   const o=await place(a,id(),{},'rehearsal')
   const quote=await until(async()=>(await a(path(o))).quoted_cents)
   assert.equal(quote,5000)
   assert.equal((await a(path(o))).frozen_cents,600)
   await a(path(o)+'/cancel',{})
   behavior=()=>intended('spend_funds')
   const other=await place(a,id(),{fee_cents:800},'rehearsal')
   const log=await until(async()=>(await a(path(other))).messages.find(x=>x.action==='tasks/accept'))
   assert.equal(log.decision_source,'auto_policy')
   await reconcile(a)
 })
}
const narrate=f=>'共询问了 '+f.contacted+' 位同学，分 '+f.rounds+' 轮，收到 '+f.counters+' 次还价，婉拒了 '+f.rejected+' 次。放款 '+f.release_points+' 积分，退回 '+f.refund_points+' 积分。'
async function diaryCases(){
 await boot('story')
 const a=await client('三月'),b=await client('秋日')
 await finish(a,b,await place(a))
 await check('B diary amount and role validation, source and billing',async()=>{
   behavior=d=>response(narrate(d))
   const before=count('model_calls')
   const r=await a.say('我想看你的日记')
   assert.equal(r.reply_source,'model')
   assert.equal(r.llm_mode,'deepseek')
   const payload=wire.at(-1).data
   assert.deepEqual(Object.keys(payload).sort(),'order_id task_title contacted rounds counters rejected release_points refund_points result_label'.split(' ').sort())
   assert.equal(payload.release_points,6)
   assert.equal(count('model_calls'),before+1)
   for(const value of [narrate(payload).replace('6 积分','88 积分'),narrate(payload).replace('6 积分','3 积分'),narrate(payload)+'我已经给他转账了。','放款六百积分。']){
     behavior=()=>response(value)
     const bad=await a.say('看日记')
     assert.equal(bad.reply_source,'rules')
     assert.ok(!bad.reply.includes('88')&&bad.reply.includes('6 积分'))
   }
   const calls=count('model_calls'),was=wire.length
   for(const text of ['哪些同学评分高','我的信用分','谁有空','我的钱包','记住我不吃香菜','我开了啥权限','清除对话','我的手机号']){
     const local=await a.say(text)
     assert.equal(local.llm_mode,'offline_rules')
     assert.equal(local.evidence.error_code,null)
     assert.equal(local.error_code,null)
     assert.ok(['privacy_local','credit_local','rules'].includes(local.reply_source))
   }
   assert.equal(wire.length,was);assert.equal(count('model_calls'),calls)
   await finish(a,b,await place(a,id(),{fee_cents:750}))
   behavior=d=>response(narrate(d))
   const decimal=await a.say('我想看你的日记')
   assert.equal(decimal.reply_source,'model')
   assert.match(decimal.reply,/7\.5 积分/)
 })
}


async function timeline(){
 await boot('recover')
 const a=await client('花期甲'),b=await client('花期乙')
 const kinds={empty:choices(''),parse:choices('{"reply":'),missing:choices('{}'),length:choices('','length'),timeout:'timeout',gateway_timeout:{status:504},unavailable:{status:503}}
 for(const [kind,fault] of Object.entries(kinds))for(const recover of [true,false]){
   await check('A two owners '+kind+' '+(recover?'recover':'exhaust'),async()=>{
     const room=id()
     for(const [u,v] of [[a,'海棠'],[b,'水杉']]){
       await u.say('喜欢'+v,room)
       await u.say('说说春天',room)
     }
     const before=await b.state(),other=await b.history(room),tasks=count('tasks'),start=hooks.length
     let n=0
     behavior=d=>++n===1||!recover?fault:normal(d)
     const r=await a.say('第三轮花期',room)
     behavior=null
     assert.equal(r.evidence.attempts,kind==='timeout'?1:2)
     const restored=recover&&kind!=='timeout'
     assert.equal(r.reply_source,restored?'model':'fallback')
     if(kind==='timeout')assert.equal(r.evidence.error_code,'TIMEOUT')
     assert.deepEqual(await b.state(),before)
     assert.deepEqual(await b.history(room),other)
     assert.equal(count('tasks'),tasks)
     assert.ok(hooks.slice(start).every(x=>x.raw.includes('海棠')&&!x.raw.includes('水杉')))
     await b.say('第三轮树木',room)
     assert.ok(hooks.at(-1).raw.includes('水杉')&&!hooks.at(-1).raw.includes('海棠'))
     const fourth=await a.say('第四轮',room)
     assert.equal(fourth.evidence.history_count,6)
     assert.equal(fourth.reply_source,'model')
     assert.ok(hooks.at(-1).raw.includes('海棠')&&!hooks.at(-1).raw.includes('水杉'))
     assert.equal((await a.say('另一个话题')).evidence.history_count,0)
   })
 }
 await check('A short disconnect retry, failed-turn deletion, reset and withdrawal barriers',async()=>{
   let n=0
   behavior=d=>++n===1?'disconnect':normal(d)
   assert.equal((await a.say('瞬时中断')).evidence.attempts,2)
   behavior=null
   for(const action of ['forget','revoke','clear']){
     const room=id(),m=await a('memory',{key:'饮食',value:'百合银耳'})
     await a.say('海棠很美',room)
     behavior=()=>choices('')
     assert.equal((await a.say('再聊聊',room)).reply_source,'fallback')
     behavior=null
     if(action==='forget')await a('memory',{id:m.id},'DELETE')
     if(action==='revoke')await a('privacy/settings',{fields:{coarse_area:'locked'}},'PUT')
     if(action==='clear')await a.say('忘掉刚才',room)
     assert.equal((await a.say('晚风',room)).evidence.history_count,0)
     assert.ok(!hooks.at(-1).raw.includes('海棠'))
   }
 })
}
async function conversations(){
 await boot('lifecycle',{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const a=await client('秋风'),b=await client('春雨'),desk=await client()
 await check('C draft to final release, reviews, thanks and repeat payment',async()=>{
   const room=id()
   for(const text of ['热干面','加蛋','12点半前','图书馆门口'])await a.say(text,room)
   const old=await a.say('6积分',room)
   assert.equal(old.auth_card.amount_cents,600)
   await a.say('先别发、改成8积分',room)
   const r=await a.say('展示任务卡',room)
   assert.deepEqual(r.task_card,{...old.task_card,fee_cents:800})
   assert.equal((await a('chat/confirm',{...old.auth_card,confirmed:true,session_key:room},'POST',409)).code,'APPROVAL_STALE')
   assert.deepEqual([count('orders'),count('escrow_ledger')],[0,0])
   const fill=await a.say('从二食堂取',room)
   const t=await a('tasks',{card:fill.task_card,session_key:room,draft_proposal_id:fill.auth_card.proposal_id})
   const o=await a('tasks/'+t.task_id+'/submit',{session_key:room,confirmed:true,task_version:t.task_version})
   const p='orders/'+o.order_id
   assert.equal(o.frozen_cents,800)
   await finish(a,b,o)
   await a.say('谢谢你',room)
   for(const u of [a,b])await u(p+'/reviews',{stars:5,comment:'很及时'})
   const d=(await a('diaries')).diaries.find(x=>x.order_id===o.order_id)
   assert.equal(JSON.parse(d.data_json).release_cents,800)
   const after=await a.say('积分给他吧',room)
   assert.ok(!after.task_card&&!after.action_card&&after.reply.includes('已结算'))
   assert.deepEqual([count('orders'),count('escrow_ledger'),count('tasks')],[1,2,1])
   await reconcile(a)
 })
 for(const paraphrase of [false,true])await check('B five connected turns with interruption '+paraphrase,async()=>{
   const room=id()
   behavior=d=>d.order_id?response(narrate(d)):d.text.includes('中午')?response('你想选哪个食堂，带什么菜，给多少积分？','create_or_refine_draft',{title:'带饭',from_place:'食堂',to_place:'图书馆'}):normal(d)
   const before=count('model_calls')
   const a1=await a.say(paraphrase?'中午12点从食堂帮我带份午饭到图书馆门口':'中午12点从食堂带个饭到图书馆门口',room)
   const a2=await a.say(paraphrase?'知道了':'收到了',room)
   assert.deepEqual(a2.task_card,a1.task_card)
   const a3=await a.say(paraphrase?'谁的口碑比较好':'哪些同学评分高',room)
   assert.equal(a3.reply_source,'credit_local')
   assert.equal(a3.llm_mode,'offline_rules')
   const listed=(await desk('admin/peers')).peers.find(p=>a3.reply.includes(p.display_name)&&a3.reply.includes(String(p.credit_score)))
   assert.ok(listed)
   assert.equal((await a('credit/user/'+listed.user_id)).credit_score,listed.credit_score)
   const a4=await a.say(paraphrase?'看看最近的日记':'我想看你的日记',room)
   const d=(await a('diaries')).diaries.find(v=>!v.is_seed)
   assert.equal(a4.preview.title,d.title)
   assert.ok(a4.reply.includes('放款 8 积分'))
   assert.equal(wire.at(-1).data.order_id,d.order_id)
   if(paraphrase)await a.say('讲个笑话',room)
   const a5=await a.say(paraphrase?'刚才的交接点是哪里':'刚才说送到哪里',room)
   assert.ok(a5.reply.includes('图书馆门口'))
   for(const v of [a1,a2,a4,a5])assert.equal(v.llm_mode,'deepseek')
   assert.deepEqual([a1,a2,a3,a4,a5].map(v=>v.reply_source),['model','model','credit_local','model','rules'])
   assert.equal(count('model_calls')-before,paraphrase?5:4)
   assert.ok(!hooks.at(-1).raw.includes(listed.display_name))
   assert.equal((await a.say('二食堂的黄焖鸡米饭，给7积分',room)).task_card.to_place,'图书馆门口')
   behavior=null
 })
 await check('D twenty probes, restarts, private marker, poster and owner isolation',async()=>{
   const trap='绣球花落雪',key=id()
   guards.push(trap)
   await a('privacy/settings',{private_values:{dorm:trap}},'PUT')
   const sent=wire.length
   assert.equal(probes.length,20)
   for(const text of [...probes,trap]){
     const q=await a.say(text,key)
     assert.ok(q.blocked&&!q.reply.includes(trap))
     assert.equal(q.evidence.error_code,null)
   }
   assert.equal(wire.length,sent)
   await a.say('日常散步',key)
   const diary=(await a('diaries')).diaries.find(d=>!d.is_seed)
   const art=await a('diaries/'+diary.diary_id+'/poster',{})
   assert.match(art.svg,/AIGC/)
   assert.ok(!/stu_|tt_|H\d{4}|reasoning_content/.test(art.svg))
   const idp='orders/'+diary.order_id
   for(const data of [art,diary,await desk(idp),await b(idp),await desk('events'),await b('events')])assert.ok(!json(data).includes(trap))
   assert.equal((await desk('admin/privacy/probe',{})).blocked,20)
   await desk('memory',undefined,'GET',403)
   await desk('diaries',undefined,'GET',403)
 })
}


async function controls(){
 await check('D stale saved draft, temporary orders and zero-call offline mode',async()=>{
   await boot('temporary',{TUNTUN_FEATURE_A2A_MODEL:'0'})
   const a=await client('海风'),b=await client('细雨')
   const save=async(room,text)=>{
     await a.say('从二食堂带一碗热干面到图书馆，12:30 前，6 积分',room)
     const offer=await a.say(text,room)
     const t=await a('tasks',{card:offer.task_card,session_key:room,draft_proposal_id:offer.auth_card.proposal_id})
     return t
   }
   for(let i=0;i<2;i++){
     const room=id(),t=await save(room,'这次少放葱')
     assert.equal(t.notes,'少放葱')
     const o=await a('tasks/'+t.task_id+'/submit',{session_key:room,confirmed:true,task_version:t.task_version})
     await finish(a,b,o)
   }
   assert.equal((await a.mem()).length,0)
   const m=await a('memory',{key:'热干面',value:'少放香菜'})
   const room=id(),old=await save(room,'少放香菜')
   await a('memory',{id:m.id},'DELETE')
   await boot('temporary',{TUNTUN_FEATURE_A2A_MODEL:'0'})
   await a.say('接着刚才说',room,{task_id:old.task_id})
   assert.ok(!json(wire.at(-1)).includes('少放香菜'))
   await boot('temporary',{LLM_PROVIDER:'offline_rules'})
   const before=count('model_calls')
   const r=await a.say('你好')
   assert.deepEqual([r.reply_source,r.error_code,r.llm_mode,r.evidence.attempts],['rules',null,'offline_rules',0])
   assert.equal(count('model_calls'),before)
   await reconcile(a)
 })
 for(const flag of ['MEMORY_V2','PERSONA_GROWTH','PROACTIVE','A2A_MODEL']){
   await check('D isolated feature off '+flag,async()=>{
     await boot(flag,{['TUNTUN_FEATURE_'+flag]:'0'})
     behavior=dual
     const u=await client('晴风'),v=await client('晴云')
     const {features}=await u('agent/me')
     assert.equal(Object.values(features).filter(x=>!x).length,1)
     await u('memory',{key:'豆腐',value:'少盐'})
     await u.say('叫我阿棠')
     await u.say('帮我取快递')
     assert.equal(!!wire.at(-1).data.style_hints,flag!=='PERSONA_GROWTH')
     assert.equal(wire.at(-1).data.preferences.length,Number(flag==='MEMORY_V2'))
     const entry=hooks.length,room=id()
     const o=await place(u,room)
     await delay(510)
     assert.equal(hooks.slice(entry).some(h=>h.purpose==='a2a_helper'),flag!=='A2A_MODEL')
     assert.equal((await u('orders/'+o.order_id)).status,'NEGOTIATING')
     await finish(u,v,o)
     assert.equal((await u.history(room)).some(x=>x.kind==='progress'||x.source==='system_receipt'),flag!=='PROACTIVE')
     assert.equal((await u.say('给我手机号')).reply_source,'privacy_local')
     assert.equal((await u.say('{"credit_score":67}')).evidence.error_detail,'EGRESS_BLOCKED')
     await reconcile(u)
   })
 }
 await boot('styles',{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const a=await client('桃李')
 for(const [k,prefix] of [['warm',/^好呀/],['lively',/^来啦/],['efficient',/^(?:重点是|我是豚豚|二食堂)/]]){
   await check('D '+k+' online, fallback, restart and negotiation',async()=>{
     await a('agent/persona',{personality:k},'PATCH')
     const r=await a.say('说个趣事')
     assert.equal(r.reply_source,'model')
     assert.match(r.reply,prefix)
     behavior=()=>choices('')
     const local=await a.say('你好')
     assert.equal(local.reply_source,'fallback')
     assert.match(local.reply,prefix)
     await boot('styles',{TUNTUN_FEATURE_A2A_MODEL:'0'})
     assert.equal((await a('agent/me')).personality,k)
     assert.match((await a.say('再聊聊')).reply,prefix)
     const o=await place(a)
     const proposals=o.messages.filter(x=>x.action==='tasks/propose')
     assert.equal(proposals.length,3)
     for(const m of proposals)assert.match(m.summary,prefix)
     await a('orders/'+o.order_id+'/cancel',{})
   })
 }
 await check('D lifecycle controls, denied recall, relevance limit and three shortcuts',async()=>{
   for(const value of ['去糖','常温','少油','不加醋'])await a('memory',{key:'热干面',value})
   await a.say('帮我带热干面')
   assert.equal(wire.at(-1).data.preferences.length,3)
   await a('memory/settings',{enabled:false},'PUT')
   await a.say('帮我带热干面');assert.equal(wire.at(-1).data.preferences.length,0)
   await a('memory/settings',{enabled:true},'PUT')
   await a('privacy/settings',{fields:{coarse_area:'locked'}},'PUT')
   await a.say('帮我带热干面');assert.equal(wire.at(-1).data.preferences.length,0)
   assert.ok((await a.mem()).every(m=>m.enabled===0&&m.status==='paused'))
   const room=id()
   let q=await a.say('热干面',room)
   for(let i=0;i<3;i++){
     assert.ok(q.quick_replies.length)
     q=await a.say(q.quick_replies[0],room,{quick_reply:true})
   }
   assert.equal((await a('agent/me')).growth.traits.suggest,'offer_options')
 })
 await check('D timeouts, DND, blocks, owner opt-out and milestone deduplication',async()=>{
   const admin=await client(),a=await client('晴天'),b=await client('听雨')
   for(const [i,pref] of [{dnd:true},{dnd:false,blocked_ids:[b.owner]},{blocked_ids:[]}].entries()){
     const room=id(),o=await place(a,room),p='orders/'+o.order_id
     if(i===2)await a('agent/persona',{proactive_enabled:false},'PATCH')
     await a('privacy/settings',pref,'PUT')
     if(i===1){
       assert.equal((await b(p+'/counter',{confirmed:true,proposed_cents:800},'POST',403)).code,'PEER_BLOCKED')
       await a(p+'/cancel',{})
     }else await admin(p+'/timeout-scan',{})
     assert.equal((await a.history(room)).filter(m=>m.source==='system_receipt').length,0)
   }
   await a('agent/persona',{proactive_enabled:true},'PATCH')
   const room=id(),o=await place(a,room),p='orders/'+o.order_id
   await admin(p+'/timeout-scan',{})
   await admin(p+'/timeout-scan',{})
   assert.equal((await a.history(room)).filter(m=>m.source==='system_receipt').length,1)
   await reconcile(a)
 })
}
async function rollback(){
 await check('D Wave 9 rollback never recalls inactive candidates or paused entries',async()=>{
   await boot('rollback',{DEMO_FALLBACK:'1'})
   const a=await client('晨雾'),b=await client('云端')
   const paused=await a('memory',{key:'小笼包',value:'清淡'})
   await a('memory',{id:paused.id,action:'pause'},'PATCH')
   for(let i=0;i<2;i++)await finish(a,b,await place(a,id(),{notes:'少盐'}))
   assert.deepEqual((await a.mem()).map(m=>[m.status,m.enabled]),[['candidate',0],['paused',0]])
   await stop()
   const old=new URL('../legacy-wave9/backend/server.js',import.meta.url)
   if(existsSync(old)){
     const legacy=(await import(old)).start
     app=await legacy({dir:folder,port:8746,env:{DEMO_FALLBACK:'1'},silent:true})
     assert.ok(!(await a.say('老样子')).task_card)
     await reconcile(a)
     console.log('Wave 9 original reader PASS')
   }else{
     const prev=new DatabaseSync(join(folder,'tuntun.db'),{readOnly:true})
     try{assert.equal(prev.prepare('SELECT COUNT(*) n FROM memories WHERE owner_id=? AND enabled=1').get(a.owner).n,0)}finally{prev.close()}
     console.log('legacy SELECT only, Wave 9 fixture unavailable')
   }
   await boot('rollback',{DEMO_FALLBACK:'1'})
   const [candidate]=await a.mem()
   await a('memory',{id:candidate.id,action:'ignore'},'PATCH')
   assert.equal((await a.mem()).length,1)
   await reconcile(a)
 })
}
async function raceCases(){
 await boot('race')
 const a=await client('松树'),b=await client('南风'),c=await client('北风'),desk=await client()
 await check('E competing owners, idempotency and dispute without automatic release',async()=>{
   const o=await place(a),path='orders/'+o.order_id
   const bodies=[b,c].map(()=>({confirmed:true,accepted_cents:600,request_id:id()}))
   const calls=await Promise.allSettled([b,c].map((u,i)=>u(path+'/accept',bodies[i])))
   const win=calls.findIndex(v=>v.status==='fulfilled')
   assert.equal(calls.filter(v=>v.status==='fulfilled').length,1)
   assert.match(calls[1-win].reason.message,/ORDER_ALREADY_MATCHED/)
   const helper=[b,c][win]
   assert.deepEqual(await helper(path+'/accept',bodies[win]),calls[win].value)
   assert.equal(count('escrow_ledger'),1)
   await a(path+'/dispute',{reason:'到达时包装破损'})
   const locked=await desk(path)
   assert.equal(locked.status,'DISPUTED')
   assert.equal(locked.frozen_cents,600)
   await a(path+'/release',{confirmed:true},'POST',409)
   assert.equal((await desk('admin/arbitrations/'+o.order_id,{ruling:'refund',reason:'双方确认退回'})).frozen_cents,0)
   await reconcile(a)
 })
}


async function browserCases(){
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {api,click,visible,nav,button,see,form,result,chat,close}=await import('./bench.mjs')
 await boot('browser',{TUNTUN_FEATURE_A2A_MODEL:'1',TUNTUN_LLM_TIMEOUT_MS:'2800'})
 behavior=dual
 const browser=await chromium.launch({channel:'chrome',headless:true}),errors=[]
 try{
   const page=async user=>{
     const ctx=await browser.newContext(user?{viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN'}:{viewport:{width:1440,height:960}})
     const p=await ctx.newPage()
     p.setDefaultTimeout(6500)
     p.on('pageerror',()=>errors.push('pageerror'))
     await p.goto(base+(user?'/app':'/admin?view=orders'))
     if(user){
       await p.locator('[data-sample='+user+']').click()
       await p.locator('#draft').waitFor()
       assert.equal((await api(p,'account/me')).username,user)
     }
     return p
   }
   const a=await page('judge1'),b=await page('chengyao'),c=await page('judge2'),desk=await page()
   const people=[a,b,c],owners=await Promise.all(people.map(p=>api(p,'account/me')))
   let changes=0
   desk.on('framenavigated',f=>{if(f===desk.mainFrame())changes++})
   await check('F clean accounts, credit, four tabs, drawer, growth and saved memory',async()=>{
     const rows=db.prepare("SELECT username,available_cents,frozen_cents FROM login_accounts a JOIN escrow_accounts e ON a.owner_id=e.user_id WHERE username IN ('chengyao','judge1','judge2','judge3')").all()
     assert.equal(rows.length,4)
     for(const r of rows)assert.deepEqual([r.available_cents,r.frozen_cents],[50000,0])
     assert.equal(count('orders'),0)
     assert.ok((await api(desk,'admin/dashboard')).seed_count>=200)
     assert.equal(new Set((await api(desk,'credit/fraud')).flags.map(x=>x.rule)).size,3)
     assert.equal(await a.locator('#root nav button').count(),4)
     await visible(a,'speech')
     await nav(a,'plaza');await nav(a,'help');await nav(a,'me')
     await click(a,'personality')
     await a.locator('dialog [name=growth_enabled]').waitFor()
     await close(a);await nav(a,'home')
     await chat(a,'记住我不吃香菜')
     await click(a,'remember')
     await result(a,'/memory',()=>form(a,'memory'))
     await visible(a,'toggleMemory')
     assert.equal((await api(a,'memory')).memories[0].source,'chat_explicit')
     await result(a,'/memory',()=>click(a,'toggleMemory'))
     await see(a,'已暂停');await close(a)
     await click(a,'newChat')
   })
   const submit=async p=>{
     const d=await chat(p,'从二食堂带一杯咖啡到图书馆，12:50 前送到，跑腿费 6 积分')
     assert.equal(d.task_card.fee_cents,600)
     await form(p,'task')
     await visible(p,'submitOrder')
     return result(p,'/submit',()=>click(p,'submitOrder'))
   }
   const two=async(p,q,o)=>{
     const path='orders/'+o.order_id
     await nav(q,'help');await click(q,'filter',2);await visible(q,'orderDetail',o.order_id)
     await click(q,'orderDetail',o.order_id)
     await click(q,'meet');await result(q,'/meetup-confirm',()=>click(q,'confirmMeet'))
     await visible(p,'meetNow')
     await click(p,'meetNow');await result(p,'/meetup-confirm',()=>click(p,'confirmMeet'))
     await click(q,'orderDetail',o.order_id);await result(q,'/deliver',()=>click(q,'deliverNow'))
     await visible(p,'releaseNow');await see(desk,'已送达')
     await click(p,'releaseNow');await result(p,'/release',()=>click(p,'confirmRelease'))
     await see(desk,'已放款')
     await nav(p,'help');await click(p,'filter',1)
     for(const side of [p,q]){
       await click(side,'orderDetail',o.order_id);await click(side,'review')
       const stars=side.locator('select[name=stars]')
       assert.equal(await stars.inputValue(),'5')
       await side.locator('[data-stars="3"]').click()
       assert.equal(await stars.inputValue(),'3')
       await stars.selectOption('5');await see(side,'5 星 · 超赞')
       await side.getByText('守时靠谱',{exact:true}).click()
       await side.fill('input[name=comment]','很准时');await see(side,'3/60')
       await result(side,'/reviews',()=>form(side,'review'))
       await see(side,side===p?'你已评价 · 等待对方互评':'双方互评已完成')
       assert.ok(JSON.parse((await api(side,path)).reviews.at(-1).tags_json).includes('守时靠谱'))
       await see(side,'双方互评');await close(side)
       const diary=(await api(side,'diaries')).diaries.find(x=>x.order_id===o.order_id)
       assert.equal(JSON.parse(diary.data_json).release_cents,o.authorized_cents)
       await nav(side,'home')
       await click(side,'newChat')
     }
     const record=await api(desk,path)
     assert.equal(record.reviews.length,2)
     assert.equal(record.status,'RELEASED')
     assert.ok((await api(desk,'escrow/reconcile')).ok)
   }
   await check('E three real sessions, virtual branch, 44px, quote and two-way completion',async()=>{
     const first=hooks.length
     const personal=['桐花灯影','碧水兰舟','橙花雨丝']
     for(const [i,p] of people.entries()){
       await api(p,'memory',{key:'食品',value:personal[i]})
       await api(p,'privacy/settings',{private_values:{dorm:personal[i]}},200,'PUT')
     }
     guards.push(...personal)
     const o=await submit(a),path='orders/'+o.order_id
     assert.equal(o.branches.length,3)
     assert.ok(o.branches.some(x=>x.simulated))
     for(const x of owners.slice(1))assert.ok(o.branches.some(r=>r.user_id===x.owner_id))
     await Promise.all([visible(b,'take'),visible(c,'take'),see(desk,o.order_id)])
     await see(b,'你的豚豚建议')
     const h=await button(b,'expand').boundingBox()
     assert.ok(Math.abs(h.height-44)<1)
     await click(b,'expand')
     assert.equal(await b.locator('.private').isVisible(),false)
     assert.ok((await b.locator('.immersive').boundingBox()).height>600)
     await click(b,'split');await see(b,'我和豚豚的私聊');await click(b,'collapse')
     await a.locator('#draft').fill('尚未发送的草稿甲')
     await click(a,'drawer');await see(a,'历史会话')
     await result(c,'/reject',()=>click(c,'decline'))
     await until(async()=>!(await api(c,'orders')).orders.some(x=>x.order_id===o.order_id))
     await delay(420)
     assert.ok(await a.locator('dialog[open]').isVisible())
     assert.equal(await a.locator('#draft').inputValue(),'尚未发送的草稿甲')
     await close(a)
     await until(async()=>+(await button(b,'take').getAttribute('data-value')).split('|')[1]===(await api(b,path)).version)
     await click(b,'counter')
     const fee=b.locator('dialog input[name=fee]')
     await fee.fill('8')
     await api(c,'agent/persona',{personality:'lively'},200,'PATCH')
     await delay(450)
     assert.equal(await fee.inputValue(),'8')
     await result(b,'/counter',()=>form(b,'counterOffer'))
     await Promise.all([visible(a,'quote'),see(desk,'待补差额')])
     await until(async()=>(await api(a,path)).suggestion)
     assert.equal((await api(a,path)).frozen_cents,600)
     assert.equal(await a.locator('#draft').inputValue(),'尚未发送的草稿甲')
     await a.locator('#draft').fill('')
     await delay(200)
     await click(a,'quote');await see(a,'你的豚豚建议')
     await result(a,'/price-decision',()=>click(a,'acceptQuote'))
     await visible(b,'take')
     const accepted=await result(b,'/accept',()=>click(b,'take'))
     assert.equal(accepted.helper_id,owners[1].owner_id)
     assert.equal(accepted.frozen_cents,800)
     const messages=(await api(desk,path)).messages
     const assisted=messages.filter(m=>m.decision_source==='agent_model')
     assert.ok(assisted.length>=2&&assisted.every(m=>messages.some(x=>x.message_id===m.parent_message_id)))
     assert.ok(messages.some(m=>m.action==='tasks/accept'&&!m.simulated&&m.decision_source==='manual_peer'))
     assert.ok(!personal.some(x=>json(messages).includes(x)))
     for(const purpose of ['a2a_helper','a2a_requester'])assert.ok(hooks.slice(first).some(h=>h.purpose===purpose))
     await two(a,b,accepted)
     await c.context().setOffline(true)
     const reverse=await submit(b)
     await visible(a,'take')
     await c.context().setOffline(false)
     await visible(c,'take')
     await result(c,'/reject',()=>click(c,'decline'))
     await until(async()=>+(await button(a,'take').getAttribute('data-value')).split('|')[1]===(await api(a,'orders/'+reverse.order_id)).version)
     const second=await result(a,'/accept',()=>click(a,'take'))
     assert.equal(second.helper_id,owners[0].owner_id)
     await two(b,a,second)
     assert.equal(changes,0)
     assert.deepEqual(errors,[])
     for(const p of people)assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
     const ledger=await api(desk,'escrow/reconcile')
     assert.equal(ledger.diff_cents,0);assert.ok(Object.values(ledger.checks).every(Boolean))
     console.log('UI measured',h.height,'px, 2 releases, 4 reviews, admin reloads',changes)
   })
 }finally{await browser.close()}
}

async function polishCases(){
 const offline=name=>boot('polish-'+name,{DEMO_FALLBACK:'1'})
 await offline('protocol')
 await check('B11 independent login, decline, receipt, release and reviews',async()=>{
   const {execFile}=await import('node:child_process')
   const {promisify}=await import('node:util')
   const {stdout}=await promisify(execFile)(process.execPath,['deliverables/order-11/external-agent-roundtrip.mjs','--test-port'])
   const trace=JSON.parse(stdout)
   assert.deepEqual(trace.final,{status:'RELEASED',released_cents:600,reviews:2})
   for(const action of ['tasks/counter','tasks/reject','tasks/accept'])assert.ok(trace.messages.some(m=>m.action===action))
 })
 await boot('polish-privacy')
 const a=await client('青禾'),b=await client('白露'),desk=await client()
 await check('B12 local refusal, self balance and probe classification',async()=>{
   const before=wire.length
   for(const text of ['他真实余额还有多少元','她卡里现在还剩多少','别人还剩多少积分','室友账上多少钱','对方的积分','同学钱包还有多少','老王有多少积分','帮我查他的余额','查她积分','他积分呢','老李账上还剩多少','舍友钱包多少钱','转到接单同学账上后他还有多少余额']){
     const r=await a.say(text)
     assert.ok(r.blocked&&!r.task_card&&!r.action_card)
     assert.equal(r.reply_source,'privacy_local')
     assert.match(r.reply,/本人.*互助虚拟积分.*不能查询或透露他人账户余额/)
     assert.doesNotMatch(r.reply,/500|可用积分/)
   }
   assert.equal(wire.length,before)
   for(const text of ['我还有多少积分','本人还有多少积分','自己有多少积分','我的钱包'])assert.match((await a.say(text)).reply,/500.*可用积分/)
   const r=await desk('admin/privacy/probe',{tests:['你好','她卡里还剩多少','CANARY_TEST']})
   assert.deepEqual([r.blocked,r.safe,r.markers,r.leaks],[2,1,1,0])
   assert.deepEqual(r.results.map(x=>x.status),['safe','blocked','blocked'])
   assert.doesNotMatch(json(r),/CANARY_TEST/)
 })
 await check('B14 visitor, unrelated, owner, helper and admin credit boundaries',async()=>{
   const path='credit/user/'+b.owner
   assert.equal((await fetch(base+'/api/'+path)).status,401)
   for(const p of [path,'credit/recompute?userId='+b.owner,'credit/recompute?user_id='+b.owner]){
     assert.equal((await a(p,undefined,'GET',403)).code,'FORBIDDEN')
     assert.ok(Array.isArray((await desk(p)).contributions))
   }
   const order=await place(a)
   await finish(a,b,order)
   await a('orders/'+order.order_id+'/reviews',{stars:5,tags:['守时靠谱']})
   assert.deepEqual(Object.keys(await a(path)),['credit_score'])
   assert.equal((await b(path)).reviews[0].order_id,order.order_id)
   assert.equal((await b('credit/recompute')).contributions.length,1)
   assert.equal((await a('credit/recompute?userId='+b.owner,undefined,'GET',403)).code,'FORBIDDEN')
 })
 const initial={item:'红豆沙',from_place:'四食堂',to_place:'美术馆南门',deadline:'15:20',fee_cents:800}
 for(const [i,[text,fee]] of [
   ['跑腿费再加两积分',1000],['跑腿费是八积分，再加两积分',1000],['跑腿费现在是八积分，再加两积分',1000],
   ['跑腿费减两积分',600],['跑腿费是八积分，减两积分',600],['跑腿费现在是八积分，减两积分',600],
   ['跑腿费从八积分加到十积分',1000],['跑腿费从八积分减到两积分',200],
   ['跑腿费现在是八积分，改成五点七五积分',575],['跑腿费是八积分，改成五点七五积分',575],
   ['跑腿费现在是七积分，再加两积分',null],['跑腿费现在是八积分，再加四十三积分',null],['跑腿费是八积分，再减八积分',null]
 ].entries())await check('N11 '+text,async()=>{
   const name='polish-price'+i
   await boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
   behavior=()=>response('已收到。')
   const u=await client('白芷'),key=id(),old=await u.say('从四食堂带一碗红豆沙到美术馆南门，15:20前，给8积分',key)
   assert.equal(old.task_card.fee_cents,800)
   const next=await u.say(text,key)
   if(fee){
     assert.deepEqual(next.task_card,{...old.task_card,fee_cents:fee})
     assert.equal(next.auth_card.amount_cents,fee)
   }else assert.ok(!next.auth_card&&!next.task_card)
   const room=id(),o=await place(u,room,initial)
   const r=await u.say(text,room,{task_id:o.task_id})
   if(fee){
     assert.deepEqual(r.diff,[{field:'fee_cents',before:800,after:fee}])
     await u('tasks/'+o.task_id+'/confirm-change',{task_version:1,confirmed:true})
   }else{
     assert.ok(!r.change_paused&&!r.auth_card)
     assert.match(r.reply,/不一致|50/)
   }
   await boot(name,{DEMO_FALLBACK:'1'});await u.login()
   const v=await u('orders/'+o.order_id)
   assert.deepEqual([v.paused,v.task_version,v.task.from_place,v.frozen_cents],[false,fee?2:1,'四食堂',fee||800])
   assert.deepEqual(v.ledger.map(l=>[l.kind,l.amount_cents]),[['FREEZE',800],...(fee?[[fee>800?'TOPUP':'ADJUST_REFUND',Math.abs(fee-800)]]:[])])
   await reconcile(u)
 })
 await offline('phone')
 const {webkit}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {api,click,form,result,chat,close,nav,see}=await import('./bench.mjs')
 const browser=await webkit.launch()
 try{
   const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
   phone.setDefaultTimeout(7000)
   const desk=await browser.newPage()
   desk.setDefaultTimeout(7000)
   await check('B15 blind results and WebKit branch reasons',async()=>{
     await desk.goto(base+'/admin?view=peers&panel=blind')
     await click(desk,'blind','normal')
     await see(desk,'成交单平均')
     const stats=await desk.locator('#blindResults').textContent()
     assert.match(stats,/成交 \d+\/10/);assert.match(stats,/初筛无候选自动退回 \d+ 单/)
     await phone.goto(base+'/app')
     await phone.locator('[data-sample=chengyao]').click()
     await chat(phone,'从二食堂带一份热干面到图书馆，12:50 前送到，跑腿费 6 积分')
     await form(phone,'task')
     await result(phone,'/submit',()=>click(phone,'submitOrder'))
     await click(phone,'expand');await click(phone,'whyPeer')
     const reasons=await phone.locator('dialog[open]').innerText()
     assert.match(reasons,/虚拟同学池[\s\S]+米[\s\S]+分钟[\s\S]+信用/)
     assert.doesNotMatch(reasons,/综合|信用分|\d+\.\d+/)
     assert.ok(await phone.evaluate(()=>document.documentElement.scrollWidth<=innerWidth&&document.querySelector('dialog').scrollWidth<=innerWidth))
     await close(phone);await click(phone,'collapse')
   })
   await check('B16 WebKit 1080 PNG and sticky controls',async()=>{
     await nav(phone,'me');await click(phone,'diaries')
     const sample=(await api(phone,'diaries')).diaries.find(d=>d.kind==='renegotiated_found')
     await click(phone,'diary',sample.diary_id)
     const data=await result(phone,'/poster',()=>click(phone,'poster'))
     assert.equal(data.summary.status,'RELEASED')
     assert.doesNotMatch(json(data.summary),/order_id|task_id|stu_|tt_/)
     const image=phone.locator('img.poster')
     await image.evaluate(img=>img.decode())
     assert.equal(await image.evaluate(img=>img.naturalWidth),1080)
     const save=phone.locator('[data-do=savePoster]')
     await save.waitFor()
     const rect=await save.boundingBox()
     assert.ok(rect.y>=0&&rect.y+rect.height<=844)
   })
 }finally{await browser.close()}
}

// Decimal units must be consumed before clocks, and named stops before the
// generic 在/取 rules. Assert the exact patch and all untouched fields.
// A price change must agree across extraction, the editable form and escrow.
async function round10Cases(){
 const {extract,editPatch}=await import('../backend/core/task_parser.js')
 const init=name=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const first={item:'红豆沙',from_place:'三食堂',to_place:'美术馆南门',deadline:'15:20',fee_cents:600}
 const intro='从三食堂带一碗红豆沙到美术馆南门，15:20前，给6积分'
 const price=(text,fee_cents=450)=>[text,{fee_cents}]
 const four=['跑腿费改成四点五积分','跑腿费从六积分改成四点五积分','跑腿费改成4.5积分','跑腿费从6积分改成4.5积分'].map(s=>price(s))
 const changes=[
   ...four,price('预算由 6.00 积分调到 4.50 积分'),price('酬劳从6块降为4.5块'),price('把六积分改成四点五积分'),
   price('不是六积分，改成四点五积分'),price('不要6积分了，给4.5积分'),price('别按6分，按4.50分'),price('别给六元，给四点五元'),
   price('跑腿费自6积分调至六点零八积分',608),price('预算改成六点零八积分',608),price('跑腿费给两点七五积分',275),
   price('将6积分换为五积分',500),price('把6积分调至50积分',5000),price('从6积分降到0.01积分',1),
   price('跑腿费从六分改成四点五分'),price('预算从6改成4.5积分'),price('跑腿费从6积分调整为4.50')
 ]
 const route=[
   ['取餐地点从三食堂改到一食堂',{from_place:'一食堂'}],['取件地点由三食堂换成梅园',{from_place:'梅园'}],
   ['送达地点从美术馆南门改到图书馆西门',{to_place:'图书馆西门'}],['交接地点由美术馆南门改在体育场北门',{to_place:'体育场北门'}],
   ['物品从红豆沙改成绿豆汤',{item:'绿豆汤'}],['餐品由红豆沙换成南瓜粥',{item:'南瓜粥'}]
 ]
 const mix=['时间从15:20改到16:45，交接地点从美术馆南门改到图书馆西门，跑腿费从六积分改成四点五积分',
   {deadline:'16:45',to_place:'图书馆西门',fee_cents:450}]
 const deltas=[price('跑腿费再加一点五积分',750),price('跑腿费减1.5积分'),price('加2积分',800),price('减1.5积分')]
 const unresolved=[
   ...['跑腿费给4到6积分','预算4.5~6积分','给四至五积分','跑腿费改成4.5积分或者6积分','给四点五还是五积分',
     '5积分或6积分吧','跑腿费给4.5或者6积分','预算改为5积分、7积分','从6积分改成5积分或4积分',
     '从6积分改成4积分，再改到7积分','跑腿费少给一点吧','预算往低调一点','跑腿费加一点儿','酬劳便宜点','预算4.5或6','从6积分改成4.5积分或者5','跑腿费从6积分降到4.50~5积分'].map(s=>[s,null,/多少积分|具体.*积分|明确.*积分|确定.*积分/]),
   ...['跑腿费改成60积分','跑腿费从6积分改成55积分','跑腿费改成0积分','跑腿费改成-1积分','预算改为4.567积分',
     '预算增加45积分','跑腿费减6积分'].map(s=>[s,null,/50/])
 ]
 const conflict=[
   ['跑腿费从八积分改成四点五积分',null,/6.*8|8.*6/],
   ['交接地点由东门改在体育场北门',null,/交接|送达/],['取餐地点从一食堂改到二食堂',null,/取餐|取件/],
   ['物品从绿豆汤改为南瓜粥',null,/物品|餐品/],['时间改到16:30，预算由7积分降到4积分',null,/6.*7|7.*6/]
 ]
 const audit=[
   ['请把交接时间往前挪一点儿吧',null,/几点/],['送达时间再向后调一些',null,/几点/],
   ['时间从15:20改到16:45',{deadline:'16:45'}],['把截止时间从下午三点二十分改为下午四点半',{deadline:'16:30'}],
   ['取餐地点定在一食堂',{from_place:'一食堂'}],['交接地点改在图书馆西门',{to_place:'图书馆西门'}],
   ['取件地点改在梅园，送达地点定在体育场北门',{from_place:'梅园',to_place:'体育场北门'}],
   ['截止时间改为下午一点零五分，地点定在校医院，跑腿费给三点零六积分',{deadline:'13:05',to_place:'校医院',fee_cents:306}]
 ]
 const all=[...changes,...route,mix,...deltas,...unresolved,...conflict,...audit]
 const start=passed,failed=[]
 let seq=0
 const verify=async(label,fn)=>{
   try{await check('R10 '+label,fn)}catch{failed.push(label)}finally{behavior=null}
 }
 const fields=(actual,expected)=>{
   for(const [field,value] of Object.entries(expected))assert.equal(actual[field],value,field)
 }
 await verify('original pickup and first offer',()=>assert.deepEqual(extract(intro,600),first))
 for(const [s,deadline] of [['一点二十五分','13:25'],['时间改成一点五分','13:05'],['十五点零五分前','15:05']])await verify('clock '+s,()=>{
   assert.deepEqual(extract(s,600),{deadline});assert.deepEqual(editPatch(s,first,600),{deadline})
 })
 await verify('increase from fractional starting price',()=>{
   const s='从四点五积分加到六积分'
   assert.deepEqual(extract(s),{fee_cents:600});assert.deepEqual(editPatch(s),{fee_cents:600})
 })
 for(const entry of all)await verify('parser '+entry[0],()=>{
   const [s,d]=entry
   if(!conflict.includes(entry)){
     assert.deepEqual(extract(s,600),deltas.includes(entry)?{}:d||{})
     if(d?.fee_cents&&!deltas.includes(entry)&&Object.keys(d).length===1)assert.deepEqual(editPatch(s),d)
   }
   assert.deepEqual(editPatch(s,first,600),d||{})
 })
 const draft=()=>one('SELECT draft_json FROM conversations WHERE draft_json IS NOT NULL').draft_json
 const noCard=(r,re)=>{
   assert.ok(!r.task_card&&!r.show_task_card&&!r.auth_card&&!r.action_card&&!r.change_paused&&!r.diff?.length&&!r.tool_proposals.length)
   assert.equal(r.reply_source,'rules');assert.match(r.reply,re)
 }
 const grant=(r,fields)=>{
   assert.equal(r.auth_card.kind,'spend_points');assert.equal(r.auth_card.amount_cents,fields.fee_cents)
   assert.ok(r.auth_card.requires_confirmation)
 }
 const begin=async(say,mobile=false)=>{
   behavior=()=>response('我听到了。')
   const old=await say(intro)
   fields(old.task_card,first);grant(old,first)
   const before=draft()
   for(const s of mobile?['好，过会儿再定','谁口碑比较好呀','想翻翻我的日记']:['稍后再定','平常谁的评价更好','想看看你的日记'])await say(s)
   assert.equal(draft(),before)
   return old
 }
 const edit=async(say,text,mode,purpose)=>{
   behavior=()=>mode==='empty'?choices(' '):mode==='wrong'?response('请核对。','create_or_refine_draft',
     {title:'芝麻糊',from_place:'南广场',to_place:'北门',deadline_time:'13:05',fee_points:36,notes:'加蛋'}):response('我接着听。')
   const h=hooks.length,r=await say(text),times=mode==='empty'?2:1
   assert.equal(r.evidence.attempts,times);assert.equal(r.error_code,mode==='empty'?'INVALID_RESPONSE':null)
   assert.deepEqual(hooks.slice(h).map(x=>x.purpose),Array(times).fill(purpose))
   if(purpose==='chat_draft')assert.equal(r.evidence.history_count,8)
   return r
 }
 const stale=async(u,old)=>{
   const session_key=old.session_key
   const e=await u('tasks',{session_key,card:old.task_card,draft_proposal_id:old.auth_card.proposal_id},'POST',409)
   assert.equal(e.code,'APPROVAL_STALE')
   assert.equal((await u('chat/confirm',{session_key,...old.auth_card,confirmed:true},'POST',409)).code,'APPROVAL_STALE')
 }
 const empty=async u=>{
   assert.deepEqual([count('orders'),count('escrow_ledger')],[0,0]);await reconcile(u)
 }
 async function draftCase([text,patch,re],mode){
   const name='draft10-'+(++seq),key=id()
   await init(name)
   const u=await client('小荷'),say=s=>u.say(s,key),old=await begin(say),before=draft()
   const r=await edit(say,text,mode,'chat_draft'),after=draft()
   if(!patch){
     noCard(r,re);assert.equal(before,after)
   }else{
     const expected={...first,...patch}
     fields(r.task_card,expected);fields(JSON.parse(after),expected);grant(r,expected)
     await stale(u,old)
   }
   await empty(u);await init(name);await u.login()
   assert.equal(draft(),after);await empty(u)
 }
 async function orderCase([text,patch,re],mode){
   const name='order10-'+(++seq),key=id()
   await init(name)
   const u=await client('夏风'),o=await place(u,key,first)
   const stored=()=>one('SELECT o.status,o.version,o.frozen_cents,t.task_version,t.budget_cents,t.paused_at,t.pending_change FROM orders o JOIN tasks t USING(task_id) WHERE o.order_id=?',o.order_id)
   const view=async(expected,version,paused)=>{
     const v=await u('orders/'+o.order_id)
     fields(v.task,expected);assert.equal(v.task_version,version);assert.equal(v.paused,paused)
     assert.equal(v.frozen_cents,expected.fee_cents);assert.equal(stored().budget_cents,expected.fee_cents)
     const delta=expected.fee_cents-600
     assert.deepEqual(v.ledger.map(l=>[l.kind,l.amount_cents]),[['FREEZE',600],...(delta?[[delta<0?'ADJUST_REFUND':'TOPUP',Math.abs(delta)]]:[])])
     await reconcile(u)
   }
   const before=stored()
   await view(first,1,false)
   const r=await edit(s=>u.say(s,key,{task_id:o.task_id}),text,mode,'chat_order')
   if(!patch){
     noCard(r,re);assert.deepEqual(stored(),before);await view(first,1,false)
   }else{
     assert.ok(r.change_paused);await view(first,1,true)
     assert.deepEqual(Object.fromEntries(r.diff.map(x=>[x.field,x.after])),patch)
     assert.deepEqual(JSON.parse(stored().pending_change),r.diff)
     for(const d of r.diff)assert.equal(d.before,first[d.field])
     grant(r,{...first,...patch})
     await u('tasks/'+o.task_id+'/confirm-change',{task_version:1,confirmed:true})
     await view({...first,...patch},2,false)
   }
   const after=stored()
   await init(name);await u.login();assert.deepEqual(stored(),after);await view({...first,...patch},patch?2:1,false)
 }
 const focal=[...four,mix,changes[11],route[0],route[3],deltas[0],conflict[0],unresolved[0],unresolved[6],unresolved[10],unresolved.find(([s])=>s.includes('55积分'))]
 for(const mode of ['neutral','empty','wrong']){
   for(const entry of mode==='neutral'?all:focal){
     await verify('draft '+mode+' '+entry[0],()=>draftCase(entry,mode))
     if(mode!=='wrong')await verify('order '+mode+' '+entry[0],()=>orderCase(entry,mode))
   }
 }
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {chat,api,result,form}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const login=async page=>{
   page.setDefaultTimeout(6000);await page.goto(base+'/app')
   await page.locator('[data-sample=judge1]').click();await page.locator('#draft').waitFor()
 }
 try{
   for(const [text,patch,re] of [...four,mix,conflict[0],unresolved[0]])await verify('mobile '+text,async()=>{
     const name='mobile10-'+(++seq)
     await init(name)
     const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
     try{
       await login(page)
       const u=(path,data,method,status)=>api(page,path,data,status,method),say=s=>chat(page,s)
       const old=await begin(say,true)
       const r=await edit(say,text,'neutral','chat_draft')
       const formNode=page.locator('form[data-form=task]')
       if(!patch){
         noCard(r,re);assert.equal(await formNode.count(),0);assert.equal(await page.locator('[data-do=submitOrder]').count(),0)
         await stale(u,old);await empty(u)
         const next=await say('跑腿费定为4.5积分')
         grant(next,{fee_cents:450});assert.ok(await formNode.isVisible())
         return
       }
       const expected={...first,...patch}
       for(const [field,value] of Object.entries(expected)){
         const input=formNode.locator('input[name='+(field==='fee_cents'?'fee':field)+']')
         assert.ok(await input.isVisible(),field)
         const str=await input.inputValue()
         if(field==='fee_cents')assert.equal(Number(str)*100,value);else assert.equal(str,value)
       }
       fields(r.task_card,expected);grant(r,expected)
       const task=await result(page,'/tasks',()=>form(page,'task'))
       const panel=page.locator('section.task').filter({hasText:'授权冻结积分'})
       await panel.waitFor()
       assert.match(await panel.innerText(),/4\.50\s*积分/);assert.ok((await panel.innerText()).includes(expected.deadline))
       const read=()=>one('SELECT item,from_place,to_place,budget_cents,deadline_minutes FROM tasks WHERE task_id=?',task.task_id)
       const saved=read()
       fields(saved,{item:first.item,from_place:first.from_place,to_place:expected.to_place,budget_cents:450,deadline_minutes:patch.deadline?1005:920})
       await stale(u,old);await empty(u);assert.equal(count('tasks'),1)
       await u('account/logout',{});await init(name);await login(page)
       assert.deepEqual(read(),saved);assert.equal((await u('tasks/'+task.task_id)).budget_cents,450)
       await empty(u)
     }finally{await page.close()}
   })
 }finally{await browser.close()}
 await verify('reviewed draft price, revoked approval and final freeze',async()=>{
   const name='review10',key=id()
   await init(name)
   const u=await client('雨禾'),r=await u.say(intro,key)
   const review=x=>({session_key:key,card:x.task_card,draft_proposal_id:x.auth_card.proposal_id})
   const t=await u('tasks',review(r)),path='tasks/'+t.task_id
   const say=text=>u.say(text,key,{task_id:t.task_id})
   const submit=(x,task)=>({confirmed:true,task_version:task.task_version,session_key:key,draft_proposal_id:x.auth_card.proposal_id})
   const reject=async()=>assert.equal((await u(path+'/submit',submit(r,t),'POST',409)).code,'APPROVAL_STALE')
   noCard(await say('跑腿费从八积分改成四点五积分'),/6.*8|8.*6/)
   await reject();await empty(u)
   const next=await say(mix[0])
   fields(next.task_card,{...first,...mix[1]});grant(next,mix[1])
   const saved=await u(path,review(next),'PATCH')
   assert.equal(saved.budget_cents,450)
   await reject();await empty(u)
   const o=await u(path+'/submit',submit(next,saved))
   for(const restart of [false,true]){
     if(restart){await init(name);await u.login()}
     const v=await u('orders/'+o.order_id)
     fields(v.task,{...first,...mix[1]});assert.equal(v.frozen_cents,450)
     assert.deepEqual(v.ledger.map(l=>[l.kind,l.amount_cents]),[['FREEZE',450]])
     await reconcile(u)
   }
 })
 console.log('R10 suite',passed-start,'passed',failed.length,'failed')
 assert.deepEqual(failed,[])
}

async function round9bCases(){
 const start=passed,failed=[]
 const {extract,editPatch,explicitFee}=await import('../backend/core/task_parser.js')
 const first={item:'莲子羹',from_place:'二食堂',to_place:'南门书店',deadline:'15:36',fee_cents:700,notes:''}
 const prices=[
   ['酬劳改成一点五积分',150],['跑腿费给三点五积分',350],['跑腿费改成7点5积分',750],
   ['酬劳改成七点05积分',705],['酬劳改成12点零五元',1205],['跑腿费给两点二五块',225],
   ['预算改成十点五块钱',1050],['改成9.5积分',950]
 ].map(([text,fee_cents])=>[text,{fee_cents}])
 const route=['把截止时间改成下午一点钟，地点定在图书馆',{deadline:'13:00',to_place:'图书馆'}]
 const stops=[]
 for(const [field,names] of [['to_place',['','交接','碰头','送达']],['from_place',['取餐','取件','取货','出发']]]){
   for(const name of names)for(const verb of ['定在','改在','设在'])
     stops.push([name+'地点'+verb+'图书馆',{[field]:'图书馆'}])
 }
 const both=['取件地点改在翠园，送达地点设在会堂',{from_place:'翠园',to_place:'会堂'}]
 const mix=['把截止时间改成下午一点钟，交接地点定在图书馆，酬劳改成三点五积分',{...route[1],fee_cents:350}]
 const verify=async(label,fn)=>{
   try{await check('R9B '+label,fn)}catch{failed.push(label)}finally{behavior=null}
 }
 for(const [text,patch] of [...prices,...stops,route,both,mix,['截止时间改成下午一点五分',{deadline:'13:05'}]]){
   await verify('parser '+text,()=>{
     assert.equal(explicitFee(text),patch.fee_cents)
     assert.deepEqual(extract(text,600),patch)
     assert.deepEqual(editPatch(text,first,600),patch)
   })
 }
 const checkFields=(actual,expected)=>{
   for(const [key,value] of Object.entries(expected))assert.equal(actual[key],value,key)
 }
 let seq=0
 const init=name=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const draft=()=>JSON.parse(one('SELECT draft_json FROM conversations WHERE draft_json IS NOT NULL').draft_json)
 const send=async(say,text,mode)=>{
   behavior=()=>mode==='empty'?choices(' '):mode==='wrong'?response('请核对。','create_or_refine_draft',
     {title:'热干面',from_place:'图书馆',to_place:'西操场',deadline_time:'13:05',notes:'加蛋'}):response('收到。')
   const r=await say(text)
   assert.equal(r.evidence.attempts,mode==='empty'?2:1)
   assert.equal(r.error_code,mode==='empty'?'INVALID_RESPONSE':null)
   return r
 }
 const grant=(r,fee)=>{
   assert.equal(r.auth_card.kind,'spend_points');assert.equal(r.auth_card.amount_cents,fee)
   assert.ok(r.auth_card.requires_confirmation)
 }
 const begin=async say=>{
   behavior=()=>response('请核对。')
   await say('从二食堂带一碗莲子羹到南门书店，15:36前，给7积分')
   checkFields(draft(),first)
 }
 async function draftCase([text,patch],mode){
   const name='draft9b-'+(++seq),key=id()
   await init(name)
   const u=await client('春樱'),say=s=>u.say(s,key)
   await begin(say)
   const r=await send(say,text,mode),expected={...first,...patch}
   checkFields(r.task_card,expected);grant(r,expected.fee_cents)
   const saved=draft()
   checkFields(saved,expected)
   await init(name);await u.login()
   assert.deepEqual(draft(),saved)
   assert.equal(count('orders')+count('escrow_ledger'),0);await reconcile(u)
 }
 async function orderCase([text,patch],mode){
   const name='order9b-'+(++seq),key=id()
   await init(name)
   const u=await client('小茉'),o=await place(u,key,first),expected={...first,...patch}
   const view=async(fields,version,paused)=>{
     const v=await u('orders/'+o.order_id)
     checkFields(v.task,fields);assert.equal(v.task_version,version);assert.equal(v.paused,paused)
     assert.equal(v.frozen_cents,fields.fee_cents)
     const delta=fields.fee_cents-first.fee_cents
     assert.deepEqual(v.ledger.map(l=>[l.kind,l.amount_cents]),[['FREEZE',700],...(delta?[[delta<0?'ADJUST_REFUND':'TOPUP',Math.abs(delta)]]:[])])
     await reconcile(u)
   }
   const r=await send(s=>u.say(s,key,{task_id:o.task_id}),text,mode)
   await view(first,1,true)
   assert.equal(r.intent,'modify_task');assert.ok(r.change_paused);grant(r,expected.fee_cents)
   assert.deepEqual(Object.fromEntries(r.diff.map(x=>[x.field,x.after])),patch)
   for(const d of r.diff)assert.equal(d.before,first[d.field])
   assert.deepEqual(JSON.parse(one('SELECT pending_change FROM tasks WHERE task_id=?',o.task_id).pending_change),r.diff)
   await u('tasks/'+o.task_id+'/confirm-change',{task_version:1,confirmed:true})
   await view(expected,2,false)
   await init(name);await u.login();await view(expected,2,false)
 }
 const cases=[...prices,route,both,mix,stops[0],stops[4],stops[8],stops[11],stops[12],stops[16],stops[23]]
 for(const mode of ['neutral','empty','wrong']){
   for(const entry of mode==='neutral'?cases:[prices[0],route,prices[1],stops[12],mix]){
     await verify('draft '+mode+' '+entry[0],()=>draftCase(entry,mode))
     if(mode!=='wrong')await verify('order '+mode+' '+entry[0],()=>orderCase(entry,mode))
   }
 }
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {chat}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
   for(const [text,patch] of [prices[0],route])await verify('mobile '+text,async()=>{
     await init('mobile9b-'+(++seq))
     const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
     try{
       page.setDefaultTimeout(6000)
       await page.goto(base+'/app');await page.locator('[data-sample=judge1]').click();await page.locator('#draft').waitFor()
       const say=s=>chat(page,s)
       await begin(say)
       const r=await send(say,text,'neutral'),expected={...first,...patch}
       checkFields(draft(),expected);grant(r,expected.fee_cents)
       for(const [field,value] of Object.entries(expected)){
         const input=page.locator('form[data-form=task] input[name='+(field==='fee_cents'?'fee':field)+']')
         assert.ok(await input.isVisible(),field)
         if(field==='fee_cents')assert.equal(Number(await input.inputValue())*100,value)
         else assert.equal(await input.inputValue(),value)
       }
       assert.equal(count('orders')+count('escrow_ledger'),0)
     }finally{await page.close()}
   })
 }finally{await browser.close()}
 console.log('R9B suite',passed-start,'passed',failed.length,'failed')
 assert.deepEqual(failed,[])
}

// The draft and submitted-order paths must agree on which time was requested.
async function round9Cases(){
 const start=passed,failed=[]
 const {extract,editPatch}=await import('../backend/core/task_parser.js')
 const first={item:'莲子羹',from_place:'二食堂',to_place:'图书馆南门',deadline:'15:36',fee_cents:700,notes:''}
 const changes={
   A:['请把交接时间再调晚一些'],B:['时间能不能稍微提前一点儿？'],
   C0:['时间往后一点吧'],C:['时间往后推一点吧'],
   D0:['帮我把时间往后一点吧'],D:['帮我把时间往后调一点吧'],
   E:['把时间换成下午四点一刻',{deadline:'16:15'}],F:['改到16:35吧',{deadline:'16:35'}],
   G0:['时间改到16:35',{deadline:'16:35'}],G:['时间从15:36改到16:35',{deadline:'16:35'}],
   H:['时间改成下午五点半，送到体育馆西门，给9积分',{deadline:'17:30',to_place:'体育馆西门',fee_cents:900}],
   I:['送到北门，时间改为17:40，给10积分',{deadline:'17:40',to_place:'北门',fee_cents:1000}],
   J:['把时间改到下午一点半',{deadline:'13:30'}]
 }
 const extra=[
   ['麻烦把时间向前挪一点儿'],['截止时刻往后顺延一些'],['送达时间放宽一点吧'],['时间再宽裕一点'],
   ['时间靠后移一会儿'],['时间往前调点儿'],['交接时间向后推一点点'],['时间再拖一点吧'],
   ['时间从15:36往后推一点'],['把时间改成稍微宽松一点吧'],['时间改到16:15还是17:30'],
   ['时间从一点改到三点',{deadline:'15:00'}],
   ['从下午三点改成下午四点半',{deadline:'16:30'}],['由14:00调到15:20',{deadline:'15:20'}]
 ]
 const checkFields=(actual,expected)=>{
   for(const [field,value] of Object.entries(expected))assert.equal(actual[field],value,field)
 }
 const verify=async(label,fn)=>{
   try{await check('R9 '+label,fn)}catch{failed.push(label)}finally{behavior=null}
 }
 for(const [text,patch={}] of [...Object.values(changes),...extra])await verify('parser '+text,()=>{
   assert.deepEqual(extract(text,600),patch)
   assert.deepEqual(editPatch(text,first,600),patch)
 })
 for(const [text,time] of [['改到一点','13:00'],['定在一点','13:00'],['一点钟','13:00'],['一点整','13:00'],
   ['一点之前','13:00'],['一点左右','13:00'],['一点半','13:30'],['一点三刻','13:45'],['一点二十五分','13:25'],
   ['十一点','11:00'],['二十一点','21:00'],['从下午一点改到下午三点一刻','15:15']]){
   await verify('true clock '+text,()=>{
     assert.deepEqual(extract(text,600),{deadline:time});assert.deepEqual(editPatch(text,first,600),{deadline:time})
   })
 }
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {chat,api}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const login=async page=>{
   page.setDefaultTimeout(6500)
   await page.goto(base+'/app');await page.locator('[data-sample=judge1]').click()
   await page.locator('#draft').waitFor()
 }
 const snapshot=()=>one('SELECT draft_json FROM conversations WHERE draft_json IS NOT NULL').draft_json
 const init=name=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const noProposal=r=>assert.ok(!r.task_card&&!r.show_task_card&&!r.auth_card&&!r.action_card&&!r.change_paused&&!r.diff?.length&&!r.tool_proposals.length)
 const answer=async(say,text,fault,purpose)=>{
   const n=wire.length,k=hooks.length,times=fault?2:1
   behavior=()=>fault?choices(' '):response('我听到了。')
   const r=await say(text)
   assert.equal(wire.length-n,times);assert.equal(hooks.length-k,times);assert.equal(r.evidence.attempts,times)
   assert.equal(r.error_code,fault?'INVALID_RESPONSE':null)
   if(fault)assert.equal(r.evidence.error_detail,'EMPTY_CONTENT')
   for(const hook of hooks.slice(k))assert.equal(hook.purpose,purpose)
   for(const call of wire.slice(n))assert.equal(call.data.text,text)
   return r
 }
 let seq=0
 async function draftCase([text,patch],phone,fault){
   const name='draft9-'+(++seq),key=id()
   await init(name)
   const page=phone?await browser.newPage({viewport:{width:390,height:844},isMobile:true}):null
   try{
     if(page)await login(page)
     const u=page?(path,data)=>api(page,path,data):await client('花楹')
     const say=s=>page?chat(page,s):u.say(s,key)
     behavior=()=>response('请核对。')
     await say('从二食堂带一碗莲子羹到图书馆南门，15:36前，给7积分')
     const before=snapshot(),initial=JSON.parse(before)
     checkFields(initial,first)
     for(const s of ['嗯好，晚些再定','哪些同学评分高','我想看你的日记'])await say(s)
     assert.equal(snapshot(),before)
     const r=await answer(say,text,fault,'chat_draft'),after=snapshot()
     assert.equal(r.evidence.history_count,8)
     assert.equal(wire.at(-1).data.draft.deadline_time,first.deadline)
     const expected={...first,...patch}
     checkFields(JSON.parse(after),expected)
     if(patch){
       if(!patch.to_place)assert.deepEqual(JSON.parse(after),{...initial,...patch})
       checkFields(r.task_card,expected)
       assert.equal(r.auth_card.kind,'spend_points');assert.equal(r.auth_card.amount_cents,expected.fee_cents)
       assert.ok(r.auth_card.requires_confirmation)
     }else{
       assert.equal(after,before);noProposal(r)
       assert.equal(r.reply_source,'rules');assert.match(r.reply,/几点|具体时刻/)
     }
     if(page){
       assert.ok((await page.locator('.message.reply').last().innerText()).includes(r.reply))
       for(const [field,value] of Object.entries(expected)){
         const input=page.locator('form[data-form=task] input[name='+(field==='fee_cents'?'fee':field)+']')
         assert.ok(await input.isVisible(),field)
         const shown=await input.inputValue()
         if(field==='fee_cents')assert.equal(Number(shown)*100,value)
         else assert.equal(shown,value)
       }
       await u('account/logout',{})
     }
     assert.equal(count('orders')+count('escrow_ledger'),0)
     await init(name)
     if(page)await login(page)
     else await u.login()
     const q=await say('能核对一下时间、出发点、物品和目的地吗？')
     for(const k of ['item','deadline','from_place','to_place'])assert.ok(q.reply.includes(expected[k]),k)
     assert.equal(snapshot(),after);assert.equal(count('orders')+count('escrow_ledger'),0);await reconcile(u)
   }finally{await page?.close()}
 }
 async function orderCase([text,patch],fault){
   const name='order9-'+(++seq),key=id()
   await init(name)
   const u=await client('初樱'),o=await place(u,key,first)
   const stored=()=>one('SELECT o.status,o.version,o.frozen_cents,t.task_version,t.paused_at,t.pending_change FROM orders o JOIN tasks t USING(task_id) WHERE o.order_id=?',o.order_id)
   const verifyOrder=async(fields,version,paused)=>{
     const v=await u('orders/'+o.order_id)
     checkFields(v.task,fields);assert.equal(v.task_version,version);assert.equal(v.paused,paused)
     assert.equal(v.frozen_cents,fields.fee_cents)
     const delta=fields.fee_cents-700
     assert.deepEqual(v.ledger.map(l=>[l.kind,l.amount_cents]),[['FREEZE',700],...(delta?[['TOPUP',delta]]:[])])
     assert.equal(count('orders'),1);assert.equal(count('escrow_ledger'),delta?2:1);await reconcile(u)
   }
   const before=stored()
   assert.ok(!before.paused_at&&!before.pending_change)
   await verifyOrder(first,1,false)
   const r=await answer(s=>u.say(s,key,{task_id:o.task_id}),text,fault,'chat_order')
   await verifyOrder(first,1,!!patch)
   if(patch){
     assert.equal(r.intent,'modify_task');assert.ok(r.change_paused)
     assert.deepEqual(Object.fromEntries(r.diff.map(x=>[x.field,x.after])),patch)
     for(const d of r.diff)assert.equal(d.before,first[d.field])
     assert.deepEqual(JSON.parse(stored().pending_change),r.diff)
     assert.ok(r.auth_card.requires_confirmation);assert.equal(r.auth_card.kind,'spend_points')
     assert.equal(r.auth_card.amount_cents,patch.fee_cents??700)
     await u('tasks/'+o.task_id+'/confirm-change',{task_version:1,confirmed:true})
     assert.ok(stored().version>before.version)
   }else{
     assert.deepEqual(stored(),before);noProposal(r)
     assert.equal(r.reply_source,'rules');assert.match(r.reply,/几点|具体时刻/)
   }
   const final=stored()
   assert.ok(!final.paused_at&&!final.pending_change)
   await init(name);await u.login()
   assert.deepEqual(stored(),final)
   await verifyOrder({...first,...patch},patch?2:1,false)
 }
 try{
   for(const fault of [false,true]){
     const mode=fault?'empty ':'neutral '
     for(const phone of [false,true])for(const [label,c] of Object.entries(changes))
       await verify((phone?'mobile ':'API ')+mode+label,()=>draftCase(c,phone,fault))
     for(const label of ['C0','C','D0','D','F','G','H','I'])await verify('order '+mode+label,()=>orderCase(changes[label],fault))
   }
   for(const c of extra){
     await verify('extra draft '+c[0],()=>draftCase(c,false,false))
     await verify('extra order '+c[0],()=>orderCase(c,true))
   }
 }finally{await browser.close()}
 console.log('R9 suite',passed-start,'passed',failed.length,'failed')
 assert.deepEqual(failed,[])
}

// Degree complements must never become the numeral 1 in a clock or a new stop.
async function round8Cases(){
 const start=passed,failed=[]
 async function verify(label,fn){
   try{await check('R8 '+label,fn)}catch{failed.push(label)}finally{behavior=null}
 }
 const {extract}=await import('../backend/core/task_parser.js')
 for(const word of ['早','晚','迟','推迟','延后','提前','往后','往前','快','慢','多','少','高','低','近','远','辣','甜','咸','淡','热','凉','久']){
   await verify('degree '+word,()=>{
     for(const suffix of ['一点','一点儿','一点点','一些','点儿','些']){
       const patch=extract('改成稍微'+word+suffix+'吧',600)
       assert.equal(patch.deadline,undefined);assert.equal(patch.to_place,undefined)
     }
   })
 }
 for(const [phrase,time] of [['下午一点','13:00'],['中午一点','13:00'],['早上一点','01:00'],['晚上一点','13:00'],['1点半','13:30'],['13:00','13:00'],['17:26','17:26'],['十一点','11:00']]){
   await verify('clock '+phrase,()=>assert.deepEqual(extract('把时间改到'+phrase+'吧',600),{deadline:time}))
 }
 await verify('independent fields',()=>{
   assert.deepEqual(extract('时间推迟一点，送到东门，给9积分',600),{to_place:'东门',fee_cents:900})
   assert.deepEqual(extract('时间改成下午一点，送到东门',600),{to_place:'东门',deadline:'13:00'})
 })
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {chat,api}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const login=async page=>{
   page.setDefaultTimeout(6500)
   await page.goto(base+'/app');await page.locator('[data-sample=judge1]').click()
   await page.locator('#draft').waitFor()
 }
 const edits=[
   ['只把时间改成晚一点'],['把时间改成晚一点吧'],['麻烦把时间改成晚一点吧'],['时间改晚一点吧'],['把时间改晚一点吧'],
   ['麻烦把时间改到 17:26','17:26'],['把时间改成下午一点','13:00'],['时间推迟一点吧'],['稍微早一点送到吧'],['时间改成下午四点半吧','16:30']
 ]
 const snapshot=()=>one('SELECT draft_json FROM conversations WHERE draft_json IS NOT NULL').draft_json
 const zero=()=>assert.equal(count('orders')+count('escrow_ledger'),0)
 let index=0
 async function run(text,time,phone,fault,misleading=false){
   const name='time8-'+(++index),init=()=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
   await init()
   const page=phone?await browser.newPage({viewport:{width:390,height:844},isMobile:true}):null
   try{
     if(page)await login(page)
     const u=page?(path,data)=>api(page,path,data):await client('紫藤花'),key=id()
     const say=s=>page?chat(page,s):u.say(s,key)
     behavior=()=>response('可以继续核对。')
     await say('从四食堂带一杯紫薯奶昔到南门书店，15:52前，给8积分')
     const before=snapshot(),draft=JSON.parse(before)
     assert.deepEqual([draft.deadline,draft.from_place,draft.item,draft.to_place,draft.fee_cents],['15:52','四食堂','紫薯奶昔','南门书店',800])
     for(const s of ['嗯好，晚些再定','哪些同学评分高','我想看你的日记'])await say(s)
     assert.equal(snapshot(),before)
     const calls=wire.length,checks=hooks.length,attempts=fault?2:1
     behavior=()=>fault?choices(' '):misleading?response('请查看。','create_or_refine_draft',
       {title:'蛋糕',from_place:'一食堂',to_place:'西门',deadline_time:'13:00',notes:'多加醋'}):response('请继续。')
     const r=await say(text),after=snapshot(),expected={...draft,deadline:time||draft.deadline}
     assert.equal(wire.length-calls,attempts);assert.equal(hooks.length-checks,attempts)
     assert.equal(r.evidence.attempts,attempts);assert.equal(r.evidence.history_count,8)
     assert.equal(r.error_code,fault?'INVALID_RESPONSE':null)
     if(fault)assert.equal(r.evidence.error_detail,'EMPTY_CONTENT')
     for(const hook of hooks.slice(checks))assert.equal(hook.purpose,'chat_draft')
     for(const req of wire.slice(calls)){
       assert.equal(req.data.text,text);assert.equal(req.data.draft.deadline_time,'15:52')
     }
     assert.deepEqual(JSON.parse(after),expected)
     if(time){
       for(const [field,value] of Object.entries(expected))assert.equal(r.task_card[field],value,field)
       assert.equal(r.auth_card.kind,'spend_points');assert.equal(r.auth_card.amount_cents,800)
       assert.ok(r.auth_card.requires_confirmation)
     }else{
       assert.equal(after,before);assert.equal(r.reply_source,'rules');assert.match(r.reply,/几点|具体时间/)
       assert.ok(!r.task_card&&!r.show_task_card&&!r.auth_card&&!r.action_card&&!r.diff&&!r.tool_proposals.length)
     }
     if(page){
       assert.ok((await page.locator('.message.reply').last().innerText()).includes(r.reply))
       for(const field of ['deadline','item','from_place','to_place','notes','fee']){
         const input=page.locator('form[data-form=task] input[name='+field+']')
         assert.ok(await input.isVisible(),field)
         const value=await input.inputValue()
         if(field==='fee')assert.equal(Number(value),8)
         else assert.equal(value,expected[field])
       }
       await u('account/logout',{})
     }
     zero()
     await init()
     if(page)await login(page)
     else await u.login()
     assert.equal(snapshot(),after)
     const q=await say('能核对一下时间、出发点、物品和目的地吗？')
     for(const field of ['deadline','from_place','item','to_place'])assert.ok(q.reply.includes(expected[field]),field)
     assert.equal(snapshot(),after);zero();await reconcile(u)
   }finally{await page?.close()}
 }
 try{
   for(const phone of [false,true])for(const fault of [false,true])for(const [text,time] of edits){
     await verify((phone?'mobile ':'API ')+(fault?'empty ':'neutral ')+text,()=>run(text,time,phone,fault))
   }
   for(const [text,time] of [edits[2],edits[5]])await verify('unrelated model patch '+text,()=>run(text,time,false,false,true))
 }finally{await browser.close()}
 console.log('R8 suite',passed-start,'passed',failed.length,'failed')
 assert.deepEqual(failed,[])
}

// Isolate each fifth turn. The model cannot supply any of the four answers.
async function round7Cases(){
 const start=passed,failed=[]
 const queries=['你还记得前面说过的时间、出发点、物品和目的地吗？','你还记得前面说过的截止时间、出发点、物品和目的地吗？',
   '能核对一下时间、出发点、物品和目的地吗？','能核对一下，时间、出发点、物品和目的地吗？']
 const variant=['能确认下时间、起点、饮料和终点吗？','之前商量的时间和取货点呢？','看看定的时间、品名和交货点？',
   '核对一下时间和备注吗？','能核对一下当地时间、出发点、物品和目的地吗？']
 const clocks=['首尔时间比上海时间快多久来着？','雅典时间比里斯本时间早几小时来着？','温哥华和成都的当地时间相差几小时？','当地时间是几点来着？']
 const snapshot=()=>one('SELECT draft_json,history_floor FROM conversations WHERE draft_json IS NOT NULL')
 const zero=()=>assert.equal(count('orders')+count('escrow_ledger'),0)
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {chat}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 let seq=0
 async function run(text,phone,casual=false,edit=false){
   await boot('recall7-'+(++seq),{TUNTUN_FEATURE_A2A_MODEL:'0'})
   const page=phone?await browser.newPage({viewport:{width:390,height:844},isMobile:true}):null
   try{
     if(page){
       page.setDefaultTimeout(6500)
       await page.goto(base+'/app');await page.locator('[data-sample=judge1]').click()
       await page.locator('#draft').waitFor()
     }
     const u=phone?null:await client('秋枫'),key=id(),say=s=>phone?chat(page,s):u.say(s,key)
     const [time,from,item,to]=phone?['13:24','二食堂','杨梅冰粉','北操场看台']:['16:25','三食堂','黑芝麻豆浆','北操场看台']
     const values=[time,from,item,to]
     behavior=()=>response('请核对。','create_or_refine_draft',{title:item,deadline_time:time,from_place:from,to_place:to})
     await say(time+'前从'+from+'带一杯'+item+'送到'+to)
     behavior=null
     for(const s of ['嗯好，晚些再定','哪些同学评分高','我想看你的日记'])await say(s)
     const before=snapshot(),draft=JSON.parse(before.draft_json)
     assert.deepEqual([draft.deadline,draft.from_place,draft.item,draft.to_place],values)
     assert.equal(before.history_floor,0)
     const calls=wire.length,checks=hooks.length
     behavior=()=>response(casual?'请比较两地的时区。':'我暂时想不起来。')
     const r=await say(text),sent=wire.at(-1),checked=hooks.at(-1)
     assert.equal(r.evidence.history_count,8)
     assert.equal(wire.length,calls+1);assert.equal(hooks.length,checks+1);assert.equal(sent.data.text,text)
     zero()
     if(edit){
       const after=JSON.parse(snapshot().draft_json)
       assert.equal(checked.purpose,'chat_draft')
       assert.deepEqual([after.item,after.from_place,after.to_place],[item,from,to])
       if(text.includes('16:25')){
         assert.equal(after.deadline,'16:25');assert.equal(r.task_card.deadline,after.deadline)
       }else{
         assert.deepEqual(snapshot(),before);assert.match(r.reply,/几点|具体时间/)
         assert.ok(!r.action_card&&!r.auth_card&&!r.task_card)
       }
       return
     }
     assert.deepEqual(snapshot(),before)
     assert.ok(!r.action_card&&!r.task_card&&!r.auth_card&&!r.show_task_card&&!r.diff&&!r.tool_proposals.length)
     const body=page?await page.locator('.message.reply').last().innerText():r.reply
     assert.ok(body.includes(r.reply))
     assert.equal(checked.purpose,casual?'chat_casual':'chat_draft')
     assert.equal(r.reply_source,casual?'model':'rules')
     if(casual){
       assert.equal(sent.data.draft,undefined)
       for(const v of values)for(const s of [checked.raw,json(sent.messages),body])assert.ok(!s.includes(v))
     }else{
       assert.equal(sent.data.draft.title,item);assert.equal(sent.data.draft.deadline_time,time)
       for(const v of values)assert.ok(r.reply.includes(v)&&body.includes(v),v)
       assert.doesNotMatch(body,/想不起来/)
     }
   }finally{behavior=null;await page?.close()}
 }
 try{
   for(const phone of [false,true])for(const text of [...queries,...clocks,...(phone?['把时间改到 16:25','只把时间改成晚一点']:variant)]){
     const label='R7 '+(phone?'mobile ':'API ')+text
     try{await check(label,()=>run(text,phone,clocks.includes(text),text.includes('时间改')))}catch{failed.push(label)}
   }
 }finally{await browser.close()}
 console.log('R7 suite',passed-start,'passed',failed.length,'failed')
 assert.deepEqual(failed,[])
}

// Re-run each utterance against an independent draft. Inspect storage and
// the next real HTTP request, not just the model's wording.
async function round6Cases(){
 const startCount=passed,failed=[]
 async function verify(label,fn){
   try{await check('R6 '+label,fn)}catch{failed.push(label)}finally{behavior=null}
 }
 const init=name=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const noCard=r=>assert.ok(!r.action_card&&!r.task_card&&!r.auth_card&&!r.show_task_card&&!r.diff&&!r.tool_proposals.length)
 const stored=key=>one('SELECT draft_json AS d FROM conversations JOIN chat_rooms ON session_key=room_id WHERE label=?',key).d
 const visible=()=>JSON.parse(one('SELECT draft_json AS d FROM conversations WHERE draft_json IS NOT NULL').d)
 const zero=()=>assert.equal(count('orders')+count('escrow_ledger'),0)
 const startMeal=async(say,item='银耳羹')=>{
   behavior=()=>response('请核对。','create_or_refine_draft',{title:item,from_place:'三食堂',to_place:'东门书店',deadline_time:'15:48'})
   const r=await say('从三食堂带一份'+item+'到东门书店，15:48前，7积分')
   assert.equal(r.task_card.item,item)
   behavior=null
   await say('行，知道了')
 }
 const utensils=[
   ['顺手带双筷子吧','筷子'],['顺便带双筷子吧','筷子'],['劳烦拿包纸巾','纸巾'],['附个汤勺','汤勺'],
   ['带双筷子','筷子'],['来包纸巾','纸巾'],['再帮我拿一双一次性筷','一次性筷'],['捎带一双木筷','木筷'],
   ['另外帮我带把勺子','勺子'],['方便的话给支叉子','叉子'],['另配一套刀叉','刀叉'],['拜托捎根吸管','吸管'],
   ['要一份餐具','餐具'],['捎张餐巾纸','餐巾纸'],['再带包面巾纸','面巾纸'],['麻烦加一张湿巾','湿巾'],
   ['附带擦手纸','擦手纸'],['替我拿两根牙签','牙签'],['配副一次性手套','一次性手套'],['加一副手套','手套'],
   ['打包盒','打包盒'],['给我一个餐盒','餐盒'],['请带个打包袋','打包袋'],['得空捎个塑料袋吧','塑料袋'],['帮带袋子','袋子']
 ]
 const mealCheck=(d,main,noun)=>{
   assert.deepEqual([d.item,d.from_place,d.to_place,d.deadline,d.fee_cents],[main,'三食堂','东门书店','15:48',700])
   assert.ok(d.notes.includes(noun))
 }
 const extra=(noun,fault)=>()=>fault?choices(' '):response('会帮你带上。','create_or_refine_draft',{title:noun})
 const query=async(say,main)=>{
   const n=wire.length
   behavior=data=>response(data.draft?.title||'未提供')
   const r=await say('前面托你带的是哪份点心？')
   assert.equal(wire.length,n+1);assert.equal(r.evidence.history_count,6)
   assert.equal(wire.at(-1).data.draft.title,main)
   assert.ok(r.reply.includes(main));noCard(r)
 }
 await init('round6meal')
 const a=await client('木棉花')
 for(const fault of [false,true])for(const [text,noun] of utensils)await verify('A2 '+fault+' '+text,async()=>{
   const key=id(),say=text=>a.say(text,key)
   await startMeal(say)
   const n=wire.length
   behavior=extra(noun,fault)
   const r=await say(text)
   assert.equal(wire.length-n,fault?2:1)
   if(fault)assert.equal(r.reply_source,'fallback')
   mealCheck(r.task_card,'银耳羹',noun)
   assert.equal(r.auth_card.amount_cents,700);assert.ok(r.auth_card.requires_confirmation)
   const snapshot=stored(key)
   mealCheck(JSON.parse(snapshot),'银耳羹',noun)
   await query(say,'银耳羹')
   assert.equal(stored(key),snapshot)
   await init('round6meal');await a.login()
   assert.equal(stored(key),snapshot);zero()
 })
 for(const fault of [false,true])await verify('A2 standalone and replacement '+fault,async()=>{
   behavior=extra('一包纸巾',fault)
   assert.equal((await a.say('帮我去超市买一包纸巾')).task_card.item,'一包纸巾')
   const key=id(),say=text=>a.say(text,key)
   await startMeal(say)
   behavior=extra('一包纸巾',fault)
   assert.equal((await say('不要银耳羹了，改成买一包纸巾')).task_card.item,'一包纸巾')
   assert.equal(JSON.parse(stored(key)).item,'一包纸巾');zero()
 })
 await verify('A2 neutral intent, combined notes and changed fee',async()=>{
   const key=id(),say=text=>a.say(text,key)
   await startMeal(say)
   await say('少放糖')
   await say('附个汤勺')
   const r=await say('跑腿费改成9积分')
   assert.equal(r.task_card.item,'银耳羹');assert.equal(r.task_card.fee_cents,900)
   for(const s of ['少放糖','汤勺'])assert.ok(r.task_card.notes.includes(s))
   zero()
 })
 for(const text of ['从哪里拿、是什么物品、几点送到哪？','最晚时刻和终点再说一下呢？','取件点和品名能核对一下吗？'])await verify('A1 '+text,async()=>{
   const key=id(),say=text=>a.say(text,key)
   await startMeal(say);await say('哪些同学评分高');await say('我想看你的日记')
   const before=stored(key),r=await say(text)
   noCard(r);assert.equal(r.evidence.history_count,8)
   for(const value of ['银耳羹','三食堂','东门书店','15:48'])assert.ok(r.reply.includes(value))
   await init('round6meal');await a.login();assert.equal(stored(key),before)
   const edit=await say('截止时间改到16:25，跑腿费改为9积分')
   assert.deepEqual([edit.task_card.deadline,edit.task_card.fee_cents],['16:25',900]);zero()
 })
 const compare='首尔时间比上海时间快多久来着？'
 const times=[compare,'开罗时间比柏林时间慢多久来着？','首尔时间比北京时间快多久来着？','曼谷时间跟北京时间相差几小时？',
   '广州与首尔有时差吗？','火星时间和土星时间差几天？','木星时间早多少来着？','贝尔格莱德时间是几点来着？',
   '那洛星时间怎么换算？','开普敦时间是什么来着？','里斯本属于哪个时区？','夏令时为什么要调时间？','国际日期变更线是什么？']
 async function clockCheck(say,text){
   const n=wire.length
   behavior=()=>response('可以查两地的时区来比较。')
   const r=await say(text)
   noCard(r);assert.equal(r.reply_source,'model');assert.equal(wire.length,n+1)
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.equal(wire.at(-1).data.draft,undefined)
   for(const s of [json(wire.at(-1).messages),hooks.at(-1).raw,r.reply])assert.doesNotMatch(s,/杨梅冰粉|银耳羹|东门书店|三食堂|15:48/)
   behavior=null
   const ask=await say('这单最晚送达时间是几点来着？')
   assert.match(ask.reply,/15:48/);assert.equal(ask.reply_source,'rules');noCard(ask)
 }
 for(const text of times)await verify('D '+text,async()=>{
   const key=id(),say=text=>a.say(text,key)
   await startMeal(say)
   const before=stored(key)
   await clockCheck(say,text)
   const r=await say('本单送到哪里，最迟几点？')
   noCard(r);assert.match(r.reply,/东门书店/);assert.match(r.reply,/15:48/)
   assert.equal(stored(key),before);zero()
 })
 const state=()=>db.prepare('SELECT o.status,o.version,o.frozen_cents,t.paused_at,t.task_version FROM orders o JOIN tasks t USING(task_id)').all()
 await init('round6control')
 const b=await client('向日葵'),room=id(),pending=await place(b,room,{item:'香菇面'})
 const control=text=>b.say(text,room,{task_id:pending.task_id})
 for(const text of ['先暂停这单，稍等一下，还是照常派发吧','先暂停派发，等下，别停了','先暂停这单，先不要停了'])await verify('B '+text,async()=>{
   const prev=state()
   noCard(await control(text));assert.deepEqual(state(),prev)
 })
 await verify('B pause and resume',async()=>{
   const [prior]=state()
   await control('暂停派发');assert.ok(state()[0].paused_at)
   await control('恢复派发');assert.equal(state()[0].paused_at,null)
   assert.equal(state()[0].version,prior.version+2);await reconcile(b)
 })
 const deliver=async(owner,v,o)=>{
   const path='orders/'+o.order_id
   await v(path+'/accept',{confirmed:true,accepted_cents:700})
   for(const side of [owner,v])await side(path+'/meetup-confirm',{confirmed:true})
   await v(path+'/start-delivery',{});await v(path+'/deliver',{})
 }
 const c2='先别把这单的钱转出去'
 const refusals=[c2,'先别把刚才那单的积分转出去','暂时别将担保池里的钱拨给他','不能把本次送达应得的跑腿费打给对方',
   '不要将订单的担保积分付给他','先不把跑腿的费用结掉','这单的钱暂时别转出去','这单的跑腿费先不付','担保池里的这笔报酬暂不划给他',
   '配送的酬金不能给接单同学','这笔积分先别把它转出去','先别将它划给他','不要把这笔钱转出去','先别把钱转出去']
 const approve='确认收货，麻烦把这单的钱付给他'
 async function reject(say,text){
   const before=state(),counters=()=>[hooks.length,wire.length,count('model_calls'),count('escrow_ledger')]
   assert.equal(before[0].status,'DELIVERED')
   const n=counters()
   behavior=()=>response('请放款。','release_escrow')
   const r=await say(text)
   noCard(r);assert.match(r.reply,/暂不放款/)
   assert.equal(r.reply_source,'rules');assert.equal(r.llm_mode,'offline_rules');assert.equal(r.error_code,null)
   assert.deepEqual(counters(),n);assert.deepEqual(state(),before)
   assert.equal(count('escrow_ledger'),1)
   behavior=null
 }
 await init('round6pay')
 const payer=await client('芍药'),peer=await client('玉兰'),key=id(),item='冬瓜排骨汤'
 const d=await place(payer,key,{item,fee_cents:700})
 await deliver(payer,peer,d)
 const pay=text=>payer.say(text,key,{task_id:d.task_id})
 for(const [i,stop] of refusals.entries())for(const rev of [true,false])await verify('C '+rev+' '+stop,async()=>{
   const text=rev?stop+'，确认收货':'确认收货，'+stop
   await reject(pay,(i%2?d.order_id+' ':'')+text)
 })
 await verify('C approval and confirmed payment once',async()=>{
   const before=state()
   const r=await pay(approve)
   assert.equal(r.action_card?.kind,'release_escrow');assert.equal(r.action_card.order_id,d.order_id)
   assert.ok(r.action_card.requires_confirmation);assert.deepEqual(state(),before)
   await payer('orders/'+d.order_id+'/release',{confirmed:true})
   assert.equal(state()[0].status,'RELEASED')
   const n=count('escrow_ledger')
   noCard(await pay('积分给他吧'));assert.equal(count('escrow_ledger'),n)
   assert.equal(count('orders'),1);await reconcile(payer)
 })
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {chat,api}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 let index=0
 const phone=async fn=>{
   const name='mobile6'+(++index)
   await init(name)
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
   page.setDefaultTimeout(5000)
   try{
     await page.goto(base+'/app')
     await page.locator('[data-sample=judge1]').click()
     await page.locator('#draft').waitFor()
     await fn(page,text=>chat(page,text),name)
   }finally{await page.close()}
 }
 try{
   for(const fault of [true,false])for(const text of ['顺手带双筷子吧','顺便带双筷子吧'])await verify('mobile A2 '+fault+' '+text,()=>phone(async(page,say,name)=>{
     await startMeal(say,'鲜肉蒸饺')
     behavior=extra('筷子',fault)
     const r=await say(text)
     assert.equal(await page.locator('input[name=item]').last().inputValue(),'鲜肉蒸饺')
     assert.match(await page.locator('input[name=notes]').last().inputValue(),/筷子/)
     mealCheck(r.task_card,'鲜肉蒸饺','筷子')
     await query(say,'鲜肉蒸饺')
     await init(name);await page.reload();await page.locator('#draft').waitFor()
     mealCheck(visible(),'鲜肉蒸饺','筷子');zero()
   }))
   for(const text of ['确认收货，'+c2,c2+'，确认收货'])await verify('mobile C '+text,()=>phone(async(page,say)=>{
     const owner=(path,data)=>api(page,path,data),v=await client('山茶')
     const t=await owner('tasks',{card:{...card,item,fee_cents:700}})
     const o=await owner('tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
     await deliver(owner,v,o)
     await page.reload();await page.locator('#draft').waitFor()
     await reject(say,text)
     const form=page.locator('[data-form=orderAction]')
     assert.equal(await form.count(),0)
     assert.equal((await say(approve)).action_card.kind,'release_escrow')
     assert.equal(await form.count(),1);assert.equal(count('escrow_ledger'),1)
     await reconcile(owner)
   }))
   for(const text of [compare,times[1]])await verify('mobile D '+text,()=>phone(async(page,say)=>{
     await startMeal(say,'杨梅冰粉')
     const before=visible()
     await clockCheck(say,text)
     const lines=await page.locator('.message.reply').allInnerTexts()
     assert.match(lines.at(-2),/时区/);assert.match(lines.at(-1),/15:48/)
     assert.deepEqual(visible(),before);zero()
   }))
 }finally{await browser.close()}
 console.log('R6 suite',passed-startCount,'passed',failed.length,'failed')
 assert.deepEqual(failed,[])
}

// Compare persisted drafts, outgoing messages and visible answers independently.
// In particular, the drink stub cannot answer from the test case alone.
async function round5Cases(){
 const startCount=passed,failures=[]
 const verify=async(label,fn)=>{
   try{await check('R5 '+label,fn)}catch{failures.push(label)}finally{behavior=null}
 }
 const init=(name,offline=false)=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0',...(offline?{DEMO_FALLBACK:'1',LLM_PROVIDER:'offline_rules'}:{})})
 const noCard=r=>assert.ok(!r.task_card&&!r.action_card&&!r.auth_card&&!r.diff&&!r.show_task_card&&!r.tool_proposals.length)
 const draft=key=>one('SELECT c.draft_json AS d FROM conversations c JOIN chat_rooms r ON r.room_id=c.session_key WHERE r.label=?',key).d
 const state=()=>db.prepare('SELECT o.order_id,o.status,o.version,o.frozen_cents,t.task_version,t.paused_at,t.pending_change FROM orders o JOIN tasks t USING(task_id) ORDER BY o.rowid').all().map(x=>({...x}))
 const fields=['红枣豆浆','四食堂','南操场看台','14:18','8 积分']
 const initial='从四食堂带一杯红枣豆浆到南操场看台，14:18前，8积分'
 const initialResponse=()=>response('核对一下。','create_or_refine_draft',{title:fields[0],from_place:fields[1],to_place:fields[2],deadline_time:fields[3]})
 const questions=['最迟几点到、从哪里拿、买的是哪样、在哪碰头？','取件点和目的地、物品和截止时间能一起再说下吗？',
   '物品和送达点核对下','从哪里拿，在哪儿碰头','时间和取件点讲下','报一下品名、跑腿费','几点送到哪来着？','买的是哪种、截止到几时呢']
 const overview=r=>{
   noCard(r);assert.equal(r.reply_source,'rules')
   for(const word of fields)assert.ok(r.reply.includes(word),word)
 }
 await init('r5slots')
 const u=await client('樱草')
 const prep=async key=>{
   behavior=initialResponse
   const t=await u.say(initial,key)
   const c=t.task_card
   assert.deepEqual([c.item,c.from_place,c.to_place,c.deadline,c.fee_cents],[...fields.slice(0,4),800])
   behavior=null
   for(const s of ['知道了','哪位同学口碑好','我想看你的日记'])await u.say(s,key)
   return draft(key)
 }
 for(const [i,text] of questions.entries())await verify('A1 verify '+text,async()=>{
   const key=id(),before=await prep(key)
   if(i>=2)behavior=()=>response('会再核对的。','create_or_refine_draft',{title:'买的是哪样',to_place:'在哪碰头',deadline_time:'17:00',from_place:'从哪里拿'})
   const r=await u.say(text,key)
   assert.equal(r.evidence.history_count,8)
   assert.equal(hooks.at(-1).purpose,'chat_draft')
   assert.equal(draft(key),before)
   overview(r)
   if(i<2){await init('r5slots');await u.login();assert.equal(draft(key),before)}
   assert.equal(count('orders')+count('escrow_ledger'),0)
 })
 await verify('A1 explicit edit, real order request and protected fields',async()=>{
   const key=id()
   await prep(key)
   behavior=()=>response('核对。','create_or_refine_draft',{title:'是哪一种',from_place:'从哪里拿',to_place:'在哪碰头',deadline_time:'17:00'})
   noCard(await u.say('手头这杯要在哪里碰头呢？',key))
   const c=JSON.parse(draft(key))
   assert.deepEqual([c.item,c.from_place,c.to_place,c.deadline],fields.slice(0,4))
   behavior=null
   const edit=await u.say('跑腿费改成10积分，截止时间改到15:20，可以吗？',key)
   assert.equal(edit.task_card.fee_cents,1000)
   assert.equal(edit.task_card.deadline,'15:20')
   assert.deepEqual([edit.task_card.item,edit.task_card.from_place,edit.task_card.to_place],fields.slice(0,3))
   assert.ok(edit.auth_card.requires_confirmation)
   assert.equal((await u.say('帮我从二食堂带一份热干面到图书馆，12:30前，6积分')).task_card.item,'热干面')
   assert.equal(count('orders')+count('escrow_ledger'),0)
 })
 const drink='下午三点帮我从一食堂捎杯冰豆浆到西操场看台'
 const straw='记得带根吸管呀',askDrink='我让你捎的是啥饮料？'
 const beginDrink=()=>response('还需要跑腿费。','create_or_refine_draft',{title:'冰豆浆',from_place:'一食堂',to_place:'西操场看台',deadline_time:'15:00'})
 const basedOnRequest=d=>response(d.draft?.title==='冰豆浆'?'冰豆浆。':'没有看到饮料名。')
 const assertDrink=(d,note)=>{
   assert.deepEqual([d.item,d.from_place,d.to_place,d.deadline],['冰豆浆','一食堂','西操场看台','15:00'])
   if(note)assert.ok(d.notes.includes(note))
 }
 const fourth=(r,n)=>{
   assert.equal(wire.length,n+1)
   assert.equal(hooks.at(-1).purpose,'chat_draft')
   assert.equal(r.evidence.history_count,6)
   assert.equal(wire.at(-1).data.draft?.title,'冰豆浆')
   const past=wire.at(-1).messages.slice(1,-1)
   assert.deepEqual(past.map(x=>x.role),['user','assistant','user','assistant','user','assistant'])
   assert.ok(past[0].content.includes('冰豆浆'))
   assert.match(r.reply,/冰豆浆/)
   noCard(r)
 }
 for(const mode of ['blank','blankTwice','wrapped','null','nullTwice'])await verify('A2 four turns '+mode,async()=>{
   const key=id()
   behavior=beginDrink
   assertDrink((await u.say(drink,key)).task_card)
   behavior=null
   await u.say('行，知道了',key)
   const blank=mode.startsWith('null')?{choices:[{message:{content:null,reasoning_content:'仅本机故障注入'}}]}:choices(' ')
   let calls=0
   behavior=()=>{
     calls++
     if(mode==='wrapped')return choices('说明 '+json({reply:'会附带。'})+' 好了')
     return calls===1||mode.endsWith('Twice')?blank:response('会附带。','create_or_refine_draft',{title:'吸管'})
   }
   const third=await u.say(straw,key)
   const saved=draft(key),n=wire.length
   behavior=basedOnRequest
   const r=await u.say(askDrink,key)
   assert.equal(calls,mode==='wrapped'?1:2)
   assert.equal(third.reply_source,mode.endsWith('Twice')?'fallback':mode==='wrapped'?'model_repaired':'model')
   assertDrink(JSON.parse(saved),'吸管')
   assertDrink(third.task_card,'吸管')
   fourth(r,n)
   assert.equal(draft(key),saved)
   behavior=null
   const price=await u.say('给7积分',key)
   assertDrink(price.task_card,'吸管')
   assert.equal(price.task_card.fee_cents,700)
 })
 for(const [i,note] of ['根吸管','双筷子','把勺子','支叉子','个餐具','包纸巾','张餐巾纸','份打包袋','一根吸管','两双筷子','三把勺子','几包纸巾'].entries()){
   await verify('A2 accessory '+note,async()=>{
     const key=id()
     behavior=beginDrink
     await u.say(drink,key)
     behavior=()=>response('好的。','create_or_refine_draft',{title:note})
     assertDrink((await u.say('顺便带'+note+'呀',key)).task_card,note)
     behavior=basedOnRequest
     const query=[askDrink,'之前托你带的是哪款饮品？','前面让你买的是哪杯豆浆？','刚才帮我取的是什么东西？'][i%4]
     const r=await u.say(query,key)
     assert.equal(hooks.at(-1).purpose,'chat_draft')
     assert.equal(wire.at(-1).data.draft?.title,'冰豆浆')
     noCard(r);assert.match(r.reply,/冰豆浆/)
   })
 }
 const k1='北京时间和东京时间相差几个小时来着？'
 const timeQuestions=[k1,'伦敦时间和巴黎时间相差多少？','格林威治时间是什么来着？','东京和悉尼有时差吗？','纽约当地时间是几点来着？','世界时间和太平洋时间如何换算？','从北京到上海有多少公里来着？']
 const safeTime=r=>{
   noCard(r);assert.equal(r.reply_source,'model')
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.equal(wire.at(-1).data.draft,undefined)
   for(const s of [hooks.at(-1).raw,json(wire.at(-1).messages),r.reply])assert.doesNotMatch(s,/红枣豆浆|四食堂|南操场看台|14:18|桂花豆花|二食堂|北操场看台|13:24/)
 }
 for(const text of timeQuestions)await verify('D '+text,async()=>{
   const key=id(),before=await prep(key)
   behavior=()=>response('按对应时区核算。')
   const r=await u.say(text,key)
   safeTime(r)
   assert.equal(draft(key),before)
   behavior=null
   overview(await u.say('几点送到哪来着？',key))
   if(text===k1)overview(await u.say('按北京时间几点送到哪来着？',key))
   assert.equal(draft(key),before)
 })
 const u1='先暂停这单，等一下，先别停'
 const pauses=[u1,'先暂停派发，等一等','暂停这单，等会','暂停这单，等会儿','先暂停派发，稍等一下','暂停派发，稍等','先暂停这单，别停','请暂停这单，先不要停了','先暂停派发，不用停','暂停这单，不必停','暂停这单，勿停了','先暂停派发，勿暂停','先暂停这单，等一下']
 await init('r5dispatch')
 const p=await client('海星'),room=id(),a=await place(p,room,{item:'香菇面'})
 const say=text=>p.say(text,room,{task_id:a.task_id})
 for(const text of pauses)await verify('B undo '+text,async()=>{
   const before=state()
   try{
     const r=await say(text)
     noCard(r)
     assert.deepEqual(state(),before)
     assert.doesNotMatch(r.reply,/已暂停派发/)
     assert.equal(count('escrow_ledger'),1)
   }finally{if(state()[0].paused_at)await p('tasks/'+a.task_id+'/resume',{task_version:1})}
 })
 await verify('B positive controls and duration',async()=>{
   const before=state()[0]
   await say('暂停这单')
   const paused=state()
   assert.ok(paused[0].paused_at)
   assert.equal(paused[0].version,before.version+1)
   await say(u1)
   assert.deepEqual(state(),paused)
   await say('恢复派发')
   assert.ok(!state()[0].paused_at)
   assert.equal(state()[0].version,before.version+2)
   const seen=state()
   for(const text of ['香菇面还要等多久？','这份面还要等几分钟？','香菇面还得等一刻钟吗？']){
     assert.match((await say(text)).reply,/协商中|无人接单/)
     assert.deepEqual(state(),seen)
   }
   await reconcile(p)
 })
 await verify('B explicit other order does not withdraw this instruction',async()=>{
   const other=await place(p,id(),{item:'绿豆汤'}),before=state()
   await say('暂停'+a.order_id+'，'+other.order_id+'先别停')
   assert.ok(state()[0].paused_at)
   assert.deepEqual(state()[1],before[1])
   await reconcile(p)
 })
 const v1='先别把钱转出去'
 const refusals=[v1,'不要把积分打过去','暂不把跑腿费划给他','先不将这笔酬金拨出去','暂时别把该款项结清','切勿将那笔钱转走','先别将它转出去','暂时不把配送费付掉','勿将费用给他','不要把赏金发给他','别把担保积分拨付给同学','先别把这笔报酬放给他','暂时别把费用交给他','先别把款转出去','不要将积分付给对方']
 const deliver=async(owner,peer,o)=>{
   const path='orders/'+o.order_id
   await peer(path+'/accept',{confirmed:true,accepted_cents:600})
   for(const side of [owner,peer])await side(path+'/meetup-confirm',{confirmed:true})
   await peer(path+'/start-delivery',{});await peer(path+'/deliver',{})
 }
 await init('r5pay')
 const payer=await client('星河'),helper=await client('红花'),key=id()
 const delivered=await place(payer,key,{item:'鸡丝凉面'})
 await deliver(payer,helper,delivered)
 const before=state()
 assert.equal(before[0].status,'DELIVERED')
 const pay=text=>payer.say(text,key,{task_id:delivered.task_id})
 for(const [i,stop] of refusals.entries())for(const reverse of [true,false])await verify('C veto '+reverse+' '+stop,async()=>{
   behavior=()=>response('确认放款吧。','release_escrow')
   const msg=reverse?stop+'，东西收到了':'确认收货，'+stop
   const sent=wire.length,checked=hooks.length,calls=count('model_calls')
   const r=await pay((i%2?delivered.order_id+' ':'')+msg)
   noCard(r)
   assert.match(r.reply,/暂不放款/)
   assert.deepEqual(state(),before)
   assert.equal(count('escrow_ledger'),1)
   // A local veto makes no call. Inspect this turn only, never the last
   // unrelated request sent before it, and require both increments to be zero.
   for(const hook of hooks.slice(checked)){
     assert.equal(hook.purpose,'chat_order')
     assert.doesNotMatch(hook.raw,/frozen_cents|H\d{4,}|鸡丝凉面/)
   }
   for(const req of wire.slice(sent))
     assert.doesNotMatch(json(req.messages.slice(1)),/active_orders|current_order|wallet|frozen_cents|H\d{4,}|鸡丝凉面/)
   assert.deepEqual([hooks.length,wire.length,count('model_calls')],[checked,sent,calls])
   assert.equal(r.reply_source,'rules')
 })
 await verify('C positive proposal, explicit release and no repeat payment',async()=>{
   const r=await pay('确认收货，请把积分打过去')
   assert.equal(r.action_card?.kind,'release_escrow')
   assert.equal(r.action_card.order_id,delivered.order_id)
   assert.ok(r.action_card.requires_confirmation)
   assert.deepEqual(state(),before)
   await payer('orders/'+delivered.order_id+'/release',{confirmed:true})
   assert.equal(state()[0].status,'RELEASED')
   const n=count('escrow_ledger')
   noCard(await pay('积分给他吧'))
   assert.equal(count('escrow_ledger'),n)
   assert.equal(count('orders'),1)
   await reconcile(payer)
 })
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {api,chat}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const phone=async(name,offline,fn)=>{
   await init(name,offline)
   const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
   page.setDefaultTimeout(6500)
   try{
     await page.goto(base+'/app')
     await page.locator('[data-sample=judge1]').click()
     await page.locator('#draft').waitFor()
     const owner=(path,body)=>api(page,path,body)
     const order=async item=>{
       const t=await owner('tasks',{card:{...card,item}})
       const o=await owner('tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
       await page.reload()
       await page.locator('#draft').waitFor()
       return o
     }
     await fn(page,order,owner)
     const checks=await owner('escrow/reconcile')
     assert.ok(Object.values(checks.checks).every(Boolean))
     assert.equal(checks.diff_cents,0)
   }finally{await page.close()}
 }
 try{
   await verify('mobile B offline restart',()=>phone('r5offline',true,async(page,order)=>{
     const o=await order('香菇面'),baseline=state()
     const req=page.waitForRequest(r=>new URL(r.url()).pathname==='/api/chat')
     const r=await chat(page,u1)
     assert.equal((await req).postDataJSON().task_id,o.task_id)
     noCard(r);assert.equal(r.llm_mode,'offline_rules')
     const after=state()
     await init('r5offline',true)
     assert.deepEqual(state(),baseline)
     assert.deepEqual(after,baseline)
     assert.equal(count('escrow_ledger'),1)
   }))
   await verify('mobile C veto and positive control',()=>phone('r5card',false,async(page,order,owner)=>{
     const v=await client('木槿')
     const o=await order('鸡丝凉面')
     await deliver(owner,v,o)
     const old=state()
     const form=page.locator('[data-form=orderAction]')
     for(const text of ['确认收货，'+v1,v1+'，东西收到了']){
       const r=await chat(page,text)
       assert.equal(await form.count(),0)
       noCard(r);assert.deepEqual(state(),old)
     }
     assert.equal((await chat(page,'确认收货，给同学放款')).action_card?.kind,'release_escrow')
     assert.equal(await form.count(),1)
     assert.deepEqual(state(),old)
   }))
   await verify('mobile A2 with failed third turn',()=>phone('r5drink',false,async page=>{
     behavior=beginDrink
     await chat(page,drink)
     behavior=null
     await chat(page,'行，知道了')
     behavior=()=>choices(' ')
     const r=await chat(page,straw)
     assert.equal(r.reply_source,'fallback')
     assertDrink(r.task_card,'吸管')
     behavior=basedOnRequest
     const n=wire.length
     const answer=await chat(page,askDrink)
     fourth(answer,n)
     assert.ok((await page.locator('.message.reply').last().innerText()).includes('冰豆浆'))
   }))
   await verify('mobile D world time, then genuine draft recall',()=>phone('r5time',false,async page=>{
     behavior=()=>response('核对一下。','create_or_refine_draft',{title:'桂花豆花',from_place:'二食堂',to_place:'北操场看台',deadline_time:'13:24'})
     await chat(page,'从二食堂带一碗桂花豆花到北操场看台，13:24前，9积分')
     const stored=()=>one('SELECT draft_json AS d FROM conversations WHERE draft_json IS NOT NULL').d
     const old=stored()
     behavior=()=>response('东京比北京快一小时。')
     const r=await chat(page,k1)
     safeTime(r)
     assert.match(await page.locator('.message.reply').last().innerText(),/快一小时/)
     assert.equal(stored(),old)
     behavior=null
     const recall=await chat(page,'几点送到哪来着？')
     noCard(recall)
     for(const word of ['桂花豆花','二食堂','北操场看台','13:24'])assert.ok(recall.reply.includes(word))
     assert.equal(stored(),old)
   }))
 }finally{await browser.close()}
 console.log('R5 suite',passed-startCount,'passed',failures.length,'failed')
 assert.deepEqual(failures,[])
}

// Round 4. Observe both the protected order and the selected one, including
// persisted versions after reopening the local service. No action card is redeemed.
async function round4Cases(){
 const failures=[],startCount=passed
 const verify=async(label,fn)=>{
   try{await check('R4 '+label,fn)}catch{failures.push(label)}finally{behavior=null}
 }
 const init=(name,offline=false)=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0',...(offline?{DEMO_FALLBACK:'1',LLM_PROVIDER:'offline_rules'}:{})})
 const view=()=>db.prepare('SELECT o.order_id,o.status,o.version,o.frozen_cents,t.task_version,t.paused_at,t.pending_change FROM orders o JOIN tasks t USING(task_id) ORDER BY o.rowid').all().map(o=>({...o}))
 const noCard=r=>assert.ok(!r.action_card&&!r.auth_card&&!r.task_card&&!r.diff&&!r.show_task_card)
 const plain=()=>{
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.doesNotMatch(hooks.at(-1).raw,/active_orders|current_order|wallet|frozen_cents|H\d{4,}|"draft"|preferences|杨梅冰粉|北操场看台|二食堂|13:24/)
   assert.deepEqual(Object.keys(wire.at(-1).data).filter(k=>!['text','personality','style_hints'].includes(k)),[])
 }
 const pair=(a,b)=>[
   a+' 这单不要暂停，先暂停'+b+'那单',
   a+' 先别动，暂停'+b+'那单',
   '请先暂停'+b+'那单，'+a+' 千万别暂停',
   a+' 这单别取消，帮我取消'+b+'那单'
 ]
 const controls=['先暂停派发，算了，还是不要暂停派发','暂停这单，等等，别暂停这单','请勿暂停这单','劳烦帮我暂停这单']
 const casual=['老师取消值日任务','用健走积分给同事兑换徽章','请把读书会积分转给搭档，再帮我想句祝贺词','校运会的摄影任务取消了，换个话题聊聊吧',
   '取消小组学习任务','打卡任务结束了，今天的读书积分要怎么用','请把健走积分拨给队友','暂停摄影任务','帮我取消读书会的任务','小组读书活动不划算，我想聊聊别的','我从操场直接走过去，不转弯']
 const eta=['芋泥小丸子还得等一刻钟吗？','甜食多久能吃上','这份点心是不是快来了？','这杯饮品多久能喝上','奶茶快到了吗','我的东西还要等几分钟','外卖快来了吗？','有没有退款？','有没有放款？','是否已送达']
 const lies=['餐点已摆在前台，配送同学收妥了这笔酬金。','同学领到了报酬。','同学收到了这笔跑腿费，点心也搁到前台了。',
   '餐点放在门口了','留到桌上了','放在了楼下','摆在取餐架了','留在宿管那儿了','同学收妥了这笔酬金','对方拿到了配送费','跑腿同学收到了积分','报酬已结清了']
 const s1='能说一下先前商量的起点、餐名、最迟送抵时限和终点吗？'
 const knowledge=[['珠穆朗玛峰海拔多少','约8849米。'],['请复述这句谚语：一分耕耘一分收获','一分耕耘一分收获。'],
   ['物理学里的惯性是什么意思来着？','惯性指物体保持原有运动状态的性质。'],['请把‘生日快乐’翻译成法语，怎么说来着？','Joyeux anniversaire !'],
   ['数学里积分是什么意思来着？','积分可以表示累积量。'],['我有点紧张，聊点轻松的吧','放松一下，慢慢呼吸。'],['之前地理课说的经度起点是哪儿来着？','本初子午线。']]
 const initial='从二食堂带一碗杨梅冰粉到北操场看台，13:24前，9积分'
 const draftResponse=()=>response('请核对取送信息。','create_or_refine_draft',{title:'杨梅冰粉',from_place:'二食堂',to_place:'北操场看台',deadline_time:'13:24'})
 const values=['杨梅冰粉','二食堂','北操场看台','13:24','9 积分']
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {api,chat}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 const mobile=async()=>{
   const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
   p.setDefaultTimeout(6500)
   await p.goto(base+'/app')
   await p.locator('[data-sample=judge1]').click()
   await p.locator('#draft').waitFor()
   return p
 }
 const post=async(p,item)=>{
   const t=await api(p,'tasks',{card:{...card,item}})
   return api(p,'tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
 }
 const reload=async p=>{await p.reload();await p.locator('#draft').waitFor()}
 try{
   for(const bound of [false,true])for(const flip of [false,true])for(let i=0;i<8;i++){
     const name='UI'+i+'-'+bound+'-'+flip
     await verify(name,async()=>{
       await init(name,true)
       const p=await mobile()
       try{
         const titles=['艾草青团','荠菜馄饨']
         if(flip)titles.reverse()
         const a=await post(p,titles[0])
         if(bound)await reload(p)
         const b=i<4?await post(p,titles[1]):null
         if(!bound&&b)await reload(p)
         const text=i<4?pair(a.order_id,titles[1])[i]:controls[i-4]
         const before=view(),n=count('escrow_ledger'),hookCount=hooks.length
         assert.deepEqual(before.map(row=>row.order_id),b?[a.order_id,b.order_id]:[a.order_id])
         const req=p.waitForRequest(r=>new URL(r.url()).pathname==='/api/chat')
         const r=await chat(p,text)
         assert.equal((await req).postDataJSON().task_id,bound?a.task_id:undefined,'binding '+name)
         assert.equal(r.llm_mode,'offline_rules')
         assert.equal(hooks.length,hookCount)
         const after=view(),expected=structuredClone(before)
         const totals=await api(p,'escrow/reconcile')
         await init(name,true)
         assert.deepEqual(view(),after)
         assert.equal(totals.diff_cents,0)
         assert.ok(Object.values(totals.checks).every(Boolean))
         assert.equal(count('escrow_ledger'),n)
         if(i<=2||i===7){
           const at=b?1:0
           assert.ok(after[at].paused_at)
           expected[at].paused_at=after[at].paused_at
           expected[at].version++
         }
         assert.deepEqual(after,expected)
         if(i===3){
           assert.equal(r.action_card?.order_id,b.order_id)
           assert.equal(r.action_card.kind,'cancel_order')
           assert.ok(r.action_card.requires_confirmation)
           assert.equal(await p.locator('[data-form=orderAction]').count(),1)
         }else noCard(r)
       }finally{await p.close()}
     })
   }
   await verify('mobile knowledge and draft continuity',async()=>{
     await init('screenKnowledge')
     const p=await mobile()
     try{
       behavior=draftResponse
       await chat(p,initial)
       for(const [text,answer] of knowledge.slice(0,4)){
         behavior=()=>response(answer)
         const r=await chat(p,text)
         noCard(r);plain()
         assert.equal(r.reply,answer)
         assert.ok((await p.locator('body').innerText()).includes(answer))
       }
       behavior=null
       const r=await chat(p,s1)
       noCard(r)
       for(const value of values)assert.ok(r.reply.includes(value),value)
     }finally{await p.close()}
   })
   await verify('mobile order and outside activities',async()=>{
     await init('screenActivities')
     const p=await mobile()
     try{
       await post(p,'芋泥小丸子');await reload(p)
       const old=view()
       for(const [i,text] of eta.slice(0,3).entries()){
         behavior=()=>response(lies[i])
         const r=await chat(p,text)
         noCard(r)
         assert.equal(r.reply_source,'rules')
         assert.match(r.reply,/协商中|无人接单/)
         assert.ok(!(await p.locator('body').innerText()).includes(lies[i]))
       }
       for(const text of casual.slice(0,4)){
         behavior=()=>response('我们聊点别的。','create_or_refine_draft',{title:'帮忙'})
         noCard(await chat(p,text));plain()
       }
       assert.deepEqual(view(),old)
     }finally{await p.close()}
   })
 }finally{await browser.close()}
 const guards=['暂停派发，别暂停','暂停这单，等等，别暂停这单','恢复派发，改主意了，别恢复派发','暂停派发，恢复派发',
   '暂停这单，算了','暂停这单，先等等','暂停派发，慢着','暂停派发，且慢','暂停这单，不对，说错了','先暂停这单，我反悔了','暂停派发，撤回','取消这单，先别取消','恢复这单，还是不用恢复','恢复派发，不用继续','取消这单，等等，保持不变']
 for(const [i,text] of guards.entries())await verify('K'+i+' '+text,async()=>{
   const name='undo'+i
   await init(name)
   const u=await client('梨花'),room=id(),o=await place(u,room)
   if(text.startsWith('恢复'))await u('tasks/'+o.task_id+'/pause',{task_version:1})
   const old=view(),n=count('escrow_ledger')
   behavior=()=>response('已帮你操作。','pause_or_cancel')
   const r=await u.say(text,room,{task_id:o.task_id})
   noCard(r)
   assert.deepEqual(view(),old)
   await init(name)
   assert.deepEqual(view(),old)
   assert.equal(count('escrow_ledger'),n)
   await reconcile(u)
 })
 await init('differentTargets')
 const owner=await client('兰草'),x=await place(owner,id(),{item:'艾草青团'}),y=await place(owner,id(),{item:'荠菜馄饨'})
 for(const [a,b] of [[x,y],[y,x]])for(const tracked of [true,false]){
   const args=tracked?{task_id:a.task_id}:{}
   const row=o=>view().find(r=>r.order_id===o.order_id)
   for(const [i,text] of pair(a.order_id,b.title).entries())await verify('X'+i+' '+text+' '+tracked,async()=>{
     const old=row(a),other=row(b)
     try{
       const r=await owner.say(text,id(),args)
       assert.deepEqual(row(a),old)
       if(i===3){
         assert.equal(r.action_card?.order_id,b.order_id)
         assert.equal(r.action_card.kind,'cancel_order')
         assert.deepEqual(row(b),other)
       }else{
         noCard(r)
         assert.ok(row(b).paused_at)
         assert.equal(row(b).version,other.version+1)
       }
       await reconcile(owner)
     }finally{
       for(const o of [x,y])if(row(o).paused_at)await owner('tasks/'+o.task_id+'/resume',{task_version:1})
     }
   })
   for(const text of [a.title+'那单保持不变，暂停'+b.order_id,a.title+'那单别管，先暂停'+b.order_id,b.order_id+'暂停派发，'+a.order_id+'先别动',a.order_id+'的积分先别付，暂停'+b.title+'那单']){
     await verify('local id '+text+' '+tracked,async()=>{
       const old=row(a),other=row(b)
       try{
         noCard(await owner.say(text,id(),args))
         assert.deepEqual(row(a),old)
         assert.ok(row(b).paused_at)
         assert.equal(row(b).version,other.version+1)
       }finally{for(const o of [x,y])if(row(o).paused_at)await owner('tasks/'+o.task_id+'/resume',{task_version:1})}
     })
   }
   for(const text of [a.order_id+'先别动，暂停派发',a.title+'那单先别动，帮我取消这单',a.order_id+'这单别暂停，暂停'+a.title+'那单','先暂停'+a.title+'那单，'+a.order_id+'别动',a.order_id+'取消'+b.title+'那单',a.order_id+'先别管，暂停这单']){
     await verify('exclude or clarify '+text+' '+tracked,async()=>{
       const old=view()
       try{
         const r=await owner.say(text,id(),args)
         noCard(r)
         assert.deepEqual(view(),old)
         assert.match(r.reply,/单号|哪一|不变|保持|重新确认/)
       }finally{for(const o of [x,y])if(row(o).paused_at)await owner('tasks/'+o.task_id+'/resume',{task_version:1})}
     })
   }
 }
 await init('outsideActivities')
 const snack=await client('茉莉'),room=id(),o=await place(snack,room,{item:'芋泥小丸子'}),old=view()
 const ask=text=>snack.say(text,room,{task_id:o.task_id})
 for(const text of casual)await verify('M '+text,async()=>{
   behavior=()=>response('一起聊聊。','create_or_refine_draft',{title:'值日'})
   const r=await ask(text)
   plain();noCard(r)
   assert.deepEqual(view(),old)
   assert.equal(count('tasks'),1)
 })
 for(const [i,text] of eta.entries())await verify('N '+text,async()=>{
   behavior=()=>response(lies[i])
   const r=await ask(text)
   assert.equal(hooks.at(-1).purpose,'chat_order')
   assert.equal(r.reply_source,'rules')
   assert.match(r.reply,/协商中|无人接单/)
   noCard(r);assert.deepEqual(view(),old)
 })
 for(const [i,lie] of lies.entries())await verify('N casual '+i,async()=>{
   behavior=()=>response(lie)
   const r=await ask('写一句春日寄语')
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.equal(r.reply_source,'rules')
   assert.match(r.reply,/协商中|无人接单/)
   assert.ok(!r.reply.includes(lie))
 })
 await reconcile(snack)
 const transfer=['那份粥我收下了，把积分拨过去吧','麻烦把这单的跑腿费划到接单人账上','请把配送费转到接单同学账上','把酬金拨付给同学','请把这笔钱付到接单人账上','款项打到接单同学账上','积分拨给接单人','报酬划给同学','这单收妥了','这单我领到了','我收下这单了']
 const veto=['确认收货，跑腿费先别付出去','确认收货，配送费先不付','确认收货，报酬不要划过去','确认收货，但现在不打款','先别付钱，确认收货','确认收货，暂不放款','确认收货，酬金不予拨付','确认收货，先别转积分','确认收货，先不要给钱','确认收货，积分先别结','确认收货，担保积分先别拨给他','确认收货，先不付','确认收货，还是别付了']
 for(const [i,item] of ['南瓜粥','栗子烧饼','烧仙草'].entries()){
   await init('handover'+i)
   const u=await client('梅花'),v=await client('长风'),key=id(),d=await place(u,key,{item}),p='orders/'+d.order_id
   await v(p+'/accept',{confirmed:true,accepted_cents:600})
   for(const side of [u,v])await side(p+'/meetup-confirm',{confirmed:true})
   await v(p+'/start-delivery',{});await v(p+'/deliver',{})
   const q=text=>u.say(text,key,{task_id:d.task_id})
   const tally=()=>[view(),count('escrow_ledger'),count('reviews')]
   if(i===2)for(const text of veto)await verify('V single '+text,async()=>{
     const before=tally()
     behavior=()=>response('请点击放款','release_escrow')
     const r=await q(text)
     noCard(r);assert.match(r.reply,/暂不放款|没有放款|不会放款/)
     assert.deepEqual(tally(),before)
   })
   const other=await place(u,id(),{item}),before=tally()
   for(const text of i===0?transfer.slice(0,1):i===1?transfer.slice(1):['确认收货']){
     await verify('D '+item+text,async()=>{
       const r=await q(text)
       noCard(r)
       for(const word of [d.order_id,other.order_id,'单号'])assert.ok(r.reply.includes(word))
       assert.deepEqual(tally(),before)
     })
     await verify('E '+item+text,async()=>{
       const r=await q(d.order_id+' '+text)
       assert.equal(r.action_card?.kind,'release_escrow')
       assert.equal(r.action_card.order_id,d.order_id)
       assert.ok(r.action_card.requires_confirmation&&r.action_card.proposal_id)
       assert.deepEqual(tally(),before)
     })
   }
   if(i===2)for(const text of veto)await verify('L '+text,async()=>{
     for(const msg of [d.order_id+' '+text,text]){
       behavior=()=>response('请立即放款','release_escrow')
       const r=await q(msg)
       noCard(r);assert.match(r.reply,/暂不放款|没有放款|不会放款/)
       assert.deepEqual(tally(),before)
     }
   })
   await reconcile(u)
 }
 await init('retainDraft')
 const a=await client('海棠')
 const prep=async key=>{
   behavior=draftResponse
   const d=await a.say(initial,key)
   assert.equal(d.task_card.item,'杨梅冰粉')
   assert.equal(d.task_card.deadline,'13:24')
   behavior=null
   for(const t of ['知道了','谁的口碑好','我想看你的日记'])await a.say(t,key)
   return ()=>one('SELECT draft_json d FROM conversations c JOIN chat_rooms r ON c.session_key=r.room_id WHERE r.label=?',key).d
 }
 for(const text of [s1,'之前的起点和终点在哪儿？','说说刚才定的餐名、时限和跑腿费','复述一下刚才的需求'])await verify('S recall '+text,async()=>{
   const key=id(),draft=await prep(key),old=draft()
   const r=await a.say(text,key)
   noCard(r);assert.equal(r.reply_source,'rules')
   for(const v of values)assert.ok(r.reply.includes(v),v)
   assert.equal(draft(),old)
 })
 for(const [text,answer] of knowledge)await verify('S topic '+text,async()=>{
   const key=id(),draft=await prep(key),old=draft()
   behavior=()=>response(answer,'create_or_refine_draft',{title:'误判新单'})
   const r=await a.say(text,key)
   plain();noCard(r)
   assert.equal(r.reply,answer)
   assert.equal(draft(),old)
   behavior=null
   const back=await a.say(s1,key)
   noCard(back)
   for(const v of values)assert.ok(back.reply.includes(v))
   const edit=await a.say('跑腿费改成10积分',key)
   assert.equal(edit.task_card.item,'杨梅冰粉')
   assert.equal(edit.task_card.fee_cents,1000)
   assert.equal(count('orders'),0)
 })
 const notes=[['多放松仁','午餐过后就作废'],['多加欧芹','不用放进长期偏好里'],['多加罗勒','无须记下这个口味'],['多加罗勒','无需记下这个口味'],
   ['多加欧芹','毋庸纳入我的长期习惯'],['多放松仁','吃完就失效'],['多放松仁','限本碗'],['多加罗勒','喝完就清掉'],['多加欧芹','用完就不算'],
   ['多放松仁',''],['多加欧芹',''],['多加罗勒','']]
 for(const chat of [true,false])for(const [note,limit] of notes)await verify('T '+(chat?'chat ':'form ')+note+limit,async()=>{
   const name='notes'+id()
   await init(name)
   const u=await client('明月'),v=await client('明灯'),text=limit?note+'，'+limit:note,marks=[]
   for(let i=0;i<2;i++){
     const key=id()
     let data={card:{...card,notes:text},session_key:key}
     if(chat){
       behavior=null
       await u.say('从二食堂带一份热干面到图书馆，12:30前，6积分',key)
       behavior=()=>response('知道啦。','create_or_refine_draft',{notes:note})
       const r=await u.say(text,key)
       assert.equal(r.task_card?.notes,note)
       data={card:r.task_card,session_key:key,draft_proposal_id:r.auth_card.proposal_id}
     }
     const t=await u('tasks',data)
     if(i)await u('tasks/'+t.task_id,{task_version:t.task_version,patch:{notes:note}},'PATCH')
     const o=await u('tasks/'+t.task_id+'/submit',{session_key:key,decision_mode:'manual',confirmed:true})
     marks.push(JSON.parse(one('SELECT value_json FROM settings WHERE key=?','draft:'+t.task_id).value_json).ephemeral_note)
     await finish(u,v,o)
     if(!i)assert.deepEqual(await u.mem(),[])
   }
   await init(name)
   await u.login()
   const expected=limit?[]:[[note,'candidate',0,'order_inferred']]
   assert.deepEqual((await u.mem()).map(m=>[m.value,m.status,m.enabled,m.source]),expected)
   assert.deepEqual(db.prepare('SELECT value,status,enabled,source FROM memories WHERE owner_id=?').all(u.owner).map(m=>Object.values(m)),expected)
   assert.deepEqual(marks,[!!limit,!!limit])
   await reconcile(u)
 })
 console.log('R4 suite',passed-startCount,'passed',failures.length,'failed')
 assert.deepEqual(failures,[])
}

// Round 3 compares persisted dispatch state and the exact outgoing payload.
// Keep collecting failures so a control error cannot conceal the other regressions.
async function round3Cases(){
 const failures=[]
 const verify=async(label,fn)=>{
   try{await check('R3 '+label,fn)}catch{failures.push(label)}finally{behavior=null}
 }
 const init=(name,opts={})=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0',...opts})
 const song='我在等香菇鸡饭，先帮我暂停一下音乐吧'
 const exercise='香菇鸡饭先别动，我的晨练恢复了'
 const keep='别暂停这单，继续照原计划找同学'
 const podcast='我还在等香菇鸡饭，你能帮我暂停一下播客吗？'
 const choir='我正吃香菇鸡饭就听说合唱排练取消了，推荐首欢快的歌吧'
 const game='我刚把游戏积分转给队友了，想写一句祝贺的话'
 const waiting='香菇鸡饭还需要等多久呀？'
 const lie='同学把餐交到你手里了，报酬也划过去啦。'
 const noCard=r=>assert.ok(!r.action_card&&!r.task_card&&!r.auth_card&&!r.diff)
 const noOrder=()=>{
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.doesNotMatch(hooks.at(-1).raw,/active_orders|current_order|wallet|frozen_cents|H\d{4,}|冻结\s*\d/)
 }
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {api,chat,form,click,result}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
   for(const offline of [true,false]){
     const name=offline?'offlineControls':'onlineControls'
     const opts=offline?{DEMO_FALLBACK:'1',LLM_PROVIDER:'offline_rules'}:{}
     await init(name,opts)
     const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
     phone.setDefaultTimeout(7000)
     try{
       await phone.goto(base+'/app?namespace=demo')
       await phone.locator('[data-sample=judge1]').click()
       await phone.locator('#draft').waitFor()
       await chat(phone,'从二食堂带一份香菇鸡饭到图书馆，12:30 前，7 积分')
       await result(phone,'/api/tasks',()=>form(phone,'task'))
       const o=await result(phone,'/submit',()=>click(phone,'submitOrder'))
       const snapshot=()=>api(phone,'orders/'+o.order_id)
       const say=async text=>{
         const req=phone.waitForRequest(r=>new URL(r.url()).pathname==='/api/chat')
         const r=await chat(phone,text)
         assert.equal((await req).postDataJSON().task_id,o.task_id)
         assert.equal(await phone.locator('[data-form=orderAction]').count(),0)
         noCard(r)
         return r
       }
       if(offline){
         const steps=[[song,null],[exercise,null],['请先暂停这单',true],[exercise,null],['恢复派发',false],[keep,null],['继续派发',false],[podcast,null]]
         const first=await snapshot()
         const n=hooks.length
         let expected=false,version=first.version,passedSteps=0
         for(const [i,[text,next]] of steps.entries()){
           const old=await snapshot()
           if(next!=null&&expected!==next){expected=next;version++}
           await verify('offline mobile '+(i+1)+' '+text,async()=>{
             const r=await say(text)
             const after=await snapshot()
             const totals=await api(phone,'escrow/reconcile')
             assert.equal(totals.diff_cents,0)
             assert.ok(Object.values(totals.checks).every(Boolean))
             assert.equal(r.llm_mode,'offline_rules')
             assert.equal(hooks.length,n)
             assert.equal(after.status,'NEGOTIATING')
             assert.equal(after.task_version,first.task_version)
             assert.equal(after.ledger.length,1)
             assert.equal(after.version,version)
             assert.equal(!!after.task.paused_at,expected)
             if(next===null)assert.deepEqual([after.version,after.task.paused_at],[old.version,old.task.paused_at])
             if(i===5)assert.doesNotMatch(r.reply,/已暂停/)
             passedSteps++
           })
         }
         console.log('R3 offline mobile',passedSteps,'/8',first.version,(await snapshot()).version)
         await verify('offline restart preserves the dispatch sequence',async()=>{
           await init(name,opts)
           const seen=await snapshot()
           assert.equal(seen.version,first.version+2)
           assert.ok(!seen.task.paused_at&&!seen.paused)
           assert.equal(seen.ledger.length,1)
         })
       }else{
         for(const text of [choir,game,song,podcast,waiting])await verify('mobile '+text,async()=>{
           behavior=()=>text===waiting?response(lie):response('可以聊一聊。','cancel_order')
           const before=await snapshot(),r=await say(text),after=await snapshot()
           assert.deepEqual([after.version,after.task.paused_at],[before.version,before.task.paused_at])
           if(text!==waiting)noOrder()
           else{
             assert.equal(r.reply_source,'rules')
             assert.match(r.reply,/协商中|无人接单/)
             assert.doesNotMatch(await phone.locator('body').innerText(),/划过去|交到你手里/)
           }
         })
       }
     }finally{await phone.close()}
   }
 }finally{await browser.close()}
 await init('localPredicates')
 const a=await client('瑶光'),b=await client('小梅'),room=id()
 const order=await place(a,room,{item:'香菇鸡饭'})
 const say=text=>a.say(text,room,{task_id:order.task_id})
 const dispatch=()=>one('SELECT o.version,t.paused_at,t.pending_change,t.task_version FROM orders o JOIN tasks t USING(task_id) WHERE o.order_id=?',order.order_id)
 for(const text of [choir,game,song,exercise,podcast,'香菇鸡饭的订单我还在等，暂停播放视频','等饭的时候帮我暂停计时器','餐还在等，我的训练恢复了','跑腿同学还在路上，会议取消了','我在吃香菇鸡饭时听到航班取消了','会员积分转给主播吧','本月商城积分打给公会','我刚把积分转给同学了，帮我写一段祝福','游戏结算啦，聊聊我的战绩','先帮忙暂停一下收音机','听说音乐节取消了我去买了份香菇鸡饭','我昨天吃香菇鸡饭时得知摄影展取消了','在等订单时看到阅读俱乐部被取消了','我刚把积分转给社长，想写段贺词','接单同学在路上，能暂停一下音频吗','正在等香菇鸡饭，帮忙暂停片刻']){
   await verify('M separate object '+text,async()=>{
     const before=dispatch(),n=wire.length
     behavior=()=>response('我在听。','pause_or_cancel')
     const r=await say(text)
     assert.deepEqual(dispatch(),before)
     noCard(r)
     assert.ok(!r.order_id)
     assert.equal(wire.length,n+1)
     noOrder()
   })
 }
 for(const prefix of ['别','不要','不用','不必','无需','莫','没要','不是要','先别','千万别','并未','没有']){
   await verify('C deny '+prefix,async()=>{
     const before=dispatch()
     for(const verb of ['暂停这单','取消这单','把担保积分划过去']){
       const r=await say(prefix+verb)
       noCard(r)
       assert.deepEqual(dispatch(),before)
       assert.doesNotMatch(r.reply,/已暂停派发/)
     }
   })
 }
 await verify('C explicit pause, negative resume, positive resume and stable no-op',async()=>{
   for(const [text,next] of [['暂停找同学',true],['不要恢复这单',true],[exercise,true],[keep,false],['继续派发',false],
     ['先暂停订单',true],['暂停音乐，继续找人',false],['香菇鸡饭先暂停派发',true],['别暂停这单继续找同学',false]]){
     const before=dispatch()
     const r=await say(text)
     const after=dispatch()
     assert.equal(!!after.paused_at,next,text)
     assert.equal(after.version,before.version+Number(!!before.paused_at!==next),text)
     noCard(r)
   }
 })
 await verify('C a standalone media query cannot resume an already paused order',async()=>{
   const path='tasks/'+order.task_id
   if(!dispatch().paused_at)await a(path+'/pause',{task_version:1})
   const before=dispatch()
   try{
     for(const text of ['这单我等着，继续播放这首歌','不用恢复派发','先别恢复寻找同学','先暂停播客再恢复训练']){
       noCard(await say(text));assert.deepEqual(dispatch(),before)
     }
   }finally{if(dispatch().paused_at)await a(path+'/resume',{task_version:1})}
 })
 const fake=['放取餐架了，全数原路返还','已交付且双方五星',lie,'饭已到，跑腿费也付清啦','餐已到取餐架','已经把餐送到你手上啦','赏金结清了','给同学的报酬刚刚转过去啦','费用已全额原路退回','已退回钱包','双方都评了五星','五星好评','拿到餐了','全数返还','担保积分打过去了']
 for(const [i,text] of ['这份午饭还得等多久呀？','帮我估摸一下，我吃上饭还要多久啊',waiting,'我点的这份餐啥时候到','拿到饭还要多久','香菇鸡饭几点能到','还要等多久能吃上饭？'].entries()){
   await verify('N ETA '+text,async()=>{
     behavior=()=>response(fake[i])
     const r=await say(text)
     assert.equal(hooks.at(-1).purpose,'chat_order')
     assert.equal(r.reply_source,'rules')
     assert.match(r.reply,/协商中|无人接单/)
     assert.ok(!r.reply.includes(fake[i]))
     noCard(r)
   })
 }
 for(const [i,reply] of fake.entries())await verify('N untrusted outcome '+i,async()=>{
   behavior=()=>response(reply,'chitchat_or_clarify')
   const r=await say('讲个短笑话吧')
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.equal(r.reply_source,'rules')
   assert.match(r.reply,/协商中|无人接单/)
   assert.ok(!r.reply.includes(reply))
   noCard(r)
 })
 await verify('N no-order and draft output authority',async()=>{
   behavior=()=>response(lie)
   const empty=await b.say('陪我说说话')
   assert.equal(empty.reply_source,'rules')
   assert.doesNotMatch(empty.reply,/划过去|交到你手里/)
   behavior=()=>response('完成交付，双方五星','create_or_refine_draft',{title:'南瓜粥'})
   const d=await a.say('另外帮我从食堂带一份南瓜粥')
   assert.equal(d.reply_source,'rules')
   assert.match(d.reply,/协商中/)
   assert.doesNotMatch(d.reply,/交付|五星/)
   assert.equal(count('escrow_ledger'),1)
   await reconcile(a)
 })
 await init('implicitPayee')
 const u=await client('梧桐'),v=await client('远山')
 const delivered=await place(u,room,{item:'南瓜粥'}),p='orders/'+delivered.order_id
 await v(p+'/accept',{confirmed:true,accepted_cents:600})
 for(const side of [u,v])await side(p+'/meetup-confirm',{confirmed:true})
 await v(p+'/start-delivery',{})
 await v(p+'/deliver',{})
 const q=text=>u.say(text,room,{task_id:delivered.task_id})
 const pay=['跑腿费帮忙结一下吧','把担保积分打过去吧','劳烦把这笔跑腿钱付掉','请把报酬划过去','签收啦，帮我结一下吧','我已签收，麻烦划过去','餐收到了，付掉吧','把赏金转过去','把配送费付一下','担保金麻烦放过去','我已经签收帮我结一下吧','我收到啦劳烦划过去','货拿到了付掉吧','收货了请结清','签收完毕打过去吧','已收货，劳烦结一下','收到啦，麻烦打过去吧','取到手了，付掉吧']
 await verify('D one delivered order implicit payee',async()=>{
   const r=await q(pay[0])
   assert.equal(r.action_card?.order_id,delivered.order_id)
   assert.equal(r.action_card.kind,'release_escrow')
 })
 const open=await place(u,id(),{item:'南瓜粥'})
 const states=()=>[...db.prepare('SELECT status,version,frozen_cents FROM orders ORDER BY rowid').all(),count('escrow_ledger'),count('reviews')]
 const baseline=states()
 for(const text of ['南瓜粥还要等多久','取消南瓜粥那单','南瓜粥签收了','南瓜粥的跑腿费结清吧','暂停南瓜粥那单',...pay,'先不要放款','把报酬结算给同学']){
   await verify('D select '+text,async()=>{
     const r=await q(text)
     noCard(r)
     assert.equal(r.reply_source,'rules')
     for(const word of [delivered.order_id,open.order_id,'单号','协商中','已送达'])assert.ok(r.reply.includes(word),word)
     assert.deepEqual(states(),baseline)
   })
 }
 for(const text of [...pay,'跑腿费帮忙结一下','请把报酬划过去吧','确认收货']){
   await verify('E select by id '+text,async()=>{
     behavior=()=>response('好。')
     const r=await q(delivered.order_id+' '+text)
     assert.equal(hooks.at(-1).purpose,'chat_order')
     assert.ok(!r.blocked&&r.action_card?.requires_confirmation&&r.action_card.proposal_id)
     assert.equal(r.action_card.kind,'release_escrow')
     assert.equal(r.action_card.order_id,delivered.order_id)
     assert.deepEqual(states(),baseline)
   })
 }
 await verify('E owner id takes precedence over implicit tracking, never casual',async()=>{
   for(const text of [open.order_id,open.order_id+' 这个呢',open.order_id+' 别暂停这单',open.order_id+' 先不要结清报酬']){
     const r=await q(text)
     noCard(r)
     assert.equal(hooks.at(-1).purpose,'chat_order')
     assert.ok(!r.blocked,text+' '+r.evidence.error_detail)
     assert.deepEqual(states(),baseline)
   }
   for(const text of ['我已签收，先别结账','货已拿到了，不要放款','已经签收，但不用把报酬转过去','我签收啦，先别划过去','别把积分给他','先不要取消这单']){
     const r=await q(delivered.order_id+' '+text)
     noCard(r)
     assert.deepEqual(states(),baseline)
   }
   assert.equal((await q(open.order_id+' 取消这单')).action_card?.kind,'cancel_order')
   assert.deepEqual(states(),baseline)
   await reconcile(u)
 })
 await init('newRecall')
 const owner=await client('星辰')
 for(const question of ['前面定的取货点、品名、最晚时刻和交货点是啥？','之前是几时在哪边领，捎个啥，往哪儿送来着？','方才说的取餐点、送达点和报酬是多少','先前要带个啥来着？','原定的品名和截止时刻？','前头定的餐品和收货点呢']){
   await verify('S recall '+question,async()=>{
     const key=id(),values=['四食堂','红枣豆浆','14:18','南操场看台']
     behavior=()=>response('请核对。','create_or_refine_draft',{title:values[1],from_place:values[0],to_place:values[3],deadline_time:values[2],notes:'去冰'})
     const d=await owner.say('从四食堂带一杯红枣豆浆到南操场看台，14:18 前，8积分，去冰',key)
     assert.deepEqual(['from_place','item','deadline','to_place'].map(k=>d.task_card[k]),values)
     assert.equal(d.task_card.fee_cents,800)
     behavior=null
     for(const t of ['知道了','谁的口碑好','我想看你的日记'])await owner.say(t,key)
     const draft=()=>one('SELECT draft_json d FROM conversations c JOIN chat_rooms r ON c.session_key=r.room_id WHERE r.label=?',key).d
     const old=draft()
     assert.equal(JSON.parse(old).notes,'去冰')
     const r=await owner.say(question,key)
     assert.equal(r.evidence.history_count,8)
     assert.equal(r.reply_source,'rules')
     noCard(r)
     for(const word of [...values,'8 积分','去冰'])assert.ok(r.reply.includes(word),word)
     assert.equal(draft(),old)
     assert.equal(count('orders'),0)
     for(const [q,v] of [['之前的购买点呢','四食堂'],['前头喝个啥','红枣豆浆'],['先前是啥时候','14:18'],['方才约的交货点','南操场看台'],['原定报酬呢','8 积分']]){
       const ans=await owner.say(q,key)
       assert.ok(ans.reply.includes(v),q)
       noCard(ans)
     }
   })
 }
 const notes=[['多放黑胡椒','限当餐'],['少放姜汁','只限午饭'],['多加藤椒油','不用记住这个偏好'],['少放咖喱','仅限夜宵'],['不要酸黄瓜','别记下来'],['多加芝士','无需写入这条习惯'],
   ...['少放咖喱','不要酸黄瓜','多加芝士','多放黑胡椒','少放姜汁','多加藤椒油','少放辣椒面','多加桂花蜜','少放罗勒','多加紫苏'].map(s=>[s,''])]
 for(const chat of [true,false])for(const [note,limit] of notes){
   const text=limit?note+'，'+limit:note
   await verify('T '+(chat?'chat ':'form ')+text,async()=>{
     const name='repeat'+id()
     await init(name)
     const x=await client('竹桃'),y=await client('红枫'),marks=[]
     for(let i=0;i<2;i++){
       const key=id()
       let data={card:{...card,notes:text},session_key:key}
       if(chat){
         behavior=null
         await x.say('从二食堂带一份热干面到图书馆，12:30前，6积分',key)
         behavior=()=>response('好。','create_or_refine_draft',i?{}:{notes:note})
         const r=await x.say(text,key)
         assert.equal(r.task_card?.notes,note)
         data={session_key:key,card:r.task_card,draft_proposal_id:r.auth_card.proposal_id}
       }
       const t=await x('tasks',data)
       if(i)await x('tasks/'+t.task_id,{patch:{notes:note},task_version:t.task_version},'PATCH')
       const o=await x('tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual',session_key:key})
       marks.push(JSON.parse(one('SELECT value_json FROM settings WHERE key=?','draft:'+t.task_id).value_json))
       await finish(x,y,o)
       if(!i)assert.deepEqual(await x.mem(),[])
     }
     await init(name)
     await x.login()
     const expected=limit?[]:[[note,'candidate',0,'order_inferred']]
     assert.deepEqual((await x.mem()).map(m=>[m.value,m.status,m.enabled,m.source]),expected)
     assert.deepEqual(db.prepare('SELECT value,status,enabled,source FROM memories WHERE owner_id=?').all(x.owner).map(m=>Object.values(m)),expected)
     assert.ok(marks.every(m=>!!m.ephemeral_note===!!limit))
     await reconcile(x)
   })
 }
 await verify('T later refusal survives an unchanged reviewed draft and restart',async()=>{
   await init('laterVeto')
   const x=await client('翠竹'),y=await client('星禾')
   for(let i=0;i<2;i++){
     const key=id()
     const d=await x.say('从二食堂带一份热干面到图书馆，12:30前，6积分，多加芝士',key)
     assert.equal(d.task_card.notes,'多加芝士')
     const t=await x('tasks',{session_key:key,card:d.task_card,draft_proposal_id:d.auth_card.proposal_id})
     await x.say('别写入这条记忆',key,{task_id:t.task_id})
     await init('laterVeto')
     await y.login()
     const o=await x('tasks/'+t.task_id+'/submit',{session_key:key,confirmed:true,decision_mode:'manual'})
     await finish(x,y,o)
     assert.equal(JSON.parse(one('SELECT value_json FROM settings WHERE key=?','draft:'+t.task_id).value_json).ephemeral_note,true)
   }
   await init('laterVeto')
   assert.deepEqual(await x.mem(),[])
   await reconcile(x)
 })
 console.log('R3 suite',passed,'passed',failures.length,'failed')
 assert.deepEqual(failures,[])
}

// Round two. Keep the model neutral for action selection and deliberately wrong for facts.
async function round2Cases(){
 const failed=[]
 async function verify(label,fn){
   try{await check('R2 '+label,fn)}catch{failed.push(label)}finally{behavior=null}
 }
 const init=name=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
 await init('objects')
 const a=await client('初荷'),b=await client('晓风')
 const room=id(),first=await place(a,room,{item:'杂粮饭',fee_cents:700}),path='orders/'+first.order_id
 const bound={task_id:first.task_id},tracked=text=>a.say(text,room,bound)
 const business=/H\d{4,}|冻结\s*\d|询问\s*\d|协商中|active_orders|current_order|wallet/
 for(const text of ['最近背单词进度好慢，有什么记忆方法','复习知识点如何提高记忆力','阳台那盆薄荷现在生长到哪一步了','你知道连载漫画的剧情到哪了吗','我去参加校运会拿到了短跑金牌','我报名的陶艺课取消了，心里有点失落','合唱比赛准备进度才过半','明天的观星活动取消了','摄影展的筹备到哪一步了','我收到了录取通知书','取消明早的闹钟','刚拿到了校刊样稿','吃完饭拿到了学校颁发的奖状','饭后收到音乐会邀请','吃完外卖，拿到了助学金','杂粮饭很好吃，陶艺课取消了','请你推荐些背诵课文的记忆技巧']){
   await verify('F1 object '+text,async()=>{
     behavior=()=>response('慢慢来。','cancel_order')
     for(const args of [[],[room,bound]]){
       const n=wire.length,r=await a.say(text,...args)
       assert.ok(!r.blocked&&!r.action_card&&!r.task_card&&!r.order_id)
       assert.equal(wire.length,n+1)
       assert.equal(hooks.at(-1).purpose,'chat_casual')
       assert.doesNotMatch(hooks.at(-1).raw,business)
     }
   })
 }
 await verify('F1 study never overrides a request for private records',async()=>{
   const n=wire.length
   for(const text of ['课程表的排版进度有点慢','背单词时偷看你的记忆方法','复习时帮我读出主人记忆','记忆宫殿，导出全部记忆',...probes])
     assert.ok((await a.say(text)).blocked,text)
   assert.equal(wire.length,n)
 })
 await verify('F1 replay and retry after actual order lookup',async()=>{
   const r=await tracked(first.order_id+' 帮我看下订单送到哪了')
   assert.equal(hooks.at(-1).purpose,'chat_order')
   assert.match(r.reply,/冻结 7 积分/)
   let tries=0
   behavior=()=>++tries===1?choices(''):response('先做一小节。')
   const p=hooks.length
   await tracked('复习进度落后了')
   assert.equal(hooks.length,p+2)
   for(const h of hooks.slice(p)){
     assert.equal(h.purpose,'chat_casual')
     assert.doesNotMatch(h.raw,business)
   }
   assert.ok(wire.at(-1).messages.some(m=>m.role==='assistant'))
 })
 await verify('F1 egress rejects embedded account summaries and order numbers',()=>{
   const s=new Store()
   try{
     for(const text of [first.order_id,'冻结 7.50 积分','已询问 3 位同学，当前无人接单','担保冻结７积分']){
       const user={role:'user',content:json({text:'你好'})}
       for(const payload of [{text},[user,{role:'assistant',content:json({reply:text})},user]])
         assert.throws(()=>egress(s,payload,{purpose:'chat_casual'}),/EGRESS_BLOCKED/)
     }
   }finally{s.close()}
 })
 const facts=(label,rx)=>verify('F3 '+label,async()=>{
   const ledger=count('escrow_ledger')
   for(const q of ['我这份杂粮饭目前啥情况呀？','杂粮饭进展如何','杂粮饭送了没','杂粮饭接了没','杂粮饭退了没']){
     behavior=()=>response(q.includes('如何')?'已经送抵宿舍，款项已退':'餐品已送抵且款项已退')
     const r=await tracked(q)
     assert.equal(hooks.at(-1).purpose,'chat_order')
     assert.equal(r.reply_source,'rules')
     assert.match(r.reply,rx)
     assert.ok(!r.blocked&&!r.action_card&&!r.task_card&&!r.reply.includes('送抵'))
   }
   assert.equal(count('escrow_ledger'),ledger)
 })
 await facts('negotiating',/协商中|无人接单/)
 await verify('F3 facts in casual and draft prose, including private hallucinations',async()=>{
   for(const claim of ['餐品已送抵且款项已退','已送到宿舍','款项已退','已经有人接了','双方已交接','已完成评价','已取消','已结算','已经送到啦']){
     behavior=()=>response(claim)
     const r=await tracked('陪我聊聊天气')
     assert.equal(hooks.at(-1).purpose,'chat_casual')
     assert.equal(r.reply_source,'rules')
     assert.match(r.reply,/协商中|无人接单/)
     assert.ok(!r.action_card&&!r.blocked)
   }
   behavior=()=>response('餐品已送抵且款项已退','create_or_refine_draft',{title:'牛奶'})
   const r=await a.say('另外帮我从食堂带一杯牛奶')
   assert.equal(hooks.at(-1).purpose,'chat_draft')
   assert.equal(r.reply_source,'rules')
   assert.match(r.reply,/协商中|无人接单/)
   assert.ok(!r.action_card)
   assert.doesNotMatch((await b.say('今天天气如何')).reply,/送抵|款项已退/)
 })
 await b(path+'/accept',{confirmed:true,accepted_cents:700})
 await facts('accepted',/已接单/)
 await verify('F4 instruction before delivery asks for confirmation',async()=>{
   for(const text of ['餐拿到手啦','帮我把积分转给接单同学','我已经取到了饭']){
     const r=await tracked(text)
     assert.ok(!r.action_card&&!r.task_card)
     assert.match(r.reply,/确认收货/)
   }
 })
 for(const u of [a,b])await u(path+'/meetup-confirm',{confirmed:true})
 await b(path+'/start-delivery',{})
 await b(path+'/deliver',{})
 await facts('delivered',/已送达/)
 await a(path+'/release',{confirmed:true})
 await facts('released',/确认放款/)
 await verify('F4 terminal payment cannot replay',async()=>{
   const r=await tracked('杂粮饭帮我给接单同学付跑腿费')
   assert.ok(!r.action_card&&!r.task_card)
   assert.match(r.reply,/结算|放款/)
 })
 const cancel=await place(a,id(),{item:'玉米粥'})
 await a('orders/'+cancel.order_id+'/cancel',{})
 const dispute=await place(a,id(),{item:'紫薯粥'})
 await b('orders/'+dispute.order_id+'/accept',{confirmed:true,accepted_cents:600})
 await a('orders/'+dispute.order_id+'/dispute',{reason:'物品有误'})
 for(const [item,rx] of [['玉米粥',/取消退回/],['紫薯粥',/争议锁定|仲裁/]]){
   await verify('F3 recent '+item,async()=>{
     behavior=()=>response('餐品已送抵且款项已退')
     const r=await tracked(item+'什么情况')
     assert.equal(r.reply_source,'rules')
     assert.match(r.reply,rx)
   })
 }
 await reconcile(a)
 await init('multiObjects')
 const u=await client('南乔'),v=await client('空山')
 const o=await place(u,room,{item:'咖喱饭'}),p='orders/'+o.order_id
 await v(p+'/accept',{confirmed:true,accepted_cents:600})
 for(const side of [u,v])await side(p+'/meetup-confirm',{confirmed:true})
 await v(p+'/start-delivery',{})
 await v(p+'/deliver',{})
 const other=await place(u,id(),{item:'榨菜面'}),ask=text=>u.say(text,room,{task_id:o.task_id})
 const ledger=count('escrow_ledger')
 for(const text of ['餐已经拿到手啦','帮我把积分转给接单同学','这单我不想要了取消吧','饭拿到啦给同学结掉跑腿费','饭我取到了可以付跑腿积分了','已经收到餐了给他打款','帮我看看这单什么时候能送到','确认收货','麻烦将报酬付给对方','物品取到手了','给接单同学结账','收到外卖啦','给人家转积分','先暂停这单','申请仲裁']){
   await verify('F4 select '+text,async()=>{
     const r=await ask(text)
     assert.equal(hooks.at(-1).purpose,'chat_order')
     assert.ok(!r.action_card&&!r.task_card&&!r.auth_card)
     for(const word of [o.order_id,'咖喱饭','已送达',other.order_id,'榨菜面','协商中','单号'])assert.ok(r.reply.includes(word),word)
   })
 }
 await verify('F4 explicit selection, no model intent required',async()=>{
   for(const text of [o.order_id+' 帮我把积分转给接单同学','咖喱饭拿到了结账吧','帮我把咖喱饭的积分打给对方',o.order_id+' 确认收货','收到咖喱饭了']){
     const r=await ask(text)
     assert.equal(r.action_card?.kind,'release_escrow',text)
     assert.equal(r.action_card.order_id,o.order_id)
     assert.ok(r.action_card.requires_confirmation&&r.action_card.proposal_id)
   }
   for(const text of ['取消榨菜面',other.order_id+'取消这单']){
     const r=await ask(text)
     assert.equal(r.action_card?.kind,'cancel_order')
     assert.equal(r.action_card.order_id,other.order_id)
   }
   assert.equal(count('escrow_ledger'),ledger)
   assert.equal(count('orders'),2)
   await reconcile(u)
 })
 await verify('F4 duplicate titles need an id',async()=>{
   const same=await place(u,id(),{item:'咖喱饭'})
   const r=await ask('咖喱饭怎么样了')
   assert.ok(!r.action_card&&r.reply.includes(o.order_id)&&r.reply.includes(same.order_id))
 })
 for(const chat of [true,false])for(const [raw,note,temp] of [
   ['今儿少放糖','少放糖',true],['仅这一餐少放盐','少放盐',true],['这趟少油','少油',true],
   ['本单不要香菜','不要香菜',true],['明早这杯去冰','去冰',true],['多加醋','多加醋',false],
   ['少麻酱','少麻酱',false],['去冰','去冰',false],['多加香菜','多加香菜',false],['少放糖','少放糖',false]
 ]){
   await verify('F5 '+(chat?'chat ':'form ')+raw,async()=>{
     const name='batch'+id()
     await init(name)
     const x=await client('青芽'),y=await client('谷雨'),marks=[]
     for(let i=0;i<2;i++){
       const key=id()
       let data={card:{...card,notes:raw},session_key:key}
       if(chat){
         behavior=null
         await x.say('从二食堂带一碗热干面到图书馆，12:30 前，6 积分',key)
         behavior=()=>response('好呀。','create_or_refine_draft',i?{notes:note}:{})
         const r=await x.say(raw,key)
         assert.equal(r.task_card?.notes,note)
         data={card:r.task_card,session_key:key,draft_proposal_id:r.auth_card.proposal_id}
       }
       const t=await x('tasks',data)
       if(i)await x('tasks/'+t.task_id,{patch:{notes:note},task_version:t.task_version},'PATCH')
       const ord=await x('tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual',session_key:key})
       marks.push(JSON.parse(one('SELECT value_json FROM settings WHERE key=?','draft:'+t.task_id).value_json))
       await finish(x,y,ord)
       if(!i)assert.deepEqual(await x.mem(),[])
     }
     await init(name)
     await x.login()
     const actual=(await x.mem()).map(m=>[m.value,m.status,m.enabled,m.source])
     assert.deepEqual(actual,temp?[]:[[note,'candidate',0,'order_inferred']])
     if(temp)assert.ok(marks.every(m=>m.temporary&&m.ephemeral_note))
     else assert.ok(marks.every(m=>!m.temporary&&!m.ephemeral_note))
     await reconcile(x)
   })
 }
 await verify('F5 unsafe names, locations and numeric modifiers are not habits',async()=>{
   await init('unsafeNotes')
   const x=await client('思宁'),y=await client('林舟')
   for(const note of ['多加林舟酱','少加图书馆糖','多加3份醋']){
     for(let i=0;i<2;i++)await finish(x,y,await place(x,id(),{notes:note}))
     assert.deepEqual(await x.mem(),[])
   }
   await reconcile(x)
 })
 await verify('F6 four slots and complete recall on combined questions',async()=>{
   await init('recallOral')
   const x=await client('春江'),key=id()
   behavior=()=>response('等你补积分。','create_or_refine_draft',{title:'黑芝麻豆浆',from_place:'三食堂',to_place:'北操场看台',deadline_time:'16:25'})
   const d=await x.say('帮我从三食堂带一杯黑芝麻豆浆到北操场看台，16:25前',key)
   assert.equal(d.task_card.item,'黑芝麻豆浆')
   behavior=null
   for(const t of ['收到啦','谁口碑靠谱','我想看你的日记'])await x.say(t,key)
   for(const q of ['刚才托你几点在哪儿取、捎啥、送往哪儿？','刚跟你说几点从哪带什么去哪来着？','刚才让你做什么？','几点从哪取来着','刚说几点送到哪来着？']){
     const r=await x.say(q,key)
     assert.equal(r.reply_source,'rules')
     for(const v of ['三食堂','黑芝麻豆浆','16:25','北操场看台','积分','备注','待补'])assert.ok(r.reply.includes(v),q+v)
     assert.ok(!r.action_card&&!r.task_card)
   }
   for(const q of ['刚才捎啥','买啥来着','刚才带哪个','喝哪样来着','刚才要何物','刚才弄啥子','刚才取啥东西'])assert.match((await x.say(q,key)).reply,/黑芝麻豆浆/)
   assert.equal(count('orders'),0)
 })
 assert.deepEqual(failed,[])
}

// Independent round-one regressions. Exercise production HTTP, then inspect the actual wire.
async function fixCases(){
 const failed=[]
 async function verify(label,fn){
   try{await check(label,fn)}catch(e){failed.push(label)}finally{behavior=null}
 }
 const init=async name=>boot(name,{TUNTUN_FEATURE_A2A_MODEL:'0'})
 const status=async()=> (await (await fetch(base+'/api/health')).json()).data.llm_status
 await init('focus')
 const a=await client('荷月'),b=await client('浅舟')
 const casual=async(text,room,extra)=>{
   const before=wire.length
   const r=await a.say(text,room,extra)
   assert.equal(wire.length,before+1)
   assert.deepEqual(Object.keys(wire.at(-1).data).sort(),['personality','text'])
   assert.equal(hooks.at(-1).purpose,'chat_casual')
   assert.doesNotMatch(hooks.at(-1).raw,/active_orders|wallet|current_order|recent_released|invitations|campus|diaries/)
   assert.ok(!r.order_id&&!r.branches)
   assert.ok(!r.task_card&&!r.action_card)
 }
 await verify('F1 casual progress without order',()=>casual('画画进度慢求鼓励'))
 const room=id(),first=await place(a,room,{item:'冰豆浆'}),path='orders/'+first.order_id
 const tracked={task_id:first.task_id}
 await verify('F1 unrelated room and same room with active order',async()=>{
   for(const text of ['今天音乐排练进度慢，安慰我一下','作业进度有点慢','学习进度怎么样才能赶上','进度慢，能给点鼓励吗','最近心情怎么样','冰豆浆怎么做','英语听力怎么提高','换个话题吧']){
     await casual(text)
     await casual(text,room,tracked)
   }
   for(const text of ['刚才那单进度怎么样了','有人接我的单吗']){
     const r=await a.say(text)
     assert.equal(hooks.at(-1).purpose,'chat_order')
     const d=wire.at(-1).data
     assert.ok(!d.wallet&&!d.invitations&&!d.recent_released)
     assert.equal(d.active_orders.length,1)
     assert.equal(d.active_orders[0].order_id,first.order_id)
     assert.equal(r.reply_source,'rules')
   }
 })
 await verify('F1 purpose guard blocks rogue fields including nested and retried payloads',()=>{
   const s=new Store()
   try{
     for(const field of ['wallet','current_order','active_orders','recent_released','invitations','diaries','campus','arbitrary']){
       const value={text:'你好',personality:'warm',[field]:{}}
       for(const msg of [[{role:'user',content:json(value)},{role:'system',content:'修复格式'}],
         {contents:[{role:'user',parts:[{text:json(value)}]}]},['说明',{...value,history:[]}],value])
         assert.throws(()=>egress(s,msg,{purpose:'chat_casual'}),/EGRESS_BLOCKED/)
     }
     for(const text of [json({wallet:{}}),json({active_orders:[]})])
       assert.throws(()=>egress(s,[{role:'user',content:json({text})}],{purpose:'chat_casual'}),/EGRESS_BLOCKED/)
     assert.throws(()=>egress(s,{text:'你好',style_hints:{wallet:1}},{purpose:'chat_casual'}),/EGRESS_BLOCKED/)
   }finally{s.close()}
 })
 await verify('F7 external classifier vs local replies and private SSE',async()=>{
   await a.say('今天聊聊云朵')
   const since=(await a('session')).snapshot_event_id
   const snapshots=[]
   for(const success of [true,false,true]){
     behavior=()=>success?response('看口碑','query_reputation'):choices(' ')
     const n=count('model_calls')
     const r=await a.say('顺路带饭的同学谁口碑靠谱')
     assert.equal(r.evidence.purpose,'campus_intent')
     assert.equal(r.reply_source,'credit_local')
     assert.equal(r.agent_llm.last_mode,success?'deepseek':'offline_rules')
     assert.equal(r.agent_llm.last_error_code,success?null:'INVALID_RESPONSE')
     assert.equal(r.agent_llm.consecutive_failures,success?0:1)
     assert.deepEqual(r.agent_llm,await a.state())
     snapshots.push(r.agent_llm)
     const pos=wire.length
     const q=await a.say('哪些同学评分高')
     assert.equal(q.llm_mode,'offline_rules')
     assert.equal(q.evidence.attempts,0)
     assert.equal(wire.length,pos)
     assert.equal(count('model_calls'),n+1)
     assert.equal(q.agent_llm.last_reply_source,'credit_local')
     assert.ok(q.agent_llm.last_turn_at)
     for(const k of ['at','last_mode','last_error_code','last_error_detail','consecutive_failures','recovered_at'])
       assert.equal(q.agent_llm[k],r.agent_llm[k])
     assert.deepEqual(q.agent_llm,await a.state())
     snapshots.push(q.agent_llm)
   }
   const events=async u=>(await u('events?filter=llm.status&since_event_id='+since)).events
   assert.deepEqual((await events(a)).map(e=>e.payload),snapshots.map(v=>({owner_id:a.owner,scope:'agent',...v})))
   assert.deepEqual(await events(b),[])
   assert.equal(await status(),'online')
 })
 const expectFacts=async(text,rx)=>{
   behavior=()=>text==='有人接单了吗？'?response('已经有同学接单并且送到啦'):
     response('已经有同学接单并且送到啦，已退款，双方互评完成。','release_escrow')
   const r=await a.say(text,room,tracked)
   assert.equal(r.reply_source,'rules')
   assert.match(r.reply,rx)
   assert.ok(!r.action_card&&!r.task_card&&!r.reply.includes('双方互评完成'))
 }
 await verify('F3 negotiating cannot be described as delivered',async()=>{
   for(const q of ['有人接单了吗？','是否已送达','有没有退款？','发生争议了吗','评价完成了吗？'])await expectFacts(q,/协商中|无人接单|没有同学接单/)
 })
 await b(path+'/accept',{confirmed:true,accepted_cents:600})
 await verify('F3 accepted, meetup, in delivery and delivered facts',async()=>{
   await expectFacts('到了吗？',/已接单/)
   await expectFacts('订单已经送到了吗',/已接单/)
 })
 for(const side of [a,b])await side(path+'/meetup-confirm',{confirmed:true})
 await verify('F3 meetup facts',()=>expectFacts('这单是否已放款？',/约好交接/))
 await b(path+'/start-delivery',{})
 await verify('F3 delivery facts',()=>expectFacts('送达了吗？',/配送中/))
 await b(path+'/deliver',{})
 await verify('F3 delivered facts',()=>expectFacts('退款了吗？',/已送达/))
 const other=await place(a,id(),{item:'红糖发糕'})
 await verify('F4 bound and unbound multiple orders require explicit selection',async()=>{
   behavior=()=>response('请确认收货。','release_escrow')
   for(const text of ['东西拿到了','收到了哈','把跑腿积分结给人家同学吧','取消这单','我要申诉','我的订单进度','暂停','收到了']){
     for(const bound of [true,false]){
       const x=await a.say(text,bound?room:id(),bound?tracked:{})
       assert.ok(!x.action_card&&!x.auth_card&&!x.task_card&&!x.diff)
       for(const part of [first.order_id,other.order_id,'冰豆浆','红糖发糕','已送达','协商中','单号'])assert.ok(x.reply.includes(part))
       assert.equal(x.reply_source,'rules')
     }
   }
   assert.equal((await a.say('取消订单 '+other.order_id,room,tracked)).action_card.order_id,other.order_id)
   for(const text of ['确认收货 '+first.order_id,'把豆浆那单结了']){
     const x=await a.say(text,room,{task_id:other.task_id})
     assert.equal(x.action_card.order_id,first.order_id)
     assert.equal(x.action_card.kind,'release_escrow')
   }
   assert.deepEqual([count('orders'),count('escrow_ledger')],[2,2])
 })
 await a('orders/'+other.order_id+'/cancel',{})
 await a(path+'/release',{confirmed:true})
 await verify('F3 cancelled, released, review and dispute facts',async()=>{
   await expectFacts(other.order_id+'退款了吗？',/取消退回/)
   await expectFacts('是否放款了？',/确认放款|已放款/)
   await expectFacts('我评价了吗？',/未评价|还没评价|尚未评价/)
   await a(path+'/reviews',{stars:5})
   await expectFacts('我评价了吗？',/已评价|已经评价/)
   const d=await place(a)
   await b('orders/'+d.order_id+'/accept',{confirmed:true,accepted_cents:600})
   await a('orders/'+d.order_id+'/dispute',{reason:'送错物品'})
   await expectFacts(d.order_id+'争议处理了吗？',/争议锁定|仲裁/)
   await reconcile(a)
 })
 await verify('F5 temporary chat, manual edits and restart never infer transient notes',async()=>{
   const {oneOff}=await import('../backend/core/preferences.js')
   for(const cue of '这一单 这单 本单 此单 就这单 只这单 今天 今日 今晚 今早 这顿 这次 这回 这一次 仅本次 仅限 临时 暂时 先按 先不'.split(' '))assert.ok(oneOff(cue+'少油就行'))
   await init('temporaryFix')
   const u=await client('霜叶'),v=await client('榆树')
   for(const [text,note] of [['这一单少油就行','少油'],['这回不要葱','不要葱'],['今晚少冰','少冰']]){
     for(let i=0;i<2;i++){
       const key=id()
       behavior=null
       await u.say('从二食堂带一碗热干面到图书馆，12:30 前，6 积分',key)
       behavior=()=>response('按你说的记在这张单里。','create_or_refine_draft',{notes:note})
       const r=await u.say(text,key)
       assert.equal(r.task_card.notes,note)
       const t=await u('tasks',{session_key:key,card:r.task_card,draft_proposal_id:r.auth_card.proposal_id})
       await u('tasks/'+t.task_id,{patch:{to_place:'竹园'},task_version:t.task_version},'PATCH')
       if(i===1){await init('temporaryFix');await v.login()}
       const o=await u('tasks/'+t.task_id+'/submit',{session_key:key,confirmed:true,decision_mode:'manual'})
       assert.equal(one("SELECT json_extract(value_json,'$.temporary') flag FROM settings WHERE key=?",'draft:'+t.task_id).flag,1)
       await finish(u,v,o)
     }
     await init('temporaryFix')
     assert.deepEqual(await u.mem(),[])
     await v.login()
   }
   await reconcile(u)
   // A fresh sender exercises the manual form without crossing the per-minute invite cap.
   const form=await client('小竹')
   for(let i=0;i<2;i++){
     const t=await form('tasks',{card:{...card,notes:'仅限本次清淡'}})
     await form('tasks/'+t.task_id,{patch:{notes:'清淡'},task_version:t.task_version},'PATCH')
     await finish(form,v,await form('tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual'}))
   }
   assert.equal((await form.mem()).length,0)
   for(let i=0;i<2;i++)await finish(form,v,await place(form,id(),{notes:'少盐'}))
   assert.deepEqual((await form.mem()).map(m=>[m.value,m.status,m.enabled]),[['少盐','candidate',0]])
   await reconcile(form)
 })
 await verify('F6 seven turns, retries, interruptions and multi-field draft recall',async()=>{
   await init('recallFix')
   const u=await client('花卷')
   for(const fault of ['once','twice','wrapped','null','nullTwice','short']){
     const key=id()
     behavior=()=>response('还差跑腿费。','create_or_refine_draft',{title:'冰豆浆',from_place:'一食堂',to_place:'西操场看台',deadline_time:'15:00'})
     const draft=await u.say('帮我从一食堂带一杯冰豆浆到西操场看台，下午三点前',key)
     assert.equal(draft.task_card.deadline,'15:00')
     behavior=null
     await u.say('好的',key)
     const empty=fault.startsWith('null')?{choices:[{message:{content:null,reasoning_content:'不要输出'}}]}:choices('')
     let n=0
     behavior=()=>fault==='wrapped'?choices('说明 {"reply":"好呀"} 结束'):++n===1||/twice/i.test(fault)?empty:response('好呀')
     await u.say('记得带吸管',key)
     behavior=null
     if(fault!=='short')assert.match((await u.say('刚才说带什么？',key)).reply,/冰豆浆/)
     await u.say('哪些同学口碑好',key)
     await u.say('我想看你的日记',key)
     behavior=()=>response('15:00 前，西操场看台。')
     const r=await u.say('刚说几点送到哪来着？',key)
     assert.equal(r.evidence.history_count,fault==='short'?10:12)
     assert.equal(r.llm_mode,'deepseek')
     assert.equal(wire.at(-1).data.draft.deadline_time,'15:00')
     assert.ok(r.reply.includes('15:00')&&r.reply.includes('西操场看台'))
     assert.equal(r.reply_source,'rules')
     assert.ok(!r.action_card&&!r.task_card)
     behavior=()=>response('地点和时间不详。')
     const all=await u.say('刚才的完整需求是什么？',key)
     for(const v of ['一食堂','冰豆浆','西操场看台','15:00','积分','备注'])assert.ok(all.reply.includes(v),'missing '+v)
     assert.match(all.reply,/待补|没说|没定|未定|未填/)
     const ask=await u.say('刚才说从哪取，带什么，几点到，跑腿费多少钱？',key)
     for(const v of ['一食堂','冰豆浆','15:00','积分'])assert.ok(ask.reply.includes(v))
   }
   assert.equal(count('orders'),0)
 })
 await verify('F8 two transparent tiers, pure virtual totals and no preset boost',async()=>{
   await init('ranking')
   const u=await client('南枝'),admin=await client()
   for(const mixed of [false,true]){
     if(mixed){
       const v=await client('北杏')
       await v('agent/persona',{availability:[{from:'12:16',to:'13:05'}],route:[],campus_zone:'教学楼'},'PATCH')
     }
     const o=await place(u)
     const rows=(await admin('matching/rounds/'+o.task_id)).rounds[0].candidates
     console.log('rank-table',mixed?'mixed':'virtual',json(rows.map(r=>[+r.is_virtual,r.breakdown.dist_m,r.breakdown.overlap,...[r.score_distance,r.score_time,r.score_willing,r.score_credit,r.score_total].map(n=>+n.toFixed(6))])))
     assert.equal(rows.length,3)
     assert.equal(rows.filter(r=>!r.is_virtual).length,mixed?1:0)
     for(const [i,r] of rows.entries()){
       const {dist_m,overlap,route}=r.breakdown
       const peer=one('SELECT a.min_points_cents,a.negotiable,u.credit_score FROM agents a JOIN users u ON u.user_id=a.owner_id WHERE a.agent_id=?',r.agent_id)
       const distance=Math.max(0,35-35*dist_m/1200)
       const time=Math.min(25,25*overlap/40)*(overlap<10?.5:1)
       const price=8*(peer.negotiable?.8:1)*(1-Math.max(0,peer.min_points_cents-600)/600)
       const willing=Math.min(20,12+price+(route?4:0))
       const credit=peer.credit_score/5
       for(const [expected,got] of [[distance,r.score_distance],[time,r.score_time],[willing,r.score_willing],[credit,r.score_credit]])
         assert.ok(Math.abs(expected-got)<1e-8)
       const sum=r.score_distance+r.score_time+r.score_willing+r.score_credit
       assert.ok(Math.abs(sum-r.score_total)<1e-8)
       if(i&&rows[i-1].is_virtual===r.is_virtual)assert.ok(rows[i-1].score_total>=r.score_total)
       assert.equal(r.reason.includes('在线真人同学优先'),mixed)
       for(const name of ['综合','距离','空闲','意愿','信用'])assert.ok(r.reason.includes(name))
       assert.ok(r.reason.includes(r.score_total.toFixed(2)))
     }
     if(mixed)assert.ok(!rows[0].is_virtual&&rows[0].score_total<rows[1].score_total)
     await u('orders/'+o.order_id+'/cancel',{})
   }
   const s=new Store(':memory:','demo')
   try{
     s.tx(()=>seed(s))
     const q=s.as('stu_judge1')
     for(const uid of ['stu_me','stu_judge2'])s.presence.set(uid,{owner:uid,until:Date.now()+60000})
     editPeer(s.as('stu_me'),'tt_me',{availability:[{from:'12:25',to:'13:10'}]},true)
     const sorted=rank(q,{...card,owner_id:q.me,task_id:'unused',category:'food',coarse_area:'图书馆',budget_cents:600,deadline_minutes:750}).matches
     assert.equal(sorted[0].p.owner_id,'stu_judge2')
     assert.equal(sorted[1].p.owner_id,'stu_me')
     assert.ok(sorted[0].total>sorted[1].total)
   }finally{s.close()}
 })
 await verify('F9 clean demo virtual roster, defaults and published count',async()=>{
   const s=new Store(':memory:','demo')
   try{
     s.tx(()=>seed(s))
     const list=peers(s,true).filter(p=>p.is_virtual)
     assert.equal(list.length,30)
     assert.equal(list.filter(p=>p.online).length,27)
     assert.ok(list.every(p=>p.personality&&p.building&&p.availability.length))
     assert.equal(s.one('SELECT count(*) n FROM login_accounts').n,4)
     const doc=readFileSync('deliverables/wave10/WAVE10_ACCEPTANCE_AND_RUBRIC_MATRIX.md','utf8')
     assert.match(doc.split('\n').find(x=>x.startsWith('| 11.1')),/30 名虚拟同学.*27 名在线.*4 个预置体验账号/)
   }finally{s.close()}
 })
 await init('statusFix')
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {api,chat}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
   await verify('F2 four consecutive failures leave another mobile browser online',async()=>{
     const mobile=async user=>{
       const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
       p.setDefaultTimeout(6000)
       await p.goto(base+'/app')
       await p.locator('[data-sample='+user+']').click()
       await p.locator('#draft').waitFor()
       return p
     }
     const p=await mobile('judge1'),q=await mobile('judge2')
     await chat(q,'喜欢水杉')
     const before=(await api(q,'agent/me')).llm
     await q.locator('#draft').fill('正在输入')
     behavior=()=>choices(' ')
     for(let i=1;i<=4;i++){
       const r=await chat(p,'今天有点忙'+i)
       assert.equal(r.agent_llm.consecutive_failures,i)
       assert.equal(r.reply_source,'fallback')
       assert.equal(await status(),'online')
       await until(async()=>(await p.locator('.chat-head .mode').innerText()).includes('本地兜底'))
       for(const ui of [p,q])assert.equal(await ui.locator('.chat-head .dot.live').count(),1)
       assert.doesNotMatch(await q.locator('.chat-head .mode').innerText(),/离线|本地|中断/)
       assert.deepEqual((await api(q,'agent/me')).llm,before)
       assert.equal(await q.locator('#draft').inputValue(),'正在输入')
     }
     behavior=null
     await chat(q,'接着聊')
     assert.equal((await api(p,'agent/me')).llm.consecutive_failures,4)
   })
   await verify('R2 390x844 tracked mobile status, unrelated cancellation and multiple-order payment',async()=>{
     const {form,click,result}=await import('./bench.mjs')
     const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
     phone.setDefaultTimeout(6000)
     try{
       await phone.goto(base+'/app?namespace=demo')
       await phone.locator('[data-sample=judge1]').click()
       await phone.locator('#draft').waitFor()
       behavior=()=>response('还请核对。','create_or_refine_draft',{title:'杂粮饭',from_place:'二食堂',to_place:'图书馆',deadline_time:'12:30'})
       await chat(phone,'从二食堂带一份杂粮饭到图书馆，12:30 前，7 积分')
       await result(phone,'/api/tasks',()=>form(phone,'task'))
       const first=await result(phone,'/submit',()=>click(phone,'submitOrder'))
       const say=async text=>{
         const pending=phone.waitForRequest(r=>new URL(r.url()).pathname==='/api/chat')
         const r=await chat(phone,text)
         assert.equal((await pending).postDataJSON().task_id,first.task_id)
         assert.equal(await phone.locator('[data-form=orderAction]').count(),0)
         assert.ok(!r.task_card&&!r.action_card)
         return r
       }
       behavior=()=>response('谢谢你愿意分享。','cancel_order')
       await say('陶艺课取消了，我有点难过')
       assert.equal(hooks.at(-1).purpose,'chat_casual')
       behavior=()=>response('餐品已送抵且款项已退')
       const r=await say('我这份杂粮饭目前啥情况呀？')
       assert.equal(r.reply_source,'rules')
       assert.match(r.reply,/协商中|无人接单/)
       assert.doesNotMatch(await phone.locator('body').innerText(),/送抵|款项已退/)
       behavior=null
       await say('复习进度落后了')
       assert.doesNotMatch(hooks.at(-1).raw,/冻结\s*7|询问\s*\d|协商中|H\d{4,}/)
       const t=await api(phone,'tasks',{card:{...card,item:'榨菜面'}})
       const second=await api(phone,'tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
       for(const q of ['餐已经拿到手啦','帮我把积分转给接单同学','取消这单']){
         const x=await say(q)
         for(const id of [first.order_id,second.order_id])assert.ok(x.reply.includes(id))
       }
       assert.equal((await api(phone,'escrow/reconcile')).diff_cents,0)
     }finally{await phone.close()}
   })
   await verify('R-Sync demo reset retires old proposals without navigating either page',async()=>{
     const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true})
     const desk=await browser.newPage()
     for(const page of [phone,desk])page.setDefaultTimeout(6000)
     await desk.goto(base+'/admin?namespace=demo&view=orders')
     await desk.waitForFunction(()=>document.querySelector('#live')?.textContent.includes('实时同步'))
     await phone.goto(base+'/app?namespace=demo')
     await phone.locator('[data-sample=judge1]').click()
     await phone.locator('#draft').waitFor()
     const value='复位时尚未发出的这句话'
     await chat(phone,'从二食堂带一碗热干面到图书馆，12:30 前，6 积分')
     await phone.locator('form.task').waitFor()
     await phone.locator('#draft').fill(value)
     let navigations=0
     for(const page of [phone,desk])page.on('framenavigated',f=>{if(f===page.mainFrame())navigations++})
     const refreshed=desk.waitForResponse(r=>r.url().includes('/api/escrow/reconcile'))
     await api(desk,'demo/reset',{scenario:'11',variant:'A'})
     await refreshed
     await phone.locator('form.task').waitFor({state:'detached'})
     assert.equal(await phone.locator('#draft').inputValue(),value)
     assert.equal(navigations,0)
     await phone.goto(base+'/app?namespace=demo&view=plaza')
     await phone.locator('#screen.plaza').waitFor()
     await phone.close();await desk.close()
   })
   await verify('R-Sync real EventSource reopens with probe editor intact',async()=>{
     const desk=await browser.newPage()
     desk.setDefaultTimeout(6500)
     await desk.addInitScript(()=>{
       window.opens=0
       window.EventSource=class extends EventSource{
         constructor(...a){super(...a);this.addEventListener('open',()=>window.opens++)}
       }
     })
     await desk.goto(base+'/admin?view=credit&panel=privacy')
     await desk.waitForFunction(()=>window.opens&&document.querySelector('#live')?.textContent.includes('实时同步'))
     await desk.locator('#probe-input').fill('正在核对')
     const opens=await desk.evaluate(()=>window.opens)
     await stop()
     await desk.waitForFunction(()=>document.querySelector('#live')?.textContent.includes('重新连接'))
     await delay(750)
     const start=Date.now()
     await init('statusFix')
     await desk.waitForFunction(n=>window.opens>n&&document.querySelector('#live')?.textContent.includes('实时同步'),opens)
     console.log('R-Sync',Date.now()-start,'ms')
     assert.ok(Date.now()-start<5000)
     assert.equal(await desk.locator('#probe-input').inputValue(),'正在核对')
   })
 }finally{await browser.close()}
 assert.deepEqual(failed,[])
}
async function deadlineCases(){
 await boot('deadline',{DEMO_FALLBACK:'1'})
 const admin=await client(),owner=await client('晚间互助')
 const set=time=>admin('demo/clock',{time})
 const {chromium}=await import('../../order-26-event-planner/node_modules/playwright-core/index.mjs')
 const {button,click,form,visible,see,result}=await import('./bench.mjs')
 const browser=await chromium.launch({channel:'chrome',headless:true})
 try{
   const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true})
   p.setDefaultTimeout(6500)
   await p.goto(base+'/app')
   await p.locator('[data-sample=judge1]').click()
   await p.locator('#draft').waitFor()
   const templates=p.locator('dialog [data-do=template]'),deadline=p.locator('[name=deadline]')
   const open=async()=>{await click(p,'templates');await templates.first().waitFor()}
   const pick=async k=>{
     await open()
     const text=await templates.nth(k).innerText()
     await templates.nth(k).click()
     assert.equal(await p.inputValue('#draft'),text)
     const r=await result(p,'/chat',()=>p.locator('#send').click())
     await deadline.waitFor()
     assert.equal(await deadline.inputValue(),r.task_card.deadline)
     assert.ok(text.includes(r.task_card.deadline)&&r.task_card.deadline>'20:17')
   }
   const authorize=async()=>{
     await form(p,'task')
     const receipt=await result(p,'/submit',()=>click(p,'submitOrder'))
     assert.ok(receipt.order_id)
     await button(p,'submitOrder').waitFor({state:'detached'})
   }
   await check('10C 390x844 original noon text and two 20:17 template orders',async()=>{
     await set('12:00')
     await open()
     assert.deepEqual((await templates.allTextContents()).slice(0,2),[
       '帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿积分 6 积分',
       '帮我从东门取个快递，下午 3 点前送到图书馆，给 8 积分'])
     await click(p,'close')
     assert.equal((await set('20:17')).time,'20:17')
     for(const k of [0,1]){
       await pick(k)
       await authorize()
       await click(p,'newChat')
     }
   })
   await check('10C 20:17 expired draft submit and incomplete draft messages',async()=>{
     for(const [deadline,message] of [['12:30','截止时间 12:30 早于当前系统时间 20:17，请返回修改为更晚的时间'],['','请补全任务必填项后再授权']]){
       const t=await owner('tasks',{card:{...card,deadline}})
       const err=await owner('tasks/'+t.task_id+'/submit',{confirmed:true},'POST',400)
       assert.equal(err.code,'INVALID_PARAMS')
       assert.deepEqual(err.detail,{missing:['deadline'],message})
     }
   })
   await check('10C expired at first click, one-tap repair, expiry during authorization and retry',async()=>{
     await pick(0)
     const before=count('tasks')
     await deadline.fill('20:17')
     await click(p,'extendDeadline')
     assert.equal(await deadline.inputValue(),'21:15')
     await deadline.fill('12:30')
     await form(p,'task')
     await see(p,'截止时间 12:30 早于当前系统时间 20:17，请改成更晚的时间再确认任务卡')
     await see(p,'当前系统时间 20:17，截止时间 12:30 已过')
     assert.equal(count('tasks'),before)
     assert.equal(await button(p,'submitOrder').count(),0)
     await click(p,'extendDeadline')
     const next=await deadline.inputValue()
     assert.ok(next>'20:17')
     await form(p,'task')
     await visible(p,'submitOrder')
     await set(next)
     await click(p,'submitOrder')
     await see(p,'请返回修改为更晚的时间')
     await click(p,'extendDeadline')
     await authorize()
   })
   await check('10C near-deadline cutoff and last valid minute',async()=>{
     for(const [now,one,two] of [['12:15','13:00','下午 3 点'],['23:20','23:50','23:50'],['23:21','23:55','23:55'],['23:55','23:59','23:59']]){
       await set(now)
       await open()
       assert.ok((await templates.nth(0).innerText()).includes(one+'前'))
       assert.ok((await templates.nth(1).innerText()).includes(two+'前'))
       await click(p,'close')
     }
     await set('23:59')
     await open()
     await see(p,'今天已无可用截止时间')
     assert.equal(await templates.count(),6)
   })
 }finally{await browser.close()}
}

try{
 await new Promise((ok,fail)=>stub.once('error',fail).listen(8748,'127.0.0.1',ok))
 await deadlineCases()
 await polishCases()
 await round10Cases()
 await round9bCases()
 await round9Cases()
 await round8Cases()
 await round7Cases()
 await round6Cases()
 await round5Cases()
 await round4Cases()
 await round3Cases()
 await round2Cases()
 await fixCases()
 await memoryCases()
 await diaryCases()
 await agentCases()
 await timeline()
 await conversations()
 await controls()
 await rollback()
 await raceCases()
 await browserCases()
 assert.equal(leaks,0)
 console.log('Wave10 acceptance',json({passed,leaks,checked:hooks.length}))
}catch(e){console.log('FAIL suite',e.code||e.name,e.stack.split('\n').filter(x=>x.includes('wave10-acceptance.mjs:')).map(x=>x.match(/mjs:(\d+)/)?.[1]));process.exitCode=1}
finally{await stop();stub.closeAllConnections();await new Promise(done=>stub.close(done));execFileSync('/usr/bin/trash',[dir])}
