// ISO civil dates are counted in UTC, independent of daylight-saving offsets.
// Only create local dates at noon when displaying them in the calendar.
export const maxDays=365
export const defaultDays=5
export const maxVisits=12
export const mealLabels=['未指定','早餐','午餐','下午茶','晚餐','宵夜']
export const weeklyRest=(p,date)=>!!(date&&p.rest?.includes('日一二三四五六'[date.getDay()]))
export function validDate(iso){
  if(typeof iso!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(iso)||iso.startsWith('0000'))return false
  const date=new Date(iso)
  return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===iso
}
export function shiftDate(iso,delta){
  if(!validDate(iso)||!Number.isInteger(delta))return ''
  const date=new Date(iso)
  date.setUTCDate(date.getUTCDate()+delta)
  const year=date.getUTCFullYear()
  return year>=1&&year<=9999?date.toISOString().slice(0,10):''
}
export function dateSpan(start,end){
  return validDate(start)&&validDate(end)?(Date.parse(end)-Date.parse(start))/86400000+1:0
}
export const validLength=count=>Number.isInteger(count)&&count>=1&&count<=maxDays
export const durationText=count=>count===1?'1 日遊':count+' 天 '+(count-1)+' 夜'
export function rangeText(start,count){
  const last=shiftDate(start,count-1)
  if(!last)return '設定日期'
  const short=iso=>iso.slice(5).split('-').map(Number).join('/')
  return start.slice(0,4)+'/'+short(start)+(count===1?'':' – '+(last.slice(0,4)===start.slice(0,4)?'':last.slice(0,4)+'/')+short(last))
}
export function setMeal(day,id,slot){
  if(!day.via.includes(id)||!mealLabels[slot]||!Number.isInteger(slot))return
  if(slot){
    day.meals??={}
    day.meals[id]=slot
  }else removeMeal(day,id)
}
export function removeMeal(day,id){
  if(!day.meals)return
  delete day.meals[id]
  if(!Object.keys(day.meals).length)delete day.meals
}
