// Adapted from order-13-escrow-sandbox/src/core/engine.js (workspace rev,
// LimitError, optimistic RevisionConflict, snapshots) and agent.js receipts.
import {ensure,integer,json,limits,labels} from './common.js'
export const account=(db,id=db.me)=>db.one('SELECT * FROM escrow_accounts WHERE user_id=?',id)
export const pool=db=>db.one('SELECT pool_cents FROM escrow_pool').pool_cents
// Count each net authorization on the day on which it consumed the cap.
// Cancellations and timeout refunds do not reset the daily limit. A later
// price reduction cannot create additional allowance on an unrelated day.
export function dailyUsage(db,owner=db.me){
 const day=db.clock().date
 return db.one(
   "SELECT coalesce(sum(max(net,0)),0) AS used FROM ("+
   "SELECT l.order_id,sum(CASE WHEN l.kind='ADJUST_REFUND' THEN -l.amount_cents ELSE l.amount_cents END) AS net "+
   "FROM escrow_ledger l JOIN orders o USING(order_id) WHERE o.owner_id=? AND substr(l.created_at,1,10)=? "+
   "AND l.kind IN ('FREEZE','TOPUP','ADJUST_REFUND') GROUP BY l.order_id)",owner,day).used
}
export function limitView(db){
 const p=limits(db),used_cents=dailyUsage(db)
 return {...p,used_cents,remaining_cents:Math.max(0,p.daily_cents-used_cents),date:db.clock().date,
   single_max_cents:5000,competition_mode:true,unit:'同学互助虚拟积分',cents_per_point:100,
   notice:'1 积分对应 1 元演示口径，仅用虚拟积分，无真实支付。'}
}
export function checkBudget(db,owner,amount,previous=0){
 const {daily_cents,single_cents}=limits(db)
 const used=dailyUsage(db,owner)
 ensure(integer(amount,1))
 if(amount<=previous)return
 const single=Math.min(5000,single_cents)
 ensure(amount<=single,'OVER_LIMIT',{kind:'single',limit_cents:single,used_cents:used})
 ensure(amount-previous+used<=daily_cents,'OVER_LIMIT',{kind:'daily',limit_cents:daily_cents,used_cents:used})
 ensure(amount-previous<=account(db,owner).available_cents,'INSUFFICIENT_POINTS')
}
export function post(db,o,kind,n){
 if(!n)return
 ensure(integer(n,1))
 const incoming=['FREEZE','TOPUP'].includes(kind),release=['RELEASE','ARBITRATE_RELEASE'].includes(kind)
 const who=release?o.helper_id:o.owner_id,delta=incoming?n:-n
 const snap=()=>json([account(db,who).available_cents,pool(db),account(db,o.owner_id).frozen_cents])
 const before=snap()
 db.run('UPDATE escrow_accounts SET available_cents=available_cents-? WHERE user_id=?',delta,who)
 db.run('UPDATE escrow_accounts SET frozen_cents=frozen_cents+? WHERE user_id=?',delta,o.owner_id)
 db.run('UPDATE escrow_pool SET pool_cents=pool_cents+?',delta)
 db.run('UPDATE orders SET frozen_cents=frozen_cents+? WHERE order_id=?',delta,o.order_id)
 const {lastInsertRowid:serial}=db.run('INSERT INTO escrow_ledger(order_id,task_id,kind,debit_user,credit_user,amount_cents,before_json,after_json,request_id,created_at,remark) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
   o.order_id,o.task_id,kind,incoming?'POOL':who,incoming?who:'POOL',n,before,snap(),db.request,db.now(),labels[o.status]||kind)
 db.emit('escrow.ledger.posted',o,{serial,kind,amount_cents:n})
 return serial
}
export function reconcile(db){
 const accounts=db.all('SELECT * FROM escrow_accounts'),orders=db.all('SELECT * FROM orders')
 const sum=k=>accounts.reduce((n,a)=>n+a[k],0)
 const available_cents=sum('available_cents'),frozen_cents=sum('frozen_cents'),pool_cents=pool(db)
 const diff_cents=available_cents+frozen_cents-accounts.length*50000
 const balance=new Map(accounts.map(a=>[a.user_id,50000])),sub=new Map(accounts.map(a=>[a.user_id,0]))
 const net=new Map(),byId=new Map(orders.map(o=>[o.order_id,o])),seen=new Set()
 let held=0,replay=true,nonnegative=accounts.every(a=>integer(a.available_cents)&&integer(a.frozen_cents))&&integer(pool_cents)
 for(const l of db.all('SELECT * FROM escrow_ledger ORDER BY serial')){
   const o=byId.get(l.order_id),incoming=['FREEZE','TOPUP'].includes(l.kind)
   const n=l.amount_cents,d=incoming?n:-n,who=['RELEASE','ARBITRATE_RELEASE'].includes(l.kind)?o?.helper_id:o?.owner_id
   const key=[l.order_id,l.kind,l.request_id].join(':')
   if(!o||!integer(n,1)||!balance.has(who)||o.task_id!==l.task_id||seen.has(key)||
      l.credit_user!==(incoming?who:'POOL')||l.debit_user!==(incoming?'POOL':who)){replay=false;break}
   seen.add(key)
   const snap=()=>[balance.get(who),held,sub.get(o.owner_id)]
   replay&&=l.before_json===json(snap())
   balance.set(who,balance.get(who)-d);held+=d
   sub.set(o.owner_id,sub.get(o.owner_id)+d)
   net.set(o.order_id,(net.get(o.order_id)||0)+d)
   replay&&=l.after_json===json(snap())
   nonnegative&&=snap().every(x=>integer(x))&&integer(net.get(o.order_id))
 }
 replay&&=held===pool_cents&&accounts.every(a=>a.available_cents===balance.get(a.user_id)&&a.frozen_cents===sub.get(a.user_id))
 const active=['FROZEN','NEGOTIATING','ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED','DISPUTED']
 const subledger=orders.every(o=>net.get(o.order_id)===o.frozen_cents&&o.frozen_cents===(active.includes(o.status)?o.authorized_cents:0)&&o.authorized_cents===o.frozen_cents+(o.refund_cents||0)+(o.release_cents||0))&&orders.reduce((s,o)=>s+o.frozen_cents,0)===frozen_cents
 const checks={total:diff_cents===0&&pool_cents===frozen_cents,subledger,replay,nonnegative}
 return {ok:Object.values(checks).every(Boolean),diff_cents,available_cents,frozen_cents,pool_cents,checks}
}
export function graph(db,o){
 const current=o?.status,path=o?db.all("SELECT json_extract(payload_json,'$.status') status FROM events WHERE order_id=? ORDER BY event_id",o.order_id).map(x=>x.status).filter(v=>Object.hasOwn(labels,v)).filter((v,i,a)=>!i||v!==a[i-1]):[]
 const links={FROZEN:['NEGOTIATING','CANCELLED_REFUNDED'],NEGOTIATING:['ACCEPTED','TIMEOUT_REFUNDED','CANCELLED_REFUNDED'],ACCEPTED:['MEETUP_CONFIRMED','DELIVERED','DISPUTED'],MEETUP_CONFIRMED:['IN_DELIVERY','DELIVERED','DISPUTED'],IN_DELIVERY:['DELIVERED','DISPUTED'],DELIVERED:['RELEASED','DISPUTED'],DISPUTED:['ARBITRATED_REFUND','ARBITRATED_RELEASE','ARBITRATED_SPLIT']}
 return {current,status:current,path,nodes:Object.entries(labels).map(([id,label])=>({id,label,current:id===current,visited:path.includes(id)})),
 edges:Object.entries(links).flatMap(([from,targets])=>targets.map(to=>({from,to,condition:({NEGOTIATING:'初筛后发出邀请',ACCEPTED:'一位主人确认接单',IN_DELIVERY:'接单方出发',DELIVERED:'接单方送达或发单人确认收货',RELEASED:'发单主人确认收到',DISPUTED:'交易方提交争议',TIMEOUT_REFUNDED:'未接单且超过时限',CANCELLED_REFUNDED:'取消或候选耗尽',MEETUP_CONFIRMED:'双方分别确认见面',ARBITRATED_REFUND:'人工裁决全退',ARBITRATED_RELEASE:'人工裁决全放',ARBITRATED_SPLIT:'按裁决分配积分'})[to]||labels[to],active:path.some((v,i)=>v===from&&path[i+1]===to)})))}
}
