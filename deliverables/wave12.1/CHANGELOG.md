# Wave 12.1 变更记录

## Wave 12.4 本地候选

- 仅变更 backend/core 下的 privacy.js、egress.js、chat.js、llm_adapter.js。相对 Wave 12 的 24 项业务差量见 HOT_UPDATE_GUIDE.md，运行路径仍为后端 30、前端 52。
- 私聊、本人状态、旁表原因与冒烟失败诊断增加 sub_rule_id。模型计量原表仍为九列，未改变数据库结构。对诊断对象的严格相等断言同步增加字段，保留全部原字段、来源、拦截与计数要求。
- 普通聊天及任务聊天均增加禁止提供通信号码、社交账号、邮件、群聊编号、外站网址和扫码引导的约束。使用等义分类描述，避免指令本身触发出站保护。
- 历史真实验收记录保留。未发布，原 HTTPS、Caddy 和生产数据库保持原状。

本地候选清单 SHA-256 为 `01fee60275fc7a63a7a791868c597c2d06d9d57d23c51a3836e1eaa1c2fd9d87`。

## Wave 12.3 本地候选

- 修复公共散步、路线、食堂、自习及天气回复的误判。新增输入、主题、出站、输出四阶段诊断，原计量表仍为九列。Fix1 补拦私下转款、线下收付与红包索取。专项覆盖 20 条普通模型回复和 29 条敏感输出。
- iOS 默认打开 HTTPS 站点 `tuntun.wcy0926lzy.com` 的 /app，去掉任意 HTTP 放行。前端保持同源，SSE 实际路径 /api/events，二维码随当前站点生成。
- 独立冒烟使用空目录、专用路径、三轮私聊、一次隐私探测和三单双评对账。仅回环干跑，真实上游待授权。
- 运行清单 82 项，摘要 `c102bea7f23af09fbc3927d4bae5abe340f98358bff3babcb2dbea19294996dc`。相对 Wave 12 变更 24 项，完整清单及 HTTPS 保护见 HOT_UPDATE_GUIDE.md。无线上发布。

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

| 范围 | 行为 |
| --- | --- |
| backend/core/llm_adapter.js | 聊天、辅助和协商分预算。显式旧值继续作为聊天与辅助默认值，并封顶所有用途。协商每轮最多两次，支持秒数和日期形式的限流等待、实时撤销、连接复用、优先级与账号轮转。聊天重试和模型别名发现沿用原条件。 |
| backend/core/a2a_agent.js | 接单回应先于虚拟回签，按接单消息去重。补发前和落库时核对授权、双方、任务版本和账目。保留已婉拒候选不再退场、自动回评和真人亲签。新增四种人格的协商表达及当轮金额校验。 |
| backend/core/common.js、chat.js、chat_orders.js、privacy.js | 积分与整数存储单位互转。候选预算、最低价、授权上限、对方报价、履约预算、邀请费、钱包冻结及任务费仅在模型视图改为积分。保留餐品配料与独立调味要求。 |
| backend/db/schema.sql、seeds.js | 幂等新增 model_call_meta，演示复位一并清理。原 model_calls 仍九列。账本和协议整数金额保持原样。 |
| backend/core/views.js、backend/routes.js、frontend/shared/api.js | 仅相关会话可见分支活动。管理端增加模型统计接口。同步补充 docs/ARCHITECTURE_CONTRACT.md 供前端契约检查。 |
| frontend/app/chat.js、style.css | 协商室单行状态随推送、连接与快照更新。主人输入仍可用。 |
| frontend/admin/main.js、tools.js | 工作台展示推理时延、排队时延、故障数、重试恢复和最近脱敏记录。 |

## 测试变动

- tests/wave10-acceptance.mjs 第 236 行由泛查数字 800 改成解出模型请求后校验 offered_points 为 8。其余原断言保留。
- 额外发现 scripts/test-backend.mjs 第 1114 行固定要求模型收到 frozen_cents 为 600，导致两种后端套件均中止。改为严格深比较钱包只包含 frozen_points 为 6，旧字段残留也会失败。
- 新增 tests/wave12_1-comprehensive.mjs 和 tests/wave12_1-real-deepseek-smoke.mjs。后者须单独授权，未将模型桩结果当作真实上游结果。

## 第一轮返修

- 第一轮运行差量限于 backend/core/a2a_agent.js、backend/core/llm_adapter.js 和 frontend/app/chat.js。
- 公开协议的 x-decision-source 记录决策来源。协议构造器已有回执入口，使用 result.receipt.prose_source 标明 template_redacted，符合 Schema 对 receipt 的开放属性约束。诊断 reply_source 同步单列该类型。未改协议构造器或 Schema。
- 综合套件增加独立终审反例、时间正例、来源、停服与全部视图验证。按实际消息累计检查量和违规量。

## 第二轮返修

- 运行文件仅 backend/core/a2a_agent.js。保留符号并拒绝非正金额，按收付款角色、阶段和待批报价拦截不实结算、审批与取送指令，保留等待确认语义。
- tests/wave12_1-comprehensive.mjs 回放 16 条原例及 8 条变体，从 SQLite 逐单取得评价、账差、回应顺序，按消息顺序重建当时的金额上下文。
- 热更清单 82 项。第二轮与 Wave 12 基线相差 15 项。

## Phase 3F

Phase 3F 只有 backend/core/a2a_agent.js 的运行摘要改变。分句核对收付、账户、审批和派工，区分协商信息和款项，允许有条件的收货确认及校园排队还价理由。新增真实订单回放，原有测试及金额约束保留。
