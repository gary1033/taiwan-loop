import {btn,dateText,esc,icon,routeTitle} from './ui.js'
import {get,modes} from './planner.js'
import {mealLabels,weeklyRest} from './calendar.js'
import {clockFor,clockText,dayMinutes,defaultsClock,maxValue,minutesOf,onDate,period,setTime,timetable,timeText} from './timing.js'

export const levelText=s=>s.overlap?'跨天衝突':s.slack<0?'超時':s.lateMeals.length?'用餐晚到':s.level==='tight'?'偏緊':'有餘裕'
const badge=s=>`<span class="pace ${s.level}">${levelText(s)}</span>`
const span=s=>`<span class="clock-span">${timeText(s.start)}<span aria-hidden="true"> – </span>${timeText(s.finish)}</span>`
const remaining=s=>s.slack<0?'超出 '+period(-s.slack):s.slack===0?'剛好排滿':'還有 '+period(s.slack)
const paceLabel=s=>s.level==='over'&&s.slack<0?remaining(s):s.level==='ok'?remaining(s):levelText(s)
export function dayCaption(d){
  const s=d.schedule
  return `<span class="day-hours">${span(s)}${badge(s)}</span>`
}
export function timingLink(days){
  const problems=days.filter(d=>d.schedule.level!=='ok')
  const which=problems.find(d=>d.schedule.level==='over')??problems[0]
  const status=which?`<button class="look-issues ${which.schedule.level}" data-day="${which.i}">${icon('clock-alert',17)}${problems.length} 天需留意${icon('chevron-right',15)}</button>`:'<span>每天都在目標內</span>'
  return `<div class="timing-link"><button data-action="time" data-when="-1">${icon('clock-3',18)}時間設定${icon('chevron-right',15)}</button>${status}</div>`
}
function breakdown(s){
  const items=[['drive','移動',s.moving],['visit','停留',s.sights],['dine','用餐',s.meals],['wait','等候',s.waiting]]
    .filter(([,,n])=>n>0)
  const full=Math.max(1,s.total,s.end-s.start)
  return `<div class="budget-bar" aria-hidden="true">${items.map(([id,,n])=>`<i class="${id}" style="width:${100*n/full}%"></i>`).join('')}</div>
    <div class="budget-parts">${items.map(([id,title,n])=>`<span><i class="${id}"></i>${title} ${period(n)}</span>`).join('')}</div>`
}
function canMoveEarlier(s,previous){
  return s.level==='over'&&s.end>s.start&&s.latest!=null&&s.latest<s.start&&(!previous||previous.finish<=dayMinutes+s.latest)
}
export function warnings(s,previous){
  const items=[]
  if(previous?.overlap)items.push('前一天結束時間比今天出發晚 '+period(previous.overlap)+'，請調整其中一天。')
  if(s.end<=s.start)items.push('結束目標沒有晚於出發時間。要跨夜可勾選「隔天結束」。')
  else if(s.slack<0)items.push('比 '+timeText(s.end)+' 的結束目標晚 '+period(-s.slack)+'。')
  else if(s.level==='tight')items.push(s.slack?'距離結束目標只剩 '+period(s.slack)+'，少於希望保留的 '+period(s.buffer)+'。':'剛好排到結束目標，沒有預留機動時間。')
  if(s.lateMeals.length){
    const first=s.lateMeals[0]
    items.push(esc(get(first.id).name)+'預計晚到 '+period(first.late)+'。'+(s.lateMeals.length>1?'另有 '+(s.lateMeals.length-1)+' 餐會晚到。':''))
  }
  if(s.overlap)items.push('行程和隔天出發時間重疊 '+period(s.overlap)+'。')
  if(s.level==='over'&&s.end>s.start){
    if(canMoveEarlier(s,previous))items.push('保留各站時長，最晚要在 '+clockText(s.latest)+' 出發。')
    else if(s.latest!=null&&s.latest<s.start)items.push('如果提早到 '+clockText(s.latest)+' 出發，會和前一天重疊。請縮短停留或調整行程。')
    else items.push('只提早出發仍會有衝突，請調整用餐時刻、縮短停留或把站點移至別天。')
  }
  return items.length?`<div class="clock-warnings ${s.level==='over'||previous?.overlap?'over':'tight'}">${icon('clock-alert',18)}<div>${items.map(t=>`<p>${t}</p>`).join('')}</div></div>`:''
}
export function dayClock(d,previous){
  const s=d.schedule
  const mealHint=!s.meals&&s.total>=240?`<button class="meal-reminder" data-action="foods">${icon('utensils',15)}尚未計入用餐時間<span>挑選美食${icon('chevron-right',14)}</span></button>`:''
  return `<section class="day-clock" aria-label="當天時間試算">
    <button data-action="time" class="clock-link"><span>${span(s)}${badge(s)}</span><strong>${icon('sliders-horizontal',16)}調整時間</strong></button>
    ${breakdown(s)}
    <div class="end-goal">目標 ${timeText(s.end)} 前結束<span>${remaining(s)}</span></div>
    ${warnings(s,previous?.schedule)}
    ${mealHint}
  </section>`
}
export function stopClock(d,j){
  const r=d.schedule.rows[j],p=get(r.id)
  const end=j===d.stops.length-1
  const mark=j===0&&!r.visit?'出發':'抵達'
  const eta=`<span class="eta"><b>${timeText(r.arrival)}</b> ${mark}</span>`
  if(!j&&!r.visit)return `<div class="stop-clock">${eta}<button class="dwell" data-action="time" data-focus="start">調整出發${icon('pencil-line',14)}</button></div>`
  const leg=`<div class="leg-time">${icon(modes[d.mode].icon,16)}${modes[d.mode].label}約 ${period(r.leg)}</div>`
  const length=p.hostel||d.manual&&!r.visit?'':`<button class="dwell" data-action="time" data-focus="${j}" aria-label="調整${esc(p.name)}的${p.food?'用餐':'停留'}時間">${p.food?'用餐':'停留'} ${r.minutes} 分${icon('pencil-line',14)}</button>`
  const at=r.at==null?'':`<span class="meal-target">預計 ${timeText(r.at)} 用餐</span>`
  const wait=r.wait?`<span class="time-wait">等候 ${period(r.wait)}</span>`:r.late?`<span class="time-late">晚到 ${period(r.late)}</span>`:''
  const leave=!r.minutes&&!r.wait?'':`<span class="leave-time">${timeText(r.leave)} ${end?'結束':'離開'}</span>`
  return `${j?leg:''}<div class="stop-clock">${eta}${length}${leave}</div>${at||wait?`<div class="meeting-time">${at}${wait}</div>`:''}`
}
export function candidateClock(d,j){
  const s=d.schedule,r=s.rows[j]
  return `<div class="candidate-clock ${s.level}">${icon('clock-3',17)}<div><strong>加入後約 ${timeText(r.arrival)} 抵達</strong>
    <span>${r.minutes?(get(r.id).food?'用餐 ':'停留 ')+r.minutes+' 分，':''}${timeText(s.finish)} 結束 · ${paceLabel(s)}</span></div></div>`
}

