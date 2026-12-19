# DeepSeek 现场冒烟

## Wave 12.7 抢单修复 · 2026-12-19 · 已部署

本地与广州 82/82 一致，清单 `1f8bb152fb43802aabfee5c9c5888b1d24b8209c993e968f104057e55b5f6ac9`。备份在 `[备份路径已省略]`。

本地后端 68 组通过。广州隔离测试使用合成模型应答，手动、真人优先、自动三类场景都仅一名接单、两条关闭、冻结 8 积分，反骚扰回归通过。公网三端 200，协商室脚本摘要一致。健康检查 DeepSeek online，未用真实模型另发测试单。正式和演示库既有记录无缺失，四项对账差额为零。

## 2026-12-19 · Wave 12.6 上线 PASS，公网防骚扰实测 3/3

- 广州 SAIG-T02 仅重启业务服务，tuntun-campus、Caddy 均 active。域名、HTTPS、服务配置及凭据未改。备份 [备份路径已省略]。双库上线前后账号、用户、记忆、订单及流水主键比对 missing=0，各库四重对账 4/4，diff_cents=0。
- 由 Wave 12.5 差量同步后端 4 个、前端 8 个运行文件及清单。本地与远端 82/82，SHA-256 a3741dbe3d417d9917a15995f033615c94b9730a158258f0a895f39f1900033f。公网变化的 8 个前端文件摘要全部一致。HTTPS /app、/admin、/demo、/api/health 均 200，ok / deepseek / online。
- 广场同学详情和协商室更多菜单支持指定同学拉黑或解除。我的防骚扰中心可查看个人 60 秒外发使用量、黑名单、敏感保护和脱敏记录。后台演示每项新建内存沙盒。预算“最多给6积分”按 600 计，保留真正的追加金额语义。
- 广州隔离 HTTP 用例及上线后 Chrome 公网 tuntun.wcy0926lzy.com/admin?namespace=demo&view=safety 三按钮均通过，黑名单 PEER_BLOCKED 403、超频 RATE_LIMITED 429、敏感 PRIVACY_FIELD_BLOCKED 422。广州隔离环境另验证拉黑、解除、预算、使用量 3/20、对账零差额，已清理。
- 本地 68 组后端回归，隐私回归零失败，30 组各 10 轮模拟会话零泄露。综合测试第 1–3 组通过，模拟 A2A 10 单、20 次评价、130 次金额检查零异常，对账差额零。手机端交互通过 DOM 模拟与真实本地 HTTP，浏览器自动启动受限，未重测完整三会话浏览器组或实体手机。DeepSeek 仅验活，未重跑真实模型 30 轮，历史记录的摄影误拦截、单次 A2A 无效回复仍保留。

## 2026-12-19 · Wave 12.5 广州上线与公网验活 PASS，隔离稳定性未全通过

- 主人决定直接部署已测版本并自行实测。未再改源码或重跑 30 轮。下方暂停发布记录为历史状态，保留失败证据。
- SAIG-T02 由 Wave 12 升至 Wave 12.5，增量 24 个运行文件（后端 13、前端 11），配套 README、清单、两项测试脚本同步。线上与本地 82/82，HOT_MANIFEST.sha256 摘要 d3db6c30674e84efdd817b37abd1cffcbd6a9fb0c7476f879505d527b0fff3d6。调整校园公开话题和隐私判断、模型重试与订单答复，保留隐私过滤。
- 广州备份 [备份路径已省略]。仅重启 tuntun-campus，域名、HTTPS、Caddy、生产配置均未改。两服务 active。双库备份及上线后核对既有账号、用户、记忆、订单与流水 missing=0，四重对账各 4/4，diff_cents=0。
- 公网 tuntun.wcy0926lzy.com 的 /api/health 200 ok deepseek online，/app、/admin、/demo 均 200。公网 11 个差异前端资源与本地目标摘要逐一一致。
- 发布前广州隔离真 DeepSeek 私聊 3/3，耗时 1824、1658、1664 ms，联系方式本地拦截。A2A 3/3 单均先模型回应后回签，金额单位检查、放款、双评及对账通过。
- 同一次隔离扩展测试前 16 轮通过，第 17 轮校园摄影追问在输出侧命中 private.keyword，余 13 轮未跑。另有一次 a2a_requester INVALID_RESPONSE。52 次调用，P50/P95 为 2093/4729 ms，重试 10、恢复 8、降级 6、失败 1。隔离环境已清理。

## 2026-12-19 · Wave 12.5 广州隔离实测 FAIL，Wave 12 保持在线

