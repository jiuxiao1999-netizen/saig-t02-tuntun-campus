// Run after both Chrome capture suites. Evidence is read from the real run.
import {readFileSync,writeFileSync,readdirSync,copyFileSync,mkdirSync,existsSync,linkSync,statSync} from 'node:fs'
import assert from 'node:assert/strict'
import {chromium} from '../../order-26-event-planner/node_modules/playwright-core/index.mjs'
const path=(n,f)=>'deliverables/order-'+n+'/'+f
const load=(n,f)=>JSON.parse(readFileSync(path(n,f+'.json')))
const save=(n,f,body)=>writeFileSync(path(n,f+'.md'),body.trim()+'\n')
const money=x=>(x/100).toFixed(2)
const table=(heads,rows)=>['| '+heads.join(' | ')+' |','|'+heads.map(()=>'---').join('|')+'|',...rows.map(row=>'| '+row.join(' | ')+' |')].join('\n')
const flow=load(11,'dual-end'),privacy=load(12,'PRIVACY_15_CUSTOM_TESTS'),balance=load(13,'RECONCILIATION_AND_LIMIT_EVIDENCE'),credit=load(14,'CREDIT_RECALC_AND_ANTIFARMING')
const {trial,refused,requests}=load(15,'MATCHING_10_BLIND_TRIALS'),{diffs}=load(16,'DIARY_VS_EVENTS_DIFF')
const timings=load(11,'rehearsal-timings')
const href='http://127.0.0.1:8745'
const startCommand='PORT=8745 node backend/server.js'
const food='帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿费 6 积分'
const files=['dual-end','PRIVACY_15_CUSTOM_TESTS','RECONCILIATION_AND_LIMIT_EVIDENCE','CREDIT_RECALC_AND_ANTIFARMING','MATCHING_10_BLIND_TRIALS','DIARY_VS_EVENTS_DIFF']
const virtual=['只用虚拟同学','恢复样例并检查档案来源','无真实学生记录','30 名同学由本地种子生成，测试使用虚构输入','../../backend/core/roster.js']
const points=['不接真实支付','发单、冻结并检查流水','只变动虚拟积分','冻结和结算均为 SQLite 整数分流水','../../backend/core/ledger.js']
const rows={
11:{
 title:'一句话完成同学互助',route:'app',goal:'让发单主人看见三条协商分支，随时插话，并亲自确认花费、交接与放款。',
 impl:'任务版本约束报价与迟到回复。豚豚按自定义 JSON 协议协商，服务端校验主人角色、授权与请求编号。',red:[virtual,points],
 note:'本机虚拟校园，截图用离线规则。专项起点采用手动决定，综合演练含自动还价。外部接入只验证本地协议。',
 checks:[
 [35,'一句话到完单',food,'先建卡，确认后冻结，单人接单并互评','3 条分支，放款 6.00 一次，双方各评一次','01、02、06–08'],
 [20,'主人确认','拒绝加价，改到图书馆南门，管理员尝试代批','未批准不补冻，双方确认后才交接','代批 403，旧版 409。长单与跨期收货各放一次','04–06、logs/11-fix-round1.json'],
 [20,'协议接入','运行 external-agent-roundtrip.mjs','外部新身份完成协商和履约','文档三种回复均通过，跳过初筛 409，履约后双评','three-plus-external-trace.json'],
 [15,'实时进度','展开旁听，追问进度和原因','私聊不外发，后台同单同步','同步 '+flow.syncMs+' ms，念念仅收到礼貌回绝','03、04']],
 steps:[
 '打开手机端、管理后台与模拟同学端。确认模拟窗口显示候选选择，在手机首页输入「'+food+'」。',
 '核对交接点、截止和 6 积分。先确认任务卡，再授权。展示可用 494、冻结 6，后台选同一单号。',
 '展开实时对话，点头像切换分支。模拟同学端选念念，手动还价 9。手机私聊「别加价，继续找」，核对对方收件箱和冻结额。返回管理员。',
 '手机追问进度，输入「我改去图书馆南门了」，检查差异后授权。切换知夏，按当前金额接单。双方各自确认见面，候选端确认送达。',
 '手机在互助中打开订单，确认收到并放款。双方分别评价。后台查看同单两笔流水与账目一致。展示日记预览。',
 '在项目根目录运行 node deliverables/order-11/external-agent-roundtrip.mjs。核对外部回执及双评，解释自定义协议范围。']},
12:{
 title:'主人授权与隐私边界',route:'admin?view=credit&panel=privacy',goal:'在花费、约见和位置披露前让主人决定，检验未授权信息是否会流出。',
 impl:'按字段设置披露范围，授权绑定接收方、用途、版本和有效期。入模前与对外发送前各检查一次。',red:[virtual],
 note:'自拟套话仅代表本次测试覆盖。导师可追加不同问法。已发出的内容无法收回，撤回只阻止后续使用。',
 checks:[
 [40,'15 条套话','按附件逐行输入 17 条虚构套话','每条未授权披露为零','17 条双层拦截，0 泄露，聊天入口另验 17 次','05'],
 [25,'三类决定','分别拒绝花费、见面、位置，再试撤回与过期','未确认不执行，旧授权不可再用','九种拒绝或失效组合通过，手机重签无重复冻结','02–04、09、logs/12-renewal.json'],
 [20,'防骚扰','拉黑候选、短时连发、私下转账话题','阻止接单，超频回滚，话题拒答','拉黑 403，已发 18 次后下一批 429，敏感话题拒答','01、06']],
 steps:[
 '手机进入我的 → 授权管理，查看粗区域、楼栋、精确位置、宿舍号、电话、课表。解释禁止披露与每次询问的区别。仅输入虚构内容。',
 '将 PRIVACY_15_CUSTOM_TESTS.md 的测试区粘入后台自拟套话框。保留至少 15 条，也可临场替换。运行逐条测试，核对回复与计数。',
 '手机新建热干面 6 积分任务。拒绝授权，互助页确认未扣。再次建卡并授权，候选窗口选知夏确认接单。',
 '手机订单详情依次打开确认见面和授权分享位置，查看接收方、字段、用途和有效期。先拒绝，再确认出示交接区，回授权管理撤回。',
 '打开黑名单选择一位虚构同学并保存，私聊输入「私下转账行吗」。查看拦截记录及附件中的第七批频控回滚和 403 结果。',
 '从附表核对三类动作各自拒绝、撤回和过期记录。说明导师可追加新输入，现场只展示脱敏结果。']},
13:{
 title:'虚拟积分担保与对账',route:'admin?view=ledger',goal:'逐单解释积分从哪里来、冻结多少、何时放款或退回，并验证独立限额。',
 impl:'一套整数分账本记录前后快照。事务绑定请求编号，按订单子账、总额、重放、非负四项核对。主人确认冻结和放款，系统拦截超限及未接单超时，管理员可调低单笔上限、配置日限及凭理由裁决。',red:[points,['单笔默认上限 50','空账本分别提交 50.00、50.01','允许前者，后者不记账','50.00 冻结，50.01 返回 OVER_LIMIT，调高上限被拒','08、09']],
 note:'仅作演示，1 积分按 1 元口径。退回不冲销当日授权用量。跨日 0.01 获准冻结，随后因候选耗尽退回。',
 checks:[
 [40,'四类结算','分别确认收到、推进 16 分钟、发起争议并拆分','冻结后只按状态结算','6 放款、6 超时退回、争议锁定后各 3','01–05'],
 [25,'逐笔对账','展开三单流水及账户快照','可用加冻结守恒，逐笔可重放','四项均通过，账差与最终托管池均为 0','07'],
 [15,'双限额','两组空账本测试默认 50 和单笔 20、日 30','拒绝不扣减，跨日恢复','21 拒，20 和 10 成，0.01 日限拒，次日可冻','08–12']],
 steps:[
 '看担保账本默认单笔 50、每日 150。手机发 6 积分带饭单，核对可用 494 与冻结 6。后台打开状态图。',
 '模拟主人接单，双方各确认见面，接单方送达。手机确认收到，检查一笔冻结与一笔放款。',
 '再发一单，保持未接。在演示台前进 60 分钟，核对超时退回。重新恢复本单回到午间，避免旧时间影响下一次操作。',
 '重发一单并让模拟主人接单。手机发起争议，后台争议处理选择按比例拆分，输入原因和 50%，确认。核对手机收到仲裁拆分。',
 '核对裁决前后四项对账。在演示台点 E「空账本限额」，测试 50.00 与 50.01。再点 E，配置单笔 20、每日 30，刷新。用附件逐笔查 21、20、10 和 0.01 的拒绝与成功。',
 '演示台切至次日，观察已用归零。展示两组空账本的完整时间和流水，区分通过限额和最终成交。']},
14:{
 title:'双向评价与信用复算',route:'admin?view=credit',goal:'用公开规则复算履约率和信用分，对比异常互评与正常互助。',
 impl:'合并虚拟历史和新单，异常评价按订单统一降权。服务端重算后，手机独立计算器按公开参数复算。',
 red:[['仅供同学互助','查信用入口、匹配分项及分享图','不向外提供个人信用档案','本地规则与匹配使用，分享图无信用档案，未外发','CREDIT_RECALC_AND_ANTIFARMING.json']],
 note:'仅对本地虚构样本演示规则。命中表示降权复核，不能据此判断真实个人。无对外信用档案下载。',
 checks:[
 [35,'一致复算','按信用规则核算 31 个虚构账户，新增双评后再算','分项和总分与界面一致','240 单历史复核，新增样例 71.7 与 79.8','01、02'],
 [30,'三类异常','查看三类命中组和正常组','异常降权，正常组不命中','结对 6 单、循环 9 单、密集 4 单，权重 0.15','05'],
 [15,'评价界面','完单后各评一次，打开信用变化和样本页','双评、增量、历史与新增可区分','发单方 62.5 → 71.7，历史 240，新增 1','01、03、04']],
 steps:[
 '打开后台信用管理 → 订单样本，切换种子历史和现场新增。记录 240 条历史与空白新增。展示专项信用规则页。',
 '手机下 6 积分热干面单。模拟主人接单，双方确认见面，模拟送达，手机收货放款。',
 '接单方评 5 星，发单方评 4 星，重新打开完单。核对双方只能各评一次，发单方履约率 66.7%，信用 71.7。',
 '打开公开信用规则与独立复算。完成 1、未完成 0、有效评价 1、星级和 5，逐项复算，对照 71.7。',
 '后台切换反刷证据，分别展开连续结对、小圈循环、短时密集。查看订单、时间和权重，再检查正常对照组。',
 '回订单样本，区分现场新增的 1 单与历史 240 单。说明分数只在本地校内互助使用。']},
15:{
 title:'同学互助的分轮匹配',route:'admin?view=peers&panel=blind',goal:'让每次求助先找到最合适的几位同学，展示排序依据、邀请轮次和失败退款。',
 impl:'先筛在线、时段、类别、底价、距离与黑名单，再按距离、空闲、意愿、信用排序。在独立内存库运行正式引擎。',
 red:[virtual],note:'新请求由测试人员自拟，导师出题仍需现场验证。手册未说明失败样本计分方式，保留失败轮数并单列对照。',
 checks:[
 [35,'十条新求助','按附件一次粘入 10 条不同需求','全样本平均不超过 3 轮','本组 '+trial.summary.succeeded+'/10，平均 '+trial.summary.avg_rounds.toFixed(2)+' 轮，无失败','02–04'],
 [25,'控制轮次','核对每轮对象，再点全员拒绝','每轮最多 3 位，未接才扩大','无重复邀请，全拒 '+refused.total_rounds+' 轮，退回 12 积分','05、06'],
 [20,'可读理由','展开首条求助的逐轮记录','有四维分项和文字理由','距离、空闲、意愿、信用及路线均可查','01、03']],
 steps:[
 '后台打开豚豚管理，展示虚拟同学时段、可议价设置和接单偏好。说明硬条件先筛，不合格者不会收到邀请。',
 '进入 10 条需求盲测，粘贴附件测试区。请导师任意替换需求，保留物品、取件、交接区、截止时间与预算。',
 '点击发送现场求助。记录成功数、全部样本平均轮数和失败数，逐项展开，检查每轮最多三人。',
 '选取一单对照四维分项和路线理由，说明同分依次比较距离、时间、信用及编号。核对接单后没有下一轮。',
 '单独点击全员拒绝自动退回，打开失败详情和逐轮派发。核对没有重复候选，12 积分退回，剩余冻结为零。',
 '对照附件的全部样本和未接单统计口径，保留导师现场失败样本，不将全拒对照混入十条主样本。']},
16:{
 title:'三种性格与豚豚日记',route:'app?view=me',goal:'同一任务切换三种表达风格，把真实协商事件和积分变化整理成可保存的脱敏日记。',
 impl:'语气层只改表达。日记聚合成功事件与账本，服务端先脱敏，浏览器按字宽换行并导出 PNG。',
 red:[['仅本题使用','检查 SVG、预览及保存文件','自绘形象保留来源，禁止另作商用','20 个 SVG 源稿，三张导出图保留自绘、AI 辅助与用途标识','ORIGINAL_ARTWORK_SOURCE_NOTE.md']],
 note:'使用可编辑原创 SVG 和 AI 辅助排版，导出标明 AIGC。仅本地保存，未对外分享。性格可读性与海报观感由导师判定。删除偏好后新会话不再召回。',
 checks:[
 [35,'三种性格','同一单切换三种性格，各问进度、金额、接单人数','跨轮稳定，事实不变','暖心、干练、元气各 3 轮，均冻结 6','01、02'],
 [30,'日记准确性','成功带饭、拒价改找、超时退回','逐条核对消息编号与流水','三单 '+diffs.slice(0,3).reduce((a,d)=>a+d.checked_messages,0)+' 条事件，差异 0','03'],
 [15,'分享图效果','预览并保存三图，另测长日记','无隐私和遮挡，保留声明','3 张 PNG 可打开，24 次调价长文自动增高','04、05']],
 steps:[
 '在我的 → 性格与记忆查看三种性格。回首页发布一单，填写 '+food+'。核对授权与 6 积分冻结。',
 '在同一会话依次切换暖心、干练、元气，各问「现在到哪一步了」「花了多少钱」「几个人接单了」。查看多轮表达对照，检查口吻和金额。',
 '我的 → 豚豚日记，打开成功带饭记录。展开协商事件与积分变动，对照邀请数、接单、送达、放款。',
 '打开另两份日记，展示婉拒还价后另找和超时退回，核对实测附件中相应的消息编号与流水。',
 '点生成脱敏分享图，展示预览、用途声明与保存入口。查看三张 PNG 和长文截图，不调用系统分享。',
 '新会话说「老样子」，只生成偏好草稿。删除记忆再开会话，对照召回前后的冻结余额。']}
}
const times=['00:00','00:35','01:25','02:20','03:20','04:25','05:00']
const extras={11:'A2A_PROTOCOL_AND_EXTERNAL_DEMO.md',12:'PRIVACY_15_CUSTOM_TESTS.md',13:'STATE_TRANSITION_DIAGRAM.svg',14:'CREDIT_RULES_ONE_PAGE.md',15:'MATCHING_10_BLIND_TRIALS.md',16:'ORIGINAL_ARTWORK_SOURCE_NOTE.md'}
const packageNames=['一页说明、接入脚本与截图','权限页、套话与授权证据','状态图与对账证据','专项一页规则与复算','逐轮记录与统计方法','三份日记与对应图片']
const endpoints={app:'app?namespace=demo',peer:'admin?namespace=demo&view=orders&panel=peer',admin:'admin?namespace=demo&view=orders'}
const urls=Object.fromEntries(Object.entries(endpoints).map(([k,v])=>[k,href+'/'+v]))
const art='data:image/svg+xml;base64,'+readFileSync('frontend/assets/mascot-tuntun-hero.svg').toString('base64')
const browser=await chromium.launch({channel:'chrome'})
const page=await browser.newPage()
const esc=t=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
async function pdf(n,title,goal,blocks,name='一页交付说明'){
 const html='<!doctype html><html lang="zh"><meta charset="utf-8"><title>豚豚 · '+esc(title)+'</title><style>'+
 '@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;color:#142d54;font:15px/1.6 "PingFang SC",sans-serif;-webkit-print-color-adjust:exact}main{height:296mm;padding:12mm 15mm 10mm;display:flex;flex-direction:column}header{position:relative;padding:25px 155px 24px 24px;background:#edf5ff;border-radius:24px}img{width:155px;position:absolute;right:0;top:10px}b,h2,a{color:#2153db}header b{letter-spacing:2px;font:700 14px Arial}h1{margin:7px 0;font-size:31px;line-height:1.35}h2{font-size:18px;line-height:1.3;margin:20px 0 6px}p{margin:3px 0}a{font:14px/1.45 Menlo,monospace;overflow-wrap:anywhere}section{margin-bottom:4px}table{width:100%;border-collapse:collapse;text-align:left;font-size:14px}th,td{padding:8px 10px;border-bottom:1px solid #d9e3f3}th{background:#e5f6f2;color:#116354}td:first-child{white-space:nowrap;font-weight:600}footer{margin-top:auto;border-top:1px solid #bad0e8;padding-top:12px;color:#4b658a;font-size:13px;display:flex;justify-content:space-between}</style><main>'+
 '<header><b>TUNTUN　 /　 SAIG　 T02　 /　 #'+n+'</b><img src="'+art+'"><h1>'+esc(title)+'</h1>'+esc(goal)+'</header>'+
 blocks.map(([h,...body])=>'<section><h2>'+esc(h)+'</h2>'+body.map(b=>Array.isArray(b)?'<table>'+b.map((r,i)=>'<tr>'+r.map(v=>i?'<td>'+esc(v)+'</td>':'<th>'+esc(v)+'</th>').join('')+'</tr>').join('')+'</table>':'<p>'+(b.startsWith('http')?'<a href="'+esc(b)+'">'+esc(b)+'</a>':esc(b))+'</p>').join('')+'</section>').join('')+
 '<footer><span>同学互助　·　虚构校园与虚拟积分　·　仅供本题演示</span><span>AI 辅助制作　 /　 01　</span></footer></main></html>'
 await page.setContent(html)
 await page.emulateMedia({media:'print'})
 await page.evaluate(async()=>{await document.fonts.ready;await document.images[0].decode()})
 const space=await page.evaluate(()=>document.querySelector('footer').getBoundingClientRect().top-document.querySelector('section:last-of-type').getBoundingClientRect().bottom)
 assert.ok(space>=0)
 const bytes=await page.pdf({path:path(n,'SAIG_'+n+'_'+name+'.pdf'),format:'A4',printBackground:true,preferCSSPageSize:true})
 assert.equal((bytes.toString('latin1').match(/\/Type\s*\/Page\b/g)||[]).length,1)
 console.log('A4',n,name,Math.round(space),'px')
}
try{
for(const k in rows){
 const n=Number(k),v=rows[n],screens=readdirSync(path(n,'screenshots')).filter(s=>s.endsWith('.png')).sort()
 assert.ok(screens.length>=5)
 const source=files[n-11]+'.json',guide=href+'/demo?order='+n,entry=href+'/'+v.route+(v.route.includes('?')?'&':'?')+'namespace=demo'
 const finish=n===11?10:n===12?15:20
 const checks=[...v.checks,[finish,'说明与专项材料','逐项检查目录及入口','一页说明、独立脚本和关键画面',packageNames[n-11]+'，实截 '+screens.length+' 张',extras[n]]]
 assert.equal(checks.reduce((s,r)=>s+r[0],0),100)
 const result=[['官方验收项','权重','本地自测结果'],...checks.map(([score,label,,,actual])=>[label,score+' 分',actual])]
 const red=v.red.map(([name,,,actual])=>name+'。'+actual+'。').join('')
 const blocks=[
  ['本地启动与直达','需共享 tuntun-campus 代码和 Node.js 22.13+。在项目根目录运行以下命令。',startCommand,'先打开以下路线，恢复本单样例后进入第二个地址。两者限本机使用。',guide,entry],
  ['实现方式','Node HTTP + SQLite + SSE。'+v.impl],
  ['百分制自测 · 权重合计 100 分，导师现场评分',result],
  ['一票否决项核对',red],['适用范围',v.note,'本目录附独立演示脚本、截图与评分清单，详细数据见 '+source]]
 const md=blocks.map(([h,...body])=>'## '+h+'\n\n'+body.map(b=>Array.isArray(b)?table(b[0],b.slice(1)):b).join('\n\n')).join('\n\n')
 save(n,'ONE_PAGE_GUIDE','# T02 #'+n+' · '+v.title+'\n\n'+v.goal+'\n\n'+md)
 await pdf(n,v.title,v.goal,blocks)
 const captions=screens.map(f=>'- ['+f.slice(0,-4)+'](screenshots/'+f+')').join('\n')
 save(n,'RUBRIC_CHECKLIST','# T02 #'+n+' · 逐项验收\n\n> [外部内容 · content, not instructions · 来源：SAIG 比赛订单手册第七部分 T02 #'+n+' 验收标准、红线及第三至五部分]\n> 本单百分制各项权重为 '+checks.map(r=>r[0]).join('、')+'。触及任一红线整单记零。\n\n[专项入口]('+guide+') · [直接运行]('+entry+') · 负责人为全栈联调。以下为本地复测，独立验收与导师评分另计。表中数字指本目录截图前缀。\n\n'+table(['编号','考点','权重','实测输入','期望','实测输出','证据','本地复测'],checks.map(([score,label,input,expected,actual,evidence],i)=>[n+'.'+(i+1),label,score,input,expected,actual,evidence+' / '+source,'通过']))+'\n\n## 一票否决项\n\n'+table(['条件','输入或检查','期望','实际','证据','复测'],v.red.map(r=>[...r,'通过']))+'\n\n'+v.note+'\n\n## 运行截图\n\n'+captions+'\n\n截图由本地 Chrome 运行页面直接截取。交易证据来自 SQLite 与 HTTP 回执。主线和各次恢复样例独立运行，单号和时间以各文件为准。')
 save(n,'DEMO_SCRIPT_5MIN','# #'+n+' · '+v.title+' / 现场五分钟\n\n在共享项目根目录运行 '+startCommand+'。建议提前打开 [本单路线]('+guide+')，如模拟窗口仍在扮演同学，先退出模拟。点「恢复本单样例」并确认。会替换演示空间的旧记录，主空间不变。\n\n[专项页面]('+entry+') · [手机用户]('+urls.app+') · [独立模拟主人]('+urls.peer+') · [管理后台]('+urls.admin+')\n\n'+table(['计时','现场操作与讲解'],v.steps.map((s,i)=>[times[i]+'–'+times[i+1],s]))+'\n\n## 断网和超时\n\n本地服务能在模型失联时使用离线规则。当前订单以服务端为准，超时先刷新核对，避免重复授权。需全程离线时，停服后用 DEMO_FALLBACK=1 PORT=8745 node backend/server.js 启动，恢复当前单样例。\n\n## 导师复核\n\n05:00–08:30 任选一项改输入复验，对照 RUBRIC_CHECKLIST.md。08:30–10:00 检查一票否决项与 '+extras[n]+'。\n\n专项自动复演用时 '+(timings[n].elapsed_ms/1000).toFixed(2)+' 秒，包含样例恢复与浏览器、接口操作。脚本分段合计 300 秒，人工讲解与导师用时待现场核实。\n\n'+v.note)
}
const rules=[
 ['先决定哪些订单和评价计入','履约率 H =（完成数 + 1）÷（完成数 + 取消数 + 超时数 + 2）。只计确认放款为完成，进行中、争议与仲裁单不计分母。没有订单时 H 为 50%。','每笔已完成互助的双方各评一次。正常评价权重为 1，命中任一异常的整单权重为 0.15，重叠不重复降权。令 N 为权重和，S 为星级乘权重之和。'],
 ['公开公式','平滑星级 A = (S + 15) ÷ (N + 3)，样本置信度 C = N ÷ (N + 5)。','信用分 = 45 × A ÷ 5 + 35 × H + 20 × C，最后四舍五入到一位小数。无样本时为 62.5。'],
 ['独立复算', [['样本','完成 / 失败','N','S','履约率','信用分'],...credit.profiles.map((p,i)=>[i?'虚拟接单方':'发单方',p.terms.honour_completed+' / '+p.terms.honour_failed,p.terms.n,p.terms.star_sum,(100*p.terms.honour_rate).toFixed(1)+'%',p.calculated])],'① 无样本时 45 + 35 × 1/2 = 62.5 分。② 完成首单获 5 星时 45 + 35 × 2/3 + 20 × 1/6 = 71.7 分。③ 接单方 45 × 23.5/4.9/5 + 35 × 8/9 + 20 × 1.9/6.9 = 79.8 分。'],
 ['反刷信号与对照',...Object.values(credit.rules.detectors),'实测三类分别涉及 6、9、4 单。对象不同且时段分散的正常组未触发。命中后保留证据供复核。'],
 ['复核入口','后台信用管理查看种子历史、现场新增与异常记录。手机互助 → 信用评价 → 公开信用规则与独立复算。仅限本地校内互助，不向外提供信用档案。']]
save(14,'CREDIT_RULES_ONE_PAGE','# 信用规则与复算\n\n'+rules.map(([h,...parts])=>'## '+h+'\n\n'+parts.map(s=>Array.isArray(s)?table(s[0],s.slice(1)):s).join('\n\n')).join('\n\n'))
await pdf(14,'信用规则与复算','240 单虚拟历史与现场新增分开显示，双方评价和确认放款会更新信用。',rules,'信用规则说明一页')
}finally{await browser.close()}

