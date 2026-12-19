# T02 #11 · 一句话完成同学互助

让发单主人看见三条协商分支，随时插话，并亲自确认花费、交接与放款。

## 启动和角色

本单依赖共享的 tuntun-campus 项目。Node.js 22.13+ 内置 HTTP 和 SQLite，静态界面及原始素材由 frontend 提供。进入共享项目根目录运行以下命令。

    PORT=8745 node backend/server.js

服务已启动时直接打开 [本单路线](http://127.0.0.1:8745/demo?order=11)，点「恢复本单样例」并确认。仅替换演示空间，保留主空间。演示库位于 backend/data/demo.db，独立于 backend/data/tuntun.db。演示时请只输入虚构数据。回环地址限本机访问。

1. 打开 [本单专项](http://127.0.0.1:8745/app?namespace=demo)。打开手机端、管理后台与模拟同学端。确认模拟窗口显示候选选择，在手机首页输入「帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿费 6 积分」。
2. 分开打开 [发单主人](http://127.0.0.1:8745/app?namespace=demo)、[模拟同学](http://127.0.0.1:8745/admin?namespace=demo&view=orders&panel=peer) 和 [管理员](http://127.0.0.1:8745/admin?namespace=demo&view=orders)。模拟窗口先选订单，再选同学。切换前点返回管理员。发单人的批准只能在手机页作出。
3. 按 [五分钟脚本](DEMO_SCRIPT_5MIN.md) 演示，按 [评分索引](EVIDENCE_MAP.md) 复验，核对 [红线](REDLINE_CHECK.md)。断网时可在服务关闭后以 DEMO_FALLBACK=1 PORT=8745 node backend/server.js 启动。

## 证据

[一页说明](ONE_PAGE_GUIDE.pdf) · [专项附件](A2A_PROTOCOL_AND_EXTERNAL_DEMO.md) · [实机画面](screenshots/CAPTIONS.md) · [计时](DEMO_STOPWATCH.md)

本机虚拟校园，截图用离线规则。专项起点采用手动决定，综合演练含自动还价。外部接入只验证本地协议。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

合成应答下手动、真人优先、自动均为一人接单、两支关闭，冻结 8 积分且账差为零。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。
