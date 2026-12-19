import {settings} from './privacy.js'
import {json,ensure,integer} from './common.js'
export function events(db,s,last,filter){
 const types=filter?.split(',')
 const rows=db.all('SELECT * FROM events WHERE event_id>? ORDER BY event_id',last)
 const events=[]
 const silent=rows.length&&s.actor_type==='owner'&&settings(db).dnd
 const related=(e,payload)=>{
   if(s.actor_type==='admin')return true
   if(s.actor_type!=='owner')return false
   if(!e.task_id&&!e.order_id)return false
   const t=db.one('SELECT task_id,owner_id FROM tasks WHERE task_id=? OR active_order_id=?',e.task_id,e.order_id)
   if(!t)return false
   if(t.owner_id===s.actor_id)return true
   const candidate=db.one('SELECT status FROM match_candidates WHERE task_id=? AND user_id=?',t.task_id,s.actor_id)
   if(!candidate)return false
   if(['closed','declined'].includes(candidate.status))return e.type==='match.candidate.updated'&&payload.agent_id===db.tt
   if(e.type==='a2a.message'){
     const peer=payload.branch_peer_id
     return peer===s.actor_id||!!db.one('SELECT is_virtual FROM users WHERE user_id=?',peer??null)?.is_virtual
   }
   return true
 }
 for(const {payload_json,...e} of rows){
   const payload=JSON.parse(payload_json)
   const allowed=e.audience==='broadcast'||e.audience===s.actor_type+':'+s.actor_id||
     (e.audience==='admin'&&s.actor_type==='admin')||
     (e.audience==='owner+admin'&&related(e,payload))||
     (s.actor_type==='simulated_peer'&&e.type==='a2a.message'&&payload.branch_peer_id===s.actor_id)
   if(allowed&&(!types||types.includes(e.type))){
     events.push({...e,payload,...(silent?{silent:true}:{})})
   }
 }
 return {events,last:rows.at(-1)?.event_id??last}
}
export function stream(db,s,req,res,q,valid){
 let last=Number(req.headers['last-event-id']??q.since_event_id??0)
 ensure(integer(last))
 if(req.headers.accept?.includes('application/json'))return {ok:true,data:events(db,s,last,q.filter)}
 res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-cache','X-Accel-Buffering':'no',Connection:'keep-alive'})
 res.write(': connected\n\n')
 const first=db.one('SELECT min(event_id) low,max(event_id) high FROM events')
 if(last&&(last<first.low-1||last>first.high)){
   last=0;res.write('event: resync\ndata: {"type":"resync"}\n\n')
 }
 function flush(){
   if(!valid()){res.end();return}
   if(res.writableNeedDrain)return
   const batch=events(db,s,last,q.filter)
   for(const e of batch.events)res.write('id: '+e.event_id+'\nevent: '+e.type+'\ndata: '+json(e)+'\n\n')
   last=batch.last
 }
 const sync=setInterval(flush,100),ping=setInterval(()=>{if(valid())db.touch(s);res.write(': ping\n\n')},15000)
 res.once('close',()=>{clearInterval(sync);clearInterval(ping)})
 flush()
}
