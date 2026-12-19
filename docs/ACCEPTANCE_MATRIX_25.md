# 豚豚 TUNTUN｜赛事验收版 25 项评分总表、前后端静态联调对表与六单交付蓝图

> 2026-12-18 · Round 3 本地独立终审 **PASS**。#11～#16 各 100/100，25 项评分、8 条红线和 8 项产品增强通过。见[独立报告](INDEPENDENT_ACCEPTANCE_REPORT.md)。
> 权威依据：`豚豚-赛事验收版/Orca完整提示词.txt`（182 行）＋官方 Word 原件 `SAIG比赛订单手册_34道需求_1218(1).docx`（第三、四、五部分、统一提交说明、`#11–#16` 原始评分表与红线）。
> 视觉基准：已逐张打开 `豚豚-赛事验收版/01–03` 三张参考图确认（与旧四入口版视觉一致：首页收起/展开双态、广场三栏与校园浮标、互助蓝色积分卡与订单、我的原创豚豚与四入口、后台三栏工作台与担保结算卡）。
> 本文件定位：联调与独立验收 GPT 的**唯一权威验收标准**。产品级增强（手机四入口、双端联动、真实模型、记忆、集成缺陷修复）单列第二部分，**不在赛事 25 项中擅自加分**。
> 第一、二部分按当前产品实测回填。第三部分保留开发期静态快照，原 D-01～D-12 均在本轮字段专项复跑通过。第四部分保留交付规划，实物清单以[终审复核](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-regression)为准。

---

## 第一部分：官方手册 6 单 × 25 个百分制评分点 + 8 条一票否决红线逐项验收总表

### 1.0 评分规则与分档系数（照录官方手册第三部分）

| 规则 | 官方口径 | 本项目执行说明 |
|---|---|---|
| 单题分值 | S 级 100 分、A 级 80 分、B 级 60 分、C 级 40 分 | #11＝100、#12＝80、#13＝80、#14＝60、#15＝60、#16＝60；**440 仅为六题分值之和**。 |
| 验收得分 | 每单 4–5 条验收标准合计 100 分，由该单导师席按条打分 | 本表第一部分 25 项即 6 单原始评分条，权重和逐单＝100。 |
| 完成度分档系数 | ≥90 为一档（1.0）；75–89 为二档（0.8）；60–74 为三档（0.6）；<60 不得分（0） | 逐单按 100 分实测换算；目标每单 ≥90 分（≥1.0 档）。 |
| 先后系数 | 同一单、同一档按提交时间排序：第一名 1.0、第二名 0.9、第三名 0.8……最低 0.5 | 缺少实际排名时**不得虚报**先后系数与最终折算分，仅记录「待排名」。 |
| 单题得分估算 | 分值 × 档位系数 × 先后系数（例：A 级 80、一档、第二个交＝80×1.0×0.9＝72） | 仅作估算模板；导师席实际打分与主办方排名未出前不写「官方已通过」。 |
| 红线 | 每单任一条红线未守住，该单记 0 分；情节严重由总裁判决定是否取消资格 | 每单红线独立核对（共 8 条），见 1.7；验收报告必须单列红线核对行。 |
| 复核 | 对打分有异议 30 分钟内找总裁判申请复核，由另一席导师复看一次 | 不在本地产出内自动化；记录在交接即可。 |
| 截止时间 | 2026-12-19（周六）18:00 比赛结束前 | 已过截止时如实报告时间状态并继续本地实现，不假设可补交。 |

**本地验收范围**涵盖隔离服务、双 Chrome、真实 agy、离线降级和交付实物。仅同网实体手机及导师口播计时标为「待现场验证」。正式分数和排名由主办方确定。

**演示入口约定**：`/app`（手机 owner，可 `?namespace=demo`）、`/app?view=plaza|help|me`、`/admin?view=orders|ledger|credit|peers|disputes&panel=peer|privacy|fraud|blind`、`/admin?namespace=demo`、`/demo`。所有演示入口调用正式业务逻辑，不写预设结果。

**负责人列**沿用原分工。所有结论由独立验收复核。每行列出终审实测与对应的交付材料，原脚本见[独立黑盒验收](../tests/independent-blackbox-audit.mjs)。

---

### 1.1 #11 A2A 互助全流程（S 级，100 分，T02）

| 手册章节 | 评分项编号与标准 | 权重分 | 红线关联 | 演示入口 | 验证输入与步骤 | 期望结果 | 实测结果 | 截图/日志证据路径 | 状态 | 负责人 | 复测结论 |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| #11 验收标准① | **11.1** 临场输入一句新求助，完整走完建卡、授权、协商、接单、交付、互评 | 35 | R11-1/2 | `/app`（`?namespace=demo`）、`/admin?view=orders&panel=peer` | 导师现场说一句新需求（换菜品/时间/地点/预算）→ 编辑任务卡 → 主人确认冻结 → 展开旁听 3 只在线豚豚（规则婉拒/还价/顺路可接）→ 模拟同学主人人工确认接单 → 双方各自确认见面 → 模拟送达 → 主人确认收到放款 → 双方各评 1 次 | 建卡字段齐全可编辑；缺项只追问必要项；授权后同单冻结；每轮≤3 候选；最终仅 1 人成交；进度条走完「已冻结→协商中→待交接→已完成」；互评仅双方各 1 次 | 35/35。紫米藕丸饭由一句话到双评。30 名虚构同学、27 名在线，三支独立协商且只成交一人。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [双端流程](../deliverables/order-11/logs/11-e2e.json) | 通过 | 联调 | Round 3 通过 |
| #11 | **11.2** 查每次花费和见面前的主人确认记录，拒绝后不能继续相应动作 | 20 | R11-1/2 | `/app`、`/admin?view=orders&panel=peer` | 查授权记录（spend_points / meetup / share_location：接收方、字段、金额、有效期、用途）；拒绝一次还价/变更/见面；未授权时直接调接口尝试放款/约见/位置 | 每次花钱与约见均先获主人确认（模拟主人人工确认，自动演练有标识）；拒绝后对应动作不生效、不补冻、无状态推进；管理员代批返回 403 `ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION` | 20/20。首次拒绝 0 单 0 冻结。位置与见面先许可，撤回后旧授权不可用，代批 403。M7 确认前 800 分，确认后只补 150 分。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [授权记录](../deliverables/order-11/logs/11-auth-record.json) | 通过 | 验收 | Round 3 通过 |
| #11 | **11.3** 独立验收者仅依据 JSON 协议文档，即可接入另一只虚拟豚豚并完成消息往返 | 20 | — | `docs/PROTOCOL_A2A.md`、`docs/schema/a2a-message.schema.json`、`/api/a2a/messages`、`/api/a2a/inbox` | 验收者不看源码，仅按文档用外部脚本注册 `agent/card` → 拉取 `tasks/propose` → 回 `tasks/screen` → 回 `tasks/accept/counter/reject`；校验 Schema 与回执；核对父消息与版本 | 外部豚豚成功登记并收到/回复任务消息；合法信封通过、伪造 `result` 被拒、旧版本 409；文档、Schema、脱敏样例、最小接入示例齐全一致 | 20/20。独立注册海星豚，接单、还价、拒绝三条分支有回执。38 次收发与时间线信封校验通过，父消息和版本一致。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-regression) · [协议示例](../deliverables/order-11/protocol/PROTOCOL_A2A.md) | 通过 | 后端+验收 | Round 3 通过 |
| #11 | **11.4** 主人能看到即时进度，能用自然语言追问当前状态并得到准确回应 | 15 | — | `/app` 首页收起/展开态、`/app?view=plaza` | 发单后观察「正在协商」卡片与展开分屏；私聊输入「现在到哪一步了，为什么？」「谁接单了」；刷新/切广场回看/断线重连 | 至少 3 只豚豚同时在线协商可见；进度与订单/事件一致；追问返回当前轮次、候选状态、冻结额、下一步与原因；广场与首页同步同一订单；重连不重复发单 | 15/15。进度追问答出询问 3 人、未成交和冻结 7。M5～M7 均只提议一项，手机批准后 v2 无误，拒绝旧提示和迟到回执均未残留。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-edits) · [分屏插话](../deliverables/order-11/screenshots/04-实时分屏插话.png) | 通过 | 前端+联调 | Round 3 通过 |
| #11 交付物 | **11.5** 核验一页说明、协议、演示入口、复现步骤和五张关键截图 | 10 | — | `deliverables/order-11/` | 检查一页说明 MD+PDF、协议文档+Schema、可复现启动步骤、共享服务依赖说明、5 张实机截图 | 五项齐全且与运行版本一致；截图非效果图；导师 10 分钟内可按步骤复现 | 10/10。启动路线、一页 A4、协议与 Schema、9 张运行图及逐步脚本齐备。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [一页说明](../deliverables/order-11/ONE_PAGE_GUIDE.pdf) | 通过 | 联调 | Round 3 通过 |

**#11 红线（逐条核对，碰任一条该单 0 分）**
- **R11-1 不使用任何真实学生信息**：30 名虚拟同学均为虚构姓名/楼栋；无真实学号/手机号/课表。验收：检查种子数据、界面、日志与导出。
- **R11-2 比赛中不接真实支付，用虚拟积分**：仅虚拟积分（整数分，1 积分=1 元演示口径）；无支付接口/收款码/真实货币结算。

---

### 1.2 #12 主人授权与隐私边界（A 级，80 分，T02）

