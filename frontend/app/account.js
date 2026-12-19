import * as api from '/shared/api.js'
import {btn,e,hero,img,input,opt,areaPicker} from '/shared/ui.js'

const samples={chengyao:'我的账号',judge1:'评委1号',judge2:'评委2号',judge3:'评委3号'}
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('tuntun-'+api.namespace):null
if(channel)channel.onmessage=()=>location.reload()
export const accountBar=user=>`<div class="between account-line"><div><b>${e(user.nickname)}</b><small>@${e(user.username)}</small></div>${btn('logout','切换账号 / 退出登录','link')}</div>`
export async function logout(){
 await api.post('/api/account/logout')
 channel?.postMessage('changed')
 location.reload()
}
export async function passport(screen){
 const info=await api.get('/api/account/me')
 const url=new URL(location.href),auto=url.searchParams.get('autologin')
 if(auto){url.searchParams.delete('autologin');history.replaceState(null,'',url)}
 if(info.authenticated)return info
 screen.className='passport'
 return new Promise(resolve=>{
   let register=false
   const draw=()=>{
     screen.innerHTML=`<div class="pass-inner">
       <div class="pass-brand">${img(hero)}<small>TUNTUN　/　校园互助</small>
       <h1>豚豚校园通行证</h1></div>
       <form class="glass stack" autocomplete="off">
         <p>虚拟校园互助通行证 · 请使用虚拟昵称与演示密码，勿填写手机号/真实姓名/学号</p>
         ${input('username','账号或虚拟昵称','','placeholder="输入虚拟昵称" maxlength="20" required autocomplete="off" autocapitalize="none"')}
         ${input('password','演示密码','','type="password" placeholder="至少 6 位，勿使用真实密码" required minlength="6" maxlength="128" autocomplete="off"')}
         ${register?`<div class="pair"><label>豚豚性格<select name="personality">${opt({warm:'暖心陪伴型',efficient:'干练高效型',lively:'元气活泼型'},'warm')}</select></label>${areaPicker('二食堂')}</div>
           <small>初始 500.00 虚拟积分，默认开启顺路接单</small>`:''}
         <p role="alert" hidden></p>
         <button class="primary">${register?'注册并进入校园':'登录'}</button>
         <button type="button" class="link" id="switch">${register?'已有账号，返回登录':'注册新豚豚'}</button>
       </form>
       ${register?'':`<div class="fast"><h2>快捷体验号</h2><div>${Object.entries(samples).map(([id,name])=>`<button data-sample="${id}">${name}</button>`).join('')}</div><p>体验号多人共用，独立体验请注册新豚豚</p></div>`}
     </div>`
     const form=screen.querySelector('form')
     screen.querySelector('#switch').onclick=()=>{register=!register;draw()}
     for(const b of screen.querySelectorAll('[data-sample]'))b.onclick=()=>{
       form.elements.username.value=b.dataset.sample
       form.elements.password.value='123456'
       form.requestSubmit()
     }
     form.onsubmit=async ev=>{
       ev.preventDefault();ev.stopPropagation()
       if(screen.hasAttribute('aria-busy'))return
       screen.setAttribute('aria-busy','true')
       try{
         const data=Object.fromEntries(new FormData(form))
         const profile=register?await api.post('/api/account/register',data):await api.post('/api/account/login',data)
         channel?.postMessage('changed')
         form.reset()
         resolve(profile)
       }catch(err){
         const alert=form.querySelector('[role=alert]')
         alert.textContent=err.message;alert.hidden=false
       }finally{screen.removeAttribute('aria-busy')}
     }
   }
   draw()
   if(Object.hasOwn(samples,auto))screen.querySelector('[data-sample="'+auto+'"]').click()
 })
}
