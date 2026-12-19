import {peers,anchors,categories} from './roster.js'
import {minute,hash} from './common.js'
import {zoneOf} from './task_parser.js'
export const scoring={
 priority:'先排满足硬条件的在线真人同学，再排虚拟同学。各池分别按四维总分降序。',
 distance:'距离最高 35 分。按取件区、同学所在区、交接区之间的估算总路程，每 1200 米扣完 35 分。',
 time:'空闲时间最高 25 分。重叠 40 分钟得满分，不足按比例计分，低于 10 分钟再减半。',
 willingness:'意愿最高 20 分。类别匹配 12 分，其他适合的类别 6 分。价格项最高 8 分，可议价按八折，差额占预算比例越高得分越低。顺路加 4 分，合计封顶 20 分。',
 credit:'履约信用最高 20 分。异常降权后的信用分除以 5。',
 tie_break:'总分相同依次比较距离分、时间分、信用分，仍相同按本次任务与候选编号的组合摘要升序。'
}
const clamp=(x,m=1)=>Math.max(0,Math.min(m,x))
export function rank(db,t){
 const now=db.clock().minutes
 const invited=new Set(db.all('SELECT agent_id FROM match_candidates WHERE task_id=?',t.task_id).map(x=>x.agent_id))
 const excluded=[],matches=[]
 for(const p of peers(db.as(t.owner_id))){
   const dist=place=>{
     const a=anchors[zoneOf(place)]||{xPercent:50,yPercent:50}
     return Math.hypot((a.xPercent-p.x)*7.2,(a.yPercent-p.y)*4)
   }
   const dist_m=Math.round(dist(t.from_place)+dist(t.to_place))
   const overlap=Math.max(0,...p.availability.map(a=>Math.min(minute(a.to),t.deadline_minutes)-Math.max(minute(a.from),now)))
   const affinity=p.willing_categories.includes(t.category)?1:p.willing_categories.includes('other')&&!categories.includes(t.category)?.5:0
   const extra=Math.max(0,p.min_points_cents-t.budget_cents)
   const reason=invited.has(p.agent_id)?'already_invited':!p.online?'offline':p.blocked_by_me||p.privacy.blocked?'blocked':
     !affinity?'category':p.max_distance_m<dist_m?'too_far':!overlap?'time_conflict':extra&&(!p.negotiable||extra*2>t.budget_cents)?'price':null
   if(reason){excluded.push({agent_id:p.agent_id,excluded_reason:reason,asked_owner:false});continue}
   const route=p.route.includes(t.coarse_area)
   const D=35*clamp(1-dist_m/1200),T=25*clamp(overlap/40)*(overlap<10?.5:1)
   const W=clamp(12*affinity+8*(p.negotiable?.8:1)*(1-extra/Math.max(1,t.budget_cents))+(route?4:0),20)
   const C=p.credit_score/5
   matches.push({p,D,T,W,C,total:D+T+W+C,dist_m,overlap,route,reason:(route?'距离合适、路线顺路':'距离合适')+'，约 '+dist_m+' 米，有 '+overlap+' 分钟空闲，'+(affinity===1?'意愿匹配':'可接受其他类别')+(extra?'、需要议价':'')+'，履约信用参与排序'})
 }
 const priority=matches.some(m=>!m.p.is_virtual)
 for(const m of matches){
   const tier=priority?'在线真人同学优先 · '+(m.p.is_virtual?'虚拟池':'真人池')+' · ':''
   m.reason=tier+'综合 '+m.total.toFixed(2)+' · '+m.reason
 }
 matches.sort((a,b)=>Number(a.p.is_virtual)-Number(b.p.is_virtual)||b.total-a.total||b.D-a.D||b.T-a.T||b.C-a.C||hash([t.task_id,a.p.agent_id]).localeCompare(hash([t.task_id,b.p.agent_id])))
 return {matches,excluded}
}
export function branches(db,t,admin=false,only){
 const rows=db.all('SELECT m.*,a.name,a.avatar_key,u.display_name,u.is_virtual FROM match_candidates m JOIN agents a ON a.agent_id=m.agent_id JOIN users u ON u.user_id=m.user_id WHERE m.task_id=? ORDER BY m.id',t.task_id)
 return rows.filter(r=>!only||r.user_id===only).map(r=>{
   const {score_total,score_distance,score_time,score_credit,score_willing,breakdown_json,...common}=r
   if(!admin)common.reason=common.reason.replace(/综合 [\d.]+ · /,'')
   return {...(admin?{...r,score:score_total,breakdown:JSON.parse(breakdown_json)}:common),peer_id:r.user_id,owner_id:r.user_id,label:r.name,avatar:'/assets/'+r.avatar_key,simulated:!!r.is_virtual&&!r.agent_id.startsWith('tt_ext_')}
 })
}
export function rounds(db,t,admin=false){
 const list=branches(db,t,admin)
 return db.all('SELECT * FROM match_rounds WHERE task_id=? ORDER BY round_no',t.task_id).map(({excluded_json,...r})=>{
   const candidates=list.filter(c=>c.round_no===r.round_no)
   return {...r,candidates,contacted:candidates,...(admin?{excluded:JSON.parse(excluded_json)}:{})}
 })
}
