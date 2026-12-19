import {hash,ensure,found,json,str} from './common.js'
import {hits,protect,forgetHistory,guard} from './privacy.js'
import {category} from './task_parser.js'

const food=new Set(['food','item','饮食','偏好','tea','coffee','fruit'])
export const enabled=db=>!!db.one('SELECT enabled FROM memory_settings WHERE owner_id=?',db.me)?.enabled
const available=enabled
const cutoff=(db,note)=>'forget:'+db.me+':'+hash(note)
function forget(db,old){
 // Never allow a deleted preference to return through a previously completed order.
 db.set(cutoff(db,old.value),db.one('SELECT coalesce(max(rowid),0) n FROM orders WHERE owner_id=?',db.me).n)
 protect(db,'memory-'+old.id,'')
 for(const v of new Set([old.value,old.key])){
   db.run("UPDATE chat_messages SET payload_json=NULL WHERE session_key IN (SELECT room_id FROM chat_rooms WHERE owner_id=?) AND instr(payload_json,?)>0",db.me,v)
   db.run("UPDATE chat_messages SET content='相关偏好已清除。' WHERE session_key IN (SELECT room_id FROM chat_rooms WHERE owner_id=?) AND role='assistant' AND instr(content,?)>0",db.me,v)
   db.run("UPDATE private_messages SET content='相关偏好已清除。' WHERE owner_id=? AND role='assistant' AND instr(content,?)>0",db.me,v)
   db.run("UPDATE idempotency_requests SET response_json=? WHERE session_actor=? AND path='/api/chat' AND instr(response_json,?)>0",json({ok:true,data:{reply:'相关记忆已清除。',intent:'chat',llm_mode:'offline_rules',reply_source:'rules',evidence:{mode:'offline_rules',attempts:0,error_code:null}}}),'owner:'+db.me,v)
 }
}
export function memory(db,method,b,config=false){
 const v2=db.features?.memory
 if(method==='GET')return {enabled:available(db),version:v2?2:1,memories:db.all("SELECT * FROM memories WHERE owner_id=? AND (? OR status<>'candidate') ORDER BY id DESC",db.me,+!!v2)}
 const old=b.id!=null?found(db.one('SELECT * FROM memories WHERE owner_id=? AND id=?',db.me,b.id)):null
 const remove=method==='DELETE'||b.action==='ignore'
 if(config){
   ensure(typeof b.enabled==='boolean')
   db.run('UPDATE memory_settings SET enabled=? WHERE owner_id=?',+b.enabled,db.me)
   db.set('learn_after:'+db.me,db.one('SELECT coalesce(max(rowid),0) n FROM orders WHERE owner_id=?',db.me).n)
 }else if(remove){
   ensure(old)
   db.run('DELETE FROM memories WHERE id=? AND owner_id=?',old.id,db.me)
   forget(db,old)
 }else{
   ensure(method==='POST'?!old:!!old)
   const {key,value,category='food'}={...old,...b}
   ensure(str(key,40)&&str(value,120)&&str(category,30))
   if(!old||old.key!==key||old.value!==value||old.category!==category){
     guard(db,key+value)
     ensure(!hits(db,category).some(k=>k!=='private')&&!oneOff(value),'PRIVACY_FIELD_BLOCKED')
     if(old)forget(db,old)
   }
   const confirm=b.action==='confirm'||b.status==='confirmed'
   if(b.enabled!=null)ensure([true,false,1,0].includes(b.enabled))
   const status=old?.status==='candidate'&&!confirm?'candidate':
     b.action==='pause'||b.status==='paused'||b.enabled===false||b.enabled===0?'paused':
     confirm||b.action==='resume'||b.enabled||!old?'confirmed':old.status
   const at=db.now(),on=+(status==='confirmed')
   if(old){
     db.run('UPDATE memories SET key=?,value=?,category=?,status=?,enabled=?,confirmed_at=?,updated_at=? WHERE owner_id=? AND id=?',
       key,value,category,status,on,on?at:old.confirmed_at,at,db.me,old.id)
   }else{
     const chat=v2&&b.source==='chat_explicit'
     if(chat)ensure(db.one("SELECT 1 FROM chat_messages m JOIN chat_rooms r ON r.room_id=m.session_key JOIN conversations c ON c.session_key=m.session_key WHERE m.id=? AND r.owner_id=? AND m.role='user' AND m.id>c.history_floor",b.message_id??-1,db.me),'APPROVAL_STALE')
     b.id=db.run('INSERT INTO memories(owner_id,category,key,value,status,enabled,updated_at,source,evidence,confirmed_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
       db.me,category,key,value,status,on,at,chat?'chat_explicit':'owner_form',chat?json([Number(b.message_id)]):null,on?at:null).lastInsertRowid
   }
   protect(db,'memory-'+b.id,food.has(category)?'':value)
 }
 forgetHistory(db,{clearDraft:true})
 db.emit(remove?'memory.deleted':'memory.updated',{},{id:b.id},'owner:'+db.me)
 return {id:b.id,enabled:available(db),deleted:remove}
}
// Test the original request before stripping modifiers or accepting model-suggested notes.
const compact=s=>String(s??'').normalize('NFKC').replace(/[\s\p{Cf}]/gu,'')
const singleUse=/(?:今|明)(?:天|日|儿|晚|早|晨|夜|中午|午|下午)|(?:这|本|此)(?:一|个|一次)?(?:单子?|笔|次|回|趟|顿|餐|份|碗|杯|盒|袋|批|盘|回合)|仅(?:这|此|本|限)|只(?:这|此|本)|就(?:这|今)|单次|临时|暂时|先(?:按|不|少|多)|眼下|待会|一会儿/
const mealLimit=/(?:只|仅)?限(?:于)?(?:当[餐顿次天日]|本[餐顿单次日碗杯份]|这一?[餐顿单次趟回笔]|[早午晚中][餐饭]|夜宵|今日|今天)/
const expires=/(?:过后|之后|吃完|喝完|用完|本单后|今天后)(?:就|即|后|自动|马上|直接){0,3}(?:作废|失效|不算|清掉|取消)/
const declineMemory=/(?:不用|不要|别|无需|无须|不必|毋须|毋庸|切勿|不许|禁止|不想|莫)[^,。!?\n;]{0,10}(?:记住?|记下|保存|记录|写入|写进|留存|存|放进|放入|加入|列入|纳入|归入)/
const veto=s=>declineMemory.test(s)||expires.test(s)
export const refusesMemory=raw=>veto(compact(raw))
export function hasOneOffQualifier(raw){
 const s=compact(raw)
 return singleUse.test(s)||mealLimit.test(s)||veto(s)
}
export const oneOff=hasOneOffQualifier

