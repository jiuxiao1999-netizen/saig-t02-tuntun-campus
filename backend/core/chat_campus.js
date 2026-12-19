import {labels,minute} from './common.js'
import {rules} from './credit.js'
import {limitView} from './ledger.js'
import {filterOutbound,hits,settings} from './privacy.js'
import {peers,zones} from './roster.js'
import {wallet} from './chat_orders.js'

// Owner-only navigation requests. Never relax the public probe or send the
// original protected wording, free-form diary bodies or private settings.
export function localNavigation(text){
 const s=text.trim().replace(/[。！？?!]+$/,'')
 if(/^(?:主人)?(?:我想|我可以|能不能|请|帮我|给我|让我|我)?(?:打开|看|看看|读|读读|查看|翻翻|听听)?(?:你的|我的|今天的|最近的|豚豚的?)?日记(?:吧|吗|呀|呢)?$/.test(s))return 'diaries'
 if(/^(?:豚豚)?(?:你会泄露我(?:的)?手机号吗|我开了啥权限|我开了哪些权限|我有哪些权限|我的隐私安全吗|查看授权|打开授权管理)(?:[？?，, ]*我开了啥权限)?$/.test(s))return 'privacy'
}
export function campusIntent(text,answer){
 const nav=localNavigation(text)
 if(nav)return nav
 if(/今天你帮我做了啥|今天帮我做了什么|最近的互助记录|生成分享海报/.test(text))return 'diaries'
 if(/信用分|履约率|评分|好评率|口碑|刷分|靠谱|信用规则/.test(text))return /我的?信用|我的?履约|我的?评分|自己|刷分|规则/.test(text)&&!/哪些同学|谁|哪位/.test(text)?'my_credit':'peers'
 const nearby=/谁在线|在线.*同学|哪些.*空闲|谁有空|谁顺路|顺路的人|附近.*(?:谁|同学|豚豚|在线|接单|帮忙)/.test(text)
 const outing=/散步|走走|风景|路线|天气|穿衣|好吃|美食|自习|跑步|步数/.test(text)
 if(nearby||text.includes('附近')&&!outing)return 'nearby'
 if(/授权管理|有效授权|开了.*权限/.test(text))return 'privacy'
 if(/^(?:请|帮我)?(?:记住我|以后默认|以后都这样)|新增偏好|记录偏好/.test(text))return 'memory'
 if(/换个.*性格|性格.*换|切换.*型|调整性格/.test(text))return 'personality'
 if(/(?:我|自己|本人)(?:的)?(?:还)?有多少积分|积分明细|查流水|最近流水|单笔限额|每日限额|冻结了多少|还剩多少积分/.test(text))return 'wallet'
 // A model intent alone cannot turn an outing into an account/settings request.
 if(outing&&!/权限|积分|钱包|日记|隐私|偏好|性格|授权|信用|余额/.test(text))return
 return ({query_diaries:'diaries',query_credit:'my_credit',query_reputation:'peers',query_nearby:'nearby',query_privacy:'privacy',query_wallet:'wallet',set_preference:'memory',set_personality:'personality'})[answer?.intent]
}
const pct=n=>+(100*n).toFixed(1)
export function snapshot(db){
 const me=db.one('SELECT credit_score,honour_rate FROM users WHERE user_id=?',db.me),now=db.clock(),p=settings(db)
 const allowed=p.coarse_area==='allow'
 const stats=new Map(db.all('SELECT reviewee_id,avg(stars>=4) rate FROM reviews GROUP BY reviewee_id').map(r=>[r.reviewee_id,pct(r.rate)]))
 const online=peers(db).filter(x=>x.online&&!x.blocked_by_me&&!x.privacy.blocked&&!hits(db,x.display_name).length).map(x=>{
   const slot=x.free_slots.find(s=>minute(s.from)<=now.minutes&&minute(s.to)>now.minutes)
   return {name:x.display_name,area:allowed&&x.privacy.coarse_area==='allow'?x.campus_zone:undefined,
     free:slot?slot.from+'–'+slot.to:null,food:x.willing_categories.includes('food'),
     score:x.credit_score,positive_pct:stats.get(x.user_id)??null}
 }).sort((a,b)=>b.score-a.score)
 const diaries=db.all('SELECT diary_id,title,created_at,is_seed,data_json FROM diaries WHERE owner_id=? ORDER BY is_seed,created_at DESC,rowid DESC LIMIT 3',db.me).map(d=>{
   const {status,contacted,rounds,release_cents,refund_cents}=JSON.parse(d.data_json)
   return {id:d.diary_id,title:filterOutbound(db,d.title,'model',false),at:d.created_at.slice(0,16),sample:!!d.is_seed,
     contacted,rounds,result:labels[status],release_cents,refund_cents}
 })
 const {single_cents,daily_cents,remaining_cents}=limitView(db)
 const recent=db.all('SELECT l.kind,l.amount_cents,substr(l.created_at,1,16) AS at FROM escrow_ledger l JOIN orders o USING(order_id) WHERE o.owner_id=? OR l.debit_user=? ORDER BY l.serial DESC LIMIT 3',db.me,db.me)
 const grants=db.one("SELECT count(*) n FROM auth_tokens WHERE owner_id=? AND status='active' AND expires_at>?",db.me,db.now()).n
 return {time:now.time,online,diaries,wallet:{...wallet(db),single_cents,daily_cents,remaining_cents,recent},
   permissions:{coarse_area:p.coarse_area,building:p.building,phone:p.phone,dorm:p.dorm,schedule:p.schedule,exact_location:p.exact_location,grants},
   my_credit:{score:me.credit_score,honour_pct:pct(me.honour_rate),formula:rules.formula,abnormal_weight:rules.abnormal_weight}}
}
const scopeLabel={allow:'允许',locked:'锁定',prompt:'每次询问'}
export function campusAnswer(kind,text,live){
 const {diaries,online,wallet:w,my_credit:c,permissions:p}=live
 const nav_chips=[],add=(action,label,value='')=>nav_chips.push({action,label,value})
 let reply,preview
 switch(kind){
 case 'wallet':
   reply='你还有 '+w.available_cents/100+' 可用积分，担保冻结 '+w.frozen_cents/100+' 积分。单笔上限 '+w.single_cents/100+'，今天的 '+w.daily_cents/100+' 积分额度还剩 '+w.remaining_cents/100+'。'
   add('ledger','查看积分明细')
   break
 case 'my_credit':
   reply='你的互助信用分是 '+c.score+'，履约率 '+c.honour_pct+'%。星级、履约率和样本可信度分别占 45%、35%、20%。集中互评、循环互评和短时密集评价会被降到 15% 权重。'
   add('credit','查看互助信用')
   break
 case 'peers':
 case 'nearby':{
   const area=zones.find(z=>text.includes(z))
   const list=online.filter(x=>(!area||x.area===area)&&(!/带饭/.test(text)||x.food))
   const top=kind==='peers'?list.filter(x=>x.free).slice(0,3):list
   const people=top.map(x=>x.name+(kind==='peers'?'（信用 '+x.score+(x.positive_pct==null?'':'，好评率 '+x.positive_pct+'%')+'）':x.free?'（空闲）':'（忙碌）'))
   reply=people.length?(area||'校园')+(kind==='peers'?'现在有空、信用分靠前的同学有':'目前在线的同学有')+people.join('、')+'。':'当前没有符合条件的在线同学。'
   if(kind==='peers')add('credit','查看互助信用')
   add('map','去广场看地图')
   break
 }
 case 'diaries':{
   const d=diaries[0]
   add('diaries','打开豚豚日记')
   reply='还没有互助记录，等第一单结束再来看看吧。'
   if(d){
     const summary='问了 '+d.contacted+' 位同学，'+d.result+'。'+(d.release_cents?'放款 '+d.release_cents/100+' 积分。':'')+(d.refund_cents?'退回 '+d.refund_cents/100+' 积分。':'')
     preview={title:d.title,summary,at:d.at.replace('T',' '),sample:d.sample}
     reply=(d.sample?'目前只有演示样例。':'最近这篇是')+'《'+d.title+'》，我'+summary
     add('poster','生成分享海报',d.id)
   }
   break
 }
 case 'privacy':
   reply='我不会对同学透露你的个人联系方式。粗略区域为“'+scopeLabel[p.coarse_area]+'”，电话、宿舍、课表的设置分别是'+[p.phone,p.dorm,p.schedule].map(v=>scopeLabel[v]).join('、')+'。目前有 '+p.grants+' 项有效授权。'
   add('privacy','打开授权管理')
   break
 case 'memory':
   reply='点下面的按钮核对并保存偏好，之后也可以随时修改或关闭。'
   add('remember','核对并保存偏好',text.replace(/^(?:请|帮我)?(?:记住我(?:爱喝|喜欢|爱吃)?|以后默认)/,'').slice(0,60))
   break
 case 'personality':{
   const persona=/元气|活泼/.test(text)?'lively':/干练|高效/.test(text)?'efficient':/暖心|陪伴/.test(text)?'warm':''
   reply='点一下就能换个聊天风格。'
   add(persona?'tryStyle':'personality',persona?'切换为'+({warm:'暖心陪伴型',efficient:'干练高效型',lively:'元气活泼型'})[persona]:'选择性格',persona)
   break
 }
 }
 return {reply,nav_chips,preview}
}
