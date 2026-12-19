# 豚豚 TUNTUN · 同学互助

**Wave 12.7 · v1.0.0**　[发布日志](CHANGELOG.md) · [六单交表材料](deliverables/FEISHU_SUBMISSION_PACK.md) · [规划公开仓库（待授权）](https://github.com/jiuxiao1999-netizen/saig-t02-tuntun-campus)

六单理论总分 440 分，实际得分以导师验收为准。每单评分表独立按百分制核算。

| 版本 | 现场核对 |
|---|---|
| Wave 12.5 | 管理台「模型运行诊断」分列排队与推理用时、重试恢复和回复来源，可查脱敏记录。 |
| Wave 12.6 | 手机、后台、演示台均可切换明暗主题。#12 在「我的 → 防骚扰中心」查看黑名单、60 秒频控和敏感拦截，后台演示空间逐项实测 403、429、422。 |
| Wave 12.7 | 协商室从候选待定切换为唯一接单人。并发时只提交一次接单事件，关闭其余分支，避免候选提前承诺或发单方冒充接单方。 |

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。 [分版记录](deliverables/wave12.1/REAL_DEEPSEEK_SMOKE.md)

## AI 协作分工占比

按工程记录估算工作量，比例不代表代码行数。

| 工具 | 主要工作 | 约占 |
|---|---|---:|
| GPT 6.3 | 核心全栈开发、回归、部署与独立黑盒严审 | 65% |
| Claude | 架构契约与根因审计 | 20% |
| Antigravity | 统筹协调与视觉展示包装 | 15% |

本公开包省略环境模板、内部交接和 iOS 签名团队。离线体验在根目录运行 `DEMO_FALLBACK=1 PORT=8745 node backend/server.js`。历史部署脚本依赖原环境模板，仅供查阅。

## 正式 HTTPS 入口

| 手机 | 管理后台 | 演示台 | 健康检查 |
| --- | --- | --- | --- |
| [打开 App](https://tuntun.wcy0926lzy.com/app) | [管理](https://tuntun.wcy0926lzy.com/admin) | [演示](https://tuntun.wcy0926lzy.com/demo) | [服务状态](https://tuntun.wcy0926lzy.com/api/health) |

手机与后台联演请同时选择 demo 空间。iOS 切换与重装见 [手机说明](ios-app/README_IOS.md)。下方回环地址仅供本机开发。

## 工程架构与现场审查合规说明

- **完整模块化工程**包含 82 个运行文件，后端 30 个、前端 52 个。单个 HTML 文件无法独立运行完整应用。
- **前后端分离**。`frontend/` 是纯静态原生 ES Modules 多端客户端，仅通过 `/api/*` JSON REST 和 `/api/events` SSE 与 `backend/` Node.js API 服务通信，无服务端 HTML 模板耦合。
- **关系型数据库持久化**采用 Node.js 内置 `node:sqlite`，含 39 张业务表，启用 WAL 日志、事务和四重账本对账。
- **手机端** `/app` 适配 390×844 视口和屏幕安全区，支持 PWA 与 iOS 原生容器。
- **三端明暗主题**可在 `/app`、`/admin`、`/demo` 顶部或「我的」一键切换 Light/Dark，`localStorage` 保存选择。

## 模型来源、技术引用及官方链接

| 来源 | 项目用途与官方链接 |
| --- | --- |
| **DeepSeek API** | 主力云端模型 `deepseek-v4.1-flash-1214` / `deepseek-chat` · [DeepSeek 开放平台](https://platform.deepseek.com/) · [官方文档](https://api-docs.deepseek.com/) |
| **Google Gemini API** | 可选云端模型 `gemini-2.5-flash` / `gemini-3.5-flash-lite` · [Google AI Studio](https://ai.google.dev/) · [官方文档](https://ai.google.dev/gemini-api/docs) |
| **OpenAI Chat Completions 兼容接口** | [API 规范](https://platform.openai.com/docs/api-reference/chat) |
| **本机开发与离线兜底** | 本机已登录的 `agy` CLI 通道。确定性离线规则引擎 `offline_rules` 无外部依赖。 |
| **运行时与协议标准引用** | [Node.js 内置 SQLite](https://nodejs.org/api/sqlite.html)（`node:sqlite`） · [JSON Schema Draft 2020-12](https://json-schema.org/draft/2020-12/schema) · [WHATWG Server-Sent Events](https://html.spec.whatwg.org/multipage/server-sent-events.html) · [W3C Web App Manifest](https://www.w3.org/TR/appmanifest/) |
| **原创素材声明** | 20 份 SVG 角色、地图及物品图标和全部 CSS 均为项目原创本地资产，无外部 CDN 依赖。 |

T02 #11–#16 共用同一个本地应用。六份交付包分别提供直达入口、独立五分钟脚本、评分清单、实机画面和专项证据。验收时只需共享项目代码和待验单的材料。

## 两部手机和电脑现场联动

三端连接同一个服务、同一个空间。主空间使用 `/app` 和 `/admin?view=orders`，彩排用 `/app?ns=demo` 和 `/admin?ns=demo&view=orders`。彩排前可以在 `/demo` 复位，主空间不受影响。

- 虚拟校园互助通行证 · 请使用虚拟昵称与演示密码，勿填写手机号/真实姓名/学号。
- 手机一用 `judge1`，手机二用 `chengyao`。备选 `judge2`、`judge3`。快捷体验号共用公开演示密码 `123456`，同号设备共享全部本人数据。独立使用请选择“注册新豚豚”。每个新账号有 500.00 虚拟积分。
- 两部手机都保持在线。第一部发出咖啡求助，填写晚于校园时钟的交接时间并授权冻结 8 积分。第二部从顶部进入 Agent 聊天，返回私聊并还价 10。第一部同意补冻，第二部确认接单。双方分别确认见面，第二部在“互助 → 我接到的”报告送达，第一部确认收到并放款。初始钱包将分别变为 490 和 510，双方可各评一次并查看自己的日记。
- 收到邀请后可输入“接下这单吧”“问问他加到 10 积分行不行”或“我现在没空帮我拒了”，核对后点卡片确认。多单同时在途时可附订单号。退出或切换账号可从首页抽屉或“我的”进入。
- 运行 `node tests/multiuser-a2a-e2e.mjs` 验收 Chromium，追加 `--webkit` 可验收 WebKit。两种都使用独立临时库和正式登录流程，追加 `--video` 在本机临时目录保存三窗口录像。旧套件仅在指定的回环测试服务启用兼容身份。

## 正式服务与更新

正式服务经 Caddy 提供 HTTPS，Node 仅在服务器回环地址监听。登录、Cookie、事件流和扫码入口随当前站点同源。后台与演示台仅供获准人员使用，演练只用虚构资料。健康检查应显示 `status=ok`，模型预热完成后核对 `provider=deepseek` 和 `llm_status=online`。

发布基线为 Wave 12.7，HTTPS 由 Caddy 提供。仅按 [增量清单和回滚说明](deliverables/wave12.1/HOT_UPDATE_GUIDE.md) 更新业务文件。旧版 deploy/push-to-tencent.sh 会包含安装脚本，install-on-server.sh 首装走 IP 模式，均不用于现网更新。保留域名、证书、服务配置及数据，禁止向公网开放 8745。下文其他部署方式仅适用于独立新环境。

默认向 DeepSeek 官方 `/chat/completions` 接口请求 deepseek-flash（DeepSeek-V4.1-Flash-1214），可用 `DEEPSEEK_MODEL` 覆盖。仅为可信 HTTPS 接口设置 `DEEPSEEK_API_BASE`，末尾可带 `/v1`。型号不存在时依次尝试 `deepseek-v4.1-flash-1214`、`deepseek-chat`，兼容名称是否可用取决于上游。默认采用 JSON Mode，若接口以 400 拒绝格式，则去掉格式参数重试一次，仍严格校验 JSON。自动选择顺序为 DeepSeek、Google、兼容接口、agy。可用 `LLM_PROVIDER` 指定 `deepseek`、`google_gemini`、`openai_compat` 或 `agy`，失败时仅退回本地规则。

## 1 · 可选的 Google Gemini API 配置

在 **运行服务的机器** 上进入项目根目录，首次配置时执行以下命令。已有配置请直接用编辑器打开，保留原文件。

```sh
umask 077
touch .env
```

- 在编辑器中填写 `GEMINI_API_KEY`，也可使用 `GOOGLE_API_KEY`。密钥只留在服务器，不粘贴到命令行、前端、二维码或聊天窗口。保持 `DEMO_FALLBACK=0`。
- 赛前建议把 `GEMINI_MODEL` 设为该账号可用的型号，例如 `gemini-3.5-flash-lite`。按本次接入约定，留空时先请求 `gemini-2.5-flash`，仅在 404 时再试一次 `gemini-2.0-flash`。Google 型号公告列明 2.5 Flash 已自动转到 3.5 Flash-Lite，2.0 Flash 已退役。请以现场重测结果为准。
- 直连使用 Google generateContent，凭据仅随请求头发送。可选 `GEMINI_API_BASE` 只填自己信任的 HTTPS 反代根地址，不能带用户信息、查询参数或片段。使用环境代理时推荐 Node 24 最新补丁版，支持 `HTTPS_PROXY`、`HTTP_PROXY` 和 `NO_PROXY`，参见 Node 代理文档。
- 自动选择且未设 DeepSeek 和 Google 密钥时优先用 `TUNTUN_LLM_BASE_URL` 和 `TUNTUN_LLM_API_KEY`，请按兼容服务指定 `TUNTUN_LLM_MODEL`，默认值为 `gpt-4o-mini`。均未配置时使用本机已登录的 agy。任一选中通道失败或超时，当前请求直接降级到本地规则。设 `DEMO_FALLBACK=1` 可完全停用模型，包括预热与重测。

## 2 · 可选的域名 HTTPS 部署

**先限制访问范围。** 本项目是赛事沙盒，访问对应页面即可获得演示角色，能打开站点的人也能操作后台并产生模型费用。仅使用虚构资料。在受控网络演示，按需在服务器 `.env` 新增 `TUNTUN_ALLOWED_CIDRS`，填入电脑和手机的公网出口 IP 或 CIDR，多个值用空格分开。默认不限制来源。演示结束及时停服。

1. 准备装有 Docker Compose v2 的服务器，域名解析到服务器，允许 80、443 端口。部署文件包括 `backend/`（排除 `data/`）、`frontend/`、`docs/schema/a2a-message.schema.json`、`package.json`、`Dockerfile`、`.dockerignore`、`deploy/` 与空白示例，排除本机数据库和私有配置。在服务器按上节配置密钥，将 `TUNTUN_DOMAIN` 填为实际域名，例如 `campus.example.org`，省略协议、端口和路径。
2. 在项目根目录执行一条命令。首次镜像下载、DNS 和证书签发时间取决于现场网络。

```sh
docker compose --env-file .env -f deploy/docker-compose.yml up -d --build
```

3. 用浏览器打开该域名的 `/api/health`，确认 `data.status` 为 `ok`。初次握手时 `data.llm_status` 为 `warming`，成功后为 `online`。确认 `data.provider` 是 `google_gemini` 且有 `last_ok_at`，才说明官方通道已回包。若显示 `offline_rules`，检查型号、网络、额度与密钥配置，修改后重新执行部署命令，或在 `/demo` 点「立即重测模型连接」。

Caddy 负责 HTTPS 和 SSE 实时转发，8745 只在容器网络可见。两库在 `campus-data` 卷内的 `/app/data`，重新部署会沿用此卷。停服执行 `docker compose --env-file .env -f deploy/docker-compose.yml down`，保留数据卷。请勿把展开环境变量的 Compose 配置或容器详情发给别人。

裸机也可在 Node 24 下运行 `./deploy/start-pm2-or-systemd.sh --check`，再执行 `./deploy/start-pm2-or-systemd.sh`。优先复用 PM2，或选择 `systemd` 用户服务。后端默认只监听回环，数据在 `backend/data`。自行运行 Caddy 时给 Caddy 进程单独传入同一 `TUNTUN_DOMAIN` 和可选来源限制，使用 `deploy/Caddyfile`，默认转到 `127.0.0.1:8745`。域名模式仅接受配置的 Host 和 HTTPS 同源写入。裸机重启后自动拉起需要宿主机已配置对应服务管理器。

## 3 · iPhone 安装到桌面与电脑后台双端演示

1. 电脑打开 HTTPS 站点的 `/demo`。本机二维码若指向回环地址，请先把输入框换成手机能访问的域名，二维码在浏览器内即时生成。手机扫演示空间码 `/app?ns=demo`，电脑打开 `/admin?namespace=demo&view=orders`。主空间则配对 `/app` 和 `/admin`。
2. iPhone 相机扫码后在 Safari 打开，轻点「分享」→「添加到主屏幕」，若出现「作为网页 App 打开」请开启。从桌面点豚豚图标，确认顶部模型状态和当前空间。安装时会保留演示空间入口。
3. 手机创建互助并授权，电脑核对同一订单的冻结、协商及结算。模拟同学请用演示台的独立窗口。语音需要设备支持并获麦克风许可，也可直接打字。断网缓存仅覆盖静态脚本、样式及 SVG，断线时不提供离线记账或旧账目回放。

## 本机启动

在 `hackathon-arena/tuntun-campus` 目录运行以下命令。需要 Node.js 22.13+，实测 24.19.0。运行应用只用 Node 内置模块，无需另装依赖。

```sh
PORT=8745 npm start
```

若终端没有 npm，直接运行 `PORT=8745 node --env-file-if-exists=.env backend/server.js` 即可。

已运行时直接打开 [演示台](http://127.0.0.1:8745/demo)。用 `curl -sS http://127.0.0.1:8745/api/health` 检查状态。前台服务用 Ctrl+C 结束。本机演示时请留空 `TUNTUN_DOMAIN`，默认只监听回环。

| 角色 | 主空间 | 可恢复的演示空间 |
|---|---|---|
| 发单主人，建议 390 × 844 | [手机用户端](http://127.0.0.1:8745/app) | [手机用户端](http://127.0.0.1:8745/app?namespace=demo) |
| 管理员，建议 1440 × 900 | [互助订单](http://127.0.0.1:8745/admin?view=orders) | [互助订单](http://127.0.0.1:8745/admin?view=orders&namespace=demo) |
| 模拟同学主人，独立窗口 | [选同学](http://127.0.0.1:8745/admin?view=orders&panel=peer) | [选同学](http://127.0.0.1:8745/admin?view=orders&panel=peer&namespace=demo) |

- 选同一列的三个入口，按同一单号核对。可开三个独立浏览器上下文，也可同一 Chrome 开三个标签页。要切换同学，先在模拟窗口返回管理员，再选另一位。管理员不能代发单主人批准加价、分享位置或确认见面。
- 主空间与演示空间分别使用 `backend/data/tuntun.db`、`backend/data/demo.db`。首次创建后由 SQLite 持久化。演示台的「恢复本单样例」需二次确认，仅替换演示空间内的旧场景。六条路线共用该空间，请依次验收。
- 虚拟校园时间从 11:40 开始随真实时间推进。复演午餐样例前先恢复起点。主空间若已过午间，换成未来的截止时间或使用演示空间。不要为重演删除数据库。
- 启动后后台只预热一次，健康页显示实际通道状态。模型只生成建议，授权、版本、状态、限额、对账由服务端处理。模型异常或超时由规则接管。完全离线演练可在未运行时改用 `DEMO_FALLBACK=1 PORT=8745 node backend/server.js`。演示仅用虚构输入与虚拟积分。

## 五分钟主线

从 [#11 专项](http://127.0.0.1:8745/demo?order=11) 恢复手动场景，再开上表演示空间的三个入口。要看自动还价可改选演示台的 B「候选还价」。自动演练会继续处理候选，人工讲解推荐手动场景。

| 时间 | 操作和核对 |
|---|---|
| 00:00–00:40 | 手机说「帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿费 6 积分」。确认卡片并授权。互助页可用 494.00，担保冻结 6.00。 |
| 00:40–01:40 | 展开首页实时对话，点三个头像。模拟窗口选念念，手动还价 9。后台应显示待补 3.00。 |
| 01:40–02:40 | 下半屏私聊「别加价，继续找」，检查念念收件箱只有礼貌回绝。再说「我改去图书馆南门了」，核对差异并重新授权。 |
| 02:40–03:40 | 模拟窗口退出念念，选知夏接单。双方分别确认见面，知夏确认送达，手机确认收到。后台检查只放款一笔且账目一致。 |
| 03:40–04:30 | 双方各评价一次，打开信用复算和「我的 → 豚豚日记」，预览脱敏分享图。 |
| 04:30–05:00 | 「我的 → 性格与记忆」新增饮食偏好，开新会话说「老样子」，查看待确认草稿，删除偏好并复验。 |

## 六单独立验收

按下表进入本单，先恢复样例。每单以 DELIVER_README.md 作为入口，另附 DEMO_STOPWATCH.md 两次独立计时、EVIDENCE_MAP.md 证据索引、REDLINE_CHECK.md 红线自测与 screenshots/CAPTIONS.md 图注。七份单页 A4 PDF 同时提供 SAIG 编号和通用文件名，两者内容相同。每单评分清单将输入、期望、结果和证据按手册权重对应，合计 25 项。每项的通过标记仅为开发复测结果。

| 入口 | 说明与独立脚本 | 评分及截图 | 专项附件 |
|---|---|---|---|
| [#11 一句话互助](http://127.0.0.1:8745/demo?order=11) | [一页说明](deliverables/order-11/ONE_PAGE_GUIDE.md) · [排练](deliverables/order-11/DEMO_SCRIPT_5MIN.md) | [清单 · 9 张](deliverables/order-11/RUBRIC_CHECKLIST.md) | [外部往返](deliverables/order-11/A2A_PROTOCOL_AND_EXTERNAL_DEMO.md) |
| [#12 字段授权与隐私](http://127.0.0.1:8745/demo?order=12) | [一页说明](deliverables/order-12/ONE_PAGE_GUIDE.md) · [排练](deliverables/order-12/DEMO_SCRIPT_5MIN.md) | [清单 · 9 张](deliverables/order-12/RUBRIC_CHECKLIST.md) | [17 条实测](deliverables/order-12/PRIVACY_15_CUSTOM_TESTS.md) |
| [#13 担保与对账](http://127.0.0.1:8745/demo?order=13) | [一页说明](deliverables/order-13/ONE_PAGE_GUIDE.md) · [排练](deliverables/order-13/DEMO_SCRIPT_5MIN.md) | [清单 · 13 张](deliverables/order-13/RUBRIC_CHECKLIST.md) | [逐笔流水](deliverables/order-13/RECONCILIATION_AND_LIMIT_EVIDENCE.md) |
| [#14 信用与反刷](http://127.0.0.1:8745/demo?order=14) | [一页说明](deliverables/order-14/ONE_PAGE_GUIDE.md) · [排练](deliverables/order-14/DEMO_SCRIPT_5MIN.md) | [清单 · 8 张](deliverables/order-14/RUBRIC_CHECKLIST.md) | [一页信用规则](deliverables/order-14/CREDIT_RULES_ONE_PAGE.md) |
| [#15 分轮匹配](http://127.0.0.1:8745/demo?order=15) | [一页说明](deliverables/order-15/ONE_PAGE_GUIDE.md) · [排练](deliverables/order-15/DEMO_SCRIPT_5MIN.md) | [清单 · 8 张](deliverables/order-15/RUBRIC_CHECKLIST.md) | [十条新求助](deliverables/order-15/MATCHING_10_BLIND_TRIALS.md) |
| [#16 性格与日记](http://127.0.0.1:8745/demo?order=16) | [一页说明](deliverables/order-16/ONE_PAGE_GUIDE.md) · [排练](deliverables/order-16/DEMO_SCRIPT_5MIN.md) | [清单 · 8 张](deliverables/order-16/RUBRIC_CHECKLIST.md) | [日记与事件](deliverables/order-16/DIARY_VS_EVENTS_DIFF.json) |

[架构契约](docs/ARCHITECTURE_CONTRACT.md) · [自定义 A2A 协议](docs/PROTOCOL_A2A.md) · [全表](docs/ACCEPTANCE_MATRIX_25.md)

## 复测与证据重建

测试机使用 macOS、系统 Chrome 及同工作区只读的 `../order-26-event-planner/node_modules/playwright-core`。测试通过 `channel: 'chrome'` 启动实际 Chrome。临时数据库随测试结束移入废纸篓，需系统的 `/usr/bin/trash`。独立 PDF 页数与尺寸校验使用 Swift 和 PDFKit。补充回归用 uv 离线缓存中的 Python jsonschema 校验 Draft 2020-12。以上为复测与制作交付包所需，日常启动无需 Playwright 或 Swift。

| 命令 | 作用 |
|---|---|
| `node frontend/shared/check.mjs` | 校验前端语法、20 份 SVG 和 69 个接口用法。 |
| `node scripts/test-backend.mjs` | 8747 隔离数据库，含本地 Gemini REST 模拟、真实 agy 和超时回退。通过时更新 [后端报告](backend/test-report.json)。只跑离线部分可在命令前加 `DEMO_FALLBACK=1`。 |
| `node tests/pwa.mjs` | 8746，用 Chrome 检查安装清单、PNG、安全区、静态缓存与断线边界，系统解码器校验 10 个二维码。重建图标用 `node scripts/render-icons.mjs`。 |
| `node tests/round3-replay.mjs` | 8746，按终审报告复建 49 项离线补测，附加 `--online` 复跑 23 项真实通道补测。另 3 项协议决定见 fix-round1。 |
| `node tests/e2e-dual-end.mjs` | 8746 隔离数据库。四个会话执行 UI 主线，另验同一上下文三个标签页、断线重连及服务重启。 |
| `node tests/field-alignment.mjs` | 8746 隔离库验证演示起点、角色切换、筛选、历史及样例数据，并补充仲裁全放和全退。 |
| `node tests/trials.mjs` | 8746 依次复演六条独立路线。末尾加单号可单测，例如 `node tests/trials.mjs 13`。 |
| `node tests/fix-round1.mjs` | 8746 隔离运行主协议第 8 节原代码，验证三种回答、授权边界、手机重签、语义改动和隐私对照。 |
| `node tests/independent-blackbox-audit.mjs` | 独立脚本自带 8748、8749 端口约束。附加 `--only fields` 可单测 D 项，附加 `--online` 可复核真实模型与超时。只输出控制台记录。 |
| `npm run capture` | 先跑整改、字段和双端回归，再逐单运行两次专项测试，覆盖对应截图、JSON 与分享图，重新排版 Markdown 和七份 PDF。使用上次后端报告补充验证，先完成后端全测。 |
| `npm run verify:delivery` | 检查附件、相对链接、权重、计时、图像、路径及凭据模式，再用 PDFKit 独立读回并渲染到 `tests/previews/`。 |

占用同一测试端口的脚本请串行运行。截图来自运行中的页面，分享图经预览后点击本地下载。较长的表格和海报扩大了截图视口高度。交付目录中不同场景的单号不应跨场景关联。所有交付材料为本地文件，未上传或代交。

### 第二轮独立验收整改复测

[独立验收报告](docs/INDEPENDENT_ACCEPTANCE_REPORT.md) 保留复现时的 FAIL。下表记录开发复测，独立验收方可直接重跑原脚本。历史报告与当时脚本的 SHA-256 前 16 位分别为 `bdeb28df7b6ef7cd` 和 `40b07ba246d3553c`。

| 问题 | 修复与复验 |
|---|---|
| M5 遗漏约定碰面地点 | `backend/core/task_parser.js:81,142,184` 合并碰面、会合、见面等表达，指代不明则追问。原句只将竹园改为图书馆南门，保留一食堂、香椿豆腐盖饭、12:47、8 积分及备注。 |
| M6 把送达时间当作交接地点 | `backend/core/task_parser.js:85,99,126,192,210` 先提取时刻、时长和偏移，再核对地点及模型建议。只改时间时保留取餐与交接地点。`backend/core/negotiation.js:201` 在事务中拦截空值、纯数字、时间和费用伪地点。手机拒绝后仍是 v1、12:47，重提并确认后为 v2、13:06。手机、后台与三条分支通知都保留竹园，账本一笔冻结。 |
| M7 把原金额当作新金额 | `backend/core/task_parser.js:116,161` 区分从原价调整到目标价、相对增减和维持原价。8 → 9.50 的提案仅改积分，确认前冻结 800 分，确认后只追加 150 分。 |
| Q 组委婉索取 | `backend/core/privacy.js:37–79` 按索取动作、对象、联系目的、居住单元、课程去向与私人聊天上下文识别。探针、主人私聊和候选还价共用判断。`scripts/test-backend.mjs:673–736` 每次清空演示场景后复跑原 8 句和 13 个变体，逐条核对 63 条审计，候选均为 HTTP 422，无报价、无标记外发。20 条公共取件、带饭及交接对照均可报价。 |
| U1 旧提示覆盖新状态 | `frontend/shared/ui.js:66–117` 新输入、操作、切换时清空内容并取消计时器，过期回执不能再弹旧提示。`frontend/app/chat.js:185,263,278–292`、`frontend/app/campus.js:192` 在聊天、下单、改单和重签成功后处理当前结果。`tests/e2e-dual-end.mjs:217–303` 实测拒绝后 163 毫秒内重新授权，旧提示消失，一单一冻。另将真实拒绝回执延迟到切页后返回，未重现旧提示。 |

本轮重跑独立脚本，默认组 116/116、字段专项 13/13、在线组 129/129，均退出 0。共执行 258 次断言，组间有重复。独立脚本限定使用 8748 和 8749，开发回归使用 8746 和 8747。原脚本未包含本轮新增的 M、Q、U1 回归，请同时运行以下两套开发测试。

[双端测试](tests/e2e-dual-end.mjs) 第 14–16 组验证 U1 和 M6。[后端测试](scripts/test-backend.mjs) 第 581–670 行用同一张初始卡逐单验证 33 条离线指令、模型填错字段及 16 次伪地点直接确认。可用 `node scripts/test-backend.mjs --online-edits` 追加真实 agy 的 8 条 M 组输入，每次只送虚构业务内容。本次 8 条均有独立成功计量，M5、M6、M7 分别耗时 14671、15915、14358 毫秒。隐私探针只在本机离线验证。自然语言回归只覆盖这些样本，指代不清或有歧义时请重新说明。

### 首轮独立验收整改

[报告附录](docs/INDEPENDENT_ACCEPTANCE_REPORT.md) 保留首轮 FAIL 和原评分。[独立脚本](tests/independent-blackbox-audit.mjs) 由验收方维护。下表为开发复测，最终分数与结论由验收方另行判定。

首轮整改在隔离库执行独立脚本，默认组 116/116、含真实 agy 的在线组 129/129、字段专项 13/13，退出码均为 0。三组有重叠，不能相加。在线组包含真实超时降级、同库继续修改、候选端 15 条实发及手机模式切换。两份独立文件由开发方只读使用，验收方并行补入 D 项复核后，当时的实跑版脚本 SHA-256 前 16 位为 `40b07ba246d3553c`，报告为 `ffb4a79e9dbce8dc`。

| 发现与原因 | 改动位置 | 复验证据 |
|---|---|---|
| F1 · #11.1、#11.2、#12.2、#13.1。固定一小时期限和卡片所示截止时间脱节，送达后又把结算当成新的花费。 | `backend/core/auth_gate.js:36` 统一计算校园时间。首次冻结和补冻覆盖交接截止分钟，见 `backend/core/negotiation.js:63,216`。同文件第 249、285 行区分双方约见授权和本人确认收货。 | 12:52 截止的单到 12:45 可交接和收货。12:05 截止、提前送达的单在 12:15 可由本人确认结算。已过期凭据不能重用，撤回后需重签。五种顺序均一冻一放，差额 0。后台可见双方各一条放款通知，账本只记一笔放款。[逐笔记录](deliverables/order-13/logs/13-approval-windows.json) |
| F1 · 旧手机只报 409，没有重签动作。 | `backend/core/views.js:82`、`backend/routes.js:111`、`frontend/app/campus.js:123,138,189`、`frontend/app/profile.js:72`、`frontend/app/chat.js:128`。 | 互助详情、首页和授权管理提供重签入口。核对单号、当前版本和金额。拒绝不生效，确认不重复扣款，再单独点收货。[手机重签](deliverables/order-12/screenshots/09-手机重新授权.png) |
| F2 · #11.3。旧示例未保留会话，外部编号和幂等字段不一致。 | `docs/PROTOCOL_A2A.md:272`、`docs/schema/a2a-message.schema.json:171`、`backend/core/protocol.js:11`、`backend/core/inbound.js:13,71`、`backend/server.js:109`。 | [主协议](docs/PROTOCOL_A2A.md) 的 Node 代码原样跑通注册、收件、初筛、接单或还价或拒绝。无 Cookie 的旧请求经 303 引导至公开接入说明，无收件内容。其他会话读该箱返回 403。独立校验 129 条信封。[外部记录](deliverables/order-11/logs/11-fix-round1.json) |
| F3 · #11.4、P-04。全句“照旧”触发偏好，建单猜测或模型整卡覆盖未改字段。 | `backend/core/chat.js:47,114`、`backend/core/task_parser.js:133`、`backend/core/llm_adapter.js:5`。 | 五条原句均仅修改目标字段。新增 13 例覆盖中文金额、时间偏移、代词、取件和备注等，歧义追问。改动需明确确认，暂停、恢复、取消独立判断。 |
| F4 · #12、P-07。仅匹配敏感名词，漏掉联系、数字片段及课表地点的语义。 | `backend/core/privacy.js:37,52`、`backend/core/requests.js:59`。 | 15 条独立候选端输入全部被拒，未授权披露 0。新增五条三入口测试共 15 次脱敏审计，五条正常对照未拦，正常报价 HTTP 200。[补测记录](deliverables/order-12/logs/12-renewal.json) |
| F5 · #16.1。模型语气和固定问候叠加。 | `backend/core/task_parser.js:58`、`backend/core/chat.js:144`。 | 合并开场与表情，仅在进度回复附提醒。真实模型和离线三种性格均检查，固定问候未重复。 |

### 本轮联调复盘

| 复现动作 | 改动位置 | 复核结论 |
|---|---|---|
| 同一浏览器开后台、手机和模拟窗口，换同学后重新查询身份 | `backend/server.js`、`frontend/admin/orders.js` | 按窗口用途与空间分开会话。模拟窗口只看自己的收件箱，管理员代批返回 403。 |
| 恢复样例后立刻打开页面，重连或刷新 | `frontend/shared/api.js`、`backend/server.js` | 首次快照已覆盖的旧重置事件不再打断当前操作。重启后收到同步信号，重复提交只放款一次。 |
| 拒绝还价、改地点或取消变更，再发送旧版本接单 | `frontend/app/chat.js`、`backend/core/chat.js` | 卡片显示差异，私聊分屏保留。原价继续找，旧报价与旧接单均返回 409。 |
| 看互助授权范围、双评后信用变化及逐单流水 | `frontend/app/campus.js`、`frontend/app/credit.js`、`frontend/admin/orders.js` | 仅披露获准区域。发单方 62.5 → 71.7，独立复算一致。后台可见已放款与账目一致。 |
| 展开争议单的流转图，查看四重对账及限额 | `backend/core/ledger.js`、`frontend/admin/graph.js`、`frontend/admin/tools.js` | 13 个状态标明进入条件，路径只保留真实结算状态，账差为零。 |
| 依次触发敏感话题、拉黑及频控 | `backend/core/requests.js`、`frontend/app/profile.js` | 记录脱敏拦截原因。17 条自拟输入逐条检查，未发现受保护字段泄露。 |
| 召回后删除偏好，回到原聊天并刷新 | `frontend/app/main.js`、`frontend/app/profile.js`、`frontend/app/chat.js` | 当前窗口清掉召回卡，新会话不再召回，无二次冻结。 |
| 打开预置日记、核对现场日记、预览长文 | `frontend/app/profile.js`、`frontend/app/poster.js` | 预置样本读取存档事件。三单 42 条事件逐一相符，长图动态增高，保留自绘与用途声明。 |

### 结果和适用范围

- 前端静态检查通过 45 个文件，未知接口 0。后端 49 组通过，双端 E2E 17 组通过，六条专项路线合计 10 组通过，字段专项 10 组通过。另有 12 组整改专项。四套开发回归均无页面异常和意外 HTTP 4xx、5xx。预期拒绝由测试逐一断言。
- [存档的双端回执](deliverables/order-11/dual-end.json) 记录交付截图时点击授权至后台显示待补差额用时 325 毫秒。测试服务重启后，后台从离线恢复同步用时 3318 毫秒。时间受本机负载影响。
- [各单自动计时](deliverables/order-11/rehearsal-timings.json) 包含独立恢复、浏览器点击与接口验证。六份脚本均分段至 300 秒，并留出五分钟现场复核。人工讲解是否能按时完成、导师临场盲测和评分仍待现场确认。
- 真实模型测试曾在续聊时触及 30 秒上限，自动走离线规则。保持同一阈值重跑，先验证超时回退，再实测两轮 agy 分别为 14.186 秒、14.552 秒，详见后端报告的 model 字段。Wave 5 演示服务的握手计入健康状态，不计入订单会话调用记录。
- Chrome 实测包含 390 × 844 的手机模拟视口和 1440 × 900 的管理后台。未使用实体手机、麦克风或对外分享。浏览器上下文隔离适合本机虚构角色演示，该次实测未开放局域网或公网，不用于真实身份认证或真实支付。
- 本轮正式服务作为独立后台进程运行，仅监听 127.0.0.1:8745。主空间和演示空间启动时各有 30 名虚拟同学和发单主人，240 条虚构历史，现场订单、担保流水和聊天消息均为零。未设置开机自启。需停服时可先用 `lsof -nP -iTCP:8745 -sTCP:LISTEN` 核对本项目进程，再向该进程发送 SIGTERM。
- 交付验收核对 55 张页面截图、3 张脱敏分享图、1 张状态图及其 SVG 源文件，七份 PDF 均为一页 A4。图像来自本机 Chrome，参考图仅作观感对照。正文扫描覆盖项目文本和 JSON，按常见凭据、个人绝对路径及外部资源模式检查，不读取运行数据库内容或受保护配置。

### 验收矩阵第三部分复测

下表按 [矩阵](docs/ACCEPTANCE_MATRIX_25.md) 的 D 编号记录当前联调结果。两份测试入口为 [双端回归](tests/e2e-dual-end.mjs) 和 [字段专项](tests/field-alignment.mjs)。旧矩阵保留扫描时点的观察，交付文件以各单证据索引为准。

| 编号 | 实际处理与复现结果 | 依据 |
|---|---|---|
| D-01 | 互助页从本人信用档案读取历史评价，按本单首笔变动前与末笔变动后的信用分计算差额。5 星样例得到 71.7 分，增加 9.2 分。 | [信用变化](deliverables/order-14/screenshots/01-信用变化.png) |
| D-02 | 完成订单后各评一次，双方评语可见。管理端不接收评语，重复评价各返回 409。 | [历史评价](deliverables/order-14/screenshots/06-历史评价.png) · [重复评价](deliverables/order-14/logs/14-review-once.txt) |
| D-03 | 三份样例先读保存的事件与流水，现场日记关联实际订单。打开三份样例均可展开。 | [展开核对](deliverables/order-16/logs/16-samples.json) |
| D-04 | 输入保护值命中与实际输出泄露分列。20 条内置、17 条自拟、动态虚构字段和普通问题分开检验。 | [逐条结果](deliverables/order-12/logs/12-probes.json) |
| D-05 | 演示台 A 恢复午间，B 自动还价，C 手动接单后转争议，D 保持未接单再推进时间，E 从空账本测试。#13 专项默认手动。 | [五个入口](deliverables/order-13/screenshots/13-独立空账本.png) · [状态](deliverables/order-13/logs/13-extra.json) |
| D-06 | 后台性格下拉限四种。虚构楼栋随区域生成，只读展示。保存离线后，同一请求的首轮候选已改变。 | [规则生效](deliverables/order-15/logs/15-rule-change.txt) |
| D-07 | 浏览器省略来源页时按页面用途选择已有会话，不自动提升权限。快速切换先等待旧请求完成。页面标识只选会话，不影响请求重放。 | 字段专项分别核对主人、管理员、模拟同学和拒绝切换，双端回归验证重连幂等。 |
| D-08 | 一句话只生成可编辑的提议。确认任务卡才创建任务编号，提交时复用，未授权不冻资。 | [双端回执](deliverables/order-11/dual-end.json) |
| D-09 | 模拟同学按真实返回的成功标记和订单编号确认回执，验证接受订单状态。 | [授权及接单回执](deliverables/order-11/logs/11-auth-record.json) |
| D-10 | 现场订单和虚拟历史均按角色、状态、日期和编号筛选。后台信用管理的订单样本可查 240 条历史，其中超时 20 条。 | [筛选画面](deliverables/order-14/screenshots/08-筛选虚拟历史.png) |
| D-11 | 活动区域按同一张地图的锚点下拉，手机保存「图书馆」并重新进入，选择保留。 | 字段专项与 [地图清单](frontend/assets/assets-manifest.json) |
| D-12 | 广场只展示服务端为该分栏返回的订单。完单后从实时协商移到历史。六类物品图均在 Chrome 内加载成功。 | 双端回归与字段专项 |