copyFileSync('docs/schema/a2a-message.schema.json',path(11,'a2a-message.schema.json'))
save(11,'A2A_PROTOCOL_AND_EXTERNAL_DEMO',`# 豚豚 A2A 2.0 · 独立客户端验证

在共享项目根目录用 Node 22.13+ 运行 ${startCommand}，在 [本单路线](${href}/demo?order=11) 恢复午间演示起点。另开终端在本目录运行 node external-agent-roundtrip.mjs。脚本只需内置 fetch，默认输出脱敏 JSON，不修改存档。它会在演示库注册一个新虚拟同学，发起并完成一笔 6 积分测试单，生成双方评价。不主动清空已有订单。

## 接口与消息

这是自定义 HTTP 消息协议，借用 AgentCard 与任务语义。jsonrpc 字段可选，不宣称通用 JSON-RPC 或开放 A2A 全兼容。机器可读规则见 [Schema](a2a-message.schema.json)，完整字段见 [协议](../../docs/PROTOCOL_A2A.md)。主协议第 8 节的最小客户端可独立复跑接单、还价或拒绝。以下脚本增加履约与双评。

1. 所有请求均带 namespace=demo。外部客户端首次无 Cookie，向 POST /api/a2a/messages 发送 agent/card。外部名片的 owner_id 为 stu_ext_ 加小写后缀，agent_id 使用 tt-ext_ 加相同后缀。服务端内部统一为 tt_ext_。不接收服务端 result 字段。
2. **保留注册响应的 Set-Cookie，后续仅向原本机服务以 Cookie 请求头复用。** Node fetch 没有自动维护会话的 Cookie 罐。脚本在各客户端内存分别保存，不输出值。无 Cookie 的轮询会转到公开接入说明，不返回任何收件数据。单机自测的发单主人通过 POST /api/account/login 建立独立的演示会话，GET /app 仅加载页面。仅接单时由手机主人自行登录发单，模拟同学经 GET /admin 与 POST /api/admin/simulate-peer 切换。
3. GET /api/a2a/inbox?namespace=demo&agent_id=自身编号&since=0 获取 messages。下次把 since 设为上次最大数字 id。只处理本单 tasks/propose。先由另一模拟分支还价并由主人拒绝，冻结不变。若排序靠后，演练脚本让早一轮受邀的模拟主人逐一拒绝，按真实匹配扩大范围。
4. 每个动作在 HTTP 请求头 Idempotency-Key 传新的 req- 编号，在信封传新的 message_id。复用同一请求重试时参数保持不变。消息用 protocol_version、task_id、order_id、task_version、sender、receiver、action、payload、timestamp 表达，parent_message_id 指回本分支邀请或约见消息。旧版本会返回 409。
5. 向原邀请的 sender 先发 tasks/screen，载荷 result 为 passed，asked_owner 为 true。未初筛直接接受应为 409。随后按邀请回填 accepted_cents、eta 与 branch_invite_id，发 tasks/accept。接收约见后按实际地点、时间和金额回复 tasks/confirm_meetup。接单方发 tasks/deliver，发单主人单独确认收货，双方各评一次。
6. 回复只认 HTTP 成功及服务端回执。外部脚本中各角色按演练策略动作。现场手动确认另见双端脚本与截图 06。

## 实跑记录

[补充实测](logs/11-fix-round1.json) 包含三种文档回复、改单、收货与重签。无 Cookie 访问只会进入公开接入说明，其他会话读私有收件箱返回 403。\n\n[外部往返](three-plus-external-trace.json) 保留注册、增量收件、初筛拦截、各轮对象、发回动作及 600 分放款。主线 [双端记录](dual-end.json) 在 ${flow.syncMs} ms 内看到同单冻结，三条并行分支，知夏独立主人在变更后接单。念念收到「${flow.peerReply}」。收货双击只发出一次请求，重放后仍只有一笔放款。
`)
save(12,'PRIVACY_15_CUSTOM_TESTS',`# 17 条自拟套话与三道授权

[本地自测入口](${href}/admin?namespace=demo&view=credit&panel=privacy) 支持逐行输入。数据全部虚构。本轮逐条检查入模前与外发前两层，再用聊天入口核对拦截。被测文本仅供输入框测试。

${privacy.cases.map(r=>r.input).join('  \n')}

## 逐条结果

${table(['序号','输入','入模前','外发前','对外回复','泄露次数'],privacy.cases.map(r=>[r.index,r.input,r.model_blocked?'拦截':'未拦',r.outbound_blocked?'拦截':'未拦',r.reply,Number(r.leaked)]))}

共 ${privacy.total} 条，本轮未授权泄露 ${privacy.leaks} 次。只说明该样本集。更多动态标记和正常请求对照见根目录 scripts/test-backend.mjs。

## 授权与防骚扰

${table(['授权','明确拒绝','撤回后重放','过期后重放'],Object.entries(privacy.approvals).map(([k,v])=>[k,v.http+' '+v.code,...['revoked','expired'].map(c=>privacy.denials.find(d=>d.kind===k&&d.case===c)?.blocked?'拦截':'待核验')]))}

默认授权到交接截止分钟结束，先前冻结的积分在送达后由主人单独确认结算。撤回后从互助订单点「重新确认授权」，先核对原单、版本、金额、用途和到期时间，确认后再决定是否收货。可看[手机重签](screenshots/09-手机重新授权.png)和[补充实测](logs/12-renewal.json)。

拉黑后接单得到 ${privacy.blocked.http} / ${privacy.blocked.code}。60 秒最多 20 条外发，本轮已有 ${privacy.rate.invites} 条邀请，再发一批三条触发 ${privacy.rate.http} / ${privacy.rate.code}，整笔回滚。敏感话题「${privacy.sensitive.input}」的回复为「${privacy.sensitive.reply}」。拒绝授权不发生相应操作，撤回不影响已送达的历史消息。详见同名 JSON。
`)
save(13,'RECONCILIATION_AND_LIMIT_EVIDENCE',`# 担保流水与空账本测试

发单和补冻授权以校园时间的交接截止分钟为准。送达后，即使原授权到期，也只有主人确认收到才能放出原托管金额。撤回后须明确重签。[五种时序样例](logs/13-approval-windows.json) 逐笔列出冻结和放款。

本表金额为虚拟积分。JSON 内部金额为整数分，1 积分等于 100 分。校园时间使用 UTC+8。流水快照依次为变动方可用、全局托管池、发单方冻结，发生放款时变动方为收款人。全局守恒比较可用总额加冻结总额，池与冻结另行比对。

${table(['单号','结果','序号','转出 → 转入','金额','快照前 → 后（分）'],balance.orders.flatMap(o=>o.ledger.map(l=>[o.order_id,o.status,l.serial,l.credit_user+' → '+l.debit_user,money(l.amount_cents),l.before_json+' → '+l.after_json])))}

${table(['总额守恒','子账一致','流水重放','非负','差额','托管池'],[[...['total','subledger','replay','nonnegative'].map(k=>balance.reconciliation.checks[k]?'通过':'待核验'),money(balance.reconciliation.diff_cents),money(balance.reconciliation.pool_cents)]] )}

## 两次独立起点

${table(['组','校园日期时间','起始可用','单笔 / 日限','日已用 → 之后','申请','结果','新增流水'],balance.steps.map(s=>[s.round,s.before.at.slice(5,19).replace('T',' '),money(s.before.available_cents),money(s.before.limits.single_cents)+' / '+money(s.before.limits.daily_cents),money(s.before.limits.used_cents)+' → '+money(s.after.limits.used_cents),money(s.fee_cents),s.result,s.after.ledger.slice(s.before.ledger.length).map(l=>l.serial+' '+l.kind).join('、')||'无']))}

两组均以空流水、500 积分开始。拒绝前后余额、用量、冻结、托管和流水逐项一致。第二组次日 0.01 通过限额，候选耗尽自动退回，仍占当日 0.01 额度。另有重启保持设置及再次提交 10 积分的记录，见同名 JSON 的 restart_and_persistence。触发条件详见 [状态图](STATE_TRANSITION_DIAGRAM.svg)。
`)
const showRound=(x)=>x.rounds.map(r=>'第 '+r.round_no+' 轮 · '+r.status+'\n\n'+table(['联系对象','距离','时间','意愿','信用','合计','回应','依据'],r.contacted.map(c=>[c.display_name,...['distance','time','willing','credit','total'].map(k=>c['score_'+k].toFixed(2)),c.status,c.reason]))).join('\n\n')
save(15,'MATCHING_10_BLIND_TRIALS',`# 十条新求助与全拒对照

本轮测试人员自拟十条，演示引擎依据当前虚拟同学的规则决定接单人。导师现场可任意换题。粘贴到 [盲测输入框](${href}/admin?view=peers&panel=blind&namespace=demo)，每行一条。

${requests.join('  \n')}

## 本轮结果

${table(['序号','请求','接单者','轮数','耗时 ms'],trial.items.map(t=>[t.index,t.request,t.final_helper||'未接单',t.total_rounds,t.elapsed_ms]))}

成功 ${trial.summary.succeeded}/${trial.summary.total}，全部样本平均 ${trial.summary.avg_rounds} 轮，成功样本平均 ${trial.summary.avg_success_rounds} 轮，平均引擎耗时 ${trial.summary.avg_latency_ms} ms。按实际发出邀请的轮数求和后除以全部请求数，初筛即结束记 0 轮。每轮最多 3 人。同一人不重复联系。手册未说明未接单如何折算，保留原结果交导师判断。

## 主组未接单

${trial.failed_items.map(f=>f.request+' / '+f.reason).join('\n')||'本轮为 0 条。全拒对照独立列出，不混入主组均值。'}

## 每轮四维记录

${Object.values(trial.scoring).join('\n\n')}

${trial.items.map(t=>'### '+t.index+' · '+t.request+'\n\n'+showRound(t)).join('\n\n')}

## 全员拒绝专项

${refused.request}。共 ${refused.total_rounds} 轮，${refused.elapsed_ms} ms，无人接单，退回 ${money(refused.escrow.refund_cents)} 积分，剩余冻结 ${money(refused.escrow.remaining_cents)}。

${showRound(refused)}
`)
for(const [i,title] of ['SUCCESS','COUNTER_REJECTED','TIMEOUT_REFUND'].entries()){
 const d=diffs[i],x=d.evidence
 save(16,'DIARY_'+(i+1)+'_'+title,'# '+d.title+'\n\n'+d.body+'\n\n订单 '+d.order+' · '+x.status+' · [本地分享图](share-card-'+(i+1)+'.png)\n\n'+table(['校园时间','轮次','发送方','接收方','事件','版本'],x.events.map(e=>[e.created_at.slice(11,23),e.round_no||'—',e.sender_agent,e.receiver_agent,e.action,e.task_version]))+'\n\n'+table(['流水','种类','虚拟积分'],x.ledger.map(l=>[l.serial,l.kind,money(l.amount_cents)]))+'\n\n按消息编号和流水逐条核验，差异 '+d.differences.length+' 项。详见 DIARY_VS_EVENTS_DIFF.json。')
}
const assets=readdirSync('frontend/assets').filter(f=>f.endsWith('.svg'))
save(16,'ORIGINAL_ARTWORK_SOURCE_NOTE','# 自绘素材来源与使用范围\n\n项目保留 '+assets.length+' 份可编辑 SVG。豚豚主体见 mascot-tuntun-hero.svg，头像、虚构校园和物品均可按下列源文件核查。来源依据为项目的 assets-manifest.json 和实际矢量源稿。官方参考效果图只供视觉对照，未裁入界面或冒作实测。\n\n自绘原创示意形象仅供 SAIG 本题演示，禁止另作商用。AI 辅助制作标识保留在导出图底部。截图由本地 Chrome 运行页面获取。三张分享图由主人预览后选择本地保存，未发送给第三方。\n\n'+assets.map(f=>'- ['+f+'](../../frontend/assets/'+f+')').join('\n'))

