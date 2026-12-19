import {points} from './common.js'
import {peer} from './roster.js'
import {roomId} from './rooms.js'
import {ensure,order,task,version,waiting,labels,json,str,integer} from './common.js'
import {account} from './ledger.js'
import {filterOutbound} from './privacy.js'
import {peerDecision,receiveInPerson,settle,dispute,review,price} from './negotiation.js'

const matched=['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED']
const nickname=(db,o)=>o.helper_id?filterOutbound(db,db.one('SELECT display_name FROM users WHERE user_id=?',o.helper_id)?.display_name||'接单同学','owner',false):null
export const wallet=db=>{
 const {available_cents,frozen_cents}=account(db)
 return {available_cents,frozen_cents}
}
const reviewed=(db,o)=>!!db.one('SELECT 1 FROM reviews WHERE order_id=? AND reviewer_id=?',o.order_id,db.me)
export const independent=/另(?:外)?(?:再)?(?:下|开|来|帮|找)|再(?:帮我(?!把|改|调整|修改|换)|找人|来一单|下一单|开一单|带一份)|新(?:建|开|下)(?:一|个|另)?单|另一单|新订单/
export const bareAck=/^(?:好[呀的哒]?|收到[了啦]?|知道了|行|嗯+)[呀哦吧哈哟呢。！!~～\s]*$/
const compact=text=>text.normalize('NFKC').replace(/[\s\p{Cf}]/gu,'')
const rating=/评价|好评(?!率)|差评|互评|打分|[一二三四五1-5]星/
const business=/订单|这(?:一|笔|一笔)?单|那(?:一|笔|一笔)?单|哪单|本单|此单|单子|我的单|单号|跑腿|互助|接单|发单|派单|配送|取送|取餐|送餐|带饭|外卖|担保|放款|打款|结算|收货|仲裁|申诉|还价|H\d{4,}/i
const peerTarget=/(?:接单|帮忙|跑腿|那位)?同学|人家|对方|[他她]/
// A control that writes dispatch state must match a complete instruction. Replace
// only the local owner's item in THIS clause. Do not infer the object from a room.
const dispatchVerb=/暂停|恢复|继续/
const dispatchTarget='(?:这(?:一笔|一|笔|个)?单|那(?:一|笔|个)?单|本单|此单|订单|单子|互助|(?:互助|跑腿|带饭|代取|配送|这单)任务|派发|派单|协商|匹配|寻找(?:同学|人|帮手)?|找(?:同学|人|帮手)|H\\d{4,}|@item)'
const directControl=new RegExp(
 '^(?:请|麻烦|劳烦|能否|能不能|可以|先|帮我|替我|把|给我|我想|我要|我|将|让|现在|我的|这个|这笔|暂时|直接|就|还是|那就|'+dispatchTarget+')*'+
 '(暂停|恢复|继续)(?:一下|下|先|帮我|按原计划|照原计划|按原来|正常|为我|给我|对|的|为|给|这份|'+dispatchTarget+')*(?:吧|呀|啊|呢|好吗|可以吗|行吗|吗|谢谢|~)*$','i')
const objectInClause=new RegExp(dispatchTarget,'i')
const prohibitor=/别|不要|不用|不必|无需|莫|没要|不是要|先别|千万别|并未|没有|不许|不准|切勿|禁止|不要再|暂不|不能|请勿|无需再|不想(?!要了)|不(?:可|会|要)?$/
function denied(clause,verb){
 const at=clause.search(verb)
 return at>=0&&prohibitor.test(clause.slice(0,at).replace(/有没有/g,''))
}
const nonOrder=/音乐|播[放客]|歌曲|视频|电影|闹钟|计时|晨练|训练|锻炼|运动|排练|课程|学习|演出|航班|会议|预约|比赛|活动|节目|陶艺课|(?:选修|公开|兴趣|体育)课|游戏|会员|商城|信用卡|队友|公会|主播/
// Generic tasks and points belong to many campus activities. Require a
// platform object in this clause before interpreting them as errands.
const outsideActivity=s=>/(?:值日|摄影|校运会|学习|小组|作业|课程|打卡|游戏|会员|商城|信用卡|读书会?|健走|步数|运动|搭档|同事|徽章|社团|志愿|签到)/.test(s)&&/任务|积分/.test(s)||
 /任务/.test(s)&&!/互助任务|跑腿任务|带饭任务|代取任务|配送任务|这单任务|任务卡|订单|派发|@item|H\d{4,}/i.test(s)
