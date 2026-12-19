// One read snapshot per side. A reply is an untrusted suggestion, never a grant.
import {json,task,order,uid,waiting,minute,hhmm,integer,points} from './common.js'
import {peer} from './roster.js'
import {style,zoneOf} from './task_parser.js'
import {settings,hits} from './privacy.js'
import {check,peerNames,protectedText} from './egress.js'
import {hints} from './persona.js'
import {verify} from './auth_gate.js'
import {reconcile} from './ledger.js'
import {review,meetup,deliver,decisionMode,peerDecision,waitingForHuman} from './negotiation.js'
import {message} from './protocol.js'

const CN={零:0,〇:0,一:1,二:2,两:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9}
function cnInt(s){ // up to 99,999 is enough for points (max 50)
 if(!s)return NaN
 if(/^[零〇一二两三四五六七八九]+$/.test(s)&&s.length>1)return Number([...s].map(c=>CN[c]).join(''))
 let n=0,cur=0
 for(const c of s){
   if(c in CN)cur=CN[c]
   else if(c==='十'){n+=(cur||1)*10;cur=0}
   else if(c==='百'){n+=(cur||1)*100;cur=0}
   else if(c==='千'){n+=(cur||1)*1000;cur=0}
   else return NaN
 }
 return n+cur
}
function cnNumber(s){ // 四点五 / 十点五 / 零点五 / 十二
 const [a,b]=s.split('点')
 const i=cnInt(a)
 if(b==null)return i
 const frac=[...b].map(c=>CN[c])
 return frac.some(x=>x==null)?NaN:Number(i+'.'+frac.join(''))
}
const MAGNITUDE='\\d+(?:\\.\\d+)?|[零〇一二两三四五六七八九十百千]+(?:点[零〇一二三四五六七八九]+)?'
const NUM='((?:[-−﹣负+]\\s*)?(?:'+MAGNITUDE+'))'
const magnitude=s=>/^\d/.test(s)?Number(s):cnNumber(s)
const val=s=>(/^[-−﹣负]/.test(s)?-1:1)*magnitude(s.replace(/^[-−﹣负+]\s*/,''))
// Remove clock times, durations, places and counters first so they never read as amounts.
const NOISE=[
 /(?:[01]?\d|2[0-3])\s*[:：]\s*[0-5]\d/g,                                  // 12:30
 /(?:[01]?\d|2[0-3]|[零一二两三四五六七八九十]{1,3})\s*[点时]\s*(?:(?:[0-5]?\d|[零一二三四五六七八九十]{1,3})\s*分(?!积分)|半|一刻|三刻|整)?(?!\s*(?:[\d零〇一二两三四五六七八九十半]|积分))/g,
 /\d+(?:\.\d+)?\s*(?:分钟|小时|秒|米|公里|km|min|号楼|栋|层|楼|室|号|门|路|个|份|碗|杯|位|轮|次|星|人|只|天|%)/gi,
 /[零一二两三四五六七八九十]+\s*(?:分钟|小时|秒|米|公里|号楼|栋|层|楼|室|号|个|份|碗|杯|位|轮|次|星|人|只|天)/g
]
const UNIT='(积分|分|元|块钱?|毛|角|points?|pts?|credits?)'
const MENTION=new RegExp(NUM+'\\s*'+UNIT,'gi')
const BARE=new RegExp('(?:不超过|一共|再加|金额|预算|跑腿费|报酬|酬劳|酬金|费用|报价|价格?|还价到?|加到|涨到|降到|改成|改为|改到|按|定为?|算|给|出|付)\\s*(?:[:：是为到]|按)?\\s*'+NUM+'(?![\\d.零〇一二两三四五六七八九十百千点]|\\s*'+UNIT+')','g')
const RECEIVED=/汇到|划入|进了.*钱包|收妥|到账|入账|进账|落袋|收讫|到(?:了)?我(?:的)?账上|收款|(?:收到|拿到|收下|收取|收齐|到手)[^，。！？]{0,12}(?:积分|跑腿费|报酬|酬金|款|钱|这笔)|(?:积分|跑腿费|报酬|酬金|款|钱)[^，。！？]{0,10}(?:收到|拿到|到手|打过来|转过来)/
const SETTLED=/结清|付清|算清|清账|两清|付讫|付完|结完|结掉/
const TRANSFER='(?:支付|付款|付了|付给|打款|打给|打过去|转账|转给|转了|转过去|划转|划过去|放款|结算|结账|补冻|退回|退款|退了|收款)'
const SENT=/(?:已(?:经)?|把).*?转给(?:你|他|她|对方)/
const PAID=new RegExp('(?:已(?:经)?|刚刚|成功|全额|全部|都)'+TRANSFER+'|'+TRANSFER+'(?:了|完成|成功|完毕)')
const APPROVED=/已核准|被主人接受|(?<=积分)成交|获准|获批|批准|批了|批下|准了|点头|拍板|同意了|答应了|通过了|生效|补冻好|加好价|改好预算|敲定|定下来了|(?:已(?:经)?|刚刚|主人)(?:经由主人|获主人|由主人|得到主人|正式)?(?:同意|答应|确认加价|授权加价|成交|接单|出发|通过)|(?:补冻|成交)(?:完成|成功|了)/g
const INFO=/收到(?:了)?[^，。！？；,.!?;]{0,14}?(?:提议|报价|还价|建议|消息|邀请|请求|方案|条件|回复|想法)/g
const ACCOUNT=/(?:记入|计入|转至|转入|转到|打入|打到|充入|存入|打进).{0,8}(?:余额|账户|钱包|账上|卡里)/
const MONEY_DONE=/(?:款|账目?|费用|跑腿费|积分|报酬|钱).{0,10}?(?:已经|已|完毕|成功)(?:经|全额|全部|都|成功|正式|悉数|完成|彻底|记|计)*(?:清|平|结|付|到(?!达)|转|入|算)/
const APPROVAL_RESULT=/(?<=(?:审批|审核|申请|预算|报价|加价).{0,8})(?:已过|通过|过了|获批|批准|批了|准了|同意)/
const DISPATCH=/开工|开干|出发|动身|开始配送|跑一趟|(?:开始|直接|现在|赶紧|马上|快)去?(?:取|买|拿|送|配送|下单)/
const DIRECTIVE=/(?:直接|快|赶紧|马上)(?:到|去).{0,10}(?:买|取|拿|送)|去取|取餐|取件|取货|去买|买吧|去拿|送来|配送|下单/
const PENDING=/(?:先|等|待|问问|看看|核对|请示|确认下|是否|需要|还需|还得)[^已]{0,8}$/
const NEGATED=/(?:先别|别|不要|勿|还没|尚未|未|没|不曾|没有|不能|不许|不要再)[^已]{0,6}$/
const FUTURE=/(?:等|待|确认|送达|收货|审批|批准|同意|完成).{0,12}(?:再|之后|后|才)[^已]{0,4}$/
function asserted(clause,pattern,pending=false){
 for(const hit of clause.matchAll(new RegExp(pattern.source,'g'))){
   const before=clause.slice(0,hit.index)
   const explicit=/已|成功|完毕/.test(hit[0])
   if(NEGATED.test(before)||/(?:还没|尚未|未|没有|不同意)/.test(hit[0]))continue
   if(!explicit&&(FUTURE.test(before)||pending&&PENDING.test(before)))continue
   return true
 }
 return false
}
function factIssues(text,ctx){
 const errors=new Set()
 const negotiating=ctx.status==='NEGOTIATING'||ctx.quoted_cents!=null
 // Keep the question mark local to its clause. Amount validation always runs first.
 for(const [part] of text.matchAll(/[^，。！？；,.!?;—–:：\r\n-]+[?？]?/g)){
   if(/[?？]|吗|多久|几分钟|能不能|可不可以|是否|同不同意/.test(part))continue
   const clause=part.replace(INFO,'')
   if((!ctx.paidOk||ctx.role!=='helper')&&(asserted(clause,RECEIVED)||asserted(clause,ACCOUNT))||
      !ctx.paidOk&&[SETTLED,PAID,SENT,MONEY_DONE].some(re=>asserted(clause,re)))errors.add('PAYMENT_CLAIM')
   if(negotiating&&(asserted(part,APPROVED,true)||asserted(part,APPROVAL_RESULT,true)||
       asserted(part,DISPATCH)||ctx.role==='requester'&&asserted(part,DIRECTIVE)))errors.add('APPROVAL_CLAIM')
 }
 return [...errors]
}
const HALF=new RegExp('(?:('+MAGNITUDE+')\\s*[点个])?半\\s*个?\\s*(?=积分)','g')
export function checkAmounts(note,ctx){
 const text=note.normalize('NFKC')
 let s=text.replace(HALF,(_,n)=>String((n?magnitude(n):0)+.5))
 for(const re of NOISE)s=s.replace(re,' ')
 const allowed=new Set(ctx.allowed.map(Number))
 const issues=[],seen=[]
 for(const [,raw,unit] of s.matchAll(MENTION)){
   const v=val(raw),u=unit.toLowerCase()
   if(!Number.isFinite(v))continue
   seen.push([v,u])
   if(v<=0){issues.push('NON_POSITIVE_AMOUNT:'+raw+unit);continue}
   if(/^(元|块|块钱|毛|角)$/.test(u)){issues.push('CURRENCY_UNIT:'+raw+unit);continue}
   if(u==='分'&&!allowed.has(v)&&allowed.has(v/100)){issues.push('UNIT_CENTS:'+raw+unit);continue}
   if(!allowed.has(v))issues.push((allowed.has(v/100)?'UNIT_CENTS:':'AMOUNT_MISMATCH:')+raw+unit)
 }
 for(const [,raw] of s.matchAll(BARE)){
   const v=val(raw)
   if(v<=0){issues.push('NON_POSITIVE_AMOUNT:'+raw);continue}
   if(Number.isFinite(v)&&!allowed.has(v))issues.push((allowed.has(v/100)?'UNIT_CENTS:':'AMOUNT_MISMATCH:')+raw)
 }
 issues.push(...factIssues(text.replace(/[^\S\r\n]/g,'').replace(/(?:报价|提议)已收到/g,'收到提议').replace(/暂缓/g,'先别').replace(/如果([^已，。！？；,.!?;—–:：\r\n-]{0,8})(批准|同意)(?=.{0,16}再)/g,'等$1$2'),ctx))
 return {ok:!issues.length,issues,seen}
}
function amountFacts(s,answer){
 const {o,p,helper,c}=s,budget=points(o.authorized_cents)
 const allowed=[budget]
 if(!helper&&c.offered_cents){
   allowed.push(points(c.offered_cents),points(Math.abs(c.offered_cents-o.authorized_cents)))
 }else if(helper){
   const low=Math.max(1,p.min_points_cents,o.authorized_cents+1)
   if(answer?.suggestion==='suggest_counter'&&p.negotiable&&low<=5000){
     const price=Math.min(5000,Math.max(low,integer(answer.proposed_cents)?answer.proposed_cents:low))
     allowed.push(points(price),points(price-o.authorized_cents))
   }else if(answer?.suggestion==='decline')allowed.push(points(p.min_points_cents))
 }
 return allowed
}
function voice(personality,kind,fact,recent=[]){
 const variants={
   warm:{ack:['辛苦你跑一趟，路上别急。','多谢你接下，路上慢点。','谢谢你愿意帮忙，到了叫我就好。'],relay:['谢谢你来问，','怕你等得着急，','让你久等了，'],end:['，路上我会留心。','，别着急。','，有变化就告诉你。']},
   lively:{ack:['太巧了，顺路就拜托你啦！','这趟有着落啦，谢谢你！','那就等你的好消息咯！'],relay:['来报个进度，','正想跟你说，','消息看到啦，'],end:['！','啦。','～']},
   efficient:{ack:['接单信息已收，等双方回签。','谢谢，交接按约定走。','已记下，等见面安排。'],relay:['','目前，','进度更新，'],end:['。','，有变再联系。','，保持联系。']},
   cautious:{ack:['谢谢接单，见面还需双方同意。','交接前请留意见面安排。','接单信息已记下，等双方同意再出发。'],relay:['按当前记录，','先说进度，','就这笔委托，'],end:['，如有变化请及时告知。','，请留意后续消息。','，细节有变再联系。']}
 }[personality]||{}
 const lines=kind==='ack'?variants.ack:kind==='relay'?variants.relay?.map(prefix=>prefix+fact):
   variants.end?.map(end=>fact.replace(/[。！～]+$/,'')+end)
 return lines?.find(line=>!recent.some(prev=>isDuplicateIntent(prev,line)))||fact
}
const recentFor=(db,t,from,to)=>db.all('SELECT summary FROM a2a_messages WHERE task_id=? AND sender_agent=? AND receiver_agent=? ORDER BY id DESC LIMIT 3',t.task_id,from,to).map(r=>r.summary)
export function activityFor(db,t,viewer){
 return [...(db.activities?.values()||[])].filter(a=>a.task_id===t.task_id&&(viewer==null||viewer===t.owner_id||viewer===a.branch_peer_id))
   .map(({branch_peer_id,role,stage,attempt})=>({branch_peer_id,role,stage,attempt}))
}

