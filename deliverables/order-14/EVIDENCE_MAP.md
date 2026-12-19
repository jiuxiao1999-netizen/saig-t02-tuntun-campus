# #14 · 证据索引

| 编号 | 核对内容 | 权重 | 实测结果 | 证据 | 画面 |
|---|---|---|---|---|---|
| 14.1 | 一致复算 | 35 | 240 单历史复核，新增样例 71.7 与 79.8 | [日志](logs/14-recalc.json) | [02](screenshots/02-独立复算.png) |
| 14.2 | 三类异常 | 30 | 结对 6 单、循环 9 单、密集 4 单，权重 0.15 | [日志](logs/14-fraud.json) | [03](screenshots/03-种子历史.png)、[05](screenshots/05-反刷与对照.png)、[08](screenshots/08-筛选虚拟历史.png) |
| 14.3 | 评价界面 | 15 | 发单方 62.5 → 71.7，历史 240，新增 1 | [日志](logs/14-review-once.txt) | [01](screenshots/01-信用变化.png)、[04](screenshots/04-现场新增.png)、[06](screenshots/06-历史评价.png)、[07](screenshots/07-信用生效订单.png) |
| 14.4 | 交付材料 | 20 | 8 张实机截图与一页说明 | [计时](DEMO_STOPWATCH.md) | [说明](ONE_PAGE_GUIDE.pdf) |

[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据](CREDIT_RECALC_AND_ANTIFARMING.json) · [红线自测](REDLINE_CHECK.md)

在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs 14 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

历史专项分开统计 240 单虚拟历史与新增单，样例复算 71.7、79.8，异常权重 0.15。此版沿用该样本。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。