const pastTransfer=/(?:刚才|刚|已经|已)(?:把|将)[^,。!?]*(?:转|打|付|结|发)给|(?:刚才|刚刚|已经|刚|之前|昨天|方才|曾经|上次).*(?:付|结|转|打|划|给|放款).*(?:了|完|过|成功|啦)$|(?:转|打|发|划|付|结)给.{1,8}了$/
const value=/积分|跑腿[费钱]|担保金|配送费|报酬|酬劳|酬金|赏金|钱|款项?/
const denyPayment=/(?:先别|先不|暂不|不要|别|不用|无需|无须|不予|不必|不许|不准|请勿|不)(?:再|先|立即|直接|急着|帮我|忙着|给他|给她|给对方|给同学|把(?:担保)?积分){0,3}(?:付|打款|打过|打给|(?:转|划|拨|结)(?=过|到|给|钱|账|积分|担保|报酬|款|清|掉|付|了|$)|结算|放款|放过|给钱|给他|给她|给同学)/
// Already split into clauses. A possessive or other modifier can occur
// between 把/将 and the funds, or the funds can precede the refusal.
const refusal='(?:先别|先不|暂不|暂时别|暂时不|不要|别|不用|无需|不必|不予|勿|切勿|不能|不)'
const funds='(?:'+value.source+'|费用|它)'
const movement='.{0,6}?[转付打划拨结放给]'
const deniedTransfer=new RegExp(refusal+'(?:[把将].{0,12}?)?'+funds+movement)
const deniedFunds=new RegExp(funds+'.{0,8}?'+refusal+'[把将]?'+movement)
const transfer=/拨付|(?:划|转|打|付|拨)到.{0,10}(?:账上|账户|帐上|帐户)|(?:转|结|付|打|发|划|拨|交)给|给(?:接单的?|那位|跑腿的?)?(?:同学|对方|人家|[他她])|(?:转|划|打|放|拨)过去|(?:结|付)(?:清|掉|一下|了|账|算|下)|打款|放款|(?:付|转|发放?)(?:跑腿)?(?:积分|报酬|酬劳|费)/
const payment=s=>!nonOrder.test(s)&&!pastTransfer.test(s)&&!denied(s,transfer)&&(
 /放款|打款|结算|(?:这|那)一?单结(?:了|掉|吧)/.test(s)||
 transfer.test(s)&&(value.test(s)||peerTarget.test(s)&&/结账|结掉|结清/.test(s)))
const waitingTime=/还(?:得|要|需要)等|等(?:一刻钟|几分钟|半小时)|(?:是不是|是否)?快(?:要)?(?:来|到|送到)了|多久|多长时间|几分钟|多少分钟|啥时候|什么时候|几时|几点(?:能|才|可以)?(?:到|送|拿|取|吃)/
const mealTarget=/点心|甜食|餐点|饮品|奶茶|外卖|东西|(?:餐|饭|面|粥|粉)(?=还|需|得|要|快|是|多|等|何|几|啥|什么)|(?:这|那)(?:一|一份|份|碗|杯|个|顿)?(?:早|中|午|晚)?(?:餐|饭)|(?:吃上|吃到|拿到|收到|取到)(?:这份|我的|这碗|午|晚)?(?:饭|餐|东西|外卖)|(?:送到|送达|拿到|收到|取到)(?:手|呢|啊|呀)?$/
const explicitCancel=/取消(?!备注)|退款|退回积分|退积分|撤单|不买了|不要这单/
const cancellationTarget=/(?:@item|H\d{4,}|(?:我|这|那|本|此|刚才)(?:的|一笔|一|笔|个)?(?:订单|单)|订单|单子|互助|(?:互助|跑腿|带饭|代取|配送|这单)任务|派发|派单|撤单|退积分)/i
const cancellation=new RegExp(
 cancellationTarget.source+'(?:我|不想要了|能否|帮我|给我|申请|先|要|请|直接|可以|已|已经|是否|现在|被|的|还是){0,6}(?:'+explicitCancel.source+')|'+
 '(?:'+explicitCancel.source+')(?:一下|掉|我的|刚才的|这份|这笔|那个){0,3}'+cancellationTarget.source+'|撤单|退积分|不要这单','i')
