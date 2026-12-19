import {start} from '../backend/server.js'
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
const base='http://127.0.0.1:8746/'
const server=await start({port:8746,testOwner:true,host:'127.0.0.1',dir:mkdtempSync('tests/run-126-'),env:{DEMO_FALLBACK:'1'},silent:true})
try{
 async function connect(role,ns='demo'){
   const query='?namespace='+ns,url=base+role+query
   const session=await fetch(url)
   const cookie=session.headers.getSetCookie().map(c=>c.split(';')[0]).join('; ')
   return async(path,b,expected=200)=>{
     const r=await fetch(base+'api/'+path+query,{method:b?'POST':'GET',headers:{cookie,referer:url,'content-type':'application/json'},body:b&&JSON.stringify({...b,request_id:'req-'+randomUUID()})})
     const j=await r.json()
     assert.equal(r.status,expected,path+' '+j.error?.code)
     return j.data
   }
 }
 const owner=await connect('app'),admin=await connect('admin'),main=await connect('admin','main')
 const path='admin/privacy/safety-test'
 const snap=()=>Promise.all([owner('privacy/safety'),owner('orders'),admin('escrow/reconcile')])
 const before=await snap()
 for(const [kind,status,code] of [['block',403,'PEER_BLOCKED'],['rate',429,'RATE_LIMITED'],['sensitive',422,'PRIVACY_FIELD_BLOCKED']]){
   const r=await admin(path,{kind})
   assert.ok(r.passed&&r.kind===kind&&r.status===status&&r.code===code&&r.created_at&&r.detail)
   console.log('PASS',r.kind,r.status,r.code)
 }
 await main(path,{kind:'block'},403)
 await owner(path,{kind:'rate'},403)
 assert.deepEqual(await snap(),before)
 const peers=(await owner('plaza/peers')).peers
 const id=peers[0].owner_id
 await owner('privacy/block',{owner_id:id,blocked:true})
 assert.ok((await owner('privacy/safety')).blocked_ids.includes(id))
 await owner('privacy/block',{owner_id:id,blocked:false})
 assert.deepEqual((await owner('privacy/safety')).blocked_ids,before[0].blocked_ids)
 const text='从二食堂带热干面加蛋到竹园，12:30前，最多给6积分'
 const draft=(await owner('chat',{text,session_key:randomUUID()})).task_card
 assert.equal(draft.fee_cents,600);assert.equal(draft.to_place,'竹园')
 const task=await owner('tasks',{card:draft})
 const order=await owner('tasks/'+task.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
 assert.equal(order.frozen_cents,600)
 const safety=await owner('privacy/safety')
 assert.ok(safety.used===3&&safety.limit===20&&safety.window_seconds===60&&safety.sensitive_enabled)
 const r=await admin('escrow/reconcile')
 assert.ok(r.ok&&r.diff_cents===0)
 console.log('PASS isolated auth, block, unblock, budget 600, usage 3/20, diff_cents=0')
}finally{await server.close()}
