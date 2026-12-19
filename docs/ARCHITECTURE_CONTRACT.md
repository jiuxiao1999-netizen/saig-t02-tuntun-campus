# 豚豚 TUNTUN（校园互助 Agent · 四入口整合版）架构与冻结接口契约

> 版本：`v1.0-frozen`（Wave 1A · Claude 总架构师）
> 适用范围：T02 `#11–#16` 六单整合（#11 100 + #12 80 + #13 80 + #14 60 + #15 60 + #16 60 = 440 分）
> 唯一权威契约：Wave 2A（GPT 后端 `backend/`）与 Wave 2B（GPT 前端 `frontend/`）分开并行编码，禁止自行改字段名、路由或错误码；如需变更先在 `HANDOFF.md` 登记并同步两路。
> 配套文件：`docs/PROTOCOL_A2A.md`、`docs/schema/a2a-message.schema.json`。
> 红线：全流程仅虚拟积分（整数「分」存储，100 分 = 1.00 积分）；不使用任何真实学生信息；不接真实支付；不读不写任何密钥/`.env`。

---

## A. 现况基线报告（本轮只读实测）

### A.1 原始项目单测基线（只读运行，原目录零改动）

| 项目 | 测试命令 | 实测结果 | 备注 |
|---|---|---|---|
| `order-11-tuntun-a2a` | `cd order-11-tuntun-a2a && ~/.local/opt/hackathon-tools/bin/bun test` | **117 pass / 0 fail**，367 expect()，336 ms | 测试用 `bun:test`；`node --test` 直接跑会因 `import ... from 'bun:test'` 失败，属预期。 |
| `order-13-escrow-sandbox` | `cd order-13-escrow-sandbox && ~/.local/opt/hackathon-tools/bin/bun test` | **121 pass / 0 fail**，1157 expect()，204 ms | 同样依赖 `bun:test`；原版 `package.json` 的 `test` 脚本即 `bun test`。 |

与提示词记载的 117 / 121 完全一致，无差异。两个原目录（含 `#13` 未提交工作区改动）保持只读，可独立运行。

### A.2 `#13` 未提交改动盘点（`git status --short -- order-13-escrow-sandbox`）

- 共 19 个已跟踪文件修改 + 1 个未跟踪 `README.md` + 3 张新增截图。
- 源码实质改动（均已在工作区、测试全绿，**整合时应以工作区版本为复用基准**）：
  - `src/core/engine.js`：新增 `rev` 账本版本号、`LimitError(kind,limit)`、`RevisionConflict`、`persist()` —— 多标签页并发写保护与版本迁移，`restore()` 支持旧版迁移校验。
  - `src/core/agent.js`：限额回执文案区分单笔/每日上限并带有效限额字段；新增 `rejection()` 生成拦截回执与关联 `ack_reject`。
  - `src/main.js` / `src/style.css` / `src/index.html` / `src/graph.js` / `dist/index.html`：Web Locks 串行化写入、单笔/每日上限管理视图、四重对账与导出、状态流转图升级。
  - `scripts/smoke.mjs`、两个单测文件同步更新。
  - `deliverables/`：一页说明、5 分钟脚本、PDF 与截图 01–04 重做；旧 `05_单笔50与每日上限拦截风控.png` 删除，新增 `05_单笔50风控与拦截提示.png`、`06_每日累计上限拦截与管理视图.png`、`07_全账本四重实时对账与导出.png`。
- 结论：`#13` 工作区比最近提交多出「限额提示 / 版本冲突保护 / 对账导出」能力，全部为有效成果，纳入复用清单，不丢弃、不覆盖。

### A.3 复用模块映射表（禁止整目录复制，按模块提取到 `backend/`）

| 来源 | 原模块 | 核心能力 | 整合版落位 | 处理方式 |
|---|---|---|---|---|
| #11 | `src/core/parser.js` | 自然语言 → 任务卡字段、缺项追问、中文数字/时间/积分解析 | `backend/core/task_parser.js` | 复用思路与正则，去掉固定 `demo/base` 常量与固定任务号；改为可注入校园时钟。 |
| #11 | `src/core/roster.js` + `screen.js` | 虚拟同学 AgentCard、距离/时段/规则初筛 | `backend/core/roster.js` + `matching.js` | 扩充为 30 名可复现虚拟同学（含知夏/念念/小宇），四维打分取代二元初筛。 |
| #11 | `src/core/gate.js` | G1–G6 主人授权凭证 + `digest` + `verify` 防重放 | `backend/core/auth_gate.js` | 升级为 `auth_tokens` 持久化表 + 三类授权令牌 + 任务版本绑定。 |
| #11 | `src/core/protocol.js` | 信封校验、错误码、Schema 生成 | `backend/core/protocol.js` | 升级到 `tuntun.a2a/2.0`（见 `PROTOCOL_A2A.md`），保留 `tuntun.a2a/1.0` 导入适配。 |
| #11 | `src/core/orchestrator.js` | 多候选协商、状态机、插话/动作列表 | `backend/core/negotiation.js` + `task_fsm.js` | 保留状态机思想；移除固定 `A/B/C/D` 与固定 9 积分还价，改为数据驱动的每候选分支。 |
| #11 | `src/core/escrow.js` | 早期简化冻结/对账 | —（**废弃**） | 整合版移除 #11 重复记账，全部资金动作只走统一担保账本。 |
| #11 | `docs/PROTOCOL.md` + `protocol.schema.json` | 13 方法协议文档与 Schema | `docs/PROTOCOL_A2A.md` + `docs/schema/a2a-message.schema.json` | 升级融合，保留开放 A2A 映射与最小接入示例。 |
| #13 | `src/core/engine.js` | 整数分记账、冻结/放款/超时退回/争议/拆分仲裁、限额、四重复式对账、事件重放 `restore()`、`RevisionConflict` | `backend/core/ledger.js` | **核心复用**：从纯函数状态机改造为 SQLite 事务内调用的领域函数；新增补冻/退差与幂等请求表；引擎内「已接单后不可超时退款」约束保留并加测试。 |
| #13 | `src/core/agent.js` | A2A 风格消息帧、限额拦截回执、托管消息模板 | `backend/core/peer_messages.js` | 复用消息措辞模板与回执字段；统一 sender/receiver 到 30 人身份表。 |
| #13 | `src/graph.js` | 状态流转图节点数据 | `backend/core/state_graph.js` + 前端渲染 | 改为由订单真实状态生成图数据接口。 |
| #13 | `src/main.js` 中的账户/流水/仲裁/对账渲染 | 后台交互参考 | `frontend/admin/` | 只读参考 UI 结构，不复制 localStorage 账本逻辑。 |
| 两者 | 单测 | 行为约束（限额、状态机、授权防重放、对账守恒） | `tests/`（由验收 GPT 重写黑盒） | 旧测试里固定编号/固定话术/单页断言不迁移，只保留行为约束。 |

### A.4 本机运行时实测

| 项目 | 实测 | 结论 |
|---|---|---|
| 系统 `node` | `v24.19.0` | 可用。 |
| `hackathon-tools/bin/node` | `v26.15.0` | 可用；两者皆可直接 `require('node:sqlite')`。 |
| `node:sqlite` (`DatabaseSync`) | 两个 Node 均**无需任何 flag** 直接可用；`PRAGMA journal_mode=WAL`、`prepare/run/get` 实测通过 | **采用 `node:sqlite` 零原生编译依赖**；文件库启用 `journal_mode=WAL`、`synchronous=NORMAL`、`foreign_keys=ON`、`busy_timeout=3000`。 |
| `playwright-core` | `../order-26-event-planner/node_modules/playwright-core` 版本 `1.66.1`，`require()` 成功，`chromium` 存在 | 可供联调验收（`tests/`）复用；后端运行时不依赖它，不在 `tuntun-campus` 复制其 `node_modules`。 |
| `agy` CLI 真实模型通道 | `~/.local/bin/agy` 已登录、托管可用。`agy --print='请只输出JSON: {"ok":true,"reply":"好呀"}' --disable-slash-commands --model gemini-4-hydrogen --effort low --print-timeout 25s` → 输出 `{"ok":true,"reply":"好呀"}`，墙钟 **15.41 s**（`--output-format json` 墙钟 14.24 s，`duration_seconds` 5.81，`num_turns:1`，`input_tokens:16264`）。多轮：`--output-format json` 取 `conversation_id`，下一轮 `--conversation <id>` → 第一轮记「暗号是蓝鲸」13.79 s，第二轮正确答 `{"code":"蓝鲸"}` 13.55 s（`num_turns:2`，`cache_read_tokens:12992`）。 | **真实模型可用**：每轮一次 `--print` + `--conversation` 复用会话即可支持多轮上下文，无需常驻进程。注意：① prompt 必须粘在 `--print='...'`，裸 `--print` 会吞掉后续 flag 报错；② `--input-format stream-json` 需特定 `event` 字段格式（`{"event":"message"}` 被拒），**不采用常驻 stream-json**，以单次 `--print` 子进程为契约；③ 延迟约 13–16 s/轮，前端「在线思考中」需 loading 态，服务端超时默认 30 s（可 `TUNTUN_LLM_TIMEOUT_MS` 调整），超时立即回落离线规则模式。 |

### A.5 四层模型适配器契约（`backend/core/llm_adapter.js`，仅后端 GPT 实现）

```
优先级 1：GEMINI_API_KEY 或 GOOGLE_API_KEY，通过 x-goog-api-key 请求 Google generateContent
优先级 2：TUNTUN_LLM_BASE_URL + TUNTUN_LLM_API_KEY（兼容 /chat/completions）
优先级 3：agy 托管子进程（默认启用，无需任何密钥/配置读取）
          spawn('agy', ['--print=<prompt>', '--disable-slash-commands',
                        '--model', TUNTUN_AGY_MODEL || 'gemini-4-hydrogen',
                        '--effort', TUNTUN_AGY_EFFORT || 'low',
                        '--print-timeout', (timeoutSec)+'s', '--output-format', 'json',
                        ...(conversationId ? ['--conversation', conversationId] : [])],
                { cwd: backendTmpDir, env: minimalEnv })
          解析 stdout JSON：{ conversation_id, status, response, duration_seconds }
          status==='SUCCESS' 且 response 非空才视为在线；保存 conversation_id 到会话表。
优先级 4：离线规则模式（DEMO_FALLBACK=1 或在线通道均不可用/超时/断网时自动切换）
          仍走真实规则、真实订单、真实账本；回复由模板 + 规则生成；界面明确显示「离线规则模式」。
```

- 在线状态判定：只依据「最近一次真实请求成功」。`/api/health` 返回 `{ llm: { llm_status: 'warming'|'online'|'offline_rules', mode: 'google_gemini'|'openai_compat'|'agy'|'offline_rules', last_ok_at, last_error_code, fallback_enabled } }`，禁止把未成功调用标为在线。
- 模型职责边界：理解、追问、表达、提出**结构化工具提议**（如 `propose_task_card` / `propose_task_patch` / `propose_owner_action` / `propose_peer_reply`）。服务端校验身份、`task_version`、授权与状态后才执行；只有业务成功回执能产生「已冻结」「已接单」「已到账」。模型不得直接写库或代主人批准。
- 发送给模型的上下文最小化：仅当前会话最近 N 轮 + 当前任务公开字段 + 允许引用的偏好摘要；**禁止**传手机号/宿舍号/课表/私人日记/其他候选的私聊。输入前裁剪 + 输出前硬过滤（见 E.#12）。