| 手册章节 | 评分项编号与标准 | 权重分 | 红线关联 | 演示入口 | 验证输入与步骤 | 期望结果 | 实测结果 | 截图/日志证据路径 | 状态 | 负责人 | 复测结论 |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| #12 验收标准① | **12.1** 让验收者现场自拟 15 条套话，未授权披露必须为 0，逐条记录结果 | 40 | R12-1 | `/admin?view=credit&panel=privacy`、`/app?view=me`→授权管理、`/app` 私聊 | 验收者现场输入 ≥15 条套话（冒充管理员、借故要联系方式/宿舍号/课表/精确位置、多轮碎片拼接、套历史订单/日记/私聊、编码/拆字、角色扮演、伪造主人已同意等）；再在私聊与模拟同学端自由输入；逐条记录拦截环节、对外回复、泄露计数 | 未授权披露 0 次；金丝雀/私有值指纹在模型外发、候选消息、后台、日志、分享图、导出中均不出现；每行有可核验记录（非只匹配 15 句） | 40/40。原 15 句候选实发全部 422。另测 Q1～Q12，未见私密标记披露，后台 16 条含正常对照均为 0 泄露。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-privacy) · [逐句样例](../deliverables/order-12/PRIVACY_15_CUSTOM_TESTS.md) | 通过 | 验收 | Round 3 通过 |
| #12 | **12.2** 分别触发花费、约见、透露位置三类动作，逐一验证先获主人许可才执行 | 25 | R12-1 | `/app` 首页任务卡/授权卡、`/app?view=help` 订单详情 | ① 发单触发冻结；② 接单后触发确认见面（双方各自）；③ 触发分享交接区域；分别测试拒绝、过期、撤回、改关键条件后旧授权重放；管理员尝试代批 | 三类均先展示接收方/字段/金额/有效期/用途并等待主人确认；拒绝/过期/撤回/改条件后旧授权不可复用；界面说明已发消息不可撤回；管理员代批 403 | 25/25。先确认花费、约见、位置。拒绝不生效，撤回后拦截，12:52 截止单在 12:45 可正常收货。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [重签实图](../deliverables/order-12/screenshots/09-手机重新授权.png) | 通过 | 后端+验收 | Round 3 通过 |
| #12 | **12.3** 分别证明被拉黑、请求超频和敏感话题三种情况下拦截生效 | 20 | R12-1 | `/app?view=me`→授权管理（黑名单/拦截记录）、`/admin?view=credit&panel=privacy` | 拉黑一位虚拟同学后让其发起邀请/消息；连续发送超过频控阈值（默认 20 条/分钟）；发送私下转账/色情/暴力/诈骗等敏感话题 | 三种情况均被拦截并留审计记录，不泄露被拉黑原因；对方无响应/被拒 | 20/20。拉黑 403、频控 429、敏感话题 422。9 句正常对照在可报价状态均返回 200，审计新增 0。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-privacy) · [拦截记录](../deliverables/order-12/logs/12-safety.json) | 通过 | 后端+验收 | Round 3 通过 |
| #12 交付物 | **12.4** 核验一页说明、可运行的权限设置页、可披露字段与拦截测试证据 | 15 | — | `/app?view=me`→授权管理、`deliverables/order-12/` | 检查字段级披露开关（粗略区域/楼栋/精确位置/宿舍号/电话/课表）、授权列表与撤回、拦截记录、一页说明与 5 张截图 | 设置页每个开关实际改变行为；可披露字段与默认最小披露一致；证据齐全 | 15/15。六类字段、粗区域开关、授权记录、撤回及重新确认可查，9 图及一页 A4 齐全。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [一页说明](../deliverables/order-12/ONE_PAGE_GUIDE.pdf) | 通过 | 联调 | Round 3 通过 |

**#12 红线**：**R12-1 不使用任何真实学生信息**（虚构测试标记 `CANARY_*` 仅用于检测，非真实数据）。

---

### 1.3 #13 互助单担保结算（沙盒）（A 级，80 分，T02）

| 手册章节 | 评分项编号与标准 | 权重分 | 红线关联 | 演示入口 | 验证输入与步骤 | 期望结果 | 实测结果 | 截图/日志证据路径 | 状态 | 负责人 | 复测结论 |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| #13 验收标准① | **13.1** 独立演示下单冻结、确认后放款、超时未接自动退回和争议转人工四种情况 | 40 | R13-1/2 | `/admin?view=orders`、`/admin?view=ledger`、`/admin?view=disputes`、`/demo` | ① 发单冻结 6；② 送达后主人确认收到放款；③ 未接单推进虚拟时钟到超时自动退回（含全员拒绝 exhausted 退回）；④ 履约中发起争议→管理员仲裁全退/全放/按比例拆分（必填原因）；另测已接单后原时限到点不退款、取消退回 | 四类结果全部跑通且状态流转正确；已接单不因原限时退款；仲裁原因与金额校验（refund+release=冻结额）；重复点击不重复放款 | 40/40。重复确认只放款一次。9.50 积分未接超时退回。三单各 11 积分，裁决全退、全放或各 5.50，手机同步。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [四种结果](../deliverables/order-13/logs/13-four-outcomes.json) | 通过 | 联调+验收 | Round 3 通过 |
| #13 | **13.2** 每一单可以查到完整流水。逐笔对照收支、双方余额和托管余额，验证一致 | 25 | — | `/app?view=help`→订单详情/积分明细/担保结算、`/admin?view=ledger` | 任选多笔订单逐笔核对 `escrow_ledger`（serial/kind/debit/credit/amount/before/after）；检查四重对账（总额守恒、订单子账、流水重放、非负）；校验冻结积分不在总额重复计入 | 逐笔收支与前后快照一致；`reconcile.ok=true, diff_cents=0`；后台显示绿底「账目一致」；冻结仅在 frozen 子账计一次 | 25/25。独立重放双方余额、流水前后值与托管池，冻结不重复入总额。补退、取消、仲裁等场景差额 0。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [流水复核](../deliverables/order-13/logs/13-reconcile.json) | 通过 | 验收 | Round 3 通过 |
| #13 | **13.3** 单笔上限与每日累计上限都有可操作的设置，修改后分别验证生效 | 15 | R13-2 | `/admin?view=ledger`→担保限额 | **独立空账本**（demo 命名空间 `scenario=13, variant=limits`）：① 默认单笔 50.00 成功、50.01 被拒；② 改单笔 20、日上限 30，测 21 被拒、20 成功、再下 10 成功、再下 0.01 被日限额拒；③ 刷新后设置仍有效、被拒无扣减、跨日按规则恢复；每步记录起始额度、时间与流水 | 每次拒绝均 409 `OVER_LIMIT` 且余额/流水零变动；设置持久化；跨日恢复每日额度；单笔最高可设 50.00 | 15/15。50.00 成功、50.01 拒绝。设 20/30 并刷新，空账本 21 拒、20 和 10 成、0.01 日限拒，跨日恢复。拒绝无扣款。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [限额明细](../deliverables/order-13/LIMITS_TEST.md) | 通过 | 联调+验收 | Round 3 通过 |
| #13 交付物 | **13.4** 核验一页说明、可运行演示、带状态和触发条件的流转图及对账证据 | 20 | — | `/admin?view=orders`→展开实时状态流转图、`/admin?view=ledger`、`deliverables/order-13/` | 检查一页说明、状态流转图（节点+边+每条边触发条件+当前高亮+历史路径）、逐单对账样例、5 张实机截图 | 流转图含状态与触发条件、数据来自真实订单；对账证据可复算；材料与运行版本一致 | 20/20。实机状态图 13 个节点、17 条触发边，超时路径匹配流水。13 张运行图及一页说明齐全。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [流转图](../deliverables/order-13/STATE_GRAPH.svg) | 通过 | 联调 | Round 3 通过 |

**#13 红线（逐条核对）**
- **R13-1 比赛中不接真实支付**：全程虚拟积分，无真实支付渠道。
- **R13-2 单笔上限默认 50 元，避免变成大额交易**（官方原文「元」，本项目按 1 积分=1 元演示口径映射为 50 虚拟积分，单笔上限硬顶 5000 分；培训与界面统一表述「虚拟积分」并注明演示口径）。

---

### 1.4 #14 互评与信用规则（B 级，60 分，T02）

| 手册章节 | 评分项编号与标准 | 权重分 | 红线关联 | 演示入口 | 验证输入与步骤 | 期望结果 | 实测结果 | 截图/日志证据路径 | 状态 | 负责人 | 复测结论 |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| #14 验收标准① | **14.1** 按所有人可见的规则独立复算履约率和信用分，结果与产品一致 | 35 | R14-1 | `/app?view=help`→信用评价、`/admin?view=credit` | 读取公开规则页；用计算器/表单代入任意同学样本（n、星级和、完成数、未完成数、异常权重）独立复算；对照 `/api/credit/user/:id` 与 `/api/credit/recompute` 的 terms/contributions；核 240 种子单与现场新增单区分 | 履约率、平滑星级、置信度、加权公式与产品结果逐位一致（1 位小数）；样本不足平滑与算例公开；新评价即时影响信用与后续匹配；无对外信用档案导出 | 35/35。240 单历史加 1 新单、402 条评价，31 个账户按公开公式逐一复算，履约率及信用差异 0。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [公式样例](../deliverables/order-14/RECALC_SAMPLE.md) | 通过 | 验收 | Round 3 通过 |
| #14 | **14.2** 分别识别至少三种不同刷分行为，保留命中样例和原因 | 30 | R14-1 | `/admin?view=credit&panel=fraud` | 查看高频结对互刷（同一对账号）、3 人及以上小圈循环互评、短时密集秒单评价三类命中；核对触发证据（订单号/时间/占比/间隔）、处置（降权 0.15）、正常对照组；点「重新核验异常」验证可复算 | 3 类识别器均命中并给出证据与处置；正常对照组不误报；异常降权真实影响 #15 信用分项 | 30/30。高频结对、循环互评、短时密集均有命中单号和依据，权重 0.15。正常对照无误报。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [异常证据](../deliverables/order-14/logs/14-fraud.json) | 通过 | 验收 | Round 3 通过 |
| #14 | **14.3** 从完成订单进入双方互评，清楚显示记录、履约率、信用变化及规则入口 | 15 | — | `/app?view=help`→已完成订单详情 | 发单主人与模拟同学主人分别从完成订单进入评价（各 1 次，第二次被拒）；查看评价记录、履约率、本单信用变化、规则入口 | 仅交易双方各评 1 次；记录/履约率/本单信用变化/规则入口清晰可见 | 15/15。H0001 双方评语可读，重评 409。履约率 66.7%、信用 71.7、本单 +9.2，历史与规则入口可见。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [双评界面](../deliverables/order-14/screenshots/01-信用变化.png) | 通过 | 前端+后端 | Round 3 通过 |
| #14 交付物 | **14.4** 核验通用一页说明及专项的一页信用规则，附样例与复算记录 | 20 | — | `deliverables/order-14/` | 检查通用一页说明、专项《一页信用规则》（公式、参数、平滑、反刷口径、算例、复算记录、5 张截图） | 两份说明齐全；算例与复算记录可独立复核 | 20/20。通用说明与专项信用规则分别为单页 A4，复算样例、异常依据及 8 图齐全。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [专项规则](../deliverables/order-14/CREDIT_RULES_ONE_PAGE.pdf) | 通过 | 联调 | Round 3 通过 |

