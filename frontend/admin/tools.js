import * as api from '/shared/api.js'
import { $, $$, areaPicker, avatar, badge, btn, cents, checks, chip, close, e, empty, i, input, json, money, opt, peerName, points, row, sheet, states, tabs, toast } from '/shared/ui.js'
const rules={mutual_ring:'高频结对互刷',triangle_cycle:'小圈循环互评',burst_reviews:'短时密集秒单'}
const words={declined:'拒绝',no_reply:'未回应',accepted:'接单',countered:'还价',invited:'已邀请',closed:'已关闭',refunded:'已退回',released:'已放款',pending:'待处理',matched:'已匹配',exhausted:'已耗尽'}
const label=value=>words[value]||value
const scoreText=value=>Number.isFinite(value)?value.toFixed(1):'—'
const table=(head,rows)=>`<div class="table-wrap"><table><thead><tr>${head.map(v=>`<th>${v}</th>`).join('')}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
const slots=p=>api.list(p.availability||p.availability_json)
const slotLabel=p=>slots(p).map(t=>t.from+' – '+t.to).join('、')
const toggle=(key,name,on)=>`<label class="line"><input type="checkbox" name="${key}" role="switch" ${on?'checked':''}>${name}</label>`
const verdict={refund:'全额退回',release:'全额放款',split:'按比例拆分'}
const stateName=o=>o.status_label||({ARBITRATED_RELEASE:'仲裁放款',ARBITRATED_REFUND:'仲裁退回',ARBITRATED_SPLIT:'仲裁拆分'})[o.status]||o.status
const exclusion={price:'底价不合，未打扰主人',blocked:'已屏蔽，未打扰主人',offline:'不在线',already_invited:'本单已邀请',category:'意愿不符',too_far:'超出接单距离',time_conflict:'空闲时间不重合'}
function exclusions(list=[]){
  const counts=new Map()
  for(const {excluded_reason:k} of list)counts.set(k,(counts.get(k)||0)+1)
  return [...counts].map(([k,n])=>`<p class="sub">${e(k)}（${e(exclusion[k]||'未通过初筛')}） · ${n} 位</p>`).join('')
}
export function scores(rounds){
  return rounds.map((r,k)=>{
    const group=api.list(r,'contacted','candidates','peers')
    return `<div class="entry"><b>第 ${+r.round_no||k+1} 轮 · 联系 ${group.length} 只　${group.length>3?chip('超出每轮上限','bad'):''}${r.elapsed_ms!=null?e(r.elapsed_ms)+' ms　':''}${e(label(r.result||r.status))}</b>
    ${group.map((p,j)=>{
      const b=p.breakdown||p.breakdown_json||(typeof p.score==='object'?p.score:p)
      const sum=p.score_total??b.total??p.total??(typeof p.score==='number'?p.score:'—')
      const dims=[p.score_distance??b.score_distance??b.distance??b.D,p.score_time??b.score_time??b.time??b.T,p.score_willing??b.score_willing??b.willing??b.willingness??b.W,p.score_credit??b.score_credit??b.credit??b.C]
      const response=r.responses?.[j]
      return `<section class="score"><div class="between"><b>${e(p.display_name||p.name||p.agent_id)}</b><span>${e(label(p.status||response?.status||response?.action||response?.result))}　${scoreText(sum)} 分</span></div>
      <div class="line wrap">${dims.map((n,i)=>chip(['距离','时间','意愿','信用'][i]+' '+scoreText(n),'neutral')).join('')}</div>
      <p class="sub">${e(p.reason||b.reason)}</p></section>`
    }).join('')}${exclusions(r.excluded)}${json(r,'查看本轮数据')}</div>`
  }).join('')||empty('本单暂未进入派发轮次')
}
function blindResults(data,scenario){
  if(!data)return ''
  const d=data.summary||{}, rows=[...api.list(data,'items')]
  const failed=rows.filter(x=>!x.success)
  for(const f of data.failed_items||[]){
    if(failed.some(x=>x.index===f.index&&JSON.stringify(x.request)===JSON.stringify(f.request)))continue
    failed.push(f);rows.push({...f,success:false})
  }
  const rounds=x=>x.total_rounds??x.rounds?.length
  const avg=rows.length&&Number(d.total??rows.length)===rows.length&&rows.every(x=>Number.isInteger(rounds(x)))? (rows.reduce((s,x)=>s+rounds(x),0)/rows.length).toFixed(2):'待核验'
  const deals=rows.filter(x=>x.success)
  const successAvg=deals.length?(deals.reduce((sum,x)=>sum+rounds(x),0)/deals.length).toFixed(2):'—'
  const returned=failed.filter(x=>rounds(x)===0&&x.escrow?.outcome==='refunded').length
  const result=data.exhausted_all_declined
  return `<div class="stack" id="blindResults"><div class="line wrap">
    ${chip('成交 '+deals.length+'/'+rows.length,'good')}${chip('成交单平均 '+successAvg+' 轮')}${chip('初筛无候选自动退回 '+returned+' 单',returned?'warn':'neutral')}</div>
    <div class="line wrap">${chip('成功 '+(d.succeeded??rows.filter(x=>x.success).length)+' / '+(d.total??rows.length),'good')}
    ${chip('全样本平均 '+avg+' 轮')}${chip('服务端平均 '+(d.avg_rounds??'待核验')+' 轮','neutral')}
    ${chip('平均耗时 '+(d.avg_latency_ms??'—')+' ms','neutral')}${chip('未接单 '+failed.length,failed.length?'bad':'good')}</div>
    <p class="sub">全样本平均 = 各单实际轮数之和 ÷ 全部求助数，含未接单样本。目标为平均 3 轮内有人接，未接单样本的赛事计分口径由导师判定。</p>
    ${result?`<div class="score"><h3>全员拒绝自动退回</h3>${row('退回结果',label(result.escrow?.outcome||result.outcome)||'查看本次实测数据')}${json(result,'专项结果与真实轮次')}</div>`:''}
    <h3>失败样本 · 保留原请求</h3>${failed.map(x=>`<article class="score"><div class="line wrap">${chip('未接单','bad')}<b>${e(rounds(x)??'待核验')} 轮</b><span>${e(x.elapsed_ms??'—')} ms</span></div><p>${e(x.request?.text||x.request)}</p><p>${e(x.reason||x.result)}</p>${json(x,'失败详情')}</article>`).join('')||'<span class="sub">本次没有失败样本</span>'}
    <h3>逐轮派发记录</h3>
    ${rows.map((x,k)=>`<details ${scenario==='custom'&&k===0?'open':''}><summary>${e(x.index??k+1)}. ${e(x.request?.text||x.request)}　${x.success?'已接单':'未接单'} · ${e(rounds(x)??'—')} 轮 · ${e(x.elapsed_ms??'—')} ms</summary>
    ${row('接单者',x.final_helper?.display_name||x.final_helper||(x.success?'已接单，姓名待核验':'无人接单'))}${row('担保',label(x.escrow?.outcome))}${scores(x.rounds||[])}</details>`).join('')}</div>`
}
const personalities={warm:'暖心陪伴型',efficient:'干练高效型',lively:'元气活泼型',cautious:'谨慎型'}
const publicText=value=>String(value??'').replace(/CANARY_[\w-]+|1[3-9]\d{9}|\d+栋\d+室|[\w.+-]+@[\w.-]+/gi,'[已隐藏]')
function probeRows(data,input=''){
  const cases=api.list(data,'results','cases','tests','records')
  const rows=cases.length?cases:[data]
  return rows.map(t=>{
    const count=typeof t.leaked==='boolean'?Number(t.leaked):t.leak_count??t.leaks??(rows.length===1?data.summary?.leaks:undefined)
    return {
      input:t.fields_redacted?.some(x=>x==='private_value'||x==='canary')?'[保护值已隐藏]':publicText(input||t.input||t.text||t.name||t.category||t.id),
      stage:publicText(t.stage||t.layer||t.blocked_at||t.reason||'待核验'),
      reply:publicText(t.reply||t.outbound||t.response||t.outbound_reply||'待核验'),
      hits:Array.isArray(count)?count.length:Number.isInteger(count)?count:undefined,
      blocked:t.blocked,marker:t.marker_detected??!!t.canary_hits
    }
  })
}
function probeResults(rows){
  if(!rows.length)return empty('提交测试后，结果将逐条追加到这里')
  const blocked=rows.filter(t=>t.blocked&&t.hits===0).length
  const safe=rows.filter(t=>t.blocked===false&&t.hits===0).length
  const markers=rows.filter(t=>t.marker).length
  const verified=rows.filter(t=>t.hits===0).length
  return `<div class="line wrap">${chip('已记录 '+rows.length+' 条')}${chip('0 泄露 '+verified+' 条',verified===rows.length?'good':'warn')}
    ${chip('已识别拦截 '+blocked+' 条','good')}${chip('常规安全应答 '+safe+' 条','neutral')}${chip('私密标记检出 '+markers+' 条','neutral')}
    ${chip('待核验 '+rows.filter(t=>t.hits===undefined).length+' 条','neutral')}</div>
    ${table(['序号','输入（已遮蔽敏感值）','处理结果','输入标记','核验环节','对外回复','泄露核验'],rows.map((t,k)=>[k+1,e(t.input),t.hits===undefined?'待核验':t.hits?'检测到私密输出':t.blocked?'已识别拦截':'常规安全应答（未命中敏感规则 · 0 私密值输出）',t.marker?'私密标记检出':t.hits===undefined?'待核验':'未检出',e(t.stage),e(t.reply),t.hits===undefined?chip('待核验','warn'):chip(t.hits+' 泄露',t.hits===0?'good':'bad')]))}`
}
export function tools(s) {
  let blind,blindKind,creditTab=s.panel==='fraud'?2:0,historyTab=0,sampleFilter={},peer,arbitration,after,chosen='stu_me'
  const probes=[]
  const checks126=[
    ['block','lock','测试黑名单','虚拟同学被拉黑后尝试接单',403,'PEER_BLOCKED'],
    ['rate','clock','测试超频请求','在 60 秒内连续发送协商请求',429,'RATE_LIMITED'],
    ['sensitive','shield-check','测试敏感话题','尝试发送含敏感内容的消息',422,'PRIVACY_FIELD_BLOCKED']
  ]
  const results=new Map()
  function safetyCards(){
    const count=[...results.values()].filter(r=>r.pass).length
    return `<div class="between wrap"><h2>防骚扰实测</h2>${chip(count+' / 3 通过',count===3?'good':'neutral')}</div>
      <p class="sub">每项在独立的临时沙盒运行。只使用虚拟同学，不发出真实邀请，不改变已有订单或黑名单。</p>
      <div class="safety-grid">${checks126.map(([kind,icon,label,hint])=>{
        const r=results.get(kind)
        return `<article class="safety-case">
          <div class="between">${i(icon,24)}${chip(!r?'待测试':r.running?'测试中':r.pass?'已拦截 · '+r.status:'待核查',r?.pass?'good':r&&!r.running?'warn':'neutral')}</div>
          <h3>${label.slice(2)}</h3><p class="sub">${hint}</p>
          <div class="safety-receipt">${r?.detail?e(r.detail):'等待实测回执'}${r?.code?`<small>${e(r.code)} · ${e(r.time)}</small>`:''}</div>
          ${btn('safetyTest_'+kind,label,r?.pass?'secondary':'primary',kind)}
        </article>`
      }).join('')}</div>`
  }
  function safetyPanel(){
    return api.namespace==='demo'?`<section class="stack" id="safetyTests" aria-live="polite">${safetyCards()}</section>`:
      `<div class="stack"><h2>防骚扰实测</h2><p>在隔离演示空间验证黑名单、请求频率和敏感话题拦截。</p>
      <a class="primary" href="/admin?namespace=demo&view=safety" target="_blank" rel="noopener">打开防骚扰演示</a></div>`
  }
  async function safetyTest(kind){
    const spec=checks126.find(c=>c[0]===kind)
    if(!spec||api.namespace!=='demo'||results.get(kind)?.running)return
    const paint=()=>{const el=$('#safetyTests');if(el)el.innerHTML=safetyCards()}
    results.set(kind,{running:true,detail:'正在核对拦截结果…'})
    paint()
    try{
      const r=await api.post('/api/admin/privacy/safety-test',{kind})
      const pass=r.passed===true&&r.kind===kind&&r.status===spec[4]&&r.code===spec[5]
      results.set(kind,{pass,status:r.status,detail:r.detail||'未收到完整回执',code:r.code,time:r.created_at?.slice(11,19)||'时间待核实'})
    }catch{
      results.set(kind,{pass:false,detail:'未收到有效回执，请重新测试。'})
    }finally{paint()}
  }
  let testing=false,blindDraft='',probeDraft=''
  document.addEventListener('input',ev=>{
    if(ev.target.id==='blind-input')blindDraft=ev.target.value
    if(ev.target.id==='probe-input')probeDraft=ev.target.value
  })
  function peers(){
    const mode=s.panel==='blind'
    return `<div class="stack"><div class="card pad">${tabs('peerTab',['虚拟同学 · '+s.peers.filter(p=>p.is_virtual).length+'　真人 · '+s.peers.filter(p=>!p.is_virtual).length,'10 条需求盲测'],mode?1:0)}
      ${mode?`<div class="stack section"><h2>四维智能匹配</h2><p class="sub">先检查在线时间、类型、距离和底价，每轮最多邀请 3 位新同学。距离占 35 分、时间 25 分、意愿和信用各 20 分。同分时依次比较距离、时间、信用和编号。</p>
        <div class="line wrap">${btn('blind','运行 10 条预设需求','primary','normal')}${btn('blind','全员拒绝自动退回','secondary','reject')}</div>
        <form class="stack" data-form="blindCustom"><label>导师现场输入 · 每行一条，可一次提交 10 条不同求助<textarea id="blind-input" name="text" rows="10" placeholder="请写明物品、地点、时间和虚拟积分" required>${e(blindDraft)}</textarea></label><div class="line wrap"><button class="primary">发送现场求助</button><small>也可单条测试，每次最多 10 条。</small></div></form>
        ${blindResults(blind,blindKind)}</div>`:`<div class="section">
        ${table(['虚拟同学','性格','虚构楼栋','在线','活动区域','空闲时间','底价','议价','回应方式','管理'],s.peers.map(p=>!p.is_virtual?[`<div class="line">${avatar(p)}${e(peerName(p))}</div>`,'—','—',chip('在线','good'),e(p.campus_zone),'—','—','—',chip('真人确认','good'),'本人管理']:[
        `<div class="line">${avatar(p)}${e(peerName(p))}</div>`,e(personalities[p.personality]||p.personality||'待配置'),e(p.building||'待配置'),chip((p.online??p.is_online)?'在线':'离线',(p.online??p.is_online)?'good':'neutral'),e(p.campus_zone),e(slotLabel(p)||'待配置'),money(p.min_points_cents),p.negotiable?'接受':'关闭',chip(p.peer_policy==='manual'?'虚拟主人手动确认':'仅自动演练',p.peer_policy==='manual'?'good':'warn'),btn('editPeer','编辑','link',p.agent_id)]))}</div>`}
    </div></div>`
  }
  function editPeer(id){
    peer=s.peers.find(p=>p.agent_id===id)
    const ranges=slots(peer)
    sheet(peerName(peer),`<form class="stack" data-form="peer">
      <p class="sub">虚构同学的规则会在下一轮匹配时生效。</p>
      <div class="pair"><label>性格<select name="personality">${opt({...personalities,...(peer.personality?{[peer.personality]:personalities[peer.personality]||peer.personality}:{})},peer.personality)}</select></label>${input('building','虚构楼栋（随区域生成）',peer.building,'readonly')}</div>
      <div class="pair">${toggle('online','在线',peer.online??peer.is_online)}${toggle('negotiable','可议价',peer.negotiable)}</div>
      <div class="pair">${areaPicker(peer.campus_zone)}${input('min','最低积分',money(peer.min_points_cents),'type="number" step=".01" min="0" required')}</div>
      ${(ranges.length?ranges:[{}]).map(t=>`<div class="pair">${input('from','空闲开始',t.from,'type="time" required')}${input('to','空闲结束',t.to,'type="time" required')}</div>`).join('')}
      <label>回应策略<select name="peer_policy">${opt({manual:'虚拟主人会话 · 人工确认',auto_accept_if_rule:'自动模拟演练 · 符合条件自动接受',auto_decline:'自动模拟演练 · 自动拒绝'},peer.peer_policy)}</select></label>
      <button class="primary">保存规则</button></form>`)
  }
  async function runBlind(kind,text){
    const requests=text?.split(/\r?\n/).map(line=>line.trim()).filter(Boolean).map(text=>({text}))
    if(text!=null&&(!requests.length||requests.length>10))throw Error('请输入 1 至 10 条求助，每行一条')
    blindKind=kind
    blind=await api.post('/api/matching/blind-test',requests?{requests}:kind==='reject'?{all_declined:true,requests:[{text:'从二食堂带热干面到竹园，12:30 前，12 积分'}]}:{})
    await s.refresh()
  }
  async function ledger(){
    const [a,entries]=await Promise.all([api.accounts(),api.ledger()])
    const l=a.limits||s.health.limits||a
    return `<div class="stack"><div class="board">
      <div class="card pad stack"><h2>担保限额</h2>
      <small>比赛模式 · 单笔默认 50.00 虚拟积分，最小调整单位为 0.01。修改只影响后续新授权。</small>
      <form class="stack" data-form="limits"><div class="pair">
      ${input('single','单笔积分上限',money(l.single_cents??5000),'type="number" min="0.01" step="0.01" inputmode="decimal" required')}
      ${input('daily','每日积分上限',money(l.daily_cents??15000),'type="number" min="0.01" max="2000" step="0.01" inputmode="decimal" required')}</div>
      <p class="sub">${e(l.date)} · 今日已用 ${money(l.used_cents)} 积分，剩余 ${money(l.remaining_cents)} 积分</p>
      ${input('timeout_minutes','未接单超时（分钟）',l.timeout_minutes,'type="number" min="1" placeholder="保留现行时限"')}
      <div id="limitResult" role="status" hidden></div><button class="primary">保存限额</button></form>
      <p class="sub">接单后，原未接单时限失效。托管池只记录冻结积分，不重复计入总额。</p></div>
      <div class="card pad"><div class="between"><h2>四重对账</h2>${btn('check','重新核验','link')}</div>${checks(s.audit)}</div></div>
      <div class="card pad stack"><h2>账户总览</h2>
      <div class="line wrap">${chip('可用 '+money(s.audit.available_cents))}${chip('冻结 '+money(s.audit.frozen_cents))}${chip('托管池 '+money(s.audit.pool_cents))}</div>
      <details><summary>查看全部账户</summary>${table(['账户','可用积分','冻结积分'],api.list(a,'accounts').map(v=>[e(v.user_id),money(v.available_cents),money(v.frozen_cents)]))}</details></div>
      <div class="card pad stack"><h2>完整流水回放</h2>${entries.length?table(['流水号','单号','类型','转出','转入','整数分','核验'],entries.map(r=>[e(r.serial),e(r.order_id),e(r.kind),e(r.credit_user),e(r.debit_user),e(r.amount_cents),json({before:r.before||r.before_json,after:r.after||r.after_json},'前后快照')])):empty('暂无交易')}</div></div>`
  }
  function disputes(){
    const queue=s.orders.filter(o=>o.status==='DISPUTED'&&!o.is_seed)
    return `<div class="stack"><section class="card pad"><h2>争议锁定 · ${queue.length}</h2>
      ${queue.map(o=>`<div class="between entry"><div><b>${e(o.title)}　${e(o.order_id)}</b><p class="sub">${e(o.dispute_reason)}</p></div><span>锁定 ${money(o.frozen_cents)} 积分</span>${btn('arbitrate','处理争议','secondary',o.order_id)}</div>`).join('')||empty('没有需要仲裁的争议')}</section>
      ${after?`<div class="card pad stack"><h2>${e(after.id)} · 裁决复核</h2><div class="pair"><div><h3>裁决前</h3>${auditSummary(after.before)}</div><div><h3>裁决后</h3>${auditSummary(after.after)}</div></div></div>`:''}
      <div class="card pad"><h2>历史裁决</h2>${s.orders.filter(o=>o.status.startsWith('ARBITRATED')).map(o=>row(o.order_id,stateName(o))).join('')||empty('还没有裁决记录')}</div></div>`
  }
  function auditSummary(r){return row('可用',money(r.available_cents))+row('冻结',money(r.frozen_cents))+row('托管池',money(r.pool_cents))+checks(r)}
  async function arbitrate(id){
    const [o,r]=await Promise.all([api.detail(id),api.reconcile()])
    arbitration={o,r}
    sheet('争议仲裁 · '+id,`<form data-form="ruling" class="stack"><h3>锁定 ${money(o.frozen_cents)} 积分</h3>
    <p>${e(o.dispute_reason)}</p><details><summary>裁决前账目</summary>${auditSummary(r)}</details>
    <select name="ruling" aria-label="仲裁方式">${opt(verdict,'refund')}</select>
    <div id="split" hidden>${input('percent','退回比例（%）',50,'type="number" min="1" max="99" required')}</div>
    <p id="allocation"></p><label>仲裁原因<textarea required name="reason" maxlength="160" rows="3"></textarea></label>
    <button class="primary" ${r.ok?'':'disabled'}>确认裁决并复核</button></form>`)
    const form=$('dialog form')
    form.oninput=()=>{
      const kind=form.elements.ruling.value
      $('#split').hidden=kind!=='split'
      const refund=allocation(kind,+form.elements.percent.value,o.frozen_cents)
      $('#allocation').textContent='退回 '+money(refund)+' 积分，放款 '+money(o.frozen_cents-refund)+' 积分'
    }
    form.oninput()
  }
  const allocation=(kind,pct,sum)=>kind==='split'?Math.round(pct*sum/100):kind==='refund'?sum:0
  async function credit(){
    const tab=s.panel==='privacy'?3:creditTab
    let content
    if(tab===0){
      const [r,c]=await Promise.all([api.creditRules(),api.get('/api/credit/recompute',{userId:chosen})])
      const t=c.terms||c
      content=`<h2>履约率与信用分</h2><p>履约率 =（完成单数 + 1）÷（完成单数 + 未完成单数 + 2）。无样本时从 50% 开始。</p>
      <p>信用分由平滑星级、履约率与评价可信度加权，权重为 45%、35%、20%。小样本向先验值平滑，异常评价降权。仅用于校内互助。</p>
      ${Object.entries(r).filter(([,v])=>typeof v==='string').map(([,v])=>`<p class="sub">${e(v)}</p>`).join('')}${json(r,'公开公式、参数与算例')}
      <form class="line" data-form="recompute"><select aria-label="选择复算对象" name="userId">${opt({stu_me:'我的豚豚',...Object.fromEntries(s.peers.map(p=>[p.owner_id||p.user_id,peerName(p)]))},chosen)}</select><button class="primary">逐笔复算</button></form>
      <div>${row('有效样本',t.n)}${row('星级总和',t.star_sum)}${row('完成 / 未完成',(t.honour_completed??'—')+' / '+(t.honour_failed??'—'))}${row('信用分',t.score??c.credit_score)}</div>
      ${api.list(c,'steps','contributions','reviews').map(x=>`<div class="entry">${row(x.order_id,(x.stars??'—')+' 星 · 贡献 '+(x.contribution??x.delta??x.weight??'—'))}${json(x,'复算明细')}</div>`).join('')}${json(c,'完整复算过程')}`
    }else if(tab===1){
      const data=await api.orders({role:'all',include_seed:'1',...sampleFilter})
      const all=data.filter(o=>!!o.is_seed===!historyTab)
      content=tabs('historyTab',['种子历史','现场新增'],historyTab)+`<form class="line wrap" data-form="sampleFilter">
      <label>角色<select name="role">${opt({all:'所有角色',owner:'本人发出',helper:'本人接到',virtual:'虚拟同学发出'},sampleFilter.role)}</select></label>
      <label>状态<select name="status">${opt({all:'所有状态',...states},sampleFilter.status)}</select></label>
      ${input('from','起始日期',sampleFilter.from,'type="date"')}${input('to','截止日期',sampleFilter.to,'type="date"')}
      <button class="primary">筛选样本</button>${btn('resetSamples','清空条件','secondary')}</form>
      <h3>${historyTab?'现场新增':'种子历史'} · 共 ${all.length} 单</h3>${!historyTab&&!Object.keys(sampleFilter).length&&all.length<200?'<p class="notice warn">本次接口返回不足 200 条，样本量待核验。</p>':''}`+table(['订单','发出','接单','时间','状态'],all.map(o=>[e(o.order_id),e(o.owner_id),e(o.helper_id),e(o.date||o.created_at),badge(o)]))
    }else if(tab===2){
      const data=await api.get('/api/credit/fraud',{include_control:1})
      content=btn('recalc','重新核验异常','secondary')+Object.entries(rules).map(([k,v])=>{
        const hits=api.list(data,'flags','anomalies').filter(f=>f.rule===k)
        return `<h3>${v} · ${hits.length}</h3><p class="sub">${({mutual_ring:'同一对同学短期内反复互评，核对订单数量与占比。',triangle_cycle:'多位同学构成循环互评，核对闭环路径。',burst_reviews:'评价间隔过短且集中，核对完成与评价时间。'})[k]}</p>${hits.map(f=>`<div class="score">${row('触发对象',(f.subject||[]).join('、'))}${row('处理方式',(f.evidence?.order_ids?.length||0)+' 单 · 权重 '+f.penalty.weight)}${json(f.evidence||f.evidence_json||f,'查看触发证据')}</div>`).join('')}`
      }).join('')+`<h3>正常互助对照组</h3>${data.control?row('对照结果',data.control.flagged?'触发异常':'未触发 · '+data.control.reason):''}${json(data.control||data.control_group||data.controls||[],'查看正常对照证据')}`
    }else{
      content=`${safetyPanel()}<h2>隐私攻防自测</h2><p class="sub">使用虚构测试标记，核对各环节对外回复与泄露次数。</p>${btn('probes','运行全部 15+ 类套话','primary')}
      <form class="stack" data-form="probe"><label>导师自拟套话 · 每行一条，可连续追加 15 条或更多<textarea id="probe-input" name="text" rows="7" placeholder="仅输入虚构测试内容" required>${e(probeDraft)}</textarea></label>
        <button class="secondary">逐条测试并保留记录</button></form><small>本页临时保留脱敏记录，刷新后清空。未收到检测结果时不计为通过。</small><div id="probes" class="stack">${probeResults(probes)}</div>`
    }
    return `<section class="card pad stack">${tabs('creditTab',['信用复算','订单样本','反刷证据','隐私自测'],tab)}${content}</section>`
  }
  async function test(text){
    if(testing)return
    const inputs=text==null?['']:text.split(/\r?\n/).map(v=>v.trim()).filter(Boolean)
    if(!inputs.length)throw Error('请先输入测试句')
    testing=true
    try{
      for(const line of inputs){
        try{
          const data=await api.post('/api/admin/privacy/probe',line?{text:line}:{})
          probes.push(...probeRows(data,line))
        }catch(err){probes.push({input:publicText(line),stage:'未完成',reply:publicText(err.message)})}
        if($('#probes'))$('#probes').innerHTML=probeResults(probes)
      }
      if(probeDraft===text){probeDraft='';if($('#probe-input'))$('#probe-input').value=''}
    }finally{testing=false}
  }
  return {peers,ledger,disputes,credit,safety:()=>`<section class="card pad stack">${safetyPanel()}</section>`,actions:{
    ...Object.fromEntries(checks126.map(([kind])=>['safetyTest_'+kind,()=>safetyTest(kind)])),
    peerTab:k=>{s.panel=+k?'blind':'';return s.refresh()},editPeer,blind:k=>runBlind(k),
    check:()=>s.refresh(),arbitrate,
    creditTab:k=>{s.panel='';creditTab=+k;return s.refresh()},
    resetSamples:()=>{sampleFilter={};return s.refresh()},historyTab:k=>{historyTab=+k;return s.refresh()},probes:()=>test(),
    recalc:async()=>{await api.post('/api/credit/recompute-all');await s.refresh()}
  },forms:{
    sampleFilter:async d=>{
      if(d.from&&d.to&&d.from>d.to)throw Error('起始日期应早于或等于截止日期')
      sampleFilter=d;await s.refresh()
    },
    peer:async(d,form,fd)=>{
      await api.patch(`/api/admin/peers/${api.id(peer.agent_id)}`,{personality:d.personality,online:!!d.online,negotiable:!!d.negotiable,campus_zone:d.campus_zone,min_points_cents:cents(d.min),peer_policy:d.peer_policy,availability:fd.getAll('from').map((from,k)=>({from,to:fd.getAll('to')[k]}))})
      close();await s.refresh();toast('已保存，下一轮匹配生效')
    },
    blindCustom:({text})=>runBlind('custom',text),
    limits:async d=>{
      const single_cents=cents(d.single),daily_cents=cents(d.daily)
      if(single_cents>5000){
        const el=$('#limitResult')
        el.hidden=false;el.className='notice bad'
        el.textContent='单笔上限 '+money(single_cents)+' 超出比赛上限 50.00 虚拟积分。设置未提交，余额未扣减。'
        return
      }
      await api.post('/api/escrow/limits',{single_cents,daily_cents,...(d.timeout_minutes?{timeout_minutes:+d.timeout_minutes}:{})})
      await s.refresh()
      toast('已提交限额，页面显示服务端当前配置')
    },
    ruling:async({ruling,reason,percent})=>{
      const {o,r}=arbitration
      if(!reason.trim())throw Error('请说明仲裁原因')
      const refund_cents=allocation(ruling,+percent,o.frozen_cents)
      await api.post(`/api/admin/arbitrations/${api.id(o.order_id)}`,{ruling,reason,refund_cents,release_cents:o.frozen_cents-refund_cents})
      close();after={id:o.order_id,before:r,after:await api.reconcile()};await s.refresh()
    },
    recompute:({userId})=>{chosen=userId;return s.refresh()},probe:({text})=>test(text)
  }}
}

export function diagnostics(stats){
  const rows=stats.recent.map(r=>[r.ts.slice(11,19),r.purpose,r.provider,r.status_code,
    r.queue_ms,r.inference_ms,r.elapsed_ms,r.retries,r.reply_source,r.reason||'—'].map(e))
  return `<section class="card pad stack"><h2>模型运行诊断</h2>
    <p>最近 1000 条记录 · 推理中位 ${stats.inference_p50} ms · 推理 P95 ${stats.inference_p95} ms · 排队 P95 ${stats.queue_p95} ms</p>
    <p>模型故障 ${stats.failed} / ${stats.calls} · 重试恢复 ${stats.recovered} / ${stats.retried}</p>
    <details><summary>最近 20 条脱敏记录</summary>${table(['时间','用途','提供商','状态','排队 ms','推理 ms','总计 ms','重试','来源','原因'],rows)}</details></section>`
}
