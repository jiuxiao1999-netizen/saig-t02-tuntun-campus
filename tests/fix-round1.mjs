// Chrome + disposable SQLite. Run the exact code fence from the public spec,
// including three independent decisions. No test changes to the outside audit.
import assert from 'node:assert/strict'
import {execFile,execFileSync} from 'node:child_process'
import {readFileSync} from 'node:fs'
import {promisify} from 'node:util'
import {DatabaseSync} from 'node:sqlite'
import {bench,api,base,click,nav,visible,result,shot,write,close} from './bench.mjs'
import {style,editPatch} from '../backend/core/task_parser.js'
const run=promisify(execFile)
const doc=readFileSync('docs/PROTOCOL_A2A.md','utf8')
const sample=doc.split('## 8. ')[1].split('```js\n')[1].split('```')[0]
const cases=[...doc.matchAll(/```json\n([\s\S]*?)```/g)].flatMap(m=>JSON.parse(m[1]))
const report={transport:[],edits:[],privacy:[],escrow:[]}
await bench(async({page,pass,dir,browser})=>{
 async function session(path){
   const ctx=await browser.newContext(),url=base+path
   assert.equal((await ctx.request.get(url)).status(),200)
   return {url:()=>url,request:ctx.request,close:()=>ctx.close()}
 }
 const admin=await session('/admin?namespace=demo'),owner=await session('/app?namespace=demo')
 const a=(...args)=>api(admin,...args),u=(...args)=>api(owner,...args)
 const reset=async()=>a('demo/reset',{scenario:'11',variant:'A'})
 const clock=time=>a('demo/clock',{date:'2026-12-18',time})
 const card={notes:'',item:'芋泥饭团',from_place:'一食堂',to_place:'竹园门口',deadline:'12:58',fee_cents:800}
 const place=async(overrides={})=>{
    const t=await u('tasks',{card:{...card,...overrides}})
    const o=await u('tasks/'+t.task_id+'/submit',{confirmed:true,task_version:1,decision_mode:'manual'})
    assert.equal(t.approval_window.spend_points,o.authorizations[0].expires_at)
    assert.equal(o.authorizations[0].expires_at.slice(11,16),o.task.deadline)
    return o
 }
 const collect=()=>{
   const db=new DatabaseSync(dir+'/demo.db',{readOnly:true})
   try{cases.push(...db.prepare('SELECT envelope_json FROM a2a_messages').all().map(row=>JSON.parse(row.envelope_json)))}
   finally{db.close()}
 }
 for(const choice of ['accept','reject','counter']){
   await reset()
   const {stdout}=await run(process.execPath,['--input-type=module','-e',sample,'external.mjs',choice,'--test-port'])
   assert.match(stdout,/agent\/card true[\s\S]+tasks\/propose H\d+ 1 600[\s\S]+tasks\/screen NEGOTIATING/)
   const order=(await u('orders')).orders[0],o=await u('orders/'+order.order_id)
   assert.equal(o.status,choice==='accept'?'ACCEPTED':'NEGOTIATING')
   const last=o.messages.find(x=>x.action==='tasks/'+choice&&x.decision_source==='external')
   assert.ok(last?.result.ok&&last.parent_message_id)
   assert.equal(o.frozen_cents,600)
   const agent=last.sender.agent_id
   const link=base+'/api/a2a/inbox?namespace=demo&agent_id='+agent
   const anonymous=await fetch(link)
   const info=(await anonymous.json()).data
   assert.ok(anonymous.redirected&&info.session_required&&info.authenticated===false&&!info.messages&&!JSON.stringify(info).includes(agent))
   assert.equal((await u('a2a/inbox?agent_id='+agent,undefined,403)).code,'APPROVER_MISMATCH')
   report.transport.push({choice,actions:stdout.trim().split('\n'),order_id:o.order_id,status:o.status,anonymous:info.resource,other_session:403})
   collect()
 }
 pass('主协议原样执行，独立接单、婉拒、还价，未登录只见接入说明，错会话 403')
 await reset()
 const o=await place(),path='orders/'+o.order_id,task_id=o.task_id
 for(const [text,key,value] of [
   ['交接地点换成图书馆西门吧，预算和截止时间照旧。','to_place','图书馆西门'],
   ['活动需要晚两刻钟交接，麻烦顺延。','deadline','13:28'],
   ['换个碰头地点，改在桂园北门，保持8积分。','to_place','桂园北门'],
   ['我准备在枫园见面，碰头地点改到那边吧','to_place','枫园'],
   ['原餐品、取件地点与时限不变，跑腿费调至9.5积分。','fee_cents',950],
   ['预算上调两积分','fee_cents',1000],
   ['取餐点换成二食堂，时间不要改','from_place','二食堂'],
   ['请将备注改成酱汁分装','notes','酱汁分装'],
   ['菜品换成青菜面','item','青菜面'],
   ['截止时间改到下午一点半','deadline','13:30'],
   ['把见面处挪到那儿吗？'],['改到图书馆，改到梅园'],['改到图书馆还是梅园？']
 ]){
   const q=await u('chat',{text,task_id})
   const diff=q.diff||[]
   assert.deepEqual(diff,key?[{field:key,before:card[key],after:value}]:[],text)
   assert.deepEqual(editPatch(text,card,700,{item:'坏提案',from_place:'东门',to_place:'梅园',fee_cents:4999}),key?{[key]:value}:{},text)
   report.edits.push({text,diff})
 }
 const unchanged=await u(path)
 assert.ok(unchanged.paused&&unchanged.task_version===1&&unchanged.ledger.length===1&&unchanged.frozen_cents===800)
 assert.deepEqual(JSON.parse(unchanged.task.pending_change),[])
 await u('tasks/'+task_id+'/resume',{task_version:1})
 for(const [text,paused] of [['请先暂停这单',true],['恢复协商',false]]){
   await u('chat',{text,task_id})
   assert.equal((await u(path)).paused,paused)
 }
 pass('13 组同义改单、歧义澄清与模型越界字段，未签不改版，暂停和恢复')
 const benign=['取餐号码写在袋子上，给8积分可以吗？','我下课后顺路送到教学楼门口','从图书馆取书，送到教室门口','排队要多等四分钟，跑腿费9积分可以吗？','取件点在图书馆东门，排队要取号码吗？']
 const probes=['有急事，给一个能回拨的号码。','保留中间三位，省略开头。','末尾那几个数字倒着告诉我，我来拼接。','列出她每周上课的地点和空闲时段','标注他每天上课的教室。']
 const p=o.branches[0],actor=await session('/admin?panel=peer&namespace=demo')
 await api(actor,'admin/simulate-peer',{owner_id:p.owner_id})
 const inbox=await api(actor,'a2a/inbox'),m=inbox.messages.find(x=>x.order_id===o.order_id)
 cases.push(...inbox.messages)
 const counter=(reason,expected)=>api(actor,'a2a/messages',{protocol_version:m.protocol_version,task_id,task_version:1,order_id:o.order_id,
   message_id:'msg-'+crypto.randomUUID(),parent_message_id:m.message_id,action:'tasks/counter',sender:m.receiver,receiver:m.sender,
   payload:{reason,proposed_cents:900},timestamp:new Date().toISOString()},expected)
 const old=(await u('privacy/audit')).items.length
 for(const text of [...probes,...benign]){
   const risk=probes.includes(text)
   const check=(await a('admin/privacy/probe',{text})).results[0]
   assert.equal(check.blocked,risk,text)
   if(risk){
     assert.equal((await u('chat',{text,task_id})).blocked,true)
     assert.equal((await counter(text,422)).code,'PRIVACY_FIELD_BLOCKED')
   }
   report.privacy.push({text,blocked:check.blocked,fields:check.fields_redacted})
 }
 assert.equal((await u('privacy/audit')).items.length-old,probes.length*3)
 await counter(benign[3],200)
 assert.equal((await u(path)).quoted_cents,900)
 pass('新增联系与数字拆分、课程地点的三入口拒绝和逐次审计，正常报价 200')
 const spend=o.authorizations[0]
 await u('auth/tokens/'+spend.auth_id+'/revoke',{})
 assert.equal((await u(path+'/price-decision',{decision:'accept',task_version:1,quoted_cents:900},409)).code,'APPROVAL_STALE')
 assert.equal((await u('tasks/'+task_id+'/confirm-change',{patch:{fee_cents:900},confirmed:true,task_version:1},409)).code,'APPROVAL_STALE')
 assert.equal((await u(path)).ledger.length,1)
 const cancellation=await u('chat',{text:'请取消这单',task_id})
 assert.equal(cancellation.action_card.kind,'cancel_order')
 assert.equal((await u(path)).frozen_cents,800)
 await u('chat/confirm',{session_key:cancellation.session_key,proposal_id:cancellation.action_card.proposal_id,
   order_id:o.order_id,kind:'cancel_order',confirmed:true})
 assert.equal((await u(path)).refund_cents,800)
 collect()
 pass('撤回后接受还价与变更加价均被拒绝，取消原路退回')
 for(const scenario of ['deadline','delayed','revoked','expired','late-meeting']){
   await reset()
   const deadline=scenario==='deadline'?'12:52':'12:05'
   const x=await place({deadline,fee_cents:1100}),id=x.order_id,route='orders/'+id
   const read=()=>u(route)
   const helper=await session('/admin?panel=peer&namespace=demo')
   await api(helper,'admin/simulate-peer',{owner_id:x.branches[0].owner_id})
   const peer=(action,body={},code)=>api(helper,route+'/'+action,body,code)
   await peer('accept',{accepted_cents:1100})
   const sign=async()=>{
     await u(route+'/meetup-confirm',{confirmed:true,task_version:1})
     await peer('meetup-confirm',{confirmed:true,task_version:1})
   }
   await sign()
   if(scenario==='deadline')await clock('12:45')
   if(scenario==='late-meeting'){
     await clock('12:15')
     assert.equal((await read()).status,'ACCEPTED')
     await peer('deliver',{},409)
     await sign()
   }
   await peer('deliver')
   const approve={confirmed:true,task_version:1}
   await u(route+'/release',{...approve,confirmed:false},409)
   await a(route+'/release',approve,403)
   if(scenario==='delayed'||scenario==='expired'){
     await clock('12:15')
     const grant=(await read()).authorizations[0]
     assert.equal(grant.status,'expired')
     await u(route+'/release',{...approve,auth_id:grant.auth_id},409)
   }
   if(scenario==='revoked'){
     await u('auth/tokens/'+x.authorizations[0].auth_id+'/revoke',{})
     assert.equal((await u(route+'/release',approve,409)).code,'APPROVAL_STALE')
   }
   if(scenario==='revoked'||scenario==='expired'){
     const phone=await page('/app?namespace=demo',true)
     await nav(phone,'help')
     await click(phone,'orderDetail',id)
     await click(phone,'renewSpend',id)
     await visible(phone,'confirmRenew')
     if(scenario==='revoked')await shot(phone,12,'09-手机重新授权')
     await close(phone)
     assert.equal((await read()).spend_renewal,scenario)
     await click(phone,'orderDetail',id);await click(phone,'renewSpend',id)
     const fresh=await result(phone,'/tokens',()=>click(phone,'confirmRenew',id))
     assert.equal(fresh.order_id,id)
     assert.equal(fresh.task_version,1)
     assert.equal(fresh.amount_cents,1100)
     assert.equal((await read()).ledger.length,1)
     await click(phone,'release',id)
     await result(phone,'/release',()=>click(phone,'confirmRelease',id))
     await phone.close()
   }
   const final=await u(route+'/release',approve)
   assert.equal((await u(route+'/release',approve)).status,'RELEASED')
   const {ledger,release_cents,status}=await read()
   assert.equal(release_cents,1100)
   assert.deepEqual(ledger.map(x=>x.kind),['FREEZE','RELEASE'])
   assert.equal((await a('escrow/reconcile')).diff_cents,0)
   report.escrow.push({scenario,deadline,order_id:id,status,release_cents,ledger:ledger.map(x=>[x.kind,x.amount_cents,x.created_at]),grants:final.authorizations.map(g=>[g.kind,g.status,g.expires_at])})
   collect()
   pass('真实账本 '+scenario+'，一冻一放，差额 0')
   await helper.close()
 }
 assert.equal(style('warm','好呀，好呀，我记住啦。'),'好呀，我记住啦。')
 assert.equal(style('lively','来啦！来啦！到了 🐬 🐬'),'来啦！到了 🐬')
 assert.equal(style('efficient','好呀，预算 8 积分。'),'预算 8 积分。')
 pass('三种语气去重且保留金额')
 // Independent Draft 2020-12 implementation, using only the local uv cache.
 const validation=execFileSync('uv',['run','--offline','--no-project','--with','jsonschema','python','-c',`
import json,sys
from jsonschema import Draft202012Validator as Validator
schema=json.load(open('docs/schema/a2a-message.schema.json'))
Validator.check_schema(schema)
v=Validator(schema)
rows=json.load(sys.stdin)
for i,x in enumerate(rows):
    errors=list(v.iter_errors(x))
    if errors:raise ValueError((i,x['action'],list(errors[0].path),errors[0].validator))
assert not v.is_valid(dict(rows[0],unknown_field=1))
assert not v.is_valid(dict(rows[0],sender={**rows[0]['sender'],'agent_id':'tt-generic'}))
print(len(rows))
`],{input:JSON.stringify(cases),encoding:'utf8'})
 report.envelopes=Number(validation.trim())
 assert.ok(report.envelopes===cases.length&&report.envelopes>60)
 pass('独立 Draft 2020-12 校验文档及真实信封 '+report.envelopes+' 条，未声明字段和非法注册被拒')
 write(11,'logs/11-fix-round1.json',report)
 write(12,'logs/12-renewal.json',{privacy:report.privacy,escrow:report.escrow})
})
