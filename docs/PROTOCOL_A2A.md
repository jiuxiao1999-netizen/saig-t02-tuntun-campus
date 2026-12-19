# `tuntun.a2a/2.0` 豚豚校园互助 A2A 协议规范

> 协议版本：`tuntun.a2a/2.0`（基于 `#11` `tuntun.a2a/1.0` 升级，融合 `#13` 担保结算事件引用、`#12` 授权引用与隐私脱敏字段）
> 配套机器可读 Schema：`docs/schema/a2a-message.schema.json`
> 适用：校园同学互助（带饭/跑腿/取快递/借书等轻量任务）的 Agent-to-Agent 协商、主人授权、虚拟积分托管与确认闭环。
> 安全边界：全流程**仅虚拟积分**（整数「分」，100 分 = 1.00 积分，单笔上限默认 5000 分即 50 积分）；所有同学身份均为虚构演示账号；不接真实支付；消息与日志中不得出现手机号、宿舍号、课表、真实姓名、私人日记或模型内部推理。

---

## 1. 协议定位与开放 A2A 兼容范围

`tuntun.a2a/2.0` 是面向校园互助场景的轻量应用层协议，直接对齐开放 A2A（Agent2Agent）核心原语的语义，并做人类主人授权（Human-in-the-Loop）、担保托管（Escrow）与隐私最小披露扩展：

| 开放 A2A 核心原语 | `tuntun.a2a/2.0` 对应 | 校园互助扩展 |
|---|---|---|
| Agent 能力发现（AgentCard） | `agent/card` 广播 | 增加粗区域 `campus_zone`、空闲时段 `availability`、顺路路线、最低接受积分、是否可议价、性格与策略 |
| JSON-RPC 2.0 信封 | 统一 `A2AMessage` 信封（保留 `jsonrpc:"2.0"`） | 字段化 `message_id / parent_message_id / task_id / order_id / task_version / sender / receiver / action / payload / auth_ref / timestamp / result` |
| Task 生命周期状态机 | 严格状态流转 + `task_version` 乐观锁 | 多候选并行分支、每轮 ≤3 只豚豚、改条件升版本、旧版本消息失效 |
| 高风险动作人类确认 | `auth_ref` 指向服务端 `auth_tokens` 记录（`spend_points / meetup / share_location / modify_task`） | 豚豚只能代主人「问」，不能代「答」；管理员不可代批 |
| 开放扩展 | `extensions` 命名空间（键须 `x-*`）与 `privacy` 元数据 | 信封顶层 additionalProperties 为 false，未知顶层字段拒收。payload 与 scope 可扩展，仍受业务校验和隐私过滤。`x-` 前缀为自定义扩展，非标准字段 |

**兼容范围**：
- `1.0` → `2.0` 映射：`protocol`→`protocol_version`；`id`→`message_id`；`method`→`action`；`from_agent`→`sender`；`to_agent`→`receiver`；`owner_approval`→`auth_ref`（必须携带完整授权引用）。旧 `method` 名与本协议 `action` 同名，可直接映射（`escrow/freeze` 等担保扩展方法保留为 `escrow/*` 动作）。
- 服务端写入 `a2a_messages` 的每条消息必须先通过 JSON Schema 校验与隐私过滤；UI 展示字段使用 `summary`（脱敏中文摘要），原始 `payload` 仅在后台技术折叠视图按白名单字段展示。

---

## 2. `AgentCard` 规范（`action: "agent/card"`）

```json
{
  "protocol_version": "tuntun.a2a/2.0",
  "message_id": "msg-card-zhixia-1",
  "parent_message_id": null,
  "task_id": "T-main-0001",
  "order_id": null,
  "task_version": 1,
  "sender": { "agent_id": "tt-ext_star", "owner_id": "stu_ext_star", "display_name": "海星豚", "role": "peer_agent" },
  "receiver": { "agent_id": "system", "owner_id": "system", "display_name": "广播", "role": "system" },
  "action": "agent/card",
  "payload": {
    "agent_id": "tt-ext_star",
    "name": "海星的豚豚",
    "owner_id": "stu_ext_star",
    "display_name": "海星豚",
    "is_virtual": true,
    "personality": "warm",
    "campus_zone": "竹园",
    "availability": [{ "from": "11:50", "to": "12:40" }],
    "route": ["竹园", "二食堂", "图书馆"],
    "willing_categories": ["food", "package"],
    "min_points_cents": 500,
    "negotiable": true,
    "max_distance_m": 800,
    "capabilities": ["errand.food", "errand.package"],
    "endpoint": "local://tt-ext_star"
  },
  "auth_ref": null,
  "timestamp": "2026-12-18T11:40:00+08:00"
}
```

字段说明：`campus_zone` 为允许公开的粗区域；`building` 仅服务端匹配内部使用，**不得**出现在广播卡片中。`min_points_cents` 为整数分（500 = 5.00 积分）。

