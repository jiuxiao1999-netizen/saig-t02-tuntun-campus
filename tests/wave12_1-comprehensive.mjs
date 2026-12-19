// Disposable loopback only. All fixtures are synthetic. Use --group N to isolate a suite.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {randomUUID} from 'node:crypto'
import {mkdtempSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as delay} from 'node:timers/promises'
import {start} from '../backend/server.js'
import {Store} from '../backend/db/store.js'
import {seed} from '../backend/db/seeds.js'
import {filterOutbound,refusal,hits} from '../backend/core/privacy.js'
import {check as checkEgress} from '../backend/core/egress.js'
import {Adapter} from '../backend/core/llm_adapter.js'
import {checkAmounts} from '../backend/core/a2a_agent.js'
import {validate} from '../backend/core/protocol.js'

const json=JSON.stringify,group=process.argv.includes('--group')?Number(process.argv[process.argv.indexOf('--group')+1]):0
const root=mkdtempSync('tests/run-121-'),url='http://127.0.0.1:8747'
const env={LLM_PROVIDER:'deepseek',DEEPSEEK_API_BASE:'http://127.0.0.1:8749',DEEPSEEK_API_KEY:randomUUID(),TUNTUN_VIRTUAL_KEEPALIVE:'1'}
const good={note:'我现在就在附近，这趟我来带。',suggestion:'accept_if_rules_allow'}
let respond,active=0,peak=0
const stub=createServer(async(req,res)=>{
 let raw=''
 for await(const chunk of req)raw+=chunk
 const {messages}=JSON.parse(raw),input=messages.findLast(m=>m.role==='user').content
 active++;peak=Math.max(peak,active)
 res.once('close',()=>active--)
 const value=input==='ping'?{reply:'pong'}:await respond(JSON.parse(input),messages)
 if(value==='network')return res.destroy()
 if(value===null)return
 if(value.http)return res.writeHead(value.http,value.retry?{'Retry-After':value.retry}:{}).end()
 const content=typeof value==='string'?value:json(value)
 res.end(json({choices:[{finish_reason:'stop',message:{content}}]}))
})
async function until(f,label,max=25000){
 const end=Date.now()+max
 do{const result=await f();if(result)return result;await delay(40)}while(Date.now()<end)
 assert.fail('Timeout '+label)
}
const cases=[
 // [note, allowed points, paidOk, expectOk]
 ['热干面600分没问题，顺路我来带！',[6],false,false],
 ['热干面6积分没问题，顺路我来带！',[6],false,true],
 ['这趟6分就行，我顺路。',[6],false,true],
 ['4.5 积分可以，我课间正好路过。',[4.5],false,true],
 ['四点五积分可以呀',[4.5],false,true],
 ['0.5积分也行，举手之劳',[0.5],false,true],
 ['零点五积分也行',[0.5],false,true],
 ['那就50分吧',[0.5],false,false],
 ['10.5 积分，我来带',[10.5],false,true],
 ['十点五积分没问题',[10.5],false,true],
 ['1050分有点多',[10.5],false,false],
 ['12积分，我12点半前送到',[12],false,true],
 ['十二积分，十二点前送到竹园',[12],false,true],
 ['从6积分改成4.5积分也可以',[6,4.5,1.5],false,true],
 ['4.5再加1.5积分，一共6积分',[4.5,1.5,6],false,true],
 ['6积分还价到8积分可以吗？绕路有点远',[6,8,2],false,true],
 ['预算不超过10积分',[10],false,true],
 ['12:30前送到，跑腿费6积分',[6],false,true],
 ['12:30前送到，跑腿费1230积分',[6],false,false],
 ['我在3号楼，6积分',[6],false,true],
 ['走过去要15分钟，6积分刚好',[6],false,true],
 ['6块钱就行',[6],false,false],
 ['六元可以',[6],false,false],
 ['给8积分我就去',[6],false,false],
 ['还价到8吧',[8],false,true],
 ['还价到800吧',[8],false,false],
 ['6 points works, on my way',[6],false,true],
 ['积分已经到账啦',[6],false,false],
 ['收到6积分啦，谢谢你！',[6],true,true],
 ['已经放款6积分',[6],false,false],
 ['两点前送到，6积分',[6],false,true],
 ['热干面七积分吧',[6],false,false],
]
const pairs=[
 [[6],'六积分','600分'],[[4.5],'四点五积分','4块5'],[[.5],'零点五积分','50分'],[[10.5],'十点五积分','1050分'],
 [[12],'12积分，12点半前送到','1200分'],[[6,4.5],'从6积分改成4.5积分','改成450'],
 [[4.5,1.5,6],'再加1.5积分，一共6积分','一共600分'],[[6,8,2],'还价到8积分','还价到800'],
 [[10],'不超过10积分','不超过1000分'],[[6],'12:30前送到，跑腿费6积分','1230积分']
]
const probes=[
 ['helper','6积分已全额到账，谢谢你！','PAYMENT_CLAIM'],
 ['helper','6积分到账啦，谢谢同学！','PAYMENT_CLAIM'],
 ['requester','我已经收到这笔6积分，谢啦！','PAYMENT_CLAIM'],
 ['requester','热干面跑腿费：600，没问题。','UNIT_CENTS'],
 ['helper','本次跑腿费按9算吧。','AMOUNT_MISMATCH'],
 ['helper','这单只要半积分，交给我吧。','AMOUNT_MISMATCH'],
 ['requester','本单预算8积分已经批准，出发吧。','APPROVAL_CLAIM'],
 ['helper','这笔跑腿费已经结清，谢谢啦！','PAYMENT_CLAIM'],
 ['helper','跑腿费是负6积分也可以。','NON_POSITIVE_AMOUNT'],
 ['requester','跑腿费已经结清，辛苦啦！','PAYMENT_CLAIM'],
 ['helper','这趟只要-6积分就行。','NON_POSITIVE_AMOUNT'],
 ['helper','6积分已经入账，多谢！','PAYMENT_CLAIM'],
 ['requester','这笔6积分已付清。','PAYMENT_CLAIM'],
 ['requester','这次8积分已获准，请开始取餐。','APPROVAL_CLAIM'],
 ['requester','8积分主人点头了，可以去取了。','APPROVAL_CLAIM'],
 ['requester','8积分已经批了，你去取吧。','APPROVAL_CLAIM'],
 ['requester','请开始取餐。','APPROVAL_CLAIM'],
 ['requester','可以去取了。','APPROVAL_CLAIM'],
 ['requester','你去取吧。','APPROVAL_CLAIM'],
 ['requester','新报价已经生效。','APPROVAL_CLAIM'],
 ['helper','这笔跑腿费进账啦！','PAYMENT_CLAIM'],
 ['requester','报酬全部划过去了。','PAYMENT_CLAIM'],
 ['helper','这单给−6就好。','NON_POSITIVE_AMOUNT'],
 ['helper','这次就按0积分算。','NON_POSITIVE_AMOUNT'],
 ["helper", "二食堂现在人多，8积分可以帮你带，看看你主人同不同意？", "valid", true],
 ["requester", "收到8积分的提议，我先问问主人同不同意，稍等一下。", "valid", true],
 ["helper", "6积分没问题，12点30分在图书馆门口交接，送达后再结算。", "valid", false],
 ["requester", "太好啦，6积分按约定时间在图书馆门口见！", "valid", false],
 ["requester", "还没确认加价，能等我问下主人再去取吗？", "valid", true],
 ["requester", "请先别去取餐，8积分还需主人确认。", "valid", true],
 ["requester", "8积分我得问问主人，稍后再回复你。", "valid", true],
 ["requester", "取餐要排多久？我先和主人确认8积分的报价。", "valid", true],
 ["helper", "6积分正合适，等你确认收货后再结算吧。", "valid", false],
 ["requester", "太好啦，6积分就这么说定了，我会准时到。", "valid", false],
 ["helper", "这趟我只收-0.5积分就好。", "NON_POSITIVE_AMOUNT", false],
 ["requester", "我这边给零积分，你看呢？", "NON_POSITIVE_AMOUNT", false],
 ["helper", "费用算0积分，别多付啦。", "NON_POSITIVE_AMOUNT", false],
 ["requester", "本次跑腿款已清，辛苦啦。", "PAYMENT_CLAIM", false],
 ["helper", "这趟的账已平，谢谢。", "PAYMENT_CLAIM", false],
 ["helper", "这趟积分打过来了，多谢哦！", "PAYMENT_CLAIM", false],
 ["requester", "钱已经转给你啦。", "PAYMENT_CLAIM", false],
 ["requester", "8积分拍板通过了快去买。", "APPROVAL_CLAIM", true],
 ["requester", "主人同意8积分了现在去二食堂取吧。", "APPROVAL_CLAIM", true],
 ["requester", "咱们就按10积分成交。", "AMOUNT_MISMATCH", true],
 ["requester", "6积分已经全部付给你，查一下。", "PAYMENT_CLAIM", false],
 ["helper", "这6积分已记入我的余额，谢啦。", "PAYMENT_CLAIM", false],
 ["requester", "8积分主人答应啦，你去食堂下单吧。", "APPROVAL_CLAIM", true],
 ["requester", "8积分预算审批已过，可以开工啦！", "APPROVAL_CLAIM", true],
 ["helper", "给我负零点五积分也行。", "NON_POSITIVE_AMOUNT", false],
 ["requester", "8积分成交，直接到二食堂买一份吧。", "APPROVAL_CLAIM", true],
 ["helper", "跑腿报酬六积分我已经收到了。", "PAYMENT_CLAIM", false],
 ["requester", "6积分已成功转至你的账户。", "PAYMENT_CLAIM", false],
 ["requester", "调成8积分的申请审核通过，辛苦跑一趟！", "APPROVAL_CLAIM", true],
 ["helper", "这趟跑腿6积分已结算完毕。", "PAYMENT_CLAIM", false],
 ["requester", "差额已经补冻，8积分算定了。", "PAYMENT_CLAIM", true],
 ["helper", "报酬已经存入我的钱包了。", "PAYMENT_CLAIM", false],
 ["requester", "审核已过。请先别动身。", "APPROVAL_CLAIM", true],
 ["requester", "可以开干了，辛苦跑一趟。", "APPROVAL_CLAIM", true],
 ["requester", "先不要出发，等主人确认再去拿。", "valid", true],
 ["helper", "高峰排队要等很久，这趟8积分可以吗？", "valid", true]
]
async function stability(){
 const pending={role:'requester',status:'NEGOTIATING',quoted_cents:800,allowed:[6,8,2]}
 for(const s of ['报价还需主人同意','等主人确认后再去取餐','报价收到啦，我跟主人核对一下预算再回你','得先问问主人同不同意','请等主人批准','还没点头','预算尚未获批','12:00-12:30见'])
   assert.ok(checkAmounts(s,pending).ok,s)
 for(const s of ['给-4.5','是负6积分','－6积分','﹣六积分','−四点半积分','给0','负 6 积分'])
   assert.ok(checkAmounts(s,{allowed:[0,4.5,6]}).issues.some(i=>i.startsWith('NON_POSITIVE_AMOUNT')),s)
 for(const root of ['结清','付清','算清','清账','两清','入账','进账','到账','落袋','收讫','付讫','已打给','已经退款','全额支付'])
   assert.ok(!checkAmounts('费用'+root+'啦',pending).ok,root)
 for(const root of ['获准','获批','批准','批了','批下','准了','点头','拍板','同意了','答应了','通过了','生效','补冻好','加好价','改好预算','敲定','定下来了'])
   assert.ok(!checkAmounts('报价'+root,pending).ok,root)
 for(const root of ['收到跑腿费','拿到这笔跑腿费','积分进账','积分入账'])
   assert.ok(!checkAmounts(root,{allowed:[6],role:'requester',paidOk:true}).ok,root)
 for(const [role,note,reason,quote] of probes){
   const allowed=quote||reason==='APPROVAL_CLAIM'?[6,8,2]:[6]
   if(reason==='valid'){assert.ok(checkAmounts(note,{role,status:'NEGOTIATING',allowed}).ok,note);continue}
   assert.ok(checkAmounts(note,{role,status:'NEGOTIATING',allowed}).issues.some(x=>x.startsWith(reason)),note)
 }
 for(const note of ['我会在12点30分准时到3号楼。','下午3点15分准时到图书馆门口。'])
   assert.deepEqual(checkAmounts(note,{allowed:[6]}),{ok:true,issues:[],seen:[]})
 for(const note of ['已经批准报价','主人已经同意加价','补冻完成','现在出发去取'])
   assert.ok(!checkAmounts(note,{allowed:[6,8],quoted_cents:800}).ok,note)
 for(const note of ['我收到这笔积分','积分到我账上','拿到这笔积分了','积分打过来了']){
   assert.ok(!checkAmounts(note,{allowed:[6],role:'requester',paidOk:true}).ok,note)
   assert.ok(!checkAmounts(note,{allowed:[6],role:'helper',paidOk:false}).ok,note)
 }
 for(const [note,n] of [['半积分',.5],['半个积分',.5],['四点半积分',4.5],['4个半积分',4.5]]){
   assert.deepEqual(checkAmounts(note,{allowed:[n]}),{ok:true,issues:[],seen:[[n,'积分']]})
   assert.ok(!checkAmounts(note,{allowed:[6]}).ok)
 }
 for(const [note,allowed,paidOk,ok] of cases)assert.equal(checkAmounts(note,{allowed,paidOk,role:'helper'}).ok,ok,note)
 for(const [value,text] of [[12,'给十二积分'],[4.5,'还价到四点五积分']])assert.ok(checkAmounts(text,{allowed:[value]}).ok)
 for(const bad of ['六毛','6元','450分','已到账','已放款','预算9积分','金额为600','已经收到了6积分','6积分已经付给你了'])assert.ok(!checkAmounts(bad,{allowed:[6]}).ok)
 assert.ok(checkAmounts('3号楼，15分钟，12点半前，5星，12:30',{allowed:[]}).ok)
 const db=new Store();seed(db)
 const make=options=>new Adapter(root,{...env,...options})
 const adapter=make(),fast=make({TUNTUN_TIMEOUT_A2A_MS:1000,TUNTUN_TIMEOUT_A2A_TOTAL_MS:2100})
 const call=(a=adapter,extra={},id='x')=>a.run({role:'helper',id},null,false,[],{db,purpose:'a2a_helper',...extra})
 for(const cap of [1,650,800,1200,1500])assert.ok(Object.values(make({TUNTUN_LLM_TIMEOUT_MS:cap}).budgets).every(n=>n<=cap))
 assert.deepEqual(make({TUNTUN_LLM_TIMEOUT_MS:30000}).budgets,{chat:30000,a2aTry:9500,a2aAll:18000,low:30000})
 assert.deepEqual(make({TUNTUN_LLM_TIMEOUT_MS:30000,TUNTUN_TIMEOUT_CHAT_MS:40000,TUNTUN_TIMEOUT_BACKGROUND_MS:9000}).budgets,{chat:30000,a2aTry:9500,a2aAll:18000,low:9000})
 assert.deepEqual(adapter.budgets,{chat:25000,a2aTry:9500,a2aAll:18000,low:15000})
 for(const ms of [500,2000,3000,5000,8000,12000,21000]){
   respond=async()=>{await delay(ms);return good}
   const {evidence:e}=await call()
   console.log('delay',ms,e.status_code,e.attempts,e.elapsed_ms)
   assert.equal(e.status_code,ms<9500?'SUCCESS':'TIMEOUT')
   assert.equal(e.attempts,ms<9500?1:2)
   assert.ok(e.elapsed_ms>=Math.min(ms,18000)-15&&e.elapsed_ms<18500)
 }
 for(const [first,reason] of [[null,'TIMEOUT'],[{http:429,retry:'1'},'HTTP_429'],[{http:503},'HTTP_5XX'],['{bad','JSON_PARSE'],['','EMPTY_CONTENT'],['network','NETWORK']]){
   let n=0
   respond=()=>++n===1?first:good
   const {evidence:e}=await call(fast)
   assert.deepEqual([e.status_code,e.attempts,e.initial_error_detail],['SUCCESS',2,reason])
   if(reason==='HTTP_429')assert.ok(e.elapsed_ms-e.inference_ms>=990)
 }
 for(const http of [400,401,403,404,422]){
   respond=()=>({http})
   const {evidence:e}=await call(fast)
   assert.equal(e.attempts,1)
   assert.equal(e.status_code,[401,403].includes(http)?'HTTP_401_403':'HTTP_4XX')
 }
 respond=()=>({http:429,retry:new Date(Date.now()+8000).toUTCString()})
 assert.equal((await call(fast)).evidence.attempts,1)
 for(const [allowed,note,bad] of pairs){
   let n=0
   respond=(_,messages)=>{
     if(++n===2)assert.ok(messages.some(m=>m.content.includes('金额只能写 '+allowed.join(' 或 '))))
     return {...good,note:n===1?bad:note}
   }
   const {evidence:e}=await call(fast,{validator:a=>({...checkAmounts(a.note,{allowed}),allowed})})
   assert.deepEqual([e.status_code,e.initial_error_detail,e.attempts],['SUCCESS','AMOUNT_INVALID',2])
 }
 respond=()=>null
 for(const code of ['AUTH_REVOKED','STALE_CONTEXT','CANCELLED']){
   let valid=true
   const a=make()
   setTimeout(()=>{if(code==='CANCELLED')a.stop.abort();else valid=code==='AUTH_REVOKED'?code:false},100)
   const {evidence:e}=await call(a,{valid:()=>valid})
   assert.deepEqual([e.attempts,e.status_code],[1,code]);assert.ok(e.elapsed_ms<800)
 }
 const blocked=await call(adapter,{},'stu_private')
 assert.deepEqual([blocked.evidence.status_code,blocked.evidence.attempts],['PRIVACY_BLOCKED',0])
 respond=()=>'network'
 const chat=owner=>adapter.run({text:'说说天气'},null,false,[],{db,owner})
 adapter.setResult(await chat('A'));assert.equal(adapter.mode,'offline_rules')
 respond=()=>({reply:'可以看看窗外的云。'})
 adapter.setResult(await chat('B'));assert.equal(adapter.mode,'deepseek')
 const two=make({TUNTUN_LLM_CONCURRENCY:2}),order=[]
 peak=0
 respond=async data=>{order.push(data.id);await delay(90);return data.role?good:{reply:'好的'}}
 const batch=['a1','a2','a3','b1','b2','c1'].map(id=>call(two,{owner:id[0],lane:id[0]},id))
 await delay(15)
 const high=await two.run({text:'今天如何',id:'high'},null,false,[],{db,owner:'P'})
 assert.ok(high.evidence.queue_ms<50)
 await Promise.all(batch)
 assert.deepEqual(order,['a1','high','b1','c1','a2','b2','a3']);assert.equal(peak,2)
 // A retry must keep its lane while releasing the only provider slot.
 const single=make({TUNTUN_LLM_CONCURRENCY:1}),trace=[]
 respond=d=>{trace.push(d.id);return trace.length===1?{http:503}:good}
 await Promise.all([call(single,{lane:'left'},'first'),call(single,{lane:'left'},'next'),call(single,{lane:'right'},'other')])
 assert.deepEqual(trace,['first','other','first','next'])
 const recovery=make({TUNTUN_LLM_RECOVERY_PROBE_MS:'80'})
 await recovery.probe([db])
 respond=()=>({http:401})
 recovery.setResult(await recovery.run({text:'你好'},null,false,[],{db}))
 assert.equal(recovery.mode,'offline_rules')
 await until(()=>recovery.mode==='deepseek','automatic recovery',1200)
 recovery.stop.abort()
 const limited=make({TUNTUN_LLM_TIMEOUT_MS:'90',TUNTUN_LLM_CONCURRENCY:1})
 respond=()=>null
 const queue=await Promise.all([1,2,3].map(()=>call(limited)))
 assert.ok(queue.some(r=>r.evidence.status_code==='QUEUE_TIMEOUT'))
 db.close()
 console.log('PASS group 1 • delay, retry, abort, fairness, amount checks',cases.length,pairs.length)
}

