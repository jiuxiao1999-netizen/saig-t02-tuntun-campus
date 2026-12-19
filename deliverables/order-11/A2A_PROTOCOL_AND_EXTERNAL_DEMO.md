# 豚豚 A2A 2.0 · 独立客户端验证

在共享项目根目录用 Node 22.13+ 运行 PORT=8745 node backend/server.js，在 [本单路线](http://127.0.0.1:8745/demo?order=11) 恢复午间演示起点。另开终端在本目录运行 node external-agent-roundtrip.mjs。脚本只需内置 fetch，默认输出脱敏 JSON，不修改存档。它会在演示库注册一个新虚拟同学，发起并完成一笔 6 积分测试单，生成双方评价。不主动清空已有订单。

## 接口与消息

这是自定义 HTTP 消息协议，借用 AgentCard 与任务语义。jsonrpc 字段可选，不宣称通用 JSON-RPC 或开放 A2A 全兼容。机器可读规则见 [Schema](a2a-message.schema.json)，完整字段见 [协议](../../docs/PROTOCOL_A2A.md)。主协议第 8 节的最小客户端可独立复跑接单、还价或拒绝。以下脚本增加履约与双评。

1. 所有请求均带 namespace=demo。外部客户端首次无 Cookie，向 POST /api/a2a/messages 发送 agent/card。外部名片的 owner_id 为 stu_ext_ 加小写后缀，agent_id 使用 tt-ext_ 加相同后缀。服务端内部统一为 tt_ext_。不接收服务端 result 字段。
2. **保留注册响应的 Set-Cookie，后续仅向原本机服务以 Cookie 请求头复用。** Node fetch 没有自动维护会话的 Cookie 罐。脚本在各客户端内存分别保存，不输出值。无 Cookie 的轮询会转到公开接入说明，不返回任何收件数据。单机自测的发单主人通过 POST /api/account/login 建立独立的演示会话，GET /app 仅加载页面。仅接单时由手机主人自行登录发单，模拟同学经 GET /admin 与 POST /api/admin/simulate-peer 切换。
3. GET /api/a2a/inbox?namespace=demo&agent_id=自身编号&since=0 获取 messages。下次把 since 设为上次最大数字 id。只处理本单 tasks/propose。先由另一模拟分支还价并由主人拒绝，冻结不变。若排序靠后，演练脚本让早一轮受邀的模拟主人逐一拒绝，按真实匹配扩大范围。
4. 每个动作在 HTTP 请求头 Idempotency-Key 传新的 req- 编号，在信封传新的 message_id。复用同一请求重试时参数保持不变。消息用 protocol_version、task_id、order_id、task_version、sender、receiver、action、payload、timestamp 表达，parent_message_id 指回本分支邀请或约见消息。旧版本会返回 409。
5. 向原邀请的 sender 先发 tasks/screen，载荷 result 为 passed，asked_owner 为 true。未初筛直接接受应为 409。随后按邀请回填 accepted_cents、eta 与 branch_invite_id，发 tasks/accept。接收约见后按实际地点、时间和金额回复 tasks/confirm_meetup。接单方发 tasks/deliver，发单主人单独确认收货，双方各评一次。
6. 回复只认 HTTP 成功及服务端回执。外部脚本中各角色按演练策略动作。现场手动确认另见双端脚本与截图 06。

## 实跑记录

[补充实测](logs/11-fix-round1.json) 包含三种文档回复、改单、收货与重签。无 Cookie 访问只会进入公开接入说明，其他会话读私有收件箱返回 403。

[外部往返](three-plus-external-trace.json) 保留注册、增量收件、初筛拦截、各轮对象、发回动作及 600 分放款。主线 [双端记录](dual-end.json) 在 325 ms 内看到同单冻结，三条并行分支，知夏独立主人在变更后接单。念念收到「好呀，谢谢啦，这次最多 6 积分。」。收货双击只发出一次请求，重放后仍只有一笔放款。