export function plannedClock(d,r){
  const start=r.j===0&&!r.visit
  const detail=r.at!==undefined?'預計 '+timeText(r.at)+' 用餐':r.minutes?'停留 '+period(r.minutes):''
  return `<button class="candidate-clock planned-clock" data-action="time" data-when="${d.i}" data-focus="${start?'start':r.j}">
    ${icon('clock-3',17)}<span><strong>第 ${d.i+1} 天 · ${timeText(r.arrival)} ${start?'出發':'抵達'}</strong>
    ${detail?'<span>'+detail+(r.minutes||r.wait?' · '+timeText(r.leave)+(r.j===d.stops.length-1?' 結束':' 離開'):'')+'</span>':''}</span>調整時間${icon('chevron-right',16)}</button>`
}

function numberBox(name,value,label,max){
  return `<div class="minutes-control">
    <button type="button" data-nudge="-15" aria-label="${esc(label)}減少 15 分鐘">${icon('minus',16)}</button>
    <input name="${name}" type="number" min="0" max="${max}" step="1" inputmode="numeric" value="${value}" required aria-label="${esc(label)}分鐘">
    <span>分</span><button type="button" data-nudge="15" aria-label="${esc(label)}增加 15 分鐘">${icon('plus',16)}</button>
  </div>`
}
// The pattern and placeholder apply on engines that fall back to text fields.
const timeField='type="time" placeholder="HH:MM" pattern="([01][0-9]|2[0-3]):[0-5][0-9]" title="例如 08:30 或 19:00"'
function baseFields(clock){
  return `<div class="clock-fields">
    <label>出發時間<input name="start" required ${timeField} value="${clockText(clock.start)}"></label>
    <label>結束目標<input name="end" required ${timeField} value="${clockText(clock.end)}"></label>
  </div>
  <label class="next-morning"><input type="checkbox" name="next" ${clock.end>=dayMinutes?'checked':''}>隔天結束</label>`
}
function tripFields(draft){
  const clock=clockFor(draft)
  return `${baseFields(clock)}
    <div class="default-lengths">
      ${[['sight','景點停留'],['meal','用餐時長'],['buffer','緩衝時間']].map(([key,name])=>`<div><span>${name}</span>${numberBox(key,clock[key],name,maxValue[key])}</div>`).join('')}
    </div>
    <p class="clock-help">距離結束目標剩下的時間少於緩衝時間，就會提醒行程偏緊。緩衝時間不會加進車程。</p>
    <div id="clock-individual"></div>
    <h3>逐日調整</h3>
    <div class="clock-list" id="clock-list"></div>`
}
function rowFields(d,r){
  const {id,j,minutes,at}=r
  const p=get(id),name=esc(p.name)
  const food=p.food,slot=d.meals[id]
  const length=food?'用餐':'停留'
  const timed=d.manual?!!r.visit:j>0&&!p.hostel
  const schedule=food?`<div class="meal-time-inputs">
    <label>${slot?mealLabels[slot]:'用餐'}時刻<input name="at-${j}" aria-label="${name}開始用餐時間" ${timeField} value="${at==null?'':clockText(at)}"></label>
    <button type="button" data-clear="${j}">抵達就吃</button>
    <label class="next-meal"><input name="tomorrow-${j}" type="checkbox" ${at>=dayMinutes?'checked':''}>隔天</label>
    </div>`:''
  return `<section data-clock-row="${j}" class="clock-row${food?' food-row':''}">
    <div class="clock-place"><span>${j+1}</span><strong>${name}</strong></div>
    <div class="clock-estimate" id="clock-estimate-${j}"></div>
    ${timed?`<div class="clock-duration"><span>${length}時長</span>${numberBox('minutes-'+j,minutes,p.name+length,maxValue.minutes)}</div>`:''}
    ${schedule}
  </section>`
}
function scopeOptions(days,scope){
  return `<option value="-1" ${scope<0?'selected':''}>全程預設</option>`+days.map(d=>{
    const description=d.date?dateText(d.date):!d.from?'尚未安排':esc(get(d.from).city)+' → '+esc(get(d.to).city)
    return `<option value="${d.i}" ${d.i===scope?'selected':''}>第 ${d.i+1} 天　${description}</option>`
  }).join('')
}
function estimate(r,last,date){
  if(!r.j&&!r.visit)return `<b>${timeText(r.arrival)}</b> 出發`
  const wait=r.wait?`<span>等 ${period(r.wait)}</span>`:r.late?`<span class="time-late">晚到 ${period(r.late)}</span>`:''
  const leave=r.minutes||r.wait?`<span>${timeText(r.leave)} ${last?'結束':'離開'}</span>`:''
  const rest=weeklyRest(get(r.id),onDate(date,r.begin))?'<span class="time-late">當天可能公休</span>':''
  return `<span><b>${timeText(r.arrival)}</b> 抵達</span>${wait}${leave}${rest}<span>移動 ${period(r.leg)}</span>`
}
function dailyFields(day,times,clock){
  return `${day.date?'<div class="clock-route">'+routeTitle(day)+'</div>':''}${baseFields(clock)}
    <div id="time-review"></div>
    <h3>各站時間</h3>
    <p class="clock-help">可輸入分鐘，或按 −、＋ 每次調整 15 分鐘。${day.stops.some(id=>get(id).food)?'用餐時刻留空就會在抵達時開始用餐。':'這天還沒排入美食，試算不含用餐時間。'}</p>
    <div class="clock-items" style="--accent:${day.color}">${times.rows.map(r=>rowFields(day,r)).join('')}</div>`
}


