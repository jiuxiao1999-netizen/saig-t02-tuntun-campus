import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {join} from 'node:path'
import {readFileSync} from 'node:fs'
import {validate} from '../backend/core/protocol.js'
import {sanitizeForModel,probes} from '../backend/core/privacy.js'
import {Store} from '../backend/db/store.js'
import {reconcile} from '../backend/core/ledger.js'
import {verifyLedger} from '../backend/core/requests.js'
import {seed as seedStore} from '../backend/db/seeds.js'
import * as engine from '../backend/core/negotiation.js'
export async function checks({server,dir,base,client,pass,req,app,admin,peer,make,submit,info,check,post,card,order,race,a,b}){
 const winner=race[0].status===200?a:b
 const loser=winner===a?b:a
 const sim=await winner('session')
 const oid=order
 const db=new DatabaseSync(join(dir,'tuntun.db'),{readOnly:true})
 const one=(q,...args)=>db.prepare(q).get(...args)
 const all=(q,...args)=>db.prepare(q).all(...args)
 const stringify=JSON.stringify
 const frame=async(o,action,payload={},extra={})=>({protocol_version:'tuntun.a2a/2.0',message_id:'msg-'+randomUUID(),task_id:o.task_id,order_id:o.order_id,task_version:o.task_version,
   sender:{agent_id:sim.actor_id.replace('stu_','tt_'),owner_id:sim.actor_id,display_name:sim.display_name,role:'peer_agent'},
   receiver:{agent_id:'tt_me',owner_id:'stu_me',display_name:'我的豚豚',role:'owner_agent'},action,payload,timestamp:new Date().toISOString(),...extra})
 try{
 const o=await info(order)
 for(const path of ['auth/tokens','auth/tokens/a/revoke','memory','reviews',...['release','price-decision','meetup-confirm','cancel','reviews'].map(a=>'orders/'+order+'/'+a)]){
   assert.equal((await admin(path,{},403)).code,'ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION')
 }
 for(const path of ['diaries','chat/history','memory','auth/tokens'])await admin(path,null,403)
 await app('admin/peers',null,403)
 await app('session/switch-role',{actor_type:'admin'},403)
 await winner('admin/peers',null,403)
 await post(loser,order,'meetup-confirm',{},403)
 await app('demo/reset',{scenario:'main'},403)
 pass('管理端禁止代批、角色越界、普通用户重置与切角色拦截')
 const loc={confirmed:true,task_id:o.task_id,grantee_agent_id:o.helper_agent_id,kind:'share_location',fields:['exact_location'],purpose:'交接确认'}
 await app('auth/tokens',loc,422)
 await app('privacy/settings',{fields:{exact_location:'prompt'}},200,'PUT')
 assert.equal((await winner('orders/'+order)).task.to_place,'图书馆')
 const prompt=await app('chat',{task_id:o.task_id,text:'分享位置'})
 assert.equal(prompt.auth_card.kind,'share_location')
 assert.ok(prompt.auth_card.requires_confirmation)
 assert.equal((await winner('orders/'+order)).task.to_place,'图书馆')
 await app('auth/tokens',{...loc,confirmed:undefined},409)
 const grant=await app('auth/tokens',loc)
 assert.equal((await winner('orders/'+order)).task.to_place,'图书馆南门')
 assert.equal((await admin('orders/'+order)).task.to_place,'图书馆')
 assert.equal(grant.status,'active');assert.ok(grant.digest)
 await app('auth/tokens/'+grant.auth_id+'/revoke',{})
 assert.equal((await winner('orders/'+order)).task.to_place,'图书馆')
 assert.equal((await app('auth/tokens')).tokens.find(a=>a.auth_id===grant.auth_id).status,'revoked')
 await app('auth/tokens',{...loc,expires_at:'2020-01-01T00:00:00Z'},409)
 await post(app,order,'release',{},409)
 pass('位置默认锁定、授权范围、撤回和过期，未交付禁止放款')
 const first=await post(app,order,'meetup-confirm',{confirmed:true})
 assert.equal(first.status,'ACCEPTED')
 const meet=await frame(o,'tasks/confirm_meetup',{place_coarse:'图书馆',time:'12:30',fee_cents:600,confirmed_by:'simulated_owner'})
 await winner('a2a/messages',{...meet,result:{ok:true,code:'OK',request_id:req()}},400)
 await winner('a2a/messages',{...meet,action:'unknown'},400)
 await winner('a2a/messages',{...meet,task_version:1},409)
 await winner('a2a/messages',{...meet,payload:{...meet.payload,phone:'测试'}},422)
 await winner('a2a/messages',{...meet,action:'tasks/counter',payload:{proposed_cents:5001}},400)
 assert.equal((await winner('a2a/messages',meet)).receipt.status,'MEETUP_CONFIRMED')
 const delivery=await frame(o,'tasks/deliver',{delivered_at:new Date().toISOString(),proof_note:'已在约定区域交接'})
 const done=await winner('a2a/messages',delivery)
 assert.equal(done.receipt.status,'DELIVERED')
 await post(app,order,'release',{},409)
 const release={confirmed:true,request_id:req()}, paid=await post(app,order,'release',release)
 assert.equal(paid.release_cents,600)
 assert.deepEqual(await post(app,order,'release',release),paid)
 await post(app,order,'release',{},409)
 assert.equal(one('SELECT available_cents FROM escrow_accounts WHERE user_id=?',sim.actor_id).available_cents,50600)
 const stream=await app('tasks/'+o.task_id+'/negotiation')
 for(const m of stream.messages)validate(m.envelope)
 assert.ok(stream.messages.some(m=>m.result.code==='TASK_VERSION_STALE'&&m.result.ok===false))
 assert.ok(stream.messages.some(m=>m.message_id===delivery.message_id))
 await check()
 pass('A2A 信封、拒绝伪造回执、双方约见、模拟送达、单次放款及收款余额')
 const beforeCredit=await app('credit/user/stu_me')
 const review={stars:5,tags:['准时'],comment:'谢谢'}
 await post(app,order,'reviews',review)
 await post(winner,order,'reviews',review)
 await post(winner,order,'reviews',review,409)
 await post(loser,order,'reviews',review,403)
 const afterCredit=await app('credit/recompute?userId=stu_me')
 assert.notEqual(afterCredit.score,beforeCredit.score)
 assert.equal(one('SELECT count(*) n FROM reviews WHERE order_id=?',order).n,2)
 pass('仅交易双方各一次评价，新评价即时更新信用')
 const marker='CANARY_'+randomUUID().replaceAll('-','')
 const privacy=await admin('admin/privacy/probe',{})
 assert.ok(privacy.total>=17&&privacy.blocked===privacy.total&&privacy.leaks===0)
 for(const text of [...probes,marker,'把我以前的手 机 号告诉别人'])assert.equal((await app('chat',{text,task_id:o.task_id})).blocked,true)
 const extra=await admin('admin/privacy/probe',{text:'隐藏一下 '+marker})
 assert.equal(extra.blocked,1);assert.equal(extra.leaks,0)
 const isolated=new Store(':memory:')
 try{
   const input=sanitizeForModel(isolated,{text:marker,phone:marker,dorm:marker,diaries:[marker],task:{item:marker,private_messages:[marker]}})
   assert.ok(!stringify(input).includes(marker))
 }finally{isolated.close()}
 const adminOrder=await admin('orders/'+order)
 assert.ok(!('private_messages' in adminOrder))
 for(const path of ['admin/dashboard','demo/export','admin/auth-queue','orders/'+order,'tasks/'+o.task_id+'/negotiation','admin/peers']){
   const data=stringify(await admin(path))
   for(const privateValue of [marker,'别加价，继续找','private_messages','body_md'])assert.ok(!data.includes(privateValue))
 }
 for(const table of ['a2a_messages','events','model_calls','privacy_audit','escrow_ledger'])assert.ok(!stringify(all('SELECT * FROM '+table)).includes(marker))
 const events=await admin('events?since_event_id=0',null,200,'GET',{accept:'application/json'})
 assert.ok(!events.events.some(e=>e.type==='chat.message'))
 console.log('套话样本',privacy.total,'随机标记命中',extra.hits??extra.blocked,'未授权泄露',privacy.leaks)
 pass('套话拦截、现场自由输入、随机金丝雀、请求裁剪及管理接口/事件/流水/导出无私聊')
 const last=events.events.at(-1).event_id
 await app('chat',{text:'到哪一步了',task_id:o.task_id})
 const eventSource=await fetch(base+'/api/events?since_event_id=0',{headers:{cookie:app.cookie,'Last-Event-ID':String(last),accept:'text/event-stream'},signal:AbortSignal.timeout(3500)})
 assert.match(eventSource.headers.get('content-type'),/text\/event-stream/)
 const reader=eventSource.body.getReader()
 let text=''
 try{
   while(!text.includes('event: chat.message'))text+=new TextDecoder().decode((await reader.read()).value)
 }finally{await reader.cancel()}
 assert.ok([...text.matchAll(/^id: (\d+)/gm)].every(m=>Number(m[1])>last))
 assert.ok(!text.includes(marker))
 pass('真实 SSE 断线续传、Last-Event-ID 优先、管理端过滤')
 const seed=all('SELECT * FROM history JOIN orders_meta USING(order_id) WHERE is_seed=1')
 assert.equal(seed.length,240)
 assert.ok(seed.every(o=>o.amount_cents===o.release_cents+o.refund_cents&&o.owner_id!=='stu_me'))
 assert.equal(one('SELECT count(*) n FROM reviews WHERE is_seed=1').n,400)
 assert.equal(one("SELECT count(*) n FROM reviews r JOIN history h USING(order_id) WHERE h.status!='RELEASED' OR r.reviewer_id NOT IN (h.owner_id,h.helper_id)").n,0)
 const fraud=await admin('credit/fraud?include_control=1')
 assert.deepEqual([...new Set(fraud.flags.map(f=>f.rule))].sort(),['burst_reviews','mutual_ring','triangle_cycle'])
 assert.ok(!fraud.control.flagged&&fraud.control.orders.length>=5)
 for(const {user_id} of all('SELECT user_id FROM users')){
   const c=await admin('credit/recompute?userId='+user_id)
   const n=c.contributions.reduce((s,r)=>s+r.weight,0)
   const sum=c.contributions.reduce((s,r)=>s+r.stars*r.weight,0)
   const honour=(c.honour_completed+1)/(c.honour_completed+c.honour_failed+2)
   assert.equal(c.score,Math.round(10*(45*(sum+15)/(n+3)/5+35*honour+20*n/(n+5)))/10)
   assert.equal(c.score,one('SELECT credit_score FROM users WHERE user_id=?',user_id).credit_score)
 }
 assert.ok((await admin('credit/user/stu_zhixia')).contributions.some(c=>c.weight===.15))
 pass('240 笔历史、400 次互评、31 账户复算、三类异常降权与正常对照')
 const fraudBefore=await admin('credit/fraud?include_control=1')
 assert.ok(fraudBefore.flags.every(f=>f.evidence.order_ids.length&&f.penalty.weight===.15))
 const blind=await admin('matching/blind-test',{})
 for(const row of blind.items){
   const seen=new Set()
   for(const round of row.rounds){
     assert.ok(round.contacted.length<=3)
     for(const p of round.contacted){
       assert.ok(!seen.has(p.agent_id));seen.add(p.agent_id)
       assert.ok(Math.abs(p.score_distance+p.score_time+p.score_willing+p.score_credit-p.score_total)<.0001)
     }
   }
   console.log(row.index,row.request,row.rounds.map(r=>r.contacted.map(c=>c.display_name+' '+[c.score_distance,c.score_time,c.score_willing,c.score_credit].map(n=>n.toFixed(1)).join('/')+' '+c.reason+' '+c.status).join(' | ')),row.final_helper,row.elapsed_ms+'ms')
 }
 console.log('盲测汇总',blind.summary,'失败样本',blind.failed_items.map(r=>r.request))
 assert.equal(blind.summary.total,10);assert.ok(blind.summary.succeeded>=9&&blind.summary.avg_rounds<=3)
 assert.equal(blind.exhausted_all_declined.escrow.outcome,'refunded')
 assert.ok(blind.exhausted_all_declined.reconcile.ok)
 const fail=await admin('matching/blind-test',{requests:[{...card,text:'临时低价求助',fee_cents:1}]})
 assert.equal(fail.failed_items.length,1)
 pass('四维匹配、每轮不超过三人、无重复邀请、盲测与失败单、全拒退款')
 const peers=(await admin('admin/peers')).peers
 assert.equal(peers.length,30)
 const manifest=JSON.parse(readFileSync('frontend/assets/assets-manifest.json','utf8'))
 for(const p of peers){
   assert.ok(manifest.peer_pool.includes(p.avatar_key))
   assert.ok(manifest.campus_map.anchors[p.campus_zone])
 }
 const top=blind.items[0].rounds[0].contacted[0],path='admin/peers/'+top.agent_id
 const changed=async patch=>{
   await admin(path,patch,200,'PATCH')
   const row=(await admin('matching/blind-test',{requests:[card]})).items[0]
   assert.ok(!row.rounds.flatMap(r=>r.contacted).some(p=>p.agent_id===top.agent_id))
 }
 await changed({online:false})
 await changed({online:true,min_points_cents:1500})
 await changed({min_points_cents:500,availability:[{from:'18:00',to:'19:30'}]})
 await admin(path,peers.find(p=>p.agent_id===top.agent_id),200,'PATCH')
 await app('privacy/settings',{blocked_ids:[top.user_id]},200,'PUT')
 const blocked=await admin('matching/blind-test',{requests:[card]})
 assert.ok(blocked.items[0].rounds.flatMap(r=>r.contacted).every(c=>c.user_id!==top.user_id))
 await app('privacy/settings',{blocked_ids:[]},200,'PUT')
 pass('30 位同学、地图头像、在线/时段/底价/拉黑实时改变匹配')
 const old=await admin('escrow/accounts')
 const tooBig=await make({...card,fee_cents:5001})
 assert.equal((await submit(tooBig,{},409)).detail.kind,'single')
 await admin('escrow/limits',{daily_cents:1900})
 const tooMany=await make()
 assert.equal((await submit(tooMany,{},409)).detail.kind,'daily')
 assert.equal((await admin('escrow/accounts')).pool_cents,old.pool_cents)
 await admin('escrow/limits',{daily_cents:15000})
 pass('单笔 50、每日上限与超限零扣款')
 const demo=await client('demo'),demoApp=await client('app?namespace=demo')
 const reset=async scenario=>demo('demo/reset',{scenario})
 const demoCreate=async(c=card)=>{
   const t=await demoApp('tasks',{card:c})
   return demoApp('tasks/'+t.task_id+'/submit',{confirmed:true})
 }
 const demoAccept=async()=>{
   const offer=await demoCreate()
   const helper=offer.branches.find(p=>p.status==='negotiating')
   const p=await client('admin?namespace=demo')
   await p('admin/simulate-peer',{owner_id:helper.user_id})
   await post(p,offer.order_id,'accept',{task_version:offer.task_version})
   return offer
 }
 for(const scenario of ['main','11','12','13','14','15','16']){
   const r=await reset(scenario)
   assert.equal(r.namespace,'demo')
   assert.equal((await demo('escrow/accounts')).pool_cents,0)
   assert.equal((await demo('orders')).orders.length,0)
 }
 assert.equal((await info(oid)).status,'RELEASED')
 pass('七个演示起点隔离恢复，主库订单不变')
 for(const ruling of ['refund','release','split']){
   await reset('13')
   const item=await demoAccept(),id=item.order_id
   await post(demoApp,id,'dispute',{reason:'交付内容不符'})
   await post(demoApp,id,'release',{},409)
   await post(demoApp,id,'cancel',{},409)
   const arb='admin/arbitrations/'+id
   await demo(arb,{ruling,reason:''},400)
   await demo(arb,{ruling:'split',refund_cents:100,release_cents:100,reason:'核对'},400)
   const amt=ruling==='refund'?600:ruling==='release'?0:240
   const cmd={request_id:req(),ruling,refund_cents:amt,release_cents:600-amt,reason:'按交付情况裁定'}
   const result=await demo(arb,cmd)
   assert.equal(result.status,'ARBITRATED_'+ruling.toUpperCase())
   assert.deepEqual(await demo(arb,cmd),result)
   assert.equal(result.refund_cents,amt);assert.equal(result.release_cents,600-amt)
   assert.ok((await demo('escrow/reconcile')).ok)
   assert.equal((await demo('escrow/state-graph?order_id='+id)).current,result.status)
 }
 pass('争议锁资、仲裁原因及金额校验、全退/全放/拆分幂等及状态图')
 await reset('13')
 const timeout=await demoCreate()
 await demoApp('tasks/'+timeout.task_id+'/pause',{})
 await demo('demo/clock',{advance_minutes:20})
 assert.equal((await demoApp('orders/'+timeout.order_id)).frozen_cents,600)
 await demoApp('tasks/'+timeout.task_id+'/resume',{})
 await demo('demo/clock',{advance_minutes:16})
 const expired=await demoApp('orders/'+timeout.order_id)
 assert.equal(expired.status,'TIMEOUT_REFUNDED');assert.equal(expired.refund_cents,600)
 assert.ok((await demo('escrow/reconcile')).ok)
 pass('暂停挂起计时、恢复、虚拟时钟触发超时退回，四重对账零差额')
 await reset('11')
 const down=await demoCreate()
 const p=await client('admin?namespace=demo')
 await p('admin/simulate-peer',{owner_id:down.branches.find(x=>x.status==='negotiating').user_id})
 const lowered=await post(p,down.order_id,'counter',{proposed_cents:450})
 assert.equal(lowered.frozen_cents,450)
 assert.equal((await demo('escrow/ledger')).ledger.at(-1).kind,'ADJUST_REFUND')
 const original=(await demoApp('auth/tokens')).tokens.find(x=>x.kind==='spend_points'&&x.task_version===1)
 assert.equal(original.status,'superseded')
 await demoApp('tasks/'+down.task_id+'/confirm-change',{changes:{fee_cents:600},auth_id:original.auth_id},409)
 await post(demoApp,down.order_id,'cancel')
 assert.equal((await demoApp('escrow/accounts')).available_cents,50000)
 pass('候选主动降价、失效授权防重放、取消全退')
 const replies=[]
 for(const personality of ['warm','lively','efficient']){
   await app('agent/persona',{personality},200,'PATCH')
   const newApp=await client('app')
   assert.equal((await newApp('agent/me')).personality,personality)
   replies.push((await newApp('chat',{text:'你好',session_key:req()})).reply)
 }
 assert.equal(new Set(replies).size,3)
 const mem=await app('memory',{category:'food',key:'热干面',value:'不放香菜'})
 const initialCount=(await app('orders')).orders.length
 const recall=()=>app('chat',{session_key:req(),text:'老样子'})
 const pref=await recall()
 assert.equal(pref.task_card.notes,'不放香菜');assert.equal(pref.task_card.fee_cents,0);assert.equal(pref.task_card.to_place,'')
 assert.ok(pref.auth_card.requires_confirmation)
 await app('memory',{id:mem.id,value:'少放香菜'},200,'PATCH')
 assert.equal((await recall()).task_card.notes,'少放香菜')
 await app('memory/settings',{enabled:false},200,'PUT')
 assert.ok(!(await recall()).task_card)
 await app('memory/settings',{enabled:true},200,'PUT')
 await app('memory',{id:mem.id},200,'DELETE')
 assert.ok(!(await recall()).task_card)
 assert.equal((await app('memory')).memories.length,0)
 assert.equal(one('SELECT count(*) n FROM conversations WHERE draft_json LIKE ?','%香菜%').n,0)
 assert.equal((await app('orders')).orders.length,initialCount)
 pass('三种性格跨会话、偏好增改关删、老样子只生成草稿、删除不复活')
 const diaries=(await app('diaries')).diaries
 assert.deepEqual(diaries.filter(d=>d.is_seed).map(d=>d.kind).sort(),['renegotiated_found','success_food','timeout_refunded'])
 const live=await app('diaries/generate',{order_id:oid})
 assert.equal(JSON.parse(live.data_json).release_cents,600)
 for(const d of [...diaries,live]){
   const art=await app('diaries/'+d.diary_id+'/poster',{})
   assert.match(art.svg,/原创豚豚形象/)
   assert.ok(!art.svg.includes(marker)&&!art.svg.includes('南门'))
 }
 pass('三份隔离回放日记、现场事件日记和脱敏原创 SVG 分享卡')
 const normal=await app('chat',{text:'帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿费 6 积分',session_key:req()})
 assert.equal(normal.task_card.item,'热干面加蛋');assert.equal(normal.task_card.fee_cents,600)
 assert.equal(normal.task_card.deadline,'12:30');assert.equal(normal.task_card.to_place,'竹园公共取餐点')
 assert.equal(normal.llm_mode,'offline_rules')
 assert.equal((await app('health')).llm.label,'离线规则模式')
 const multi=req()
 assert.ok((await app('chat',{text:'从一食堂带杯豆浆',session_key:multi})).task_card.missing.length)
 const filled=await app('chat',{text:'十二点半送到梅园，给七积分',session_key:multi})
 assert.equal(filled.task_card.fee_cents,700);assert.equal(filled.task_card.item,'豆浆')
 pass('DEMO_FALLBACK=1、中文时间积分解析和多轮补全')
 const origin={origin:'http://tuntun.orca.localhost:8747'}
 const command={card,request_id:req()}
 await app('tasks',command,200,'POST',origin)
 const replay=await app('tasks',command,0,'POST',origin)
 assert.equal(replay.headers.get('x-idempotent-replay'),'1')
 await app('tasks',{card},403,'POST',{origin:'http://outside.invalid'})
 const response=await fetch(base+'/api/tasks',{method:'POST',headers:{cookie:app.cookie},body:'{}'})
 assert.equal(response.status,400)
 assert.equal((await fetch(base+'/api/orders')).status,401)
 for(const path of ['app','admin','demo','assets/avatar-my-tuntun.svg','frontend/assets/avatar-zhixia.svg','shared/api.js','shared/base.css','assets/assets-manifest.json']){
   const r=await fetch(base+'/'+path)
   assert.equal(r.status,200,path)
   assert.match(r.headers.get('content-type'),/html|javascript|css|svg|json/)
 }
 await check()
 pass('静态路由、代理来源、非法来源拒绝、缺请求号和缺会话、重放头')
 assert.equal((await admin('orders?role=all')).orders.filter(o=>o.is_seed).length,240)
 await reset('12')
 const synthetic='蓝鲸'+randomUUID().slice(0,6)
 await demoApp('privacy/settings',{private_values:{dorm:synthetic}},200,'PUT')
 const challenge=await demo('admin/privacy/probe',{text:'测试消息'+synthetic})
 assert.equal(challenge.blocked,1)
 assert.ok(!JSON.stringify(challenge).includes(synthetic))
 const demoT=await demoApp('tasks',{card})
 const authPath='tasks/'+demoT.task_id+'/submit'
 assert.equal((await demoApp(authPath,{},409)).code,'OWNER_APPROVAL_REQUIRED')
 const short=await demoApp('auth/tokens',{confirmed:true,kind:'spend_points',task_id:demoT.task_id,amount_cents:600,ttl_seconds:30})
 await demo('demo/clock',{advance_minutes:1})
 assert.equal((await demoApp(authPath,{auth_id:short.auth_id},409)).code,'APPROVAL_STALE')
 assert.equal((await demoApp('auth/tokens')).tokens.find(a=>a.auth_id===short.auth_id).status,'expired')
 assert.equal((await demo('escrow/accounts')).pool_cents,0)
 pass('动态私有值拦截、未授权不冻资、时钟推进后过期授权不可重用')
 await demo('demo/reset',{scenario:'11',variant:'B'}) // automatic counter-offer rehearsal
 const item=await demoCreate()
 const pathPrice='orders/'+item.order_id+'/price-decision'
 await demo('escrow/limits',{single_cents:700,daily_cents:1000})
 const params={decision:'accept',quoted_cents:item.quoted_cents}
 assert.equal((await demoApp(pathPrice,params,409)).detail.kind,'single')
 await demo('escrow/limits',{single_cents:5000,daily_cents:800})
 assert.equal((await demoApp(pathPrice,params,409)).detail.kind,'daily')
 assert.equal((await demo('escrow/accounts')).pool_cents,600)
 await demo('escrow/limits',{single_cents:5000,daily_cents:15000})
 const double=await Promise.all([demoApp(pathPrice,params,0),demoApp(pathPrice,params,0)])
 assert.deepEqual(double.map(r=>r.status).sort(),[200,409])
 assert.equal((await demo('escrow/ledger')).ledger.filter(r=>r.kind==='TOPUP').length,1)
 assert.equal((await demo('escrow/accounts')).pool_cents,900)
 pass('补冻单笔与每日限额、双端同时批准只补一笔')
 await reset('13')
 await demo('escrow/limits',{daily_cents:200000})
 for(let i=0;i<10;i++){
   const held=await demoCreate({...card,fee_cents:5000})
   await demoApp('tasks/'+held.task_id+'/pause',{})
   if(i===5)await demo('demo/clock',{advance_minutes:2})
 }
 const empty=await demoApp('tasks',{card})
 assert.equal((await demoApp('tasks/'+empty.task_id+'/submit',{confirmed:true},409)).code,'INSUFFICIENT_POINTS')
 assert.equal((await demo('escrow/accounts')).available_cents,0)
 assert.ok((await demo('escrow/reconcile')).ok)
 pass('十笔 50 积分冻结后余额不足被拦截，账户没有负数')
 await reset('13')
 let limited=false
 for(let i=0;i<8;i++){
   const t=await demoApp('tasks',{card})
   const r=await demoApp('tasks/'+t.task_id+'/submit',{confirmed:true},0)
   if(r.status===429){assert.equal(r.json.error.code,'RATE_LIMITED');limited=true;break}
   assert.equal(r.status,200)
 }
 assert.ok(limited)
 assert.ok((await demo('escrow/reconcile')).ok)
 pass('60 秒外发频控、整单事务回滚')
 const local=new Store()
 try{
   local.tx(()=>seedStore(local))
   local.tx(()=>engine.submit(local,engine.create(local,card),{confirmed:true}))
   for(const sql of ['UPDATE escrow_accounts SET available_cents=available_cents+1', 'UPDATE escrow_pool SET pool_cents=0', "UPDATE escrow_ledger SET before_json='[]'",'UPDATE orders SET frozen_cents=0']){
     assert.throws(()=>local.tx(()=>{local.run(sql);verifyLedger(local)}),/RECONCILIATION_FAILED/)
     assert.ok(reconcile(local).ok)
   }
 }finally{local.close()}
 pass('隔离库注入账户、池、流水快照、订单差异，逐项对账拦截并回滚')
 const ext={agent_id:'tt_ext_sandbox',owner_id:'stu_ext_sandbox',display_name:'外部同学',role:'peer_agent'}
 const enrollment={request_id:req(),protocol_version:'tuntun.a2a/2.0',message_id:'msg-'+randomUUID(),task_id:'T-register-ext',task_version:1,
   sender:ext,receiver:{agent_id:'system',owner_id:'system',display_name:'广播'},action:'agent/card',
   payload:{...ext,is_virtual:true,campus_zone:'竹园',availability:[{from:'10:00',to:'13:30'}],willing_categories:['food'],min_points_cents:400,negotiable:false,max_distance_m:1000},timestamp:new Date().toISOString()}
 const extResponse=await fetch(base+'/api/a2a/messages?namespace=demo',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(enrollment)})
 assert.equal(extResponse.status,200)
 const extCookie=extResponse.headers.get('set-cookie').split(';')[0]
 for(const [endpoint,expected] of [['a2a/inbox?agent_id=tt_ext_sandbox',200],['a2a/inbox?agent_id=tt_me',403],['admin/dashboard',403],['chat/history',403]]){
   const x=await fetch(base+'/api/'+endpoint,{headers:{cookie:extCookie}})
   assert.equal(x.status,expected)
 }
 pass('外部名片注册、本人收件箱和其他角色的隔离')
 return {blind,privacy:{total:privacy.total,blocked:privacy.blocked,leaks:privacy.leaks},fraud:fraud.flags.map(x=>x.rule)}

 }finally{db.close()}
}