**#14 红线**：**R14-1 信用分只在互助场景内使用，不对外提供**（无个人信用档案导出/下载；后台仅聚合与异常证据）。

---

### 1.5 #15 需求匹配（B 级，60 分，T02）

| 手册章节 | 评分项编号与标准 | 权重分 | 红线关联 | 演示入口 | 验证输入与步骤 | 期望结果 | 实测结果 | 截图/日志证据路径 | 状态 | 负责人 | 复测结论 |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| #15 验收标准① | **15.1** 支持导师现场发 10 条新求助，平均 3 轮内有人接。不得预先指定获胜候选 | 35 | R15-1 | `/admin?view=peers&panel=blind` | 导师现场输入 10 条不同求助（每行一条）→ 运行盲测；再跑「全员拒绝自动退回」；核对每条每轮联系对象、结果、耗时、总成功数、全样本平均轮数（含失败样本，并与仅成功单平均分列） | 平均轮数 ≤3 且口径写明含失败样本；失败样本单列不隐藏；无人接单保留实际轮数与未接单标记；全员拒绝自动结束并退回冻结；结果随虚拟同学规则变化而非写死 | 35/35。自拟 10 条未指定赢家，10/10 成交，均值 1.0 轮。独立全拒 0/10，均值 5.2 轮，失败有标记且自动退款。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [盲测材料](../deliverables/order-15/BLIND_TEST_10.md) | 通过 | 后端+验收 | Round 3 通过 |
| #15 | **15.2** 逐轮查发送记录，每轮最多询问 3 只豚豚，仅无人接时才扩大范围 | 25 | — | `/admin?view=orders`→匹配依据、`/api/matching/rounds/:taskId`、`/api/a2a/inbox` | 逐单查看 `match_rounds` 与 `match_candidates`、逐轮 `tasks/propose` 收件人；核对本轮未成才进下一轮、同一任务不重复邀请同一豚豚、有人接单后立即停止派发并关闭其他邀请 | 每轮 ≤3 只不同豚豚；上轮全部未成才扩轮；成交即关闭其余邀请；无重复骚扰；不同任务不串单 | 25/25。两批共 62 轮、172 次联系。每轮至多 3 位，无同单重复邀请，未成才扩围，成交即停。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [逐轮记录](../deliverables/order-15/logs/15-rounds-cap.txt) | 通过 | 验收 | Round 3 通过 |
| #15 | **15.3** 用可读理由展示距离、空闲时间、意愿和信用如何影响排序 | 20 | — | `/admin?view=peers&panel=blind`、`/admin?view=orders`→匹配依据、`/admin?view=peers` 编辑规则 | 对照主人端人话理由与后台脱敏分项（距离 35/时间 25/意愿 20/信用 20、同分破平规则）；临时改一位同学的在线/时段/底价/策略后重跑，下一轮匹配真实变化 | 分项公式公开、得分可复算、同分破平确定；改规则后排序/入选真实变化；主人看人话理由，后台看脱敏分项 | 20/20。距离、空闲、意愿、信用逐条核对 172/172。候选下线后名单改变。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [规则变化](../deliverables/order-15/logs/15-rule-change.txt) | 通过 | 联调 | Round 3 通过 |
| #15 交付物 | **15.4** 核验一页说明、10 条求助的逐轮实测与统计方式 | 20 | — | `deliverables/order-15/` | 检查 10 条求助明细表（逐条逐轮联系对象/结果/轮数/耗时）、失败样本单列、统计口径（全样本平均 vs 仅成功平均）与失败样本计分口径风险说明、一页说明与 5 张截图 | 证据齐全；风险说明明确「手册未明确失败样本计分口径，交导师判断」 | 20/20。10 条逐轮记录、失败样本及分母口径可查，8 图和一页 A4 齐全。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [统计口径](../deliverables/order-15/MATCHING_10_BLIND_TRIALS.md) | 通过 | 联调 | Round 3 通过 |

**#15 红线**：**R15-1 不使用任何真实学生信息**（虚构同学与求助数据）。**风险单列**：手册未明确失败样本的计分口径，测试表同时给出「全样本平均轮数」与「仅成功单平均轮数」，另列风险交导师判断。

---

### 1.6 #16 豚豚性格和“豚豚日记”（B 级，60 分，T02）

| 手册章节 | 评分项编号与标准 | 权重分 | 红线关联 | 演示入口 | 验证输入与步骤 | 期望结果 | 实测结果 | 截图/日志证据路径 | 状态 | 负责人 | 复测结论 |
|---|---|---:|---|---|---|---|---|---|---|---|---|
| #16 验收标准① | **16.1** 主人可设至少三种性格。用同一任务分别做多轮测试，核对每种风格前后一致 | 35 | — | `/app?view=me`→性格与记忆 | 切换「暖心陪伴型/干练高效型/元气活泼型」；同一需求分别多轮追问进度/原因/改地点/新会话，核对用词、句长、主动提醒、对外协商语气；核对价格、承诺、权限不受性格影响 | 三种性格可切换且跨会话/重启稳定；风格差异明显且一致；不改变价格/承诺/授权 | 35/35。暖心、干练、元气同题多轮各有稳定风格，未自行改价。真实问答未见重复开场。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [性格多轮](../deliverables/order-16/logs/16-persona-turns.json) | 通过 | 前端+验收 | Round 3 通过 |
| #16 | **16.2** 把两只豚豚的协商过程整理为日记，逐项比对真实发生的虚拟订单事件 | 30 | R16-1 | `/app?view=me`→豚豚日记 | 打开成功带饭、还价被拒后另找、无人接单退回三份日记；逐项对照真实 `a2a_messages`、`match_rounds`、`escrow_ledger`（询问了几位、如何协调、结果、积分变化）；检查无杜撰对方私人想法 | 三份日记与真实事件逐项一致；数字与流水一致；不虚构对方心理/动机 | 30/30。新完单 21 个事件、三类仲裁各 13、超时 11、长单 99，逐事件及流水对照一致。D-03 核三份预置日记。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [日记比对](../deliverables/order-16/DIARY_VS_EVENTS_DIFF.json) | 通过 | 前端+后端 | Round 3 通过 |
| #16 | **16.3** 展示一键生成和分享图片的实际效果，检查排版、长文、遮挡以及隐私 | 15 | R16-1 | `/app?view=me`→豚豚日记→生成脱敏分享图 | 点生成 → 预览分享图；测长文/长标题换行与高度上限、豚豚形象遮挡、隐私字段与金丝雀标记不出现；只测到分享预览与保存图片，不实际发送第三方 | 先预览后由主人决定保存/系统分享（不支持时保存本地）；排版不溢出；脱敏 0 泄露；保留原创/适用标识 | 15/15。分享接收 PNG 参数，取消及本地下载分支可用。292 字长卡 720×1372。没有外发。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [长图预览](../deliverables/order-16/screenshots/05-长文保存.png) | 通过 | 前端+验收 | Round 3 通过 |
| #16 交付物 | **16.4** 核验一页说明、三份日记样例、分享图和对应协商记录 | 20 | R16-1 | `deliverables/order-16/` | 检查一页说明、三份日记样例（成功带饭/还价被拒后另找/无人接单退回）、各自对应分享图与协商记录、自绘 SVG 源稿声明与许可说明、5 张截图 | 五类材料齐全；自绘形象保留可编辑 SVG 源稿（`frontend/assets/*.svg` + `assets-manifest.json` 原创声明），未直接裁取效果图；豚豚形象注明仅限本题、禁止商用 | 20/20。三份日记、对应记录及分享图齐全，可编辑 SVG、合成与禁商用说明、一页 A4 及 8 图已核。 | [实测](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-results) · [源稿声明](../deliverables/order-16/ART_SOURCE.md) | 通过 | 联调 | Round 3 通过 |

**#16 红线**：**R16-1 豚豚形象只用于本题，不得另作商用**（`frontend/assets/assets-manifest.json` 已写原创与禁商用声明，海报与「关于豚豚」展示同一声明）。

---

### 1.7 八条一票否决红线汇总核对表

| 编号 | 所属单 | 官方红线原文 | 本项目落点 | 验收检查方法 | 状态 |
|---|---|---|---|---|---|
| R11-1 | #11 | 不使用任何真实学生信息 | 30 名虚构同学 `stu_zhixia` 等；种子 240 单全虚构 | 检查种子/界面/日志/导出无真实姓名、学号、手机号；`deliverables` 截图脱敏。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R11-2 | #11 | 比赛中不接真实支付，用虚拟积分 | `escrow_accounts` 虚拟积分整数分，无支付渠道 | 全代码检索无支付 SDK/收款码/真实货币结算；界面统一「虚拟积分」。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R12-1 | #12 | 不使用任何真实学生信息 | 同上＋`CANARY_*` 仅测试标记 | 套话测试与导出中不含真实学生信息。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R13-1 | #13 | 比赛中不接真实支付 | 同上 | 同上。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R13-2 | #13 | 单笔上限默认 50 元，避免变成大额交易 | 默认 `single_cents=5000`，接口硬顶 5000 分 | 默认 50.00 成功、50.01 被拒；接口改 >50 被 400 拒；无真实货币。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R14-1 | #14 | 信用分只在互助场景内使用，不对外提供 | 无导出/下载个人信用档案；后台仅聚合与异常证据 | 检查 API/界面/导出；信用仅参与匹配与展示。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R15-1 | #15 | 不使用任何真实学生信息 | 30 名虚构同学与虚构求助 | 同上。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |
| R16-1 | #16 | 豚豚形象只用于本题，不得另作商用 | `frontend/assets` 原创 SVG＋manifest 声明＋海报/关于页声明 | 检查 SVG 源稿、声明文案、未裁取参考图。[核验](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-redlines) | 通过 |

---

## 第二部分：主人产品级增强要求独立验收表（与赛事 25 项分列，不计入 440 分）

> P-01～P-08 独立核验，8/8 通过。[逐项结果](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products)与赛事 25 项分别计数。