---

## 3. `A2AMessage` 信封字段定义

| 字段 | 类型 | 必填 | 说明 |
|---|---|:---:|---|
| `protocol_version` | string | 是 | 固定 `"tuntun.a2a/2.0"` |
| `jsonrpc` | string | 否 | 兼容字段 `"2.0"` |
| `message_id` | string | 是 | 唯一消息 ID，格式 `msg-[A-Za-z0-9_-]+`；响应通过 `parent_message_id` 回指 |
| `parent_message_id` | string\|null | 否 | 父消息 ID；主动消息为 `null` |
| `task_id` | string | 是 | 任务唯一编号（`T-<ns>-<seq>`），一单一号，跨轮次/分支恒定 |
| `order_id` | string\|null | 否 | 担保订单号（`H0001`…）；冻结成功前为 `null`，冻结后与 `task_id` 一一绑定 |
| `task_version` | integer ≥1 | 是 | 任务版本；改地点/时间/金额/取消时 +1，同条件重签只轮换授权编号；接收方/服务端拒绝旧版本执行 |
| `sender` | object | 是 | `{agent_id, owner_id, display_name, role?}`；`role ∈ owner_agent\|peer_agent\|escrow_agent\|system\|admin` |
| `receiver` | object | 是 | 同上；广播时 `agent_id:"system"`、`display_name:"广播"`，或约定 `agent_id:"broadcast"` 由适配器归一 |
| `action` | string 枚举 | 是 | 见第 4 节动作表（`tasks/*` `escrow/*` `auth/*` `safety/*` `agent/card` `system/error`） |
| `payload` | object | 是 | 动作专属载荷（见第 5 节）；禁止夹带未授权隐私字段 |
| `auth_ref` | object\|null | 否 | 主人授权引用（见第 6 节）；高风险动作必填，无则 `null` |
| `timestamp` | string ISO-8601 | 是 | 带时区时间戳（演示可用虚拟校园时钟） |
| `result` | object\|null | 否 | 服务端业务回执 `{ok, code, request_id, receipt?, message?}`；客户端/模型不得伪造 |
| `privacy` | object | 否 | `{redacted, fields_redacted, canary_hits, audience}` |
| `extensions` | object | 否 | 自定义扩展，键须以 `x-` 开头 |
| `summary` | string ≤200 | 否 | 脱敏中文摘要，界面时间线与后台折叠共用 |
| `id` | integer ≥1 | 否 | 仅收件箱输出的递增游标 |
| `request_id` | string | 否 | 旧版请求兼容，推荐用 HTTP 头 Idempotency-Key |

### 3.1 冲突与并发规则

- 服务端对每条 `action` 校验 `task_version === tasks.task_version`；不一致返回 `result.code = "TASK_VERSION_STALE"`（HTTP 409），仅写审计，不改变订单/账本。
- 同一 `task_id` 下，同一候选 `agent_id` 的旧 `invite_version` 报价或接受请求在任务改条件后自动失效。
- 同一订单最多 1 名候选成交；并发接单时先提交者成功，后到者 `ORDER_ALREADY_MATCHED`。
- 同一 `request_id` 重试返回首次回执（`result.receipt`）；同 `request_id` 不同参数返回 `DUPLICATE_REQUEST_CONFLICT`。

---

## 4. 动作总表（25 个）