// Keep a single draft while switching between days. Recalculate only times,
// not map geometry, on every keystroke. Nothing persists before submission.
export function editTimes({trip,days,popup,apply,scope=-1,focus}){
  const draft=JSON.parse(JSON.stringify(trip))
  const title=`<form id="clock-form">
    <div class="clock-switch">${btn('earlier-time','上一天','chevron-left')}
      <select id="clock-scope" aria-label="選擇全程預設或某一天">${scopeOptions(days,scope)}</select>
      ${btn('later-time','下一天','chevron-right')}</div>
    <div id="clock-live" role="status" aria-live="polite"></div>
    <div class="clock-scroll" id="clock-contents"></div>
    <div class="clock-footer"><button type="button" id="reset-clock">重設本日</button>
      <button class="primary" type="submit">${icon('check',18)}儲存時間</button></div>
  </form>`
  popup('時間設定',title,'clock-modal')
  const form=document.getElementById('clock-form')
  const $=s=>form.querySelector(s)
  const contents=$('#clock-contents'),live=$('#clock-live')
  const field=k=>form.elements.namedItem(k)
  const select=$('#clock-scope'),reset=$('#reset-clock')
  const back=$('[data-action=earlier-time]'),forward=$('[data-action=later-time]')
  const save=$('[type=submit]')
  const summary=i=>timetable(days[i],draft,get)
  function current(){
    const s=summary(scope)
    const prev=scope>0?summary(scope-1):null
    live.className=prev?.overlap?'over':s.level
    live.innerHTML=`<strong>預估 ${timeText(s.finish)} 結束</strong><span>${prev?.overlap?'與前一天重疊':paceLabel(s)}</span>`
    const suggest=canMoveEarlier(s,prev)?`<button type="button" id="earlier-start" data-start="${clockText(s.latest)}">改為 ${clockText(s.latest)} 出發${icon('arrow-right',16)}</button>`:''
    $('#time-review').innerHTML=breakdown(s)+warnings(s,prev)+suggest
    for(const r of s.rows)$('#clock-estimate-'+r.j).innerHTML=estimate(r,r.j===s.rows.length-1,days[scope].date)
  }
  function all(){
    const times=days.map(d=>summary(d.i))
    const late=times.filter(s=>s.level==='over').length
    const tight=times.filter(s=>s.level==='tight').length
    live.className=late?'over':tight?'tight':'ok'
    live.innerHTML=`<strong>共 ${days.length} 天</strong><span>${late||tight?[late?late+' 天有衝突':'',tight?tight+' 天偏緊':''].filter(Boolean).join(' · '):'每天都在目標內'}</span>`
    const custom=draft.days.some(d=>d.clock)
    const changed=draft.days.some(d=>Object.values(d.times??{}).some(t=>t.minutes!==undefined))
    $('#clock-individual').innerHTML=custom||changed?`<p class="clock-help">已自訂的時間會保留。也可以把預設值套用到全部，指定的用餐時刻仍會保留。</p>
      <div class="clock-apply">${custom?'<button type="button" data-unify="clock">統一出發與結束目標</button>':''}
      ${changed?'<button type="button" data-unify="times">統一各站時長</button>':''}</div>`:''
    $('#clock-list').innerHTML=days.map((d,i)=>{
      const s=times[i]
      return `<button type="button" data-time-day="${i}">
        <span class="clock-day"><strong>第 ${i+1} 天</strong>${dateText(d.date)} ${routeTitle(d)}</span>
        <span>${span(s)}${badge(s)}</span>${icon('chevron-right',18)}</button>`
    }).join('')
  }
  function refresh(){
    save.disabled=false
    if(scope<0)all()
    else current()
  }
  function draw(next,anchor){
    scope=next
    select.value=scope
    const global=scope<0
    back.disabled=global
    back.title=scope===0?'全程預設':'上一天'
    back.setAttribute('aria-label',back.title)
    forward.disabled=scope===days.length-1
    reset.textContent=global?'還原預設':'重設本日'
    contents.innerHTML=(global?tripFields(draft):dailyFields(days[scope],summary(scope),clockFor(draft,draft.days[scope])))+
      '<p class="clock-help clock-disclaimer">移動時間為估算，請另外預留停車、塞車、候車及排隊時間。營業與入住時間請向業者確認。</p>'
    refresh()
    contents.scrollTop=0
    if(anchor!=null){
      const input=field(anchor==='start'?'start':'minutes-'+anchor)
      if(input){
        const row=input.closest('.clock-row')??input
        row.scrollIntoView({block:'center',behavior:'instant'})
        input.focus({preventScroll:true})
        if(input.type==='number')input.select()
      }
    }
  }
  function change(element){
    const name=element.name
    const global=scope<0
    const target=global?draft:draft.days[scope]
    const write=(key,value)=>{
      if(value===null||value===(global?defaultsClock:clockFor(draft))[key]){
        if(target.clock)delete target.clock[key]
        if(target.clock&&!Object.keys(target.clock).length)delete target.clock
      }else{
        target.clock??={}
        target.clock[key]=value
      }
    }
    if(['start','end','next'].includes(name)){
      const key=name==='next'?'end':name
      const n=minutesOf(field(key).value)
      if(n!==null)write(key,n+(key==='end'&&field('next').checked?dayMinutes:0))
    }else if(global&&['meal','sight','buffer'].includes(name)){
      if(element.validity.valid)write(name,element.valueAsNumber)
    }else if(!global&&/^(minutes|at|tomorrow)-\d+$/.test(name)){
      const [type,num]=name.split('-'),j=+num,d=days[scope],id=d.stops[j]
      const value={...target.times?.[id]}
      if(type==='minutes'&&element.validity.valid){
        const n=element.valueAsNumber
        if(n===summary(scope).rows[j].suggested)delete value.minutes
        else value.minutes=n
      }
      if(type!=='minutes'){
        const n=minutesOf(field('at-'+j).value)
        if(n===null)delete value.at
        else value.at=n+(field('tomorrow-'+j).checked?dayMinutes:0)
      }
      setTime(target,id,value)
    }
    if(!form.checkValidity()){
      save.disabled=true
      live.className='over'
      live.textContent=$('input[type=time]:invalid')?'請填妥時間，例如 08:30 或 19:00。':'分鐘可填 0 到 1440 的整數。'
      return
    }
    refresh()
  }
  function switchDay(to){
    if(!form.reportValidity()){select.value=scope;return}
    draw(to)
  }
  // A number field fires change again on blur. Replacing the whole list at
  // that point would discard the button between pointerdown and click.
  let lastInput=null
  form.oninput=e=>{
    if(e.target===select)return
    lastInput=e.target
    change(e.target)
  }
  form.onchange=e=>{
    if(e.target===select)switchDay(+select.value)
    else if(lastInput!==e.target)change(e.target)
    lastInput=null
  }
  form.onclick=e=>{
    const b=e.target.closest('button')
    if(!b||b.disabled)return
    if(b.id==='earlier-start'){
      field('start').value=b.dataset.start
      change(field('start'))
      field('start').focus()
      return
    }
    if(b===forward||b===back){switchDay(scope+(b===back?-1:1));return}
    if(b.dataset.timeDay!=null){switchDay(+b.dataset.timeDay);return}
    if(b.dataset.nudge){
      const input=b.parentNode.querySelector('input')
      input.value=Math.min(+input.max,Math.max(0,(input.valueAsNumber||0)+Number(b.dataset.nudge)))
      change(input)
    }
    if(b.dataset.clear){
      const j=b.dataset.clear
      field('at-'+j).value=''
      field('tomorrow-'+j).checked=false
      change(field('at-'+j))
    }
    if(b.dataset.unify&&form.reportValidity()){
      for(const day of draft.days){
        if(b.dataset.unify==='clock')delete day.clock
        else for(const [id,value] of Object.entries(day.times??{})){
          delete value.minutes
          setTime(day,id,value)
        }
      }
      refresh()
    }
    if(b===reset){
      if(scope<0)delete draft.clock
      else{
        delete draft.days[scope].clock
        delete draft.days[scope].times
      }
      draw(scope)
    }
  }
  form.onsubmit=e=>{
    e.preventDefault()
    if(form.reportValidity())apply(draft)
  }
  draw(scope,focus)
}
