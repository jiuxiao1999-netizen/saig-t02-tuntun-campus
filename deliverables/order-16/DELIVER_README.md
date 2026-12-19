# T02 #16 · 三种性格与豚豚日记

同一任务切换三种表达风格，把真实协商事件和积分变化整理成可保存的脱敏日记。

## 启动和角色

本单依赖共享的 tuntun-campus 项目。Node.js 22.13+ 内置 HTTP 和 SQLite，静态界面及原始素材由 frontend 提供。进入共享项目根目录运行以下命令。

    PORT=8745 node backend/server.js

服务已启动时直接打开 [本单路线](http://127.0.0.1:8745/demo?order=16)，点「恢复本单样例」并确认。仅替换演示空间，保留主空间。演示库位于 backend/data/demo.db，独立于 backend/data/tuntun.db。演示时请只输入虚构数据。回环地址限本机访问。

1. 打开 [本单专项](http://127.0.0.1:8745/app?view=me&namespace=demo)。在我的 → 性格与记忆查看三种性格。回首页发布一单，填写 帮我从二食堂带份热干面加蛋，不要香菜，12 点半前送到竹园公共取餐点，跑腿费 6 积分。核对授权与 6 积分冻结。
2. 分开打开 [发单主人](http://127.0.0.1:8745/app?namespace=demo)、[模拟同学](http://127.0.0.1:8745/admin?namespace=demo&view=orders&panel=peer) 和 [管理员](http://127.0.0.1:8745/admin?namespace=demo&view=orders)。模拟窗口先选订单，再选同学。切换前点返回管理员。发单人的批准只能在手机页作出。
3. 按 [五分钟脚本](DEMO_SCRIPT_5MIN.md) 演示，按 [评分索引](EVIDENCE_MAP.md) 复验，核对 [红线](REDLINE_CHECK.md)。断网时可在服务关闭后以 DEMO_FALLBACK=1 PORT=8745 node backend/server.js 启动。

## 证据

[一页说明](ONE_PAGE_GUIDE.pdf) · [专项附件](ORIGINAL_ARTWORK_SOURCE_NOTE.md) · [实机画面](screenshots/CAPTIONS.md) · [计时](DEMO_STOPWATCH.md)

使用可编辑原创 SVG 和 AI 辅助排版，导出标明 AIGC。仅本地保存，未对外分享。性格可读性与海报观感由导师判定。删除偏好后新会话不再召回。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

本轮实拍明暗切换。历史样本三份日记共 42 条事件，差异 0，分享图只做本地导出。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。