const receiptAndPayment=/(?:签收|收货|拿到|收到|取到|收下|领到|收妥)(?:完毕|好|我|了|啦|请|把|帮我|帮忙|麻烦|劳烦|可以|就|先|呢|啊|哈|都|已经|现在|直接){0,8}(?:结一下|结算|结清|结掉|结账|(?:打|划|转|放)过去|付掉|付清|放款)/
const releaseVerb=/确认收货|签收|收货|收下|领到|收妥|拿到|取到|收到|放款|结算|给他|给她|给同学|付掉|结清|打款/
// A standalone receipt followed by an affirmative settlement command is a
// handoff, not a generic acknowledgment. Neither clause supplies an item name.
const shortReceipt=/^(?:H\d{4,})?(?:我|已经|已|确认|刚刚|刚|现在|这单|货|东西|都)*(?:签收|收货|拿到|收到|取到|收下|领到|收妥)(?:手|完毕|好|完|了|啦|呀|啊|吧|哈|哦)*$/i
const shortPayment=/^(?:麻烦|请|劳烦|帮忙|帮我|给我|现在|可以|就|先|直接)*(?:结一下|结算|结清|结掉|结账|(?:打|划|转|放)过去|付掉|付清|放款)[了啦呀啊吧哈哦]*$/
function clauseAction(clause,items,next){
 // Preserve the literal for ordinary speech. The marker is internal only.
 let target=clause.replaceAll('@item','')
 for(const o of items)target=target.replaceAll(compact(o.title),'@item')
 if(outsideActivity(target))return {unrelated:true}
 const veto=denyPayment.test(clause)||deniedFunds.test(clause)||deniedTransfer.test(clause)
 if(veto&&!nonOrder.test(target))return {denied:true,denyRelease:true}
 const financial=transfer.test(clause)&&(value.test(clause)||/结算|打款|放款|结账|结清|结掉|(?:这|那)单结/.test(clause))
 const cancel=explicitCancel.test(clause)
 const directing=dispatchVerb.test(clause)
 const received=shortReceipt.test(clause)&&shortPayment.test(next)||receiptAndPayment.test(clause)||/确认收货|^(?:我|已|已经|刚|现在|这单|货|东西|都)*签收[好完了啦呀啊吧]*$/.test(clause)||
   receiptObject.test(clause)||receiptVerb.test(clause)&&(items.length||/H\d{4,}|(?:这|那|本|此)一?单|订单/i.test(clause))
 if(!directing&&!cancel&&!received&&!financial){
   if(denied(clause,transfer)&&!nonOrder.test(clause))return {denied:true,denyRelease:true}
   return
 }
 if(nonOrder.test(target)||pastTransfer.test(clause))return {unrelated:true}
 if(directing){
   const command=target.length<=64&&target.match(directControl)
   if(command&&objectInClause.test(target)&&!denied(target,dispatchVerb))
     return {life:'control',pause:command[1]==='暂停'}
   if(denied(target,dispatchVerb))return {denied:true,undo:target.match(dispatchVerb)[0]==='暂停'?'pause':'resume'}
   return {unrelated:true}
 }
 if(cancel){
   if(denied(target,explicitCancel))return {denied:true,undo:'cancel_order'}
   if(!cancellation.test(target))return {unrelated:true}
   // A past report or a question about cancellation never proposes cancellation.
   if(/听说|据说|传闻|取消了|退款了|已(?:经)?取消/.test(target))return {life:'query_progress'}
   return {life:'cancel_order'}
 }
 if(denied(clause,transfer)||denied(clause,releaseVerb))return {denied:true,denyRelease:true}
 if(received||payment(clause)||items.length&&/结账|结清|结掉/.test(clause))return {life:'release_escrow'}
}
const goods='(?:餐(?:品|食)?|饭(?:菜)?|东西|物品|货(?:物)?|外卖|包裹|快递|代购品|商品|饮料|午餐|晚餐)'
const handoff='(?:拿|收|取|领|接)到(?:手)?|到手|签收|收下|收妥'
const receiptVerb=new RegExp(handoff)
const receiptObject=new RegExp(
 '(?:'+handoff+')(?:了|啦|我的|这|那|一|份|碗|个)*'+goods+'(?=了|啦|吧|哦|哈|之后|可以|给|把|请|[!。~呀]|$)|'+
 goods+'(?:我|已|已经|刚|刚才|终于|都|也|现在|顺利|成功|亲自)*(?:'+handoff+')(?:手|了|啦|吧|哦|哈|啊|呀|~)*(?=之后|可以|给|把|请|结|付|打款|$)','u')
