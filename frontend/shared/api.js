export const surface = location.pathname.split('/')[1]
const queryParams = new URLSearchParams(location.search)
export const namespace = surface === 'demo' || (queryParams.get('namespace')??queryParams.get('ns')) === 'demo' ? 'demo' : 'main'
export const uuid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')
const errors = {
  ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION:'这一步需要主人在手机上亲自确认',
  TASK_VERSION_STALE:'条件已变化，请查看最新协商后再决定',
  INVALID_STATE_TRANSITION:'订单状态已变化，请核对最新进度',
  ORDER_ALREADY_MATCHED:'已有同学接下这单', APPROVAL_STALE:'授权已失效，请重新确认',
  INSUFFICIENT_POINTS:'可用积分不足', OVER_LIMIT:'超出积分限额，请调低预算',
  RATE_LIMITED:'发得有点快，稍等再试', PRIVACY_FIELD_BLOCKED:'该隐私字段受到保护'
}
function url(path, query) {
  const ui=surface==='admin'&&new URLSearchParams(location.search).get('panel')==='peer'?'peer':surface
  const q = new URLSearchParams({...query, namespace, ui})
  return path + '?' + q
}
const uncertain = new Map()
async function request(path, method, data, query) {
  const headers = {Accept:'application/json'}
  const config = {method, headers, credentials:'same-origin', cache:'no-store', signal:AbortSignal.timeout(method==='GET'?12000:50000)}
  // A lost response can be retried with the same id. Never replay an action on navigation.
  const sensitive=path.split('/')[2]==='account'
  const signature = sensitive?null:method + path + JSON.stringify(data)
  if(method !== 'GET') {
    const id = uncertain.get(signature) || 'req-' + uuid()
    headers['Content-Type'] = 'application/json'
    headers['Idempotency-Key'] = id
    // The protocol envelope has additionalProperties:false. Use the header alone there.
    config.body = JSON.stringify(data.protocol_version?data:{...data, request_id:id})
    if(!sensitive)uncertain.set(signature,id)
  }
  let response, envelope
  try {
    response = await fetch(url(path,query),config)
    envelope = await response.json()
  } catch {
    throw Object.assign(new Error(method==='GET'?'暂时连不上校园服务，请稍后重试':'还没收到回执，请核对进度后重试'),{network:true})
  }
  uncertain.delete(signature)
  if(!response.ok || envelope.ok===false) {
    const {code,message,detail} = envelope.error || envelope
    throw Object.assign(new Error(detail?.message || message || errors[code] || '操作未完成，请稍后重试'),{code,status:response.status,detail:envelope.error?.detail||envelope.error||{}})
  }
  return envelope.data ?? envelope
}
export const get = (path,query) => request(path,'GET',null,query)
export const post = (path,data={}) => request(path,'POST',data)
export const put = (path,data) => request(path,'PUT',data)
export const patch = (path,data) => request(path,'PATCH',data)
export const remove = (path,data) => request(path,'DELETE',data)
export const id = encodeURIComponent
export const list = (data,...keys) => Array.isArray(data) ? data :
  [...keys,'items','rows'].map(k=>data?.[k]).find(Array.isArray) || []
export const unwrap = (data,key) => data?.[key] || data
export const session = () => get('/api/session')
export const health = () => get('/api/health')
export const orders = async filters => list(await get('/api/orders',filters),'orders')
export async function detail(orderId) {
  const d = await get(`/api/orders/${id(orderId)}`)
  const o={...d,...d.order}
  return {...o.escrow_card,...o.escrow,...o,task_version:o.task_version??o.task?.task_version}
}
export async function negotiation(taskId) {
  const d = await get(`/api/tasks/${id(taskId)}/negotiation`)
  return {activity:d.activity||[],messages:list(d,'messages','a2a_messages','timeline'), branches:list(d,'branches','candidates')}
}
export const progress = taskId => get(`/api/tasks/${id(taskId)}/progress`)
export const accounts = () => get('/api/escrow/accounts')
export const reconcile = () => get('/api/escrow/reconcile')
export const ledger = async order_id => list(await get('/api/escrow/ledger',order_id?{order_id}:{}),'ledger','entries','transactions')
export const creditRules = () => get('/api/credit/rules')