const choices={
 ask_clarify:'先问清交接条件。',decline:'这次可以婉拒。',suggest_counter:'可考虑调整报价。',
 request_owner_confirm:'请核对条件后亲自决定。',continue_matching:'可以继续等其他回应。',accept_if_rules_allow:'先确认时间和路线合适再接单。'
}
const internal=note=>/^(?:建议|给主人的建议|内部建议)/.test(note)
function sanitize(db,answer,helper,ack=false){
 const s=ack&&answer?.suggestion==='accept_if_rules_allow'?'request_owner_confirm':answer?.suggestion,n=answer?.note
 if(!Object.hasOwn(choices,s)||typeof n!=='string'||[...n.trim()].length<4||[...n].length>90)return
 if(!helper&&['accept_if_rules_allow','suggest_counter'].includes(s))return
 if(hits(db,n).length||protectedText(n,peerNames(db))||/已放款|已打款|已退款|钱已到账|[<>{}]/i.test(n))return
 return {note:n.trim(),suggestion:s,amount:integer(answer.proposed_cents)?answer.proposed_cents:null}
}
const latest=(db,t,c)=>db.one("SELECT message_id,created_at,action,payload_json FROM a2a_messages WHERE task_id=? AND task_version=? AND sender_agent=? AND receiver_agent=? AND action IN ('tasks/counter','tasks/reject','tasks/screen','tasks/accept') AND json_extract(result_json,'$.ok')=1 ORDER BY id DESC LIMIT 1",t.task_id,t.task_version,c.agent_id,t.owner_agent_id)
const adviceKey=(t,c,side)=>'advice:'+t.task_id+':'+c.agent_id+':'+c.invite_version+':'+side
function snapshot(db,c){
 const t=task(db,c.task_id),o=order(db,t.active_order_id)
 const accepted=c.status==='accepted'&&o.status==='ACCEPTED'&&c.user_id===o.helper_id
 if(!waiting(o)&&!accepted||t.paused_at||t.pending_change||c.invite_version!==t.task_version||o.deadline_at<=db.now()||t.deadline_minutes<=db.clock().minutes)return
 const from=db.as(t.owner_id),to=db.as(c.user_id)
 const p=peer(from,c.agent_id),privacy=settings(from)
 if(p.blocked_by_me||p.privacy.blocked||settings(to).blocked.includes(t.owner_id)||c.agent_id.startsWith('tt_ext_'))return
 if(!accepted&&!p.is_virtual&&!p.online)return
 const automatic=p.is_virtual&&p.peer_policy!=='manual'&&decisionMode(db,t)!=='manual'&&!waitingForHuman(db,t)
 const helperKey=adviceKey(t,c,'helper'),prior=db.get(helperKey)
 const helper=c.status==='negotiating'&&(!prior||automatic&&!prior.automatic)
 const incoming=latest(db,t,c)
 if(!helper&&(!incoming||c.status==='negotiating'&&!prior))return
 const key=helper?helperKey:adviceKey(t,c,'requester')
 if(!helper&&db.get(key)?.reply_to===incoming.message_id)return
 try{verify(db,t,'spend_points',t.owner_id,t.owner_agent_id)}catch{return}
 const publicCard={item:t.item,from_place:privacy.coarse_area==='allow'?zoneOf(t.from_place):'校园公共区',
   to_place_coarse:privacy.coarse_area==='allow'?t.coarse_area:'校园公共区',deadline:hhmm(t.deadline_minutes),budget_points:points(t.budget_cents)}
 // The proposal must remain public even if the requester changed privacy since dispatch.
 if(hits(from,json(publicCard)).length)return
 const actor=helper?to:from
 const data=helper?{role:'helper',can_auto_decide:!!automatic,proposal:publicCard,personality:p.personality,style_hints:hints(to,true),
   rules:{minimum_points:points(p.min_points_cents),free_slots:p.availability,willing:p.willing_categories.includes(t.category),negotiable:p.negotiable,policy:p.peer_policy}}:
   {role:'requester',card:publicCard,ceiling_points:points(o.authorized_cents),personality:peer(from,t.owner_agent_id).personality,style_hints:hints(from,true),
     response:{action:incoming.action,round:c.round_no,offered_points:points(c.offered_cents),reason_code:JSON.parse(incoming.payload_json).reason_code}}
 if(accepted&&incoming?.action!=='tasks/accept')return
 const identity=accepted?json([c.id,'accepted',t.task_version,o.helper_id,incoming.message_id]):json([c.id,c.status,c.invite_version,t.task_version,o.version,o.helper_id,o.status,automatic,incoming?.message_id,data])
 return {key,t,o,c,p,helper,actor,automatic,data,identity,reply_to:incoming?.message_id}
}
function isDuplicateIntent(prevSummary,nextNote){
 const re=/确认.*时间.*地点|对一下.*时间/
 const norm=x=>x.replace(/[\s\p{P}呀呢啦哦～]/gu,'')
 return norm(prevSummary)===norm(nextNote)||re.test(prevSummary)&&re.test(nextNote)
}
// A model recommendation has no authority to reserve an order. Only peerDecision
// can publish an acceptance, inside the transaction that selects one helper.
function claimsJob(text){
 const t=text.normalize('NFKC').replace(/[\s\p{P}]/gu,'')
 return /(?:我|这单|这趟).{0,4}接(?:受|[，。！,!?～~])/.test(text)||/(?:我|咱|这单|这趟|单子).{0,6}接(?:这|单|啦|了|下|吧|活|咯|哦|呀|$)|接(?:下|手|单|了这单)|已接|抢到|交给我|包在我/.test(t)||
   /我来(?:吧|啦|了|跑|取|带|拿|送|办|做)|我负责|我.{0,6}(?:帮你|替你|去|会|能|可以|来|马上|这就)(?:带|送|取|跑|拿)|出发了|在路上|已取|已送/.test(t)
}
function wrongRole(text){
 const t=text.replace(/(?:谢谢|感谢|辛苦|麻烦|多谢)(?:你|您|同学)?(?:愿意|帮忙)?接(?:下|手|单)/g,'')
 return claimsJob(t)||/我(?:这边)?(?:刚好|刚巧|正好|也|很)?顺路|我会留心|继续匹配|我.{0,8}送到/.test(t)
}
function pendingLine(s){
 if(!s.p.is_virtual)return '邀请已转给主人，等主人确认后再答复。'
 if(!s.automatic&&waitingForHuman(s.actor,s.t))return '这趟我先候补，等确认后再安排。'
 return ['我还在核对时间，稍后答复。','我先确认一下这条路线，待会儿回复。','条件收到啦，等主人确认。'][s.c.id%3]
}
function decide(db,s,result){
 const {key,t,o,c,p,helper,actor,automatic,data,reply_to}=s
 const a=sanitize(actor,result.answer,helper,c.status==='accepted')
 const from=helper?p.agent_id:t.owner_agent_id,to=helper?t.owner_agent_id:p.agent_id
 const recent=recentFor(db,t,from,to)
 // Advice addressed to the owner stays on the private suggestion card.
 const privateNote=a&&internal(a.note)
 let spoken=a&&!privateNote&&!recent.some(prev=>isDuplicateIntent(prev,a.note))?a.note:undefined
 const advice=a&&!(helper?claimsJob(a.note)||a.suggestion==='accept_if_rules_allow'&&!automatic:wrongRole(a.note))
 const note=advice?a.note:style(data.personality,choices[a?.suggestion||'request_owner_confirm'])
 db.set(key,{reply_to,automatic,source:advice?'agent_model':'auto_policy',note,version:o.version})
 if(helper&&automatic){
   const rule=data.rules
   const eligible=p.online&&p.peer_policy==='auto_accept_if_rule'&&rule.willing&&
     p.availability.some(v=>minute(v.from)<t.deadline_minutes&&minute(v.to)>db.clock().minutes)
   const low=Math.max(1,p.min_points_cents,o.authorized_cents+1)
   const counter=eligible&&p.negotiable&&low<=5000
   const enough=p.min_points_cents<=o.authorized_cents
   const act=!eligible||a?.suggestion==='decline'?'reject':
     a?.suggestion==='suggest_counter'&&counter?'counter':
     !enough?counter?'counter':'reject':
     !a||a.suggestion==='accept_if_rules_allow'?'accept':null
   if(act){
     const proposed_cents=Math.min(5000,Math.max(low,a?.amount??low))
     const specific=act==='accept'?!/确认(?!收货)|核对|对一下|再对|时间.*地点/.test(spoken):
       act==='counter'?spoken&&checkAmounts(spoken,{allowed:amountFacts(s,result.answer)}).seen.some(([v])=>v===points(proposed_cents))&&/路|远|时间|绕|排队|人多|高峰|等待|打包|等.*锅|出餐慢|距离|楼层|天气|大件|拥挤|雨|重|爬楼/.test(spoken):
       p.peer_policy!=='auto_decline'&&enough&&/课|远|赶不|空档|路程|实验/.test(spoken)
     const used=spoken&&specific&&(act==='accept'||!claimsJob(spoken))&&(act==='reject'&&a.suggestion==='decline'||act==='counter'&&a.suggestion==='suggest_counter'||act==='accept'&&a.suggestion==='accept_if_rules_allow')
     const fee=points(o.authorized_cents)
     const fallback=act==='counter'?'算上路程，这趟给 '+points(proposed_cents)+' 积分可以吗？':
       act==='accept'?{
         warm:'这趟我顺路，'+fee+' 积分就好，你放心忙吧。',
         lively:t.item+'交给我啦，'+fee+' 积分正合适！',
         efficient:fee+' 积分，我接单，顺路送。',
         cautious:hhmm(t.deadline_minutes)+' 前送到'+data.proposal.to_place_coarse+'，'+fee+' 积分，我可以接。'
       }[data.personality]:undefined
     const redacted=privateNote&&(act==='accept'&&a.suggestion==='accept_if_rules_allow'||act==='reject'&&a.suggestion==='decline')
     peerDecision(db.as(t.owner_id),o,p,act,{proposed_cents,accepted_cents:o.authorized_cents},true,{
       source:used||redacted?'agent_model':'auto_policy',summary:used?spoken:fallback,
       receipt:redacted?{prose_source:'template_redacted'}:undefined})
     return used?'agent_model':redacted?'template_redacted':'auto_policy'
   }
 }
 // A screen is just an invitation. Do not send a second round of invented
 // handoff promises to each candidate while there is no assignment.
 const accepted=c.status==='accepted'
 if(helper){
   // No committed decision: render pending state, never a free-form acceptance.
   spoken=undefined
 }else if(spoken&&(wrongRole(spoken)||!accepted&&/交接|拜托|辛苦你跑|就这么定|确认见面|等你送/.test(spoken)))spoken=undefined
 const source=spoken||privateNote?'agent_model':'auto_policy'
 const line=accepted?voice(data.personality,'ack','谢谢你接下这单，咱们核对一下交接安排吧。',recent):
   helper?pendingLine(s):c.status==='countered'?'报价收到啦，我跟主人核对一下预算再回你。':
   c.status==='declined'?'知道啦，谢谢你抽空回复。':'好，等你确认后再定。'
 if(!spoken&&!privateNote&&!helper&&c.status==='negotiating')return 'discarded'
 message(db,t,'tasks/status',from,to,{task_state:t.status},spoken||line,null,{
   source,parent_message_id:helper?undefined:reply_to,receipt:privateNote?{prose_source:'template_redacted'}:undefined})
 return privateNote?'template_redacted':source
}
export function adviceFor(db,o,owner,version){
 if(!db.features?.a2a||!waiting(o))return
 const helper=owner!==o.owner_id
 const id=helper?db.tt:o.quote_agent_id
 if(!id)return
 const current=db.get(adviceKey(o,{agent_id:id,invite_version:version},helper?'helper':'requester'))
 if(current&&(!helper?current.version===o.version:true))return {note:current.note,decision_source:current.source}
}

