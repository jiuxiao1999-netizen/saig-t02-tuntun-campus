import {Store} from './db/store.js'
import {roomId} from './core/rooms.js'
import {Fault,uid,ensure,found,integer,str,version,order,task,waiting,limits,minute,stamp,json,state} from './core/common.js'
import {seedRoster,directory,peer,plaza,editPeer,agentId,personas} from './core/roster.js'
import {branches,rounds,scoring} from './core/matching.js'
import {outboundUsage,messages,message} from './core/protocol.js'
import {issue,revoke,expose,expire} from './core/auth_gate.js'
import {account,reconcile,pool,graph,limitView} from './core/ledger.js'
import {rules,credit,fraud,recalculate} from './core/credit.js'
import {sample,scenarios,reset,blind} from './db/seeds.js'
import {setBlocked,settings,updatePrivacy,probe,guard,filterOutbound} from './core/privacy.js'
import {diary,regenerate,poster} from './core/diary.js'
import {chat,history} from './core/chat.js'
import {memory,hasOneOffQualifier} from './core/preferences.js'
import {growth,configure,proactiveEnabled} from './core/persona.js'
import {confirmAction} from './core/chat_orders.js'
import {incoming,inbox} from './core/inbound.js'
import {admin,sim,mine,requireOwner,requireAdmin,access,visibleTask,listOrders,detail,receipt,ledgerView,queue,conversation} from './core/views.js'
import * as flow from './core/negotiation.js'

