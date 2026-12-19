// #11 src/core/orchestrator.js: each invitation is a persistent branch.
// #13 src/core/engine.js: only ledger.post transfers points, inside the caller's IMMEDIATE transaction.
import {task,order,waiting,version,ensure,found,integer,json,labels,limits,stamp,str,minute,state,hhmm,object} from './common.js'
import {peer,agentId} from './roster.js'
import {style,normalize,cardOf,missing,zoneOf,validPlace} from './task_parser.js'
import {guard,settings} from './privacy.js'
import {message} from './protocol.js'
import {issue,invalidate,verify,windowFor,currentSpend} from './auth_gate.js'
import {checkBudget,post} from './ledger.js'
import {branches,rank} from './matching.js'
import {generate} from './diary.js'
import {inferPreference,hasOneOffQualifier} from './preferences.js'
import {remind} from './persona.js'
import {recalculate} from './credit.js'

function status(db,o,type='order.updated'){
 const v=order(db,o.order_id)
 db.emit(type,v,{status:v.status,frozen_cents:v.frozen_cents,quoted_cents:v.quoted_cents,summary:labels[v.status]})
 if(type!=='order.updated')db.emit('order.updated',v,{status:v.status,frozen_cents:v.frozen_cents,quoted_cents:v.quoted_cents})
 db.emit('task.progress',v,{status:task(db,v.task_id).status})
 return v
}
function transition(db,o,next,phase,event){
 const n=db.run('UPDATE orders SET status=?,version=version+1,updated_at=? WHERE order_id=? AND version=?',next,db.now(),o.order_id,o.version)
 ensure(n.changes===1,'TASK_VERSION_STALE')
 db.run('UPDATE tasks SET status=?,updated_at=? WHERE task_id=?',phase,db.now(),o.task_id)
 return status(db,o,event)
}
function saveCard(db,t,c){
 if(hasOneOffQualifier(c.notes))db.set('draft:'+t.task_id,{...db.get('draft:'+t.task_id),temporary:true,ephemeral_note:true})
 db.run('UPDATE tasks SET title=?,item=?,from_place=?,to_place=?,coarse_area=?,deadline_minutes=?,budget_cents=?,notes=?,category=?,updated_at=? WHERE task_id=?',c.item,c.item,c.from_place,c.to_place,c.coarse_area,c.deadline?minute(c.deadline):null,c.fee_cents,c.notes,c.category,db.now(),t.task_id)
 db.emit('task.card.updated',t,{},'owner:'+t.owner_id)
 return task(db,t.task_id)
}
export function create(db,raw){
 const id='T-'+db.ns+'-'+db.next('task'),now=db.now()
 db.run("INSERT INTO tasks(task_id,owner_id,owner_agent_id,title,budget_cents,status,created_at,updated_at) VALUES(?,?,?,'',0,'draft',?,?)",id,db.me,db.tt,now,now)
 return saveCard(db,task(db,id),normalize(raw))
}
function confirmed(b){
 ensure(![b.confirmed,b.approved,b.authorized,b.confirm,b.authorize,b.owner_approved].includes(false)&&!['reject','deny'].includes(b.decision),'OWNER_APPROVAL_REQUIRED')
}
function ready(db,t){
 const clock=db.clock(),miss=missing(cardOf(t),clock.minutes)
 ensure(!miss.length,'INVALID_PARAMS',{missing:miss,message:miss.includes('deadline')&&t.deadline_minutes!=null
   ?`截止时间 ${hhmm(t.deadline_minutes)} 早于当前系统时间 ${clock.time}，请返回修改为更晚的时间`
   :'请补全任务必填项后再授权'})
 guard(db,t.item);guard(db,t.notes)
}
export const decisionMode=(db,t)=>db.get('mode:'+t.task_id,db.get('decision_mode','rehearsal'))
export function submit(db,t,b){
 state(t.status==='draft'&&!t.active_order_id);version(t,null,b);confirmed(b)
 ensure(b.confirmed===true||b.authorized===true||b.owner_approved===true||b.approved===true||b.auth_id||b.auth_ref,'OWNER_APPROVAL_REQUIRED')
 ready(db,t)
 checkBudget(db,t.owner_id,t.budget_cents)
 const mode=b.decision_mode||decisionMode(db,t)
 ensure(['manual','rehearsal'].includes(mode))
 db.set('mode:'+t.task_id,mode)
 const oid='H'+db.next('order'),now=db.now()
 const due=stamp(db.ms()+limits(db).timeout_minutes*60000)
 db.run("INSERT INTO orders(order_id,task_id,owner_id,title,authorized_cents,status,deadline_at,date,created_at,updated_at) VALUES(?,?,?,?,?,'FROZEN',?,?,?,?)",
   oid,t.task_id,t.owner_id,t.title,t.budget_cents,due,db.clock().date,now,now)
 db.run('INSERT INTO orders_meta(order_id,created_at) VALUES(?,?)',oid,now)
 db.run("UPDATE tasks SET active_order_id=?,status='open' WHERE task_id=?",oid,t.task_id)
 t=task(db,t.task_id)
 const ref=b.auth_ref||b.auth_id
 const auth=ref?verify(db,t,'spend_points',t.owner_id,t.owner_agent_id,ref):issue(db,t,'spend_points',{expires_at:b.expires_at})
 ensure(auth.expires_at>=windowFor(db,t).deadline_at,'APPROVAL_STALE',{kind:'spend_points'})
 if(ref)db.run('UPDATE auth_tokens SET order_id=? WHERE auth_id=?',oid,auth.auth_id)
 const o=order(db,oid)
 const serial=post(db,o,'FREEZE',t.budget_cents)
 message(db,t,'escrow/freeze','system',t.owner_agent_id,{order_id:oid,amount_cents:t.budget_cents},'你已授权，已冻结 '+t.budget_cents/100+' 积分。',auth,{receipt:{ledger_serial:serial}})
 const frozen=status(db,o,'order.created')
 return dispatch(db,t,frozen)
}
const active=['invited','viewing','negotiating','countered']
function updateCandidate(db,t,id,next,offer=null){
 db.run('UPDATE match_candidates SET status=?,offered_cents=?,responded_at=? WHERE task_id=? AND agent_id=?',next,offer,db.now(),t.task_id,id)
 db.emit('match.candidate.updated',t,{agent_id:id,status:next,simulated:!!db.one('SELECT is_virtual FROM users JOIN agents ON user_id=owner_id WHERE agent_id=?',id)?.is_virtual})
}
function quoteHead(db,t){
 const next=db.one("SELECT * FROM match_candidates WHERE task_id=? AND status='countered' ORDER BY responded_at,id LIMIT 1",t.task_id)
 db.run('UPDATE orders SET quoted_cents=?,quote_agent_id=?,version=version+1,updated_at=? WHERE order_id=?',next?.offered_cents??null,next?.agent_id??null,db.now(),t.active_order_id)
}
function closeOthers(db,t,keep=null,round='cancelled'){
 let exitIndex=0
 for(const p of branches(db,t).filter(p=>p.agent_id!==keep&&active.includes(p.status))){
   if(db.keepAlive&&round==='matched'&&p.status==='negotiating'&&p.simulated)db.queueExit(t,p,exitIndex++)
   updateCandidate(db,t,p.agent_id,'closed')
   message(db,t,'tasks/status',t.owner_agent_id,p.agent_id,{task_state:t.status,branch_status:'closed'},'本次邀请已结束，谢谢关注。')
 }
 db.run("UPDATE match_rounds SET status=?,closed_at=? WHERE task_id=? AND status='open'",round,db.now(),t.task_id)
}
export function dispatch(db,t,o,advance=false){
 state(waiting(o)&&!t.paused_at&&!t.pending_change)
 const auth=verify(db,t,'spend_points')
 const open=db.one("SELECT * FROM match_rounds WHERE task_id=? AND status='open'",t.task_id)
 if(open){
   const pending=branches(db,t).filter(r=>active.includes(r.status))
   state(!pending.length||advance)
   closeOthers(db,t,null,'exhausted')
   if(pending.length){quoteHead(db,t);o=order(db,o.order_id)}
 }
 const round_no=1+db.one('SELECT count(*) n FROM match_rounds WHERE task_id=?',t.task_id).n
 const {matches,excluded}=rank(db,t)
 if(!matches.length||round_no>10)return settle(db,o,'exhausted')
 db.run("INSERT INTO match_rounds(task_id,round_no,status,started_at,excluded_json) VALUES(?,?,'open',?,?)",t.task_id,round_no,db.now(),json(excluded))
 if(o.status==='FROZEN')o=transition(db,o,'NEGOTIATING','negotiating')
 db.emit('match.round.started',o,{round_no})
 const selected=matches.slice(0,3)
 const humanRound=selected.some(({p})=>!p.is_virtual)
 for(const {p,...scores} of selected){
   const {total,D,T,W,C,reason}=scores
   db.run("INSERT INTO match_candidates(task_id,round_no,agent_id,user_id,score_total,score_distance,score_time,score_willing,score_credit,reason,breakdown_json,status,invite_version) VALUES(?,?,?,?,?,?,?,?,?,?,?,'invited',?)",
     t.task_id,round_no,p.agent_id,p.owner_id,total,D,T,W,C,reason,json({...scores,tie:matches.filter(x=>x.total===total).length>1}),t.task_version)
   const place=settings(db,t.owner_id).coarse_area==='allow'?t.coarse_area:'校园公共区'
   const payload={item:t.item,from_place:settings(db,t.owner_id).coarse_area==='allow'?zoneOf(t.from_place):'校园公共区',to_place_coarse:place,deadline:hhmm(t.deadline_minutes),budget_cents:t.budget_cents,round_no}
   message(db,t,'tasks/propose',t.owner_agent_id,p.agent_id,payload,style(peer(db,t.owner_agent_id).personality,payload.from_place+'带'+t.item+'，'+t.budget_cents/100+' 积分，顺路吗？'),auth)
 }
 for(const [idx,{p,dist_m,overlap}] of selected.entries()){
   if(p.agent_id.startsWith('tt_ext_'))continue
   updateCandidate(db,t,p.agent_id,'negotiating')
   const opening=[
     dist_m<400?'我就在附近，看看带'+t.item+'顺不顺路！':'我算一下绕去取'+t.item+'要走多久。',
     overlap<15?'我课间空档有点短，先看看来不来得及。':'我看看两节课之间够不够跑这一趟。',
     '我看看 '+hhmm(t.deadline_minutes)+' 前能不能送到，'+(p.min_points_cents>t.budget_cents?'积分也得算一算。':'这趟是 '+t.budget_cents/100+' 积分吧？')
   ][idx]
   message(db,t,'tasks/screen',p.agent_id,t.owner_agent_id,{result:'passed',reasons:[],asked_owner:true},style(p.personality,p.is_virtual?opening:'收到邀请，我在附近，马上把任务卡递给主人确认。'))
   if(db.features?.a2a||humanRound||decisionMode(db,t)==='manual'||p.peer_policy==='manual')continue
   if(p.peer_policy==='auto_decline')peerDecision(db,o,p,'reject',{},false,{source:'auto_policy'})
   else if(p.min_points_cents>t.budget_cents)peerDecision(db,o,p,'counter',{proposed_cents:p.min_points_cents},false,{source:'auto_policy'})
   o=order(db,o.order_id)
 }
 if(branches(db,t).some(c=>active.includes(c.status)))return o
 // Only the isolated benchmark fast-forwards simulated time between rounds.
 if(db.ns==='blindtest')db.set('clock',db.get('clock')+61000)
 return dispatch(db,t,o)
}
export function peerDecision(db,o,p,act,b={},advance=true,opts={}){
 const t=task(db,o.task_id)
 version(t,null,b)
 ensure(!o.helper_id,'ORDER_ALREADY_MATCHED')
 version(t,o,b)
 ensure(o.status!=='TIMEOUT_REFUNDED','TIMEOUT_REFUNDED')
 state(waiting(o)&&!t.paused_at&&!t.pending_change&&o.deadline_at>db.now())
 const c=found(db.one('SELECT * FROM match_candidates WHERE task_id=? AND agent_id=?',t.task_id,p.agent_id))
 ensure(c.invite_version===t.task_version,'TASK_VERSION_STALE')
 ensure(!settings(db,t.owner_id).blocked.includes(p.owner_id)&&!settings(db,p.owner_id).blocked.includes(t.owner_id),'PEER_BLOCKED')
 if(p.is_virtual&&act==='accept')state(!waitingForHuman(db,t))
 if(!p.is_virtual&&act!=='reject'){
   ensure(b.confirmed===true,'OWNER_APPROVAL_REQUIRED')
   state(c.status!=='countered')
   if(act==='accept')ensure(b.accepted_cents===o.authorized_cents,'APPROVAL_STALE')
 }
 state(active.includes(c.status))
 if(act!=='reject'){confirmed(b);state(c.status!=='invited')}
 if(decisionMode(db,t)==='manual'){
   ensure(opts.source!=='auto_policy','OWNER_APPROVAL_REQUIRED')
   if(act==='accept')ensure(integer(b.accepted_cents,1,5000),'OWNER_APPROVAL_REQUIRED')
 }
 const auth=verify(db,t,'spend_points',t.owner_id,t.owner_agent_id,b.auth_ref)
 if(act==='counter'){
   const n=b.proposed_cents??b.quoted_cents??b.amount_cents
   if(!p.is_virtual)ensure(n>o.authorized_cents,'INVALID_PARAMS',{message:'还价需高于当前积分，最高 50 积分'})
   ensure(integer(n,1,5000))
   updateCandidate(db,t,p.agent_id,'countered',n)
   quoteHead(db,t)
   message(db,t,'tasks/counter',p.agent_id,t.owner_agent_id,{proposed_cents:n,round_no:c.round_no},opts.summary||style(p.personality,p.is_virtual?'算上来回的路程，这趟给 '+n/100+' 积分可以吗？':n/100+' 积分可以吗？'),null,{...opts,receipt:{quoted_cents:n,order_frozen_cents:o.frozen_cents,topup_due_cents:Math.max(0,n-o.frozen_cents)}})
   if(n<o.authorized_cents)return change(db,t,{changes:{fee_cents:n},confirmed:true},false)
   remind(db,o,'counter',p.owner_id)
   return status(db,o,'order.price_quoted')
 }
 if(act==='reject'){
   updateCandidate(db,t,p.agent_id,'declined')
   message(db,t,'tasks/reject',p.agent_id,t.owner_agent_id,{reason_code:b.reason_code||'owner_declined'},opts.summary||style(p.personality,!p.is_virtual?'这次不方便，抱歉。':p.peer_policy==='auto_decline'?'我这会儿有课，赶不过去啦，抱歉～':p.min_points_cents>o.authorized_cents?'这趟我至少得收 '+p.min_points_cents/100+' 积分，这次预算不太合适，抱歉啦。':'怕路上耽搁，赶不上 '+hhmm(t.deadline_minutes)+'，这趟先不接啦。'),null,opts)
   quoteHead(db,t)
   return maybeExpand(db,t,status(db,o),advance)
 }
 ensure(act==='accept')
 ensure((b.accepted_cents??t.budget_cents)===o.authorized_cents,'APPROVAL_STALE')
 if(b.eta)ensure(minute(b.eta)<=t.deadline_minutes&&minute(b.eta)>=db.clock().minutes)
 const lock=db.run("UPDATE orders SET helper_id=?,helper_agent_id=?,status='ACCEPTED',quoted_cents=NULL,quote_agent_id=NULL,version=version+1,updated_at=? WHERE order_id=? AND version=? AND status IN ('NEGOTIATING','FROZEN') AND helper_id IS NULL",p.owner_id,p.agent_id,db.now(),o.order_id,o.version)
 ensure(lock.changes===1,'ORDER_ALREADY_MATCHED')
 db.run("UPDATE tasks SET status='matched',updated_at=? WHERE task_id=?",db.now(),t.task_id)
 updateCandidate(db,t,p.agent_id,'accepted')
 message(db,t,'tasks/accept',p.agent_id,t.owner_agent_id,{accepted_cents:t.budget_cents,eta:b.eta||hhmm(t.deadline_minutes)},opts.summary||style(p.personality,t.item+'这单我接啦，路线合适，我来带！'),auth,opts)
 closeOthers(db,task(db,t.task_id),p.agent_id,'matched')
 return status(db,o,'order.matched')
}
export function waitingForHuman(db,t){
 return !!db.one("SELECT 1 FROM match_candidates m JOIN users u USING(user_id) WHERE m.task_id=? AND u.is_virtual=0 AND m.status IN ('invited','viewing','negotiating','countered')",t.task_id)
}
function maybeExpand(db,t,o,advance=true){
 return advance&&!branches(db,t).some(c=>active.includes(c.status))?dispatch(db,t,o):o
}
export function price(db,o,b){
 const t=task(db,o.task_id)
 version(t,o,b)
 state(waiting(o)&&!t.paused_at&&!t.pending_change&&!!o.quoted_cents)
 const id=o.quote_agent_id
 ensure(b.quoted_cents===o.quoted_cents&&(!b.agent_id||agentId(b.agent_id)===id),'TASK_VERSION_STALE')
 ensure(['reject','accept','counter'].includes(b.decision))
 const auth=verify(db,t,'spend_points',t.owner_id,t.owner_agent_id,b.auth_ref||b.auth_id)
 ensure(!peer(db,id).blocked_by_me,'PEER_BLOCKED')
 if(b.decision==='reject'){
   updateCandidate(db,t,id,'declined')
   const text=style(peer(db,t.owner_agent_id).personality,'谢谢啦，这次最多 '+o.authorized_cents/100+' 积分。')
   message(db,t,'tasks/reject',t.owner_agent_id,id,{reason_code:'price',polite_text:text},text,auth)
   quoteHead(db,t)
   return maybeExpand(db,t,status(db,o))
 }
 const amount=b.decision==='counter'?b.proposed_cents:o.quoted_cents
 ensure(integer(amount,1,5000))
 return change(db,t,{...b,changes:{fee_cents:amount}},false)
}
export function change(db,t,b,draft=false){
 confirmed(b)
 const o=t.active_order_id&&order(db,t.active_order_id)
 version(t,o,b)
 state(draft?!o&&t.status==='draft':!!o&&waiting(o))
 if(!draft)ensure(b.confirmed===true||b.authorized===true||b.approved===true||b.auth_id||b.auth_ref||['accept','counter'].includes(b.decision),'OWNER_APPROVAL_REQUIRED')
 const raw=b.changes||b.patch||b.card||b.diff||(t.pending_change?JSON.parse(t.pending_change):b)
 const patch=Array.isArray(raw)?Object.fromEntries(raw.map(d=>[d.field,d.after])):{...raw}
 if(patch.budget_cents!=null)patch.fee_cents=patch.budget_cents
 if(!draft)for(const key of ['from_place','to_place']){
   if(Object.hasOwn(patch,key))ensure(validPlace(patch[key]),'INVALID_PARAMS',{field:key})
 }
 const c=normalize({...cardOf(t),...patch,category:patch.category??(patch.item?undefined:t.category)})
 if(!draft){
   ready(db,{...t,...c,budget_cents:c.fee_cents,deadline_minutes:minute(c.deadline)})
   checkBudget(db,t.owner_id,c.fee_cents,o.authorized_cents)
   if(c.fee_cents>o.authorized_cents||b.auth_ref||b.auth_id)verify(db,t,'spend_points',t.owner_id,t.owner_agent_id,b.auth_ref||b.auth_id)
   if(c.fee_cents>o.authorized_cents)ensure(b.confirmed===true||b.approved===true||b.authorized===true||['accept','counter'].includes(b.decision),'OWNER_APPROVAL_REQUIRED')
 }
 invalidate(db,t)
 db.run('UPDATE tasks SET task_version=task_version+1,pending_change=NULL WHERE task_id=?',t.task_id)
 t=saveCard(db,t,c)
 if(draft)return t
 const auth=issue(db,t,'spend_points',{expires_at:b.expires_at})
 ensure(auth.expires_at>=windowFor(db,t).deadline_at,'APPROVAL_STALE',{kind:'spend_points',order_id:o.order_id})
 const delta=c.fee_cents-o.authorized_cents
 db.run('UPDATE orders SET title=?,authorized_cents=?,quoted_cents=NULL,quote_agent_id=NULL,version=version+1,updated_at=? WHERE order_id=?',t.item,c.fee_cents,db.now(),o.order_id)
 if(delta){
   const n=Math.abs(delta),inc=delta>0
   const serial=post(db,o,inc?'TOPUP':'ADJUST_REFUND',n)
   message(db,t,inc?'escrow/topup':'escrow/adjust','system',t.owner_agent_id,{order_id:o.order_id,[inc?'topup_cents':'refund_cents']:n,new_frozen_cents:c.fee_cents},(inc?'补冻':'退差')+n/100+' 积分。',auth,{receipt:{ledger_serial:serial}})
 }
 for(const p of branches(db,t).filter(x=>active.includes(x.status))){
   db.run("UPDATE match_candidates SET invite_version=?,offered_cents=NULL,status='negotiating',responded_at=? WHERE id=?",t.task_version,db.now(),p.id)
   message(db,t,'tasks/status',t.owner_agent_id,p.agent_id,{task_state:t.status,budget_cents:t.budget_cents,deadline:c.deadline,to_place_coarse:settings(db,t.owner_id).coarse_area==='allow'?t.coarse_area:'校园公共区'},'互助条件已更新，之前报价失效。',auth)
 }
 return status(db,o,'order.authorized')
}
export function pause(db,t,on){
 const o=order(db,t.active_order_id)
 state(waiting(o)&&!!(t.paused_at||t.pending_change)!==on)
 const ms=on||!t.paused_at?0:db.ms()-Date.parse(t.paused_at)
 db.run('UPDATE tasks SET paused_at=?,pending_change=NULL WHERE task_id=?',on?db.now():null,t.task_id)
 db.run('UPDATE orders SET deadline_at=?,version=version+1,updated_at=? WHERE order_id=?',stamp(Date.parse(o.deadline_at)+ms),db.now(),o.order_id)
 if(!on)db.run("UPDATE match_rounds SET started_at=? WHERE task_id=? AND status='open'",db.now(),t.task_id)
 return status(db,o)
}
export function meetup(db,o,actor,b={},opts={}){
 const t=task(db,o.task_id)
 version(t,o,b);confirmed(b)
 state(o.status==='ACCEPTED')
 const mine=actor===t.owner_id
 ensure(mine||actor===o.helper_id,'APPROVER_MISMATCH')
 ensure(b.confirmed===true||b.auth_ref||b.auth_id||(!mine&&opts.message_id&&b.fee_cents===t.budget_cents),'OWNER_APPROVAL_REQUIRED')
 ensure(!settings(db,t.owner_id).blocked.includes(o.helper_id)&&!settings(db,o.helper_id).blocked.includes(t.owner_id),'PEER_BLOCKED')
 const id=mine?t.owner_agent_id:o.helper_agent_id,to=mine?o.helper_agent_id:t.owner_agent_id
 const place=settings(db,t.owner_id).coarse_area==='allow'?t.coarse_area:'校园公共区'
 const window=windowFor(db,t)
 const other=db.one("SELECT m.payload_json FROM a2a_messages m JOIN auth_tokens a ON json_extract(m.auth_ref_json,'$.auth_id')=a.auth_id WHERE m.order_id=? AND m.action='tasks/confirm_meetup' AND m.sender_agent=? AND a.status='active' AND a.expires_at>?",o.order_id,to,db.now())
 const agreed=other&&JSON.parse(other.payload_json).time
 const time=b.time||agreed||window.meeting_time
 const validTime=window.late?time===(agreed||window.meeting_time):minute(time)>=db.clock().minutes&&minute(time)<=t.deadline_minutes
 ensure(validTime&&(!agreed||time===agreed)&&(!b.place_coarse||zoneOf(b.place_coarse)===place)&&(!b.fee_cents||b.fee_cents===t.budget_cents),'APPROVAL_STALE',{kind:'meetup',order_id:o.order_id})
 const a=b.auth_id||b.auth_ref?verify(db,t,'meetup',actor,to,b.auth_ref||b.auth_id):issue(db,t,'meetup',{ttl_seconds:b.ttl_seconds,expires_at:b.expires_at},actor,to)
 message(db,t,'tasks/confirm_meetup',id,to,{place_coarse:place,time,fee_cents:t.budget_cents,confirmed_by:mine?'owner':peer(db,actor).is_virtual?'simulated_owner':'owner'},opts.source&&b.summary||'确认 '+time+' 在'+place+'交接。',a,opts)
 return transition(db,o,other?'MEETUP_CONFIRMED':'ACCEPTED',other?'meetup_confirmed':'matched',other?'order.meetup_confirmed':'order.updated')
}
export function deliver(db,o,actor,b={},opts={}){
 ensure(actor===o.helper_id,'APPROVER_MISMATCH')
 state(['MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status))
 const t=task(db,o.task_id)
 version(t,o,b)
 verify(db,t,'meetup',t.owner_id,o.helper_agent_id)
 const a=verify(db,t,'meetup',actor,t.owner_agent_id,b.auth_ref)
 const moving=b.task_state==='in_delivery'
 if(moving)state(o.status==='MEETUP_CONFIRMED')
 const payload=moving?{task_state:'in_delivery'}:{delivered_at:db.now(),proof_note:b.proof_note||'已送达交接点'}
 message(db,t,moving?'tasks/status':'tasks/deliver',o.helper_agent_id,t.owner_agent_id,payload,opts.source&&b.summary||(moving?'已出发。':'已送达，请确认收到。'),a,opts)
 if(!moving)remind(db,o,'delivered',actor)
 return transition(db,o,moving?'IN_DELIVERY':'DELIVERED',moving?'in_delivery':'delivered',moving?'order.updated':'order.delivered')
}
export function dispute(db,o,actor,b){
 ensure([o.helper_id,o.owner_id].includes(actor),'APPROVER_MISMATCH')
 state(['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED'].includes(o.status))
 ensure(str(b.reason));guard(db,b.reason)
 db.run('UPDATE orders SET dispute_by=?,dispute_reason=? WHERE order_id=?',actor,b.reason,o.order_id)
 message(db,task(db,o.task_id),'escrow/dispute',agentId(actor),'system',{order_id:o.order_id,reason:b.reason},'争议已提交，等待人工仲裁。')
 return transition(db,o,'DISPUTED','disputed','order.disputed')
}
// An explicit, version-bound owner receipt is distinct from a peer delivery.
// Both transitions and the existing spend check run in the same transaction.
export function receiveInPerson(db,o,b){
 ensure(o.owner_id===db.me&&b.confirmed===true,'OWNER_APPROVAL_REQUIRED')
 state(!!o.helper_id&&['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED'].includes(o.status))
 version(task(db,o.task_id),o,b)
 if(o.status!=='DELIVERED'){
   db.emit('order.owner_received',o,{summary:'发单人确认已当面收货。'})
   o=transition(db,o,'DELIVERED','delivered','order.delivered')
 }
 return settle(db,o,'release',{...b,order_version:o.version})
}
export function settle(db,o,mode,b={}){
 let t=task(db,o.task_id)
 version(t,o,b)
 const order_id=o.order_id,n=o.frozen_cents
 let refund=n,next,phase,event,kind,auth
 if(mode==='release'){
   confirmed(b)
   ensure(b.confirmed===true,'OWNER_APPROVAL_REQUIRED')
   // A second explicit receipt (including a different request ID) is a read.
   if(o.status==='RELEASED'&&o.release_cents===o.authorized_cents)return o
   state(o.status==='DELIVERED'&&!!o.helper_id&&n>0&&n===o.authorized_cents&&n===t.budget_cents)
   const grant=currentSpend(db,t),ref=b.auth_ref||b.auth_id
   ensure(grant?.order_id===order_id&&grant.amount_cents===n,'APPROVAL_STALE',{kind:'spend_points',order_id})
   // Settlement consumes the existing hold, never a new debit. Expired
   // authority cannot be presented as a credential. Revocation still blocks.
   if(ref||grant.status!=='expired')auth=verify(db,t,'spend_points',t.owner_id,t.owner_agent_id,ref)
   refund=0;next='RELEASED';phase='completed';event='order.released';kind='RELEASE'
 }else if(mode==='arbitrate'){
   state(o.status==='DISPUTED')
   ensure(str(b.reason)&&['refund','release','split'].includes(b.ruling));guard(db,b.reason)
   refund=b.ruling==='split'?b.refund_cents:b.ruling==='refund'?n:0
   ensure(integer(refund,0,n)&&(b.refund_cents??refund)===refund&&(b.release_cents??(n-refund))===n-refund)
   if(b.ruling==='split')ensure(b.release_cents===n-refund&&refund>0&&refund<n)
   next='ARBITRATED_'+b.ruling.toUpperCase();phase=next.toLowerCase();event='order.arbitrated'
   db.run('UPDATE orders SET ruling=? WHERE order_id=?',b.reason,order_id)
 }else{
   state(waiting(o)&&['timeout','cancel','exhausted'].includes(mode))
   if(mode==='timeout')state(!t.paused_at&&o.deadline_at<=db.now())
   closeOthers(db,t,null,mode==='exhausted'?'exhausted':'cancelled')
   next=mode==='timeout'?'TIMEOUT_REFUNDED':'CANCELLED_REFUNDED'
   phase=mode==='timeout'?'expired_refunded':'cancelled';event='order.refunded';kind=mode==='cancel'?'CANCEL_REFUND':'REFUND'
   db.run('UPDATE tasks SET task_version=task_version+1,paused_at=NULL,pending_change=NULL WHERE task_id=?',t.task_id)
   t=task(db,t.task_id)
 }
 const release=n-refund
 db.run('UPDATE orders SET quoted_cents=NULL,quote_agent_id=NULL,refund_cents=?,release_cents=? WHERE order_id=?',refund,release,order_id)
 post(db,o,kind||'ARBITRATE_REFUND',refund)
 post(db,o,kind||'ARBITRATE_RELEASE',release)
 const payload=mode==='arbitrate'?{order_id,refund_cents:refund,release_cents:release,ruling:b.ruling,reason:b.reason}:
   mode==='release'?{order_id,amount_cents:n,to_owner_id:o.helper_id,owner_confirmed:true}:{order_id,amount_cents:n,reason:mode}
 for(const to of [t.owner_agent_id,o.helper_agent_id].filter(Boolean)){
   message(db,t,mode==='arbitrate'?'escrow/arbitrate':mode==='release'?'escrow/release':'escrow/refund','system',to,payload,labels[next]+'，退回 '+refund/100+'，放款 '+release/100+' 积分。',auth)
 }
 invalidate(db,t)
 const final=transition(db,o,next,phase,event)
 recalculate(db,order_id);generate(db,final)
 if(next==='RELEASED'){
   inferPreference(db,t)
   if(db.keepAlive&&db.queuePostSettle(final)){
     message(db,t,'tasks/status',t.owner_agent_id,o.helper_agent_id,{task_state:'completed'},'辛苦跑这一趟啦，'+release/100+' 积分已经结算给你咯！',null,{source:'owner_agent'})
   }
 }
 if(next==='TIMEOUT_REFUNDED')remind(db,final,'timeout')
 return final
}
export function review(db,o,actor,b,opts={}){
 ensure([o.owner_id,o.helper_id].includes(actor),'APPROVER_MISMATCH')
 state(o.status==='RELEASED'&&!db.one('SELECT id FROM reviews WHERE order_id=? AND reviewer_id=?',o.order_id,actor))
 const {stars,tags=[],comment=''}=b
 ensure(integer(stars,1,5)&&Array.isArray(tags)&&tags.length<=10&&tags.every(v=>str(v,20))&&typeof comment==='string'&&[...comment].length<=60)
 guard(db,[...tags,comment].join(''))
 const other=actor===o.owner_id?o.helper_id:o.owner_id
 db.run('INSERT INTO reviews(order_id,reviewer_id,reviewee_id,stars,tags_json,comment,created_at) VALUES(?,?,?,?,?,?,?)',o.order_id,actor,other,stars,json(tags),comment,db.now())
 const summary='提交了 '+stars+' 星评价'+(tags.length?'（'+tags.join('、')+'）':'')+(comment.trim()?'：'+comment.trim():'。')
 message(db,task(db,o.task_id),'tasks/review',agentId(actor),agentId(other),{stars,tags,comment},[...summary].length>200?[...summary].slice(0,199).join('')+'…':summary,null,opts)
 if(db.keepAlive&&actor===o.owner_id)db.queuePostSettle(o,{stars,tags,comment})
 recalculate(db,o.order_id)
 generate(db,o)
 return o
}
export function advance(db,o,fast=false){
 const t=task(db,o.task_id)
 if(!waiting(o)||t.paused_at)return o
 if(o.deadline_at<=db.now())return settle(db,o,'timeout')
 if(t.pending_change||waitingForHuman(db,t))return o
 const r=db.one("SELECT * FROM match_rounds WHERE task_id=? AND status='open'",o.task_id)
 if(!r)return o
 const elapsed=db.ms()-Date.parse(r.started_at)
 if(decisionMode(db,t)==='manual'){
   if(!fast)return o
   state(elapsed>=60000||!branches(db,t).some(c=>active.includes(c.status)))
   return dispatch(db,t,o,true)
 }
 if(!fast&&elapsed>=60000)return dispatch(db,t,o,true)
 if(!fast&&(o.quoted_cents||db.ms()-Date.parse(o.updated_at)<20000))return o
 for(const c of branches(db,t).filter(x=>x.status==='negotiating')){
   const p=peer(db,c.agent_id)
   if(p.peer_policy==='manual'||p.blocked_by_me||p.agent_id.startsWith('tt_ext_'))continue
   const act=!p.online||p.peer_policy==='auto_decline'?'reject':p.min_points_cents<=o.authorized_cents?'accept':p.negotiable?'counter':'reject'
   o=peerDecision(db,o,p,act,{proposed_cents:p.min_points_cents},false,{source:'auto_policy'})
   if(!waiting(o))return o
 }
 return fast&&waiting(o)?dispatch(db,t,o,true):maybeExpand(db,t,o)
}
