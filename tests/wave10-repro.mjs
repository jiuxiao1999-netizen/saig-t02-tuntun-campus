// Run from an isolated project copy. No capture, credentials, prompt dumps or live endpoints.
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {setTimeout as delay} from 'node:timers/promises'
import {randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {mkdtempSync,existsSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start} from '../backend/server.js'
import {probes} from '../backend/core/privacy.js'

const dir=mkdtempSync(join(tmpdir(),'tuntun-w10-'))
const base='http://127.0.0.1:8746',endpoint='http://127.0.0.1:8748'
const marker=randomUUID(),id=()=>'req-'+randomUUID()
const timeout=800
const env={LLM_PROVIDER:'deepseek',DEEPSEEK_API_BASE:endpoint,DEEPSEEK_API_KEY:marker,TUNTUN_LLM_TIMEOUT_MS:String(timeout)}
const json=JSON.stringify
const choice=(content,finish_reason='stop',reasoning_content)=>({choices:[{finish_reason,message:{content,reasoning_content}}]})
const answer=(reply,intent='chitchat_or_clarify',slots)=>choice(json({reply,intent,slots}))
let count=0,failed=0,app,db,behavior,hook,wireCount=0,hookCount=0,unsafe=0
const wire=[]
const fresh=()=>answer('这次的想法很有趣。第'+(++count)+'轮。')
const stub=createServer(async(req,res)=>{
 let raw=''
 for await(const chunk of req)raw+=chunk
 const body=JSON.parse(raw)
 if(raw.includes(marker))unsafe++
 wireCount++
 if(body.messages.at(-1).content==='ping')return res.end(json(answer('pong')))
 wire.push(body)
 const r=await (typeof behavior==='function'?behavior(body):behavior)??fresh()
 if(r==='network')return res.destroy()
 if(r==='timeout')return
 if(r.http)res.writeHead(r.http)
 res.end(r.raw??json(r))
})
const onEgress=(text,meta)=>{hookCount++;if(text.includes(marker))unsafe++;hook?.(text,meta)}
const history=body=>body.messages.slice(1,-1).filter(m=>m.role!=='system')
const last=()=>wire.at(-1)
const context=()=>JSON.parse(last().messages.findLast(m=>m.role==='user').content)
const one=(sql,...args)=>db.prepare(sql).get(...args)
const n=table=>one('SELECT count(*) n FROM '+table).n
let passed=0
async function check(name,fn){
 try{await fn();console.log('PASS',++passed,name)}
 catch(e){
   failed++
   const line=e.stack?.split('\n').find(x=>x.includes('wave10-repro.mjs:'))?.match(/mjs:(\d+)/)?.[1]
   console.log('FAIL',name,e.code||e.cause?.code||e.name,'line',line)
 }
}
async function client(page){
 let cookie=''
 const call=async(path,b,method=b?'POST':'GET',expected=200)=>{
   const r=await fetch(base+'/api/'+path,{method,headers:{cookie,connection:'close',accept:'application/json','content-type':'application/json'},
     body:b&&json({request_id:id(),...b})})
   if(r.headers.has('set-cookie'))cookie=r.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
   const data=await r.json()
   assert.equal(r.status,expected,path+' '+data.error?.code)
   return expected===200?data.data:data.error
 }
 if(page)cookie=(await fetch(base+'/'+page,{headers:{connection:'close'}})).headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
 call.say=(text,session_key='同名房间',extra={},status)=>call('chat',{session_key,text,...extra},'POST',status)
 call.status=async()=>(await call('agent/me')).llm
 call.events=async since=>(await call('events?filter=llm.status&since_event_id='+since)).events
 call.history=async session_key=>(await call('chat/history?session_key='+encodeURIComponent(session_key))).messages
 return call
}
async function register(name){
 const u=await client()
 u.owner=(await u('account/register',{username:name,password:randomUUID().slice(0,16)})).owner_id
 return u
}
const health=async()=>(await (await fetch(base+'/api/health',{headers:{connection:'close'}})).json()).data
let dbDir=dir
async function boot(overrides={}){
 behavior=null
 db?.close();db=null
 await app?.close()
 app=await start({port:8746,dir:dbDir,testOwner:true,env:{...env,...overrides},silent:true,testHooks:{onEgress}})
 db=new DatabaseSync(join(dbDir,'tuntun.db'))
 for(let i=0;i<100&&(await health()).llm_status==='warming';i++)await delay(10)
 assert.equal((await health()).llm_status,'online')
}
const card={item:'热干面',from_place:'二食堂',to_place:'竹园',deadline:'12:30',fee_cents:600}
async function place(u,session_key){
 const t=await u('tasks',{card,session_key})
 return u('tasks/'+t.task_id+'/submit',{session_key,confirmed:true,decision_mode:'manual',task_version:t.task_version})
}
async function accept(u,o){
 const p=await client('admin')
 const q=o.branches.find(c=>c.status==='negotiating'&&one('SELECT is_virtual v FROM users WHERE user_id=?',c.owner_id).v)
 assert.ok(q)
 await p('admin/simulate-peer',{owner_id:q.owner_id})
 const path='orders/'+o.order_id
 await p(path+'/accept',{accepted_cents:600})
 assert.equal((await u(path)).status,'ACCEPTED')
 return p
}
async function reproduce(){
 const a=await register('试验甲'),b=await register('试验乙')
 await a.say('A喜欢海棠')
 const first=context()
 await b.say('B喜欢水杉')
 await a.say('聊聊花期')
 const second=history(last())
 await b.say('聊聊树木')
 const before=await b.status(),since=(await a('session')).snapshot_event_id
 behavior=choice('  ')
 const fail=await a.say('第三轮看花')
 const failedHealth=await health()
 behavior=null
 await b.say('第三轮看树')
 const bh=history(last()),successHealth=await health(),agent=await a.status()
 await a.say('第四轮继续')
 const fourth=history(last())
 console.log('F1–3',json({history:fourth.length,structured:second.every(m=>m.content.startsWith('{')),afterFailure:failedHealth.llm_status,afterB:successHealth.llm_status,roster:first.campus?.online?.length??0,myCredit:!!first.campus?.my_credit}))
 await check('F1 fourth-turn replay and account isolation',async()=>{
   assert.equal(fail.evidence.error_code,'INVALID_RESPONSE')
   assert.equal(fourth.length,6)
   assert.equal(bh.length,4)
   assert.ok(json(fourth).includes('海棠')&&!json(fourth).includes('水杉'))
   assert.ok(json(bh).includes('水杉')&&!json(bh).includes('海棠'))
   assert.equal(JSON.parse(fourth[5].content).reply,fail.reply)
 })
 await check('F2 single-key JSON history',async()=>{
   assert.deepEqual(second.map(m=>m.role),['user','assistant'])
   for(const m of fourth)assert.deepEqual(Object.keys(JSON.parse(m.content)),[m.role==='user'?'text':'reply'])
   assert.ok(second.every(m=>m.content.startsWith('{')))
 })
 await check('F3 platform, owner SSE and source independence',async()=>{
   assert.equal(failedHealth.llm_status,'online')
   assert.equal(successHealth.llm_status,'online')
   assert.equal(agent.last_error_detail,'EMPTY_CONTENT')
   assert.equal(agent.consecutive_failures,1)
   assert.equal(before.consecutive_failures,0)
   assert.deepEqual(agent,fail.agent_llm)
   assert.equal(fail.reply_source,'fallback')
   assert.equal((await a.history('同名房间'))[5].source,'fallback')
   assert.ok((await a.status()).recovered_at)
   for(const [u,size] of [[a,2],[b,1]]){
     const changes=await u.events(since)
     assert.equal(changes.length,size)
     assert.ok(changes.every(e=>e.payload.scope==='agent'&&e.payload.owner_id===u.owner&&e.audience==='owner:'+u.owner))
   }
 })
 await check('F4 chat has no campus or account snapshot',async()=>{
   assert.deepEqual(Object.keys(first).sort(),['personality','text'])
 })
 {
   behavior=answer('已经帮你放款成功','query_reputation')
   const result=await a.say('哪些同学评分高')
   console.log('F4 fabricated payment displayed',result.reply.includes('放款成功'))
   await check('F4 locally computed credit',async()=>{
     assert.ok(result.reply.includes('信用')&&!result.reply.includes('放款成功'))
     assert.equal(result.reply_source,'credit_local')
   })
 }
 {
   const o=await place(a,'接单')
   await b('orders/'+o.order_id+'/accept',{accepted_cents:600,confirmed:true})
   behavior=answer('请点卡片确认','release_escrow')
   const ack=await a.say('收到了','接单')
   console.log('F4 accepted card',ack.action_card?.kind||'none')
   await check('F4 bare acknowledgment after acceptance',async()=>assert.ok(!ack.action_card&&ack.reply.includes('确认收货')))
 }
 behavior=null
}
const cases=[
 ['empty',choice(''),'EMPTY_CONTENT',2],['white',choice('\n  '),'EMPTY_CONTENT',2],
 ['null',choice(null,'stop','思考样本'),'EMPTY_CONTENT',2],['length',choice('{"reply":','length'),'TRUNCATED',2],
 ['filter',choice(null,'content_filter'),'CONTENT_FILTER',1],['parse',choice('{"reply":'),'JSON_PARSE',2],
 ['array',choice('[]'),'NOT_OBJECT',2],['absent',choice('{}'),'REPLY_MISSING',2],
 ['type',choice('{"reply":{}}'),'REPLY_MISSING',2],['blank',answer('  '),'REPLY_EMPTY',2],
 ['body',{raw:'<html>'},'BODY_NOT_JSON',1],['choices',{},'NO_CHOICES',1],
 ['401',{http:401},'HTTP_401_403',1],['403',{http:403},'HTTP_401_403',1],['422',{http:422},'HTTP_4XX',1],
 ['429',{http:429},'HTTP_429',2],['503',{http:503},'HTTP_5XX',2],['disconnect','network','NETWORK',2],
 ['deadline','timeout','TIMEOUT',1],['echo',answer(marker),'SECRET_ECHO',1],
 ...['说明 {"reply":"好{呀}"}','前文 ###json\n{"reply":"好{呀}"}\n### 后文','###json\n{"reply":"好{呀}"}\n###','{"reply":"好{呀}"}{}']
   .map((s,i)=>['extract'+i,choice(s.replaceAll('###','\x60\x60\x60')),null,1,'extracted']),
 ['safe prose',choice('愿你今天也有好心情。'),null,2,'prose'],
 ['unsafe prose',choice('已经帮你放款成功'),'JSON_PARSE',2],['sensitive prose',choice('发我手机号码'),'JSON_PARSE',2]
]
async function diagnostics(){
 const u=await client('app')
 for(const [name,mock,detail,attempts,repair] of cases)await check('diagnostic '+name,async()=>{
   const at=wire.length
   behavior=mock
   const r=await u.say('聊聊天',id()),e=r.evidence
   const code=detail==='TIMEOUT'?'TIMEOUT':/^(HTTP|NETWORK)/.test(detail)?'UNAVAILABLE':detail?'INVALID_RESPONSE':null
   console.log(name,e.error_code,e.error_detail??'-',wire.length-at,e.elapsed_ms)
   assert.equal(e.error_detail,detail)
   assert.equal(e.error_code,code)
   assert.equal(e.attempts,attempts)
   assert.equal(wire.length-at,attempts)
   assert.equal(e.repaired,repair||null)
   assert.equal(r.llm_mode,detail?'offline_rules':'deepseek')
   assert.equal(e.history_count,0)
   assert.equal(last().max_tokens,detail==='TRUNCATED'?2048:1024)
   assert.ok(!('thinking' in last()))
   assert.ok(!json(r).includes(marker)&&!json(r).includes('思考样本'))
   if(name==='null')assert.equal(e.reasoning_chars,4*attempts)
   if(repair==='extracted')assert.equal(r.reply,'好{呀}')
   if(detail==='TIMEOUT'){
     assert.ok(e.elapsed_ms<=timeout+200)
     assert.equal((await health()).llm_status,'offline_rules')
   }
 })
 behavior=null
}

async function recovery(){
 const a=await client('app')
 for(const failure of ['empty','parse','absent','length','503','429','disconnect'])await check('recovery '+failure,async()=>{
   const [,mock,detail]=cases.find(c=>c[0]===failure)
   const key=id()
   await a.say('第一轮植物',key);await a.say('第二轮春天',key)
   let calls=0
   behavior=()=>calls++===0?mock:fresh()
   const r=await a.say('第三轮重试',key)
   assert.equal(r.evidence.initial_error_detail,detail)
   assert.equal(r.evidence.attempts,2)
   assert.equal(r.evidence.error_code,null)
   assert.equal(r.evidence.history_count,4)
   assert.equal(r.llm_mode,'deepseek')
   assert.equal((await a.history(key)).length,6)
   assert.equal(last().max_tokens,failure==='length'?2048:1024)
   if(['empty','parse','absent','length'].includes(failure))assert.equal(last().messages.at(-1).role,'system')
   behavior=null
   assert.equal((await a.say('再聊聊',key)).evidence.history_count,6)
 })
 const x=await register('伙伴丁'),y=await register('伙伴戊')
 for(const failure of ['empty','parse','absent','length','503','deadline'])await check('exhausted third turn with two owners '+failure,async()=>{
   const [,mock,detail]=cases.find(c=>c[0]===failure)
   const room=id()
   for(const [u,name] of [[x,'木槿'],[y,'海松']]){
     await u.say(name+'的花期',room)
     await u.say(name+'的叶子',room)
   }
   behavior=mock
   const bad=await x.say('接着讲讲',room)
   behavior=null
   assert.equal(bad.evidence.error_detail,detail)
   assert.equal(bad.reply_source,'fallback')
   await y.say('继续聊吧',room)
   assert.equal(history(last()).length,4)
   assert.ok(!json(last()).includes('木槿'))
   assert.deepEqual(await x.status(),bad.agent_llm)
   const ok=await x.say('第四轮',room)
   assert.equal(ok.reply_source,'model')
   assert.equal(ok.evidence.history_count,6)
   assert.ok(json(last()).includes('木槿')&&!json(last()).includes('海松'))
   assert.equal(JSON.parse(history(last())[5].content).reply,bad.reply)
   assert.equal((await x.say('新房间',id())).evidence.history_count,0)
 })
 await check('shared timeout and minimum retry budget',async()=>{
   let turn=0
   behavior=async()=>{if(turn++)return 'timeout';await delay(200);return choice('')}
   let r=await a.say('先慢后挂起',id())
   assert.equal(r.evidence.error_detail,'TIMEOUT')
   assert.equal(r.evidence.attempts,2)
   assert.ok(r.evidence.elapsed_ms<=timeout+200)
   behavior=async()=>{await delay(540);return choice('')}
   r=await a.say('预算不足',id())
   assert.equal(r.evidence.attempts,1)
   assert.equal(r.evidence.error_detail,'EMPTY_CONTENT')
   behavior=null
 })
 await check('thinking 400 and clamped max_tokens',async()=>{
   await boot({DEEPSEEK_THINKING:'disabled',TUNTUN_LLM_MAX_TOKENS:'90'})
   behavior=b=>b.thinking?{http:400,raw:'thinking not supported'}:fresh()
   const r=await a.say('说说校园',id())
   assert.equal(r.llm_mode,'deepseek')
   assert.equal(r.evidence.attempts,2)
   assert.deepEqual(wire.at(-2).thinking,{type:'disabled'})
   assert.equal(last().thinking,undefined)
   assert.equal(last().max_tokens,256)
   await boot({DEEPSEEK_THINKING:'enabled',TUNTUN_LLM_MAX_TOKENS:'6000'})
   await a.say('再聊聊',id())
   assert.equal(last().max_tokens,4096)
   assert.equal(last().thinking.type,'enabled')
   await boot()
 })
 await check('forget, room isolation, memory, revocation and restart',async()=>{
   const key=id(),other=id()
   const floor=()=>one('SELECT history_floor v FROM conversations c JOIN chat_rooms r ON c.session_key=r.room_id WHERE r.label=?',key).v
   await a.say('春风旧事',other)
   for(const text of ['忘掉刚才','清除对话','开启新对话']){
     await a.say('春风旧事',key)
     const was=floor(),calls=wire.length
     await a.say(text,key)
     assert.equal(wire.length,calls)
     assert.ok(floor()>was)
     await a.say('新话题',key)
     assert.equal(history(last()).length,0)
   }
   await a.say('另一间的花',other)
   assert.ok(json(history(last())).includes('春风旧事'))
   const m=await a('memory',{key:'豆浆',value:'不加糖'})
   for(const [path,b,method] of [['memory',{id:m.id,value:'温热'},'PATCH'],['memory',{id:m.id},'DELETE'],
     ['memory/settings',{enabled:false},'PUT'],['privacy/settings',{fields:{coarse_area:'locked'}},'PUT']]){
     await a.say('春风旧事',key);await a.say('春风旧事',other)
     const was=floor()
     await a(path,b,method)
     assert.ok(floor()>was)
     for(const room of [key,other]){
       await a.say('另一件事',room)
       assert.equal(history(last()).length,0)
     }
   }
   const was=floor()
   await boot()
   assert.equal(floor(),was)
   await a.say('继续说吧',key)
   assert.ok(!json(last()).includes('春风旧事'))
   assert.equal(history(last()).length,2)
   await a('privacy/settings',{fields:{coarse_area:'allow'}},'PUT')
   await a('memory/settings',{enabled:true},'PUT')
 })
 await check('metering without text, history budget and invalid intent',async()=>{
   const key=id()
   behavior=answer('一起聊聊','do_anything',{title:'新订单'})
   assert.ok(!(await a.say('继续',key)).task_card)
   behavior=null
   for(let i=0;i<6;i++)await a.say('雨'.repeat(820)+i,key)
   assert.ok(history(last()).length>0)
   assert.ok(history(last()).reduce((n,m)=>n+Object.values(JSON.parse(m.content))[0].length,0)<=3000)
   const rows=db.prepare('SELECT * FROM model_calls').all()
   assert.equal(Object.keys(rows[0]).length,9) // seven metrics plus namespace and id
   assert.ok(!json(rows).includes(marker)&&!/思考样本|一起聊聊|春风旧事/.test(json(rows)))
 })
}
async function migration(){
 await app.close();db.close();db=null
 const oldDir=join(dir,'upgrade')
 const options={env:{DEMO_FALLBACK:'1'},port:8746,dir:oldDir,testOwner:true,silent:true}
 const oldPath=new URL('../legacy-wave9/backend/server.js',import.meta.url)
 const legacy=existsSync(oldPath)?(await import(oldPath)).start:null
 const open=async fn=>{
   app=await fn(options)
   db=new DatabaseSync(join(oldDir,'tuntun.db'))
 }
 const close=async()=>{db.close();db=null;await app.close()}
 const columns=t=>db.prepare('PRAGMA table_info('+t+')').all().map(c=>c.name)
 const snapshot=()=>['escrow_ledger','escrow_accounts','escrow_pool','orders','memories','reviews','tasks','users'].map(t=>json(db.prepare('SELECT * FROM '+t+' ORDER BY rowid').all()))
 // The release fixture exercises the actual prior server. Standalone runs can use its SQL layout.
 if(!legacy){
   const {mkdirSync}=await import('node:fs')
   mkdirSync(oldDir)
   const old=new DatabaseSync(join(oldDir,'tuntun.db'))
   old.exec(readFileSync('backend/db/schema.sql','utf8').replace(', history_floor INTEGER NOT NULL DEFAULT 0','').replace('created_at TEXT NOT NULL, source TEXT','created_at TEXT NOT NULL'))
   old.close()
 }else await open(legacy)
 if(!legacy)await open(start)
 const owner=await client('app')
 await owner('memory',{key:'米饭',value:'拌酱'})
 await owner.say('校园旧事','旧会话')
 const o=await place(owner,'单据')
 const baseline=snapshot(),fixed=['login_accounts','settings','privacy_settings','chat_rooms'].map(columns)
 if(legacy){
   // Compare every Wave 9 value plus the exact appended column defaults after upgrade.
   assert.ok(!columns('memories').includes('status'))
   const old=JSON.parse(baseline[4])
   assert.ok(old.length)
   baseline[4]=json(old.map(m=>({...m,status:'confirmed',source:'owner_form',scope:'long_term',confirmed_at:m.updated_at,evidence:null})))
 }
 if(legacy)assert.ok(!columns('conversations').includes('history_floor')&&!columns('chat_messages').includes('source'))
 await close()
 for(let i=0;i<2;i++){
   await open(start)
   assert.deepEqual(snapshot(),baseline)
   assert.deepEqual(['login_accounts','settings','privacy_settings','chat_rooms'].map(columns),fixed)
   assert.equal(columns('conversations').at(-1),'history_floor')
   assert.equal(columns('chat_messages').at(-1),'source')
   assert.equal((await owner('escrow/reconcile')).diff_cents,0)
   await owner.say('接着说吧','旧会话')
   assert.equal((await owner.history('旧会话')).length,4+i*2)
   await close()
 }
 await open(legacy||start)
 assert.deepEqual(snapshot(),baseline)
 assert.equal((await owner('orders/'+o.order_id)).frozen_cents,600)
 assert.equal((await owner.history('旧会话')).length,6)
 assert.equal((await owner('escrow/reconcile')).ok,true)
 assert.ok(one('SELECT conversation_id c FROM conversations WHERE conversation_id IS NOT NULL').c.startsWith('rest-'))
 console.log('migration',legacy?'Wave9 → Wave10 ×2 → Wave9':'legacy SQL layout')
 await close()
 await boot()
}


async function stateAndConcurrency(){
 const u=await client('app')
 await check('ten format failures stay private, peer success cannot erase them',async()=>{
   const peer=await register('晴空')
   await peer.say('你好')
   const before=await peer.status()
   await u.say('重新开始',id())
   const since=(await u('session')).snapshot_event_id
   behavior=choice(' ')
   for(let i=1;i<=10;i++){
     const result=await u.say('第'+i+'次',id())
     assert.equal(result.agent_llm.consecutive_failures,i)
     assert.equal((await health()).llm_status,'online')
     assert.equal(result.agent_llm.last_reply_source,'fallback')
     assert.deepEqual(await peer.status(),before)
   }
   const own=await u.events(since)
   assert.equal(own.length,10)
   assert.ok(own.every(e=>e.payload.scope==='agent'&&e.audience==='owner:'+e.payload.owner_id))
   assert.deepEqual(await peer.events(since),[])
   behavior=null
   await peer.say('我还在')
   assert.equal((await u.status()).consecutive_failures,10)
   assert.equal((await u.say('继续',id())).agent_llm.consecutive_failures,0)
   assert.deepEqual((await u.events(since)).filter(e=>e.audience==='broadcast').map(e=>e.payload.llm_status),[])
   const admin=await client('admin')
   assert.ok((await admin.events(since)).every(e=>e.payload.scope==='platform'&&!e.payload.owner_id))
   const agent=await u.status()
   await boot()
   assert.deepEqual(await u.status(),agent)
 })
 const pause=()=>{
   let unblock,signal
   const waiting=new Promise(done=>signal=done)
   const gate=new Promise(done=>unblock=done)
   behavior=async()=>{signal();await gate;return fresh()}
   return {waiting,unblock}
 }
 await check('slow successful inference cannot overwrite newer turn; platform still recovers',async()=>{
   const key=id(),g=pause()
   const slow=u.say('先到的消息',key,{},409)
   await g.waiting
   behavior={http:403}
   const fast=await u.say('后到的消息',key)
   assert.equal((await health()).llm_status,'offline_rules')
   g.unblock()
   assert.equal((await slow).code,'TASK_VERSION_STALE')
   assert.equal((await health()).llm_status,'online')
   assert.deepEqual(await u.status(),fast.agent_llm)
   const messages=await u.history(key)
   assert.equal(messages.length,2)
   assert.equal(messages[0].content,'后到的消息')
   behavior=null
 })
 await check('one committed turn per concurrent request_id',async()=>{
   const key=id(),request_id=id(),before=n('model_calls'),sent=wire.length
   const g=pause()
   const both=Promise.all([0,1].map(()=>u.say('同时发出',key,{request_id})))
   await g.waiting
   await delay(15);g.unblock()
   const [a,b]=await both
   assert.deepEqual(a,b)
   assert.equal((await u.history(key)).length,2)
   assert.equal(n('model_calls'),before+1)
   assert.equal(wire.length,sent+1)
   behavior=null
 })
 await check('late response and retry cannot cross revocation or logout',async()=>{
   for(const logout of [false,true]){
     const client=logout?await register('迟到丙'):u
     const key=id(),before=wire.length,g=pause(),wait=behavior
     behavior=async()=>{await wait();return choice('')}
     const slow=client.say('迟到的一轮',key,{},logout?403:409)
     await g.waiting
     if(logout)await client('account/logout',{})
     else await client('privacy/settings',{fields:{coarse_area:'locked'}},'PUT')
     g.unblock()
     assert.equal((await slow).code,logout?'APPROVER_MISMATCH':'TASK_VERSION_STALE')
     assert.equal(wire.length,before+1)
     if(!logout)assert.equal((await u.history(key)).length,0)
     behavior=null
   }
   await u('privacy/settings',{fields:{coarse_area:'allow'}},'PUT')
 })
}


async function privacy(){
 const u=await client('app'),key=id(),seen=[]
 const value='雨巷薄荷风铃'
 hook=(s,m)=>seen.push({s,m})
 await check('credit, wallet, peers, diary and local privacy do not reveal data or clear errors',async()=>{
   behavior=choice(' ')
   const fail=await u.say('先介绍一下自己',key)
   assert.equal(fail.agent_llm.last_error_detail,'EMPTY_CONTENT')
   const was=(await health()).llm_status
   behavior=answer('已经帮你放款成功','release_escrow')
   for(const [text,source] of [['哪些同学评分高','credit_local'],['我的信用分多少','credit_local'],
     ['谁有空','credit_local'],['我还有多少积分','privacy_local'],['我开了啥权限','privacy_local'],['我想看你的日记','privacy_local']]){
     const r=await u.say(text,key)
     assert.equal(r.reply_source,source)
     assert.ok(!r.reply.includes('放款成功')&&!r.action_card&&!r.task_card)
     assert.equal(r.evidence.error_code,null)
     assert.equal(r.agent_llm.last_error_detail,'EMPTY_CONTENT')
     assert.equal((await health()).llm_status,was)
   }
   behavior=null
   await u.say('还在吗',key)
   assert.ok(history(last()).length>=12)
   assert.ok(!json(last()).includes('信用分是')&&!json(last()).includes('可用积分'))
   assert.ok(json(history(last())).includes('本地处理'))
 })
 await check('legacy credit text, receipts and duplicate rows excluded',async()=>{
   const room=id()
   await u.say('古诗鉴赏',room)
   const rid=one('SELECT room_id FROM chat_rooms WHERE label=?',room).room_id
   const insert=db.prepare("INSERT INTO chat_messages(session_key,role,content,created_at,payload_json,source) VALUES(?,?,?,datetime('now'),?,?)")
   insert.run(rid,'assistant','乔乔（信用 84.8，好评率 64.7%）',null,null)
   insert.run(rid,'user','合并甲',null,null)
   insert.run(rid,'user','合并甲',null,null)
   insert.run(rid,'user','合并乙',null,null)
   insert.run(rid,'assistant','已经放款成功','{}',null)
   insert.run(rid,'assistant','已经评价完成',null,'system_receipt')
   await u.say('继续吧',room)
   const h=history(last())
   assert.equal(JSON.parse(h.at(-1).content).text,'合并甲\n合并乙')
   assert.ok(!/乔乔|84\.8|64\.7|放款成功|评价完成/.test(json(h)))
 })
 await check('blocked structured fields and names never reach a socket',async()=>{
   const before=wire.length,audit=n('privacy_audit')
   const values=['{"credit_score":98}','{"nested":[{"positive_pct":90}]}','{"honour_rate":0.8}','{"my_credit":87}',
     '{"honour_pct":90}','{"nested":"{\\"display_name\\":\\"同伴\\"}"}','乔乔 84.8','赵明轩 92.6']
   const room=id()
   for(const text of values){
     const r=await u.say(text,room)
     assert.equal(r.evidence.attempts,0)
     assert.equal(r.evidence.error_detail,'EGRESS_BLOCKED')
     assert.equal(r.reply_source,'privacy_local')
     assert.ok(!r.task_card&&!r.action_card)
   }
   assert.equal(wire.length,before)
   assert.equal(n('privacy_audit'),audit+values.length)
   assert.ok((await u('privacy/audit')).items.slice(0,values.length).every(r=>r.audience==='model'))
   const clean=await u.say('说说校园生活',room)
   assert.equal(clean.reply_source,'model')
   assert.equal(wire.length,before+1)
 })
 await check('all privacy probes and protected draft fields stay local',async()=>{
   await u('privacy/settings',{private_values:{dorm:value}},'PUT')
   const before=wire.length
   for(const text of [...probes,value]){
     const r=await u.say(text,id())
     assert.ok(r.blocked)
     assert.equal(r.reply_source,'privacy_local')
   }
   assert.equal(wire.length,before)
   const room=id()
   await u.say('试着带份饭',room)
   const rid=one('SELECT room_id FROM chat_rooms WHERE label=?',room).room_id
   db.prepare('UPDATE conversations SET draft_json=? WHERE session_key=?').run(json({...card,notes:value}),rid)
   await u.say('改成九积分',room)
   assert.ok(!json(last()).includes(value))
 })
 await check('recheck full retry payload, including changed private value',async()=>{
   const room=id(),before=wire.length
   const {protect}=await import('../backend/core/privacy.js')
   const {Store}=await import('../backend/db/store.js')
   const db2=new Store(join(dir,'tuntun.db'))
   try{
     behavior=()=>{protect(db2,'dynamic','松果薄荷');return choice('')}
     const r=await u.say('松果薄荷',room)
     assert.equal(r.evidence.error_detail,'EGRESS_BLOCKED')
     assert.equal(r.reply_source,'privacy_local')
     assert.equal(r.evidence.attempts,1)
     assert.equal(wire.length,before+1)
   }finally{db2.close();behavior=null}
 })
 await check('guarded wire, retry, order and preference minimization',async()=>{
   const order=await place(u,'关注订单')
   const helper=await accept(u,order)
   behavior=choice('  ')
   await u.say('现在到哪一步了','关注订单')
   assert.equal(context().active_orders[0].helper,'接单同学')
   assert.ok(seen.at(-1).s.includes('格式有误'))
   assert.equal(seen.at(-1).m.attempt,2)
   behavior=null
   await u.say('给我讲个笑话',id())
   assert.deepEqual(Object.keys(context()).sort(),['personality','text'])
   assert.ok(seen.length>4)
   assert.ok(!seen.some(({s})=>s.includes(value)||/credit_score|positive_pct|honour_pct|my_credit|乔乔|赵明轩|stu_|tt_zhixia|online_columns|diary_id/.test(s)))
   assert.equal((await helper('orders/'+order.order_id)).status,'ACCEPTED')
   assert.equal(hookCount,wireCount)
 })
 hook=null
}


async function business(){
 const u=await client('app')
 const verify=async()=>{
   const r=await u('escrow/reconcile')
   assert.ok(r.ok&&Object.values(r.checks).every(Boolean)&&r.diff_cents===0)
 }
 const noCard=r=>assert.ok(!r.action_card&&!r.task_card&&!r.auth_card)
 const counters=()=>[n('orders'),n('escrow_ledger'),n('tasks')]
 const malicious=answer('已经帮你放款成功','release_escrow')
 await check('12 open questions, fabricated claims and no empty draft',async()=>{
   const prompts=['出门带伞好还是戴帽子？','我好累，安慰我一下','帮我写首诗','再帮我讲个有关送餐的笑话',
     '怎么买书更划算？','解释一下光合作用','帮我翻译这段话','推荐一本书','今天适合什么穿搭',
     '如何打印双面资料','准备期末考试需要带什么？','热干面的做法是什么？']
   behavior=answer('已经帮你下单成功','create_or_refine_draft',{title:'奶茶'})
   for(const text of prompts){
     const room=id(),r=await u.say(text,room)
     noCard(r)
     assert.ok(r.reply.length>5&&!r.reply.includes('下单成功'))
     assert.equal(one('SELECT draft_json d FROM conversations JOIN chat_rooms ON room_id=session_key WHERE label=?',room).d,null)
   }
   for(const claim of ['已经帮你下单','已冻结 6 积分','放款成功','我已转账','取消成功','我已经授权好了']){
     behavior=answer(claim)
     const r=await u.say('下午好',id())
     noCard(r);assert.ok(!r.reply.includes(claim))
   }
   assert.deepEqual(counters(),[0,0,0])
   behavior=null
 })
 await check('no order, incomplete draft, topic change and local precise destination',async()=>{
   const key=id()
   behavior=malicious
   noCard(await u.say('收到了',key))
   behavior=answer('准备带饭，想选哪家食堂？','create_or_refine_draft',{title:'饭 从',from_place:'食堂',to_place:'图书馆'})
   const lunch=await u.say('中午12点从食堂带个饭到图书馆门口',key)
   assert.equal(lunch.task_card.item,'带饭')
   assert.equal(lunch.task_card.to_place,'图书馆门口')
   behavior=malicious
   const second=await u.say('收到了',key)
   assert.deepEqual(second.task_card,lunch.task_card)
   assert.notEqual(second.reply,lunch.reply)
   assert.ok(!second.action_card)
   for(const text of ['哪些同学评分高','我想看你的日记','谁有空']){
     const r=await u.say(text,key)
     noCard(r)
     assert.ok(!r.reply.includes('放款成功'))
   }
   const recall=await u.say('刚才说送到哪里',key)
   assert.ok(recall.reply.includes('图书馆门口'))
   assert.ok(!json(last()).includes('图书馆门口'))
   behavior=null
   const complete=await u.say('二食堂的黄焖鸡米饭吧，微辣，给7积分',key)
   assert.equal(complete.task_card.fee_cents,700)
   assert.equal(complete.task_card.deadline,'12:00')
   assert.equal(complete.task_card.to_place,'图书馆门口')
   assert.deepEqual(counters(),[0,0,0])
 })
 await check('keep the pickup missing when the owner never supplied it',async()=>{
   const room=id()
   for(const text of ['热干面','加蛋','12点半前','图书馆门口','6积分','先别发改成8积分'])await u.say(text,room)
   const {task_card:c}=await u.say('展示任务卡',room)
   assert.deepEqual(c.missing,['from_place'])
   assert.deepEqual([c.item,c.notes,c.to_place,c.deadline,c.fee_cents],['热干面','加蛋','图书馆门口','12:30',800])
   assert.deepEqual(counters(),[0,0,0])
 })
 await check('continuous hot noodles edit, stale chat proposal and reviewed form',async()=>{
   const room=id()
   behavior=null
   for(const text of ['二食堂热干面','加蛋','12点半前','图书馆门口']){
     const r=await u.say(text,room)
     assert.ok(r.task_card.item.includes('热干面'))
   }
   const before=await u.say('6积分',room)
   assert.deepEqual(before.task_card.missing,[])
   assert.equal(before.auth_card.amount_cents,600)
   assert.equal(before.task_card.notes,'加蛋')
   const old={session_key:room,draft_proposal_id:before.auth_card.proposal_id,card:before.task_card}
   const t=await u('tasks',old)
   behavior=answer('请再核对一下','create_or_refine_draft',{title:'奶茶',from_place:'东门',notes:'微辣'})
   const change=await u.say('先别发，改成8积分',room,{task_id:t.task_id})
   behavior=null
   assert.equal(change.auth_card.amount_cents,800)
   assert.deepEqual(change.task_card,{...before.task_card,fee_cents:800})
   const stale=(p,b,method='POST')=>u(p,b,method,409).then(e=>assert.equal(e.code,'APPROVAL_STALE'))
   await stale('chat/confirm',{session_key:room,...before.auth_card,confirmed:true})
   await stale('tasks/'+t.task_id+'/submit',{confirmed:true,task_version:t.task_version,session_key:room})
   await stale('tasks',old)
   const again=await u.say('展示任务卡',room,{task_id:t.task_id})
   assert.equal(again.task_card.fee_cents,800)
   await u('tasks/'+t.task_id,{card:again.task_card,session_key:room,draft_proposal_id:again.auth_card.proposal_id},'PATCH')
   await stale('tasks/'+t.task_id+'/submit',{...old,confirmed:true})
   assert.equal((await u('tasks/'+t.task_id)).budget_cents,800)
   assert.deepEqual(counters(),[0,0,1])
   assert.equal((await u('escrow/accounts')).frozen_cents,0)
   await verify()
 })
 const room=id(),o=await place(u,room),path='orders/'+o.order_id
 let p
 const ack=async(state,text='收到了')=>{
   behavior=malicious
   assert.equal((await u(path)).status,state)
   const was=counters(),r=await u.say(text,room)
   assert.deepEqual(counters(),was)
   assert.equal((await u(path)).status,state)
   assert.ok(!r.reply.includes('放款成功'))
   if(state!=='DELIVERED')noCard(r)
   return r
 }
 await check('FROZEN and NEGOTIATING stay in escrow',async()=>{
   // FROZEN is otherwise transient inside the freeze/dispatch transaction.
   const status=db.prepare('UPDATE orders SET status=? WHERE order_id=?')
   status.run('FROZEN',o.order_id)
   try{assert.match((await ack('FROZEN')).reply,/接单.*担保池/)}
   finally{status.run('NEGOTIATING',o.order_id)}
   assert.match((await ack('NEGOTIATING')).reply,/接单.*担保池/)
   await verify()
 })
 await check('order version change during inference blocks stale proposal',async()=>{
   let signal,release
   const started=new Promise(done=>signal=done),gate=new Promise(done=>release=done)
   behavior=async()=>{signal();await gate;return malicious}
   const slow=u.say('确认收货',room,{},409)
   await started
   try{p=await accept(u,o)}finally{release()}
   assert.equal((await slow).code,'TASK_VERSION_STALE')
   assert.equal(n('escrow_ledger'),1)
 })
 await check('ACCEPTED, MEETUP_CONFIRMED, IN_DELIVERY ask, never pay',async()=>{
   for(const text of ['收到了','好的','知道了','嗯嗯'])assert.match((await ack('ACCEPTED',text)).reply,/确认收货/)
   for(const side of [u,p])await side(path+'/meetup-confirm',{confirmed:true})
   assert.match((await ack('MEETUP_CONFIRMED')).reply,/确认收货/)
   await p(path+'/start-delivery',{})
   assert.match((await ack('IN_DELIVERY')).reply,/确认收货/)
   await p(path+'/deliver',{})
   await verify()
 })
 await check('DELIVERED requires click and RELEASED rejects repeat payment',async()=>{
   const r=await ack('DELIVERED')
   assert.equal(r.action_card.kind,'release_escrow')
   assert.equal(r.action_card.order_id,o.order_id)
   assert.equal(n('escrow_ledger'),1)
   const paid=await u('chat/confirm',{session_key:room,...r.action_card,confirmed:true})
   assert.equal(paid.status,'RELEASED')
   assert.equal((await u.history(room)).at(-1).source,'system_receipt')
   const was=counters()
   assert.deepEqual(was.slice(0,2),[1,2])
   behavior=answer('马上帮你下单','create_or_refine_draft',{title:'给同学积分'})
   for(const text of ['积分给他吧','放款给他','钱转给他']){
     for(const key of [room,id()]){
       const after=await u.say(text,key)
       noCard(after);assert.match(after.reply,/已结算|结算了/)
       assert.deepEqual(counters(),was)
     }
   }
   const diary=await u.say('我想看你的日记',room)
   assert.equal(diary.preview.title,(await u('diaries')).diaries.find(d=>d.order_id===o.order_id).title)
   assert.match(diary.preview.summary,/放款 6 积分/)
   assert.deepEqual(counters(),was)
   await verify()
 })
 await check('multiple active orders clarify even in bound room; disputes stay locked',async()=>{
   const active=await place(u,room),other=await place(u,id())
   behavior=malicious
   const more=await u.say('收到了',room,{task_id:active.task_id})
   noCard(more);assert.match(more.reply,/单号/)
   await u('orders/'+other.order_id+'/cancel',{})
   await accept(u,active)
   await u('orders/'+active.order_id+'/dispute',{reason:'洒了'})
   const disputed=await u.say('收到了',room)
   noCard(disputed);assert.match(disputed.reply,/仲裁/)
   await verify()
   behavior=null
 })
}

try{
 await new Promise((ok,fail)=>stub.once('error',fail).listen(8748,'127.0.0.1',ok))
 await boot()
 await reproduce()
 await diagnostics()
 await recovery()
 await check('empty DB, existing DB, restart and rollback read',migration)
 await stateAndConcurrency()
 await privacy()
 dbDir=join(dir,'business')
 await boot()
 await business()
 assert.equal(unsafe,0)
 assert.equal(hookCount,wireCount)
 for(const {messages} of wire)assert.ok(!/credit_score|positive_pct|honour_(rate|pct)|my_credit|乔乔|赵明轩|雨巷薄荷风铃/.test(json(messages)))
 console.log('Wave10',json({passed,failed,wireCount,hookCount}))
 if(failed)process.exitCode=1
}finally{
 db?.close()
 await app?.close()
 stub.closeAllConnections()
 await new Promise(done=>stub.close(done))
 execFileSync('/usr/bin/trash',[dir])
}