const live=['NEGOTIATING','ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED']
const activeBranch="status IN ('invited','viewing','negotiating','countered')"
function available(db,t,o,id){
 if(!live.includes(o.status)||t.paused_at||t.pending_change||t.active_order_id!==o.order_id)return
 if(o.helper_id?o.helper_agent_id!==id:!db.one('SELECT 1 FROM match_candidates WHERE task_id=? AND agent_id=? AND invite_version=? AND '+activeBranch,t.task_id,id,t.task_version))return
 const p=peer(db.as(t.owner_id),id)
 if(!p.blocked_by_me&&!p.privacy.blocked&&!settings(db,p.owner_id).blocked.includes(t.owner_id))return p
}
export function relay(db,t,o,text,branch){
 const candidates=db.all('SELECT agent_id,user_id FROM match_candidates WHERE task_id=? AND invite_version=? AND '+activeBranch+' ORDER BY id',t.task_id,t.task_version)
 const id=o.helper_agent_id||candidates.find(c=>!branch||[c.agent_id,c.user_id,c.agent_id.replace(/^tt_/,'')].includes(branch))?.agent_id
 const p=id&&available(db,t,o,id)
 if(!p)return {reply:'这条协商分支暂时无法传话，请重新选择同学。'}
 const body=text.replace(/^(?:请|麻烦)?(?:帮我)?(?:问问|催一下|催催|告诉|转告|提醒|跟|给|向|替我)(?:对面|对方|接单同学|接单|同学|小鱼|他|她)(?:说)?[，,：: ]*/,'')||'请问现在进展怎么样啦？'
 const summary=style(peer(db,db.tt).personality,'同学你好，帮主人转达一下，'+body)
 if(protectedText(body,peerNames(db))||/已放款|已打款|已退款|钱已到账|[<>{}]/.test(body))
   return {blocked:true,reply:'请去掉他人信息或未经核实的结算消息再转达。'}
 if(summary.length>200)return {reply:'消息有点长，请缩短到 170 字以内再发。'}
 try{check(db,{text:summary},{purpose:'a2a_dialogue'})}catch{return {blocked:true,reply:'这条消息含隐私信息，去掉后再转达吧。'}}
 const m=message(db,t,'tasks/status',db.tt,id,{task_state:t.status},summary,null,{source:'owner_agent'})
 if(p.is_virtual&&p.online)db.queueReply(m,id)
 return {reply:'已帮你在协商室转达给'+p.display_name+'的豚豚啦。',effect:{type:'a2a_message_sent',action:m.action,to:id,summary,order_id:o.order_id}}
}

