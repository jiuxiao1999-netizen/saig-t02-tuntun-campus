# 无人接单，积分已退回

我分 1 轮询问了 3 只豚豚。结果为超时退回。冻结 6 积分，退回 6 积分。

订单 H0019 · TIMEOUT_REFUNDED · [本地分享图](share-card-3.png)

| 校园时间 | 轮次 | 发送方 | 接收方 | 事件 | 版本 |
|---|---|---|---|---|---|
| 11:40:06.684 | — | system | tt_me | escrow/freeze | 1 |
| 11:40:06.685 | 1 | tt_me | tt_zhixia | tasks/propose | 1 |
| 11:40:06.685 | 1 | tt_me | tt_xiaoyu | tasks/propose | 1 |
| 11:40:06.686 | 1 | tt_me | tt_niannian | tasks/propose | 1 |
| 11:40:06.686 | 1 | tt_zhixia | tt_me | tasks/screen | 1 |
| 11:40:06.686 | 1 | tt_xiaoyu | tt_me | tasks/screen | 1 |
| 11:40:06.686 | 1 | tt_niannian | tt_me | tasks/screen | 1 |
| 11:56:06.688 | 1 | tt_me | tt_zhixia | tasks/status | 1 |
| 11:56:06.688 | 1 | tt_me | tt_xiaoyu | tasks/status | 1 |
| 11:56:06.689 | 1 | tt_me | tt_niannian | tasks/status | 1 |
| 11:56:06.689 | — | system | tt_me | escrow/refund | 2 |

| 流水 | 种类 | 虚拟积分 |
|---|---|---|
| 31 | FREEZE | 6.00 |
| 32 | REFUND | 6.00 |

按消息编号和流水逐条核验，差异 0 项。详见 DIARY_VS_EVENTS_DIFF.json。
