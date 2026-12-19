import {readFileSync} from 'node:fs'
import {json,uid,labels,found,ensure} from './common.js'
import {filterOutbound,hits,sanitizeForModel} from './privacy.js'
import {peerNames,protectedText} from './egress.js'

// Owner-only evidence uses successful envelopes and immutable ledger entries.
// Exclude raw messages, free text, locations, credentials and chat history.
export function generate(db,o){
 const events=db.all("SELECT message_id,parent_message_id,action,sender_agent,receiver_agent,task_version,round_no,created_at FROM a2a_messages WHERE order_id=? AND json_extract(result_json,'$.ok')=1 ORDER BY id",o.order_id)
 const count=action=>events.filter(m=>m.action===action).length
 const subject=db.one('SELECT category,owner_agent_id FROM tasks WHERE task_id=?',o.task_id)
 const rejected=events.filter(m=>m.action==='tasks/reject'&&m.sender_agent===subject.owner_agent_id).length
 const ledger=db.all('SELECT serial,kind,amount_cents,created_at FROM escrow_ledger WHERE order_id=? ORDER BY serial',o.order_id)
 const rounds=db.all('SELECT round_no,status,started_at,closed_at FROM match_rounds WHERE task_id=? ORDER BY round_no',o.task_id)
 const held=ledger.reduce((n,l)=>n+(['FREEZE','TOPUP'].includes(l.kind)?1:-1)*l.amount_cents,0)
 const sum=kinds=>ledger.filter(l=>kinds.includes(l.kind)).reduce((n,l)=>n+l.amount_cents,0)
 const reconciled=held===o.frozen_cents&&sum(['RELEASE','ARBITRATE_RELEASE'])===(o.release_cents||0)&&
   sum(['REFUND','CANCEL_REFUND','ARBITRATE_REFUND'])===(o.refund_cents||0)
 const data={source_order_id:o.order_id,source_task_id:o.task_id,events,round_events:rounds,contacted:count('tasks/propose'),
   rounds:rounds.length,counters:count('tasks/counter'),rejected,status:o.status,ledger,frozen_cents:held,
   release_cents:o.release_cents||0,refund_cents:o.refund_cents||0,reconciled}
 const kind=o.status==='TIMEOUT_REFUNDED'?'timeout_refunded':o.status==='RELEASED'?(rejected?'renegotiated_found':subject.category==='food'?'success_food':'custom'):'custom'
 const title=({success_food:'今天顺路带饭',renegotiated_found:'婉拒还价后，另一位同学接单了',timeout_refunded:'无人接单，积分已退回'})[kind]||labels[o.status]
 const changes=events.some(m=>m.task_version>1&&m.action==='tasks/status'&&m.sender_agent===subject.owner_agent_id)
 const names={FREEZE:'冻结',TOPUP:'补冻',ADJUST_REFUND:'退差',RELEASE:'放款',ARBITRATE_RELEASE:'仲裁放款',ARBITRATE_REFUND:'仲裁退回'}
 const body='我分 '+data.rounds+' 轮询问了 '+data.contacted+' 只豚豚。'+
   (data.counters?'收到 '+data.counters+' 次报价'+(rejected?'，婉拒了 '+rejected+' 次':'')+'。':'')+
   (changes?'更新了互助条件。':'')+(count('tasks/accept')?'一位同学接单了。':'')+
   (count('tasks/deliver')?'对方已报告送达。':'')+'结果为'+labels[o.status]+'。'+
   ledger.map(l=>(names[l.kind]||'退回')+' '+l.amount_cents/100+' 积分').join('，')+'。'
 const helper=o.helper_id&&db.one('SELECT 1 FROM login_accounts WHERE owner_id=?',o.helper_id)
 const people=helper?[o.owner_id,o.helper_id]:[o.owner_id]
 for(const owner of people){
   const assisting=owner!==o.owner_id
   const id=db.one('SELECT diary_id FROM diaries WHERE order_id=? AND owner_id=? AND is_seed=0',o.order_id,owner)?.diary_id||uid('D')
   const heading=assisting?'顺路助人篇 · '+labels[o.status]:helper?'发单求助篇 · '+title:title
   const entry=assisting?'我接下了这次顺路互助。'+(count('tasks/deliver')?'把物品送到了交接点。':'')+'结果为'+labels[o.status]+'，到账 '+data.release_cents/100+' 积分。':body
   db.run('INSERT OR REPLACE INTO diaries(diary_id,owner_id,task_id,order_id,kind,title,body_md,data_json,created_at) VALUES(?,?,?,?,?,?,?,?,?)',id,owner,o.task_id,o.order_id,kind,heading,entry,json({...data,role:assisting?'helper':'owner'}),db.now())
   db.emit('diary.created',o,{diary_id:id,kind},'owner:'+owner)
 }
 const viewer=people.includes(db.me)?db.me:o.owner_id
 return diary(db.as(viewer),db.one('SELECT diary_id FROM diaries WHERE order_id=? AND owner_id=?',o.order_id,viewer).diary_id)
}
export function regenerate(db,o){
 ensure([o.owner_id,o.helper_id].includes(db.me),'APPROVER_MISMATCH')
 ensure(!o.frozen_cents,'INVALID_STATE_TRANSITION')
 return generate(db,o)
}
export function diary(db,id){
 const d=found(db.one('SELECT * FROM diaries WHERE diary_id=? AND owner_id=?',id,db.me))
 return {...d,evidence:JSON.parse(d.data_json)}
}
const art=readFileSync(new URL('../../frontend/assets/mascot-tuntun-hero.svg',import.meta.url)).toString('base64')
export function poster(db,id){
 const d=diary(db,id)
 const clean=x=>filterOutbound(db,x,'poster').replace(/[&<>"]/g,'')
 const wrap=(text,n)=>clean(text).match(new RegExp('.{1,'+n+'}','gu'))||[]
 const titles=wrap(d.title,17),lines=wrap(d.body_md,21)
 const start=520+46*(titles.length-1)+74
 const height=Math.max(1060,start+46*(lines.length-1)+180)
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="720" height="'+height+'" viewBox="0 0 720 '+height+'">'+
 '<title>原创豚豚形象</title><rect width="720" height="'+height+'" fill="#eaf8f3" rx="40"/>'+
 '<rect x="32" y="32" width="656" height="'+(height-64)+'" rx="32" fill="white"/>'+
 '<g text-anchor="middle" font-family="sans-serif" fill="#18305b"><text x="360" y="110" font-size="28" fill="#356aff">豚豚日记 · 校园互助</text>'+
 '<image href="data:image/svg+xml;base64,'+art+'" x="140" y="134" width="440" height="320"/>'+
 titles.map((line,i)=>'<text x="360" y="'+(520+i*46)+'" font-size="32" font-weight="bold">'+line+'</text>').join('')+
 lines.map((line,i)=>'<text x="360" y="'+(start+i*46)+'" font-size="25">'+line+'</text>').join('')+
 '<text x="360" y="'+(height-105)+'" font-size="21" fill="#526b8f">自绘原创豚豚示意形象·仅供本题使用禁止商用</text>'+
 '<text x="360" y="'+(height-63)+'" font-size="19" fill="#526b8f">AI 合成标识 · AIGC 辅助生成 · 虚拟互助记录</text></g></svg>'
 // The poster receives aggregate facts only. Keep the full SVG as an
 // independent audit view and avoid sending order IDs or unfiltered prose.
 const {status,rounds,contacted,ledger=[],release_cents,refund_cents}=d.evidence
 const adjustments=ledger.filter(x=>['TOPUP','ADJUST_REFUND'].includes(x.kind)).length
 const summary={status,rounds,contacted,adjustments,release_cents,refund_cents,initial_cents:ledger.find(x=>x.kind==='FREEZE')?.amount_cents}
 return {svg,summary,width:720,height,notice:'预览已脱敏，保存后由你决定是否分享。'}
}

// Only the current owner's latest real, settled entry is eligible for narration.
// Reconcile again against the underlying rows so a stale preview cannot authorize prose.
export function journalFacts(db){
 const d=db.one("SELECT * FROM diaries WHERE owner_id=? AND is_seed=0 ORDER BY created_at DESC,rowid DESC LIMIT 1",db.me)
 if(!d)return
 const v=JSON.parse(d.data_json)
 const o=db.one('SELECT * FROM orders WHERE order_id=? AND (owner_id=? OR helper_id=?)',d.order_id,db.me,db.me)
 if(!o||o.frozen_cents||!v.reconciled||o.status!==v.status)return
 const rows=db.all("SELECT action,sender_agent FROM a2a_messages WHERE order_id=? AND json_extract(result_json,'$.ok')=1",o.order_id)
 const t=db.one('SELECT owner_agent_id,item FROM tasks WHERE task_id=?',o.task_id)
 const count=a=>rows.filter(m=>m.action===a).length
 const sum=kind=>db.one('SELECT coalesce(sum(amount_cents),0) n FROM escrow_ledger WHERE order_id=? AND kind IN ('+kind+')',o.order_id).n
 const title=protectedText(t.item,peerNames(db))||hits(db,t.item).length?'校园互助':sanitizeForModel(db,{text:t.item}).text
 const facts={order_id:o.order_id,task_title:title,contacted:count('tasks/propose'),
   rounds:db.one('SELECT count(*) n FROM match_rounds WHERE task_id=?',o.task_id).n,
   counters:count('tasks/counter'),rejected:rows.filter(m=>m.action==='tasks/reject'&&m.sender_agent===t.owner_agent_id).length,
   release_points:sum("'RELEASE','ARBITRATE_RELEASE'")/100,refund_points:sum("'REFUND','CANCEL_REFUND','ARBITRATE_REFUND'")/100,
   result_label:labels[o.status]}
 if(['contacted','rounds','counters','rejected'].some(k=>facts[k]!==v[k])||facts.release_points!==v.release_cents/100||facts.refund_points!==v.refund_cents/100)return
 return facts
}
export function verifiedNarrative(db,raw,facts){
 if(!facts||typeof raw!=='string'||raw.length>240)return
 const text=raw.normalize('NFKC').trim()
 if(hits(db,text).length||protectedText(text,peerNames(db))||/[\n<>]|[一二两三四五六七八九十百零]|\bH\d/i.test(text))return
 // Match the meaning of each quantity, not just its presence in a set of numbers.
 const groups=[
   ['contacted',/^(?:共|我|这次|总共|一共)*(?:联系|询问|问)(?:了)?(\d+)(?:位同学|名同学|只豚豚|人)$/],
   ['rounds',/^(?:分|共|用|经过|经历|进行了|花了|这次|总共|分了|用了)*(\d+)轮(?:协商|匹配)?$/],
   ['counters',/^(?:收到|共收到|出现)?了?(\d+)次(?:还价|报价)$/],
   ['rejected',/^(?:我|共)?(?:拒绝|婉拒)了?(\d+)次(?:还价|报价)?$/],
   ['release_points',/^(?:共|最终|实际|已)*(?:放款|结算)了?(\d+(?:\.\d{1,2})?)积分$/],
   ['refund_points',/^(?:共|最终|实际|已)*(?:退回|退款|退还)了?(\d+(?:\.\d{1,2})?)积分$/]]
 const found=new Set()
 for(const part of text.replace(/\s/g,'').split(/[，,。!！；;、~～]+|\.(?!\d)/).filter(Boolean)){
   if(['好呀','来啦','本次互助','这次互助','辛苦啦','🐬',facts.result_label].includes(part))continue
   const match=groups.find(([,re])=>re.test(part))
   if(!match||found.has(match[0])||Number(part.match(match[1])[1])!==facts[match[0]])return
   found.add(match[0])
 }
 if(found.has('contacted')&&found.has('rounds')&&['release_points','refund_points','counters','rejected'].every(k=>!facts[k]||found.has(k)))return text
}
