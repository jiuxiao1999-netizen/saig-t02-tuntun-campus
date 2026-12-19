import {points} from './common.js'
import {claimsExecution,claimsOrderFact} from './llm_adapter.js'
import {peerNames,protectedText,accountSummary} from './egress.js'
import {roomId,defaultRoom} from './rooms.js'
import {ensure,found,json,str,task,order,waiting,labels,version,object,minute} from './common.js'
import {windowFor} from './auth_gate.js'
import {cleanTitle,validPlace,style,normalize,extract,isEdit,inspectEdit,editPatch,missing,cardKeys,cardOf} from './task_parser.js'
import {peer} from './roster.js'
import {hits,audit,refusal,sanitizeForModel,filterOutbound,settings,forgetHistory} from './privacy.js'
import {price,pause} from './negotiation.js'
import {snapshot,localNavigation,campusIntent,campusAnswer} from './chat_campus.js'
import {branches} from './matching.js'
import {relay} from './a2a_agent.js'
import {receiptIntent,bareAck,personalTopic,activeOrders,clarifyOrders,progressReply,runnerIntent,runnerOffer,invitations,orderContext,modelOrders,verifiedProgress,independent,offer,saveAssistant,wallet} from './chat_orders.js'

import {journalFacts,verifiedNarrative} from './diary.js'
import {preferences,thisTime,hasOneOffQualifier,refusesMemory} from './preferences.js'
import {signal,learn,hints,personalize,growth} from './persona.js'
function priorNote(db,key){
 const last=db.one("SELECT content FROM chat_messages JOIN conversations USING(session_key) WHERE session_key=? AND id>history_floor AND role='user' ORDER BY id DESC",key)
 return thisTime(last?.content||'')
}
export function history(db,q){
 const sessions=db.all('SELECT r.label session_key,max(m.id) latest FROM chat_rooms r JOIN chat_messages m ON r.room_id=m.session_key WHERE r.owner_id=? GROUP BY r.room_id ORDER BY latest DESC',db.me)
 const label=q.session_key||sessions[0]?.session_key||defaultRoom(db)
 const key=roomId(db,label)
 const messages=db.all('SELECT id,? session_key,role,content,created_at,source FROM chat_messages WHERE session_key=? ORDER BY id',label,key)
 return {sessions,session_key:label,messages,order_id:key?db.get('order:'+key):null}
}
const recallRequest=s=>/老样子|照旧|和上次一样/.test(s)&&!isEdit(s)
const manual=/^(?:请|先|帮我|直接|把|给我){0,3}(?:出|打开|展开|显示|展示|生成)(?:任务|确认)?卡片?(?:.{0,8}(?:填|改|编辑)|[！。!]*$)/
const acknowledge=/^(?:好[呀的哒]?|收到[了啦]?|知道了|行|嗯+|哈哈+|谢谢[啦你]?|[？?]|那你推荐个)[呀哦吧。！!~～\s]*$/
const smallTalk=/你是谁|天气|冷不冷|热不热|想想.*吃|吃.*还是|推荐.*吃|怎么做|做法|有什么区别|怎么学|怎么写|为什么.*(?:会|是)|如何|原理|是什么|什么意思|建议|讲(?:个|讲)|笑话|安慰|打打气|穿搭|翻译|作文|写(?:个|首|一)|推荐|科普|解释|^(?:你好|嗨|早安|晚安|在吗|谢谢)/
const taskLanguage=/(?:带|捎|买|借|拿|取|送|打印|代购|跑腿|代办|下单|委托|帮忙|求助|任务卡|整理成卡片|来一份|想吃|想喝)/
const meetingQuestion=/在哪[里儿边]?(?:碰头|见面|交接)/
const recallSlots=[
 ['deadline','时间',/几点|几时|啥时候|什么时候|时刻|截止|最晚|最迟|时限|多晚/],
 ['to_place','送到',/送(?:到|去|往|至)?哪|去哪|往哪[里儿边]?送|哪儿(?!取|买|拿|领)|交接点|交货点|送达点|收货点|终点|目的地|地点|位置|送到什么地方|碰头点/],
 ['from_place','取件点',/从哪|食堂|哪[里儿边]?(?:买|取|领|拿)|取(?:件|货|餐)点|购买点|起点|出发点/],
 ['item','物品',/东西|何物|品名|餐名|餐品|物品|菜名|饮料|(?:带|买|捎|拿|取|点|吃|喝|要|送|搞|弄|整|做)(?:的|了|一?[个杯碗份件])?是?(?:什么|啥子?|哪个|哪样|哪款|哪种|哪杯|哪份)/],
 ['fee_cents','跑腿费',/积分|报酬|跑腿费|多少钱|预算|多少分/],
 ['notes','备注',/口味|备注|要求|忌口/]
]
// A topic change takes precedence over conversational fillers like “来着”.
// Only recall a task if both the reference and its object are recognizable.
// Only an errand reference gives an otherwise unqualified 时间 a draft meaning.
const taskClock=/(?:截止|最晚|最迟|送达|送到|送抵|交货|取餐|取货|取件|配送|交接|碰头|约定|要求|什么|啥|哪个|具体)的?时间/
const routeCue=/取[件餐货送]|送[到达往抵餐]|交接|碰头|交货|配送|跑腿|截止|最晚|最迟|这单|订单|草稿/
const bareClock=/(?:^|[^\p{L}]|[和及与跟的下个了定说讲谈报]|还有|商量|核对|确认|看看|查查)时间/u
const routeFields=text=>recallSlots.slice(1).filter(([, ,pattern])=>pattern.test(text)).length
const draftTime=(text,fields=routeFields(text))=>taskClock.test(text)||bareClock.test(text)||fields>0&&text.includes('时间')
const clockComparison=text=>/时差|时区|夏令时|当地时间|国际日期变更线|时间[^？?。！]{0,10}(?:快|慢|早|晚|相差|差)(?:多久|多少|几)/.test(text)||
 /时间.*时间/s.test(text)&&/比|差|快|慢|早|晚|换算/.test(text)
const generalQuestion=(text,fields=routeFields(text))=>fields<2&&(clockComparison(text)||!routeCue.test(text)&&
 (/相差|几个小时|换算|多少公里/.test(text)||text.includes('时间')&&!draftTime(text,fields)&&!draftEdit.test(text)))||
 /翻译|译成|谚语|成语|俗语|海拔|定律|原理|定义|概念|百科|读音|怎么说|怎么读|什么意思|换个话题|紧张|难过|心情|陪我聊|聊聊|科普/.test(text)||
 /外语|物理|数学|地理|化学|生物学|历史课|气压|惯性|法语|英语/.test(text)&&/来着|哪|几|什么|啥|多少|怎么|说说|如何|[?？]/.test(text)
