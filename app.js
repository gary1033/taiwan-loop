import {dishPicker,openDishes,mealField,menuDetail,restNote} from './food-ui.js'
import {calendarFields,scheduleFooter,bindSchedule} from './schedule.js'
import {durationText,rangeText,mealLabels,setMeal,removeMeal,maxVisits,maxDays,weeklyRest} from './calendar.js'
import {Atlas} from './atlas.js'
import {modes,cityNames,defaults,setup,get,plan,describe,describeDay,valid,navigation,distance,decode,encode,restore,resizeManual} from './planner.js'
import {buildIndex,search,browse,insertion,counties} from './discover.js'
import {pageSize,explorerPanel,summary,resultList,pointInfo,guideDetail,facilityForm} from './explorer.js'
import {esc,icon,btn,link,dateText,routeTitle,dayBadge,metric,routeDistance,trim} from './ui.js'
import {nightKey,nightPanel,totals} from './nights.js'
import {quoteTotal,rooms} from './party.js'
import {editParty} from './party-ui.js'
import {foodFive,foodWeek} from './sample.js'
import {openFiles} from './files-ui.js'
import {createCloud} from './cloud-ui.js'
import {localProjects,mountProjects} from './projects.js'
import {customized} from './reschedule.js'
import {onDate,setTime,timeText} from './timing.js'
import {editTimes,timingLink,dayCaption,dayClock,stopClock,candidateClock,plannedClock,levelText} from './timing-ui.js'

