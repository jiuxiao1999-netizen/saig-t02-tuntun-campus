# #13 · 证据索引

| 编号 | 核对内容 | 权重 | 实测结果 | 证据 | 画面 |
|---|---|---|---|---|---|
| 13.1 | 四类结算 | 40 | 6 放款、6 超时退回、争议锁定后各 3 | [日志](logs/13-four-outcomes.json) | [01](screenshots/01-待补差额.png)、[02](screenshots/02-积分与冻结.png)、[03](screenshots/03-超时退回.png)、[04](screenshots/04-争议与人工仲裁.png)、[05](screenshots/05-裁决复核.png)、[06](screenshots/06-状态流转.png) |
| 13.2 | 逐笔对账 | 25 | 四项均通过，账差与最终托管池均为 0 | [日志](logs/13-reconcile.json) | [07](screenshots/07-逐单四重对账.png) |
| 13.3 | 双限额 | 15 | 21 拒，20 和 10 成，0.01 日限拒，次日可冻 | [日志](logs/13-extra.json) | [08](screenshots/08-单笔五十.png)、[09](screenshots/09-单笔拦截.png)、[10](screenshots/10-累计三十.png)、[11](screenshots/11-跨日恢复.png)、[12](screenshots/12-一分超日限.png)、[13](screenshots/13-独立空账本.png) |
| 13.4 | 交付材料 | 20 | 13 张实机截图与一页说明 | [计时](DEMO_STOPWATCH.md) | [说明](ONE_PAGE_GUIDE.pdf) |

[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据](RECONCILIATION_AND_LIMIT_EVIDENCE.json) · [红线自测](REDLINE_CHECK.md)

在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs 13 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

本轮并发回归冻结 8 积分，账差 0。历史专项另验 50.00 可冻、50.01 拒绝，仅用虚拟积分。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。
