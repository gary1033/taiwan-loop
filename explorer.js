import {foodInfo,restNote} from './food-ui.js'
import {mealLabels} from './calendar.js'
import {get,distance} from './planner.js'
import {counties,types,amenities,roomFeatures,nearRail,insertion,stayLink,staySearch} from './discover.js'
import {esc,icon,link,btn,dayBadge,dateText,routeTitle,metric,trim} from './ui.js'

export const pageSize=6
const option=(value,name,selected)=>`<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(name)}</option>`
const tagList=tags=>tags.map(t=>`<span>${esc(t)}</span>`).join('')
const bookmark=(id,fav)=>btn('bookmark',fav?'取消收藏':'加入收藏','bookmark',`data-id="${esc(id)}" aria-pressed="${fav}"`)
const stationText=s=>esc(get(s.id).name)+' · 直線 '+metric(s.km)
const regionalSearch=county=>county?staySearch+'?hoci_city1='+encodeURIComponent(county.replace('台','臺')):staySearch

export function explorerPanel(d,days,view,index,undo){
  const stay=view.type==='stays',food=view.type==='foods'
  const anchors=Array.from(new Set(d.stops))
  const region=counties.includes(view.scope)
  const towns=region?Array.from(new Set(index.records[view.type].filter(r=>r.county===view.scope).map(r=>r.town))).sort((a,b)=>a.localeCompare(b,'zh-TW')):[]
  const count=days.filter(day=>day.stay).length
  const area=stay?'抵達點附近':'沿途推薦'
  const stage=stay?`<span class="night-badge">第 ${d.i+1} 晚</span><h2>${esc(get(d.base)?.city||'選擇住宿')}</h2>`:dayBadge(d)+`<h2>${routeTitle(d)}</h2>`
  const tab=(value,title)=>`<button data-action="anchor" data-id="${esc(value)}" aria-pressed="${view.scope===value}" title="${esc(title)}">${esc(trim(title,10))}</button>`
  const choices=types[view.type].map(t=>option(t,t,view.filter)).join('')
  const restrictions=[view.filter,...view.features].filter(Boolean)
  const caption=restrictions.length?restrictions[0]+(restrictions.length>1?' +'+(restrictions.length-1):''):'房型與設施'
  const regionLink=regionalSearch(region?view.scope:null)
  const current=stay&&d.stay?`<div class="chosen">
    <button data-action="detail-point" data-id="${d.stay}">${icon('circle-check',16)}<span>${esc(get(d.stay).name)}</span></button>
    <button data-action="drop-stay">移除</button></div>`:''
  return `<div class="explore-tools">
    <div class="section-title"><div>${stage}</div><div>
      ${undo?btn('undo','復原上次修改','undo-2'):''}
      <button class="edit-link" data-action="return-day">看行程 ${icon('chevron-right',15)}</button>
    </div></div>
    ${stay?`<button class="stay-demand" data-action="nights">${icon('users-round',17)}${d.group.people} 人同行 · 需求 ${d.group.summary}<span>分房</span></button>`:''}
    ${current}
    <div class="find-row">
      <label class="search-bar">${icon('search',18)}<input id="find" autocomplete="off" type="search" value="${esc(view.q)}" placeholder="${stay?'搜尋青旅、地區或地址':food?'搜尋菜名、店名或地區':'搜尋景點、車站或地區'}" aria-label="${stay?'搜尋旅宿':food?'搜尋美食':'搜尋景點'}"></label>
      <button class="save-filter" data-action="saved" aria-pressed="${view.saved}" title="只看我的收藏">${icon('bookmark',16)}收藏</button>
    </div>
    <div class="filters">
      <select id="scope" aria-label="選擇沿途站點或縣市">
        ${(stay?d.base:anchors.length)?option('route',area,view.scope):''}${option('all','全台本島',view.scope)}
        <optgroup label="各站附近">${anchors.map(id=>option(id,get(id).name+'附近',view.scope)).join('')}</optgroup>
        <optgroup label="依縣市挑選">${counties.map(c=>option(c,c,view.scope)).join('')}</optgroup>
      </select>
      ${region?`<select id="town" aria-label="鄉鎮市區">${option('','全區',view.town)}${towns.map(t=>option(t,t,view.town)).join('')}</select>`:''}
      ${stay?`<button data-action="services" class="service-filter" aria-label="篩選旅宿類型和設施" aria-pressed="${!!restrictions.length}"><span>${esc(caption)}</span>${icon('sliders-horizontal',15)}</button>`:
        `<select id="filter" aria-label="${food?'美食類型':'景點類型'}">${option('','所有類型',view.filter)}${choices}</select>`}
    </div>
    ${!stay&&!region&&anchors.length?`<div class="anchor-scroll" aria-label="各站附近${food?'美食':'景點'}">${tab('route','沿途')+anchors.map(id=>tab(id,get(id).name)).join('')}</div>`:''}
    ${stay?`<div class="night-summary"><button data-action="nights">${icon('bed-double',16)}已選 ${count} / ${days.length-1} 晚 ${icon('chevron-right',14)}</button>
      <span>${d.date?dateText(d.date)+' · ':''}選入行程不會訂房</span></div>`:''}
    ${food?'<div id="dish-choices"></div>':''}
    <div class="result-summary" id="found" aria-live="polite"></div>
  </div>
  <div id="matches"></div>
  <div class="guide-foot">${stay?`<p>依登記名稱或介紹彙整青旅、背包房與膠囊旅宿。請向業者確認床位、房價與入住時間。</p>${link(regionLink,'台灣旅宿網查詢 ↗')}`:food?'<p>菜名依店名與公開介紹整理。按店名可看資料或指定餐別。請先確認營業時間與當日菜單。</p>':'<p>距離為直線概估。點地點看介紹，按 ＋ 依位置插入行程，再到當天調整順序。</p>'}
    <button data-action="sources">資料說明</button>
  </div>`
}
export function summary(view,d,total,wider){
  const stay=view.type==='stays'
  const {scope,q,saved}=view
  const anchor=get(scope)
  const title=wider?'較遠的選項':saved?'我的收藏':anchor?trim(anchor.name,11)+' 15 km 內':
    scope==='route'&&!q.trim()?(stay?trim(get(d.base).name,10)+' 20 km 內':'各站 12 km 內'):scope==='route'?'全台搜尋':(view.town||'符合條件')
  return `<span>${esc(title)} · ${total.toLocaleString()} ${stay||view.type==='foods'?'間':'處'}</span>
    ${view.q||view.dish||view.filter||view.features.length||view.scope!=='route'||view.saved?'<button data-action="reset">重設篩選</button>':'<span>直線距離</span>'}`
}

