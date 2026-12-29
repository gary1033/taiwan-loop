import {get} from './planner.js'

export const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
export const icon=(id,size=18)=>`<svg aria-hidden="true" class="icon" width="${size}" height="${size}"><use href="vendor/lucide/icons.svg#${id}"/></svg>`
export const btn=(action,label,symbol,extra='')=>`<button type="button" class="round" data-action="${action}" title="${esc(label)}" aria-label="${esc(label)}" ${extra}>${icon(symbol)}</button>`
export const link=(url,text,cls='')=>`<a class="${cls}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${text}</a>`
export const dateText=d=>d? (d.getMonth()+1)+'/'+d.getDate()+'（'+'日一二三四五六'[d.getDay()]+'）':''
export const routeTitle=d=>!d.stops.length?'尚未安排':d.stops.length===1?esc(trim(get(d.from).name,8)):
  `${esc(get(d.from).city)} ${icon('arrow-right',17)} ${esc(get(d.to).city)}`
export const dayBadge=d=>`<b class="day-badge" style="--accent:${d.color}">DAY ${d.i+1}</b>`
export const metric=km=>km<.05?'不足 50 m':km<1?Math.round(km*100)*10+' m':(km>10?Math.round(km):km.toFixed(1))+' km'
export function routeDistance(km,estimate=false){
  if(!km)return '0 km'
  if(km<.05)return metric(km)
  const label=km<1?metric(km):Math.round(km).toLocaleString('en-US')+' km'
  return estimate?'約 '+label:label
}
export const trim=(s,n)=>s.length>n?s.slice(0,n-1)+'…':s