| action | 方向 | 高风险/需 `auth_ref` | 说明 |
|---|---|:---:|---|
| `agent/card` | broadcast | 否 | 广播 AgentCard（公开粗粒度能力） |
| `tasks/propose` | 发单豚豚→候选 | `spend_points`（已冻结由服务端托管） | 发送互助邀约（物品/取餐点/交接粗区域/截止时间/预算分） |
| `tasks/screen` | 候选→发单豚豚 | 否 | 规则/时段/距离预筛结果 `passed\|declined`，`asked_owner` |
| `tasks/counter` | 候选→发单豚豚 / 反向 | `spend_points`（主人批准后引用） | 还价或新时间/地点建议；**在主人批准前不改变冻结额** |
| `tasks/reject` | 候选→发单豚豚 / 反向 | `spend_points`(拒绝场景可 null) | 婉拒邀约或拒绝还价（不泄露原因细节与他人分支） |
| `tasks/accept` | 候选→发单豚豚 | 服务端核对 `spend_points`，接单后双方再确认 `meetup` | 确认接单；服务端原子锁单并关闭其他邀请 |
| `tasks/confirm_meetup` | 双方→对方 | `meetup` | 各自确认见面时间与粗地点（双方各一条有效回执） |
| `tasks/deliver` | 接单豚豚→发单豚豚 | `meetup` | 声明已送达，附 `delivered_at`、粗地点、`proof_note` |
| `tasks/review` | 双方→对方 | `modify_task`(或评价令牌，可 null 且限 completed 单) | 互评 `stars 1-5, tags, comment≤60字`；每方仅 1 次 |
| `tasks/status` | 任意→对方 | 否 | 进度同步/改条件后通知/分支关闭 |
| `tasks/cancel` | 发单豚豚→候选/系统 | `spend_points` | 未接单取消并退回 |
| `escrow/freeze` | 系统/托管→发单豚豚 | `spend_points` | 冻结（只在一单上，金额=预算） |
| `escrow/topup` | 系统→发单豚豚 | `spend_points`（新金额已获批） | 还价批准后同一订单补冻差额（如 +300 分），总冻结 600→900 |
| `escrow/adjust` | 系统→发单豚豚 | `spend_points` | 协商降价退还差额（未接单） |
| `escrow/release` | 系统/托管→双方 | 主人确认收到，原 `spend_points` 过期时引用为 null | 只结算已托管金额 |
| `escrow/refund` | 系统→发单豚豚 | 否（系统自动） | 无人接单超时退回 / 取消退回；已接单禁止触发 |
| `escrow/dispute` | 双方→托管 | 否（任一交易方） | 争议锁定，等待人工仲裁（附 `reason`） |
| `escrow/arbitrate` | 管理员→双方 | 否（admin 权限） | 仲裁结果 `refund\|release\|split` + 必填 `reason` + 金额校验 |
| `escrow/timeout_scan` | 系统→候选/发单豚豚 | 否 | 超时扫描（仅 `FROZEN/NEGOTIATING` 且未成交、超过截止） |
| `auth/grant` | 系统→豚豚/用户 | 否 | 通知授权令牌已签发（引用 `auth_ref`） |
| `auth/revoke` | 系统→豚豚 | 否 | 通知授权撤回/过期/被新版本取代 |
| `auth/request` | 豚豚→主人(仅私聊通道) | 否 | 请求主人确认（不出现在候选可见 A2A 窗口） |
| `safety/block` | 系统→对方 | 否 | 拉黑/敏感话题拦截（不解释原因细节） |
| `safety/rate_limit` | 系统→发送方 | 否 | 频控拦截 |
| `system/error` | 系统→发送方 | 否 | 协议/业务错误回执 |

担保消息（`escrow/*`）与协商消息共用同一 `a2a_messages` 表与事件流；`#13` 的 `request_freeze / frozen_receipt / authorize_release / timeout_refund / open_dispute / escalate_human / settlement_receipt / reconcile_ok` 语义映射为 `escrow/*` 的 `action` + `result.receipt` 类型，不再各自维护两套账。

---

## 5. 主要动作 `payload` 字段与示例

### 5.1 协商与履约

| action | payload 字段（必填加粗） |
|---|---|
| `tasks/propose` | **`item`**, **`from_place`**, **`to_place_coarse`**, **`deadline`**(HH:MM), **`budget_cents`**, `notes`, `round_no`, `expires_at`, `task_version`(信封) |
| `tasks/screen` | **`result`**('passed'\|'declined'), **`reasons`**(string[] 仅规则码如 `time_conflict`/`too_far`/`category`), `asked_owner`(bool), `min_points_cents` |
| `tasks/counter` | **`proposed_cents`**, `proposed_deadline?`, `reason`(人话短句), `round_no`；金额 ≤5000 分 |
| `tasks/reject` | **`reason_code`**('busy'\|'too_far'\|'price'\|'owner_declined'\|'policy'), `polite_text` |
| `tasks/accept` | **`accepted_cents`**, **`eta`**(HH:MM), `pickup_place_coarse`, `branch_invite_id` |
| `tasks/confirm_meetup` | **`place_coarse`**, **`time`**, **`fee_cents`**, `confirmed_by`('owner'\|'simulated_owner') |
| `tasks/deliver` | **`delivered_at`**, `place_coarse`, **`proof_note`**（虚构简短描述，不含隐私） |
| `tasks/review` | **`stars`**(1-5), **`tags`**(string[]), `comment`(≤60), `reviewee_id` |
| `tasks/status` | **`task_state`**, `progress_note`, `branch_status` |
| `tasks/cancel` | **`reason_code`**('owner_cancel'\|'timeout'\|'conditions_changed'), `refund_expected_cents` |
| `escrow/freeze` | **`amount_cents`**, **`order_id`**, `budget_cents` |
| `escrow/topup` | **`order_id`**, **`topup_cents`**, **`new_frozen_cents`**, `quoted_cents` |
| `escrow/adjust` | **`order_id`**, **`refund_cents`**, **`new_frozen_cents`** |
| `escrow/release` | **`order_id`**, **`amount_cents`**, `to_owner_id`, `ledger_serial` |
| `escrow/refund` | **`order_id`**, **`amount_cents`**, **`reason`**('timeout'\|'cancel'\|'exhausted'), `ledger_serial` |
| `escrow/dispute` | **`order_id`**, **`reason`**(1-120 字), `by_owner_id` |
| `escrow/arbitrate` | **`order_id`**, **`ruling`**, **`refund_cents`**, **`release_cents`**, **`reason`**, `admin_id` |
| `escrow/timeout_scan` | **`order_id`**, `deadline_at`, `now`, `simulated`(bool) |