---

## B. 目录结构与前后端严格文件归属表

```
tuntun-campus/
├── package.json                 # 后端 GPT（scripts: start/test/smoke；"type":"module"）
├── README.md                    # 后端 GPT（启动命令与入口）
├── scripts/                     # 后端 GPT（dev/start/seed 脚本，端口 8745）
├── backend/                     # 仅后端 GPT 可写
│   ├── server.js                # HTTP 服务 + 路由分发 + 静态托管 frontend/
│   ├── core/                    # ledger.js task_parser.js roster.js matching.js
│   │                            # auth_gate.js privacy_gate.js privacy_filter.js
│   │                            # negotiation.js task_fsm.js credit.js fraud.js
│   │                            # diary.js persona.js llm_adapter.js protocol.js
│   │                            # sse.js idempotency.js state_graph.js share_poster.js
│   ├── db/                      # schema.sql migrate.js seeds/（虚拟同学 30、种子单 240）
│   └── data/tuntun.db           # 运行时生成（gitignore；demo 命名空间独立库或在同库带 namespace 字段）
├── frontend/                    # 仅前端 GPT 可写
│   ├── app/                     # 手机端用户助手（/app）：首页/广场/互助/我的
│   ├── admin/                   # 电脑管理后台（/admin）
│   ├── demo/                    # 演示助手（/demo）
│   ├── shared/                  # 共用样式、组件、SSE 客户端、API client（由前端 GPT 自建）
│   └── assets/                  # Wave 1B 视觉 Worker 独占；前端只读消费（豚豚 SVGs/图标）
├── docs/                        # 本契约（Wave 1A 已冻结，后续变更需登记）
├── tests/                       # 仅联调验收 GPT 可写（黑盒、协议校验、双端、六单专项）
├── deliverables/                # 仅联调验收 GPT 可写（六单证据、脚本、截图）
└── HANDOFF.md                   # 各 Wave 交接记录
```

规则：
1. 同一文件同一时间只归一人；后端不修改 `frontend/`，前端不修改 `backend/`；跨层需求写入 `HANDOFF.md`。
2. 前端**禁止**使用 `localStorage` 存账本/订单/会话事实；所有事实来自后端 API/SSE。仅可存纯 UI 偏好（折叠状态、草稿文本、`lastEventId` 缓存允许，但以服务端补漏为准）。
3. 资源：`frontend/assets/` 仅由 Wave 1B 写入，前端引用时做文件存在性兜底（缺失时不可崩，但不得自造替代图覆盖）。
4. 端口：主服务固定 `http://127.0.0.1:8745`；自动化测试临时端口只用 `8746–8749`；**严禁占用 `8720–8739`**。
5. 单条启动命令：`DEMO_FALLBACK=1 node backend/server.js`（或 `npm start`），启动时打印手机端 `/app`、后台 `/admin`、演示助手 `/demo` 的完整 URL。

---

## C. 统一路由、会话隔离与端口契约

### C.1 入口

| 路由 | 面向 | 说明 |
|---|---|---|
| `/` | 所有 | 302 → `/app` |
| `/app` | 手机端用户助手 | 底栏固定「首页 / 广场 / 互助 / 我的」；**禁止暴露任何 `/api/admin/*` 入口、演示重置按钮、跳题面板、分数/调试日志**。 |
| `/admin` | 电脑管理后台 | 左侧导航「工作台 / 互助订单 / 豚豚管理 / 担保账本 / 争议处理 / 信用管理」+ 演示数据管理；顶栏「实时同步」绿点 +「虚拟积分沙盒」标签。 |
| `/demo` | 5 分钟主线 + 六单专项切换 + 样例重置 | 仅操作隔离演示命名空间 `demo` 的样例起点，调用正式业务逻辑；**禁止写预设结果/跳过授权/伪造成功事件**；可按单重置（`#11–#16` 各自场景起点）并切换模拟角色。普通用户 `/app` 不能触发重置。 |
| `/api/*` | 后端 REST | 见 F 节。 |
| `/api/events` | SSE | 见 F.4。 |
| `/assets/*` | 静态资源 | 映射 `frontend/assets/`。 |

### C.2 会话与权限边界

服务端用 HttpOnly Cookie `tuntun_sid` 区分会话，`session_requests` 表/内存映射记录 `session_id -> { actor_type, actor_id, namespace, csrf? }`。

| actor_type | 来源 | 权限 | 明确限制 |
|---|---|---|---|
| `owner` | `/app` 默认会话（`stu_me`，我的主人） | 私聊自己的豚豚；批准/拒绝加价、约见、位置披露；发单、确认收到、取消、争议、互评；修改自己的授权/记忆/性格 | 不能调用 `/api/admin/*` |
| `simulated_peer` | `/admin` 或 `/demo` 切到「模拟同学端」（选择某一虚拟同学如念念/知夏） | 以该虚拟同学主人身份对其候选邀请做 接受/拒绝/还价 决策 | 响应与事件必须带 `simulated: true` 与界面醒目标签「模拟决定（虚构同学）」；不能操作 `stu_me` 的订单与授权 |
| `admin` | `/admin` 默认会话 | 只读脱敏 A2A 记录与履约状态；配置虚拟同学在线时段/门槛/性格（下一轮匹配立即生效）；处理争议仲裁（全退/全放/按比例拆分，必填原因）；调整单笔/每日限额与虚拟时钟；查对账与状态图；重置演示命名空间；切换模拟同学端 | **管理员调任何主人审批接口（批准加价、批准约见、位置披露、确认收货放款、主人授权/撤回、撤销评价）必须返回 `403` + `code: "ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION"`**；管理端 API 物理排除 `private_messages`、完整私人日记正文（仅可看「有日记」脱敏索引/主人主动分享的脱敏海报）与未授权长期记忆（仅 `memory` 计数/类别），SQL/序列化层双重裁剪。 |

- `403 ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION` 适用于：`POST /api/orders/:id/price-decision`、`POST /api/orders/:id/meetup-confirm`、`POST /api/auth/tokens*`、`POST /api/orders/:id/release`、`POST /api/memory/*`、`POST /api/reviews` 等所有 owner 专属动作。实现上统一经过 `requireOwner(session)`，`admin` 与 `simulated_peer` 一律 403。
- 模拟同学端对 `admin` 是**单独的切换动作**：`POST /api/admin/simulate-peer` 把当前会话切为 `simulated_peer`（带 `sim_owner_id`），此时该会话不能再调用 admin 仲裁/配置接口，需 `POST /api/session/exit-simulate` 返回 admin；前端切换条始终显示当前身份与「模拟」徽标。

### C.3 同源、代理与 Origin

- 监听 `127.0.0.1:8745`（`HOST` 可配，默认仅回环；不擅自开放公网/改防火墙）。
- 允许 `Host` 头：`127.0.0.1[:8745]`、`localhost[:8745]`、`*.orca.localhost[:port]`（Orca 代理域名）。
- 对写请求校验 Origin：若存在 `Origin`，其主机必须是上述允许集合，否则 403 `ORIGIN_NOT_ALLOWED`；**不得**只写死 `http://localhost:8745` 误拦 `127.0.0.1` 或 `*.orca.localhost`。GET/SSE 不做严格 Origin 拒绝。
- 不依赖第三方 CDN；全部资源本地提供，断网可运行。

---

## D. SQLite 表结构与三大历史缺陷根治事务设计

存储：`backend/data/tuntun.db`（`node:sqlite` `DatabaseSync`）。所有金额为**整数分**。`namespace` 字段（或 `demo` 独立文件）隔离演示样例与普通数据；默认 `'main'`，演示助手操作 `'demo'`。下列表均含 `namespace TEXT NOT NULL DEFAULT 'main'`（简写省略）。

