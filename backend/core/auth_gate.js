// order-11-tuntun-a2a/src/core/gate.js: replace WeakSet with durable scope-bound grants.
import {ensure,hash,json,stamp,hhmm,uid,str,integer,version,found} from './common.js'
import {agentId} from './roster.js'
import {settings,guard,revokeRecall} from './privacy.js'
const scopes={spend_points:['item','from_place','to_place_coarse','deadline','budget_cents'],meetup:['coarse_area','deadline'],share_location:['building'],modify_task:['item','from_place','to_place','deadline','budget_cents']}
export function expose(a){
 const fields=JSON.parse(a.fields_json)
 return {...a,fields,scope:{fields,amount_cents:a.amount_cents,coarse_area:a.coarse_area||'',purpose:a.purpose}}
}
export function reference(a){
 const {auth_id,kind,owner_id,grantee_agent_id,scope,issued_at,expires_at,status,digest}=expose(a)
 return {auth_id,kind,owner_id,grantee_agent_id,scope,issued_at,expires_at,status,digest}
}
// A revoked meeting cannot silently remain confirmed. Require a new explicit
// agreement, keeping the matched helper and escrow intact.
function reopenMeetup(db,a){
 if(a.kind!=='meetup'||!a.order_id)return
 const result=db.run("UPDATE orders SET status='ACCEPTED',version=version+1,updated_at=? WHERE order_id=? AND status IN ('MEETUP_CONFIRMED','IN_DELIVERY')",db.now(),a.order_id)
 if(!result.changes)return
 db.run("UPDATE tasks SET status='matched' WHERE task_id=?",a.task_id)
 const o=db.one('SELECT * FROM orders WHERE order_id=?',a.order_id)
 db.emit('order.updated',o,{status:o.status,frozen_cents:o.frozen_cents,summary:'见面授权失效，需要重新确认。'})
}
export function expire(db){
 for(const a of db.all("SELECT * FROM auth_tokens WHERE status='active' AND expires_at<=?",db.now())){
   db.run("UPDATE auth_tokens SET status='expired' WHERE auth_id=?",a.auth_id)
   reopenMeetup(db,a)
   db.emit('auth.token.expired',a,{kind:a.kind},'owner:'+a.owner_id)
 }
}
export function invalidate(db,t){
 db.run("UPDATE auth_tokens SET status='superseded' WHERE task_id=? AND status='active'",t.task_id)
}
// Campus deadlines include the entire displayed minute. Never roll an old
// order into tomorrow. A late handover needs two fresh, bounded approvals.
export function windowFor(db,t,deadline=t.deadline_minutes){
 const now=db.ms(),date=t.active_order_id?db.one('SELECT date FROM orders WHERE order_id=?',t.active_order_id).date:db.clock().date
 const due=deadline==null?null:stamp(Date.parse(date+'T00:00:00+08:00')+(deadline+1)*60000-1)
 const late=due&&due<=stamp(now)
 const refresh=stamp((Math.floor(now/60000)+16)*60000-1)
 const end=late||!due?refresh:due
 return {deadline_at:due,spend_points:end,meetup:end,share_location:end,late:!!late,meeting_time:late?end.slice(11,16):hhmm(deadline)}
}
export function currentSpend(db,t){
 return db.one("SELECT * FROM auth_tokens WHERE task_id=? AND task_version=? AND owner_id=? AND kind='spend_points' AND grantee_agent_id=? ORDER BY rowid DESC LIMIT 1",t.task_id,t.task_version,t.owner_id,t.owner_agent_id)
}
export function issue(db,t,kind,b={},owner=t.owner_id,grantee=t.owner_agent_id){
 ensure(Object.hasOwn(scopes,kind)&&str(grantee,60))
 version(t,null,b)
 const fields=b.fields??b.scope?.fields??scopes[kind],p=settings(db,owner)
 ensure(Array.isArray(fields)&&fields.length&&fields.every(x=>str(x,30)))
 const allowed=kind==='share_location'?['coarse_area','building','exact_location']:scopes[kind]
 ensure(fields.every(x=>allowed.includes(x)&&p[x]!=='locked'),'PRIVACY_FIELD_BLOCKED')
 const purpose=b.purpose??b.scope?.purpose??({spend_points:'互助跑腿费',meetup:'确认交接',share_location:'单次位置披露',modify_task:'确认修改'})[kind]
 ensure(str(purpose,80));guard(db,purpose)
 const amount=b.amount_cents??b.scope?.amount_cents??(kind==='spend_points'?t.budget_cents:0)
 ensure(integer(amount,0,5000)&& (kind!=='spend_points'||amount===t.budget_cents),'APPROVAL_STALE')
 const issued_at=db.now(),window=windowFor(db,t)
 const maxEnd=Date.parse(window[kind]||window.spend_points)
 const end=b.expires_at!=null?Date.parse(b.expires_at):b.ttl_seconds!=null?db.ms()+b.ttl_seconds*1000:maxEnd
 ensure(b.ttl_seconds==null||integer(b.ttl_seconds,1,86400))
 ensure(Number.isFinite(end)&&end>db.ms()&&end<=maxEnd,'APPROVAL_STALE',{kind,order_id:t.active_order_id,expires_at:window[kind]})
 const expires_at=stamp(end),auth_id=uid('AUTH')
 const digest=hash([auth_id,t.task_id,t.task_version,kind,owner,grantee,fields,amount,t.coarse_area,t.deadline_minutes,purpose,expires_at])
 db.run("UPDATE auth_tokens SET status='superseded' WHERE task_id=? AND owner_id=? AND kind=? AND grantee_agent_id=? AND status='active'",t.task_id,owner,kind,grantee)
 db.run('INSERT INTO auth_tokens(auth_id,owner_id,task_id,order_id,kind,grantee_agent_id,fields_json,amount_cents,coarse_area,purpose,task_version,issued_at,expires_at,digest) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
 auth_id,owner,t.task_id,t.active_order_id,kind,grantee,json(fields),amount,p.coarse_area==='allow'?t.coarse_area:'',purpose,t.task_version,issued_at,expires_at,digest)
 db.emit('auth.token.issued',t,{kind,amount_cents:amount,expires_at,simulated:!!db.one('SELECT is_virtual FROM users WHERE user_id=?',owner)?.is_virtual})
 return db.one('SELECT * FROM auth_tokens WHERE auth_id=?',auth_id)
}
export function verify(db,t,kind,owner=t.owner_id,grantee=t.owner_agent_id,ref){
 const id=typeof ref==='string'?ref:ref?.auth_id
 const a=id?db.one('SELECT * FROM auth_tokens WHERE auth_id=?',id):db.one("SELECT * FROM auth_tokens WHERE task_id=? AND owner_id=? AND kind=? AND grantee_agent_id=? ORDER BY rowid DESC LIMIT 1",t.task_id,owner,kind,grantee)
 ensure(a,id?'APPROVAL_STALE':'OWNER_APPROVAL_REQUIRED')
 ensure(a.owner_id===owner&&a.grantee_agent_id===grantee,'APPROVER_MISMATCH')
 ensure(a.kind===kind&&a.status==='active'&&a.task_id===t.task_id&&a.task_version===t.task_version&&a.expires_at>db.now(),'APPROVAL_STALE',{kind,order_id:t.active_order_id,status:a.status})
 if(kind==='spend_points')ensure(a.amount_cents===t.budget_cents,'APPROVAL_STALE')
 if(ref&&typeof ref==='object'){
   const v=reference(a)
   if(ref.grantee_agent_id)ref={...ref,grantee_agent_id:agentId(ref.grantee_agent_id)}
   for(const k in v)if(k in ref)ensure(hash(ref[k])===hash(v[k]),'APPROVAL_STALE')
 }
 return a
}
export function revoke(db,id){
 const a=found(db.one('SELECT * FROM auth_tokens WHERE auth_id=? AND owner_id=?',id,db.me))
 ensure(a.status==='active','APPROVAL_STALE')
 db.run("UPDATE auth_tokens SET status='revoked',revoked_reason='owner' WHERE auth_id=?",id)
 reopenMeetup(db,a)
 revokeRecall(db)
 db.emit('auth.token.revoked',a,{kind:a.kind})
 return {auth_id:id,status:'revoked',notice:'已发出的消息无法撤回，撤回仅阻止后续披露'}
}