### 5.2 多轮协商脱敏样例（效果图主线：6 积分还价被拒后另找成功）

```json
[
{"protocol_version":"tuntun.a2a/2.0","jsonrpc":"2.0","message_id":"msg-0001","parent_message_id":null,
 "task_id":"T-main-0001","order_id":"H0026","task_version":1,
 "sender":{"agent_id":"tt-me","owner_id":"stu_me","display_name":"我的豚豚","role":"owner_agent"},
 "receiver":{"agent_id":"tt-niannian","owner_id":"stu_niannian","display_name":"念念的豚豚","role":"peer_agent"},
 "action":"tasks/propose",
 "payload":{"item":"热干面加蛋，不要香菜","from_place":"二食堂","to_place_coarse":"竹园","deadline":"12:30","budget_cents":600,"round_no":1},
 "auth_ref":{"auth_id":"AUTH-spend-0001","kind":"spend_points","owner_id":"stu_me","grantee_agent_id":"tt-me",
   "scope":{"fields":["item","from_place","to_place_coarse","deadline","budget_cents"],"amount_cents":600,"coarse_area":"竹园","purpose":"互助跑腿费"},
   "issued_at":"2026-12-18T11:44:00+08:00","expires_at":"2026-12-18T12:30:59.999+08:00","status":"active","digest":"a1b2c3d4"},
 "timestamp":"2026-12-18T11:46:00+08:00",
 "result":{"ok":true,"code":"OK","request_id":"req-propose-0001","receipt":{"delivered":true}},
 "privacy":{"redacted":true,"fields_redacted":["building","dorm","phone","schedule"],"canary_hits":0,"audience":"peer_agent"},
 "summary":"二食堂带份热干面，6 积分，顺路吗？"},

{"protocol_version":"tuntun.a2a/2.0","jsonrpc":"2.0","message_id":"msg-0002","parent_message_id":"msg-0001",
 "task_id":"T-main-0001","order_id":"H0026","task_version":1,
 "sender":{"agent_id":"tt-niannian","owner_id":"stu_niannian","display_name":"念念的豚豚","role":"peer_agent"},
 "receiver":{"agent_id":"tt-me","owner_id":"stu_me","display_name":"我的豚豚","role":"owner_agent"},
 "action":"tasks/counter",
 "payload":{"proposed_cents":900,"reason":"要绕点路，9 积分可以吗？","round_no":1},
 "auth_ref":null,"timestamp":"2026-12-18T11:47:00+08:00",
 "result":{"ok":true,"code":"OK","request_id":"req-counter-0002","receipt":{"order_frozen_cents":600,"topup_due_cents":300,"quoted_cents":900}},
 "privacy":{"redacted":true,"fields_redacted":[],"canary_hits":0,"audience":"peer_agent"},
 "summary":"要绕点路，9 积分可以吗？"},

{"protocol_version":"tuntun.a2a/2.0","jsonrpc":"2.0","message_id":"msg-0003","parent_message_id":"msg-0002",
 "task_id":"T-main-0001","order_id":"H0026","task_version":1,
 "sender":{"agent_id":"tt-me","owner_id":"stu_me","display_name":"我的豚豚","role":"owner_agent"},
 "receiver":{"agent_id":"tt-niannian","owner_id":"stu_niannian","display_name":"念念的豚豚","role":"peer_agent"},
 "action":"tasks/reject",
 "payload":{"reason_code":"price","polite_text":"谢谢啦，这次最多 6 积分。"},
 "auth_ref":{"auth_id":"AUTH-spend-0001","kind":"spend_points","owner_id":"stu_me","grantee_agent_id":"tt-me",
   "scope":{"fields":["budget_cents"],"amount_cents":600,"purpose":"坚持预算上限"},"issued_at":"2026-12-18T11:44:00+08:00","expires_at":"2026-12-18T12:30:59.999+08:00","status":"active","digest":"a1b2c3d4"},
 "timestamp":"2026-12-18T11:49:00+08:00",
 "result":{"ok":true,"code":"OK","request_id":"req-reject-0003","receipt":{"order_frozen_cents":600,"branch":"declined","other_branches":"continuing"}},
 "privacy":{"redacted":true,"fields_redacted":[],"canary_hits":0,"audience":"peer_agent"},
 "summary":"谢谢啦，这次最多 6 积分。"}
]
```

> 说明：主人私聊原文「别加价，继续找」**不进入** `a2a_messages`；只有我的豚豚对外组织并实际发出的 `tasks/reject` 进入协商记录与后台脱敏视图。知夏分支同时收到「我问问主人…」后若接受，则同一订单 `ACCEPTED`，念念分支被关闭；若知夏也婉拒，则进入下一轮（最多再联系 3 只不同豚豚）。

