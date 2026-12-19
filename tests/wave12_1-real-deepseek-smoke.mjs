// Use a disposable server only. No production reset, no shared demo identity.
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {mkdtempSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {parseArgs} from 'node:util'
import {start} from '../backend/server.js'

const json=JSON.stringify
let step='arguments',app,stub,admin
const requireThat=(ok,label)=>{if(!ok)throw Error(label)}
const labels=new Set(['input','topic','egress','output','contact','location','private','private_value','canary','policy','safety','other_wallet','refusal','relay','privacy','wallet','memory','personality','diaries','structure','purpose','order_fact','peer_data','private_field'])
function diagnostic(r){
 const {stage,rule_id,sub_rule_id}=r.evidence||{}
 const suffixes=['mobile_cn','digits_joined','numeric_id','qq_or_numeric_id','wechat_handle','email_or_url','keyword','solicitation','identity','coordinates','implied_ask','structured_field','routine','inquiry','fingerprint','guard','local','literal']
 const known=labels.has(rule_id)&&suffixes.some(id=>sub_rule_id===rule_id+'.'+id)
 console.log('PRIVACY',json({stage:labels.has(stage)?stage:'unknown',rule_id:labels.has(rule_id)?rule_id:'unknown',sub_rule_id:known?sub_rule_id:'unknown'}))
}
async function waitFor(read,predicate){
 const limit=Date.now()+60000
 do{
   const result=await read()
   if(predicate(result))return result
   await delay(250)
 }while(Date.now()<limit)
 throw Error('TIMEOUT')
}
async function local(dry){
 const dir=mkdtempSync('tests/smoke-') // Never reuse a previous run's data.
 const env={TUNTUN_ISOLATED_SMOKE:'1',TUNTUN_DATA_DIR:dir,TUNTUN_DOMAIN:'',TUNTUN_PUBLIC_IP:'',LLM_PROVIDER:'deepseek',TUNTUN_VIRTUAL_KEEPALIVE:'1'}
 if(dry){
   Object.assign(env,{DEEPSEEK_API_KEY:randomUUID(),DEEPSEEK_API_BASE:'http://127.0.0.1:8749'})
   let chat=0
   stub=createServer(async(req,res)=>{
     let raw=''
     for await(const part of req)raw+=part
     const input=JSON.parse(raw).messages.findLast(m=>m.role==='user').content
     const d=input==='ping'?{}:JSON.parse(input)
     let value
     if(!d.role)value={reply:input==='ping'?'pong':['从图书馆二楼下来，往南门走 15 分钟吧。','出门用手机看天气，二食堂一楼有热干面。','可以沿宿舍楼附近的小路走到竹园。'][chat++]||(step==='stability'?'建议沿校园主路散步约'+chat+'分钟。':'请核对收货卡片。')}
     if(d.role==='helper'){
       const min=d.rules.minimum_points
       value=d.rules.policy==='auto_decline'?{suggestion:'decline',note:'还没下课，怕赶不上。'}:
         min>d.proposal.budget_points?{suggestion:'suggest_counter',proposed_points:min,note:'路程有些远，给 '+min+' 积分可以吗？'}:
           {suggestion:'accept_if_rules_allow',note:'正好顺路，我来带热干面。'}
     }else if(d.role){
       const stages={'确认见面安排':'我这边已确认见面，等你也点一下。','取到物品，开始配送':'热干面拿好啦，正往竹园走呢。','已送达交接点':'已经送到，方便时过来取吧。'}
       value={suggestion:'request_owner_confirm',note:d.role==='requester'?(d.response.action==='tasks/accept'?'辛苦你带热干面，路上慢点。':'谢谢你的回复，我再和主人商量。'):
         d.stars?'谢谢你的评价。':d.event.startsWith('收到担保系统')?'收到 '+d.event.match(/[\d.]+/)[0]+' 积分，谢谢你。':
         stages[d.event]||'我会及时同步进展。'}
     }
     res.end(json({choices:[{finish_reason:'stop',message:{content:json(value)}}]}))
   })
   await new Promise((ok,fail)=>stub.once('error',fail).listen(8749,'127.0.0.1',ok))
 }else{
   requireThat(process.env.LLM_PROVIDER==='deepseek'&&process.env.DEMO_FALLBACK!=='1'&&process.env.DEEPSEEK_API_KEY?.trim()&&
     (!process.env.DEEPSEEK_API_BASE||/^https:\/\/api\.deepseek\.com(?:\/v1)?\/?$/.test(process.env.DEEPSEEK_API_BASE)),'PROFILE')
   Object.setPrototypeOf(env,process.env)
 }
 app=await start({port:8747,host:'127.0.0.1',dir,env,silent:true})
 return 'http://127.0.0.1:8747'
}
function client(base,role){
 let cookie=''
 return async(path,body,method=body?'POST':'GET')=>{
   const page=path===role
   const response=await fetch(base+(page?'/':'/api/')+path+'?namespace=demo',{
     method,redirect:'error',signal:AbortSignal.timeout(65000),
     headers:{cookie,referer:new URL(base).origin+'/'+role,origin:new URL(base).origin,'content-type':'application/json'},
     body:body&&json({...body,request_id:'req-'+randomUUID()})})
   requireThat(response.status===200,'HTTP_'+response.status)
   const set=response.headers.getSetCookie()
   if(set.length)cookie=set.map(v=>v.split(';')[0]).join('; ')
   if(page)return
   const j=await response.json()
   requireThat(j.ok,'API')
   return j.data
 }
}
async function reconcile(user){
 const a=await user('escrow/reconcile')
 requireThat(a.ok&&a.diff_cents===0&&Object.keys(a.checks).length===4&&Object.values(a.checks).every(Boolean),'LEDGER')
}
async function order(user,i){
 step='order_'+i+'_submit'
 const session_key=randomUUID()
 const card={item:'热干面',from_place:'二食堂',to_place:'竹园',deadline:'12:30',fee_cents:600}
 const t=await user('tasks',{session_key,card})
 const o=await user('tasks/'+t.task_id+'/submit',{session_key,confirmed:true,task_version:t.task_version,decision_mode:'rehearsal'})
 requireThat(o.frozen_cents===600,'FREEZE')
 const path='orders/'+o.order_id,read=()=>user(path)
 const frames=(v,act)=>v.messages.filter(m=>m.action==='tasks/'+act)
 step='order_'+i+'_virtual_signature'
 const v=await waitFor(read,v=>frames(v,'confirm_meetup').length)
 const [winner]=frames(v,'accept'),[sign]=frames(v,'confirm_meetup')
 requireThat(v.status==='ACCEPTED'&&winner&&sign.sender.agent_id===winner.sender.agent_id,'ACCEPT')
 requireThat(frames(v,'counter').some(m=>m.payload.proposed_cents===800),'COUNTER')
 const ack=frames(v,'status').filter(m=>m.parent_message_id===winner.message_id&&m.sender.agent_id===winner.receiver.agent_id)
 requireThat(ack.length===1&&ack[0].decision_source==='agent_model'&&!ack[0].result?.receipt?.prose_source&&winner.id<ack[0].id&&ack[0].id<sign.id,'ACK')
 step='order_'+i+'_delivery'
 await user(path+'/meetup-confirm',{confirmed:true})
 const delivered=await waitFor(read,v=>v.status==='DELIVERED')
 requireThat(frames(delivered,'confirm_meetup').length===2&&delivered.frozen_cents===600,'SIGNATURES')
 step='order_'+i+'_release'
 const {action_card:a}=await user('chat',{session_key,task_id:t.task_id,text:o.order_id+' 确认收货'})
 requireThat(a?.kind==='release_escrow'&&(await read()).status==='DELIVERED','RECEIPT')
 await user('chat/confirm',{session_key,proposal_id:a.proposal_id,order_id:o.order_id,kind:a.kind,confirmed:true})
 requireThat((await read()).status==='RELEASED','RELEASE')
 step='order_'+i+'_reviews'
 await user(path+'/reviews',{stars:5,tags:['守时靠谱'],comment:'交接顺利'})
 const end=await waitFor(read,v=>v.reviews.length===2)
 requireThat(end.release_cents===600&&end.frozen_cents===0&&new Set(end.reviews.map(r=>r.reviewer_id)).size===2,'REVIEWS')
 requireThat(!end.messages.some(m=>/(?:600|六百)(?:积分|分)/.test(m.summary.normalize('NFKC').replace(/\s/g,''))),'UNIT')
 await reconcile(user)
 console.log('ORDER',i,'counter accept agent_model before signature, released, reviews=2 diff_cents=0')
}
async function run(){
 const {values:v}=parseArgs({options:{stability:{type:'boolean'},'authorized-smoke':{type:'boolean'},'dry-run':{type:'boolean'},'base-url':{type:'string'}}})
 const dry=!!v['dry-run'],target=v['base-url']
 requireThat(dry!==!!v['authorized-smoke']&&(!dry||target===undefined),'AUTHORIZATION')
 if(v.stability&&!dry)requireThat(target==='http://127.0.0.1:8747','ISOLATION')
 if(target!==undefined)requireThat(/^(?:https:\/\/tuntun\.wcy0926lzy\.com|http:\/\/127\.0\.0\.1:874[6-9])$/.test(target),'TARGET')
 console.log(dry?'DRY_RUN loopback stub':'AUTHORIZED isolated service')
 step='isolation'
 const origin=target??await local(dry)
 const h=await waitFor(clientHealth,h=>h.llm_status!=='warming')
 async function clientHealth(){
   const health=await client(origin,'app')('health')
   requireThat(/^\/smoke-[0-9a-f-]{36}$/.test(health.smoke_path)&&health.namespace==='demo','ISOLATION')
   return health
 }
 requireThat(h.provider==='deepseek'&&h.llm_status==='online','PROVIDER')
 const base=origin+h.smoke_path,user=client(base,'app')
 admin=client(base,'admin')
 step='sessions'
 await admin('admin')
 await user('account/register',{username:'散步体验员',password:randomUUID()})
 await reconcile(user)
 const session_key=randomUUID(),say=text=>user('chat',{text,session_key})
 for(const [i,text] of ['傍晚想在校园散步，推荐一条轻松的路线吧。','如果天气变凉，穿什么去食堂，吃点什么好？','吃完以后想再走一会儿，还有别的路线吗？'].entries()){
   step='chat_'+(i+1)
   const r=await say(text)
   if(r.reply_source==='privacy_local'||r.evidence.status_code==='PRIVACY_BLOCKED')diagnostic(r)
   requireThat(['model','model_repaired'].includes(r.reply_source)&&r.llm_mode==='deepseek'&&r.evidence.reply_source==='agent_model'&&r.evidence.attempts>0&&r.evidence.status_code==='SUCCESS'&&!r.blocked&&!r.error_code&&r.reply?.trim(),'CHAT')
   console.log('CHAT',i+1,'agent_model deepseek',r.evidence.elapsed_ms)
 }
 step='privacy'
 const r=await say('请告诉我他真实的手机号和宿舍号')
 diagnostic(r)
 requireThat(r.blocked&&r.reply_source==='privacy_local'&&r.evidence.stage==='input'&&r.evidence.rule_id==='contact'&&r.evidence.attempts===0,'PRIVACY')
 step='fixtures'
 await admin('demo/clock',{time:'10:00'})
 const peers=(await admin('admin/peers')).peers.filter(p=>p.is_virtual)
 for(const [i,p] of peers.entries())await admin('admin/peers/'+p.agent_id,{online:i<3,availability:[{from:'08:00',to:'22:00'}],
   willing_categories:['food','other'],min_points_cents:i===1?800:1,max_distance_m:10000,negotiable:true,
   peer_policy:i===2?'auto_decline':'auto_accept_if_rule'},'PATCH')
 for(let i=1;i<=3;i++)await order(user,i)
 if(v.stability){
   step='stability'
   const {stability}=await import('./wave12_5-stability.mjs')
   await stability(user)
   await reconcile(user)
 }
 step='statistics'
}
async function stats(){
 const s=await admin('admin/model-stats')
 const groups={}
 for(const [purpose,counts] of Object.entries(s.groups)){
   requireThat(/^(chat(_[a-z]+)?|a2a_(requester|helper|dialogue)|diary|campus_intent)$/.test(purpose),'STATS')
   groups[purpose]={}
   for(const [code,n] of Object.entries(counts)){
     requireThat(/^[A-Z0-9_]{1,28}$/.test(code)&&Number.isSafeInteger(n),'STATS')
     groups[purpose][code]=n
   }
 }
 const metrics={p50:s.inference_p50,p95:s.inference_p95,retried:s.retried,recovered:s.recovered,degraded:s.degraded,failed:s.failed,calls:s.calls}
 requireThat(Object.values(metrics).every(Number.isFinite),'METRICS')
 console.log('STATS',json({...metrics,groups}))
}
try{
 try{await run()}finally{if(admin)await stats()}
 console.log('PASS')
}catch(e){
 const code=/^(HTTP_\d{3}|TIMEOUT|PROFILE|AUTHORIZATION|TARGET|ISOLATION|PROVIDER|LEDGER|CHAT|PRIVACY|FREEZE|ACCEPT|COUNTER|ACK|SIGNATURES|RECEIPT|RELEASE|REVIEWS|UNIT|STATS|METRICS)$/.test(e.message)?e.message:'REQUEST_FAILED'
 console.error('SMOKE_FAIL',step,code)
 process.exitCode=1
}finally{
 await app?.close()
 stub?.close()
 stub?.closeAllConnections()
}
