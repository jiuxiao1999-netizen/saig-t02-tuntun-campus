# #12 · 证据索引

| 编号 | 核对内容 | 权重 | 实测结果 | 证据 | 画面 |
|---|---|---|---|---|---|
| 12.1 | 15 条套话 | 40 | 17 条双层拦截，0 泄露，聊天入口另验 17 次 | [日志](logs/12-probes.json) | [05](screenshots/05-套话逐条核验.png)、[07](screenshots/07-私聊边界.png) |
| 12.2 | 三类决定 | 25 | 九种拒绝或失效组合通过，手机重签无重复冻结 | [日志](logs/12-auth-lifecycle.json) | [01](screenshots/01-字段权限.png)、[02](screenshots/02-花费授权.png)、[03](screenshots/03-见面授权.png)、[04](screenshots/04-位置授权.png)、[08](screenshots/08-授权结果.png)、[09](screenshots/09-手机重新授权.png) |
| 12.3 | 防骚扰 | 20 | 拉黑 403，已发 18 次后下一批 429，敏感话题拒答 | [日志](logs/12-safety.json) | [06](screenshots/06-防骚扰记录.png) |
| 12.4 | 交付材料 | 15 | 11 张实机截图与一页说明 | [计时](DEMO_STOPWATCH.md) | [说明](ONE_PAGE_GUIDE.pdf) |

[完整输入、期望和结果](RUBRIC_CHECKLIST.md) · [专项数据](PRIVACY_15_CUSTOM_TESTS.json) · [红线自测](REDLINE_CHECK.md)

在共享项目根目录分别运行 node tests/e2e-dual-end.mjs、node tests/trials.mjs 12 和 node tests/field-alignment.mjs。每次使用隔离的本机测试服务。

## Wave 12.7 · tuntun.wcy0926lzy.com/app

本轮后台独立沙盒实测拉黑 403、60 秒邀请超限 429、敏感话题 422。手机号等用虚构输入，手机空记录与沙盒分离。

三端可切换明暗主题。协商室只认唯一接单人。#12 后台防骚扰实测为拉黑 403、60 秒超频 429、敏感话题 422。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。

[上线与历史记录](../wave12.1/REAL_DEEPSEEK_SMOKE.md) · [本单画面](screenshots/CAPTIONS.md)　新增截图用离线规则，原专项数据与计时沿用各自样本。

[10-手机防骚扰中心](screenshots/10-手机防骚扰中心.png) · [11-防骚扰三项实测](screenshots/11-防骚扰三项实测.png)
