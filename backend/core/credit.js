import {json,stamp,found,ME} from './common.js'
export function seedHistory(db){
 const ids=db.all('SELECT user_id FROM users WHERE user_id<>? ORDER BY rowid',ME).map(x=>x.user_id)
 for(let i=0;i<240;i++){
   let a=8+(i%22),b=8+(i%22+1+Math.floor(i/22))%22
   let time=Date.UTC(2026,9,1)+i*5*3600000
   if(i<6)[a,b]=[0,1]
   else if(i<15)[a,b]=[2+i%3,2+(i+1)%3]
   else if(i<19){[a,b]=[5,8+i];time=Date.UTC(2026,9,4,5)+(i-15)*15000}
   else if(i<31)[a,b]=[6,i-11]
   const owner=ids[a],helper=ids[b],id='S'+String(i+1).padStart(4,'0')
   const status=i<200?'RELEASED':i<220?'TIMEOUT_REFUNDED':i<230?'CANCELLED_REFUNDED':'ARBITRATED_SPLIT'
   const n=400+(i%9)*100, paid=i<200?n:i>=230?n/2:0
   db.run('INSERT INTO orders_meta(order_id,is_seed,created_at) VALUES(?,1,?)',id,stamp(time-600000))
   db.run('INSERT INTO history(order_id,owner_id,helper_id,status,amount_cents,release_cents,refund_cents,completed_at) VALUES(?,?,?,?,?,?,?,?)',id,owner,paid?helper:null,status,n,paid,n-paid,stamp(time))
   if(i<200)for(const [u,v] of [[owner,helper],[helper,owner]]){
     db.run("INSERT INTO reviews(order_id,reviewer_id,reviewee_id,stars,tags_json,is_seed,created_at) VALUES(?,?,?,?, '[]',1,?)",
       id,u,v,i<19?5:3+(i+a)%3,stamp(time+(i>=15&&i<19?2000:90000)))
   }
 }
 db.set('control',ids[6])
}
const pair=(a,b)=>[a,b].sort().join('|')
function detect(rows){
 const groups=new Map(),people=new Map(),edges=new Map(),flags=[],down=new Set()
 const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)}
 for(const r of rows){
   add(groups,pair(r.reviewer_id,r.reviewee_id),r)
   add(people,r.reviewer_id,r)
 }
 function flag(rule,users,rs,ratio){
   const times=rs.map(r=>r.created_at)
   const ids=[...new Set(rs.map(r=>r.order_id))]
   for(const id of ids)down.add(id)
   flags.push({rule,subject:users,evidence:{order_ids:ids,times,ratio,intervals_ms:times.slice(1).map((v,i)=>Date.parse(v)-Date.parse(times[i]))},penalty:{weight:.15},status:'active'})
 }
 for(const [key,rs] of groups){
   const [a,b]=key.split('|')
   const mutual=rs.filter(r=>r.reviewer_id===a&&rs.some(s=>s.order_id===r.order_id&&s.reviewer_id===b))
   if(mutual.length>=2){add(edges,a,b);add(edges,b,a)}
   for(let i=0;i+3<mutual.length;i++){
     const start=Date.parse(mutual[i].created_at),end=start+7*86400000
     const during=r=>Date.parse(r.created_at)>=start&&Date.parse(r.created_at)<=end
     const n=mutual.filter(during).length
     const ratio=Math.min(...[a,b].map(u=>n/Math.max(n,people.get(u).filter(during).length)))
     const four=mutual.slice(i,i+4).map(x=>x.order_id)
     const consecutive=[a,b].every(u=>{
       const orders=people.get(u).map(x=>x.order_id)
       return four.every((v,j)=>orders[orders.indexOf(four[0])+j]===v)
     })
     if((n>=5&&ratio>=.6)||consecutive){flag('mutual_ring',[a,b],rs.filter(r=>consecutive?four.includes(r.order_id)||during(r):during(r)),ratio);break}
   }
 }
 function walk(path){
   const start=path[0]
   for(const v of edges.get(path.at(-1))||[]){
     if(v===start&&path.length>=3&&path[1]<path.at(-1)){
       const inside=rows.filter(r=>path.includes(r.reviewer_id)&&path.includes(r.reviewee_id))
       const share=inside.length/rows.filter(r=>path.includes(r.reviewer_id)).length
       if(share>=.5)flag('triangle_cycle',path,inside,share)
     }else if(path.length<6&&v>start&&!path.includes(v))walk([...path,v])
   }
 }
 for(const a of edges.keys())walk([a])
 for(const [u,rs] of people){
   for(let i=0;i+2<rs.length;i++){
     const batch=rs.slice(i).filter(r=>Date.parse(r.created_at)-Date.parse(rs[i].created_at)<=600000)
     if(batch.length>=3){flag('burst_reviews',[u],batch);i+=batch.length-1}
   }
 }
 return {flags,down}
}
const explanations={
 mutual_ring:'同一对同学连续四单互评，或七天内互评至少五单并占双方评价的六成以上。',
 triangle_cycle:'至少三人形成重复互评闭环，每条边至少两单，圈内评价占比不低于一半。',
 burst_reviews:'同一位同学在十分钟内连续评价至少三单。'
}
export const rules={
 params:{star_prior:5,prior_samples:3,max_stars:5,completed_prior:1,total_prior:2,confidence_prior:5,score_decimals:1},
 completed_statuses:['RELEASED'],failed_statuses:['TIMEOUT_REFUNDED','CANCELLED_REFUNDED'],
 exclusions:'争议、仲裁及进行中订单不计履约分母。异常评价按订单降权一次。最终分取一位小数。',
 detectors:explanations,
 formula:'100 × (0.45 × 平滑星级 / 5 + 0.35 × 履约率 + 0.20 × 样本置信度)',
 honour_rate:'(完成 + 1) / (完成 + 取消或超时 + 2)',star_avg_smooth:'(加权星级和 + 5 × 3) / (有效样本量 + 3)',
 review_confidence:'有效样本量 / (有效样本量 + 5)',weights:{stars:.45,honour:.35,confidence:.20},abnormal_weight:.15,
 example:'无样本时履约率为 0.5，星级先验为 5，置信度为 0，得 62.5 分。仅用于校内互助匹配。'
}
function facts(db){
 const rows=db.all('SELECT id,order_id,reviewer_id,reviewee_id,stars,created_at,is_seed FROM reviews ORDER BY created_at,id')
 const orders=db.all("SELECT owner_id,helper_id,status FROM history UNION ALL SELECT owner_id,helper_id,status FROM orders")
 return {rows,orders,...detect(rows)}
}
export function credit(db,user_id,f=facts(db)){
 found(db.one('SELECT user_id FROM users WHERE user_id=?',user_id))
 const contributions=f.rows.filter(r=>r.reviewee_id===user_id).map(({order_id,stars,is_seed})=>{
   const weight=f.down.has(order_id)?.15:1
   return {order_id,stars,weight,is_seed,contribution:weight*stars}
 })
 const own=f.orders.filter(r=>[r.owner_id,r.helper_id].includes(user_id))
 const completed=own.filter(r=>r.status==='RELEASED').length
 const failed=own.filter(r=>['TIMEOUT_REFUNDED','CANCELLED_REFUNDED'].includes(r.status)).length
 const n=contributions.reduce((v,x)=>v+x.weight,0),sum=contributions.reduce((v,x)=>v+x.contribution,0)
 const honour_rate=(completed+1)/(completed+failed+2), star_avg_smooth=(sum+15)/(n+3),review_confidence=n/(n+5)
 const breakdown={stars:45*star_avg_smooth/5,honour:35*honour_rate,confidence:20*review_confidence}
 const score=Math.round(10*(breakdown.stars+breakdown.honour+breakdown.confidence))/10
 const terms={n,raw_count:contributions.length,star_sum:sum,effective_weight:n,honour_completed:completed,honour_failed:failed,honour_rate,score,breakdown,star_avg_smooth,review_confidence}
 return {user_id,terms,credit_score:score,...terms,contributions}
}
export function recalculate(db,oid=null){
 const f=facts(db)
 db.run('DELETE FROM fraud_flags')
 for(const flag of f.flags)db.run('INSERT INTO fraud_flags(rule,subject_json,evidence_json,penalty_json,created_at) VALUES(?,?,?,?,?)',flag.rule,json(flag.subject),json(flag.evidence),json(flag.penalty),db.now())
 let changed=0
 for(const u of db.all('SELECT user_id,credit_score,honour_rate FROM users')){
   const c=credit(db,u.user_id,f)
   if(c.score===u.credit_score&&c.honour_rate===u.honour_rate)continue
   db.run('UPDATE users SET credit_score=?,honour_rate=? WHERE user_id=?',c.score,c.honour_rate,u.user_id)
   db.run('INSERT INTO credit_events(user_id,order_id,kind,delta,detail_json,created_at) VALUES(?,?,?,?,?,?)',u.user_id,oid,'recompute',c.score-u.credit_score,json(c.terms),db.now())
   changed++
 }
 if(oid){db.emit('credit.updated',{order_id:oid},{changed});if(f.down.has(oid))db.emit('fraud.flagged',{order_id:oid},{weight:.15},'admin')}
 return {changed,flags:f.flags.length}
}
export function fraud(db,control){
 const flags=db.all('SELECT * FROM fraud_flags').map(r=>({...r,reason:explanations[r.rule],subject:JSON.parse(r.subject_json),evidence:JSON.parse(r.evidence_json),penalty:JSON.parse(r.penalty_json)}))
 const user_id=db.get('control')
 const group={user_id,reason:'比较同等数量的不同对象、分散时段的互评。',flagged:flags.some(r=>r.subject.includes(user_id)),orders:db.all('SELECT order_id,created_at FROM reviews WHERE reviewer_id=?',user_id)}
 return {flags,...(control?{control:group,control_group:[group]}:{})}
}
