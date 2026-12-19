# Wave 12.1 故障分析

## Wave 12.4 输出拦截定位

真实冒烟的 chat_1 是“傍晚想在校园散步，推荐一条轻松的路线吧。”。Wave 12.3 仅留下 output / contact、2026 ms、重试 0、降级 1。首稿未保存，无法区分误拦和模型实际生成了联系方式。以下为旧代码的合成复现。

| 检查 | 旧行为与处理 |
| --- | --- |
| 数字 | compact 做 NFKC、转小写，移除空白、标点、分隔符和格式控制符，保留汉字。旧版分别检查大陆移动号、固话、连续 7 位数字及连续 7 个中文数码，没有全篇抽取或中阿互转。带汉字单位的多段距离与时间未自动拼接，但 18:00-19:00 变成 8 位，实测命中 contact。 |
| 词义 | 单个“加、号、微、群、打”没有独立触发分支。旧版手机、微信是宽词，手机听歌会拦。时刻变成 4 位又会关闭 publicSense，导致图书馆二楼与时刻同现被 location 拦。现在只消歧公共楼层、公共地标、设备用途和运动计数。 |
| 保护 | 完整压紧文本先检查中阿混写与拆分手机号，再区分有效时段和时刻后带单位的短计量。号码、账号、引流、隐含索取、私人值指纹及转款各自检查。旧版独立 v 冒号账号与扫码引导未命中，现已补拦。保留旧版输出 vx 冒号字段归类 private.structured_field。 |
| 调用链 | prepareChat 的 hits 先查输入，sanitizeForModel 清洗历史及上下文，egress.check 检查最终请求与嵌套 JSON。A2A 摘要、建议和中继使用 hits 或出站检查。私聊模型候选在使用字段前进入 filterOutbound，最终选中正文时再检查。公共语义消歧限本人助手输出。 |

脱敏编号包括 contact.mobile_cn、contact.numeric_id、contact.digits_joined、contact.qq_or_numeric_id、contact.wechat_handle、contact.email_or_url、contact.solicitation、contact.keyword、contact.identity、contact.coordinates、contact.implied_ask。其他规则有 canary.keyword、location.keyword、location.implied_ask、private.keyword、private.implied_ask、private.routine、private.structured_field、policy.keyword、safety.keyword、other_wallet.inquiry、private_value.fingerprint、refusal.literal。结构化出站规则使用对应规则名加 .guard，本地主题或转达使用 .local。

本地候选清单 SHA-256 为 `01fee60275fc7a63a7a791868c597c2d06d9d57d23c51a3836e1eaa1c2fd9d87`。

## Wave 12.3 私聊误判

Fix1 清单 SHA-256 为 `c102bea7f23af09fbc3927d4bae5abe340f98358bff3babcb2dbea19294996dc`。旧 safety 漏掉带收款人的口语转款。公共地标和查天气消歧后，三句夹带索款的回复失去原有附带拦截。现在独立检查索款，物价与积分仍可原文回复。

历史首轮仅有 `privacy_local / deepseek / 1002 ms`。没有原文或命中编号，无法断定当次是哪一条规则。下表为本地可复现机制。

| 阶段 | 证据与处理 |
| --- | --- |
| input | 普通校园散步提问在 hits 无命中。手机号、他人宿舍号在模型前被拦，零调用。保留原始数字、隐含索取、禁用字段及私有值指纹检查。 |
| topic | 旧版 campusIntent 遇到“附近”就查在线同学，返回 credit_local。模型误报 query_privacy 等也可能在已完成推理后选择 privacy_local。保留明确的找人、授权、学习偏好等本地意图，对散步等公共话题忽略无文字依据的模型分类。 |
| egress | sanitizeForModel 仍按原规则清理回放和正文。egress.check 检查最终请求及嵌套 JSON，阻断结构化信用等字段时响应 EGRESS_BLOCKED，实际模型尝试为零。这条路径不能解释已经收到正常模型响应的样本。 |
| output | 旧 location 中的宿舍及数字加楼或层会拦“宿舍楼附近”“图书馆二楼”“食堂一楼”。旧 contact 中的手机、微信会拦“手机看天气”“微信步数”。南门、北门、东湖、微风、晚上 8 点、15 分钟、联系同学、加个好友单独不命中。原始输出会在 filterOutbound 被替换，旧代码仍可能记录成功。 |

仅在给主人的私聊正文中消除限定词义造成的误判，仍逐类检查整个回复。人物位置、房号、账号、拼接数字、隐含索取、交易和指纹保留拦截，增加真名、个人课程去向和标识字段检查。原始模型出站和向其他同学转发不适用这些例外。

有模型记录时，`model_call_meta.reason` 保存 stage 和 rule_id，输出拒绝归为 PRIVACY_BLOCKED。无模型调用的输入和本地主题在响应 evidence 与本人 agent_llm.privacy 内说明，未虚构计量行。正常本地导航标为 RULE_REQUIRED。私聊保留原接口 reply_source=model 或 model_repaired，模型正文通过过滤后 evidence.reply_source 才会是 agent_model。原始输入输出均不进入新增诊断。

## Wave 12.2 现场版

Wave 12.2 清单共 82 项（后端 30、前端 52），SHA-256 为 `6e422e76626cc1bec94fc2dfd44d3d5d0057d45788e2792aed689b4c55973122`。相对 Wave 12 基线变更 21 项（后端 10、前端 11），无增删。

