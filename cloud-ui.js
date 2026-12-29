import {config,emulated} from './cloud-config.js'
import {LiveTrip} from './live-trip.js'
import {encode} from './planner.js'
import {saveVersion,tripInfo,tripLabel} from './trip-files.js'
import {esc,icon} from './ui.js'
import {readRoute} from './merge.js'

const labels={synced:'已同步',saving:'同步中',offline:'離線',conflict:'有衝突',retry:'待重試',incoming:'有更新',delayed:'連線延遲'}
const hints={
  synced:'已同步到你的帳號，其他裝置登入後可接著編輯。',
  saving:'正在儲存，不必重複按儲存。',
  offline:'目前離線，連線恢復後會自動送出修改。',
  conflict:'兩人改到相同設定，請選擇要保留的版本。',
  retry:'暫時無法同步，網站會自動重試。',
  delayed:'即時連線中斷，會定期檢查旅伴的修改。可先下載備份。',
  incoming:'旅伴有新修改，關閉目前的編輯視窗後會合併。'
}
const enabledKey='taiwan-loop.cloud.1'
const invitation=()=>/^#join=([A-Za-z0-9]{20})\.([0-9a-f]{48})$/.exec(location.hash)
const linkFor=(id,code)=>location.origin+location.pathname+'#join='+id+'.'+code
const secondary=(name,label)=>`<button type="button" class="team-secondary" data-team="${name}">${label}</button>`
const primary=(name,label)=>`<button type="button" class="primary wide-action" data-team="${name}">${label}</button>`
const back=secondary('home','回同步設定')
const offlineDemo=emulated?'<p class="demo-tip">本機測試環境 · 僅用 @example.com 信箱，測試碼 123456。不會對外寄信。</p>':''
const subtitle=(t)=>`<div class="team-trip"><strong>${esc(tripLabel(t))}</strong><span>${esc(tripInfo(t))}</span></div>`
const errors={
  'permission-denied':'你沒有這份行程的權限，或邀請已失效。請向建立者索取新連結。',
  'not-found':'找不到這份雲端行程。',
  'project-changed':'行程已更新。請先查看最新內容，再決定是否刪除。',
  'account-changed':'目前的登入帳號已變更，請重新開啟專案清單。',
  'offline':'目前離線，請在連上網路後再試。',
  'unauthenticated':'登入已過期，請重新驗證信箱。',
  'invalid-input':'請確認行程名稱或暱稱。',
  'invalid-code':'驗證碼不符或已過期，請核對最新一封信或重新寄送。',
  'session-unavailable':'無法保留登入狀態，請允許本站儲存資料後重試。',
  'already-logged-in':'這個瀏覽器已登入，請重新整理後再試。',
  'rate-limit':'操作次數較多，請稍候再試。已寄出的驗證碼仍可使用。',
  'paused':'雲端專案暫停中，請先下載備份，待網站管理者恢復服務。',
  'route-invalid':'目前版本無法完整開啟此行程，請重新整理或先保留備份。',
  'unavailable':'暫時連不上資料庫，請檢查網路並重試。'
}
const problem=e=>errors[e.code]??'目前無法完成操作，請確認網路連線後重試。'

