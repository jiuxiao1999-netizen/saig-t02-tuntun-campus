# #15 · 证据索引

| 编号 | 核对内容 | 权重 | 实测结果 | 证据 | 画面 |
|---|---|---|---|---|---|
| 15.1 | 十条新求助 | 35 | 本组 10/10，平均 1.00 轮，无失败 | [日志](logs/15-blind.json) | [02](screenshots/02-现场十条.png)、[05](screenshots/05-失败单列.png) |
| 15.2 | 控制轮次 | 25 | 无重复邀请，全拒 7 轮，退回 12 积分 | [日志](logs/15-rounds-cap.txt) | [04](screenshots/04-逐单轮数.png)、[06](screenshots/06-全拒扩大轮次.png)、[08](screenshots/08-协商分支.png) |
| 15.3 | 可读理由 | 20 | 距离、空闲、意愿、信用及路线均可查 | [日志](logs/15-rule-change.txt) | [01](screenshots/01-附近豚豚.png)、[03](screenshots/03-四维排序.png)、[07](screenshots/07-同学规则.png) |
| 15.4 | 交付材料 | 20 | 8 张实机截图与一页说明 | [计时](DEMO_STOPWATCH.md) | [说明](ONE_PAGE_GUIDE.pdf) |

[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据](MATCHING_10_BLIND_TRIALS.json) · [红线自测](REDLINE_CHECK.md)

在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs 15 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

原盲测 10/10，Wave 10 新样本 8/10，两单退回。本轮只复验三候选唯一接单，现场十条另计。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。