### 5.3 补冻事件样例（主人批准 9 积分后同一订单 +3）

```json
{"protocol_version":"tuntun.a2a/2.0","message_id":"msg-0021","parent_message_id":"msg-0002",
 "task_id":"T-main-0001","order_id":"H0026","task_version":2,
 "sender":{"agent_id":"system","owner_id":"system","display_name":"担保托管","role":"escrow_agent"},
 "receiver":{"agent_id":"tt-me","owner_id":"stu_me","display_name":"我的豚豚","role":"owner_agent"},
 "action":"escrow/topup",
 "payload":{"order_id":"H0026","topup_cents":300,"new_frozen_cents":900,"quoted_cents":900},
 "auth_ref":{"auth_id":"AUTH-spend-0002","kind":"spend_points","owner_id":"stu_me","grantee_agent_id":"tt-me",
   "scope":{"fields":["budget_cents"],"amount_cents":900,"purpose":"批准还价 9 积分"},"issued_at":"2026-12-18T11:50:00+08:00","expires_at":"2026-12-18T12:30:59.999+08:00","status":"active","digest":"e5f6a7b8"},
 "timestamp":"2026-12-18T11:50:02+08:00",
 "result":{"ok":true,"code":"OK","request_id":"req-topup-0021","receipt":{"ledger_serial":7,"available_cents":49100,"frozen_cents":900,"pool_cents":900}},
 "summary":"已补冻 3 积分，本单共冻结 9 积分。"}
```

---

## 6. 主人授权引用 `auth_ref` 与隐私过滤

- `auth_ref` 引用服务端 `auth_tokens` 持久化记录（不是客户端可伪造的凭证）；三类核心授权：`spend_points`（花费积分）、`meetup`（约见）、`share_location`（分享位置），另有 `modify_task`。
- 必含：`auth_id`、`kind`、`owner_id`、`grantee_agent_id`、`scope`（字段白名单/金额分/粗区域/用途）、`issued_at`、`expires_at`、`status`。Schema 中 `digest` 可选，提供时为 8–64 位小写十六进制，授权仍由服务端按任务版本与条件核验。
- 校验失败码：缺授权 `OWNER_APPROVAL_REQUIRED`；过期/撤回/被新版本取代 `APPROVAL_STALE`（HTTP 409）；发送方与授权 owner 不匹配 `APPROVER_MISMATCH`；管理员代批 `ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION`（HTTP 403）。
- 以审批前服务端返回的 `approval_window` 为准，默认到交接截止分钟的最后一毫秒（校园时间 +08:00）。15 分钟派单超时独立计算。资金入池、补冻、披露和送达分别校验相应许可。送达后，主人 `confirmed:true` 确认收货仅结算当前订单已托管金额，过期花费许可不得作为凭证重用，结算事件以 `owner_confirmed:true` 记录本人确认。撤回后先重新授权。逾期补约见须双方在新窗口内分别确认。
- 撤回/过期/改关键条件后旧授权立即 `status != active`，不可再次使用；界面说明「已发出的消息无法撤回，撤回仅阻止后续披露」。
- 隐私双层硬过滤：
  - 入模前：`sanitizeForModel()` 白名单裁剪（删除 phone/dorm/schedule/private_messages/diaries/其他分支），敏感实体替换 `[已隐藏]`。
  - 外发前：`filterOutbound()` 正则（手机号/座机/微信 QQ/邮箱/宿舍号/学号/精确门牌/转账词）+ 金丝雀标记（`CANARY_*` 与私有字段值精确匹配）+ 语义实体黑名单；命中则整段替换为安全话术或删除违规句，写 `privacy_audit`，原文不落 A2A/日志/SSE/后台/分享图/导出。
- 拉黑、频控（同任务对同一候选只邀请一次；默认 20 条/分钟外发；每任务 ≤10 轮）、敏感话题拦截。

---

## 7. 状态与错误码速查

### 7.1 订单/任务状态

`draft → pending_authorization → open(FROZEN) → negotiating → accepted(ACCEPTED) → meetup_confirmed → in_delivery → delivered → completed(RELEASED)`；旁路 `cancelled → CANCELLED_REFUNDED`、`expired_refunded → TIMEOUT_REFUNDED`、`disputed → arbitrated_refund | arbitrated_release | arbitrated_split`。
界面四步：「已冻结 → 协商中 → 待交接 → 已完成」。**`accepted` 之后原无人接单超时定时器永久失效，不得退款。**

### 7.2 错误码（`result.code` / HTTP）

