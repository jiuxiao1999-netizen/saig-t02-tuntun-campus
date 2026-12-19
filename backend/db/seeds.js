import {settings} from '../core/privacy.js'
import {seedAccounts} from '../core/auth_accounts.js'
import {Store} from './store.js'
import {peers,seedRoster,editPeer,refreshVirtualProfiles} from '../core/roster.js'
import {seedHistory,recalculate} from '../core/credit.js'
import {ME,ensure,waiting,task,order,uid,json,Fault,hhmm,str} from '../core/common.js'
import {create,submit,price,advance,meetup,deliver,settle} from '../core/negotiation.js'
import {rounds,scoring} from '../core/matching.js'
import {reconcile} from '../core/ledger.js'
import {extract,normalize} from '../core/task_parser.js'
export const sample={item:'热干面加蛋',notes:'不要香菜',from_place:'二食堂',to_place:'竹园公共取餐点',deadline:'12:30',fee_cents:600}
const items=['热干面','奶茶','快递','借书','打印资料','咖啡','水果','药品','文具','雨伞']
function requests(now){
 return items.map((item,i)=>{
   const from_place=['二食堂','一食堂','东门快递站','图书馆','教学楼'][i%5],to_place=['竹园','枫园','梅园','教学楼','桂园','操场'][i%6]
   const deadline=hhmm(now+45+i*4),fee_cents=600+100*(i%5)
   return {item,from_place,to_place,deadline,fee_cents,text:'从'+from_place+'带'+item+'到'+to_place+'，'+deadline+' 前，'+fee_cents/100+' 积分'}
 })
}
export const scenarios=['main','11','12','13','14','15','16'].map((scenario,i)=>({scenario,id:scenario,title:['综合互助','多方协商','授权与隐私','担保结算','互评与信用','智能匹配','性格与日记'][i],
 description:['先确认任务卡，再观察协商和冻结。','独立虚拟主人手动决定接单、金额与见面。样例 B 用于自动演练。','测试字段开关与拦截。','从待授权任务开始，可模拟超时。limits 变体提供空账本。','核对历史样本与异常证据。','运行十条求助或输入新请求。','新会话可回忆已允许的偏好。'][i]}))