const types = ('task.card.updated task.progress chat.message a2a.message match.round.started match.candidate.updated '+
  'order.created order.updated order.price_quoted order.authorized order.matched order.meetup_confirmed order.delivered '+
  'order.released order.refunded order.disputed order.arbitrated escrow.ledger.posted escrow.reconcile auth.token.issued '+
  'auth.token.revoked auth.token.expired privacy.blocked memory.updated memory.deleted diary.created credit.updated '+
  'fraud.flagged llm.status demo.reset system.resync resync message').split(' ')

// Treat events as invalidations, never as ledger records or private chat text.
export function subscribe(actor, reload, status, needsSnapshot=false) {
  const key = ['tt.events',namespace,surface,actor.actor_type,actor.actor_id].join('.')
  let last = Number(sessionStorage.getItem(key)) || 0
  // A freshly opened page already loaded snapshots after any previous demo reset.
  const initialCursor=Number(actor.snapshot_event_id)||0
  if(last>initialCursor&&actor.snapshot_event_id!=null)last=0
  const versions = new Map(), pending = new Set()
  let stream, poll, timer, retry, reconnect, handshake, stopped=false, busy=false
  let interrupted=needsSnapshot, backoff=250
  const query = () => ({since_event_id:last})
  async function flush() {
    if(stopped || busy || !pending.size) return
    const connection=stream
    const batch = new Set(pending)
    pending.clear()
    busy=true
    try {
      await reload(batch)
      if(!stopped&&stream?.readyState===1)status(true)
    } catch {
      if(stopped)return
      if(connection===stream)status(false)
      clearTimeout(retry)
      retry=setTimeout(()=>schedule('resync'),2000)
    }
    finally { busy=false; if(pending.size) schedule() }
  }
  function schedule(type) {
    if(stopped)return
    if(type) pending.add(type)
    if(!timer) timer=setTimeout(()=>{timer=null;flush()},45)
  }
  function receive(data) {
    if(stopped||data.namespace && data.namespace!==namespace) return
    const n=Number(data.event_id)
    if(data.type==='resync'||data.type==='system.resync') {
      versions.clear()
      last=n||0
      sessionStorage.setItem(key,String(last))
      schedule('resync')
      return
    }
    if(n && n<=last) return
    if(n) {last=n;sessionStorage.setItem(key,String(n))}
    if(data.type==='demo.reset') {
      if(n<=initialCursor)return
      versions.clear()
    }
    for(const k of ['task','order']) {
      const entity = data[k+'_id'], v = Number(data[k+'_version'])
      if(!entity || !v) continue
      if(v < (versions.get(entity)||0)) return
      versions.set(entity,v)
    }
    schedule(data.type || 'resync')
  }
  async function fallback() {
    schedule('resync')
    try {
      const r=await fetch(url('/api/events',query()),{headers:{Accept:'application/json'},signal:AbortSignal.timeout(1800)})
      if(!r.headers.get('content-type')?.includes('json')) return r.body?.cancel()
      const d=await r.json()
      list(d.data??d,'events').forEach(receive)
    } catch { /* Snapshot polling continues independently. */ }
  }
  function disconnected() {
    interrupted=true
    status(false)
    poll ||= setInterval(fallback,2000)
  }
  function connect() {
    if(stopped||stream)return
    if(!window.EventSource)return disconnected()
    clearTimeout(reconnect)
    const source=stream=new EventSource(url('/api/events',query()))
    // Own both CONNECTING and CLOSED retries. A stale socket cannot demote its successor.
    function lost(){
      if(stopped||stream!==source)return
      clearTimeout(handshake)
      source.close()
      stream=null
      disconnected()
      reconnect=setTimeout(connect,backoff)
      backoff=Math.min(1500,backoff*2)
    }
    handshake=setTimeout(lost,3000)
    source.onerror=lost
    source.onopen=()=>{
      if(stopped||stream!==source)return
      clearTimeout(handshake)
      clearInterval(poll);poll=null
      backoff=250
      status(true)
      if(interrupted)schedule('resync')
      interrupted=false
    }
    for(const type of types) source.addEventListener(type,event=>{
      if(stream!==source)return
      try {receive({type,...JSON.parse(event.data)})} catch {schedule('resync')}
    })
  }
  const focus=()=>{if(!document.hidden){connect();schedule('resync')}}
  document.addEventListener('visibilitychange',focus)
  window.addEventListener('online',focus)
  connect()
  return ()=>{
    stopped=true
    stream?.close()
    clearInterval(poll)
    for(const id of [timer,retry,reconnect,handshake])clearTimeout(id)
    document.removeEventListener('visibilitychange',focus)
    window.removeEventListener('online',focus)
  }
}
