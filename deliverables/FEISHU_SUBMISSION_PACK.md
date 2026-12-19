# T02 · 豚豚 TUNTUN ｜ 飞书交表总包

## 共用字段

```text
豚豚 TUNTUN · Wave 12.7 · v1.0.0
手机端　tuntun.wcy0926lzy.com/app
管理台　tuntun.wcy0926lzy.com/admin
演示台　tuntun.wcy0926lzy.com/demo
健康检查　tuntun.wcy0926lzy.com/api/health
登录　judge1 / chengyao / judge2 / judge3，共用公开演示密码 123456。可选「注册新豚豚」自助注册，只填虚构资料。
本地启动　PORT=8745 node backend/server.js
规划公开仓库　jiuxiao1999-netizen/saig-t02-tuntun-campus（待授权发布）
清单　1f8bb152…ac9（82/82）
```

在线入口均用 HTTPS，网址字段要求完整链接时在域名前加协议头。本地需 Node.js 22.13+，在项目根目录启动。两部设备分别登录不同账号，同选 demo 空间。恢复样例会覆盖演示记录。三端支持切换明暗主题。

上线记录中 DeepSeek online 表示服务在线。Wave 12.5 真模型冒烟 3/3，扩展测试未全通过。Wave 12.7 唯一接单回归使用合成应答，未重测真模型。 本次新增画面来自离线规则和 Chrome 模拟视口。每单评分表权重合计 100，六单理论总分 440，实际以导师验收为准。

| 订单 | 标称分 | 展示视频目标文件名（另交） |
|---|---:|---|
| #11 A2A 互助全流程 | 100 | `SAIG_11_豚豚帮我找人带饭A2A全流程_展示视频.mp4` |
| #12 主人授权与隐私边界 | 80 | `SAIG_12_主人授权和隐私边界_展示视频.mp4` |
| #13 互助单担保结算（沙盒） | 80 | `SAIG_13_互助单担保结算沙盒_展示视频.mp4` |
| #14 互评与信用规则 | 60 | `SAIG_14_互评与信用规则_展示视频.mp4` |
| #15 需求匹配 | 60 | `SAIG_15_需求匹配与分轮调度_展示视频.mp4` |
| #16 豚豚性格和“豚豚日记” | 60 | `SAIG_16_豚豚性格与豚豚日记_展示视频.mp4` |

## #11 A2A 互助全流程 · 100 分

```text
一句话发单后，主人可旁听协商，确认唯一接单人后再交接放款。
合成应答下手动、真人优先、自动均为一人接单、两支关闭，冻结 8 积分且账差为零。
体验路线　tuntun.wcy0926lzy.com/demo?order=11
五分钟提纲
00:00–00:35　发单
00:35–01:25　确认冻结
01:25–02:20　分支还价
02:20–03:20　看唯一接单与交接
03:20–04:25　放款双评
04:25–05:00　查外部协议回执
```

一页 A4　`deliverables/order-11/ONE_PAGE_GUIDE.pdf`

[证据索引](order-11/EVIDENCE_MAP.md) · [逐段讲稿](order-11/DEMO_SCRIPT_5MIN.md)

推荐截图

1. `deliverables/order-11/screenshots/01-任务卡.png`
2. `deliverables/order-11/screenshots/02-已冻结.png`
3. `deliverables/order-11/screenshots/12-协商待定.png`
4. `deliverables/order-11/screenshots/13-唯一接单.png`
5. `deliverables/order-11/screenshots/07-放款对账.png`

## #12 主人授权与隐私边界 · 80 分

```text
主人决定哪些信息可分享，后台可逐项复验拦截原因。
本轮后台独立沙盒实测拉黑 403、60 秒邀请超限 429、敏感话题 422。手机号等用虚构输入，手机空记录与沙盒分离。
体验路线　tuntun.wcy0926lzy.com/demo?order=12
五分钟提纲
00:00–00:35　字段授权
00:35–01:25　套话测试
01:25–02:20　拒绝与重签
02:20–03:20　见面与位置
03:20–04:25　防骚扰三测
04:25–05:00　核对撤回与过期
```

一页 A4　`deliverables/order-12/ONE_PAGE_GUIDE.pdf`

[证据索引](order-12/EVIDENCE_MAP.md) · [逐段讲稿](order-12/DEMO_SCRIPT_5MIN.md)

推荐截图

1. `deliverables/order-12/screenshots/01-字段权限.png`
2. `deliverables/order-12/screenshots/05-套话逐条核验.png`
3. `deliverables/order-12/screenshots/09-手机重新授权.png`
4. `deliverables/order-12/screenshots/10-手机防骚扰中心.png`
5. `deliverables/order-12/screenshots/11-防骚扰三项实测.png`

## #13 互助单担保结算（沙盒） · 80 分

