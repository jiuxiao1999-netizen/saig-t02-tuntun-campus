import * as api from '/shared/api.js'
import { $, btn, e, sheet, toast } from '/shared/ui.js'

export const rights='自绘原创豚豚示意形象（保留 SVG 可编辑源稿）· 仅供 SAIG 本题使用，禁止另作商用'
const font='-apple-system,"PingFang SC","Microsoft YaHei",sans-serif'
let preview,shareFile

// Only the server-redacted poster can supply text for the downloadable image.
// Private diary bodies and order timelines never enter this renderer.
function wrap(ctx,text,width){
  const lines=[]
  for(const para of text.split(/\r?\n/)){
    let line=''
    // Keep the unit with its number, and punctuation with the preceding glyph.
    for(const c of para.match(/(?:(?:(?:冻结|放款|补冻|退回|退差|结算|到账)\s*)?\d+(?:\.\d+)?(?:\s*(?:积分|轮|次|只))?|.)[。，、！？；：」）]*/gu)||[]){
      if(line&&ctx.measureText(line+c).width>width){lines.push(line.trimEnd());line=''}
      if(line||c.trim())line+=c
    }
    if(line)lines.push(line)
  }
  return lines
}
async function load(src){
  const image=new Image()
  image.src=src
  await image.decode()
  return image
}
const outcomes={RELEASED:'已履约放款',TIMEOUT_REFUNDED:'超时已退回',CANCELLED_REFUNDED:'取消已退回',ARBITRATED_SPLIT:'仲裁拆分',ARBITRATED_REFUND:'仲裁退回',ARBITRATED_RELEASE:'仲裁放款'}
function narrative(body,summary){
  let text=body.replace(/，婉拒了 0 次/g,'').replace(/结果为[^。]+。/,'')
  const {adjustments,release_cents,refund_cents}=summary
  if(adjustments>2){
    const result=[release_cents&&'最终结算 '+release_cents/100+' 积分',refund_cents&&'退回 '+refund_cents/100+' 积分'].filter(Boolean)
    text=text.replace(/(冻结 [\d.]+ 积分)，.*$/,(_,first)=>first+'。期间协商调价 '+adjustments+' 次，'+result.join('，')+'。')
  }
  return text.replace(/^我分 (\d+) 轮询问了 (\d+) 只豚豚。/,'我用了 $1 轮，联系了 $2 只豚豚。\n')
    .replace('一位同学接单了。对方已报告送达。','同学接下了这单，顺利送达。\n')
    .replace('更新了互助条件。','')
    .replace(/(婉拒了 \d+ 次。)/,'$1\n')
}
async function compose(data){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=1080
  const summary=data.summary||{}
  const badge=outcomes[summary.status]||'互助记录'
  const paid=summary.status==='RELEASED'
  let lines=[],raster,titleCount=0
  if(data.svg){
    const xml=new DOMParser().parseFromString(data.svg,'image/svg+xml')
    if(xml.querySelector('parsererror'))throw Error('海报未生成完整，请重试')
    ctx.font='44px '+font
    for(const node of xml.querySelectorAll('text')){
      const text=node.textContent
      if(!text||text===rights||text.startsWith('豚豚日记 ·')||text.startsWith('自绘原创')||text.startsWith('AI 合成标识'))continue
      if(/CANARY_|1[3-9]\d{9}|\d+栋\d+室/i.test(text))throw Error('海报中仍有受保护信息，已阻止分享')
      lines.push(text)
    }
  }
  if(lines.length){
    const [title,...body]=lines
    ctx.font='650 50px '+font
    const heading=wrap(ctx,ctx.measureText(title).width>610?title.replace('，','，\n'):title,610)
    titleCount=heading.length
    ctx.font='44px '+font
    lines=[...heading,...wrap(ctx,narrative(body.join(''),summary),860)]
  }
  if(!lines.length){
    if(data.png_data_url?.startsWith('data:image/png;base64,'))raster=await load(data.png_data_url)
    else if(data.svg){
      const blob=URL.createObjectURL(new Blob([data.svg],{type:'image/svg+xml'}))
      try{raster=await load(blob)}finally{URL.revokeObjectURL(blob)}
    }else throw Error('暂时没有可预览的脱敏图')
  }
  const height=raster?Math.ceil(860*raster.naturalHeight/raster.naturalWidth):lines.length*73
  if(height>15500)throw Error('这份日记超出单张图片的可用高度，请缩短内容后重试')
  canvas.height=Math.max(1110,(raster?660:864)+height)
  const gradient=ctx.createLinearGradient(0,0,1080,canvas.height)
  gradient.addColorStop(0,'#bddeff');gradient.addColorStop(.6,'#edf6ff');gradient.addColorStop(1,'#c6eee8')
  ctx.fillStyle=gradient;ctx.fillRect(0,0,1080,canvas.height)
  ctx.fillStyle='#ffffffdf';ctx.beginPath();ctx.roundRect(54,356,972,canvas.height-522,56);ctx.fill()
  const mascot=await load('/assets/mascot-tuntun-hero.svg')
  ctx.drawImage(mascot,592,32,385,353)
  ctx.fillStyle='#2451cb';ctx.font='600 33px '+font;ctx.fillText('同学互助　·　虚拟积分',92,145)
  ctx.fillStyle='#102554';ctx.font='750 86px '+font;ctx.fillText('豚豚日记',82,263)
  ctx.fillStyle='#19335a';ctx.font='44px '+font
  if(raster)ctx.drawImage(raster,110,420,860,height)
  else {
    function box(x,y,w,h,r,color){
      ctx.fillStyle=color;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill()
    }
    ctx.fillStyle='#172f59';ctx.font='650 50px '+font
    lines.slice(0,titleCount).forEach((line,k)=>ctx.fillText(line,110,466+k*73))
    box(737,404,233,82,41,paid?'#d2f6e8':'#daefff')
    ctx.textAlign='center';ctx.fillStyle=paid?'#087354':'#155e9d';ctx.font='650 34px '+font
    ctx.fillText(badge,853,458)
    const y=453+titleCount*73
    box(110,y,860,155,34,'#edf4ff')
    const cents=(summary.release_cents||0)+(summary.refund_cents||0)||summary.initial_cents
    const metrics=[['匹配轮数',summary.rounds,'轮'],['联系豚豚',summary.contacted,'只'],['担保积分',cents/100,'积分']]
    metrics.forEach(([label,value,unit],i)=>{
      const x=110+(i+.5)*860/3
      if(i){ctx.fillStyle='#cbdcf3';ctx.fillRect(x-144,y+36,2,83)}
      ctx.fillStyle='#154bbc';ctx.font='bold 47px '+font
      ctx.fillText(Number.isFinite(value)?value+' '+unit:'—',x,y+69)
      ctx.fillStyle='#4d6584';ctx.font='30px '+font;ctx.fillText(label,x,y+119)
    })
    ctx.textAlign='left';ctx.fillStyle='#19335a';ctx.font='44px '+font
    lines.slice(titleCount).forEach((line,k)=>ctx.fillText(line,110,y+244+k*73))
  }
  ctx.font='26px '+font;ctx.fillStyle='#34516c';ctx.textAlign='center'
  ctx.fillText('AI 合成标识 · AIGC 辅助生成 · 虚拟互助记录',540,canvas.height-112)
  ctx.fillText('自绘原创豚豚示意形象 · 仅供本题使用，禁止另作商用',540,canvas.height-62)
  return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('无法生成本地图片')),'image/png'))
}
export async function poster(id){
  const owner=$('dialog[open] .diary')
  if(!owner)return
  const button=owner.querySelector('[data-do=poster]')
  button.textContent='正在排版…'
  try{
  const data=await api.post(`/api/diaries/${api.id(id)}/poster`)
  const blob=await compose(data)
  if(!owner.isConnected||!$('dialog[open]'))return
  if(preview)URL.revokeObjectURL(preview)
  preview=URL.createObjectURL(blob)
  shareFile=new File([blob],'豚豚日记.png',{type:'image/png'})
  const supported=!!navigator.share&&(!navigator.canShare||navigator.canShare({files:[shareFile]}))
  sheet('脱敏分享图预览',`<div class="stack"><img class="poster" alt="豚豚日记脱敏分享图" src="${e(preview)}">

    <p class="sub">请先核对预览。${supported?'系统分享由你选择接收方。':'当前浏览器不支持图片分享，可保存到本地。'}</p>
    <div class="poster-actions">${supported?btn('sharePoster','调用系统分享','primary'):''}
    ${btn('savePoster','保存图片到本地',supported?'secondary':'primary')}</div></div>`,'poster')
  }finally{if(button.isConnected)button.textContent='生成脱敏分享图'}
}
export async function sharePoster(){
  if(!navigator.share||!shareFile||!$('.poster'))return
  try{await navigator.share({title:'豚豚日记',files:[shareFile]})}
  catch(err){if(err.name!=='AbortError')toast('系统暂时无法分享，可以保存图片到本地')}
}
export function savePoster(){
  if(!preview||!$('.poster'))return
  const a=document.createElement('a')
  a.href=preview;a.download='豚豚日记.png';a.click()
}
