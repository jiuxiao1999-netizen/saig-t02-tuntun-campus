import icon from '/assets/icons.js'
export const $ = (s,root=document)=>root.querySelector(s)
export const $$ = (s,root=document)=>[...root.querySelectorAll(s)]
export const e = value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c])
export const i = (name,size=23,active=false)=>icon(name,{size,active})
export const btn = (action,body,cls='',value='',label='')=>`<button type="button" class="${cls}" data-do="${action}" data-value="${e(value)}" ${label?'aria-label="'+e(label)+'" title="'+e(label)+'"':''}>${body}</button>`
export const ib = (a,img,label,n=24,v='')=>btn(a,i(img,n),'icon',v,label)
export const opt = (values,selected)=>Object.entries(values).map(([k,v])=>`<option value="${e(k)}" ${k===String(selected)?'selected':''}>${e(v)}</option>`).join('')
export const input = (name,title,value='',attrs='')=>`<label>${e(title)}<input name="${name}" value="${e(value)}" ${attrs}></label>`
export const tabs = (a,labels,current)=>`<div class="tabs">${labels.map((l,k)=>btn(a,e(l),+current===k?'on':'',k)).join('')}</div>`
export const empty = text=>`<div class="empty">${e(text)}</div>`
export const chip = (s,cls='')=>`<span class="chip ${cls}">${e(s)}</span>`
export const money = n=> n==null?'—':(Number(n)/100).toFixed(2)
export const points = n=>money(n).replace(/\.00$/,'')
export const cents = n=>Math.round(Number(n)*100)
export const time = value=>String(value??'').match(/\d\d?:\d\d/)?.[0] || ''
export const clock = h=>time(h?.clock?.time ?? h?.clock?.now ?? h?.virtual_time ?? h?.now ?? h?.clock) || '—'
export const json = (data,title='查看协议原文')=>`<details><summary>${e(title)}</summary><pre>${e(JSON.stringify(data,null,2))}</pre></details>`
export const row = (title,value)=>`<div class="between stat"><span>${e(title)}</span><strong>${e(value)}</strong></div>`
export const img = (file,cls='',alt='')=>`<img src="/assets/${e(file)}" alt="${e(alt)}" class="${cls}" draggable="false">`
export const mine = 'avatar-my-tuntun.svg'
export const hero = 'mascot-tuntun-hero.svg'
export const manifest = await fetch('/assets/assets-manifest.json').then(r=>r.json()).catch(()=>({avatars:{},peer_pool:[mine],items:{},campus_map:{anchors:{}}}))
document.addEventListener('error',ev=>{if(ev.target instanceof HTMLImageElement) ev.target.style.visibility='hidden'},true)
export const pid = p=>String(p?.agent_id || p?.peer_id || p?.branch_peer_id || p?.user_id || p?.owner_id || (typeof p==='string'?p:'')).replace(/^(tt[-_]|stu_)/,'')
export function peerName(p,peers=[]) {
  const key=pid(p)
  if(key==='me') return '我的豚豚'
  if(key==='system') return '担保系统'
  const match=peers.find(x=>pid(x)===key)
  const name=match?.name||match?.label||match?.agent_name||match?.display_name||p?.name||p?.agent_name||p?.label||p?.display_name||({zhixia:'知夏',niannian:'念念',xiaoyu:'小宇'})[key]
  return name ? name.endsWith('豚豚')?name:name+'的豚豚' : key==='system'?'担保系统':'同学的豚豚'
}
export function avatar(p,cls='avatar') {
  const key=pid(p), label=peerName(p), pool=manifest.peer_pool
  const file=manifest.avatars[label.replace(/的豚豚$/,'')] || manifest.avatars[label] ||
    pool.find(f=>f===p?.avatar_key || f==='avatar-'+p?.avatar_key+'.svg') ||
    pool[[...key].reduce((a,c)=>a+c.charCodeAt(0),0)%pool.length]
  return img(key==='me'?mine:file,cls)
}
export function areaPicker(current){
  const zones=Object.keys(manifest.campus_map.anchors)
  return '<label>活动区域<select name="campus_zone" required>'+opt(Object.fromEntries(zones.map(z=>[z,z])),current)+'</select></label>'
}
export function item(o) {
  const text = [o.title,o.item,o.category].join(' ')
  const k=/伞|umbrella/.test(text)?'umbrella':/打印|复印|print/.test(text)?'print':/咖啡|茶|饮|coffee/.test(text)?'coffee':/书|book/.test(text)?'books':/快递|包裹|package|parcel/.test(text)?'parcel':'noodles'
  return img(manifest.items[k] || mine,'item')
}
export const states={FROZEN:'待接单',NEGOTIATING:'协商中',ACCEPTED:'待见面',MEETUP_CONFIRMED:'待交接',IN_DELIVERY:'配送中',DELIVERED:'待确认',DISPUTED:'争议锁定',RELEASED:'已完成',TIMEOUT_REFUNDED:'超时退回',CANCELLED_REFUNDED:'取消退回',ARBITRATED_REFUND:'仲裁退回',ARBITRATED_RELEASE:'仲裁放款',ARBITRATED_SPLIT:'仲裁拆分'}
export const finished = o=>/RELEASED|REFUNDED|ARBITRATED/.test(o?.status)
export const seeking = o=>['FROZEN','NEGOTIATING'].includes(o?.status)
export const status = o=>o.paused?'已暂停':states[o.status]||o.status_label||o.status
export const badge = o=>chip(status(o),o.status==='DISPUTED'?'bad':o.status==='RELEASED'?'good':finished(o)?'neutral':'')
export const amount = o=>o.authorized_cents??o.fee_cents??o.budget_cents??o.frozen_cents
export const kinds = {FREEZE:'担保冻结',TOPUP:'补冻差额',ADJUST_REFUND:'降价退差',RELEASE:'确认放款',REFUND:'原路退回',CANCEL_REFUND:'取消退回',ARBITRATE_REFUND:'仲裁退回',ARBITRATE_RELEASE:'仲裁放款'}
export function ledgerRows(rows) {
  return rows.map(r=>`<div class="entry"><div class="between"><b>${e(kinds[r.kind]||r.kind)}</b><b>${money(r.amount_cents)} 积分</b></div>
    <small>流水 ${e(r.serial)}　${e(r.order_id)}　${time(r.created_at)}　${e(r.amount_cents)} 分</small>
    <div class="sub">${e(r.credit_user)} → ${e(r.debit_user)}</div></div>`).join('') || empty('还没有积分变动')
}
export function checks(r={}) {
  return `<div class="notice ${r.ok?'good':'bad'}">${i(r.ok?'check-circle':'scale',22,true)}${r.ok?'账目一致':r.diff_cents!=null?'账目差异 '+money(r.diff_cents)+' 积分':'等待核验'}</div>`+
    Object.entries({total:'总额守恒',subledger:'订单与子账一致',replay:'流水重放',nonnegative:'余额非负'}).map(([k,l])=>row(l,r.checks?.[k]==null?'待核验':r.checks[k]===true||r.checks[k]?.ok?'通过':'异常')).join('')
}
let toastTimer,actionVersion=0
export function clearToast(){
  clearTimeout(toastTimer)
  const el=$('#toast')
  el.hidden=true
  el.textContent=''
}
export function toast(message) {
  const el=$('#toast')
  ;($('dialog[open]')||document.body).append(el)
  el.textContent=message;el.hidden=false
  clearTimeout(toastTimer);toastTimer=setTimeout(clearToast,3400)
}
export const modal=$('dialog')
export function close() {
  clearToast()
  document.body.append($('#toast'))
  modal.close()
  modal.innerHTML=''
  modal.dataset.view=''
}
export function sheet(title,body,view='') {
  document.body.append($('#toast'))
  modal.dataset.view=view
  modal.innerHTML=`<header class="sheet-head"><h2 id="sheet-title">${e(title)}</h2>${ib('close','close','关闭')}</header><div class="sheet-body">${body}</div>`
  if(!modal.open) modal.showModal()
}
modal.addEventListener('cancel',ev=>{ev.preventDefault();close()})
modal.addEventListener('click',ev=>{if(ev.target===modal && (ev.clientY<modal.getBoundingClientRect().top || ev.clientX<modal.getBoundingClientRect().left || ev.clientX>modal.getBoundingClientRect().right)) close()})
export const expiryLabel=value=>value?.includes('T')?value.slice(5,19).replace('T',' '):value
export function events(actions,forms={},onError) {
  const pending=new Set()
  // A new user interaction supersedes the previous message. Background
  // refreshes must leave the current result visible.
  document.addEventListener('input',()=>{if(!$('#toast').hidden)clearToast()})
  async function run(key,el,fn) {
    if(!fn||pending.has(key))return
    const version=++actionVersion
    clearToast()
    pending.add(key);el.setAttribute('aria-busy','true')
    const notify=message=>{if(version===actionVersion)toast(message)}
    try { await fn(notify) } catch(err){
      if(version===actionVersion&&!onError?.(err,key,el))toast(err.message)
    }
    finally {pending.delete(key);el.removeAttribute('aria-busy')}
  }
  document.addEventListener('click',ev=>{
    const b=ev.target.closest('button[data-do]')
    if(!b) return
    const a=b.dataset.do
    if(a==='close'){actionVersion++;return close()}
    run(a,b,notify=>actions[a]?.(b.dataset.value,b,notify))
  })
  document.addEventListener('submit',ev=>{
    ev.preventDefault()
    const form=ev.target, key=form.dataset.form, fd=new FormData(form)
    run(key,form,()=>forms[key]?.(Object.fromEntries(fd),form,fd))
  })
}
export function fatal(err) {
  $('#root').innerHTML=empty(err.message)+`<div class="center"><button id="retry" class="primary">重新连接</button></div>`
  $('#retry').onclick=()=>location.reload()
}

