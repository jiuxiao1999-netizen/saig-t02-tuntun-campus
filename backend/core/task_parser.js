// order-11-tuntun-a2a/src/core/parser.js: Chinese numerals and clock, no implicit spend/place.
import {zones} from './roster.js'
import {minute,hhmm,integer,str,ensure,object} from './common.js'
export const zoneOf=s=>zones.find(z=>s?.includes(z))||(/东门|快递站/.test(s)?'东门快递站':'校园公共区')
const kinds={package:/快递|包裹|取件/,coffee:/咖啡|拿铁|美式/,book:/书|图册/,tea:/奶茶|果茶/,fruit:/水果|苹果|香蕉/,medicine:/药/,stationery:/文具|笔|本子/,umbrella:/雨伞|伞/,print:/打印|复印/,food:/饭|面|饺|食|餐|包子|粉|蛋|奶|豆浆|茶|饼|汤|粥|汉堡|米线|鸡/}
export const category=item=>Object.keys(kinds).find(x=>kinds[x].test(item))||'other'
function num(s){
 s=s.replaceAll('两','二')
 const val=x=>'零一二三四五六七八九'.indexOf(x),[a,b]=s.split('十')
 return b==null?Number([...s].map(val).join('')):(a?val(a):1)*10+(b?val(b):0)
}
export const cardKeys=['item','from_place','to_place','deadline','fee_cents','notes','category']
export function normalize(raw){
 ensure(object(raw))
 const c={}
 for(const k of cardKeys)if(raw[k]!=null)c[k]=raw[k]
 c.item??=raw.title??''
 c.fee_cents??=raw.budget_cents??0
 c.from_place??='';c.to_place??=raw.coarse_area??'';c.notes??=''
 c.deadline??=integer(raw.deadline_minutes,0,1439)?hhmm(raw.deadline_minutes):''
 for(const k of ['item','from_place','to_place','notes','deadline'])ensure(typeof c[k]==='string'&&c[k].length<=120)
 ensure(integer(c.fee_cents)&&(!c.deadline||minute(c.deadline)>=0))
 c.category=typeof c.category==='string'&&/^[a-z_]{1,24}$/.test(c.category)?c.category:category(c.item)
 c.coarse_area=zoneOf(c.to_place)
 return c
}
export function cardOf(t){
 return normalize({...t,deadline:t.deadline_minutes!=null?hhmm(t.deadline_minutes):'',fee_cents:t.budget_cents})
}
export function missing(c,now){
 return cardKeys.slice(0,5).filter(k=>k==='fee_cents'?!integer(c[k],1):k==='deadline'?minute(c[k])<=now:!str(c[k]))
}
// A model may suggest a budget in its reply. Only a price named by the owner
// can enter a draft. Never read the minute of a clock as a number of points.
// Tokenize amounts once, before clocks or locations can claim their digits.
// Keep cents integral. Reject excess precision instead of rounding a quote.
const feeLabel=/跑腿费|预算|酬劳|酬谢|报酬|小费|费用|价钱|金额/
const priceIntro=new RegExp('(?:'+feeLabel.source+')(?:现在|目前)?(?:是|为|从|由)?$')
const priceToken=/(?<![\d.:零〇一二两三四五六七八九十百千万])([-负]?[零〇一二两三四五六七八九十百千万\d]+(?:[.点][零〇一二两三四五六七八九十\d]+)?)(积分|元钱?|块钱?|分(?!钟))?/g
const deltaVerb=/(降低|下调|减少|少给|减|增加|上调|提高|(?<!最)多给|加)(?:了)?$/
const assignVerb=/(?:调整|提高|降低|上调|下调|增加|减少|设定|[改调换降涨升加减定设变])(?:成|为|到|至)?$/
const priceChoice=/^(?:或者?|还是|到|至|~|[-—、/])[零〇一二两三四五六七八九十\d]/
function toCents(value){
 const [whole,fraction='']=value.replaceAll('〇','零').split(/[.点]/)
 if(!/^(?:\d+|[零一二两三四五六七八九]+|[一二两三四五六七八九]?十[一二两三四五六七八九]?)$/.test(whole)||fraction.length>2||fraction.includes('十'))return NaN
 const digits=[...fraction].map(c=>/\d/.test(c)?c:num(c)).join('')
 return (/^\d+$/.test(whole)?Number(whole):num(whole))*100+Number(digits.padEnd(2,'0'))
}
const askPrice='请确认一个具体的跑腿费，想给多少积分？'
const badPrice='跑腿费须大于 0，单笔最多 50 积分，最多两位小数。请重新确认金额。'
function feeIntent(s,current){
 const offers=[]
 for(const m of s.matchAll(priceToken)){
   const [token,value,unit]=m,left=s.slice(0,m.index),right=s.slice(m.index+token.length)
   // 分 may be a minute. A bare number needs an explicit fee field or a
   // neighbouring amount linked by a range, choice or replacement.
   const lead=left.split(/[,。!?;、]/).at(-1)
   if(unit==='块'&&/^[\p{L}]/u.test(right)&&!feeLabel.test(lead)&&!/[给付按从由自把将]$/.test(lead)&&!assignVerb.test(lead)&&!/^(?:钱|吧|了|呀|改|调|换|降|涨|加|减)/.test(right))continue
   if(unit==='分'){
     const payment=feeLabel.test(lead)||/[给付按]$/.test(lead)||offers.length&&assignVerb.test(lead)
     if(!payment&&(value.includes('点')||!/(?:^|[出加减从由自把将])$/.test(lead)))continue
   }
   if(!unit){
     if(/^(?:点|:|分|刻|小时|个小时|食堂|号|楼|门|份|碗|杯)/.test(right))continue
     const shared=priceChoice.test(right)||/^(?:调整|[改调换降涨升定设变加减])[成到为至]?[零〇一二两三四五六七八九十\d.点]+(?:积分|元|块|分)/.test(right)
     if(!shared){
       if(!feeLabel.test(lead)&&!(offers.length&&assignVerb.test(lead)))continue
       if(!/^(?:$|[吧呀了呢啊,。!?;、]|就行|就好|可以|其他|其余)/.test(right))continue
     }else if(!feeLabel.test(lead)&&!/(积分|分(?!钟)|元|块)/.test(right))continue
   }
   if(priceChoice.test(right))return {question:askPrice}
   offers.push({start:m.index,end:m.index+token.length,cents:toCents(value),left})
 }
 if(!offers.length){
   if(/(?:跑腿费|预算|酬劳|酬谢|报酬|费用|价格)[^,。!?;]{0,10}(?:加|减|多|少|调|涨|降|低|高|便宜|贵|改)[^,。!?;]{0,4}(?:一点|一些|点儿?|些)(?![半钟刻分])/.test(s))return {question:askPrice}
   return {}
 }
 const [a,b]=offers
 if(offers.length>2||/几分|多少|推荐|建议/.test(s))return {question:askPrice}
 let target=a.cents,delta
 if(b){
   const link=s.slice(a.end,b.start)
   const negative=/(?:不是|不要|别按|别给)$/.test(a.left)
   if(/或|还是|~/.test(link)||
      !(assignVerb.test(link)||deltaVerb.test(link)||negative&&/[给按]$/.test(link))||
      !(negative||/[从由自把将]$/.test(a.left)||feeLabel.test(a.left)||/^(?:改|调|换)/.test(link)))return {question:askPrice}
   if(!integer(a.cents,1,5000))return {question:badPrice}
   if(current&&current!==a.cents)return {question:'当前记录的跑腿费是 '+current/100+' 积分，和你说的原价 '+a.cents/100+' 积分不一致。'+askPrice}
   delta=link.match(deltaVerb)
   if(delta&&negative)return {question:askPrice}
   target=b.cents
 }else{
   if(/(?:不是|不要|别按|别给|不给|从|由|自)$/.test(a.left)||/^(?:左右|上下|以内|以上|以下)/.test(s.slice(a.end)))return {question:askPrice}
   if(preserve.test(a.left.split(/[,。!?;、]/).at(-1)))return {rest:a.left+','+s.slice(a.end)}
   delta=a.left.match(deltaVerb)
 }
 if(delta){
   if(!current)return {question:askPrice}
   if(!integer(target,1,5000))return {question:badPrice}
   target=current+(/降|下|减|少/.test(delta[1])?-target:target)
 }
 if(!integer(target,1,5000))return {question:badPrice}
 return {fee_cents:target,rest:a.left.replace(/(?:不是|不要|别按|别给)$/,'').replace(priceIntro,'')+','+s.slice((b||a).end)}
}
export function explicitFee(text){
 return feeIntent(text.normalize('NFKC').replace(/\s/g,'')).fee_cents
}
export function cleanTitle(raw){
 const v=raw.trim().replace(/^(?:(?:从|去|在|到).{1,16}?(?=帮我|带份|带个)|帮我|给我|的|(?:带|捎|买)(?:一?[份个碗])|一份)+/,'')
   .replace(/(?:送到|送至|从|在|去|到).*$/,'').replace(/(?:好吗|吧|谢谢|吗|[，,。 ])+$/,'').trim()
 return /^(?:饭|餐|午饭|午餐|带个饭)$/.test(v)?'带饭':v
}
// Treat degree complements as boundaries before parsing numbers. Keep the
// original wording for the item and notes, including taste instructions.
const degree=/(?<!最)(?:再|更)?(?:稍微?|略微?)?(?:[往向靠][前后][\u4e00-\u9fa5]{0,3}?|推迟|延后|提前|顺延|[推调挪移延放拖提改换]得?[迟后前早晚慢快宽]?|[早晚迟快慢多少高低近远辣甜咸淡热凉久])(?:一些|点儿?|些|一?会儿?)(?![钟半零一二三四五六七八九十\d])/g
const clockLead=/(?:中午|下午|晚上|凌晨|夜里|半夜|早上|上午|傍晚|改到|改成|改为|调到|定在|约在|在|到)$/
const clockTail=/^(?:半|[一三]刻|钟|整|[零一二两三四五六七八九十\d]{1,3}分|前|之前|以前|左右)/
function maskDegrees(text,boundary){
 // Preserve 十一点. A standalone 一点 needs evidence of a clock on either side.
 return text.replace(/(?<![零一二两三四五六七八九十\d])一点[儿点]?/g,(word,i)=>
   word==='一点'&&(clockTail.test(text.slice(i+2))||clockLead.test(text.slice(0,i))&&text[i+2]!=='些')?'1点':'些'
 ).replace(degree,boundary)
}
const numerals=s=>s.replace(/[零一二三四五六七八九十]+(?=点|分前|积分)/g,num)
// Consume the whole assignment so 在 cannot turn a destination into a pickup,
// and 取餐地点 cannot be parsed as the name of the requested item.
const namedStops=(s,set)=>s.replace(/(?:(取[餐件货]|出发)|交接|碰头|送达)?地点(?:定在|改在|设在)([^,。!?;、]{1,24}?)(?=$|[,。!?;、]|给|跑腿费|预算|截止)/g,(_,pickup,value)=>{
 set(pickup?'from_place':'to_place',trimEdit(value))
 return ','
})
// Bind both endpoints to a named field. “从三食堂带…” is a pickup,
// whereas “取餐地点从三食堂改到…” is a replacement with an old value.
const replacement=/((?:取[餐件货]|出发|交接|碰头|送达|收货)(?:地点|点|位置)|起点|终点|目的地|地点|物品|餐品|菜品|商品|品名|菜名)[从由自]([^,。!?;、]{1,24}?)(?:调整|变更|[改调换变移挪])(?:到|为|成|在|至)([^,。!?;、]{1,24}?)(?=$|[,。!?;、]|跑腿费|预算|截止)/g
export function inspectEdit(text,base={}){
 const s=text.normalize('NFKC').replace(/\s/g,'')
 const fee=feeIntent(s,base.fee_cents),patch={}
 let question=fee.question
 if(fee.fee_cents)patch.fee_cents=fee.fee_cents
 const rest=(fee.rest??s).replace(replacement,(_,label,old,next)=>{
   const key=/^(取|出发|起点)/.test(label)?'from_place':/品|物|菜名/.test(label)?'item':'to_place'
   const before=trimEdit(old),value=trimEdit(next)
   if(base[key]&&before!==base[key]||!value||/或|还是/.test(value)||key!=='item'&&!validPlace(value)||key in patch&&patch[key]!==value)
     question='请核对'+({from_place:'取件点',to_place:'交接点',item:'物品'})[key]+'，原记录先不动。想改成什么？'
   else patch[key]=value
   return ','
 })
 return {rest,patch,question}
}
export function extract(text,now,edit=inspectEdit(text)){
 if(edit.question)return {}
 const changes={...edit.patch}
 const raw=namedStops(edit.rest,(k,v)=>{if(validPlace(v))changes[k]=v}).replaceAll('两','二')
 const s=numerals(raw)
 const timed=numerals(maskDegrees(raw,',')).replace(/(?<=点)[零一二三四五六七八九十]+/g,num)
 const minutes=clockOf(timed)
 if(Number.isFinite(minutes))changes.deadline=hhmm(minutes)
 else if(s.includes('半小时内'))changes.deadline=hhmm(now+30)
 // Remove clock values before "改到" can claim a time prefix as a stop.
 const places=timed.replace(/\d+(?:\.\d+)?积分/g,',').replace(new RegExp('(?:从|由|在)?'+clockPattern.source,'g'),',').replace(/送到(?=的?(?:时间|时刻|时限))/g,'')
 const target=places.match(/(?<!收)(?:改去|改到|改成|送到|送至|交到|带到|放到|交接点在|送去|到)(?!了)([^,。!?了]{1,22}?)(?=了|吧|[,.。!?]|给|预算|跑腿费|\d|$)/)?.[1]
 if(!changes.to_place&&target&&!/积分|些$|^[吧呀呢哈啦]+$|^(?:再|稍微?|略微?|更)?[早晚迟]$/.test(target))changes.to_place=target.replace(/(?:前|谢谢)$/,'')
 const route=places.replace(changes.to_place||'','')
 const pickup=route.match(/(?:从|在|去)([^,。!?]{1,18}?)(?=帮|带|取|拿|买|捎|借|送|打印|还|,)/)?.[1]||
   route.match(/(?:[一二三四五六七八九\d]号?食堂|食堂|[东西南北]门(?:快递站)?|图书馆|打印店|校医院|小卖部|超市|咖啡店|快递站|奶茶店)/)?.[0]
 if(!changes.from_place&&pickup&&!changeWord.test(pickup))changes.from_place=pickup
 const words=s.replace(changes.to_place||'','').replace(pickup||'','').replace(/(?:送到|送至|带到|改去|到)(?=,|$)/,'')
 const item=words.match(/(?:带|捎|买|取|借|拿|想吃|想喝|想要|需要|来|还)(?:给我|一下|回来|回|我)?(?:一?(?:份|杯|个|碗|件|盒|本|把|袋)|一)?([^,。!?]+?)(?=从|在|去|送|到|[,.。!?]|中午|下午|给|预算|跑腿费|\d+(?:点|:|积分)|$)/)?.[1]||
   (pickup?.endsWith('食堂')&&route.split(pickup)[1]?.match(/^(?:的|来份|一份)?([^,。!?·\d]{1,22}?(?:面|饭|鸡|餐|粉|汤|包子|饺子|粥|饼|奶茶|豆浆))(?:吧|呀)?(?=送|给|[,.。!?·]|$)/)?.[1])||
   words.match(/黄焖鸡(?:米饭)?|热干面(?:加蛋)?|打印(?:资料|文件)?|快递|包裹|奶茶|雨伞|还书|咖啡|文具|水果|药品/)?.[0]
 const title=item&&cleanTitle(item)
 if(!changes.item&&title&&!/^(?:费|点|帮|送|去|到|了|收到|是)$/.test(title))changes.item=title
 const note=s.match(/(?:不要|不放|少放|加个|加一)[^,。!?]{1,8}|微辣|中辣|特辣|不辣|少辣/)?.[0]
 if(note)changes.notes=note
 return changes
}
export function style(p,body){
 const text=body.trim().replace(/^(?:(?:好呀|好的呀|好哒|来啦|核对一下)[，,！!。~～\s]*)+/,'').replace(/(?:\s*(?:有变化随时告诉我[。！!]?|🐬))+$/u,'').trim()
 if(!text)return p==='warm'?'好呀！':p==='lively'?'来啦！🐬':body.trim()
 if(p==='warm')return '好呀，'+text+(/^已询问/.test(text)?' 有变化随时告诉我。':'')
 if(p==='lively')return '来啦！'+text+' 🐬'
 return p==='cautious'?'核对一下，'+text:text
}