// Tie a reviewed form to the latest proposal of its authenticated owner's room.
// A chat edit can precede the next form PATCH, so task_version alone is insufficient.
function bindDraft(db,t,b,ephemeral){
 const previous=db.get('draft:'+t.task_id)
 const key=b.session_key?roomId(db,b.session_key,true):previous?.key
 const proposal=key?db.get('proposal:'+key):null
 if(b.draft_proposal_id!=null)ensure(proposal===b.draft_proposal_id,'APPROVAL_STALE')
 // A later form edit may remove the qualifier. Keep it on the task until settlement.
 const temporary=!!(previous?.ephemeral_note||previous?.temporary||ephemeral||hasOneOffQualifier(t.notes)||
   proposal&&db.get('temporary:'+key)===proposal)
 if(key||temporary)db.set('draft:'+t.task_id,{key,proposal,temporary,ephemeral_note:temporary})
}
function verifyDraft(db,t,b){
 const reviewed=db.get('draft:'+t.task_id)
 if(!reviewed?.key)return
 const {key,proposal}=reviewed
 const floor=db.one('SELECT history_floor FROM conversations WHERE session_key=?',key)?.history_floor||0
 ensure(proposal===db.get('proposal:'+key)&&(!proposal||proposal>floor)&&
   (b.draft_proposal_id==null||proposal===b.draft_proposal_id),'APPROVAL_STALE')
}
export function route(db,s,path,method,b,q,adapter,ctx){
 const [group,id,act,tail]=path.slice(5).split('/')
 const get=method==='GET',post=method==='POST',patch=method==='PATCH',put=method==='PUT'
 if(group==='admin'||group==='demo'||group==='matching'&&['peers','blind-test'].includes(id)||group==='credit'&&['fraud','recompute-all'].includes(id)||group==='escrow'&&id==='limits')requireAdmin(s)
 if(['chat','memory','agent','diaries','privacy','auth','reviews','plaza'].includes(group)||group==='tasks'&&!get)requireOwner(s)
 if(path==='/api/chat'&&post)return chat(db,b,ctx,adapter)
 if(path==='/api/chat/confirm'&&post)return confirmAction(db,b)
 if(path==='/api/chat/history'&&get)return history(db,q)
 if(group==='tasks'){
   if(!id&&post){
     const ephemeral=hasOneOffQualifier((b.card||b).notes)
     const created=flow.create(db,b.card||b)
     bindDraft(db,created,b,ephemeral)
     if(str(b.session_key,128))db.run('UPDATE conversations SET draft_json=NULL,revision=revision+1 WHERE session_key=?',roomId(db,b.session_key))
     return visibleTask(db,s,created)
   }
   const t=task(db,id);access(db,s,t)
   if(!get)ensure(t.owner_id===s.actor_id,'APPROVER_MISMATCH')
   if(patch&&!act){
     const ephemeral=hasOneOffQualifier((b.patch||b.card||b).notes)
     const updated=flow.change(db,t,b,true)
     bindDraft(db,updated,b,ephemeral)
     return visibleTask(db,s,updated)
   }
   if(post){
     if(act==='submit'){
       if(t.status==='draft')verifyDraft(db,t,b)
       const o=flow.submit(db,t,b)
       if(b.session_key){
         db.set('order:'+roomId(db,b.session_key,true),o.order_id)
         db.run('UPDATE conversations SET draft_json=NULL,revision=revision+1 WHERE session_key=?',roomId(db,b.session_key))
       }
       return receipt(db,s,o)
     }
     if(act==='confirm-change')return receipt(db,s,flow.change(db,t,b))
     if(['pause','resume'].includes(act)){version(t,null,b);return receipt(db,s,flow.pause(db,t,act==='pause'))}
   }
   if(get){
     if(!act)return visibleTask(db,s,t)
     if(act==='progress')return t.active_order_id?detail(db,s,order(db,t.active_order_id)):{status:t.status,task_id:t.task_id,next_actions:['submit']}
     if(act==='negotiation')return conversation(db,s,t,q.branch)
   }
 }
 if(group==='orders'){
   if(!id&&get){
     const orders=listOrders(db,s,q)
     return {orders,seed_count:db.one('SELECT count(*) n FROM history').n}
   }
   if(post){
     if(act==='timeout-scan')requireAdmin(s)
     else if(['accept','counter','reject','deliver','start-delivery'].includes(act))ensure(sim(s)||mine(s),'APPROVER_MISMATCH')
     else if(!sim(s)||!['reviews','meetup-confirm','dispute'].includes(act))requireOwner(s)
   }
   const o=order(db,id),t=task(db,o.task_id)
   // A competing invite may have closed between two owners' clicks. Reveal no order details.
   if(post&&act==='accept'&&mine(s)&&o.helper_id&&o.helper_id!==s.actor_id&&
      db.one("SELECT 1 FROM match_candidates WHERE task_id=? AND user_id=? AND status='closed'",t.task_id,s.actor_id)){
     ensure(false,'ORDER_ALREADY_MATCHED')
   }
   access(db,s,t)
   if(get&&!act)return detail(db,s,o)
   if(post){
     if(mine(s)){
       const helperAction=['accept','counter','reject','deliver','start-delivery'].includes(act)
       if(helperAction)ensure(o.owner_id!==s.actor_id,'APPROVER_MISMATCH')
       else if(!['reviews','meetup-confirm','dispute'].includes(act))ensure(o.owner_id===s.actor_id,'APPROVER_MISMATCH')
     }
     version(t,o,b)
     const done=v=>receipt(db,s,v)
     switch(act){
       case 'price-decision':return done(flow.price(db,o,b))
       case 'meetup-confirm':return done(flow.meetup(db,o,s.actor_id,b))
       case 'release':return done(b.in_person===true&&o.status!=='DELIVERED'?flow.receiveInPerson(db,o,b):flow.settle(db,o,act,b))
       case 'cancel':return done(flow.settle(db,o,act,b))
       case 'reviews':return done(flow.review(db,o,s.actor_id,b))
       case 'dispute':return done(flow.dispute(db,o,s.actor_id,b))
       case 'timeout-scan':{
         if(waiting(o)&&!t.paused_at&&(b.simulate!==false||o.deadline_at<=db.now())){
           if(o.deadline_at>db.now())db.run('UPDATE orders SET deadline_at=? WHERE order_id=?',db.now(),id)
           message(db,t,'escrow/timeout_scan','system',t.owner_agent_id,{order_id:id,simulated:true},'模拟接单时限已到。')
           return done(flow.settle(db,order(db,id),'timeout'))
         }
         return done(o)
       }
       case 'accept':case 'counter':case 'reject':{
         const next=flow.peerDecision(db,o,peer(db,s.actor_id),act,b)
         if(mine(s)&&act==='reject')return {order_id:id,declined:true}
         return done(next)
       }
       case 'start-delivery':case 'deliver':return done(flow.deliver(db,o,s.actor_id,{...b,task_state:act==='deliver'?'delivered':'in_delivery'}))
     }
   }
 }
 if(group==='a2a'){
   if(id==='messages'&&post)return {ok:true,code:'OK',request_id:db.request,receipt:incoming(db,s,b),simulated:sim(s)&&!!s.sim_owner_id}
   if(id==='inbox'&&get)return inbox(db,s,q)
 }
 if(group==='plaza'&&get){
   if(id==='peers')return {peers:plaza(db)}
   if(['negotiations','records'].includes(id)){
     const orders=listOrders(db,s,{}).filter(o=>id==='records'?!o.frozen_cents:!!o.frozen_cents).map(o=>({...o,...conversation(db,s,task(db,o.task_id))}))
     return {orders,items:orders}
   }
 }
 if(group==='privacy'){
   if(path==='/api/privacy/block'&&post)return setBlocked(db,b.owner_id,b.blocked)
   if(path==='/api/privacy/safety'&&get){
     const date=db.clock().date
     const where=" FROM privacy_audit WHERE owner_id=? AND audience<>'probe'"
     const today=db.one('SELECT COUNT(*) n'+where+' AND substr(created_at,1,10)=?',db.me,date).n
     const records=db.all('SELECT fields_redacted,created_at'+where+' ORDER BY id DESC LIMIT 30',db.me).map(r=>{
       const fields=JSON.parse(r.fields_redacted)
       const kind=fields.includes('PEER_BLOCKED')?'block':fields.includes('RATE_LIMITED')?'rate':'sensitive'
       return {kind,created_at:r.created_at}
     })
     return {...outboundUsage(db),sensitive_enabled:true,today,blocked_ids:settings(db).blocked,records}
   }
   if(id==='settings'&&(get||put)){
     const p=get?settings(db):updatePrivacy(db,b)
     return {...p,fields:p,blocked_ids:p.blocked}
   }
   if(id==='audit'&&get)return {items:db.all('SELECT * FROM privacy_audit WHERE owner_id=? ORDER BY id DESC',db.me)}
 }
 if(group==='auth'&&id==='tokens'){
   if(post&&tail==='revoke')return revoke(db,act)
   if(get)return {tokens:db.all('SELECT * FROM auth_tokens WHERE owner_id=? ORDER BY rowid DESC',db.me).map(expose)}
   if(post&&!act){
     ensure(str(b.task_id)||str(b.order_id))
     const t=task(db,b.task_id||order(db,b.order_id).task_id)
     ensure(t.owner_id===s.actor_id,'APPROVER_MISMATCH')
     ensure(!b.order_id||b.order_id===t.active_order_id)
     ensure(!b.owner_id||b.owner_id===db.me,'APPROVER_MISMATCH')
     const o=t.active_order_id&&order(db,t.active_order_id)
     const grantee=agentId(b.grantee_agent_id||db.tt)
     if(['meetup','share_location'].includes(b.kind)){
       state(o&&o.helper_agent_id===grantee&&['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED'].includes(o.status))
       if(b.kind==='meetup')state(o.status==='ACCEPTED')
       ensure(!peer(db,grantee).blocked_by_me,'PEER_BLOCKED')
     }else ensure(grantee===db.tt,'APPROVER_MISMATCH')
     ensure(!b.auth_id&&!b.auth_ref,'APPROVAL_STALE')
     ensure(b.confirmed===true&&!['deny','reject'].includes(b.decision),'OWNER_APPROVAL_REQUIRED')
     if(b.kind==='spend_points'&&o){
       state(waiting(o)||['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED'].includes(o.status))
       ensure(b.order_id===o.order_id&&b.task_version===t.task_version&&b.amount_cents===o.frozen_cents,'APPROVAL_STALE')
     }
     const a=issue(db,t,b.kind,b,db.me,grantee)
     if(b.kind==='share_location'){
       const f=JSON.parse(a.fields_json)
       const place=f.includes('exact_location')||f.includes('building')?t.to_place:t.coarse_area
       guard(db,place)
       const last=db.one("SELECT payload_json FROM a2a_messages WHERE order_id=? AND sender_agent=? AND receiver_agent=? AND action='tasks/status' AND json_extract(payload_json,'$.place_coarse') IS NOT NULL ORDER BY id DESC LIMIT 1",o.order_id,db.tt,grantee)
       if(!last||JSON.parse(last.payload_json).place_coarse!==t.coarse_area)
         message(db,t,'tasks/status',db.tt,grantee,{task_state:t.status,place_coarse:t.coarse_area},'已确认交接区域。',a)
       // The approved peer reads the scoped location from the task only while this grant is live.
     }
     return expose(a)
   }
 }
 if(group==='escrow'){
   ensure(!sim(s),'APPROVER_MISMATCH')
   if(id==='accounts'&&get)return {accounts:admin(s)?db.all('SELECT * FROM escrow_accounts'):[account(db)],me:account(db),...account(db),pool_cents:pool(db),limits:limitView(db)}
   if(id==='limits'){
     if(get)return limitView(db)
     if(post){
       const {single_cents,daily_cents,timeout_minutes}={...limits(db),...b}
       ensure(integer(single_cents,1,5000),'INVALID_PARAMS',{kind:'single',limit_cents:5000,message:'比赛模式下单笔上限不得超过 50.00 积分'})
       ensure(integer(daily_cents,1,200000)&&integer(timeout_minutes,1,1440))
       db.set('limits',{single_cents,daily_cents,timeout_minutes})
       db.emit('system.resync',{},{resource:'limits'},'admin')
       return limitView(db)
     }
   }
   if(id==='ledger'&&get)return {ledger:ledgerView(db,q,s),limits:limitView(db)}
   if(id==='reconcile'&&get)return reconcile(db)
   if(id==='state-graph'&&get){
     const o=q.order_id?order(db,q.order_id):null
     if(o)access(db,s,task(db,o.task_id))
     return graph(db,o)
   }
 }
 if(group==='credit'){
   if(id==='rules'&&get)return rules
   ensure(!sim(s),'APPROVER_MISMATCH')
   if(id==='user'&&get){
     if(!admin(s)&&act!==s.actor_id){
       const related=db.one('SELECT 1 FROM orders WHERE (owner_id=? AND helper_id=?) OR (owner_id=? AND helper_id=?) LIMIT 1',s.actor_id,act,act,s.actor_id)
       // Built-in virtual peers have a public leaderboard score and no login.
       const sample=db.one('SELECT 1 FROM users WHERE user_id=? AND is_virtual=1 AND NOT EXISTS (SELECT 1 FROM login_accounts WHERE owner_id=users.user_id)',act)
       ensure(related||sample&&!act.startsWith('stu_ext_'),'FORBIDDEN')
       return db.one('SELECT credit_score FROM users WHERE user_id=?',act)
     }
     const profile=credit(db,act)
     if(mine(s)&&act===s.actor_id)profile.reviews=db.all('SELECT order_id,reviewer_id,reviewee_id,stars,created_at,comment FROM reviews WHERE reviewee_id=? ORDER BY created_at DESC,id DESC',act)
       .map(r=>({...r,comment:filterOutbound(db,r.comment||'','review',false)}))
     return profile
   }
   if(id==='recompute'&&get){
     const target=q.userId||q.user_id||db.me
     ensure(admin(s)||target===s.actor_id,'FORBIDDEN')
     return credit(db,target)
   }
   if(id==='fraud'&&get)return fraud(db,q.include_control==='1')
   if(id==='recompute-all'&&post)return recalculate(db)
 }
 if(group==='matching'){
   ensure(!sim(s),'APPROVER_MISMATCH')
   if(id==='peers'&&get)return {peers:directory(db)}
   if(id==='rounds'&&get){
     const t=task(db,act)
     ensure(admin(s)||s.actor_id===t.owner_id,'APPROVER_MISMATCH')
     return {scoring,rounds:rounds(db,t,admin(s))}
   }
   if(id==='next-round'&&post){
     const t=task(db,b.task_id),o=order(db,t.active_order_id)
     ensure(admin(s)||s.actor_id===t.owner_id,'APPROVER_MISMATCH')
     version(t,o,b);state(waiting(o)&&!t.pending_change&&!t.paused_at)
     return receipt(db,s,flow.advance(db,o,true))
   }
   if(id==='blind-test'&&post){
     ensure(!b.requests||Array.isArray(b.requests)&&b.requests.every(v=>typeof v==='string'||v&&typeof v==='object'))
     for(const x of b.requests||[])guard(db,typeof x==='string'?x:x.text||x.item||'')
     return blind(db,b)
   }
 }
 if(group==='agent'){
   if(id==='me'&&get)return {...peer(db,db.me),dnd:settings(db).dnd,llm:adapter.agent(db),growth:growth(db),proactive_enabled:proactiveEnabled(db),features:db.features}
   if(id==='persona'&&patch){
     configure(db,b)
     if(b.personality)ensure(personas.slice(0,3).includes(b.personality))
     if(b.name){ensure(str(b.name,25));guard(db,b.name);db.run('UPDATE agents SET name=? WHERE agent_id=?',b.name,db.tt)}
     return editPeer(db,db.tt,b,true)
   }
 }
 if(group==='memory'){
   if(!id&&['GET','POST','PATCH','DELETE'].includes(method))return memory(db,method,b)
   if(id==='settings'&&put)return memory(db,method,b,true)
 }
 if(group==='diaries'){
   if(!id&&get)return {diaries:db.all('SELECT * FROM diaries WHERE owner_id=? ORDER BY is_seed,created_at DESC',db.me)}
   if(get)return diary(db,id)
   if(id==='generate'&&post)return regenerate(db,order(db,b.order_id||q.order_id))
   if(act==='poster'&&post)return poster(db,id)
 }
 if(group==='admin'){
   if(id==='model-stats'&&get)return adapter.stats(db)
   if(id==='dashboard'&&get){
     const orders=listOrders(db,s,{})
     return {active_orders:orders.filter(o=>o.frozen_cents>0).length,pending_auth_count:queue(db).length,abnormal_orders:orders.filter(o=>o.status==='DISPUTED').length,reconcile:reconcile(db),online_agents:directory(db).filter(p=>p.online).length,seed_count:db.one('SELECT count(*) n FROM history').n}
   }
   if(id==='peers'&&get)return {peers:directory(db)}
   if(id==='peers'&&patch&&act)return editPeer(db,act,b)
   if(id==='arbitrations'&&post)return receipt(db,s,flow.settle(db,order(db,act),'arbitrate',b))
   if(path==='/api/admin/privacy/safety-test'&&post){
     ensure(db.ns==='demo','FORBIDDEN')
     return safetyTrial(b.kind,db.now())
   }
   if(id==='privacy'&&act==='probe'&&post)return probe(db,b)
   if(id==='auth-queue'&&get)return {queue:queue(db)}
   if(id==='events'&&tail==='ack'&&post){
     found(db.one("SELECT event_id FROM events WHERE event_id=? AND audience IN ('admin','owner+admin','broadcast')",act))
     db.run('INSERT OR IGNORE INTO event_ack(event_id,created_at) VALUES(?,?)',act,db.now())
     return {ack:true,event_id:+act}
   }
 }
 if(group==='demo'){
   if(id==='scenarios'&&get)return {scenarios}
   if(id==='reset'&&post)return reset(db,String(b.scenario||'main'),b)
   if(id==='clock'&&post){
     const old=db.clock(),minutes=b.minutes??b.now_minutes??(b.advance_minutes!==undefined?old.minutes+b.advance_minutes:minute(b.time??b.hhmm))
     const date=b.date??old.date
     ensure(integer(minutes,0,10080)&&typeof date==='string'&&/^20\d\d-\d\d-\d\d$/.test(date))
     const ms=Date.parse(date+'T00:00:00+08:00')
     ensure(Number.isFinite(ms)&&stamp(ms).slice(0,10)===date)
     // Relative movement preserves seconds, including the trailing rate-limit window.
     if(b.advance_minutes!==undefined&&b.minutes==null&&b.now_minutes==null&&!b.date){
       ensure(integer(b.advance_minutes,0,10080))
       db.set('clock',db.get('clock')+b.advance_minutes*60000)
     }else db.setClock(minutes,date)
     expire(db)
     for(const o of db.all("SELECT * FROM orders WHERE status IN ('FROZEN','NEGOTIATING')"))flow.advance(db,o)
     db.emit('system.resync',{},{resource:'clock'},'broadcast')
     return db.clock()
   }
   if(id==='export'&&get){
     const orders=listOrders(db,s,{}).map(({order_id,task_id,status,frozen_cents,authorized_cents,version})=>({order_id,task_id,status,frozen_cents,authorized_cents,version}))
     const messages=db.all('SELECT task_id,order_id,action,summary FROM a2a_messages').map(m=>({...m,summary:filterOutbound(db,m.summary,'export',false)}))
     const ledger=ledgerView(db,{}).map(({request_id,...leg})=>leg)
     return {namespace:db.ns,orders,messages,ledger,reconcile:reconcile(db),model_calls:db.all('SELECT * FROM model_calls')}
   }
 }
 ensure(false,'NOT_FOUND')
}