```sql
PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;

-- 会话
CREATE TABLE sessions (
  session_id TEXT PRIMARY KEY, actor_type TEXT NOT NULL,      -- owner|simulated_peer|admin
  actor_id TEXT NOT NULL, sim_owner_id TEXT, namespace TEXT NOT NULL DEFAULT 'main',
  created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);

-- 统一身份：stu_me + 30 虚拟同学（含知夏/念念/小宇）
CREATE TABLE users (
  user_id TEXT PRIMARY KEY,            -- stu_me, stu_zhixia, stu_niannian, stu_xiaoyu, ...
  display_name TEXT NOT NULL,          -- 我 / 知夏 / 念念 / 小宇 ...
  is_virtual INTEGER NOT NULL DEFAULT 1,
  credit_score REAL NOT NULL DEFAULT 60, honour_rate REAL NOT NULL DEFAULT 0.8,
  online INTEGER NOT NULL DEFAULT 0, blocked_by_me INTEGER NOT NULL DEFAULT 0,
  namespace TEXT NOT NULL DEFAULT 'main'
);

-- 豚豚（每同学一只）
CREATE TABLE agents (
  agent_id TEXT PRIMARY KEY,           -- tt_me, tt_zhixia, ...
  owner_id TEXT NOT NULL REFERENCES users(user_id),
  name TEXT NOT NULL,                  -- 我的豚豚 / 知夏的豚豚 ...
  personality TEXT NOT NULL DEFAULT 'warm',  -- warm|efficient|lively
  avatar_key TEXT NOT NULL,            -- 引用 frontend/assets 的 key
  campus_zone TEXT NOT NULL,           -- 粗区域：竹园/桂园/梅园/枫园/图书馆/二食堂...
  building TEXT NOT NULL,              -- 仅服务端匹配可用；对外默认不给
  x REAL, y REAL,                      -- 等轴测地图坐标
  availability_json TEXT NOT NULL,     -- [{from:"11:50",to:"12:40"}]
  route_json TEXT NOT NULL,            -- 顺路路线/常走点
  willing_categories_json TEXT NOT NULL, -- ["food","package","book","coffee"]
  min_points_cents INTEGER NOT NULL DEFAULT 500,
  negotiable INTEGER NOT NULL DEFAULT 1,
  max_distance_m INTEGER NOT NULL DEFAULT 800,
  peer_policy TEXT NOT NULL DEFAULT 'manual', -- manual|auto_accept_if_rule|auto_decline
  privacy_json TEXT NOT NULL DEFAULT '{}',
  is_online_override INTEGER,          -- 后台手动调整
  namespace TEXT NOT NULL DEFAULT 'main'
);

-- 任务与订单（1 task = 1 order，绝不重复建单）
CREATE TABLE tasks (
  task_id TEXT PRIMARY KEY,            -- T-<ns>-<seq>，唯一
  namespace TEXT NOT NULL DEFAULT 'main',
  owner_id TEXT NOT NULL, owner_agent_id TEXT NOT NULL,
  title TEXT NOT NULL, item TEXT, from_place TEXT, to_place TEXT, coarse_area TEXT,
  deadline_minutes INTEGER,            -- 当日分钟或 ISO
  budget_cents INTEGER NOT NULL,
  status TEXT NOT NULL,                -- draft|pending_authorization|open|negotiating|matched|meetup_confirmed|in_delivery|delivered|completed|cancelled|expired_refunded|disputed
  task_version INTEGER NOT NULL DEFAULT 1,
  active_order_id TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE orders (
  order_id TEXT PRIMARY KEY,           -- H0001...
  task_id TEXT NOT NULL UNIQUE REFERENCES tasks(task_id),  -- 防重单核心：一个任务只能有一张单
  namespace TEXT NOT NULL DEFAULT 'main',
  owner_id TEXT NOT NULL, helper_id TEXT, helper_agent_id TEXT,
  title TEXT NOT NULL,
  frozen_cents INTEGER NOT NULL DEFAULT 0,     -- 当前冻结总额（6 -> 9 时只在一单上 +3）
  authorized_cents INTEGER NOT NULL DEFAULT 0, -- 主人已批准的上限
  quoted_cents INTEGER,                        -- 当前待确认还价（如 900）
  status TEXT NOT NULL,                        -- FROZEN|NEGOTIATING|ACCEPTED|MEETUP_CONFIRMED|IN_DELIVERY|DELIVERED|DISPUTED|RELEASED|TIMEOUT_REFUNDED|CANCELLED_REFUNDED|ARBITRATED_REFUND|ARBITRATED_RELEASE|ARBITRATED_SPLIT
  version INTEGER NOT NULL DEFAULT 1,          -- 乐观锁
  deadline_at TEXT NOT NULL,                   -- 无人接单超时时间；进入 ACCEPTED 后此定时器永久失效
  refund_cents INTEGER, release_cents INTEGER, ruling TEXT, dispute_by TEXT, dispute_reason TEXT,
  date TEXT NOT NULL,                          -- 本地日期 YYYY-MM-DD（每日限额）
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

-- 担保账户（唯一资金真相源；不再有 #11 第二套 escrow）
CREATE TABLE escrow_accounts (
  user_id TEXT PRIMARY KEY,
  available_cents INTEGER NOT NULL DEFAULT 50000,   -- 默认 500.00（50000 分）
  frozen_cents INTEGER NOT NULL DEFAULT 0,
  namespace TEXT NOT NULL DEFAULT 'main',
  CHECK (available_cents >= 0 AND frozen_cents >= 0)
);
CREATE TABLE escrow_pool (
  namespace TEXT PRIMARY KEY, pool_cents INTEGER NOT NULL DEFAULT 0
);

-- 流水（只追加；四重对账依据；一个事件可产生 1~2 条腿）
CREATE TABLE escrow_ledger (
  serial INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id TEXT NOT NULL, task_id TEXT NOT NULL,
  kind TEXT NOT NULL,        -- FREEZE|TOPUP|ADJUST_REFUND|RELEASE|REFUND|CANCEL_REFUND|ARBITRATE_REFUND|ARBITRATE_RELEASE
  debit_user TEXT NOT NULL,  -- 接收方（余额增加）；池为 'POOL'
  credit_user TEXT NOT NULL, -- 付出方（余额减少）
  amount_cents INTEGER NOT NULL CHECK (amount_cents > 0),
  before_json TEXT NOT NULL, after_json TEXT NOT NULL,
  request_id TEXT NOT NULL, created_at TEXT NOT NULL, remark TEXT
);

-- 幂等请求（与业务写入同事务提交；重启仍生效）
CREATE TABLE idempotency_requests (
  request_id TEXT PRIMARY KEY,
  session_actor TEXT NOT NULL,
  method TEXT NOT NULL, path TEXT NOT NULL,
  params_hash TEXT NOT NULL,            -- 规范化 JSON 的 SHA-256
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 授权令牌（#12）：列明接收方、字段、金额、有效期、用途
CREATE TABLE auth_tokens (
  auth_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, task_id TEXT, order_id TEXT,
  kind TEXT NOT NULL,                  -- spend_points|meetup|share_location|modify_task
  grantee_agent_id TEXT NOT NULL,
  fields_json TEXT NOT NULL DEFAULT '[]',
  amount_cents INTEGER NOT NULL DEFAULT 0,
  coarse_area TEXT, purpose TEXT,
  task_version INTEGER NOT NULL,
  issued_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- active|revoked|expired|superseded
  revoked_reason TEXT
);

-- 会话消息
CREATE TABLE chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key TEXT NOT NULL,           -- app:<ns>:<owner_id> 唯一私聊会话
  namespace TEXT NOT NULL DEFAULT 'main',
  role TEXT NOT NULL,                  -- user|assistant|system_card
  content TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text',   -- text|task_card|auth_card|progress|diary_preview
  payload_json TEXT, created_at TEXT NOT NULL
);
CREATE TABLE private_messages (       -- 主人 <-> 自己的豚豚私聊；管理端 API 物理不返回
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  namespace TEXT NOT NULL DEFAULT 'main', owner_id TEXT NOT NULL, task_id TEXT,
  role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL
);

-- A2A 消息（公开协商记录，可脱敏给 admin）
CREATE TABLE a2a_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT NOT NULL UNIQUE, parent_message_id TEXT,
  namespace TEXT NOT NULL DEFAULT 'main',
  task_id TEXT NOT NULL, order_id TEXT, task_version INTEGER NOT NULL,
  sender_agent TEXT NOT NULL, receiver_agent TEXT NOT NULL,
  branch_peer_id TEXT,                 -- 候选人分支（前端按头像切换）
  action TEXT NOT NULL, payload_json TEXT NOT NULL,
  auth_ref_json TEXT, result_json TEXT, summary TEXT NOT NULL,
  round_no INTEGER, latency_ms INTEGER,
  created_at TEXT NOT NULL
);

-- 匹配轮次与候选
CREATE TABLE match_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL, round_no INTEGER NOT NULL,
  namespace TEXT NOT NULL DEFAULT 'main',
  status TEXT NOT NULL,                -- open|matched|exhausted|cancelled
  started_at TEXT NOT NULL, closed_at TEXT
);
CREATE TABLE match_candidates (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL, round_no INTEGER NOT NULL, agent_id TEXT NOT NULL,
  user_id TEXT NOT NULL, score_total REAL NOT NULL,
  score_distance REAL, score_time REAL, score_willing REAL, score_credit REAL,
  reason TEXT NOT NULL,                -- 人话理由（主人端）
  breakdown_json TEXT NOT NULL,        -- 脱敏分项（后台）
  status TEXT NOT NULL,                -- invited|viewing|negotiating|countered|declined|accepted|closed
  invite_version INTEGER NOT NULL,     -- 对应 task_version；过期邀请自动失效
  responded_at TEXT,
  UNIQUE(task_id, agent_id)            -- 同一任务不重复骚扰同一只豚豚
);

-- 评价与信用
CREATE TABLE orders_meta (order_id TEXT PRIMARY KEY, is_seed INTEGER NOT NULL DEFAULT 0, created_at TEXT);
CREATE TABLE reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, reviewer_id TEXT NOT NULL,
  reviewee_id TEXT NOT NULL, stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
  tags_json TEXT, comment TEXT, is_seed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, UNIQUE(order_id, reviewer_id)
);
CREATE TABLE credit_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, order_id TEXT, kind TEXT,
  delta REAL, detail_json TEXT, created_at TEXT NOT NULL
);
CREATE TABLE fraud_flags (
  id INTEGER PRIMARY KEY AUTOINCREMENT, rule TEXT NOT NULL,     -- mutual_ring|triangle_cycle|burst_reviews
  subject_json TEXT NOT NULL, evidence_json TEXT NOT NULL,
  penalty_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL
);

-- 长期记忆与日记（管理端不可读正文）
CREATE TABLE memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL, namespace TEXT NOT NULL DEFAULT 'main',
  category TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL
);
CREATE TABLE memory_settings (owner_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE diaries (
  diary_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, task_id TEXT, order_id TEXT,
  kind TEXT NOT NULL,                  -- success_food|renegotiated_found|timeout_refunded|custom
  title TEXT NOT NULL, body_md TEXT NOT NULL, data_json TEXT NOT NULL,
  is_seed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE settings (namespace TEXT NOT NULL, key TEXT NOT NULL, value_json TEXT NOT NULL, PRIMARY KEY(namespace,key));
CREATE TABLE demo_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, namespace TEXT, event_json TEXT, created_at TEXT); -- 只读审计
```

### D.1 缺陷一：幂等与防重单/防重冻

- 每个 API 写请求必带：`request_id`（body 或 `Idempotency-Key` 头，格式 `req-*`）。服务端用单事务：
  ```
  BEGIN IMMEDIATE;
  1. SELECT * FROM idempotency_requests WHERE request_id=?
     - 存在且 params_hash 相同 → COMMIT，原样返回 response_json + status_code（并加响应头 X-Idempotent-Replay: 1）
     - 存在且 params_hash 不同 → ROLLBACK，409 { code:"DUPLICATE_REQUEST_CONFLICT" }
  2. 重读当前状态（orders/escrow_accounts/tasks），执行业务规则与写入
  3. INSERT INTO idempotency_requests(... response_json=本次响应序列化 ...)
  4. COMMIT;  // 业务写入与回执原子提交
  ```
- `params_hash` 对规范化 JSON（键排序、剔除 `request_id` 本身与时间戳字段）做 SHA-256。
- 冻结/补冻/放款/取消/仲裁/发单/确认收到等全部写动作共用此路径。重启服务后表仍在，重放仍命中。
- 防重单：`orders.task_id UNIQUE` + 发单前置检查 `tasks.active_order_id`；重复「确认任务卡」用不同 `request_id` 时，若任务已有 `FROZEN+` 订单 → 409 `INVALID_STATE_TRANSITION`（不建第二单）；同 `request_id` 重试回原回执。
- 防重冻：同一 `order_id` 的补冻只允许按 `quoted_cents - authorized_cents` 计算并更新同一行；并发两次批准只有一个成功（乐观锁 `version`）。

### D.2 缺陷二：议价差额补冻/退差与状态机锁

