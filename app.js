import {Atlas} from './atlas.js'
import {modes,cityNames,defaults,setup,get,plan,describe,valid,navigation,distance,decode,encode,restore} from './planner.js'
import {buildIndex,search,browse,insertion,counties} from './discover.js'
import {pageSize,explorerPanel,summary,resultList,pointInfo,guideDetail,facilityForm} from './explorer.js'
import {esc,icon,btn,link,dateText,routeTitle,dayBadge,metric,trim} from './ui.js'
import {nightKey,nightPanel,totals} from './nights.js'

const $=id=>document.getElementById(id)
const panel=$('panel'), modal=$('modal')
const duration=n=>n===0?'在地停留':(n>=60?Math.floor(n/60)+' 小時':'')+(n%60?' '+n%60+' 分':'')
const chip=(a,i,t)=>`<button data-action="${a}">${icon(i,17)}${t}${icon('chevron-down',14)}</button>`
const modeName=()=>trip.days.every(d=>d.mode===trip.mode)?modes[trip.mode].label:'混搭'
const roadURL='https://168.thb.gov.tw/thb168'
const trainURL='https://tip.railway.gov.tw/tra-tip-web/tip/tip001/tip112/querybytime'
const key='taiwan-loop.plan.1'
const safeRead=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
const safeWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
const copyTrip=t=>JSON.parse(JSON.stringify(t))
let trip,days,atlas,active=-1,editing=false,undo=null,toastTimeout,shared=false
let directory,view=null
const favoriteKey='taiwan-loop.favorites.1'
const favorites=new Set([safeRead(favoriteKey,[])].flat().filter(id=>typeof id==='string'))
const checks=['確認沿途天氣與海岸風浪','查看蘇花、南迴路況或台鐵班次','訂好四晚住宿，確認入住時間','確認車況、票券和轉乘時間','帶齊證件、健保卡及常用藥','準備飲水、防曬、雨具與行動電源','把行程連結傳給同行旅伴']
const ticked=new Set([safeRead('tw-packing',[])].flat().filter(Number.isInteger))
function notify(message){
  clearTimeout(toastTimeout)
  $('toast').textContent=message
  $('toast').classList.add('on')
  toastTimeout=setTimeout(()=>$('toast').classList.remove('on'),3600)
}
function loadTrip(){
  const saved=restore(safeRead(key,null))
  const hasLink=location.hash.startsWith('#trip=')
  const incoming=hasLink?decode(location.hash.slice(6)):null
  if(hasLink&&!incoming)notify('這個分享連結不完整，已載入本機行程。')
  shared=!!incoming
  const source=incoming??saved
  if(source?.missing)notify('部分青旅已不在名單，保留原景點，請重新選住宿。')
  trip=source?.trip??plan({...defaults})
}
function commit(t,msg,redraw=true){
  if(!valid(t)){notify('這次變更無法套用，請檢查停靠點。');return}
  undo=trip
  trip=t
  if(shared)history.replaceState(null,'','#trip='+encode(trip))
  else if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  const ok=shared||safeWrite(key,trip)
  render(redraw)
  if(!ok)notify('瀏覽器限制本機儲存，請複製分享連結保留行程。')
  else if(msg)notify(msg)
}
function overview(){
  const total=days.reduce((n,d)=>n+d.km,0)
  const count=new Set(days.flatMap(d=>d.stops)).size
  const round=trip.end===-1||trip.start===trip.end
  const direction=trip.dir===1?'順時針':'逆時針'
  const title=round?'台灣環島五日遊':'台灣五日遊'
  const configDate=trip.date?dateText(days[0].date)+' 出發':'每日行程'
  panel.innerHTML=`<section class="hero">
    <h1>${title}</h1>
    <div class="summary"><span>${icon('calendar-days',16)}5 天 4 夜</span><span>${icon('route',16)}約 ${total.toLocaleString()} km</span><span>${icon('map-pin',16)}${count} 站</span></div>
  </section>
  <div class="choices">
    ${chip('settings-start','map-pin',cityNames[trip.start]+'出發')}
    ${chip('settings-dir',trip.dir===1?'rotate-cw':'rotate-ccw',direction)}
    ${chip('settings-mode',modeName()==='混搭'?'route':modes[trip.mode].icon,modeName())}
  </div>
  <div class="panel-title">
    <h2>${configDate}</h2>
    <div>${undo?btn('undo','復原上次修改','undo-2'):''}<button class="edit-link" data-action="settings">${icon('sliders-horizontal',17)}行程設定</button></div>
  </div>
  <div class="day-list">
  ${days.map(d=>`<button class="day-row" data-day="${d.i}" aria-label="第 ${d.i+1} 天，${esc(get(d.from).city)}到${esc(get(d.to).city)}，查看或編輯行程">
      <img alt="" src="assets/${d.photo}.jpg">
      <span class="day-copy">
        <span class="day-name">${dayBadge(d)} <strong>${routeTitle(d)}</strong></span>
        <span class="day-stats">${icon(modes[d.mode].icon,16)}${d.km} km <i></i>${icon('clock-3',15)}${duration(d.min)}</span>
        ${d.stay?`<span class="stay-name">${icon('bed-double',14)}${esc(trim(get(d.stay).name,13))}</span>`:''}
      </span>
      ${icon('chevron-right',20)}
    </button>`).join('')}
  </div>
  <div class="overview-buttons"><button data-action="edit" class="edit-all">${icon('pencil-line')}編排景點</button>
  <button data-action="nights" class="edit-all">${icon('bed-double')}住宿 ${days.filter(d=>d.stay).length}/4 晚</button></div>
  ${trip.days.some(d=>d.mode==='bike')?'<p class="mode-note">五天騎完全島強度高，建議縮短路程或分段搭火車。</p>':''}`
}
function detail(){
  const d=days[active], mode=modes[d.mode]
  const navLinks=[]
  for(let n=0;n<d.stops.length-1;){
    const m=Math.min(n+(d.mode==='rail'?1:4),d.stops.length-1)
    if(m-n>1||d.stops[n]!==d.stops[m]){
      const label=n===0&&m===d.stops.length-1?'在 Google 地圖開啟':`第 ${n+1} 至 ${m+1} 站路線`
      navLinks.push(link(navigation(d.stops.slice(n,m+1),d.mode),icon('navigation',17)+label+icon('external-link',15),'primary nav-link'))
    }
    n=m
  }
  panel.innerHTML=`
    <div class="detail-head">
      <button class="back" data-action="home">${icon('chevron-left')}全程總覽</button>
      <div>${undo?btn('undo','復原上次修改','undo-2'):''}<button class="edit-link" data-action="edit">${icon(editing?'check':'pencil-line',16)}${editing?'完成編輯':'編輯景點'}</button></div>
    </div>
    <div class="day-heading">${dayBadge(d)}<h2>${routeTitle(d)}</h2><small>${dateText(d.date)}</small></div>
    <div class="day-facts">${chip('day-mode',mode.icon,mode.label)}<span>約 ${d.km} km</span><span>${icon('clock-3',15)}${duration(d.min)}</span></div>
    ${editing?'<div class="editing-hint">用上下箭頭調整順序，或把景點移到其他天。</div>':''}
    <ol class="timeline" style="--accent:${d.color}">
    ${d.stops.map((id,j)=>{
      const p=get(id), count=trip.days[active].via.length
      const end=j===d.stops.length-1, intermediate=j>0&&j<=count, arrival=j===count+1
      const label=!j?'出發':end?(active===4?'終點':p.hostel?'住宿':'抵達點'):''
      const tools=intermediate&&editing?`<div class="row-tools">
        ${btn('up','往前移','arrow-up',j===1?'disabled':'')}${btn('down','往後移','arrow-down',j===count?'disabled':'')}
        <button class="move" data-action="move">換天</button>${btn('remove','移除此站','trash-2')}
      </div>`:''
      return `<li data-index="${j}"><b>${j+1}</b><div>
        <button class="spot" data-action="point"><strong>${esc(p.name)}</strong>${label?'<small>'+label+'</small>':''}</button>
        ${!editing&&p.note?'<p>'+esc(p.note)+'</p>':''}
        ${p.hostel?`<p>${esc(p.area+p.street)}</p>`:''}
        ${tools}
        <div class="stop-actions">
          ${!editing?`<button data-action="nearby" data-id="${esc(id)}">${icon('compass',15)}附近景點</button>`:''}
          ${arrival&&active<4?`<button data-action="overnight">${icon('flag',14)}更換抵達點</button>`:''}
          ${end&&p.hostel?'<button data-action="drop-stay">移除住宿</button>':''}
        </div>
        </div>${!editing||!intermediate?btn('point',p.hostel?'住宿資訊':'景點資訊','chevron-right'):''}</li>`
    }).join('')}
    </ol>
    <div class="overview-buttons"><button class="edit-all add" data-action="add" ${trip.days[active].via.length>=12?'disabled':''}>${icon('plus',18)}${trip.days[active].via.length>=12?'已達 12 站':'挑選景點'}</button>
      ${active<4?`<button class="edit-all add" data-action="stays">${icon('bed-double',18)}${d.stay?'更換青旅':'挑選青旅'}</button>`:''}</div>
    ${d.stay?'<p class="mode-note">已排入住宿，請另向業者確認訂房。</p>':''}
    <div class="nav-links">${navLinks.join('')}</div>
    <p class="mode-note">${mode.hint} 移動時間不含停留。${link(d.mode==='rail'?trainURL:roadURL,d.mode==='rail'?'查詢台鐵班次':'查詢即時路況')}</p>
    <div class="pager"><button data-day="${active-1}" ${!active?'disabled':''}>${icon('chevron-left')}前一天</button>
    <button data-day="${active+1}" ${active===4?'disabled':''}>下一天${icon('chevron-right')}</button></div>`
}
function render(refit=true){
  days=describe(trip)
  const scroll=panel.scrollTop
  const night=view?.type==='stays'
  document.body.classList.toggle('discovering',!!view)
  document.body.classList.toggle('lodging',night)
  for(const item of document.querySelectorAll('.sections button')){
    item.setAttribute('aria-pressed',item.dataset.action===(view?.type??'itinerary'))
  }
  panel.classList.toggle('detail',active>=0&&!view)
  panel.classList.toggle('explore',!!view)
  panel.setAttribute('aria-label',view?(night?'挑選住宿':'挑選景點'):'五天行程')
  $('days').innerHTML=`<button data-day="-1" aria-pressed="${active===-1}">${icon('map',16)}全程</button>`+days.slice(0,night?4:5).map(d=>`<button style="--accent:${d.color}" data-day="${d.i}" aria-pressed="${active===d.i}">${night&&d.stay?icon('check',13):'<i></i>'}${night?'第 '+(d.i+1)+' 晚':'Day '+(d.i+1)}</button>`).join('')
  if(view)showBrowser(refit)
  else{
    if(active<0)overview()
    else detail()
    atlas.show(days,active,refit)
  }
  if(shared)panel.insertAdjacentHTML('afterbegin','<div class="shared-note">分享副本只會更新網址。請複製新連結保存修改。<button data-action="original">回我的行程</button></div>')
  panel.scrollTop=scroll
}
function select(i,edit=false){
  view=null
  active=i
  editing=i>=0&&edit
  render()
  panel.scrollTop=0
}
function popup(title,body,cls=''){
  modal.className=cls
  modal.innerHTML=`<div class="modal-head"><h2 id="modal-title">${title}</h2>${btn('close','關閉視窗','x')}</div>${body}`
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
  modal.querySelector('[autofocus]')?.focus({preventScroll:true})
}
const cityOptions=val=>cityNames.map((name,i)=>`<option value="${i}" ${i===val?'selected':''}>${name}</option>`).join('')
function modeOptions(selected){
  return `<div class="mode-options">${Object.entries(modes).map(([id,m])=>`<label><input type="radio" name="mode" value="${id}" ${id===selected?'checked':''}>${icon(m.icon,23)}${m.label}</label>`).join('')}</div>`
}
function settings(onlyDay=false,focus=''){
  const mode=onlyDay?days[active].mode:trip.mode
  popup(onlyDay?'第 '+(active+1)+' 天的交通方式':'行程設定',`
  <form id="settings">
  ${onlyDay?'':`<div class="field-grid">
   <label>出發地<select name="start">${cityOptions(trip.start)}</select></label>
   <label>終點<select name="end"><option value="-1">回到出發地</option>${cityOptions(trip.end)}</select></label>
  </div>
  <fieldset><legend>環島方向</legend><div class="directions">
    <label><input type="radio" name="dir" value="1" ${trip.dir===1?'checked':''}>${icon('rotate-cw')}順時針</label>
    <label><input type="radio" name="dir" value="-1" ${trip.dir===-1?'checked':''}>${icon('rotate-ccw')}逆時針</label>
  </div></fieldset>`}
  <fieldset><legend>${onlyDay?'':'主要'}交通方式</legend>${modeOptions(mode)}</fieldset>
  <p id="hint">${modes[mode].hint}</p>
  ${onlyDay?'':`<label class="date-input">出發日期 <span>選填</span><input type="date" name="date" value="${esc(trip.date)}" max="9999-12-26"></label>
  <p class="preview" id="preview"></p>
  <p class="note" id="planNote"></p>`}
  <button type="submit" class="primary wide-action">${onlyDay?'套用至當天':'套用設定'}</button></form>`)
  const form=$('settings')
  const config=()=>{const o=Object.fromEntries(new FormData(form)); return {...o,start:+o.start,end:+o.end,dir:+o.dir}}
  function update(){
    const c=config()
    $('hint').textContent=modes[c.mode].hint
    if(onlyDay)return
    const replace=['start','end','dir','mode'].some(k=>trip[k]!==c[k])
    const route=replace?plan(c):trip
    const names=[get(route.from).city,...route.days.map(d=>get(d.stay??d.to).city)]
    $('preview').textContent=names.join(' → ')
    $('planNote').textContent=(c.end!==-1&&c.end!==c.start?'起訖不同，沿選定方向排五天單程。':'')+(replace?'重排行程會取代自選景點和四晚住宿，可復原上一次變更。':'改日期會保留景點與住宿。各天可另選交通方式。')
    form.querySelector('[type=submit]').textContent=replace?'重新規劃五天':'套用設定'
  }
  form.onchange=update
  if(!onlyDay)update()
  if(focus)form.querySelector('[name='+focus+']'+(focus==='start'?'':':checked'))?.focus()
  form.onsubmit=e=>{
    e.preventDefault()
    const c=config()
    modal.close()
    if(onlyDay){
      const t=copyTrip(trip)
      t.days[active].mode=c.mode
      commit(t,'已更新當天的交通方式')
    }else{
      const reset=['start','end','dir','mode'].some(k=>trip[k]!==c[k])
      active=-1;editing=false;panel.scrollTop=0
      commit(reset?plan(c):{...trip,date:c.date},reset?'已重新規劃五天行程':'設定已儲存')
    }
  }
}
function isFull(i=active){return trip.days[i].via.length>=12}
function present(d,id){
  const item=directory.byId.get(id)
  return d.stops.some(stop=>directory.byId.get(stop)===item)
}
function showPoint(i,id){
  const p=get(id),day=days[i]
  if(!p||!day)return
  const info=pointInfo(p,day,directory.byId.get(id),favorites,view,isFull(i),present(day,id))
  popup(esc(p.name),info,'place-modal')
  if(p.guide)guideDetail(p,$('guide-detail'))
}
function chooseCity(name,lat,lon){
  const scope=name==='恆春'?'屏東縣':counties.find(c=>c.startsWith(name))
  if(!scope)return
  const km=days.map(d=>Math.min(...d.legs.flatMap(l=>l.line.map(([x,y])=>Math.hypot((x-lon)*102,(y-lat)*111.2)))))
  const closest=km.indexOf(Math.min(...km))
  explore('sights',closest,scope,name==='恆春'?'恆春鎮':'')
}
function explore(type,i=active,scope='route',town=''){
  const night=type==='stays'
  if(i<0||night&&i>=4){
    const open=night?days.find(d=>d.i<4&&!d.stay):days[0]
    i=open?.i??0
  }
  modal.close()
  contract()
  active=i
  editing=false
  view={type,scope,town,filter:'',features:[],q:'',page:0,saved:false,added:new Set()}
  render()
  panel.scrollTop=0
}
function showBrowser(refit){
  const d=days[active]
  if(get(view.scope)&&!d.stops.includes(view.scope))view.scope='route'
  panel.innerHTML=explorerPanel(d,days,view,directory,undo)
  const field=$('find')
  field.oninput=()=>{
    view.q=field.value
    view.page=0
    updateResults()
    panel.scrollTop=0
  }
  $('scope').onchange=e=>changeOptions({scope:e.target.value,town:''})
  if($('filter'))$('filter').onchange=e=>changeOptions({filter:e.target.value})
  if($('town'))$('town').onchange=e=>changeOptions({town:e.target.value})
  const anchor=panel.querySelector('.anchor-scroll [aria-pressed=true]')
  if(anchor)anchor.parentElement.scrollLeft=anchor.offsetLeft-anchor.parentElement.offsetWidth/3
  updateResults(refit)
}
function changeOptions(options){
  Object.assign(view,{page:0},options)
  render()
  panel.scrollTop=0
}
function servicePicker(){
  popup('房型與設施',facilityForm(view),'service-modal')
  const form=$('service-form')
  function state(){
    const current=new FormData(form)
    return {filter:current.get('type')||'',features:current.getAll('feature')}
  }
  function count(){
    const {rows,wider}=browse(directory,days[active],{...view,...state()},favorites)
    $('apply-filters').textContent=(wider?'顯示較遠的 ':'顯示 ')+rows.length+' 間旅宿'
  }
  form.onchange=count
  $('clear-filters').onclick=()=>{
    for(const input of form.querySelectorAll('input'))input.checked=input.value===''
    count()
  }
  form.onsubmit=e=>{
    e.preventDefault()
    modal.close()
    changeOptions(state())
  }
  count()
}
function updateResults(refit=true){
  const d=days[active]
  const {rows,wider}=browse(directory,d,view,favorites)
  view.page=Math.max(0,Math.min(view.page,Math.ceil(rows.length/pageSize)-1))
  const page=rows.slice(view.page*pageSize,(view.page+1)*pageSize)
  $('found').innerHTML=summary(view,d,rows.length,wider)
  $('matches').innerHTML=resultList(page,rows.length,view,d,favorites,isFull(),days,directory,wider)
  const local=(view.scope==='route'&&!view.q.trim()&&!view.saved)
  const anchor=get(view.scope)?view.scope:(view.type==='stays'&&local?d.base:undefined)
  const ids=page.map(r=>r.row.p.id)
  atlas.show(days,active,refit,{ids,anchor,stay:view.type==='stays'})
}
function toggleBookmark(el){
  const {id}=el.dataset
  const marked=!favorites.has(id)
  if(marked)favorites.add(id)
  else favorites.delete(id)
  const ok=safeWrite(favoriteKey,[...favorites])
  if(el.closest('dialog')){
    el.setAttribute('aria-pressed',marked)
    el.querySelector('span').textContent=marked?'已收藏':'收藏'
  }
  if(view)updateResults(view.saved)
  if(!ok)notify('瀏覽器限制本機儲存，收藏只會保留在這個分頁。')
  else if(!modal.open)notify(marked?'已加入本機收藏':'已取消收藏')
}
function addVisit(id,confirmed=false){
  const d=days[active],p=get(id)
  if(!p||p.hostel||isFull()||present(d,id))return
  const {index,after,extra}=insertion(d,id)
  if(extra>45&&!confirmed){
    return popup('這一站離原路線較遠',`<p>${esc(p.name)}會讓第 ${active+1} 天多繞約 ${metric(extra)}（依直線估計）。可改選其他天，或先加入再調整順序。</p>
      <button class="primary wide-action" data-action="add-far" data-id="${esc(id)}">加入第 ${active+1} 天</button>
      <button class="sub-action" data-action="close">繼續挑選</button>`)
  }
  const t=copyTrip(trip)
  t.days[active].via.splice(index,0,id)
  view.added.add(id)
  modal.close()
  commit(t,'已排在'+trim(get(after).name,9)+'之後，可至行程調序')
}
function chooseStay(id,confirmed=false){
  const d=days[active],p=get(id)
  if(!p?.hostel||d.i>=4||d.stay===id)return
  const km=distance(d.base,id)
  if(!confirmed&&(d.stay||km>15)){
    const message=d.stay?'將取代原選的'+esc(get(d.stay).name)+'。':''
    return popup('確認第 '+(d.i+1)+' 晚住宿',`<p>${esc(p.name)}距${esc(get(d.base).name)}直線 ${metric(km)}。${message}隔天從這裡出發，不會送出訂房。</p>
      <button class="primary wide-action" data-action="confirm-stay" data-id="${esc(id)}">${d.stay?'更換住宿':'選入行程'}</button>
      <button class="sub-action" data-action="close">再看看</button>`)
  }
  const t=copyTrip(trip)
  t.days[active].stay=id
  modal.close()
  commit(t,'已選第 '+(active+1)+' 晚，隔天從旅宿出發。尚未訂房。')
  panel.scrollTop=0
}
function dropStay(i){
  const t=copyTrip(trip)
  if(!t.days[i]?.stay)return
  delete t.days[i].stay
  modal.close()
  commit(t,'已移除住宿，隔天從'+trim(get(t.days[i].to).name,12)+'出發')
}
function changeArrival(){
  const current=days[active]
  popup('更換第 '+(active+1)+' 天的抵達點',`
  <label class="search-bar">${icon('search')}<input autofocus type="search" placeholder="搜尋景點、車站或鄉鎮" aria-label="搜尋景點、車站或鄉鎮"></label>
  <p class="note">${current.stay?'更換住宿前的最後一站。會保留已選的旅宿。':'未加選住宿時，隔天從這裡出發。'}</p>
  <div id="results"></div>`,'search-modal')
  const field=modal.querySelector('input')
  function update(){
    const results=search(directory,current,{type:'sights',scope:'all',q:field.value})
      .filter(o=>!o.selected).sort((a,b)=>field.value?a.score-b.score:distance(a.row.p.id,current.base)-distance(b.row.p.id,current.base)).slice(0,45)
    $('results').innerHTML=results.map(({row:{p}})=>`<button data-place="${esc(p.id)}"><span>${esc(p.name)} <small>${esc(p.area||p.city)}</small></span>${icon('flag')}</button>`).join('')+(!results.length?'<p>找不到符合的地點，試試縮短關鍵字。</p>':'')
    $('results').scrollTop=0
  }
  field.oninput=update
  $('results').onclick=e=>{
    const id=e.target.closest('[data-place]')?.dataset.place
    if(!id)return
    const t=copyTrip(trip)
    t.days[active].to=id
    modal.close()
    commit(t,current.stay?'已更新抵達點，保留原住宿':'已更新抵達點和隔天出發點')
  }
  update()
}
function movePoint(index){
  popup('移動到其他天',`<p>${esc(get(trip.days[active].via[index]).name)}</p><div id="move-list">${days.map(d=>d.i===active?'':`<button data-dest="${d.i}" ${isFull(d.i)||present(d,trip.days[active].via[index])?'disabled':''}>${dayBadge(d)} ${routeTitle(d)}</button>`).join('')}</div>`)
  $('move-list').onclick=e=>{
    const target=e.target.closest('[data-dest]')
    if(!target)return
    const t=copyTrip(trip),i=+target.dataset.dest
    const [id]=t.days[active].via.splice(index,1)
    t.days[i].via.splice(insertion(days[i],id).index,0,id)
    modal.close()
    commit(t,'景點已移到第 '+(i+1)+' 天')
  }
}
function nightList(){
  popup('四晚住宿',nightPanel(days,shared,safeRead),'night-modal')
  if(shared)return
  const plan=$('night-plan')
  function update(event){
    const records=[]
    let invalid=false
    for(const row of plan.querySelectorAll('.one-night')){
      const d=days[+row.dataset.night]
      if(!d.stay)continue
      const field=row.querySelector('[type=number]')
      const booked=row.querySelector('[type=checkbox]').checked
      const cost=field.value===''?null:field.valueAsNumber
      if(!field.validity.valid){
        field.setAttribute('aria-invalid','true')
        invalid=true
        continue
      }
      field.removeAttribute('aria-invalid')
      const record={booked,cost}
      records.push(record)
      if(event&&row.contains(event.target)&&!safeWrite(nightKey(d),record)){
        $('storage-status').textContent='瀏覽器限制本機儲存，金額與註記無法保存。'
      }
    }
    if(invalid){
      $('night-sum').textContent='金額未儲存，請填 0 到 9,999,999 之間的整數。'
      return
    }
    const {count,cost,booked}=totals(records)
    $('night-sum').innerHTML=`<span>已訂 ${booked} / 4 晚</span><b>${count?'已填 '+count+' 晚 · NT$ '+cost.toLocaleString('zh-TW'):'尚未填寫金額'}</b>`
  }
  plan.oninput=update
  update()
}
function checklist(){
  popup('行前清單',`<div class="check-progress"></div><div id="todos">${checks.map((s,i)=>`<label><input type="checkbox" value="${i}" ${ticked.has(i)?'checked':''}><span>${s}</span></label>`).join('')}</div>
    <div class="resources">${link(roadURL,'公路局路況 ↗')}${link(trainURL,'台鐵時刻 ↗')}${link('https://www.cwa.gov.tw/V8/C/W/County/index.html','天氣預報 ↗')}</div>
    <button data-action="nights" class="sub-action">${icon('bed-double',17)}檢查四晚住宿與費用</button>
    <p class="note">勾選紀錄只存在這個瀏覽器，不會隨行程連結分享。</p>`)
  function progress(){modal.querySelector('.check-progress').textContent='已完成 '+ticked.size+' / '+checks.length+' 項'}
  $('todos').onchange=e=>{
    const i=+e.target.value
    if(e.target.checked)ticked.add(i)
    else ticked.delete(i)
    safeWrite('tw-packing',[...ticked])
    progress()
  }
  progress()
}
function share(){
  const url=location.origin+location.pathname+'#trip='+encode(trip)
  popup('分享行程',`<p>連結包含日期、交通方式、景點及選好的住宿。收藏、行前清單、費用和訂房註記只存在這個瀏覽器。之後的修改不會同步。</p>
    <input id="share-url" aria-label="行程連結" readonly value="${esc(url)}">
    <button id="copy" class="primary wide-action">${icon('copy')}複製行程連結</button>
    ${navigator.share?'<button id="send" class="sub-action">分享給旅伴</button>':''}
    <p class="note">任何取得連結的人都能讀取這份行程，請只傳給信任的人。</p>`)
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(url)}
    catch{
      $('share-url').select()
      if(!document.execCommand('copy')){$('copy').textContent='請手動複製上方連結';return}
    }
    $('copy').innerHTML=icon('check')+'已複製連結'
  }
  if($('send'))$('send').onclick=()=>navigator.share({title:'環島日和｜我的五天行程',url}).catch(()=>{})
}
function contract(){
  if(document.body.classList.contains('expanded'))document.querySelector('[data-action="expand"]').click()
}
function handle(action,el){
  const index=Number(el.closest('li')?.dataset.index)
  const {id,when}=el.dataset
  const i=when==null?active:+when
  switch(action){
    case 'original':location.hash='';break
    case 'home':contract();select(-1);break
    case 'itinerary':contract();select(view?active:-1);break
    case 'return-day':modal.close();contract();select(i);break
    case 'settings':case 'settings-start':case 'settings-dir':case 'settings-mode':settings(false,action.split('-')[1]);break
    case 'day-mode':settings(true);break
    case 'edit':
      if(active<0)select(0,true)
      else {editing=!editing; render(false)}
      break
    case 'move':movePoint(index-1);break
    case 'remove': case 'up': case 'down': {
      const t=copyTrip(trip)
      const list=t.days[active].via
      const [id]=list.splice(index-1,1)
      if(action!=='remove')list.splice(index-1+(action==='up'?-1:1),0,id)
      commit(t,action==='remove'?'已移除'+get(id).name:'')
      break
    }
    case 'undo': {
      if(undo){const previous=undo;commit(previous,'已復原上次修改');undo=null;render(false)}
      break
    }
    case 'close':modal.close();break
    case 'add':case 'sights':explore('sights',i);break
    case 'nearby':explore('sights',i,id);break
    case 'stays':explore('stays',i,id&&id!==days[i]?.stay?id:'route');break
    case 'services':servicePicker();break
    case 'nights':nightList();break
    case 'bed-info':showPoint(i,id);break
    case 'anchor':changeOptions({scope:id,town:'',q:'',saved:false});break
    case 'saved':changeOptions({saved:!view.saved,scope:'route',town:'',filter:'',features:[],q:''});break
    case 'reset':explore(view.type);break
    case 'all':changeOptions({saved:false,scope:'all',town:'',filter:'',features:[],q:''});break
    case 'prev-page':case 'next-page':changeOptions({page:view.page+(action==='prev-page'?-1:1)});break
    case 'detail-point':showPoint(active,id);break
    case 'bookmark':toggleBookmark(el);break
    case 'include':case 'add-far':addVisit(id,action==='add-far');break
    case 'choose-stay':case 'confirm-stay':chooseStay(id,action==='confirm-stay');break
    case 'drop-stay':dropStay(el.dataset.night==null?active:+el.dataset.night);break
    case 'overnight':changeArrival();break
    case 'point':showPoint(active,days[active].stops[index]);break
    case 'checklist':checklist();break
    case 'share':share();break
    case 'plus':atlas.zoom(1);break
    case 'minus':atlas.zoom(-1);break
    case 'fit':atlas.fit();break
    case 'streets':atlas.toggleStreets();break
    case 'expand':{
      const full=document.body.classList.toggle('expanded')
      el.innerHTML=icon(full?'minimize-2':'maximize-2')
      el.title=full?'收合地圖':'全螢幕地圖';el.setAttribute('aria-label',el.title)
      atlas.resize()
      break
    }
    case 'sources':
      popup('圖資與行程說明',`<div class="credits">
      <p>汽車範例依 OSRM 道路資料估算。虛線表示站點間示意或鐵路站序，無法判斷即時管制、道路通行權或車班。公里數與移動時間僅供分配天數。</p>
      <p>地形採 ${link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md','Mapzen Terrain Tiles')}（USGS、NOAA）。公路、街區概圖和補充景點座標採 ${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}，ODbL。由 ${link('https://download.geofabrik.de/asia/taiwan.html','Geofabrik')} 台灣資料簡化，公路範例採 OSRM。</p>
      <p>2026 年交通部觀光署${link('https://data.gov.tw/dataset/7777','景點資料庫')}、${link('https://data.gov.tw/dataset/7780','旅館民宿中文資料')}和${link('https://data.gov.tw/dataset/73280','英文資料')}、國營臺灣鐵路股份有限公司${link('https://data.gov.tw/dataset/33425','台鐵車站基本資料集')}，依${link('https://data.gov.tw/license','政府資料開放授權條款第 1 版')}篩選整理。</p>
      <p>2026 年 12 月整理台灣本島 ${directory.records.sights.length.toLocaleString('en-US')} 個景點與車站、${directory.records.stays.length} 間旅宿候選。部分旅宿座標另核對${link('https://data.taipei/dataset/detail?id=b7c8e724-1e98-45ee-a0bd-f3840623ed97','臺北市門牌資料')}及${link('https://newtaipei.travel/zh-tw/accommodation/detail/302717','新北市觀光旅遊網')}。</p>
      <p>青旅依名稱、簡介或房型篩選，分類由本站整理，未涵蓋所有青旅。設施以登錄為準，未列出不代表沒有。床位、房價及開放時間請另向業者確認。</p>
      <p>收藏、住宿金額及訂房註記只存在目前瀏覽器。切換街道圖時才會向 OpenStreetMap 載入當下地區的圖磚。</p>
      ${link('https://github.com/gary1033/taiwan-loop#景點照片','景點照片作者與授權 ↗')}${link('https://github.com/gary1033/taiwan-loop','網站原始碼與估算方式 ↗')}
      </div>`);break
  }
}
async function start(){
  document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,20))
  const data=await Promise.all(['spots','roads','stations','catalog','hostels','extra'].map(async name=>{
    const res=await fetch('assets/'+name+'.json')
    if(!res.ok)throw Error(name)
    return res.json()
  }))
  setup(...data)
  directory=buildIndex()
  loadTrip()
  atlas=new Atlas(i=>select(i),showPoint,notify,chooseCity)
  render()
  function highlight(event){
    const id=event.target.closest('.candidate')?.dataset.result
    for(const pin of document.querySelectorAll('.index-pin'))pin.classList.toggle('highlight',pin.dataset.pin===id)
  }
  panel.addEventListener('pointerover',highlight)
  panel.addEventListener('pointerleave',highlight)
  panel.addEventListener('focusin',highlight)
  document.addEventListener('click',e=>{
    const el=e.target.closest('button')
    if(!el||el.disabled)return
    if(el.dataset.day!=null){
      modal.close()
      const to=+el.dataset.day
      if(view&&to>=0){
        active=to
        const keep=view.scope!=='route'&&!get(view.scope)
        changeOptions({scope:keep?view.scope:'route',town:keep?view.town:'',added:new Set()})
      }else select(to,editing)
    } else if(el.dataset.action)handle(el.dataset.action,el)
  })
  modal.addEventListener('click',e=>{
    if(e.target!==modal)return
    const box=modal.getBoundingClientRect()
    if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)modal.close()
  })
  window.addEventListener('hashchange',()=>{loadTrip();undo=null;modal.close();select(-1)})
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!modal.open&&document.body.classList.contains('expanded'))document.querySelector('[data-action="expand"]').click()
  })
}
start().catch(err=>{
  console.error(err)
  panel.innerHTML='<div class="loading">載入行程時發生問題，請重新整理。<button onclick="location.reload()">重新載入</button></div>'
})
