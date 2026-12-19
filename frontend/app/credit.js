import * as api from '/shared/api.js'
import { btn, e, empty, input, row, sheet } from '/shared/ui.js'

const percent=n=>n==null?'待核验':(Number(n)*100).toFixed(1)+'%'
const signed=n=>Number.isFinite(n)?(n>0?'+':'')+n.toFixed(1):'待核验'
export async function myCredit(){
  const {actor_id}=await api.session()
  const [profile,computed]=await Promise.all([
    api.get(`/api/credit/user/${api.id(actor_id)}`),
    api.get('/api/credit/recompute',{userId:actor_id})
  ])
  return {profile,computed,terms:computed.terms||profile.terms||computed}
}
export function creditSummary({profile,terms},o){
  const history=api.list(profile,'reviews','history')
  const reviews=api.list(o,'reviews').length?o.reviews:history.filter(r=>r.order_id===o.order_id)
  const event=api.list(o,'credit_events').find(v=>v.user_id===profile.user_id)||
    api.list(profile,'credit_events','changes').find(v=>v.order_id===o.order_id)
  const changes=api.list(o,'credit_changes')
  const mine=changes.length?changes.at(-1).after-changes[0].before:o.credit_delta?.[profile.user_id]??o.credit_delta??event?.delta??reviews.find(r=>r.reviewee_id===profile.user_id)?.credit_delta
  return `<div class="review-box"><h3>双方互评</h3>
    <p class="review-progress">${reviews.length>=2?'双方互评已完成':o.reviewed?'你已评价 · 等待对方互评':reviews.length?'对方已评价 · 等你互评':'双方尚未评价'}</p>
    ${row('我的履约率',percent(profile.honour_rate??terms.honour_rate))}
    ${row('我的信用分',profile.credit_score??terms.score??'待核验')}
    ${row('本单信用变化',mine==null&&!reviews.some(r=>r.reviewee_id===profile.user_id)?'等待对方评价':signed(mine))}
    ${reviews.map(r=>`<div class="entry"><b>${r.reviewer_id===profile.user_id?'我给同学':'同学给我'} · ${e(r.stars)} 星</b><p class="sub">${e(JSON.parse(r.tags_json||'[]').join(' · '))}</p><p>${e(r.comment)}</p></div>`).join('')||empty('还没有评价，每人可评一次')}
    ${btn('creditRules','公开信用规则与独立复算','link full',o.order_id)}</div>`
}
export async function publicRules(orderId){
  const [{profile,computed,terms:t},r]=await Promise.all([myCredit(),api.creditRules()])
  const steps=api.list(computed,'steps','contributions','reviews')
  const fields=[
    ['completed','完成单数',t.honour_completed??profile.honour_completed],
    ['failed','未完成单数',t.honour_failed??profile.honour_failed],
    ['n','有效评价数',t.n],
    ['sum','有效星级总和',t.star_sum]
  ]
  const formula=typeof r.formula==='string'?r.formula:typeof r.credit_formula==='string'?r.credit_formula:''
  sheet('公开信用规则与独立复算',`<div class="stack">
    <p>信用仅用于校内同学互助。异常互评按检测结果降权，样本少时向先验值平滑。</p>
    <div class="review-box"><b>履约率</b><p>（完成数 + 1）÷（完成数 + 未完成数 + 2）。例如完成 8 单、未完成 2 单时为 75%。</p></div>
    <div class="review-box"><b>信用分</b><p>平滑星级占 45%，履约率占 35%，评价可信度占 20%。加权后乘 100，保留一位小数。</p>
      <p>${e(formula)}</p><p class="sub">下方按 5 星归一化，平滑星级 =（有效星级总和 + 15）÷（有效评价数 + 3），参与加权前再除以 5。可信度 = 有效评价数 ÷（有效评价数 + 5）。</p></div>
    <form data-form="calculateCredit" class="stack">
      <div class="pair">${fields.map(([k,l,n])=>input(k,l,n,'type="number" min="0" step="any" required')).join('')}</div>
      <button class="primary">独立复算</button>
      <div id="calculation" role="status"></div>
    </form>
    <div>${row('系统履约率',percent(profile.honour_rate??t.honour_rate))}${row('系统信用分',profile.credit_score??t.score??computed.score??'待核验')}</div>
    ${steps.length?`<details><summary>逐笔评价贡献</summary>${steps.map(x=>row(x.order_id,(x.stars??'—')+' 星 · 权重 '+(x.weight??x.effective_weight??'待核验'))).join('')}</details>`:''}
    ${orderId?btn('orderDetail','返回订单 '+e(orderId),'secondary',orderId):''}
  </div>`)
}
export function calculateCredit(data){
  const n=Number(data.n),sum=Number(data.sum),completed=Number(data.completed),failed=Number(data.failed)
  if(!Number.isInteger(completed)||!Number.isInteger(failed)||sum>5*n||sum<n)throw Error('请核对整单数量和有效星级总和')
  const rate=(completed+1)/(completed+failed+2),star=(sum+15)/(n+3)/5,confidence=n/(n+5)
  const total=100*(0.45*star+0.35*rate+0.20*confidence)
  document.getElementById('calculation').innerHTML=row('履约率',percent(rate))+row('平滑星级贡献',(45*star).toFixed(3))+row('履约贡献',(35*rate).toFixed(3))+row('样本可信度贡献',(20*confidence).toFixed(3))+row('独立复算得分',total.toFixed(1))
}

export function review(){
  const hints=['','不满意','有待改进','还可以','很满意','超赞']
  const ratings=[1,2,3,4,5]
  sheet('评价同学',`<form data-form="review" class="stack">
    <div class="between"><b>这次互助怎么样？</b><output aria-live="polite" class="rating-hint"></output></div>
    <div class="rating" role="group" aria-label="选择星级">
      ${ratings.map(n=>`<button type="button" data-stars="${n}" aria-label="${n} 星">★</button>`).join('')}
      <select name="stars" aria-label="星级">${ratings.map(n=>`<option value="${n}">${n} 星</option>`).join('')}</select>
    </div>
    <div class="review-tags">${['守时靠谱','沟通顺畅','物品完好','顺路高效'].map(tag=>
      `<label><input type="checkbox" name="tags" value="${tag}"><span>${tag}</span></label>`).join('')}</div>
    <label><span class="between">评语 <output class="review-count">0/60</output></span>
      <input name="comment" maxlength="60" placeholder="写下这次互助的小细节（选填）"></label>
    <button class="primary">提交评价（仅一次）</button></form>`)
  const form=document.querySelector('dialog form[data-form=review]')
  const {stars,comment}=form.elements
  const set=n=>{
    stars.value=String(n)
    for(const b of form.querySelectorAll('[data-stars]')){
      b.classList.toggle('lit',+b.dataset.stars<=n)
      b.setAttribute('aria-pressed',String(+b.dataset.stars===n))
    }
    form.querySelector('.rating-hint').textContent=n+' 星 · '+hints[n]
  }
  for(const b of form.querySelectorAll('[data-stars]'))b.onclick=()=>set(+b.dataset.stars)
  stars.onchange=()=>set(+stars.value)
  comment.oninput=()=>{form.querySelector('.review-count').textContent=[...comment.value].length+'/60'}
  set(5)
}
