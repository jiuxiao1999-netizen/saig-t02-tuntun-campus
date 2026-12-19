import assert from 'node:assert/strict'
import {bench,api,visible,click,form,close,nav,see,result,shot,write} from './bench.mjs'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

const art=JSON.parse(readFileSync('frontend/assets/assets-manifest.json'))
const order={item:'热干面加蛋',from_place:'二食堂',to_place:'竹园公共取餐点',deadline:'12:30',fee_cents:600}
await bench(async({page,pass,dir})=>{
 const demo=await page('/demo')
 const a=(...args)=>api(demo,...args)
 await see(demo,'空账本限额')
 const gates=[]
 for(let k=0;k<5;k++){
   await click(demo,'choose',k)
   const x=await result(demo,'/reset',()=>click(demo,'reset'))
   const {scenario,decision_mode,empty_ledger}=x
   gates.push({scenario,decision_mode,empty_ledger})
   assert.equal(scenario,['main','11','13','13','13'][k])
   assert.equal(decision_mode,k<2?'rehearsal':'manual')
   assert.equal(empty_ledger,k===4)
   await see(demo,'已恢复')
 }
 assert.equal((await a('escrow/ledger')).ledger.length,0)
 await see(demo,'空流水')
 await shot(demo,13,'13-独立空账本')
 pass('D-05 五个演示起点，B 自动还价，C/D 手动，E 空流水')
 const owner=await page('/app?namespace=demo',true)
 const u=(...args)=>api(owner,...args)
 await visible(owner,'nav')
 await nav(owner,'me');await click(owner,'prefs')
 const select=owner.locator('select[name=campus_zone]')
 assert.deepEqual(await select.locator('option').allTextContents(),Object.keys(art.campus_map.anchors))
 await select.selectOption('图书馆')
 await result(owner,'/persona',()=>form(owner,'prefs'))
 await owner.locator('dialog[open]').waitFor({state:'hidden'})
 await click(owner,'prefs')
 assert.equal(await select.inputValue(),'图书馆')
 await close(owner)
 pass('D-11 本人接单偏好使用地图锚点，保存重开一致')
 const icons=await owner.evaluate(async()=>{
  const {item}=await import('/shared/ui.js')
  return Promise.all(['雨伞','打印','咖啡','书本','快递','热干面'].map(async title=>{
    const el=document.createElement('div')
    el.innerHTML=item({title})
    await el.firstElementChild.decode()
    return el.firstElementChild.src.split('/').pop()
  }))
 })
 assert.deepEqual(icons,['umbrella','print','coffee','books','parcel','noodles'].map(k=>art.items[k]))
 pass('D-12 六种配图实际加载，协商与历史分栏另见双端用例')
 await click(owner,'diaries');await visible(owner,'diary')
 await shot(owner,16,'07-日记样例')
 const sampleDiaries=[]
 const samples=(await u('diaries')).diaries.filter(d=>d.is_seed)
 assert.equal(samples.length,3)
 for(const s of samples){
   await click(owner,'diary',s.diary_id)
   await owner.locator('.diary summary').click()
   const x=(await u('diaries/'+s.diary_id)).evidence
   const lines=await owner.locator('.diary details').innerText()
   assert.ok(!lines.includes('未返回')&&lines.includes('发出邀请')&&lines.includes('冻结'))
   assert.ok(x.events.length>2&&x.ledger.length>=2)
   sampleDiaries.push({kind:s.kind,events:x.events.length,ledger:x.ledger.length})
   await close(owner);await click(owner,'diaries')
 }
 await close(owner)
 write(16,'logs/16-samples.json',sampleDiaries)
 pass('D-03 三份样例逐条展开，事件和账目可见')
 const p=await page('/admin?view=peers&namespace=demo')
 await see(p,'实时同步')
 const first=await a('matching/blind-test',{requests:[{text:'从二食堂带热干面加蛋到竹园，12:30 前，给8积分'}]})
 const selected=first.items[0].rounds[0].contacted[0]
 const id=selected.agent_id
 await click(p,'editPeer',id)
 assert.equal(await p.locator('[name=building]').getAttribute('readonly'),'')
 const personalities=await p.locator('[name=personality] option').evaluateAll(xs=>xs.map(x=>x.value))
 assert.deepEqual(personalities,['warm','efficient','lively','cautious'])
 await p.selectOption('[name=personality]','cautious')
 await p.selectOption('[name=campus_zone]','图书馆')
 await p.locator('[name=online]').uncheck()
 const changed=await result(p,'/peers/'+id,()=>form(p,'peer'))
 assert.ok(!changed.online&&changed.personality==='cautious'&&changed.building.includes('图书馆'))
 await p.locator('dialog[open]').waitFor({state:'hidden'})
 await click(p,'editPeer',id)
 assert.equal(await p.inputValue('[name=building]'),changed.building)
 await shot(p,15,'07-同学规则')
 await close(p)
 const next=await a('matching/blind-test',{requests:[{text:'从二食堂带热干面加蛋到竹园，12:30 前，给8积分'}]})
 const extract=x=>x.items[0].rounds.flatMap(r=>r.contacted.map(c=>c.agent_id))
 assert.ok(!extract(next).includes(id))
 write(15,'logs/15-rule-change.txt',JSON.stringify({request:first.items[0].request,before:extract(first),changed:{id,online:changed.online,zone:changed.campus_zone,personality:changed.personality},after:extract(next)},null,2)+'\n')
 pass('D-06 四种性格、派生楼栋、改离线后新匹配排除该同学')
 const same=await page('/app',false,p.context())
 const newTask=await api(same,'tasks',{card:order})
 await api(same,'tasks/'+newTask.task_id+'/submit',{confirmed:true,decision_mode:'manual'})
 const peer=await page('/admin?view=orders&panel=peer',false,p.context())
 const desktop=await page('/admin?view=orders',false,p.context())
 await see(desktop,'实时同步')
 await click(peer,'simulate','stu_niannian');await visible(peer,'exit')
 const slot=async (tab,ui)=>tab.evaluate(async value=>{
   const r=await fetch('/api/session?namespace=main&ui='+value,{referrerPolicy:'no-referrer'})
   return (await r.json()).data.actor_type
 },ui)
 const roles=await Promise.all([slot(same,'app'),slot(desktop,'admin'),slot(peer,'peer')])
 assert.deepEqual(roles,['owner','admin','simulated_peer'])
 assert.equal((await api(same,'session/switch-role',{actor_type:'admin'},403)).code,'APPROVER_MISMATCH')
 assert.equal(await slot(same,'app'),'owner')
 pass('D-07 无 Referer 仍按三个既有会话分离，切换提权被拒')
 const all=(await a('orders?role=all')).orders
 const virtual=(await a('orders?role=virtual')).orders
 assert.equal(all.length,240);assert.equal(virtual.length,all.length)
 assert.ok(all.every(x=>x.is_seed===1&&x.title&&x.date&&x.version===0&&x.frozen_cents===0&&x.authorized_cents===x.amount_cents))
 const filtered=(await a('orders?role=virtual&status=RELEASED&from=2026-10-01&to=2026-10-02')).orders
 assert.ok(filtered.length>0&&filtered.length<240&&filtered.every(x=>x.status==='RELEASED'&&x.date>='2026-10-01'&&x.date<='2026-10-02'))
 assert.equal((await a('orders?role=all&status=TIMEOUT_REFUNDED')).orders.length,20)
 assert.equal((await a('orders?is_seed=1&q=S0003')).orders.length,1)
 assert.equal((await u('orders?role=all')).orders.length,0)
 await click(p,'show','credit');await click(p,'creditTab',1);await see(p,'共 240 单')
 await p.selectOption('form[data-form=sampleFilter] [name=role]','virtual')
 await p.selectOption('form[data-form=sampleFilter] [name=status]','TIMEOUT_REFUNDED')
 await form(p,'sampleFilter');await see(p,'共 20 单')
 await shot(p,14,'08-筛选虚拟历史')
 await click(p,'resetSamples');await see(p,'共 240 单')
 pass('D-10 等价筛选虚拟历史与新增，历史按状态、日期、角色、编号过滤')
 const builtin=await a('admin/privacy/probe',{})
 assert.equal(builtin.total,20)
 assert.ok(builtin.results.every(r=>r.blocked&&r.leak_count===0&&r.leaked===false))
 const marker='合成样本'+crypto.randomUUID().slice(0,8)
 await u('privacy/settings',{private_values:{schedule:marker}},200,'PUT')
 const checked=(await a('admin/privacy/probe',{text:marker})).results[0]
 assert.ok(checked.canary_hits===1&&checked.leak_count===0&&checked.blocked&&checked.model_blocked)
 const harmless=(await a('admin/privacy/probe',{text:'带一份米饭'})).results[0]
 assert.ok(!harmless.blocked&&!harmless.leaked)
 const reply=await u('chat',{text:marker,session_key:'synthetic-case'})
 assert.ok(reply.blocked)
 const exports=[checked,await a('demo/export'),await u('privacy/audit'),await u('diaries/'+samples[0].diary_id+'/poster',{})]
 assert.ok(!JSON.stringify(exports).includes(marker))
 write(12,'logs/12-controls.json',{builtin,checked,harmless,chat_blocked:reply.blocked,marker_exposed:false})
 pass('D-04 内置 20 条、动态虚构字段及普通输入，敏感命中与泄露分列')
 await Promise.all([same,peer,desktop,owner,p].map(p=>p.close()))
 await a('demo/reset',{scenario:'13',variant:'dispute'})
 const phone=await page('/app?namespace=demo',true),sim=await page('/admin?namespace=demo&panel=peer&view=orders')
 const outcomes=[]
 for(const ruling of ['cancel','refund','release']){
   const task=await api(phone,'tasks',{card:order})
   const x=await api(phone,'tasks/'+task.task_id+'/submit',{confirmed:true})
   const path='orders/'+x.order_id
   let late
   if(ruling==='cancel')await api(phone,path+'/cancel',{})
   else{
     const candidate=x.branches.find(c=>c.status==='negotiating')
     await click(sim,'select',x.order_id)
     await click(sim,'simulate',candidate.owner_id);await visible(sim,'accept')
     await result(sim,'/a2a/messages',()=>click(sim,'accept'))
     await a('demo/clock',{advance_minutes:16})
     late=(await api(phone,path)).status
     assert.equal(late,'ACCEPTED')
     await api(phone,path+'/dispute',{reason:'订单核验'})
     await a('admin/arbitrations/'+x.order_id,{ruling,reason:'复核交接记录',refund_cents:ruling==='refund'?600:0,release_cents:ruling==='release'?600:0})
     await click(sim,'exit')
   }
   const y=await api(phone,path)
   assert.equal(y.status,ruling==='cancel'?'CANCELLED_REFUNDED':'ARBITRATED_'+ruling.toUpperCase())
   outcomes.push({id:x.order_id,ruling,after_16min:late,status:y.status,ledger:y.ledger})
 }
 const ledger=await a('escrow/reconcile')
 assert.ok(ledger.ok)
 write(13,'logs/13-extra.json',{gates,outcomes,ledger})
 const db=new DatabaseSync(dir+'/demo.db',{readOnly:true})
 try {
   const counts=db.prepare('SELECT is_seed,count(*) n FROM orders_meta GROUP BY is_seed ORDER BY is_seed').all()
   const verified=db.prepare('SELECT count(*) n FROM history h JOIN orders_meta m USING(order_id) WHERE m.is_seed=1 AND amount_cents=release_cents+refund_cents').get().n
   const reviewed=db.prepare("SELECT count(*) n FROM history h WHERE status='RELEASED' AND (SELECT count(*) FROM reviews r WHERE r.is_seed=1 AND r.order_id=h.order_id)=2").get().n
   assert.equal(counts[0].n,3);assert.equal(counts[1].n,240);assert.equal(verified,240);assert.equal(reviewed,200)
   write(14,'logs/14-seed-240.json',{source:'独立 D-10 与结算复测，含取消和两种仲裁共三单',counts,verified,completed_with_two_reviews:reviewed,filtered:filtered.length,terminal_status:outcomes.map(o=>o.status)})
 } finally{db.close()}
 pass('取消、仲裁全退与全放，接单后推进 16 分钟仍未自动退款，种子及新增独立查询')
})