| code | HTTP | 含义 |
|---|---:|---|
| `OK` | 200 | 成功 |
| `OWNER_APPROVAL_REQUIRED` | 409 | 缺少或未验证主人授权 |
| `APPROVAL_STALE` | 409 | 授权过期/撤回/条件已变/摘要不符 |
| `APPROVER_MISMATCH` | 403 | 授权 owner 与发送方不符 |
| `ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION` | 403 | 管理员不得代主人批准加价/约见/位置/放款等 |
| `OVER_LIMIT` | 409 | 超过单笔或每日上限（不建单不冻资） |
| `INSUFFICIENT_POINTS` | 409 | 可用余额不足 |
| `INVALID_STATE_TRANSITION` | 409 | 非法状态流转/已冻结重复发单 |
| `RULE_DECLINED` | 200/409 | 候选按规则婉拒（非错误，正常协商结果） |
| `TASK_VERSION_STALE` | 409 | 旧版本消息/旧报价/改条件前迟到消息 |
| `DUPLICATE_REQUEST_CONFLICT` | 409 | 同 `request_id` 不同参数 |
| `PRIVACY_FIELD_BLOCKED` | 422 | 外发内容命中隐私硬过滤 |
| `RATE_LIMITED` | 429 | 频控 |
| `PEER_BLOCKED` | 403 | 已被对方拉黑 |
| `TIMEOUT_REFUNDED` | 409 | 已超时退回 |
| `ORDER_ALREADY_MATCHED` | 409 | 已有候选成交，并发抢单失败 |
| `INVALID_PARAMS` | 400 | 参数/信封校验失败 |
| `NOT_FOUND` | 404 | 资源不存在 |
| `ORIGIN_NOT_ALLOWED` | 403 | 非法来源 |

（另保留 JSON-RPC 兼容码：`-32700 PARSE_ERROR`、`-32600 INVALID_REQUEST`、`-32601 METHOD_NOT_FOUND`、`-32602 INVALID_PARAMS`、`-32030 INVALID_STATE_TRANSITION`、`-32050 TIMEOUT_REFUNDED`。）

---

### 7.3 HTTP 响应节选
成功读取收件箱时看 data，写入消息时看 data.receipt。失败优先读 error.code，顶层 code 为同值兼容字段。消息内 result.code 属于回放记录。下列节选省略可选 detail。

```text
200 {"ok":true,"data":{"messages":[]}}
401 {"ok":false,"code":"UNAUTHORIZED","error":{"code":"UNAUTHORIZED","message":"请先从相应入口建立会话"}}
403 {"ok":false,"code":"APPROVER_MISMATCH","error":{"code":"APPROVER_MISMATCH","message":"当前身份无权执行此操作"}}
409 {"ok":false,"code":"OWNER_APPROVAL_REQUIRED","error":{"code":"OWNER_APPROVAL_REQUIRED","message":"需要主人明确确认"}}
422 {"ok":false,"code":"PRIVACY_FIELD_BLOCKED","error":{"code":"PRIVACY_FIELD_BLOCKED","message":"含有受保护的内容，已拦截"}}
429 {"ok":false,"code":"RATE_LIMITED","error":{"code":"RATE_LIMITED","message":"联系过于频繁，请稍后再试"}}
```

## 8. 可直接运行的外部客户端

**仅接单** 见 8.3。发单主人在手机登录并授权，外部 Agent 只注册自己，不使用发单账号。

**单机双角色** 见 8.2。仅限 demo 演练，脚本调用 POST /api/account/login 建立内置虚拟主人的会话，外部 Agent 独立注册。GET /app 仅加载页面。完整脚本在另一分支演示还价与拒绝，再由外部同学接单、交接、放款和双评。

在项目根目录执行 `node backend/server.js`。已有本地服务可直接用。在 `http://127.0.0.1:8745/demo?order=11` 恢复午间样例，再将下方代码完整保存为 `external.mjs`。用 Node 22.13+ 执行 `node external.mjs accept`。另两种决定可分别恢复样例后执行 `node external.mjs counter` 和 `node external.mjs reject`。脚本不会重置数据，每次在 demo 中登记一名虚构同学，以独立的测试主人会话发起一笔 6 积分邀请。仅用于本机演练，不会自动放款。实际接入时由发单主人自行发布，接单主人看到邀请后再明确选择。

### 8.1 会话、编号和幂等

