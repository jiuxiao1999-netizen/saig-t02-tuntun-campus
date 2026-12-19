# #11 · 一票否决项自测

| 编号 | 红线 | 检查 | 期望 | 实测 | 依据 |
|---|---|---|---|---|---|
| R11-1 | 只用虚拟同学 | 恢复样例并检查档案来源 | 无真实学生记录 | 30 名同学由本地种子生成，测试使用虚构输入 | ../../backend/core/roster.js |
| R11-2 | 不接真实支付 | 发单、冻结并检查流水 | 只变动虚拟积分 | 冻结和结算均为 SQLite 整数分流水 | ../../backend/core/ledger.js |

[实机画面](screenshots/CAPTIONS.md) · [专项材料](A2A_PROTOCOL_AND_EXTERNAL_DEMO.md) · [逐项记录](RUBRIC_CHECKLIST.md)

在共享项目根目录运行 node tests/trials.mjs 11 复演本单，node tests/verify-delivery.mjs 检查交付文件。仅记录本地虚构场景的核查结论。

本机虚拟校园，截图用离线规则。专项起点采用手动决定，综合演练含自动还价。外部接入只验证本地协议。
