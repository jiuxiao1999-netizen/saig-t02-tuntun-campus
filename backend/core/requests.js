import {ensure,hash,json,Fault,task,uid,stamp} from './common.js'
import {reconcile} from './ledger.js'
import {audit,guard} from './privacy.js'
import {message} from './protocol.js'
import {expire} from './auth_gate.js'
import {advance} from './negotiation.js'
import {prepareChat} from './chat.js'
import {route} from '../routes.js'
export function failure(e){
 const {code,message,detail}=e
 return {status:e.status,body:{ok:false,code,error:{code,message:detail?.message||message,detail}}}
}
function replay(db,id,actor,fingerprint,path,method){
 const r=db.one('SELECT * FROM idempotency_requests WHERE request_id=?',id)
 if(!r)return
 ensure(r.params_hash===fingerprint&&r.session_actor===actor&&r.path===path&&r.method===method,'DUPLICATE_REQUEST_CONFLICT')
 return {status:r.status_code,body:JSON.parse(r.response_json),replay:true}
}
export function verifyLedger(db){
 const result=reconcile(db)
 if(!result.ok)throw Error('RECONCILIATION_FAILED')
 const entry=db.one('SELECT order_id,task_id FROM escrow_ledger WHERE request_id=?',db.request)
 if(entry)db.emit('escrow.reconcile',entry,result)
}
export async function mutate(db,s,path,method,b,q,adapter,sessionValid){
 if(s.actor_type!=='owner'&&(/^\/api\/(?:auth|memory|reviews|privacy|agent|diaries|tasks|chat)(?:\/|$)/.test(path)||
   /^\/api\/orders\/[^/]+\/(?:price-decision|release|cancel)$/.test(path)||
   s.actor_type==='admin'&&/^\/api\/orders\/[^/]+\/(?:meetup-confirm|reviews)$/.test(path)))ensure(false,'ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION')
 const {request_id:id,timestamp,client_timestamp,...params}=b
 ensure(typeof id==='string'&&/^req-[a-zA-Z0-9_-]{1,128}$/.test(id))
 ensure(!/canary|secret/i.test(id),'PRIVACY_FIELD_BLOCKED')
 const actor=s.actor_type+':'+s.actor_id, fingerprint=hash({params,q})
 const cached=()=>replay(db,id,actor,fingerprint,path,method)
 const previous=cached()
 if(previous)return previous
 let ctx
 if(path==='/api/chat'&&method==='POST'){
   ensure(s.actor_type==='owner','ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION')
   ctx=await prepareChat(db,b,adapter)
   ensure(sessionValid(),'APPROVER_MISMATCH')
 }
 return db.tx(()=>{
   const saved=cached()
   if(saved)return saved
   db.request=id
   expire(db)
   db.sql.exec('SAVEPOINT action')
   let response
   try{
     const data=route(db,s,path,method,b,q,adapter,ctx)
     const body={ok:true,data}
     if(path==='/api/a2a/messages')Object.assign(body,data)
     response={body,status:200}
   }catch(e){
     db.sql.exec('ROLLBACK TO action')
     if(e instanceof SyntaxError||e instanceof TypeError&&e.code==='ERR_INVALID_ARG_TYPE')e=new Fault('INVALID_PARAMS')
     if(!(e instanceof Fault))throw e
     response=failure(e)
     if(['PEER_BLOCKED','RATE_LIMITED'].includes(e.code))audit(db,[e.code],'outbound')
     if(e.code==='PRIVACY_FIELD_BLOCKED')audit(db,e.detail?.fields_redacted||['protected'],'outbound')
     const tid=b.task_id||b.message?.task_id
     if(path==='/api/a2a/messages'&&typeof tid==='string'&&db.one('SELECT task_id FROM tasks WHERE task_id=?',tid)){
       const action=e.code==='RATE_LIMITED'?'safety/rate_limit':['PRIVACY_FIELD_BLOCKED','PEER_BLOCKED'].includes(e.code)?'safety/block':'system/error'
       message(db,task(db,tid),action,'system',task(db,tid).owner_agent_id,{},'消息未生效。',null,{error:e.code})
     }
   }
   db.sql.exec('RELEASE action')
   verifyLedger(db)
   db.run('INSERT INTO idempotency_requests(request_id,session_actor,method,path,params_hash,status_code,response_json,created_at) VALUES(?,?,?,?,?,?,?,?)',
     id,actor,method,path,fingerprint,response.status,json(response.body),db.now())
   return response
 })
}
export function tick(db){
 const due=db.all("SELECT o.order_id FROM orders o JOIN tasks t USING(task_id) WHERE o.status IN ('FROZEN','NEGOTIATING') AND t.paused_at IS NULL AND (o.deadline_at<=? OR (t.pending_change IS NULL AND o.updated_at<=?))",db.now(),stamp(db.ms()-20000))
 if(db.one("SELECT auth_id FROM auth_tokens WHERE status='active' AND expires_at<=?",db.now()))db.tx(()=>expire(db))
 for(const row of due)try{
   db.tx(()=>{
     db.request=uid('req')
     const o=db.one('SELECT * FROM orders WHERE order_id=?',row.order_id)
     advance(db,o)
     verifyLedger(db)
   })
 }catch(err){if(!(err instanceof Fault))throw err}
}
