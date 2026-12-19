# #14 · 一票否决项自测

| 编号 | 红线 | 检查 | 期望 | 实测 | 依据 |
|---|---|---|---|---|---|
| R14-1 | 仅供同学互助 | 查信用入口、匹配分项及分享图 | 不向外提供个人信用档案 | 本地规则与匹配使用，分享图无信用档案，未外发 | CREDIT_RECALC_AND_ANTIFARMING.json |

[实机画面](screenshots/CAPTIONS.md) · [专项材料](CREDIT_RULES_ONE_PAGE.md) · [逐项记录](RUBRIC_CHECKLIST.md)

在共享项目根目录运行 node tests/trials.mjs 14 复演本单，node tests/verify-delivery.mjs 检查交付文件。仅记录本地虚构场景的核查结论。

仅对本地虚构样本演示规则。命中表示降权复核，不能据此判断真实个人。无对外信用档案下载。