const draftObject=/这单|那单|草稿|任务卡|带饭|跑腿|取送|取货|交货|送抵|订单|互助|需求|刚才说的事/
const draftEdit=/改成|改为|换成|改到|换到|改去|改送|改给|改价|变更为|调整为|加到|调到|推迟|提前/
const draftQuestion=/[?？吗呢]|(?:再说|讲|报|核对|确认)一?下|几点|几时|哪里|在哪|从哪|哪儿|哪样|哪款|哪种|哪杯|哪份|哪个|什么|啥|多少/
const itemQuestion=/(?:让你|托你|帮我|刚才|前面|之前)[^？?。！]{0,8}(?:捎|带|买|点|拿|取)(?:(?:的|了)?是?(?:啥|什么|哪款|哪种|哪杯|哪份|哪样)|(?:的|了)是?(?:饮料|饮品|吃的|喝的|餐|饭|菜|面|粥|奶茶|豆浆|点心|东西|物品))/
// Decide the writable field from the owner's words, before seeing model slots.
function clockAdjustment(text,now){
 const s=text.normalize('NFKC').replace(/\s/g,'')
 if(clockComparison(s)||smallTalk.test(s)||personalTopic(s)||independent.test(s)||/别改|不要改|不用改|不变|照旧/.test(s))return
 const change=/改|换|调|推迟|推后|延后|提前|[往向靠][前后]|顺延|挪|放宽/.test(s)
 const field=/时间|时刻|截止|时限|最[早晚迟]|送到|送达|交接/.test(s)
 if(!change&&!field)return
 const parsed=extract(s,now)
 if(Object.keys(parsed).some(k=>k!=='deadline')||/备注|口味|预算|积分|跑腿费|改买|换买|改带|另加|多加|少加/.test(s))return
 if(parsed.deadline&&change)return {deadline:parsed.deadline}
 const relative=/一点|一些|一会儿?|点儿|(?:点|:\d\d)(?:还是|或)|(?:[往向靠][前后][\u4e00-\u9fa5]{0,3}|推迟|推后|延后|提前|顺延|[早晚迟快慢推调挪移延放拖提改换])(?:点|些|会儿?)/.test(s)
 if(!parsed.deadline&&(relative||/(?:改|换|调)(?:成|到|为|得)?(?:再|稍微?)?[早晚迟][吧呀哈呢。!?]*$/.test(s)))
   return {question:'原草稿先不动，想把时间改到几点几分？'}
}
function draftRecall(draft,text){
 if(!draft||generalQuestion(text)||draftEdit.test(text)||independent.test(text))return
 const checking=draftQuestion.test(text)
 const item=checking&&itemQuestion.test(text)
 const meeting=meetingQuestion.test(text)
 const asked=recallSlots.filter(([key, ,pattern])=>pattern.test(text)||key==='deadline'&&draftTime(text)||key==='item'&&item||key==='to_place'&&meeting)
 const prior=/刚(?:才|刚|说|跟)|之前|前面|先前|方才|原定|前头|原来|说过|上次|商量|定的|说的|托你|让你|来着|复述|重复一遍/.test(text)
 // Checking several fields is a read even without a reference to a prior turn.
 if(!prior&&!item&&!meeting&&!(checking&&asked.length>=2))return
 if(!asked.length&&!draftObject.test(text))return
 const overview=/完整需求|全部需求|所有要求|刚才说的事|整个草稿|完整草稿|复述|重复一遍|刚(?:才|刚)?(?:托你|跟你说|让你)|来着[？?。]*$/.test(text)
 const multi=asked.length>=2||!asked.length
 const parts=(overview||multi?recallSlots:asked).map(([key,name])=>{
   const value=key==='fee_cents'?draft[key]?draft[key]/100+' 积分':'积分待补':draft[key]||'待补'
   return name+value
 })
 if(parts.length)return '草稿里写的是'+parts.join('，')+'。'
}
function taskRequest(text,parsed){
 if(personalTopic(text)||smallTalk.test(text))return false
 if(/(?:吗|呢|[?？])$/.test(text)&&!/(帮|能否|能不能|可不可以|麻烦|可以.*带)/.test(text))return false
 return taskLanguage.test(text)||!!parsed.item&&text.replace(parsed.from_place||'','').replace(/[\s，,。！!]/g,'').startsWith(parsed.item)
}
const resetChat=/^(?:请|帮我|麻烦|先)*(?:忘掉刚才(?:的(?:话|对话|聊天))?|清除(?:当前)?对话|开启新对话)[吧。！!\s]*$/
const localHistory='（相关问题已在本地处理）'
function replayHistory(db,prior,purpose,draft){
 const casual=purpose==='chat_casual'
 const slots=casual&&draft?[draft.item,draft.from_place,draft.to_place,draft.deadline,draft.notes].filter(Boolean):[]
 const containsDraft=s=>slots.length&&(slots.some(v=>s.includes(v))||draftObject.test(s)||/积分|送到|取件点|交接点|食堂|取餐点|跑腿费|预算/.test(s))
 const rows=[],names=peerNames(db)
 let budget=3000,users=0,previous,localTurn=false
 for(const m of prior){
   if(m.payload_json||m.source==='system_receipt'){
     if(casual&&m.payload_json&&/"order_id"/.test(m.payload_json))localTurn=true
     continue
   }
   if(!['user','assistant'].includes(m.role)||
      /^(?:相关偏好已清除。|相关记忆已清除。)$/.test(m.content)||resetChat.test(m.content))continue
   if(previous===m.content)continue
   previous=m.content
   if(m.role==='assistant')localTurn=['credit_local','privacy_local'].includes(m.source)||
     casual&&(claimsOrderFact(m.content)||/担保|协商中|冻结|积分|接单|放款|已送达|派发|单号|询问.*位|争议锁定/.test(m.content))
   const safe=localTurn||containsDraft(m.content)||casual&&accountSummary(m.content)||protectedText(m.content,names)?localHistory:m.content
   if(m.role==='user')localTurn=false
   const sanitized=sanitizeForModel(db,{text:safe}).text
   // A local-only sentence was never a refusal by the assistant.
   const text=m.role==='assistant'&&sanitized===refusal?localHistory:sanitized
   if(!text)continue
   if(text.length>budget||m.role==='user'&&++users>10)break
   budget-=text.length+1
   const role=m.role==='assistant'?'model':'user'
   if(rows[0]?.role===role)rows[0].text=text+'\n'+rows[0].text
   else rows.unshift({role,text})
 }
 // A window can start with an orphaned answer when a long message used up the budget.
 if(rows[0]?.role==='model')rows.shift()
 return rows.map(({role,text})=>({role,parts:[{text:json(role==='user'?{text}:{reply:text})}]}))
}
export async function prepareChat(db,b,adapter){
 ensure(str(b.text,1500)&&(!b.session_key||str(b.session_key,128)))
 const key=roomId(db,b.session_key||defaultRoom(db),true),state=orderContext(db,b,key),{draftTask}=state
 // Register the first turn too, so a privacy change during inference invalidates it.
 db.run('INSERT OR IGNORE INTO conversations(session_key) VALUES(?)',key)
 const c=db.one('SELECT * FROM conversations WHERE session_key=?',key)
 const personality=peer(db,db.tt).personality
 // A task draft copied from an older chat card cannot bypass that room's forget boundary.
 const binding=draftTask&&db.get('draft:'+draftTask.task_id)
 const reusable=!binding?.key||binding.key===key&&(!binding.proposal||binding.proposal>c.history_floor)
 let draft=c.draft_json?JSON.parse(c.draft_json):draftTask&&reusable?cardOf(draftTask):null
 if(state.bound&&!draftTask&&!draft?.separate)draft=null
 if(draft&&/^饭\s*从$/.test(draft.item))draft.item='带饭'
 const prior=db.all('SELECT id,role,content,source,payload_json FROM chat_messages WHERE session_key=? AND id>? ORDER BY id DESC LIMIT 20',key,c.history_floor)
 const turn=b.text.trim()
 const receipt=!state.paymentVeto&&(!state.life||['query_progress','release_escrow'].includes(state.life))&&
   receiptIntent(turn,prior[0]?.role==='assistant'&&prior[0].source==='rules'?prior[0].content:null)
 const life=receipt?'release_escrow':state.life
 const requested=/(?:问问|催一下|催催|告诉|转告|提醒)(?:对面|对方|接单|同学|小鱼|他|她)|(?:跟|给|向|替我)(?:对面|对方|接单|同学|小鱼|他|她)说/.test(turn)
 const forward=(requested||b.agent_room===true&&!b.invitation_id&&!/到哪一步|查进度|订单状态|订单进度|为什么找/.test(turn))&&
   !/私聊|保密|(?:不要|别|不用|禁止)(?:再|帮我)?(?:转达|问|催|说|告诉|转告|提醒|发)/.test(turn)&&
   (!life||life==='query_progress')&&!bareAck.test(turn)&&!state.paymentVeto&&!state.hasId&&
   !draftEdit.test(turn)&&!clockAdjustment(turn,db.clock().minutes)&&!/约在|改去|改送|换个|取消|暂停|恢复|申诉|争议|仲裁|收货|收到|放款|结算|改价|还价|加价|改时间|(?:改|换|调).{0,10}(?:点|积分|时间|分钟|预算|价格)|分享位置|发位置|约见|确认见面|钱包|余额|评价/.test(turn)
 if(forward){
   const target=state.active.find(x=>x.order_id===state.bound)||(!state.bound&&state.select())
   if(target&&['NEGOTIATING','ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED'].includes(target.status)){
     const taskRow=task(db,target.task_id)
     return {key,personality,revision:c.revision,tv:taskRow.task_version,tid:target.task_id,quote:target.version,draft,
       purpose:'chat_order',forward:true,explicit:true,flags:hits(db,turn)}
   }
 }
 const edit=inspectEdit(turn,draft||{})
 const fieldEdit=!life&&!state.unrelated&&!independent.test(turn)&&!smallTalk.test(turn)&&
   !!(edit.question||Object.keys(edit.patch).length)
 const clockEdit=(draft?!state.hasId:state.active.length>0)&&!life&&!state.unrelated&&clockAdjustment(turn,db.clock().minutes)
 const personal=!clockEdit&&!state.hasId&&!life&&(generalQuestion(turn)||state.unrelated||personalTopic(turn)&&!(state.bound&&isEdit(turn)&&/截止时间|取餐点|交接点|预算|跑腿费/.test(turn)))
 const recall=draft&&clockEdit?clockEdit.question:state.hasId||state.explicit&&life?null:draftRecall(draft,turn)
 // Use the same invitation language at routing time and when preparing the confirmation.
 const invitation=!personal&&!life&&(runnerIntent(turn)||/邀请/.test(turn))&&
   invitations(db).some(o=>!b.invitation_id||b.invitation_id===o.order_id)
 const newRoute=/从.+(?:带|取|买|捎).+到.+积分/.test(turn)
 const editingOrder=!draft&&state.active.length&&!smallTalk.test(turn)&&(clockEdit||!newRoute&&(fieldEdit||isEdit(turn)&&
   /取餐|取件|预算|积分|报酬|酬劳|费用|多给|少给|餐具|筷子|备注|餐品|菜品|口味|忌口|打包|跑腿|确认|地点|交接|碰头|见面|碰面|截止|分钟|小时|刻钟|时间|点|送到|送去|送至|改去|改到|换到|门口|食堂|订单|这单|那单|H\d{4,}|\d:\d/i.test(turn)))
 const orderQuery=receipt||!(draft&&clockEdit)&&!personal&&!recall&&!invitation&&(state.hasId||!independent.test(turn))&&!!(
   life||state.hasId||state.explicit||/订单|报价|别加价|还价|分享位置|发位置|约见|确认见面/.test(turn)||
   editingOrder||bareAck.test(turn)&&(!draft||state.active.length>1)||!draft&&state.active.length&&recallRequest(turn))
 const followDraft=draft&&(!/[?？]|什么|多少|为什么|怎么|如何|谁|哪里|哪个|来着|复述|几时|多高|多久|有多/.test(turn)||
   draftObject.test(turn)||recallSlots.some(([, ,pattern])=>pattern.test(turn))||draft.item&&turn.includes(draft.item))
 const draftQuery=!personal&&!orderQuery&&!invitation&&!!(clockEdit||recall||!smallTalk.test(turn)&&
   (followDraft||recallRequest(turn)||manual.test(turn)||taskRequest(turn,extract(turn,db.clock().minutes))))
 const purpose=invitation?'chat_invitation':orderQuery?'chat_order':draftQuery?'chat_draft':'chat_casual'
 const focus=orderQuery?state.select():null
 const selected=focus?task(db,focus.task_id):!orderQuery?draftTask:null
 const ctx={key,personality,revision:c.revision,tv:selected?.task_version,tid:selected?.task_id,quote:orderQuery?focus?.version:null,draft,
   last:prior[0]?.content,active:state.active.length,explicit:orderQuery&&state.explicit,bound:state.bound,flags:hits(db,b.text),
   purpose,life,receipt,pause:state.pause,paymentVeto:state.paymentVeto,hasId:state.hasId,progress:state.progress,ambiguous:state.ambiguous,choices:state.choices,recall,clockEdit,
   fieldEdit,edit:focus&&fieldEdit?inspectEdit(turn,cardOf(selected)):edit}
 if(resetChat.test(b.text.trim()))return {...ctx,reset:true}
 // Resolve the refusal and any independent instruction on another order locally.
 if(ctx.paymentVeto)return ctx
 // Lifecycle decisions need only this utterance and the selected public snapshot.
 const history=orderQuery&&(life||state.hasId)?[]:replayHistory(db,prior,purpose,draft)
 ctx.turns=1+history.filter(m=>m.role==='user').length
 const nav=localNavigation(b.text)
 if(nav&&!ctx.flags.some(x=>!['private','contact'].includes(x)))ctx.flags=[]
 if(ctx.flags.length||/分享位置|发位置|约见|确认见面/.test(b.text))return ctx
 const change=signal(b.text.trim())
 if(change)return {...ctx,change}
 if(adapter.disabled||adapter.provider==='offline_rules')return ctx
 const valid=()=>db.sessionValid?.()!==false&&db.one('SELECT revision FROM conversations WHERE session_key=?',key)?.revision===ctx.revision
 const topic=recall||state.progress?null:campusIntent(turn)||(life==='query_wallet'?'wallet':null)
 if(topic){
   if(topic==='diaries'){
     const facts=journalFacts(db)
     if(!facts)return ctx
     const journal=await adapter.run(facts,null,false,[],{db,valid,purpose:'diary',persona:personality})
     if(adapter.setResult(journal))adapter.broadcast()
     return {...ctx,journal,facts}
   }
   // Compound reputation queries may only send the generic query class.
   const rank=topic==='peers'&&/带饭|顺路|靠谱/.test(b.text)
   if(!rank)return ctx
   const text=/带饭/.test(b.text)?'查询带饭同学的口碑':'查询顺路同学的口碑'
   const classifier=await adapter.run({text},null,false,[],{db,valid,purpose:'campus_intent'})
   if(adapter.setResult(classifier))adapter.broadcast()
   const classified=campusIntent('',classifier.answer)
   classifier.evidence.purpose='campus_intent'
   classifier.evidence.intent_verified=classified===topic
   return {...ctx,classifier,classified:classified===topic?classified:null}
 }
 // An escrow request needs no recipient wording, including "打给" which can
 // otherwise combine with unrelated numeric examples in the system instruction.
 const input=orderQuery&&life==='release_escrow'?'核对本次收货与积分结算条件，未经主人确认不得执行。':b.text
 const data=sanitizeForModel(db,{text:input,personality})
 const hintsNow=hints(db)
 if(hintsNow)data.style_hints=hintsNow
 const clean=text=>sanitizeForModel(db,{text:text||''}).text
 if(orderQuery&&!['no_action','clarify_action'].includes(life))Object.assign(data,modelOrders(state.active,focus,life))
 if(invitation){
   data.invitations=invitations(db).filter(o=>!b.invitation_id||b.invitation_id===o.order_id).slice(0,3).map(o=>({order_id:o.order_id,fee_points:points(o.authorized_cents)}))
 }
 if(draftQuery){
   data.preferences=preferences(db,b.text,draft).map(m=>({key:clean(m.key),value:clean(m.value)}))
   if(draft){
     data.draft={title:clean(draft.item),deadline_time:draft.deadline||null,fee_points:draft.fee_cents/100||null,notes:clean(draft.notes)}
     if(settings(db).coarse_area==='allow')Object.assign(data.draft,{from_place:clean(draft.from_place),to_place:clean(draft.to_place)})
   }
 }
 // Validate before consuming any model fields. Retry inside the original gate and deadline.
 // Retain only the kind of rejected claim. No rejected text or model slots
 // may reach the response, history, or a second request.
 let rejectedStatus=false
 const outputGuard=reply=>{
   const diagnostic={}
   if(filterOutbound(db,reply.trim(),'assistant',true,diagnostic)===refusal){
     rejectedStatus=diagnostic.rule_id==='location'&&claimsOrderFact(reply)
     return diagnostic.stage?diagnostic:{stage:'output',rule_id:'refusal',sub_rule_id:'refusal.literal'}
   }
 }
 const model=await adapter.run(data,null,false,history,{db,valid,purpose,outputGuard})
 // Transport health survives a stale-room rollback. User evidence commits only with the turn.
 if(adapter.setResult(model))adapter.broadcast()
 return {...ctx,model,rejectedStatus}
}
const questions={item:'需要带什么',from_place:'从哪里取',to_place:'在哪里交接',deadline:'最晚几点送到',fee_cents:'跑腿费一般是 4～8 积分，你想给多少积分'}
const plainMeal=d=>/^(?:带饭|带午饭|午饭|午餐|带午餐|饭|餐)$/.test(d.item)
function followup(d,miss,text){
 if(!miss.length)return '看看取送信息和积分对不对，确认后再授权。'
 if(/推荐|[？?]|哈哈/.test(text)&&plainMeal(d))return '想吃点热的可以选二食堂黄焖鸡米饭，赶时间也可以试试热干面。你更想吃哪种？'
 if(acknowledge.test(text)&&plainMeal(d))return '那先留着草稿。想好菜名和预算，直接告诉我就行，比如“二食堂黄焖鸡，给 7 积分”。'
 const q=miss.map(k=>questions[k])
 if(d.from_place==='食堂')q.unshift('想选一食堂还是二食堂')
 if(plainMeal(d))q.splice(1,0,'具体想吃什么菜')
 return (acknowledge.test(text)?'那我先帮你留着草稿。':'')+q.join('，')+'？'
}
function chips(db,answer,d){
 const candidates=Array.isArray(answer?.quick_replies)?answer.quick_replies.slice(0,6):[]
 const safe=candidates.filter(x=>str(x,36)&&!hits(db,x).length&&!/卡片|授权|放款|取消|确认收货|批准|同意|转账|还价|加价|暂停|恢复|继续找|派发/.test(x))
 const defaults=[]
 if(plainMeal(d))defaults.push((d.from_place==='食堂'?'二食堂':d.from_place)+'热干面'+(d.fee_cents?'':'，给6积分'))
 if(!d.fee_cents)defaults.push('给 6 积分')
 if(!d.from_place)defaults.push('从二食堂取')
 if(!d.to_place)defaults.push('送到图书馆门口')
 if(!d.deadline)defaults.push('12:30 前')
 return [...new Set([...safe,...defaults])].filter(x=>!hits(db,x).length).slice(0,2).concat('展开卡片手动填')
}
function modelPatch(db,answer){
 const s=answer?.slots
 const raw=object(s)?{item:s.title,from_place:s.from_place,to_place:s.to_place,deadline:s.deadline_time,notes:s.notes}:answer?.card
 const patch={}
 if(!object(raw))return patch
 for(const k of ['item','from_place','to_place','deadline','notes']){
   const v=raw[k]
   if(!str(v)||hits(db,v).length||v.includes('[区域已隐藏]')||v===refusal)continue
   if(k==='deadline'&&minute(v)<0||k.endsWith('place')&&!validPlace(v))continue
   const value=k==='item'?cleanTitle(v):v.trim()
   if(value)patch[k]=value
 }
 return patch
}
// Match the noun at the end of a request or extracted item, irrespective of
// how the request starts. Preserve its original quantity on a direct purchase.
const supply=/(?:[零一二两三四五六七八九十几\d]+)?(?:根|双|把|支|个|包|张|份|副|套|盒|袋)?(?:筷子|一次性筷子?|木筷|勺子|汤勺|叉子|刀叉|吸管|餐具|纸巾|餐巾纸|面巾纸|湿巾|擦手纸|牙签|一次性手套|手套|打包盒|餐盒|打包袋|塑料袋|袋子)(?=[吧呀哈啦哦啊呢了嘛吗\s。！!，,~～]*$)/
const supplyName=value=>value?.match(supply)?.[0]
const replaceMain=/改成|改为|换成|换买|改买|(?:不要|不买).*了|另开|新建|再下(?:一|个)?单|新订单/
function refine(text,draft,parsed,patch,answer,assigned){
 const base=independent.test(text)?{}:{...draft}
 const data={...base}
 // A field replacement or price correction cannot authorize unrelated model slots.
 if(draft&&!independent.test(text)&&(/地点[定改设]在/.test(text)||parsed.fee_cents||assigned))
   return normalize({...data,...parsed,...(parsed.item?{category:undefined}:{})})
 if(!acknowledge.test(text)&&!manual.test(text)){
   // Prefer semantic slots. Restore only the more precise original public stop
   // locally when the provider saw a redacted name. No model can set a fee.
   const checking=draftQuestion.test(text)&&!draftEdit.test(text)
   for(const field of ['item','from_place','to_place','deadline','notes']){
     // Neither a parsed question fragment nor a model guess is a correction.
     if(checking&&field!=='notes'&&base[field])continue
     const local=parsed[field],semantic=patch[field]
     if(field.endsWith('place')){
       if(local&&validPlace(local)&&(!semantic||local.startsWith(semantic)))data[field]=local
       else if(semantic&&(!base[field]?.startsWith(semantic)||text.includes(semantic)))data[field]=semantic
     }else if(semantic||local)data[field]=semantic||local
   }
   if(parsed.fee_cents)data.fee_cents=parsed.fee_cents
   else if(draft&&/^\s*\d{1,2}(\.\d{1,2})?\s*$/.test(text)&&!draft.fee_cents&&Number(answer?.slots?.fee_points)===Number(text))data.fee_cents=Math.round(Number(text)*100)
 }
 return normalize({...data,category:undefined})
}
function casual(text){
 if(/冷笑话|打打气/.test(text))return '学累了就先歇五分钟吧。高数课上，函数为什么不敢撒谎？因为一说谎就露出破绽，连极限都圆不回来。'
 if(/你是谁|天气|冷不冷|热不热/.test(text))return '我是豚豚，陪你聊校园生活，也能帮你找顺路的同学。我看不到实时气温，出门前可以先瞄一眼天气预报。'
 if(/吃|推荐/.test(text))return '赶时间的话，我会选二食堂的热干面。要是想吃完顺便散散步，梅园也不错。你中午赶课吗？'
 if(acknowledge.test(text))return '嗯嗯，有需要再叫我就好。'
 return '我是豚豚，今天想聊点什么？'
}
export function chat(db,b,ctx,adapter){
 const {key,personality,model}=ctx
 ensure(db.one('SELECT revision FROM conversations JOIN chat_rooms ON room_id=session_key WHERE session_key=? AND owner_id=?',key,db.me)?.revision===ctx.revision,'TASK_VERSION_STALE')
 const t=ctx.tid?task(db,ctx.tid):null,o=t?.active_order_id?order(db,t.active_order_id):null
 if(t){version(t,o,b);ensure(t.task_version===ctx.tv,'TASK_VERSION_STALE')}
 ensure(!o||ctx.quote===o.version,'TASK_VERSION_STALE')
 const inference=model||ctx.classifier||ctx.journal
 const text=b.text.trim(),now=db.clock().minutes,answer=model?.answer,suggestion=modelPatch(db,answer)
 const ephemeral=hasOneOffQualifier(b.text)
 const parsed=extract(text,now,ctx.edit),wantsForm=manual.test(text)
 const localNote=db.features?.memory&&thisTime(text)
 const ack=bareAck.test(text),settled=o?.status==='RELEASED'&&ctx.life==='release_escrow'
 const recall=ctx.recall
 if(ctx.draft){
   if(/^加(?:个|一份|一颗)?(?:蛋|鸡蛋|卤蛋|煎蛋)[呀吧。！!]*$/.test(text))parsed.notes=text
   if(/^[\p{L}\d]{1,20}(?:门口|[东南西北]门|公共取餐点|交接点)$/u.test(text)&&!/(?:取|从|在|到|去|送|带|帮|买)/.test(text)){
     parsed.to_place=text
     delete parsed.from_place
   }
 }
 // A complete, standalone request can start a separate draft even with an open order.
 const standalone=!ctx.draft&&!ctx.explicit&&/^(?:请|麻烦)?(?:帮我)?从.+(?:带|取|买|捎)/.test(text)&&
   parsed.item&&parsed.from_place&&parsed.to_place&&parsed.deadline&&parsed.fee_cents
 const supplied=supplyName(text)||supplyName(parsed.item)||supplyName(suggestion.item)
 const supplement=supplied&&(!ctx.fieldEdit||text.includes(supplied))&&ctx.draft?.item&&!supplyName(ctx.draft.item)&&!replaceMain.test(text)
 const fresh=!supplement&&ctx.purpose!=='chat_casual'&&!ctx.hasId&&!!(independent.test(text)||standalone)&&!smallTalk.test(text)
 const orderTurn=ctx.purpose==='chat_order'
 const life=ack||recall||!orderTurn?null:ctx.life
 const claim=answer?.reply&&claimsOrderFact(answer.reply)
 const topic=ctx.paymentVeto||ctx.clockEdit||ack||settled||recall||ctx.progress?null:ctx.classified||campusIntent(text,orderTurn||claim?null:answer)||(life==='query_wallet'?'wallet':null)
 const editing=!!o&&!fresh&&!ctx.draft&&(ctx.clockEdit||ctx.fieldEdit||isEdit(text)||['modify_task','modify_active_order'].includes(answer?.intent)||recallRequest(text))
 const question=ctx.fieldEdit&&!fresh&&!topic&&!recall&&(ctx.draft||editing&&waiting(o))&&ctx.edit.question
 const progress=life==='query_progress'
 const modelDraft=['create_or_refine_draft','new_task'].includes(answer?.intent)
 const chatOnly=acknowledge.test(text)||smallTalk.test(text)||['chitchat_or_clarify','chat'].includes(answer?.intent)
 const create=fresh||wantsForm||!!ctx.draft||!ack&&taskRequest(text,parsed)&&
   (modelDraft||!!parsed.item||!answer&&taskLanguage.test(text))
 let action_card,quick_replies,nav_chips,preview,show_task_card=false
 let intent='chat',reply='',task_card,diff,auth_card,effects=[],blocked=false,draft=ctx.draft
 const inferenceBlocked=['EGRESS_BLOCKED','PRIVACY_BLOCKED'].includes(inference?.evidence.error_detail)
 const flags=ctx.flags||[]
 const reject=/别加价|拒绝还价|不加价|不涨价|原价继续|不接受加价/.test(text)
 // Recheck cardinality after inference. A second order may have opened during the call.
 const candidates=orderTurn&&!ctx.explicit&&!fresh?activeOrders(db):[]
 const clarify=orderTurn&&!topic&&!fresh&&!ctx.explicit&&(ctx.ambiguous||candidates.length>1)
 const proposal=!flags.length&&!inferenceBlocked&&!topic&&!ack&&!settled&&!recall&&ctx.purpose==='chat_invitation'&&runnerOffer(db,b,answer)
 if(flags.includes('other_wallet')){
   audit(db,flags,'model');intent='privacy_blocked';blocked=true
   reply='只能查看本人的互助虚拟积分，不能查询或透露他人账户余额。'
 }else if(inferenceBlocked&&ctx.rejectedStatus&&!flags.length&&inference.evidence.stage==='output'&&
   inference.evidence.error_detail==='PRIVACY_BLOCKED'&&(ctx.active||o)){
   // Keep the provider veto and audit. Answer only from the owner's ledger.
   intent='query_progress'
   reply=verifiedProgress(db,text,o)
 }else if(inferenceBlocked){
   intent='privacy_blocked';blocked=true;reply=refusal
 }else if(ctx.forward&&!flags.length){
   const result=relay(db,t,o,text,b.branch)
   reply=result.reply
   blocked=!!result.blocked
   if(result.effect)effects.push(result.effect)
 }else if(ctx.change){
   intent='style'
   reply=growth(db).enabled?'收到，你可以在「我的」里查看或调整表达习惯。':'成长已关闭，未保存新的表达习惯。'
 }else if(ctx.reset){
   intent='clear_history';draft=null;reply='已开启新对话，之前的聊天不会带到后面。'
 }else if(ctx.paymentVeto&&life==='no_action'&&!flags.length){
   intent='question'
   reply='暂不放款。担保积分要等你核对订单并确认收货放款后才会划转。'
   if(clarify)reply+=clarifyOrders(db,candidates.length>1?candidates:ctx.choices)
 }else if(clarify&&flags.length===1&&flags[0]==='safety'&&candidates.length>1&&/打款|付款|转账/.test(text)){
   // No transfer or outbound request. Only offer the owner's order selector.
   audit(db,flags,'model')
   blocked=true
   intent='privacy_blocked'
   reply='不支持私下付款。'+clarifyOrders(db,candidates)
 }else if(clarify&&!flags.length){
   intent='question'
   reply=clarifyOrders(db,candidates.length>1?candidates:ctx.choices)
 }else if(ctx.receipt&&!flags.length&&o){
   intent='release_escrow'
   ;({reply,action_card}=offer(db,o,intent,text,true))
 }else if(proposal){
   intent='respond_invitation'
   ;({reply,action_card}=proposal)
 }else if(!flags.length&&o?.helper_id&&/分享位置|发位置|约见|确认见面/.test(text)&&!/(别|不|禁止)/.test(text)){
   const kind=/约见|确认见面/.test(text)?'meetup':'share_location'
   if(settings(db).coarse_area==='locked')reply='交接区域已锁定。'
   else if(!['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status))reply='这笔订单目前无需交接授权。'
   else{
     intent='request_authorization'
     const window=windowFor(db,t)
     auth_card={kind,task_version:t.task_version,grantee_agent_id:o.helper_agent_id,expires_at:window[kind],requires_confirmation:true,
       scope:{fields:kind==='meetup'?['coarse_area','time']:['coarse_area'],amount_cents:0,coarse_area:t.coarse_area,time:window.meeting_time,purpose:kind==='meetup'?'约定交接时间与区域':'仅分享交接区域'}}
     reply='请核对接收方与授权范围。'
   }
 }else if(flags.length){
   audit(db,flags,'model');intent='privacy_blocked';blocked=true;reply=refusal
 }else if(question){
   intent='clarify_edit'
   reply=question
   // Retain the draft, but do not leave its previous spend proposal usable.
   if(ctx.draft&&db.get('proposal:'+key))db.set('proposal:'+key,null)
 }else if(recall){
   reply=recall
 }else if(ack){
   if(draft){
     intent='new_task'
     task_card={...draft,missing:missing(draft,now),status:'draft'}
     reply=followup(draft,task_card.missing,text)
   }else if(ctx.active>1){
     intent='question';reply='有几笔互助还在进行，你指的是哪一笔？请带上单号。'
   }else if(o&&['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status)){
     intent='question';reply='你已经拿到这单的物品了吗？收到后请说“确认收货”，再核对放款信息。'
   }else if(o&&(waiting(o)||['DELIVERED','DISPUTED','RELEASED'].includes(o.status))){
     intent=o.status==='DELIVERED'?'release_escrow':'question'
     ;({reply,action_card}=offer(db,o,'release_escrow',text))
   }else reply=casual(text)
 }else if(settled){
   intent='question';reply=o.order_id+' 已结算完成，已放款 '+o.release_cents/100+' 积分，不会重复扣款。'
 }else if(topic){
   intent='query_'+topic
   ;({reply,nav_chips,preview}=campusAnswer(topic,text,snapshot(db)))
   if(topic==='memory'&&/以后都这样/.test(text)){
     const note=draft?.notes||priorNote(db,key)
     if(note&&!hits(db,note).length)nav_chips[0].value=note
     else {reply='想把哪一项作为以后的偏好？请说清具体内容再保存。';nav_chips=[]}
   }
 }else if(ctx.explicit&&!o){
   intent='question';reply='没有找到这个单号，请核对一下。'
 }else if(life==='no_action'||life==='clarify_action'){
   intent='question'
   reply=life==='no_action'?'已保持原状，没有执行操作。':'有几项不同的操作，请先告诉我想办哪一项。'
 }else if(life&&!['query_progress','control'].includes(life)&&!fresh&&!reject){
   intent=life
   ;({reply,action_card}=offer(db,o,life,text))
 }else if(recallRequest(text)&&!waiting(o||{})){
   const m=preferences(db,text,draft)[0]
   intent='new_task'
   if(m){
     draft=normalize({item:m.key,notes:m.value})
     task_card={...draft,missing:missing(draft,now),status:'draft',from_memory:true}
     reply='找到了你允许使用的偏好。请重新确认取送地点、时间和积分。'
   }else {draft=null;reply='没有可用的偏好，请告诉我这次想要什么。'}
 }else if(o&&reject){
   intent='reject_price'
   if(o.quoted_cents){
     const current=price(db,o,{decision:'reject',quoted_cents:o.quoted_cents})
     const msg=db.one("SELECT receiver_agent,summary FROM a2a_messages WHERE order_id=? AND action='tasks/reject' AND sender_agent=? ORDER BY id DESC",o.order_id,db.tt)
     effects.push({type:'a2a_message_sent',action:'tasks/reject',to:msg.receiver_agent,summary:msg.summary,order_id:o.order_id})
     reply=current.frozen_cents?'预算还是 '+current.frozen_cents/100+' 积分，其他同学可以继续回应。':'无人接单，积分已退回。'
   }else reply='暂时没有待处理的还价。'
 }else if(o&&life==='control'&&typeof ctx.pause==='boolean'){
   intent='pause_or_cancel'
   const on=ctx.pause
   if(!waiting(o))reply='这单已不在派发中。'
   else{
     const changed=!!(t.paused_at||t.pending_change)!==on
     if(changed)pause(db,t,on)
     reply=on?'已暂停派发。':changed?'已恢复协商。':'还在正常派发，继续找同学。'
   }
 }else if(o&&progress&&!fresh){
   intent='question'
   reply=progressReply(db,o,text,branches(db,t).length)
   if(waiting(o))nav_chips=[{action:'negotiation',label:'查看实时协商',value:o.order_id}]
 }else if(editing&&waiting(o)&&ctx.clockEdit?.question){
   // Do not create, replace or clear a pending proposal on an imprecise request.
   intent='modify_task'
   reply='这单先保持原状，想把截止时间改到几点几分？'
 }else if(editing&&waiting(o)){
   intent='modify_task'
   const card=cardOf(t),patch=editPatch(text,card,db.clock().minutes,suggestion,ctx.edit)
   diff=cardKeys.filter(k=>patch[k]!=null&&patch[k]!==card[k]&&typeof patch[k]===typeof card[k]&&!hits(db,patch[k]).length).map(field=>({field,before:card[field],after:patch[field]}))
   if(!ctx.bound&&!ctx.explicit){
     reply=diff.length?'请核对这笔订单和改动，确认后才会生效。':'想改哪一项？请告诉我具体的新值。'
   }else if(diff.length){
     if(ephemeral&&diff.some(d=>d.field==='notes'))db.set('draft:'+t.task_id,{...db.get('draft:'+t.task_id),temporary:true,ephemeral_note:true})
     db.run('UPDATE tasks SET pending_change=? WHERE task_id=?',json(diff),t.task_id)
     db.emit('task.card.updated',t,{pending:true},'owner:'+db.me)
     reply='请确认以下变化。确认前会暂停冲突操作。'
   }else{
     if(t.pending_change)db.run("UPDATE tasks SET pending_change='[]' WHERE task_id=?",t.task_id)
     reply='请说清要改的字段和新值。未执行变更。'+(t.pending_change?'派发仍暂停，可在互助页继续寻找。':'')
   }
 }else if(editing){
   intent='question';reply='这单现在是'+labels[o.status]+'，已不能修改派发条件。'
 }else if(!o&&(progress||life==='control'||reject)){
   intent='question';reply='目前没有匹配的在途订单。'
 }else if(ctx.purpose==='chat_casual'||!fresh&&(personalTopic(text)||smallTalk.test(text)&&!acknowledge.test(text))){
   reply=casual(text)
 }else if(create&&(!ctx.active||fresh||ctx.draft)&&(!o||fresh||ctx.draft||!o.frozen_cents)){
   intent='new_task'
   const keep=ctx.draft&&!fresh&&(chatOnly&&!modelDraft&&!Object.keys(parsed).length||wantsForm)
   if(ctx.clockEdit?.deadline){
     draft={...draft,deadline:ctx.clockEdit.deadline}
   }else if(supplement){
     // Even a neutral response or a failed call must preserve the main item.
     const notes=[...new Set([draft.notes,text.includes(supplied)?text:supplied].filter(Boolean))]
     draft={...draft,notes:notes.join('，').slice(0,120)}
   }else if(!keep){
     if(supplied&&text.includes(supplied)&&(!parsed.item||supplyName(parsed.item))){
       parsed.item=supplied
       // The generic extractor can read 改成买… as the destination.
       if(parsed.to_place?.includes(supplied))delete parsed.to_place
       if(draft?.item&&parsed.notes?.includes(draft.item))delete parsed.notes
       if(modelDraft&&(!suggestion.item||supplyName(suggestion.item)))suggestion.item=supplied
     }
     draft=refine(text,draft,parsed,modelDraft?suggestion:{},answer,ctx.fieldEdit)
   }
   if(localNote&&!supplement&&!ctx.clockEdit){
     // A separate topping survives a seasoning change within this draft only.
     const prior=!fresh&&ctx.draft?.notes?.split('，').filter(n=>/^加(?:个|一份|一颗)?(?:鸡蛋|卤蛋|煎蛋|芝士|火腿|牛肉)$/.test(n))
     draft.notes=prior?.length&&/^(?:不要|不放|少放|多放|去)(?:香菜|葱花?|辣椒?|蒜|醋)$/.test(localNote)?
       [...prior,localNote].join('，'):localNote
   }
   if(ctx.draft?.separate||fresh&&ctx.bound)draft.separate=true
   const miss=missing(draft,now)
   task_card={...draft,missing:miss,status:'draft'}
   reply=wantsForm?'卡片展开了，填好后再核对。':keep&&smallTalk.test(text)?casual(text):followup(draft,miss,text)
 }else reply=casual(text)
 if(task_card){
   show_task_card=wantsForm||!task_card.missing.length||!!task_card.deadline&&task_card.missing.length===1&&task_card.missing[0]==='deadline'
   if(!show_task_card)quick_replies=chips(db,answer,task_card)
 }
 if(task_card||diff?.length){
   const proposal=task_card||{...cardOf(t),...Object.fromEntries(diff.map(d=>[d.field,d.after]))}
   const expiry=proposal.deadline?windowFor(db,task_card?{}:t,minute(proposal.deadline)).spend_points:null
   auth_card={kind:'spend_points',expires_at:expiry,amount_cents:proposal.fee_cents,grantee_agent_id:db.tt,purpose:'互助跑腿费',requires_confirmation:true}
 }
 // Direct model prose never goes through the offline personality prefix.
 // Invalid claims of execution or stale balances are not successful answers.
 const prose=answer?.reply?.trim()
 const {stage,rule_id,sub_rule_id}=inference?.evidence||{}
 const diagnostic=stage?{stage,rule_id,sub_rule_id}:{}
 let source=blocked?'privacy_local':topic?(['my_credit','peers','nearby'].includes(topic)?'credit_local':'privacy_local'):
   model?.evidence.error_code?'fallback':'rules'
 if(topic==='diaries'&&!blocked){
   const facts=journalFacts(db)
   if(facts)source='rules'
   const story=ctx.journal&&json(facts)===json(ctx.facts)&&verifiedNarrative(db,ctx.journal.answer?.reply,facts)
   if(story){reply=story;source='model'}
 }
 const untrue=prose&&(claim||modelDraft&&life&&!task_card||
   claimsExecution(prose)||
   intent==='release_escrow'&&o&&waiting(o)&&!/(?:没|未|尚|还在|暂|不能|无法)/.test(prose)||
   intent==='query_wallet'&&Object.values(wallet(db)).some(n=>!prose.includes(String(n/100))))
 if(localNote&&task_card)reply='这次按“'+localNote+'”处理，长期偏好保持不变。'+reply
 // Progress, order selection and action cards always use the same local facts as the UI.
 const authoritative=question||clarify||progress&&!fresh||recall||ctx.clockEdit||orderTurn&&!fresh&&!topic&&!task_card
 if(!blocked&&(authoritative||inferenceBlocked&&ctx.rejectedStatus))source='rules'
 if(claim&&!blocked&&!authoritative&&!topic&&!proposal&&!ack){
   source='rules'
   reply=verifiedProgress(db,text,o)
 }
 const localDecision=authoritative||recallRequest(text)&&!task_card&&!o||
   localNote&&task_card&&(!prose?.includes(localNote)||suggestion.notes&&suggestion.notes!==localNote)||
   settled||ack&&(!draft||!['chitchat_or_clarify','chat'].includes(answer?.intent))
 if(!localDecision&&!topic&&!proposal&&prose&&!blocked&&!untrue&&prose!==ctx.last&&!(ctx.explicit&&!o)&&!(!o&&ctx.active>1&&life&&!topic)){
   const filtered=filterOutbound(db,prose,'assistant',true,diagnostic)
   if(filtered===refusal){
     blocked=true
     if(!diagnostic.stage)Object.assign(diagnostic,{stage:'output',rule_id:'refusal',sub_rule_id:'refusal.literal'})
   }
   reply=filtered
   source=filtered===refusal?'privacy_local':model.evidence.repaired?'model_repaired':'model'
 }else if(!blocked){
   reply=style(personality,reply)
   if(reply===ctx.last&&task_card)reply=style(personality,'不着急，'+(task_card.missing.length?'你也可以直接选下面的建议，或展开卡片自己填。':'卡片还在这里，想调整哪一项？'))
 }
 if(source==='rules'&&!blocked&&!action_card&&reply.includes('请说“确认收货”'))quick_replies=['确认收货']
 if(reply===refusal){action_card=undefined;quick_replies=undefined}
 db.run('UPDATE conversations SET conversation_id=?,draft_json=?,revision=revision+1 WHERE session_key=?','rest-'+Math.min(10,ctx.turns||1),draft?json(draft):null,key)
 const mid=db.run("INSERT INTO chat_messages(session_key,role,content,created_at) VALUES(?,'user',?,?)",key,text,db.now()).lastInsertRowid
 if(!blocked){
   const suggested=db.get('quick_options:'+key,[])
   learn(db,ctx.change,mid,b.quick_reply===true&&suggested.includes(text))
   if(quick_replies?.length||suggested.length)db.set('quick_options:'+key,quick_replies||[])
   reply=personalize(db,reply)
 }
 const messageId=saveAssistant(db,key,reply,action_card,source)
 // A veto also applies to a reviewed draft when no new task card is emitted.
 // Persist one boolean, never the protected text, and retain its proposal/version.
 if(!fresh&&ctx.draft&&refusesMemory(text)){
   const proposed=db.get('proposal:'+key)
   if(proposed)db.set('temporary:'+key,proposed)
   if(t?.status==='draft'){
     const link=db.get('draft:'+t.task_id)
     if(!link?.key||link.key===key)db.set('draft:'+t.task_id,{...link,temporary:true,ephemeral_note:true})
   }
 }
 if(task_card){
   auth_card.proposal_id=messageId
   const temporary=ephemeral||hasOneOffQualifier(task_card.notes)
   const keepTemporary=ctx.draft&&!fresh&&db.get('temporary:'+key)
   db.set('temporary:'+key,temporary||keepTemporary?messageId:null)
   db.set('proposal:'+key,messageId)
   // An already reviewed task can only be submitted again after reviewing the new card.
   if(t?.status==='draft'&&!fresh&&!db.get('draft:'+t.task_id))db.set('draft:'+t.task_id,{key,proposal:null})
 }
 if(ctx.reset)forgetHistory(db,{room:key,clearDraft:true})
 for(const [role,content] of [['user',text],['assistant',reply]]){
   db.run('INSERT INTO private_messages(owner_id,task_id,role,content,created_at) VALUES(?,?,?,?,?)',db.me,t?.task_id??null,role,content,db.now())
 }
 db.emit('chat.message',t||{},{intent},'owner:'+db.me)
 const evidence=inference?.evidence??{mode:'offline_rules',error_code:null,error_detail:null,attempts:0,history_count:0}
 if(source==='privacy_local'){
   if(!diagnostic.stage){
     const details={}
     if(blocked)hits(db,text,{details})
     const id=blocked?flags[0]||'relay':topic
     Object.assign(diagnostic,{stage:blocked?'input':'topic',rule_id:id,sub_rule_id:details[id]||id+'.local'})
   }
   Object.assign(evidence,diagnostic,{status_code:blocked?'PRIVACY_BLOCKED':'RULE_REQUIRED'})
 }else if(source==='model'||source==='model_repaired')evidence.reply_source='agent_model'
 if(inference)adapter.record(db,inference,source)
 // Local decisions have no model call. Keep the last diagnostic with the owner's state.
 const agent_llm=adapter.recordAgent(db,inference,source,diagnostic.stage&&source!=='model'&&source!=='model_repaired'?diagnostic:null)
 // A deadline can elapse before the first provider slot, including a legacy 1 ms cap.
 if(inference&&!inference.evidence.attempts&&inference.evidence.error_code!=='TIMEOUT')inference.evidence.error_code=null
 const tool_proposals=task_card?[{tool:'propose_task_card',card:task_card}]:diff?.length?[{tool:'propose_task_patch',diff}]:[]
 return {reply,assistant_text:reply,intent,effects,...(topic==='memory'?{memory_message_id:mid}:{}),task_card,show_task_card,quick_replies,action_card,nav_chips,preview,diff,change_paused:!!(diff?.length&&(ctx.bound||ctx.explicit)),auth_card,tool_proposals,blocked,session_key:b.session_key||defaultRoom(db),
   llm_mode:inference?.mode??'offline_rules',error_code:inference?.evidence.error_code??null,llm_status:adapter.status().llm_status,reply_source:source,agent_llm,
   evidence,
   ...(o?{order_id:o.order_id,task_id:t.task_id,task_version:t.task_version,branches:branches(db,t),frozen_cents:order(db,o.order_id).frozen_cents}:{})}
}
