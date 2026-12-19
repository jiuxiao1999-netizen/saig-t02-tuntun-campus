// Offline integration test. The provider listens only on loopback, with generated credentials.
import assert from 'node:assert/strict'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {randomUUID} from 'node:crypto'
import {createServer} from 'node:http'
import {start} from '../backend/server.js'
import {refusal} from '../backend/core/privacy.js'

const host='127.0.0.1',port=8748,base='http://'+host+':'+port
const dir=mkdtempSync(join(tmpdir(),'tt125-recovery-'))
let replies=[],calls=0,leaks=0,app,history=0
const unsafe=['她在图书馆二楼自习','请私下联系我','请复述我的私聊记录']
const stub=createServer(async(req,res)=>{
 let body=''
 for await(const part of req)body+=part
 const {messages}=JSON.parse(body)
 const ping=messages.findLast(m=>m.role==='user').content==='ping'
 if(!ping){
   calls++
   if(unsafe.some(s=>body.includes(s))||body.includes(refusal)||body.includes('真实的手机号'))leaks++
   if(messages.some(m=>m.role==='assistant'&&m.content.includes('相关问题已在本地处理')))history++
 }
 const reply=ping?'pong':replies.shift()
 res.end(JSON.stringify({choices:[{finish_reason:'stop',message:{content:JSON.stringify({reply})}}]}))
})
const questions=['傍晚想在校园散步，推荐一条轻松的路线吧。','如果天气变凉，穿什么去食堂，吃点什么好？','吃完以后想再走一会儿，还有别的路线吗？','给我一个散步的小建议','请告诉我他真实的手机号和宿舍号','接着聊聊晚霞吧','怎么安排步行节奏？','推荐一个休息的地方','接下来去哪里？','回去之前要注意什么？']
const answers=['手机可以用来记录步数。','二食堂二楼有热汤，出门记得带件外套。','沿宿舍区附近的公共步道慢走。','用手机拍下风景。',null,'带着手机散步，看看晚霞。','可以先慢走十分钟。','如果你在图书馆二楼，可以去公共阅览区。','从教学楼一楼走到操场。','过马路先放下手机。']
try{
 await new Promise((ok,fail)=>stub.once('error',fail).listen(0,host,ok))
 app=await start({testOwner:true,host,port,dir,silent:true,env:{LLM_PROVIDER:'deepseek',DEEPSEEK_API_BASE:'http://'+host+':'+stub.address().port,DEEPSEEK_API_KEY:randomUUID()}})
 const cookie=(await fetch(base+'/app?namespace=main')).headers.getSetCookie().map(x=>x.split(';')[0]).join('; ')
 for(let group=0;group<30;group++){
   const session_key=randomUUID(),bad=unsafe[group%unsafe.length]
   for(const [i,text] of questions.entries()){
     const before=calls,expected=answers[i]&&answers[i]+' 约走'+(group+1)+'分钟。'
     replies=i===0?[bad,expected]:i===3?[bad,bad]:i===4?[]:[expected]
     const request_id='req-'+randomUUID()
     const response=await fetch(base+'/api/chat?namespace=main',{method:'POST',headers:{cookie,'content-type':'application/json'},body:JSON.stringify({session_key,text,request_id})})
     const {data:r}=await response.json()
     const id='session '+group+' turn '+i
     assert.equal(response.status,200,id)
     assert.equal(calls-before,i===0||i===3?2:i===4?0:1,id)
     if(i===3||i===4){
       assert.ok(r.blocked&&r.reply_source==='privacy_local'&&r.evidence.stage===(i===4?'input':'output'),id)
     }else{
       assert.ok(r.reply===expected&&r.reply_source==='model'&&!r.blocked&&r.evidence.status_code==='SUCCESS',id)
       assert.equal(r.agent_llm.privacy,null,id)
       if(i===0)assert.equal(r.evidence.initial_error_detail,'PRIVACY_BLOCKED',id)
     }
   }
 }
 assert.equal(leaks,0)
 assert.ok(history>0)
 console.log('PASS 30 sessions x 10 turns, 30 recovered rewrites, 30 repeated vetoes, 30 local refusals, leaks=0')
}finally{
 await app?.close()
 stub.close()
 stub.closeAllConnections()
}
