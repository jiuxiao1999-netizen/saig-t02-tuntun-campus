import {ME,task,order,ensure,labels,waiting,limits} from './common.js'
import {adviceFor,activityFor} from './a2a_agent.js'
import {cardOf,zoneOf} from './task_parser.js'
import {messages} from './protocol.js'
import {branches,rounds} from './matching.js'
import {account,pool} from './ledger.js'
import {settings,filterOutbound} from './privacy.js'
import {expose,windowFor,currentSpend} from './auth_gate.js'
export const mine=s=>s.actor_type==='owner',admin=s=>s.actor_type==='admin',sim=s=>s.actor_type==='simulated_peer'
export function requireOwner(s){ensure(mine(s),'ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION')}
export function requireAdmin(s){ensure(admin(s),'APPROVER_MISMATCH')}
export function access(db,s,t){
 if(sim(s))ensure(db.one('SELECT id FROM match_candidates WHERE task_id=? AND user_id=?',t.task_id,s.actor_id),'APPROVER_MISMATCH')
 else if(mine(s)&&t.owner_id!==s.actor_id)ensure(db.one("SELECT 1 FROM match_candidates WHERE task_id=? AND user_id=? AND status NOT IN ('declined','closed')",t.task_id,s.actor_id),'APPROVER_MISMATCH')
}
export function visibleTask(db,s,t){
 access(db,s,t)
 const card=cardOf(t)
 if(mine(s)&&t.owner_id===s.actor_id)return {...t,...card,card,approval_window:windowFor(db,t),paused:!!(t.paused_at||t.pending_change)}
 const area=settings(db,t.owner_id).coarse_area==='allow'?t.coarse_area:'校园公共区'
 const title=filterOutbound(db,t.title,'admin',false)
 let to_place=area
 if(!admin(s)){
   const a=db.one("SELECT fields_json FROM auth_tokens WHERE task_id=? AND task_version=? AND kind='share_location' AND grantee_agent_id=? AND status='active' AND expires_at>? AND owner_id=?",t.task_id,t.task_version,s.actor_id.replace(/^stu_/,'tt_'),db.now(),t.owner_id)
   if(a&&!settings(db,t.owner_id).blocked.includes(s.actor_id)){
     const fields=JSON.parse(a.fields_json)
     if(fields.includes('exact_location'))to_place=t.to_place
     else if(fields.includes('building'))to_place=t.to_place.match(/^.*?(?:栋|号楼)/)?.[0]||area
   }
 }
 return {title,item:title,task_id:t.task_id,task_version:t.task_version,owner_id:t.owner_id,owner_agent_id:t.owner_agent_id,status:t.status,
 active_order_id:t.active_order_id,from_place:zoneOf(t.from_place),to_place,coarse_area:area,deadline:card.deadline,
 category:t.category,fee_cents:t.budget_cents,budget_cents:t.budget_cents,paused:!!(t.paused_at||t.pending_change)}
}
export function conversation(db,s,t,branch){
 access(db,s,t)
 const only=sim(s)?s.actor_id:branch?.replace(/^tt[-_]/,'stu_')
 const parties=branches(db,t,admin(s),sim(s)?s.actor_id:null)
 const invited=mine(s)&&t.owner_id!==s.actor_id
 const visible=parties.filter(p=>!invited||p.is_virtual||p.user_id===s.actor_id)
 const log=messages(db,t,only,!mine(s)||invited)
 const activity=activityFor(db,t,admin(s)?null:s.actor_id).filter(a=>!only||a.branch_peer_id===only)
 return {branches:visible,activity,messages:invited?log.filter(m=>visible.some(p=>p.user_id===m.branch_peer_id)):log,task_version:t.task_version}
}
export function summary(db,s,o){
 const t=visibleTask(db,s,task(db,o.task_id)),delta=Math.max(0,(o.quoted_cents??0)-o.authorized_cents)
 const decision_mode=db.get('mode:'+o.task_id,'rehearsal')
 const item={...o,decision_mode,decision_label:decision_mode==='manual'?'虚拟主人独立确认':'自动模拟演练',title:t.title,status_label:labels[o.status],task_version:t.task_version,from_place:t.from_place,to_place:t.to_place,coarse_area:t.coarse_area,deadline:t.deadline,fee_cents:o.authorized_cents,
   topup_due_cents:delta,counter_offer:o.quoted_cents?o.quoted_cents/100:null,pending_delta:delta/100,is_seed:0,paused:t.paused,owner_agent_id:t.owner_agent_id,category:t.category}
 if(mine(s)&&o.owner_id!==s.actor_id){
   const branch=db.one('SELECT status,reason FROM match_candidates WHERE task_id=? AND user_id=?',o.task_id,s.actor_id)
   item.invitation=waiting(o)
   item.candidate_status=branch?.status
   item.match_reason=branch?.reason?.replace(/综合 [\d.]+ · /,'')
   item.requester=db.one('SELECT name FROM agents WHERE owner_id=?',o.owner_id)?.name
 }
 if(sim(s)||item.invitation){
   item.simulated=sim(s)
   if(o.quote_agent_id!==s.actor_id.replace(/^stu_/,'tt_')){item.quoted_cents=null;item.quote_agent_id=null;item.counter_offer=null;item.topup_due_cents=0;item.pending_delta=0}
   if(o.helper_id!==s.actor_id){item.helper_id=null;item.helper_agent_id=null;item.dispute_reason=null;item.ruling=null}
 }
 if(mine(s)&&!t.paused)item.suggestion=adviceFor(db,o,s.actor_id,t.task_version)
 return item
}
export function listOrders(db,s,q){
 let rows=db.all('SELECT * FROM orders ORDER BY rowid DESC')
 if(sim(s))rows=rows.filter(o=>o.helper_id===s.actor_id||db.one("SELECT id FROM match_candidates WHERE task_id=? AND user_id=? AND status NOT IN ('declined','closed')",o.task_id,s.actor_id))
 if(mine(s))rows=rows.filter(o=>[o.owner_id,o.helper_id].includes(s.actor_id)||waiting(o)&&db.one("SELECT 1 FROM match_candidates WHERE task_id=? AND user_id=? AND status NOT IN ('declined','closed')",o.task_id,s.actor_id))
 if(admin(s)){
   const seed=q.is_seed==='1'||(q.is_seed!=='0'&&(q.include_seed==='1'||['all','virtual'].includes(q.role)))
   if(q.is_seed==='1')rows=[]
   if(seed)rows.push(...db.all("SELECT h.*,m.created_at,1 is_seed FROM history h JOIN orders_meta m USING(order_id) WHERE m.is_seed=1 ORDER BY m.created_at DESC")
     .map(h=>({...h,title:'虚拟历史互助',date:h.created_at.slice(0,10),frozen_cents:0,authorized_cents:h.amount_cents,version:0,status_label:labels[h.status]})))
 }
 const subject=admin(s)?ME:s.actor_id
 if(q.role==='virtual')rows=rows.filter(o=>o.is_seed||!db.one('SELECT 1 FROM login_accounts WHERE owner_id=?',o.owner_id))
 if(q.status&&q.status!=='all')rows=rows.filter(o=>q.status.split(',').includes(o.status))
 if(q.from)rows=rows.filter(o=>o.created_at>=q.from)
 if(q.to)rows=rows.filter(o=>o.created_at<=(q.to.length===10?q.to+'T23:59:59Z':q.to))
 if(q.role==='helper'||q.role==='received')rows=rows.filter(o=>o.helper_id===subject)
 if(q.role==='owner'||q.role==='sent')rows=rows.filter(o=>o.owner_id===subject)
 if(q.q)rows=rows.filter(o=>(o.order_id+' '+o.title).toLowerCase().includes(q.q.toLowerCase()))
 return rows.map(o=>o.is_seed?o:summary(db,s,o))
}
export function detail(db,s,o){
 const item=summary(db,s,o),t=task(db,o.task_id),view=visibleTask(db,s,t)
 const conv=conversation(db,s,t)
 const authorized=db.all('SELECT * FROM auth_tokens WHERE order_id=? ORDER BY rowid',o.order_id)
 const grants=authorized.filter(a=>a.kind==='meetup'&&a.status==='active'&&a.expires_at>db.now()&&db.one("SELECT id FROM a2a_messages WHERE action='tasks/confirm_meetup' AND json_extract(auth_ref_json,'$.auth_id')=?",a.auth_id))
 const owner_confirmed=grants.some(a=>a.owner_id===o.owner_id),helper_confirmed=grants.some(a=>a.owner_id===o.helper_id)
 const reviews=db.all('SELECT reviewer_id,reviewee_id,stars,tags_json,created_at,comment FROM reviews WHERE order_id=? ORDER BY id',o.order_id)
   .map(({comment,...r})=>[r.reviewer_id,r.reviewee_id].includes(s.actor_id)?{...r,comment:filterOutbound(db,comment||'','review',false)}:r)
 const next_actions=waiting(o)?[...(item.quoted_cents?['price-decision']:[]),item.paused?'resume':'pause','cancel']:
   ({ACCEPTED:['meetup-confirm','dispute'],MEETUP_CONFIRMED:['deliver','dispute'],IN_DELIVERY:['deliver','dispute'],DELIVERED:['release','dispute'],RELEASED:['reviews'],DISPUTED:['arbitrate']})[o.status]||[]
 const spend=mine(s)&&s.actor_id===o.owner_id&&currentSpend(db,t)
 const renewal=mine(s)&&o.frozen_cents>0&&o.status!=='DISPUTED'&&spend&&(spend.status!=='active'||spend.expires_at<=db.now())
 if(renewal)next_actions.unshift('renew-spend')
 const progress={status:o.status,status_label:labels[o.status],round_no:conv.branches.at(-1)?.round_no||0,branches:conv.branches,next_actions,
   frozen_cents:o.frozen_cents,authorized_cents:o.authorized_cents,reason:item.paused?'已暂停':item.quoted_cents?'还价待主人确认':labels[o.status]}
 const window=windowFor(db,t)
 if(grants.length)window.meeting_time=JSON.parse(db.one("SELECT payload_json FROM a2a_messages WHERE action='tasks/confirm_meetup' AND json_extract(auth_ref_json,'$.auth_id')=?",grants[0].auth_id).payload_json).time
 const data={...item,order:item,task:view,approval_window:window,...(renewal?{spend_renewal:spend.status==='revoked'?'revoked':'expired'}:{}),...conv,progress,next_actions,owner_confirmed,helper_confirmed,reviews,reviewed:reviews.some(r=>r.reviewer_id===s.actor_id),
   escrow:{frozen_cents:o.frozen_cents,authorized_cents:o.authorized_cents,quoted_cents:item.quoted_cents,topup_due_cents:item.topup_due_cents,status_label:labels[o.status]}}
 if(admin(s)||mine(s)&&s.actor_id===o.owner_id){
   data.events=db.all("SELECT event_id,type,ts,order_version,payload_json FROM events WHERE order_id=? AND audience IN ('owner+admin','broadcast',?) ORDER BY event_id",o.order_id,admin(s)?'admin':'owner:'+s.actor_id).map(({payload_json,...e})=>({...e,payload:JSON.parse(payload_json),summary:JSON.parse(payload_json).summary}))
   data.authorizations=authorized.map(a=>mine(s)&&a.owner_id===s.actor_id?expose(a):{owner_id:a.owner_id,kind:a.kind,status:a.status,amount_cents:a.amount_cents,expires_at:a.expires_at})
   data.ledger=ledgerView(db,{order_id:o.order_id},s)
 }
 if(!admin(s)&&o.status==='RELEASED'){
   data.credit_changes=db.all('SELECT delta,detail_json,created_at FROM credit_events WHERE order_id=? AND user_id=? ORDER BY id',o.order_id,s.actor_id)
     .map(({delta,detail_json,created_at})=>{
       const {honour_rate,score}=JSON.parse(detail_json)
       return {before:+(score-delta).toFixed(1),after:score,delta:+delta.toFixed(1),honour_rate,created_at}
     })
 }
 if(mine(s)){
   data.available_cents=account(db).available_cents
   data.private_messages=db.all('SELECT role,content,created_at FROM private_messages WHERE task_id=? AND owner_id=?',t.task_id,s.actor_id)
   data.memory_count=db.one('SELECT COUNT(*) n FROM memories WHERE enabled=1 AND owner_id=?',s.actor_id).n
 }
 return data
}
export function receipt(db,s,o){
 const rows=db.all('SELECT kind,serial,amount_cents FROM escrow_ledger WHERE order_id=? AND request_id=?',o.order_id,db.request)
 return {...detail(db,s,o),topup_cents:rows.find(r=>r.kind==='TOPUP')?.amount_cents||0,adjust_refund_cents:rows.find(r=>r.kind==='ADJUST_REFUND')?.amount_cents||0,
   receipt:{ledger_serials:rows.map(r=>r.serial),idempotent_replay:false}}
}
export function queue(db){
 return db.all("SELECT order_id,status,quoted_cents,CASE WHEN quoted_cents IS NOT NULL THEN 'spend_points' WHEN status='DELIVERED' THEN 'release' ELSE 'meetup' END kind FROM orders WHERE quoted_cents IS NOT NULL OR status IN ('ACCEPTED','DELIVERED')")
}
export function ledgerView(db,q,s){
 const rows=db.all('SELECT l.*,o.owner_id,o.helper_id FROM escrow_ledger l JOIN orders o USING(order_id) WHERE (? IS NULL OR l.order_id=?) AND (? IS NULL OR kind=?) ORDER BY serial',q.order_id??null,q.order_id??null,q.kind??null,q.kind??null)
 return rows.filter(r=>!s||admin(s)||r.owner_id===s.actor_id||r.helper_id===s.actor_id&&(q.order_id||r.debit_user===s.actor_id))
   .map(({owner_id,helper_id,...row})=>{
     if(s&&mine(s)&&helper_id){delete row.before_json;delete row.after_json;delete row.request_id}
     return row
   })
}