const themeMeta=document.querySelector('meta[name="theme-color"]')
const lightColor=themeMeta.content
function themeLabel(dark){
  return dark?'☀️ <span>浅色</span>':'🌙 <span>深色</span>'
}
export function themeButton(){
  const dark=document.documentElement.dataset.theme==='dark'
  return `<button type="button" data-theme-toggle aria-label="深色模式" aria-pressed="${dark}">${themeLabel(dark)}</button>`
}
function applyTheme(value){
  const dark=value==='dark'
  document.documentElement.dataset.theme=dark?'dark':'light'
  themeMeta.content=dark?'#081626':lightColor
  for(const button of $$('[data-theme-toggle]')){
    button.setAttribute('aria-pressed',String(dark))
    button.innerHTML=themeLabel(dark)
  }
}
function restoreTheme(){
  let value
  try{value=localStorage.getItem('tuntun-theme')}catch{}
  applyTheme(value)
}
restoreTheme()
window.addEventListener('storage',event=>{if(event.key==='tuntun-theme')applyTheme(event.newValue)})
window.addEventListener('pageshow',event=>{if(event.persisted)restoreTheme()})
document.addEventListener('click',event=>{
  if(!event.target.closest('[data-theme-toggle]'))return
  const next=document.documentElement.dataset.theme==='dark'?'light':'dark'
  applyTheme(next)
  try{localStorage.setItem('tuntun-theme',next)}catch{}
})
