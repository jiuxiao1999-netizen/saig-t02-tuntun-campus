// Only in-memory SQLite and synthetic model responses. No credentials or network.
import assert from 'node:assert/strict'
import {setTimeout as wait} from 'node:timers/promises'
import {Store} from '../backend/db/store.js'
import {seedRoster,peer} from '../backend/core/roster.js'
import {create,submit,peerDecision,waitingForHuman} from '../backend/core/negotiation.js'
import {startAdvisers,adviceFor} from '../backend/core/a2a_agent.js'
import {reconcile} from '../backend/core/ledger.js'

const claims=['这单我接啦，正好顺路去东门取快递送到图书馆，8积分没问题～','我接单啦，去东门取件正好顺路，能帮你送到图书馆～','我接单，东门快递站到图书馆正好顺路，8积分合适。']
async function run(mode){
 const db=new Store()
 let stop,attempts=0
 try{
   db.features={a2a:true}
   db.tx(()=>{
     seedRoster(db)
     db.run("UPDATE agents SET peer_policy='auto_accept_if_rule',min_points_cents=400")
     if(mode==='human'){
       db.run("UPDATE users SET is_virtual=0 WHERE user_id='stu_mingming'")
       db.touch({actor_type:'owner',actor_id:'stu_mingming',session_id:'test',conversation_id:'account'})
     }
   })
   const t=db.tx(()=>create(db,{item:'快递',from_place:'东门快递站',to_place:'图书馆',deadline:'15:00',fee_cents:800}))
   db.tx(()=>submit(db,t,{confirmed:true,decision_mode:mode==='manual'?'manual':'rehearsal'}))
   const order=()=>db.one('SELECT * FROM orders WHERE task_id=?',t.task_id)
   const peers=()=>db.all('SELECT * FROM match_candidates WHERE task_id=? ORDER BY id',t.task_id)
   const messages=()=>db.all('SELECT * FROM a2a_messages WHERE task_id=? ORDER BY id',t.task_id)
   assert.equal(peers().length,3)
   assert.equal(waitingForHuman(db,t),mode==='human')
   const adapter={
     budgets:{a2aTry:1000,a2aAll:4000},record(){},
     async run(data){
       const answer=data.role==='helper'?{suggestion:'accept_if_rules_allow',note:claims[attempts++%3]}:
         {suggestion:'request_owner_confirm',note:'东门到图书馆我顺路，15:00前能送到，8积分也合适，咱们继续匹配吧～'}
       await wait(10)
       return {answer,evidence:{status_code:'OK'}}
     }
   }
   stop=startAdvisers([db],adapter,{keepAlive:true})
   const accept=p=>db.tx(()=>peerDecision(db,order(),peer(db,p.agent_id),'accept',{confirmed:true,accepted_cents:800}))
   await wait(1050)
   if(mode!=='auto'){
     assert.equal(order().status,'NEGOTIATING')
     assert.equal(order().helper_id,null)
     assert.equal(messages().filter(m=>m.action==='tasks/accept').length,0)
     for(const m of messages())assert.doesNotMatch(m.summary,/我接[单啦]|我顺路|继续匹配|交接细节/)
     for(const p of peers()){
       const advice=adviceFor(db.as(p.user_id),order(),p.user_id,p.invite_version)
       assert.ok(advice)
       assert.doesNotMatch(advice.note,/我接[单啦]|我顺路|继续匹配/)
     }
     accept(mode==='human'?peers().find(p=>p.user_id==='stu_mingming'):peers()[1])
   }else assert.ok(attempts>=3,'must exercise concurrent offers')
   await wait(600)
   const winner=order().helper_id
   assert.ok(winner)
   assert.deepEqual(peers().filter(p=>p.status==='accepted').map(p=>p.user_id),[winner])
   assert.equal(peers().filter(p=>p.status==='closed').length,2)
   assert.throws(()=>accept(peers().find(p=>p.user_id!==winner)),{code:'ORDER_ALREADY_MATCHED'})
   assert.deepEqual(messages().filter(m=>m.action==='tasks/accept').map(m=>m.sender_agent),[order().helper_agent_id])
   for(const m of messages())if(m.action!=='tasks/accept')assert.doesNotMatch(m.summary,/我接[单啦]|我顺路|继续匹配/)
   assert.equal(reconcile(db).ok,true)
   assert.equal(reconcile(db).diff_cents,0)
   assert.equal(reconcile(db).frozen_cents,800)
   console.log('PASS',mode,'one winner, two closed, 800 frozen, balanced')
 }finally{await stop?.();db.close()}
}
await Promise.all(['manual','human','auto'].map(run))