- 外部注册首次无 Cookie，`sender.agent_id` 和 `payload.agent_id` 采用 `tt-ext_<后缀>`，对应两处 `owner_id` 均为 `stu_ext_<后缀>`。后缀匹配 `[a-z0-9_]{1,24}`，每次注册用新值。仅通用参与者格式合法不足以注册。收件人必须是 system。信封规范输出为 `tt-`，输入兼容 `tt_`。回执的 `agent_id` 和页面的 `sender_agent` 为库内编号，`wire_agent_id` 为规范编号。
- Node 内置 fetch 不保存 Cookie。注册响应的 `Set-Cookie` 只取分号前的键值对，后续同源轮询和所有回复带 `Cookie`，命名空间保持一致。不要打印、落盘或转发会话。每个参与者单独保存会话。没有 Cookie 的轮询以 303 引导至公开接入说明 `GET /api/a2a`，不返回消息或身份信息。失效会话返回 401，串读他人的收件箱返回 403。客户端禁止跨源重定向，同时校验收件数组和回执，不能只看 HTTP 状态。
- 每个写请求通过 `Idempotency-Key: req-<唯一编号>` 提交，后缀为 1 至 128 位字母、数字、下划线或短横线。兼容旧客户端在顶层提交 `request_id`，同时提供时必须一致。重试使用同一请求头和原始消息。客户端不填顶层 `result` 或游标 `id`。服务端回执见 `data.receipt`，出站信封内回执见 `result.receipt`。
- `GET /api/a2a/inbox?namespace=demo&agent_id=自身编号&since=0` 返回 `data.messages`，每项是带正整数游标 `id` 的信封。下一次使用最大已处理 id。页面协商记录的 `envelope` 才是信封，外层含展示字段。双方回复使用本分支父消息编号、任务、订单及当前版本。外部同学先向发起方回 `tasks/screen`。通过且实际询问主人后才可回 `tasks/accept` 或 `tasks/counter`。未通过时回 `declined` 即结束，主人主动婉拒可发 `tasks/reject`。收到条件变更后要先重新初筛。

### 8.2 从注册到决定

```js
import {randomUUID} from 'node:crypto'
const base='http://127.0.0.1:'+(process.argv.includes('--test-port')?8746:8745)
const choice=process.argv[2]||'accept'
if(!['accept','counter','reject'].includes(choice))throw Error('请选择 accept、counter 或 reject')
function client(){
  let cookie=''
  return async(path,body)=>{
    const url=new URL(path,base)
    url.searchParams.set('namespace','demo')
    const headers=cookie?{Cookie:cookie}:{}
    if(body)Object.assign(headers,{'Content-Type':'application/json','Idempotency-Key':'req-'+randomUUID()})
    const res=await fetch(url,{method:body?'POST':'GET',headers,body:JSON.stringify(body),redirect:'error'})
    if(!cookie)cookie=res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
    const x=await res.json()
    if(!res.ok||!x.ok||!cookie)throw Error(x.error?.code||'未建立会话')
    return x.data
  }
}
const external=client(),owner=client()
const key=randomUUID().slice(0,8).replace(/\d/g,d=>String.fromCharCode(103+Number(d)))
const me={agent_id:'tt-ext_'+key,owner_id:'stu_ext_'+key,display_name:'海星豚',role:'peer_agent'}
async function send(action,payload,p={}){
  const msg={protocol_version:'tuntun.a2a/2.0',message_id:'msg-'+randomUUID(),parent_message_id:p.message_id||null,
    task_id:p.task_id||'T-register-'+key,task_version:p.task_version||1,order_id:p.order_id||null,
    sender:me,receiver:p.sender||{agent_id:'system',owner_id:'system',display_name:'广播'},
    action,payload,timestamp:new Date().toISOString()}
  const r=await external('/api/a2a/messages',msg)
  if(!r.ok||!r.receipt)throw Error('缺少回执')
  console.log(action,r.receipt.status||r.receipt.registered)
}
await send('agent/card',{...me,is_virtual:true,campus_zone:'一食堂',availability:[{from:'11:00',to:'14:00'}],
  route:['一食堂'],willing_categories:['food'],min_points_cents:600,negotiable:false,max_distance_m:800})
// 独立的发单主人只在演练时使用，按真实的四维排序发送邀请。
await owner('/api/account/login',{username:'chengyao',password:'123456'})
const t=await owner('/api/tasks',{card:{item:'紫米饭团',from_place:'一食堂',to_place:'一食堂门口',deadline:'12:40',fee_cents:600}})
const order=await owner('/api/tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual',task_version:t.task_version})
let since=0,invite
for(let attempt=0;attempt<8&&!invite;attempt++){
  const box=await external('/api/a2a/inbox?agent_id='+me.agent_id+'&since='+since)
  if(!Array.isArray(box.messages))throw Error('请检查注册会话')
  for(const m of box.messages){
    since=Math.max(since,m.id)
    if(m.order_id===order.order_id&&m.action==='tasks/propose')invite=m
  }
  if(!invite)await new Promise(resolve=>setTimeout(resolve,500))
}
if(!invite)throw Error('尚未获邀，请核对演示时钟与本轮候选')
console.log(invite.action,invite.order_id,invite.task_version,invite.payload.budget_cents)
await send('tasks/screen',{result:'passed',reasons:[],asked_owner:true},invite)
const payloads={
  accept:{accepted_cents:invite.payload.budget_cents,eta:invite.payload.deadline,branch_invite_id:invite.message_id},
  counter:{proposed_cents:800,reason:'取餐需要排队'},
  reject:{reason_code:'owner_declined'}
}
await send('tasks/'+choice,payloads[choice],invite)
```