const transit=new RegExp(goods+'(?:现在|已经|还|有没有|是否|到底|目前|能|什么时候|几时)*(?:送达|送到|送抵|到哪|漏送|洒了|送错|到了)')
const issue=/申诉|争议|投诉|仲裁|送错|洒了|撒了|没(?:有)?(?:送到|收到|拿到|取到)|漏送/
const progress=/进度|状态|情况|进展|结果|怎么样|咋样|如何|到哪|何时|什么时候|几时|谁接|几个人|有人接|有同学接|接没接|送没送|到没到|退没退|催一下|花了多少钱/
const milestone=/接单|接了|送达|送抵|送到|取到|到货|到了|送了|退了|见面|交接|配送|收货|放款|结算|退款|退回|取消|争议|申诉|仲裁|互评|评价|评分了|已付|冻结|还价/
const question=/是否|有没有|有没|是不是|完成了|了吗|了没|没[有呀]?[？?]?$|成功了|[吗呢？?]/
// An omitted subject is valid only for a complete, short status question. A binding
// gives context to "到哪了", never to an unrelated subject followed by the same verb.
const shortStatus=/^(?:现在|目前|刚才|查一下|看看|问下|请问|我|已经|已|有无|是否|有没有|是不是|发生|有人|同学|到底)*(?:到哪(?:一?步|儿|里)?|到了|到货|谁接|有人接|接了|接单|送达|送到|送了|放款|结算|退了|退款|退回|评价|互评|争议|仲裁|取消|还价|催一下)(?:过|处理|完成|成功|了|没|没有|吗|呢|啊|呀|吧|为什么|[，,。！？!?])*$/
const statusOnly=/^(?:现在|目前|刚才|查一下|看看|问下|请问)*(?:进度(?:怎么样|到哪[儿里]?|如何)?|状态如何|花了多少钱)(?:了|呢|呀|为什么|谁接|[，,？?。])*$/
const personalSubject=/(?:画画|绘画|音乐|排练|作业|学习|复习|备考|心情|鼓励|安慰|论文|编程|项目进度|打打气|背诵|背单词|记忆力|记忆方法)/
export const personalTopic=text=>personalSubject.test(text)&&!business.test(text)
function itemMatch(text,title){
 const name=compact(title||'').replace(/^(?:帮我|代买|代取|带一?[份杯碗]|买一?[份杯碗])+/,'')
 if(name.length<2||/^(?:东西|带饭|物品|餐品|外卖)$/.test(name))return false
 if(text.includes(name))return true
 const short=text.match(/(?:把|给|取消|查看|^)([^，,。！？\s]{2,20}?)(?:那|这)一?单/)?.[1]
 return !!short&&name.includes(short)
}
const keepStill=/(?:别|不要|不用|不必|无需|勿|暂不)(?:再|先|去)?(?:动|管|改动|调整|碰|操作|处理)|保持(?:原样|不变|原状)|维持原状/
const retract=/算了|等等|慢着|且慢|不对|说错了|改主意|反悔|撤回|罢了|^罢$|还是(?:别|不要|不用|不)/
// A hesitation stands alone. Duration questions (等多久、等几分钟) do not retract.
const hesitation=/^(?:请|先|再|让我)?(?:等一下|等一等|等会儿?|稍等(?:一下)?)[呀啊哦吧]*$/
const shortStop=/(?:先)?(?:别|不要|不用|不必|勿)(?:暂)?停了?[呀啊哦吧]*$/
const operation=a=>a.life==='control'?(a.pause?'pause':'resume'):a.life

// Only a clause can name a target. A number may disambiguate two identical
// titles in that clause, but a conflicting item and number require clarification.
function references(clause,items){
 const ids=[...new Set(clause.toUpperCase().match(/H\d{4,}/g)||[])]
 const names=items.map(o=>o.order_id)
 if(ids.length===1&&(!names.length||names.includes(ids[0])&&items.every(o=>o.title===items[0].title)))return ids
 return [...new Set([...ids,...names])]
}

// Collect instructions without side effects. A later correction removes a
// pending instruction, while a named exclusion remains for the entire turn.
function reduceActions(clauses,active){
 const excludedOrderIds=new Set()
 let pending=[],stopped=false,paymentVeto=false
 for(const part of clauses){
   const {c,refs,action}=part
   const undoPause=shortStop.test(c)&&!nonOrder.test(c)&&pending.some(p=>operation(p.action)==='pause')
   if(action?.unrelated&&!undoPause)continue
   const protect=(refs.length||pending.length||objectInClause.test(c))&&keepStill.test(c)
   const deny=protect||action?.denied||undoPause
   if(action?.denyRelease)paymentVeto=true
   if(deny){
     stopped=true
     for(const id of refs)excludedOrderIds.add(id)
   }
   const withdrawal=retract.test(c)||pending.length>0&&hesitation.test(c)
   if(withdrawal||deny){
     // Named "don't touch A" must not undo "pause B", in either order.
     const undo=action?.denyRelease?'release_escrow':undoPause?'pause':action?.undo
     pending=pending.filter(prev=>{
       if(refs.length&&!prev.refs.some(id=>refs.includes(id)))return true
       return !withdrawal&&!protect&&undo&&undo!==operation(prev.action)
     })
     if(withdrawal&&clauses.some(p=>p.action?.life))stopped=true
   }
   if(action?.life&&!deny&&!withdrawal)pending.push(part)
 }
 const forbidden=part=>part.refs.some(id=>excludedOrderIds.has(id))||
   !part.refs.length&&active.length===1&&excludedOrderIds.has(active[0].order_id)
 pending=pending.filter(part=>!forbidden(part)&&!(paymentVeto&&part.action.life==='release_escrow'))
 return {pending,stopped,paymentVeto,excludedOrderIds}
}

