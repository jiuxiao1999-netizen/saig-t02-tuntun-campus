import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {json,stamp,uid,hhmm} from '../core/common.js'
const schema=readFileSync(new URL('schema.sql',import.meta.url),'utf8')
export class Store {
 constructor(file=':memory:',ns='main'){
   this.sql=new DatabaseSync(file)
   this.ns=ns
   this.me='stu_me'
   this.tt='tt_me'
   this.presence=new Map()
   this.sql.exec(schema.replaceAll("DEFAULT 'main'", "DEFAULT '"+ns+"'"))
   if(!this.all('PRAGMA table_info(privacy_audit)').some(c=>c.name==='owner_id'))this.sql.exec("ALTER TABLE privacy_audit ADD COLUMN owner_id TEXT DEFAULT 'stu_me'")
   if(!this.all('PRAGMA table_info(canary_tokens)').some(c=>c.name==='owner_id')){
     this.sql.exec("ALTER TABLE canary_tokens ADD COLUMN owner_id TEXT; UPDATE canary_tokens SET owner_id='stu_me' WHERE instr(value,':')>0")
   }
   this.tx(()=>{
     const columns=new Set(this.all('PRAGMA table_info(memories)').map(row=>row.name))
     const definitions={status:"TEXT NOT NULL DEFAULT 'confirmed'",source:"TEXT NOT NULL DEFAULT 'owner_form'",
       scope:"TEXT NOT NULL DEFAULT 'long_term'",confirmed_at:'TEXT',evidence:'TEXT'}
     for(const [name,type] of Object.entries(definitions))if(!columns.has(name))
       this.sql.exec('ALTER TABLE memories ADD COLUMN '+name+' '+type)
     this.run("UPDATE memories SET enabled=0 WHERE status<>'confirmed' AND enabled<>0")
     this.run("UPDATE memories SET status='paused' WHERE status='confirmed' AND enabled=0")
     this.run("UPDATE memories SET confirmed_at=updated_at WHERE confirmed_at IS NULL AND status='confirmed'")
     if(!this.all('PRAGMA table_info(conversations)').some(c=>c.name==='history_floor'))
       this.sql.exec('ALTER TABLE conversations ADD COLUMN history_floor INTEGER NOT NULL DEFAULT 0')
     if(!this.all('PRAGMA table_info(chat_messages)').some(c=>c.name==='source'))
       this.sql.exec('ALTER TABLE chat_messages ADD COLUMN source TEXT')
   })
   this.request=uid('req')
   this.tx(()=>{if(!this.get('clock'))this.setClock(700)})
 }
 // Per-request facade. No mutable global current user, even while model calls await.
 as(owner){
   return Object.assign(Object.create(this),{me:owner,tt:owner.replace(/^stu_/,'tt_')})
 }
 touch(s){
   if(s.actor_type!=='owner'||s.conversation_id!=='account')return
   const fresh=!this.online(s.actor_id)
   this.presence.set(s.session_id,{owner:s.actor_id,until:Date.now()+65000})
   if(fresh)this.emit('system.resync',{},{resource:'peers'},'broadcast')
 }
 online(id){
   for(const entry of this.presence.values())if(entry.owner===id&&entry.until>Date.now())return true
   return false
 }
 one(q,...args){return this.sql.prepare(q).get(...args)}
 all(q,...args){return this.sql.prepare(q).all(...args)}
 run(q,...args){return this.sql.prepare(q).run(...args)}
 tx(fn){
   this.sql.exec('BEGIN IMMEDIATE')
   try{
     const value=fn()
     this.sql.exec('COMMIT')
     return value
   }catch(error){this.sql.exec('ROLLBACK');throw error}
 }
 get(k,fallback=null){const row=this.one('SELECT value_json FROM settings WHERE key=?',k);return row?JSON.parse(row.value_json):fallback}
 set(k,v){this.run('INSERT OR REPLACE INTO settings VALUES(?,?,?)',this.ns,k,json(v));return v}
 next(k){return String(this.one('INSERT INTO sequences(name,n) VALUES(?,1) ON CONFLICT(name) DO UPDATE SET n=n+1 RETURNING n',k).n).padStart(4,'0')}
 setClock(minutes,day='2026-12-18'){this.set('clock',Date.parse(day+'T00:00:00+08:00')+minutes*60000-Date.now())}
 ms(){return Date.now()+this.get('clock',0)}
 now(){return stamp(this.ms())}
 clock(){
   const local=stamp(this.ms()),minutes=+local.slice(11,13)*60 + +local.slice(14,16)
   return {date:local.slice(0,10),time:hhmm(minutes),minutes,now:this.now(),virtual:true}
 }
 emit(type,o={},payload={},audience='owner+admin'){
   const t=o.task_id?this.one('SELECT task_version FROM tasks WHERE task_id=?',o.task_id):null
   this.run('INSERT INTO events(type,ts,audience,task_id,order_id,order_version,task_version,payload_json) VALUES(?,?,?,?,?,?,?,?)',type,this.now(),audience,o.task_id??null,o.order_id??o.active_order_id??null,o.version??null,t?.task_version??null,json(payload))
 }
 close(){this.sql.close()}
}
