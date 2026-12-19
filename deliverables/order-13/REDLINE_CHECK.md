# #13 · 一票否决项自测

| 编号 | 红线 | 检查 | 期望 | 实测 | 依据 |
|---|---|---|---|---|---|
| R13-1 | 不接真实支付 | 发单、冻结并检查流水 | 只变动虚拟积分 | 冻结和结算均为 SQLite 整数分流水 | ../../backend/core/ledger.js |
| R13-2 | 单笔默认上限 50 | 空账本分别提交 50.00、50.01 | 允许前者，后者不记账 | 50.00 冻结，50.01 返回 OVER_LIMIT，调高上限被拒 | 08、09 |

[实机画面](screenshots/CAPTIONS.md) · [专项材料](STATE_TRANSITION_DIAGRAM.svg) · [逐项记录](RUBRIC_CHECKLIST.md)

在共享项目根目录运行 node tests/trials.mjs 13 复演本单，node tests/verify-delivery.mjs 检查交付文件。仅记录本地虚构场景的核查结论。

仅作演示，1 积分按 1 元口径。退回不冲销当日授权用量。跨日 0.01 获准冻结，随后因候选耗尽退回。
