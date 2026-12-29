import {dateSpan,durationText,maxDays,shiftDate,validDate,validLength} from './calendar.js'
import {customized,reschedule} from './reschedule.js'
import {get,plan,describe,modes,resizeManual} from './planner.js'
import {esc,icon} from './ui.js'
import {bindParty,partyFields} from './party-ui.js'
import {setParty} from './party.js'

export function calendarFields(trip){
  const n=trip.days.length
  return `<div class="calendar-fields">
    <div class="duration-row">
      <label for="trip-length">旅行天數</label>
      <div class="duration-stepper">
        <button type="button" data-step="-1" aria-label="減少一天">${icon('minus',17)}</button>
        <input id="trip-length" name="duration" type="number" inputmode="numeric" min="1" max="${maxDays}" required step="1" value="${n}" aria-describedby="date-hint">
        <span>天</span>
        <button type="button" data-step="1" aria-label="增加一天">${icon('plus',17)}</button>
      </div>
      <span id="nights-label"></span>
    </div>
    <div class="preset-days">${[1,3,5,7,10,14].map(n=>`<button type="button" data-length="${n}">${n} 天</button>`).join('')}</div>
    ${partyFields(trip)}
    <div class="field-grid dates-grid">
      <label>出發日期<input type="date" name="date" placeholder="YYYY-MM-DD" min="0001-01-01" max="9999-12-31" value="${esc(trip.date)}"></label>
      <label>回程日期<input type="date" name="until" placeholder="YYYY-MM-DD" min="0001-01-01" max="9999-12-31" value="${shiftDate(trip.date,n-1)}"></label>
    </div>
    <div class="calendar-caption"><span id="date-hint">日期可留白，首尾兩天都算入行程。</span>
      <button type="button" id="clear-dates">清除日期</button></div>
  </div>`
}
export const scheduleFooter=`<label class="keep-custom" hidden><input name="keep" type="checkbox" checked>保留自選景點、美食與順序</label>
   <p class="preview" id="preview"></p>
   <p class="note" id="planNote" aria-live="polite"></p>`

