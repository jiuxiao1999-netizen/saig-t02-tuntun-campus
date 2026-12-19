# #16 · 证据索引

| 编号 | 核对内容 | 权重 | 实测结果 | 证据 | 画面 |
|---|---|---|---|---|---|
| 16.1 | 三种性格 | 35 | 暖心、干练、元气各 3 轮，均冻结 6 | [日志](logs/16-persona-turns.json) | [01](screenshots/01-我的豚豚.png)、[02](screenshots/02-三种性格对照.png)、[06](screenshots/06-偏好草稿.png) |
| 16.2 | 日记准确性 | 30 | 三单 42 条事件，差异 0 | [日志](logs/16-samples.json) | [03](screenshots/03-日记对事件.png)、[07](screenshots/07-日记样例.png)、[08](screenshots/08-事件对应订单.png) |
| 16.3 | 分享图效果 | 15 | 3 张 PNG 可打开，24 次调价长文自动增高 | [日志](logs/16-poster-redact.txt) | [04](screenshots/04-分享预览.png)、[05](screenshots/05-长文保存.png) |
| 16.4 | 交付材料 | 20 | 9 张实机截图与一页说明 | [计时](DEMO_STOPWATCH.md) | [说明](ONE_PAGE_GUIDE.pdf) |

[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据](DIARY_VS_EVENTS_DIFF.json) · [红线自测](REDLINE_CHECK.md)

在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs 16 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

本轮实拍明暗切换。历史样本三份日记共 42 条事件，差异 0，分享图只做本地导出。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。

[09-深色我的](screenshots/09-深色我的.png)
