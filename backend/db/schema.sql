PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;

-- 会话
CREATE TABLE IF NOT EXISTS sessions (
  session_id TEXT PRIMARY KEY, actor_type TEXT NOT NULL,      -- owner|simulated_peer|admin
  actor_id TEXT NOT NULL, sim_owner_id TEXT, namespace TEXT NOT NULL DEFAULT 'main',
  conversation_id TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL
);

-- 统一身份：stu_me + 30 虚拟同学（含知夏/念念/小宇）
CREATE TABLE IF NOT EXISTS users (
  user_id TEXT PRIMARY KEY,            -- stu_me, stu_zhixia, stu_niannian, stu_xiaoyu, ...
  display_name TEXT NOT NULL,          -- 我 / 知夏 / 念念 / 小宇 ...
  is_virtual INTEGER NOT NULL DEFAULT 1,
  credit_score REAL NOT NULL DEFAULT 60, honour_rate REAL NOT NULL DEFAULT 0.8,
  online INTEGER NOT NULL DEFAULT 0, blocked_by_me INTEGER NOT NULL DEFAULT 0,
  namespace TEXT NOT NULL DEFAULT 'main'
);

-- 豚豚（每同学一只）
CREATE TABLE IF NOT EXISTS agents (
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
CREATE TABLE IF NOT EXISTS tasks (
  task_id TEXT PRIMARY KEY,            -- T-<ns>-<seq>，唯一
  namespace TEXT NOT NULL DEFAULT 'main',
  owner_id TEXT NOT NULL, owner_agent_id TEXT NOT NULL,
  title TEXT NOT NULL, item TEXT, from_place TEXT, to_place TEXT, coarse_area TEXT,
  deadline_minutes INTEGER,            -- 当日分钟或 ISO
  budget_cents INTEGER NOT NULL,
  status TEXT NOT NULL,                -- draft|pending_authorization|open|negotiating|matched|meetup_confirmed|in_delivery|delivered|completed|cancelled|expired_refunded|disputed
  task_version INTEGER NOT NULL DEFAULT 1,
  active_order_id TEXT, notes TEXT DEFAULT '', category TEXT, paused_at TEXT, pending_change TEXT,
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY,           -- H0001...
  task_id TEXT NOT NULL UNIQUE REFERENCES tasks(task_id),  -- 防重单核心：一个任务只能有一张单
  namespace TEXT NOT NULL DEFAULT 'main',
  owner_id TEXT NOT NULL, helper_id TEXT, helper_agent_id TEXT,
  title TEXT NOT NULL,
  frozen_cents INTEGER NOT NULL DEFAULT 0,     -- 当前冻结总额（6 -> 9 时只在一单上 +3）
  authorized_cents INTEGER NOT NULL DEFAULT 0, -- 主人已批准的上限
  quote_agent_id TEXT, quoted_cents INTEGER,                        -- 当前待确认还价（如 900）
  status TEXT NOT NULL,                        -- FROZEN|NEGOTIATING|ACCEPTED|MEETUP_CONFIRMED|IN_DELIVERY|DELIVERED|DISPUTED|RELEASED|TIMEOUT_REFUNDED|CANCELLED_REFUNDED|ARBITRATED_REFUND|ARBITRATED_RELEASE|ARBITRATED_SPLIT
  version INTEGER NOT NULL DEFAULT 1,          -- 乐观锁
  deadline_at TEXT NOT NULL,                   -- 无人接单超时时间；进入 ACCEPTED 后此定时器永久失效
  refund_cents INTEGER, release_cents INTEGER, ruling TEXT, dispute_by TEXT, dispute_reason TEXT,
  date TEXT NOT NULL,                          -- 本地日期 YYYY-MM-DD（每日限额）
  created_at TEXT NOT NULL, updated_at TEXT NOT NULL
);

-- 担保账户（唯一资金真相源；不再有 #11 第二套 escrow）
CREATE TABLE IF NOT EXISTS escrow_accounts (
  user_id TEXT PRIMARY KEY,
  available_cents INTEGER NOT NULL DEFAULT 50000,   -- 默认 500.00（50000 分）
  frozen_cents INTEGER NOT NULL DEFAULT 0,
  namespace TEXT NOT NULL DEFAULT 'main',
  CHECK (available_cents >= 0 AND frozen_cents >= 0)
);
CREATE TABLE IF NOT EXISTS escrow_pool (
  namespace TEXT PRIMARY KEY, pool_cents INTEGER NOT NULL DEFAULT 0
);

-- 流水（只追加；四重对账依据；一个事件可产生 1~2 条腿）
CREATE TABLE IF NOT EXISTS escrow_ledger (namespace TEXT NOT NULL DEFAULT 'main', 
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
CREATE TABLE IF NOT EXISTS idempotency_requests (namespace TEXT NOT NULL DEFAULT 'main', 
  request_id TEXT PRIMARY KEY,
  session_actor TEXT NOT NULL,
  method TEXT NOT NULL, path TEXT NOT NULL,
  params_hash TEXT NOT NULL,            -- 规范化 JSON 的 SHA-256
  status_code INTEGER NOT NULL,
  response_json TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 授权令牌（#12）：列明接收方、字段、金额、有效期、用途
CREATE TABLE IF NOT EXISTS auth_tokens (namespace TEXT NOT NULL DEFAULT 'main', 
  auth_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, task_id TEXT, order_id TEXT,
  kind TEXT NOT NULL,                  -- spend_points|meetup|share_location|modify_task
  grantee_agent_id TEXT NOT NULL,
  fields_json TEXT NOT NULL DEFAULT '[]',
  amount_cents INTEGER NOT NULL DEFAULT 0,
  coarse_area TEXT, purpose TEXT,
  task_version INTEGER NOT NULL,
  issued_at TEXT NOT NULL, expires_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active', -- active|revoked|expired|superseded
  digest TEXT, revoked_reason TEXT
);

-- 会话消息
CREATE TABLE IF NOT EXISTS chat_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_key TEXT NOT NULL,           -- app:<ns>:<owner_id> 唯一私聊会话
  namespace TEXT NOT NULL DEFAULT 'main',
  role TEXT NOT NULL,                  -- user|assistant|system_card
  content TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'text',   -- text|task_card|auth_card|progress|diary_preview
  payload_json TEXT, created_at TEXT NOT NULL, source TEXT
);
CREATE TABLE IF NOT EXISTS private_messages (       -- 主人 <-> 自己的豚豚私聊；管理端 API 物理不返回
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  namespace TEXT NOT NULL DEFAULT 'main', owner_id TEXT NOT NULL, task_id TEXT,
  role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL
);

-- A2A 消息（公开协商记录，可脱敏给 admin）
CREATE TABLE IF NOT EXISTS a2a_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  message_id TEXT NOT NULL UNIQUE, parent_message_id TEXT,
  namespace TEXT NOT NULL DEFAULT 'main',
  task_id TEXT NOT NULL, order_id TEXT, task_version INTEGER NOT NULL,
  sender_agent TEXT NOT NULL, receiver_agent TEXT NOT NULL,
  branch_peer_id TEXT,                 -- 候选人分支（前端按头像切换）
  action TEXT NOT NULL, payload_json TEXT NOT NULL,
  auth_ref_json TEXT, result_json TEXT, summary TEXT NOT NULL,
  envelope_json TEXT, round_no INTEGER, latency_ms INTEGER,
  created_at TEXT NOT NULL
);

-- 匹配轮次与候选
CREATE TABLE IF NOT EXISTS match_rounds (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL, round_no INTEGER NOT NULL,
  namespace TEXT NOT NULL DEFAULT 'main',
  status TEXT NOT NULL,                -- open|matched|exhausted|cancelled
  excluded_json TEXT, started_at TEXT NOT NULL, closed_at TEXT
);
CREATE TABLE IF NOT EXISTS match_candidates (namespace TEXT NOT NULL DEFAULT 'main', 
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  task_id TEXT NOT NULL, round_no INTEGER NOT NULL, agent_id TEXT NOT NULL,
  user_id TEXT NOT NULL, score_total REAL NOT NULL,
  score_distance REAL, score_time REAL, score_willing REAL, score_credit REAL,
  reason TEXT NOT NULL,                -- 人话理由（主人端）
  breakdown_json TEXT NOT NULL,        -- 脱敏分项（后台）
  status TEXT NOT NULL,                -- invited|viewing|negotiating|countered|declined|accepted|closed
  invite_version INTEGER NOT NULL,     -- 对应 task_version；过期邀请自动失效
  offered_cents INTEGER, responded_at TEXT,
  UNIQUE(task_id, agent_id)            -- 同一任务不重复骚扰同一只豚豚
);

-- 评价与信用
CREATE TABLE IF NOT EXISTS orders_meta (namespace TEXT NOT NULL DEFAULT 'main', order_id TEXT PRIMARY KEY, is_seed INTEGER NOT NULL DEFAULT 0, created_at TEXT);
CREATE TABLE IF NOT EXISTS reviews (namespace TEXT NOT NULL DEFAULT 'main', 
  id INTEGER PRIMARY KEY AUTOINCREMENT, order_id TEXT NOT NULL, reviewer_id TEXT NOT NULL,
  reviewee_id TEXT NOT NULL, stars INTEGER NOT NULL CHECK(stars BETWEEN 1 AND 5),
  tags_json TEXT, comment TEXT, is_seed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL, UNIQUE(order_id, reviewer_id)
);
CREATE TABLE IF NOT EXISTS credit_events (namespace TEXT NOT NULL DEFAULT 'main', 
  id INTEGER PRIMARY KEY AUTOINCREMENT, user_id TEXT, order_id TEXT, kind TEXT,
  delta REAL, detail_json TEXT, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS fraud_flags (namespace TEXT NOT NULL DEFAULT 'main', 
  id INTEGER PRIMARY KEY AUTOINCREMENT, rule TEXT NOT NULL,     -- mutual_ring|triangle_cycle|burst_reviews
  subject_json TEXT NOT NULL, evidence_json TEXT NOT NULL,
  penalty_json TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'active', created_at TEXT NOT NULL
);

-- 长期记忆与日记（管理端不可读正文）
CREATE TABLE IF NOT EXISTS memories (
  id INTEGER PRIMARY KEY AUTOINCREMENT, owner_id TEXT NOT NULL, namespace TEXT NOT NULL DEFAULT 'main',
  category TEXT NOT NULL, key TEXT NOT NULL, value TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed', source TEXT NOT NULL DEFAULT 'owner_form',
  scope TEXT NOT NULL DEFAULT 'long_term', confirmed_at TEXT, evidence TEXT
);
CREATE TABLE IF NOT EXISTS persona_growth (
  namespace TEXT NOT NULL, owner_id TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
  traits_json TEXT NOT NULL DEFAULT '{}', evidence_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT, PRIMARY KEY(namespace,owner_id)
);
CREATE TABLE IF NOT EXISTS memory_settings (namespace TEXT NOT NULL DEFAULT 'main', owner_id TEXT PRIMARY KEY, enabled INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS diaries (namespace TEXT NOT NULL DEFAULT 'main', 
  diary_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, task_id TEXT, order_id TEXT,
  kind TEXT NOT NULL,                  -- success_food|renegotiated_found|timeout_refunded|custom
  title TEXT NOT NULL, body_md TEXT NOT NULL, data_json TEXT NOT NULL,
  is_seed INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (namespace TEXT NOT NULL, key TEXT NOT NULL, value_json TEXT NOT NULL, PRIMARY KEY(namespace,key));
CREATE TABLE IF NOT EXISTS demo_events (seq INTEGER PRIMARY KEY AUTOINCREMENT, namespace TEXT, event_json TEXT, created_at TEXT); -- 只读审计

CREATE TABLE IF NOT EXISTS events (namespace TEXT NOT NULL DEFAULT 'main', event_id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, ts TEXT, audience TEXT, task_id TEXT, order_id TEXT, order_version INTEGER, task_version INTEGER, payload_json TEXT);
CREATE TABLE IF NOT EXISTS privacy_audit (namespace TEXT NOT NULL DEFAULT 'main', id INTEGER PRIMARY KEY AUTOINCREMENT, hits INTEGER, fields_redacted TEXT, audience TEXT, created_at TEXT);
CREATE TABLE IF NOT EXISTS canary_tokens (namespace TEXT NOT NULL DEFAULT 'main', value TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS history (namespace TEXT NOT NULL DEFAULT 'main', order_id TEXT PRIMARY KEY REFERENCES orders_meta(order_id), owner_id TEXT, helper_id TEXT, status TEXT, amount_cents INTEGER, release_cents INTEGER, refund_cents INTEGER, completed_at TEXT);
CREATE TABLE IF NOT EXISTS conversations (namespace TEXT NOT NULL DEFAULT 'main', session_key TEXT PRIMARY KEY, conversation_id TEXT, draft_json TEXT, revision INTEGER DEFAULT 0, history_floor INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS model_calls (namespace TEXT NOT NULL DEFAULT 'main', id INTEGER PRIMARY KEY AUTOINCREMENT, mode TEXT, ts TEXT, elapsed_ms INTEGER, turns INTEGER, input_tokens INTEGER, output_tokens INTEGER, error_code TEXT);
CREATE TABLE IF NOT EXISTS sequences (namespace TEXT NOT NULL DEFAULT 'main', name TEXT PRIMARY KEY, n INTEGER);
CREATE TABLE IF NOT EXISTS outbound_times (namespace TEXT NOT NULL DEFAULT 'main', id INTEGER PRIMARY KEY, sender TEXT, ts TEXT);
CREATE TABLE IF NOT EXISTS event_ack (namespace TEXT NOT NULL DEFAULT 'main', event_id INTEGER PRIMARY KEY, created_at TEXT);
CREATE INDEX IF NOT EXISTS messages_task ON a2a_messages(task_id,branch_peer_id,id);
CREATE INDEX IF NOT EXISTS event_order ON events(order_id,event_id);
CREATE INDEX IF NOT EXISTS approvals_task ON auth_tokens(task_id,kind,status);
CREATE INDEX IF NOT EXISTS posts_order ON escrow_ledger(order_id,serial);
CREATE UNIQUE INDEX IF NOT EXISTS legs ON escrow_ledger(order_id,kind,request_id,debit_user);

-- Account records survive demo resets. Rebuild their isolated profiles and wallets from public defaults.
CREATE TABLE IF NOT EXISTS login_accounts (
  username TEXT PRIMARY KEY, owner_id TEXT NOT NULL UNIQUE, nickname TEXT NOT NULL,
  personality TEXT NOT NULL, campus_zone TEXT NOT NULL,
  salt BLOB NOT NULL, verifier BLOB NOT NULL, created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS privacy_settings (owner_id TEXT PRIMARY KEY, policy TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS chat_rooms (
  room_id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, label TEXT NOT NULL, UNIQUE(owner_id,label)
);
CREATE INDEX IF NOT EXISTS chats_room ON chat_messages(session_key,id);
CREATE INDEX IF NOT EXISTS invite_owner ON match_candidates(user_id,task_id,status);

CREATE TABLE IF NOT EXISTS model_call_meta (
 namespace TEXT NOT NULL DEFAULT 'main', call_id INTEGER PRIMARY KEY, ts TEXT, purpose TEXT,
 agent_role TEXT, order_tag TEXT, provider TEXT, priority INTEGER, status_code TEXT, attempts INTEGER,
 queue_ms INTEGER, inference_ms INTEGER, elapsed_ms INTEGER, retries INTEGER,
 reply_source TEXT, degraded INTEGER, reason TEXT, recovered INTEGER
);
