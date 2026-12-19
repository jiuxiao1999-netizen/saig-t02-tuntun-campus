import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const root=dirname(dirname(fileURLToPath(import.meta.url)))
const read=file=>readFileSync(join(root,file),'utf8')
const contract=read('../docs/ARCHITECTURE_CONTRACT.md').split('### F.1')[0].split('## F. REST')[1]
const routes=[]
for(const [,methods,path] of contract.matchAll(/`((?:GET|POST|PATCH|PUT|DELETE)(?:\/[A-Z]+)*) (\/api\/[\w/:-]+)/g)){
  for(const method of methods.split('/'))routes.push({method,path})
}
const pause=routes.find(r=>r.path.endsWith('/pause'))
if(contract.includes('`resume`'))routes.push({method:pause.method,path:pause.path.replace('pause','resume')})
assert(routes.length>50,'契约路由表解析失败')
const syntax=[],used=new Set(),assets=new Set()
const files=readdirSync(root,{recursive:true}).filter(f=>/\.(?:html|js|mjs|css|json|svg)$/.test(f))
for(const file of files){
  const src=read(file)
  if(/\.m?js$/.test(file)){
    execFileSync(process.execPath,['--check',join(root,file)])
    syntax.push(file)
  }
  // XML namespace identifiers describe the SVG format. They never load a resource.
  const body=src.replace(/xmlns(?::xlink)?="http:\/\/www\.w3\.org\/(?:2000\/svg|1999\/xlink)"/g,'')
  assert(!/https?:\/\//i.test(body),file+' 含外链')
  assert(!/(?:src=|href=|url\(|@import\s+)["']?\/\//i.test(body),file+' 含协议相对链接')
  assert(!body.includes('/'+'Users'+'/'),file+' 含本机绝对路径')
  for(const [,asset] of src.matchAll(/(?:\/assets\/|["']|url\()([\w-]+\.svg)\b/g))assets.add(asset)
  for(const [,attr] of src.matchAll(/(?:src|href)="(\/(?:app|admin|demo|shared|assets)\/[\w.-]+)"/g)){
    assert(existsSync(join(root,attr)),file+' 静态文件不存在 '+attr)
  }
  if(!file.endsWith('.js'))continue
  for(const m of src.matchAll(/(?:\b(get|post|put|patch|remove|url)\(\s*)(['"`])(\/api\/.*?)\2/g)){
    const method=({remove:'DELETE',url:'GET'})[m[1]]||m[1].toUpperCase()
    const path=m[3].replace(/\$\{[^}]+\}/g,':id')
    const ok=routes.find(r=>r.method===method && new RegExp('^'+r.path.replace(/:\w+/g,'[^/]+')+'$').test(path))
    assert(ok,file+' 未匹配契约 '+method+' '+path)
    used.add(method+' '+ok.path)
  }
  const unknown=src.replace(/\b(?:get|post|put|patch|remove|url)\(\s*['"`]\/api\//g,'')
  assert(!unknown.includes('/api/'),file+' 存在未核验接口')
  if(file.startsWith('app/'))assert(!/\/api\/(?:admin|demo)\//.test(src),'手机端出现管理接口')
}
for(const asset of assets)assert(existsSync(join(root,'assets',asset)),'缺少 '+asset)
assert(used.size>45 && assets.size>=20)
console.log('PASS',JSON.stringify({files:files.length,syntax,external:0,localPaths:0,assets:assets.size,apiMethods:used.size,unknownRoutes:0}))