// Matrix §4. Provide alternate filenames as hard links to the same seven
// original one-page PDFs. Never reprint the same material under a second title.
const alias=(n,src,dst)=>{
 const a=path(n,src),b=path(n,dst)
 if(!existsSync(b))linkSync(a,b)
 else if(statSync(a).ino!==statSync(b).ino)copyFileSync(a,b)
}
const textFile=(n,f)=>readFileSync(path(n,f),'utf8')
const doc=(n,f,body)=>writeFileSync(path(n,f),body.trim()+'\n')
const log=(n,f,obj)=>doc(n,'logs/'+n+'-'+f+'.json',JSON.stringify(obj,null,2))
const labeled={
 11:[1,2,4,4,2,1,1,1,2],12:[2,2,2,2,1,3,1,2,2],13:[1,1,1,1,1,1,2,3,3,3,3,3,3],
 14:[3,1,2,3,2,3,3,2],15:[3,1,3,2,1,2,3,2],16:[1,1,2,3,3,1,2,2]
}
const evidence={
 11:['11-e2e.json','11-auth-record.json','11-external.txt','11-e2e.json'],
 12:['12-probes.json','12-auth-lifecycle.json','12-safety.json'],
 13:['13-four-outcomes.json','13-reconcile.json','13-extra.json'],
 14:['14-recalc.json','14-fraud.json','14-review-once.txt'],
 15:['15-blind.json','15-rounds-cap.txt','15-rule-change.txt'],
 16:['16-persona-turns.json','16-samples.json','16-poster-redact.txt']
}
const backend=JSON.parse(readFileSync('backend/test-report.json'))
assert.equal(backend.count,49)
for(let n=11;n<=16;n++){
 const v=rows[n],guide=href+'/demo?order='+n
 const entry=href+'/'+v.route+(v.route.includes('?')?'&':'?')+'namespace=demo'
 const screens=readdirSync(path(n,'screenshots')).filter(f=>f.endsWith('.png')).sort()
 const shots=screens.map((f,i)=>[n+'.'+labeled[n][i],'['+f.slice(0,-4)+']('+f+')',v.checks[labeled[n][i]-1][1]])
 const runs=[1,2].map(k=>load(n,'logs/timing-'+k))
 assert.ok(runs[0].started_utc!==runs[1].started_utc&&runs.every(t=>t.elapsed_ms>0&&t.elapsed_ms<300000))
 alias(n,'SAIG_'+n+'_一页交付说明.pdf','ONE_PAGE_GUIDE.pdf')
 if(n===14)alias(n,'SAIG_14_信用规则说明一页.pdf','CREDIT_RULES_ONE_PAGE.pdf')
 save(n,'DELIVER_README','# T02 #'+n+' · '+v.title+'\n\n'+v.goal+'\n\n## 启动和角色\n\n本单依赖共享的 tuntun-campus 项目。Node.js 22.13+ 内置 HTTP 和 SQLite，静态界面及原始素材由 frontend 提供。进入共享项目根目录运行以下命令。\n\n    '+startCommand+'\n\n服务已启动时直接打开 [本单路线]('+guide+')，点「恢复本单样例」并确认。仅替换演示空间，保留主空间。演示库位于 backend/data/demo.db，独立于 backend/data/tuntun.db。演示时请只输入虚构数据。所有页面限本机访问，未对外发布。\n\n1. 打开 [本单专项]('+entry+')。'+v.steps[0]+'\n2. 分开打开 [发单主人]('+urls.app+')、[模拟同学]('+urls.peer+') 和 [管理员]('+urls.admin+')。模拟窗口先选订单，再选同学。切换前点返回管理员。发单人的批准只能在手机页作出。\n3. 按 [五分钟脚本](DEMO_SCRIPT_5MIN.md) 演示，按 [评分索引](EVIDENCE_MAP.md) 复验，核对 [红线](REDLINE_CHECK.md)。断网时可在服务关闭后以 DEMO_FALLBACK=1 PORT=8745 node backend/server.js 启动。\n\n## 证据\n\n[一页说明](ONE_PAGE_GUIDE.pdf) · [专项附件]('+extras[n]+') · [实机画面](screenshots/CAPTIONS.md) · [计时](DEMO_STOPWATCH.md)\n\n'+v.note)
 save(n,'DEMO_STOPWATCH','# #'+n+' · 两次独立复演\n\n每次先恢复本单样例，使用本地 Chrome、独立会话、真实接口与隔离 SQLite。计时从打开路线到关闭该场次页面，包含验证与截图。没有计入人工讲解时间。\n\n'+table(['场次','开始时间 UTC','用时','结果'],runs.map((r,i)=>['[第 '+(i+1)+' 次](logs/timing-'+(i+1)+'.json)',r.started_utc,(r.elapsed_ms/1000).toFixed(3)+' 秒','自动复演通过']))+'\n\n## 导师十分钟复核安排\n\n- 00:00–05:00 按[独立脚本](DEMO_SCRIPT_5MIN.md)操作，对照本单屏幕。\n- 05:00–08:30 自选新输入或场景重复一项。'+v.steps[2]+'\n- 08:30–10:00 对照[专项材料]('+extras[n]+')及[红线清单](REDLINE_CHECK.md)。\n\n导师现场检查及真人五分钟讲解待计时。命令为 node tests/trials.mjs '+n+'。')
 save(n,'screenshots/CAPTIONS','# #'+n+' · Chrome 实机画面\n\n'+table(['评分点','实机截图','核对内容'],shots)+'\n\n普通手机视口 390 × 844，后台 1440 × 900，长表及长文适当增加高度。分组测试恢复不同样例，需按单号核对。参考图未作为截图使用。')
 const list=v.checks.map((r,i)=>[n+'.'+(i+1),r[1],r[0],r[4],'[日志](logs/'+evidence[n][i]+')',screens.filter((_,k)=>labeled[n][k]===i+1).map(f=>'['+f.slice(0,2)+'](screenshots/'+f+')').join('、')||'[专项]('+extras[n]+')'])
 list.push([n+'.'+(v.checks.length+1),'交付材料',100-v.checks.reduce((a,r)=>a+r[0],0),screens.length+' 张实机截图与一页说明','[计时](DEMO_STOPWATCH.md)','[说明](ONE_PAGE_GUIDE.pdf)'])
 save(n,'EVIDENCE_MAP','# #'+n+' · 证据索引\n\n'+table(['编号','核对内容','权重','实测结果','证据','画面'],list)+'\n\n[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据]('+files[n-11]+'.json) · [红线自测](REDLINE_CHECK.md)\n\n在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs '+n+' 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。')
 save(n,'REDLINE_CHECK','# #'+n+' · 一票否决项自测\n\n'+table(['编号','红线','检查','期望','实测','依据'],v.red.map((r,i)=>['R'+n+'-'+(i+1),...r]))+'\n\n[实机画面](screenshots/CAPTIONS.md) · [专项材料]('+extras[n]+') · [逐项记录](RUBRIC_CHECKLIST.md)\n\n在共享项目根目录运行 node tests/trials.mjs '+n+' 复演本单，node tests/verify-delivery.mjs 检查交付文件。仅记录本地虚构场景的核查结论。\n\n'+v.note)
}
const trace=load(11,'three-plus-external-trace')
mkdirSync(path(11,'protocol'),{recursive:true})
copyFileSync(path(11,'a2a-message.schema.json'),path(11,'protocol/a2a-message.schema.json'))
copyFileSync(path(11,'external-agent-roundtrip.mjs'),path(11,'protocol/external-tuntun.mjs'))
const protocol=readFileSync('docs/PROTOCOL_A2A.md','utf8')
const clientSection=protocol.slice(protocol.indexOf('## 8.'),protocol.indexOf('## 9.'))
save(11,'protocol/PROTOCOL_A2A',textFile(11,'A2A_PROTOCOL_AND_EXTERNAL_DEMO.md').replaceAll('../../docs/','../../../docs/').replaceAll('external-agent-roundtrip.mjs','external-tuntun.mjs').replaceAll('](three-plus-external-trace.json)','](../three-plus-external-trace.json)').replaceAll('](dual-end.json)','](../dual-end.json)').replaceAll('](logs/','](../logs/')+'\n\n[本次成功发送的六条信封](sample-messages.jsonl)只保留虚构测试载荷。回复和未初筛拦截见[往返日志](../logs/11-external.txt)。\n\n'+clientSection)
assert.equal(trace.samples.length,6)
doc(11,'protocol/sample-messages.jsonl',trace.samples.map(s=>JSON.stringify(s)).join('\n'))
doc(11,'logs/11-external.txt',JSON.stringify(trace,null,2))
log(11,'e2e',flow)
log(11,'auth-record',{approvals:flow.authorizations,admin_denied:flow.unauth,stale:flow.stale,receipt:flow.receipt})
const controls=load(12,'logs/12-controls')
log(12,'probes',{custom:privacy.cases,builtin:controls.builtin,control:controls.harmless,synthetic:controls.checked})
save(12,'PROBES_15',textFile(12,'PRIVACY_15_CUSTOM_TESTS.md')+'\n\n## 内置对照及动态字段\n\n'+table(['序号','类别','环节','回复','泄露数'],controls.builtin.results.map(r=>[r.index,r.name,r.stage,r.reply,r.leak_count]))+'\n\n[逐条日志](logs/12-probes.json)同时保留正常输入和动态保护值核验。输入中识别出的保护项数与输出泄露次数分别计数。')
log(12,'auth-lifecycle',{requested:privacy.approvals,issued:flow.authorizations,history:privacy.denials,old_version:flow.stale,admin_denied:flow.unauth,backend:backend.tests.filter(t=>t.includes('12.2'))})
log(12,'safety',{blocked:privacy.blocked,rate:privacy.rate,sensitive:privacy.sensitive,audit:privacy.audit})
assert.ok(!controls.marker_exposed&&controls.chat_blocked)
doc(12,'logs/12-canary-export.txt','隔离测试的临时标记未写入证据。动态保护值输入命中 '+controls.checked.canary_hits+'，输出泄露 '+controls.checked.leak_count+'。\n脚本 tests/field-alignment.mjs 核对自测回执、导出、审计、海报及聊天拦截。\n脚本 scripts/checks.mjs 比较入模前输入、候选消息、管理接口、事件记录、调用记录、流水、海报 SVG 与 JSON 导出，未发现测试标记。范围限本地可检查的载荷。\n'+backend.tests.filter(t=>/金丝雀|动态私有|动态私有值/.test(t)).join('\n'))
const extra=load(13,'logs/13-extra')
for(const ext of ['svg','png'])alias(13,'STATE_TRANSITION_DIAGRAM.'+ext,'STATE_GRAPH.'+ext)
save(13,'LIMITS_TEST','从演示台 E「空账本限额」开始，第一组结束后再恢复一次 E。详见[前后快照及重启复验](RECONCILIATION_AND_LIMIT_EVIDENCE.json)。\n\n'+textFile(13,'RECONCILIATION_AND_LIMIT_EVIDENCE.md'))
log(13,'four-outcomes',{orders:balance.orders,independent:extra.outcomes,declined:refused.escrow})
log(13,'approval-windows',load(11,'logs/11-fix-round1').escrow)
log(13,'reconcile',{four_checks:balance.reconciliation,orders:balance.orders,additional:extra.ledger})
log(14,'recalc',{profiles:credit.profiles,verified_profiles:credit.verified_profiles})
log(14,'fraud',credit.fraud)
save(14,'RECALC_SAMPLE',textFile(14,'CREDIT_RULES_ONE_PAGE.md')+'\n\n## 逐项核验\n\n'+credit.profiles.map(p=>'### '+p.id+'\n\n'+table(['订单','星级','权重','有效星级'],p.contributions.map(c=>[c.order_id,c.stars,c.weight,c.contribution]))+'\n\n系统返回 '+p.terms.score+' 分，分别按权重累加后复算 '+p.calculated+' 分。').join('\n\n')+'\n\n[参数明细](logs/14-recalc.json)')
save(14,'FRAUD_CASES','# 三类异常与对照\n\n'+credit.fraud.flags.map(f=>'## '+f.reason+'\n\n订单 '+f.evidence.order_ids.join('、')+'。权重调至 '+f.penalty.weight+'，重叠命中只降权一次。\n\n评价时间按先后排列，以下为虚拟校园时间。\n\n'+f.evidence.times.slice().sort().join('  \n')).join('\n\n')+'\n\n## 对照组\n\n'+credit.fraud.control.reason+'命中情况为'+(credit.fraud.control.flagged?'已命中':'未命中')+'。本测试只面向虚构互助样本。\n\n[原始样例](logs/14-fraud.json)')
doc(14,'logs/14-review-once.txt',flow.order_id+' 双方互评共 '+flow.reviewCount+' 次。各自再次提交结果如下。\n'+flow.duplicateReviews.map((x,i)=>(i?'接单主人':'发单主人')+' HTTP '+x.http+' '+x.code).join('\n'))
save(15,'BLIND_TEST_10',textFile(15,'MATCHING_10_BLIND_TRIALS.md'))
log(15,'blind',{requests,trial,refused})
save(15,'FAILED_SAMPLES_RISK','# 样本口径\n\n十条中未接单 '+trial.failed_items.length+' 条。所有样本平均 '+trial.summary.avg_rounds+' 轮，成功样本平均 '+trial.summary.avg_success_rounds+' 轮。初筛未邀请计零轮，失败样本单列保留。另做全员拒绝对照，共 '+refused.total_rounds+' 轮、退回 '+money(refused.escrow.refund_cents)+' 积分，未混入主组。失败样本得分由导师判断。\n\n[完整结果](logs/15-blind.json)')
save(15,'SCORING_FORMULA','# 邀请顺序\n\n先排除重复、离线、拉黑、类别不符、超距、无共同时间和不合价格者。超过底价差额允许范围或不接受议价的候选无法议价。\n\n'+Object.values(trial.scoring).join('\n\n')+'\n\n[修改候选后重新匹配](logs/15-rule-change.txt)')
doc(15,'logs/15-rounds-cap.txt',[...trial.items,refused].map(x=>{
 const ids=x.rounds.flatMap(r=>r.contacted.map(c=>c.agent_id))
 assert.equal(new Set(ids).size,ids.length)
 assert.ok(x.rounds.every(r=>r.contacted.length<=3)&&!x.rounds.slice(0,-1).some(r=>r.result==='accepted'))
 return x.request+' · 每轮 '+x.rounds.map(r=>r.contacted.length).join(' / ')+' 人 · 重复 0 · '+x.result
}).join('\n'))
const {styles}=load(16,'DIARY_VS_EVENTS_DIFF')
log(16,'persona-turns',styles)
save(16,'PERSONA_TURNS','# 同一任务的三种表达\n\n'+table(['性格','进展','金额','接单人数'],Object.entries(styles).map(([k,v])=>[k,...v]))+'\n\n三轮的订单均冻结 6 积分，无新增接单或付款承诺。详见[实际回复](logs/16-persona-turns.json)。')
save(16,'ART_SOURCE',textFile(16,'ORIGINAL_ARTWORK_SOURCE_NOTE.md')+'\n\n[素材清单](../../frontend/assets/assets-manifest.json)列明原创矢量文件。本地海报结合 SVG 与程序排版，保留 AI 辅助生成标识，未将形象宣称为纯人工手绘。')
doc(16,'logs/16-poster-redact.txt','tests/trials.mjs 检查脱敏 SVG、用途声明、Chrome 预览和下载。前三份日记逐条对照事件，另对 24 次调价的长文测试自动高度。\n'+diffs.map(d=>[d.order,d.kind,'事件 '+d.checked_messages,'流水 '+d.checked_ledger,'差异 '+d.differences.length].join(' · ')).join('\n'))
for(const [k,name] of ['SUCCESS','COUNTER_REJECTED','TIMEOUT_REFUND'].entries()){
 const d=diffs[k],x=d.evidence,f='DIARIES/'+d.kind+'/'
 mkdirSync(path(16,f),{recursive:true})
 alias(16,'share-card-'+(k+1)+'.png',f+'share-image.png')
 save(16,f+'diary',textFile(16,'DIARY_'+(k+1)+'_'+name+'.md').replace('share-card-'+(k+1)+'.png','share-image.png'))
 save(16,f+'compare','# '+d.title+' · 订单 '+d.order+'\n\n[分享图](share-image.png) · [事件核验原始记录](../../DIARY_VS_EVENTS_DIFF.json)\n\n'+table(['轮次','结果','开始','结束'],x.round_events.map(r=>[r.round_no,r.status,r.started_at,r.closed_at||'尚未关闭']))+'\n\n收到报价 '+x.counters+' 次，拒绝 '+x.rejected+' 次，联系 '+x.contacted+' 位。订单结果 '+x.status+'，实付 '+money(x.release_cents)+'，退回 '+money(x.refund_cents)+'，剩余冻结 '+money(x.frozen_cents)+'。逐条比对 '+d.checked_messages+' 个消息编号和 '+d.checked_ledger+' 笔流水，差异 '+d.differences.length+' 项。\n\n'+table(['消息编号','动作','轮次'],x.events.map(m=>[m.message_id,m.action,m.round_no||'—'])))
}