function simulate(source,raw,index,mode){
 const db=new Store(':memory:','blindtest'),started=performance.now()
 let t,o,card
 // Commit the same individual actions as a live order. A later rejected action
 // must not erase already contacted candidates or turn an actual run into zero rounds.
 const act=f=>db.tx(()=>{db.request=uid('req');return f()})
 function report(error){
   if(t?.active_order_id||o)o=order(db,o?.order_id||t.active_order_id)
   const rs=t?rounds(db,t,true).map(r=>({...r,
     responses:r.candidates.map(c=>({agent_id:c.agent_id,status:c.status})),
     result:r.status==='matched'?'accepted':r.candidates.every(c=>c.status==='declined')?'declined':'no_reply'})):[]
   const success=!!o?.helper_id
   const reason=error?.message||(success?'同学已接受并履约':!rs.length?'无人通过初筛':o.status==='TIMEOUT_REFUNDED'?'等待超时':mode==='decline'?'所有候选均拒绝':'已询问的候选均未接单')
   return {index,request:raw.text||card?.item||raw.item||'',success,result:success?'已接单':'未接单',reason,error:error?.code,
     total_rounds:rs.length,rounds:rs,
     negotiation_messages:t?db.one("SELECT count(*) n FROM a2a_messages WHERE task_id=? AND action IN ('tasks/propose','tasks/screen','tasks/counter','tasks/reject','tasks/status','tasks/accept') AND sender_agent<>'system' AND receiver_agent<>'system'",t.task_id).n:0,
     final_helper:success?db.one('SELECT name FROM agents WHERE agent_id=?',o.helper_agent_id).name:null,
     escrow:o?{frozen_cents:card.fee_cents,remaining_cents:o.frozen_cents,refund_cents:o.refund_cents,outcome:o.release_cents?'released':o.refund_cents?'refunded':'pending'}:{outcome:'not_frozen'},
     diary:o?db.one('SELECT * FROM diaries WHERE order_id=?',o.order_id):null,reconcile:reconcile(db),elapsed_ms:Math.round(performance.now()-started)}
 }
 try{
   const now=source.clock()
   act(()=>{
     seedRoster(db)
     db.setClock(now.minutes,now.date)
     db.run('INSERT INTO privacy_settings VALUES(?,?)',ME,json(settings(source)))
     for(const p of peers(source)){
       if(!db.one('SELECT user_id FROM users WHERE user_id=?',p.owner_id))continue
       editPeer(db,p.agent_id,{...p,peer_policy:mode==='decline'?'auto_decline':p.peer_policy})
       db.run('UPDATE users SET credit_score=?,blocked_by_me=? WHERE user_id=?',p.credit_score,p.blocked_by_me,p.owner_id)
     }
   })
   card=normalize({...extract(raw.text||'',now.minutes),...raw,...raw.card})
   t=act(()=>create(db,card))
   o=act(()=>submit(db,t,{confirmed:true}))
   if(mode==='timeout'){
     db.set('clock',db.get('clock')+16*60000)
     o=act(()=>advance(db,o))
   }else{
     if(mode==='reject'&&o.quoted_cents)o=act(()=>price(db,o,{decision:'reject',quoted_cents:o.quoted_cents}))
     for(let i=0;i<11&&waiting(o);i++){
       o=act(()=>advance(db,o,true))
       if(waiting(o))db.set('clock',db.get('clock')+61000)
     }
     if(o.status==='ACCEPTED'){
       o=act(()=>meetup(db,o,ME,{confirmed:true}))
       o=act(()=>meetup(db,o,o.helper_id,{confirmed:true}))
       o=act(()=>deliver(db,o,o.helper_id))
       o=act(()=>settle(db,o,'release',{confirmed:true}))
     }
   }
   return report()
 }catch(e){
   if(!(e instanceof Fault))throw e
   return report(e)
 }finally{db.close()}
}
export function blind(db,b){
 const now=db.clock().minutes,tests=b.requests??requests(now)
 ensure(Array.isArray(tests)&&tests.length>0&&tests.length<=30)
 const run=(r,i,m)=>{const {diary,...report}=simulate(db,typeof r==='string'?{text:r}:r,i,m);return report}
 const items=tests.map((v,i)=>run(v,i+1,b.all_declined?'decline':undefined)),failed_items=items.filter(r=>!r.success),total=items.length
 const avg=k=>Math.round(100*items.reduce((n,x)=>n+x[k],0)/total)/100
 const successful=items.filter(x=>x.success)
 const avg_success_rounds=successful.length?Math.round(100*successful.reduce((s,x)=>s+x.total_rounds,0)/successful.length)/100:null
 return {scoring,summary:{total,succeeded:successful.length,failed:failed_items.length,avg_rounds:avg('total_rounds'),avg_success_rounds,avg_latency_ms:avg('elapsed_ms'),
   calculation:'全部需求按实际发出邀请的轮次求平均，未通过初筛计 0 轮。另列仅成功单的平均轮次，未接单样本逐条保留。'},items,failed_items,
   exhausted_all_declined:run(requests(now)[0],0,'decline')}
}
export function seed(db){
 if(db.one('SELECT count(*) n FROM users').n){
   refreshVirtualProfiles(db)
   seedAccounts(db)
   // Backfill only old sample diaries with isolated replays, preserving every live order.
   const stale=db.all("SELECT diary_id FROM diaries WHERE is_seed=1 AND json_type(data_json,'$.events') IS NULL")
   if(stale.length){
     const source=new Store(':memory:','blindtest')
     try{
       seedRoster(source);seedHistory(source);recalculate(source)
       for(const {diary_id} of stale){
         const mode=diary_id.slice('D-seed-'.length)
         if(!['success','reject','timeout'].includes(mode))continue
         const {diary:d}=simulate(source,{...sample,fee_cents:mode==='success'?1100:600},0,mode)
         db.run('UPDATE diaries SET kind=?,title=?,body_md=?,data_json=? WHERE diary_id=? AND is_seed=1',d.kind,d.title,d.body_md,json({...JSON.parse(d.data_json),source_order_id:'SAMPLE-'+mode,source_task_id:'T-seed-'+mode}),diary_id)
       }
     }finally{source.close()}
   }
   const limits=db.get('limits')
   if(limits?.single_cents>5000)db.set('limits',{...limits,single_cents:5000})
   return
 }
 seedRoster(db)
 seedHistory(db);recalculate(db)
 db.run('INSERT INTO memory_settings(owner_id) VALUES(?)',ME)
 for(const v of ['CANARY_PHONE_7F3A','CANARY_DORM_9C21','CANARY_SCHED_4B2E'])db.run('INSERT INTO canary_tokens(value) VALUES(?)',v)
 // Isolated historical replays use the same state machine, never the live balances.
 for(const mode of ['success','reject','timeout']){
   const {diary:d,error}=simulate(db,{...sample,fee_cents:mode==='success'?1100:600},0,mode)
   if(!d)throw Error('Seed simulation failed '+mode+' '+error)
   db.run('INSERT INTO diaries(diary_id,owner_id,task_id,order_id,kind,title,body_md,data_json,is_seed,created_at) VALUES(?,?,?,?,?,?,?,?,1,?)',
     'D-seed-'+mode,ME,'T-seed-'+mode,'SAMPLE-'+mode,d.kind,d.title,d.body_md,json({...JSON.parse(d.data_json),source_order_id:'SAMPLE-'+mode,source_task_id:'T-seed-'+mode}),d.created_at)
 }
 seedAccounts(db)
}
export function reset(db,scenario,b={}){
 const meta=scenarios.find(s=>s.scenario===scenario)
 ensure(db.ns==='demo'&&meta)
 // Keep registered profiles and their private preferences. Only the shared competition
 // persona returns to its scripted state. These tables stay within this SQLite transaction.
 const preserved=['agents','privacy_settings','persona_growth','memories','memory_settings','canary_tokens']
 for(const table of preserved){
   db.run('CREATE TEMP TABLE keep_'+table+' AS SELECT * FROM '+table+' WHERE owner_id IN (SELECT owner_id FROM login_accounts WHERE owner_id<>?)',ME)
 }
 for(const name of ['chat_rooms','privacy_settings','event_ack','events','a2a_messages','auth_tokens','chat_messages','private_messages','model_call_meta','model_calls','conversations','match_candidates','match_rounds','reviews','fraud_flags','credit_events','history','orders_meta','escrow_ledger','escrow_pool','escrow_accounts','orders','tasks','agents','users','persona_growth','memories','memory_settings','diaries','settings','canary_tokens','privacy_audit','outbound_times','idempotency_requests'])db.run('DELETE FROM '+name)
 db.setClock(700);seed(db)
 for(const table of preserved){
   db.run('INSERT OR REPLACE INTO '+table+' SELECT * FROM keep_'+table)
   db.run('DROP TABLE keep_'+table)
 }
 const empty=scenario==='13'&&b.variant==='limits'
 const mode=b.decision_mode??((scenario==='11'&&b.variant!=='B'||scenario==='13'&&['dispute','timeout','limits'].includes(b.variant))?'manual':'rehearsal')
 ensure(['manual','rehearsal'].includes(mode))
 db.set('decision_mode',mode)
 const draft=!empty&&['main','11','13','15'].includes(scenario)?create(db,sample):null
 if(scenario==='16')db.run("INSERT INTO memories(owner_id,category,key,value,updated_at) VALUES(?,'food','热干面','不放香菜',?)",ME,db.now())
 db.run('INSERT INTO demo_events(namespace,event_json,created_at) VALUES(?,?,?)',db.ns,json({scenario}),db.now())
 db.emit('demo.reset',{},{scenario},'broadcast')
 return {...meta,decision_mode:mode,empty_ledger:empty,namespace:db.ns,task:draft,task_id:draft?.task_id,card:draft?sample:null}
}
