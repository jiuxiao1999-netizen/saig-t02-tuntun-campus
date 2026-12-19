# Wave 12.5 本地隐私专项复核 · 2026-12-19

本地代码已更新，隔离模拟通过。浏览器回归未完成，真实 DeepSeek 待远端隔离验收。本轮未登录生产或发布。

## 变更和依据

- 12.3 和 12.4 首轮输出分别被 contact、location.keyword 拦截。未保存线上原文，无法还原具体词。旧版合成普通样本有 56 条误拦，诊断开关本身也会影响判定。
- backend/core/privacy.js 第 132 行起按受众区分本机助手与严格外发。识别公共楼层、设备用途、条件句及公共步道，保留完整文本的敏感值、指纹、组合数字与隐含请求检测。诊断只观察结果，位置类别进一步区分住宅、建筑与行踪。仍采用确定性规则，未覆盖的表达可能触发保护。
- backend/core/llm_adapter.js 第 11 行按隐私类别改写同一系统消息，保留原截止时间与尝试上限，重试不携带违规原文。
- backend/core/chat.js 历史中不能外发的助手句改用本地占位，成功恢复后清除当前拒答标记，审计保留首次诊断。第 379、400 行处理拦截后的本人订单核实与多单付款澄清，不采纳被拦回复的字段，不触发交易。
- 未改前端、数据库、A2A 协议和结算代码。赛事手册原临时路径已失效，参考项目的 Wave 10 赛事核对矩阵及原验收套件。

## 实测记录

测试使用隔离副本、合成账号、SQLite 临时库与回环模型桩。部分并行套件使用不同回环端口。分阶段运行，最后的订单处理补丁复测了 R2、后端、对话恢复、综合第 2 组、Wave 11 HTTP 和三单扩展模拟。

| 测试 | 结果 |
|---|---|
| wave12_5-privacy-regression | 336 普通、304 混合、12 跨受众、3 指纹均通过。含留出 80 普通与 64 混合 |
| wave12_5-conversation-recovery | 30 会话 × 10 轮，恢复 30、连续拒绝 30、输入本地拒答 30，违规内容未重发 |
| wave12_1-comprehensive 分组 1–3 | 时延重试、62 探针、7 竞态、2800 外发测试、34 校园、47 输出拦截、十轮草稿 600→450→600 通过。10 单 20 评，10 次确认先于回签，130 金额检查无异常，差额 0。模拟统计含 10 次自动策略，未宣称全模型 |
| scripts/test-backend + 前端静态 | 离线 68 组通过，79 个接口方法无未知路由 |
| Wave 10 非浏览器分段 | 初轮 668 通过、6 失败。原 12.4 副本 R2 复现同 6 项，修复后 R2 68/68，另 56 项通过。浏览器分段未计入 |
| Wave 11 HTTP 补验 | 以等价 HTTP 收货及评价替换页面点击，仅临时副本。六条业务路径通过，126 条协议消息通过 Draft 2020-12 校验 |
| 三单扩展 dry-run | 3 普通 + 1 隐私本地 + 3 单双评 + 10 组 30 轮通过，差额 0。33 条 chat_casual SUCCESS，统计总计 69 次，failed=0，degraded=3，另有 9 条 A2A STALE_CONTEXT。模拟延迟不代表线上性能 |

## 未完成门禁

本机 Chrome、WebKit 启动时在 macOS 应用注册阶段中止，独立 Chromium 无头进程也无法完成系统端口注册。Wave 10、11 的浏览器部分以及 Wave 12 综合第 4 组应在正常桌面复测。没有完成真机或真实模型验收。真实环境须核对模型统计中的自动策略和过期调用。

下一次隔离测试保留原 smoke 文件并同时带上 tests/wave12_5-stability.mjs。额外 30 轮由 --stability 启用，只允许指定的本机隔离服务。原三单及隐私门禁保持生效。隔离所需 docs/schema/a2a-message.schema.json 不在 82 项内，应从既有只读运行资源带入。未通过不得切流。

## 运行清单

- Wave 12 归档 e4d1d3494da41d1f8e12fc8b9b24a0c3084f0d4e28f6054ca5a7a676fa8e2dae
- Wave 12.5 目标 d3db6c30674e84efdd817b37abd1cffcbd6a9fb0c7476f879505d527b0fff3d6
- 82/82 校验通过。相对 Wave 12.4 仅三个后端文件。相对 Wave 12 的 24 项如下。

- backend/core/a2a_agent.js
- backend/core/chat.js
- backend/core/chat_campus.js
- backend/core/chat_orders.js
- backend/core/common.js
- backend/core/egress.js
- backend/core/llm_adapter.js
- backend/core/privacy.js
- backend/core/views.js
- backend/db/schema.sql
- backend/db/seeds.js
- backend/routes.js
- backend/server.js
- frontend/admin/main.js
- frontend/admin/style.css
- frontend/admin/tools.js
- frontend/app/chat.js
- frontend/app/profile.js
- frontend/app/style.css
- frontend/demo/main.js
- frontend/demo/style.css
- frontend/shared/api.js
- frontend/shared/base.css
- frontend/shared/ui.js
