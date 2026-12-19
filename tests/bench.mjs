import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdirSync,mkdtempSync,writeFileSync} from 'node:fs'
import {chromium,webkit} from '../../order-26-event-planner/node_modules/playwright-core/index.mjs'
import {start} from '../backend/server.js'

export const base='http://127.0.0.1:8746'
export const capture=process.argv.includes('--capture')
export function file(n,name){return 'deliverables/order-'+n+'/'+name}
export function write(n,name,data){
 if(capture)writeFileSync(file(n,name),typeof data==='string'?data:JSON.stringify(data,null,2)+'\n')
}
export const button=(p,a,v)=>p.locator('[data-do="'+a+'"]'+(v===undefined?'':'[data-value="'+v+'"]')).first()
export const click=(p,a,v)=>button(p,a,v).click()
export const nav=(p,v)=>click(p,'nav',v)
export const form=(p,f)=>p.locator('[data-form="'+f+'"] button:not([type=button])').first().click()
export const see=(p,s)=>p.getByText(s,{exact:false}).filter({visible:true}).first().waitFor()
export const close=p=>p.locator('dialog[open] header [data-do=close]').click()
export const visible=(p,a,v)=>button(p,a,v).waitFor()
export async function api(p,path,body,status=200,method=body?'POST':'GET'){
 const u=new URL('/api/'+path,base)
 if(p.url().includes('namespace=demo')||p.url().includes('/demo'))u.searchParams.set('namespace','demo')
 else u.searchParams.set('namespace','main')
 const res=await p.request.fetch(u.href,{method,headers:{referer:p.url()},data:body?{request_id:'req-'+crypto.randomUUID(),...body}:undefined})
 const j=await res.json()
 assert.equal(res.status(),status,path+' '+j.error?.code)
 return status===200?j.data:{http:res.status(),code:j.error.code}
}
export async function result(p,path,action){
 const [response]=await Promise.all([p.waitForResponse(r=>r.url().split('?')[0].endsWith(path)&&r.request().method()!=='GET'),action()])
 const j=await response.json()
 assert.ok(j.ok,path+' '+j.error?.code)
 return j.data
}
export async function chat(p,msg){
 await p.locator('#draft').fill(msg)
 const d=await result(p,'/chat',()=>p.locator('#send').click())
 await p.locator('#composer[aria-busy]').waitFor({state:'detached'})
 return d
}
export async function shot(p,n,name){
 if(capture)await p.locator('#toast').waitFor({state:'hidden'})
 await p.evaluate(async()=>{await document.fonts.ready;await Promise.all(Array.from(document.images,i=>i.decode()))})
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'page overflow '+name)
 if(capture)await p.screenshot({path:file(n,'screenshots/'+name+'.png'),animations:'disabled'})
}
export async function bench(work,env={DEMO_FALLBACK:'1'},{testOwner=true,video,apple=false}={}){
 const dir=mkdtempSync('tests/run-'), errors=[], pages=[],steps=[]
 if(capture)for(let n=11;n<=16;n++)for(const sub of ['screenshots','logs'])mkdirSync(file(n,sub),{recursive:true})
 const boot=()=>start({testOwner,port:8746,dir,env,silent:true})
 let server=await boot()
 const restart=async disconnected=>{
   await server.close()
   await disconnected()
   server=await boot()
 }
 let browser,expectedLimit
 try {
  browser=apple?await webkit.launch():await chromium.launch({channel:'chrome',headless:true})
  console.log(apple?'WebKit':'Chrome',browser.version())
  const page=async(path,small=false,shared)=>{
   const context=shared||await browser.newContext({recordVideo:video?{dir:video,size:small?{width:390,height:844}:{width:1440,height:900}}:undefined,viewport:small?{width:390,height:844}:{width:1440,height:900},deviceScaleFactor:small?2:1.5,isMobile:small,hasTouch:small,locale:'zh-CN'})
   const p=await context.newPage()
   pages.push(p)
   p.setDefaultTimeout(5200)
   p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
   p.on('response',async r=>{
     if(r.status()>=400){
       const path=new URL(r.url()).pathname
       const code=(await r.json().catch(()=>null))?.error?.code
       if(r.status()===409&&code==='OVER_LIMIT'&&path.endsWith('/submit')&&r.request().postDataJSON().confirmed&&p===expectedLimit){expectedLimit=null;return}
       console.error('UI',r.status(),path,code)
       errors.push([r.status(),path,code])
     }
   })
   await p.goto(base+path)
   return p
  }
  const pass=label=>{console.log('PASS',steps.push(label),label)}
  await work({page,pass,browser,steps,restart,dir,expectLimit:p=>{expectedLimit=p}})
  assert.ok(!expectedLimit)
  assert.deepEqual(errors,[])
  pass('0 pageerror / 0 unexpected HTTP 4xx or 5xx')
  console.log('通过',steps.length,'组')
 }catch(err){
  for(const p of pages.filter(p=>!p.isClosed()))console.log(new URL(p.url()).pathname,(await p.locator('body').innerText({timeout:1000}).catch(()=>'' )).slice(-210))
  throw err
 }finally{
   if(video&&browser)await Promise.all(browser.contexts().map(c=>c.close()))
   await browser?.close()
   await server.close()
   execFileSync('/usr/bin/trash',[dir])
 }
}