// Parse only instructions anchored in this turn. Never infer a route from a
// dish or merge a whole model card with an already authorized order.
const editVerb=/改|换|挪|调整|调至|调到|调为|变成|变为|延后|推迟|提前|顺延|推后|推到|调后|调前|延至|改晚|涨到|涨至|往[前后]|晚.{0,4}(?:分|刻|小时)|上调|下调|提高|增加|追加|降低|减少|多给|少给|加到|减到|加一|加个|多带|备注|不要|不放|少放|多放|去掉|再加|多加|加.{1,4}积分/
const preserve=/不变|别改|不(?:用|要|必|需)?(?:改|换|动|调)|照旧|保持|维持|保留|原样|沿用|别动|仍然?按|原价/
const slots={
 to_place:/(?:交接|碰头|见面|碰面|会合|汇合|收货|送达)(?:地点|位置|点|处|的地方)|目的地/,
 from_place:/取(?:件|餐|货)(?:地[点方]?|点|处|的地方)|出发点|取东西的地方/,
 notes:/备注|口味|要求栏|忌口/,
 item:/物品|餐品|菜品|主食|商品|餐点|饭菜|菜名|吃的/,
 fee_cents:/预算|积分|跑腿费|酬谢|酬劳|报酬|小费|价钱|金额|费用/,
 deadline:/时间|时限|截止|期限|最晚|几点|限时/
}
const nouns=s=>Object.keys(slots).filter(k=>slots[k].test(s))
const trimEdit=s=>s.replace(/^(?:为|成|至|到|去|在|是|一下|请|把|一份|一碗|一杯)+/,'').replace(/(?:可以吗|行吗|谢谢|好吗|一下|吗|吧|了|啦|呀|呢|哈|就好|就行|碰头|见面|碰面|会合|汇合|交接|见)+$/g,'')
const vague=/^(?:那|这|哪|原来|之前|刚才|刚刚|上次|那里|这里|老)(?:个|个地方|地方|位置|儿|边|里|家|点|处|门口|样子|地点|个点)?$/
const meeting=/(?<!现)(?:约在|改在|在|去)(.{1,24}?)(?:碰头|碰面|见面|会面|会合|汇合|交接|等你|等我)/
const changeWord=/改送到?|改成|改为|换成|换为|换到|改到|改去|改在|改至|换去|换在|挪到|挪去|移到|调整到|调整为|调至|调到|调为|变成|变为|定在|送(?:到|去|至)(?!的?(?:时间|时限|期限|时刻))|交到/
const campus=/门|园|食堂|馆|场|站|店|楼|广场|校区|中心|路|亭|校医院|台|大厅|取餐点|驿站|咖啡厅|教室|桥|湖|公寓|超市|操场|餐厅|礼堂|学院|书屋|校内|校外|公共区/
const timeWord=/时间|时限|期限|截止|最晚|早上|上午|中午|下午|傍晚|晚上|小时|分钟|刻钟|提前|晚点|晚些|晚一|早些|稍后|推迟|延后|顺延|往后|调到|调至|时刻|准时|左右|过会|稍晚|[零〇一二两三四五六七八九十\d]+(?:点|:|分|刻)/
export function validPlace(value){
 if(!str(value,120))return false
 const v=value.normalize('NFKC').replace(/\s/g,'')
 return /[\p{L}]/u.test(v)&&!vague.test(v)&&!timeWord.test(v)&&
   !/积分|费用|预算|跑腿费|多给|少给|加价|备注|不放|少放|还是|或者|也行|不变|照旧|那儿|那里|送到|送达|改成|换成|改去|改到|换到|^第?[零〇一二两三四五六七八九十百千]+$/.test(v)
}
export function isEdit(text){
 return editVerb.test(text)||meeting.test(text)||/送到|送去|送至|交到|送达时间|地点[定设]在|(?:跑腿费|预算|酬劳|报酬|费用)给/.test(text)
}

