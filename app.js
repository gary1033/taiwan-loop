import {Atlas} from './atlas.js'
import {modes,cityNames,defaults,points,colors,setup,get,plan,describe,valid,navigation,distance} from './planner.js'

const $=id=>document.getElementById(id)
const panel=$('panel'), modal=$('modal')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const icon=(id,size=18)=>`<svg aria-hidden="true" class="icon" width="${size}" height="${size}"><use href="vendor/lucide/icons.svg#${id}"/></svg>`
const btn=(action,label,symbol,extra='')=>`<button type="button" class="round" data-action="${action}" title="${label}" aria-label="${label}" ${extra}>${icon(symbol)}</button>`
const link=(url,text,cls='')=>`<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`
const duration=n=>n===0?'在地停留':(n>=60?Math.floor(n/60)+' 小時':'')+(n%60?' '+n%60+' 分':'')
const dateText=d=>d? (d.getMonth()+1)+'/'+d.getDate()+'（'+'日一二三四五六'[d.getDay()]+'）':''
const routeTitle=d=>`${esc(get(d.from).city)} ${icon('arrow-right',17)} ${esc(get(d.to).city)}`
const dayBadge=d=>`<b class="day-badge" style="--accent:${d.color}">DAY ${d.i+1}</b>`
const chip=(a,i,t)=>`<button data-action="${a}">${icon(i,17)}${t}${icon('chevron-down',14)}</button>`
const modeName=()=>trip.days.every(d=>d.mode===trip.mode)?modes[trip.mode].label:'混搭'
const roadURL='https://168.thb.gov.tw/thb168'
const trainURL='https://tip.railway.gov.tw/tra-tip-web/tip/tip001/tip112/querybytime'
const key='taiwan-loop.plan.1'
const safeRead=(k,fallback)=>{try{return JSON.parse(localStorage.getItem(k))??fallback}catch{return fallback}}
const safeWrite=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}}
const copyTrip=t=>JSON.parse(JSON.stringify(t))
let trip,days,atlas,active=-1,editing=false,undo=null,toastTimeout,shared=false
const checks=['確認沿途天氣與海岸風浪','查看蘇花、南迴路況或台鐵班次','訂好四晚住宿，確認入住時間','確認車況、票券和轉乘時間','帶齊證件、健保卡及常用藥','準備飲水、防曬、雨具與行動電源','把行程連結傳給同行旅伴']
const ticked=new Set([safeRead('tw-packing',[])].flat().filter(Number.isInteger))
function notify(message){
  clearTimeout(toastTimeout)
  $('toast').textContent=message
  $('toast').classList.add('on')
  toastTimeout=setTimeout(()=>$('toast').classList.remove('on'),3600)
}
function encode(t){
  const record=[t.start,t.end,t.dir,t.mode,t.date,t.from,...t.days.map(d=>[d.mode,d.to,...d.via].join(','))].join('|')
  return btoa(String.fromCharCode(...new TextEncoder().encode(record))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}
function readHash(){
  if(!location.hash.startsWith('#trip='))return null
  try{
    if(location.hash.length>6000)throw Error()
    const str=atob(location.hash.slice(6).replaceAll('-','+').replaceAll('_','/'))
    const [a,b,c,mode,date,from,...visits]=new TextDecoder().decode(Uint8Array.from(str,v=>v.charCodeAt(0))).split('|')
    const t={start:+a,end:+b,dir:+c,mode,date,from,days:visits.map(v=>{const [mode,to,...via]=v.split(',');return {mode,to,via}})}
    if(valid(t))return t
  }catch{}
  notify('這個分享連結不完整，已載入本機行程。')
  return null
}
function loadTrip(){
  const saved=safeRead(key,null)
  const incoming=readHash()
  shared=!!incoming
  trip=incoming??(valid(saved)?saved:plan({...defaults}))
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
      </span>
      ${icon('chevron-right',20)}
    </button>`).join('')}
  </div>
  <button data-action="edit" class="edit-all">${icon('pencil-line')}編排每日景點</button>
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
      const p=get(id), end=j===d.stops.length-1, intermediate=j>0&&!end
      const label=!j?'出發':end?(active===4?'終點':'住宿地區'):''
      const tools=intermediate&&editing?`<div class="row-tools">
        ${btn('up','往前移','arrow-up',j===1?'disabled':'')}${btn('down','往後移','arrow-down',j===d.stops.length-2?'disabled':'')}
        <button class="move" data-action="move">換天</button>${btn('remove','移除此站','trash-2')}
      </div>`:''
      return `<li data-index="${j}"><b>${j+1}</b><div>
        <button class="spot" data-action="point"><strong>${esc(p.name)}</strong>${label?'<small>'+label+'</small>':''}</button>
        ${!editing&&p.note?'<p>'+esc(p.note)+'</p>':''}
        ${tools}
        ${end&&active<4?`<button data-action="overnight" class="stay">${icon('bed-double',16)}更換住宿點</button>`:''}
        </div>${!editing||!intermediate?btn('point','景點資訊','chevron-right'):''}</li>`
    }).join('')}
    </ol>
    <button class="edit-all add" data-action="add" ${d.stops.length>=14?'disabled':''}>${icon('plus',18)}${d.stops.length>=14?'已達 12 個中途站':'新增景點'}</button>
    <div class="nav-links">${navLinks.join('')}</div>
    <p class="mode-note">${mode.hint} 移動時間不含停留。${link(d.mode==='rail'?trainURL:roadURL,d.mode==='rail'?'查詢台鐵班次':'查詢即時路況')}</p>
    <div class="pager"><button data-day="${active-1}" ${!active?'disabled':''}>${icon('chevron-left')}前一天</button>
    <button data-day="${active+1}" ${active===4?'disabled':''}>下一天${icon('chevron-right')}</button></div>`
}
function render(refit=true){
  days=describe(trip)
  const scroll=panel.scrollTop
  if(active<0)overview()
  else detail()
  if(shared)panel.insertAdjacentHTML('afterbegin','<div class="shared-note">分享副本只會更新網址。請複製新連結保存修改。<button data-action="original">回我的行程</button></div>')
  panel.classList.toggle('detail',active>=0)
  panel.scrollTop=scroll
  $('days').innerHTML=`<button data-day="-1" aria-pressed="${active===-1}">${icon('map',16)}全程</button>`+days.map(d=>`<button style="--accent:${d.color}" data-day="${d.i}" aria-pressed="${active===d.i}"><i></i>Day ${d.i+1}</button>`).join('')
  atlas.show(days,active,refit)
}
function select(i,edit=false){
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
    const names=[get(route.from).city,...route.days.map(d=>get(d.to).city)]
    $('preview').textContent=names.join(' → ')
    $('planNote').textContent=(c.end!==-1&&c.end!==c.start?'起訖不同，沿選定方向排五天單程。':'')+(replace?'重新排程會取代目前五天的手動調整，可復原上一次變更。':'可在每日行程另外更換交通方式及住宿點。')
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
function showPoint(i,id){
  const p=get(id)
  const query='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.lat+','+p.lon)
  const source=p.source|| (id.startsWith('a')?'https://media.taiwan.net.tw/zh-tw/portal/travel/details/attraction_'+id.slice(1):'')
  popup(esc(p.name),`<div class="spot-content">
    <div class="point-area">${dayBadge(days[i])}${esc(p.area||p.city)}</div>
    <p>${esc(p.note||(p.station!=null?'到站時間與轉乘方式請依當日班次及車站公告確認。':'請先查詢開放時段與抵達方式，地圖座標僅作定位參考。'))}</p>
    ${source?link(source,'景點資料 '+icon('external-link',15),'source-link'):''}
    ${link(query,icon('map-pin')+'在 Google 地圖查看','primary wide-action')}
    <button data-day="${i}" class="sub-action">查看第 ${i+1} 天行程</button>
  </div>`)
}
function searchPlaces(stay){
  const current=days[active]
  popup(stay?'更換第 '+(active+1)+' 晚住宿點':'新增景點到第 '+(active+1)+' 天',`
  <label class="search-bar">${icon('search')}<input autofocus type="search" placeholder="搜尋景點、車站或鄉鎮" aria-label="搜尋景點、車站或鄉鎮"></label>
  <p class="note">${stay?'隔天將從新地點出發。':'加入後可用箭頭調整順序。'}</p>
  <div id="results"></div>`,'search-modal')
  const field=modal.querySelector('input')
  const excluded=new Set(current.stops)
  const candidates=[...points.values()].filter(p=>!excluded.has(p.id)&&!p.id.startsWith('c'))
  const norm=s=>s.trim().toLowerCase().replaceAll('臺','台').replace(/\s/g,'')
  function update(){
    const q=norm(field.value)
    const results=candidates.filter(p=>!q||norm((p.area||p.city)+p.name).includes(q))
      .map(p=>{
        const name=norm(p.name)
        const rank=q?(name===q?0:name.startsWith(q)?1:name.includes(q)?2:3):0
        const near=distance(p.id,stay?current.to:current.stops.at(-2))
        return {p,score:rank*1000+near}
      }).sort((a,b)=>a.score-b.score).slice(0,45)
    $('results').innerHTML=(q?'':'<h3>附近推薦</h3>')+results.map(({p})=>`<button data-place="${esc(p.id)}"><span>${esc(p.name)} <small>${esc(p.area||p.city)}</small></span>${icon('plus')}</button>`).join('')+(!results.length?'<p>找不到符合的景點，試試縮短關鍵字或搜尋鄰近車站。</p>':'')
    $('results').scrollTop=0
  }
  field.oninput=update
  $('results').onclick=e=>{
    const id=e.target.closest('[data-place]')?.dataset.place
    if(!id)return
    const t=copyTrip(trip)
    if(stay)t.days[active].to=id
    else t.days[active].via.push(id)
    modal.close()
    editing=true
    commit(t,stay?'已更新住宿和隔日出發點':'已加入'+get(id).name)
    panel.querySelectorAll('.timeline li')[t.days[active].via.length+(stay?1:0)]?.scrollIntoView({block:'nearest'})
  }
  update()
}
function movePoint(index){
  popup('移動到其他天',`<p>${esc(get(trip.days[active].via[index]).name)}</p><div id="move-list">${days.map(d=>d.i===active?'':`<button data-dest="${d.i}" ${d.stops.length>=14||d.stops.includes(trip.days[active].via[index])?'disabled':''}>${dayBadge(d)} ${routeTitle(d)}</button>`).join('')}</div>`)
  $('move-list').onclick=e=>{
    const target=e.target.closest('[data-dest]')
    if(!target)return
    const t=copyTrip(trip),i=+target.dataset.dest
    t.days[i].via.push(...t.days[active].via.splice(index,1))
    modal.close()
    commit(t,'景點已移到第 '+(i+1)+' 天')
  }
}
function checklist(){
  popup('行前清單',`<div class="check-progress"></div><div id="todos">${checks.map((s,i)=>`<label><input type="checkbox" value="${i}" ${ticked.has(i)?'checked':''}><span>${s}</span></label>`).join('')}</div>
    <div class="resources">${link(roadURL,'公路局路況 ↗')}${link(trainURL,'台鐵時刻 ↗')}${link('https://www.cwa.gov.tw/V8/C/W/County/index.html','天氣預報 ↗')}</div>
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
  popup('分享行程',`<p>旅伴開啟連結就能看到這份五日行程，包括日期、交通方式和停靠點。之後的修改不會同步。</p>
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
function handle(action,el){
  const index=Number(el.closest('li')?.dataset.index)
  switch(action){
    case 'original':location.hash='';break
    case 'home': select(-1);break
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
    case 'add':searchPlaces(false);break
    case 'overnight':searchPlaces(true);break
    case 'point':showPoint(active,days[active].stops[index]);break
    case 'checklist':checklist();break
    case 'share':share();break
    case 'plus':atlas.zoom(1);break
    case 'minus':atlas.zoom(-1);break
    case 'fit':atlas.fit();break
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
      <p>地形採 ${link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md','Mapzen Terrain Tiles')}（USGS、NOAA）。公路採 ${link('https://www.openstreetmap.org/copyright','© OpenStreetMap contributors')}，ODbL，使用 OSRM 繪製。</p>
      <p>2026 年交通部觀光署${link('https://data.gov.tw/dataset/7777','景點資料庫')}、國營臺灣鐵路股份有限公司${link('https://data.gov.tw/dataset/33425','台鐵車站基本資料集')}，依${link('https://data.gov.tw/license','政府資料開放授權條款第 1 版')}篩選整理。</p>
      ${link('https://github.com/gary1033/taiwan-loop#景點照片','景點照片作者與授權 ↗')}${link('https://github.com/gary1033/taiwan-loop','網站原始碼與估算方式 ↗')}
      </div>`);break
  }
}
async function start(){
  document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon,20))
  const data=await Promise.all(['spots','roads','stations','catalog'].map(async name=>{
    const res=await fetch('assets/'+name+'.json')
    if(!res.ok)throw Error(name)
    return res.json()
  }))
  setup(...data)
  loadTrip()
  atlas=new Atlas(i=>select(i),showPoint)
  render()
  document.addEventListener('click',e=>{
    const el=e.target.closest('button')
    if(!el||el.disabled)return
    if(el.dataset.day!=null){
      modal.close()
      select(+el.dataset.day,editing)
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
