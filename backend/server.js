import {authenticate,accountInfo} from './core/auth_accounts.js'
import {createServer} from 'node:http'
import {isIPv4} from 'node:net'
import {readFileSync,mkdirSync,readdirSync,realpathSync,existsSync} from 'node:fs'
import {resolve,join,extname,sep} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {randomUUID} from 'node:crypto'
import {Store} from './db/store.js'
import {seed} from './db/seeds.js'
import {startAdvisers} from './core/a2a_agent.js'
import {Adapter} from './core/llm_adapter.js'
import {Fault,ensure,found,object,json,hash,integer,stamp,ME} from './core/common.js'
import {peer} from './core/roster.js'
import {mutate,failure,tick} from './core/requests.js'
import {route} from './routes.js'
import {stream} from './core/sse.js'
import {expire} from './core/auth_gate.js'
import {requireAdmin} from './core/views.js'

const root=fileURLToPath(new URL('../frontend/',import.meta.url))
const types={'.webmanifest':'application/manifest+json','.html':'text/html','.css':'text/css','.js':'text/javascript','.mjs':'text/javascript','.svg':'image/svg+xml','.json':'application/json','.png':'image/png','.woff2':'font/woff2','.jpg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon'}
function allowed(host,domain){
 if(domain)return host?.toLowerCase()===domain.toLowerCase()
 return /^(?:localhost|127\.0\.0\.1|(?:[a-z0-9-]+\.)+orca\.localhost|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(?:1[6-9]|2\d|3[01])\.\d+\.\d+)(?::\d{1,5})?$/i.test(host||'')
}
function send(res,status,body){
 res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store'})
 res.end(json(body))
}
async function read(req){
 let n=0,raw=[]
 for await(const chunk of req){n+=chunk.length;ensure(n<=65536);raw.push(chunk)}
 const b=n?JSON.parse(Buffer.concat(raw).toString()):{}
 ensure(object(b))
 const key=req.headers['idempotency-key']
 if(key){ensure(!b.request_id||key===b.request_id);b.request_id=key}
 return b
}
function cookies(res,slot,sid,domain){
 res.setHeader('Set-Cookie',['tuntun_sid',slot].map(name=>name+'='+sid+'; Path=/; HttpOnly; SameSite=Strict; Max-Age='+(sid?86400:0)+(domain?'; Secure':'')))
}
function session(db,req,res,page,ns,domain,publicHost,testOwner=false){
 const c=Object.fromEntries((req.headers.cookie||'').split(/;\s*/).map(v=>v.split('=')))
 let source=page,peerPanel=page==='admin'&&new URL(req.url,'http://localhost').searchParams.get('panel')==='peer'
 if(!source&&req.headers.referer){
   const ref=new URL(req.headers.referer)
   if(publicHost?ref.origin==='http://'+publicHost:allowed(ref.host,domain)){
     source=ref.pathname.split('/')[1]
     peerPanel=source==='admin'&&ref.searchParams.get('panel')==='peer'
   }
 }
 // If a browser omits Referer, select an existing per-page slot. Only a page load establishes a session.
 if(!source&&!req.headers.referer){
   const ui=new URL(req.url,'http://localhost').searchParams.get('ui')
   if(['app','admin','demo','peer'].includes(ui)){
     peerPanel=ui==='peer'
     source=peerPanel?'admin':ui
   }
 }
 const side=source==='app'?'owner':source==='admin'||source==='demo'?'admin':null
 const slot='tt_'+(peerPanel?'peer':side)+'_'+ns
 const sid=side?c[slot]:c.tuntun_sid
 let s=sid&&db.one('SELECT * FROM sessions WHERE session_id=? AND expires_at>?',sid,stamp(Date.now()))
 if(s?.actor_type==='owner'&&s.conversation_id!=='account'&&!testOwner)s=null
 if(page&&side==='owner'&&!testOwner&&(!s||s.actor_type!=='owner'||s.namespace!==ns))return null
 if(page&&(!s||(side==='owner')!==(s.actor_type==='owner')||ns!==s.namespace)){
   const session_id=randomUUID()
   db.run('INSERT INTO sessions(session_id,actor_type,actor_id,namespace,created_at,expires_at) VALUES(?,?,?,?,?,?)',session_id,side,side==='owner'?ME:'admin',ns,stamp(Date.now()),stamp(Date.now()+86400000))
   s=db.one('SELECT * FROM sessions WHERE session_id=?',session_id)
 }
 if(page)cookies(res,slot,s.session_id,domain)
 return s
}
function identity(s,db){
 const simulated=s.actor_type==='simulated_peer'
 return {actor_type:s.actor_type,actor_id:s.actor_id,namespace:s.namespace,sim_owner_id:s.sim_owner_id,simulated,display_name:s.actor_type==='admin'?'管理员':peer(db,s.actor_id).display_name}
}
function staticFile(path,res,head,ns){
 if(path==='/'){res.writeHead(302,{location:'/app'});return res.end()}
 const rel=path.replace(/^\/frontend\/assets\//,'/assets/').slice(1)
 ensure(/^(app|admin|demo|shared|assets)(\/|$)/.test(rel)&&!rel.includes('..')&&!rel.includes('\0'),'NOT_FOUND')
 const file=join(root,/^(app|admin|demo)\/?$/.test(rel)?rel+'/index.html':rel)
 const type=types[extname(file)]
 ensure(type&&existsSync(file)&&realpathSync(file).startsWith(realpathSync(root)+sep),'NOT_FOUND')
 if(path==='/app/sw.js')res.setHeader('Service-Worker-Allowed','/app')
 res.writeHead(200,{'Content-Type':type+(type==='image/png'?'':'; charset=utf-8'),'Cache-Control':'no-cache'})
 if(head)return res.end()
 // Installing from the isolated QR must reopen that same space from the home screen.
 if(ns==='demo'&&file===join(root,'app/index.html'))return res.end(readFileSync(file,'utf8').replace('/app/manifest.webmanifest','/app/manifest.webmanifest?ns=demo'))
 if(ns==='demo'&&path==='/app/manifest.webmanifest')return res.end(json({...JSON.parse(readFileSync(file,'utf8')),start_url:'/app?ns=demo'}))
 res.end(readFileSync(file))
}
export async function start({env=process.env,port=Number(env.PORT||8745),host=env.HOST||'127.0.0.1',dir=env.TUNTUN_DATA_DIR||fileURLToPath(new URL('data/',import.meta.url)),silent=false,testOwner=false,testHooks}={}){
 ensure(integer(port,8745,8749)&&(!testOwner||host==='127.0.0.1'))
 const publicIP=env.TUNTUN_PUBLIC_IP?.trim()
 if(publicIP)ensure(isIPv4(publicIP)&&!env.TUNTUN_DOMAIN?.trim())
 const publicHost=publicIP&&publicIP+':'+port
 mkdirSync(dir,{recursive:true,mode:0o700})
 // An isolated smoke instance starts empty. A unique path prefix makes
 // writes fail closed if the reverse proxy switches back to production.
 const smoke=env.TUNTUN_ISOLATED_SMOKE==='1'
 if(smoke)ensure(host==='127.0.0.1'&&port>=8746&&env.TUNTUN_DATA_DIR===dir&&!readdirSync(dir).length)
 const smokePath=smoke?'/smoke-'+randomUUID():undefined
 const main=new Store(join(dir,'tuntun.db')),demo=new Store(join(dir,'demo.db'),'demo')
 const stores=[main,demo],adapter=new Adapter(dir,env,testHooks),domain=env.TUNTUN_DOMAIN?.trim()
 const features=Object.freeze({
   memory:env.TUNTUN_FEATURE_MEMORY_V2!=='0',growth:env.TUNTUN_FEATURE_PERSONA_GROWTH!=='0',
   proactive:env.TUNTUN_FEATURE_PROACTIVE!=='0',
   a2a:adapter.provider!=='offline_rules'&&env.TUNTUN_FEATURE_A2A_MODEL!=='0'&&
     (adapter.provider!=='agy'||env.TUNTUN_FEATURE_A2A_MODEL==='force')
 })
 for(const db of stores){
   db.tx(()=>seed(db))
   db.features=features
 }
 // Only identical pending chat requests in this authenticated session may share inference.
 // The durable idempotency check in mutate remains authoritative for other requests.
 const pendingChats=new Map()
 const server=createServer(async(req,res)=>{
   try{
     res.setHeader('X-Content-Type-Options','nosniff')
     res.setHeader('Referrer-Policy','same-origin')
     const method=req.method,write=!['GET','HEAD'].includes(method)
     if(publicHost){
       const probe=method==='GET'&&req.url==='/api/health'&&req.headers.host==='127.0.0.1:'+port&&req.socket.remoteAddress==='127.0.0.1'
       ensure(probe||req.headers.host===publicHost,'ORIGIN_NOT_ALLOWED')
       if(write&&req.headers.origin)ensure(req.headers.origin==='http://'+publicHost,'ORIGIN_NOT_ALLOWED')
     }else{
       ensure(allowed(req.headers.host,domain),'ORIGIN_NOT_ALLOWED')
       if(write&&req.headers.origin)ensure(/^https?:\/\//.test(req.headers.origin)&&allowed(new URL(req.headers.origin).host,domain)&&(!domain||req.headers.origin==='https://'+domain.toLowerCase()),'ORIGIN_NOT_ALLOWED')
     }
     const url=new URL(req.url,'http://localhost'),rawPath=decodeURIComponent(url.pathname)
     const path=smokePath&&rawPath.startsWith(smokePath+'/')?rawPath.slice(smokePath.length):rawPath
     const q=Object.fromEntries(url.searchParams),page=path.match(/^\/(app|admin|demo)(?:\/(?:index.html)?)?$/)?.[1]
     const ns=(q.namespace??q.ns)==='demo'||page==='demo'?'demo':'main'
     if(!path.startsWith('/api/')){
       ensure(!write,'NOT_FOUND')
       if(page)session(main,req,res,page,ns,domain,publicHost,testOwner)
       return staticFile(path,res,method==='HEAD',ns)
     }
     if(method==='GET'&&path==='/api/health'){
       const db=ns==='demo'?demo:main,llm=adapter.status()
       return send(res,200,{ok:true,data:{status:'ok',smoke_path:smokePath,namespace:db.ns,clock:db.clock(),llm,llm_status:llm.llm_status,label:llm.label,provider:llm.provider,last_ok_at:llm.last_ok_at}})
     }
     // A cookie-less client may discover transport requirements, never mail.
     // Don't even look up the requested identity. Invalid sessions still fail.
     if(method==='GET'&&path==='/api/a2a')return send(res,200,{ok:true,data:{
       protocol_version:'tuntun.a2a/2.0',resource:'discovery',authenticated:false,
       registration:'POST /api/a2a/messages (agent/card)',inbox:'GET /api/a2a/inbox',
       session_required:true,instructions:'请保存注册响应的会话 Cookie，轮询和回复时仅向原服务回传。'
     }})
     if(method==='GET'&&path==='/api/a2a/inbox'&&!req.headers.cookie){
       res.writeHead(303,{Location:'/api/a2a','Cache-Control':'no-store',Vary:'Cookie'})
       return res.end()
     }
     let s=session(main,req,res,null,ns,domain,publicHost,testOwner)
     if(path.startsWith('/api/account/')){
       const store=ns==='demo'?demo:main
       const previous=s?.actor_type==='owner'&&s.namespace===ns?s:null
       if(method==='GET'&&path==='/api/account/me'){
         if(previous)store.touch(previous)
         return send(res,200,{ok:true,data:previous?accountInfo(store,previous):{authenticated:false}})
       }
       ensure(method==='POST'&&['/api/account/login','/api/account/register','/api/account/logout'].includes(path),'NOT_FOUND')
       const input=await read(req),logout=path.endsWith('/logout')
       const id=logout?null:store.tx(()=>authenticate(store,input,path.endsWith('/register')))
       const sid=id?randomUUID():''
       main.tx(()=>{
         if(previous)main.run('DELETE FROM sessions WHERE session_id=?',previous.session_id)
         if(id)main.run("INSERT INTO sessions(session_id,actor_type,actor_id,namespace,conversation_id,created_at,expires_at) VALUES(?,'owner',?,?,'account',?,?)",sid,id,ns,stamp(Date.now()),stamp(Date.now()+86400000))
       })
       if(previous)store.presence.delete(previous.session_id)
       cookies(res,'tt_owner_'+ns,sid,domain)
       if(logout){
         store.emit('system.resync',{},{resource:'peers'},'broadcast')
         return send(res,200,{ok:true,data:{authenticated:false}})
       }
       s=main.one('SELECT * FROM sessions WHERE session_id=?',sid)
       store.touch(s)
       return send(res,200,{ok:true,data:accountInfo(store,s)})
     }
     // The page slot is transport metadata. It cannot change a mutation or its replay signature.
     delete q.ui
     const enrolling=!s&&method==='POST'&&path==='/api/a2a/messages'
     ensure(s||enrolling,'UNAUTHORIZED')
     const b=write?await read(req):{}
     if(enrolling){
       ensure(b.action==='agent/card'&&/^stu_ext_[a-z0-9_]{1,24}$/.test(b.sender?.owner_id),'UNAUTHORIZED')
       const sid=randomUUID()
       main.run("INSERT INTO sessions(session_id,actor_type,actor_id,namespace,created_at,expires_at) VALUES(?,'simulated_peer',?,?,?,?)",sid,b.sender.owner_id,ns,stamp(Date.now()),stamp(Date.now()+86400000))
       s=main.one('SELECT * FROM sessions WHERE session_id=?',sid)
       res.setHeader('Set-Cookie','tuntun_sid='+sid+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=86400'+(domain?'; Secure':''))
     }
     if(s.actor_type==='simulated_peer'&&!s.sim_owner_id)ensure((!q.namespace||ns===s.namespace)&&['/api/a2a/inbox','/api/a2a/messages','/api/session'].includes(path),'APPROVER_MISMATCH')
     const store=path==='/api/demo/reset'||s.namespace==='demo'?demo:main
     if(s.actor_type==='owner'&&(q.namespace||q.ns))ensure(ns===s.namespace,'UNAUTHORIZED')
     const db=s.actor_type==='owner'?store.as(s.actor_id):store
     const valid=()=>!!main.one('SELECT session_id FROM sessions WHERE session_id=? AND actor_type=? AND actor_id=? AND expires_at>?',s.session_id,s.actor_type,s.actor_id,stamp(Date.now()))
     ensure(valid(),'UNAUTHORIZED')
     if(s.actor_type==='owner')db.sessionValid=valid
     db.touch(s)
     if(method==='POST'&&path==='/api/llm/probe'){
       requireAdmin(s)
       const llm=await adapter.probe(stores)
       ensure(valid(),'UNAUTHORIZED')
       return send(res,200,{ok:true,data:{...llm,llm}})
     }
     if(method==='GET'&&path==='/api/session')return send(res,200,{ok:true,data:{...identity(s,db),...(s.actor_type==='owner'?accountInfo(db,s):{}),snapshot_event_id:db.one('SELECT coalesce(max(event_id),0) n FROM events').n}})
     if(method==='POST'&&['/api/admin/simulate-peer','/api/session/exit-simulate','/api/session/switch-role'].includes(path)){
       if(path==='/api/admin/simulate-peer'){
         requireAdmin(s)
         const p=peer(db,b.owner_id||b.agent_id||'')
         ensure(p.is_virtual&&p.owner_id!==ME&&!p.agent_id.startsWith('tt_ext_'),'APPROVER_MISMATCH')
         main.run("UPDATE sessions SET actor_type='simulated_peer',actor_id=?,sim_owner_id=? WHERE session_id=?",p.owner_id,p.owner_id,s.session_id)
       }else if(path==='/api/session/exit-simulate'){
         ensure(s.actor_type==='simulated_peer','APPROVER_MISMATCH')
         main.run("UPDATE sessions SET actor_type='admin',actor_id='admin',sim_owner_id=NULL WHERE session_id=?",s.session_id)
       }else ensure((b.actor_type||b.role)===s.actor_type,'APPROVER_MISMATCH')
       return send(res,200,{ok:true,data:identity(main.one('SELECT * FROM sessions WHERE session_id=?',s.session_id),db)})
     }
     if(path==='/api/events'&&!write){
       const body=stream(db,s,req,res,q,valid)
       if(body)send(res,200,body)
       return
     }
     if(write){
       const {timestamp,client_timestamp,...params}=b
       const key=path==='/api/chat'&&method==='POST'&&hash([s.session_id,s.namespace,s.actor_type,s.actor_id,params,q])
       const existing=key&&pendingChats.get(key)
       let result
       if(existing){
         result=await existing
         ensure(valid(),'APPROVER_MISMATCH')
         result={...result,replay:true}
       }else{
         const pending=mutate(db,s,path,method,b,q,adapter,valid)
         if(key)pendingChats.set(key,pending)
         try{result=await pending}finally{if(key)pendingChats.delete(key)}
       }
       if(result.replay)res.setHeader('X-Idempotent-Replay','1')
       return send(res,result.status,result.body)
     }
     if(path==='/api/auth/tokens')db.tx(()=>expire(db))
     send(res,200,{ok:true,data:route(db,s,path,method,b,q,adapter)})
   }catch(err){
     if(err instanceof SyntaxError||err instanceof URIError||err.code==='ERR_INVALID_URL'||err.code==='ERR_INVALID_ARG_TYPE')err=new Fault('INVALID_PARAMS')
     if(err instanceof Fault){const f=failure(err);return send(res,f.status,f.body)}
     console.error('服务内部异常',err.name,err.stack?.split('\n')[1]?.replace(/.*\//,'').slice(0,80))
     if(!res.headersSent)send(res,500,{ok:false,error:{code:'INTERNAL_ERROR',message:'操作未完成，请核对当前记录'}})
     else res.end()
   }
 })
 try{await new Promise((ok,fail)=>{server.once('error',fail);server.listen(port,host,ok)})}catch(e){stores.forEach(d=>d.close());throw e}
 if(!adapter.disabled)void adapter.probe(stores).catch(()=>console.error('模型预热状态未能广播'))
 const keepAlive=env.TUNTUN_VIRTUAL_KEEPALIVE==='1'||(features.a2a&&!testHooks&&env.TUNTUN_VIRTUAL_KEEPALIVE!=='0')
 const stopAdvisers=startAdvisers(stores,adapter,{keepAlive})
 const timer=setInterval(()=>{for(const db of stores)try{
   for(const [key,{until,owner}] of db.presence)if(until<=Date.now()){
     db.presence.delete(key)
     if(!db.online(owner))db.emit('system.resync',{},{resource:'peers'},'broadcast')
   }
   tick(db)
 }catch{console.error('状态扫描失败，已回滚')}},1000)
 if(!silent){
   for(const [label,path] of [['手机用户端','app'],['管理后台','admin'],['演示助手','demo']])console.log(label+' http://127.0.0.1:'+port+'/'+path)
   console.log(host==='127.0.0.1'?'当前仅监听本机。同网演示可显式设置 HOST 为本机局域网 IP。':'同网入口 http://'+host+':'+port+'/app')
 }
 let closed=false
 return {async close(){
   if(closed)return
   closed=true;clearInterval(timer);adapter.stop.abort()
   // Close long-lived streams immediately, even if an adviser is still unwinding.
   const drained=new Promise(done=>{server.close(done);server.closeAllConnections()})
   await Promise.all([drained,stopAdvisers()])
   stores.forEach(d=>d.close())
 }}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
 const app=await start()
 for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close())
}