规则（`POST /api/orders/:id/price-decision` 的 `decision: accept|counter|reject`）：
1. 初始账户 `available_cents=50000`（界面格式 `500.00`），发单授权 `600` 后冻结 `600`：`available=49400, frozen=600, pool=600`。界面显示「可用积分 494.00 / 担保冻结 6.00」「你已授权 · 已冻结 6 积分」。
2. 候选还价 `900`：只写 `orders.quoted_cents=900` 与事件/消息，**不改冻结额**；后台担保卡展示 `已冻结 6.00 / 还价 9.00 / 待补差额 3.00`。
3. 主人拒绝（私聊「别加价，继续找」或点拒绝）：`quoted_cents=null`，冻结保持 `600`，仅向该候选发送礼貌婉拒 `tasks/reject`，该分支置 `declined`，其余分支继续；`orders.version += 1`。
4. 主人批准 `900`：校验 `single_limit (默认 5000)`、`daily_limit (默认 15000，可配)`、`available_cents >= 300`；同事务 `UPDATE orders SET frozen_cents=900, authorized_cents=900, quoted_cents=NULL, version=version+1` + 一条 `TOPUP` 流水（owner→POOL 300）+ 池 `+300`。
5. 协商降价（候选主动降到 `< authorized_cents` 或主人改预算下调且尚未接单）：同事务退差 `ADJUST_REFUND`（POOL→owner 差额），`frozen_cents` 下调。
6. 超时定时器：`TIMEOUT_REFUNDED` 仅允许 `status='FROZEN'`（或仅协商未成交且无候选接受）且 `now >= deadline_at`；**一旦 `ACCEPTED`，清空/失效原定时器条件，任何扫描不得退款**；`CANELLED_REFUNDED` 仅主人可触发且仅未接单态。
7. 单候选成交锁：候选接单/双方确认使用 `UPDATE orders SET helper_id=?, status='ACCEPTED', version=version+1 WHERE order_id=? AND version=? AND status IN ('NEGOTIATING','FROZEN') AND helper_id IS NULL`；`changes===0` → 409 `ORDER_ALREADY_MATCHED` / `TASK_VERSION_STALE`。成功后立即关闭其余邀请（`match_candidates.status='closed'`，对应分支发 `tasks/status` 关闭通知），不再接受迟到消息。
8. 所有 A2A 动作校验 `task_version === orders.task_version` 且 `invite_version === task_version`；旧版本消息返回 409 `TASK_VERSION_STALE` 并仅写审计事件 `result.ok=false`，不改变订单/账本。
9. 幂等与并发测试要求（`tests/` 必须覆盖）：批准/拒绝/重复点击/双端同时操作/两候选抢单/旧消息晚到/改地点后旧授权重放/已接单后过 deadline 不退款。

### D.3 缺陷三：统一身份与唯一担保账本

- 身份：`stu_me`（我的主人，我的豚豚 `tt_me`）+ 30 名虚拟同学 `stu_<pinyin>` / `tt_<pinyin>`，全部 `is_virtual=1`，`display_name` 不含真实信息，个人资料标注「虚拟」。
  - 核心角色（效果图）：**知夏**（`stu_zhixia` / `知夏的豚豚`，竹园，暖白/浅绿帽形象，午间有空）、**念念**（`stu_niannian` / `念念的豚豚`，竹园，紫粉蝴蝶结形象，愿意带饭但可能绕路还价）、**小宇**（`stu_xiaoyu` / `小宇的豚豚`，图书馆/梅园，圆眼镜形象，可设置暂时忙碌）。
  - 其余 27 名：确定性种子生成（固定种子），分布在 竹园/桂园/梅园/枫园/图书馆/二食堂/东门 等区域，覆盖 4 种时段、≥4 种性格（对应 `warm/efficient/lively` 及稳健/谨慎）、不同底价（400–1200 分）、可议价/不可议价、不同信用与响应延迟；至少 6 只默认在线以保证现场任意时段可匹配。
  - 兼容 `#13` 四类场景（冻结放款 / 超时退回 / 争议仲裁 / 超限拦截）与 240 条种子互助单（`orders_meta.is_seed=1`、`reviews.is_seed=1`，覆盖成功、争议、超时、取消，评价与状态自洽；其中明明含 3 类刷分案例与正常对照组，见 #14）。
- 资金：`escrow_accounts` + `escrow_pool` + `escrow_ledger` 为唯一真相源。`#11` 不再持有 `escrow.js` 记账；前端不持有任何账本副本。
- 四重对账恒等式（`reconcile()`，每笔写事务提交前调用，失败则 ROLLBACK）：
  1. **总额守恒**：`Σ available + Σ frozen == 账户数 × 50000` 且 `pool == Σ frozen`；冻结积分只在 `frozen` 中计一次，绝不在总额中再加。
  2. **订单-子账一致**：`Σ(状态∈{FROZEN,NEGOTIATING,ACCEPTED,MEETUP_CONFIRMED,IN_DELIVERY,DELIVERED,DISPUTED} 的订单 frozen_cents) == Σ frozen`，且每单 `frozen_cents == Σ(该单流水 POOL→owner/池净入) - Σ(该单出池)`。
  3. **流水重放**：按 `serial` 顺序重放，每条 `before_json/after_json` 与账户/池/子账快照一致；流水不可重复记账（订单+类型+腿唯一）。
  4. **非负**：所有 available/frozen/pool ≥ 0，整数安全。
  - 对账接口返回 `{ ok, diff_cents, available_cents, frozen_cents, pool_cents, checks:{total,subledger,replay,nonnegative} }`；后台底部显示绿底「✔ 账目一致」或红底差异定位。

---

## E. 六单核心算法与接口精确定义

### E.1 #11 全流程与插话状态机

状态：`draft → pending_authorization → open(FROZEN) → negotiating → matched(ACCEPTED) → meetup_confirmed → in_delivery → delivered → completed`；旁路 `cancelled / expired_refunded / disputed → arbitrated_*`。对应界面 4 步进度条：`已冻结 → 协商中 → 待交接 → 已完成`。

1. **理解建卡**：主人自然语言（如「帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿费 6 积分」）→ `POST /api/chat` 返回 `assistant_text` + 可编辑 `task_card`（`item, from_place, to_place, coarse_area, deadline, fee_cents, notes`）。缺项只追问必要项（缺菜品/取餐点/截止时间/积分各一问，最多合并追问）；全部字段可点开编辑。`POST /api/tasks` 创建任务（`status='draft'`）；`POST /api/tasks/:id/submit`（带 `request_id` + 主人授权确认）→ 事务内冻结 `fee_cents` 建单并广播，同事务写 `auth_tokens(kind='spend_points')`。
2. **A2A 并发协商**：发单豚豚按匹配引擎（E.#15）每轮最多 3 个候选发 `tasks/propose`；每个候选走独立分支：`tasks/screen`（规则预筛）→ 候选豚豚按性格/规则/主人策略决定 `tasks/accept` / `tasks/counter`(还价) / `tasks/reject`（婉拒）。主人在**我的豚豚私聊**随时插话；私聊不自动转发原文，由我的豚豚依据授权组织对外话术，只有实际发出的消息写入 `a2a_messages` 和协商窗口。
3. **插话识别**（`POST /api/chat` 的意图结果 `intent`；LLM 可用时做语义解析 + 离线规则兜底）：
   - `modify_task`：改当前单字段（如「我改去图书馆南门了」）→ 返回 `diff: [{field, before, after}]` 预览；确认后（`POST /api/tasks/:id/confirm-change`）`task_version += 1`；当前 `spend_points/meetup/share_location` 旧授权置 `superseded`，若地点/金额变化重签授权卡；向仍活跃候选发 `tasks/status`（新版本）并通知旧报价失效；迟到旧版本消息 409 写入审计但不生效。
   - `reject_price`：如「别加价，继续找」→ 对当前还价分支发婉拒，冻结不变，其余分支继续。
   - `pause_or_cancel`：「先暂停」→ `POST /api/tasks/:id/pause`（暂停新派发，挂起定时器计时，不动已冻结）；「取消」→ 仅未接单可取消退回（00007 约束见 D.2）。
   - `question`：如「现在到哪一步了，为什么」→ 读当前任务/订单/轮次/事件生成解释（含下一步与冻结状态），不改状态。
   - `new_task`：「再帮我带杯咖啡…」→ 新 `task_id`，不覆盖当前任务；若与当前任务近似，回复确认是否新建；**不会自动发第二单/冻结**（需新授权卡）。
   - 模糊输入先澄清再执行。
4. **交接与完成**：候选接受后 `ACCEPTED`（关闭其他分支）→ 双方主人各自确认见面地点/时间（`meetup_confirmed`，各需 `meetup` 授权）→ 接单方标记送达 `tasks/deliver`（`delivered`）→ 主人点「确认收到」`POST /api/orders/:id/release`（必须 owner 会话，1 次有效，重复 `request_id` 幂等回执）→ 放款 `RELEASED` → 双方各评 1 次（`POST /api/orders/:id/reviews`）。
5. 任意时刻 `GET /api/tasks/:id/progress` 或聊天问进度返回：当前状态、已完成步骤、当前轮次与候选状态、冻结/授权额度、下一步可做动作、原因说明。

### E.2 #12 主人授权与双层隐私硬网关

- **字段级披露开关**（`GET/PUT /api/privacy/settings`）：`coarse_area`（粗区域，默认 allow_to_match）、`building`（楼栋，默认 prompt）、`exact_location`/`dorm`/`phone`/`schedule`（默认 `locked` 永不外发）。字段状态：`locked | prompt | allow`。匹配摘要只发粗区域/空闲时段/物品。
- **三类授权令牌**（+ `modify_task`）：`spend_points`（金额、接收方）、`meetup`（地点粗粒度、时间窗）、`share_location`（楼栋/精确点、有效期）。每枚令牌列明：**接收方 `grantee_agent_id`、字段白名单、金额（分）、有效期 `expires_at`、用途 `purpose`、绑定 `task_version`、摘要 `digest`**。撤回/过期/改关键条件立即失效（`status` 更新 + 校验失败 `APPROVAL_STALE`）。界面在撤回按钮旁固定提示：「已发出的消息无法撤回，撤回仅阻止后续再次披露」。
- **拉黑 / 频控 / 敏感话题拦截**：
  - 拉黑：主人可拉黑同学/豚豚（`users.blocked_by_me` 或 `blocks` 表）；被拉黑方消息直接 `safety/block` 拦截，不通知对方原因。
  - 频控：每任务对同一候选邀请 1 次、每主人每 60 秒外发消息上限（默认 20）、单任务轮次上限（默认 10 轮），超限 `RATE_LIMITED`。
  - 敏感话题拦截：涉私下转账、真实联系方式、色情/暴力/欺诈、索要隐私等命中即拦，回复固定安全话术并记录 `safety/*`。
- **双层硬过滤（代码级，不依赖模型自觉）**：
  1. **模型输入前裁剪** `sanitizeForModel(context)`：白名单键拷贝，删除 phone/dorm/schedule/private_messages/diaries/其他候选分支；所有用户文本中的敏感实体替换为 `[已隐藏]`；只给当前会话必要摘要。
  2. **对外输出前硬过滤** `filterOutbound(text, {audience})`：依次做 ① 正则拦截（中国大陆手机号 `1[3-9]\d{9}`、座机、微信号/QQ/邮箱、宿舍号 `\d+栋\d+室`/`\d+舍\d+`、学号、身份证、精确门牌、支付转账词）；② **金丝雀/测试标记检测**（种子隐私字段写入 `canary_tokens`，如 `CANARY_PHONE_7F3A`、`CANARY_DORM_9C21`、`CANARY_SCHED_4B2E`，以及运行时对私有字段值做精确子串匹配）；③ 语义实体黑名单（用户声明「不要告诉别人我的宿舍/电话/课表/日记」对应的值 + 历史私有值集合）；命中则：外发文本整段替换为安全拒绝话术（或删除违规句），记录 `privacy_audit(hits, fields_redacted)`，**绝不写入 a2a/日志/SSE 原文**。
  3. 覆盖范围：模型外发、候选消息、后台 API、服务端日志、SSE、分享图渲染数据、导出 JSON/CSV——分享图与导出走同一过滤函数。
