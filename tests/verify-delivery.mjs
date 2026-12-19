import assert from 'node:assert/strict'
import {existsSync,readFileSync,readdirSync,statSync} from 'node:fs'
import {join,dirname,extname} from 'node:path'

const required={
 11:'A2A_PROTOCOL_AND_EXTERNAL_DEMO.md external-agent-roundtrip.mjs a2a-message.schema.json three-plus-external-trace.json dual-end.json rehearsal-timings.json',
 12:'PRIVACY_15_CUSTOM_TESTS.md PRIVACY_15_CUSTOM_TESTS.json',
 13:'STATE_TRANSITION_DIAGRAM.svg STATE_TRANSITION_DIAGRAM.png RECONCILIATION_AND_LIMIT_EVIDENCE.md RECONCILIATION_AND_LIMIT_EVIDENCE.json',
 14:'CREDIT_RULES_ONE_PAGE.md SAIG_14_信用规则说明一页.pdf CREDIT_RECALC_AND_ANTIFARMING.json',
 15:'MATCHING_10_BLIND_TRIALS.md MATCHING_10_BLIND_TRIALS.json',
 16:'DIARY_1_SUCCESS.md DIARY_2_COUNTER_REJECTED.md DIARY_3_TIMEOUT_REFUND.md DIARY_VS_EVENTS_DIFF.json ORIGINAL_ARTWORK_SOURCE_NOTE.md share-card-1.png share-card-2.png share-card-3.png'
}
const totals={orders:0,rubric:0,pdfs:0,screenshots:0,share:0,diagrams:0,text:0,json:0,links:0}
const get=f=>readFileSync(f,'utf8')
const ok=f=>assert.ok(existsSync(f)&&statSync(f).isFile()&&statSync(f).size>0,f)
const issues=[]
for(const [no,files] of Object.entries(required)){
 const dir='deliverables/order-'+no+'/'
 for(const f of ['DELIVER_README.md','DEMO_STOPWATCH.md','EVIDENCE_MAP.md','REDLINE_CHECK.md','screenshots/CAPTIONS.md','logs/timing-1.json','logs/timing-2.json','ONE_PAGE_GUIDE.md','DEMO_SCRIPT_5MIN.md','RUBRIC_CHECKLIST.md','SAIG_'+no+'_一页交付说明.pdf',...files.split(' ')])ok(dir+f)
 const editions={
   11:'protocol/PROTOCOL_A2A.md protocol/a2a-message.schema.json protocol/external-tuntun.mjs protocol/sample-messages.jsonl logs/11-e2e.json logs/11-external.txt',
   12:'PROBES_15.md logs/12-probes.json logs/12-canary-export.txt logs/12-auth-lifecycle.json logs/12-safety.json',
   13:'STATE_GRAPH.svg STATE_GRAPH.png LIMITS_TEST.md logs/13-four-outcomes.json logs/13-reconcile.json',
   14:'RECALC_SAMPLE.md FRAUD_CASES.md logs/14-seed-240.json logs/14-recalc.json logs/14-fraud.json logs/14-review-once.txt',
   15:'BLIND_TEST_10.md FAILED_SAMPLES_RISK.md SCORING_FORMULA.md logs/15-blind.json logs/15-rule-change.txt logs/15-rounds-cap.txt',
   16:'PERSONA_TURNS.md ART_SOURCE.md logs/16-persona-turns.json logs/16-poster-redact.txt'
 }
 for(const f of editions[no].split(' '))ok(dir+f)
 const sameBytes=(a,b)=>assert.ok(readFileSync(dir+a).equals(readFileSync(dir+b)),a+' != '+b)
 sameBytes('ONE_PAGE_GUIDE.pdf','SAIG_'+no+'_一页交付说明.pdf')
 if(no==='14')sameBytes('CREDIT_RULES_ONE_PAGE.pdf','SAIG_14_信用规则说明一页.pdf')
 if(no==='13')for(const ext of ['png','svg'])sameBytes('STATE_GRAPH.'+ext,'STATE_TRANSITION_DIAGRAM.'+ext)
 if(no==='16')for(const [k,kind] of ['success_food','renegotiated_found','timeout_refunded'].entries()){
   for(const f of ['compare.md','diary.md'])ok(dir+'DIARIES/'+kind+'/'+f)
   sameBytes('DIARIES/'+kind+'/share-image.png','share-card-'+(k+1)+'.png')
 }
 const runs=[1,2].map(k=>JSON.parse(get(dir+'logs/timing-'+k+'.json')))
 assert.ok(runs[0].started_utc<runs[1].started_utc&&runs.every(r=>r.elapsed_ms>0&&r.elapsed_ms<300000))
 const guide=get(dir+'ONE_PAGE_GUIDE.md')
 assert.ok(guide.includes('127.0.0.1:8745/demo?order='+no)&&guide.includes('PORT=8745 node backend/server.js'))
 const rows=get(dir+'RUBRIC_CHECKLIST.md').split('\n').filter(l=>l.startsWith('| '+no+'.'))
 assert.equal(rows.length,no==='11'?5:4)
 assert.equal(rows.reduce((a,l)=>a+Number(l.split('|')[3]),0),100)
 totals.rubric+=rows.length
 const timeline=[...get(dir+'DEMO_SCRIPT_5MIN.md').matchAll(/^\| (\d\d:\d\d)–(\d\d:\d\d) \|/gm)]
 let last='00:00'
 for(const [,begin,end] of timeline){
   assert.equal(last,begin)
   assert.ok(end>begin && +end.slice(3)<60)
   last=end
 }
 assert.equal(last,'05:00')
 const pictures=readdirSync(dir+'screenshots').filter(s=>s.endsWith('.png')).sort()
 assert.ok(pictures.length>=5)
 pictures.forEach((f,i)=>assert.ok(f.startsWith(String(i+1).padStart(2,'0')+'-')))
 for(const name of readdirSync(dir).filter(f=>f.endsWith('.pdf'))){
   const raw=readFileSync(dir+name,'latin1')
   assert.equal((raw.match(/\/Type\s*\/Page\b/g)||[]).length,1,name)
   const media=raw.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)/)
   assert.ok(media&&Math.abs(media[1]-595.28)<2&&Math.abs(media[2]-841.89)<2,name)
   assert.ok(!raw.includes('/'+'Users/'),name)
   assert.ok(/\/FontFile[23]?\b/.test(raw),'embedded fonts '+name)
   if(name.startsWith('SAIG_'))totals.pdfs++
 }
 for(const f of readdirSync(dir,{recursive:true}).filter(s=>s.endsWith('.png'))){
   const data=readFileSync(dir+f)
   assert.equal(data.subarray(0,8).toString('hex'),'89504e470d0a1a0a',f)
   assert.equal(data.subarray(-8,-4).toString(),'IEND',f)
   const w=data.readUInt32BE(16),h=data.readUInt32BE(20)
   if(f.startsWith('screenshots/')){
     assert.ok(w>=780&&h>=900,f)
     totals.screenshots++
   }else if(f.startsWith('share-')){
     assert.ok(w>=1080&&h>=1060,f)
     totals.share++
   }else if(f==='STATE_TRANSITION_DIAGRAM.png'){
     assert.ok(w>=1072&&h>=690,f)
     totals.diagrams++
   }
 }
 console.log('PASS #'+no,rows.length,'项 100 分',pictures.length,'张截图 300 秒')
 totals.orders++
}
assert.equal(totals.pdfs,7)
assert.equal(totals.rubric,25)
assert.equal(totals.share,3)
assert.equal(totals.diagrams,1)