const stages={ACCEPTED:[2000,'确认见面安排'],MEETUP_CONFIRMED:[2500,'取到物品，开始配送'],IN_DELIVERY:[3000,'已送达交接点']}
function liveSnapshot(db,orderId,id,m){
 const o=db.one('SELECT * FROM orders WHERE order_id=?',orderId)
 if(!o)return
 const t=task(db,o.task_id),p=available(db,t,o,id)
 if(!p?.is_virtual||!p.online||id.startsWith('tt_ext_')||o.helper_id&&p.owner_id!==o.helper_id)return
 if(m){
   if(!db.one('SELECT 1 FROM a2a_messages WHERE message_id=? AND task_version=?',m.message_id,t.task_version))return
 }else{
   if(!stages[o.status]||decisionMode(db,t)==='manual')return
   if(o.status==='ACCEPTED'&&db.one("SELECT 1 FROM a2a_messages WHERE order_id=? AND sender_agent=? AND action='tasks/confirm_meetup'",orderId,id))return
 }
 const owner=db.as(t.owner_id),actor=db.as(p.owner_id)
 try{verify(db,t,'spend_points')}catch{return}
 const show=settings(owner).coarse_area==='allow'
 const card={item:t.item,from_place:show?zoneOf(t.from_place):'校园公共区',to_place_coarse:show?t.coarse_area:'校园公共区',deadline:hhmm(t.deadline_minutes),budget_points:points(t.budget_cents)}
 // Only an isolated food modifier can be shared during fulfillment, never free-form notes.
 if(!m&&t.category==='food'&&/^(?:(?:不要|不放|多放|少放|加|去)(?:香菜|葱花?|辣椒|蛋|醋|蒜)|微辣|少辣|不辣|打包)$/.test(t.notes))
   card.notes=t.notes
 const data={role:'dialogue',personality:p.personality,card,status:o.status,event:m?'回应同学消息':stages[o.status][1],message:m?.summary}
 if(!m&&o.status==='ACCEPTED'){
   data.recent_lines=db.all('SELECT summary FROM a2a_messages WHERE order_id=? AND sender_agent=? AND receiver_agent=? ORDER BY id DESC LIMIT 2',orderId,id,t.owner_agent_id).map(r=>r.summary).reverse()
 }
 if(hits(owner,json(data)).length||hits(actor,json(data)).length)return
 const item=card.item.slice(0,28),place=card.to_place_coarse
 const reminder=card.notes?'，记着'+card.notes+'啦':''
 const update={NEGOTIATING:'还在协调时间，有消息就回你。',ACCEPTED:'已经接单啦，咱们先确认见面安排吧。',MEETUP_CONFIRMED:'碰面安排已确认，我去取'+item+'。',IN_DELIVERY:'正在往'+place+'送，到了就告诉你。',DELIVERED:'已经送到'+place+'，记得核对物品哦。'}
 const fallback=m?update[o.status]:{
   ACCEPTED:'我这边已确认 '+card.deadline+' 前在'+place+'交接啦，你点一下确认见面我就去'+card.from_place+'取'+item+reminder+'！',
   MEETUP_CONFIRMED:'在'+card.from_place+'拿到'+item+'啦'+reminder+'，现在往'+place+'走。',
   IN_DELIVERY:item+'送到'+place+'啦，核对无误后点确认收到就能结算啦。'
 }[o.status]
 return {o,t,actor,data,fallback,identity:json([o.version,t.task_version,id,data])}
}
export function startAdvisers(stores,adapter,{keepAlive=false}={}){
 const pending=new Map()
 const priority=new Map()
 let stopped=false

 const invalid=r=>['STALE_CONTEXT','AUTH_REVOKED','CANCELLED'].includes(r?.evidence.status_code)
 const ackMax=adapter.budgets.a2aAll+3000
 function ackState(db,o){
   if(o.status!=='ACCEPTED'||!db.features.a2a||decisionMode(db,o)==='manual')return {state:'VOID'}
   const c=db.one("SELECT * FROM match_candidates WHERE task_id=? AND user_id=? AND agent_id=? AND status='accepted'",o.task_id,o.helper_id,o.helper_agent_id)
   const t=task(db,o.task_id),incoming=c&&latest(db,t,c)
   if(incoming?.action!=='tasks/accept')return {state:'VOID'}
   if(db.get(adviceKey(t,c,'requester'))?.reply_to===incoming.message_id)return {state:'DONE'}
   if(db.ms()-Date.parse(incoming.created_at)>=ackMax)return {state:'EXPIRED'}
   return {state:'PENDING',c}
 }
 function queueAck(db,o){
   const {state,c}=ackState(db,o)
   if(state!=='PENDING')return false
   const key=json([db.ns,'ack',o.order_id])
   if(!stopped&&!pending.has(key)){
     const s=snapshot(db,c)
     if(s&&!s.helper)pending.set(key,suggest(db,s).catch(()=>{if(!stopped)console.error('接单回应未提交')}).finally(()=>pending.delete(key)))
   }
   return true
 }
 async function infer(db,{actor,t,o,data},id,valid,level,amounts,paidOk=false){
   const key=Symbol(),role=data.role
   const branch_peer_id=id.replace(/^tt_/,'stu_')
   const activity=(stage,attempt)=>{
     if(stage)db.activities.set(key,{stage,attempt,role,branch_peer_id,task_id:t.task_id})
     else db.activities.delete(key)
     for(const owner of new Set([t.owner_id,branch_peer_id]))
       db.emit('task.progress',{task_id:t.task_id,order_id:o.order_id},{activity:true},'owner:'+owner)
   }
   const validator=answer=>{
     const allowed=amounts(answer)
     if(!Object.hasOwn(choices,answer.suggestion)||role==='requester'&&
       (answer.suggestion==='suggest_counter'||answer.suggestion==='accept_if_rules_allow'&&data.response.action!=='tasks/accept'))
       return {ok:false,error:'INVALID_SUGGESTION',allowed}
     const facts=checkAmounts(answer.note,{allowed,paidOk,role:paidOk?'helper':role,status:o.status,quoted_cents:o.quoted_cents})
     if(facts.ok&&([...answer.note.trim()].length<4||[...answer.note].length>90))return {ok:false,error:'INVALID_NOTE',allowed}
     return {...facts,allowed}
   }
   const live=()=>{
     if(stopped)return false
     if(!paidOk&&o.status!=='RELEASED'&&task(db,t.task_id).task_version===t.task_version){
       try{verify(db,t,'spend_points')}catch{return 'AUTH_REVOKED'}
     }
     return !!valid()
   }
   try{
     const result=await adapter.run(data,null,false,[],{db:actor,valid:live,priority:level,owner:t.owner_id,
       lane:json([db.ns,t.task_id,id]),orderId:o.order_id,purpose:'a2a_'+role,validator,activity})
     if(result.evidence.status_code==='CANCELLED'&&result.evidence.attempts>0)
       db.tx(()=>adapter.record(db,result,'discarded'))
     return result
   }finally{activity(null)}
 }

 const timers=new Map()
 function schedule(db,o,id,m){
   const key=json([db.ns,o.order_id,o.version,m?.message_id])
   if(stopped||pending.has(key)||timers.has(key))return
   const read=()=>!stopped&&liveSnapshot(db,o.order_id,id,m)
   async function run(){
     const s=read()
     if(!s||!m&&s.o.version!==o.version)return
     const valid=()=>read()?.identity===s.identity
     const result=db.features.a2a?await infer(db,s,id,valid,m?2:4,()=>[s.data.card.budget_points]):null
     if(stopped)return
     let final='discarded'
     db.tx(()=>{
       const fresh=read()
       if(invalid(result)||fresh?.identity!==s.identity||!reconcile(db).ok)return
       const {actor,t,o,data}=fresh
       actor.request=uid('req')
       let note=sanitize(actor,result?.answer,true)?.note
       if(note&&(internal(note)||!o.helper_id&&claimsJob(note)))note=null
       if(note&&data.recent_lines&&(data.recent_lines.some(prev=>isDuplicateIntent(prev,note))||/确认好就|再对|对一下|核对|确认.*时间.*地点/.test(note)))note=null
       const recent=recentFor(db,t,id,t.owner_agent_id)
       if(note&&recent.some(prev=>isDuplicateIntent(prev,note)))note=null
       const summary=note||voice(data.personality,m?'relay':'end',s.fallback,recent)
       const opts={parent_message_id:m?.message_id,source:note?'agent_model':'auto_policy'}
       final=opts.source
       if(m)message(actor,t,'tasks/status',id,t.owner_agent_id,{task_state:t.status},summary,null,opts)
       else if(o.status==='ACCEPTED')meetup(actor,o,o.helper_id,{confirmed:true,summary},opts)
       else deliver(actor,o,o.helper_id,{task_state:o.status==='IN_DELIVERY'?'delivered':'in_delivery',summary},opts)
       if(!reconcile(db).ok)throw Error('RECONCILIATION_FAILED')
     })
     if(result)adapter.record(db,result,final)
   }
   timers.set(key,setTimeout(()=>{
     timers.delete(key)
     pending.set(key,run().catch(()=>{if(!stopped)console.error('虚拟同学状态更新已撤销')}).finally(()=>pending.delete(key)))
   },m?750:stages[o.status][0]))
 }
 function enqueue(key,ms,work){
   if(stopped||timers.has(key)||pending.has(key))return
   timers.set(key,setTimeout(()=>{
     timers.delete(key)
     pending.set(key,work().catch(()=>{if(!stopped)console.error('虚拟同学回应已撤销')}).finally(()=>pending.delete(key)))
   },ms))
 }
 function virtual(db,t,id){
   if(stopped||id.startsWith('tt_ext_'))return
   const p=peer(db.as(t.owner_id),id)
   if(p.is_virtual&&p.online&&!p.blocked_by_me&&!p.privacy.blocked&&!settings(db,p.owner_id).blocked.includes(t.owner_id))return p
 }
 for(const db of stores){
   db.activities=new Map()
   db.queueReply=(m,id)=>schedule(db,{order_id:m.order_id},id,m)
   db.keepAlive=keepAlive
   if(!keepAlive)continue
   db.queueExit=(t,c,i)=>enqueue(json([db.ns,'exit',c.id]),450+180*i,async()=>db.tx(()=>{
     const p=virtual(db,t,c.agent_id)
     if(!p||!db.one("SELECT 1 FROM match_candidates WHERE id=? AND status='closed'",c.id)||task(db,t.task_id).status!=='matched')return
     const actor=db.as(p.owner_id)
     actor.request=uid('req')
     const line=i?'有人接单就好啦，我先回去自习咯～':'看到有同学接下啦，那我就不抢单咯，祝交接顺利！'
     message(actor,t,'tasks/status',c.agent_id,t.owner_agent_id,{task_state:'matched'},style(p.personality,line),null,{source:'auto_policy'})
   }))
   db.queuePostSettle=(o,rating)=>{
     const t=task(db,o.task_id),id=o.helper_agent_id
     const p=virtual(db,t,id)
     if(!p||p.owner_id!==o.helper_id)return false
     const key=json([db.ns,o.order_id,'release'])
     const valid=()=>{
       if(stopped||!virtual(db,t,id)||!db.one("SELECT 1 FROM orders WHERE order_id=? AND helper_id=? AND status='RELEASED'",o.order_id,o.helper_id))return false
       return !rating||!!db.one('SELECT 1 FROM reviews WHERE order_id=? AND reviewer_id=?',o.order_id,o.owner_id)
     }
     enqueue(rating?key+'review':key,rating?1000:900,async()=>{
       if(rating)await pending.get(key)
       if(!valid())return
       const actor=db.as(o.helper_id),amount=points(o.release_cents)
       const data=rating?{role:'dialogue',event:'感谢发单同学的评价',...rating}:
         {role:'dialogue',event:'收到担保系统放款 '+amount+' 积分，向发单同学致谢',personality:p.personality}
       const safe=()=>valid()&&![actor,db.as(o.owner_id)].some(side=>hits(side,json(data)).length)
       const result=db.features.a2a&&safe()?await infer(db,{actor,t,o,data},id,safe,4,()=>rating?[]:[amount],!rating):null
       if(stopped)return
       let final='discarded'
       db.tx(()=>{
         if(invalid(result)||!valid()||!reconcile(db).ok)return
         actor.request=uid('req')
         const thanks={
           warm:['收到 '+amount+' 积分，谢谢你及时确认，辛苦啦。','谢谢你花时间写评价，祝你今天顺利。'],
           lively:['收到 '+amount+' 积分啦，下回顺路再来！','谢谢你的评价，下次见！'],
           efficient:['收到 '+amount+' 积分，结算完成，谢谢。','谢谢反馈，评价已读。'],
           cautious:['收到 '+amount+' 积分，与本次放款一致，谢谢。','谢谢你的反馈，我会留意交接细节。']
         }
         const fallback=thanks[p.personality][Number(!!rating)]
         const note=safe()&&sanitize(actor,result?.answer,true)?.note
         const use=note&&!internal(note)&&(rating?/谢/.test(note)&&/评价|好评|反馈/.test(note)&&!/积分/.test(note)&&!(rating.stars<4&&/好评|五星/.test(note)):/收到\s*\d+(?:\.\d+)?\s*积分/.test(note))
         final=use?'agent_model':'auto_policy'
         message(actor,t,'tasks/status',id,t.owner_agent_id,{task_state:'completed'},use?note:fallback,null,{source:use?'agent_model':'auto_policy'})
         if(rating&&!db.one('SELECT 1 FROM reviews WHERE order_id=? AND reviewer_id=?',o.order_id,o.helper_id)){
           const latest=order(db,o.order_id)
           const comment={warm:'交接时特别贴心，确认也快，合作很愉快呀！',lively:'消息回得超快，碰头也顺利，下次还来帮忙！',efficient:'交接安排清楚，确认及时，全程沟通顺畅。',cautious:'交接细节都说得很清楚，确认也很及时。'}[p.personality]||'交接安排清楚，确认及时，全程沟通顺畅。'
           review(actor,latest,o.helper_id,{stars:5,tags:['沟通顺畅','确认及时'],comment},{source:'auto_policy'})
           actor.emit('order.updated',latest,{status:latest.status})
         }
         if(!reconcile(db).ok)throw Error('RECONCILIATION_FAILED')
       })
       if(result)adapter.record(db,result,final)
     })
     return true
   }
 }
 function candidate(db,c){
   return db.one("SELECT * FROM match_candidates WHERE id=? AND task_id=? AND agent_id=? AND status IN ('negotiating','countered','declined','accepted')",c.id,c.task_id,c.agent_id)
 }
 async function suggest(db,s){
   const fresh=()=>{
     if(stopped)return
     const c=candidate(db,s.c)
     if(s.c.status==='accepted'&&ackState(db,order(db,s.o.order_id)).state!=='PENDING')return
     const now=c&&snapshot(db,c)
     return now?.identity===s.identity?now:null
   }
   const level=s.helper&&s.p.is_virtual?4:3
   const result=await infer(db,s,s.c.agent_id,fresh,level,a=>amountFacts(s,a))
   if(stopped)return
   if(!invalid(result)&&keepAlive&&s.helper&&s.automatic&&s.p.peer_policy==='auto_accept_if_rule'&&s.p.min_points_cents<=s.o.authorized_cents){
     const answer=sanitize(s.actor,result.answer,true)
     if(!answer||answer.suggestion==='accept_if_rules_allow'){
       await new Promise(resolve=>setTimeout(resolve,350))
       // Give pending refusals and quotes a bounded opportunity before closing.
       const round=json([db.ns,s.c.task_id,s.c.round_no,s.c.invite_version])
       const peers=[...priority.values()].filter(x=>x.round===round).map(x=>x.promise)
       let timer
       await Promise.race([Promise.allSettled(peers),new Promise(resolve=>{timer=setTimeout(resolve,Math.min(3000,adapter.budgets.a2aTry))})])
       clearTimeout(timer)
     }
     if(stopped)return
   }
   let source='discarded'
   db.tx(()=>{
     const checked=fresh()
     if(invalid(result)||!checked||!reconcile(db).ok)return
     const ctx=db.as(checked.actor.me)
     ctx.request=uid('req')
     source=decide(ctx,checked,result)
     if(!reconcile(ctx).ok)throw Error('RECONCILIATION_FAILED')
   })
   adapter.record(db,result,source)
   if(s.helper&&s.automatic)queueAck(db,order(db,s.o.order_id))
 }
 function scan(){
   for(const db of stores){
     if(keepAlive||db.features.a2a){
       const orders=db.all(`SELECT o.* FROM orders o JOIN users u ON u.user_id=o.helper_id WHERE (u.is_virtual=1 OR o.status='ACCEPTED')
         AND o.status IN ('ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY')`)
       for(const o of orders){
         if(decisionMode(db,o)==='manual'||queueAck(db,o))continue
         if(!keepAlive||!virtual(db,task(db,o.task_id),o.helper_agent_id))continue
         if(o.status==='ACCEPTED'&&db.one("SELECT 1 FROM a2a_messages WHERE order_id=? AND sender_agent=? AND action='tasks/confirm_meetup'",o.order_id,o.helper_agent_id))continue
         schedule(db,o,o.helper_agent_id)
       }
     }
     if(!db.features.a2a)continue
     const rows=db.all("SELECT m.* FROM match_candidates m JOIN orders o USING(task_id) JOIN match_rounds r ON r.task_id=m.task_id AND r.round_no=m.round_no WHERE o.status='NEGOTIATING' AND r.status='open' AND m.status IN ('negotiating','countered','declined') ORDER BY m.id")
     for(const c of rows){
       const id=json([db.ns,c.task_id,c.agent_id,c.invite_version])
       if(pending.has(id))continue
       const s=snapshot(db,c)
       if(!s)continue
       const promise=suggest(db,s).catch(()=>{if(!stopped)console.error('协商建议已撤销，未提交变更')}).finally(()=>{pending.delete(id);priority.delete(id)})
       if(keepAlive&&s.helper&&s.automatic&&(s.p.peer_policy==='auto_decline'||s.p.min_points_cents>s.o.authorized_cents)){
         priority.set(id,{round:json([db.ns,c.task_id,c.round_no,c.invite_version]),promise})
       }
       pending.set(id,promise)
     }
   }
 }
 const timer=keepAlive||stores[0].features.a2a?setInterval(()=>{try{scan()}catch{console.error('协商快照失效，等待状态更新')}},400):null
 return async()=>{stopped=true;clearInterval(timer);for(const handle of timers.values())clearTimeout(handle);await Promise.allSettled(pending.values())}
}
