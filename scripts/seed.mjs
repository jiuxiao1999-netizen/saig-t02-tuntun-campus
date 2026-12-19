import {Store} from '../backend/db/store.js'
import {seed} from '../backend/db/seeds.js'
import {reconcile} from '../backend/core/ledger.js'
import {mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
const dir=fileURLToPath(new URL('../backend/data/',import.meta.url))
mkdirSync(dir,{recursive:true,mode:0o700})
for(const ns of ['main','demo']){
 const db=new Store(dir+(ns==='main'?'tuntun':'demo')+'.db',ns)
 try{
   db.tx(()=>seed(db))
   console.log(ns,db.one('SELECT (SELECT count(*) FROM users) users,(SELECT count(*) FROM history) history,(SELECT count(*) FROM diaries) diaries'),reconcile(db))
 }finally{db.close()}
}