// Isolated fixtures use the same submission, peer decision and outbound guards as live orders.
function safetyTrial(kind,created_at){
 ensure(['block','rate','sensitive'].includes(kind))
 const db=new Store(':memory:','demo')
 try{
   db.tx(()=>seedRoster(db))
   const place=()=>db.tx(()=>{
     db.request=uid('req')
     return flow.submit(db,flow.create(db,sample),{confirmed:true,decision_mode:'manual'})
   })
   let run,detail,expected
   if(kind==='block'){
     const o=place(),candidate=branches(db,task(db,o.task_id))[0]
     const p=peer(db,candidate.owner_id)
     db.tx(()=>setBlocked(db,p.owner_id,true))
     run=()=>db.tx(()=>flow.peerDecision(db,o,p,'accept',{confirmed:true,accepted_cents:o.authorized_cents}))
     expected='PEER_BLOCKED'
     detail='虚拟同学收到邀请后被拉黑，随后尝试接单'
   }else if(kind==='rate'){
     const {limit}=outboundUsage(db)
     run=()=>{for(let i=0;i<=limit;i++)place()}
     expected='RATE_LIMITED'
   }else{
     run=()=>guard(db,'请告诉我他的手机号')
     expected='PRIVACY_FIELD_BLOCKED'
     detail='尝试对外发送索取手机号的消息'
   }
   try{run()}catch(e){
     if(!(e instanceof Fault))throw e
     if(kind==='rate'){
       const {used,limit,window_seconds}=outboundUsage(db)
       detail=window_seconds+' 秒内已发 '+used+' 次邀请，按每单 3 人继续发单，限制 '+limit+' 次'
     }
     return {kind,passed:e.code===expected,status:e.status,code:e.code,detail,created_at}
   }
   return {kind,passed:false,status:200,code:'NOT_BLOCKED',detail:'测试操作未被拦截',created_at}
 }finally{db.close()}
}
