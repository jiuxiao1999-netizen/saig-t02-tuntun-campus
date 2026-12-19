import {ensure,json} from './common.js'
import {forgetHistory,settings,hits} from './privacy.js'
import {roomId} from './rooms.js'
import {style} from './task_parser.js'

// Presentation only. No amounts, permission scopes or business actions are interpreted here.
const allowed={length:['short','normal'],tone:['soft','plain'],suggest:['ask_first','offer_options']}
function safe(db,key,v){
 if(key==='address')return typeof v==='string'&&/^[\p{L}]{1,8}$/u.test(v)&&!hits(db,v).length&&!/授权|确认|放款|订单|积分|已[经收]|付款|转给|主人/.test(v)
 return allowed[key]?.includes(v)
}
export function growth(db){
 const row=db.one('SELECT * FROM persona_growth WHERE namespace=? AND owner_id=?',db.ns,db.me)
 const available=!!db.features?.growth
 const traits=Object.fromEntries(Object.entries(JSON.parse(row?.traits_json||'{}')).filter(([k,v])=>safe(db,k,v)))
 return {available,enabled:available&&row?.enabled!==0,traits,evidence:JSON.parse(row?.evidence_json||'[]'),updated_at:row?.updated_at??null}
}
function store(db,g){
 db.run('INSERT OR REPLACE INTO persona_growth(namespace,owner_id,enabled,traits_json,evidence_json,updated_at) VALUES(?,?,?,?,?,?)',
   db.ns,db.me,+g.enabled,json(g.traits),json(g.evidence.slice(-20)),db.now())
 db.emit('system.resync',{},{resource:'persona'},'owner:'+db.me)
}
export const proactiveEnabled=db=>!!db.features?.proactive&&db.get('proactive:'+db.me,true)
export function configure(db,b){
 if(b.proactive_enabled!=null){
   ensure(typeof b.proactive_enabled==='boolean')
   db.set('proactive:'+db.me,b.proactive_enabled)
 }
 if(b.reset_growth||b.growth_enabled!=null){
   const g=growth(db)
   if(b.growth_enabled!=null){ensure(typeof b.growth_enabled==='boolean');g.enabled=b.growth_enabled}
   if(b.reset_growth){g.traits={};g.evidence=[]}
   db.set('quick:'+db.me,0)
   store(db,g)
   forgetHistory(db)
 }
}
export function signal(text){
 const name=text.match(/^(?:以后|请|你可以)*(?:叫我|称呼我)([\p{L}]{1,8})[。！!]*$/u)
 if(name)return ['address',name[1],'主人指定称呼']
 if(/^(?:请|以后|说话|回答|说)*(?:简短点|简短一点|短点|别啰嗦|简洁点)[吧。！!]*$/.test(text))return ['length','short','主人希望简短回答']
 if(/^(?:请|以后|说话|回答)*(?:详细点|正常长度)[吧。！!]*$/.test(text))return ['length','normal','主人恢复正常篇幅']
 if(/^(?:请|以后|语气|说话)*(?:温柔点|柔和点|温柔一点)[吧。！!]*$/.test(text))return ['tone','soft','主人希望语气柔和']
 if(/^(?:请|以后|语气|说话)*(?:直接点|平实点)[吧。！!]*$/.test(text))return ['tone','plain','主人希望直说']
 if(/^(?:请|以后)*(?:多给我几个选项|给我选项)[吧。！!]*$/.test(text))return ['suggest','offer_options','主人希望多给选项']
 if(/^(?:请|以后)*(?:先问我再建议|先问问我)[吧。！!]*$/.test(text))return ['suggest','ask_first','主人希望先问再建议']
}
export function learn(db,change,mid,quick){
 const g=growth(db)
 if(!g.enabled)return
 const key='quick:'+db.me,n=quick?db.get(key,0)+1:0
 if(n||db.get(key,0))db.set(key,n)
 if(n===3)change=['suggest','offer_options','连续三次采纳快捷建议']
 if(!change)return
 const [field,v,reason]=change
 if(!safe(db,field,v)||g.traits[field]===v)return
 g.traits[field]=v
 g.evidence.push({field,reason,at:db.now(),message_id:mid})
 store(db,g)
}
export function hints(db,publicChannel=false){
 const g=growth(db)
 if(!g.enabled)return
 const {address,...traits}=g.traits
 if(address&&!publicChannel)traits.salutation=address
 return Object.keys(traits).length?traits:undefined
}
export function personalize(db,body){
 const h=hints(db)
 if(!h)return body
 const name=h.salutation&&!body.includes(h.salutation)?h.salutation+'，':''
 const gentle=h.tone==='soft'&&!body.endsWith('🐬')?' 有需要就叫我呀。':''
 return name+body+(h.length==='short'?'':gentle)
}
const notices={counter:'收到还价，请核对预算后决定。',delivered:'同学已报告送达，请核实收货后再确认放款。',timeout:'等待接单超时，冻结积分已原路退回。'}
export function remind(db,o,stage,other){
 if(!db.features?.proactive||!Object.hasOwn(notices,stage))return
 const u=db.as(o.owner_id),policy=settings(u),key='remind:'+o.owner_id+':'+o.order_id+':'+stage,last='remind:last:'+o.owner_id
 if(!proactiveEnabled(u)||policy.dnd||u.get(key)||Date.now()-u.get(last,0)<60000)return
 if(other&&(policy.blocked.includes(other)||settings(u,other).blocked.includes(u.me)))return
 const bound=u.one("SELECT r.room_id FROM chat_rooms r JOIN settings s ON s.key='order:'||r.room_id WHERE r.owner_id=? AND s.value_json=?",u.me,json(o.order_id))
 const room=bound?.room_id||roomId(u,undefined,true)
 const p=u.one('SELECT personality FROM agents WHERE owner_id=?',u.me)
 const body=style(p.personality,o.order_id+' · '+notices[stage])
 u.run("INSERT INTO chat_messages(session_key,role,content,created_at,source,kind) VALUES(?,'assistant',?,?,'system_receipt','progress')",room,body,u.now())
 u.set(key,true);u.set(last,Date.now())
 u.emit('chat.message',o,{intent:'progress',milestone:stage},'owner:'+u.me)
}
