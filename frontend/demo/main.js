import {qrSvg} from './qr.js'
import { showChecklist } from './checklist.js'
import * as api from '/shared/api.js'
import { $, btn, chip, clock, close, e, events, fatal, i, img, input, mine, row, sheet, toast, themeButton } from '/shared/ui.js'
const links={
  app:'/app?namespace=demo', admin:'/admin?namespace=demo&view=orders',
  peer:'/admin?namespace=demo&view=orders&panel=peer'
}
const route=[
  ['0:00','发布同学互助','在手机端说出物品、取件点、交接区、时间与预算。可现场修改，确认授权后检查冻结。','app'],
  ['0:40','展开实时协商','切换候选头像，查看每只豚豚的回复。让模拟同学尝试还价。','peer'],
  ['1:40','私聊插话','说「别加价，继续找」，核对冻结积分。改去图书馆南门，查看差异再授权。','app'],
  ['2:40','交接与放款','模拟同学接单，双方各自确认见面。模拟送达后由发单主人确认收到，核对同一单流水。','admin'],
  ['3:40','评价与日记','双方各评一次。预览脱敏分享图，开启偏好记忆后在新会话说「老样子」。','app'],
  ['4:30','隐私或超时','进入专项样例，运行隐私自测，或推进虚拟时钟观察未接单退款。','admin']
]
const trials={
  11:['一句话互助','发单 → 还价 → 插话 → 双方交接','app',''],
  12:['授权与隐私','核对授权范围，实测套话拦截','admin','&view=credit&panel=privacy'],
  13:['担保结算','冻结、放款、超时与争议拆分','admin','&view=ledger'],
  14:['互评与信用','复算信用，核对异常与正常组','admin','&view=credit'],
  15:['智能匹配','跑 10 条盲测和全员拒绝专项','admin','&view=peers&panel=blind'],
  16:['性格与记忆','新会话召回偏好，导出日记海报','app','&view=me']
}
const anchor=(path,text,cls='link')=>`<a href="${path}" class="${cls}" target="_blank" rel="noopener">${text} ${i('arrow-right',19)}</a>`
const gates=[
  ['main','空白起点',undefined,'恢复午间校园，重新发起互助。'],
  ['11','候选还价','B','自动模拟回应，仍需主人确认加价。'],
  ['13','交接与争议','dispute','手动接单后可提交争议，转人工裁决。'],
  ['13','未接单超时','timeout','发单后保持未接，再推进 60 分钟。'],
  ['13','空账本限额','limits','清空演示流水，重置单笔与每日额度。']
]
let scenarios=[],health,orders=[],step=0,selected='',choice,actor
function ready(){
  return actor.actor_type==='admin'&&(!actor.namespace||actor.namespace==='demo')
}
function controls(){
  const now=clock(health),date=campusDate()
  return `<div class="stack"><div class="between"><h2 class="line">${i('clock')}虚拟校园时钟</h2><b id="campus-time">${e(now)}</b></div>
  <form data-form="clock" class="line"><label>虚拟日期<input name="date" type="date" value="${e(date)}"></label>${input('time','调整至',now==='—'?'':now,'type="time" required')}<button class="primary">设置时间</button>${btn('jump','前进 60 分钟','secondary')}${btn('nextDay','次日同一时间','secondary')}</form><p id="dateProof" role="status" class="sub">${e(date)}　跨日后可再次核对每日累计额度。</p>
  <div class="between"><h2>样例起点</h2>${chip('仅演示空间','good')}</div>
  <div class="pair">${gates.map(([k,l,,description],idx)=>{
    const d=scenarios.find(st=>String(st.scenario||st.id)===k)
    return btn('choose',`<b>${'ABCDE'[idx]}　${l}</b><span>${e(description||d?.description||d?.title||('场景 '+k))}</span>`,'scenario',idx)
  }).join('')}</div>
  <p class="sub">恢复会替换演示空间内的记录。起点由服务端场景决定，接单、见面和结算仍需相应身份确认。</p>
  <div id="receipt">${selected?e(selected):''}</div>
  <div id="pending">${pending()}</div></div>`
}
function pending(){
  return orders.filter(o=>['FROZEN','NEGOTIATING'].includes(o.status)).map(o=>`<div class="between entry"><span>${e(o.order_id)} · ${e(o.title)}</span>${btn('timeout','检查超时退回','secondary',o.order_id)}</div>`).join('')
}
let address=location.origin
function updateModel(){
  const node=$('#model-status')
  if(!node)return
  const {llm_status,label}=health.llm
  node.innerHTML='<span class="dot '+(llm_status==='online'?'live':llm_status==='warming'?'warming':'')+'"></span>'+e(label)
}
function codes(){
  const holder=$('#qr-codes'),hint=$('#server-hint')
  holder.replaceChildren()
  try{
    const raw=address.trim()
    if(!raw||/[\\\s?#@]/.test(raw))throw Error()
    const lan=/^(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.|\[::1\])/.test(raw)
    const url=new URL(/^https?:\/\//i.test(raw)?raw:(lan?'http:':'https:')+'//'+raw)
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password||url.pathname!=='/')throw Error()
    const local=/^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(url.hostname)
    hint.textContent=local?'当前地址只能在电脑上打开，请换成手机可访问的域名或局域网地址。':
      url.protocol!=='https:'?'同一局域网可试用。安装、语音和静态缓存建议使用 HTTPS。':'二维码由本页生成，地址不会提交到第三方。'
    holder.innerHTML=[['主空间','/app'],['演示空间','/app?ns=demo']].map(([label,path])=>{
      const link=url.origin+path
      return '<a target="_blank" rel="noopener noreferrer" href="'+e(link)+'">'+qrSvg(link)+'<strong>'+label+'</strong><small>'+path+'</small></a>'
    }).join('')
  }catch{hint.textContent='请输入有效的服务器域名或带协议的地址，不含路径、参数或账号。'}
}
function render(){
  $('#root').innerHTML=`<header class="between"><h1 class="line">${img(mine)}豚豚 <span>同学互助 · 现场演示台</span></h1>
    <div class="line wrap">${themeButton()}${chip('虚拟积分沙盒') }${anchor(links.app,'手机用户端')}${anchor(links.peer,'模拟同学端')}${anchor(links.admin,'管理后台')}${btn('dual',i('workbench')+'双端同屏','primary')}</div></header>
    <main>
    <section class="card install">
      <div class="stack"><div class="between wrap"><h2>iPhone 扫码上机</h2>
        <div class="line wrap"><span id="model-status" class="line" role="status"></span>${btn('probe','立即重测模型连接','secondary')}</div>
      </div>
      <ol><li>用 iPhone 相机扫码，在 Safari 中打开。</li><li>轻点底部的「分享」。</li><li>选「添加到主屏幕」，从桌面打开豚豚，全屏操作。</li></ol>
      <p>电脑后台与手机选择同一空间，订单和积分会实时同步。演练请扫右侧演示码。</p>
      <div>${input('server','手机可访问的服务器地址',address,'id="server-address" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="server-hint"')}
      <p id="server-hint" class="sub" role="status"></p></div></div>
      <div id="qr-codes"></div>
    </section>
    <section class="grid"><article class="card">${controls()}</article>
      <article class="card"><div class="between"><h2>5 分钟主线</h2>${chip('主人亲自授权')}</div>
      ${route.map(([t,name,detail,to],k)=>`<div class="step ${k===step?'current':''}">${btn('step',`<b>${t}</b><div><h3>${name}</h3><p>${detail}</p></div>`,'line grow',k)}${anchor(links[to],i('chevron-right'))}</div>`).join('')}</article>
    </section>
    <section class="card stack"><h2>六单独立验收 · 25 项核对指引</h2>
      <div class="trials">${Object.entries(trials).map(([no,[name,info,to,query]])=>`<article><h3><span>#${no}</span> ${name}</h3><p>${info}</p><div class="line wrap">${btn('guide','5 分钟路线','primary',no)}${btn('trial','恢复样例','secondary',no)}${anchor('/'+to+'?namespace=demo'+query,'直达')}</div></article>`).join('')}</div></section>
    </main>`
  $('#server-address').addEventListener('input',event=>{address=event.target.value;codes()})
  updateModel()
  codes()
}
async function refresh(){
  ;[health,orders]=await Promise.all([api.health(),api.orders()])
  updateModel()
  if($('#campus-time'))$('#campus-time').textContent=clock(health)
  if($('#pending'))$('#pending').innerHTML=pending()
}
function select(scenario,title,variant){
  choice={scenario,variant,title}
  sheet('恢复演示样例',`<div class="stack"><h3>${e(title)}</h3><p>仅重置隔离演示空间中的样例，当前演示记录将被替换。</p>${btn('reset','确认恢复','primary')}${btn('close','取消','secondary')}</div>`)
}
function campusDate(){
  const date=health.clock?.date||health.virtual_date||health.clock?.now||health.now||health.virtual_time||health.clock
  return String(date).match(/\d{4}-\d\d-\d\d/)?.[0]||''
}
function tomorrow(){
  const date=campusDate()||$('[name=date]').value
  if(!date)throw Error('请先选择当前虚拟日期')
  return new Date(Date.parse(date+'T00:00:00Z')+86400000).toISOString().slice(0,10)
}
async function adjust(time,date=campusDate()){
  if(!/^\d\d?:\d\d$/.test(time))throw Error('请先设置校园时间')
  if(!ready())throw Error('请先返回演示管理员')
  await api.post('/api/demo/clock',{time,date:date||undefined})
  await refresh()
  const confirmed=campusDate()
  $('[name=time]').value=clock(health)
  $('[name=date]').value=confirmed
  const check=date&&date!==confirmed?'目标日期未核实，请检查服务端时间。':'以服务端回执为准。'
  $('#dateProof').textContent='虚拟校园 '+(confirmed||'日期待核验')+' '+clock(health)+' · '+check
  toast(date&&date!==confirmed?'尚未确认跨日':'已读取最新校园时钟')
}
events({
  probe:async(_,button,notify)=>{
    if(!ready())throw Error('请返回演示管理员')
    button.textContent='正在重测…'
    try{
      await api.post('/api/llm/probe',{})
      await refresh()
      notify(health.llm.fallback_enabled?'已开启强制离线，未发起请求':health.llm.label)
    }finally{button.textContent='立即重测模型连接'}
  },
  dual:()=>{
    sheet('双端同屏',`<div class="dual"><iframe title="手机用户端" src="${links.app}"></iframe><iframe title="管理后台" src="${links.admin}"></iframe></div>`,'dual')
  },
  step:k=>{step=+k;render()},
  choose:k=>select(...gates[k]),
  guide:no=>showChecklist(no,trials[no][0]),
  nextDay:()=>adjust(clock(health),tomorrow()),
  trial:no=>select(no,trials[no][0],String(no)==='13'?'dispute':undefined),
  reset:async()=>{
    if(!ready())throw Error('请先返回演示管理员')
    const {scenario,variant,title}=choice
    const result=await api.post('/api/demo/reset',{scenario,variant})
    close()
    await refresh()
    selected='已恢复 · '+title+' · '+(result.empty_ledger?'空流水':result.decision_mode==='manual'?'手动确认':'自动演练')+'　演示空间共 '+orders.length+' 单'
    render()
  },
  timeout:async id=>{await api.post(`/api/orders/${api.id(id)}/timeout-scan`);await refresh();toast('已检查，请查看订单状态')},
  jump:()=>{
    const [h,m]=clock(health).split(':')
    if(!m)throw Error('请先设置校园时间')
    return adjust(String((+h+1)%24).padStart(2,'0')+':'+m,+h===23?tomorrow():campusDate())
  },
  exit:async()=>{await api.post('/api/session/exit-simulate');location.reload()}
},{clock:({time,date})=>adjust(time,date)})
async function start(){
  actor=await api.session()
  if(actor.actor_type==='simulated_peer'){
    $('#root').innerHTML=`<div class="card stack">当前是模拟同学主人，返回管理员后才可调整演示空间。${btn('exit','返回管理员','primary')}</div>`
    return
  }
  if(!ready())throw Error('请重新打开 /demo 建立演示管理会话。当前已停用恢复与调时。')
  scenarios=api.list(await api.get('/api/demo/scenarios'),'scenarios')
  await refresh()
  render()
  const orderNo=new URLSearchParams(location.search).get('order')
  if(Object.hasOwn(trials,orderNo))showChecklist(orderNo,trials[orderNo][0])
  api.subscribe(actor,refresh,()=>{})
}
start().catch(fatal)