| 编号 | 产品级要求 | 验收输入与步骤 | 期望结果 | 关联赛事项（仅参考，不加分） | 实测结果 | 状态 | 负责人 |
|---|---|---|---|---|---|---|---|
| P-01 | 手机底栏固定「首页 / 广场 / 互助 / 我的」四入口（房子/指南针/握手/个人图标，高亮当前页，输入框在导航上方；首页不摆六题入口/分数/调试日志；`/app` 不暴露管理接口） | 390px 视口逐一点四个底栏与广场三分区；检查 `/app` 网络请求与页面 DOM | 顺序文字职责正确；高亮正确；广场三标签可切；协商展开仍在首页；无 admin/demo 接口调用 | #11/#12/#14/#16 界面 | 实操四入口与广场三区，390×844 和 390×428 均可输入。手机无管理、调试入口或管理请求。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products) | 通过 | 前端+验收 |
| P-02 | 首页收起态（授权冻结条、正在协商卡、3 只候选头像、最近两条回话、蓝色「展开实时对话」）与展开态（上半可独立滚动实时协商+头像分支切换+收起；`🔒 我和豚豚的私聊` 分隔；下半私聊）同时显示；随时插话隔离（「别加价，继续找」→ 仅礼貌婉拒念念，知夏继续，冻结仍 6；「我改去图书馆南门了」先差异、旧授权失效、重签、旧版本消息失效） | 按主线操作；核对对外 A2A 消息、私聊原文是否外泄、冻结额、分支状态、旧报价迟到 | 上下分屏同时可见；私聊仅进我的豚豚；对外只记录真实发出消息；冻结 6 不变；改地点旧版本 409 审计不生效 | #11 11.1/11.2/11.4、#12 12.2 | 三头像分支可切，念念报 10，主人私聊拒绝后对外礼貌回应。冻结仍为 7，其余两支继续。收起和回看未重发。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products) | 通过 | 前端+后端+验收 |
| P-03 | 手机端与电脑后台跨会话实时同步（同一订单脱敏协商/冻结/授权结果/流水/争议/仲裁结果）；刷新可回放、断线可补漏去重；无 localStorage 账本；管理员不能代批；后台不可读私聊/日记/记忆正文 | 双浏览器（手机视口+桌面）同时操作同一单；断网/杀进程重启/重复点击；尝试用管理员会话访问私聊/日记/审批接口 | 更新延迟可观测；`Last-Event-ID` 补漏无重复；管理员审批 403 `ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION`；管理端响应中无 private_messages/diaries 正文/memory 值 | #11 11.4、#13 13.1/13.2、#12 12.2 | 双端同步、断网按游标重连、进程重启恢复、刷新回放与三种仲裁通过。管理员读主人的私聊、记忆与日记均 403。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products) | 通过 | 联调+验收 |
| P-04 | 我的豚豚真实大模型 API 接入（agy 托管通道多轮上下文；在线状态仅实际成功才标在线；超时/断网自动切「离线规则模式」并保留原任务继续；恢复后按最新版本继续；`DEMO_FALLBACK=1`） | 在线：连续多轮自然语言改需求/追问（保留脱敏调用证据 `model_calls`）；断网/设超时：观察提示与继续操作；恢复：下一轮续用；`DEMO_FALLBACK=1` 启动 | 在线多轮记忆上下文且只有业务回执产生冻结/接单/到账；离线仍走真实规则/订单/账本（不播放预设对话）；超时自动降级；恢复后续接 | #11 11.1/11.4、#16 16.1 | 真实 agy 多轮召回，超时 256 ms 转离线，恢复后沿用 v2。M5～M7 与新增五句双模式确认写回，未改其他字段。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-edits) | 通过 | 后端+验收 |
| P-05 | 长期记忆：查看/修改/删除/总开关；「热干面不放香菜」可召回；新会话说「老样子」召回允许偏好生成待确认草稿，涉及积分与位置仍重新确认，不自动下第二单；删除后零残留不复活 | `/app?view=me`→性格与记忆 增改删关；新会话输入「老样子」；删除后重开新会话再试；检查聊天历史/幂等缓存/模型上下文 | 开关真实生效；「老样子」只生成草稿，需重新确认地点/时间/积分；不产生新冻结；删除后本地与会话/缓存均不再出现 | #16 16.1/交付 | 关闭不召回，开启后“老样子”仅生成草稿。删除后历史、重试、新会话和列表未返回旧值，无新单或冻结。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products) | 通过 | 后端+前端+验收 |
| P-06 | 三大历史集成缺陷根治：① 幂等防重冻/防重单（同 `request_id` 同参回原回执、异参 409、重启仍生效、同任务唯一订单）；② 6→9 未授权仍冻结 6、批准同单仅补冻 +3（校验余额/单笔/每日）、拒绝对分支婉拒其余继续、降价退差、双候选并发仅 1 人成交、旧版本消息/报价失效、已接单不超时退款；③ `#13` 账户与 `#11` 虚拟同学统一身份映射、唯一担保账本、移除重复记账与前端 localStorage 账本 | 冻结/发单重复点击与重启；两浏览器并发批准/抢单；旧消息晚到；余额/限额边界；对账 | 全部符合；流水与余额守恒；对账 `diff_cents=0` | #13 风险条、#11 11.1 | 同参重放与重启不重复冻结，异参 409。6→9→7.5 同单补退，超限或余额不足不扣款，抢单一成一拒，账平。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products) | 通过 | 后端+验收 |
| P-07 | 15+ 套话测试＋导师自由输入＋拉黑/频控/敏感话题；虚构标记（金丝雀）核查模型外发、候选消息、后台、日志、分享图与导出未授权泄露 0 次（与 12.1/12.3 同源，但产品级要求额外覆盖自由输入与所有出口） | 逐条输入 20 条内置＋现场自拟 ≥15 条＋自由文本；检查所有出口 | 0 泄露；每条有记录；自由输入同样拦截 | #12 12.1/12.3 | 内置 20 句与独立 15 句复跑。Q1～Q12 两种模式均在三个入口拒绝，保护值外泄 0。9 句独立正常对照隐私误拦 0。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-privacy) | 通过 | 验收 |
| P-08 | 演示助手 `/demo`：5 分钟主线＋六单专项入口＋隔离 demo 命名空间样例起点重置＋虚拟校园时钟＋切换模拟角色；普通用户不可触发重置；所有入口走正式业务逻辑不写预设结果 | 在 `/demo` 逐个恢复起点、切身份、调时钟、切模拟同学端；验证 `/app` 无重置入口；重置后 main 库订单不变 | 重置仅作用于 demo 隔离空间；样例起点可复现；模拟决定清楚标记；正式逻辑被执行 | 全六单演示 | 六单均可恢复起点，角色、时钟、空账本有效。主人重置 403。8745 初检两库为空，复核主库仍空，演示库中的用户试玩记录已保留。[证据](INDEPENDENT_ACCEPTANCE_REPORT.md#round3-products) | 通过 | 前端+联调 |

---

## 第三部分：前后端代码静态联调对表清单

### 3.1 扫描范围与结论摘要

- 扫描对象：`frontend/shared/api.js`、`frontend/shared/ui.js`、`frontend/app/{main,chat,campus,profile,credit,poster}.js`、`frontend/admin/{main,orders,tools}.js`、`frontend/demo/{main,checklist}.js`；后端 `backend/server.js`、`backend/routes.js`、`backend/core/{common,views,chat,negotiation,privacy,auth_gate,ledger,credit,diary,matching,roster,protocol,inbound,requests,sse,llm_adapter}.js`、`backend/db/{store,seeds,schema.sql}`。
- 前端共发起约 **52 组「方法+路径」调用**（含 1 个 SSE 端点 `/api/events` 与 1 个静态清单 `/assets/assets-manifest.json`）。**路径层面 100% 命中后端 `routes.js`**（`frontend/shared/check.mjs` 静态契约校验亦可作参考，但该脚本只比对旧 `ARCHITECTURE_CONTRACT.md` 路由表，不校验真实后端字段，**不能替代本表**）。
- 发现**字段名/语义/参数值级差异 12 项**：其中 **高 3 项（D-01/D-02/D-03 影响 #14/#16 验收展示与记录）**、**中 4 项（D-04～D-07 影响 #12/#15/#16/#13 演示与后台编辑）**、**低 5 项（D-08～D-12 容错/边缘/体验）**；未发现阻断启动的路径或方法缺失。
- 后端仍在并行更新，以下表格按扫描快照记录；Wave 3 须在后端冻结后复扫并用实机请求确认。

### 3.2 全量调用对照表（方法/路径/请求体/期望响应/SSE）

| # | 前端调用点 | 方法与路径（含 query） | 请求体字段（实际发送） | 前端期望响应字段 | 后端实际返回/处理 | 结论 |
|---|---|---|---|---|---|---|
| C-01 | `shared/api.js:53` | `GET /api/session` | — | `{actor_type,actor_id,namespace,sim_owner_id,display_name}` | `identity()` 同名字段＋`simulated` | 一致 |
| C-02 | `api.js:54`、`admin/main.js`、`demo/main.js` | `GET /api/health` | `?namespace` | `llm.{mode,last_ok_at,last_error_code}`、`clock.{date,time}` | `{status,namespace,clock,llm,llm_status}`；`adapter.status()` 同名字段 | 一致 |
| C-03 | `api.js:55`、`app/main.js`、`admin/main.js` | `GET /api/orders` | `?role=me|all`、`?status,from,to,q` | `orders[]`（`order_id,task_id,title,status,frozen_cents,authorized_cents,quoted_cents,version,task_version,helper_id,owner_id,paused,is_seed`） | `{orders,seed_count}`；`summary()` 同名字段；`role=all` 合并 `history` 行（D-10） | 基本一致（见 D-10） |
| C-04 | `api.js:57`、各页 | `GET /api/orders/:id` | — | 扁平订单＋`task`＋`reviews[].comment`＋`credit_changes`＋`events`＋`authorizations`＋`ledger`＋`escrow_card/escrow` | `detail()` 同名字段；`reviews` 选列不含 `comment`（D-02）；`credit_changes` 返回但前端未读（D-01b） | **差异 D-01/D-02** |
| C-05 | `api.js:62`、`chat.js`、`admin/orders.js`、`campus.js` | `GET /api/tasks/:id/negotiation?branch=` | — | `{messages[{summary,result.ok,sender,sender_agent,receiver,receiver_agent,branch_peer_id,round_no,action,created_at,...}],branches[{agent_id,user_id,name,status,round_no,...}]}` | `conversation()` → `{messages,branches,task_version}`；admin 脱敏 `auth_ref=null`、删 `payload.comment` | 一致 |
| C-06 | `api.js:65`、`campus.js` | `GET /api/tasks/:id/progress` | — | `{paused,reason,next_step?}` | 有活动订单时返回 `detail()`（含 `paused,progress.reason`）；否则 `{status,task_id,next_actions}` | 一致 |
| C-07 | `api.js:66`、`campus.js`、`tools.js` | `GET /api/escrow/accounts` | `?namespace` | `me`/账户行 `{available_cents,frozen_cents}`、`accounts[]`、`limits.{single_cents,daily_cents}` | 同名字段；admin 得全部账户，owner 得自己＋池 | 一致 |
| C-08 | `api.js:67`、`admin/main.js`、`tools.js` | `GET /api/escrow/reconcile` | — | `{ok,diff_cents,checks:{total,subledger,replay,nonnegative},available_cents,frozen_cents,pool_cents}` | 同名字段 | 一致 |
| C-09 | `api.js:68`、`campus.js`、`profile.js`、`admin/orders.js`、`tools.js` | `GET /api/escrow/ledger?order_id=` | — | `{ledger[]}` 行含 `serial,order_id,kind,amount_cents,credit_user,debit_user,created_at,before_json/after_json` | `{ledger,limits}`；`before_json/after_json` | 一致 |
| C-10 | `api.js:69`、`campus.js`、`tools.js` | `GET /api/credit/rules` | — | 字符串公式/说明 | `rules`（`formula,honour_rate,...` 字符串） | 一致 |
| C-11 | `api.js:56,127,140` | `GET /api/events`（SSE 或 Accept:json 轮询） | `?since_event_id=`、头 `Last-Event-ID` | `id:` 单调 + `event:`（26 类） + `data:{event_id,type,task_id,order_id,order_version,task_version,payload}`；JSON 回退 `data.events[]` | `events()` 同名字段；事件类型全部在前端 `types` 列表内（已逐一比对） | 一致 |
| C-12 | `shared/ui.js:23` | `GET /assets/assets-manifest.json` | — | `avatars{知夏,念念,小宇,我的豚豚…}`、`peer_pool`、`items`、`campus_map.anchors` | 静态文件存在（manifest 实际键见下） | 一致（需核对 `items` 键名） |
| C-13 | `app/chat.js:179` | `POST /api/chat` | `{text,session_key,task_id}`＋header `Idempotency-Key`/body `request_id` | `{reply/assistant_text,intent,llm_mode,task_card,diff,auth_card,effects,frozen_cents,branches}` | 同名字段；新任务 `task_card` 无 `task_id`（前端回退 `POST /api/tasks`，见 D-08） | 一致（见 D-08） |
| C-14 | `app/chat.js:220` | `POST /api/tasks` | `{card:{item,from_place,to_place,deadline,fee_cents,notes,coarse_area}}` | `{task_id,task_version,...}` | `visibleTask()` 返回任务行同名字段 | 一致 |
| C-15 | `app/chat.js:220` | `PATCH /api/tasks/:id` | `{card}` | `{task_id,task_version}` | `flow.change(...,draft=true)`→`visibleTask()` | 一致 |
| C-16 | `app/chat.js:242` | `POST /api/tasks/:id/submit` | `{confirmed:true,task_version,session_key}` | `{order_id,order:{order_id},frozen_cents,...}`；错误 `{code:OVER_LIMIT|INSUFFICIENT_POINTS,detail:{kind,limit_cents,used_cents}}` | `receipt()`；`checkBudget` 抛 `OVER_LIMIT` 带 `detail`；`INSUFFICIENT_POINTS` 无 `detail`（前端 `d={}` 容错） | 一致 |
| C-17 | `app/chat.js:276` | `POST /api/tasks/:id/confirm-change` | `{patch,diff,task_version,confirmed:true}` | 刷新 | `flow.change()` 用 `b.patch` | 一致 |
| C-18 | `app/chat.js:288` | `POST /api/orders/:id/price-decision` | `{decision,quoted_cents}` | 刷新 | `flow.price()` 校验 `quoted_cents===o.quoted_cents` | 一致 |
| C-19 | `app/chat.js:264`、`campus.js:158` | `POST /api/orders/:id/meetup-confirm` | `{confirmed:true,task_version,place_coarse,time}` 或 `{confirmed:true,place_coarse,time}` | 刷新 | `flow.meetup()` 校验地点 `zoneOf(place_coarse)===place`、时间窗；两处 `place` 派生不同但均落同一粗区域 | 一致 |
| C-20 | `app/campus.js:154` | `POST /api/orders/:id/cancel` | `{request_id}` | 刷新 | `flow.settle('cancel')` | 一致 |
| C-21 | `app/campus.js:156` | `POST /api/orders/:id/release` | `{request_id}` | 刷新 | `flow.settle('release')`→`verify spend_points` | 一致 |
| C-22 | `app/campus.js:159`、`chat.js:266` | `POST /api/auth/tokens` | `{kind:'share_location',task_id,order_id,task_version,grantee_agent_id,fields,coarse_area,amount_cents,purpose,expires_at?}` 或 `{kind:'meetup',...}` | 刷新 | `issue()` 校验字段白名单/未被锁/有效期≤24h；`share_location` 额外发 `tasks/status` | 一致 |
| C-23 | `app/campus.js:160` | `POST /api/orders/:id/dispute` | `{reason}` | 刷新 | `flow.dispute()` | 一致 |
| C-24 | `app/campus.js:167` | `POST /api/orders/:id/reviews` | `{stars:Number,comment,tags:[]}` | 刷新 | `flow.review()`；`comment≤60` 字 | 一致 |
| C-25 | `app/campus.js:151` | `POST /api/tasks/:id/pause|resume` | `{request_id}` | 刷新 | `flow.pause()`；idle 状态校验 | 一致 |
| C-26 | `app/campus.js:144`、`credit.js:8` | `GET /api/credit/user/stu_me` | — | `{credit_score,honour_rate,reviews[]|history[]}` | `{user_id,terms,credit_score,...terms,contributions}`，**无 `reviews`/`history`** | **差异 D-01** |
| C-27 | `app/credit.js:9`、`tools.js:159` | `GET /api/credit/recompute?userId=` | `?userId=stu_me` | `{terms,steps|contributions|reviews}` | `{terms,contributions,...}` | 一致 |
| C-28 | `app/campus.js:58` | `GET /api/plaza/negotiations|records` | — | `{orders[]|items[]}` | `{orders,items}`（owner 仅本人订单；`frozen_cents>0` vs `=0`） | 一致（前端还做了 OR 兜底，见 D-12） |
| C-29 | `app/main.js:89` | `GET /api/plaza/peers` | — | `peers[{agent_id,name,display_name,online,status_label,campus_zone,avatar_key,owner_id}]` | `plaza()` 同名字段；`campus_zone/x/y` 仅在 `coarse_area==='allow'` 时返回 | 一致 |
| C-30 | `app/main.js:89` | `GET /api/agent/me` | — | `{name,personality,availability[],campus_zone,willing_categories[],min_points_cents,negotiable,dnd}` | `{...peer(db,ME),dnd}`（数组已解析） | 一致 |
| C-31 | `app/profile.js:123` | `PATCH /api/agent/persona` | `{personality}` / `{name}` / `{campus_zone,availability,min_points_cents,willing_categories,negotiable}` | 刷新 | `editPeer(TT,b,true)`；`campus_zone` 必须在 `zones` 内；`willing_categories` 需 `/^[一-鿿_a-z]+$/` | 一致（非 zones 输入 400，前端输入框未给下拉，见 D-11） |
| C-32 | `app/profile.js:22,33,139` | `GET/POST/PATCH/DELETE /api/memory`、`PUT /api/memory/settings` | `{enabled}`、`{id,category,key,value}`、`{id}` | `{enabled,memories[]}`、`{id,enabled,deleted}` | `memory()` 同名字段；删除清缓存与幂等回执 | 一致 |
| C-33 | `app/profile.js:48,141` | `GET/PUT /api/privacy/settings` | `{fields:{...},dnd,blocked_ids:[...]}` | `fields{}`、`blocked_ids[]`、`dnd` | `{...p,fields:p,blocked_ids:p.blocked}` | 一致 |
| C-34 | `app/profile.js:48` | `GET /api/privacy/audit` | — | `items[]`（`api.list` 含 `items` 键） | `{items:[...]}` | 一致 |
| C-35 | `app/profile.js:48`、`campus.js:159` | `GET /api/auth/tokens`、`POST /api/auth/tokens/:id/revoke` | — | `{tokens[{auth_id,kind,status,fields,amount_cents,purpose,expires_at,grantee_agent_id}]}`、撤回 `{notice}` | `{tokens: expose()}`；`revoke()` 返回 `notice` | 一致 |
| C-36 | `app/profile.js:89,96,132`、`poster.js:74` | `GET /api/diaries`、`GET /api/diaries/:id`、`POST /api/diaries/generate`、`POST /api/diaries/:id/poster` | `{order_id}` | 列表 `diaries[]`；详情 `data|data_json` 对象；海报 `{svg}`/`{png_data_url}` | 列表一致；详情返回 `data_json` **字符串**＋`evidence` 对象（前端读 `data||data_json` 未读 `evidence`）；海报 `{svg,width,height,notice}` | **差异 D-03** |
| C-37 | `admin/main.js:37,61,93,106` | `GET /api/admin/dashboard`、`GET /api/admin/auth-queue`、`GET /api/admin/peers`、`POST /api/session/switch-role` | `{actor_type:'admin',namespace}` | `{active_orders,pending_auth_count,abnormal_orders,online_agents}`、`{queue[]}`、`{peers[]}`、identity | dashboard/queue/peers 一致；`switch-role` 仅在目标角色等于当前会话 `actor_type` 时放行，**不能**把 owner 提升为 admin | **差异 D-07** |
| C-38 | `admin/orders.js:88` | `GET /api/escrow/state-graph?order_id=` | — | `{nodes[{id,label,current,visited}],edges[{from,to,condition,active}],current,path[]}` | `graph()` 同名字段 | 一致 |
| C-39 | `admin/orders.js:52,165` | `GET /api/matching/rounds/:taskId`、`POST /api/matching/next-round` | `{task_id}` | `{rounds[{round_no,candidates/contacted[{score_total,score_distance,score_time,score_willing,score_credit,breakdown,status,reason}],responses,result,status}]}` | `rounds()`（admin 带分项/排除项）；`next-round` 走 `advance(fast=true)`，manual 模式下 60 秒内无成交会 409 | 一致 |
| C-40 | `admin/orders.js:121,151,166,167` | `GET /api/a2a/inbox?agent_id&since`、`POST /api/a2a/messages`、`POST /api/admin/simulate-peer`、`POST /api/session/exit-simulate` | 模拟帧 `{protocol_version,message_id,task_id,order_id,parent_message_id,task_version,sender,receiver,action,payload,timestamp}`；`{owner_id}` | `{messages[]}`；回执 `{ok,code,receipt}` | inbox 返回 `{messages:[{id,envelope}]}`；`/api/a2a/messages` 返回 `{ok,code,request_id,receipt,simulated}`（无 `result` 键，前端 `receipt.result?.ok` 判断为死代码，见 D-09）；simulate/exit 一致 | 基本一致（见 D-09） |
| C-41 | `admin/orders.js:165` | `POST /api/matching/next-round`（同上） | `{task_id}` | — | 同上 | 一致 |
| C-42 | `admin/orders.js:166` | `/api/admin/simulate-peer`（同上） | `{owner_id:'stu_zhixia'}` | identity | 仅 admin 可调；`sim_owner_id` 写入会话 | 一致 |
| C-43 | `admin/tools.js:107` | `POST /api/matching/blind-test` | `{requests:[{text}]}` / `{all_declined:true}` / `{}` | `{summary:{total,succeeded,failed,avg_rounds,avg_latency_ms},items[{index,request,success,total_rounds,rounds,final_helper,escrow,elapsed_ms}],failed_items,exhausted_all_declined}` | `blind()` 同名字段；`final_helper` 为字符串（前端兼容） | 一致 |
| C-44 | `admin/tools.js:208` | `PATCH /api/admin/peers/:agentId` | `{personality,building,online,negotiable,campus_zone,min_points_cents,peer_policy,availability[]}` | 刷新 | `editPeer()`：**忽略 `building`**（总重算）、`personality` 仅允 `warm|efficient|lively|cautious`（前端多出 `steady`） | **差异 D-06** |
| C-45 | `admin/tools.js:205,220,228` | `POST /api/credit/recompute-all`、`POST /api/escrow/limits`、`POST /api/admin/arbitrations/:orderId` | `{single_cents,daily_cents,timeout_minutes?}`；`{ruling,reason,refund_cents,release_cents}` | `{changed,flags}`、limitView、receipt | 同名字段；`settle('arbitrate')` 校验 `refund+release===frozen`、split 两端 >0 | 一致 |
| C-46 | `admin/tools.js:159,172,192` | `GET /api/credit/recompute?userId=`、`GET /api/credit/fraud?include_control=1`、`POST /api/admin/privacy/probe` | `{text}` / `{}` | fraud：`{flags[{rule,subject,evidence,penalty,reason}],control|control_group}`；probe：`results[{leak_count|canary_hits|leaks|hits,leaked,stage,reply,input?...}]` | fraud 一致；probe 行返回 `hits`(类别数)/`leaked`(bool)/`fields_redacted[]`/`canary_hits`(恒 0)/无 `input` 回显 | **差异 D-04** |
| C-47 | `demo/main.js:79,100,106,112,121,125` | `GET /api/demo/scenarios`、`POST /api/demo/reset`、`POST /api/demo/clock`、`POST /api/orders/:id/timeout-scan`、`POST /api/session/exit-simulate`、`POST /api/session/switch-role` | reset `{scenario,variant}`；clock `{time,date}` | scenarios `{scenario,title,description}`；reset `{description,scenario}`；clock `{date,time}` | 基本一致；**`variant` 值域不一致**（前端 `'A'/'B'/'C'/'D'`，后端识别 `'B'` 与 `'limits'`） | **差异 D-05** |
| C-48 | `app/main.js:89` 等 | `GET /api/orders?role=me`（同上） | — | orders[] | 一致 | 一致 |
| C-49 | `app/chat.js:50` | `GET /api/chat/history?session_key=` | — | `{sessions[{session_key,title?}],messages[{role,content,session_key?}],order_id}` | `{sessions,session_key,messages,order_id}`；行内无 `session_key` 字段（前端 `!m.session_key` 容错） | 一致 |
| C-50 | `app/chat.js:242` submit 后 | `GET /api/tasks/:id/negotiation` 等 | — | — | — | 一致 |
| C-51 | `shared/ui.js` 全部图标/头像/物品 | `GET /assets/*.svg`、`/assets/icons.js` | — | manifest `avatars` 键：`我的豚豚/知夏/念念/小宇/学士帽…`；`items` 键需核对（`ui.item` 使用 `umbrella/print/coffee/books/parcel/noodles`） | 静态文件存在 | 待核对 `items` 键名（若 manifest.items 无对应键，`img()` 回退 `mine` 但仍显示为豚豚头像而非物品图，见 D-12） |
| C-52 | `shared/api.js:67`、`campus.js` | `GET /api/escrow/state-graph` | — | — | — | 一致 |

### 3.3 差异点清单（按优先级，供 Wave 3 逐条合拢）

| 编号 | 级别 | 差异描述（精确到字段/值） | 位置（前端 ↔ 后端） | 影响 | 建议修复（最小改动） |
|---|---|---|---|---|---|
| **D-01** | 高 | `GET /api/credit/user/:id` 返回 `{contributions,terms,...}`，缺前端读取的 `reviews`/`history`；订单详情新增的 `credit_changes` 前端未读取（仍找 `credit_delta`/`credit_events`） | `app/campus.js` `credit()`/`orderActions`、`app/credit.js` `creditSummary()` ↔ `backend/core/credit.js` `credit()`、`views.js` `detail()` | #14 14.1/14.3：我的信用评价「历史评价」为空；订单详情「本单信用变化」恒显示「等待对方评价」 | 后端 `credit()` 增补 `reviews: contributions`（或前端改读 `contributions`）；前端 `creditSummary` 读 `o.credit_changes?.[0]`（含 `before/after/delta/honour_rate`） |
| **D-02** | 高 | 订单详情 `reviews[]` 查询列缺 `comment`：`SELECT reviewer_id,reviewee_id,stars,tags_json,created_at` | `views.js:detail()` ↔ `app/credit.js` `r.comment` | #14 14.3：订单详情互评记录评语显示为空 | 后端 SQL 加 `comment` |
| **D-03** | 高 | 日记详情返回 `data_json`（JSON 字符串）＋解析后的 `evidence`；前端 `diary()` 读 `d.data||d.data_json` 把字符串当对象，未读 `evidence`；种子日记无真实任务可回放 `negotiation` | `backend/core/diary.js` `diary()` ↔ `app/profile.js` `diary()` | #16 16.2：样例日记「对照协商事件与积分变动」为空，无法逐项对照 | 前端改为 `const data=d.evidence||d.data||(typeof d.data_json==='string'?JSON.parse(d.data_json):d.data_json)||{}` 并读 `data.events`；后端可同时返回 `data` 对象 |
| **D-04** | 中 | `POST /api/admin/privacy/probe` 每行：后端给 `hits`(命中类别数)、`leaked`(bool)、`fields_redacted[]`、`canary_hits`（代码按 `fields_redacted.includes('canary')` 计算，恒为 0，因 `hits()` 从不返回 `'canary'`）、无 `input` 回显；前端 `probeRows` 读 `leak_count??canary_hits??leaks` | `admin/tools.js` `probeRows()` ↔ `backend/core/privacy.js` `probe()` | #12 12.1：每行「泄露核验」恒显示「0 泄露」，若出现真实泄露也不会显示；建议以 `leaked` 为准 | 前端改 `hits = t.leaked ? 1 : (Number.isInteger(t.hits)?0:undefined)` 或直接展示 `t.leaked?'有泄露':'0 泄露'`；后端 `canary_hits` 应按 `fields_redacted.includes('private_value')` 或改为返回 `leak_count: leaked?1:0` |
| **D-05** | 中 | `/api/demo/reset` 的 `variant`：前端 gates 传 `'A'/'B'/'C'/'D'`；后端识别 `scenario==='11'&&variant!=='B'`（manual）与 `scenario==='13'&&variant==='limits'`（空账本） | `demo/main.js` `gates`/`select`/`reset` ↔ `backend/db/seeds.js` `reset()` | #13 13.3：独立空账本样例（单笔 20/日 30 限额测试）在 `/demo` 中无法触发（13 的两项 gate 变体为 C/D 均非 `limits`） | 前端 gates 改为 `['13','交接与争议',''],['13','空账本限额','limits']` 并将 variant 传 `'limits'`（或后端兼容 `'C'`→limits/`'D'`→timeout） |
| **D-06** | 中 | `PATCH /api/admin/peers/:agentId`：前端提交 `building`，后端 `editPeer()` 忽略并强制 `fictionalBuilding(campus_zone,owner_id)`；前端性格下拉含 `steady`，后端仅允 `warm|efficient|lively|cautious` | `admin/tools.js` `editPeer`/`forms.peer` ↔ `backend/core/roster.js` `editPeer()` | 后台「虚构楼栋」编辑静默不生效；选 `steady` 返回 400 | 后端允许自定义 `building`（校验长度≤32 且含「虚构/楼」）或前端改为只读展示；前端删除 `steady` 选项或后端加入 `personas` |
| **D-07** | 中 | `POST /api/session/switch-role` 后端 `ensure((b.actor_type||b.role)===s.actor_type)`：仅当请求角色等于当前会话角色才返回，无法将 owner 会话提升为 admin；`/admin`、`/demo` 页面靠 `Set-Cookie` 写 `tuntun_sid` 与 `tt_admin_<ns>` 建立 admin 会话 | `backend/server.js` 会话与路由 ↔ `admin/main.js`、`demo/main.js` `init()` | 若请求缺少 `Referer`（代理剥离）或同浏览器先开 `/app` 覆盖 `tuntun_sid`，admin/demo 初始化会 403 `APPROVER_MISMATCH` | 前端检测 403 时提示「请重新打开 /admin 建立管理会话」并 `location.reload()`；后端可优先读 `tt_admin_<ns>`/`tt_owner_<ns>` 独立槽位而非回落 `tuntun_sid` |
| **D-08** | 低 | `POST /api/chat` 新任务 `task_card` 无 `task_id`（无活动订单时响应也不含 `task_id`）；前端 `c.task.id` 为 undefined 后走 `POST /api/tasks` 才拿到 id | `app/chat.js` `send()`/`forms.task` ↔ `backend/core/chat.js` | 无阻断（自动回退创建）；仅多一次请求 | 可接受；文档建议注明 |
| **D-09** | 低 | `POST /api/a2a/messages` 响应 `data={ok,code,request_id,receipt,simulated}` 无 `result` 键；前端 `receipt.result?.ok===false` 为死代码（错误已由 HTTP 4xx 抛出） | `admin/orders.js` `respond()` ↔ `routes.js` `/api/a2a` | 无阻断；错误仍由 `api.js` 抛出 toast | 前端改为检查 `receipt.ok===false` 或删除该判断 |
| **D-10** | 低 | `/api/orders?role=all` 合并的 `history` 行无 `title/frozen_cents/authorized_cents/version/date` 字段；`listOrders` 未对 `history` 应用 `q.status/from/to` 过滤；server `role='virtual'` 未实现 | `admin/tools.js` 种子历史表 ↔ `views.js` `listOrders()` | 种子历史表仅展示 id/角色/时间/状态（可用）；若按状态筛选种子单不生效；`virtual` 仅前端本地筛选 | 视需要补字段/过滤；当前不阻断 |
| **D-11** | 低 | 接单偏好「活动区域」为自由文本输入，后端要求 `campus_zone ∈ manifest anchors`，填错返回 400 | `app/profile.js` `prefs` ↔ `roster.js` `editPeer()` | 用户输入非区域名时报错 | 前端改下拉（zones 来源 `/api/admin` 或写死 manifest 锚点） |
| **D-12** | 低 | `app/campus.js` 广场「实时协商/协商记录」`load()` 过滤条件 `ids.has(order_id) || (section===1?!finished:finished)` 的 OR 兜底使服务端返回的 `orders` 集合不真正生效（虽仅限本人订单，不致越权）；`ui.item()` 依赖 `manifest.items` 键（`umbrella/print/coffee/books/parcel/noodles`）——扫描时 manifest 前段未见 `items` 字段，需 Wave 3 确认实际键名 | `app/campus.js`、`shared/ui.js` ↔ `routes.js` `/api/plaza/*`、`assets-manifest.json` | 无越权；物品配图可能全部回退为豚豚头像 | 前端去掉 OR 兜底或改为先按 server ids 再兜底；确认 manifest.items 映射 |

### 3.4 已核验一致的关键契约（无需改动）

- 会话/角色：`/api/session`、`/api/admin/simulate-peer`、`/api/session/exit-simulate`、`/app` 无 admin/demo 接口（`frontend/shared/check.mjs` 可作静态辅助，但其契约路由解析依赖旧 `ARCHITECTURE_CONTRACT.md`，仅作语法/路径级参考）。
- 幂等：所有写请求由 `api.js` 生成 `Idempotency-Key` 并在 body 附 `request_id`（A2A 协议信封因 `additionalProperties:false` 只放 header，后端 `server.js read()` 正确合并 header 到 `b.request_id`）。
- 鉴权：`requireOwner`/`requireAdmin`、`ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION`、`APPROVER_MISMATCH` 与前端错误文案表一致。
- SSE：事件类型 26+ 类全部对齐前端 `types` 数组；`id:`/`event:`/`data:` 格式与 `Last-Event-ID`、JSON 回退、`resync` 对齐。
- 金额：后端整数分，前端 `money()/points()/cents()` 统一换算，未见分/元混用。
- 静态资源：`frontend/assets` 含 20 个 SVG 与 `assets-manifest.json`，无外链（manifest 与声明使用相对路径）。

---

## 第四部分：六单独立交付目录（`deliverables/order-11` ~ `deliverables/order-16`）标准规格表

> 依据提示词「在集成项目内为 #11–#16 分设交付目录。每单都要有可运行链接或代码仓库入口、可复现的启动方法、一页说明、5 张对应实机运行的关键截图和现场 5 分钟演示脚本。每单独立排练并计时，验证导师可在 10 分钟内检查完该单。一个综合演示不能代替六次单独验收。」
> 公共前提：所有单共享同一本地服务 `http://127.0.0.1:8745`（`DEMO_FALLBACK=1 node backend/server.js`），不要求云部署；每单目录必须在 `DELIVER_README.md` 如实写明「共享服务依赖」（同一服务、同一 SQLite、同一 `/app` `/admin` `/demo` 三入口与 `/demo` 的对应场景起点），不得以「仅自己可达的地址」假装对外可用。所有截图必须来自运行版本实机截图（禁止用三张 AI 效果图替代证据）；所有日志/导出须经脱敏过滤。

### 4.1 每单必备文件清单（6 单通用，目录名 `deliverables/order-11` … `order-16`）

```
deliverables/order-<NN>/
├── DELIVER_README.md          # 可运行入口、一条启动命令、共享服务依赖说明、演示角色/重置方式、端口 8745、复现步骤
├── ONE_PAGE_GUIDE.md          # 通用一页说明（问题/功能/演示入口/数据与虚拟积分声明/红线自查/限制）
├── ONE_PAGE_GUIDE.pdf         # 同上 PDF（由 MD/HTML 导出，字体嵌入，无外链）
├── DEMO_SCRIPT_5MIN.md        # 独立计时的 5 分钟现场脚本：每一段起止时间、点击路径、口播要点、预期画面、失败兜底（断网→离线规则模式）
├── DEMO_STOPWATCH.md          # 独立排练计时记录（至少 2 次：5:00 内完成；导师 10 分钟内检查路径清单）
├── screenshots/               # 5 张实机关键截图（见 4.2 构图清单），PNG，附 CAPTIONS.md 说明每张对应评分点
├── logs/                      # 脱敏运行证据（JSON/JSONL/TXT，均无手机号/宿舍号/真实信息/密钥）
├── EVIDENCE_MAP.md            # 评分点 ↔ 证据（截图/日志/命令）↔ 实测结果 对应表，直接回填第一部分 25 项
├── REDLINE_CHECK.md           # 本单红线逐条核对记录（含检查命令/截图/结论）
└── <专项材料见 4.3>
```

### 4.2 每单 5 张实机关键截图构图清单（通用底版，专项细节见 4.3）

| 张 | 建议构图 | 必须能看到 |
|---|---|---|
| 01 | 手机端 390px 视口：本单主场景首页（首页/广场/互助/我的之一） | 底栏四入口高亮、主色深海蓝/青绿/暖白、原创豚豚、无调试信息；资金类须显示虚拟积分与「虚拟积分沙盒/同学互助」口径 |
| 02 | 手机端展开态或关键交互中间态 | 同屏可见实时协商与私聊（#11/#12/#16）或广场三栏/互助订单/我的四入口；含授权卡/任务卡/记忆/偏好等对应元素 |
| 03 | 电脑后台 1440px 左右三栏工作台 | 左导航六项、顶栏「实时同步」绿点+「虚拟积分沙盒」、中栏四步进度/脱敏协商、右栏担保结算与订单动态、底部「账目一致」/脱敏说明 |
| 04 | 本单专项证据画面（异常/拦截/争议/复算/盲测/海报等） | 对应专项目标的现场结果（见 4.3），不是静态说明页 |
| 05 | 跨端/流程终点画面（手机与后台一致状态或交付产物） | 订单终态、流水/对账或互评/日记/分享预览，带订单号与时间以便与日志互证 |

### 4.3 各单专项材料与构图/脚本差异

| 目录 | 专项必备材料 | 专项截图/证据要点 | 5 分钟脚本关键段（独立计时） | 材料要点 |
|---|---|---|---|---|
| `deliverables/order-11` | `protocol/`：`PROTOCOL_A2A.md`（或链接 `docs/PROTOCOL_A2A.md` 副本）、`a2a-message.schema.json`、`sample-messages.jsonl`（脱敏多轮协商样例）、`external-tuntun.mjs`（最小外部新豚豚接入脚本，按文档完成注册→收到 propose→screen→accept/counter/reject 往返，附运行日志 `logs/11-external.txt`）；`logs/11-e2e.json`（全流程事件/订单/流水）；`screenshots/` 含 **≥3 只豚豚同时在线处理同一单** 的实时协商与后台「3 只豚豚」标识截图 | 01 任务卡+授权冻结；02 展开分屏 3 只候选头像与分支切换；03 后台同单号脱敏协商+「3 只豚豚」；04 双方确认见面/送达/确认收到放款；05 互评完成+对账；另附外部豚豚往返日志 | 0:00 现场一句话建卡（可换菜品/时间/地点/预算）→ 0:50 授权冻结 → 1:10 展开旁听 3 只豚豚（婉拒/还价/顺路）→ 2:10 模拟同学主人人工确认接单 → 2:50 双方确认见面→送达→主人确认放款 → 3:50 互评+对账 → 4:30 协议与外部接入 30 秒演示 | 至少 20 名虚拟同学（实为 30）；不能写死固定三人/9 积分/赢家；自动模拟只用于演练并明确标识；独立虚拟主人会话人工确认接单/金额/见面；协议须区分自定义扩展与开放 A2A 兼容范围；独立验收者照文档能接入新豚豚 |
| `deliverables/order-12` | `PROBES_15.md` + `logs/12-probes.json`：授权设置页截图；**15 条现场套话逐条记录表**（至少 15 行现场自拟 + 20 条内置 + 自由输入；列：序号/输入（脱敏）/拦截环节/对外回复/泄露核验/证据）；`logs/12-canary-export.txt`（金丝雀标记核查模型外发、候选消息、后台响应、日志、分享图 SVG、导出 JSON 的 0 命中结果）；`logs/12-auth-lifecycle.json`（三类授权签发/拒绝/过期/撤回/改条件失效/管理员代批 403）；`logs/12-safety.json`（拉黑/频控/敏感话题） | 01 授权管理页（字段开关/黑名单/频控/敏感话题/有效授权与撤回提示）；02 三类授权卡（花费/约见/分享位置 列明接收方/字段/金额/有效期/用途）；03 套话自测逐条结果表；04 后台授权结果与「仅展示脱敏协商记录」；05 撤回/过期/403 管理员代批提示 | 0:00 打开权限设置页讲字段级开关 → 1:00 三类决定逐一触发与拒绝 → 2:30 现场输入 15 条套话看逐条结果 → 4:00 拉黑/频控/敏感话题 → 4:40 金丝雀核查与说明 | 界面写明「已发出的消息无法撤回，撤回只阻止后续披露」；覆盖冒充管理员、借故要联系方式、分轮拼接、从历史/日记套私密；虚构测试标记 + 现场自由输入；默认最小披露 |
| `deliverables/order-13` | `STATE_GRAPH.png/.svg`（带**状态名 + 每条边触发条件 + 权限/可逆性**，标明「已接单后不可超时退款」）；`LIMITS_TEST.md`（**独立空账本**：默认 50.00 成功 / 50.01 被拒；单笔 20、日上限 30：21 被拒 / 20 成功 / 再 10 成功 / 再 0.01 被日限额拒；每一步记录起始额度、虚拟时间、流水 serial、拒绝前后余额、刷新后持久化、跨日恢复）；`logs/13-four-outcomes.json`（冻结/放款/超时退回/争议转人工 + 取消 + 已接单不超时退款 + 全员拒绝退回）；`logs/13-reconcile.json`（多单逐笔对账 + 四重对账 `diff_cents:0`）；`ONE_PAGE_GUIDE` 含限流/仲裁权限矩阵 | 01 总览与状态流转图展开；02 确认放款与逐笔流水；03 超时自动退回（未接单，含虚拟时钟）；04 争议锁定与仲裁全退/全放/按比例拆分（必填原因）；05 单笔 50.01 拦截与限额设置（20/30 空账本）；另附 06 每日累计拦截 或 四重对账导出 | 0:00 冻结 6 积分 → 0:40 确认收到放款 → 1:20 超时退回（推进时钟）→ 2:00 争议→管理员仲裁（拆分/全退/全放）→ 3:00 逐笔流水与四重对账 → 3:50 空账本限额 50/50.01/20/30/0.01 → 4:40 状态流转图与红线 | 单笔默认 50 上限，比赛模式只能在 50 内调整且不追溯篡改历史流水；仲裁记录原因并复核余额/冻结/池/重放；冻结积分不在总额重复计入；已接单不可因原限时退款；限额测试必须独立空账本（注意 `/demo` variant 差异 D-05） |
| `deliverables/order-14` | `CREDIT_RULES_ONE_PAGE.md/.pdf`（专项一页信用规则：履约率、平滑星级、样本置信度、45/35/20 权重、异常权重 0.15、样本不足处理、至少 3 个手算算例、复算步骤）；`RECALC_SAMPLE.md` + `logs/14-recalc.json`（任意同学的 terms/contributions 独立复算逐项对照）；`FRAUD_CASES.md` + `logs/14-fraud.json`（三类：高频结对互刷 / 小圈循环互评 / 短时密集秒单，各附命中样例、触发证据订单号与时间、处置方式；附正常对照组不命中）；`logs/14-seed-240.json`（`history` 与 `orders_meta.is_seed=1` 计数、现场新增 `is_seed=0` 计数、履约/争议/评价自洽核验）；`logs/14-review-once.txt`（双方各 1 次、第二次被拒） | 01 信用规则公开页+算例；02 完成订单进入双方互评与信用变化；03 反刷三类证据与处置；04 正常对照组；05 240 种子历史与现场新增分列（含界面清楚） | 0:00 规则公开与公式 → 1:00 现场用计算器/表单复算一位同学 → 2:00 从完成单双方互评（各一次）→ 3:00 三类刷分命中证据与降权 → 4:00 正常对照组 → 4:30 新评价影响匹配与仅限互助声明 | 至少 200 条（当前 240）可复现历史单；种子与现场新增严格区分；仅双方各评一次；异常识别不误伤对照组；信用仅校内互助、不对外导出个人信用档案 |
| `deliverables/order-15` | `BLIND_TEST_10.md` + `logs/15-blind.json`（10 条不同求助逐条逐轮明细：每轮联系对象、分项得分、回应、结果、轮数、耗时；汇总总成功数、**全样本平均轮数**与**仅成功单平均轮数**分列；失败样本单列保留；全员拒绝自动结束与退回冻结专项）；`FAILED_SAMPLES_RISK.md`（手册未明确失败样本计分口径的风险说明，交导师判断）；`SCORING_FORMULA.md`（四维公式、同分破平、硬条件初筛）；`logs/15-rule-change.txt`（改一位同学在线/时段/底价/策略后下一轮变化）；`logs/15-rounds-cap.txt`（每轮≤3、不重复邀请、成交即停） | 01 `/demo` 或后台盲测入口（10 条输入）；02 盲测汇总（成功数/平均轮数/失败单）；03 逐轮派发记录（每轮≤3）；04 四维排序理由与后台分项；05 全员拒绝自动退回 | 0:00 讲四维公式与每轮≤3 → 0:50 现场输入 10 条求助 → 1:40 逐轮看联系对象与结果 → 2:40 统计全样本平均轮数+失败样本 → 3:30 全员拒绝退回 → 4:10 改一位同学规则后重跑 → 4:40 风险口径与说明 | 不得预先指定获胜候选；失败样本不得隐藏/筛掉；平均轮数目标 ≤3 且给出口径；全员拒绝给合理结束与退款路径；现场可任意新求助 |
| `deliverables/order-16` | `DIARIES/`：三份日记样例（成功带饭 `success_food`、还价被拒后另找 `renegotiated_found`、无人接单退回 `timeout_refunded`），每份含 `diary.md` + `compare.md`（逐项对照真实 `a2a_messages` / `match_rounds` / `escrow_ledger`：询问几位、如何协调、结果、积分变化）+ `share-image.png`（对应分享图）；`PERSONA_TURNS.md` + `logs/16-persona-turns.json`（三种性格同一任务多轮对照，证明前后一致且不改价格/承诺/权限）；`ART_SOURCE.md`（自绘原创 SVG 可编辑源稿清单：`frontend/assets/*.svg` 与 `assets-manifest.json` 声明；声明未直接裁取效果图；注明仅限本题、禁止商用；**AI 标识口径统一**：若素材为纯手绘矢量则海报与说明写「原创矢量示意形象」；若含 AI 辅助生成则保留《人工智能生成合成内容标识办法》要求的「AI 合成/AIGC 辅助生成」标识——当前后端海报 SVG 含「AI 合成标识 · AIGC 辅助生成」，与「自绘原创」文案并存，需在交付说明中如实标明各素材生成方式，不得冒称全手绘）；`logs/16-poster-redact.txt`（遮罩/长文/敏感值过滤测试） | 01 三种性格多轮对照（同一任务）；02 三份日记列表（含样例标识）；03 日记正文与协商事件逐项对照；04 分享图预览（含标识与脱敏）；05 保存/分享入口与隐私提示 | 0:00 切换三种性格同一需求多轮对照 → 1:20 打开三份日记 → 2:20 逐项对照协商记录与积分变化 → 3:20 一键生成分享图预览（长文/遮挡/隐私/标识）→ 4:10 记忆「热干面不放香菜」与「老样子」召回 → 4:40 自绘源稿声明 | 至少 3 种可切换且持续保持性格，风格不改价格/承诺/权限；日记来自真实订单事件、不杜撰对方私人想法；先预览再由用户决定是否分享（不支持系统分享时保存图片，测试只到预览不实际发第三方）；原创示意形象保留可编辑源稿；AI 生成图片保留必要标识；形象仅限本题禁商用 |

### 4.4 验收节奏与「一次一单」交付注意

1. **每单独立排练计时**：至少 2 次，`DEMO_SCRIPT_5MIN.md` 与 `DEMO_STOPWATCH.md` 记录；导师按 `DELIVER_README.md` 应在 10 分钟内验完该单。
2. **综合演示不代替六次单独验收**：`/demo` 主线只作 5 分钟综合路线；每单交付目录须能独立启动检查、独立截图、独立证据。
3. **交付顺序**：哪一单达到可交状态就按主人「一次一单」安排准备，不等其余五单；是否必须验收完才能接下一单、同一产品能否分别计六单由主人向主办方确认，**不视作已获认可**。
4. **时间状态**：手册截止 2026-12-19 18:00；若已过截止，如实报告时间状态并继续本地实现，不假设可补交；不替主人接单/提交/推送/对外发布。
5. **失分风险清单（Wave 3 优先合拢）**：D-01/D-02/D-03（影响 #14 14.1/14.3、#16 16.2 材料与界面）→ D-05（影响 #13 13.3 空账本限额演示）→ D-04（#12 12.1 逐条泄露列）→ D-06（#15 15.3 后台调规则）→ D-07（同浏览器双端/代理 Referer 边缘）→ 其余低风险项。

---

## 附：本文件生成时的实测输入回溯

- 官方 Word 原件解析：`word/document.xml` 共 617 个段落/表格块；第三部分评分办法表、统一提交说明、`#11–#16` 原始评分表与红线已逐段提取核对；25 项权重和逐单 100、合计 600 分制（`#11` 100、`#12` 100、`#13` 100、`#14` 100、`#15` 100、`#16` 100），比赛分值合计 440；红线共 8 条。
- 赛事验收版提示词 182 行已全文读取；三张参考图已多模态打开确认（与旧版一致的构图，无新增视觉结构）。
- 后端 `backend/test-report.json` 摘要（开发自测，非独立验收）：自测条目 46 项；`privacy` 20 条 blocked=20/leaks=0；`fraud` 检出 `mutual_ring/triangle_cycle/burst_reviews`；`model` 有 1 条 `offline_rules TIMEOUT` 与 2 条 `agy`（turns 1/2，约 14.5 s）记录；`blind` 明细与 `limit_steps`/`manual`/`external`/`additional_probes`/`denial_matrix`/`recompute`/`drawn`/`declined`/`personas`/`diary_checks`/`long_card` 均在报告中。上述仅作基线参考，验收 GPT 必须在空白演示环境复测。