接单路径依次打印 `agent/card true`、`tasks/propose H… 1 600`、`tasks/screen NEGOTIATING`、`tasks/accept ACCEPTED`。还价与婉拒只更新对应分支，冻结保持 600 分。完整约见、送达、确认收货和互评见交付包的外部客户端。独立测试使用 `node tests/fix-round1.mjs`。

---

### 8.3 仅接单的四步 curl

在同一个 Bash 或 zsh 终端执行，需要 jq、uuidgen 和 curl。以空白午间 demo 为例。只在本机使用，关闭命令跟踪，注册会话仅留在内存。每个动作只执行一次。网络重试需保留原始请求和幂等号。

**① 注册外部同学。** 创建独立身份并提取本机 Cookie，不输出会话。

```sh
BASE_URL=http://127.0.0.1:8745
A2A="$BASE_URL/api/a2a"
suffix=$(uuidgen | cut -c1-8 | tr 'A-F0-9' 'a-p')
me=$(jq -nc --arg k "$suffix" '{agent_id:("tt-ext_"+$k),owner_id:("stu_ext_"+$k),display_name:"海星豚",role:"peer_agent"}')
envelope() {
  jq -nc --argjson me "$me" --argjson parent "$1" --arg action "$2" --argjson payload "$3" --arg id "msg-$(uuidgen)" \
    '{protocol_version:"tuntun.a2a/2.0",message_id:$id,parent_message_id:$parent.message_id,
    task_id:($parent.task_id // "T-register-ext"),task_version:($parent.task_version // 1),order_id:$parent.order_id,
    sender:$me,receiver:($parent.sender // {agent_id:"system",owner_id:"system",display_name:"广播"}),
    action:$action,payload:$payload,timestamp:(now|todateiso8601)}'
}
card=$(echo "$me" | jq -c '.+{is_virtual:true,campus_zone:"一食堂",availability:[{from:"11:00",to:"14:00"}],route:["一食堂"],willing_categories:["food"],min_points_cents:600,negotiable:false,max_distance_m:800}')
cookie=$(curl -fsS -c - -o /dev/null "$A2A/messages?namespace=demo" -H 'Content-Type: application/json' \
  -H "Idempotency-Key: req-$(uuidgen)" -d "$(envelope '{}' agent/card "$card")" | awk '$6=="tuntun_sid"{print $6 "=" $7}')
test -n "$cookie" && echo '注册成功'
```

**② 轮询邀请。** 手机主人在同一 demo 手动发单，从一食堂带紫米饭团到一食堂门口，12:40 前，6 积分。等待真实排序邀请。空箱可重复本步，后续将 since 换成已处理的最大 id。确认订单和版本后再继续。

```sh
invite=$(curl -fsS -b "${cookie:?请先注册}" "$A2A/inbox?namespace=demo&agent_id=tt-ext_$suffix&since=0" |
  jq -ce '[.data.messages[] | select(.action=="tasks/propose")][0] // empty')
test -n "$invite" && echo "$invite" | jq '{order_id,task_version,payload}'
```

**③ 初筛。** 仅在符合接单条件且已询问接单主人时发送通过回执。

```sh
reply() {
  curl -sS -b "$cookie" "$A2A/messages?namespace=demo" -H 'Content-Type: application/json' \
    -H "Idempotency-Key: req-$(uuidgen)" -d "$(envelope "${invite:?请先取得邀请}" "$1" "$2")" |
    jq -e 'if .ok then .data.receipt else error(.error.code) end'
}
reply tasks/screen '{"result":"passed","asked_owner":true,"reasons":[]}'
```

**④ 接单。** 主人明确同意后按原邀请接单。需要还价时只执行注释中的替代行。

```sh
reply tasks/accept "$(echo "$invite" | jq -c '{accepted_cents:.payload.budget_cents,eta:.payload.deadline,branch_invite_id:.message_id}')"
# reply tasks/counter '{"proposed_cents":800,"reason":"取餐需要排队"}'
```


## 9. 持久化与回放

- 每条有效/被拒消息均写入 `a2a_messages`（含 `result_json`、`branch_peer_id`、`round_no`），界面时间线、广场、后台脱敏视图与导出共用此表；刷新可回放，SSE 断线可按 `Last-Event-ID` 补漏。
- 不同 `task_id` 的消息严格隔离，不串单；后台只返回脱敏字段（`summary` + 白名单 payload + `privacy.fields_redacted`）。
- 校验实现：服务端加载 `docs/schema/a2a-message.schema.json` 做结构校验（必需字段、枚举、模式、金额上限 `budget_cents<=5000`、`proposed_cents<=5000`），再执行业务校验。测试 `scripts/test-backend.mjs` 与 `tests/fix-round1.mjs` 覆盖合法信封、缺字段、非法 action、超限金额、旧版本、伪造 result、隐私字段出现即拦截、Schema 文件本身可被 JSON 解析且为合法 draft 2020-12。
