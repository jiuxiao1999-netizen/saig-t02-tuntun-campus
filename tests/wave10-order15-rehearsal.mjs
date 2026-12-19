// Read-only source after seeding. blind() creates its own in-memory scenario per request.
import assert from 'node:assert/strict'
import {Store} from '../backend/db/store.js'
import {seed,blind} from '../backend/db/seeds.js'

const trials=[
 ['黑芝麻汤圆','一食堂','梅园','12:07',700],
 ['投递筒快递','东门快递站','教学楼','12:29',900],
 ['地质图册','图书馆','桂园','12:18',600],
 ['折叠雨伞','图书馆','竹园','12:24',500],
 ['柚子果茶','二食堂','操场','12:40',1000],
 ['打印天文观测表','打印店','枫园','12:10',800],
 ['水彩笔','教学楼','梅园','12:27',300],
 ['桂花豆浆','一食堂','图书馆','12:06',600],
 ['柑橘水果盒','超市','竹园','12:52',800],
 ['速写本子','教学楼','操场','12:15',100]
]
const requests=trials.map(([item,from_place,to_place,deadline,fee_cents])=>({item,from_place,to_place,deadline,fee_cents,
 text:'从'+from_place+'带'+item+'到'+to_place+'，'+deadline+'前，'+fee_cents/100+'积分'}))
const source=new Store()
try{
 source.tx(()=>seed(source))
 source.sql.exec('PRAGMA query_only=ON')
 const {items,summary}=blind(source,{requests})
 assert.equal(items.length,10)
 for(const r of items){
   const contacted=new Set()
   let maximum=0
   for(const round of r.rounds){
     assert.ok(round.candidates.length>0&&round.candidates.length<=3)
     maximum=Math.max(maximum,round.candidates.length)
     let previous=Infinity
     for(const c of round.candidates){
       assert.ok(!contacted.has(c.agent_id));contacted.add(c.agent_id)
       assert.ok(previous>=c.score_total);previous=c.score_total
       const values=[c.score_distance,c.score_time,c.score_willing,c.score_credit]
       assert.ok(values.every((n,i)=>n>=0&&n<=[35,25,20,20][i]))
       assert.ok(Math.abs(values.reduce((a,b)=>a+b,0)-c.score_total)<1e-7)
       assert.ok(['米','分钟','意愿','信用'].every(word=>c.reason.includes(word)))
     }
   }
   assert.equal(r.total_rounds,r.rounds.length)
   assert.ok(r.reconcile.ok&&r.reconcile.diff_cents===0)
   console.log(JSON.stringify({index:r.index,text:r.request,rounds:r.total_rounds,invitations:contacted.size,max:maximum,
     messages:r.negotiation_messages,outcome:r.reason,reason:r.rounds[0]?.candidates[0]?.reason||'无候选',escrow:r.escrow.outcome}))
 }
 console.log(JSON.stringify(summary))
}finally{source.close()}