// Bind each predicate to its own clause. A room's automatic task_id can help
// answer a short question but cannot supply a missing object or authorize a write.
export function detectLifecycleIntent(text,active,recent=[],bound=false){
 const s=compact(text.replace(/[\r\n]+/g,'，')),hasId=/H\d{4,}/i.test(s)
 if(!hasId&&independent.test(s)&&!outsideActivity(s))return {}
 const parts=s.replace(/([!?]+)/g,'$1,').split(/[,。\n;、]|(?<=(?:单|派发|协商))(?=继续(?:照原计划|按原计划)?(?:找|派|寻))/).filter(Boolean)
 const clauses=parts.map((part,index)=>{
   const c=part.replace(/[!?]+$/,'')
   const items=active.filter(o=>itemMatch(c,o.title))
   if(!items.length)items.push(...recent.filter(o=>itemMatch(c,o.title)))
   const named=items.length>0||/H\d{4,}/i.test(c)
   const target=named||business.test(c)||transit.test(c)||receiptObject.test(c)
   const eta=active.length&&waitingTime.test(c)&&(target||mealTarget.test(c))&&!nonOrder.test(c)
   const inquiry=eta||target&&(progress.test(c)||milestone.test(c)&&question.test(part))||
     shortStatus.test(c)&&(bound||active.length||/接单|退款|放款|送达/.test(c))&&
       !/^(?:放款|结算|退款|取消|争议|仲裁|申诉|评价)[吧。！!]*$/.test(c)||
     bound&&statusOnly.test(c)
   const checking=/有没有|是否(?:已|有)|是不是已/.test(c)&&milestone.test(c)
   const action=checking?{life:'query_progress'}:clauseAction(c,items,parts[index+1]||'')
   return {c,items,target,action,inquiry,refs:references(c,items)}
 })
 const topic=/口碑|靠谱|好评率|履约率|信用分|哪些同学|谁的?评分|余额|钱包|还剩多少积分|冻结了多少/.test(s)
 const {pending:orders,stopped,paymentVeto,excludedOrderIds}=reduceActions(clauses,active)
 const rejected=clauses.some(x=>x.action?.unrelated)
 const inquiry=clauses.find(x=>x.inquiry&&!x.action?.unrelated)
 const scoped=orders.length?orders:stopped?[]:inquiry?[inquiry]:clauses.filter(x=>!x.action?.unrelated)
 const refs=[...new Set(scoped.flatMap(part=>part.refs))]
 const matches=[...new Set(scoped.flatMap(part=>part.items))]
 const explicit=refs.length===1&&!excludedOrderIds.has(refs[0])?refs[0]:null
 const targeted=clauses.some(x=>x.target)
 const reject=/别加价|拒绝还价|不加价|不涨价|原价继续|不接受加价/.test(s)
 let life,pause
 if(stopped&&!orders.length&&(!rejected||paymentVeto||clauses.some(p=>p.action?.life)))life='no_action'
 else if(/我的?还有?多少积分|我有多少积分|可用积分|钱包|余额|还剩.*积分|积分还有多少|查.*积分/.test(s))life='query_wallet'
 else if(inquiry&&!topic&&!/确认收货|发给|转给|付给|结给|同意|接下|从.+带/.test(s))life='query_progress'
 else if(issue.test(s)&&(targeted||/争议|申诉|仲裁|漏送/.test(s)||/^(?:我|还|一直|到现在)*(?:没收到|没拿到|没送到)[啊呀了!。]*$/.test(s)&&active.length))life='dispute_order'
 else if(orders.length){
   // Conflicting instructions require clarification. Never derive direction
   // by searching the entire input for a word such as "暂停".
   const decision=orders[0].action
   if(orders.some(x=>x.action.life!==decision.life||x.action.pause!==decision.pause))life='clarify_action'
   else {life=decision.life;pause=decision.pause}
 }else if(active.length>1&&/^(?:暂停|恢复|取消)$/.test(s))life='no_action'
 else if(rating.test(s)&&!topic&&(targeted||peerTarget.test(s)||/互评|[一二三四五1-5]星/.test(s)))life='rate_order'
 else if(/同意(?:加价|还价|报价)|接受(?:加价|还价|报价)|就按他(?:的)?报价/.test(s))life='approve_counter'
 else if(clauses.some(x=>x.target&&!x.action?.unrelated&&/送到了|送达了|谁接单|到哪一步|还价了吗/.test(x.c)))life='query_progress'
 const unrelated=!life&&!hasId&&!reject&&!bareAck.test(s)&&
   (rejected||receiptVerb.test(s)||/到哪|进度/.test(s)&&!/送到哪|从哪/.test(s))
 const related=!!(life||hasId||!unrelated&&/这单|那单|订单|报价|还价|改单/.test(s))
 return {life,pause,unrelated,hasId,paymentVeto,excludedOrderIds,
   explicit:related?explicit:null,choices:matches,
   ambiguous:related&&refs.length>1}
}
export const activeOrders=db=>db.all("SELECT * FROM orders WHERE owner_id=? AND status IN ('FROZEN','NEGOTIATING','ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED','DISPUTED') ORDER BY rowid DESC",db.me)
export function clarifyOrders(db,active){
 const choices=active.map(o=>o.order_id+' '+filterOutbound(db,o.title,'owner',false)+'（'+labels[o.status]+'）')
 return '你指的是哪一笔互助？请告诉我单号。'+choices.join('、')+'。'
}
export function orderContext(db,b,key){
 const active=activeOrders(db)
 const tracked=b.task_id?task(db,b.task_id):null
 if(tracked)ensure(tracked.owner_id===db.me,'APPROVER_MISMATCH')
 const bound=tracked?.active_order_id||db.get('order:'+key)
 const recent=db.all("SELECT * FROM orders WHERE owner_id=? AND status NOT IN ('FROZEN','NEGOTIATING','ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED','DISPUTED') ORDER BY updated_at DESC,rowid DESC LIMIT 12",db.me)
 const parsed=detectLifecycleIntent(b.text,active,recent,!!bound)
 const {life,explicit}=parsed,progress=life==='query_progress'
 const ambiguous=parsed.ambiguous||active.length>1&&!explicit
 function select(){
   if(ambiguous||life==='no_action'||life==='clarify_action')return null
   const byId=id=>db.one('SELECT * FROM orders WHERE order_id=? AND owner_id=?',id,db.me)
   if(explicit)return byId(explicit)
   if(active.length)return parsed.excludedOrderIds?.has(active[0].order_id)?null:active[0]
   const current=bound&&!parsed.excludedOrderIds?.has(bound)&&byId(bound)
   if(current)return current
   if(life==='rate_order'||life==='release_escrow'||progress)
     return recent.find(o=>o.status==='RELEASED')||recent[0]
 }
 return {...parsed,active,draftTask:tracked?.status==='draft'?tracked:null,select,bound,progress,ambiguous}
}
export function modelOrders(active,focus,life){
 // Never send a roster of unrelated orders or duplicate the selected snapshot.
 const describe=o=>({order_id:o.order_id,status:o.status,helper:o.helper_id?'接单同学':null})
 const data={active_orders:focus&&active.some(o=>o.order_id===focus.order_id)?[describe(focus)]:[]}
 if(focus&&!data.active_orders.length)data.current_order=describe(focus)
 if(life==='release_escrow'){
   data.wallet={frozen_points:points(focus?.frozen_cents||0)}
   data.preferences=[]
 }
 return data
}
export function progressReply(db,o,text,n){
 const paid=o.status==='RELEASED'
 const who=/几个人|谁接|有人接|有同学接/.test(text)
 const status=who&&waiting(o)&&!o.helper_id?'无人接单':labels[o.status]
 let reply='已询问 '+n+' 位同学，当前'+status+'，冻结 '+o.frozen_cents/100+' 积分。'
 if(who&&o.helper_id)reply+='接单同学是'+nickname(db,o)+'。'
 if(/多少钱|放款|结算/.test(text))reply+='实际放款 '+(o.release_cents||0)/100+' 积分。'
 if(/退款|退回|取消/.test(text)||o.refund_cents)reply+='已退回 '+(o.refund_cents||0)/100+' 积分。'
 if(/互评|评价|评分/.test(text)){
   reply+=reviewed(db,o)?'你已评价。':paid?'你还没评价。':'订单未完成，尚未评价。'
   if(paid)reply+=db.one('SELECT 1 FROM reviews WHERE order_id=? AND reviewer_id=?',o.order_id,o.helper_id)?'对方已评价。':'对方尚未评价。'
 }
 return reply+(o.quoted_cents&&waiting(o)?'还价待你确认。':waiting(o)?'正在等同学回应。':o.status==='ACCEPTED'?'等双方确认交接。':o.status==='DELIVERED'?'请确认收到。':o.status==='DISPUTED'?'等待人工仲裁。':'可在互助里看流水。')
}