export function createCloud({current,isShared,popup,modal,notify,apply,restoreLocal,read,write,atLibrary,refreshLibrary,beginPlan,projectName}){
  let api,user,ready,live,busy=false,view='',epoch=0,pin,mail='',pinTimer
  let afterLogin,planning=false
  const get=s=>modal.querySelector(s)
  const enabled=()=>read(enabledKey,false)
  const enabledSet=value=>write(enabledKey,value)
  const isOpen=()=>modal.open&&modal.classList.contains('team-modal')
  const blocked=()=>modal.open&&(!isOpen()||view==='create')
  const isOwner=()=>live&&user?.uid===live.head.owner
  const sameUser=()=>user&&live&&live.uid===user.uid
  function archive(t){
    try{
      saveVersion(localStorage,'合併前備份 · '+tripLabel(t),t)
      return true
    }catch{return false}
  }
  function info(text,bad=false){
    const line=get('#team-message')
    if(!line||!isOpen()){if(text)notify(text);return}
    line.textContent=text
    line.className=bad?'problem':''
  }
  function show(title,screen,content){
    clearTimeout(pinTimer)
    view=screen
    popup(title,`<section id="cloud-panel">${offlineDemo}${content}<p id="team-message" role="status"></p></section>`,'team-modal')
    if(screen==='signin'||screen==='verify')get('input').after(get('#team-message'))
    if(screen==='people')get('[data-team=copy]')?.after(get('#team-message'))
  }
  function publish(){
    const state=live?.state
    const text=live?labels[state]:'雲端共編'
    for(const el of document.querySelectorAll('[data-cloud-label]')){
      el.textContent=state==='synced'?'共編設定':text
      el.closest('button').dataset.state=state||'local'
    }
    const bar=document.getElementById('cloud-bar')
    if(bar){
      bar.hidden=!live
      if(live){
        bar.dataset.state=state
        bar.querySelector('b').textContent=live.head.name
        bar.querySelector('span').textContent=emulated?'模擬 · '+text:text+' · 共編'
      }
    }
    if(isOpen()&&view==='home'&&live){
      const hint=get('#team-hint')
      if(hint)hint.textContent=live.persisted?hints[state]:'瀏覽器無法儲存待同步的修改，請先下載備份。'
      if(get('#team-status'))get('#team-status').textContent=labels[state]+' · 版本 '+live.head.rev
      if(get('[data-team=conflict]'))get('[data-team=conflict]').hidden=!live.conflict
      if(get('[data-team=retry]'))get('[data-team=retry]').hidden=state!=='retry'
    }
  }
  function detach(pause=true){
    epoch++
    planning=false
    live?.stop()
    live=null
    if(pause)enabledSet(false)
    publish()
  }
  function resumeLocal(reason){
    const draft=live?.dirty&&archive(readRoute(live.route))
    detach()
    modal.close()
    restoreLocal()
    notify(reason+(draft?' 已備份待同步的修改。':''))
  }
  function activate(head){
    if(!user)return
    detach(false)
    enabledSet({uid:user.uid,id:head.id})
    modal.close()
    live=new LiveTrip({store:api,uid:user.uid,head,apply,blocked,read,save:write,archive,
      status:publish,fail:e=>resumeLocal(['permission-denied','not-found'].includes(e.code)?
        '這份雲端專案已刪除，或你已不在共編名單內。':problem(e))})
    live.start()
    notify('已開啟「'+head.name+'」')
  }
  async function connect(){
    if(!config)return
    if(!ready)ready=import('./cloud-store.js').then(store=>{
      api=store
      return api.observeUser(account=>{
        const changed=user!==undefined&&user?.uid!==account?.uid
        user=account
        if(live&&!sameUser())resumeLocal('已切回本機行程。')
        if(changed&&atLibrary())refreshLibrary()
        if(!busy&&isOpen()&&view!=='loading')home()
      })
    }).catch(e=>{ready=null;throw e})
    return ready
  }
  async function library(){
    await connect()
    const items=[]
    let partial=false
    if(!user)return {items}
    const uid=user.uid
    const ids=await api.recentlyOpened(uid)
    for(let i=0;i<ids.length&&user?.uid===uid&&atLibrary();i+=4){
      const chunk=await Promise.all(ids.slice(i,i+4).map(async id=>{
        try{
          const head=await api.fetchTrip(id)
          return {id,uid,owner:head.owner===uid,rev:head.rev,name:head.name,
            role:head.owner===uid?'雲端 · 我建立的':'共編 · 我加入的',trip:readRoute(head.route)}
        }catch(e){
          if(!['not-found','permission-denied'].includes(e.code))partial=true
        }
      }))
      items.push(...chunk.filter(Boolean))
    }
    return {items:user?.uid===uid?items:[],partial}
  }
  async function removeProject({id,uid,owner,rev}){
    if(!navigator.onLine)throw {code:'offline'}
    if(!user||user.uid!==uid)throw {code:'account-changed'}
    if(!atLibrary()||busy)throw {code:'retry'}
    busy=true
    try{
      if(owner){
        const result=await api.deleteProject(id,rev)
        if(result.deleted!==id)throw {code:'unavailable'}
      }else await api.leave(id,uid)
      if(enabled()?.uid===uid&&enabled()?.id===id)enabledSet(false)
    }catch(e){
      if(e.code==='unauthenticated'){user=null;ready=null;enabledSet(false)}
      throw e
    }finally{busy=false}
  }
  async function pickProject(id,button){
    if(!user||busy)return
    busy=true
    const uid=user.uid
    try{
      const head=await api.fetchTrip(id)
      if(!button.isConnected||!atLibrary()||modal.open||user?.uid!==uid)return
      await api.remember(uid,id)
      if(button.isConnected&&atLibrary()&&!modal.open&&user?.uid===uid)activate(head)
    }catch(e){
      if(e.code==='unauthenticated'){user=null;ready=null}
      throw e
    }finally{busy=false}
  }
  async function newProject(name,trip,group,form){
    if(!user||busy)throw {code:'unavailable'}
    busy=true
    const uid=user.uid
    try{
      const head=await api.create(uid,name,encode(trip))
      if(!form.isConnected||!modal.open||user?.uid!==uid||!atLibrary())return
      activate(head)
      if(!group){beginPlan();return}
      planning=true
      show('邀請旅伴','issuing','<p role="status">已建立專案，正在產生共編連結…</p>')
      try{
        const details=await api.issue(head.id)
        if(isOpen()&&view==='issuing'&&head.id===live?.id)await manage(details)
      }catch(e){
        if(isOpen()&&view==='issuing')show('專案已建立','issue-error','<p>尚未取得連結。'+esc(problem(e))+'</p>'+secondary('people','重新查看邀請')+primary('plan','先設定日期與路線'))
      }
    }catch(e){
      if(e.code==='unauthenticated'){user=null;ready=null}
      throw e
    }finally{busy=false}
  }
  async function init(){
    const token=++epoch
    if(location.hash.startsWith('#join=')){
      if(!invitation()){
        history.replaceState(null,'',location.pathname+location.search)
        notify('邀請連結不完整，請向建立者索取新連結。')
        return
      }
      await open()
      return
    }
    const pref=history.state?.cloud
    if(!pref||!config||isShared())return
    const start=current()
    try{
      await connect()
      if(token!==epoch||start!==current())return
      if(!user||user.uid!==pref.uid){
        enabledSet(false)
        notify('請用原本的信箱登入，再從我的專案開啟行程。')
        return
      }
      const head=await api.fetchTrip(pref.id)
      if(token===epoch&&user?.uid===pref.uid&&start===current()&&!modal.open&&atLibrary())activate(head)
    }catch(e){
      if(epoch!==token)return
      if(e.code==='permission-denied'||e.code==='not-found')enabledSet(false)
      notify(problem(e))
    }
  }
  function signIn(then){
    afterLogin=then
    return open()
  }
  async function open(){
    if(!config){
      show('雲端同步與共編','setup','<p>此預覽僅提供本機規劃、儲存與匯出。請到正式網站使用雲端共編。</p>')
      return
    }
    if(!ready||view==='loading')show('雲端同步與共編','loading','<p role="status">正在連接登入服務…</p>')
    try{
      await connect()
      if(view==='loading'&&!isOpen())return
      home()
    }catch(e){
      ready=null
      if(isOpen())show('雲端同步與共編','error','<p>'+esc(problem(e))+' 本機行程仍會保留。</p>'+primary('open','再試一次'))
    }
  }
  const privacy=`<p class="team-note">雲端保存路線、日期、站點、時間、同行人數與分房。費用、已訂註記、收藏與行前清單只留在這個瀏覽器。</p>
    <p class="team-note">Appwrite 免費服務閒置後可能暫停，重要行程請另下載 PDF 或 JSON 備份。</p>`
  function pinForm(){
    show('驗證電子郵件','verify',`
      <p>已寄出 6 位數驗證碼到 <b>${esc(pin.email)}</b>。請在 15 分鐘內輸入。</p>
      ${pin.phrase?`<div class="team-trip">請先核對信中的安全短語<strong class="code-phrase">${esc(pin.phrase)}</strong></div>`:''}
      <label for="team-pin">一次性驗證碼</label>
      <input id="team-pin" type="text" inputmode="numeric" autocomplete="one-time-code" required maxlength="6" pattern="[0-9]{6}" placeholder="6 位數字">
      ${primary('verify','驗證並登入')}${secondary('resend','重新寄送')}${secondary('change-email','改用其他信箱')}
      <p class="team-note">沒有收到信？請檢查垃圾郵件，或稍後重新寄送。請勿將驗證碼提供給其他人。</p>`)
    const b=get('[data-team=resend]')
    function tick(){
      if(!b.isConnected||!pin||!isOpen())return
      const n=Math.ceil((pin.issued+60000-Date.now())/1000)
      b.disabled=n>0
      b.textContent=n>0?'重新寄送（'+n+' 秒）':'重新寄送'
      if(n>0)pinTimer=setTimeout(tick,1000)
    }
    tick()
    get('#team-pin').focus()
  }
  function home(){
    const join=invitation()
    if(!user){
      if(pin&&Date.now()-pin.issued<900000){pinForm();return}
      pin=null
      show(join?'加入旅伴的行程':'雲端同步與共編','signin',`
        <div class="team-intro">${icon('cloud',29)}<div><h3>${join?'和旅伴一起排行程':'換台裝置，接著規劃'}</h3>
          <p>${join?'先驗證信箱，再確認加入共編。':atLibrary()?(afterLogin?'登入後會回到專案設定，確認後才會建立。':'登入後即可查看自己的雲端專案與已加入的共編行程。'):'用同一個信箱登入，就能接續最近的雲端行程。首次上傳需自行確認。'}</p></div></div>
        <label for="team-email">電子郵件</label>
        <input id="team-email" type="email" inputmode="email" maxlength="254" spellcheck="false" autocomplete="email" autocapitalize="none" placeholder="you@example.com" required value="${esc(mail)}">
        ${primary('login','寄送驗證碼')}
        <p class="team-note">首次寄送會在本站的 Appwrite 專案建立帳號。你的信箱不會顯示給旅伴。</p>
        ${join?secondary('cancel-join','取消加入'):''}${privacy}`)
      return
    }
    const account=`<div class="team-account">${icon('user-round',17)}<span>${esc(user.email||'已登入')}</span><button data-team="logout">登出</button></div>`
    if(join){
      show('加入共編','join',`${account}<p>確認後可讀取與編輯這份雲端行程。原有的本機行程會保留。</p>
        <label for="team-nickname">給建立者看的暱稱</label>
        <input id="team-nickname" maxlength="24" value="旅伴" autocomplete="off">
        ${primary('join','確認加入共編')}${secondary('cancel-join','取消加入')}${privacy}`)
      return
    }
    if(atLibrary()){
      show('我的帳號','account',account+'<p>已登入，可以從「我的專案」開啟雲端行程。</p>'+primary('library','回我的專案'))
      return
    }
    if(!live){
      show('雲端同步與共編','local',`${account}
        <h3>目前是${isShared()?'分享副本':'本機行程'}</h3>${subtitle(current())}
        ${primary('create','將這份行程存到雲端')}
        ${secondary('list','開啟我的雲端行程')}${privacy}`)
      return
    }
    show('雲端同步與共編','home',`${account}
      <div class="team-trip"><strong>${esc(live.head.name)}</strong><span id="team-status"></span></div><p id="team-hint" role="status"></p>
      ${primary('conflict','處理共編衝突')}${secondary('retry','立即重試')}
      ${isOwner()?primary('people',icon('user-plus',18)+'邀請與管理旅伴'):secondary('leave','退出這份共編')}
      ${secondary('list','我的雲端行程')}${secondary('create','另存雲端副本')}
      ${secondary('local','切回本機行程')}${privacy}`)
    publish()
  }
  function createForm(){
    const t=current()
    show('新雲端行程','create',`${back}${subtitle(t)}
      <label for="team-name">行程名稱</label><input id="team-name" maxlength="48" autocomplete="off" value="${esc(projectName()||tripLabel(t))}">
      <p>建立後只限本人使用。你可以再產生邀請連結，讓旅伴加入。</p>
      ${primary('confirm-create','建立並開啟同步')}${privacy}`)
  }
  async function listTrips(){
    const ids=await api.recentlyOpened(user.uid)
    const rows=await Promise.all(ids.map(async id=>{
      try{
        const doc=await api.fetchTrip(id)
        return `<button class="team-row" data-team="pick" data-id="${id}"><b>${esc(doc.name)}</b>
          <small>${doc.owner===user.uid?'我建立的':'我參與的'} · ${esc(tripInfo(readRoute(doc.route)))}</small></button>`
      }catch(e){
        if(e.code!=='not-found'&&e.code!=='permission-denied')throw e
        return ''
      }
    }))
    if(isOpen())show('我的雲端行程','list',back+(rows.join('')||'<p>尚無可使用的雲端行程。</p>')+secondary('create','另存目前行程到雲端'))
  }
  async function manage(details){
    const id=live.id
    const {people,code,expires}=details??await api.manage(id)
    if(!isOpen()||!live||live.id!==id)return
    const copy=code?`<p>邀請有效至 ${esc(new Date(expires).toLocaleString('zh-TW',{hour12:false}))}。</p>
      <label for="team-link">共編邀請連結</label><input id="team-link" readonly value="${esc(linkFor(id,code))}">
      ${primary('copy',icon('copy',17)+'複製邀請連結')}${navigator.share?secondary('send-invite',icon('send',17)+'分享邀請給旅伴'):''}`:
      primary('issue','產生 7 天有效的邀請連結')
    show('邀請與管理旅伴','people',`${planning?'<div class="team-trip"><strong>'+esc(live.head.name)+'</strong>專案已建立，將連結傳給旅伴即可一起編輯。</div>':back}
      <p>持有有效連結的人可驗證信箱加入，並修改這份行程。請只交給信任的旅伴。</p>
      ${copy}
      ${planning?primary('plan','下一步，設定日期與路線 '+icon('arrow-right',18)):''}
      ${code?secondary('revoke','停用連結，保留現有成員'):''}
      <h3>共編成員 · ${people.length+1} 人</h3>
      <div class="member-line">我（建立者）</div>${people.map(p=>`<div class="member-line"><span>${esc(p.name)} · ${esc(p.uid.slice(-5))}</span>
        <button class="team-danger" data-team="remove" data-uid="${esc(p.uid)}">移除</button></div>`).join('')}
      <p class="team-note">同行人數另行設定。共編成員增減不會更改房間需求。</p>`)
  }
  function resolve(){
    if(!live?.conflict){home();return}
    const other=readRoute(live.conflict.head.route)
    const changes=live.conflict.details
    const details=changes.length?changes.map(c=>`<div class="conflict-diff"><b>${esc(c.name)}</b>
      <span>我選的　${esc(c.mine)}</span><span>雲端版　${esc(c.other)}</span></div>`).join(''):live.conflict.fields.map(esc).join('、')
    show('處理共編衝突','resolve',`<p>你和旅伴修改了同一處。請選擇衝突欄位要保留哪一版。</p>
      <div class="conflict-fields">${details}</div>
      <h3>我的修改</h3>${subtitle(current())}
      <h3>旅伴的修改</h3>${subtitle(other)}
      <p class="team-note">不衝突的欄位會盡量合併。若路線結構不同，會保留所選的整份行程。其他版本將嘗試另存至本機。</p>
      ${primary('remote','採用旅伴的修改')}${secondary('mine','保留我的修改')}${back}`)
  }
  async function action(b){
    const op=b.dataset.team
    if(busy)return
    if(!navigator.onLine&&!['home','cancel-join','conflict','remote','mine','local','change-email','open','plan','copy','send-invite','library'].includes(op)){
      info('目前離線，重新連線後再試。',true)
      return
    }
    if(['local','pick','logout','leave','confirm-leave','confirm-create','join'].includes(op)&&live?.dirty){
      info('有修改尚未同步，請先處理衝突或等候連線。',true)
      return
    }
    busy=true
    b.disabled=true
    try{
      if(op==='home')home()
      else if(op==='plan'){planning=false;beginPlan()}
      else if(op==='library')modal.close()
      else if(op==='open')await open()
      else if(op==='change-email'){
        pin=null
        home()
      }else if(op==='login'||op==='resend'){
        if(op==='login'){
          const input=get('#team-email')
          if(!input.reportValidity())return
          mail=input.value.trim()
          if(emulated&&!/^[\w+.-]+@example\.com$/i.test(mail)){
            info('請用 @example.com 的模擬信箱。',true)
            return
          }
        }else if(!pin||Date.now()-pin.issued<60000)return
        info('正在寄送驗證碼…')
        pin=await api.sendPin(mail)
        if(isOpen())pinForm()
      }else if(op==='verify'){
        const input=get('#team-pin')
        if(!input.reportValidity())return
        info('正在驗證信箱…')
        user=await api.login(pin,input.value)
        mail='';pin=null
        if(!isOpen())return
        if(atLibrary()&&!invitation()){
          const next=afterLogin
          afterLogin=null
          modal.close()
          next?.()
          return
        }
        if(isOpen())home()
      }else if(op==='logout'){
        await api.logout()
        detach()
        user=null
        modal.close()
        if(atLibrary())refreshLibrary()
        else restoreLocal()
        notify('已登出，顯示這個瀏覽器的行程。')
      }else if(op==='cancel-join'){
        history.replaceState(null,'',location.pathname+location.search)
        modal.close()
        if(atLibrary())refreshLibrary()
        else await init()
      }else if(op==='create')createForm()
      else if(op==='confirm-create'||op==='join'){
        const field=get(op==='join'?'#team-nickname':'#team-name')
        const name=field.value.trim()
        if(!name){field.focus();info('請填寫名稱。',true);return}
        const [,id,code]=invitation()??[]
        info('正在連接雲端…')
        const data=op==='join'?await api.join(user.uid,id,code,name):await api.create(user.uid,name,encode(current()))
        if(isOpen())activate(data)
      }else if(op==='list')await listTrips()
      else if(op==='pick'){
        const head=await api.fetchTrip(b.dataset.id)
        await api.remember(user.uid,head.id)
        if(isOpen())activate(head)
      }else if(op==='local')resumeLocal('已切回本機行程，雲端行程仍保留。')
      else if(op==='retry')live.connectivity(navigator.onLine)
      else if(op==='people'){
        if(!isOpen())show('邀請與管理旅伴','loading-members','<p>正在取得邀請資訊…</p>')
        await manage()
      }
      else if(op==='issue'||op==='revoke'){
        const id=live.id
        const data=await (op==='issue'?api.issue(id):api.revoke(id))
        if(live?.id===id&&isOpen())await manage(data)
      }else if(op==='send-invite'){
        try{await navigator.share({title:live.head.name+' · 環島日和共編邀請',url:get('#team-link').value})}
        catch(e){if(e.name!=='AbortError')info('無法啟動分享，請改用複製邀請連結。',true)}
      }else if(op==='copy'){
        const field=get('#team-link')
        try{await navigator.clipboard.writeText(field.value);info('已複製邀請連結。')}
        catch{field.select();info('請複製選取的邀請連結。')}
      }else if(op==='remove'){
        show('移除共編成員','remove',`<p>移除「${esc(b.parentElement.querySelector('span').textContent)}」並停用現有邀請連結？其餘成員仍可編輯。</p>
          <button data-team="confirm-remove" data-uid="${esc(b.dataset.uid)}" class="team-danger">確認移除並停用連結</button>${secondary('people','保留成員')}`)
      }else if(op==='confirm-remove'){
        await api.removeMember(live.id,b.dataset.uid)
        await manage()
      }else if(op==='leave'){
        show('退出共編','leave',`<p>退出「${esc(live.head.name)}」後，需取得有效邀請才能再次加入。其他旅伴的行程不受影響。</p>${primary('confirm-leave','確認退出共編')}${back}`)
      }else if(op==='confirm-leave'){
        await api.leave(live.id,user.uid)
        if(live)resumeLocal('已退出共編。')
      }else if(op==='conflict')resolve()
      else if(op==='mine'||op==='remote'){
        const saved=live.resolve(op==='mine'?'local':'remote')
        modal.close()
        notify(saved?'已合併，另一版存於「儲存 / PDF」。':'已套用，但無法保留另一版的本機備份。')
      }
    }catch(e){
      if(e.code==='unauthenticated'){
        user=null;ready=null;pin=null
        if(live)resumeLocal(problem(e))
        else if(isOpen())home()
      }
      if(op==='verify'&&user&&isOpen())home()
      if(op==='verify'&&get('#team-pin'))get('#team-pin').select()
      info(problem(e),true)
    }
    finally{busy=false;b.disabled=false}
  }
  modal.addEventListener('click',e=>{
    const b=e.target.closest('[data-team]')
    if(b&&!b.disabled)action(b)
  })
  modal.addEventListener('keydown',e=>{
    if(!isOpen()||e.key!=='Enter'||e.isComposing)return
    const map={'team-email':'login','team-pin':'verify','team-name':'confirm-create','team-nickname':'join'}
    const op=map[e.target.id]
    if(!op)return
    e.preventDefault()
    get('[data-team="'+op+'"]')?.click()
  })
  modal.addEventListener('close',()=>{
    if(!modal.open){
      afterLogin=null
      planning=false
      if(location.hash.startsWith('#join='))history.replaceState(null,'',location.pathname+location.search)
    }
    live?.queue()
  })
  window.addEventListener('online',()=>live?.connectivity(true))
  window.addEventListener('offline',()=>live?.connectivity(false))
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)live?.queue()})
  return {
    init,open,publish,detach,signIn,library,pickProject,newProject,removeProject,problem,
    get user(){return user},
    get known(){return !!(config&&(user||enabled()||read('taiwan-loop.account.changed.1',false)))},
    get identity(){return live?{uid:live.uid,id:live.id}:null},
    get owner(){return !!isOwner()},
    get pristine(){return live?.head.rev===1&&!live.dirty},
    get name(){return live?.head.name},
    edit:t=>live.edit(encode(t)),
    get active(){return !!live},
    get dirty(){return !!live?.dirty},
    get summary(){return live?live.head.name+' · '+labels[live.state]:''}
  }
}