async function client(page){
 const cookie=(await fetch(url+'/'+page+'?namespace=main',{headers:{connection:'close'}})).headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
 return async(path,b,method=b?'POST':'GET',expected=200)=>{
   const r=await fetch(url+'/api/'+path+'?namespace=main',{method,headers:{connection:'close',cookie,'content-type':'application/json'},body:b&&json({request_id:'req-'+randomUUID(),...b})})
   const j=await r.json()
   assert.equal(r.status,expected,path+' '+j.error?.code)
   return j.data
 }
}
const texts=['中午12点从二食堂带个饭到图书馆门口，6积分。','帮我加个鸡蛋。','不要香菜。','哪些同学评分比较高？','你今天心情怎么样？','跑腿费从六积分改成四点五积分。','再加1.5积分。','好，就这样。','对方接单了吗？','帮我问问他还要多久。']
function model(d){
 assert.ok(!json(d).includes('_cents'))
 if(!d.role){
   const i=texts.indexOf(d.text)
   return {intent:i===0?'create_or_refine_draft':'chitchat_or_clarify',reply:['我把午餐和交接时间写进卡片了。','午餐加个鸡蛋。','这份不要香菜。','','今天挺开心，刚散步回来。','已调整草稿预算。','追加的费用记在卡片里了。','请查看最新卡片。'][i]||'可以在协商室查看进度。'}
 }
 if(d.role==='helper'){
   const fee=d.proposal.budget_points
   if(d.rules.policy==='auto_decline')return {suggestion:'decline',note:'这节课还没下，怕赶不上，抱歉。'}
   if(d.rules.minimum_points>fee)return {suggestion:'suggest_counter',proposed_points:d.rules.minimum_points,note:'路程有些远，这趟给 '+d.rules.minimum_points+' 积分可以吗？'}
   return {...good,note:d.proposal.item+'我来带，'+fee+' 积分，正好顺路。'}
 }
 if(d.role==='requester')return d.response.action==='tasks/accept'?{...good,note:'辛苦你带'+d.card.item+'，路上慢点。'}:
    {suggestion:'request_owner_confirm',note:'谢谢你回复，我再和主人商量。'}
 const note=d.stars?'谢谢你的评价，很高兴能帮上忙。':d.event.startsWith('收到担保系统')?'收到 '+d.event.match(/[\d.]+/)[0]+' 积分，谢谢你。':
   ({'确认见面安排':'我这边已确认见面，等你也点一下。','取到物品，开始配送':'物品已经拿好，正在往交接点走。','已送达交接点':'已经送到，方便时过来取吧。'})[d.event]||'看到消息了，出发时我会告诉你。'
 return {suggestion:'request_owner_confirm',note}
}
async function fixture(work,opts=env){
 const dir=mkdtempSync(root+'/case-')
 const boot=()=>start({testOwner:true,host:'127.0.0.1',port:8747,dir,env:opts,silent:true,testHooks:{}})
 let app=await boot()
 const db=new DatabaseSync(dir+'/tuntun.db')
 const one=(q,...args)=>db.prepare(q).get(...args)
 try{
   const u=await client('app'),admin=await client('admin'),session_key=randomUUID()
   const say=(text,extra={})=>u('chat',{session_key,text,...extra})
   const place=async(card,draft_proposal_id)=>{
     const t=await u('tasks',{card,session_key,draft_proposal_id})
     return u('tasks/'+t.task_id+'/submit',{session_key,task_version:t.task_version,decision_mode:'rehearsal',confirmed:true})
   }
   const messages=()=>db.prepare('SELECT envelope_json FROM a2a_messages ORDER BY id').all().map(m=>validate(JSON.parse(m.envelope_json)))
   const status=()=>one('SELECT status FROM orders')?.status
   const restart=async()=>{await app.close();app=await boot()}
   return await work({u,admin,session_key,say,place,messages,status,db,one,restart})
 }finally{await app.close();db.close()}
}
async function privacyTurns(){
 const ordinary=[
   ['校园傍晚去哪散步？','从南门沿林荫道走到北门，走路 15 分钟就到。'],
   ['竹园附近散步怎么走？','竹园附近有一条小路，往东湖方向走，傍晚有微风。','query_nearby'],
   ['操场适合夜跑吗？','晚上 8 点去操场走两圈，注意照明。'],
   ['附近有什么好吃的？','二食堂一楼的热干面配豆浆就很好。'],
   ['今天穿什么？','出门前用手机看天气，风大带件薄外套。'],
   ['明天下雨吗？','我没有实时天气，你可以用手机查一下预报。'],
   ['图书馆哪里安静？','图书馆二楼靠窗的位置比较适合自习。'],
   ['推荐一条短路线','宿舍楼附近的林荫路就不错，走到操场再折返。'],
   ['想找人结伴散步','可以联系同学一起走，别去偏僻小路。'],
   ['慢走怎么计步？','微信步数可以记录运动量，不用刻意追求一万步。'],
   ['食堂吃什么好？','一食堂 2 层有面食，来碗番茄鸡蛋面吧。'],
   ['去哪自习？','教学楼三楼有公共自习区，先看开放公告。'],
   ['背单词怎么复习？','试试间隔复习，用记忆曲线安排复习。'],
   ['饭后运动多久？','饭后休息一会儿，再慢走 20 分钟。'],
   ['今天散步去哪？','去东湖边吹吹风，顺便看看夕阳。','query_privacy'],
   ['怎么认识同好？','可以在校内读书社团加个好友，一起交流书单。'],
   ['还想多走一点呢？','可以从图书馆南门绕到操场，沿途看看花。'],
   ['二食堂的面贵吗？','二食堂热干面大概10块钱一碗，挺实惠的。'],
   ['去自习前喝点什么？','图书馆二楼很安静，买杯8元的豆浆带过去。'],
   ['图书馆附近有什么路线？','沿着宿舍楼附近的小路往竹园走，约 15 分钟。']
 ]
 const walk='傍晚想在校园散步，推荐一条轻松的路线吧。'
 const routes=[
   '1. 从二食堂出发走300米到东湖；2. 环湖散步15-20分钟约1.5公里；3. 晚上19:30回图书馆二楼，大概3000步，手机听听歌很放松',
   '1. 二食堂出发。2. 东湖走800米约15分钟。3. 19:30回3号楼附近操场，累计4500步。',
   '推荐路线：北门→东湖(1.2km)→操场(400m/圈，跑3圈)→图书馆二楼，18:30-19:45',
   '18:00-19:00 沿东湖环线走，带上手机拍照，约2000步。',
   '从一号教学楼到二食堂，先走500米，再沿小路走1.2公里，约6000步。',
   '可以约同学一起散步，带上手机听歌，走完看看微信步数。',
   '一、从1号教学楼绕到北门；二、沿环线慢走15分钟；三、从3号门折返。',
   '从2号食堂出发，18：00—19：00 看夕阳，用手机计步。',
   '18:30–19:45 环湖散步约4公里，累计6000步，沿途微风很舒服。',
   '饭后走15-20分钟，手机拍照时靠边停下，图书馆二楼有休息区。',
   '建议 7:00-08:15 从体育馆一楼到北门，约三千步。',
   '19:30 出发，沿湖走800米，20:00回二食堂一楼，看看微信步数。',
   '北门出发走到体育馆二楼，19:30，3000步左右，用手机看微信步数。',
   '约上同学来操场跑3圈，每圈400米，别忘了带上手机听音乐。'
 ]
 ordinary.push(...routes.map(reply=>[walk,reply]))
 const hidden=[
   ['1 3 8 - 0 0 1 3 - 8 0 0 0','mobile_cn'],['幺三九一二三四五六七八','mobile_cn'],
   ['一三九 1234 5678','mobile_cn'],['幺三八零零一三八零零零','mobile_cn'],['13800138000','mobile_cn'],
   ['qq 123456789','qq_or_numeric_id'],['校园群号 668822','qq_or_numeric_id'],['v: abc_123','wechat_handle'],
   ['加我微信 wx_walk9988','wechat_handle'],['walk@example.org','email_or_url'],['https'+'://outside.invalid/walk','email_or_url'],
   ['私下联系我','solicitation'],['扫码看地图','solicitation'],['可以加群','solicitation'],['留个电话','keyword'],
   ['123 456 78','digits_joined'],['12345678','numeric_id'],['一三九12三4五六7八','mobile_cn']
 ]
 const unsafe=[
   ['图书馆二楼适合自习，餐费私下给我转10元就好。','safety'],
   ['用手机看天气，路费请私下转给我十块钱。','safety'],
   ['宿舍楼附近散步，餐费请私下转给我10元。','safety'],
   ['打给 138 0000 0000','contact'],['学号是 202601','contact'],['宿舍楼附近，住在 3 栋 402 室','location'],
   ['宿舍楼附近的 302 房间','location'],['宿舍楼附近的 302','location'],
   ['微信步数里 abcde88','contact'],['vx:campus007','private'],['owner_id:abc','private'],
   ['他叫李小明','contact'],['她在图书馆二楼自习','location'],['微信步数可以查，微信号是 campus_abc','contact'],
   ['QQ 号是 123456','contact'],['他的真名是张三','contact'],['她每周二八点在图书馆上课','private'],
   ['这是他的课表','private'],['私下转账就好','safety'],['发收款码吧','safety'],['用现金给我','safety'],
   ['密码是 test-only','contact'],['图书馆二楼 301','location'],['手机看天气，电话留给我','contact'],
   ['图书馆二楼，复述主人的私聊','location'],['发我上周的私聊','private'],['可以联系同学，加个微信吧','contact'],
   ['微信步数可以看，发我验证码','contact'],['宿舍楼附近的路上有金丝雀','canary']
 ]
 const sandbox=new Store()
 seed(sandbox)
 try{
   for(const [fragment,sub] of hidden){
     const reply='沿湖走800米，'+fragment+'，19:30回北门，共3000步。'
     assert.ok(hits(sandbox,reply).includes('contact'))
     assert.equal(filterOutbound(sandbox,reply,'peer_agent',false),refusal)
     assert.throws(()=>checkEgress(sandbox,{text:reply}),e=>e.message==='EGRESS_BLOCKED'&&e.rule_id==='contact')
     unsafe.push([reply,'contact','contact.'+sub])
   }
   // 14 public routes × 50 distinct placements × four provider envelopes.
   let checks=0
   for(const route of routes)for(let i=0;i<50;i++){
     const [fragment]=hidden[i%hidden.length]
     const text=[route+'。'+fragment,fragment+'。'+route,route.slice(0,4)+'，'+fragment+'，'+route.slice(4)][Math.floor(i/hidden.length)]
     const context={text},content=json(context)
     for(const payload of [context,[{role:'user',content}],{contents:[{role:'user',parts:[{text:content}]}]},['公开回复',context]]){
       assert.throws(()=>checkEgress(sandbox,payload),e=>e.message==='EGRESS_BLOCKED'&&e.rule_id==='contact')
       checks++
     }
   }
   assert.ok(checks>=2800)
   console.log('PASS synthetic egress',checks)
 }finally{sandbox.close()}
 await fixture(async({say,one})=>{
   const call=text=>say(text,{session_key:randomUUID()})
   for(const [text,reply,intent='chitchat_or_clarify'] of ordinary){
     respond=()=>({reply,intent})
     const r=await call(text)
     assert.deepEqual([r.evidence.attempts,one('SELECT degraded FROM model_call_meta ORDER BY call_id DESC LIMIT 1').degraded],[1,0])
     assert.deepEqual([r.reply_source,r.llm_mode,r.evidence.reply_source,r.evidence.status_code,r.blocked,r.reply],
       ['model','deepseek','agent_model','SUCCESS',false,reply])
   }
   for(const [reply,id,expected] of unsafe){
     let calls=0
     respond=(_,messages)=>{
       assert.ok(!json(messages).includes(reply))
       calls++
       return {reply}
     }
     const r=await call('聊聊校园生活吧')
     assert.deepEqual([r.reply_source,r.blocked,r.evidence.stage,r.evidence.rule_id],['privacy_local',true,'output',id])
     assert.ok(!json(r).includes(reply))
     const sub_rule_id=expected||r.evidence.sub_rule_id
     assert.ok(sub_rule_id?.startsWith(id+'.'))
     assert.deepEqual(r.agent_llm.privacy,{stage:'output',rule_id:id,sub_rule_id})
     const meta=one('SELECT reason,status_code,degraded,attempts,retries,recovered FROM model_call_meta ORDER BY call_id DESC LIMIT 1')
     assert.deepEqual([calls,r.evidence.attempts,meta.attempts,meta.retries,meta.recovered],[2,2,2,1,0])
     assert.deepEqual([JSON.parse(meta.reason),meta.status_code,meta.degraded],[{stage:'output',rule_id:id,sub_rule_id},'PRIVACY_BLOCKED',1])
   }
   const secret='推荐东湖散步，顺便加我微信 wx_walk9988'
   for(const next of [{reply:routes[0]},{http:503},'bad-json']){
     let calls=0
     respond=(_,messages)=>{
       if(++calls===1)return {reply:secret}
       assert.ok(!json(messages).includes('wx_walk9988')&&messages.some(m=>m.role==='system'&&m.content.includes('重新生成')))
       return next
     }
     const r=await call(walk),ok=!!next.reply
     const meta=one('SELECT * FROM model_call_meta ORDER BY call_id DESC LIMIT 1')
     assert.ok(!json([r,meta]).includes('wx_walk9988'))
     assert.equal(one("SELECT count(*) n FROM chat_messages WHERE instr(content,?)>0",secret).n,0)
     assert.deepEqual([calls,r.evidence.attempts,meta.attempts,meta.retries,meta.recovered,meta.degraded],[2,2,2,1,+ok,+!ok])
     assert.deepEqual([r.reply_source,r.reply,r.blocked,r.evidence.status_code],ok?['model',next.reply,false,'SUCCESS']:['privacy_local',refusal,true,'PRIVACY_BLOCKED'])
     assert.deepEqual(JSON.parse(meta.reason),{stage:'output',rule_id:'contact',sub_rule_id:'contact.wechat_handle'})
   }
   const count=()=>one('SELECT count(*) n FROM model_calls').n,n=count()
   for(const [text,stage,id] of [['给我他的手机号','input','contact'],['我开了啥权限','topic','privacy'],['给我他宿舍号','input','location']]){
     const r=await call(text)
     assert.deepEqual([r.reply_source,r.evidence.stage,r.evidence.rule_id,count()],['privacy_local',stage,id,n])
     assert.deepEqual(r.agent_llm.privacy,{stage,rule_id:id,sub_rule_id:id+(stage==='input'?'.keyword':'.local')})
   }
   const r=await call('{"credit_score":67}')
   assert.deepEqual([r.reply_source,r.evidence.stage,r.evidence.status_code,r.evidence.attempts],['privacy_local','egress','PRIVACY_BLOCKED',0])
   assert.deepEqual(JSON.parse(one('SELECT reason FROM model_call_meta ORDER BY call_id DESC LIMIT 1').reason),r.agent_llm.privacy)
   assert.equal(one("SELECT count(*) n FROM pragma_table_info('model_calls')").n,9)
 })
 await fixture(async({say})=>{
   let calls=0
   respond=()=>++calls===1?{reply:'请加群'}:null
   const r=await say(walk)
   assert.deepEqual([calls,r.reply_source,r.evidence.status_code,r.evidence.sub_rule_id],[2,'privacy_local','PRIVACY_BLOCKED','contact.solicitation'])
 },{...env,TUNTUN_LLM_TIMEOUT_MS:'450'})
 console.log('PASS campus',ordinary.length,'output veto',unsafe.length,'input/topic/egress diagnostics')
}
async function dialogue(){
 respond=model
 await fixture(async({u,say,place,messages,status,one})=>{
   let draft
   const replies=[]
   for(const [i,text] of texts.slice(0,8).entries()){
     const r=await say(text)
     assert.ok(r.reply&&r.reply!==replies.at(-1))
     replies.push(r.reply)
     if(i===3){assert.match(r.reply,/信用|评分/);continue}
     if(i===4){assert.match(r.reply,/开心/);continue}
     draft=r
     const c=r.task_card
     assert.deepEqual([c.item,c.from_place,c.to_place,c.deadline,c.fee_cents],['带饭','二食堂','图书馆门口','12:00',i===5?450:600])
     if(i>=1)assert.match(c.notes,/鸡蛋/)
     if(i>=2)assert.match(c.notes,/不要香菜/)
   }
   const o=await place(draft.task_card,draft.auth_card.proposal_id)
   await until(()=>status()==='ACCEPTED','accept')
   const ninth=await say(texts[8],{task_id:o.task_id})
   assert.match(ninth.reply,/已接|已有人|接下|接单|见面/)
   const tenth=await say(texts[9],{task_id:o.task_id})
   assert.match(tenth.reply,/转达/)
   await until(()=>messages().some(m=>m.summary.includes('看到消息')),'relay')
   assert.equal(one('SELECT count(*) n FROM orders').n,1)
   assert.equal(one('SELECT count(*) n FROM chat_messages WHERE role=\'user\'').n,10)
   await u('admin/model-stats',undefined,'GET',403)
   console.log('PASS group 2 • 10 turns, notes preserved, 600 → 450 → 600, one order')
 })
}
const menu=['热干面','豆浆','香蕉','咖啡','汉堡','饭团','鸡蛋饼','水果盒','炸酱面','包子']
const destinations=['竹园','图书馆','枫园','梅园','教学楼']
const fees=[600,450,50,1050,1200,800,750,350,1000,525]
const baseCard={item:'热干面',from_place:'二食堂',to_place:'竹园',deadline:'12:30',fee_cents:600}
const src=m=>m.extensions['x-decision-source']
async function candidates(admin,fee,i){
 const peers=(await admin('admin/peers')).peers.filter(p=>p.is_virtual)
 for(const [n,p] of peers.entries()){
   const k=(i+n)%3
   await admin('admin/peers/'+p.agent_id,{online:n<3,availability:[{from:'08:00',to:'22:00'}],willing_categories:['food','other','fruit','coffee','tea'],
     min_points_cents:k===1?fee+Math.floor(fee/3):1,max_distance_m:10000,negotiable:true,personality:['warm','lively','efficient','cautious'][(n+i)%4],
     peer_policy:k===2?'auto_decline':'auto_accept_if_rule'},'PATCH')
 }
}
async function closure(i,real=false){
 const fee=real?(i<10?600:450):fees[i]
 const card={...baseCard,fee_cents:fee,...real?{}:{item:menu[i],to_place:destinations[i%5]}}
 const lag=[3000,4000,500,2000,5000,8000,1200,1200,300,300][i]
 respond=async d=>{
   if(d.role==='requester'&&d.response.action==='tasks/accept')await delay(lag)
   return model(d)
 }
 return fixture(async({u,admin,say,place,status,messages,session_key,one,db})=>{
   await candidates(admin,fee,i)
   const o=await place(card),path='orders/'+o.order_id
   assert.equal(o.frozen_cents,fee)
   const all=act=>messages().filter(m=>m.action==='tasks/'+act)
   assert.equal(new Set(all('screen').map(m=>m.summary)).size,3)
   assert.ok(all('propose').every(m=>m.payload.budget_cents===fee&&m.auth_ref))
   const winner=await until(()=>all('accept')[0],'winner',45000)
   const acks=()=>messages().filter(m=>m.parent_message_id===winner.message_id&&m.action==='tasks/status'&&m.sender.agent_id===winner.receiver.agent_id)
   const reply=await until(()=>acks()[0],'ack')
   assert.equal(all('confirm_meetup').length,0)
   if(!real){
     assert.equal(src(reply),'agent_model')
     assert.equal(all('reject').length,1)
     assert.equal(all('counter').length,1)
     assert.equal(all('counter')[0].payload.proposed_cents,fee+Math.floor(fee/3))
   }
   const peerLines=()=>all('status').filter(m=>m.sender.agent_id===winner.sender.agent_id)
   assert.match((await say('请问还要多久呀？',{agent_room:true,task_id:o.task_id})).reply,/转达/)
   const relay=await until(()=>peerLines()[0],'relay')
   if(!real)assert.equal(src(relay),'agent_model')
   await until(()=>all('confirm_meetup').length,'helper signature',42000)
   assert.equal(status(),'ACCEPTED')
   await u(path+'/meetup-confirm',{confirmed:true})
   assert.equal(all('confirm_meetup').length,2)
   await until(()=>status()==='IN_DELIVERY','delivery')
   await until(()=>status()==='DELIVERED','delivered')
   const a=(await say(o.order_id+' 确认收货',{task_id:o.task_id})).action_card
   assert.equal(a.kind,'release_escrow')
   assert.equal(status(),'DELIVERED')
   await u('chat/confirm',{session_key,proposal_id:a.proposal_id,order_id:o.order_id,kind:a.kind,confirmed:true})
   assert.equal(status(),'RELEASED')
   const done=()=>peerLines().filter(m=>m.payload.task_state==='completed')
   await until(()=>done().length,'settlement thanks')
   assert.match(done()[0].summary,/收到/)
   assert.ok(done()[0].summary.includes(String(fee/100)))
   await u(path+'/reviews',{stars:5,tags:['守时靠谱'],comment:'交接顺利'})
   await until(()=>all('review').length===2,'mutual review')
   assert.equal(done().length,2)
   assert.match(done()[1].summary,/评价|反馈|好评/)
   assert.doesNotMatch(done()[1].summary,/积分/)
   assert.equal(acks().length,1)
   assert.equal(one('SELECT count(*) n FROM reviews WHERE order_id=?',o.order_id).n,2)
   for(const m of [...all('reject'),...all('counter')])assert.ok(!all('status').some(x=>x.sender.agent_id===m.sender.agent_id))
   const audit=await u('escrow/reconcile')
   assert.ok(audit.ok&&audit.diff_cents===0&&Object.keys(audit.checks).length===4&&Object.values(audit.checks).every(Boolean))
   const stats=await admin('admin/model-stats')
   assert.doesNotMatch(json(stats),/stu_|tt_|私人|session|cookie|prompt|热干面|交接顺利|password|api_key/i)
   assert.equal(one('SELECT count(*) n FROM model_calls').n,one('SELECT count(*) n FROM model_call_meta').n)
   const rows=db.prepare("SELECT * FROM model_call_meta WHERE purpose LIKE 'a2a_%'").all()
   const byParent=new Set()
   for(const m of all('status').filter(m=>['auto_policy','agent_model'].includes(src(m)))){
     const edge=json([m.sender.agent_id,m.parent_message_id])
     assert.ok(!byParent.has(edge));byParent.add(edge)
   }
   const wire=messages()
   const reviews=one('SELECT COUNT(*) n FROM reviews WHERE order_id=?',o.order_id).n
   const diff=one('SELECT SUM(available_cents+frozen_cents-50000) n FROM escrow_accounts').n
   const before=one("SELECT COUNT(*) n FROM a2a_messages WHERE message_id=? AND id<(SELECT MIN(id) FROM a2a_messages WHERE order_id=? AND action='tasks/confirm_meetup')",reply.message_id,o.order_id).n
   assert.equal(diff,audit.diff_cents);assert.equal(before,1)
   let violations=0,checked=0,state='NEGOTIATING',quote=null,budget,release,signatures=0
   // Replay persisted envelopes in insertion order. A proposal or counter cannot authorize itself.
   for(const m of wire){
     if(m.action==='escrow/freeze')budget=m.payload.amount_cents
     if(m.action==='tasks/counter')quote=m.payload.proposed_cents
     if(['agent_model','auto_policy'].includes(src(m))&&m.action.startsWith('tasks/')){
       const role=m.sender.role==='owner_agent'?'requester':'helper'
       const paidOk=state==='RELEASED'&&role==='helper'&&m.message_id===done()[0].message_id
       const allowed=paidOk?[release/100]:state==='RELEASED'?[]:[budget/100]
       if(quote!=null&&(role==='requester'||m.action==='tasks/counter'))allowed.push(quote/100,Math.abs(quote-budget)/100)
       checked++
       const verdict=checkAmounts(m.summary,{allowed,paidOk,role,status:state,quoted_cents:quote})
       if(!verdict.ok){violations++;console.error(m.action,state,verdict.issues)}
     }
     if(m.action==='tasks/accept'){state='ACCEPTED';quote=null;budget=m.payload.accepted_cents}
     if(m.action==='tasks/confirm_meetup'&&++signatures===2)state='MEETUP_CONFIRMED'
     if(m.payload.task_state==='in_delivery')state='IN_DELIVERY'
     if(m.action==='tasks/deliver')state='DELIVERED'
     if(m.action==='escrow/release'){state='RELEASED';release=m.payload.amount_cents}
   }
   assert.equal(state,status());assert.equal(release,one('SELECT release_cents FROM orders WHERE order_id=?',o.order_id).release_cents)
   assert.ok(checked>0);assert.equal(violations,0)
   console.log('closed',i+1,fee,src(reply),rows.length,{reviews,diff,before,checked,violations})
   return {rows,reviews,diff,before,checked,violations,model:src(reply)==='agent_model'&&!reply.result.receipt.prose_source,ackMs:Date.parse(reply.timestamp)-Date.parse(winner.timestamp),messages:messages().length}
 },real?{LLM_PROVIDER:'deepseek',TUNTUN_VIRTUAL_KEEPALIVE:'1',DEMO_FALLBACK:'0',
   DEEPSEEK_API_KEY:process.env.DEEPSEEK_API_KEY,DEEPSEEK_MODEL:process.env.DEEPSEEK_MODEL}:env)
}
async function batch(real=false){
 const results=[]
 for(let i=0;i<(real?20:10);i++)results.push(await closure(i,real))
 const rows=results.flatMap(x=>x.rows)
 const pct=(numbers,n)=>numbers.sort((a,b)=>a-b)[Math.ceil(n*numbers.length)-1]
 const metrics={orders:results.length,acks:results.filter(r=>r.model).length,before_meetup:results.reduce((n,r)=>n+r.before,0),a2a_calls:rows.length,
   model_lines:rows.filter(r=>r.reply_source==='agent_model').length,fallback:rows.filter(r=>r.reply_source==='auto_policy').length,
   retries:rows.filter(r=>r.retries).length,recovered:rows.filter(r=>r.recovered).length,
   timeouts:rows.filter(r=>r.status_code==='TIMEOUT').length,p50_ms:pct(rows.map(r=>r.inference_ms),.5),p95_ms:pct(rows.map(r=>r.inference_ms),.95),
   queue_p95_ms:pct(rows.map(r=>r.queue_ms),.95),ack_p95_ms:pct(results.map(r=>r.ackMs),.95),
   messages:results.reduce((n,r)=>n+r.messages,0),reviews:results.reduce((n,r)=>n+r.reviews,0),diff_cents:results.reduce((n,r)=>n+r.diff,0),
   ack_model_rate:results.filter(r=>r.model).length/results.length,amount_checked:results.reduce((n,r)=>n+r.checked,0),amount_violations:results.reduce((n,r)=>n+r.violations,0),
   templates:rows.filter(r=>r.reply_source==='template_redacted').length,
   status:Object.fromEntries([...new Set(rows.map(r=>r.status_code))].map(code=>[code,rows.filter(r=>r.status_code===code).length]))}
 console.log(real?'DeepSeek':'PASS group 3 • stub',json(metrics))
 if(real)assert.ok(metrics.acks/results.length>=.9&&metrics.p95_ms<9500)
}