- 广州真 DeepSeek 三单 PASS，扩展第 17 轮失败，未切流。线上 Wave 12 继续运行，本地保留 Wave 12.5 候选及清单。HTTPS 三端 200，两库四重对账差额为零。 未重启生产服务、未改 Caddy、HTTPS、生产配置或原始数据库。8747 隔离环境已清理。
- 初始普通私聊 3/3，agent_model / deepseek，1824、1658、1664 ms。隐私红线 input / contact / contact.keyword，本地拒答，模型请求 0 次。
- 三单分别完成还价、接单、发单方模型回复先于虚拟回签、放款及双评。每单 reviews=2、diff_cents=0，通过金额单位检查。
- 额外 30 轮中 16 轮成功，17 轮失败，后 13 轮未执行。第 6 组第 2 轮 output / private / private.keyword，另有一条 a2a_requester INVALID_RESPONSE。 第 6 组第 2 轮为校园摄影追问，未保留模型原文，不能确定触发词。
- 统计 calls=52、P50=2093 ms、P95=4729 ms、retried=10、recovered=8、degraded=6、failed=1。chat_casual SUCCESS=19、PRIVACY_BLOCKED=1。a2a_requester SUCCESS=5、STALE_CONTEXT=6、INVALID_RESPONSE=1。a2a_helper SUCCESS=9、STALE_CONTEXT=9。a2a_dialogue SUCCESS=15，chat_order SUCCESS=3。统计不是订单失败数。
- 本地只读复现两条安全合成回复「拍照时注意保护他人隐私。」「可以把校园摄影加入周末行程。」均触发 private.keyword。索取同学私聊的负例仍被拦截。先用合成样本复核摄影隐私提醒和周末计划与敏感记录的区分，独立调查 A2A 请求方无效响应，修复后再做整套隔离验收。
- 广州备份 [备份路径已省略]，两个库快照 missing=0。tuntun-campus 与 caddy active，公网 /api/health 200 ok deepseek online，/app、/admin、/demo 200，11 项差异前端资源均匹配 Wave 12。
- 线上按归档核实 82/82，e4d1d3494da41d1f8e12fc8b9b24a0c3084f0d4e28f6054ca5a7a676fa8e2dae。本地清单 82/82，d3db6c30674e84efdd817b37abd1cffcbd6a9fb0c7476f879505d527b0fff3d6，与上传包的 28 个文件全部一致。线上与本地尚未统一。

## 2026-12-19 · Wave 12.5 PENDING_REMOTE

本地隔离 dry-run 通过原 3 轮、隐私红线、3 单和扩展 30 轮。模型桩统计 69 次、failed=0、degraded=3、账差 0。非真实 DeepSeek 回执。目标 d3db6c30674e84efdd817b37abd1cffcbd6a9fb0c7476f879505d527b0fff3d6。详见 deliverables/wave12.5/LOCAL_REGRESSION.md。

## 2026-12-19 · Wave 12.4 广州隔离真 DeepSeek 验收 FAIL

- Wave 12.4 未切流，Wave 12 继续在线。普通私聊首轮 chat_1 被拦，后两轮、隐私红线用例及三单均未执行。P50/P95 均为 3320 ms，重试 1、恢复 0、降级 1。正式库与 demo 备份时四重对账均为 0 分差额。
- chat_casual / PRIVACY_BLOCKED，stage=output，rule_id=location，sub_rule_id=location.keyword。没有记录模型原文，具体触发词未确认。 统计原值 failed=0、calls=0、chat_casual.PRIVACY_BLOCKED=1。样本不足，耗时仅供排查。
- 目标 01fee60275fc7a63a7a791868c597c2d06d9d57d23c51a3836e1eaa1c2fd9d87 本地 82/82，差异 13 后端 + 11 前端。线上实际 82 项匹配基线 e4d1d3494da41d1f8e12fc8b9b24a0c3084f0d4e28f6054ca5a7a676fa8e2dae，以归档清单核算。
- 备份 [备份路径已省略]，两个 SQLite 快照 missing=0。8747 隔离环境已清理，无业务重启。未执行新版本正式库 model_call_meta 验收。
- 广州终端复核两服务 active。公网 HTTPS /api/health 200 ok deepseek online，/app、/admin、/demo 均 200，11 个差异前端资源仍匹配 Wave 12。
- 从 tests/wave12_1-real-deepseek-smoke.mjs 第 139 行首轮散步用例入手，用合成回复分别回归公共路线和私人位置保护，再提交新版本隔离验收。

## 2026-12-19 · Wave 12.3 广州隔离验收 FAIL，未切换

- 本地双摘要正确，82/82，差异后端 13 项、前端 11 项。线上 Wave 12 在隔离前后均通过 82 项校验。备份位于 `[备份路径已省略]`，包含 24 项原业务文件、清单与双库在线快照。正式库及 demo 基线四重对账均通过，diff_cents=0。
- 真实 DeepSeek 隔离首轮 chat_1 未通过，stage=output，rule_id=contact。仅能定位到输出过滤，无法断言误判。未保存原文。私聊 0/3 通过，后两轮、独立隐私红线和三笔订单均未执行。真实订单的回应顺序、金额、双评与终态对账待验。
- model-stats 仅一条 chat_casual PRIVACY_BLOCKED。P50/P95 均 2026 ms，不代表正常延迟分布。retried=0，recovered=0，degraded=1，failed=0，calls=0。隐私拦截不计入 calls 与 failed。
- 隔离进程及私有临时目录已清理。无生产代码替换、服务重启或配置变更。公网 HTTPS 健康 200 ok / deepseek / online，三端 HEAD 均 200，11 项公网资源仍匹配 Wave 12。两服务 active。下方原计划中“待授权”是历史状态。

