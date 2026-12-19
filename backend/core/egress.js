import {audit,hits} from './privacy.js'

// Check the final provider payload, including JSON serialized inside message strings.
// Only field categories reach the audit trail. No prompt or match values are retained.
const privateKey=/^(?:credit_?score|score|score_?credit|positive_?(?:pct|rate)|honou?r_?(?:pct|rate)|my_?credit|online(?:_columns)?|display_?name|user_?id|owner_?id|agent_?id|helper_?id|building|dorm|phone|schedule|exact_?location|private_?values|ledger|diaries)$/i
const metric=/(?:信用(?:分数?)?|评分|好评(?:率)?|履约(?:率)?|四五星(?:占比)?|credit[_ -]?score|positive[_ -]?(?:pct|rate)|honou?r[_ -]?(?:rate|pct))[\s:：为是约达有=（(]*[\d一二三四五六七八九十]|[\d.]+[%分]?(?:的)?(?:信用|好评率|履约率)/i
const sensitive=new Set(['contact','location','private_value','canary'])
const normalize=s=>s.normalize('NFKC').replace(/[\p{Cf}]/gu,'')
export function peerNames(db){
 return db.all('SELECT display_name FROM users WHERE user_id<>? AND namespace=?',db.me,db.ns)
   .map(x=>normalize(x.display_name)).filter(Boolean)
}
export function protectedText(text,names){
 const s=normalize(text)
 if(metric.test(s)||/\b(?:stu|tt)_[\w-]+/i.test(s))return true
 const compact=s.replace(/[\s\p{P}]/gu,'')
 return names.some(n=>s===n||n.length>1&&compact.includes(n)||s.includes(n)&&/(?:信用|好评|履约|评分|\d{2}\.\d+%?)/.test(s))
}
// Validate the provider envelope as well as the decoded user context. Retry instructions
// are system messages, so the current turn is the last user message, not the last array item.
const only=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k))
function casualContext(v){
 return only(v,['text','personality','style_hints'])&&typeof v.text==='string'&&
   (v.personality===undefined||typeof v.personality==='string')&&
   (v.style_hints===undefined||only(v.style_hints,['salutation','length','tone','suggest'])&&
     Object.values(v.style_hints).every(s=>typeof s==='string'))
}
function casualPayload(payload){
 const turn=(role,raw,current=false)=>{
   if(role==='system')return typeof raw==='string'
   let v
   try{v=JSON.parse(raw)}catch{return false}
   if(current)return casualContext(v)
   const k=role==='user'?'text':'reply'
   return only(v,[k])&&typeof v[k]==='string'
 }
 if(Array.isArray(payload)&&typeof payload[0]==='string'){
   if(payload.length!==2||!payload[1])return false
   const {history=[],...context}=payload[1]
   return casualContext(context)&&Array.isArray(history)&&history.every(m=>only(m,['role','text'])&&turn(m.role,m.text))
 }
 const gemini=only(payload,['systemInstruction','contents'])
 const rows=gemini?payload.contents:payload
 if(!Array.isArray(rows))return casualContext(payload)
 const index=rows.findLastIndex(m=>m?.role==='user')
 return index>=0&&rows.every((m,i)=>gemini?
   only(m,['role','parts'])&&m.parts?.length===1&&only(m.parts[0],['text'])&&turn(m.role,m.parts[0].text,i===index):
   only(m,['role','content'])&&turn(m.role,m.content,i===index))
}
// Text survives JSON, Gemini parts and CLI envelopes. Check it after decoding
// too, so escaping or full-width digits cannot smuggle a receipt into small talk.
export const accountSummary=text=>/H\d{4,}|(?:冻结|放款|退回|退款|担保|结算|转给|到账|余额|可用)(?:了|共|为|约)?\d+(?:\.\d+)?积分|(?:询问|联系)(?:了|过)?\d+(?:位|名|个)同学/i.test(normalize(text).replace(/\s/gu,''))
const businessField=/^(?:wallet|active_orders|current_order|recent_released|invitations|campus|diaries|draft|preferences|task|order_id)$/i
export function check(db,messages,{purpose='chat'}={}){
 const raw=JSON.stringify(messages)
 // In a validated journal object the numeric counter "contacted" is not contact information.
 const names=peerNames(db),flags=new Set()
 const reasons={}
 const probe=s=>{
   const details={}
   for(const f of hits(db,s,{details}))if(sensitive.has(f)){
     reasons[f]??=details[f]
     flags.add(f)
   }
 }
 const casual=purpose==='chat_casual'
 if(casual&&!casualPayload(messages))flags.add('purpose')
 const forbidden=k=>privateKey.test(k)||casual&&businessField.test(k)
 if(purpose!=='diary')probe(raw)
 function inspect(value,depth=0){
   if(depth>20){flags.add('structure');return}
   if(typeof value==='string'){
     const s=normalize(value)
     if(casual&&accountSummary(s))flags.add('order_fact')
     if(protectedText(s,names))flags.add('peer_data')
     if(/^\s*[\[{"].*[\]}"]\s*$/s.test(s)){
       let parsed
       try{parsed=JSON.parse(s)}catch{}
       if(parsed!==undefined){inspect(parsed,depth+1);return}
     }
     for(const [,key] of s.matchAll(/(?:^|[^\w])([a-z_]+)["']?\s*[:=]/gi))if(forbidden(key))flags.add('private_field')
     probe(s)
   }else if(value&&typeof value==='object'){
     for(const [k,v] of Object.entries(value)){
       if(forbidden(normalize(k)))flags.add('private_field')
       if(purpose==='diary'&&!(k==='contacted'&&Number.isSafeInteger(v)&&v>=0))probe(k)
       inspect(v,depth+1)
     }
   }
 }
 inspect(messages)
 if(flags.size){
   audit(db,[...flags],'model')
   const rule_id=flags.values().next().value
   throw Object.assign(Error('EGRESS_BLOCKED'),{rule_id,sub_rule_id:reasons[rule_id]||rule_id+'.guard'})
 }
 return raw
}
