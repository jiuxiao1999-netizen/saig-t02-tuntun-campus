// No network or real service. Execute both shell scripts against a disposable
// installation with a non-secret sentinel in place of the configuration file.
import {execFileSync} from 'node:child_process'
import {mkdtempSync,writeFileSync,readFileSync,mkdirSync,cpSync} from 'node:fs'
import assert from 'node:assert/strict'
import {join} from 'node:path'
const dir=mkdtempSync('/tmp/tt8-deploy-'),local=dir+'/source',remote=dir+'/server',bin=dir+'/bin'
const write=(path,body)=>writeFileSync(path,body,{mode:0o700})
const read=path=>readFileSync(path,'utf8')
const sentinel='config-fixture'
try{
 for(const path of [local,remote,bin,local+'/deploy',local+'/docs',local+'/scripts',local+'/backend/data',remote+'/data'])mkdirSync(path,{recursive:true})
 for(const name of ['push-to-tencent.sh','install-on-server.sh']){
   const script=read('deploy/'+name).replaceAll('/opt/tuntun-campus',remote).replaceAll('/etc/systemd/system/tuntun-campus.service',remote+'/unit')
    .replaceAll('.env',sentinel).replace('$(uname -s) == Linux && $EUID == 0','1 == 1')
   write(local+'/deploy/'+name,script)
 }
 for(const file of ['frontend','backend/core','backend/db','backend/server.js','backend/routes.js','package.json']){
   cpSync(file,join(local,file),{recursive:true})
   cpSync(file,join(remote,file),{recursive:true})
 }
 write(local+'/'+sentinel+'.example','sample')
 write(local+'/'+sentinel,'never upload')
 write(local+'/backend/data/local.db','never upload')
 write(remote+'/'+sentinel,'untouched')
 write(remote+'/data/keep.db','existing data')
 write(remote+'/unit','same')
 write(remote+'/frontend/app/chat.js','older')
 write(remote+'/backend/core/chat.js','older')
 write(bin+'/ssh','#!/bin/bash\nexec /bin/bash -c "$'+'{!#}"\n')
 write(bin+'/sudo','#!/bin/bash\nexec "$@"\n')
 write(bin+'/systemctl','#!/bin/bash\necho "$*" >> "$HOME/operations"\n')
 write(bin+'/curl','#!/bin/bash\necho \'{"status":"ok","llm_status":"warming"}\'\n')
 const run=()=>{
   const started=Date.now()
   const result=execFileSync('/bin/bash',['deploy/push-to-tencent.sh','tester@203.0.113.8'],{
     cwd:local,env:{HOME:dir,PATH:bin+':/usr/bin:/bin:/sbin:/usr/sbin',TMPDIR:dir},encoding:'utf8',timeout:10000})
   assert.doesNotMatch(result,/API Key|首次部署/)
   assert.equal(read(remote+'/'+sentinel),'untouched')
   assert.equal(read(remote+'/data/keep.db'),'existing data')
   const files=execFileSync('tar',['-tzf',dir+'/.cache/tuntun-campus/upload.tar.gz'],{encoding:'utf8'}).trim().split('\n').sort()
   console.log('模拟热更',Date.now()-started,'ms',files)
   return files
 }
 assert.deepEqual(run(),['backend/core/chat.js','deploy/install-on-server.sh','frontend/app/chat.js'])
 for(const p of ['frontend/app/chat.js','backend/core/chat.js'])assert.equal(read(remote+'/'+p),read(local+'/'+p))
 assert.deepEqual(run(),['deploy/install-on-server.sh'])
 assert.equal(read(dir+'/operations'),'restart tuntun-campus\nis-active --quiet tuntun-campus\n'.repeat(2))
 const wave9=['backend/core/auth_accounts.js','backend/core/rooms.js','backend/db/schema.sql','backend/routes.js','frontend/app/account.js','frontend/app/style.css']
 for(const name of wave9)write(remote+'/'+name,'old fixture')
 assert.deepEqual(run(),[...wave9,'deploy/install-on-server.sh'].sort())
 for(const name of wave9)assert.equal(read(remote+'/'+name),read(local+'/'+name))
 console.log('PASS 未触碰持久数据，只传变化文件，重跑不重新配置')
}finally{execFileSync('/usr/bin/trash',[dir])}
