import {esc,icon} from './ui.js'
import {get,blankTrip,restore} from './planner.js'
import {durationText,rangeText} from './calendar.js'
import {setParty} from './party.js'
import {bindParty,partyFields} from './party-ui.js'
import {readBackup,tripLabel,manualLabel,versions,openVersion} from './trip-files.js'
import {config} from './cloud-config.js'

const prefix='taiwan-loop.project.1.'
const legacy='taiwan-loop.plan.1'
const $=id=>document.getElementById(id)
const validId=id=>typeof id==='string'&&/^[a-f0-9]{24}$/.test(id)
const localError='無法儲存專案，請確認瀏覽器允許儲存且空間足夠。'
const nameField=name=>`<label for="project-name">專案名稱</label>
  <input id="project-name" type="text" name="title" required maxlength="48" autocomplete="off" autofocus placeholder="例如：和朋友的花東之旅" value="${esc(name)}">`

// One atomic record per project. No mutable "current project" shared by
// tabs. The original unnamed itinerary keeps its old storage key.
export function localProjects(read,write){
  function load(id){
    if(!id)return restore(read(legacy,null))
    if(!validId(id))return null
    const row=read(prefix+id,null)
    if(!row||typeof row.name!=='string')return null
    const value=restore(row.trip)
    return value?{...value,name:row.name,time:row.time,id}:null
  }
  function save(id,trip,name){
    if(!id)return write(legacy,trip)
    if(!validId(id))return false
    name??=read(prefix+id,null)?.name
    return !!name&&write(prefix+id,{name,trip,time:Date.now()})
  }
  function create(name,trip){
    const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),v=>v.toString(16).padStart(2,'0')).join('')
    return save(id,trip,name)?id:null
  }
  function list(){
    const items=[]
    try{
      for(const key of Object.keys(localStorage)){
        if(!key.startsWith(prefix))continue
        const item=load(key.slice(prefix.length))
        if(item)items.push(item)
      }
    }catch{/* Storage may be blocked. The planner and file downloads still work. */}
    const old=load('')
    if(old)items.push({...old,id:'',name:'原有行程 · '+tripLabel(old.trip),time:0})
    return items.sort((a,b)=>b.time-a.time)
  }
  return {load,save,create,list}
}

function card({id,name,trip:t,role}){
  const start=get(t.from)?.city,end=get(t.days.at(-1).to)?.city
  const route=t.manual?manualLabel(t):start===end?start+'出發環島':start+' → '+end
  const kind=role?'cloud':'local'
  const edit=!role&&id?`<button class="project-edit" data-project="rename" data-id="${id}" aria-label="重新命名「${esc(name)}」">${icon('pencil-line',17)}</button>`:''
  return `<article class="project-card">
    <button class="project-open" data-project="${kind}" data-id="${esc(id)}">
      <span class="project-kind">${icon(role?'cloud':'hard-drive',16)}${role||'本機專案'}</span>
      <strong>${esc(name)}</strong>
      <span>${icon('calendar-days',16)}${t.date?rangeText(t.date,t.days.length):'日期未定'}</span>
      <span>${icon('route',16)}${esc(route)} · ${durationText(t.days.length)} · ${t.people??1} 人</span>
      <span class="project-continue">開啟行程 ${icon('arrow-right',17)}</span>
    </button>${edit}</article>`
}