export function resultList(page,total,view,d,favorites,full,days,index,wider){
  const stay=view.type==='stays',food=view.type==='foods'
  if(!page.length){
    const reason=view.saved?'目前沒有符合的收藏。按下地點旁的書籤，就能在這裡比較。':stay?'這個範圍尚未收錄符合的青旅，試試放寬條件或查詢台灣旅宿網。':food?'這裡沒有符合的美食。試試其他菜名、放寬篩選，或選擇鄰近地區。':'這裡沒有符合的景點。試著改選縣市、其他類型或縮短關鍵字。'
    return `<div class="no-results">${icon(stay?'bed-double':food?'utensils':'compass',30)}<p>${reason}</p>
      <button class="sub-action" data-action="all">查看全台${stay?'旅宿':food?'美食':'景點'}</button></div>`
  }
  const pages=Math.ceil(total/pageSize)
  const cards=page.map(({row,km,anchor,selected},i)=>{
    const {p,tags}=row
    const id=esc(p.id)
    const change=stay&&!!d.stay
    const kind=stay?p.kind:tags[0]
    const favorite=favorites.has(p.id)
    const previous=stay||selected?null:days.find(day=>day.stops.some(stop=>index.byId.get(stop)===row))
    const place=anchor?trim(get(anchor).name,9):''
    const nearby=stay&&anchor===d.base?'距抵達點':`距${esc(place)}`
    const hints=stay?[...p.tags].sort((a,b)=>Number(view.features.includes(b))-Number(view.features.includes(a))).slice(0,3):[]
    const included=selected?'已選':stay?(change?'更換':'選入'):'加入'
    const action=stay?'choose-stay':'include'
    const disabled=selected||(!stay&&full)
    return `<article class="candidate" data-result="${id}">
      <button data-action="detail-point" data-id="${id}" class="candidate-name">
        <b class="key-dot">${String.fromCharCode(65+i)}</b><strong>${esc(p.name)}</strong>
      </button>
      ${bookmark(p.id,favorite)}
      <div class="candidate-line">
        <button data-action="detail-point" data-id="${id}" class="candidate-desc">
          ${food?`<span class="dish-name">${icon('utensils',13)} ${p.dishes.map(esc).join('、')}${selected&&d.meals[p.id]?' · '+mealLabels[d.meals[p.id]]:''}</span>`:''}
          <span>${esc(p.area)}<i></i>${esc(kind)}</span>
          <span class="near">${!anchor?(selected?'已加入行程':stay?'可選為當晚住宿':'可加入當日行程'):!stay&&selected&&p.id===anchor?'已排入當日行程':nearby+' · 直線 '+metric(km)}</span>
          ${row.station&&(d.mode==='rail'||view.features.includes(nearRail))?`<span>${icon('train-front',14)} ${stationText(row.station)}</span>`:''}
          ${previous?`<span class="elsewhere">第 ${previous.i+1} 天已安排</span>`:''}
          ${food?restNote(p,d.date):''}
          ${hints.length?`<span class="tag-list">${tagList(hints)}</span>`:''}
        </button>
        <button data-id="${id}" data-action="${action}" class="place-add ${selected?'included':''}" aria-label="${esc(p.name)}，${included}第 ${d.i+1} ${stay?'晚':'天'}" ${disabled?'disabled':''}>
          ${icon(selected?'check':stay?'bed-double':'plus',16)}${!stay&&full&&!selected?'已滿':included}
        </button>
      </div>
    </article>`
  })
  const pager=pages>1?`<div class="pager">
    <button data-action="prev-page" ${view.page===0?'disabled':''}>${icon('chevron-left',16)}上一頁</button>
    <span>${view.page+1} / ${pages}</span>
    <button data-action="next-page" ${view.page===pages-1?'disabled':''}>下一頁${icon('chevron-right',16)}</button></div>`:''
  if(wider){
    const place=get(wider.anchor), county=place.area.slice(0,3)
    return `<div class="further-stays">距${esc(place.name)} ${wider.nearby} 公里內未收錄符合的青旅。以下最遠放寬到直線 40 公里，請先確認交通。${link(regionalSearch(county),'查詢'+esc(county)+'其他旅宿 ↗')}</div>`+cards.join('')
  }
  return cards.join('')+pager
}

