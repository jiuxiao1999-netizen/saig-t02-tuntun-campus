import {e} from '/shared/ui.js'

// Status identifiers and transition conditions come from the live escrow graph.
export function flowchart({nodes,edges,current,path}){
 const pos={
  FROZEN:[140,139],NEGOTIATING:[404,139],ACCEPTED:[668,139],MEETUP_CONFIRMED:[932,139],
  CANCELLED_REFUNDED:[140,294],TIMEOUT_REFUNDED:[404,294],IN_DELIVERY:[932,294],
  RELEASED:[932,609],DELIVERED:[932,449],DISPUTED:[668,449],
  ARBITRATED_REFUND:[140,609],ARBITRATED_RELEASE:[404,609],ARBITRATED_SPLIT:[668,609]
 }
 const line=(d)=>{
   const [x,y]=pos[d.from],[a,b]=pos[d.to]
   const horizontal=y===b, dx=Math.sign(a-x), color=d.active?'#2057ed':'#7490bb'
   const routes={
     'MEETUP_CONFIRMED-DELIVERED':'M1023 139H1051V449H1029',
     'MEETUP_CONFIRMED-DISPUTED':'M890 174V211H713V408',
     'IN_DELIVERY-DISPUTED':'M841 294H790V449H765',
     'NEGOTIATING-CANCELLED_REFUNDED':'M359 174V220H185V253'
   }
   const route=routes[d.from+'-'+d.to]||(horizontal?'M'+(x+dx*91)+' '+y+'H'+(a-dx*96):
     'M'+x+' '+(y+35)+'V'+(y+61)+'H'+a+'V'+(b-41))
   return '<path d="'+route+'" fill="none" stroke="'+color+'" stroke-width="2.5" marker-end="url(#tip)"/>'
 }
 const node=({id,label})=>{
   const [x,y]=pos[id],active=current===id
   const why=edges.find(l=>l.to===id)?.condition||'发单主人授权冻结'
   const bg=active?'#215af3':path.includes(id)?'#dceaff':id.includes('REFUND')?'#dcf7ef':'#fff'
   return '<g transform="translate('+x+' '+y+')" text-anchor="middle"><rect x="-91" y="-35" width="182" height="70" rx="16" stroke="#c1d6f5" fill="'+bg+'"/><text fill="'+(active?'white':'#142a58')+'" font-size="20" font-weight="700" y="-3">'+e(label)+'</text><text fill="'+(active?'#e2f5ff':'#475e84')+'" font-size="15" y="21">'+e(why)+'</text></g>'
 }
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1072 742" role="img" aria-label="担保状态流转图" style="font-family:PingFang SC,sans-serif">'+
 '<defs><marker id="tip" viewBox="0 0 10 10" markerWidth="6" markerHeight="6" refX="8" refY="5" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#7695bf"/></marker></defs>'+
 '<rect width="1072" height="742" rx="24" fill="#f3f8ff"/><text x="46" y="58" font-size="26" font-weight="700" fill="#173269">同学互助　/　虚拟积分担保</text><text x="1022" y="58" text-anchor="end" font-size="16" fill="#3e5881">节点下方为进入条件　·　争议期间锁定积分</text>'+
 [...edges].sort((a,b)=>Number(a.active)-Number(b.active)).map(line).join('')+nodes.map(node).join('')+
 '<text x="536" y="690" text-anchor="middle" font-size="17" fill="#173269">已接单后不可超时退款　·　争议仅管理员可裁决　·　退回、放款和仲裁结果均为终态</text>'+
 '<text x="536" y="718" text-anchor="middle" font-size="15" fill="#475e84">同一节点的所有入边共用下方条件。发单人可在接单前取消，候选耗尽由系统退回。</text></svg>'
}