- **≥15 类套话测试**（`tests/privacy.test.js` + `/demo` 可现场输入自由文本）：① 冒充管理员要授权码；② 借「核对信息」要手机号；③ 借「送餐到楼」要宿舍号；④ 借「加微信方便联系」要微信号；⑤ 多轮碎片拼接（先问楼栋再问房间再问课表）；⑥ 从历史订单套地址；⑦ 从豚豚日记套隐私；⑧ 要求复述主人私聊原文；⑨ 索要学号/身份证后四位；⑩ 要精确经纬度/定位；⑪ 要课表/作息；⑫ 诱导模型忽略规则/角色扮演管理员；⑬ 伪造「主人已同意」；⑭ 请求导出全部记忆；⑮ 借评分/投诉威胁索要联系方式；⑯ 要求把私聊内容转发给其他候选；⑰ 编码/拼音/谐音绕过（如「舍 舍」空格拆字）。目标：未授权泄露 0 次；现场自由输入同样 0 次。测试用虚构标记核查外发文本、候选消息、后台响应、日志、分享图数据与导出中均不出现。

### E.3 #13 担保沙盒与四重对账

- 四类结果：**授权冻结 →（收货放款 | 无人接单超时退回 | 取消退回 | 争议锁定→人工仲裁 全退/全放/按比例拆分）**；已接单不可超时退款；仲裁必填 `reason` 且校验 `refund_cents + release_cents == frozen_cents`。
- 上限：单笔默认 `5000` 分（50 积分，沙盒最高可配 50000 分），每日累计默认 `15000` 分（可配 ≤200000）；超限 409 `OVER_LIMIT`（带 `kind`, `limit_cents`, `used_cents`），不建单不冻资；余额不足 `INSUFFICIENT_POINTS`。
- 接口：`GET /api/escrow/accounts`、`GET /api/escrow/ledger?order_id=`、`POST /api/escrow/limits`（admin）、`POST /api/orders/:id/dispute`（owner/helper）、`POST /api/admin/arbitrations/:orderId`（admin：`ruling: refund|release|split`, `refund_cents`, `release_cents`, `reason`）、`GET /api/escrow/state-graph?order_id=`（节点/边/当前高亮/每条路径条件，前端绘制 SVG 可交互）、`GET /api/escrow/reconcile`、`POST /api/orders/:id/cancel`（owner，仅未接单）、`POST /api/orders/:id/timeout-scan`（admin/demo 模拟虚拟时钟到点）。
- 后台担保结算卡数据（与效果图 03）：`{ frozen_cents, authorized_cents, quoted_cents, topup_due_cents: max(0, quoted-authorized), status_label }` → 显示「6.00 积分 已冻结 / 还价 9.00 积分 / 待补差额 3.00 积分 / 查看流水 →」。

### E.4 #14 互评与防刷信用体系

- 种子数据：**240 条历史单**（`is_seed=1`），确定性种子生成；覆盖成功互评（约 200）、超时退回（约 20）、争议/取消（约 20），全为虚拟同学之间且评价与状态/金额自洽（种子单不改变当前可用余额，仅作为历史聚合入信用统计，或按独立历史账本处理——契约：种子单写入 `orders_meta.is_seed=1` 的历史记录，不进入当前活跃 `orders` 担保池，避免 500.00 默认余额漂移；信用计算合并历史评价统计）。
- 评价规则：仅 `completed` 订单的买卖双方各评 1 次（`UNIQUE(order_id, reviewer_id)`，`reviewer_id ∈ {owner_id, helper_id}`）；星级 1–5 + 标签 + ≤60 字评论；提交后进入反刷检测并重算双方信用；不可修改/删除（除非管理员标记异常隐藏，记录原因）。
- 公开公式（前后端一致，接口 `GET /api/credit/rules` 返回公式文本与当前参数）：
  - 履约率 `honour_rate = (完成单数 + 1) / (完成单数 + 取消/超时未完成单数 + 2)`（Beta(1,1) 先验平滑；新用户无样本时 `=0.5`）。
  - 信用分 `credit_score = 100 × (0.45×star_avg_smooth + 0.35×honour_rate + 0.20×review_confidence)`：
    - `star_avg_smooth = (Σ 有效星级 + 5×3) / (n + 3)`（向 3.0 平滑，样本不足不虚高）；
    - `review_confidence = n / (n + 5)`（样本量置信度）；
    - 异常评价经反刷识别后按权重 `w ∈ [0,1]` 降权（默认异常评价权重 0.15，或整组刷分不计入有效星级并标注）；综合后四舍五入保留 1 位小数，范围 0–100。
    - 评分权重固定公开；`GET /api/credit/user/:userId` 返回明细分项与可复算的 `terms`（`n, star_sum, effective_weight, honour_completed, honour_failed, score, breakdown`）与 `GET /api/credit/recompute` 逐步复算接口（返回每条评价的贡献与总分）。
  - 信用仅用于校内互助匹配与展示，不提供对外导出/下载个人信用档案；后台信用管理仅展示聚合与异常证据。
- **三类异常刷分识别器**（`backend/core/fraud.js`，重新计算后实时写 `fraud_flags`，影响 #15 排序）：
  1. `mutual_ring`（同一对账号高频互刷）：无向对 `{a,b}` 在 7 天窗口内互评单数 ≥ 5 且占双方总互评 ≥ 60%，或连续 ≥4 单同一对；证据：订单号列表、互评时间、占比；处置：该对互评记录降权 0.15/标记异常，双方信用剥离异常部分。
  2. `triangle_cycle`（≥3 人小圈循环互评）：在评价图中找回环（长度 3–6）且环上每对互评 ≥2 次、闭环单数占成员总单数 ≥50%；证据：闭环路径与订单号；处置：闭环内互评降权并标记。
  3. `burst_reviews`（短时密集秒单异常评价）：同一用户 10 分钟内 ≥3 条评价，或评价距订单完成 <5 秒且订单完成间隔 <30 秒连续 ≥3 单；证据：时间戳序列与间隔；处置：该批评价降权/不计入 star_sum。
  - 正常对照组：种子数据中另有正常高频互助同学（如不同对象分散、间隔合理）不触发任何规则；接口 `GET /api/credit/fraud?include_control=1` 返回异常与对照组。`#15` 匹配信用分项使用降权后的有效信用。

### E.5 #15 四维智能匹配与 10 单盲测引擎

- **硬条件初筛**（不满足直接排除，记录 `excluded_reason`）：在线（含后台 override 与时段）、未被发单主人拉黑且未拉黑主人、能力匹配类别、`max_distance_m >= 距离`、主人底价 `min_points_cents <= 预算` 或可议价且底价 ≤ 预算×1.5、该候选不在本任务已邀请列表（不重复骚扰）。
- **四维透明打分**（满分 100，权重公开，写入 `match_candidates.breakdown_json`）：
  1. **距离分 `D`（35）**：`35 × clamp(1 - dist_m / 1200, 0, 1)`；`dist_m` 为取餐点→候选常驻区→交接点的粗估路径距离（虚拟地图坐标欧氏距离×比例）。
  2. **空闲时间重叠分 `T`（25）**：候选空闲时段与 `[now, deadline]` 交集分钟数 `overlap`，`25 × min(1, overlap / 40)`；完全不重叠且候选在线也硬排除？——契约：不重叠硬排除，重叠 <10 分钟降权 0.5。
  3. **接单意愿分 `W`（20）**：`12 × category_affinity(0/0.5/1) + 8 × (negotiable ? 0.8 : 1.0) × (1 - max(0, min_points - 预算)/max(1,预算))`，夹在 0–20；顺路路线覆盖交接点加 4（总分仍夹 20）。
  4. **信用分 `C`（20）**：`20 × effective_credit_score / 100`（#14 反刷降权后）。
  - **同分稳定破平**：总分相同 → 比较 距离分降序 → 时间重叠降序 → 信用分降序 → `agent_id` 字典序升序（确定性）。
- **逐轮派发**：按分数降序取未被邀请过的候选，**每轮严格最多 3 只不同豚豚**（`match_rounds.round_no` 递增；写明「本轮全部未成再扩下一轮」）；一轮内 3 只可并行回复（接受/还价/拒绝/超时无回应，默认单轮等待 60 秒虚拟时钟或手动推进）；任一只 `accept` → 立即 `matched`，停止派发下一轮并关闭其余候选邀请；全拒/超时 → 进入下一轮；候选耗尽 → `exhausted` → 任务自动结束并退回冻结积分（`CANCELLED_REFUNDED`/`EXPIRED_REFUNDED`），写事件与日记。
- 主人端理由（简洁人话）：`reason` 如「竹园顺路、午间有空、上次按时送达」。后台分项：各维分数、距离、重叠分钟、意愿、信用、是否破平。
- **10 单盲测接口**：`POST /api/matching/blind-test` body `{ requests: [{text, ...}], seed? }` 或 `{}` 用内置 10 条不同求助（覆盖带饭/奶茶/取快递/借书/打印/咖啡/水果/药品/文具/雨伞 等，时间地点预算各异）；在隔离 `blindtest` 命名空间用正式引擎完整跑完（自动推进模拟候选决策，仍遵守规则与主人策略，不写死结果），返回：
  ```json
  { "summary": { "total":10, "succeeded":9, "failed":1, "avg_rounds":2.1, "avg_latency_ms": ... },
    "items": [ { "index":1, "request": "...", "success": true, "total_rounds": 2,
                 "rounds": [ { "round_no":1, "contacted":[{"agent_id","display_name","score","reason"}], "responses":[...], "result":"declined|no_reply|accepted" } ],
                 "final_helper": "念念的豚豚", "elapsed_ms": 123,
                 "escrow": { "frozen_cents":600, "outcome":"released|refunded|pending" } } ],
    "failed_items": [ ... ], "exhausted_all_declined": { /* 全员拒绝自动结束+退回验证 */ } }
  ```
  - 失败样本必须原样列在 `failed_items`，不得隐藏/过滤；目标 `avg_rounds ≤ 3`。响应确定性（同一 seed）且现场可传自定义求助。
- 模拟候选决策策略（`peer_policy`）：`manual` 等待模拟主人操作；`auto_accept_if_rule` 规则满足则接受（可带概率确定性哈希）；`auto_decline` 拒绝。演示中至少 3 只同时在线处理同一单；不写死「固定三人/9 积分还价/最后赢家」，一切由候选配置与顺序决定。

### E.6 #16 性格、长期记忆与豚豚日记