export function bindSchedule(form,trip,apply){
  const field=name=>form.elements.namedItem(name)
  const length=field('duration'),start=field('date'),end=field('until')
  const box=form.querySelector('.keep-custom'),keep=field('keep')
  const submit=form.querySelector('[type=submit]'),preview=form.querySelector('#preview'),note=form.querySelector('#planNote')
  const edited=!trip.manual&&customized(trip)
  const readParty=bindParty(form)
  const nights=trip.days.filter(d=>d.stay).length
  let draft
  function update(source){
    let n=length.valueAsNumber
    const a=start.value,b=end.value
    if(source===end&&b){
      if(a&&b>=a){
        n=dateSpan(a,b)
        length.value=n
      }else if(!a&&validLength(n)){
        start.value=shiftDate(b,1-n)
      }
    }else if(source===length||source===start){
      end.value=validLength(n)?shiftDate(a,n-1):''
    }
    const date=start.value
    end.min=date||'0001-01-01'
    end.max=shiftDate(date,maxDays-1)||'9999-12-31'
    const cfg={start:+field('start').value,end:+field('end').value,dir:+field('dir').value,mode:field('mode').value,date}
    const dest=t=>t.end<0?t.start:t.end
    const routeChanged=cfg.start!==trip.start||dest(cfg)!==dest(trip)||cfg.dir!==trip.dir
    const modeChanged=cfg.mode!==trip.mode
    const resized=n!==trip.days.length
    const preserve=edited&&(resized||modeChanged)&&!routeChanged
    box.hidden=!preserve
    for(const button of form.querySelectorAll('[data-length]'))button.setAttribute('aria-pressed',Number(button.dataset.length)===n)
    for(const button of form.querySelectorAll('[data-step]'))button.disabled=button.dataset.step==='1'?n>=maxDays:n<=1
    form.querySelector('#nights-label').textContent=validLength(n)?(n===1?'不過夜':(n-1)+' 晚'):''
    form.querySelector('#clear-dates').disabled=!start.value&&!end.value
    form.querySelector('#hint').textContent=modes[cfg.mode].hint
    const error=message=>{
      draft=null
      submit.disabled=true
      preview.hidden=true
      note.textContent=message
      note.classList.add('warning')
    }
    const group=readParty(n===1)
    if(!validLength(n))return error('旅行天數可填 1 到 '+maxDays+' 的整數。')
    if(!group)return error('請確認同行人數。')
    if(date&&end.value&&end.value<date)return error('回程日期不能早於出發日期。')
    if((date||end.value)&&(!validDate(date)||shiftDate(date,n-1)!==end.value||!end.value))return error('請確認起訖日期，或清除日期後只設定天數。')
    if(trip.manual){
      if(cfg.start<0&&cfg.end===-1)return error('請先選擇出發地，或將終點留白。')
      const value=resizeManual(trip,cfg,n)
      if(!value)return error('縮短後會移除已選地點或住宿。請先將它們移到保留的日期，或移除後再縮短。')
      setParty(value,group.people,group.room)
      draft={value,replan:false,resized}
      preview.hidden=false
      preview.textContent=durationText(n)+' · '+group.people+' 人同行'
      note.classList.remove('warning')
      note.textContent='起訖地點都能留白。只會排入你選的地點，增加天數會新增空白日。'
      submit.disabled=false
      return
    }
    const replan=routeChanged||((resized||modeChanged)&&!(preserve&&keep.checked))
    const value=replan?plan(cfg,n):resized||modeChanged?reschedule(trip,n,date,cfg.mode):{...trip,date}
    if(!value)return error('縮短後無法保留所有地點。請增加天數，或取消勾選，讓網站重新規劃。')
    value.end=cfg.end
    setParty(value,group.people,group.room)
    if(replan){
      if(trip.clock)value.clock={...trip.clock}
      for(const [i,day] of value.days.entries()){
        if(trip.days[i]?.clock)day.clock={...trip.days[i].clock}
      }
    }
    draft={value,replan,resized}
    const route=describe(value)
    const names=[get(value.from).city,...route.map(d=>get(d.to).city)]
    const path=names.length<=10?names.join(' → '):[...names.slice(0,3),'…',...names.slice(-3)].join(' → ')
    preview.hidden=false
    preview.textContent=durationText(n)+' · '+path
    const notes=[]
    if(replan&&edited)notes.push('重新規劃會取代自選景點、美食、各站時間和住宿，可復原上一步。')
    else if(resized&&!replan){
      const removed=nights-route.filter(r=>r.stay).length
      notes.push('沿原順序拆分或合併行程。'+(removed?'將移除 '+removed+' 晚住宿。':'')+'請核對時間、住宿日期和每日交通方式。')
    }else if(!replan&&!modeChanged)notes.push('調整日期或人數會保留已選地點和個別分房。')
    if(n>1&&(group.people!==(trip.people??1)||group.room!==(trip.room??0)))notes.push('更改人數或房型後，請重新核對住宿費與訂房狀態。')
    if(!replan&&modeChanged)notes.push('保留自選地點，每天改搭'+modes[cfg.mode].label+'。請核對起訖地點和接駁。')
    if(!replan&&nights&&date!==trip.date)notes.push('費用與已訂註記依入住日分開，請核對新日期。')
    if(route.some(d=>d.min>480||(d.mode==='bike'&&d.km>100))){
      notes.push('部分天數移動時間較長，建議增加天數或縮短路線。')
    }
    if(!notes.length)notes.push('按距離分配每天的抵達點，之後可再選景點和美食。')
    note.textContent=notes.join('')
    note.classList.toggle('warning',(replan&&edited)||route.some(d=>d.min>480))
    // Replacing the submit button's text while a field blurs cancels the
    // pending click on WebKit, even when the text has not changed.
    const label=replan?'重新規劃 '+n+' 天'+(edited?'，取代自選內容':''):resized?'調整為 '+n+' 天':'套用設定'
    if(submit.textContent!==label)submit.textContent=label
    submit.disabled=false
  }
  form.oninput=e=>update(e.target)
  form.onchange=e=>{
    if(e.target===end&&!end.value&&!end.validity.badInput)start.value=''
    update(e.target)
  }
  for(const button of form.querySelectorAll('[data-step],[data-length]'))button.onclick=()=>{
    length.value=button.dataset.length??Math.max(1,Math.min(maxDays,(length.valueAsNumber||1)+Number(button.dataset.step)))
    update(length)
  }
  form.querySelector('#clear-dates').onclick=()=>{
    start.value=''
    end.value=''
    update(start)
  }
  form.onsubmit=e=>{
    e.preventDefault()
    update()
    if(draft)apply(draft.value,draft.replan,draft.resized)
  }
  update()
}
