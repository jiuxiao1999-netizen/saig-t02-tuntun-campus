import { peerTitle } from './profile.js'
import * as api from '/shared/api.js'
import { $, expiryLabel, amount, avatar, badge, btn, cents, checks, chip, clearToast, close, e, empty, finished, i, ib, img, input, item, ledgerRows, manifest, modal, money, opt, peerName, pid, points, row, seeking, sheet, status, tabs, time, toast } from '/shared/ui.js'
import { review, publicRules, calculateCredit, creditSummary, myCredit } from './credit.js'
import { bubbles,parties,invitation } from './chat.js'
const filters=['全部','我发出的','我接到的','待确认','历史']
const label=p=>p.status_label||p.route_tag||p.availability_label||p.tag||p.status_text||((p.online??p.is_online)?'在线':'暂时忙碌')
const area=p=>p.campus_zone||p.coarse_area||p.zone
const online=p=>!!(p.online??p.is_online)
const orderLine=(o,action='orderDetail')=>btn(action,`${item(o)}<div class="grow"><h3>${e(o.title||o.item)}</h3><div>${points(amount(o))} 积分</div>${chip(o.order_id,'neutral')}</div><b class="${finished(o)?'done':''}">${e(status(o))}</b>${i('chevron-right',19)}`,'order-row line',o.order_id)
export function campus(s) {
  let section=0,search=false,q='',filter=0,highlight='',records=[],selected,stream,branch='',opened,ticket=0
  function nearby() {
    const peers=s.peers.filter(p=>(peerTitle(p)+area(p)+label(p)).includes(q))
    const anchors=manifest.campus_map.anchors,pins=[]
    for(const p of peers.filter(online)){
      const pos=anchors[area(p)]||Object.entries(anchors).find(([k])=>area(p)&&(area(p).includes(k)||k.includes(area(p))))?.[1]
      if(!pos)continue
      const group=pins.find(g=>Math.abs(g.xPercent-pos.xPercent)<15&&Math.abs(g.yPercent-pos.yPercent)<26)
      if(group)group.count++
      else if(pins.length<3)pins.push({...pos,p,count:1})
    }
    const map=pins.map(({xPercent:x,yPercent:y,p,count})=>`<div class="pin" style="left:${+x}%;top:${+y}%">${btn('peer',avatar(p)+(count>1?`<sup>${count}</sup>`:''),'',pid(p),peerTitle(p)+' · '+area(p))}</div>`).join('')
    const cards=peers.map(p=>btn('peer',`<div class="portrait">${avatar(p)}<span class="dot ${online(p)?'live':''}"></span></div><div class="grow"><h3>${e(peerTitle(p))}</h3><span class="sub">${e(label(p))}</span></div>${i('chevron-right')}`,'line peer-row '+(highlight===pid(p)?'highlight':''),pid(p))).join('')
    return `<div class="map">${img('campus-map.svg','','虚构校园示意图')}${map}</div>
      <div class="glass friends"><h2 class="line">${i('users',27)}顺路的同学</h2>${cards||empty('没有找到符合条件的同学')}</div>`
  }
  function plaza(){
    const matched=records.filter(o=>(o.title+o.order_id).includes(q))
    let content=section?matched.map(o=>orderLine(o,'record')).join('')||empty(section===1?'还没有正在协商的订单':'没有找到协商记录'):nearby()
    if(section&&selected&&stream){
      const names=parties(stream,s.peers)
      content=`<div class="glass timeline">
      <div class="between">${btn('backRecords',i('chevron-left',17)+e(selected.title),'link')}${badge(selected)}</div>
      <div class="line wrap">${btn('recordBranch','全部',branch?'link':'secondary')}${names.map(p=>btn('recordBranch',avatar(p),pid(p)===branch?'selected':'',pid(p),peerTitle(p))).join('')}</div>
      ${bubbles(stream,s.peers,branch,s.user.owner_id)}
      ${btn('goChat','回首页继续私聊插话','primary full',selected.order_id)}</div>`
    } else if(section)content=`<div class="glass">${content}</div>`
    return `<header class="page-head between"><h1>广场</h1>${ib('search',search?'close':'search','搜索',28)}</header>
      ${search?`<input id="search" type="search" value="${e(q)}" placeholder="搜索同学、区域或订单">`:''}
      ${tabs('plazaTab',['附近的豚豚','实时协商','协商记录'],section)}
      <div class="page-scroll" data-scroll="plaza-${section}-${e(selected?.order_id)}">${content}</div>`
  }
  document.addEventListener('input',ev=>{if(ev.target.id==='search'){q=ev.target.value;s.render()}})
  function help(){
    const a=s.account
    const visible=s.orders.filter(o=>[true,o.owner_id===s.user.owner_id,o.helper_id===s.user.owner_id,o.status==='DELIVERED'||o.status==='ACCEPTED'||o.quoted_cents!=null,finished(o)][filter]).sort((a,b)=>Number(finished(a))-Number(finished(b)))
    return `<header class="page-head between"><h1>互助</h1>${ib('ledger','ticket','我的积分明细',30)}</header>
    <div class="page-scroll" data-scroll="help-${filter}">
      <div class="wallet"><div>可用积分<strong>${money(a.available_cents)}</strong><span>担保冻结　${money(a.frozen_cents)}</span></div>${img('wallet-coins-shield.svg')}</div>
      <div class="glass shortcuts">${[['ledger','receipt','积分明细'],['escrow','shield-check','担保结算'],['credit','star','信用评价']].map(([a,k,t])=>btn(a,i(k,33)+t)).join('')}</div>
      <div class="glass orders"><h2 class="between"><span class="line">${i('orders',25)}我的订单</span>${btn('filters',filters[filter]+i('chevron-down',17),'link')}</h2>
      <div class="quick-role">${filters.slice(0,3).map((label,k)=>btn('filter',label,filter===k?'secondary':'link',k)).join('')}</div>
      ${visible.map(o=>orderLine(o)).join('')||empty('这里会显示你参与的互助订单')}</div>
    </div>`
  }
  async function load() {
    if(s.view!=='plaza'||!section)return
    const version=++ticket
    const data=section===1?await api.get('/api/plaza/negotiations'):await api.get('/api/plaza/records')
    if(version!==ticket)return
    const ids=new Set(api.list(data,'orders','records','negotiations').map(o=>o.order_id||o.order?.order_id))
    records=s.orders.filter(o=>ids.has(o.order_id))
    if(selected) {
      selected=records.find(o=>o.order_id===selected.order_id)
      if(selected)stream=s.order?.order_id===selected.order_id?s.stream:await api.negotiation(selected.task_id)
    }
    s.render()
  }
  function orderActions(o) {
    const id=o.order_id, owner=o.owner_id===s.user.owner_id, open=seeking(o)
    const actions=[]
    if(owner&&o.spend_renewal)actions.push(btn('renewSpend','重新确认授权','primary',id))
    if(open&&owner){
      actions.push(btn('togglePause',o.paused||o.task?.paused?'继续寻找':'暂停派发','secondary',o.task_id))
      if(o.quoted_cents!=null)actions.push(btn('viewQuote','处理还价','secondary',id))
      actions.push(btn('cancelOrder','取消订单','danger',id))
    }
    if(o.invitation)return invitation(o)
    if(o.status==='ACCEPTED'&&!(owner?o.owner_confirmed:o.helper_confirmed))actions.push(btn('meet',owner?'确认见面':'确认见面安排','primary',id))
    if(!owner&&['MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status))actions.push(btn('deliverNow','我已送达交接点','primary',id))
    if(owner&&['ACCEPTED','MEETUP_CONFIRMED','IN_DELIVERY'].includes(o.status)&&o.spend_renewal!=='revoked')actions.push(btn('release','已当面收到 · 放款','primary',id))
    if(o.status==='DELIVERED'&&owner&&o.spend_renewal!=='revoked')actions.push(btn('release','确认收到并放款','primary',id))
    if(!open&&!finished(o)&&o.status!=='DISPUTED'){
      if(owner)actions.push(btn('location','授权分享位置','secondary',id))
      actions.push(btn('dispute','发起争议','danger',id))
    }
    if(o.status==='RELEASED'&&!o.my_review&&!o.reviewed&&!api.list(o.reviews).some(r=>r.reviewer_id===s.user.owner_id))actions.push(btn('review','评价同学','primary',id))
    return actions.join('')
  }
  let detailsTick=0
  async function orderDetail(id,background=false){
    const n=++detailsTick
    const o=await api.detail(id)
    const [p,neg,entries,credit]=await Promise.all([api.progress(o.task_id),api.negotiation(o.task_id),api.ledger(id),o.status==='RELEASED'?myCredit().catch(()=>({profile:{},terms:{}})):null])
    if(n!==detailsTick||background&&(!modal.open||modal.dataset.view!=='order'))return
    opened={...o,paused:o.paused||p.paused||p.status==='paused'||p.task_status==='paused'}
    const task=o.task||o
    const next=p.next_step||p.next_action||o.next_step||p.reason||p.summary
    const body=`<div class="stack"><div class="line">${item(o)}<h2 class="grow">${e(o.title)}</h2>${badge(opened)}</div>
      <div>${row('交接', [task.from_place,task.to_place].filter(Boolean).join(' → ')||'待协商') }${row('本单冻结',money(o.frozen_cents)+' 积分')}${row('我的可用积分',money(s.account.available_cents))}
      ${next?row('下一步',typeof next==='string'?next:next.label):''}</div>
      ${p.reason?`<p class="sub">${e(p.reason)}</p>`:''}
      ${o.spend_renewal?'<p class="notice warn">花费授权已'+(o.spend_renewal==='revoked'?'撤回，请重新确认授权。':o.status==='DELIVERED'?'过期。可直接确认收货，仅结算已托管金额。':'过期，请重新确认授权。')+'</p>':''}
      <div class="line wrap">${orderActions(opened)}</div>
      ${credit?creditSummary(credit,o):''}
      ${btn('goChat','回首页继续私聊插话','secondary',id)}
      <details><summary>协商记录 · ${neg.messages.length} 条</summary>${bubbles(neg,s.peers,'',s.user.owner_id)}</details>
      <details open><summary>交易流水</summary>${ledgerRows(entries)}</details></div>`
    if(modal.dataset.view==='order'&&modal.open){
      const scroll=$('.sheet-body'),top=scroll.scrollTop,flags=[...scroll.querySelectorAll('details')].map(d=>d.open)
      scroll.innerHTML=body;scroll.querySelectorAll('details').forEach((d,k)=>d.open=flags[k]);scroll.scrollTop=top
    }else sheet(id,body,'order')
  }
  const finish=async request=>{await request;close();await s.refresh();toast('已更新，详情可在互助里查看')}
  function confirm(title,summary,action){
    sheet(title,`<div class="stack"><p>${e(summary)}</p>${btn(action,'确认','primary',opened.order_id)}${btn('close','返回','secondary')}</div>`)
  }
  const place=()=>opened.task?.coarse_area||opened.coarse_area||opened.to_place
  function grant(meet){
    const task=opened.task||opened
    sheet(meet?'确认见面':'授权分享位置',`<div class="stack">
      <div>${row('接收方',peerName(opened.helper_id===s.user.owner_id?opened.owner_id:opened.helper_id,s.peers))}${row('披露字段',meet?'交接区域与时间':'交接区域')}
      ${row('地点',place()||'待双方确认')}${row('积分金额',money(opened.frozen_cents)+' 积分，不重复冻结')}
      ${row('交接截止',task.deadline)}${meet?row('约见时间',opened.approval_window.meeting_time):''}${row('有效期',expiryLabel(opened.approval_window[meet?'meetup':'share_location']))}${row('用途',meet?'双方确认交接安排':'仅分享交接区域')}</div>
      <div class="pair">${btn('close','拒绝','secondary')}${btn(meet?'confirmMeet':'grantLocation','确认授权','primary',opened.order_id)}</div></div>`)
  }
  function onError(err,key,el){
    if(err.code!=='APPROVAL_STALE')return false
    const k=err.detail?.kind||({confirmMeet:'meetup',grantLocation:'share_location',confirmGrant:s.room.grant?.kind})[key]||'spend_points'
    const label=({meetup:'见面',share_location:'位置',spend_points:'花费'})[k]
    const id=err.detail?.order_id||(/confirmRelease|confirmMeet|grantLocation|confirmRenew/.test(key)?el.dataset.value:s.order?.order_id)
    if(key==='submitOrder'||!id){
      if(s.room.task)s.room.task.ready=false
      s.render()
      sheet('重新确认授权','<p>请修改交接截止，再次核对任务卡。</p>'+btn('close','返回修改','primary full'))
    }else{
      if(key==='confirmGrant')s.room.grant=null
      sheet(label+'授权已失效','<div class="stack"><p>请核对本单最新条件。重新确认后，再执行刚才的操作。</p>'+btn('recoverGrant','重新确认授权','primary',id+'|'+k)+btn('close','暂不授权','secondary')+'</div>')
    }
    return true
  }
  async function renewSpend(id){
    opened=await api.detail(id)
    if(!opened.spend_renewal)return orderDetail(id)
    sheet('重新确认花费授权',`<div class="stack">
      <div>${row('当前订单',id+' · v'+opened.task_version)}${row('接收方','我的豚豚')}${row('披露字段','物品、取件点、交接区、截止时间、积分')}${row('积分金额',money(opened.frozen_cents)+' 积分')}${row('交接截止',opened.task.deadline)}${row('有效期',expiryLabel(opened.approval_window.spend_points))}${row('用途','恢复本单授权，不重复冻结')}</div>
      <div class="pair">${btn('close','拒绝','secondary')}${btn('confirmRenew','确认授权','primary',id)}</div></div>`)
  }
  async function respond(ticket,act,proposed_cents){
    const [id,version,taskVersion,fee]=ticket.split('|')
    const body={confirmed:true,order_version:+version,task_version:+taskVersion,accepted_cents:+fee,proposed_cents}
    if(act==='accept')await api.post(`/api/orders/${api.id(id)}/accept`,body)
    else if(act==='counter')await api.post(`/api/orders/${api.id(id)}/counter`,body)
    else await api.post(`/api/orders/${api.id(id)}/reject`,body)
    close()
    if(act!=='reject'&&s.view==='home')s.room.orderId=id
    await s.refresh()
    toast(act==='accept'?'已接单，记得确认交接安排':act==='counter'?'报价已送达':'已婉拒邀请')
  }
  function release(){
    if(opened.status!=='DELIVERED')return confirm('已当面收到 · 放款','对方尚未标记送达。确认你本人已当面拿到物品后，将立即完成收货并向接单同学放款 '+money(opened.frozen_cents)+' 积分。','confirmInPerson')
    confirm('确认收到并放款','确认已收到物品后，将向接单同学放款 '+money(opened.frozen_cents)+' 积分。','confirmRelease')
  }
  return {onError,html:()=>s.view==='help'?help():plaza(),load,updateDetail:()=>orderDetail(opened.order_id,true),actions:{
    take:v=>respond(v,'accept'),decline:v=>respond(v,'reject'),
    counter:v=>sheet('向同学还价',`<form class="stack" data-form="counterOffer">
      <input name="ticket" type="hidden" value="${e(v)}">
      ${input('fee','期望积分','','required type="number" inputmode="decimal" step=".01" min="'+money(+v.split('|')[3]+1)+'" max="50"')}
      <button class="primary">发送还价</button></form>`),
    meetNow:async id=>{opened=await api.detail(id);grant(true)},
    releaseNow:async id=>{opened=await api.detail(id);release()},
    reviewNow:async id=>{opened=await api.detail(id);review()},
    deliverNow:async id=>{
      const o=await api.detail(id)
      await finish(api.post(`/api/orders/${api.id(id)}/deliver`,{confirmed:true,order_version:o.version,task_version:o.task_version}))
    },
    search:()=>{search=!search;q='';s.render();$('#search')?.focus()},
    peer:k=>{
      highlight=k;s.render()
      const p=s.peers.find(x=>pid(x)===k)
      $('.highlight')?.scrollIntoView({block:'nearest'})
      sheet(peerTitle(p),`<div class="line">${avatar(p)}${chip(p.is_virtual?'虚拟同学':'真人在线')}${e(label(p))}</div>${row('活动区域',area(p)||'未公开')}${row('当前状态',online(p)?'在线':'离线')}${row('顺路意愿',p.willing_label||p.route_tag||label(p))}
        ${btn('askBlock',p.blocked_by_me?'解除拉黑':'拉黑该同学',p.blocked_by_me?'secondary full':'danger full',p.owner_id)}
        ${btn('safety',i('shield-check',19)+'防骚扰中心','link full')}`)
    },
    map:()=>{section=0;selected=null;records=[];s.navigate('plaza')},
    plazaTab:async k=>{section=+k;selected=null;records=[];s.render();await load()},
    record:async id=>{selected=records.find(o=>o.order_id===id);branch='';await load()},
    backRecords:()=>{selected=null;s.render()},
    recordBranch:k=>{branch=k;s.render()},
    goChat:async id=>{await s.track(id,true);s.navigate('home')},
    filters:()=>sheet('筛选订单',filters.map((v,k)=>btn('filter',v,(k===filter?'secondary':'link')+' full',k)).join('')),
    filter:k=>{filter=+k;close();s.render()},
    orderDetail:id=>orderDetail(id),ledger:async()=>sheet('积分明细',ledgerRows(await api.ledger())),
    escrow:async()=>{
      const [r,a]=await Promise.all([api.reconcile(),api.accounts()])
      sheet('担保结算',`<div class="stack"><p>同学互助仅使用虚拟积分。确认授权后，积分由担保池暂存。确认收到后放款，未接单超时退回，争议期间锁定。</p>
        <div>${row('单笔上限',money(a.limits?.single_cents??5000)+' 积分')}${row('每日上限',money(a.limits?.daily_cents??15000)+' 积分')}</div><div>${checks(r)}</div></div>`)
    },
    creditRules:publicRules,
    credit:async()=>{
      const [c,r]=await Promise.all([api.get(`/api/credit/user/${api.id(s.user.owner_id)}`),api.creditRules()])
      sheet('信用评价',`<div class="stack"><div>${row('我的信用分',c.credit_score??c.score)}${row('履约率',c.honour_rate!=null?(100*c.honour_rate).toFixed(1)+'%':'待统计')}</div>
        <p>履约率 =（完成单数 + 1）÷（完成单数 + 未完成单数 + 2）。没有样本时从 50% 开始。</p>
        <p>${e(r.formula||r.credit_formula||'信用分由星级、履约率和评价可信度按 45%、35%、20% 加权。')}</p>
        <p class="sub">例如完成 8 单、未完成 2 单，履约率为 9 ÷ 12 = 75%。信用仅用于校内互助。</p>
        ${btn('creditRules','公开信用规则与独立复算','secondary')}<h3>历史评价</h3>${api.list(c,'reviews','history').map(x=>row(x.order_id,x.stars+' 星 '+(x.comment||''))).join('')||empty('暂无评价')}</div>`)
    },
    togglePause:task=>finish(opened.paused?api.post(`/api/tasks/${api.id(task)}/resume`):api.post(`/api/tasks/${api.id(task)}/pause`)),
    viewQuote:async id=>{await s.track(id);s.navigate('home');$('[data-do="quote"]')?.click()},
    cancelOrder:()=>confirm('取消订单','取消未接单互助，冻结的 '+money(opened.frozen_cents)+' 积分会原路退回。','confirmCancel'),
    confirmCancel:id=>finish(api.post(`/api/orders/${api.id(id)}/cancel`)),
    release,
    confirmInPerson:id=>finish(api.post(`/api/orders/${api.id(id)}/release`,{confirmed:true,in_person:true,order_version:opened.version,task_version:opened.task_version})),
    confirmRelease:id=>finish(api.post(`/api/orders/${api.id(id)}/release`,{confirmed:true,task_version:opened.task_version})),
    renewSpend,
    recoverGrant:async value=>{
      const [id,kind]=value.split('|')
      if(kind==='spend_points')return renewSpend(id)
      opened=await api.detail(id)
      if(kind==='meetup'&&opened.status!=='ACCEPTED')return orderDetail(id)
      grant(kind==='meetup')
    },
    confirmRenew:async id=>{
      await api.post('/api/auth/tokens',{kind:'spend_points',confirmed:true,task_id:opened.task_id,order_id:id,task_version:opened.task_version,
        grantee_agent_id:s.user.agent_id,amount_cents:opened.frozen_cents,expires_at:opened.approval_window.spend_points,purpose:'恢复本单花费授权'})
      clearToast()
      await s.refresh()
      await orderDetail(id)
    },
    meet:()=>grant(true),location:()=>grant(false),
    confirmMeet:id=>finish(api.post(`/api/orders/${api.id(id)}/meetup-confirm`,{confirmed:true,task_version:opened.task_version,expires_at:opened.approval_window.meetup,place_coarse:place(),time:opened.approval_window.meeting_time})),
    grantLocation:id=>finish(api.post('/api/auth/tokens',{kind:'share_location',order_id:id,task_id:opened.task_id,task_version:opened.task_version,grantee_agent_id:opened.helper_agent_id,confirmed:true,expires_at:opened.approval_window.share_location,fields:['coarse_area'],coarse_area:place(),amount_cents:0,purpose:'确认交接区域'})),
    dispute:()=>sheet('发起争议',`<form data-form="dispute" class="stack">${input('reason','争议原因','','required maxlength="100"')}<button class="danger">提交并锁定积分</button></form>`),
    review
  },forms:{
    counterOffer:({ticket,fee})=>respond(ticket,'counter',cents(fee)),
    calculateCredit,
    dispute:({reason})=>finish(api.post(`/api/orders/${api.id(opened.order_id)}/dispute`,{reason})),
    review:async({stars,comment},form,fd)=>{
      const id=opened.order_id
      await api.post(`/api/orders/${api.id(id)}/reviews`,{stars:+stars,comment,tags:fd.getAll('tags')})
      close();await s.refresh();await orderDetail(id)
    }
  }}
}
