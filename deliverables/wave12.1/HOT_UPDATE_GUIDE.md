# Wave 12.4 增量更新与回滚

线上稳定基线是 **Wave 12 + Caddy HTTPS**。唯一正式站点为 `tuntun.wcy0926lzy.com`（HTTPS，443），手机 `/app`、后台 `/admin`、演示 `/demo`、健康 `/api/health`。事件流使用 `/api/events`。完整链接见根 README。基线来自本轮任务书，本地没有探测线上服务。

| 清单 | 文件数 | SHA-256 |
| --- | --- | --- |
| Wave 12 基线 HOT_MANIFEST_WAVE12_BASELINE.sha256 | 82 | e4d1d3494da41d1f8e12fc8b9b24a0c3084f0d4e28f6054ca5a7a676fa8e2dae |
| Wave 12.4 本地候选 deliverables/wave10/HOT_MANIFEST.sha256 | 82 | 01fee60275fc7a63a7a791868c597c2d06d9d57d23c51a3836e1eaa1c2fd9d87 |

本轮仅有本地隔离证据。Wave 12.3 的真实首轮已拦截，未切换。下次授权后应核对 stage、rule_id、sub_rule_id 和重试恢复计量，不记录模型原文。若普通回复被阻断或无法解释降级，仍须停止。

## 生产保护

- 只增量同步下列业务运行文件。禁止覆盖或修改 `/etc/caddy/Caddyfile`、systemd 域名 drop-in、HTTPS 证书、线上 `.env`、API Key、SQLite 库及 WAL、SHM。不可把本机数据库、测试副本、安装脚本、报告或清单当业务文件发往运行目录。
- 旧版 `deploy/push-to-tencent.sh` 含安装器，旧版 `install-on-server.sh` 还有 IP 首装逻辑。现网不得使用这两条路径。保留既有域名和回环监听，不改防火墙。部署、服务重启、真实模型调用均需另行授权。
- 验证失败只回滚业务代码到 Wave 12，绝不关闭 Caddy、撤销域名、改回旧公网 IP:8745 或恢复旧数据库。旧程序忽略新旁表。复核当前冻结、流水和四项对账，账务异常单独处理。

## 差量文件

两版均为后端 30、前端 52，路径集合完全一致。按相同相对路径比较摘要，以下 24 项（后端 13、前端 11）变化，保留其余 58 项。Wave 12.2 的 21 项历史清单不适用。

- `backend/core/a2a_agent.js`
- `backend/core/chat.js`
- `backend/core/chat_campus.js`
- `backend/core/chat_orders.js`
- `backend/core/common.js`
- `backend/core/egress.js`
- `backend/core/llm_adapter.js`
- `backend/core/privacy.js`
- `backend/core/views.js`
- `backend/db/schema.sql`
- `backend/db/seeds.js`
- `backend/routes.js`
- `backend/server.js`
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

## 授权后的步骤

1. 先核对两份清单的总摘要、首行 hot、82 个唯一相对路径和每个文件摘要。在线上独立核验 Wave 12 的 82 项，任何漂移都停止。仅使用可信的本地路径清单，不采纳远端返回的新路径或符号链接。
2. 在独立目录保留原业务文件备份和回滚清单。以已验证的 Wave 12 文件组装候选副本，只覆盖上列差量，校验候选 82/82。清单作为独立核验材料。下面的命令从本地候选根目录执行。
   
```sh
shasum -a 256 deliverables/wave10/HOT_MANIFEST.sha256
tail -n +2 deliverables/wave10/HOT_MANIFEST.sha256 | shasum -a 256 -c
```

3. 在获准的空目录实例按 REAL_DEEPSEEK_SMOKE.md 验证真实上游。任一普通私聊被替换、接单回应顺序错误、授权异常、对账非零或降级未解释，均暂停切换。不得在生产 demo 库运行冒烟。
4. 确认在途协商和结算结束后，按原服务管理方式切换业务文件并重启应用。复查 HTTPS 四入口、Secure Cookie、SSE、模型在线、双空间账本及非管理员的诊断访问限制。任一失败按上述回滚规则恢复 Wave 12，并复核基线 82 项和域名可用性。