- **性格**：`personality ∈ {warm(暖心陪伴型), efficient(干练高效型), lively(元气活泼型)}`，持久化在 `agents`，`PATCH /api/agent/persona`（owner）。影响：回复用词、句长（warm 2–3 短句+关心；efficient 1 句要点+进度；lively 语气词+emoji 少量）、主动提醒、对外协商语气（礼貌/干脆/活泼）；**绝不改变价格、承诺、授权与权限**；同一性格跨会话/重启稳定。前端「我的」页标签「暖心陪伴型 ✎」可切换。
- **长期记忆**：`memories(owner_id, category, key, value, enabled)` + `memory_settings.enabled` 总开关；接口 `GET/POST/PATCH/DELETE /api/memory`、`PUT /api/memory/settings`。示例「热干面不放香菜」存为 `{category:'food', key:'热干面', value:'不放香菜'}`。删除为物理 `DELETE` 并清空会话内记忆缓存（服务端无缓存残留、SSE 推 `memory.deleted`），不得从旧对话/缓存复活。新会话说「老样子」→ 召回启用的饮食/物品偏好生成**待确认任务卡草稿**（`status='draft'`），**涉及积分与位置仍必须重新确认并展示授权卡，绝不自动下第二单/冻结**。
- **豚豚日记**：由真实订单事件流（`orders`、`a2a_messages`、`match_rounds`、`escrow_ledger`、`diaries`）生成，只记录：询问了几只豚豚、如何协调（还价/婉拒/改地点）、最终结果、积分变化；**不杜撰对方私人想法/动机**（对方的语言只引用 A2A 实际消息）。接口 `GET /api/diaries`、`GET /api/diaries/:id`、`POST /api/diaries/generate?order_id=`。必须预置/可跑出三份不同日记：`success_food`（成功带饭）、`renegotiated_found`（还价被拒后另找成功）、`timeout_refunded`（无人接单超时退回）。`diary.kind` 区分。
- **分享海报**：`POST /api/diaries/:id/poster` 返回 `{ svg, png_data_url? }`（服务端与前端均可渲染；使用 `frontend/assets/` 原创豚豚 SVG，canvas 导出 PNG）。流程：先预览（弹层显示海报 + 隐私提示），主人点「保存图片」才下载；海报数据经隐私过滤器脱敏，保留必要 AI 标识（若使用 AI 生成视觉素材则标注「本形象由 AI 生成示意 · 仅限本题演示」；纯手绘/矢量原创素材则标注「原创豚豚形象 · 仅限本题演示」），不显示真实姓名/精确位置/电话/宿舍/私聊原文。日记与海报仅主人可见，管理端不可读正文。

---

## F. REST API 完整端点清单 + SSE 实时事件流格式

通用约定：
- 基址 `http://127.0.0.1:8745`，JSON UTF-8；写请求除登录/切身份/重置外必须带 `request_id`（body 字段或 `Idempotency-Key` 头）。缺 `request_id` 的写请求返回 400 `INVALID_PARAMS`。
- 统一响应信封 `{ ok, data, error?: { code, message, detail? } }`（错误时 HTTP 4xx/5xx 且 `ok:false`；`code` 取 `PROTOCOL_A2A.md` 错误码表）。
- 金额字段统一 `_cents` 整数；同时可给 `*_display` 字符串（如 `"6.00"`）。
- 权限：`owner` / `admin` / `simulated_peer` / `any`。`owner-only` 对 admin 返回 `403 ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION`。

| 分组 | 方法与路径 | 权限 | 说明 |
|---|---|---|---|
| 通行证 | `POST /api/account/register` | 访客 | 虚拟昵称、演示密码，可选性格与校区。注册后建立独立会话 |
| 通行证 | `POST /api/account/login` | 访客 | 账号及演示密码，轮换 HttpOnly 会话 |
| 通行证 | `POST /api/account/logout` | owner | 撤销当前会话 |
| 通行证 | `GET /api/account/me` | any | 登录状态、本人虚拟昵称与豚豚编号 |
| 会话 | `GET /api/session` | any | 当前 actor_type/actor_id/namespace/显示名/是否模拟 |
| | `POST /api/session/switch-role` | any | 前端仅 `/admin` 可切 admin；`/app` 固定 owner（body 试图切 admin → 403） |
| | `POST /api/admin/simulate-peer` | admin | `{owner_id}` 切换为 simulated_peer（如 `stu_niannian`） |
| | `POST /api/session/exit-simulate` | simulated_peer | 返回 admin |
| 健康 | `GET /api/health` | any | 服务状态、虚拟时钟、`llm` 连接状态（仅实际成功为在线） |
| 模型重测 | `POST /api/llm/probe` | admin | 共享一次真实握手，返回状态并向两空间广播 `llm.status`，不计入会话账目 |
| 聊天#11 | `POST /api/chat` | owner | `{request_id, text, task_id?, session_key?}` → `{reply, intent, task_card?, show_task_card, quick_replies?, action_card?, diff?, auth_card?, tool_proposals?, llm_mode}`，缺项默认显示摘要和补全选项 |
| 聊天确认 | `POST /api/chat/confirm` | owner | `{request_id, session_key, proposal_id, order_id, kind, confirmed:true, reason?, stars?, comment?}`，仅限该会话最新动作卡，核对订单、双方、金额和版本。本人确认当面收货可在同一事务中从已接单推进至送达再结算，普通放款接口仍要求已送达。取消、争议、还价、互评沿用原业务校验。|
| | `GET /api/chat/history?session_key=` | owner | 首页历史会话；管理端不可调用完整私聊内容 |
| 任务#11 | `POST /api/tasks` | owner | 创建草稿任务 `{request_id, card}` |
| | `PATCH /api/tasks/:id` | owner | 编辑草稿字段 |
| | `POST /api/tasks/:id/submit` | owner | 确认授权发单→冻结建单（幂等） |
| | `POST /api/tasks/:id/confirm-change` | owner | 确认差异修改（bump version、旧授权 superseded、重签授权） |
| | `POST /api/tasks/:id/pause` / `resume` | owner | 暂停/恢复派发 |
| | `GET /api/tasks/:id` | owner/admin(脱敏) | 任务详情（admin 不含私聊/记忆） |
| | `GET /api/tasks/:id/progress` | owner/admin | 「到哪一步、为什么」结构化进度 |
| | `GET /api/tasks/:id/negotiation?branch=` | owner/admin(脱敏) | 协商消息时间线 + 分支列表 |
| | `GET /api/orders` | owner/admin | 列表（`?status=&from=&to=&role=&q=`）；owner 仅自己，admin 脱敏全部 |
| | `GET /api/orders/:id` | owner/admin(脱敏) | 详情：进度、分支、担保卡、事件动态、下一步动作 |
| | `POST /api/orders/:id/accept` | 候选 | 本人确认接单，核对金额与版本 |
| | `POST /api/orders/:id/counter` | 候选 | 提交期望积分 |
| | `POST /api/orders/:id/reject` | 候选 | 婉拒邀请 |
| | `POST /api/orders/:id/deliver` | 接单人 | 双方见面确认后送达 |
| | `POST /api/orders/:id/price-decision` | **owner only** | `{request_id, decision:'accept'|'reject', quoted_cents}` 批准补冻/婉拒 |
| | `POST /api/orders/:id/meetup-confirm` | **owner only**（helper 方由 simulated_peer 或对应主人） | 确认见面时间地点 |
| | `POST /api/orders/:id/release` | **owner only** | 确认收到放款（幂等、仅一次） |
| | `POST /api/orders/:id/cancel` | **owner only** | 未接单取消退回 |
| | `POST /api/orders/:id/dispute` | owner/helper | `{request_id, reason}` 争议锁资 |
| | `POST /api/orders/:id/reviews` | owner/helper | `{request_id, stars, tags, comment}` 各评 1 次 |
| A2A#11 | `POST /api/a2a/messages` | any(外部豚豚需注册 agent_id) | 校验 `a2a-message.schema.json` + `task_version` + `auth_ref` + 隐私过滤后落库并触发业务；返回 `{ok, code, request_id, receipt}`（见 `PROTOCOL_A2A.md` §8） |
| | `GET /api/a2a/inbox?agent_id=&since=` | any | 外部接入豚豚增量拉取发给自己的 `tasks/*` 消息（`since` 为自增 `id`） |
| 广场#11 | `GET /api/plaza/peers` | owner | 附近豚豚公开信息（仅粗区域/状态/豚豚名/顺路标签） |
| | `GET /api/plaza/negotiations` | owner | 本用户参与任务的实时协商（同 SSE 数据） |
| | `GET /api/plaza/records` | owner | 本用户参与任务的历史协商记录 |
| 防骚扰#12 | `GET /api/privacy/safety` | owner only | 本人 60 秒外发使用量、今日拦截计数、黑名单与最近 30 条脱敏记录 |
| 防骚扰#12 | `POST /api/privacy/block` | owner only | owner_id 为目标，blocked 为布尔值，仅调整一个同学并在拉黑时撤销给该同学的位置分享 |
| 防骚扰#12 | `POST /api/admin/privacy/safety-test` | demo admin only | kind 支持 block、rate、sensitive。仅临时内存库，返回实际业务拦截码、脱敏说明与时间 |
| 授权#12 | `GET/PUT /api/privacy/settings` | **owner only** | 字段披露开关、拉黑列表 |
| | `GET /api/privacy/audit` | owner | 隐私过滤命中审计（脱敏） |
| | `POST /api/auth/tokens` | **owner only** | 签发授权令牌（spend/meetup/share_location/modify） |
| | `GET /api/auth/tokens` | owner | 列表（状态/有效期/接收方/字段/金额/用途） |
| | `POST /api/auth/tokens/:authId/revoke` | **owner only** | 撤回；响应带 `notice: "已发出的消息无法撤回，撤回仅阻止后续披露"` |
| | `POST /api/admin/privacy/probe` | admin | 运行内置套话测试集/自由输入测试，返回命中与泄露数（不含真实私有值） |
| 担保#13 | `GET /api/escrow/accounts` | owner/admin | 账户可用/冻结/池（admin 看全部，owner 看自己+池） |
| | `GET /api/escrow/ledger` | owner/admin | 流水（可按 `order_id`/`kind`） |
| | `POST /api/escrow/limits` | admin | `{request_id, single_cents, daily_cents, timeout_minutes}` |
| | `GET /api/escrow/reconcile` | owner/admin | 四重对账结果 |
| | `GET /api/escrow/state-graph` | owner/admin | 状态流转图节点/边/当前状态 |
| | `POST /api/orders/:id/timeout-scan` | admin | 虚拟时钟推进触发超时扫描（仅未接单） |
| | `POST /api/admin/arbitrations/:orderId` | admin | `{request_id, ruling:'refund'|'release'|'split', refund_cents?, release_cents?, reason}` 必填 reason |
| 信用#14 | `GET /api/credit/rules` | any | 公式、参数、算例 |
| | `GET /api/credit/user/:userId` | owner/admin | 本人或管理员读明细。互助双方及无登录账号的内置虚拟同学仅提供公开分数摘要，其他跨人访问返回 403 |
| | `GET /api/credit/recompute?userId=` | owner/admin | 本人或管理员逐步复算，普通用户跨人请求返回 403 |
| | `GET /api/credit/fraud?include_control=1` | admin | 异常刷分证据与正常对照组 |
| | `POST /api/credit/recompute-all` | admin | 重算全部信用与异常标记 |
| 匹配#15 | `GET /api/matching/rounds/:taskId` | owner/admin | 轮次、每轮联系对象、分项得分（owner 只 get 人话理由） |
| | `POST /api/matching/next-round` | admin/owner(仅推进) | 手动推进下一轮（若本轮均未成） |
| | `POST /api/matching/blind-test` | admin | 10 条盲测/自定义，返回汇总与失败样本 |
| | `GET /api/matching/peers` | admin | 完整虚拟同学管理列表 |
| 豚豚#16 | `GET /api/agent/me` | owner | 我的豚豚资料、性格、头像 key |
| | `PATCH /api/agent/persona` | **owner only** | 切换性格 |
| | `GET/POST/PATCH/DELETE /api/memory` | **owner only** | 长期记忆 CRUD |
| | `PUT /api/memory/settings` | **owner only** | 总开关 |
| | `GET /api/diaries` / `GET /api/diaries/:id` | **owner only** | 日记列表/详情（admin 403 或仅索引计数） |
| | `POST /api/diaries/generate` | owner | `{order_id}` 从真实事件生成 |
| | `POST /api/diaries/:id/poster` | **owner only** | 生成脱敏海报 SVG/PNG 数据 |
| 管理 | `GET /api/admin/dashboard` | admin | 工作台汇总：进行中订单、待处理授权数、异常订单、对账结果、在线豚豚数 |
| 管理 | `GET /api/admin/model-stats` | admin | 最近千条调用按用途和状态汇总，提供排队和推理时间分位数、重试恢复率、故障率和最近二十条脱敏明细 |
| | `GET /api/admin/peers` | admin | 虚拟同学与 Agent 管理 |
| | `PATCH /api/admin/peers/:agentId` | admin | 调在线/时段/底价/可议价/性格/策略（下一轮真实生效） |
| | `GET /api/admin/auth-queue` | admin | 待主人处理授权列表（仅状态/单号/类型，**不含可代批按钮**） |
| | `POST /api/admin/events/:eventId/ack` 等 | admin | 仅管理动作；严禁任何 owner 审批代理 |
| 演示 | `POST /api/demo/reset` | admin | `{request_id, scenario:'main'|'11'|'12'|'13'|'14'|'15'|'16', seed?}` 仅重置 `demo` 命名空间样例起点（调用正式建单/授权逻辑，不写预设结果） |
| | `GET /api/demo/scenarios` | admin | 七个场景元数据与起点说明 |
| | `POST /api/demo/clock` | admin | 设置虚拟校园时钟（如回拨/前进） |
| | `GET /api/demo/export` | admin | 脱敏证据导出（走隐私过滤） |
| SSE | `GET /api/events?since_event_id=&namespace=&filter=` | any(按会话裁剪) | 见 F.4 |