// Recover from a fabricated outcome without trusting model-supplied identifiers.
export function verifiedProgress(db,text,focus=null){
 const active=focus?[focus]:activeOrders(db)
 if(active.length>1)return clarifyOrders(db,active)
 const o=active[0]||db.one('SELECT * FROM orders WHERE owner_id=? ORDER BY updated_at DESC,rowid DESC LIMIT 1',db.me)
 if(!o)return '没有查到你的互助订单，暂无履约或结算记录。'
 const n=db.one('SELECT count(*) n FROM match_candidates WHERE task_id=?',o.task_id).n
 return progressReply(db,o,text,n)
}
function makeCard(db,o,kind,extra={}){
 return {kind,order_id:o.order_id,task_version:task(db,o.task_id).task_version,order_version:o.version,
   status:o.status,title:filterOutbound(db,o.title,'owner',false),helper:nickname(db,o),helper_id:o.helper_id,
   amount_cents:o.frozen_cents,requires_confirmation:true,...extra}
}
function ratingCard(db,o,text=''){
 const stars=text.match(/([一二三四五1-5])星/)?.[1]||(/差评/.test(text)?'一':'五')
 const comment=text.split(/[，,。！!]/).slice(1).join('，').trim().replace(/，+$/,'')
 return makeCard(db,o,'rate_order',{stars:Number(stars)||'零一二三四五'.indexOf(stars),comment:[...comment].slice(0,60).join('')})
}
export function receiptIntent(text,last){
 const s=compact(text)
 if(/[?吗没未别]|不要|暂不|先不|拒付|不付|不确认|是否|能否|如何|怎么|如果|假如|取消|争议|申诉|仲裁|还价/.test(s)||nonOrder.test(s))return false
 return /确认收货|确认收到|确定收货|当面收到了|已当面收货/.test(s)||
   /请说“确认收货”/.test(last||'')&&!bareAck.test(text)&&/已经收到了|已收到了|送达了|真拿到了|确实收到了|我收到了/.test(s)
}
export function offer(db,o,kind,text,receipt=false){
 if(!o)return {reply:kind==='rate_order'?'还没有可评价的已放款订单。':'没有找到对应的订单，可以告诉我单号吗？'}
 const ref=o.order_id+' · '+filterOutbound(db,o.title,'owner',false),who=nickname(db,o)
 if(o.status==='DISPUTED')return {reply:ref+' 正在等待人工仲裁，担保积分会继续冻结。'}
 if(kind==='rate_order'&&o.status==='RELEASED'){
   if(reviewed(db,o))return {reply:ref+' 已经评价过啦。'}
   return {reply:'给'+who+'的评价准备好了，看看星级和评语合不合适？',action_card:ratingCard(db,o,text)}
 }
 if(o.status==='RELEASED')return {reply:ref+' 已经给'+who+'结算了 '+o.release_cents/100+' 积分。'}
 if(kind==='cancel_order'&&waiting(o))return {reply:'取消后，这单的担保积分会原路退回。',action_card:makeCard(db,o,kind)}
 if(kind==='approve_counter'&&waiting(o)&&o.quoted_cents)return {reply:'请先核对最新报价和补冻金额。',action_card:makeCard(db,o,kind,{quoted_cents:o.quoted_cents})}
 if(kind==='approve_counter')return {reply:'当前没有待确认的还价。'}
 if(kind==='rate_order')return {reply:'这笔互助还没完成，放款后就可以评价了。'}
 if(waiting(o)&&kind==='dispute_order')return {reply:ref+' 还没有人接单。如需终止，可以说“取消这单”退回担保积分。'}
 if(waiting(o))return {reply:ref+' 还没有同学正式接单，'+o.frozen_cents/100+' 积分仍在担保池里，暂不能放款。可以展开实时对话看看进度。'}
 if(!matched.includes(o.status))return {reply:ref+' 当前状态是'+labels[o.status]+'，不能执行这项操作。'}
 if(kind==='cancel_order')return {reply:who+'已经接单，不能直接取消退款。如有问题，可以说“我要申诉”，由人工处理。'}
 if(kind==='dispute_order')return {reply:'请核对发生了什么。提交后积分会继续冻结，交给人工仲裁。',action_card:makeCard(db,o,kind,{reason:text.split(/[，,。]/)[0].slice(0,120)})}
 if(kind==='release_escrow'&&/确认收货|确认收到|确定收货|当面收/.test(text)&&/[?？吗没未]|是否|如何|怎么|如果|假如/.test(text))
   return {reply:ref+' 暂不放款，请先核实是否已收到物品。'}
 if(kind==='release_escrow'&&o.status!=='DELIVERED'){
   if(!receipt&&!(/(?:同学|对方|他|她).{0,6}送(?:到|达)了/.test(text)&&payment(text)))
     return {reply:ref+' 已接单。拿到物品后请说“确认收货”，再核对放款信息。'}
   return {reply:'对方尚未点送达。既已确认当面收货，核对无误后点下方按钮即可向'+who+'放款 '+o.frozen_cents/100+' 积分。',action_card:makeCard(db,o,kind)}
 }
 if(kind==='release_escrow')return {reply:'收到'+who+'送来的'+filterOutbound(db,o.title,'owner',false)+'了吗？核对后点下方按钮，就能把担保的 '+o.frozen_cents/100+' 积分发给'+who+'。',action_card:makeCard(db,o,kind)}
 return {reply:'当前没有待确认的还价。'}
}