// Compose a preference from an operation and a food/utensil noun. Compounds
// such as 芝麻酱, 陈醋 or 海鲜辣椒油 share the head noun, not a phrase list.
const action='(?:不要放|不要加|不加|不放|不吃|不要|不用|不带|不配|免放|去掉|多放|少放|多加|少加|加点|多点|少点|多给|少给|多配|少配|多|少|去|无|免|不|加)'
const head='(?:香菜|葱花?|姜|蒜|辣椒|辣|胡椒|花椒|糖|盐|油|醋|酱|汁|粉|料|麻|椒|菜|冰|奶|水|茶|蜜|柠檬|葱段|芝麻|花生|豆|葱末|蒜末|味精|芥末|孜然|酥|酸|汤|蛋|肉|肠|米饭|面|餐具|刀叉|筷子|勺子?|吸管|叉子|纸巾|开水)'
const ingredient=new RegExp('^'+action+'[\\p{Script=Han}]{0,10}'+head+'$','u')
// A food order can contain an unfamiliar short ingredient, e.g. a regional
// topping. Do not accept a free-form sentence as the ingredient.
const modifier=/^(?:少放|多放|多加|少加|不要|不放|不加|不吃|免放?|去|微|特)(\p{Script=Han}{1,6})$/u
const notIngredient=/记|留存|保存|写入|请求|主人|喜欢|隐私|习惯|备注|派发|暂停|恢复|取消|结算|付款|下单|确认|收货|等待|告诉|马上|现在|带|购买|要求|帮|授权|想|请|我要|什么|怎么|同意|继续|事情|这个|有点|这边|不要再|以后|可以|需要|工作|手机|现金|午饭前|今天|加价|推荐|随便|提取|去掉|打包费|不要了/
const taste=/^(?:[带配](?:餐具|筷子|勺子|吸管|叉子|纸巾)|清淡|[微中重特超正常偏全半轻]+(?:辣|麻|甜|咸|酸|糖|冰|热|烫)|常温|温热|热的|凉的|冰的|加热|少油少盐|多放一点辣|餐具另装|酱料分装)$/
const unsafeNote=/[零〇一二两三四五六七八九十百千万]|时间|分钟|小时|早上|中午|下午|晚上|明天|点钟|截止|学校|校区|食堂|餐厅|操场|图书馆|广场|教学|路口|门|楼|宿|室|栋|路|街|送到|送去|交给|送往|位置|校内|积分|元钱|费用|钱|价格|金额|报酬|同学|老师|姓名|名字|称呼|先生|女士|私聊|电话|联系|地址|密码|账号|码|转给|通知|给他|给她|帮我|学号|社团|球场|大厦|小区|座位|在|园|馆|店|号|送|的.+|[姓叫某]/
function normalizeNote(raw){
 if(hasOneOffQualifier(raw))return
 const v=compact(raw).replace(/^(?:请|麻烦|口味[：:]?|备注[：:]?)+/,'').replace(/(?:就行|即可|吧|呀|啦|谢谢|[!。,.，])+$/,'')
 if(!/^\p{Script=Han}{2,16}$/u.test(v)||unsafeNote.test(v))return
 if(ingredient.test(v)||taste.test(v))return v
 const noun=v.match(modifier)?.[1]
 if(noun&&!notIngredient.test(v)&&!/[的了吧吗呢呀啊他她你我]|(?:应该|别再|不再|东西|到达)/.test(noun))return v
}
export function thisTime(text){
 for(const clause of compact(text).split(/[，,。.!?！；;、]/)){
   // Local extraction only. The original, unstripped sentence determines eligibility.
   const part=clause.replace(/^(?:我想要|我|给我|口味|备注|请|麻烦|帮我|就是|想要|还是|只要|这次要|只|就|仅|先按|:)+/,'')
   const raw=part.replace(singleUse,'').replace(/^(?:请|要|按|还是|就|仅|先|只|这杯|这份)+/,'')
   const note=normalizeNote(raw)
   if(note)return note
   const match=raw.match(/(?:少油|少盐|清淡|少冰|少糖|无糖|不要辣|不辣|不吃辣|免辣|少辣|微辣|中辣|特辣|(?:少放|不放|不要|不吃|多放|加点)(?:香菜|辣椒|葱花?|蒜|糖|盐))/)
   if(match)return match[0]
 }
}
export function preferences(db,text,draft){
 if(!available(db))return []
 const rows=db.all("SELECT key,value,category FROM memories WHERE owner_id=? AND enabled=1 AND status='confirmed' AND scope='long_term' ORDER BY updated_at DESC,id DESC",db.me)
   .filter(m=>food.has(m.category)&&!hits(db,m.key+m.value).length)
 if(!db.features?.memory)return rows.slice(0,3)
 const kind=category(text.replace(/图书馆/g,'')),focus=kind==='other'?draft?.category:kind
 const clue=thisTime(text)
 const relevant=m=>{
   if(text.includes(m.key))return 4
   if(draft?.item?.includes(m.key)&&focus===draft.category)return 3
   if(/老样子|照旧|和上次一样|平时.*(?:吃|喝)/.test(text))return 2
   const item=category(m.key),preference=item==='other'?m.category:item
   if(['tea','coffee','fruit'].includes(focus))return Number(focus===preference)
   if(['tea','coffee','fruit'].includes(preference))return 0
   return Number(focus==='food'||/带个?饭|想吃|带午饭|带晚饭|吃点|口味/.test(text))
 }
 const group=v=>v?.match(/辣|葱|蒜|香菜|糖|盐|醋|油|酱|冰|麻|温|烫|餐具|筷子/)?.[0]
 return rows.filter(m=>relevant(m)&&(!group(clue)||group(m.value)!==group(clue)||m.value===clue)).sort((a,b)=>relevant(b)-relevant(a)).slice(0,3)
}
// Legacy drafts may predate the sticky flag. Check only the linked owner's proposal,
// never an unrelated room or a message behind the forget boundary.
function temporaryOrder(u,t){
 const link=u.get('draft:'+t.task_id)
 if(hasOneOffQualifier(t.notes)||link?.ephemeral_note||link?.temporary)return true
 if(link?.key&&link.proposal){
   const row=u.one(`SELECT m.content FROM chat_messages m JOIN conversations c USING(session_key)
     JOIN chat_rooms r ON r.room_id=m.session_key WHERE r.owner_id=? AND m.session_key=?
     AND m.id>c.history_floor AND m.id<? AND m.role='user' ORDER BY m.id DESC LIMIT 1`,u.me,link.key,link.proposal)
   if(hasOneOffQualifier(row?.content))return true
 }
 return false
}
export function inferPreference(db,t){
 const u=db.as(t.owner_id)
 if(!u.features?.memory||!available(u)||!['food','tea','coffee','fruit'].includes(t.category)||temporaryOrder(u,t))return
 const note=normalizeNote(t.notes)
 if(!note||hits(u,t.notes+t.item).length||hits(u,note).length)return
 if(u.one("SELECT 1 FROM users WHERE namespace=? AND length(display_name)>0 AND instr(?,display_name)>0",u.ns,note))return
 if(u.one("SELECT 1 FROM memories WHERE owner_id=? AND value=?",u.me,note))return
 const floor=Math.max(u.get(cutoff(u,note),0),u.get('learn_after:'+u.me,0))
 const ids=[]
 for(const row of u.all(`SELECT o.order_id,t.task_id,t.notes FROM orders o JOIN tasks t USING(task_id)
   WHERE o.owner_id=? AND o.status='RELEASED' AND o.rowid>? AND t.category=? AND t.notes<>''
   ORDER BY o.rowid DESC`,u.me,floor,t.category)){
   if(normalizeNote(row.notes)===note&&!hits(u,row.notes).length&&!temporaryOrder(u,row))ids.push(row)
   if(ids.length===2)break
 }
 if(ids.length!==2)return
 const r=u.run("INSERT INTO memories(owner_id,category,key,value,status,source,enabled,updated_at,evidence) VALUES(?,?,'饮食',?,'candidate','order_inferred',0,?,?)",u.me,t.category,note,u.now(),json(ids.map(x=>x.order_id)))
 u.emit('memory.updated',{},{id:r.lastInsertRowid,candidate:true},'owner:'+u.me)
}