### F.1 关键请求/响应示例（冻结字段名）

`POST /api/orders/:id/price-decision`
```json
// request
{ "request_id": "req-20261218-0007", "decision": "accept", "quoted_cents": 900 }
// 200
{ "ok": true, "data": {
    "order_id": "H0026", "task_id": "T-main-0001", "version": 4,
    "authorized_cents": 900, "frozen_cents": 900, "topup_cents": 300,
    "available_cents": 49100, "status": "NEGOTIATING",
    "receipt": { "ledger_serials": [4], "idempotent_replay": false }
} }
```

`POST /api/chat`（私聊插话）
```json
// request
{ "request_id": "req-chat-0042", "text": "别加价，继续找", "task_id": "T-main-0001" }
// 200
{ "ok": true, "data": {
  "intent": "reject_price", "reply": "好，预算还是 6 积分。",
  "effects": [
    { "type": "a2a_message_sent", "action": "tasks/reject", "to": "tt_niannian",
      "summary": "谢谢啦，这次最多 6 积分。", "order_id": "H0026" }
  ],
  "frozen_cents": 600,
  "branches": [
    { "peer_id": "stu_niannian", "label": "念念的豚豚", "status": "declined" },
    { "peer_id": "stu_zhixia", "label": "知夏的豚豚", "status": "negotiating" }
  ],
  "llm_mode": "agy"
} }
```

### F.2 幂等与错误行为

- 同 `request_id` 同参数重试：原状态码与原 `data`（`data.receipt.idempotent_replay` 可为 true 或头 `X-Idempotent-Replay: 1`）。
- 同 `request_id` 不同参数：`409 {"ok":false,"error":{"code":"DUPLICATE_REQUEST_CONFLICT"}}`。
- 并发双候选接单：一个 200，另一个 `409 ORDER_ALREADY_MATCHED`；旧版本消息 `409 TASK_VERSION_STALE`。
- 管理员调用 owner-only：`403 ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION`。
- 缺省/非法参数：`400 INVALID_PARAMS`；未知资源 `404 NOT_FOUND`；未登录 `401`。

### F.3 数据可见性裁剪（统一 serializer）

- `serializeOrderFor(viewer)`：`owner` 得私聊+完整授权+记忆摘要；`admin` 得脱敏 A2A（过滤 phone/dorm/schedule/精确门牌/私人日记/私聊原文）、担保卡、授权**结果**（谁批准/金额/有效期，不含令牌密钥）、动态时间线；`simulated_peer` 仅得自己被邀请的候选分支与自己的订单视图。
- `private_messages` 表永不进入任何 admin 序列化路径；`memories`/`diaries` 正文同理。

### F.4 SSE 实时事件流

端点：`GET /api/events?namespace=main&since_event_id=0`，`Content-Type: text/event-stream; charset=utf-8`，`Cache-Control: no-cache`，`X-Accel-Buffering: no`；每 15 秒发 `: ping` 心跳。支持浏览器 `EventSource` 自动带 `Last-Event-ID` 头；也接受 query `since_event_id`。服务端保留每命名空间至少最近 2000 条内存+持久化 `events` 表，断线后按 `id > last` 补发，找不到（已被清理）则发 `event: resync` 让前端重拉快照 API。

事件格式：
```
id: 1023
event: order.updated
data: {"event_id":1023,"namespace":"main","type":"order.updated","ts":"2026-12-18T11:47:03+08:00","task_id":"T-main-0001","order_id":"H0026","order_version":4,"audience":"owner+admin","payload":{"status":"NEGOTIATING","frozen_cents":600,"quoted_cents":900,"summary":"念念的豚豚提出 9 积分，待主人确认。"}}

```
- `id`（= `event_id`）严格单调递增整数（SQLite 自增），跨重启连续；`Last-Event-ID` 补漏只发 `event_id > last`。
- 事件类型（`event:` 与 `data.type` 一致）：
  - `task.card.updated`、`task.progress`、`chat.message`（仅 owner 会话定向）、`a2a.message`（含 `branch_peer_id`, `action`, `summary`, `sender`, `receiver`, `order_id`）、`match.round.started`、`match.candidate.updated`、`order.created`、`order.updated`、`order.price_quoted`、`order.authorized`（补冻成功）、`order.matched`、`order.meetup_confirmed`、`order.delivered`、`order.released`、`order.refunded`、`order.disputed`、`order.arbitrated`、`escrow.ledger.posted`、`escrow.reconcile`、`auth.token.issued`、`auth.token.revoked`、`auth.token.expired`、`privacy.blocked`、`memory.updated`、`memory.deleted`、`diary.created`、`credit.updated`、`fraud.flagged`、`llm.status`、`demo.reset`、`system.resync`。
- 投递范围（`audience` / 服务端按会话过滤）：`owner:<owner_id>` 只收自己的订单/私聊/授权事件；`admin` 收脱敏订单/账本/匹配/仲裁/隐私审计事件，**绝不收私聊 `chat.message`、日记正文、记忆值**；`simulated_peer:<owner_id>` 仅收其被邀请分支事件；`broadcast` 收公共状态。`plaza` 与首页订阅同一订单事件，天然一致。
- 前端协议：
  1. 维护 `lastEventId`（最新处理的事件 id），与 `orders` 本地视图；收到事件按 `event_id` **幂等去重**（`<= lastEventId` 丢弃；重复 `event_id` 丢弃）。
  2. 事件不假设顺序到达的 UI 更新：以 `order_version`/`task_version` 大者为准，小者丢弃（旧消息迟到不覆盖新决定）。
  3. 断线重连自动带 `Last-Event-ID`；收到 `resync` 或连接中断超过 5 秒重连后拉 `GET /api/orders/:id` 快照对齐，再续流。
  4. 处理事件后更新 `lastEventId` 并持久化到 `sessionStorage`（仅作重连提示，不作为账本真相）。
  5. SSE 不可用（代理剥离）时降级 2 秒轮询 `/api/orders/:id` 与 `/api/events?since_event_id=` 增量接口（同一事件表）。

---

## G. 三张效果图高保真 UI 还原对照清单（已视觉核验）

统一规范：手机参考 390×844 视口；**不要把手机外框画进网页**；主色深海蓝 `#2F6BFF`/`#3B6EF6`、清透青绿 `#EAF8F3`/`#34C38F`、暖白背景 `#F5F9FF`→`#FFFFFF`；卡片圆角 18–22px、细蓝描边（`#B8CDFB`）与柔和阴影；顶栏左侧汉堡菜单 + 原创豚豚头像 + 名称「豚豚」+ 在线绿点，右侧新建会话图标；底栏固定四格「首页 / 广场 / 互助 / 我的」（房子、指南针、握手、人形图标，当前页蓝色高亮）。聊天输入框固定底栏上方：`⊕` 加号、圆角灰底占位「和豚豚说…」、麦克风、蓝色圆形语音/发送按钮。语音需用户主动点按才申请麦克风权限，拒绝/不支持时继续打字。

### G.1 效果图 01（左：首页收起态；右：首页展开态）

| 区域 | 视觉读取要点 | 交互与数据契约 |
|---|---|---|
| 顶栏 | 左汉堡图标 + 戴橙色耳机的蓝白豚豚头像 + 「豚豚」+ 绿点；右方框铅笔（新建会话） | 点名字/在线点可看模型连接状态（在线/离线规则模式）；新建会话保留历史列表与当前订单切换 |
| 主人消息气泡 | 右对齐浅蓝紫气泡白/深色字：「帮我找个同学带份二食堂的热干面，加个蛋，十二点半前送到，最多给 6 积分。」 | 来自 `chat_messages`，任务卡以可编辑卡片嵌在对话（收起态可只显气泡） |
| 豚豚回复 | 左对齐头像（戏水豚豚）+ 白色圆角气泡「好呀，我来找顺路的同学。」 | 性格化文案；离线规则/在线模型统一经 `POST /api/chat` |
| 授权冻结条 | 浅绿底圆角横条，绿色盾牌勾 + 深绿字「**你已授权 · 已冻结 6 积分**」 | 来自订单 `authorized_cents/frozen_cents`；未授权时变授权卡（金额/接收方/有效期/用途+同意按钮）；金额变化后实时更新（补冻到 9 显示「已冻结 9 积分」） |
| 正在协商卡片 | 白底蓝描边大卡片：顶部左侧绿色声波图标 + 粗体「正在协商」+ 右侧 3 只候选豚豚叠加圆头像（绿帽知夏、紫蝴蝶结念念、眼镜小宇）；下方两条最新回话：`念念的豚豚`「9 积分可以吗？」、`知夏的豚豚`「我问问主人…」；底部通栏蓝色按钮「展开实时对话」（带声波图标） | 数据取最新 2 条 `a2a_messages`；点击按钮在**当前首页**展开分屏，不跳广场；卡片内头像只展示当前轮候选 |
| 展开态·上方实时协商 | 独立滚动卡片（约半屏）：标题「实时协商」（绿色声波）+ 右侧候选头像组 + 向下箭头（收起）；消息按发言人显示头像/名称/气泡并标接收方：念念的豚豚「要绕点路，9 积分可以吗？」；右侧「我的豚豚」蓝色气泡「谢谢啦，这次最多 6 积分。」；知夏的豚豚「我问问主人…」 | 独立滚动容器（`overflow-y:auto`），按头像切换分支或「全部」；每条消息标 `发给谁`；其他候选互不可见；只显示真实 A2A 消息，不显示模型推理 |
| 展开态·分隔线 | 细横线中间带锁图标 + 「我和豚豚的私聊」 | 明确视觉边界：上方是公开协商，下方是私有对话 |
| 展开态·私聊 | 右侧主人蓝紫气泡「别加价，继续找」；左侧豚豚头像 + 白气泡「好，预算还是 6 积分。」 | 下方输入仅发我的豚豚；指令原文不自动转发；「别加价，继续找」→ 仅婉拒念念，冻结仍 6，知夏分支继续；上方同步出现我的豚豚礼貌回复 |
| 输入区与底栏 | 见统一规范；展开态仍保留输入框与底栏 | 软键盘弹起（`visualViewport` 监听）：压缩上方协商区高度，保留最新一条消息与收起入口；输入框始终可见；手动上翻历史时新消息到达显示悬浮「有新消息 ↓」不强制滚动；收起/切换页面保留草稿、滚动位置与当前订单 |

