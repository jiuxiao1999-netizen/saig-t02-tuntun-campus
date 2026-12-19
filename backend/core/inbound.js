import {ensure,version,task,order,found,state,str,integer} from './common.js'
import {parseIncoming,message} from './protocol.js'
import {peer,agentId,createPeer,editPeer,zones} from './roster.js'
import {peerDecision,meetup,deliver,review,dispute,settle} from './negotiation.js'
import {verify} from './auth_gate.js'
import {sim,mine,requireOwner} from './views.js'
export function incoming(db,s,b){
 const m=parseIncoming(db,b)
 const {sender,receiver,action,payload:p,auth_ref,task_id,message_id,parent_message_id}=m
 const opts={message_id,parent_message_id,...(sender.agent_id.startsWith('tt_ext_')?{source:'external'}:{})}
 const id=sender.agent_id
 if(action==='agent/card'){
   ensure((sim(s)&&!s.sim_owner_id&&s.actor_id===sender.owner_id)&&/^tt_ext_[a-z0-9_]{1,24}$/.test(id)&&agentId(sender.owner_id)===id&&p.owner_id===sender.owner_id&&agentId(p.agent_id||'')===id&&p.is_virtual===true&&zones.includes(p.campus_zone)&&str(p.display_name,22))
   ensure(!db.one('SELECT agent_id FROM agents WHERE agent_id=?',id),'APPROVER_MISMATCH')
   createPeer(db,sender.owner_id,p.display_name,'avatar-peer-10.svg',p.campus_zone)
   const agent=editPeer(db,id,{...p,peer_policy:'manual'})
   db.set('ext:'+id,s.session_id)
   message(db,{task_id,task_version:1},action,id,'system',{agent_id:id.replace(/^tt_/,'tt-'),owner_id:sender.owner_id,is_virtual:true,display_name:p.display_name,name:agent.name,campus_zone:agent.campus_zone},'外部接入豚豚已登记。',null,opts)
   return {registered:true,agent_id:id,wire_agent_id:id.replace(/^tt_/,'tt-')}
 }
 const t=task(db,task_id),o=order(db,t.active_order_id)
 version(t,o,m)
 ensure(!m.order_id||m.order_id===o.order_id)
 if(id===t.owner_agent_id){
   ensure(s.actor_id===t.owner_id,'APPROVER_MISMATCH')
   requireOwner(s)
   ensure(sender.owner_id===t.owner_id,'APPROVER_MISMATCH')
   ensure(auth_ref,'OWNER_APPROVAL_REQUIRED')
   const kind=action==='tasks/confirm_meetup'?'meetup':action==='tasks/status'?'share_location':'spend_points'
   verify(db,t,kind,t.owner_id,kind==='spend_points'?t.owner_agent_id:o.helper_agent_id,auth_ref)
   if(action==='tasks/status'){
     ensure(receiver.agent_id===o.helper_agent_id&&o.helper_id,'APPROVER_MISMATCH')
     const a=verify(db,t,kind,t.owner_id,o.helper_agent_id,auth_ref)
     const fields=JSON.parse(a.fields_json)
     ensure(fields.includes('coarse_area'),'PRIVACY_FIELD_BLOCKED')
     message(db,t,action,t.owner_agent_id,o.helper_agent_id,{task_state:t.status,place_coarse:t.coarse_area},'已授权交接区域为'+t.coarse_area+'。',a,opts)
   }else if(action==='tasks/confirm_meetup')meetup(db,o,t.owner_id,{...p,auth_ref},opts)
   else ensure(false,'OWNER_APPROVAL_REQUIRED')
 }else{
   const actor=sender.owner_id
   ensure(agentId(actor)===id&&((sim(s)&&s.sim_owner_id===actor)||(id.startsWith('tt_ext_')&&db.get('ext:'+id)===s.session_id)),'APPROVER_MISMATCH')
   const agent=peer(db.as(t.owner_id),id)
   ensure(!agent.blocked_by_me,'PEER_BLOCKED')
   ensure((receiver.agent_id===t.owner_agent_id&&receiver.owner_id===t.owner_id)||(action==='tasks/screen'&&receiver.agent_id===id),'APPROVER_MISMATCH')
   const c=found(db.one('SELECT * FROM match_candidates WHERE task_id=? AND agent_id=?',t.task_id,id))
   ensure(c.invite_version===t.task_version,'TASK_VERSION_STALE')
   // A proposal remains the root of the branch. The reply itself must still carry
   // the latest task_version, and every other parent must match that version.
   if(parent_message_id)ensure(db.one("SELECT id FROM a2a_messages WHERE task_id=? AND message_id=? AND branch_peer_id=? AND (task_version=? OR action='tasks/propose')",task_id,parent_message_id,actor,t.task_version),'TASK_VERSION_STALE')
   if(p.branch_invite_id!=null)ensure(db.one("SELECT id FROM a2a_messages WHERE message_id=? AND task_id=? AND receiver_agent=? AND action='tasks/propose'",p.branch_invite_id,task_id,id),'TASK_VERSION_STALE')
   if(id.startsWith('tt_ext_')&&['tasks/accept','tasks/counter'].includes(action)){
     ensure(db.one("SELECT id FROM a2a_messages WHERE task_id=? AND sender_agent=? AND task_version=? AND action='tasks/screen' AND json_extract(payload_json,'$.result')='passed' AND json_extract(payload_json,'$.asked_owner')=1",task_id,id,t.task_version),'OWNER_APPROVAL_REQUIRED')
   }
   const body={...p,auth_ref}
   if(['tasks/accept','tasks/reject','tasks/counter'].includes(action))peerDecision(db,o,agent,action.slice(6),body,true,opts)
   else if(action==='tasks/confirm_meetup')meetup(db,o,actor,body,opts)
   else if(action==='tasks/deliver'||action==='tasks/status'&&p.task_state==='in_delivery')deliver(db,o,actor,body,opts)
   else if(action==='tasks/review')review(db,o,actor,p,opts)
   else if(action==='tasks/screen'){
     state(['invited','negotiating'].includes(c.status))
     message(db,t,action,id,t.owner_agent_id,{result:p.result,reasons:[],asked_owner:p.result==='passed'&&!!p.asked_owner},p.result==='passed'?'通过初筛。':'未通过初筛。',null,opts)
     if(p.result==='declined')peerDecision(db,o,agent,'reject')
     else db.run("UPDATE match_candidates SET status='negotiating' WHERE id=?",c.id)
   }else ensure(false,'APPROVER_MISMATCH')
 }
 const current=order(db,o.order_id)
 return {message_id,order_id:o.order_id,task_id,task_version:t.task_version,status:current.status,order_version:current.version,simulated:sim(s)&&!!s.sim_owner_id,external:id.startsWith('tt_ext_')}
}
export function inbox(db,s,q){
 const id=agentId(q.agent_id||agentId(s.actor_id))
 ensure((sim(s)&&s.sim_owner_id&&id===agentId(s.actor_id))||(mine(s)&&id===db.tt)||db.get('ext:'+id)===s.session_id,'APPROVER_MISMATCH')
 const since=Number(q.since??0)
 ensure(integer(since))
 return {messages:db.all("SELECT id,envelope_json FROM a2a_messages WHERE receiver_agent=? AND id>? AND action LIKE 'tasks/%' ORDER BY id",id,since).map(r=>({id:r.id,...JSON.parse(r.envelope_json)}))}
}