export function pointInfo(p,d,item,favorites,view,full,occupied){
  const stay=p.hostel, id=esc(p.id), row=item?.p??p
  const favorite=favorites.has(row.id)
  const query='https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.food?p.area+' '+p.name:p.lat+','+p.lon)
  const source=p.source||(p.guide?'https://media.taiwan.net.tw/zh-tw/portal/travel/details/attraction_'+p.guide:'')
  const toggle=`<button class="bookmark-link" data-action="bookmark" aria-pressed="${favorite}" data-id="${esc(row.id)}">${icon('bookmark',16)}<span>${favorite?'已收藏':'收藏'}</span></button>`
  const phone=stay?p.phone.replace(/[^0-9+]/g,''):''
  const selected=stay?d.stay===p.id:occupied
  const bedtime=stay&&view&&!d.last
  const body=p.food?foodInfo(p,item,selected,view,d.date):stay?`
    ${p.en?`<p class="hostel-en">${esc(p.en)}</p>`:''}
    <div class="tag-list">${tagList([p.kind,...p.tags])}</div>
    <dl class="place-info">
      ${bedtime||selected?`<dt>需求</dt><dd>${d.group.people} 人 · ${d.group.summary}（待確認）</dd>`:''}
      <dt>地址</dt><dd>${esc(p.area+p.street)}</dd>
      ${phone?`<dt>電話</dt><dd><a href="tel:${phone}">${esc(p.phone)}</a></dd>`:''}
      <dt>登記</dt><dd>${esc(p.license)}</dd>
      ${(bedtime||selected)&&d.base?`<dt>距離</dt><dd>距${esc(get(d.base).name)}直線 ${metric(distance(p.id,d.base))}</dd>`:''}
      ${item?.station?`<dt>沿線台鐵</dt><dd>${stationText(item.station)}</dd>`:''}
    </dl>
    ${link(stayLink(p),'台灣旅宿網 '+icon('external-link',15),'source-link')}
    ${p.url?link(p.url,'旅宿官網 '+icon('external-link',15),'source-link'):''}
    <p class="note">${p.kind==='青旅候選'?'名稱或旅宿介紹提及青旅，可能僅部分房型適用。':''}請先向業者確認床位、價格、入住時間及設施。選入只會更新行程。</p>`:
    `<div class="tag-list">${tagList(item?.tags??[])}</div>
    ${p.note?`<p>${esc(p.note)}</p>`:''}
    ${p.guide?'<div id="guide-detail" aria-live="polite">正在讀取景點資料…</div>':
      p.theme?'<p class="note">位置來自 OpenStreetMap，標記可能在園區內。出發前請確認開放狀況、實際入口及交通方式。</p>':
      !p.note?'底圖座標僅供定位。請先確認開放時間及轉乘方式。':''}
    ${source?link(source,(p.theme?'查看地圖資料 ':'查看景點資料 ')+icon('external-link',15),'source-link'):''}`
  let foot=''
  if(view&&!selected){
    const after=stay?d.base:insertion(d,p.id).after
    foot=`<p class="insert-hint">${after?(stay?'當日最後一站為':'預計排在')+esc(get(after).name)+(stay?'，隔天從旅宿出發。':'之後，可再調整。'):stay?'隔天從旅宿出發。':'將成為當天的第一站。'}</p>
      <button class="primary wide-action" data-action="${stay?'choose-stay':'include'}" data-id="${id}" ${!stay&&full?'disabled':''}>${icon(stay?'bed-double':'plus')}${stay?(d.stay?'更換第 ':'選為第 ')+(d.i+1)+' 晚住宿':full?'當天已達 12 個中途站':'加入第 '+(d.i+1)+' 天'}</button>`
  }
  if(selected&&stay)foot+=`<button data-action="drop-stay" data-night="${d.i}" class="sub-action">移除第 ${d.i+1} 晚住宿</button>`
  if(!view||selected)foot+=`<button data-action="nearby" data-id="${id}" data-when="${d.i}" class="sub-action">${icon('compass')}${stay&&selected?'當天':'挑選'}附近景點</button>`
  if(stay&&selected)foot+=`<button data-action="nearby" data-id="${id}" data-when="${d.i+1}" class="sub-action">${icon('compass')}隔天從這裡出發，挑選附近景點</button>`
  if(!view||selected)foot+=`<button data-action="foods" data-id="${id}" data-when="${d.i}" class="sub-action">${icon('utensils')}挑選附近美食</button>`
  if(!view&&!d.last)foot+=`<button data-action="stays" data-when="${d.i}" data-id="${id}" class="sub-action">${icon('bed-double')}${stay&&selected?'更換青旅':'找附近青旅'}</button>`
  return `<div class="spot-content${p.food?' food-content':''}">
    <div class="point-area">${dayBadge(d)}${esc(p.area||p.city)}${toggle}</div>
    ${body}
    ${link(query,icon('map-pin',16)+'Google 地圖 '+icon('external-link',15),'source-link')}
    ${foot}
    ${!view||selected?`<button data-action="return-day" data-when="${d.i}" class="sub-action">查看第 ${d.i+1} 天行程</button>`:''}
  </div>`
}