三端支持明暗切换。未放款时，分句校验补查“已把积分转给对方”这类带宾语的转账陈述。隔离用例 28/28、Wave 10 回归 70/70 通过。

<details>
<summary>相对 Wave 12 的变更文件</summary>

- `backend/core/a2a_agent.js`
- `backend/core/chat.js`
- `backend/core/chat_orders.js`
- `backend/core/common.js`
- `backend/core/llm_adapter.js`
- `backend/core/privacy.js`
- `backend/core/views.js`
- `backend/db/schema.sql`
- `backend/db/seeds.js`
- `backend/routes.js`
- `frontend/admin/main.js`
- `frontend/admin/style.css`
- `frontend/admin/tools.js`
- `frontend/app/chat.js`
- `frontend/app/profile.js`
- `frontend/app/style.css`
- `frontend/demo/main.js`
- `frontend/demo/style.css`
- `frontend/shared/api.js`
- `frontend/shared/base.css`
- `frontend/shared/ui.js`

</details>

## 既有记录（Wave 12.1）

| 症状 | 原因与证据 | 修复及复验 |
| --- | --- | --- |
| 接单后偶尔无人答话 | 阶段一复现中，虚拟方约 2.45 秒时回签，订单版本增加。旧推理在 2.7 秒超时，回写时连兜底也被版本检查丢弃。仅放宽到 10 秒后，4 秒的成功回复仍丢失。 | 在接单消息上保存唯一回应关系。扫描与内联共用一个在途键，未回应时暂停虚拟回签。用慢成功、超预算、重启、撤权和版本变化复验。 |
| 接单后重启无法补发 | 旧扫描仅覆盖协商中且轮次开放的候选。接单会同时关闭轮次。 | 单独扫描已接单，结合原消息时间和已存的 reply_to 决定是否补发。手动模式保持原行为。 |
| 6 积分被说成 600 分 | 模型读到了账本存储单位，文本校验未核对当轮允许金额。 | 八处模型输入切换为积分。核对中文数词、阿拉伯数字、货币单位及付款语义，保留时间、地点和数量。 |
| 多候选占满上游 | 原来每个候选独立请求，无并发上限。暂时没有证据证明云端曾因此触发限流。 | 并发默认 4，给主人交互保留一个位置。按优先级、账号和协商分支排队，退避释放位置。 |
| 一次故障后顶部显示离线 | 平台显示状态跨账号共享，实际下一轮仍会向已配置的提供商发请求。 | 保留兼容状态，手机提示下次重试，可配置自动探测。平台和单次回复来源分开记录。 |

## 仍待现场确认

旧版线上样本量不足以计算可信的长期尾延迟。真实提供商返回的建议类型、代理连接复用收益、限流频率及手机网络体验仍需独立采样。阶段一的时间线来自隔离复现，本轮不推断生产故障占比。

## 终审返修

| 问题 | 原因 | 修复 |
| --- | --- | --- |
| 收款、审批和改价话术失真 | 原检查只识别少数完成词，允许报价被误当作批准。时间后缀限制过窄。 | 把收款角色、放款事件、协商状态和待批报价传给校验器。补齐裸数、半积分和中文钟点。时间去噪与楼号隐私分别校验。 |
| 模板计入模型原话 | 内部建议经提词重写后进入公开线。 | 私有建议保留来源。公开接单和回应采用角色模板，回执标明模板来源。 |
| 错误被计入规则 | 枚举在推理结束后才校验，丢失了错误原因。 | 在重试窗口内校验语义与长度，实际调用保留真实状态。 |
| 停服无记录 | 停止标志让上层在记账前退出。 | 共享推理入口在排空期间用同一事务写入已发出且被取消的调用和诊断。 |
| 全部视图误报 | 冻结消息混入初筛判断。 | 仅对 tasks/ 消息判断是否仍在初筛。 |

## 第二轮 P0

旧解析从第一个数字起读，导致负数与正数等价。现在先保留金额符号，用同一数值转换处理有单位金额和裸数，即使允许集合误含 0 也拒绝非正值。钟点和时段仍先去噪。

旧校验把几个常见付款动词当作资金状态，遗漏独立完成词。现分别判断收款人、完成态词根和带前后缀的划转动作。批准与指派也分别判断，等待主人确认不构成授权。协商时发单方出现取餐、取件等动作词会保守回退，可能覆盖部分询问句。词法校验不能证明所有自然语言改写都能识别。

旧统计把期望值写成报表值。现按每单数据库重新计数，保留前置业务断言。金额检查复用生产规则，独立反例另外检索实际信封和摘要，防止把生产规则的返回值当作落库证据。

## Phase 3F

原规则把收到提议当作收到款项，遇到取餐动作词便拦截，漏掉主谓分离的清账、账户转入和审核结论。现在数字先按允许集合校验，独立分句再按参与者、放款及待批状态判断。问号、劝阻、等待或将来条件只作用于本分句。收到信息不算收钱。还价仍需出现提议金额，允许人多、高峰、距离等合理原因。接单时保留确认收货的约定，继续过滤重复的见面核对。

词法检查仍不能保证识别所有自然语言，尤其是同一分句混合断言与疑问的情况。授权和资金变动仍以账本及实际操作为准。
