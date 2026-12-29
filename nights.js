import {get} from './planner.js'
import {esc,icon,dateText} from './ui.js'
import {roomOptions} from './party-ui.js'
import {rooms,quoteTotal} from './party.js'

// A quote and a reservation status are personal. Never store them in the trip
// or in the URL. An undated draft cannot be confused with a dated booking.
export function nightKey(d){
  const date=d.date
  const stamp=date?[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-'):'draft-'+d.i
  const g=d.group??rooms()
  const suffix=g.people===1&&!g.room?'':'.'+g.people+'x'+g.room
  return 'taiwan-loop.night.1.'+d.stay+'.'+stamp+suffix
}
export function totals(states){
  const priced=states.filter(n=>Number.isInteger(n.cost)&&n.cost>=0&&n.cost<=9999999)
  const cost=priced.reduce((s,n)=>s+quoteTotal(n.cost,n.basis,n.group??rooms()),0)
  return {booked:states.filter(n=>n.booked===true).length,count:priced.length,cost}
}
export function nightPanel(days,shared,read,trip){
  const base=rooms(trip.people,trip.room)
  const rows=days.slice(0,-1).map(d=>{
    const selected=get(d.stay)
    const saved=shared||!selected?{}:read(nightKey(d),{})
    const cost=Number.isInteger(saved?.cost)?saved.cost:''
    const choice=trip.days[d.i].room
    return `<div class="one-night" data-night="${d.i}">
      <div class="night-head">
        <div><b>第 ${d.i+1} 晚</b><span>${dateText(d.date)} ${esc(get(d.to)?.city||'')}</span></div>
        <button type="button" class="edit-link" data-action="stays" data-when="${d.i}">${selected?'更換':'挑選青旅'}${icon('chevron-right',15)}</button>
      </div>
      ${selected?`<button class="night-name" data-action="bed-info" data-when="${d.i}" data-id="${selected.id}">${icon('bed-double',16)}${esc(selected.name)}</button>`:
        `<p>${d.base?esc(get(d.base).name)+'附近，':''}尚未選住宿</p>`}
      <div class="night-rooms">
        <select aria-label="第 ${d.i+1} 晚房型" data-night-room="${d.i}">
          <option value="" ${choice===undefined?'selected':''}>依全程 · ${base.type}</option>
          ${roomOptions(choice)}
        </select>
        <b>需 ${d.group.count} ${d.group.unit}</b>
      </div>
      <p class="night-allocation">${d.group.detail}</p>
      ${selected&&!shared?`<div class="booking-note">
        <select class="basis" aria-label="第 ${d.i+1} 晚計價方式">
          <option value="total">整晚總價</option>
          <option value="unit" ${saved?.basis==='unit'?'selected':''}>每${d.group.unit}單價</option>
          ${d.group.room?`<option value="person" ${saved?.basis==='person'?'selected':''}>每人單價</option>`:''}
        </select>
        <label>NT$ <input type="number" inputmode="numeric" min="0" max="9999999" step="1" placeholder="自行填寫" value="${cost}" aria-label="第 ${d.i+1} 晚住宿費用"></label>
        <label><input type="checkbox" ${saved?.booked===true?'checked':''}>已自行訂妥</label>
      </div><p class="night-quote"></p>`:''}
    </div>`
  })
  return `<div class="group-summary">
      <button data-action="party">${icon('users-round',18)}${base.people} 人同行 · ${base.summary}${icon('pencil-line',15)}</button>
      <p>選擇每晚的房型，依人數試算需求。請向旅宿確認空房，這裡不會代訂。</p>
    </div><section id="night-plan">${rows.join('')}</section>
    ${shared?'<p class="note">這是分享副本。個人的金額與訂房註記不會隨連結分享。</p>':
      `<div id="night-sum" aria-live="polite"></div><p id="storage-status" class="note">金額與訂房註記只留在此瀏覽器，不參與共編。更換日期、人數、旅宿或房型會分開記錄。未定日期時依第幾晚暫存。</p>`}
    <button class="primary wide-action" data-action="close">完成</button>`
}
