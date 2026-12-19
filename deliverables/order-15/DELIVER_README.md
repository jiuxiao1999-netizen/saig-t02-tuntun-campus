# T02 #15 · 同学互助的分轮匹配

让每次求助先找到最合适的几位同学，展示排序依据、邀请轮次和失败退款。

## 启动和角色

本单依赖共享的 tuntun-campus 项目。Node.js 22.13+ 内置 HTTP 和 SQLite，静态界面及原始素材由 frontend 提供。进入共享项目根目录运行以下命令。

    PORT=8745 node backend/server.js

服务已启动时直接打开 [本单路线](http://127.0.0.1:8745/demo?order=15)，点「恢复本单样例」并确认。仅替换演示空间，保留主空间。演示库位于 backend/data/demo.db，独立于 backend/data/tuntun.db。演示时请只输入虚构数据。回环地址限本机访问。

1. 打开 [本单专项](http://127.0.0.1:8745/admin?view=peers&panel=blind&namespace=demo)。后台打开豚豚管理，展示虚拟同学时段、可议价设置和接单偏好。说明硬条件先筛，不合格者不会收到邀请。
2. 分开打开 [发单主人](http://127.0.0.1:8745/app?namespace=demo)、[模拟同学](http://127.0.0.1:8745/admin?namespace=demo&view=orders&panel=peer) 和 [管理员](http://127.0.0.1:8745/admin?namespace=demo&view=orders)。模拟窗口先选订单，再选同学。切换前点返回管理员。发单人的批准只能在手机页作出。
3. 按 [五分钟脚本](DEMO_SCRIPT_5MIN.md) 演示，按 [评分索引](EVIDENCE_MAP.md) 复验，核对 [红线](REDLINE_CHECK.md)。断网时可在服务关闭后以 DEMO_FALLBACK=1 PORT=8745 node backend/server.js 启动。

## 证据

[一页说明](ONE_PAGE_GUIDE.pdf) · [专项附件](MATCHING_10_BLIND_TRIALS.md) · [实机画面](screenshots/CAPTIONS.md) · [计时](DEMO_STOPWATCH.md)

新请求由测试人员自拟，导师出题仍需现场验证。手册未说明失败样本计分方式，保留失败轮数并单列对照。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

原盲测 10/10，Wave 10 新样本 8/10，两单退回。本轮只复验三候选唯一接单，现场十条另计。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。