// Only report categories and names. Never copy matching content into logs.
const patterns=[
 ['personal-path',new RegExp('/'+'Users/|%2[fF]Users%2[fF]','i')],
 ['key-shape',/-----BEGIN [\w ]*PRIVATE KEY-----|(?:\bsk-|\bgh[pousr]_|\bgithub_pat_|\bAIza|\bxox[baprs]-)[\w-]{18,}|\bAKIA[A-Z0-9]{16}\b/],
 ['credential',/(?:api[_-]?key|password|client[_-]?secret|access[_-]?token|refresh[_-]?token)["']?\s*[:=]\s*["'][A-Za-z0-9+/_=.-]{12,}["']|Bearer\s+[\w.-]{16,}/i],
 ['session-value',/\b(?:tuntun_sid|tt_(?:owner|peer|admin)_(?:main|demo))=[\da-f-]{30,}/i],
 ['cdn',/(?:^|[\s"('=])(?:https?:)?\/\/(?:cdn[.\w-]*|unpkg\.com|fonts\.googleapis\.com|fonts\.gstatic\.com|esm\.sh|[\w.-]+\.cloudfront\.net)\//im]
]
const local=new Set(['localhost','127.0.0.1','tuntun.orca.localhost','tuntun.local','www.w3.org','json-schema.org','outside.invalid'])
function scan(dir){
 for(const entry of readdirSync(dir,{withFileTypes:true})){
   const f=join(dir,entry.name)
   if(entry.isSymbolicLink()||/^(?:\.env.*|\.git|\.ssh|\.aws|\.gnupg|private-vault|auth|04-student-ledger|network\.json|gui\.json|credentials.*|secrets?.*|.*\.(?:pem|key))$/i.test(entry.name))continue
   if(entry.isDirectory()){scan(f);continue}
   if(!entry.isFile()||/\.(?:png|pdf|db(?:-\w+)?|sqlite\w*|mov|mp4|DS_Store)$/i.test(f))continue
   const s=get(f)
   totals.text++
   for(const [label,re] of patterns)if(re.test(s))issues.push([f,label])
   for(const [,host] of s.matchAll(/https?:\/\/([\w.-]+)/g))if(!local.has(host))issues.push([f,'unexpected host'])
   if(extname(f)==='.jsonl')for(const row of s.trim().split('\n'))JSON.parse(row)
   if(extname(f)==='.json'){
     totals.json++
     JSON.parse(s,(k,v)=>{
       if(/^(?:session_id|api_key|access_token|auth_ref|cookie|secret|password|refresh_token)$/i.test(k)&&typeof v==='string'&&v.length>10)issues.push([f,'credential field'])
       return v
     })
   }
   if(extname(f)==='.md'&&(f.startsWith('deliverables/')||f==='README.md')){
     for(const [,link] of s.matchAll(/\]\(([^)\n]+)\)/g)){
       if(!/^https?:|^#/.test(link))ok(join(dirname(f),decodeURIComponent(link.split('#')[0])))
       totals.links++
     }
   }
 }
}
scan('.')
console.log(totals)
assert.deepEqual(issues,[])
console.log('PASS 路径 / 常见凭据与会话值 / 外部 CDN 规则 0 命中')
