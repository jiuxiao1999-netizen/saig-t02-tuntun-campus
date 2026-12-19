import {randomBytes,scryptSync,timingSafeEqual} from 'node:crypto'
import {ensure,ME,json,str} from './common.js'
import {agentId,createPeer,zones,categories,personas} from './roster.js'
import {guard,fields} from './privacy.js'

const samples=[['chengyao',ME,'诚垚'],...[1,2,3].map(n=>['judge'+n,'stu_judge'+n,'评委'+n+'号'])]
function insert(db,username,owner,name,personality,zone,password){
 const salt=randomBytes(16)
 db.run('INSERT INTO login_accounts VALUES(?,?,?,?,?,?,?,?)',username,owner,name,personality,zone,salt,scryptSync(password,salt,64),db.now())
}
function provision(db,{owner_id:id,nickname,personality,campus_zone:zone}){
 if(id!==ME)createPeer(db,id,nickname,'avatar-my-tuntun.svg',zone)
 db.run('UPDATE users SET display_name=?,is_virtual=0,online=1 WHERE user_id=?',nickname,id)
 if(id!==ME)db.run('UPDATE users SET credit_score=62.5,honour_rate=0.5 WHERE user_id=?',id)
 if(id!==ME||db.one('SELECT availability_json FROM agents WHERE owner_id=?',id).availability_json==='[]')db.run(`UPDATE agents SET personality=?,availability_json=?,route_json=?,willing_categories_json=?,min_points_cents=0,
   max_distance_m=2000,peer_policy='manual',privacy_json=? WHERE owner_id=?`,
   personality,json([{from:'00:00',to:'23:59'}]),json([...new Set([zone,'二食堂','图书馆','竹园'])]),json(categories),json(fields),id)
 db.run('INSERT OR IGNORE INTO memory_settings(owner_id) VALUES(?)',id)
 db.run('INSERT INTO privacy_settings VALUES(?,?)',id,json(id===ME&&db.get('privacy')||{...fields,blocked:[],dnd:false,willing_categories:[]}))
}
export function seedAccounts(db){
 for(const [username,id,name] of samples){
   if(!db.one('SELECT 1 FROM login_accounts WHERE owner_id=?',id)){
     const profile=db.one('SELECT personality,campus_zone FROM agents WHERE owner_id=?',id)
     insert(db,username,id,name,profile?.personality||'warm',profile?.campus_zone||'二食堂','123456')
   }
 }
 for(const a of db.all('SELECT owner_id,nickname,campus_zone,personality FROM login_accounts WHERE owner_id NOT IN (SELECT owner_id FROM privacy_settings)'))provision(db,a)
 // Existing installations had one private owner. Never derive future ownership from a supplied label.
 db.run("INSERT OR IGNORE INTO chat_rooms SELECT session_key,?,session_key FROM conversations",ME)
 db.run("INSERT OR IGNORE INTO chat_rooms SELECT DISTINCT session_key,?,session_key FROM chat_messages",ME)
}
export function authenticate(db,b,register){
 const name=b.username??b.account??b.nickname
 ensure(str(name,20)&&str(b.password,128)&&b.password.length>=6,'INVALID_PARAMS',{message:'请输入虚拟账号和至少 6 位演示密码'})
 const username=name.trim().normalize('NFKC').toLowerCase()
 ensure(/^[\p{L}\p{N}_-]{1,20}$/u.test(username)&&!/[0-9]{7}/.test(username))
 if(register){
   const nickname=(typeof b.nickname==='string'&&b.nickname.trim())||name.trim(),personality=b.personality||'warm',campus_zone=b.campus_zone||'二食堂'
   ensure(str(nickname,20)&&/^[\p{L}\p{N}_-]+$/u.test(nickname)&&personas.slice(0,3).includes(personality)&&zones.includes(campus_zone))
   guard(db,nickname)
   ensure(!db.one('SELECT 1 FROM login_accounts WHERE username=?',username),'INVALID_PARAMS',{message:'这个账号已被注册，请换一个虚拟昵称'})
   const owner_id='stu_u'+randomBytes(10).toString('hex')
   insert(db,username,owner_id,nickname,personality,campus_zone,b.password)
   provision(db,{owner_id,nickname,personality,campus_zone})
   return owner_id
 }
 const a=db.one('SELECT owner_id,salt,verifier FROM login_accounts WHERE username=?',username)
 const proof=scryptSync(b.password,a?.salt||Buffer.alloc(16),64)
 ensure(a&&timingSafeEqual(proof,a.verifier),'UNAUTHORIZED',{message:'账号或演示密码不正确'})
 return a.owner_id
}
export function accountInfo(db,s){
 const a=db.one('SELECT username,owner_id,nickname FROM login_accounts WHERE owner_id=?',s.actor_id)
 ensure(a,'UNAUTHORIZED')
 return {...a,authenticated:true,agent_id:agentId(a.owner_id),namespace:db.ns}
}
