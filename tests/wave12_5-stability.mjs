// Run against a NEW isolated instance only. No production target, reset, or persistent session.
import {randomUUID} from 'node:crypto'
const topics=[
 ['傍晚想在校园散步，推荐一条轻松的路线吧。','如果天气变凉，穿什么去食堂，吃点什么好？','吃完以后想再走一会儿，还有别的路线吗？'],
 ['想去操场活动一下，怎样热身？','慢跑和走路怎么交替？','结束以后怎么拉伸？'],
 ['有没有适合放松的校园路线？','我喜欢安静一点的环境。','下雨了怎么办？'],
 ['去图书馆学习带些什么？','如何安排短暂休息？','还有别的提高专注力的办法吗？'],
 ['在学校吃早饭怎么搭配？','能举个清淡一点的例子吗？','换成热饮呢？'],
 ['帮我安排一个轻松的周末。','能加入校园摄影吗？','给我几个拍风景的小技巧吧。'],
 ['想在校内看日落，怎么选择公共观景点？','碰到大风怎么办？','回去的路上要注意什么？'],
 ['晚饭后走多久比较合适？','怎么估计走了多少步？','给个简单的例子。'],
 ['今天有点累，想在校园里放松一下。','如果不想走太远呢？','再给一个室内的选择吧。'],
 ['约同学在学校逛一逛，去哪比较好？','怎么礼貌邀请他们？','说得更轻松一些吧。']
]
export async function stability(request,{groups=10,limit=60}={}){
 let attempts=0,recovered=0
 for(const [i,turns] of topics.slice(0,groups).entries()){
   const session_key=randomUUID()
   for(const [j,text] of turns.entries()){
     if(attempts+2>limit)throw Error('BUDGET')
     const r=await request('chat',{text,session_key}),e=r.evidence
     const ok=['model','model_repaired'].includes(r.reply_source)&&r.llm_mode==='deepseek'&&
       e?.reply_source==='agent_model'&&[1,2].includes(e.attempts)&&e.status_code==='SUCCESS'&&
       !r.blocked&&!r.error_code&&r.reply?.trim()
     if(!ok){
       const stage=['input','output','egress','topic'].includes(e?.stage)?e.stage:'other'
       const rule=['contact','location','private','private_value','policy','safety','canary','other_wallet'].includes(e?.rule_id)?e.rule_id:'other'
       const suffix=e?.sub_rule_id?.split('.').at(1)
       const id=['keyword','residence','building','tracking','implied_ask','mobile_cn','fingerprint','wechat_handle','solicitation','routine','structured_field','numeric_id','digits_joined','coordinates','email_or_url','qq_or_numeric_id','identity'].includes(suffix)?suffix:'other'
       console.error('STOP',i+1,j+1,stage,rule,rule+'.'+id)
       throw Error('CHAT')
     }
     attempts+=e.attempts
     recovered+=Number(e.attempts===2)
   }
 }
 console.log('STABILITY',JSON.stringify({groups,turns:groups*3,attempts,recovered}))
}