export function saveAssistant(db,key,reply,action_card,source='system_receipt'){
 const {lastInsertRowid}=db.run("INSERT INTO chat_messages(session_key,role,content,payload_json,created_at,source) VALUES(?,'assistant',?,?,?,?)",key,reply,action_card?json(action_card):null,db.now(),source)
 if(action_card)action_card.proposal_id=lastInsertRowid
 return lastInsertRowid
}
// Called inside mutate's transaction, after owner authentication and idempotency lookup.
// Only the most recent proposal in this conversation is eligible. Never trust a posted card.
export function confirmAction(db,b){
 ensure(b.confirmed===true&&![b.approved,b.authorized,b.owner_approved].includes(false)&&!['deny','reject'].includes(b.decision),'OWNER_APPROVAL_REQUIRED')
 ensure(str(b.session_key,128)&&integer(b.proposal_id,1))
 const key=roomId(db,b.session_key)
 const row=db.one('SELECT id,role,payload_json FROM chat_messages WHERE session_key=? ORDER BY id DESC LIMIT 1',key)
 ensure(row?.id===b.proposal_id&&row.role==='assistant'&&row.payload_json,'APPROVAL_STALE')
 const card=JSON.parse(row.payload_json)
 ensure(b.kind===card.kind&&b.order_id===card.order_id,'APPROVAL_STALE')
 let o=order(db,card.order_id)
 const t=task(db,o.task_id)
 const runner=card.kind.startsWith('runner_')
 ensure(t.active_order_id===o.order_id&&(runner?invitations(db).some(v=>v.order_id===o.order_id):o.owner_id===db.me&&t.owner_id===db.me),'APPROVER_MISMATCH')
 version(t,o,card)
 ensure(o.status===card.status&&o.helper_id===card.helper_id&&o.frozen_cents===card.amount_cents,'APPROVAL_STALE')
 let reply,action_card
 switch(card.kind){
   case 'runner_accept':case 'runner_counter':case 'runner_reject':
     o=peerDecision(db,o,peer(db,db.me),card.kind.slice(7),{confirmed:true,accepted_cents:card.amount_cents,proposed_cents:card.proposed_cents})
     reply=card.kind==='runner_accept'?'接单成功，请和同学确认见面安排。':card.kind==='runner_counter'?'已礼貌转达报价，等同学确认。':'已婉拒这次邀请。'
     break
   case 'release_escrow':
     o=receiveInPerson(db,o,{confirmed:true})
     reply='已放款 '+o.release_cents/100+' 积分给'+card.helper+'。这次互助怎么样？'
     action_card=ratingCard(db,o)
     break
   case 'cancel_order':
     o=settle(db,o,'cancel')
     reply='已取消 '+o.order_id+'，退回 '+o.refund_cents/100+' 积分。'
     break
   case 'dispute_order':
     o=dispute(db,o,db.me,{reason:b.reason})
     reply='争议已提交，担保积分继续冻结，等待人工仲裁。'
     break
   case 'rate_order':
     review(db,o,db.me,{stars:b.stars,tags:Array.isArray(b.tags)?b.tags.slice(0,4):[],comment:b.comment})
     reply='评价已提交，谢谢你的反馈！'
     break
   case 'approve_counter':
     o=price(db,o,{decision:'accept',quoted_cents:card.quoted_cents,confirmed:true})
     reply='报价已确认，当前冻结 '+o.frozen_cents/100+' 积分。'
     break
   default:ensure(false,'APPROVAL_STALE')
 }
 db.run('UPDATE conversations SET revision=revision+1 WHERE session_key=?',key)
 saveAssistant(db,key,reply,action_card)
 db.emit('chat.message',o,{intent:card.kind},'owner:'+db.me)
 return {reply,order_id:o.order_id,status:o.status,frozen_cents:o.frozen_cents,action_card}
}