export function mountProjects({cloud,store,popup,modal,notify,enter,settings}){
  const root=$('projects')
  const visible=()=>document.body.classList.contains('in-projects')
  const account=root.querySelector('[data-project=account]')
  const status=$('project-status')
  let generation=0,remote=[],pending=false,issue='',draft=null
  function draw(){
    if(!visible())return
    const local=store.list()
    account.querySelector('span').textContent=cloud.user?.email||'登入'
    account.title=cloud.user?'管理帳號':'登入並查看雲端專案'
    const items=[...remote,...local]
    $('project-count').textContent=items.length||''
    status.innerHTML=pending?'正在讀取雲端專案…':issue?esc(issue)+' <button data-project="refresh">重新整理</button>':''
    const blank=`<div class="project-empty">
      <img src="assets/sailboat.svg" alt="">
      <div><h3>還沒有旅行專案</h3><p>先取個名字、選擇同行人數，再決定日期與路線。</p></div>
      <button data-project="quick">試看環島範例 ${icon('arrow-right',17)}</button>
    </div>`
    $('project-cards').innerHTML=items.length?items.map(card).join(''):pending?'':blank
    let saved=[]
    try{saved=versions(localStorage)}catch{}
    $('project-foot').innerHTML=(saved.length?`<button data-project="versions">${icon('folder-open',17)}已存版本（${saved.length}）</button>`:'')+
      (cloud.user?`<button data-project="refresh">${icon('refresh-cw',16)}更新雲端清單</button>`:
      `<button data-project="account">${icon('cloud',18)}登入查看雲端專案</button>`)
  }
  async function refresh(){
    if(!visible())return
    const token=++generation
    remote=[]
    issue=''
    pending=cloud.known
    draw()
    if(!pending)return
    try{
      const result=await cloud.library()
      if(token!==generation||!visible())return
      remote=result.items
      if(result.partial)issue='部分雲端專案未能載入。'
    }catch(e){if(token===generation)issue=cloud.problem(e)}
    finally{if(token===generation){pending=false;draw()}}
  }
  const formError=message=>{
    const el=$('project-error')
    if(el&&modal.open)el.textContent=message
    else notify(message)
  }
  function saveNew(name,trip,setup){
    const id=store.create(name,trip)
    if(!id){formError(localError);return}
    draft=null
    enter(id)
    if(setup)settings()
  }
  function named(title,name,submit,apply,note=''){
    popup(title,`<form id="project-form">${nameField(name)}${note}<p id="project-error" role="alert"></p>
      <button class="primary wide-action" type="submit">${submit}</button></form>`,'project-modal')
    $('project-form').onsubmit=e=>{
      e.preventDefault()
      const value=$('project-name').value.trim()
      if(value)apply(value)
      else formError('請填寫專案名稱。')
    }
  }
  function create(){
    const choice=draft?.kind??'local'
    const options=[['local','hard-drive','本機個人'],['private','cloud','雲端個人'],['group','users-round','小組共編']]
    popup('建立旅行專案',`<form id="project-form">
      ${nameField(draft?.name??'')}
      <fieldset><legend>規劃方式</legend><div class="project-choices">${options.map(([id,symbol,label])=>
        `<label><input type="radio" name="kind" value="${id}" ${id===choice?'checked':''}>${icon(symbol,22)}${label}</label>`).join('')}</div></fieldset>
      <p id="project-explain"></p>${partyFields(draft?.trip??{})}
      <p class="project-tip">同行人數包含自己，與共編帳號數分開計算。專案從空白行程開始，地點由你加入。</p>
      <p id="project-error" role="alert"></p>
      <button type="submit" class="primary wide-action"></button></form>`,'project-modal')
    const form=$('project-form'),readParty=bindParty(form)
    const submit=form.querySelector('[type=submit]')
    function update(){
      const kind=form.elements.kind.value
      const login=kind!=='local'&&!cloud.user
      $('project-explain').textContent=kind==='local'?'只存在這個瀏覽器。之後可另存雲端，邀請旅伴。':
        (kind==='group'?'建立後取得 7 天有效的連結。持有連結的人驗證信箱後即可一起編輯。':'只有自己能開啟，在電腦和手機登入同一信箱即可接續。')+
        (config?' 行程存放在 Appwrite。':' 此預覽未連接雲端，請使用正式網站。')
      const label=login?'下一步，驗證信箱':kind==='group'?'建立專案並產生邀請連結':'建立專案，設定日期與路線'
      // Moving focus from a field to the submit button fires change. WebKit
      // cancels that click if we replace the button's text node on blur.
      if(submit.textContent!==label)submit.textContent=label
      submit.disabled=!readParty()||(!config&&kind!=='local')
    }
    form.onchange=form.oninput=update
    update()
    form.onsubmit=async e=>{
      e.preventDefault()
      if(submit.disabled)return
      const name=$('project-name').value.trim(),kind=form.elements.kind.value
      if(!name){formError('請填寫專案名稱。');$('project-name').focus();return}
      const group=readParty()
      if(!group)return
      const trip=blankTrip()
      setParty(trip,group.people,group.room)
      if(kind==='local'){saveNew(name,trip,true);return}
      draft={name,kind,trip}
      if(!cloud.user){cloud.signIn(create);return}
      submit.disabled=true
      const text=submit.textContent
      submit.textContent='正在建立…'
      form.inert=true
      try{
        await cloud.newProject(name,trip,kind==='group',form)
        draft=null
      }catch(e){
        if(e.code==='unauthenticated'&&form.isConnected&&modal.open)cloud.signIn(create)
        else formError(cloud.problem(e))
      }
      finally{
        form.inert=false
        submit.disabled=false
        submit.textContent=text
        if(visible())refresh()
      }
    }
  }
  function join(){
    popup('加入旅伴的專案',`<form id="project-form">
      <label for="project-link">共編邀請連結</label>
      <input type="url" id="project-link" required autocomplete="off" placeholder="貼上旅伴傳來的連結" autofocus>
      <p>請使用建立者提供的 7 天邀請連結。驗證信箱後，再確認加入共編。</p>
      <p id="project-error" role="alert"></p><button class="primary wide-action">下一步</button></form>`,'project-modal')
    $('project-form').onsubmit=e=>{
      e.preventDefault()
      let url
      try{url=new URL($('project-link').value.trim())}catch{}
      if(!url||url.origin!==location.origin||url.pathname!==location.pathname||!/^#join=[a-zA-Z0-9]{20}\.[a-f0-9]{48}$/.test(url.hash)){
        formError('請貼上本站完整的共編邀請連結。一般分享副本無法加入共編。')
        return
      }
      modal.close()
      location.hash=url.hash
    }
  }
  function importTrip(result,name){
    if(!result)return notify('無法讀取這份行程。')
    const t=result.trip
    named('匯入為本機專案',name.slice(0,48),'建立並開啟專案',value=>saveNew(value,t,false),
      `<p>${esc(tripLabel(t))}${result.missing?'。部分地點已下架，匯入時會略過。':''}</p>`)
  }
  $('project-import').onchange=async e=>{
    const file=e.target.files[0]
    if(!file)return
    e.target.value=''
    try{
      const result=await readBackup(file)
      if(visible()&&!modal.open)importTrip(result,file.name.replace(/\.(json|pdf)$/i,'')||tripLabel(result.trip))
    }catch{notify('無法讀取檔案，請使用本站下載的 PDF 或 JSON。')}
  }
  root.addEventListener('click',async e=>{
    const b=e.target.closest('[data-project]')
    if(!b||b.disabled)return
    const {project:op,id}=b.dataset
    if(op==='new')create()
    if(op==='join')join()
    if(op==='account')cloud.signIn()
    if(op==='refresh')refresh()
    if(op==='local'||op==='quick')enter(id||'')
    if(op==='cloud'){
      b.disabled=true
      try{await cloud.pickProject(id,b)}
      catch(e){notify(cloud.problem(e));refresh()}
      finally{b.disabled=false}
    }
    if(op==='rename'){
      const item=store.load(id)
      if(!item)return refresh()
      named('重新命名本機專案',item.name,'儲存名稱',name=>{
        const latest=store.load(id)
        if(!latest||!store.save(id,latest.trip,name))return formError(localError)
        modal.close()
        draw()
      })
    }
    if(op==='five'||op==='week')location.hash='#food-'+op
    if(op==='import')$('project-import').click()
    if(op==='versions'){
      const saved=versions(localStorage)
      popup('從已存版本建立專案',saved.map((v,i)=>`<button class="team-row" data-snapshot="${i}"><b>${esc(v.name)}</b><small>${esc(new Date(v.time).toLocaleString('zh-TW'))}</small></button>`).join(''))
      modal.querySelectorAll('[data-snapshot]').forEach(el=>el.onclick=()=>{
        const v=saved[el.dataset.snapshot]
        try{importTrip(openVersion(localStorage,v.key),v.name)}catch{notify('無法開啟這個版本。')}
      })
    }
  })
  root.querySelectorAll('button[disabled]').forEach(b=>b.disabled=false)
  window.addEventListener('storage',e=>{
    if(e.key===legacy||e.key?.startsWith(prefix))draw()
  })
  return {refresh,copy:trip=>importTrip({trip},tripLabel(trip))}
}
