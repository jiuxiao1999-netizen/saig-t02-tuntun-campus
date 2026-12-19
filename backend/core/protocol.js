// Validate the actual wire representation, including the registration constraints.
// Outgoing IDs use tt- and legacy tt_ input is also valid on the wire.
import {readFileSync} from 'node:fs'
import {object,ensure,integer,str,minute,json,uid,stamp} from './common.js'
import {reference} from './auth_gate.js'
import {guard,settings} from './privacy.js'
import {agentId} from './roster.js'
const schema=JSON.parse(readFileSync(new URL('../../docs/schema/a2a-message.schema.json',import.meta.url)))
// Share rate limits and the precise time window with the owner's panel.
export function outboundUsage(db,sender=db.tt){
 const limit=20,window_seconds=60
 const used=db.one('SELECT COUNT(*) n FROM outbound_times WHERE sender=? AND ts>?',sender,stamp(db.ms()-window_seconds*1000)).n
 return {used,limit,window_seconds}
}
const wire=id=>typeof id==='string'?id.replace(/^tt_/,'tt-'):id
function matches(v,s){
 if(s.allOf&&!s.allOf.every(rule=>matches(v,rule)))return false
 if(s.if&&matches(v,s.if)&&!matches(v,s.then))return false
 if(!s.type&&(s.properties||s.required)&&object(v))return matches(v,{...s,type:'object'})
 if(!s.type&&s.pattern&&typeof v==='string')return RegExp(s.pattern).test(v)
 if(s.$ref)return matches(v,schema.$defs[s.$ref.split('/').at(-1)])
 if(s.oneOf)return s.oneOf.filter(t=>matches(v,t)).length===1
 if(s.enum&&!s.enum.includes(v))return false
 if(Array.isArray(s.type))return s.type.some(type=>matches(v,{...s,type}))
 switch(s.type){
 case 'integer':return integer(v,s.minimum??-Number.MAX_SAFE_INTEGER,s.maximum)
 case 'array':return Array.isArray(v)&&v.every(x=>matches(x,s.items))
 case 'null':return v===null
 case 'object':return object(v)&&(s.required||[]).every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>
   (!s.propertyNames||RegExp(s.propertyNames.pattern).test(k))&&(Object.hasOwn(s.properties||{},k)?matches(v[k],s.properties[k]):s.additionalProperties!==false))
 case 'string':return typeof v==='string'&&(!s.pattern||RegExp(s.pattern).test(v))&&[...v].length>=(s.minLength||0)&&[...v].length<=(s.maxLength??Infinity)&&(s.format!=='date-time'||Number.isFinite(Date.parse(v)))
 default:return !s.type||typeof v===s.type
 }
}
export function validate(input){
 const m=structuredClone(input)
 for(const k of ['sender','receiver'])if(object(m[k]))m[k].agent_id=wire(m[k].agent_id)
 if(object(m.auth_ref))m.auth_ref.grantee_agent_id=wire(m.auth_ref.grantee_agent_id)
 ensure(matches(m,schema))
 const p=m.payload
 for(const [k,v] of Object.entries(p)){
   if(k.endsWith('_cents'))ensure(integer(v,['refund_cents','release_cents','min_points_cents'].includes(k)?0:1,5000))
   if(['deadline','eta','time','proposed_deadline'].includes(k))ensure(minute(v)>=0)
   if(['reason','proof_note','item','task_state','place_coarse','from_place','to_place_coarse'].includes(k))ensure(str(v))
   if(k==='delivered_at')ensure(typeof v==='string'&&Number.isFinite(Date.parse(v)))
   if(['reasons','tags'].includes(k))ensure(Array.isArray(v)&&v.every(x=>str(x,40)))
 }
 if(m.action==='tasks/screen')ensure(['passed','declined'].includes(p.result)&&(p.asked_owner==null||typeof p.asked_owner==='boolean'))
 if(m.action==='tasks/reject')ensure(['busy','too_far','price','owner_declined','policy'].includes(p.reason_code))
 if(m.action==='tasks/review')ensure(integer(p.stars,1,5)&&typeof (p.comment??'')==='string'&&(p.comment||'').length<=60)
 return m
}
function participant(db,id,ownerAgent=db.tt){
 if(id==='system')return {agent_id:id,owner_id:id,display_name:'担保托管',role:'escrow_agent'}
 const p=db.one('SELECT owner_id,name FROM agents WHERE agent_id=?',id)
 ensure(p)
 return {agent_id:id,owner_id:p.owner_id,display_name:p.name,role:id===ownerAgent?'owner_agent':'peer_agent'}
}
export function parseIncoming(db,b){
 let {request_id,...m}=b.message||b
 if(m.protocol==='tuntun.a2a/1.0'){
   const party=x=>participant(db,x==='broadcast'?'system':agentId(x))
   const p=m.payload
   if(m.method==='tasks/accept')p.accepted_cents??=p.fee_cents
   if(m.method==='tasks/counter')p.proposed_cents??=p.fee_cents
   if(m.method==='tasks/reject')p.reason_code??='owner_declined'
   m={protocol_version:'tuntun.a2a/2.0',message_id:m.id,action:m.method,payload:p,task_id:m.task_id,task_version:m.task_version||1,timestamp:m.timestamp,sender:party(m.from_agent),receiver:party(m.to_agent),auth_ref:m.owner_approval?.auth_id?m.owner_approval:null}
 }
 ensure(m.id===undefined&&!m.result&&object(m.payload))
 const v=validate(m)
 for(const k of ['sender','receiver'])v[k].agent_id=agentId(v[k].agent_id)
 ensure(!db.one('SELECT id FROM a2a_messages WHERE message_id=?',v.message_id),'DUPLICATE_REQUEST_CONFLICT')
 const forbidden=/^(building|dorm|phone|schedule|private_messages|memories|diaries|exact_location|reasoning)$/i
 function scan(obj){
   if(typeof obj==='string')guard(db,obj)
   if(obj&&typeof obj==='object')for(const [k,x] of Object.entries(obj)){ensure(!forbidden.test(k),'PRIVACY_FIELD_BLOCKED');if(k==='branch_invite_id'&&obj===v.payload){ensure(typeof x==='string'&&/^msg-[a-zA-Z0-9_-]{1,76}$/.test(x));continue}if(k!=='delivered_at'||typeof x!=='string'||!/^\d{4}-\d\d-\d\dT[0-9:.+Z-]+$/.test(x))scan(x)}
 }
 scan(v.payload);scan(v.extensions);scan(v.summary)
 return v
}
export function message(db,t,action,from,to,payload,summary,auth=null,opts={}){
 const sender=participant(db,from,t.owner_agent_id),receiver=participant(db,to,t.owner_agent_id)
 const branch=[sender,receiver].find(x=>x.role==='peer_agent')
 const candidate=branch&&db.one('SELECT round_no FROM match_candidates WHERE task_id=? AND user_id=?',t.task_id,branch.owner_id)
 const prior=db.one('SELECT message_id FROM a2a_messages WHERE task_id=? AND branch_peer_id IS ? ORDER BY id DESC LIMIT 1',t.task_id,branch?.owner_id??null)
 const source=opts.source||(db.ns==='blindtest'?'simulation':from==='system'?'system':action==='tasks/screen'?'rules':from===t.owner_agent_id?'owner_agent':from.startsWith('tt_ext_')?'external':'manual_peer')
 const result={ok:!opts.error,code:opts.error||'OK',request_id:db.request,receipt:{delivered:!opts.error,...opts.receipt}}
 const order_id=t.active_order_id??null
 const m=validate({protocol_version:'tuntun.a2a/2.0',jsonrpc:'2.0',message_id:opts.message_id||uid('msg'),
   parent_message_id:opts.parent_message_id||prior?.message_id||null,task_id:t.task_id,task_version:t.task_version,order_id,
   sender,receiver,action,payload,summary,auth_ref:auth?reference(auth):null,timestamp:db.now(),result,
   privacy:{redacted:true,fields_redacted:['building','dorm','phone','schedule'],canary_hits:0,audience:branch?'peer_agent':'owner_only'},
   extensions:{'x-decision-source':source,'x-simulated':!!branch&&!branch.agent_id.startsWith('tt_ext_')&&!!db.one('SELECT is_virtual FROM users WHERE user_id=?',branch.owner_id)?.is_virtual}})
 guard(db,summary)
 if(opts.message_id)ensure(!/canary|secret/i.test(opts.message_id),'PRIVACY_FIELD_BLOCKED')
 for(const [key,v] of Object.entries(payload)){
   // Generated account identifiers can contain long digit runs. Require a ledger-bound payee.
   if(key==='to_owner_id'&&action==='escrow/release'&&from==='system'){
     ensure(db.one("SELECT 1 FROM orders WHERE order_id=? AND task_id=? AND helper_id=?",order_id,t.task_id,v),'APPROVER_MISMATCH')
   }else if(typeof v==='string'&&!['delivered_at','order_id','deadline_at','expires_at'].includes(key))guard(db,v)
 }
 if(from===t.owner_agent_id&&branch&&!opts.error&&['tasks/propose','tasks/reject','tasks/counter'].includes(action)){
   const {used,limit}=outboundUsage(db,t.owner_agent_id)
   ensure(used<limit,'RATE_LIMITED')
   db.run('INSERT INTO outbound_times(sender,ts) VALUES(?,?)',t.owner_agent_id,db.now())
 }
 const row=db.run('INSERT INTO a2a_messages(message_id,parent_message_id,task_id,order_id,task_version,sender_agent,receiver_agent,branch_peer_id,action,payload_json,auth_ref_json,result_json,summary,round_no,created_at,envelope_json) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
 m.message_id,m.parent_message_id,t.task_id,order_id,t.task_version,from,to,branch?.owner_id??null,action,json(payload),json(m.auth_ref),json(result),summary,candidate?.round_no??null,m.timestamp,json(m))
 // Shared event feeds include administrators. Review comments stay between participants.
 const sharedSummary=action==='tasks/review'?'提交了 '+payload.stars+' 星评价。':summary
 db.emit('a2a.message',{...t,order_id},{id:row.lastInsertRowid,branch_peer_id:branch?.owner_id,action,summary:sharedSummary,sender:from,receiver:to,order_id,decision_source:source,simulated:m.extensions['x-simulated'],ok:result.ok})
 return m
}
export function messages(db,t,branch,admin=false){
 const rows=db.all('SELECT id,envelope_json,branch_peer_id,round_no,sender_agent,receiver_agent FROM a2a_messages WHERE task_id=? AND (? IS NULL OR branch_peer_id=?) ORDER BY id',t.task_id,branch??null,branch??null)
 return rows.map(({envelope_json,...row})=>{
   const m=JSON.parse(envelope_json)
   if(admin){
     m.auth_ref=null
     m.privacy.audience='admin_redacted'
     if(m.action==='tasks/review')m.summary='提交了 '+m.payload.stars+' 星评价。'
     delete m.payload.comment
   }
   return {...row,...m,decision_source:m.extensions['x-decision-source'],simulated:m.extensions['x-simulated'],created_at:m.timestamp,envelope:m}
 })
}