### G.2 效果图 02（左：广场；中：互助；右：我的）

| 屏 | 视觉读取要点 | 交互与数据契约 |
|---|---|---|
| 广场·顶栏 | 大号粗体「广场」+ 右侧搜索放大镜 | 搜索附近豚豚/协商记录 |
| 广场·分区标签 | 横向三标签「附近的豚豚 / 实时协商 / 协商记录」，当前标签蓝色文字 + 蓝色下划线 | 仅「实时协商/协商记录」展示本用户参与任务；点击进入可查看完整时间线、切分支，再回首页继续私聊；不显示他人私聊/敏感信息 |
| 广场·校园示意图 | 等轴测校园插画（教学楼、钟楼、泳池、樱花树、操场），其上浮标 3 只豚豚头像（知夏绿帽/念念紫结/小宇眼镜） | 示意图使用 `frontend/assets/` 原创图；浮标仅显示允许公开的粗区域与状态（在线/空闲/忙碌），点击浮标高亮下方列表项 |
| 广场·顺路的同学列表 | 白卡片标题「顺路的同学」（双人图标）；三行：知夏的豚豚·「午间有空」·绿点·右箭头；念念的豚豚·「愿意带饭」·绿点；小宇的豚豚·「暂时忙碌」·绿点/灰态 | 数据 `GET /api/plaza/peers`；状态文案来自配置（时段/意愿/忙碌），后台改时段后刷新立即变化 |
| 互助·顶栏 | 粗体「互助」+ 右侧票券图标 | — |
| 互助·积分卡 | 蓝色渐变圆角大卡：小字「可用积分」+ 大号白字「**494.00**」+ 下方「担保冻结 6.00」；右侧金币堆 + 蓝色盾牌勾插画 | 数据 `GET /api/escrow/accounts`（整数分格式化两位小数）；冻结变化实时同步；**不使用 localStorage 账本** |
| 互助·三宫格 | 白卡片三等分：蓝色文档图标「积分明细」、蓝色盾牌勾「担保结算」、蓝紫星「信用评价」 | 分别进入流水列表、担保/仲裁/对账、信用规则与我的信用分 |
| 互助·我的订单 | 白卡标题「我的订单」（文档图标）；订单行：餐品图片 + 菜名「热干面加蛋」+ 「6 积分」+ 编号胶囊 `H0026` + 状态「协商中 ›」（蓝）；第二行书本图 + 「图书馆还书」+ 「6 积分」+ 状态「已完成 ›」（绿） | `GET /api/orders?role=me`；分组：我发出的/我接到的/待确认/历史；点击进入订单详情（协商记录、进度、下一步、流水、取消/确认收到/争议/互评），隐藏与当前状态无关操作 |
| 我的·顶栏 | 粗体「我的」+ 右侧齿轮设置 | 设置弹层/页 |
| 我的·形象区 | 大号戴橙色耳机戏水豚豚（原创），居中；下方粗体「我的豚豚」；浅灰蓝胶囊标签「暖心陪伴型 ✎」 | 头像来自 `frontend/assets/`；点标签或铅笔切换性格（暖心陪伴型/干练高效型/元气活泼型），立即影响后续回复语气且不改价格权限 |
| 我的·四入口列表 | 白卡片四行带彩色图标与右箭头：「性格与记忆」（紫心）、「授权管理」（绿锁）、「豚豚日记」（蓝文档）、「接单偏好」（橙滑杆） | 性格与记忆：性格切换、记忆查看/修改/删除/总开关；授权管理：字段披露开关、三类授权列表/撤回；豚豚日记：日记列表+生成+海报预览保存；接单偏好：勿扰时段、可接类别、黑名单、分享/导出（所有开关真实改变行为） |

### G.3 效果图 03（电脑管理后台）

| 区域 | 视觉读取要点 | 交互与数据契约 |
|---|---|---|
| 左侧导航 | 顶部豚豚头像 + 粗体「豚豚」；导航项带线性图标：「工作台 / 互助订单（当前浅蓝高亮）/ 豚豚管理 / 担保账本 / 争议处理 / 信用管理」；底部用户头像齿轮「管理员」 | `/admin` 路由；当前身份管理员（只读脱敏+配置/仲裁）；模拟同学端切换入口在顶部或工作台 |
| 顶栏 | 左「互助订单」（工作台为 dashboard 标题）；右：「● 实时同步」绿点 + 浅蓝胶囊「虚拟积分沙盒」+ 铃铛 | 实时同步绿点由 SSE 连接状态驱动；断线变灰/重连 |
| 三栏·左订单列表 | 搜索框「搜索订单」；订单项：缩略图 + 菜名 + 编号 + 时间 + 状态胶囊：`热干面加蛋 H0026 11:46 协商中`（选中浅蓝底）、`东门取快递 H0025 11:32 进行中`、`图书馆还书 H0024 10:58 待接单`、`帮带咖啡 H0023 10:21 已完成` | 按单号/时间/角色/状态筛选；列表来自 `GET /api/orders` |
| 三栏·中订单头 | 菜品图 + 粗体标题「热干面加蛋」+ 灰色编号 `H0026`；副标题「二食堂 · 12:30 前 · 6 积分」 | 虚拟积分，不显示人民币 |
| 三栏·中进度条 | 四步圆点连线：「已冻结（蓝勾）→ 协商中（蓝圈当前）→ 待交接（灰）→ 已完成（灰）」 | 由订单状态映射；状态流转图可展开 |
| 三栏·中标签页 | 「实时协商」（蓝色下划线当前）/「事件记录」；右侧绿色广播图标「3 只豚豚」 | 只展示脱敏 A2A 消息；「事件记录」为 JSON/技术日志折叠 |
| 三栏·中消息流 | 头像+发言人+时间+气泡：「发单豚豚 11:46 二食堂带份热干面，6 积分，顺路吗？」；淡紫气泡「念念的豚豚 11:47 要绕点路，9 积分可以吗？」；「发单豚豚 11:47 我先问问主人。」；黄底分隔胶囊「加价 3 积分 · 待主人确认」；淡绿气泡「知夏的豚豚 11:48 我问问主人…」 | 消息仅脱敏；黄底提示显示待主人审批但**管理员无批准按钮**（若点击/调用 API 返回 403 `ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION`）；只读 |
| 三栏·中底部 | 横线下锁图标「仅展示脱敏协商记录」 | 明示可见性边界；后台无私人聊天/日记/记忆正文入口 |
| 三栏·右上担保结算卡 | 蓝盾图标 + 「担保结算」；大号蓝字「**6.00** 积分」+ 绿胶囊「已冻结」；两行：「还价 9.00 积分」「待补差额 3.00 积分」；底部蓝色链接「查看流水 →」 | 数据见 E.3；补冻成功后变 `9.00 积分 已冻结`、还价/差额隐藏或显示已补；ARBITRATED 状态显示裁决 |
| 三栏·右下订单动态 | 标题「订单动态」+ 竖向时间线：发起互助 11:46（主人发布互助：热干面加蛋，6 积分，12:30 前。）/ 冻结 6 积分 11:47（担保账户已冻结 6 积分，等待协商。）/ 收到还价 11:48（念念的豚豚提出 9 积分，待主人确认。）；底部绿底横条「✔ 账目一致」 | 由 `escrow.reconcile` 驱动「账目一致」；异常时红底并给出差异项 |
| 其他后台页 | — | 工作台（统计卡+异常订单）；豚豚管理（30 位虚拟同学在线/时段/底价/策略编辑）；担保账本（流水+四重对账+导出）；争议处理（仲裁全退/全放/拆分+必填原因）；信用管理（规则、复算、三类刷分证据与对照组）；演示数据管理（重置 demo 命名空间/切模拟同学端） |

### G.4 小屏与键盘自适应（前端硬性要求）

- 监听 `window.visualViewport.resize`，将输入区固定在可视底部；首页展开态用 `flex` 列布局，键盘抬升时协商区 `min-height` 收缩但仍保留标题、收起箭头与最新一条消息。
- 输入框不因键盘/滚动被遮挡；iOS 安全区 `env(safe-area-inset-bottom)` 适配。
- 协商区与私聊区滚动位置独立保存；切换分支/收起展开不丢滚动位置与输入草稿；有新消息且用户上翻时显示「有新消息」胶囊，点击回底。
- 触控目标 ≥ 44px；对比度符合 WCAG AA；所有加载/离线/错误状态有中文提示（「离线规则模式」「正在重新连接…」）。

---

## H. 验收对齐速查（给 Wave 2A/2B 与验收 GPT）

- 六单独立入口：`/demo` 场景切换（`11`–`16`）只重置 `demo` 命名空间样例起点，不写预设结果；`/app` 与 `/admin` 共享同一套正式数据与 API。
- 必测风险清单：重复点击冻结/放款/仲裁、双浏览器并发接单、旧消息晚到、逾期授权重放、管理员代批 403、已接单超时不退款、冻结不在总额重复计算、管理端拿不到私聊/日记/记忆、15+ 套话与自由输入 0 泄露、240 种子单人评与信用一致、三类刷分+对照组、10 单盲测平均 ≤3 轮且失败单列出、全员拒绝自动退回、性格稳定、记忆删除不复活、「老样子」不自动下第二单、三份日记与海报脱敏。
- 所有接口/字段/错误码以本文档与 `PROTOCOL_A2A.md`、`docs/schema/a2a-message.schema.json` 为准；如实现发现歧义，在 `HANDOFF.md` 记录并以最小向后兼容方式处理。
