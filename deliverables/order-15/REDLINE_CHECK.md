# #15 · 一票否决项自测

| 编号 | 红线 | 检查 | 期望 | 实测 | 依据 |
|---|---|---|---|---|---|
| R15-1 | 只用虚拟同学 | 恢复样例并检查档案来源 | 无真实学生记录 | 30 名同学由本地种子生成，测试使用虚构输入 | ../../backend/core/roster.js |

[实机画面](screenshots/CAPTIONS.md) · [专项材料](MATCHING_10_BLIND_TRIALS.md) · [逐项记录](RUBRIC_CHECKLIST.md)

在共享项目根目录运行 node tests/trials.mjs 15 复演本单，node tests/verify-delivery.mjs 检查交付文件。仅记录本地虚构场景的核查结论。

新请求由测试人员自拟，导师出题仍需现场验证。手册未说明失败样本计分方式，保留失败轮数并单列对照。