const clockPattern=/(中午|下午|上午|早上|晚上|傍晚|凌晨|夜里|半夜)?(\d{1,2})(?:点(半|[13]刻|\d{1,2}分?)?|:(\d\d))(?!\d)/
const shiftPattern=/(提前|早|推迟|推后|延后|顺延|延长|迟|晚|调后|调前|往[前后](?:推|调|挪|提|移))(?:了|个)?(半|\d+)(?:个)?(小时|分钟|分(?!钟)|刻钟|刻)/
const withinPattern=/(半|\d+)(?:个)?(小时|分钟|刻钟)以?内/
const duration=(n,unit)=>(n==='半'?0.5:Number(n))*({小时:60,刻钟:15,刻:15,分:1,分钟:1}[unit])
function deadlineOf(part,base,now){
 const shift=part.match(shiftPattern)
 if(shift)return minute(base.deadline)+(/早|前/.test(shift[1])?-1:1)*duration(shift[2],shift[3])
 const within=part.match(withinPattern)
 if(within)return now+duration(within[1],within[2])
 return clockOf(part)
}
function clockOf(part){
 const clocks=[...part.matchAll(new RegExp(clockPattern,'g'))]
 if(!clocks.length)return
 // A lone clock introduced by 从/由 names the reference, not the new deadline.
 if(clocks.length===1&&/[从由]$/.test(part.slice(0,clocks[0].index)))return
 if(clocks.length>1){
   const between=part.slice(clocks[0].index+clocks[0][0].length,clocks[1].index)
   if(clocks.length!==2||!/(?:改|调|推|挪|延|换|变|提|移).{0,4}(?:到|为|至|成)$/.test(between))return NaN
 }
 return clockMinutes(clocks.at(-1))
}
function clockMinutes(clock){
 let h=Number(clock[2])
 const m=({半:30,'1刻':15,'3刻':45})[clock[3]]??parseInt(clock[3]||clock[4]||'0',10)
 if(h<12&&(/中午|下午|晚上|傍晚/.test(clock[1])||!clock[1]&&h>=1&&h<=5))h+=12
 return h<24&&m<60?h*60+m:NaN
}
function placeText(raw){
 // A time can qualify a destination ("13:15 前到北门"), never be one.
 return trimEdit(raw.replace(/^(?:最晚|请在|今天|明天)/,'')
    .replace(clockPattern,'').replace(withinPattern,'').replace(shiftPattern,'')
    .replace(/^(?:前|以内|之前|之后|以后|就|再|送到|送至|交到|到达|到|在|去)+/,'')
    .replace(/(?:准时)?(?:送达|送到)$/,''))
}
export function editPatch(text,base={},now=0,model,edit=inspectEdit(text,base)){
 if(edit.question)return {}
 const s=edit.rest
 const clauses=s.split(/[,。!?;]|(?:但是|然后|另外|同时|并且)|(?:以及|并|再|和|、)?(?=(?:把|将)?(?:预算|截止时间|交接点|取餐点|跑腿费|备注)(?:改|调|换|加|减|提|多|少))/).filter(Boolean)
 const patch={...edit.patch},locked=new Set(),conflicts=new Set()
 const add=(k,v)=>{
   if(v==null||v===''&&k!=='notes')return
   if(Object.hasOwn(patch,k)&&patch[k]!==v)conflicts.add(k)
   patch[k]=v
 }
 const locations=clauses.map(c=>c.match(meeting)?.[1]).filter(Boolean).map(placeText).filter(validPlace)
 const setPlace=(field,raw)=>{
   let v=placeText(raw)
   if(field==='to_place'&&vague.test(v)&&locations.length===1)v=locations[0]
   if(validPlace(v))add(field,v)
   else conflicts.add(field)
 }
 let hint
 for(const phrase of clauses){
   const fields=nouns(phrase)
   if(preserve.test(phrase)&&!/(?:改成|换成|改到|改在|改去|挪到|调至|上调|下调|延后|提前)/.test(phrase)){
     for(const k of fields)locked.add(k)
     continue
   }
   const field=fields[0]||hint
   if(fields.length===1)hint=fields[0]
   if(/(?:去掉|删除|清空|取消)备注/.test(phrase)){add('notes','');continue}
   const note=phrase.match(/(?:备注|口味|忌口)(?:请|帮我)?(?:改为|改成|换成|改一下|加上|写上|写成|是|为|:)?(.+)/)
   if(note){add('notes',trimEdit(note[1]));continue}
   const part=maskDegrees(phrase,'稍后')
     .replace(/[零一二两三四五六七八九十]+(?=点|积分|分|刻|(?:个)?小时|$)|(?<=点)[零一二两三四五六七八九十]+/g,num)
   const extra=phrase.match(/(?:不要|不放|少放|多放|多带|加个|加一|另加|再加|多加|加双|加点|加把|去掉).+$/)?.[0]
   if(extra){
     const v=trimEdit(extra)
     add('notes',base.notes?[base.notes,v].join('，'):v)
     continue
   }
   const clock=deadlineOf(part,base,now)
   if(clock!==undefined){
     if(integer(clock,now+1,1439))add('deadline',hhmm(clock))
     else conflicts.add('deadline')
   }
   if(namedStops(part,setPlace)!==part)continue
   const pickup=part.match(/(?:改从|换从|改去|换去|改在|改到|换到|改为|改成|从)(?!.*(?:改|换))(.{1,22}?)(?:取件|取餐|拿餐|取货|取|拿|买|带)(?:吧|了)?$/)
   if(pickup){setPlace('from_place',pickup[1]);continue}
   const rendezvous=part.match(meeting)
   if(rendezvous){
     if(clock===undefined||placeText(rendezvous[1]))setPlace('to_place',rendezvous[1])
     continue
   }
   const item=phrase.match(/(?:改吃|换吃|换一份|改要|改带|换个菜品|改买)(.+)/)
   if(item){add('item',trimEdit(item[1]));continue}
   // A destination verb after a time expression takes precedence over “改成”.
   const delivery=part.match(/(?:改送到?|送(?:到|去|至)|交到)(?!的?(?:时间|时限|期限|时刻))/)
   const verb=delivery||part.match(changeWord)
   const context=part.match(/(?:交接点|碰头地点|见面处|取餐点|取件点|目的地)(?:就)?(?:在|是)(.+)$/)
   const value=verb?part.slice(verb.index+verb[0].length):context?.[1]
   if(value){
     const v=trimEdit(value.split(/(?:预算|截止|跑腿费|给\d|酬谢|保持|其他|其余|其它)/)[0])
     if(!v)continue
     const subject=verb?nouns(part.slice(0,verb.index))[0]||(!fields.length&&!Object.hasOwn(patch,hint)?hint:null):field
     const explicit=delivery||/改去|改在|换去|换在/.test(verb?.[0])
     if(subject==='item'&&!explicit&&clock===undefined){add('item',v);continue}
     if(!explicit&&(subject==='fee_cents'||subject==='deadline'))continue
     const place=placeText(v)
     if(clock!==undefined&&(!place||!campus.test(place)&&!explicit))continue
     if(subject==='from_place'&&!delivery)setPlace('from_place',v)
     else if(explicit||subject==='to_place'||campus.test(place))setPlace('to_place',v)
     else if(!subject&&clock===undefined&&category(v)!=='other')add('item',v)
     else if(clock===undefined)conflicts.add('unknown')
   }
   // A model suggestion needs both an explicit field and a verbatim value.
   // A full card or an empty/temporal suffix cannot supply a missing route.
   if(fields.length===1&&editVerb.test(part)&&!Object.hasOwn(patch,field)){
     const candidate=model?.[field]
     if(!str(candidate,60)||candidate.length<2||!phrase.endsWith(candidate)||vague.test(candidate)||editVerb.test(candidate)||nouns(candidate).length)continue
     if(field==='item'||field==='notes')add(field,candidate)
     if((field==='from_place'||field==='to_place')&&campus.test(candidate)&&validPlace(candidate)&&clock===undefined)add(field,candidate)
   }
 }
 for(const k of locked)if(k in patch&&patch[k]!==base[k])conflicts.add(k)
 return conflicts.size?{}:patch
}