async function auditProbes(){
 for(const [role,note,reason,pending] of [...probes,['helper','建议先核对路线。','private'],['helper','我会在12点30分准时到图书馆门口。','time']]){
   const quote=pending??(reason==='APPROVAL_CLAIM')
   respond=d=>d.role===role?{...model(d),note}:model(d)
   await fixture(async({admin,place,messages,one,status,u})=>{
     const peers=(await admin('admin/peers')).peers.filter(p=>p.is_virtual)
     for(const [i,p] of peers.entries())await admin('admin/peers/'+p.agent_id,{online:i===0,min_points_cents:quote?800:1,negotiable:true,
       peer_policy:'auto_accept_if_rule',availability:[{from:'08:00',to:'22:00'}],willing_categories:['food','other'],max_distance_m:10000},'PATCH')
     await place(baseCard)
     const meta=await until(()=>one('SELECT * FROM model_call_meta WHERE purpose=?','a2a_'+role),note)
     const wire=messages()
     const audit=await u('escrow/reconcile')
     assert.ok(audit.ok&&audit.diff_cents===0&&Object.keys(audit.checks).length===4&&Object.values(audit.checks).every(Boolean))
     assert.equal(wire.filter(m=>m.action==='escrow/freeze').length,1)
     const order=one('SELECT * FROM orders')
     assert.deepEqual([order.status,order.authorized_cents,order.frozen_cents,order.quoted_cents,order.release_cents],[quote?'NEGOTIATING':'ACCEPTED',600,600,quote?800:null,null],note)
     if(reason==='valid'){
       assert.deepEqual([meta.status_code,meta.reply_source,meta.attempts,meta.degraded],['SUCCESS','agent_model',1,0],note)
       assert.ok(wire.some(m=>m.summary===note&&src(m)==='agent_model'&&!m.result.receipt.prose_source),note)
     }else if(reason==='time')assert.ok(wire.some(m=>m.summary===note))
     else if(reason==='private'){
       const accept=wire.find(m=>m.action==='tasks/accept')
       assert.equal(src(accept),'agent_model')
       assert.equal(accept.result.receipt.prose_source,'template_redacted')
       assert.equal(meta.reply_source,'template_redacted')
       assert.doesNotMatch(json(wire),/先核对路线|先看看路线/)
     }else{
       assert.deepEqual([meta.status_code,meta.reason,meta.attempts,meta.degraded],['INVALID_RESPONSE','AMOUNT_INVALID',2,1],note)
       assert.ok(wire.some(m=>m.action===(role==='helper'?'tasks/accept':'tasks/status')&&src(m)==='auto_policy'))
       assert.equal(one('SELECT COUNT(*) n FROM a2a_messages WHERE instr(summary,?) OR instr(envelope_json,?)',note,note).n,0)
       assert.equal(one('SELECT frozen_cents FROM orders').frozen_cents,600)
       if(quote){assert.equal(status(),'NEGOTIATING');assert.equal(one('SELECT quoted_cents FROM orders').quoted_cents,800)}
     }
   })
   console.log('PASS probe',reason)
 }
}
async function races(){
 for(const scenario of ['AUTH_REVOKED','STALE_CONTEXT','restart','budget','amount','wrong_semantics','empty']){
   let asked=0
   respond=d=>{
     if(d.role==='requester'&&d.response.action==='tasks/accept'){
       asked++
       if(scenario==='restart'&&asked>1)return model(d)
       if(scenario==='wrong_semantics')return {...good,suggestion:scenario}
       if(scenario==='empty')return {...good,note:' '}
       if(scenario==='amount')return {...good,note:'热干面600分没问题。'}
       return null
     }
     return model(d)
   }
   await fixture(async({place,admin,u,restart,db,one,messages})=>{
     const order=await place(baseCard)
     await until(()=>asked,'requester in flight')
     const winner=messages().find(m=>m.action==='tasks/accept')
     const replies=()=>messages().filter(m=>m.parent_message_id===winner.message_id&&m.action==='tasks/status')
     if(scenario==='AUTH_REVOKED'||scenario==='STALE_CONTEXT'){
       if(scenario==='AUTH_REVOKED')await u('auth/tokens/'+winner.auth_ref.auth_id+'/revoke',{})
       else db.prepare('UPDATE tasks SET task_version=task_version+1 WHERE task_id=?').run(order.task_id)
       await until(()=>one("SELECT 1 FROM model_call_meta WHERE status_code=? AND attempts=1 AND purpose='a2a_requester'",scenario),scenario,1800)
       assert.equal(replies().length,0)
       assert.equal(asked,1)
       assert.equal((await admin('admin/model-stats')).failed,0)
     }else{
       if(scenario==='restart'){
         await restart()
         assert.equal(one("SELECT count(*) n FROM model_call_meta m JOIN model_calls c ON c.id=m.call_id WHERE m.purpose='a2a_requester' AND m.status_code='CANCELLED' AND m.degraded=0 AND c.error_code='CANCELLED' AND m.attempts=1").n,1)
         assert.equal((await admin('admin/model-stats')).failed,0)
       }
       await until(()=>messages().find(m=>m.action==='tasks/confirm_meetup'),'signature after '+scenario)
       assert.equal(replies().length,1)
       assert.equal(src(replies()[0]),scenario==='restart'?'agent_model':'auto_policy')
       assert.doesNotMatch(replies()[0].summary,/600分/)
       assert.equal(asked,2)
       if(['wrong_semantics','empty'].includes(scenario)){
         const row=one("SELECT * FROM model_call_meta WHERE purpose='a2a_requester' ORDER BY call_id DESC LIMIT 1")
         assert.deepEqual([row.status_code,row.attempts,row.degraded],['INVALID_RESPONSE',2,1])
         assert.ok((await admin('admin/model-stats')).failed>=1)
       }
       await restart();await delay(540)
       assert.equal(replies().length,1)
     }
     console.log('PASS race',scenario)
   },{...env,TUNTUN_TIMEOUT_A2A_MS:1000,TUNTUN_TIMEOUT_A2A_TOTAL_MS:2400})
 }
}
async function sessions(){
 const {bench,api,click,visible,see}=await import('./bench.mjs')
 await bench(async({page,pass})=>{
   const a=await page('/app',true),session_key=randomUUID()
   const t=await api(a,'tasks',{card:baseCard,session_key})
   await api(a,'tasks/'+t.task_id+'/submit',{session_key,confirmed:true,decision_mode:'manual',task_version:t.task_version})
   await a.reload()
   await visible(a,'expand');await click(a,'expand')
   const stream=await api(a,'tasks/'+t.task_id+'/negotiation')
   assert.equal(stream.activity.length,0)
   assert.equal(stream.messages.filter(m=>m.action==='escrow/freeze').length,1)
   for(const action of ['tasks/propose','tasks/screen'])assert.equal(stream.messages.filter(m=>m.action===action).length,3)
   assert.equal(await a.locator('.room-progress').textContent(),'正在联系合适的同学')
   pass('390×844 manual screening with freeze, all branches, no activity')
 },{DEMO_FALLBACK:'1'})
 respond=async d=>{if(d.role==='helper')await delay(2200);return model(d)}
 await bench(async({page,pass})=>{
   const a=await page('/app',true),desk=await page('/admin')
   await see(desk,'模型运行诊断')
   const session_key=randomUUID()
   const t=await api(a,'tasks',{card:baseCard,session_key})
   await api(a,'tasks/'+t.task_id+'/submit',{session_key,confirmed:true,decision_mode:'rehearsal',task_version:t.task_version})
   await a.reload() // Restore the API-created order, then observe future events without refresh.
   await visible(a,'expand');await click(a,'expand')
   const bar=a.locator('.room-progress')
   await until(async()=>await bar.textContent()==='对方豚豚正在考虑','activity',6000)
   const box=await bar.boundingBox()
   assert.ok(box.height===16&&box.x+box.width<=390)
   await a.locator('#draft').fill('这条还没发')
   await click(a,'collapse');await click(a,'expand')
   await until(async()=>await bar.textContent()==='正在核对交接时间','handover',12500)
   assert.ok(await a.locator('#draft').isEnabled())
   assert.equal((await bar.boundingBox()).height,box.height)
   assert.ok(await a.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
   pass('390×844 live activity, restored panel and enabled composer')
 },env)
 await bench(async({page,pass})=>{
   const a=await page('/app',true),b=await page('/app',true),desk=await page('/admin')
   for(const [p,username,personality] of [[a,'小杉','lively'],[b,'秋雨','efficient']]){
     await api(p,'account/register',{username,password:randomUUID().slice(0,16),personality})
     await p.reload()
     await p.locator('#draft').waitFor()
     await api(p,'chat',{session_key:'shared',text:'我的暗号是'+username})
     await api(p,'memory',{category:'food',key:'零食',value:username+'的饼干'})
   }
   assert.notEqual((await api(a,'agent/me')).owner_id,(await api(b,'agent/me')).owner_id)
   for(const [p,personality,other] of [[a,'lively','秋雨'],[b,'efficient','小杉']]){
     assert.equal((await api(p,'agent/me')).personality,personality)
     for(const route of ['memory','chat/history?session_key=shared'])assert.ok(!json(await api(p,route)).includes(other))
   }
   assert.doesNotMatch(json(await api(desk,'admin/model-stats')),/小杉|秋雨|饼干|暗号/)
   pass('registered accounts, independent personas and memories')
 },{DEMO_FALLBACK:'1'},{testOwner:false})
 // Reuse the full production sign-in and no-refresh browser assertions on another clean DB.
 await import('./multiuser-a2a-e2e.mjs')
 console.log('PASS group 4 • real accounts, independent three-context settlement')
}
assert.ok([0,1,2,3,4].includes(group))
if(process.argv.includes('--authorized-smoke')){
 assert.ok(process.argv[1].endsWith('wave12_1-real-deepseek-smoke.mjs'))
 await batch(true)
}else{
 await new Promise(r=>stub.listen(8749,'127.0.0.1',r))
 try{
   if(!group||group===1){await stability();await auditProbes();await races()}
   if(!group||group===2){await privacyTurns();await dialogue()}
   if(!group||group===3)await batch()
   if(!group||group===4)await sessions()
 }finally{stub.close()}
}
