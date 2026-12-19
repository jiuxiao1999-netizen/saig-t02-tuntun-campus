import {createHash, randomUUID} from 'node:crypto'
export const ME='stu_me', TT='tt_me', json=JSON.stringify, uid=prefix=>prefix+'-'+randomUUID()
export const stamp=ms=>new Date(ms+28800000).toISOString().replace('Z','+08:00')
export const hhmm=m=>[Math.floor(m/60)%24,m%60].map(x=>String(x).padStart(2,'0')).join(':')
export const minute=s=>typeof s==='string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? +s.slice(0,2)*60 + +s.slice(3) : -1
export const integer=(x,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=min&&x<=max
export const object=x=>!!x&&typeof x==='object'&&!Array.isArray(x)
export const str=(x,max=120)=>typeof x==='string'&&!!x.trim()&&x.length<=max
export const hash=x=>createHash('sha256').update(json(x,(_,v)=>object(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v)).digest('hex')
const errors={
 FORBIDDEN:[403,'仅本人或管理员可查信用明细'],
 INVALID_PARAMS:[400,'请检查提交的参数'],NOT_FOUND:[404,'没有找到记录'],ORIGIN_NOT_ALLOWED:[403,'请求来源未获允许'],
 ADMIN_CANNOT_AUTHORIZE_OWNER_ACTION:[403,'仅主人可以决定'],APPROVER_MISMATCH:[403,'当前身份无权执行此操作'],
 DUPLICATE_REQUEST_CONFLICT:[409,'请求编号已用于其他操作'],INVALID_STATE_TRANSITION:[409,'当前状态不允许此操作'],
 ORDER_ALREADY_MATCHED:[409,'已有同学接单'],TASK_VERSION_STALE:[409,'条件已更新，请刷新后确认'],
 TIMEOUT_REFUNDED:[409,'已超时退回'],OVER_LIMIT:[409,'超过积分上限，账目未变动'],INSUFFICIENT_POINTS:[409,'可用积分不足'],
 OWNER_APPROVAL_REQUIRED:[409,'需要主人明确确认'],APPROVAL_STALE:[409,'此授权已失效，请重新确认'],
 PEER_BLOCKED:[403,'无法联系该同学'],PRIVACY_FIELD_BLOCKED:[422,'含有受保护的内容，已拦截'],RATE_LIMITED:[429,'联系过于频繁，请稍后再试'],
 RULE_DECLINED:[409,'不符合接单条件'],UNAUTHORIZED:[401,'请先从相应入口建立会话']
}
export class Fault extends Error{
 constructor(code,detail){const [status,message]=errors[code];super(message);Object.assign(this,{status,code,detail})}
}
export function ensure(condition,code='INVALID_PARAMS',detail){if(!condition)throw new Fault(code,detail)}
export function found(value){ensure(value,'NOT_FOUND');return value}
export function state(value){ensure(value,'INVALID_STATE_TRANSITION')}
export const task=(db,id)=>found(db.one('SELECT * FROM tasks WHERE task_id=?',id))
export const order=(db,id)=>found(db.one('SELECT * FROM orders WHERE order_id=?',id))
export const waiting=o=>['FROZEN','NEGOTIATING'].includes(o.status)&&!o.helper_id
export const labels={FROZEN:'已冻结',NEGOTIATING:'协商中',ACCEPTED:'已接单',MEETUP_CONFIRMED:'已约好交接',IN_DELIVERY:'配送中',DELIVERED:'已送达',RELEASED:'确认放款',DISPUTED:'争议锁定',TIMEOUT_REFUNDED:'超时退回',CANCELLED_REFUNDED:'取消退回',ARBITRATED_REFUND:'仲裁全退',ARBITRATED_RELEASE:'仲裁全放',ARBITRATED_SPLIT:'仲裁拆分'}
export function version(t,o,b){
 ensure((b.task_version==null||t.task_version===b.task_version)&&(!o||(b.order_version??b.version??o.version)===o.version),'TASK_VERSION_STALE')
}
export const defaults={single_cents:5000,daily_cents:15000,timeout_minutes:15}
export const limits=db=>db.get('limits',defaults)

export const points=c=>Number.isSafeInteger(c)?c/100:null
export const cents=p=>typeof p==='number'&&Number.isFinite(p)?Math.round(p*100):null
