import {accountBar} from './account.js'
import { poster, sharePoster, savePoster, rights } from './poster.js'
import * as api from '/shared/api.js'
import { $, expiryLabel, areaPicker, btn, chip, close, e, empty, hero, i, ib, img, input, money, opt, peerName, pid, row, sheet, toast, cents, time, ledgerRows, themeButton } from '/shared/ui.js'
const personas={warm:'暖心陪伴型',efficient:'干练高效型',lively:'元气活泼型'}
const fields={coarse_area:'粗略区域',building:'楼栋',exact_location:'精确位置',dorm:'宿舍号',phone:'电话',schedule:'课表'}
const scopes={spend_points:'积分担保',meetup:'见面',share_location:'位置分享',modify_task:'任务变更'}
const items={food:'带饭',book:'书籍',coffee:'饮品',package:'快递',print:'打印',umbrella:'雨伞'}
const menu=[['personality','heart','性格与记忆'],['privacy','lock','授权管理'],['safety','shield-check','防骚扰中心'],['diaries','diary','豚豚日记'],['prefs','sliders','接单偏好']]
const toggle=(name,label,checked)=>`<label class="between">${label}<input type="checkbox" name="${name}" role="switch" ${checked?'checked':''}></label>`
const checked=(values,k)=>values?.includes(k)?'checked':''
// Plaza peers already exclude the signed-in owner. Distinguish the original demo account from self.
export const peerTitle=p=>pid(p)==='me'&&p?.display_name?p.display_name+'的豚豚':peerName(p)
export function profile(s) {
  let privacyData, memories=[],diaryIndex=[]
  function html() {
    return `<header class="page-head between"><h1>我的</h1>${ib('nickname','settings','设置昵称',29)}</header>
      <div class="page-scroll" data-scroll="mine">
       ${accountBar(s.user)}${themeButton()}
       <div class="identity">${img(hero)}${btn('nickname',e(s.agent.name||'我的豚豚'),'nickname')}
       ${btn('personality',e(personas[s.agent.personality]||personas.warm)+i('edit',17),'persona line')}</div>
       <div class="glass menu">${menu.map(([a,k,l])=>btn(a,`<span class="medal">${i(k,28)}</span><b class="grow">${l}</b>${i('chevron-right')}`,'line full')).join('')}</div>
      </div>`
  }
  async function personality() {
    const [d,me]=await Promise.all([api.get('/api/memory'),api.get('/api/agent/me')])
    const g=me.growth
    const display={address:'称呼',tone:'语气',length:'篇幅',suggest:'建议方式',short:'简短',normal:'正常',soft:'柔和',plain:'平实',ask_first:'先问我',offer_options:'提供选项'}
    const origin={owner_form:'手动填写',chat_explicit:'聊天中确认',order_inferred:'来自完单记录'}
    const stamp=m=>`<small>${origin[m.source]||'手动填写'} · ${e(m.updated_at?.slice(0,16).replace('T',' '))}</small>`
    const pending=api.list(d,'memories').filter(m=>m.status==='candidate')
    memories=api.list(d,'memories')
    const enabled=d.enabled??d.settings?.enabled??d.memory_enabled
    sheet('性格与记忆',`<div class="stack">
      ${Object.entries(personas).map(([key,name])=>btn('persona',i('heart',20,key===s.agent.personality)+name,(key===s.agent.personality?'primary':'secondary'),key)).join('')}
      ${btn('compare','查看多轮表达对照','link')}<form id="memorySwitch">${toggle('enabled','使用偏好记忆',enabled)}</form>
      <div class="between"><h3>我的偏好</h3>${btn('editMemory','新增记忆','link')}</div>
      ${memories.filter(m=>m.status!=='candidate').map(m=>`<section class="review-box"><div class="between"><b>${e(m.key)}</b>${chip(m.enabled?'使用中':'已暂停')}</div><p>${e(m.value)}</p>${stamp(m)}
        <div class="line">${ib('editMemory','edit','编辑',20,m.id)}${btn('toggleMemory',m.enabled?'暂停':'恢复','link',m.id)}${btn('deleteMemory','删除','danger',m.id)}</div></section>`).join('')||empty('还没有记录偏好')}
      ${pending.length?`<h3>待确认候选记忆</h3><small>来自两次相同的完单备注，确认后才会使用。</small>${pending.map(m=>`<section class="review-box"><p>${e(m.key)} · ${e(m.value)}</p>${stamp(m)}
        <div class="line">${btn('confirmMemory','确认','primary',m.id)}${btn('ignoreMemory','忽略','link',m.id)}</div></section>`).join('')}`:''}
      ${g?.available?`<section class="review-box stack"><h3>表达习惯</h3>${toggle('growth_enabled','允许性格成长',g.enabled)}
        ${Object.entries(g.traits).map(([k,v])=>`<div class="between"><b>${display[k]}</b>${e(k==='address'?v:display[v])}</div>`).join('')||'<small>还没有微调，可以在聊天中告诉我喜欢的称呼或语气。</small>'}
        ${g.evidence.slice().reverse().map(x=>`<small>${e(x.at.slice(0,16).replace('T',' '))} · ${e(x.reason)}</small>`).join('')}
        ${btn('resetGrowth','重置表达习惯','link')}</section>`:''}
      ${me.features?.proactive?toggle('proactive_enabled','私聊提醒我处理订单',me.proactive_enabled):''}
    </div>`)
    for(const name of ['growth_enabled','proactive_enabled']){
      const el=document.querySelector('dialog [name="'+name+'"]')
      if(el)el.onchange=async()=>{
        el.disabled=true
        try{await api.patch('/api/agent/persona',{[name]:el.checked});await s.refresh()}
        catch(err){el.checked=!el.checked;toast(err.message)}
        finally{el.disabled=false}
      }
    }
    $('#memorySwitch').onchange=async ev=>{
      const el=ev.target;el.disabled=true
      try {await api.put('/api/memory/settings',{enabled:el.checked});s.clearRecalled();toast(el.checked?'已开启记忆':'已关闭记忆')}
      catch(err){el.checked=!el.checked;toast(err.message)}
      finally{el.disabled=false}
    }
  }
  function editMemory(id,preset){
    const m=preset||memories.find(x=>String(x.id)===id)
    sheet(m?'编辑偏好':'新增记忆',`<form data-form="memory" class="stack">
    <input type="hidden" name="id" value="${e(id)}">
    ${preset?.message_id?`<input type="hidden" name="source" value="chat_explicit"><input type="hidden" name="message_id" value="${e(preset.message_id)}">`:''}
    <label>类型<select name="category">${opt({...items,other:'其他'},m?.category||'food')}</select></label>
    ${input('key','事项',m?.key,'placeholder="热干面" required maxlength="24"')}
    ${input('value','偏好',m?.value,'placeholder="不放香菜" required maxlength="60"')}
    <button class="primary">保存记忆</button></form>`)
  }
  const who=id=>s.peers.find(p=>p.owner_id===id)
  function controls(id,blocked) {
    const p=who(id)
    const title=peerTitle(p)
    return `<div class="between safety-peer"><b>${e(title)}</b>${btn('askBlock',blocked?'解除拉黑':'拉黑',blocked?'secondary':'danger',id)}</div>`
  }
  function roomSafety(orderId) {
    const o=s.order
    if(!o||o.order_id!==orderId)throw Error('请重新打开当前协商室')
    const ids=o.owner_id===s.user.owner_id
      ? [...new Set(s.stream.branches.map(p=>p.owner_id||p.user_id))]
      : [o.owner_id]
    const targets=ids.filter(id=>id&&id!==s.user.owner_id)
    if(s.branch)targets.sort((a,b)=>Number(pid(b)===s.branch)-Number(pid(a)===s.branch))
    sheet('管理协商对象',`<div class="stack">
      ${targets.map(id=>controls(id,who(id)?.blocked_by_me)).join('')||empty('暂无协商对象')}
      ${btn('safety',i('shield-check',20)+'防骚扰中心','secondary full')}
    </div>`)
  }
  async function askBlock(id,button) {
    const source=button.closest('#safetyCenter')?'center':''
    const {blocked_ids}=await api.get('/api/privacy/safety')
    if(!button.isConnected)return
    const remove=blocked_ids.includes(id)
    const name=peerTitle(who(id))
    sheet(remove?'解除拉黑':'拉黑该同学',`<div class="stack">
      <h3>${e(name)}</h3>
      <p>${remove?'解除后，可以再次匹配和接收互助邀请。':'拉黑后将拦截新的互助邀请，对该同学的位置分享授权也将失效。已有订单不会自动取消或退款，进行中的协商可能受影响。'}</p>
      ${btn('confirmBlock',remove?'确认解除拉黑':'确认拉黑',remove?'primary':'danger',JSON.stringify({owner_id:id,blocked:!remove,source}))}
      ${btn(source?'safety':'close','取消','secondary')}
    </div>`)
  }
  async function confirmBlock(value,button,notify) {
    const {owner_id,blocked,source}=JSON.parse(value)
    await api.post('/api/privacy/block',{owner_id,blocked})
    const p=who(owner_id)
    if(p)p.blocked_by_me=blocked
    if(button.isConnected) {
      if(source)await safety('',button)
      else close()
    }
    notify(blocked?'已拉黑，可在防骚扰中心解除':'已解除拉黑')
    await s.refresh()
  }
  async function safety(_,button) {
    const d=await api.get('/api/privacy/safety')
    if(!button.isConnected)return
    const names={block:'黑名单拦截',rate:'超频拦截',sensitive:'敏感话题拦截'}
    const blocked=new Set(d.blocked_ids)
    sheet('防骚扰中心',`<div class="stack" id="safetyCenter">
      <div class="between"><h3>今日拦截 ${e(d.today)} 次</h3>${btn('safety','刷新','secondary')}</div>
      <section class="review-box">
        <div class="between"><b>请求频率限制</b><strong>${e(d.used)} / ${e(d.limit)}</strong></div>
        <progress aria-label="近期外发请求" value="${e(d.used)}" max="${e(d.limit)}"></progress>
        <small>近 ${e(d.window_seconds)} 秒内发出的邀请、拒绝和还价。超限时暂停发送。</small>
      </section>
      <div class="between"><b>敏感话题拦截</b>${chip(d.sensitive_enabled?'已开启':'未开启',d.sensitive_enabled?'good':'warn')}</div>
      <section><h3>黑名单 · ${blocked.size} 人</h3>
        ${[...blocked].map(id=>controls(id,true)).join('')||'<p class="sub">暂无拉黑的同学</p>'}
        <details><summary>添加黑名单</summary>
        ${s.peers.filter(p=>!blocked.has(p.owner_id)).map(p=>controls(p.owner_id,false)).join('')||empty('暂无其他同学')}</details>
      </section>
      <section><h3>最近拦截记录</h3>
        <small>仅展示类型和时间，按校园时钟统计。</small>
        ${d.records.map(r=>row(names[r.kind]||'隐私保护',expiryLabel(r.created_at))).join('')||empty('暂无拦截记录')}
      </section>
    </div>`,'safety')
  }
  async function privacy() {
    const [d,grants,audit]=await Promise.all([api.get('/api/privacy/settings'),api.get('/api/auth/tokens'),api.get('/api/privacy/audit').catch(()=>null)])
    const hits=api.list(audit,'events','audit','records','hits').filter(h=>h.audience!=='probe')
    const rate=d.rate_limit_per_minute??d.rate_limit?.per_minute
    const sensitive=d.sensitive_filter??d.sensitive_topic_blocking
    privacyData=d
    const values=d.fields||d.settings||d
    const blocked=d.blocked_ids||d.blocked_user_ids||d.blacklist||d.blocks||[]
    const all=api.list(grants,'tokens','authorizations')
    const active=all.filter(t=>t.status==='active')
    const retry=all.filter((t,i)=>t.order_id&&['revoked','expired'].includes(t.status)&&s.orders.some(o=>o.order_id===t.order_id&&o.frozen_cents>0&&o.task_version===t.task_version)&&all.findIndex(g=>g.order_id===t.order_id&&g.kind===t.kind)===i)
    sheet('授权管理',`<div class="stack">
      <form class="stack" data-form="privacy"><h3>可披露的信息</h3>
      ${Object.entries(fields).map(([k,v])=>`<label class="between">${v}<select name="${k}">${opt({locked:'禁止披露',prompt:'每次询问',allow:'允许'},values[k]||'locked')}</select></label>`).join('')}
      ${toggle('dnd','勿扰模式',d.dnd??d.do_not_disturb)}
      <details><summary>黑名单 · ${blocked.length}</summary>${s.peers.map(p=>{
        const id=p.owner_id||p.user_id||'stu_'+pid(p)
        return `<label><input type="checkbox" name="blocked" value="${e(id)}" ${checked(blocked,id)}>${e(peerName(p))}</label>`
      }).join('')}</details><button class="primary">保存授权设置</button></form>
      <details><summary>防骚扰与拦截记录</summary>
        ${row('已拉黑',blocked.length+' 位同学')}
        ${row('请求频控',rate!=null?'每分钟 '+rate+' 次':'默认每分钟 20 次，每单仅邀请同一人一次')}
        ${row('敏感话题拦截',sensitive==null?'服务端规则核验':sensitive?'已开启':'已关闭')}
        ${hits.map(h=>row(time(h.created_at||h.ts),h.fields_redacted?.includes('PEER_BLOCKED')?'黑名单拦截':h.fields_redacted?.includes('RATE_LIMITED')?'超频拦截':h.audience==='model'?'敏感话题 · 入模前拦截':'敏感字段 · 已拦截')).join('')||empty(audit?'暂无拦截记录':'拦截状态待核验')}
      </details>
      ${retry.map(t=>btn('orderDetail',e(t.order_id+' · '+scopes[t.kind]+'已'+(t.status==='revoked'?'撤回':'过期')+' · 重新确认授权'),'secondary full',t.order_id)).join('')}
      <h3>有效授权</h3><p class="sub">已发出的消息无法撤回，撤回后立即阻止后续使用。</p>
      ${active.map(t=>`<section class="entry"><h3>${e(scopes[t.kind])}　${e(t.order_id)}</h3>
        ${row('接收方',peerName(t.grantee_agent_id,s.peers))}${row('用途',t.purpose)}${row('披露字段',(t.fields||t.scope?.fields||[]).map(k=>fields[k]||k).join('、'))}
        ${row('积分金额',money(t.amount_cents))}${row('有效期至',expiryLabel(t.expires_at))}${btn('revoke','撤回授权','danger full',t.auth_id)}</section>`).join('')||empty('暂无有效授权')}
    </div>`)
  }
  function prefs() {
    const a=s.agent
    const slots=api.list(a.availability||a.availability_json)
    const times=slots.length?slots:[{from:'11:30',to:'13:00'}]
    sheet('接单偏好',`<form class="stack" data-form="prefs">
      <h3>空闲时段</h3><div id="times" class="stack">${times.map(t=>slot(t)).join('')}</div>${btn('addTime','添加时段','link')}
      ${areaPicker(a.campus_zone)}
      <h3>愿意帮忙的类型</h3><div class="pair">${Object.entries(items).map(([k,v])=>`<label><input type="checkbox" name="type" value="${k}" ${checked(a.willing_categories||a.willing_categories_json,k)}>${v}</label>`).join('')}</div>
      ${input('min','最低接受积分',money(a.min_points_cents),'type="number" step=".01" min="0" required')}
      ${toggle('negotiable','接受议价',a.negotiable)}<button class="primary">保存接单偏好</button></form>`)
  }
  function slot(t={}){return `<div class="line">${input('from','开始',t.from,'type="time" required')}${input('to','结束',t.to,'type="time" required')}${ib('dropTime','close','移除时段')}</div>`}
  async function diaries(){
    const list=api.list(await api.get('/api/diaries'),'diaries')
    diaryIndex=list
    sheet('豚豚日记',`<div class="stack">${list.map(d=>btn('diary',`<div class="grow"><h3>${e(d.title)}</h3><small>${e(d.order_id)}　${e(d.created_at?.slice(0,10))}</small></div>${d.is_seed?chip('样例'):''}${i('chevron-right')}`,'line template',d.diary_id)).join('')||empty('互助结束后，就有故事可写啦')}
      ${s.orders.filter(o=>/RELEASED|REFUNDED|ARBITRATED/.test(o.status)&&!list.some(d=>d.order_id===o.order_id)).map(o=>btn('generate','为 '+e(o.title)+' 生成日记','secondary',o.order_id)).join('')}</div>`)
  }
  const eventLabel={'tasks/propose':'发出邀请','tasks/screen':'候选初筛','tasks/accept':'确认接单','tasks/reject':'婉拒','tasks/deliver':'确认送达','tasks/counter':'还价','tasks/status':'进度更新','tasks/confirm_meetup':'确认见面','tasks/review':'评价','escrow/freeze':'授权冻结','escrow/release':'确认放款','escrow/refund':'积分退回'}
  const sampleTypes={success_food:'成功带饭',renegotiated_found:'拒绝还价后另找',timeout_refunded:'无人接单退回'}
  async function diary(id){
    const d={...diaryIndex.find(item=>String(item.diary_id)===id),...api.unwrap(await api.get(`/api/diaries/${api.id(id)}`),'diary')}
    const data=d.evidence||d.data||(typeof d.data_json==='string'?JSON.parse(d.data_json):d.data_json)||{}
    const task=d.task_id||data.task_id||s.orders.find(o=>o.order_id===d.order_id)?.task_id
    const stream=task&&!d.is_seed?await api.negotiation(task).catch(()=>null):null
    const source=stream?.messages?.length?stream.messages:api.list(data,'events','messages','timeline')
    const history=source.filter(x=>x.summary||x.title||x.action).map(x=>row(time(x.created_at||x.timestamp||x.ts)||'订单事件',x.summary||x.title||eventLabel[x.action]||x.action)).join('')
    const entries=d.is_seed?data.ledger||[]:d.order_id?await api.ledger(d.order_id).catch(()=>[]):[]
    sheet(d.title,`<article class="stack diary">${img(hero)}
      <div class="line wrap">${chip(sampleTypes[d.kind]||'同学互助')}${chip(d.order_id||'订单待关联','neutral')}</div>
      <p>${e(d.body_md||d.body)}</p>
      <details><summary>对照协商事件与积分变动</summary>${history||empty('本次未返回逐条协商记录')}
        ${entries.length?ledgerRows(entries):''}
        ${s.orders.some(o=>o.order_id===d.order_id)?btn('orderDetail','查看对应订单','secondary',d.order_id):''}
      </details>
      ${btn('poster','生成脱敏分享图','primary',id)}
      </article>`)
  }
  function compare(){
    sheet('多轮表达对照',`<div class="stack"><p class="sub">选定一种性格，在同一任务下追问进展和原因。切换性格后重复提问，核对语气与已授权条件。这里只在本次会话中展示对照。</p>
      ${Object.entries(personas).map(([key,name])=>{
        const turns=s.room.lines.filter(l=>l.role==='assistant'&&l.style===key)
        return `<section class="review-box"><div class="between"><b>${name}</b>${chip(turns.length+' 轮')}</div>
          ${turns.map(t=>`<p class="entry">${e(t.content)}</p>`).join('')}
          ${btn('tryStyle','用这个性格继续聊','link',key)}</section>`
      }).join('')}</div>`)
  }
  async function update(data){
    await api.patch('/api/agent/persona',data);await s.refresh();close();toast('已保存')
  }
  return {html,actions:{
    safety,roomSafety,askBlock,confirmBlock,
    nickname:()=>sheet('我的豚豚',`<form data-form="rename" class="stack">${input('name','昵称',s.agent.name,'required maxlength="16"')}<button class="primary">保存昵称</button>${btn('about','关于豚豚','link')}<small>${rights}</small></form>`),
    personality,persona:async personalityKey=>{await update({personality:personalityKey});await personality()},
    resetGrowth:async()=>{await api.patch('/api/agent/persona',{reset_growth:true});await personality()},
    toggleMemory:async id=>{await api.patch('/api/memory',{id:+id,enabled:!memories.find(m=>m.id===+id).enabled});s.clearRecalled();await personality()},
    confirmMemory:async id=>{await api.patch('/api/memory',{id:+id,action:'confirm'});await personality()},
    ignoreMemory:async id=>{await api.patch('/api/memory',{id:+id,action:'ignore'});await personality()},
    remember:(value,button)=>editMemory('',{message_id:button.closest('.chat-links')?.dataset.origin,key:/糖|喝/.test(value)?'饮品':'饮食',value,category:'food'}),
    editMemory:id=>editMemory(id),deleteMemory:id=>sheet('彻底删除记忆',`<div class="stack"><p>删除后，新会话将不再调用这条偏好。</p>${btn('confirmDelete','确认删除','danger',id)}</div>`),
    confirmDelete:async id=>{await api.remove('/api/memory',{id:+id});s.clearRecalled();await personality()},
    privacy,revoke:async id=>{await api.post(`/api/auth/tokens/${api.id(id)}/revoke`);await privacy();toast('已撤回，后续使用已阻止')},
    prefs,addTime:()=>$('#times').insertAdjacentHTML('beforeend',slot()),dropTime:(_,b)=>b.parentNode.remove(),
    diaries,generate:async order_id=>{await api.post('/api/diaries/generate',{order_id});await diaries()},
    diary,poster:async(id,button)=>{
      if(button.closest('.chat-links'))await diary(id)
      await poster(id)
    },savePoster,sharePoster,compare,
    tryStyle:async personality=>{await update({personality});s.navigate('home');$('#draft')?.focus()},
    about:()=>sheet('关于豚豚',`<div class="stack diary">${img(hero)}<p>同学互助仅使用虚构校园、虚拟同学和虚拟积分。</p><p>${rights}</p></div>`)
  },forms:{
    rename:update,
    prefs:(d,form,f)=>update({campus_zone:d.campus_zone,availability:f.getAll('from').map((from,k)=>({from,to:f.getAll('to')[k]})),min_points_cents:cents(d.min),willing_categories:f.getAll('type'),negotiable:!!d.negotiable}),
    memory:async({id,...data})=>{if(id)await api.patch('/api/memory',{id:+id,...data});else await api.post('/api/memory',data);s.clearRecalled();await personality()},
    privacy:async({dnd,blocked,...values},form,fd)=>{
      await api.put('/api/privacy/settings',{...(privacyData.fields?{fields:values}:values),dnd:!!dnd,[privacyData.blocked_user_ids?'blocked_user_ids':'blocked_ids']:fd.getAll('blocked')})
      await s.refresh();close();toast('已保存授权设置')
    }
  }}
}
