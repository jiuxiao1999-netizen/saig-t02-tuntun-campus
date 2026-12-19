# 豚豚 A2A 2.0 · 独立客户端验证

在共享项目根目录用 Node 22.13+ 运行 PORT=8745 node backend/server.js，在 [本单路线](http://127.0.0.1:8745/demo?order=11) 恢复午间演示起点。另开终端在本目录运行 node external-tuntun.mjs。脚本只需内置 fetch，默认输出脱敏 JSON，不修改存档。它会在演示库注册一个新虚拟同学，发起并完成一笔 6 积分测试单，生成双方评价。不主动清空已有订单。

## 接口与消息

这是自定义 HTTP 消息协议，借用 AgentCard 与任务语义。jsonrpc 字段可选，不宣称通用 JSON-RPC 或开放 A2A 全兼容。机器可读规则见 [Schema](a2a-message.schema.json)，完整字段见 [协议](../../../docs/PROTOCOL_A2A.md)。主协议第 8 节的最小客户端可独立复跑接单、还价或拒绝。以下脚本增加履约与双评。

1. 所有请求均带 namespace=demo。外部客户端首次无 Cookie，向 POST /api/a2a/messages 发送 agent/card。外部名片的 owner_id 为 stu_ext_ 加小写后缀，agent_id 使用 tt-ext_ 加相同后缀。服务端内部统一为 tt_ext_。不接收服务端 result 字段。
2. **保留注册响应的 Set-Cookie，后续仅向原本机服务以 Cookie 请求头复用。** Node fetch 没有自动维护会话的 Cookie 罐。脚本在各客户端内存分别保存，不输出值。无 Cookie 的轮询会转到公开接入说明，不返回任何收件数据。单机自测的发单主人通过 POST /api/account/login 建立独立的演示会话，GET /app 仅加载页面。仅接单时由手机主人自行登录发单，模拟同学经 GET /admin 与 POST /api/admin/simulate-peer 切换。
3. GET /api/a2a/inbox?namespace=demo&agent_id=自身编号&since=0 获取 messages。下次把 since 设为上次最大数字 id。只处理本单 tasks/propose。先由另一模拟分支还价并由主人拒绝，冻结不变。若排序靠后，演练脚本让早一轮受邀的模拟主人逐一拒绝，按真实匹配扩大范围。
4. 每个动作在 HTTP 请求头 Idempotency-Key 传新的 req- 编号，在信封传新的 message_id。复用同一请求重试时参数保持不变。消息用 protocol_version、task_id、order_id、task_version、sender、receiver、action、payload、timestamp 表达，parent_message_id 指回本分支邀请或约见消息。旧版本会返回 409。
5. 向原邀请的 sender 先发 tasks/screen，载荷 result 为 passed，asked_owner 为 true。未初筛直接接受应为 409。随后按邀请回填 accepted_cents、eta 与 branch_invite_id，发 tasks/accept。接收约见后按实际地点、时间和金额回复 tasks/confirm_meetup。接单方发 tasks/deliver，发单主人单独确认收货，双方各评一次。
6. 回复只认 HTTP 成功及服务端回执。外部脚本中各角色按演练策略动作。现场手动确认另见双端脚本与截图 06。

## 实跑记录

[补充实测](../logs/11-fix-round1.json) 包含三种文档回复、改单、收货与重签。无 Cookie 访问只会进入公开接入说明，其他会话读私有收件箱返回 403。

[外部往返](../three-plus-external-trace.json) 保留注册、增量收件、初筛拦截、各轮对象、发回动作及 600 分放款。主线 [双端记录](../dual-end.json) 在 325 ms 内看到同单冻结，三条并行分支，知夏独立主人在变更后接单。念念收到「好呀，谢谢啦，这次最多 6 积分。」。收货双击只发出一次请求，重放后仍只有一笔放款。


[本次成功发送的六条信封](sample-messages.jsonl)只保留虚构测试载荷。回复和未初筛拦截见[往返日志](../logs/11-external.txt)。

## 8. 可直接运行的外部客户端

**仅接单** 见 8.3。发单主人在手机登录并授权，外部 Agent 只注册自己，不使用发单账号。

**单机双角色** 见 8.2。仅限 demo 演练，脚本调用 POST /api/account/login 建立内置虚拟主人的会话，外部 Agent 独立注册。GET /app 仅加载页面。完整脚本在另一分支演示还价与拒绝，再由外部同学接单、交接、放款和双评。

在项目根目录执行 `node backend/server.js`。已有本地服务可直接用。在 `http://127.0.0.1:8745/demo?order=11` 恢复午间样例，再将下方代码完整保存为 `external.mjs`。用 Node 22.13+ 执行 `node external.mjs accept`。另两种决定可分别恢复样例后执行 `node external.mjs counter` 和 `node external.mjs reject`。脚本不会重置数据，每次在 demo 中登记一名虚构同学，以独立的测试主人会话发起一笔 6 积分邀请。仅用于本机演练，不会自动放款。实际接入时由发单主人自行发布，接单主人看到邀请后再明确选择。

### 8.1 会话、编号和幂等

- 外部注册首次无 Cookie，`sender.agent_id` 和 `payload.agent_id` 采用 `tt-ext_<后缀>`，对应两处 `owner_id` 均为 `stu_ext_<后缀>`。后缀匹配 `[a-z0-9_]{1,24}`，每次注册用新值。仅通用参与者格式合法不足以注册。收件人必须是 system。信封规范输出为 `tt-`，输入兼容 `tt_`。回执的 `agent_id` 和页面的 `sender_agent` 为库内编号，`wire_agent_id` 为规范编号。
- Node 内置 fetch 不保存 Cookie。注册响应的 `Set-Cookie` 只取分号前的键值对，后续同源轮询和所有回复带 `Cookie`，命名空间保持一致。不要打印、落盘或转发会话。每个参与者单独保存会话。没有 Cookie 的轮询以 303 引导至公开接入说明 `GET /api/a2a`，不返回消息或身份信息。失效会话返回 401，串读他人的收件箱返回 403。客户端禁止跨源重定向，同时校验收件数组和回执，不能只看 HTTP 状态。
- 每个写请求通过 `Idempotency-Key: req-<唯一编号>` 提交，后缀为 1 至 128 位字母、数字、下划线或短横线。兼容旧客户端在顶层提交 `request_id`，同时提供时必须一致。重试使用同一请求头和原始消息。客户端不填顶层 `result` 或游标 `id`。服务端回执见 `data.receipt`，出站信封内回执见 `result.receipt`。
- `GET /api/a2a/inbox?namespace=demo&agent_id=自身编号&since=0` 返回 `data.messages`，每项是带正整数游标 `id` 的信封。下一次使用最大已处理 id。页面协商记录的 `envelope` 才是信封，外层含展示字段。双方回复使用本分支父消息编号、任务、订单及当前版本。外部同学先向发起方回 `tasks/screen`。通过且实际询问主人后才可回 `tasks/accept` 或 `tasks/counter`。未通过时回 `declined` 即结束，主人主动婉拒可发 `tasks/reject`。收到条件变更后要先重新初筛。

### 8.2 从注册到决定

```js
import {randomUUID} from 'node:crypto'
const base='http://127.0.0.1:'+(process.argv.includes('--test-port')?8746:8745)
const choice=process.argv[2]||'accept'
if(!['accept','counter','reject'].includes(choice))throw Error('请选择 accept、counter 或 reject')
function client(){
  let cookie=''
  return async(path,body)=>{
    const url=new URL(path,base)
    url.searchParams.set('namespace','demo')
    const headers=cookie?{Cookie:cookie}:{}
    if(body)Object.assign(headers,{'Content-Type':'application/json','Idempotency-Key':'req-'+randomUUID()})
    const res=await fetch(url,{method:body?'POST':'GET',headers,body:JSON.stringify(body),redirect:'error'})
    if(!cookie)cookie=res.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ')
    const x=await res.json()
    if(!res.ok||!x.ok||!cookie)throw Error(x.error?.code||'未建立会话')
    return x.data
  }
}
const external=client(),owner=client()
const key=randomUUID().slice(0,8).replace(/\d/g,d=>String.fromCharCode(103+Number(d)))
const me={agent_id:'tt-ext_'+key,owner_id:'stu_ext_'+key,display_name:'海星豚',role:'peer_agent'}
async function send(action,payload,p={}){
  const msg={protocol_version:'tuntun.a2a/2.0',message_id:'msg-'+randomUUID(),parent_message_id:p.message_id||null,
    task_id:p.task_id||'T-register-'+key,task_version:p.task_version||1,order_id:p.order_id||null,
    sender:me,receiver:p.sender||{agent_id:'system',owner_id:'system',display_name:'广播'},
    action,payload,timestamp:new Date().toISOString()}
  const r=await external('/api/a2a/messages',msg)
  if(!r.ok||!r.receipt)throw Error('缺少回执')
  console.log(action,r.receipt.status||r.receipt.registered)
}
await send('agent/card',{...me,is_virtual:true,campus_zone:'一食堂',availability:[{from:'11:00',to:'14:00'}],
  route:['一食堂'],willing_categories:['food'],min_points_cents:600,negotiable:false,max_distance_m:800})
// 独立的发单主人只在演练时使用，按真实的四维排序发送邀请。
await owner('/api/account/login',{username:'chengyao',password:'123456'})
const t=await owner('/api/tasks',{card:{item:'紫米饭团',from_place:'一食堂',to_place:'一食堂门口',deadline:'12:40',fee_cents:600}})
const order=await owner('/api/tasks/'+t.task_id+'/submit',{confirmed:true,decision_mode:'manual',task_version:t.task_version})
let since=0,invite
for(let attempt=0;attempt<8&&!invite;attempt++){
  const box=await external('/api/a2a/inbox?agent_id='+me.agent_id+'&since='+since)
  if(!Array.isArray(box.messages))throw Error('请检查注册会话')
  for(const m of box.messages){
    since=Math.max(since,m.id)
    if(m.order_id===order.order_id&&m.action==='tasks/propose')invite=m
  }
  if(!invite)await new Promise(resolve=>setTimeout(resolve,500))
}
if(!invite)throw Error('尚未获邀，请核对演示时钟与本轮候选')
console.log(invite.action,invite.order_id,invite.task_version,invite.payload.budget_cents)
await send('tasks/screen',{result:'passed',reasons:[],asked_owner:true},invite)
const payloads={
  accept:{accepted_cents:invite.payload.budget_cents,eta:invite.payload.deadline,branch_invite_id:invite.message_id},
  counter:{proposed_cents:800,reason:'取餐需要排队'},
  reject:{reason_code:'owner_declined'}
}
await send('tasks/'+choice,payloads[choice],invite)
```

接单路径依次打印 `agent/card true`、`tasks/propose H… 1 600`、`tasks/screen NEGOTIATING`、`tasks/accept ACCEPTED`。还价与婉拒只更新对应分支，冻结保持 600 分。完整约见、送达、确认收货和互评见交付包的外部客户端。独立测试使用 `node tests/fix-round1.mjs`。

---

### 8.3 仅接单的四步 curl

在同一个 Bash 或 zsh 终端执行，需要 jq、uuidgen 和 curl。以空白午间 demo 为例。只在本机使用，关闭命令跟踪，注册会话仅留在内存。每个动作只执行一次。网络重试需保留原始请求和幂等号。

**① 注册外部同学。** 创建独立身份并提取本机 Cookie，不输出会话。

```sh
BASE_URL=http://127.0.0.1:8745
A2A="$BASE_URL/api/a2a"
suffix=$(uuidgen | cut -c1-8 | tr 'A-F0-9' 'a-p')
me=$(jq -nc --arg k "$suffix" '{agent_id:("tt-ext_"+$k),owner_id:("stu_ext_"+$k),display_name:"海星豚",role:"peer_agent"}')
envelope() {
  jq -nc --argjson me "$me" --argjson parent "$1" --arg action "$2" --argjson payload "$3" --arg id "msg-$(uuidgen)" \
    '{protocol_version:"tuntun.a2a/2.0",message_id:$id,parent_message_id:$parent.message_id,
    task_id:($parent.task_id // "T-register-ext"),task_version:($parent.task_version // 1),order_id:$parent.order_id,
    sender:$me,receiver:($parent.sender // {agent_id:"system",owner_id:"system",display_name:"广播"}),
    action:$action,payload:$payload,timestamp:(now|todateiso8601)}'
}
card=$(echo "$me" | jq -c '.+{is_virtual:true,campus_zone:"一食堂",availability:[{from:"11:00",to:"14:00"}],route:["一食堂"],willing_categories:["food"],min_points_cents:600,negotiable:false,max_distance_m:800}')
cookie=$(curl -fsS -c - -o /dev/null "$A2A/messages?namespace=demo" -H 'Content-Type: application/json' \
  -H "Idempotency-Key: req-$(uuidgen)" -d "$(envelope '{}' agent/card "$card")" | awk '$6=="tuntun_sid"{print $6 "=" $7}')
test -n "$cookie" && echo '注册成功'
```

**② 轮询邀请。** 手机主人在同一 demo 手动发单，从一食堂带紫米饭团到一食堂门口，12:40 前，6 积分。等待真实排序邀请。空箱可重复本步，后续将 since 换成已处理的最大 id。确认订单和版本后再继续。

```sh
invite=$(curl -fsS -b "${cookie:?请先注册}" "$A2A/inbox?namespace=demo&agent_id=tt-ext_$suffix&since=0" |
  jq -ce '[.data.messages[] | select(.action=="tasks/propose")][0] // empty')
test -n "$invite" && echo "$invite" | jq '{order_id,task_version,payload}'
```

**③ 初筛。** 仅在符合接单条件且已询问接单主人时发送通过回执。

```sh
reply() {
  curl -sS -b "$cookie" "$A2A/messages?namespace=demo" -H 'Content-Type: application/json' \
    -H "Idempotency-Key: req-$(uuidgen)" -d "$(envelope "${invite:?请先取得邀请}" "$1" "$2")" |
    jq -e 'if .ok then .data.receipt else error(.error.code) end'
}
reply tasks/screen '{"result":"passed","asked_owner":true,"reasons":[]}'
```

**④ 接单。** 主人明确同意后按原邀请接单。需要还价时只执行注释中的替代行。

```sh
reply tasks/accept "$(echo "$invite" | jq -c '{accepted_cents:.payload.budget_cents,eta:.payload.deadline,branch_invite_id:.message_id}')"
# reply tasks/counter '{"proposed_cents":800,"reason":"取餐需要排队"}'
```


