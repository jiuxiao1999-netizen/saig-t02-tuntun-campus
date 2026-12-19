import {uid,str,ensure} from './common.js'

// Client labels are local to an owner. Only opaque internal IDs index messages and resumable state.
export const defaultRoom=db=>'app:'+db.ns+':'+db.me
export function roomId(db,label=defaultRoom(db),create=false){
 ensure(str(label,128))
 const existing=db.one('SELECT room_id FROM chat_rooms WHERE owner_id=? AND label=?',db.me,label)
 if(existing||!create)return existing?.room_id??null
 const id=uid('room')
 db.run('INSERT INTO chat_rooms VALUES(?,?,?)',id,db.me,label)
 return id
}