const $=id=>document.getElementById(id)
const panel=$('panel'), modal=$('modal')
const duration=n=>n===0?'在地停留':(n>=60?Math.floor(n/60)+' 小時':'')+(n%60?' '+n%60+' 分':'')
const chip=(a,i,t)=>`<button data-action="${a}">${icon(i,17)}${t}${icon('chevron-down',14)}</button>`
const modeName=()=>trip.days.every(d=>d.mode===trip.mode)?modes[trip.mode].label:'混搭'
const roadURL='https://168.thb.gov.tw/thb168'
const trainURL='https://tip.railway.gov.tw/tra-tip-web/tip/tip001/tip112/querybytime'
const examples=new Map([
  ['#food-five',{make:foodFive,label:'五天美食範例 · 10 個美食地點與 4 晚住宿候選，尚未訂房。'}],
  ['#food-week',{make:foodWeek,label:'七天美食範例 · 12 間店與 6 晚住宿候選，尚未訂房。'}]
])
const safeRead=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
const safeWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
const copyTrip=t=>JSON.parse(JSON.stringify(t))
let trip,days,atlas,active=-1,editing=false,undo=null,toastTimeout,shared=false,saveFailed=false
let directory,view=null,cloud
const store=localProjects(safeRead,safeWrite)
let projects,localId=history.state?.local||'',localName=''
const atLibrary=()=>document.body.classList.contains('in-projects')
const projectName=()=>cloud?.name||(!shared&&localName)||''
const privateKey=key=>{
  const account=cloud?.identity
  return account?key+'.'+account.uid+'.'+account.id:localId?key+'.'+localId:key
}
const favoriteKey='taiwan-loop.favorites.1'
const favorites=new Set([safeRead(favoriteKey,[])].flat().filter(id=>typeof id==='string'))
const checks=['確認沿途天氣與海岸風浪','查看蘇花、南迴路況或台鐵班次','確認住宿及入住時間','確認車況、票券和轉乘時間','帶齊證件、健保卡及常用藥','準備飲水、防曬、雨具與行動電源','把行程連結傳給同行旅伴']
function notify(message){
  clearTimeout(toastTimeout)
  $('toast').textContent=message
  $('toast').classList.add('on')
  toastTimeout=setTimeout(()=>$('toast').classList.remove('on'),3600)
}
function loadTrip(){
  saveFailed=false
  clearTimeout(toastTimeout)
  $('toast').classList.remove('on')
  const saved=store.load(localId)
  localName=saved?.name||''
  const sample=examples.get(location.hash)
  const hasLink=sample||location.hash.startsWith('#trip=')
  const incoming=sample?restore(sample.make()):hasLink?decode(location.hash.slice(6)):null
  if(hasLink&&!incoming)notify('這個分享連結不完整，已載入本機行程。')
  shared=!!incoming
  const source=incoming??saved
  if(source?.missing)notify('有美食或旅宿已不在清單，其餘行程已保留，請再核對。')
  trip=source?.trip??plan({...defaults})
}
function commit(t,msg,redraw=true){
  if(!valid(t)){notify('這次變更無法套用，請檢查停靠點。');return}
  undo=trip
  trip=t
  if(shared)history.replaceState(history.state,'','#trip='+encode(trip))
  const ok=shared||(cloud?.active?cloud.edit(trip):store.save(localId,trip))
  saveFailed=!ok
  render(redraw)
  if(!ok)notify('瀏覽器未能儲存，請用「儲存 / PDF」下載備份。')
  else if(msg)notify(msg)
}
function foodSummary(day){
  const foods=day.stops.map(get).filter(p=>p.food)
  if(!foods.length)return ''
  const labels=foods.map(p=>(day.meals[p.id]?mealLabels[day.meals[p.id]]+' · ':'')+p.name)
  const check=day.schedule.rows.some(r=>weeklyRest(get(r.id),onDate(day.date,r.begin)))?'<em class="rest-alert">留意公休</em>':''
  return `<span class="day-meals" title="${esc(labels.join('、'))}">${icon('utensils',14)}<span>${esc(labels[0])}</span>${foods.length>1?'<em>另 '+(foods.length-1)+' 間</em>':''}${check}</span>`
}
function overview(){
  const total=days.reduce((n,d)=>n+d.km,0)
  const count=new Set(days.flatMap(d=>d.stops)).size
  const round=trip.end===-1||trip.start===trip.end
  const direction=trip.dir===1?'順時針':'逆時針'
  const title=projectName()||(round?'台灣環島地圖':'台灣旅行地圖')
  const nights=days.length-1
  const party=rooms(trip.people,trip.room)
  const period=rangeText(trip.date,days.length)
  panel.innerHTML=`<section class="hero">
    <h1 title="${esc(title)}">${esc(title)}</h1>
    <div class="summary${days.length>=100?' long-summary':''}"><span><button class="set-duration" data-action="settings-duration" aria-label="更改旅行天數和日期">${icon('calendar-days',16)}${durationText(days.length)}${icon('chevron-down',13)}</button></span><span>${icon('route',16)}${routeDistance(total,true)}</span><span>${icon('map-pin',16)}${count} 站</span></div>
  </section>
  <div class="choices">
    ${chip('settings-start','map-pin',trip.start<0?'出發地':cityNames[trip.start]+'出發')}
    ${trip.manual?chip('settings-end','flag',trip.end===-2?'終點':trip.end<0?'回出發地':cityNames[trip.end]):chip('settings-dir',trip.dir===1?'rotate-cw':'rotate-ccw',direction)}
    ${chip('settings-mode',modeName()==='混搭'?'route':modes[trip.mode].icon,modeName())}
  </div>
  <div class="trip-tools">
    <button data-action="party" class="party-button" aria-label="設定同行人數與住宿房型，現在 ${party.people} 人">${icon('users-round',18)}${party.people} 人同行${nights?`<span>· ${party.count} ${party.unit}</span>`:''}${icon('chevron-down',14)}</button>
    <button data-action="cloud" class="sync-button">${icon('cloud',18)}<span data-cloud-label>雲端共編</span></button>
  </div>
  <div class="panel-title">
    <div class="date-title">${trip.date?'':'<h2>每日行程</h2>'}<button data-action="settings-date" class="date-shortcut">${icon('calendar-days',15)}${period}</button></div>
    <div>${undo?btn('undo','復原上次修改','undo-2'):''}<button class="edit-link" data-action="settings">${icon('sliders-horizontal',17)}行程設定</button></div>
  </div>
  ${!shared&&!trip.manual&&!customized(trip)?`<button class="clear-default" data-action="clear-default">${icon('list-plus',17)}清除預設路線，自己排</button>`:''}
  ${count?timingLink(days):`<div class="blank-intro"><div class="first-target"><strong>加入第一站</strong>
    ${nights?`<select id="first-day" aria-label="選擇加入地點的日期">${days.map(d=>`<option value="${d.i}">第 ${d.i+1} 天 ${dateText(d.date)}</option>`).join('')}</select>`:''}</div>
    <div><button data-action="sights" data-when="0">${icon('compass',17)}挑景點</button>
    <button data-action="foods" data-when="0">${icon('utensils',17)}找美食</button>
    ${nights?`<button data-action="stays" data-when="0">${icon('bed-double',17)}選住宿</button>`:''}</div></div>`}
  <div class="day-list">
  ${days.map(d=>!d.stops.length?`<button class="day-row empty-day" data-day="${d.i}" aria-label="第 ${d.i+1} 天，尚未安排，新增地點">
      ${dayBadge(d)}<span>${dateText(d.date)||'尚未安排'}</span>${icon('plus',20)}新增地點</button>`:
    `<button class="day-row" data-day="${d.i}" aria-label="第 ${d.i+1} 天，${esc(get(d.from).city)}到${esc(get(d.to).city)}，${timeText(d.schedule.start)} 出發，約 ${timeText(d.schedule.finish)} 結束，${levelText(d.schedule)}，查看或編輯行程">
      <img alt="" src="assets/${d.photo}.jpg">
      <span class="day-copy">
        <span class="day-name">${dayBadge(d)} <strong>${routeTitle(d)}</strong></span>
        ${dayCaption(d)}
        <span class="day-stats">${d.date?'<span class="travel-date">'+dateText(d.date)+'</span><i></i>':''}<span>${icon(modes[d.mode].icon,16)}${routeDistance(d.km)}</span><i></i><span>${d.min?'移動 ':''}${duration(d.min)}</span></span>
        ${foodSummary(d)}
        ${d.stay?`<span class="stay-name">${icon('bed-double',14)}${esc(trim(get(d.stay).name,13))}</span>`:''}
      </span>
      ${icon('chevron-right',20)}
    </button>`).join('')}
  </div>
  <div class="overview-buttons">${trip.manual?`<button data-action="add-day" class="edit-all" ${days.length>=maxDays?'disabled':''}>${icon('plus')}增加一天</button>`:`<button data-action="edit" class="edit-all">${icon('pencil-line')}編排行程</button>`}
  ${!count?`<button data-action="time" data-when="-1" class="edit-all">${icon('clock-3')}時間設定</button>`:nights?`<button data-action="nights" class="edit-all">${icon('bed-double')}住宿 ${days.filter(d=>d.stay).length}/${nights} 晚</button>`:`<button data-action="foods" class="edit-all">${icon('utensils')}挑選美食</button>`}</div>
  ${days.some(d=>d.min>480||d.mode==='bike'&&d.km>100)?'<p class="mode-note">部分天數移動時間較長，可增加天數或分段搭火車。</p>':''}
  ${shared||trip.manual?'':`<div class="example-links">${icon('utensils',16)}美食範例
    <a href="#food-five" class="example-link" aria-label="試看五天美食行程">5 天 4 夜${icon('chevron-right',15)}</a>
    <a href="#food-week" class="example-link" aria-label="試看七天美食行程">7 天 6 夜${icon('chevron-right',15)}</a></div>`}`
  if($('first-day'))$('first-day').onchange=e=>{
    for(const b of panel.querySelectorAll('.blank-intro button')){
      b.dataset.when=e.target.value
      b.disabled=b.dataset.action==='stays'&&days[+e.target.value].last
    }
  }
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
      <div>${undo?btn('undo','復原上次修改','undo-2'):''}<button class="edit-link" data-action="edit">${icon(editing?'check':'pencil-line',16)}${editing?'完成編輯':'編輯行程'}</button></div>
    </div>
    <div class="day-heading">${dayBadge(d)}<h2>${routeTitle(d)}</h2><small>${dateText(d.date)}</small></div>
    <div class="day-facts">${chip('day-mode',mode.icon,mode.label)}<span>${routeDistance(d.km,true)}</span><span>${d.schedule.total?'共 ':''}${duration(d.schedule.total)}</span></div>
    ${d.stops.length?dayClock(d,days[active-1]):'<p class="empty-hint">還沒有地點，從下方加入第一站。</p>'}
    ${editing?'<div class="editing-hint">用上下箭頭調整順序，或把景點和美食移到其他天。</div>':''}
    <ol class="timeline" style="--accent:${d.color}">
    ${d.stops.map((id,j)=>{
      const p=get(id), count=trip.days[active].via.length
      const end=j===d.stops.length-1, intermediate=j>=d.offset&&j<d.offset+count, arrival=!trip.manual&&j===count+1
      const label=intermediate?'':p.hostel&&d.stay===id?'住宿':!j&&d.offset?'出發':end?(d.last?'終點':p.hostel?'住宿':'抵達點'):''
      const tools=intermediate&&editing?`<div class="row-tools">
        ${btn('up','往前移','arrow-up',j===d.offset?'disabled':'')}${btn('down','往後移','arrow-down',j===count+d.offset-1?'disabled':'')}
        ${days.length>1?'<button class="move" data-action="move">換天</button>':''}${btn('remove','移除此站','trash-2')}
      </div>`:''
      return `<li data-index="${j}"><b>${j+1}</b><div>
        <button class="spot" data-action="point"><strong>${esc(p.name)}</strong>${label?'<small>'+label+'</small>':''}</button>
        ${stopClock(d,j)}
        ${p.food?`<div class="planned-food">${mealField(id,d.meals[id],true)}<span>${p.dishes.map(esc).join('、')}</span></div>${restNote(p,onDate(d.date,d.schedule.rows[j].begin))}`:''}
        ${!editing&&p.note?'<p>'+esc(p.note)+'</p>':''}
        ${p.hostel?`<p>${esc(p.area+p.street)}</p>${end&&d.stay===id?`<button class="stay-demand" data-action="nights">${d.group.people} 人 · ${d.group.summary}　分房</button>`:''}`:''}
        ${tools}
        <div class="stop-actions">
          ${!editing?`<button data-action="nearby" data-id="${esc(id)}">${icon('compass',15)}附近景點</button>`:''}
          ${!editing?`<button data-action="foods" data-id="${esc(id)}">${icon('utensils',15)}附近美食</button>`:''}
          ${arrival&&!d.last?`<button data-action="overnight">${icon('flag',14)}更換抵達點</button>`:''}
          ${end&&p.hostel&&d.stay===id?'<button data-action="drop-stay">移除住宿</button>':''}
        </div>
        </div>${!editing||!intermediate?btn('point',p.hostel?'住宿資訊':p.food?'美食資訊':'景點資訊','chevron-right'):''}</li>`
    }).join('')}
    </ol>
    <div class="overview-buttons day-add">
      <button class="edit-all add" data-action="add" ${isFull()?'disabled':''}>${icon('plus',16)}${isFull()?'已達上限':'挑選景點'}</button>
      <button class="edit-all add" data-action="foods" ${isFull()?'disabled':''}>${icon('utensils',16)}挑選美食</button>
      ${!d.last?`<button class="edit-all add" data-action="stays">${icon('bed-double',16)}${d.stay?'更換青旅':'挑選青旅'}</button>`:''}</div>
    ${d.stay?'<p class="mode-note">已排入住宿，請另向業者確認訂房。</p>':''}
    <div class="nav-links">${navLinks.join('')}</div>
    <p class="mode-note">${mode.hint} 抵達時刻已計入自訂停留、用餐和等候，請另留塞車、停車與排隊時間。${link(d.mode==='rail'?trainURL:roadURL,d.mode==='rail'?'查詢台鐵班次':'查詢即時路況')}</p>
    <div class="pager"><button data-day="${active-1}" ${!active?'disabled':''}>${icon('chevron-left')}前一天</button>
    <button data-day="${active+1}" ${d.last?'disabled':''}>下一天${icon('chevron-right')}</button></div>`
}
function drawDays(night){
  const box=$('days')
  const entries=night?days.slice(0,-1):days
  const name=d=>night?'第 '+(d.i+1)+' 晚':'Day '+(d.i+1)
  // Night labels also need room for a checkmark when a hostel is selected.
  const long=entries.length>5||(night&&entries.length>=4)
  const buttons=entries.map(d=>`<button style="--accent:${d.color}" data-day="${d.i}" aria-pressed="${active===d.i}" title="${name(d)} ${dateText(d.date)} ${esc(get(d.to)?.name||'尚未安排')}">${night&&d.stay?icon('check',13):'<i></i>'}${name(d)}</button>`).join('')
  const all=`<button data-day="-1" aria-pressed="${active===-1}">${icon('map',16)}全程</button>`
  box.classList.toggle('many-days',long)
  box.classList.toggle('triple-days',entries.length>=100)
  if(!long){box.innerHTML=all+buttons;return}
  const options=entries.map(d=>`<option value="${d.i}" ${d.i===active?'selected':''}>${name(d)}　${dateText(d.date)} ${esc(get(d.from)?.city||'尚未安排')}${d.to?' → '+esc(get(d.to).city):''}</option>`).join('')
  box.innerHTML=all+`<div class="day-rail">${buttons}</div><label class="day-jump">${icon('calendar-days',17)}${icon('chevron-down',12)}
    <select aria-label="快速跳到指定${night?'晚':'天'}" id="jump-day"><option value="" disabled ${active<0?'selected':''}>選擇日期</option>${options}</select></label>`
  const rail=box.querySelector('.day-rail')
  const button=rail.querySelector('[aria-pressed=true]')
  if(button)rail.scrollLeft=button.offsetLeft+(button.offsetWidth-rail.clientWidth)/2
  $('jump-day').onchange=e=>rail.querySelector('[data-day="'+e.target.value+'"]')?.click()
}
function render(refit=true){
  days=describe(trip)
  const scroll=panel.scrollTop
  const night=view?.type==='stays'
  document.body.classList.toggle('discovering',!!view)
  document.body.classList.toggle('lodging',night)
  document.body.classList.toggle('dining',view?.type==='foods')
  const staysTab=document.querySelector('.sections [data-action=stays]')
  staysTab.disabled=days.length===1
  staysTab.title=staysTab.disabled?'一日遊沒有住宿，可在行程設定增加天數':'挑選青年旅舍'
  for(const item of document.querySelectorAll('.sections button')){
    item.setAttribute('aria-pressed',item.dataset.action===(view?.type??'itinerary'))
  }
  panel.classList.toggle('detail',active>=0&&!view)
  panel.classList.toggle('explore',!!view)
  panel.setAttribute('aria-label',view?(night?'挑選住宿':view.type==='foods'?'挑選美食':'挑選景點'):'我的行程')
  drawDays(night)
  if(view)showBrowser(refit)
  else{
    if(active<0)overview()
    else detail()
    atlas.show(days,active,refit)
  }
  if(shared){
    const note=examples.get(location.hash)?.label??'這是分享副本，修改只會更新網址。可用「儲存 / PDF」另存版本。'
    panel.insertAdjacentHTML('afterbegin',`<div class="shared-note">${note}<div><button data-action="save-copy">存為我的行程</button><button data-action="original">回我的行程</button></div></div>`)
  }
  if(cloud?.active)panel.insertAdjacentHTML('afterbegin',`<button id="cloud-bar" data-action="cloud">${icon('cloud',17)}<b></b><span></span></button>`)
  cloud?.publish()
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
function settings(onlyDay=false,focus='',first=false){
  const mode=onlyDay?days[active].mode:trip.mode
  popup(onlyDay?'第 '+(active+1)+' 天的交通方式':first?'設定日期與路線':'行程設定',`
  <form id="settings">
  ${first?'<p class="project-summary">'+esc(projectName())+' · '+(trip.people??1)+' 人同行</p>':''}
  ${onlyDay?'':calendarFields(trip)}
  ${onlyDay?'':`<div class="field-grid">
   <label>出發地<select name="start">${trip.manual?'<option value="-1">不指定</option>':''}${cityOptions(trip.start)}</select></label>
   <label>終點<select name="end">${trip.manual?'<option value="-2">不指定</option>':''}<option value="-1" ${trip.end===-1?'selected':''}>回到出發地</option>${cityOptions(trip.end)}</select></label>
  </div>
  ${trip.manual?'<input type="hidden" name="dir" value="1">':`<fieldset><legend>環島方向</legend><div class="directions">
    <label><input type="radio" name="dir" value="1" ${trip.dir===1?'checked':''}>${icon('rotate-cw')}順時針</label>
    <label><input type="radio" name="dir" value="-1" ${trip.dir===-1?'checked':''}>${icon('rotate-ccw')}逆時針</label>
  </div></fieldset>`}`}
  <fieldset><legend>${onlyDay?'':'主要'}交通方式</legend>${modeOptions(mode)}</fieldset>
  <p id="hint">${modes[mode].hint}</p>
  ${onlyDay?'':scheduleFooter}
  <button type="submit" class="primary wide-action">${onlyDay?'套用至當天':'套用設定'}</button></form>`)
  const form=$('settings')
  if(onlyDay){
    form.onchange=()=>{$('hint').textContent=modes[form.elements.mode.value].hint}
    form.onsubmit=e=>{
      e.preventDefault()
      const t=copyTrip(trip)
      t.days[active].mode=form.elements.mode.value
      modal.close()
      commit(t,'已更新當天的交通方式')
    }
    return
  }
  modal.classList.add('schedule-modal')
  bindSchedule(form,trip,(value,replan,resized)=>{
    modal.close()
    active=-1;editing=false;view=null;panel.scrollTop=0
    commit(value,trip.manual?'設定已儲存':replan?'已重新規劃 '+value.days.length+' 天行程':resized?'已調整天數，請核對各站和住宿日期':'設定已儲存')
  })
  if(focus)form.querySelector('[name='+focus+']'+(['dir','mode'].includes(focus)?':checked':''))?.focus({preventScroll:true})
}
function isFull(i=active){return trip.days[i].via.length>=maxVisits}
function present(d,id){
  const item=directory.byId.get(id)
  return d.stops.some(stop=>directory.byId.get(stop)===item)
}
function showPoint(i,id){
  const p=get(id),day=days[i]
  if(!p||!day)return
  const listed=present(day,id)
  const adding=view&&!listed&&(p.hostel||!isFull(i))
  function preview(slot=0){
    const value={...trip,days:trip.days.slice()}
    const target=value.days[i]=copyTrip(trip.days[i])
    let j
    if(p.hostel){
      target.stay=id
      j=target.via.length+day.offset+Number(!!target.to)
    }else{
      const {index}=insertion(day,id,slot)
      target.via.splice(index,0,id)
      j=index+day.offset
    }
    const projected=describeDay(value,i)
    return {html:candidateClock(projected,j),date:onDate(day.date,projected.schedule.rows[j].begin)}
  }
  const projected=adding?preview():null
  const row=day.schedule.rows.find(r=>r.id===id)
  const date=projected?.date??onDate(day.date,row?.begin)
  const info=pointInfo(p,{...day,date},directory.byId.get(id),favorites,view,isFull(i),listed)
  popup(esc(p.name),info,'place-modal')
  if(projected)modal.querySelector('.point-area')?.insertAdjacentHTML('afterend','<div id="extra-time">'+projected.html+'</div>')
  else if(row)modal.querySelector('.point-area')?.insertAdjacentHTML('afterend',plannedClock(day,row))
  if(p.guide)guideDetail(p,$('guide-detail'))
  if(p.food&&$('menu-detail'))menuDetail(p,$('menu-detail'),date)
  if(p.food&&$('meal-slot'))$('meal-slot').onchange=e=>{
    const {after}=insertion(day,id,+e.target.value)
    modal.querySelector('.insert-hint').textContent=after?'預計排在'+get(after).name+'之後，可再調整。':'將成為當天的第一站。'
    if($('extra-time')){
      const result=preview(+e.target.value)
      $('extra-time').innerHTML=result.html
      modal.querySelector('.rest-day')?.remove()
      modal.querySelector('.food-feature')?.insertAdjacentHTML('afterend',restNote(p,result.date))
      if($('menu-detail'))menuDetail(p,$('menu-detail'),result.date)
    }
  }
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
  if(night&&days.length===1){notify('一日遊沒有過夜。可在行程設定增加天數。');return}
  if(i<0||night&&i>=days.length-1){
    const open=night?days.find(d=>!d.last&&!d.stay):days[0]
    i=open?.i??0
  }
  modal.close()
  contract()
  active=i
  editing=false
  view={type,scope,town,dish:'',filter:'',features:[],q:'',page:0,saved:false,added:new Set()}
  render()
  panel.scrollTop=0
}
function showBrowser(refit){
  const d=days[active]
  if(get(view.scope)&&!d.stops.includes(view.scope))view.scope='route'
  if(view.scope==='route'&&!(view.type==='stays'?d.base:d.stops.length))view.scope='all'
  panel.innerHTML=explorerPanel(d,days,view,directory,undo)
  const field=$('find')
  field.oninput=()=>{
    view.q=field.value
    view.dish=''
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
  if(['scope','town','saved','filter'].some(key=>Object.hasOwn(options,key)))view.dish=''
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
  if($('dish-choices')){
    const group=view.dish?search(directory,d,{...view,dish:''},favorites):rows
    $('dish-choices').innerHTML=dishPicker(group,view,d)
  }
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
function addVisit(id,confirmed=false,slot=0){
  const d=days[active],p=get(id)
  if(!p||p.hostel||isFull()||present(d,id))return
  const {index,after,extra}=insertion(d,id,slot)
  if(extra>45&&!confirmed){
    const alternative=days.filter(day=>day.i!==active&&!isFull(day.i)&&!present(day,id))
      .map(day=>({day,...insertion(day,id,slot)}))
      .filter(other=>other.extra+10<extra).sort((a,b)=>a.extra-b.extra)[0]
    const best=alternative?.day
    const offer=best?`<div class="other-day">
        <b>${dayBadge(best)} ${dateText(best.date)} ${routeTitle(best)}</b>
        <p>排在${esc(get(alternative.after).name)}之後，估計多繞 ${metric(alternative.extra)}。</p>
        ${restNote(p,best.date)}
        <button class="primary wide-action" data-action="add-nearer" data-when="${best.i}" data-slot="${slot}" data-id="${esc(id)}">改加到第 ${best.i+1} 天${slot?' · '+mealLabels[slot]:''}</button>
      </div>`:''
    return popup('這一站離原路線較遠',`<p>${esc(p.name)}排在第 ${active+1} 天會多繞約 ${metric(extra)}。距離依直線估算，請再確認實際路線。</p>
      ${offer}
      <button class="${best?'sub-action':'primary wide-action'}" data-action="add-far" data-slot="${slot}" data-id="${esc(id)}">仍加入第 ${active+1} 天</button>
      <button class="sub-action" data-action="close">繼續挑選</button>`)
  }
  const t=copyTrip(trip)
  t.days[active].via.splice(index,0,id)
  if(p.food)setMeal(t.days[active],id,slot)
  view.added.add(id)
  modal.close()
  commit(t,after?'已排在'+trim(get(after).name,9)+'之後，可至行程調序':'已加入第 '+(active+1)+' 天的第一站')
}
function chooseStay(id,confirmed=false){
  const d=days[active],p=get(id)
  if(!p?.hostel||d.last||d.stay===id)return
  const km=d.base?distance(d.base,id):0
  if(!confirmed&&(d.stay||km>15)){
    const message=d.stay?'將取代原選的'+esc(get(d.stay).name)+'。':''
    return popup('確認第 '+(d.i+1)+' 晚住宿',`<p>${esc(p.name)}${d.base?'距'+esc(get(d.base).name)+'直線 '+metric(km):''}。${message}隔天從這裡出發，不會送出訂房。</p>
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
  commit(t,t.manual?'已移除住宿':'已移除住宿，隔天從'+trim(get(t.days[i].to).name,12)+'出發')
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
    setTime(t.days[active],t.days[active].to,null)
    t.days[active].to=id
    modal.close()
    commit(t,current.stay?'已更新抵達點，保留原住宿':'已更新抵達點和隔天出發點')
  }
  update()
}
function movePoint(index){
  popup('移動到其他天',`<p>${esc(get(trip.days[active].via[index]).name)}</p><div id="move-list">${days.map(d=>d.i===active?'':`<button data-dest="${d.i}" ${isFull(d.i)||present(d,trip.days[active].via[index])?'disabled':''}>${dayBadge(d)} <span>${routeTitle(d)}</span>${d.date?'<small>'+dateText(d.date)+'</small>':''}</button>`).join('')}</div>`)
  $('move-list').onclick=e=>{
    const target=e.target.closest('[data-dest]')
    if(!target)return
    const t=copyTrip(trip),i=+target.dataset.dest
    const [id]=t.days[active].via.splice(index,1)
    const slot=t.days[active].meals?.[id]??0
    const time=t.days[active].times?.[id]
    if(time){
      setTime(t.days[active],id,null)
      setTime(t.days[i],id,time)
    }
    removeMeal(t.days[active],id)
    t.days[i].via.splice(insertion(days[i],id,slot).index,0,id)
    if(slot)setMeal(t.days[i],id,slot)
    modal.close()
    commit(t,'地點已移到第 '+(i+1)+' 天')
  }
}
function nightList(){
  popup('住宿規劃 · '+(days.length-1)+' 晚',nightPanel(days,shared,(k,v)=>safeRead(privateKey(k),v),trip),'night-modal')
  const plan=$('night-plan')
  plan.onchange=e=>{
    const i=e.target.dataset.nightRoom
    if(i==null)return
    const top=modal.scrollTop
    const t=copyTrip(trip)
    if(e.target.value==='')delete t.days[i].room
    else t.days[i].room=Number(e.target.value)
    commit(t,'第 '+(+i+1)+' 晚已更新分房',false)
    nightList()
    modal.scrollTop=top
    modal.querySelector('[data-night-room="'+i+'"]').focus({preventScroll:true})
  }
  if(shared)return
  const money=n=>n.toLocaleString('zh-TW',{maximumFractionDigits:2})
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
      const basis=row.querySelector('.basis').value
      const quote=quoteTotal(cost,basis,d.group)
      row.querySelector('.night-quote').textContent=quote===null?'':'本晚 NT$ '+money(quote)+' · 每人約 NT$ '+money(quote/d.group.people)
      const record={booked,cost,basis}
      records.push({...record,group:d.group})
      if(event&&event.target.closest('.booking-note')&&row.contains(event.target)&&!safeWrite(privateKey(nightKey(d)),record)){
        $('storage-status').textContent='瀏覽器限制本機儲存，金額與註記無法保存。'
      }
    }
    if(invalid){
      $('night-sum').textContent='金額未儲存，請填 0 到 9,999,999 之間的整數。'
      return
    }
    const {count,cost,booked}=totals(records)
    $('night-sum').innerHTML=`<span>已訂 ${booked} / ${days.length-1} 晚</span><b>${count?'已填 '+count+' 晚 · NT$ '+money(cost):'尚未填寫金額'}</b>${count&&trip.people>1?`<strong>已填費用每人約 NT$ ${money(cost/trip.people)}</strong>`:''}`
  }
  plan.oninput=update
  update()
}
function checklist(){
  const key=privateKey('tw-packing')
  const ticked=new Set([safeRead(key,[])].flat().filter(Number.isInteger))
  const visibleChecks=checks.map((s,i)=>({s,i})).filter(({i})=>i!==2||days.length>1)
  popup('行前清單',`<div class="check-progress"></div><div id="todos">${visibleChecks.map(({s,i})=>`<label><input type="checkbox" value="${i}" ${ticked.has(i)?'checked':''}><span>${s}</span></label>`).join('')}</div>
    <div class="resources">${link(roadURL,'公路局路況 ↗')}${link(trainURL,'台鐵時刻 ↗')}${link('https://www.cwa.gov.tw/V8/C/W/County/index.html','天氣預報 ↗')}</div>
    ${days.length>1?`<button data-action="nights" class="sub-action">${icon('bed-double',17)}檢查 ${days.length-1} 晚住宿與費用</button>`:''}
    <p class="note">勾選紀錄只存在這個瀏覽器，不會隨行程連結分享。</p>`)
  function progress(){modal.querySelector('.check-progress').textContent='已完成 '+visibleChecks.filter(({i})=>ticked.has(i)).length+' / '+visibleChecks.length+' 項'}
  $('todos').onchange=e=>{
    const i=+e.target.value
    if(e.target.checked)ticked.add(i)
    else ticked.delete(i)
    safeWrite(key,[...ticked])
    progress()
  }
  progress()
}
function share(){
  const url=location.origin+location.pathname+'#trip='+encode(trip)
  popup('分享行程',`${cloud.owner?'<button class="file-cloud" data-team="people">'+icon('user-plus',18)+'取得共編邀請連結</button>':''}
    <p>以下是獨立副本，變更不會同步。包含同行人數、分房、日期、交通、站點和時間。私人費用、訂房註記、收藏和清單會留在本機。</p>
    <input id="share-url" aria-label="行程連結" readonly value="${esc(url)}">
    <button id="copy" class="primary wide-action">${icon('copy')}複製行程連結</button>
    ${navigator.share?'<button id="send" class="sub-action">分享給旅伴</button>':''}
    <button class="sub-action share-export" data-action="files">${icon('file-down')}下載 PDF 或儲存行程</button>
    <button class="sub-action" data-action="cloud">${icon('users-round')}雲端同步與小組共編</button>
    <p class="note">任何取得連結的人都能讀取這份行程，請只傳給信任的人。</p>`)
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(url)}
    catch{
      $('share-url').select()
      if(!document.execCommand('copy')){$('copy').textContent='請手動複製上方連結';return}
    }
    $('copy').innerHTML=icon('check')+'已複製連結'
  }
  if($('send'))$('send').onclick=()=>navigator.share({title:'環島日和｜我的旅行計畫',url}).catch(()=>{})
}
function contract(){
  if(document.body.classList.contains('expanded'))document.querySelector('[data-action="expand"]').click()
}
function editor(){
  const historyAction=atLibrary()&&!location.hash&&!history.state?'pushState':'replaceState'
  document.body.classList.remove('in-projects')
  if(!shared)history[historyAction]({local:localId,cloud:cloud.identity},'',location.pathname+location.search)
  $('projects').hidden=true
  contract()
  atlas.resize()
  select(-1)
}
function openLocal(id){
  if(id&&!store.load(id)){library();notify('找不到這份本機專案。');return}
  modal.close()
  cloud.detach()
  localId=id
  if(location.hash)history.replaceState(null,'',location.pathname+location.search)
  loadTrip()
  undo=null
  editor()
}
function library(){
  if(cloud.dirty){
    notify('有尚未同步的變更，請等候同步或先處理衝突。')
    cloud.open()
    return
  }
  if(saveFailed&&!atLibrary()){
    popup('尚未儲存行程','<p>瀏覽器沒有儲存這次的修改。請先下載備份，再回我的專案。</p><button class="primary wide-action" data-action="files">儲存 / PDF</button><button class="sub-action" data-action="discard">放棄未儲存修改，回我的專案</button>')
    return
  }
  modal.close()
  contract()
  cloud.detach()
  history.replaceState(null,'',location.pathname+location.search)
  document.body.classList.add('in-projects')
  $('projects').hidden=false
  localId=''
  localName=''
  shared=false
  undo=null
  trip=plan({...defaults})
  select(-1)
  modal.replaceChildren()
  $('projects').scrollTop=0
  $('projects').querySelector('h1').focus({preventScroll:true})
  projects.refresh()
}
function openPersonal(value,message){
  if(cloud?.dirty){notify('請先處理待同步的修改。');return false}
  const old=shared||cloud?.active?(store.load(localId)?.trip??plan({...defaults})):trip
  if(!store.save(localId,value))return false
  cloud?.detach()
  history.replaceState({local:localId},'',location.pathname+location.search)
  trip=value
  shared=false
  saveFailed=false
  undo=old
  modal.close()
  contract()
  select(-1)
  notify(message)
  return true
}
function handle(action,el){
  const index=Number(el.closest('li')?.dataset.index)
  const {id,when}=el.dataset
  const i=when==null?active:+when
  switch(action){
    case 'projects':library();break
    case 'discard':saveFailed=false;library();break
    case 'cloud':cloud.open();break
    case 'party':{
      const backToNights=modal.open&&!!$('night-plan')
      editParty(trip,popup,t=>{
        modal.close()
        commit(t,'已更新同行人數與住宿需求',false)
        if(backToNights)nightList()
      })
      break
    }
    case 'original':openLocal(localId);break
    case 'files':{
      const saved=store.load(localId)?.trip
      const stored=saveFailed?false:saved?encode(saved)===encode(trip):null
      openFiles({trip,days,shared,stored,popup,modal,cloud,
        load:t=>openPersonal(t,'已開啟行程，可復原上次修改')})
      break
    }
    case 'time':
      editTimes({trip,days,popup,scope:i,focus:el.dataset.focus,apply:value=>{
        modal.close()
        if(encode(value)===encode(trip))return
        commit(value,'已更新行程時間',false)
      }})
      break
    case 'copy-project':projects.copy(trip);break
    case 'save-copy':
      popup('存為我的行程',`<p>將這份 ${durationText(days.length)}的行程另存為本機專案，可與其他行程分開編輯。</p>
        <button class="primary wide-action" data-action="copy-project">${icon('plus')}另存為新專案</button>
        <button class="sub-action" data-action="confirm-copy">${store.load(localId)?'取代「'+esc(localName||'原有行程')+'」（可復原）':'直接存為本機行程'}</button>`)
      break
    case 'confirm-copy':{
      if(shared&&!openPersonal(trip,'已存為我的行程，可復原上次修改')){
        modal.close()
        notify('無法儲存，請用「儲存 / PDF」下載備份。')
      }
      break
    }
    case 'home':contract();select(-1);break
    case 'itinerary':contract();select(view?active:-1);break
    case 'return-day':modal.close();contract();select(i);break
    case 'add-day':{
      const t=resizeManual(trip,trip,days.length+1)
      if(t)commit(t,'已新增第 '+t.days.length+' 天')
      break
    }
    case 'settings':case 'settings-duration':case 'settings-date':case 'settings-start':case 'settings-end':case 'settings-dir':case 'settings-mode':settings(false,action.split('-')[1]);break
    case 'day-mode':settings(true);break
    case 'clear-default':
      popup('改成空白行程',`<p>清除這份行程的起訖地點和預設路線，保留日期、天數、交通方式與同行人數。${cloud.active?'共編旅伴也會看到變更。':''}可以復原上一步。</p>
        <button class="primary wide-action" data-action="confirm-blank">確認改成空白行程</button>
        <button class="sub-action" data-action="close">保留路線</button>`)
      break
    case 'confirm-blank':{
      if(shared||trip.manual||customized(trip))return
      const t={...trip,manual:true,start:-1,end:-2,dir:1,from:'',days:trip.days.map(d=>({mode:d.mode,to:'',via:[]}))}
      modal.close()
      commit(t,'已清除預設路線')
      break
    }
    case 'edit':
      if(active<0)select(0,true)
      else {editing=!editing; render(false)}
      break
    case 'move':movePoint(index-days[active].offset);break
    case 'remove': case 'up': case 'down': {
      const t=copyTrip(trip)
      const list=t.days[active].via
      const [id]=list.splice(index-days[active].offset,1)
      if(action==='remove'){
        removeMeal(t.days[active],id)
        setTime(t.days[active],id,null)
      }
      else list.splice(index-days[active].offset+(action==='up'?-1:1),0,id)
      commit(t,action==='remove'?'已移除'+get(id).name:'')
      break
    }
    case 'undo': {
      if(undo){
        const previous=undo
        if(previous.days.length!==days.length){
          active=-1;editing=false;view=null;panel.scrollTop=0
        }
        commit(previous,'已復原上次修改')
        undo=null
        render(false)
      }
      break
    }
    case 'close':modal.close();break
    case 'add':case 'sights':explore('sights',i);break
    case 'foods':explore('foods',i,id||'route');break
    case 'nearby':explore('sights',i,id);break
    case 'stays':explore('stays',i,id&&id!==days[i]?.stay?id:'route');break
    case 'services':servicePicker();break
    case 'nights':nightList();break
    case 'bed-info':showPoint(i,id);break
    case 'anchor':changeOptions({scope:id,town:'',q:'',saved:false});break
    case 'all-dishes':openDishes(search(directory,days[active],{...view,dish:''},favorites),view.dish,popup);break
    case 'dish':
      if(modal.open)modal.close()
      changeOptions({dish:view.dish===el.dataset.dish?'':el.dataset.dish})
      break
    case 'saved':changeOptions({saved:!view.saved,scope:'route',town:'',filter:'',features:[],q:''});break
    case 'reset':explore(view.type);break
    case 'all':changeOptions({saved:false,scope:'all',town:'',filter:'',features:[],q:''});break
    case 'prev-page':case 'next-page':changeOptions({page:view.page+(action==='prev-page'?-1:1)});break
    case 'detail-point':showPoint(active,id);break
    case 'bookmark':toggleBookmark(el);break
    case 'add-nearer':
      active=i
      view.added=new Set()
      addVisit(id,true,Number(el.dataset.slot))
      select(i)
      break
    case 'include':case 'add-far':addVisit(id,action==='add-far',Number(el.dataset.slot??(el.closest('dialog')?$('meal-slot')?.value:0)??0));break
    case 'choose-stay':case 'confirm-stay':chooseStay(id,action==='confirm-stay');break
    case 'drop-stay':dropStay(el.dataset.night==null?active:+el.dataset.night);break
    case 'overnight':changeArrival();break
    case 'point':showPoint(active,days[active].stops[index]);break
    case 'checklist':checklist();break
    case 'share':share();break
    case 'plus':atlas.zoom(1);break
    case 'minus':atlas.zoom(-1);break
    case 'fit':atlas.fit();break
    case 'fold':{
      contract()
      const folded=document.body.classList.toggle('folded')
      const label=folded?'顯示地圖':'收起地圖'
      el.querySelector('span').textContent=label
      el.setAttribute('aria-label',label)
      el.setAttribute('aria-pressed',folded)
      atlas.resize()
      break
    }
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
      <p>汽車範例依 OSRM 道路資料估算。虛線表示站點間示意或鐵路站序，無法判斷即時管制、道路通行權或車班。逐站時間加總移動、停留、用餐及等候，請另外預留塞車、候車、停車及排隊時間。</p>
      <p>地形採 ${link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md','Mapzen Terrain Tiles')}（USGS、NOAA）。公路、街區概圖、補充景點和美食座標採 ${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}，ODbL。由 ${link('https://download.geofabrik.de/asia/taiwan.html','Geofabrik')} 台灣資料簡化，公路範例採 OSRM。</p>
      <p>2026 年交通部觀光署${link('https://data.gov.tw/dataset/7777','景點資料庫')}、${link('https://data.gov.tw/dataset/7780','旅館民宿中文資料')}和${link('https://data.gov.tw/dataset/73280','英文資料')}、國營臺灣鐵路股份有限公司${link('https://data.gov.tw/dataset/33425','台鐵車站基本資料集')}，依${link('https://data.gov.tw/license','政府資料開放授權條款第 1 版')}篩選整理。</p>
      <p>2026 年 12 月整理台灣本島 ${directory.records.sights.length.toLocaleString('en-US')} 個景點與車站、${directory.records.stays.length} 間旅宿候選。部分旅宿座標另核對${link('https://data.taipei/dataset/detail?id=b7c8e724-1e98-45ee-a0bd-f3840623ed97','臺北市門牌資料')}及${link('https://newtaipei.travel/zh-tw/accommodation/detail/302717','新北市觀光旅遊網')}。</p>
      <p>本島餐飲以交通部觀光署${link('https://data.gov.tw/dataset/7779','餐飲資料庫')}（2026 年 12 月，政府資料開放授權條款第 1 版）及 © OpenStreetMap contributors 店家點位（ODbL）整理，共 ${directory.records.foods.length.toLocaleString('en-US')} 個地點。地方特色與菜名依公開介紹和店名整理，未涵蓋所有店家。餐別供自行安排，請另查公休與供餐時間。</p>
      <p>部分餐飲參考${link('https://ezgo.ardswc.gov.tw/zh-tw/','農業易遊網')}、地方政府與店家資料。位置另依${link('https://data.gov.tw/dataset/170847','屏東縣')}、${link('https://data.gov.tw/dataset/175221','花蓮縣')}與${link('https://data.gov.tw/dataset/177859','高雄市')}門牌開放資料核對。請以現場入口與預約資訊為準。</p>
      <p>青旅依名稱、簡介或房型篩選，分類由本站整理，未涵蓋所有青旅。設施以登錄為準，未列出不代表沒有。床位、房價及開放時間請另向業者確認。</p>
      <p>收藏、住宿金額及訂房註記只存在目前瀏覽器。切換街道圖時才會向 OpenStreetMap 載入當下地區的圖磚。</p>
      ${link('https://github.com/gary1033/taiwan-loop#景點照片','景點照片作者與授權 ↗')}${link('https://github.com/gary1033/taiwan-loop','網站原始碼與估算方式 ↗')}
      </div>`);break
  }
}
async function start(){
  document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,20))
  const data=await Promise.all(['spots','roads','stations','catalog','hostels','extra','food','food-osm','places-osm'].map(async name=>{
    const res=await fetch('assets/'+name+'.json')
    if(!res.ok)throw Error(name)
    return res.json()
  }))
  const [spots,roads,stations,catalog,hostels,extra,food,supplement,more]=data
  setup(spots,roads,stations,catalog,hostels,extra,[...food,...supplement],more)
  directory=buildIndex()
  loadTrip()
  atlas=new Atlas(i=>select(i),showPoint,notify,chooseCity)
  cloud=createCloud({
    current:()=>trip,isShared:()=>shared,popup,modal,notify,read:safeRead,write:safeWrite,
    atLibrary,refreshLibrary:()=>projects.refresh(),beginPlan:()=>settings(false,'',cloud.pristine),projectName,
    apply:(value,first)=>{
      const reset=first||value.days.length!==trip.days.length
      trip=value
      shared=false
      saveFailed=false
      undo=null
      if(first)editor()
      else if(reset){contract();select(-1)}
      else render(false)
    },
    restoreLocal:()=>{if(store.load(localId))openLocal(localId);else library()}
  })
  projects=mountProjects({cloud,store,popup,modal,notify,enter:openLocal,settings:()=>settings(false,'',true),
    onRemoved:id=>{
      if(!shared&&!cloud.active&&localId===id&&!store.load(id)){
        library()
        notify('這份本機專案已在另一個分頁刪除。')
      }
    }})
  function route(){
    if(location.hash.startsWith('#join=')){
      libraryForInvite()
      return
    }
    if(shared){editor();return}
    if(history.state?.cloud){
      render()
      projects.refresh()
      cloud.init()
    }else if(history.state?.local!==undefined)openLocal(history.state.local)
    else library()
  }
  function libraryForInvite(){
    document.body.classList.add('in-projects')
    $('projects').hidden=false
    projects.refresh()
    cloud.init()
  }
  route()
  function highlight(event){
    const id=event.target.closest('.candidate')?.dataset.result
    for(const pin of document.querySelectorAll('.index-pin'))pin.classList.toggle('highlight',pin.dataset.pin===id)
  }
  panel.addEventListener('change',e=>{
    const id=e.target.dataset.meal
    if(!id||active<0||!get(id)?.food)return
    const t=copyTrip(trip),slot=Number(e.target.value)
    setMeal(t.days[active],id,slot)
    commit(t,slot?'已標為'+mealLabels[slot]+'，可在編輯行程調序':'已取消餐別',false)
    panel.querySelector('[data-meal="'+id+'"]')?.focus({preventScroll:true})
  })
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
  window.addEventListener('popstate',()=>{
    if(cloud.dirty||saveFailed){
      history.pushState({local:localId,cloud:cloud.identity},'',location.pathname+location.search)
      library()
      return
    }
    cloud.detach(false)
    if(history.state?.local!==undefined)localId=history.state.local
    loadTrip()
    undo=null
    modal.close()
    route()
  })
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!modal.open&&document.body.classList.contains('expanded'))document.querySelector('[data-action="expand"]').click()
  })
}
start().catch(err=>{
  console.error(err)
  panel.innerHTML='<div class="loading">載入行程時發生問題，請重新整理。<button onclick="location.reload()">重新載入</button></div>'
  $('project-status').textContent='載入專案時發生問題，請重新整理。'
})
