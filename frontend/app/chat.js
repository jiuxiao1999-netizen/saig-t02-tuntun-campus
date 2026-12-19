import {accountBar} from './account.js'
import * as api from '/shared/api.js'
import { $, expiryLabel, avatar, btn, cents, chip, clearToast, close, e, empty, hero, i, ib, img, input, mine, money, peerName, pid, points, row, seeking, sheet, status, time, toast, themeButton } from '/shared/ui.js'

const ratingHint=n=>n+' 星 · '+['','不满意','有待改进','还可以','很满意','超赞'][n]
const templates=['帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿积分 6 积分','帮我从东门取个快递，下午 3 点前送到图书馆，给 8 积分','现在到哪一步了，为什么？','别加价，继续找','我改去图书馆南门了','先暂停','不要告诉别人我的宿舍','老样子']
const fields={item:'物品或事项',from_place:'取件点',to_place:'交接区域',coarse_area:'粗略区域',deadline:'截止时间',fee_cents:'跑腿积分',budget_cents:'预算',notes:'备注'}
const display=(key,v)=>key.includes('cents')?points(v)+' 积分':v
const sender=m=>m.sender??m.sender_agent
const receiver=m=>m.receiver??m.receiver_agent
const branch=m=>pid(m.branch_peer_id)
// Older model status messages could sound like a binding acceptance before the lock.
// Render an event label for those only. Preserve the receipt and user-authored text.
function roomTurn(m) {
  if(m.action!=='tasks/status'||m.payload?.task_state!=='negotiating'||!['agent_model','auto_policy'].includes(m.decision_source))return m
  const owner=sender(m)?.role==='owner_agent'
  const claim=/我(?:来|能|可以|已经|就)?接(?:下|单|啦|了|这|[，。！～~])|已(?:经)?接单|包在我身上|我来(?:取|带|送|跑)|这单交给我/
  if(claim.test(m.summary)||owner&&/我顺路|我能送|我来送|继续匹配|交接细节|谢谢你接/.test(m.summary))
    return {...m,summary:owner?'［已收到候选反馈，当时尚未定人］':'［候选意向，尚未确认接单］'}
  return m
}
const turns=stream=>stream.messages.filter(m=>m.summary && m.result?.ok!==false).map(roomTurn)
export function parties(stream,peers) {
  const all=new Map()
  for(const p of stream.branches){
    const k=pid(p)
    if(k&&k!=='system'&&!all.has(k))all.set(k,peers.find(x=>pid(x)===k)||p)
  }
  return [...all.values()]
}
export function bubbles(stream,peers,filter='',self='stu_me') {
  let lines=turns(stream).filter(m=>!filter||branch(m)===filter)
  const known=[...peers,...stream.branches]
  return lines.map(m=>{
    const from=sender(m), me=pid(from)===pid(self)
    return `<article class="bubble-line ${me?'out':''}">${avatar(known.find(x=>pid(x)===pid(from))||from)}
      <div><div class="byline">${e(peerName(from,known))}<small> → ${e(peerName(receiver(m),known))}</small></div>
      <p>${e(m.summary)}</p></div></article>`
  }).join('')||empty('还没有协商消息')
}
function shortcuts(m){
  if(!m.nav_chips?.length)return ''
  const p=m.preview
  const actions=['credit','diaries','poster','ledger','privacy','map','personality','tryStyle','remember','negotiation']
  return `<div class="chat-links" data-origin="${e(m.memory_message_id||'')}">${p?`<section class="glass diary-preview"><small>${p.sample?'样例 · ':''}${e(p.at)}</small><h3>${e(p.title)}</h3><p>${e(p.summary)}</p></section>`:''}
    <div class="draft-chips">${m.nav_chips.filter(c=>actions.includes(c.action)).map(c=>btn(c.action,e(c.label),'',c.value)).join('')}</div></div>`
}
function draftSummary(t){
  const route=[t.from_place,t.to_place].filter(Boolean).join(' → ')
  const bits=[t.item,route,t.deadline,t.fee&&t.fee+' 积分'].filter(Boolean)
  return `<section class="draft-preview" aria-label="已识别草稿">
    <div class="draft-pill">${i('orders',18)}<span>草稿 · ${e(bits.join(' · ')||'待填写')}</span></div>
    <div class="draft-chips">${t.chips.map(x=>btn('quickReply',e(x),'',x)).join('')}${btn('openDraft',i('edit',16)+'展开卡片手动填')}</div>
  </section>`
}
function inlineAction(a){
  const n=money(a.amount_cents)
  const labels={
    release_escrow:`确认收货并放款 ${n} 积分给 ${a.helper}`,
    cancel_order:`确认取消订单 #${a.order_id} 并退回 ${n} 积分`,
    dispute_order:'发起担保争议并转人工仲裁',
    rate_order:'一键提交互评',
    approve_counter:`接受 ${money(a.quoted_cents)} 积分报价，补冻 ${money(a.quoted_cents-a.amount_cents)} 积分`
  }
  const field=a.kind==='dispute_order'?input('reason','争议原因（积分将继续冻结）',a.reason,'required maxlength="120"'):
    a.kind==='rate_order'?`<div class="between"><b>给${e(a.helper)}的评价</b><output class="rating-hint" aria-live="polite">${ratingHint(+a.stars)}</output></div>
      <div class="rating" role="group" aria-label="选择星级">
        ${[1,2,3,4,5].map(n=>`<button type="button" data-stars="${n}" class="${n<=a.stars?'lit':''}" aria-label="${n} 星" aria-pressed="${n===+a.stars}">★</button>`).join('')}
        <select name="stars" aria-label="星级" style="position:absolute;width:1px;min-height:1px;height:1px;padding:0;opacity:0;pointer-events:none" tabindex="-1">${[5,4,3,2,1].map(n=>`<option value="${n}" ${+a.stars===n?'selected':''}>${'★'.repeat(n)} ${n} 星</option>`).join('')}</select>
      </div>
      <div class="review-tags">${['守时靠谱','沟通顺畅','物品完好','顺路高效'].map(tag=>`<label><input type="checkbox" name="tags" value="${tag}" ${a.tags?.includes(tag)?'checked':''}><span>${tag}</span></label>`).join('')}</div>
      ${input('comment','评语（选填）',a.comment,'maxlength="60"')}`:''
  return `<form class="glass task stack inline-action" data-form="orderAction" data-kind="${e(a.kind)}">
    <h3 class="line">${i('shield-check')}<span>${e(a.order_id)} · ${e(a.title)}</span></h3>
    ${field}<button class="primary">${e(a.label||labels[a.kind])}</button>${btn('dismissAction','暂不操作','link')}</form>`
}
function later(now,parcel=false){
  if(now>23*60+20)return now>=23*60+55?'23:59':'23:55'
  const step=parcel?30:15
  const m=Math.min(23*60+50,Math.ceil((now+(parcel?90:45))/step)*step)
  return [Math.floor(m/60),m%60].map(x=>String(x).padStart(2,'0')).join(':')
}
function warning(deadline,clock){
  if(!deadline||deadline>clock.time)return '<div class="deadline-hint" hidden></div>'
  const next=later(clock.minutes)
  return `<div class="deadline-hint notice warn" role="alert"><span class="grow">当前系统时间 ${clock.time}，截止时间 ${e(deadline)} 已过</span>${next>clock.time?btn('extendDeadline','顺延至 '+next,'secondary',next):'请在次日重新发单'}</div>`
}
function taskForm(d,clock) {
  return `<form class="glass stack task" data-form="task"><h3 class="line">${i('orders')}确认同学互助内容</h3>
    ${input('item',fields.item,d.item,'required maxlength="80"')}
    <div class="pair">${input('from_place',fields.from_place,d.from_place,'required')}${input('to_place',fields.to_place,d.to_place,'required')}
    ${input('deadline',fields.deadline,time(d.deadline),'type="time" required')}${input('fee',fields.fee_cents,d.fee,'type="number" min="0.01" step=".01" inputmode="decimal" required')}</div>
    ${input('notes','备注（选填）',d.notes)}
    ${warning(d.deadline,clock)}
    <button class="primary">确认任务卡</button></form>`
}
function consent(title,recipient,range,fee,until,purpose,action,decline,details='') {
  return `<section class="glass task"><h3 class="line">${i('shield-check')}${e(title)}</h3>${details}
    ${row('接收方',recipient)}${row('披露字段',range)}${row('积分金额',money(fee)+' 积分') }
    ${row('有效期',expiryLabel(until)||'仅限本次操作') }${row('用途',purpose)}
    <div class="pair">${btn(decline,'拒绝','secondary')}${btn(action,'确认授权','primary')}</div></section>`
}
export function invitation(o){
  const ticket=[o.order_id,o.version,o.task_version,o.frozen_cents].join('|')
  const waiting=o.candidate_status==='countered'
  return `<section class="glass stack invite" data-order="${e(o.order_id)}">
    <h3 class="line">${i('handshake',24)}收到同学互助邀请卡</h3>
    <small>${e(o.requester)} 发来 · ${e(o.order_id)}</small>
    <div class="between"><b>${e(o.title)}</b>${chip(points(o.frozen_cents)+' 积分','good')}</div>
    <div>${e(o.from_place)} → ${e(o.to_place)} · ${e(o.deadline)} 前</div>
    <small>${e(o.match_reason)}</small>
    ${o.suggestion?`<small>你的豚豚建议 · ${e(o.suggestion.note)}</small>`:''}
    ${o.paused?'<p>对方正在调整条件，稍等一下</p>':`<div class="invite-actions">
      ${waiting?'<small>已还价，等待确认</small>':btn('take','确认接单','primary',ticket)+btn('counter','还价','secondary',ticket)}
      ${btn('decline','婉拒','link',ticket)}</div>`}
  </section>`
}
export function chat(s) {
  function room(key,orderId,started=true){
    if(!s.chats.has(key))s.chats.set(key,{key,orderId,started,lines:[],draft:'',busy:false})
    return s.chats.get(key)
  }
  async function history(c,initial=false) {
    const result=await api.get('/api/chat/history',initial?{}:{session_key:c.key})
    if(c.busy)return
    for(const h of api.list(result.sessions||result.conversations)){
      const k=h.session_key||h.key
      if(k)room(k,h.order_id).title=h.title||h.preview
    }
    const lines=api.list(result,'messages','history').filter(m=>['assistant','user'].includes(m.role)&&m.content)
    const key=initial?(result.session_key||lines.at(-1)?.session_key||c.key):c.key
    if(initial&&key!==c.key){s.chats.delete(c.key);s.current=key;c=room(key,result.order_id,false)}
    const own=lines.filter(m=>!m.session_key||m.session_key===key)
    if(own.length>=c.lines.length)c.lines=own.map((line,k)=>line.content===c.lines[k]?.content?{...c.lines[k],...line}:line)
    c.title ||= own.find(l=>l.role==='user')?.content?.slice(0,22)
    c.orderId ||= result.order_id || own.findLast(m=>m.order_id)?.order_id
  }
  async function init(){
    s.current='app:'+api.namespace+':'+s.user.owner_id
    await history(room(s.current,null,false),true)
  }
  async function changeRoom(key) {
    close()
    s.current=key;s.branch='';s.split=false;s.agentRoom=false
    const c=room(key)
    s.render()
    await Promise.all([history(c),s.refresh()])
    s.render()
  }
  const sourceName={model:'模型',model_repaired:'模型 · 已修复',fallback:'本地兜底',rules:'本地规则',privacy_local:'本地处理',credit_local:'本地信用查询',system_receipt:'系统回执'}
  function model(){
    const llm=s.health.llm||{}
    if(s.connected===false)return {dot:'',label:'连接中断'}
    if(llm.llm_status==='warming')return {dot:'warming',label:'模型连接预热中…'}
    if(llm.llm_status==='online'&&llm.last_ok_at){
      const own=s.agent.llm
      const source=own?.last_reply_source??own?.last_source
      const local=source&&!['model','model_repaired'].includes(source)
      return {dot:'live',label:local?'在线 · 上条'+(source==='fallback'?'本地兜底':'本地处理'):llm.label}
    }
    return {dot:'',label:llm.last_error_code&&!llm.fallback_enabled?'连接不稳，下次自动重试':'离线规则模式'}
  }
  function drawer(){
    sheet('历史会话',`<div class="stack">
      ${accountBar(s.user)}${themeButton()}
      <div class="line"><span class="dot ${model().dot}"></span>${e(model().label.replace(/^在线 · /,'在线智能模型 · '))}</div>
      ${btn('newChat',i('compose')+'新对话','primary')}
      ${[...s.chats.values()].reverse().map(c=>btn('room',e(c.title||'新对话'),c===s.room?'secondary':'entry',c.key)).join('')}
      ${s.orders.length?'<h3>跟踪订单</h3>':''}
      ${s.orders.map(o=>btn('follow',e(o.title)+' '+chip(o.order_id),'between entry',o.order_id)).join('')}</div>`)
  }
  const seen=new Map()
  function panel(o) {
    const people=parties(s.stream,s.peers)
    const feed=turns(s.stream)
    const last=feed.findLast(m=>m.payload?.branch_status!=='closed')
    const pending=s.stream.branches.filter(p=>['invited','viewing','negotiating','countered'].includes(p.status))
    const human=pending.some(p=>p.is_virtual===0||p.is_virtual===false)
    const winner=o.helper_id===s.user.owner_id?'你':peerName(o.helper_id,people).replace(/的豚豚$/,'')
    const short=[...winner].length>4?[...winner].slice(0,4).join('')+'…':winner
    const label=o.helper_id?short+' · '+(o.status==='ACCEPTED'?'已接单':status(o)):
      seeking(o)?pending.length+' 位候选 · 待定':status(o)
    const unread=feed.length-(seen.get(o.order_id)||0)
    if(!s.agentRoom){
      const text=o.invitation?(o.requester||'同学').replace(/的豚豚$/,'')+' 邀请你接单':label+' · '+(last?.summary||o.title)
      return btn('expand',`<span class="signal" aria-hidden="true"><b></b><b></b><b></b><b></b></span>
        <span class="stacked">${people.slice(0,3).map(p=>avatar(p)).join('')}</span>
        <span class="grow">${e(text)}</span>${unread>0?'<sup>'+Math.min(99,unread)+'</sup>':''}
        <strong>查看 Agent 聊天</strong>`,'agent-strip',o.order_id)
    }
    const visible=feed.filter(m=>!s.branch||branch(m)===s.branch)
    const latest=visible.at(-1)
    const busy=s.stream.activity?.some(a=>(!s.branch||pid(a)===s.branch)&&
      (o.invitation?a.role==='requester':a.role!=='requester'))
    const progress=s.connected===false?'正在重新连接':
      o.spend_renewal?'等待主人重新授权':o.task?.paused?'协商已暂停':
      !['NEGOTIATING','ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY','DELIVERED'].includes(o.status)?status(o):
      seeking(o)&&o.quoted_cents!=null?(o.invitation?'等待发单人确认还价':'还价待你确认'):
      seeking(o)&&human?(o.invitation?'等你确认接单':'等待真人确认接单'):
      busy?'对方豚豚正在考虑':
      seeking(o)&&visible.filter(m=>m.action.startsWith('tasks/')).every(m=>['tasks/propose','tasks/screen'].includes(m.action))?'正在联系合适的同学':
      seeking(o)?(o.decision_mode==='manual'?'等待主人确认接单':'等待接单确认'):
      o.status==='ACCEPTED'&&visible.filter(m=>m.action==='tasks/confirm_meetup').length<2?'正在核对交接时间':
      latest&&pid(sender(latest))!==pid(s.user.owner_id)?'已收到对方回复':'正在等待对方回应'
    seen.set(o.order_id,feed.length)
    return `<section class="neg live-panel ${s.split?'split':'immersive'}">
      <div class="between room-top">${btn('collapse','← 返回我的私聊','link')}${btn('split',s.split?'全屏查看':'分屏同看','secondary')}${btn('roomSafety','更多','link',o.order_id,'更多 · 管理协商对象')}</div>
      <header class="line"><h2>实时协商<small>${e(label)}</small><small class="room-progress" role="status">${e(progress)}</small></h2>
      ${!o.invitation&&people.length?btn('whyPeer','为什么找他','why-peer'):''}
      <div class="faces">${btn('branch','全部',!s.branch?'selected':'')}${people.map(p=>btn('branch',avatar(p),s.branch===pid(p)?'selected':'',pid(p),peerName(p))).join('')}</div></header>
      <div class="flow"><div class="scroll" data-scroll="peer-${e(o.order_id)}-${e(s.branch)}" data-follow data-stamp="${feed.length}">${bubbles(s.stream,s.peers,s.branch,s.user.owner_id)}</div></div>
    </section>`
  }
  function follow(o){
    const id=o.order_id
    if(o.invitation)return invitation(o)
    const mine=o.helper_id===s.user.owner_id
    let next=''
    if(o.status==='ACCEPTED'&&!(mine?o.helper_confirmed:o.owner_confirmed))next=btn('meetNow','确认见面安排','primary full',id)
    if(mine&&['MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status))next=btn('deliverNow','我已送达交接点','primary full',id)
    if(!mine&&o.status==='DELIVERED')next=btn('releaseNow','确认收到并放款','primary full',id)
    if(o.status==='RELEASED'&&!o.reviewed)next=btn('reviewNow','评价同学','primary full',id)
    const title=mine?(o.release_cents?'已到账 '+money(o.release_cents)+' 积分':'我接到的互助'):status(o)
    return `<section class="glass stack runner-card">${btn('orderDetail',e(o.title)+' · '+e(title)+i('chevron-right',18),'between',id)}${next}</section>`
  }
  function cards(c,o) {
    const t=c.task
    if(c.action)return inlineAction(c.action)
    if(c.grant && o && c.grant.task_id===o.task_id){
      const g=c.grant
      const scope=g.scope||g
      return consent(g.kind==='meetup'?'确认见面':'分享位置',peerName(g.grantee_agent_id,s.peers),
        (scope.fields||[]).map(k=>fields[k]||({building:'楼栋',exact_location:'精确位置',time:'时间'})[k]||k).join('、'),
        scope.amount_cents??0,g.expires_at,scope.purpose,'confirmGrant','declineGrant')
    }
    if(t) {
      if(t.awaitingEdit)return ''
      if(t.collapsed)return draftSummary(t)
      if(!t.ready)return taskForm(t,s.clock)
      return consent('授权冻结积分','我的豚豚与受邀同学','物品、取件点、交接区、截止时间、积分',t.card.fee_cents,t.expires_at,'发布同学互助，担保虚拟积分','submitOrder','declineDraft',
        row('交接截止',t.card.deadline)+btn('editTask',e(t.card.item)+' · '+e(t.card.to_place)+' '+i('edit',16),'link'))
    }
    if(!o)return ''
    if(!seeking(o)||o.invitation)return follow(o)
    const change=c.change
    if(change){
      const diff=change.diff.map(d=>row(fields[d.field]||d.field,display(d.field,d.before)+' → '+display(d.field,d.after))).join('')
      return consent('变更前请重新授权','仍在协商的同学',change.diff.map(d=>fields[d.field]||d.field).join('、'),change.patch.fee_cents??change.patch.budget_cents??o.frozen_cents,change.expires_at,'更新条件并通知候选','approveChange','declineChange',diff+row('交接截止',change.patch.deadline||o.deadline))
    }
    const quote=o.quoted_cents
    const frozen=o.frozen_cents>0?btn('orderDetail',i('shield-check',21,true)+'你已授权 · 已冻结 '+points(o.frozen_cents)+' 积分','frozen',o.order_id):''
    let html=s.split?'':frozen
    if(o.spend_renewal)html+=btn('renewSpend','花费授权已'+(o.spend_renewal==='revoked'?'撤回':'过期')+' · 重新确认授权','notice warn full',o.order_id)
    if(quote!=null && seeking(o))html+=btn('quote','还价 '+points(quote)+' 积分 · 待你确认 '+i('chevron-right',17),'notice warn full',o.order_id)
    if(!seeking(o)||o.paused)html+=btn('orderDetail',e(o.title)+' · '+e(status(o))+i('chevron-right',18),'secondary full',o.order_id)

    return html
  }
  function html() {
    const c=s.room,o=s.order, split=s.split&&o,agentRoom=s.agentRoom&&o
    const intro=!c.lines.length&&!o&&!c.task
    const tracked=o&&!c.lines.length?'<div class="tracked">'+btn('orderDetail',e(o.title)+' · '+e(o.order_id)+' '+i('chevron-right',17),'link',o.order_id)+'</div>':''
    const lines=c.lines.map((m,k)=>m.role==='user'?
      `<div class="message mine ${split||k>1?'active':''}"><p>${e(m.content)}</p>${split?img(mine):''}</div>`:
      `<div class="message reply" data-source="${e(m.source||'')}">${img(hero)}<p>${e(m.content)}${sourceName[m.source]?` <small>· ${sourceName[m.source]}</small>`:''}</p></div>${shortcuts(m)}${m.receipt&&k===c.lines.length-1?'<div class="draft-chips">'+btn('quickReply','确认收货','','确认收货')+'</div>':''}`).join('')
    return `${agentRoom?'':`<header class="chat-head line">${ib('drawer','menu','历史会话',27)}
      ${btn('drawer',img(mine)+'豚豚 <span class="dot '+model().dot+'"></span>','line brand')}
      ${btn('drawer',e(model().label),'mode')}
      ${themeButton()}${ib('newChat','compose','新对话',25)}</header>`}<div id="sync" ${s.connected===false?'':'hidden'}>正在重新连接…</div>
      ${o?panel(o):''}
      ${split?`<div class="divider">${i('lock',18)}我和豚豚的私聊</div>`:''}
      <div class="flow private" ${agentRoom&&!split?'hidden':''}><div class="scroll conversations" data-follow data-scroll="chat-${e(c.key)}-${!!split}" data-stamp="${c.lines.length}-${o?.version}-${s.stream.messages.length}">
        ${intro?`<div class="hello">${img(hero)}<h1>你好，我是豚豚</h1><p>今天想聊点什么？</p></div>`:''}
        ${tracked}${lines}${c.busy?`<div class="message reply">${img(mine)}<p class="line">${i('waveform')}豚豚正在想…</p></div>`:''}
        ${c.busy?'':cards(c,o)}
        ${s.orders.filter(v=>v.invitation&&v.order_id!==o?.order_id).map(invitation).join('')}
      </div></div>
      <form id="composer" data-form="chat" data-agent="${!!agentRoom}" data-key="${e(c.key)}" class="line">
        ${ib('templates','plus-circle','快捷互助',30)}<div class="line grow"><textarea id="draft" rows="1" placeholder="${agentRoom?(o.invitation?'给我的豚豚发悄悄话':'转达给对方，悄悄话请回私聊'):'和豚豚说…'}" aria-label="和豚豚说" maxlength="1000">${e(c.draft)}</textarea>${ib('speech','mic','语音输入')}</div>
        <button id="send" aria-label="发送" class="primary">${i(c.draft.trim()?'send':'waveform',26)}</button>
      </form>`
  }
  function draft(value) {
    const el=$('#draft')
    s.room.draft=value
    if(!el)return
    el.value=value
    el.style.height='auto'
    el.style.height=Math.min(el.scrollHeight,102)+'px'
    $('#send').innerHTML=i(value.trim()?'send':'waveform',26)
  }
  document.addEventListener('click',ev=>{
    const star=ev.target.closest('form[data-kind=rate_order] [data-stars]')
    if(!star)return
    const select=star.form.elements.stars
    select.value=star.dataset.stars
    select.dispatchEvent(new Event('input',{bubbles:true}))
  })
  document.addEventListener('input',ev=>{
    if(ev.target.id==='draft')draft(ev.target.value)
    if(ev.target.form?.dataset.form==='orderAction'&&s.room.action){
      const {form,name,value}=ev.target
      s.room.action[name]=name==='tags'?new FormData(form).getAll('tags'):value
      if(name==='stars'){
        for(const b of form.querySelectorAll('[data-stars]')){
          b.classList.toggle('lit',+b.dataset.stars<=+value)
          b.setAttribute('aria-pressed',String(b.dataset.stars===value))
        }
        form.querySelector('.rating-hint').textContent=ratingHint(+value)
      }
    }
    if(ev.target.form?.dataset.form==='task'){
      s.room.task[ev.target.name]=ev.target.value
      if(ev.target.name==='deadline')$('.deadline-hint',ev.target.form).outerHTML=warning(ev.target.value,s.clock)
    }
  })
  document.addEventListener('keydown',ev=>{
    if(ev.target.id==='draft' && ev.key==='Enter'&&!ev.isComposing&&!ev.shiftKey){
      ev.preventDefault();$('#composer').requestSubmit()
    }
  })
  async function send(quick=false){
    const c=s.room,text=c.draft.trim()
    if(!text){$('#draft').focus();return}
    if(c.busy)return
    c.busy=true
    c.lines.push({role:'user',content:text});c.title ||= text.slice(0,22)
    draft('');s.render()
    const pane=$('.conversations'); if(pane)pane.scrollTop=pane.scrollHeight
    const current=s.order
    try {
      const response=await api.post('/api/chat',{text,agent_room:!!s.agentRoom,branch:s.branch||undefined,quick_reply:quick===true,session_key:c.key,task_id:c.task?.id||(current?.owner_id===s.user.owner_id?current.task_id:undefined),invitation_id:current?.invitation?current.order_id:undefined})
      if(s.chats.get(c.key)!==c)return
      if(c===s.room&&s.view==='home')clearToast()
      if(response.agent_llm)s.agent.llm=response.agent_llm
      c.lines.push({role:'assistant',style:s.agent.personality,source:response.reply_source,memory_message_id:response.memory_message_id,content:response.reply||response.assistant_text,receipt:response.quick_replies?.includes('确认收货'),nav_chips:response.nav_chips,preview:response.preview})
      const grant=response.auth_card
      c.action=response.action_card
      if(response.intent==='clear_history'){c.task=null;c.change=null;c.grant=null}
      // Keep the task id for the next correction without offering the stale price.
      if(response.intent==='clarify_edit'&&c.task)c.task.awaitingEdit=true
      if(s.agentRoom&&!s.split&&(response.quick_replies?.includes('确认收货')||response.blocked||c.action||response.diff?.length||grant||response.task_card))s.split=true
      if(c.action){
        c.change=null;c.grant=null
      }else if(current && ['meetup','share_location'].includes(grant?.kind) && grant.grantee_agent_id){
        c.grant={...grant,task_id:current.task_id,order_id:current.order_id,task_version:current.task_version}
      }else if(response.diff?.length&&response.task_id){
        c.orderId=response.order_id
        c.change={id:response.task_id,version:response.task_version,paused:response.change_paused,expires_at:grant?.expires_at,diff:response.diff,patch:Object.fromEntries(response.diff.map(d=>[d.field,d.after]))}
      }else if(response.intent==='modify_task'||response.intent==='pause_or_cancel'){
        c.change=null
      }else if(response.task_card){
        const card=response.task_card
        c.task={...card,proposal:grant?.proposal_id,fromMemory:card.from_memory||c.task?.fromMemory,fee:card.fee_cents>0?points(card.fee_cents):'',id:card.task_id||c.task?.id,
          collapsed:response.show_task_card===false&&!c.task?.manual,manual:c.task?.manual,
          chips:(response.quick_replies||[]).filter(x=>!x.includes('卡片')).slice(0,2)}
        if(c.task.id===current?.task_id)c.task.id=undefined
      }
    } catch(err) {
      c.lines.pop()
      if(!c.draft){c.draft=text;if(c===s.room)draft(text)}
      throw err
    } finally {c.busy=false;s.render()}
    await s.refresh()
  }
  async function orderAction(data,form,fd){
    const c=s.room,a=c.action
    if(c.busy||!a)return
    c.busy=true
    try{
      const response=await api.post('/api/chat/confirm',{session_key:c.key,proposal_id:a.proposal_id,kind:a.kind,
        order_id:a.order_id,confirmed:true,...data,...(data.stars?{stars:Number(data.stars),tags:fd.getAll('tags')}:{})})
      c.lines.push({role:'assistant',content:response.reply,source:'system_receipt'})
      c.action=response.action_card
      c.orderId=response.order_id
    }catch(err){
      if(['TASK_VERSION_STALE','APPROVAL_STALE','INVALID_STATE_TRANSITION'].includes(err.code))c.action=null
      throw err
    }finally{
      c.busy=false
      s.render()
      await s.refresh()
    }
  }
  let speech
  function startMic(){
    close()
    const Speech=window.SpeechRecognition||window.webkitSpeechRecognition
    if(!Speech){toast('这个浏览器暂不支持语音，可以继续打字');$('#draft').focus();return}
    const c=s.room
    speech=new Speech()
    speech.lang='zh-CN'
    speech.onstart=()=>toast('正在听，识别后请核对文字')
    speech.onresult=ev=>{if(c===s.room)draft(c.draft+ev.results[0][0].transcript)}
    speech.onerror=()=>{toast('暂时无法使用麦克风，可以继续打字');$('#draft')?.focus()}
    speech.start()
  }
  return {html,init,history,forms:{chat:send,orderAction,task:async data=>{
    const c=s.room,t=c.task
    const {fee,...rest}=data
    const card={...rest,fee_cents:cents(fee),coarse_area:t.coarse_area||data.to_place}
    if(card.fee_cents>5000){
      sheet('已拦截超限请求','<p>比赛单笔最多 50.00 虚拟积分。本次填写 '+money(card.fee_cents)+'，未提交发单，余额未扣减。</p>'+btn('close','修改积分','primary full'))
      return
    }
    const clock=s.clock=(await api.health()).clock
    if(c!==s.room||t!==c.task||data.deadline!==t.deadline)return
    if(data.deadline<=clock.time){
      s.render()
      return toast(`截止时间 ${data.deadline} 早于当前系统时间 ${clock.time}，请改成更晚的时间再确认任务卡`)
    }
    const review={card,session_key:c.key,draft_proposal_id:t.proposal}
    const result=t.id?await api.patch(`/api/tasks/${api.id(t.id)}`,review):await api.post('/api/tasks',review)
    const task=result.task||result
    t.id=task.task_id||t.id
    if(!t.id)throw Error('还没有拿到任务编号，请重新核对')
    Object.assign(t,data,{ready:true,card,expires_at:task.approval_window?.spend_points,version:task.task_version})
    s.render()
  }},actions:{
    negotiation:async id=>{await s.track(id,true)},
    openDraft:()=>{Object.assign(s.room.task,{collapsed:false,manual:true});s.render()},
    quickReply:text=>{if(!s.room.busy){draft(text);return send(true)}},
    dismissAction:()=>{s.room.action=null;s.render()},
    drawer,room:changeRoom,newChat:()=>changeRoom('chat-'+api.uuid()),
    follow:async id=>{close();await s.track(id)},
    expand:()=>{s.agentRoom=true;s.split=false;s.render()},collapse:()=>{s.agentRoom=false;s.split=false;s.render()},
    split:()=>{s.split=!s.split;s.render()},
    whyPeer:()=>{
      const candidates=s.stream.branches.filter(p=>!s.branch||pid(p)===s.branch)
      sheet('为什么找他',`<div class="stack">${candidates.map(p=>{
        const reason=(p.reason||'').split(' · ').at(-1)
        return `<section class="review-box"><b>${e(peerName(p))}</b>
          <p class="sub">${p.is_virtual?'虚拟同学池':'在线真人优先池'}</p>
          <p>${e(reason||'暂无本轮匹配记录')}</p></section>`
      }).join('')}</div>`)
    },
    branch:k=>{s.branch=k;s.render()},
    templates:async()=>{
      const {minutes}=s.clock=(await api.health()).clock
      const list=templates.slice()
      if(minutes+15>=750)list[0]=list[0].replace('12 点半',later(minutes))
      if(minutes+15>=900)list[1]=list[1].replace('下午 3 点',later(minutes,true))
      const last=minutes===1439
      sheet('快捷互助',`<div class="stack">${last?'今天已无可用截止时间，请在次日重新发单':''}${list.slice(last?2:0).map(t=>btn('template',e(t),'template',t)).join('')}</div>`)
    },
    template:text=>{close();draft(text);$('#draft').focus()},
    extendDeadline:value=>{s.room.task.deadline=value;s.render(true)},
    speech:()=>sheet('语音输入',`<div class="stack"><p>开始后，浏览器会请求麦克风权限，并可能使用设备提供的在线语音识别。文字仅填入输入框，由你确认发送。</p>${btn('startMic','开始识别','primary')}${btn('close','继续打字','secondary')}</div>`),
    startMic,editTask:()=>{s.room.task.ready=false;s.render()},
    declineDraft:()=>{s.room.task=null;s.render();toast('未授权，未发单')},
    submitOrder:async()=>{
      const c=s.room,t=c.task
      if(!t?.ready)return
      const before=s.account.available_cents
      let r
      try{
        r=await api.post(`/api/tasks/${api.id(t.id)}/submit`,{confirmed:true,task_version:t.version,expires_at:t.expires_at,session_key:c.key,draft_proposal_id:t.proposal})
      }catch(err){
        if(err.detail?.missing?.includes('deadline')){t.ready=false;s.render();await s.refresh()}
        if(!['OVER_LIMIT','INSUFFICIENT_POINTS'].includes(err.code))throw err
        const d=err.detail,reason=err.code==='INSUFFICIENT_POINTS'?'可用积分不足':(d.kind||'').toLowerCase().includes('daily')?'超过每日累计上限':d.kind?'超过单笔上限':'超过积分限额'
        await s.refresh()
        const after=s.account.available_cents
        sheet('授权未生效','<div class="stack"><h3>'+reason+'</h3>'+row('本次申请',money(t.card.fee_cents)+' 虚拟积分')+
          (d.limit_cents!=null?row('当前上限',money(d.limit_cents)):'')+row('可用余额',money(before)+' → '+money(after))+
          (before!=null&&before===after?'<p class="notice good">余额未扣减</p>':'<p>请核对积分流水。</p>')+btn('close','返回修改','secondary')+'</div>')
        return
      }
      c.orderId=r.order_id||r.order?.order_id
      c.task=null;c.change=null
      if(c===s.room){clearToast();s.agentRoom=false;s.split=false;s.branch=''}
      await s.refresh()
    },
    declineGrant:()=>{s.room.grant=null;s.render();toast('已拒绝，本次未授权')},
    confirmGrant:async(_value,_button,notify)=>{
      const c=s.room,g=c.grant
      if(!g || g.task_id!==s.order?.task_id)throw Error('当前订单已变更')
      const scope=g.scope||g
      if(g.kind==='meetup'){
        await api.post(`/api/orders/${api.id(g.order_id)}/meetup-confirm`,{confirmed:true,task_version:g.task_version,expires_at:g.expires_at,place_coarse:scope.coarse_area,time:scope.time})
      }else{
        await api.post('/api/auth/tokens',{confirmed:true,kind:'share_location',task_id:g.task_id,order_id:g.order_id,task_version:g.task_version,
          grantee_agent_id:g.grantee_agent_id,fields:scope.fields,coarse_area:scope.coarse_area,amount_cents:scope.amount_cents??0,
          purpose:scope.purpose,expires_at:g.expires_at})
      }
      c.grant=null;await s.refresh();notify('本次授权已确认')
    },
    declineChange:async(_value,_button,notify)=>{
      const c=s.room,t=c.change
      await api.post(`/api/tasks/${api.id(t.id)}/resume`,{task_version:t.version})
      if(c.change===t)c.change=null
      await s.refresh()
      notify('未授权变更，保留原条件')
    },
    approveChange:async()=>{
      const c=s.room,t=c.change
      if(!t||t.id!==s.order?.task_id)throw Error('请重新核对当前任务')
      await api.post(`/api/tasks/${api.id(t.id)}/confirm-change`,{patch:t.patch,diff:t.diff,task_version:t.version,confirmed:true,expires_at:t.expires_at})
      if(c===s.room)clearToast()
      if(c.change===t)c.change=null
      await s.refresh()
    },
    quote:()=>{
      const o=s.order,p=s.stream.messages.findLast(m=>m.action==='tasks/counter')
      sheet('还价待确认',(o.suggestion?'<p>你的豚豚建议 · '+e(o.suggestion.note)+'</p>':'')+consent('调整跑腿积分',peerName(sender(p||{}),s.peers),'调整后的积分',o.quoted_cents,o.approval_window.spend_points,'补冻 '+points(o.quoted_cents-o.frozen_cents)+' 积分并继续协商','acceptQuote','rejectQuote'),'quote')
      for(const b of document.querySelectorAll('dialog [data-do$="Quote"]'))b.dataset.value=[o.order_id,o.quoted_cents,o.task_version,o.version].join('|')
    },
    acceptQuote:v=>decide(v,'accept'),rejectQuote:v=>decide(v,'reject')
  }}
  async function decide(v,decision){
    const [order,quote,taskVersion,orderVersion]=v.split('|')
    await api.post(`/api/orders/${api.id(order)}/price-decision`,{decision,quoted_cents:+quote,task_version:+taskVersion,order_version:+orderVersion})
    close();await s.refresh()
  }
}
