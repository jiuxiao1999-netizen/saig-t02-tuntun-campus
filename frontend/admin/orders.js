import {flowchart} from "./graph.js"
import * as api from '/shared/api.js'
import { $, $$, amount, avatar, badge, btn, cents, chip, close, e, empty, finished, i, ib, input, item, json, ledgerRows, money, opt, peerName, pid, points, row, seeking, sheet, states, status, time, toast } from '/shared/ui.js'
import { scores } from './tools.js'
const stages=['已冻结','协商中','待交接','已完成']
const source=m=>m.sender??m.sender_agent
const target=m=>m.receiver??m.receiver_agent
const byId=p=>p?.owner_id||p?.user_id||'stu_'+pid(p)
function progress(o){
  const step=o.status==='FROZEN'?0:seeking(o)?1:finished(o)?3:2
  const labels=stages.slice()
  if(o.status==='DISPUTED'||(step===3&&o.status!=='RELEASED'))labels[step]=status(o)
  return `<div class="steps">${labels.map((l,k)=>`<div class="${k<step?'past':k===step?'now':''}"><span>${k<step?i('check',16):''}</span>${e(l)}</div>`).join('')}</div>`
}
function timeline(entries,full=false){
  return entries.map(v=>{
    const d=v.payload||v
    const text=d.summary||v.summary||v.description||v.message||d.reason||states[d.status]
    return `<div class="event"><div class="between"><b>${e(v.title||v.label||states[d.status]||text||'订单更新')}</b><small>${time(v.created_at||v.ts||v.time)}</small></div>
      ${text&&(v.title||v.label||states[d.status])?`<p class="sub">${e(text)}</p>`:''}${full?json(v,'查看事件数据'):''}</div>`
  }).join('')||empty('暂无动态')
}
function feed(o,stream,peers){
  const list=stream.messages.filter(m=>m.summary&&m.result?.ok!==false)
  const marker=list.findLastIndex(m=>m.action==='tasks/counter')
  const quote=o.quoted_cents!=null&&seeking(o)?`<div class="quote">${chip('加价 '+points(o.quoted_cents-o.frozen_cents)+' 积分 · 待主人确认','warn')}</div>`:''
  return (list.map((m,k)=>{
    const sender=source(m),me=pid(sender)===pid(o.owner_id),p=peers.find(p=>pid(p)===pid(sender))||sender
    return `<div class="a2a">${avatar(p)}<div class="grow"><div class="line wrap"><b>${me?'发单豚豚':pid(p)==='system'?'担保系统':e(peerName(p))}</b><small>→ ${e(peerName(target(m),peers))}　${time(m.created_at||m.timestamp)}</small>${m.decision_source==='manual_peer'?chip(m.simulated?'虚拟主人确认':'真人确认','good'):m.decision_source==='auto_policy'?chip('规则建议','warn'):m.decision_source==='agent_model'?chip(m.simulated?'虚拟同学 · 模型':'模型建议','good'):m.decision_source==='external'?chip('外部接入','neutral'):''}</div>
      <p class="${me?'blue':pid(p)==='niannian'?'purple':'mint'}">${e(m.summary)}</p></div></div>${marker===k?quote:''}`
  }).join('')+(marker<0?quote:''))||empty('暂无对外协商消息')
}
export function orderDesk(s) {
  let q='',filters={},tab=0,order,candidates=[],filterOpen=false
  function sidebar(o){
    return `<section class="card list">
    <div class="search line">${i('search',21)}<input id="q" type="search" value="${e(q)}" placeholder="搜索订单" aria-label="搜索订单">${ib('filter','sliders','按时间、角色和状态筛选',19)}</div>
    <form class="stack" data-form="filter" ${filterOpen?'':'hidden'}>
      ${input('date','日期',filters.date,'type="date"')}
      <select name="role" aria-label="角色">${opt({'':'所有角色',owner:'本人发出',helper:'本人接到',virtual:'虚拟同学发出'},filters.role)}</select>
      <select name="status" aria-label="状态">${opt({'':'所有状态',...states},filters.status)}</select>
      <div class="pair">${btn('clearFilter','清除','secondary')}<button class="primary">筛选</button></div>
    </form><div id="results" data-scroll="list">${results(o)}</div></section>`
  }
  function results(o){
    return s.orders.filter(v=>(v.title+v.order_id+(v.owner_id||'')+(v.helper_id||'')).toLowerCase().includes(q.toLowerCase())&&(!filters.status||v.status===filters.status)&&(!filters.date||(v.date||v.created_at?.slice(0,10))===filters.date)&&(!filters.role||({owner:v.owner_id==='stu_me',helper:v.helper_id==='stu_me',virtual:v.owner_id!=='stu_me'})[filters.role]))
      .map(v=>btn('select',`${item(v)}<div class="grow"><b>${e(v.title)}</b><span>${e(v.order_id)}</span><small>${time(v.created_at)}</small></div>${badge(v)}`,'line listed '+(v.order_id===o?.order_id?'chosen':''),v.order_id)).join('')||empty('没有符合条件的订单')
  }
  document.addEventListener('input',ev=>{if(ev.target.id==='q'){q=ev.target.value;$('#results').innerHTML=results(order)}})
  async function html(){
    const summary=s.orders.find(o=>o.order_id===s.selected)||s.orders.find(o=>!o.is_seed&&!finished(o))||s.orders[0]
    if(!summary)return sidebar()+`<div class="card waiting">${empty('还没有订单，主人授权发单后会在这里同步')}</div>`
    const [o,neg,rounds]=await Promise.all([api.detail(summary.order_id),api.negotiation(summary.task_id),tab===2?api.get(`/api/matching/rounds/${api.id(summary.task_id)}`):null])
    if(s.page!=='orders'||s.selected&&s.selected!==summary.order_id&&s.orders.some(x=>x.order_id===s.selected))return ''
    s.selected=o.order_id
    order=o
    const task=o.task||o,events=api.list(o,'timeline','events','activities','activity')
    const all=[...neg.branches,...neg.messages.flatMap(m=>[target(m),source(m)]),o.helper_id].filter(Boolean)
    candidates=s.peers.filter(p=>all.some(a=>pid(a)===pid(p))&&pid(p)!==pid(o.owner_id))
    const chips=['实时协商','事件记录','匹配依据']
    const content=tab===0?feed(o,neg,s.peers):tab===1?timeline(events,true)+json(neg.messages,'查看协议原文')+
      json(o.authorizations||o.auth_results||[],'授权结果'):scores(api.list(rounds,'rounds'))+(seeking(o)?btn('advance','尝试推进下一轮','secondary',o.task_id):'')
    const pick=candidates.filter(p=>p.is_virtual&&(!o.helper_id||byId(p)===o.helper_id))
    const quote=o.quoted_cents
    return sidebar(o)+`<section class="card detail">
      <div class="summary line">${item(o)}<div class="grow"><div class="line wrap"><h2>${e(o.title)}</h2><span>${e(o.order_id)}</span></div>
      <p>${e([task.from_place,time(task.deadline||o.deadline_at)?time(task.deadline||o.deadline_at)+' 前':'',points(amount(o))+' 积分'].filter(Boolean).join('　·　'))}</p></div></div>
      ${progress(o)}
      ${btn('graph','展开实时状态流转图 '+i('chevron-down',15),'graph-link')}
      <div class="tabs">${chips.map((l,k)=>btn('tab',l,k===tab?'on':'',k)).join('')}<span class="line">${i('broadcast',20)}${candidates.length} 只豚豚</span></div>
      <div class="messages" data-scroll="feed-${e(o.order_id)}-${tab}" ${tab===0?'data-follow':''}>${content}</div>
      <div class="lock center">${i('lock',19)}仅展示脱敏协商记录</div></section>
      <div class="rail" data-scroll="rail-${e(o.order_id)}">
      <section class="card pad escrow">
        <h2 class="line">${i('shield-check',28,true)}担保结算</h2>
        <div class="between balance"><strong>${money(o.frozen_cents||o.release_cents||o.refund_cents)} <span>积分</span></strong>${chip(o.frozen_cents?(o.status==='DISPUTED'?'争议锁定':'已冻结'):status(o),o.status==='DISPUTED'?'bad':'good')}</div>
        ${row('发单',peerName(o.owner_id,s.peers))}${o.helper_id?row('接单',peerName(o.helper_id,s.peers)):''}
        ${(o.ledger||[]).filter(l=>['FREEZE','TOPUP'].includes(l.kind)).map(l=>row(l.kind==='FREEZE'?'初次冻结':'补冻',money(l.amount_cents)+' 积分')).join('')}
        ${quote!=null?row('还价',money(quote)+' 积分')+row('待补差额',money(Math.max(0,quote-o.authorized_cents))+' 积分'):row('主人授权',money(o.authorized_cents)+' 积分')}
        ${o.release_cents?row('已放款',money(o.release_cents)+' 积分'):''}${o.refund_cents?row('已退回',money(o.refund_cents)+' 积分'):''}
        ${btn('entries','查看流水 '+i('arrow-right',19),'link',o.order_id)}
        ${pick.length?`<details class="simulate" ${s.panel==='peer'?'open':''}><summary>切换模拟同学端响应</summary>
          <p class="sub">进入独立虚拟主人会话后仅能人工回应本人的邀请，不能替发单主人确认。</p>
          ${s.panel==='peer'?'':`<a class="link" target="_blank" rel="noopener" href="/admin?namespace=${api.namespace}&view=orders&panel=peer&order_id=${api.id(o.order_id)}">另开窗口选择虚拟主人 ${i('arrow-right',17)}</a>`}
          ${pick.map(p=>btn('simulate',avatar(p)+e(peerName(p))+chip(p.peer_policy==='manual'?'手动确认':p.peer_policy?'自动演练':'待核对','neutral'),'line entry full',byId(p))).join('')}</details>`:''}
      </section>
      <section class="card pad activity"><h2 class="line">${i('timeline',25)}订单动态</h2><div class="event-list"> ${timeline(events.filter(v=>v.summary).filter((v,k,arr)=>v.summary!==arr[k-1]?.summary).reverse())}</div>
      <div class="notice ${s.audit.ok?'good':'bad'}">${i('check-circle',23,true)}${s.audit.ok?'账目一致':'账目待核验'}</div></section></div>`
  }
  async function graph(){
    const g=await api.get('/api/escrow/state-graph',{order_id:order.order_id})
    const nodes=api.list(g,'nodes').map(n=>typeof n==='string'?{id:n}:n)
    const edges=api.list(g.edges).map(d=>Array.isArray(d)?{from:d[0],to:d[1],condition:d[2]}:d)
    const current=g.current||g.current_status||order.status
    const path=api.list(g,'path','visited','history').map(n=>n.status||n.id||n)
    const html=`<div class="stack"><b>当前 · ${e(states[current]||current)}</b>${flowchart({nodes,edges,current,path})}
      ${path.length?`<p>${e(path.map(k=>states[k]||k).join(' → '))}</p>`:''}
      <details open><summary>各状态与转移触发条件</summary>${edges.map(d=>row((states[d.from]||d.from)+' → '+(states[d.to]||d.to),d.condition||d.trigger||d.label||d.action||'条件待核验')).join('')}</details></div>`
    sheet('实时状态流转图',html,'graph')
  }
  let simOrder,me
  async function simulated(){
    const owner=s.actor.sim_owner_id||s.actor.actor_id
    me={owner_id:owner,agent_id:owner.replace('stu_','tt_'),display_name:s.actor.display_name||peerName(owner)}
    const available=s.orders.filter(o=>!o.is_seed)
    const summary=available.find(o=>o.order_id===s.selected)||available[0]
    simOrder=summary?await api.detail(summary.order_id):null
    const o=simOrder
    const inbox=await api.get('/api/a2a/inbox',{agent_id:me.agent_id,since:0})
    if(o){
      const invitation=api.list(inbox,'messages').findLast(m=>m.order_id===o.order_id && m.action==='tasks/propose')
      o.invite=invitation?.message_id
      o.task_version ||= invitation?.task_version
      if(invitation?.payload) o.task={...invitation.payload,...o.task}
    }
    let body=empty('这位同学还没有邀请')
    if(o){
      const t=o.task||o
      body=`<h2>${e(o.title)}　${badge(o)}</h2>${row('订单',o.order_id)}${row('担保积分',money(o.frozen_cents))}${row('交接地点',t.to_place||t.to_place_coarse||t.coarse_area||'待确认')}${row('交接时间',eta()||'待确认')}${row('接单金额',money(o.authorized_cents??o.frozen_cents)+' 虚拟积分')}
        ${seeking(o)?`<div class="pair">${btn('refuse','拒绝','danger')}${btn('accept','同意接单','primary')}</div>
        <form data-form="counter" class="line">${input('fee','还价积分',money(o.quoted_cents??o.frozen_cents),'type="number" min=".01" max="50" step=".01" required')}<button class="secondary">还价</button></form>`:''}
        ${o.status==='ACCEPTED'?(o.helper_confirmed?chip('已确认，等发单主人确认'):btn('simMeet','确认见面','primary')):''}
        ${['MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status)?btn('deliver','确认送达','primary'):''}
        ${o.status==='RELEASED'&&!o.reviewed&&!o.reviews?.some(x=>x.reviewer_id===owner)?`<form data-form="peerReview" class="stack">${input('stars','评价星级',5,'type="number" min="1" max="5" required')}${input('comment','评价','','maxlength="60"')}<button class="primary">提交评价</button></form>`:''}`
    }
    return `<section class="card pad stack sim"><div class="between">${chip('虚拟主人会话 · 人工确认','warn')}${btn('exit','返回管理员','secondary')}</div>
    <h2 class="line">${avatar(me)}${e(me.display_name)} · 模拟同学主人</h2><p class="sub">模拟决定（虚构同学） · 当前由真实操作者人工确认。自动模拟策略仅用于演练，管理员不能替主人授权。</p>
    ${available.length>1?`<div class="line wrap">${available.map(v=>btn('select',e(v.order_id),'link',v.order_id)).join('')}</div>`:''}${body}<h3>我的分支收件箱</h3>${api.list(inbox,'messages').filter(m=>!o||m.order_id===o.order_id).slice(-3).reverse().map(m=>row(m.order_id,m.summary)).join('')}</section>`
  }
  let deciding=false
  async function respond(action,payload){
    if(!s.sim||deciding)return
    deciding=true
    const o=simOrder
    try{
      const frame={protocol_version:'tuntun.a2a/2.0',message_id:'msg-'+api.uuid(),task_id:o.task_id,order_id:o.order_id,
        parent_message_id:o.invite||null,task_version:o.task_version||o.task?.task_version,sender:{...me,role:'peer_agent'},
        receiver:{owner_id:o.owner_id,agent_id:o.owner_agent_id||o.owner_id.replace('stu_','tt_'),display_name:peerName(o.owner_id),role:'owner_agent'},
        action,payload,timestamp:new Date().toISOString()}
      const receipt=await api.post('/api/a2a/messages',frame)
      if(receipt.ok!==true||receipt.receipt?.order_id!==o.order_id)throw Error('未收到本单有效回执，请刷新邀请')
      toast('模拟决定已提交')
      await s.refresh()
    }finally{deciding=false}
  }
  const task=()=>simOrder.task||simOrder
  const eta=()=>time(simOrder.approval_window?.meeting_time||task().deadline||simOrder.deadline_at)
  return {html,graph,simulated,actions:{
    graph,select:async id=>{s.selected=id;tab=0;await s.refresh()},
    tab:k=>{tab=+k;return s.refresh()},
    filter:()=>{filterOpen=!filterOpen;$('[data-form="filter"]').hidden=!filterOpen},
    clearFilter:()=>{filters={};q='';filterOpen=false;return s.refresh()},
    entries:async id=>sheet('积分流水 · '+id,ledgerRows(await api.ledger(id))),
    advance:async task_id=>{await api.post('/api/matching/next-round',{task_id});await s.refresh()},
    simulate:owner_id=>s.switchSession(()=>api.post('/api/admin/simulate-peer',{owner_id})),
    exit:()=>s.switchSession(()=>api.post('/api/session/exit-simulate')),
    refuse:()=>respond('tasks/reject',{reason_code:'owner_declined',polite_text:'抱歉，这次不太方便。'}),
    accept:()=>respond('tasks/accept',{accepted_cents:simOrder.authorized_cents??simOrder.frozen_cents,eta:eta(),pickup_place_coarse:task().from_place,branch_invite_id:simOrder.invite}),
    simMeet:()=>respond('tasks/confirm_meetup',{place_coarse:task().coarse_area||task().to_place,time:eta(),fee_cents:simOrder.frozen_cents,confirmed_by:'simulated_owner'}),
    deliver:()=>respond('tasks/deliver',{delivered_at:new Date().toISOString(),place_coarse:task().coarse_area,proof_note:'已到约定的公共交接点'})
  },forms:{
    counter:({fee})=>respond('tasks/counter',{proposed_cents:cents(fee),reason:'需要绕点路，可以调整到 '+fee+' 积分吗？'}),
    peerReview:({stars,comment})=>respond('tasks/review',{stars:+stars,tags:[],comment,reviewee_id:simOrder.owner_id}),
    filter:data=>{filters=data;filterOpen=false;return s.refresh()}
  }}
}
