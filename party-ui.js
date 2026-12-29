import {maxPeople,roomTypes,rooms,setParty,validPeople} from './party.js'
import {icon} from './ui.js'

export const roomOptions=choice=>[...roomTypes].map(([value,label])=>
  `<option value="${value}" ${choice===value?'selected':''}>${label}</option>`).join('')

export function partyFields(t){
  const group=rooms(t.people,t.room)
  return `<div class="party-fields">
    <div class="party-grid">
      <div><label for="travelers">同行人數</label>
        <div class="people-counter">
          <button type="button" data-party-step="-1" aria-label="減少一人">${icon('minus',17)}</button>
          <input type="number" inputmode="numeric" min="1" max="${maxPeople}" required name="people" id="travelers" value="${group.people}">
          <button type="button" data-party-step="1" aria-label="增加一人">${icon('plus',17)}</button>
        </div>
      </div>
      <label class="room-choice">每晚住宿需求<select name="room">${roomOptions(group.room)}</select></label>
    </div>
    <div class="room-preview" role="status"></div>
  </div>`
}

export function bindParty(form){
  const count=form.elements.people,room=form.elements.room
  for(const b of form.querySelectorAll('[data-party-step]')){
    b.onclick=()=>{
      count.value=Math.min(maxPeople,Math.max(1,(count.valueAsNumber||1)+Number(b.dataset.partyStep)))
      count.dispatchEvent(new Event('input',{bubbles:true}))
    }
  }
  return (oneDay=false)=>{
    const people=count.valueAsNumber,capacity=Number(room.value)
    const output=form.querySelector('.room-preview')
    room.disabled=oneDay
    form.querySelector('[data-party-step="-1"]').disabled=people<=1
    form.querySelector('[data-party-step="1"]').disabled=people>=maxPeople
    output.classList.toggle('problem',!validPeople(people))
    if(!validPeople(people)){
      output.textContent='請填 1 至 '+maxPeople+' 的整數。'
      return null
    }
    const g=rooms(people,capacity)
    output.textContent=oneDay?people+' 人同行 · 一日遊不需要住宿':g.summary+' · '+g.detail
    return g
  }
}

export function editParty(t,popup,apply){
  const overrides=t.days.filter(d=>d.room!=null).length
  const one=t.days.length===1
  popup('同行人數與分房',`<form id="party-form">
    ${partyFields(t)}
    ${!one&&overrides?`<label class="reset-rooms"><input type="checkbox" name="allRooms">全程套用，取代 ${overrides} 晚的個別設定</label>`:''}
    <p class="note">包含自己在內。同行人數和共編人數分開計算。${one?'':'可在「住宿規劃」為不同晚上選擇房型。房間與床位為估算需求，請向旅宿確認空房和價格。'}</p>
    <button class="primary wide-action" type="submit">套用至行程</button></form>`,'party-modal')
  const form=document.getElementById('party-form')
  const read=bindParty(form)
  const update=()=>{form.querySelector('[type=submit]').disabled=!read(one)}
  form.oninput=form.onchange=update
  form.onsubmit=e=>{
    e.preventDefault()
    const g=read(one)
    if(!g)return
    const value=structuredClone(t)
    setParty(value,g.people,g.room)
    if(form.elements.allRooms?.checked)for(const day of value.days)delete day.room
    apply(value)
  }
  update()
}
