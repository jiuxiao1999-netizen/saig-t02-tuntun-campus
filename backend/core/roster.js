import {settings} from './privacy.js'
import {readFileSync} from 'node:fs'
import {ensure,json,minute,integer,str,found,ME} from './common.js'
const art=JSON.parse(readFileSync(new URL('../../frontend/assets/assets-manifest.json',import.meta.url)))
export const anchors=art.campus_map.anchors,zones=Object.keys(anchors)
export const personas=['warm','efficient','lively','cautious']
export const categories=['food','package','book','coffee','print','fruit','medicine','stationery','umbrella','other','tea']
const roster='知夏:zhixia 念念:niannian 小宇:xiaoyu 明明:mingming 晓风:xiaofeng 朝阳:zhaoyang 可可:keke 子墨:zimo 南星:nanxing 安安:anan 晚晴:wanqing 大川:dachuan 青禾:qinghe 小鱼:xiaoyu2 西西:xixi 小鹿:xiaolu 星河:xinghe 瑞瑞:ruirui 乔乔:qiaoqiao 晓岚:xiaolan 阿远:ayuan 小树:xiaoshu 林小满:linxiaoman 周子昂:zhouziang 陈思琪:chensiqi 赵明轩:zhaomingxuan 江雨桐:jiangyutong 许嘉禾:xujiahe 苏念安:sunianan 叶星辰:yexingchen'.split(' ')
export const agentId=id=>String(id??'').replace(/^stu_/,'tt_').replace(/^tt-/,'tt_')
function fictionalBuilding(zone,id){
 const suffix=Array.from(id).reduce((sum,x)=>sum+x.charCodeAt(0),0)%18+1
 return '虚构校园·'+zone+'互助楼'+suffix+'栋'
}
export function refreshVirtualProfiles(db){
 for(const a of db.all("SELECT agent_id,owner_id,campus_zone FROM agents WHERE building LIKE '%公共区'")){
   db.run('UPDATE agents SET building=? WHERE agent_id=?',fictionalBuilding(a.campus_zone,a.owner_id),a.agent_id)
 }
}
export function createPeer(db,id,name,avatar,zone){
 const {xPercent:x,yPercent:y}=anchors[zone]
 db.run('INSERT INTO users(user_id,display_name,online) VALUES(?,?,1)',id,name)
 db.run("INSERT INTO agents(agent_id,owner_id,name,avatar_key,campus_zone,building,x,y,availability_json,route_json,willing_categories_json) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
   agentId(id),id,id===ME?'我的豚豚':name+'的豚豚',avatar,zone,fictionalBuilding(zone,id),x,y,'[]','[]','[]')
 db.run('INSERT INTO escrow_accounts(user_id) VALUES(?)',id)
}
export function seedRoster(db){
 db.run('INSERT INTO escrow_pool(namespace) VALUES(?)',db.ns)
 createPeer(db,ME,'我',art.avatars['我的豚豚'],'竹园')
 const periods=[['07:00','12:12'],['11:55','13:20'],['11:50','17:30'],['12:00','22:30'],['07:30','12:20']]
 roster.forEach((entry,i)=>{
   const [name,key]=entry.split(':'),id='stu_'+key
   const zone=['竹园','竹园','图书馆'][i]||zones[(i*7+1)%10]
   createPeer(db,id,name,art.peer_pool[i%10],zone)
   const [from,to]=i<3?['11:30','13:00']:periods[i%5]
   const route=i<3?['二食堂','竹园','图书馆']:[zone,zones[(i+2)%10],zones[(i*3)%10]]
   const willing=i<3?['food','package','book','coffee']:categories.filter((x,j)=>i%5===0||(j+i)%3!==0)
   const min=[500,900,500][i]??(i%5===0?400+(i%3)*100:400+(i*5%9)*100)
   db.run('UPDATE users SET online=? WHERE user_id=?',Number(i%8!==7),id)
   db.run('UPDATE agents SET availability_json=?,route_json=?,willing_categories_json=?,min_points_cents=?,negotiable=?,personality=?,max_distance_m=?,peer_policy=?,privacy_json=? WHERE owner_id=?',
     json(i%5===0&&i>=3?[{from,to},{from:'13:00',to:'23:55'}]:[{from,to}]),json(route),json(willing),min,Number(i%3!==0),personas[i%4],i%5===0?1300:700+80*(i%6),
     i===2||i%9===8?'auto_decline':'auto_accept_if_rule',json({coarse_area:i%13===12?'locked':'allow',exact_location:'locked'}),id)
 })
}
export function peers(db,includeMe=false){
 const m=db.clock().minutes, policy=settings(db)
 return db.all('SELECT a.agent_id,a.owner_id,a.name,a.personality,a.avatar_key,a.campus_zone,a.building,a.x,a.y,a.availability_json,a.route_json,a.willing_categories_json,a.min_points_cents,a.negotiable,a.max_distance_m,a.peer_policy,a.privacy_json,a.is_online_override,u.* FROM agents a JOIN users u ON a.owner_id=u.user_id WHERE (? OR a.agent_id<>?) ORDER BY a.rowid',Number(includeMe),db.tt).map(p=>{
   for(const k of ['availability','route','willing_categories','privacy'])p[k]=JSON.parse(p[k+'_json'])
   p.blocked_by_me=Number(policy.blocked.includes(p.owner_id))
   if(!p.is_virtual){
     const prefs=settings(db,p.owner_id)
     p.privacy={coarse_area:prefs.coarse_area,exact_location:prefs.exact_location,blocked:prefs.blocked.includes(db.me)||prefs.dnd}
     if(prefs.willing_categories.length)p.willing_categories=prefs.willing_categories
   }
   const online=!!(p.is_virtual?(p.is_online_override??p.online):db.online(p.owner_id)&&p.is_online_override!==0),free=online&&p.availability.some(a=>minute(a.from)<=m&&minute(a.to)>m)
   return {...p,persona:p.personality,free_slots:p.availability,idle_hours:p.availability,online,negotiable:!!p.negotiable,avatar:'/assets/'+p.avatar_key,avatar_url:'/assets/'+p.avatar_key,
     status:online?(free?'available':'busy'):'offline',status_label:online?(free?'现在有空':'暂时忙碌'):'离线',is_virtual:!!p.is_virtual}
 })
}
export const peer=(db,id)=>found(peers(db,true).find(p=>p.agent_id===agentId(id)))
export function editPeer(db,id,b,owner=false){
 const p=peer(db,id)
 if(b.persona&&!b.personality)b={...b,personality:b.persona}
 if((b.free_slots||b.idle_hours)&&!b.availability)b={...b,availability:b.free_slots||b.idle_hours}
 ensure(owner?p.owner_id===db.me:p.is_virtual&&p.owner_id!==ME,'APPROVER_MISMATCH')
 for(const [key,max] of [['min_points_cents',5000],['max_distance_m',10000]])if(key in b){ensure(integer(b[key],0,max));p[key]=b[key]}
 for(const [key,opts] of [['personality',personas],['peer_policy',['manual','auto_accept_if_rule','auto_decline']],['campus_zone',zones]])if(key in b){ensure(opts.includes(b[key]));p[key]=b[key]}
 for(const k of ['availability','route','willing_categories']){
   const v=b[k]??(typeof b[k+'_json']==='string'?JSON.parse(b[k+'_json']):undefined)
   if(v===undefined)continue
   ensure(Array.isArray(v)&&v.length<=30&&v.every(a=>k==='availability'?a&&minute(a.from)>=0&&minute(a.from)<minute(a.to):str(a,30)&&/^[\u4e00-\u9fff_a-z]+$/.test(a)))
   p[k]=v
 }
 const override=b.online??b.is_online_override
 if(override!==undefined){ensure([null,true,false,0,1].includes(override));p.is_online_override=override===null?null:Number(override)}
 if('negotiable' in b){ensure([true,false,0,1].includes(b.negotiable));p.negotiable=b.negotiable}
 const z=anchors[p.campus_zone]
 db.run('UPDATE agents SET personality=?,campus_zone=?,building=?,x=?,y=?,availability_json=?,route_json=?,willing_categories_json=?,min_points_cents=?,negotiable=?,max_distance_m=?,peer_policy=?,is_online_override=? WHERE agent_id=?',
 p.personality,p.campus_zone,fictionalBuilding(p.campus_zone,p.owner_id),z.xPercent,z.yPercent,json(p.availability),json(p.route),json(p.willing_categories),p.min_points_cents,+p.negotiable,p.max_distance_m,p.peer_policy,p.is_online_override,p.agent_id)
 db.emit('system.resync',{},{resource:'peers'},'broadcast')
 return peer(db,id)
}
export function plaza(db){
 return peers(db).map(({is_virtual,blocked_by_me,agent_id,user_id,name,display_name,avatar_key,avatar,online,status,status_label,campus_zone,x,y,privacy})=>({
   agent_id,user_id,blocked_by_me:!!blocked_by_me,owner_id:user_id,name,display_name,avatar_key,avatar,avatar_url:avatar,online,status,status_label,
   ...(privacy.coarse_area==='allow'?{campus_zone,x,y}:{}),is_virtual
 }))
}

export function directory(db){
 return peers(db,true).filter(p=>p.is_virtual?p.owner_id!==ME:p.online).map(p=>{
   if(p.is_virtual){
     delete p.blocked_by_me
     return p
   }
   const {agent_id,owner_id,user_id,name,avatar_key,online,status,credit_score,honour_rate,is_virtual}=p
   return {agent_id,owner_id,user_id,name,avatar_key,online,status,credit_score,honour_rate,is_virtual,
     campus_zone:p.privacy.coarse_area==='allow'?p.campus_zone:'未公开'}
 })
}
