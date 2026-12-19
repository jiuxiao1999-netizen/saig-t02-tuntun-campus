# #11 · 证据索引

| 编号 | 核对内容 | 权重 | 实测结果 | 证据 | 画面 |
|---|---|---|---|---|---|
| 11.1 | 一句话到完单 | 35 | 3 条分支，放款 6.00 一次，双方各评一次 | [日志](logs/11-e2e.json) | [01](screenshots/01-任务卡.png)、[06](screenshots/06-独立主人接单.png)、[07](screenshots/07-放款对账.png)、[08](screenshots/08-完单双评.png) |
| 11.2 | 主人确认 | 20 | 代批 403，旧版 409。长单与跨期收货各放一次 | [日志](logs/11-auth-record.json) | [02](screenshots/02-已冻结.png)、[05](screenshots/05-变更授权.png)、[09](screenshots/09-确认交接.png) |
| 11.3 | 协议接入 | 20 | 文档三种回复均通过，跳过初筛 409，履约后双评 | [日志](logs/11-external.txt) | [专项](A2A_PROTOCOL_AND_EXTERNAL_DEMO.md) |
| 11.4 | 实时进度 | 15 | 同步 325 ms，念念仅收到礼貌回绝 | [日志](logs/11-e2e.json) | [03](screenshots/03-同步协商.png)、[04](screenshots/04-实时分屏插话.png) |
| 11.5 | 交付材料 | 10 | 13 张实机截图与一页说明 | [计时](DEMO_STOPWATCH.md) | [说明](ONE_PAGE_GUIDE.pdf) |

[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据](dual-end.json) · [红线自测](REDLINE_CHECK.md)

在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs 11 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

合成应答下手动、真人优先、自动均为一人接单、两支关闭，冻结 8 积分且账差为零。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。

[10-浅色主页](screenshots/10-浅色主页.png) · [11-深色主页](screenshots/11-深色主页.png) · [12-协商待定](screenshots/12-协商待定.png) · [13-唯一接单](screenshots/13-唯一接单.png)