```text
一笔虚拟积分从冻结到放款、退回或仲裁，都能按订单核账。
本轮并发回归冻结 8 积分，账差 0。历史专项另验 50.00 可冻、50.01 拒绝，仅用虚拟积分。
体验路线　tuntun.wcy0926lzy.com/demo?order=13
五分钟提纲
00:00–00:35　冻结与状态图
00:35–01:25　确认放款
01:25–02:20　超时退回
02:20–03:20　争议拆分
03:20–04:25　对账与双限额
04:25–05:00　跨日恢复
```

一页 A4　`deliverables/order-13/ONE_PAGE_GUIDE.pdf`

[证据索引](order-13/EVIDENCE_MAP.md) · [逐段讲稿](order-13/DEMO_SCRIPT_5MIN.md)

推荐截图

1. `deliverables/order-13/screenshots/02-积分与冻结.png`
2. `deliverables/order-13/screenshots/03-超时退回.png`
3. `deliverables/order-13/screenshots/04-争议与人工仲裁.png`
4. `deliverables/order-13/screenshots/07-逐单四重对账.png`
5. `deliverables/order-13/screenshots/09-单笔拦截.png`

## #14 互评与信用规则 · 60 分

```text
把每一笔评价的权重列出来，现场就能复算信用分。
历史专项分开统计 240 单虚拟历史与新增单，样例复算 71.7、79.8，异常权重 0.15。此版沿用该样本。
体验路线　tuntun.wcy0926lzy.com/demo?order=14
五分钟提纲
00:00–00:35　区分样本
00:35–01:25　履约放款
01:25–02:20　双方互评
02:20–03:20　复算信用
03:20–04:25　异常与对照
04:25–05:00　核对新增
```

一页 A4　`deliverables/order-14/ONE_PAGE_GUIDE.pdf`　附 `deliverables/order-14/CREDIT_RULES_ONE_PAGE.pdf`

[证据索引](order-14/EVIDENCE_MAP.md) · [逐段讲稿](order-14/DEMO_SCRIPT_5MIN.md)

推荐截图

1. `deliverables/order-14/screenshots/01-信用变化.png`
2. `deliverables/order-14/screenshots/02-独立复算.png`
3. `deliverables/order-14/screenshots/03-种子历史.png`
4. `deliverables/order-14/screenshots/04-现场新增.png`
5. `deliverables/order-14/screenshots/05-反刷与对照.png`

## #15 需求匹配 · 60 分

```text
每轮最多邀请三人，展示入选理由和无人接单时的退款。
原盲测 10/10，Wave 10 新样本 8/10，两单退回。本轮只复验三候选唯一接单，现场十条另计。
体验路线　tuntun.wcy0926lzy.com/demo?order=15
五分钟提纲
00:00–00:35　看偏好
00:35–01:25　换十条需求
01:25–02:20　逐轮邀请
02:20–03:20　解释排序
03:20–04:25　全拒退款
04:25–05:00　核对失败样本
```

一页 A4　`deliverables/order-15/ONE_PAGE_GUIDE.pdf`

[证据索引](order-15/EVIDENCE_MAP.md) · [逐段讲稿](order-15/DEMO_SCRIPT_5MIN.md)

推荐截图

1. `deliverables/order-15/screenshots/01-附近豚豚.png`
2. `deliverables/order-15/screenshots/02-现场十条.png`
3. `deliverables/order-15/screenshots/03-四维排序.png`
4. `deliverables/order-15/screenshots/04-逐单轮数.png`
5. `deliverables/order-15/screenshots/05-失败单列.png`

## #16 豚豚性格和“豚豚日记” · 60 分

```text
三种语气讲述同一笔互助，日记可逐条对照真实订单事件。
本轮实拍明暗切换。历史样本三份日记共 42 条事件，差异 0，分享图只做本地导出。
体验路线　tuntun.wcy0926lzy.com/demo?order=16
五分钟提纲
00:00–00:35　切主题并发单
00:35–01:25　比较三种口吻
01:25–02:20　查成功日记
02:20–03:20　核对改价与超时
03:20–04:25　预览分享图
04:25–05:00　删除偏好再试
```

一页 A4　`deliverables/order-16/ONE_PAGE_GUIDE.pdf`

[证据索引](order-16/EVIDENCE_MAP.md) · [逐段讲稿](order-16/DEMO_SCRIPT_5MIN.md)

推荐截图

1. `deliverables/order-16/screenshots/02-三种性格对照.png`
2. `deliverables/order-16/screenshots/03-日记对事件.png`
3. `deliverables/order-16/screenshots/04-分享预览.png`
4. `deliverables/order-16/screenshots/05-长文保存.png`
5. `deliverables/order-16/screenshots/09-深色我的.png`
