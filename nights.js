import {get} from './planner.js'
import {esc,icon,dateText} from './ui.js'

// A quote and a reservation status are personal. Never store them in the trip
// or in the URL. An undated draft cannot be confused with a dated booking.
export function nightKey(d){
  const date=d.date
  const stamp=date?[date.getFullYear(),date.getMonth()+1,date.getDate()].join('-'):'draft-'+d.i
  return 'taiwan-loop.night.1.'+d.stay+'.'+stamp
}
export function totals(states){
  const priced=states.filter(n=>Number.isInteger(n.cost)&&n.cost>=0&&n.cost<=9999999)
  const cost=priced.reduce((s,n)=>s+n.cost,0)
  return {booked:states.filter(n=>n.booked===true).length,count:priced.length,cost}
}
export function nightPanel(days,shared,read){
  const rows=days.slice(0,-1).map(d=>{
    const selected=get(d.stay)
    const saved=shared||!selected?{}:read(nightKey(d),{})
    const cost=Number.isInteger(saved?.cost)?saved.cost:''
    return `<div class="one-night" data-night="${d.i}">
      <div class="night-head">
        <div><b>第 ${d.i+1} 晚</b><span>${dateText(d.date)} ${esc(get(d.to).city)}</span></div>
        <button type="button" class="edit-link" data-action="stays" data-when="${d.i}">${selected?'更換':'挑選青旅'}${icon('chevron-right',15)}</button>
      </div>
      ${selected?`<button class="night-name" data-action="bed-info" data-when="${d.i}" data-id="${selected.id}">${icon('bed-double',16)}${esc(selected.name)}</button>`:
        `<p>${esc(get(d.base).name)}附近，尚未選住宿</p>`}
      ${selected&&!shared?`<div class="booking-note">
        <label>當晚 NT$ <input type="number" inputmode="numeric" min="0" max="9999999" step="1" placeholder="自行填寫" value="${cost}" aria-label="第 ${d.i+1} 晚住宿費用"></label>
        <label><input type="checkbox" ${saved?.booked===true?'checked':''}>已自行訂妥</label>
      </div>`:''}
    </div>`
  })
  return `<section id="night-plan">${rows.join('')}</section>
    ${shared?'<p class="note">這是分享副本。個人的金額與訂房註記不會隨連結分享。</p>':
      `<div id="night-sum" aria-live="polite"></div><p id="storage-status" class="note">金額和訂房註記會依旅宿、日期儲存在本機，不會分享或代訂。未選日期時依第幾晚暫存，選定日期後請重新填寫。</p>`}
    <button class="primary wide-action" data-action="close">完成</button>`
}
