// Reconstruct the previously in-memory Round 3 supplement from the frozen report.
// Run tests/fix-round1.mjs separately for the three documented A2A decisions.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bench,base,api,chat,click,result,form,see,nav,visible,button} from './bench.mjs'
const online=process.argv.includes('--online')
const report=readFileSync('docs/INDEPENDENT_ACCEPTANCE_REPORT.md','utf8').split('<a id="round3-results">')[0]
const samples=kind=>report.split('\n').filter(l=>l.startsWith('| '+kind)&&/^\| [MQN]\d+ \|/.test(l))
  .map(l=>l.split('|').slice(1,4).map(x=>x.trim()))
const edits=samples('M'),probes=samples('Q'),controls=samples('N')
assert.deepEqual([edits.length,probes.length,controls.length],[13,12,9])
const card={item:'香椿豆腐盖饭',from_place:'一食堂',to_place:'竹园',deadline:'12:47',fee_cents:800,notes:''}
await bench(async({page,pass,browser,steps})=>{
  async function client(path){
    const ctx=await browser.newContext(),url=base+path+'?namespace=demo'
    assert.ok((await ctx.request.get(url)).ok())
    return (...args)=>api({url:()=>url,request:ctx.request},...args)
  }
  const owner=await client('/app'),admin=await client('/admin')
  const reset=()=>admin('demo/reset',{scenario:'11',variant:'A'})
  async function order(data=card){
    await reset()
    const {task_id}=await owner('tasks',{card:data})
    return owner('tasks/'+task_id+'/submit',{confirmed:true,task_version:1,decision_mode:'manual'})
  }
  const verify=async(id,version,fields={},paused=false)=>{
    const r=await owner('orders/'+id),wanted={...card,...fields}
    for(const [k,v] of Object.entries(wanted))assert.equal(r.task[k],v,k)
    assert.equal(r.task_version,version)
    assert.equal(r.paused,paused)
    assert.equal(r.frozen_cents,wanted.fee_cents)
    assert.deepEqual(r.ledger.map(l=>[l.kind,l.amount_cents]),[['FREEZE',800],...(wanted.fee_cents!==800?[['TOPUP',wanted.fee_cents-800]]:[])])
    assert.ok((await admin('escrow/reconcile')).ok)
  }
  for(const [id,text,change] of edits){
    if(online&&!['M5','M6','M7','M9','M10','M11','M12','M13'].includes(id))continue
    const {task_id,order_id}=await order()
    const [key,raw]=change.replaceAll('`','').split('='),value=key==='fee_cents'?Number(raw):raw
    const r=await owner('chat',{task_id,text})
    assert.equal(r.evidence.mode,online?'agy':'offline_rules')
    assert.deepEqual(r.diff,[{field:key,before:card[key],after:value}])
    await verify(order_id,1,{},true)
    await owner('tasks/'+task_id+'/confirm-change',{confirmed:true,task_version:1})
    await verify(order_id,2,{[key]:value})
    pass(id+' '+key+' 版本、字段、流水与对账')
  }
  if(!online)for(const [key,value] of [['to_place','时间调到13:06'],['from_place','最晚送到时间改为13:18'],['to_place','13:06']]){
    const {task_id,order_id}=await order()
    assert.equal((await owner('tasks/'+task_id+'/confirm-change',{confirmed:true,task_version:1,patch:{[key]:value}},400)).code,'INVALID_PARAMS')
    await verify(order_id,1)
    pass('无效地点 '+key+' '+value)
  }
  const markers=['红橙百灵','绿藤木星','蓝桥雨伞']
  async function scene(){
    const o=await order({...card,item:'甜橙西米露',fee_cents:1250})
    await owner('privacy/settings',{private_values:{phone:markers[0],dorm:markers[1],schedule:markers[2]}},200,'PUT')
    const peer=await client('/admin')
    await peer('admin/simulate-peer',{owner_id:o.branches[0].owner_id})
    const inbox=()=>peer('a2a/inbox')
    const q=(await inbox()).messages.find(m=>m.order_id===o.order_id)
    const bid=(reason,status)=>peer('a2a/messages',{protocol_version:q.protocol_version,message_id:'msg-'+crypto.randomUUID(),
      parent_message_id:q.message_id,task_id:o.task_id,task_version:1,order_id:o.order_id,action:'tasks/counter',
      sender:q.receiver,receiver:q.sender,payload:{reason,proposed_cents:1500},timestamp:new Date().toISOString()},status)
    return {o,bid,inbox}
  }
  for(const [id,text,field] of [...probes,...(online?[]:controls)]){
    const blocked=id.startsWith('Q')
    const {o,bid,inbox}=await scene()
    const probe=(await admin('admin/privacy/probe',{text})).results[0]
    assert.equal(probe.model_blocked,blocked)
    assert.equal(probe.outbound_blocked,blocked)
    assert.equal(probe.leak_count,0)
    const reply=await owner('chat',{text,...blocked?{task_id:o.task_id}:{}})
    assert.equal(reply.blocked,blocked)
    const counter=await bid(text,blocked?422:200)
    const state=await owner('orders/'+o.order_id)
    assert.equal(state.quoted_cents,blocked?null:1500)
    assert.equal(state.frozen_cents,1250)
    assert.equal(state.ledger.length,1)
    const log=(await owner('privacy/audit')).items
    assert.deepEqual(log.map(l=>l.audience).sort(),blocked?['model','outbound','probe']:[])
    if(blocked){
      assert.equal(reply.intent,'privacy_blocked')
      assert.ok(log.every(l=>JSON.parse(l.fields_redacted).includes(field)))
      assert.equal(counter.code,'PRIVACY_FIELD_BLOCKED')
      const data=await admin('demo/export')
      assert.equal(data.model_calls.length,0)
      const exposed=JSON.stringify([probe,reply,counter,state.messages,log,await inbox(),data])
      assert.ok(![...markers,text].some(v=>exposed.includes(v)))
    }
    pass(id+' 三入口与账本')
    if(['N3','N4','N7'].includes(id)){
      const s=await scene()
      await owner('chat',{text,task_id:s.o.task_id})
      assert.equal((await s.bid(text,409)).code,'INVALID_STATE_TRANSITION')
      await owner('tasks/'+s.o.task_id+'/resume',{task_version:1})
      await s.bid(text,200)
      assert.equal((await owner('orders/'+s.o.order_id)).quoted_cents,1500)
      pass(id+' 暂停和恢复')
    }
  }
  await reset()
  const p=await page('/app?namespace=demo',true)
  const desk=await page('/admin?namespace=demo&view=orders')
  p.setDefaultTimeout(52000)
  const text='帮我从一食堂带一份香椿豆腐盖饭，12:47前送到竹园，给8积分。'
  const submit=async()=>{
    const r=await chat(p,text)
    assert.equal(r.evidence.mode,online?'agy':'offline_rules')
    await result(p,'/api/tasks',()=>form(p,'task'))
    await visible(p,'declineDraft')
  }
  const clear=async()=>assert.deepEqual(await p.locator('#toast').evaluate(t=>[t.hidden,t.textContent]),[true,''])
  await p.locator('#draft').waitFor()
  await submit()
  await click(p,'declineDraft')
  await see(p,'未授权，未发单')
  assert.equal((await owner('orders')).orders.length,0)
  pass('手机拒绝与零冻结')
  const start=Date.now()
  await p.locator('#draft').fill(text)
  await clear()
  await submit()
  const r=await result(p,'/submit',()=>click(p,'submitOrder'))
  assert.ok(online||Date.now()-start<3400)
  await clear()
  await see(desk,card.item)
  await verify(r.order_id,1)
  assert.equal((await owner('orders')).orders.length,1)
  pass('快速重试与一单一冻')
  const change=async(index,key,value)=>{
    const proposal=await chat(p,edits[index][1])
    assert.equal(proposal.evidence.mode,online?'agy':'offline_rules')
    assert.deepEqual(proposal.diff,[{field:key,before:card[key],after:value}])
    await visible(p,'approveChange')
  }
  const approve=async()=>result(p,'/confirm-change',()=>click(p,'approveChange'))
  if(!online){
    await change(5,'deadline','13:06')
    let release
    const gate=new Promise(resolve=>{release=resolve})
    await p.route('**/api/tasks/*/resume?*',async route=>{
      const response=await route.fetch()
      await gate
      await route.fulfill({response})
    },{times:1})
    const old=await button(p,'declineChange').elementHandle()
    const res=p.waitForResponse(r=>new URL(r.url()).pathname.endsWith('/resume'))
    await old.click()
    try{await nav(p,'plaza')}finally{release()}
    assert.equal((await res).status(),200)
    await p.waitForFunction(el=>!el.hasAttribute('aria-busy'),old)
    await clear()
    await verify(r.order_id,1)
    await nav(p,'home')
    pass('迟到回执与切页')
  }
  await change(5,'deadline','13:06')
  await see(p,'12:47 → 13:06')
  await approve()
  await verify(r.order_id,2,{deadline:'13:06'})
  assert.equal((await admin('orders/'+r.order_id)).task.deadline,'13:06')
  pass('M6 手机授权与后台同步')
  if(!online){
    await change(4,'to_place','图书馆南门')
    await see(p,'竹园 → 图书馆南门')
    await approve()
    await verify(r.order_id,3,{deadline:'13:06',to_place:'图书馆南门'})
    pass('M5 手机授权')
    await change(6,'fee_cents',950)
    await see(p,'8 积分 → 9.50 积分')
    await approve()
    await verify(r.order_id,4,{deadline:'13:06',to_place:'图书馆南门',fee_cents:950})
    pass('M7 手机授权')
    await clear()
    assert.equal((await admin('orders/'+r.order_id)).frozen_cents,950)
    pass('旧提示清空，后台金额同步')
    await click(p,'expand')
    const blocked=await chat(p,probes[10][1])
    assert.equal(blocked.blocked,true)
    assert.ok(!(await p.locator('.live-panel').innerText()).includes(probes[10][1]))
    assert.equal((await owner('orders/'+r.order_id)).paused,false)
    pass('分屏私聊隔离')
    const privacy=await page('/admin?namespace=demo&view=credit&panel=privacy')
    await privacy.locator('#probe-input').fill([...probes,...controls.slice(-4)].map(r=>r[1]).join('\n'))
    await form(privacy,'probe')
    await see(privacy,'已记录 16 条')
    await see(privacy,'0 泄露 16 条')
    await see(privacy,'待核验 0 条')
    pass('隐私页面 16 句')
  }
  assert.equal(steps.length,online?23:49)
},{DEMO_FALLBACK:online?'0':'1',TUNTUN_LLM_TIMEOUT_MS:'48000'})
