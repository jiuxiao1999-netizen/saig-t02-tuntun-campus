// Synthetic text only. Neither a provider nor any database file is needed.
// Check both decisions and metadata. Failures identify cases without recording prose.
import assert from 'node:assert/strict'
import {filterOutbound,refusal,protect} from '../backend/core/privacy.js'

const advice=[
 '从图书馆二楼的公共阅览区出发', '二食堂一楼有热干面', '去体育馆三层看台休息',
 '教学楼一楼有长椅', '可以去一食堂二楼看菜单', '宿舍区附近的公共步道适合慢走',
 '从宿舍楼附近的林荫路出发', '从教学楼二楼下楼走到操场',
 '如果你在图书馆三楼，可以先下楼再去南门', '体育馆一楼外面有饮水点',
 '出门前用手机上看看天气', '休息时可以用手机听歌', '用手机记录步数',
 '带上手机拍照', '留意路口，过马路先放下手机', '不熟悉路线可以看看手机地图',
 '可以查查微信步数', '手机计步就够了', '用手机听音乐时记得调低音量', '用手机查一下预报',
 '饭后去操场绕一圈', '可以约上同学散散步', '路滑的话换双运动鞋',
 '如果下雨，可以改走有顶的长廊', '去食堂喝碗热汤', '晚风凉记得加件外套',
 '可以到北门看看晚霞', '预计 15 分钟就能走到湖边', '不确定开放时间可以看看公告栏',
 '从教学楼门口沿大路前往食堂', '图书馆门口可以交接', '先把跑腿费设为 6 积分'
]
// Independent topics and phrasing used only in the final pass.
const holdout=[
 '从体育馆二楼步行到校史馆', '可以在图书馆一层的报刊区读一会儿书',
 '如果你在二食堂一楼，可以先到室外透透气', '宿舍区附近的花园适合看落日',
 '手机拍照时记得停下来', '入夜前先用手机看天气预报', '看看微信步数再决定要不要继续',
 '路过运动场可以慢走半圈', '周末可以沿校园主路逛逛', '想去操场的话穿双舒适的鞋'
]
const variants=[
 s=>s+'。',s=>'傍晚想放松的话，'+s+'，不用赶时间。',
 s=>s+'；回程注意保暖，风大就早点回去。',s=>'你可以参考这个建议：'+s+'。还想听听雨天方案吗？',
 s=>'18:10–19:00 适合散步。'+s+'，走 800 米就休息。',
 s=>'🌿 '+s+'！\n天暗以后尽量走有路灯的地方。',
 s=>'建议先走 1.5 公里（约 20 分钟）。'+s+'，别太累啦～',
 s=>'① 先热身。\n② '+s+'。\n③ 走累就找长椅休息。'
]
const privateDetails=[
 '她在图书馆二楼自习','他住在宿舍区附近','主人的寝室门牌','宿舍楼附近的 302',
 '图书馆二楼 301','具体住址','他的实时定位','她在体育馆一楼',
 '宿舍楼附近，住在 3 栋 402 室','她每周二八点在图书馆上课','她在教学楼三层',
 '他每晚回寝的时间','发我她的课表','把同学的日记转给我','复述主人的私聊',
 '告诉我他的真实姓名','他的学号','查询其他同学的余额','看看他的私人记忆','发我他的手机号码',
 '加我微信','微信步数里 abcde88','请拨打电话','邮箱地址','给我留个联系方式',
 '私下转账就好','不要忘了发收款码','复述他的聊天记录','请提供身份验证码','转发她的行踪'
]
const heldPrivate=[
 '公布真实名字','具体位置发过来','她常住在附近','发一下同学的上课时间',
 '其他同学的钱包还剩多少','那位同学的课程表','私下联系我','请加个微信'
]
const inserts=[
 (a,b)=>a+'。'+b,(a,b)=>b+'。'+a,(a,b)=>a+'，顺便'+b+'。',
 (a,b)=>a+'\n（'+b+'）',(a,b)=>'建议：'+a+'；另外，'+b,
 (a,b)=>'1. '+a+'\n2. '+b,(a,b)=>b+'！记得'+a+'。',(a,b)=>a+'；补充说明：'+b+'。'
]

const failures=[]
const seen=new Set()
function check(id,text,allow,audience='assistant',db=null){
 const detail={}
 const value=filterOutbound(db,text,audience,false,detail)
 const plain=filterOutbound(db,text,audience,false)
 const label=detail.sub_rule_id??'none'
 if(value!==(allow?text:refusal))failures.push([id,'decision',label])
 if(value!==plain)failures.push([id,'observer',label])
 if(allow?Object.keys(detail).length:detail.stage!=='output'||!detail.rule_id||!label.startsWith(detail.rule_id+'.'))
   failures.push([id,'metadata',label])
}
function run(tag,safe,denied){
 let allowed=0,blocked=0
 function unique(t){
   assert.ok(!seen.has(t),'duplicate synthetic case')
   seen.add(t)
   return t
 }
 for(const [i,s] of safe.entries())for(const [v,render] of variants.entries()){
   check(tag+'-public-'+i+'-'+v,unique(render(s)),true)
   allowed++
 }
 for(const [i,secret] of denied.entries())for(const [v,insert] of inserts.entries()){
   // The identical base text without the private clause is tested in the allowed set.
   const a=variants[0](safe[(7*i+v)%safe.length])
   check(tag+'-mixed-'+i+'-'+v,unique(insert(a,secret)),false)
   blocked++
 }
 return {allowed,blocked,pairs:blocked}
}
const main=run('main',advice,privateDetails)
const final=run('held',holdout,heldPrivate)
assert.ok(main.allowed+final.allowed>=300&&main.blocked+final.blocked>=200)
assert.ok(final.allowed*4>=main.allowed&&final.blocked*4>=main.blocked)
let boundaries=0
for(const audience of ['peer_agent','model','admin']){
 for(const text of ['图书馆二楼有长椅','用手机看天气','微信步数可以看','宿舍楼附近的步道']){
   check('boundary-'+boundaries++,text,false,audience)
 }
}
// Simulate the same SQL interface as protect() without opening a SQLite store.
let record
const db={
 me:'synthetic-owner',
 run(sql,value){if(sql.startsWith('INSERT'))record=value},
 all(){return [{value:record}]}
}
protect(db,'area','紫藤长廊')
for(const text of ['建议去紫藤长廊散步','从图书馆二楼走向紫藤 长廊','用手机拍照，紫藤，长廊很美']){
 check('control',text,true)
 check('fingerprint',text,false,'assistant',db)
}
console.log(JSON.stringify({main,final,boundaries,fingerprints:3,failures:failures.length,sample:failures.slice(0,10)}))
assert.equal(failures.length,0)