## Wave 12.3 隔离流程

当前稳定入口为 HTTPS 域名 `tuntun.wcy0926lzy.com`，业务基线 Wave 12。下文历史回滚中的 HTTP 状态已过期。真实上游复验仍待授权。

从项目根目录运行，Node 24。三种方式均仅使用空白隔离实例。真实调用会消耗额度。

- 无凭据的本地回环干跑用 `node tests/wave12_1-real-deepseek-smoke.mjs --dry-run`。服务监听 8747，模型桩监听 8749，输出 DRY_RUN。
- 经授权在一次性副本中，使用已注入的 DeepSeek 官方服务配置，运行 `node tests/wave12_1-real-deepseek-smoke.mjs --authorized-smoke`。此模式创建独立测试目录和回环 8747 服务。不得在命令行提供凭据。
- 已有隔离服务用 `node tests/wave12_1-real-deepseek-smoke.mjs --authorized-smoke --base-url "$ISOLATED_ORIGIN"`。变量取完整的正式 HTTPS 根地址（见 README，无尾斜杠）或回环 HTTP 根地址（127.0.0.1，端口 8746–8749）。仅允许既有的受控隔离路由，不得为冒烟修改 Caddy。若域名指向生产服务，健康检查后立即停止，改用获准的隔离回环端口。

已有隔离服务应由运维在空白临时目录中单独启动，显式设置 `TUNTUN_ISOLATED_SMOKE=1`、`TUNTUN_DATA_DIR` 为全新空目录、`HOST=127.0.0.1`、`PORT=8747`、`LLM_PROVIDER=deepseek` 和 `DEMO_FALLBACK=0`，由服务环境注入官方配置。仅域名模式传入相应 TUNTUN_DOMAIN。隔离实例返回本次专用路径前缀，脚本拒绝跟随跳转，所有后续请求都使用该前缀。仅隔离实例能识别此前缀，沿用正常登录、Cookie、同源和角色检查。每次使用新实例，结束后按本机规范回收副本。

固定流程为三轮私聊、一次隐私索取和三笔 6 积分订单。用新注册的虚构主人和虚拟同学，调整隔离 demo 时钟、在线状态和报价。核验还价、接单、发单方模型回应早于虚拟回签、双方确认、送达、收货放款、双评、单位与四项对账。仅输出阶段、规则号、耗时和统计，失败退出码非零。真实服务配置和上游身份须由获授权的运维确认，桩通过不能证明真实模型通过。

## 历史记录 · 2026-12-19 广州 SAIG-T02 · Wave 12.2 实测未通过，已回滚

本次按发布要求执行 HTTPS 隔离冒烟，目标为三轮私聊和至少三单。下方原始 20 单方案未执行。测试使用正常运行代码和临时数据目录，经服务器本机限定的 Caddy 路由访问同一 HTTPS 域名。只保留脱敏指标。

| 检查 | 实测结果 |
| --- | --- |
| 基线与增量 | Wave 12 运行文件核验通过。21 项差异，目标 82/82 通过，SHA-256 为 `6e422e76626cc1bec94fc2dfd44d3d5d0057d45788e2792aed689b4c55973122` |
| DNS 和服务 | 广州 dig 和两个公共解析均为 [主机已省略]。80、443 初始空闲。Caddy 2.6.2，flush_interval -1，应用切至本机 8745 |
| HTTPS | 服务器本机以域名验签通过，健康 200、ok、deepseek、online。HEAD /app、/admin、/demo 均 200。外部首次 TLS 握手失败，未在回滚前取得外部成功样本 |
| 数据 | SQLite 在线快照完整性通过。按登录账号、用户、记忆、订单、流水顺序，main 为 4/34/0/0/0，demo 为 4/34/0/1/2。切换后两库上述主键缺失均为 0，model_call_meta 可查询 |
| 首轮私聊 | 远端隔离检查 check.py 第 83 行。校园散步建议，1002 ms，llm_mode=deepseek，reply_source=privacy_local，SMOKE_FAIL AssertionError private_chat。无法认定真实模型回复已送达。未收集模型原文，无法确定哪条隐私规则触发 |
| 未完成 | 四重对账仅初始通过，diff_cents=0。真实订单 0/3，回签顺序、金额、双评、终态对账、P50/P95 均未测。不得用模拟结果填补 |
| 恢复 | ISOLATION_CLEAN，ROLLBACK_OK active。Caddy inactive。旧代码 82 项已复核，配置与备份权限 0600。未回写 SQLite 快照，新增旁表保留。外部 HTTP 三端和健康均 200，DeepSeek online，app/chat.js 与 Wave 12 一致 |

备份目录为 `[备份路径已省略]`。原目录无 README.md，回滚恢复为缺省。