// A runner may have several unrelated invitations. The selected ID must belong to this account.
export function invitations(db){
 return db.all(`SELECT o.* FROM orders o JOIN match_candidates c USING(task_id)
   WHERE c.user_id=? AND c.status IN ('negotiating','countered') AND o.status='NEGOTIATING'
   ORDER BY c.id DESC`,db.me)
}
export function runnerIntent(text,answer){
 return /拒了|婉拒|不接这单|帮我拒绝|没空.*拒/.test(text)?'reject':
   /还价|加到|涨到|问问.*积分/.test(text)&&!(/别加价|拒绝还价|不要还价|不加价/.test(text))?'counter':
   /^(?:H\d+\s*)?(?:请|帮我|我|好[的呀]|就|直接|确认|可以|那就|我要|给我|\s)*(?:接下|接单|接了|接这单|接受邀请|接这个单|接这一单)/i.test(text)?'accept':
   ({accept_invitation:'accept',counter_invitation:'counter',reject_invitation:'reject'})[answer?.intent]
}
export function runnerOffer(db,b,answer){
 const text=b.text.trim(),kind=runnerIntent(text,answer)
 if(!kind)return
 const list=invitations(db)
 if(!list.length)return
 const id=text.match(/H\d{4,}/i)?.[0].toUpperCase()||b.invitation_id
 const o=id?list.find(v=>v.order_id===id):list.length===1?list[0]:null
 if(!o)return {reply:'请在消息里带上邀请单号，我来帮你核对。'}
 const amount=text.match(/(?:加到|涨到|还价到?|问问他|改到)?\s*(\d{1,2}(?:\.\d{1,2})?)\s*积分/)?.[1]
 const proposed_cents=amount?Math.round(Number(amount)*100):null
 if(kind==='counter'&&(!proposed_cents||proposed_cents<=o.authorized_cents||proposed_cents>5000))return {reply:'想还价到多少积分？请报一个高于当前报价、最多 50 积分的数。'}
 const label=kind==='accept'?'按 '+o.frozen_cents/100+' 积分接单':kind==='reject'?'婉拒这次邀请':'还价到 '+proposed_cents/100+' 积分'
 return {reply:'你想'+label+'，请核对邀请后确认。',action_card:makeCard(db,o,'runner_'+kind,{proposed_cents,label})}
}