const guides=new Map()
export async function guideDetail(p,element){
  const name=p.area.slice(0,3)
  try{
    if(!guides.has(name))guides.set(name,fetch('assets/guide/'+encodeURIComponent(name)+'.json').then(r=>{
      if(!r.ok)throw Error('guide')
      return r.json()
    }))
    const info=(await guides.get(name))[p.guide]
    if(!info)throw Error('missing')
    const address=info.street.startsWith(name)?info.street:
      info.street.startsWith(p.area.slice(3))?name+info.street:p.area+info.street
    element.innerHTML=`${info.about?`<p>${esc(info.about)}</p>`:''}
      <dl class="place-info">
      ${info.street?`<dt>地點</dt><dd>${esc(address)}</dd>`:''}
      ${info.hours?`<dt>時間</dt><dd>${esc(info.hours)}</dd>`:''}
      </dl><p class="note">觀光署景點資料摘要，開放時間請以場館最新公告為準。</p>`
  }catch{
    guides.delete(name)
    element.textContent='暫時無法載入介紹，請開啟下方景點資料。'
  }
}


export function facilityForm(view){
  const option=(tag,group,checked)=>`<label><input type="${group?'radio':'checkbox'}" name="${group?'type':'feature'}" value="${tag}" ${checked?'checked':''}>${tag||'不限'}</label>`
  const choices=list=>list.map(tag=>option(tag,false,view.features.includes(tag))).join('')
  return `<form id="service-form">
    <fieldset><legend>住宿類型</legend><div class="service-grid">
      ${['',...types.stays].map(t=>option(t,true,t===view.filter)).join('')}
    </div></fieldset>
    <fieldset><legend>交通與設施</legend><div class="service-grid">${choices(amenities)}</div></fieldset>
    <fieldset><legend>房間與公共空間</legend><div class="service-grid">${choices(roomFeatures)}</div></fieldset>
    <p class="note">多選需符合所有條件。「近台鐵站」指距本站收錄的台鐵車站直線 1 公里內。實際步行路線、房型與車位請再確認。</p>
    <div class="service-actions"><button type="button" id="clear-filters">清除</button><button type="submit" class="primary" id="apply-filters"></button></div>
  </form>`
}
