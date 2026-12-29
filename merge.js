import {decode,encode,get,modes,valid} from './planner.js'
import {maxVisits,mealLabels} from './calendar.js'
import {timeText,period} from './timing.js'
import {roomTypes} from './party.js'

const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
const same=(a,b)=>a===b||(Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>same(x,b[i])))||
  (object(a)&&object(b)&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&same(a[k],b[k])))

// Only combine independent additions/deletions with the original relative
// order intact. Reordering an overlapping list needs an explicit decision.
function mergeStops(base,local,remote){
  if([base,local,remote].some(a=>new Set(a).size!==a.length))return null
  const anchors=new Set(base),added=new Map()
  for(const list of [remote,local]){
    const common=list.filter(id=>anchors.has(id))
    if(!same(common,base.filter(id=>list.includes(id))))return null
    let after=''
    for(const id of list){
      if(anchors.has(id)){after=id;continue}
      if(added.has(id)&&added.get(id)!==after)return null
      added.set(id,after)
    }
  }
  const result=[]
  for(const anchor of ['',...base]){
    if(anchor&&local.includes(anchor)&&remote.includes(anchor))result.push(anchor)
    for(const [id,after] of added)if(anchor===after)result.push(id)
  }
  return result.length<=maxVisits?result:null
}

const labels={people:'同行人數',room:'住宿房型',clock:'時間設定',start:'出發',end:'結束',sight:'景點時長',
  meal:'用餐時長',meals:'餐別',buffer:'時間緩衝',mode:'交通',date:'旅行日期',times:'各站時間',
  via:'站點順序',to:'抵達點',stay:'住宿',minutes:'停留時間',at:'用餐時刻',dir:'方向',from:'出發地'}
const readable=path=>path.map(k=>labels[k]??get(k)?.name??k).join(' · ')
function display(path,v){
  const key=path.at(-1)
  if(key==='people')return (v??1)+' 人'
  if(key==='room')return v==null&&path.length>1?'依全程':roomTypes.get(v??0)
  if(key==='via')return v.map(id=>get(id).name).join(' → ')||'沒有中途站'
  if(key==='to'||key==='stay')return get(v)?.name??'未選擇'
  if(path.at(-2)==='meals')return mealLabels[v??0]
  if(v==null||v==='')return '未指定'
  if(['start','end','at'].includes(key))return timeText(v)
  if(['sight','meal','buffer','minutes'].includes(key))return period(v)
  if(key==='mode')return modes[v].label
  return String(v)
}

export function mergeTrips(base,local,remote,preferLocal=true){
  const conflicts=[],details=[]
  const entire=()=>({trip:preferLocal?local:remote,conflicts:['路線、天數或跨日調整'],details:[]})
  if(same(local,remote)||same(base,remote))return {trip:local,conflicts}
  if(same(base,local))return {trip:remote,conflicts}
  // A new route can renumber every day. Never apply a time/hostel to a
  // different day by matching only its former array offset.
  if([local,remote].some(t=>t.days.length!==base.days.length||
    ['start','end','dir','from'].some(k=>t[k]!==base[k])))return entire()
  const locations=t=>{
    const map=new Map()
    t.days.forEach((d,i)=>d.via.forEach(id=>{
      if(!map.has(id))map.set(id,[])
      map.get(id).push(i)
    }))
    return map
  }
  const [before,ours,theirs]=[base,local,remote].map(locations)
  for(const [id,days] of before){
    const a=ours.get(id),b=theirs.get(id)
    if(!same(a,b)&&!same(days,a)&&!same(days,b))return entire()
  }

  function combine(o,a,b,path){
    if(same(a,b)||same(o,b))return a
    if(same(o,a))return b
    const key=path.at(-1)
    if(key==='days')return o.map((day,i)=>combine(day,a[i],b[i],['第 '+(i+1)+' 天']))
    if(key==='via'){
      const stops=mergeStops(o,a,b)
      if(stops)return stops
    }
    if([o,a,b].every(v=>v===undefined||object(v))&&[o,a,b].some(object)){
      const merged={}
      for(const k of new Set([o,a,b].flatMap(v=>Object.keys(v??{})))){
        const value=combine(o?.[k],a?.[k],b?.[k],[...path,k])
        if(value!==undefined)merged[k]=value
      }
      return Object.keys(merged).length?merged:undefined
    }
    const name=readable(path)
    conflicts.push(name)
    details.push({name,mine:display(path,a),other:display(path,b)})
    return preferLocal?a:b
  }
  const trip=combine(base,local,remote,[])
  if(!valid(trip))return entire()
  return {trip,conflicts,details}
}

export function readRoute(route){
  const result=decode(route)
  if(!result||result.missing||encode(result.trip)!==route)throw Object.assign(Error('請確認行程版本'),{code:'route-invalid'})
  return result.trip
}

export function mergeRoutes(base,local,remote,preferLocal=true){
  const result=mergeTrips(...[base,local,remote].map(readRoute),preferLocal)
  return {route:encode(result.trip),conflicts:result.conflicts,details:result.details??[]}
}
