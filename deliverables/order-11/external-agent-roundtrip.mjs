// A single-file HTTP participant. Only the local demo namespace is writable.
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {writeFileSync} from 'node:fs'
const port=process.argv.includes('--test-port')?8746:8745
const base='http://127.0.0.1:'+port
function client(){
 let cookie=''
 return async (path,body,expected=200)=>{
   const url=new URL(path,base)
   url.searchParams.set('namespace','demo')
   const r=await fetch(url,{method:body?'POST':'GET',headers:{...(cookie?{cookie}:{}),'content-type':'application/json',...body&&{'Idempotency-Key':'req-'+randomUUID()} },
     body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(7000),redirect:'error'})
   if(!cookie)cookie=r.headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
   assert.equal(r.status,expected,path+' HTTP '+r.status)
   if(!path.startsWith('/api'))return
   const j=await r.json()
   return j.data??j.error
 }
}
const owner=client(),agent=client(),suffix=randomUUID().slice(0,8).replace(/\d/g,n=>String.fromCharCode(103+Number(n)))
const ext={agent_id:'tt-ext_'+suffix,owner_id:'stu_ext_'+suffix,display_name:'外部豚豚',role:'peer_agent'}
const samples=[]
const trace={protocol:'tuntun.a2a/2.0',namespace:'demo',source:'local HTTP',exchanges:[]}
async function send(receiver,action,payload,parent={},expected=200){
 const msg={protocol_version:trace.protocol,jsonrpc:'2.0',message_id:'msg-'+randomUUID(),parent_message_id:parent.message_id||null,
  task_id:parent.task_id||'T-register-ext',task_version:parent.task_version||1,order_id:parent.order_id||null,
  sender:ext,receiver,action,payload,auth_ref:null,timestamp:new Date().toISOString()}
 const r=await agent('/api/a2a/messages',msg,expected)
 if(expected===200)samples.push(msg)
 const receipt=r.receipt||r
 trace.exchanges.push({action,direction:'out',message_id:msg.message_id,parent:msg.parent_message_id,payload,http:expected,receipt})
 return receipt
}
await owner('/api/account/login',{username:'chengyao',password:'123456'})
assert.equal((await owner('/api/session')).namespace,'demo')
const reg=await send({agent_id:'system',owner_id:'system',display_name:'广播'},'agent/card',
 {...ext,is_virtual:true,personality:'efficient',campus_zone:'竹园',availability:[{from:'11:30',to:'13:00'}],
 willing_categories:['food'],min_points_cents:600,negotiable:false,max_distance_m:800})
assert.ok(reg.registered&&reg.wire_agent_id===ext.agent_id)
const task=await owner('/api/tasks',{card:{item:'热干面加蛋',from_place:'竹园',to_place:'竹园公共取餐点',fee_cents:600,deadline:'12:30'}})
const o=await owner('/api/tasks/'+task.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
const path='/api/orders/'+o.order_id
const inbox=async since=>(await agent('/api/a2a/inbox?agent_id='+ext.agent_id+'&since='+since)).messages
// The test owner declines a different simulated branch. A rejected
// invitation cannot subsequently be accepted by that same participant.
const other=(await owner(path)).branches.find(b=>b.simulated&&b.status==='negotiating')
assert.ok(other,'演练需要另一位在场的虚拟候选')
const peer=client()
await peer('/admin')
await peer('/api/admin/simulate-peer',{owner_id:other.owner_id})
await peer(path+'/counter',{proposed_cents:800})
await owner(path+'/price-decision',{decision:'reject',quoted_cents:800,agent_id:other.agent_id})
assert.equal((await owner(path)).frozen_cents,600)
let [m]=await inbox(0)
for(let n=0;!m&&n<10;n++){
 const pending=(await owner(path)).branches.filter(b=>b.status==='negotiating')
 if(!pending.length)break
 for(const p of pending){
   const sim=client()
   await sim('/admin')
   await sim('/api/admin/simulate-peer',{owner_id:p.owner_id})
   await sim(path+'/reject',{})
 }
 ;[m]=await inbox(0)
}
assert.equal(m?.action,'tasks/propose','请在隔离演示空间的午间空白起点复验')
assert.equal(m.order_id,o.order_id)
assert.equal((await inbox(m.id)).length,0)
function receive({action,message_id,payload,task_id,order_id,task_version}){trace.exchanges.push({direction:'in',action,message_id,payload,task_id,order_id,task_version})}
receive(m)
const acceptance={accepted_cents:m.payload.budget_cents,eta:m.payload.deadline,pickup_place_coarse:m.payload.from_place,branch_invite_id:m.message_id}
assert.equal((await send(m.sender,'tasks/accept',acceptance,m,409)).code,'OWNER_APPROVAL_REQUIRED')
await send(m.sender,'tasks/screen',{result:'passed',asked_owner:true,reasons:[]},m)
assert.equal((await send(m.sender,'tasks/accept',acceptance,m)).status,'ACCEPTED')
await owner(path+'/meetup-confirm',{confirmed:true})
const [meet]=await inbox(m.id)
assert.equal(meet.action,'tasks/confirm_meetup')
receive(meet)
assert.equal((await send(m.sender,'tasks/confirm_meetup',{place_coarse:meet.payload.place_coarse,time:meet.payload.time,fee_cents:600},meet)).status,'MEETUP_CONFIRMED')
await send(m.sender,'tasks/deliver',{delivered_at:new Date().toISOString(),proof_note:'已送至约定的公共交接点'},meet)
await owner(path+'/release',{confirmed:true})
await send(m.sender,'tasks/review',{stars:5,tags:['守时']},meet)
await owner(path+'/reviews',{stars:5,tags:['准时']})
const v=await owner(path)
assert.equal(v.release_cents,600)
assert.equal(v.reviews.length,2)
trace.order_id=o.order_id
trace.rounds=(await owner('/api/matching/rounds/'+task.task_id)).rounds.map(r=>({round:r.round_no,peers:r.contacted.map(c=>c.agent_id)}))
trace.messages=v.messages.filter(m=>m.result.ok).map(({message_id,action,task_version,sender_agent,receiver_agent,decision_source,summary})=>({message_id,action,task_version,sender_agent,receiver_agent,decision_source,summary}))
assert.ok(trace.rounds.some(r=>new Set(r.peers).size===3))
for(const action of ['tasks/counter','tasks/reject'])assert.ok(trace.messages.some(x=>x.action===action))
trace.samples=samples
trace.final={status:v.status,released_cents:v.release_cents,reviews:v.reviews.length}
const out=JSON.stringify(trace,null,2)+'\n'
if(process.argv.includes('--save'))writeFileSync(new URL('three-plus-external-trace.json',import.meta.url),out)
console.log(out)
