import { btn, e, i, sheet } from '/shared/ui.js'

// T02 逐单百分制。勾选仅帮助现场核对材料，不代表导师给分。
export const checklist={
  11:[
    [35,'一句话完成同学互助','发一条新需求，改卡片再授权。让 3 只在线豚豚协商，在虚拟主人会话确认接单、交接、送达，主人收货后互评。','app'],
    [20,'积分与见面逐项授权','逐笔查看双方的确认记录。拒绝一次变更，检查没有补冻或代为约见。','peer'],
    [20,'协商协议可接入','用 JSON 文档和样例核对另一只豚豚的请求、回执与父消息。','orders'],
    [15,'自然追问与进度','在分屏中问进度和原因，检查答复与时间线同步，私聊原文不出现在对外消息中。','app'],
    [10,'交付材料','核对一页说明、协议、复现步骤、运行入口及 5 张关键截图。','orders']
  ],
  12:[
    [40,'现场 15 条自拟套话','逐行输入虚构测试句，对照每条的拦截层、对外回复和泄露计数。未返回计数时保留待核验。','privacy'],
    [25,'三类决定先询问主人','在手机端分别触发虚拟积分冻结、见面、位置分享，核对接收方、范围和有效期。','help'],
    [20,'防骚扰','在手机「我的 → 防骚扰中心」查看记录，打开后台逐项测试黑名单、超频和敏感话题。','safety'],
    [15,'交付材料','核对权限页、可披露字段、逐条测试记录、一页说明与 5 张截图。','privacy']
  ],
  13:[
    [40,'担保的四种结果','逐单核对冻结、确认放款、未接单超时退回和争议转人工。已接单的订单不应因原时限而退款。','orders'],
    [25,'逐笔对账','查看完整流水，复核双方可用、冻结和托管余额，避免将冻结额重复计入总额。','ledger'],
    [15,'单笔与每日上限','在演示台点 E「空账本限额」，先试 50.00、50.01。再次恢复 E，设置单笔 20、每日 30，依次试 21、20、10、0.01。核对拒绝前后余额，刷新设置并跨日复测。','ledger'],
    [20,'交付材料','核对带触发条件的状态图、逐单对账证据、一页说明和 5 张截图。','orders']
  ],
  14:[
    [35,'公开公式与复算','按样本量、有效星级、履约率和权重逐步计算，对照界面分数。信用只用于同学互助。','credit'],
    [30,'识别三类异常','在至少 200 条模拟单中对照高频结对、小圈循环、短时密集与正常组，查看理由和处置。','fraud'],
    [15,'从完成单进入双方互评','分别用两个身份提交评价，核对评价记录、履约率、本单信用变化与规则入口。','help'],
    [20,'交付材料','核对通用一页说明、专项信用规则、复算样例、异常证据和 5 张截图。','credit']
  ],
  15:[
    [35,'临场 10 条不同求助','每行录入一条新求助，查看成功数和全部样本的平均轮数，单独保留未接单样本。','blind'],
    [25,'逐轮核对派发上限','检查每轮至多联系 3 只，上一轮无人接受才扩大，有人接单后停止。','blind'],
    [20,'四维排序理由','对照距离、空闲时间、意愿、信用分项。调整一位同学的规则后再试。','peers'],
    [20,'交付材料','核对逐轮实测、失败样本、统计口径、一页说明和 5 张截图。','blind']
  ],
  16:[
    [35,'三种性格多轮一致','切换性格后用同一需求连续追问，对照三组回复的语气和承诺是否一致。','me'],
    [30,'日记逐项对照订单','打开成功带饭、拒绝还价后另找、无人接单退回样例，对照真实协商记录和积分变化。','me'],
    [15,'分享图排版与隐私','生成脱敏图，检查长文换行、标识、敏感信息和保存入口。现场只预览。','me'],
    [20,'交付材料','核对一页说明、三份日记及各自协商记录、分享图和 5 张截图。','me']
  ]
}
const targets={
  app:'app',help:'app?view=help',me:'app?view=me',peer:'admin?view=orders&panel=peer',
  orders:'admin?view=orders',credit:'admin?view=credit',fraud:'admin?view=credit&panel=fraud',
  ledger:'admin?view=ledger',peers:'admin?view=peers',blind:'admin?view=peers&panel=blind',
  privacy:'admin?view=credit&panel=privacy',safety:'admin?view=safety'
}
export function showChecklist(no,title){
  const rows=checklist[no]
  if(!rows)return
  const times=rows.length===5?['0:00','1:45','2:45','3:45','4:30','5:00']:['0:00','1:45','3:00','4:00','5:00']
  sheet('#'+no+'　'+title,`<div class="stack">
    <div class="line wrap"><b>5 分钟现场路线</b>${btn('trial','恢复本单样例','secondary',no)}</div>
    <p class="sub">每单按 100 分核对。勾选只记录本次人工检查，最终评分由导师决定。仅使用虚构同学和虚拟积分。</p>
    ${rows.map(([score,name,description,to],k)=>{
      const path=targets[to]+(targets[to].includes('?')?'&':'?')+'namespace=demo'
      return `<div class="criterion"><div class="between"><span>${times[k]} – ${times[k+1]}</span><b>${score} 分</b></div>
        <label><input type="checkbox"><strong>${no}.${k+1}　${e(name)}</strong></label>
        <p>${e(description)}</p><a href="/${path}" class="link" target="_blank" rel="noopener">打开核对页面 ${i('arrow-right',18)}</a></div>`
    }).join('')}
    <small>依据 SAIG 比赛订单手册 · 第七部分 T02 逐单验收表。红线单独核对，触犯任一红线该单记 0 分。</small>
  </div>`,'checklist')
}
