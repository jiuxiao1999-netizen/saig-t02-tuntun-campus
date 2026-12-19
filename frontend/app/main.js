import {passport,logout} from './account.js'
import * as api from '/shared/api.js'
import { $, $$, btn, close, events, fatal, i, modal, pid, toast } from '/shared/ui.js'
import { chat } from './chat.js'
import { campus } from './campus.js'
import { profile } from './profile.js'

const routes=['home','plaza','help','me'], labels=['首页','广场','互助','我的']
const first=new URLSearchParams(location.search).get('view')
const state={
  view:routes.includes(first)?first:'home', orders:[], peers:[], agent:{}, health:{}, account:{},
  chats:new Map(), current:'', active:null, stream:{messages:[],branches:[]}, split:false,agentRoom:false,branch:'',
  get room(){return this.chats.get(this.current)},
  get order(){return this.active?.order_id===this.room?.orderId?this.active:null},
  clearRecalled(){
    for(const room of this.chats.values())if(room.task?.fromMemory)room.task=null
  },
  navigate,refresh,track,render
}
const app=$('#root')
app.innerHTML=`<main id="screen"></main><nav aria-label="主导航">${routes.map((r,k)=>btn('nav',i(['home','compass','handshake','user'][k],27)+labels[k],'',r)).join('')}</nav>`
const screen=$('#screen')
const views=[chat(state),campus(state),profile(state)]
const positions=new Map()
function save() {
  for(const el of $$('[data-scroll]',screen)){
    positions.set(el.dataset.scroll,{top:el.scrollTop,bottom:el.scrollHeight-el.scrollTop-el.clientHeight<34,stamp:el.dataset.stamp,unread:!!el.parentElement.querySelector('.unread')})
  }
}
let markup
function render(force=false) {
  if(!state.room) return
  const html=(state.view==='home'?views[0]:state.view==='me'?views[2]:views[1]).html()
  if(!force && html===markup)return
  save()
  const field=screen.contains(document.activeElement)?document.activeElement:null
  const focus=field?.id || field?.name, caret=field?.selectionStart
  const composer=$('#composer')
  const keep=composer && composer.dataset.agent===String(state.agentRoom) && state.view==='home' && composer.dataset.key===state.current
  const temp=document.createElement('template')
  temp.innerHTML=html
  if(keep) temp.content.querySelector('#composer').remove()
  if(keep) {
    for(const el of [...screen.children])if(el!==composer)el.remove()
    screen.prepend(temp.content)
  } else screen.replaceChildren(temp.content)
  markup=html
  screen.className=state.view
  $$('#root nav button').forEach((b,k)=>{
    const selected=b.dataset.value===state.view
    b.setAttribute('aria-current',selected?'page':'false')
    const count=k===2&&state.orders.filter(o=>o.frozen_cents&&(o.invitation||o.helper_id===state.user.owner_id)).length
    b.innerHTML=i(['home','compass','handshake','user'][k],27,selected)+labels[k]+(count?'<sup class="help-dot">'+count+'</sup>':'')
  })
  if(focus&&!field.isConnected&&!modal.open){
    const next=$$('input,textarea',screen).find(x=>(x.id||x.name)===focus)
    if(next){next.focus({preventScroll:true});if(caret!=null)next.setSelectionRange(caret,caret)}
  }
  for(const el of $$('[data-scroll]',screen)){
    const old=positions.get(el.dataset.scroll)
    const follow=el.hasAttribute('data-follow')
    el.scrollTop=follow&&(!old||old.bottom)?el.scrollHeight:old?.top||0
    if(follow && old && !old.bottom && (old.unread || old.stamp!==el.dataset.stamp)) {
      el.insertAdjacentHTML('afterend',btn('latest','↓ 有新消息','unread'))
      el.onscroll=()=>{if(el.scrollHeight-el.scrollTop-el.clientHeight<18)el.nextElementSibling?.remove()}
    }
  }
}
function navigate(view) {
  close()
  if(view!=='home'){state.agentRoom=false;state.split=false}
  state.view=view
  render()
  if(view==='plaza'||view==='help')views[1].load().catch(err=>toast(err.message))
}
let generation=0,unsubscribe,signingOut=false
async function track(orderId,expand=false) {
  const room=[...state.chats.values()].find(c=>c.orderId===orderId)
  if(!room && (state.room.task||state.room.orderId && state.room.orderId!==orderId)){
    const key='order-'+orderId
    state.chats.set(key,{key,orderId,started:true,lines:[],draft:'',title:state.orders.find(o=>o.order_id===orderId)?.title})
    state.current=key
    await views[0].history(state.room)
  }
  if(room)state.current=room.key
  state.room.orderId=orderId
  state.agentRoom=expand;state.split=false;state.branch=''
  await refresh()
}
async function refresh(batch=new Set()) {
  if(signingOut)return
  const reset=batch.has('demo.reset')
  if(reset){
    // Retire all cards tied to the old demo database without racing the user's navigation.
    const {key,draft}=state.room
    state.chats=new Map([[key,{key,draft,lines:[],started:false,busy:false}]])
    Object.assign(state,{orders:[],active:null,agentRoom:false,split:false,branch:'',stream:{messages:[],branches:[]}})
    positions.clear()
    if(modal.dataset.view==='order')close()
    render(true)
  }
  if(batch.has('memory.deleted')||batch.has('memory.updated'))state.clearRecalled()
  const n=++generation
  const room=state.room
  const [orders,account,health,peers,agent]=await Promise.all([
    api.orders({role:'me'}),api.accounts(),api.health(),api.get('/api/plaza/peers'),api.get('/api/agent/me')])
  if(generation!==n)return
  if(!room.started && !room.orderId){
    const activeOrders=orders.filter(o=>!o.is_seed&&!/REFUNDED|RELEASED|ARBITRATED/.test(o.status))
    if(activeOrders.length===1)room.orderId=activeOrders[0].order_id
  }
  room.started=true
  const previous=orders.find(o=>o.order_id===room.orderId)
  const pending=orders.find(o=>o.invitation&&!state.orders.some(v=>v.order_id===o.order_id))
  const focus=orders.find(o=>o.invitation||o.frozen_cents&&o.helper_id===state.user.owner_id)
  if(!state.agentRoom&&!room.busy&&!room.task&&!room.change&&!room.action&&
      (pending||!previous||!previous.frozen_cents)&&focus)room.orderId=(pending||focus).order_id
  const chosen=orders.find(o=>o.order_id===room.orderId)
  const [active,stream]=chosen?await Promise.all([api.detail(chosen.order_id),api.negotiation(chosen.task_id)]):[null,{messages:[],branches:[]}]
  if(generation!==n||room!==state.room)return
  if(active && active.order_id===state.order?.order_id &&
    (active.version<state.order.version||active.task_version<state.order.task_version))return
  Object.assign(state,{orders,active,stream,health,clock:health.clock,agent:api.unwrap(agent,'agent'),account:account.me||api.list(account,'accounts').find(a=>a.user_id===state.user.owner_id)||account,peers:api.list(peers,'peers')})
  if(!active){state.agentRoom=false;state.split=false}
  if(state.branch&&!stream.messages.some(m=>[m.branch_peer_id,m.sender,m.receiver,m.sender_agent,m.receiver_agent].some(x=>pid(x)===state.branch))) state.branch=''
  
  if((reset||batch.has('chat.message')||batch.has('resync'))&&!room.busy)await views[0].history(room)
  if(batch.size && modal.dataset.view==='order')await views[1].updateDetail()
  if(batch.size && state.view==='plaza')await views[1].load()
  render()
}
async function signOut(){
  signingOut=true
  generation++
  unsubscribe?.()
  try{await logout()}catch{location.reload()}
}
events(Object.assign({logout:signOut,nav:navigate,latest:(_,b)=>{const el=b.previousElementSibling;el.scrollTop=el.scrollHeight;b.remove()}},...views.map(v=>v.actions)),Object.assign({},...views.map(v=>v.forms)),views[1].onError)
screen.addEventListener('scroll',ev=>{
  const el=ev.target
  if(!el.hasAttribute('data-follow'))return
  const key=el.dataset.scroll
  positions.set(key,{...positions.get(key),bottom:el.scrollHeight-el.scrollTop-el.clientHeight<34,top:el.scrollTop})
},true)
function viewport(){
  const vv=window.visualViewport
  const h=Math.round(vv?.height||innerHeight)
  document.documentElement.style.setProperty('--vh',h+'px')
  app.style.top=(vv?.offsetTop||0)+'px'
  app.classList.toggle('tiny',h<=620||innerHeight-h>140)
  app.classList.toggle('keyboard',innerHeight-h>140&&document.activeElement?.id==='draft')
  for(const el of $$('[data-follow]')) if(positions.get(el.dataset.scroll)?.bottom!==false && !el.nextElementSibling) el.scrollTop=el.scrollHeight
}
window.visualViewport?.addEventListener('resize',viewport)
window.visualViewport?.addEventListener('scroll',()=>app.style.top=window.visualViewport.offsetTop+'px')
window.addEventListener('resize',viewport)
viewport()
async function start(){
  state.user=await passport(screen)
  const actor=await api.session()
  if(actor.actor_type!=='owner'||actor.namespace && actor.namespace!==api.namespace)throw Error('当前窗口没有连接到你的个人空间，请重新打开')
  await views[0].init()
  if(first==='plaza')await views[1].load()
  await refresh()
  unsubscribe=api.subscribe(actor,refresh,online=>{
    state.connected=online
    render()
  })
}
start().catch(fatal)
if(window.isSecureContext&&'serviceWorker' in navigator){
  navigator.serviceWorker.register('/app/sw.js',{scope:'/app'}).catch(()=>toast('静态资源缓存不可用，仍可联网操作'))
}
