import * as api from '/shared/api.js'
import { $, $$, avatar, badge, btn, chip, clock, close, e, empty, events, fatal, i, ib, img, item, mine, modal, money, peerName, row, sheet, toast, themeButton } from '/shared/ui.js'
import { orderDesk } from './orders.js'
import { tools, diagnostics } from './tools.js'
const sections={
  dashboard:['workbench','工作台'],orders:['orders','互助订单'],peers:['tuntun-face','豚豚管理'],
  ledger:['ledger','担保账本'],disputes:['scale','争议处理'],credit:['credit-shield','信用管理'],safety:['shield-check','防骚扰演示']
}
const params=new URLSearchParams(location.search)
const initial=params.get('view')||location.hash.slice(1)
const s={
  page:Object.hasOwn(sections,initial)?initial:'dashboard',panel:params.get('panel'),
  orders:[],peers:[],selected:params.get('order_id'),actor:null,health:{},online:false,
  get sim(){return this.actor?.actor_type==='simulated_peer'},show,refresh,switchSession
}
const desk=orderDesk(s),panels=tools(s)
let unsubscribe,revision=0
function shell(){
  $('#root').innerHTML=`<aside>
    <div class="logo line">${img(mine)}豚豚</div>
    <nav>${Object.entries(sections).map(([id,[icon,title]])=>btn('show',i(icon,26)+title,'line',id,title)).join('')}</nav>
    <div class="identity line">${img(mine)}${i('settings',20)}${s.sim?'虚拟主人会话':'管理员'}</div></aside>
    <main><header class="top between"><h1></h1>
      <div class="line">${themeButton()}<span id="live" class="line"></span>${chip('虚拟积分沙盒')}<span class="line" id="clock"></span>${ib('notifications','bell','待办通知',26)}</div>
    </header><section id="work"></section></main>`
  if(s.sim)for(const b of $$('nav button'))b.disabled=true
  sync(s.online)
}
function sync(connected){
  s.online=connected
  if($('#live'))$('#live').innerHTML=`<span class="dot ${connected?'live':''}"></span>${connected?'实时同步':'正在重新连接…'}`
}
function metric(title,value,action,valueId,icon,cls=''){
  return btn(action,`<div class="between">${title}${i(icon,23)}</div><strong class="${cls}">${e(value??'—')}</strong>`,'card metric',valueId)
}
async function dashboard(){
  const [d,q,stats]=await Promise.all([api.get('/api/admin/dashboard'),api.get('/api/admin/auth-queue'),api.get('/api/admin/model-stats')])
  const pending=api.list(q,'queue','pending','authorizations')
  const active=s.orders.filter(o=>!o.is_seed&&!/RELEASED|REFUNDED|ARBITRATED/.test(o.status))
  const recent=[...s.orders].filter(o=>!o.is_seed).sort((a,b)=>String(b.updated_at).localeCompare(String(a.updated_at))).slice(0,12)
  return `<div class="stack">
    <div class="metrics">
    ${metric('进行中的同学互助',d.active_orders??d.ongoing_orders??active.length,'show','orders','orders')}
    ${metric('待主人授权',d.pending_auth_count??d.pending_authorizations??pending.length,'notifications','','lock')}
    ${metric('争议与异常',d.abnormal_orders??d.disputed_orders??active.filter(o=>o.status==='DISPUTED').length,'show','disputes','scale')}
    ${metric('四重对账',s.audit.ok?'账目一致':'待复核','show','ledger','shield-check',s.audit.ok?'green':'red')}</div>
    <div class="board"><div class="card pad"><h2>最近动态</h2>
    ${recent.map(o=>btn('openOrder',`${item(o)}<b class="grow">${e(o.title)}</b><small>${e(o.order_id)}</small>${badge(o)}<small>${e(o.updated_at?.slice(11,16))}</small>${i('chevron-right',18)}`,'recent line',o.order_id)).join('')||empty('等待第一笔互助，发单后会在这里同步')}</div>
    <div class="stack"><div class="card stack pad"><h2>校园在线</h2>
    <div class="cluster">${s.peers.filter(p=>p.online??p.is_online).slice(0,6).map(p=>avatar(p)).join('')}</div>
    <b>${e(d.online_agents??s.peers.filter(p=>p.online??p.is_online).length)} 只豚豚在线</b>
    ${btn('show','管理虚拟同学 '+i('arrow-right',19),'secondary','peers')}</div>
    <div class="card pad stack"><h2>担保池</h2>${row('托管中',money(s.audit.pool_cents)+' 积分')}
    <p class="sub">管理员只能查看脱敏记录。加价、见面和位置分享由主人亲自授权。</p>
    <a class="link" href="/demo" target="_blank" rel="noopener">打开现场演示台 ${i('arrow-right',18)}</a></div></div></div>
    ${diagnostics(stats)}</div>`
}
const loading=new Set()
let switching=false
async function switchSession(apply){
  if(switching)return
  switching=true
  unsubscribe?.()
  const old=$('#root')
  old.inert=true
  try {
    // Drain the previous identity's requests before changing its session.
    await Promise.allSettled([...loading])
    await apply()
  } finally {
    switching=false
    try{await init()}finally{old.inert=false}
  }
}
async function refresh(batch=new Set()){
  if(switching)return
  const pending=loadSnapshot(batch)
  loading.add(pending)
  try{await pending}finally{loading.delete(pending)}
}
async function loadSnapshot(batch) {
  const n=++revision
  const page=s.page, work=$('#work')
  if(batch.has('demo.reset'))s.selected=null
  const [health,orders,peers,audit]=await Promise.all([api.health(),api.orders(),s.sim?[]:api.get('/api/admin/peers'),s.sim?{}:api.reconcile()])
  if(n!==revision)return
  Object.assign(s,{health,orders,peers:api.list(peers,'peers','agents'),audit})
  $('#clock').innerHTML=i('clock',18)+'虚拟校园 '+e(clock(health))
  // Probe results are local to this tab. Keep its editable form and scroll anchor mounted.
  if(batch.size&&(page==='safety'||page==='credit'&&work.querySelector('#probes')))return
  const html=await (s.sim?desk.simulated():page==='dashboard'?dashboard():page==='orders'?desk.html():panels[page]())
  if(n!==revision)return
  if(batch.size && work.contains(document.activeElement)&&document.activeElement?.matches('input,select,textarea'))return
  const scrolls=new Map($$('[data-scroll]',work).map(el=>[el.dataset.scroll,[el.scrollTop,el.scrollHeight-el.scrollTop-el.clientHeight<28]]))
  const current=work.scrollTop
  work.innerHTML=html
  work.scrollTop=current
  for(const el of $$('[data-scroll]',work)){
    const pos=scrolls.get(el.dataset.scroll)
    el.scrollTop=el.hasAttribute('data-follow')&&(!pos||pos[1])?el.scrollHeight:pos?.[0]||0
  }
  if(modal.dataset.view==='graph')await desk.graph()
}
async function show(key,preserve=false){
  if(!sections[key]||s.sim&&key!=='orders')return
  close()
  if(!preserve)s.panel=null
  s.page=key
  for(const b of $$('nav button'))b.classList.toggle('active',b.dataset.value===key)
  $('.top h1').textContent=s.sim?'虚拟主人会话':sections[key][1]
  $('#work').className=key==='orders'&&!s.sim?'order-desk':''
  $('#work').innerHTML=empty('正在同步…')
  await refresh()
}
async function init(){
  unsubscribe?.()
  s.actor=await api.session()
  if(!['admin','simulated_peer'].includes(s.actor.actor_type)||s.actor.namespace&&s.actor.namespace!==api.namespace)throw Error('请重新打开 /admin 建立管理会话')
  shell()
  // A restart can interrupt initial rendering before the stream has a cursor.
  let interrupted=false
  try{await show(s.sim?'orders':s.page,true)}
  catch(err){
    if(!err.network)throw err
    interrupted=true
    sync(false)
  }
  unsubscribe=api.subscribe(s.actor,refresh,sync,interrupted)
}
events({
  ...desk.actions,...panels.actions,
  show:k=>show(k),openOrder:async id=>{s.selected=id;await show('orders')},
  notifications:async()=>{
    if(s.sim)return toast('当前为模拟同学主人，仅接收自己的邀请')
    const d=await api.get('/api/admin/auth-queue')
    sheet('待主人处理授权',`<p class="sub">仅主人可以确认加价、见面与位置分享。</p>`+
      (api.list(d,'queue','pending','authorizations').map(a=>btn('openOrder',e(a.order_id)+' '+e(a.summary||a.kind||a.type)+i('chevron-right'),'line entry',a.order_id)).join('')||empty('目前没有待处理授权')))
  }
},{...desk.forms,...panels.forms})
init().catch(fatal)
