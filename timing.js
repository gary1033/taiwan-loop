// Schedule math uses integer minutes from the itinerary day's midnight in
// Taiwan. No device time zone or real-time traffic data enters the estimates.
export const dayMinutes=1440
export const defaultsClock=Object.freeze({start:480,end:1200,sight:60,meal:60,buffer:60})
export const clockKeys=['start','end','sight','meal','buffer']
export const dayKeys=['start','end']
export const stopKeys=['minutes','at']
export const maxValue={start:1439,end:2879,sight:1440,meal:1440,buffer:1440,minutes:1440,at:2879}
export const clockFor=(trip,day)=>({...defaultsClock,...trip.clock,...day?.clock})
export function onDate(date,minute){
  if(!date||!minute||minute<dayMinutes)return date
  const day=new Date(date)
  day.setDate(day.getDate()+Math.floor(minute/dayMinutes))
  return day
}
export const clockText=n=>[Math.floor(n/60)%24,n%60].map(x=>String(x).padStart(2,'0')).join(':')
export const timeText=n=>n<1440?clockText(n):(n<2880?'隔天 ':Math.floor(n/1440)+' 天後 ')+clockText(n)
export function minutesOf(s){
  return typeof s==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(-2)):null
}
export function period(n){
  if(n<60)return n+' 分'
  return Math.floor(n/60)+' 小時'+(n%60?' '+n%60+' 分':'')
}

const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)
export function validClock(value,keys=clockKeys){
  return value===undefined||(record(value)&&Object.keys(value).length>0&&Object.entries(value).every(
    ([k,n])=>keys.includes(k)&&Number.isInteger(n)&&n>=0&&n<=maxValue[k]))
}
export function validTimes(day,get){
  if(!validClock(day.clock,dayKeys))return false
  if(day.times===undefined)return true
  return record(day.times)&&Object.keys(day.times).length>0&&Object.entries(day.times).every(([id,v])=>
    (day.via.includes(id)||id===day.to)&&record(v)&&validClock(v,stopKeys)&&(v.at===undefined||get(id)?.food))
}
export function setTime(day,id,value){
  if(value&&Object.keys(value).length){
    day.times??={}
    // Use an own data property even while parsing an unvalidated share link.
    Object.defineProperty(day.times,id,{value:{...value},enumerable:true,configurable:true,writable:true})
  }else if(day.times){
    delete day.times[id]
    if(!Object.keys(day.times).length)delete day.times
  }
}

// Optional base-36 fields keep unchanged and older itineraries byte-identical.
// The @ delimiter is absent from all place IDs and mode codes.
export function packTime(token,values,keys){
  if(!values)return token
  return token+'@'+keys.map(k=>values[k]?.toString(36)??'').join('.').replace(/\.+$/,'')
}
export function unpackTime(token,keys){
  const [id,extension,...rest]=token.split('@')
  if(extension===undefined)return [id]
  const fields=extension.split('.'),values={}
  if(!id||rest.length||fields.length>keys.length||!fields.at(-1))throw Error('時間欄位不完整')
  fields.forEach((field,i)=>{
    if(!field)return
    if(!/^[0-9a-z]{1,3}$/.test(field))throw Error('時間格式不正確')
    values[keys[i]]=parseInt(field,36)
  })
  if(!validClock(values,keys))throw Error('時間超出範圍')
  return [id,values]
}

// Round the whole day's estimate once. Allocate its minutes to legs in
// proportion to travel time, with at least one minute per nonzero leg.
export function travelMinutes(legs){
  const total=legs.reduce((sum,l)=>sum+l.min,0)
  if(!total)return legs.map(()=>0)
  const moving=legs.filter(l=>l.min>0).length
  const target=5*Math.max(Math.ceil(moving/5),Math.round(total/5))
  let elapsed=0,assigned=0,remaining=moving
  return legs.map(l=>{
    if(!l.min)return 0
    elapsed+=l.min
    remaining--
    const until=Math.max(assigned+1,Math.min(target-remaining,Math.round(elapsed/total*target)))
    const minutes=until-assigned
    assigned=until
    return minutes
  })
}

export function defaultStay(d,j,p,clock){
  const visit=d.manual&&j>=d.offset&&j<d.offset+d.visits
  if((!j&&!visit)||p.hostel)return 0
  if(p.food)return clock.meal
  if(!visit&&j===d.stops.length-1&&(d.last||d.from===d.to))return 0
  // Transfer points, unlike attractions, don't assume an extra hour.
  if(p.station!=null||/^c\d+$/.test(p.id)||/車站$/.test(p.name)&&!p.guide)return 0
  return clock.sight
}

// Keep the unshifted arrival visible, even if a meal has a target time.
// Service starts on arrival or at the target, whichever is later.
export function timetable(d,trip,get){
  const day=trip.days[d.i]
  const clock=clockFor(trip,day)
  const {start,end,buffer}=clock
  const travel=travelMinutes(d.legs)
  let now=start,sights=0,meals=0,waiting=0
  const rows=d.stops.map((id,j)=>{
    const place=get(id)
    const leg=j?travel[j-1]:0
    const arrival=now+leg
    const visit=d.manual&&j>=d.offset&&j<d.offset+d.visits
    const custom=(d.manual?visit:j)&&!place.hostel?day.times?.[id]:undefined
    const suggested=defaultStay(d,j,place,clock)
    const minutes=custom?.minutes??suggested
    const at=place.food?custom?.at:undefined
    const wait=at==null?0:Math.max(0,at-arrival)
    const late=at==null?0:Math.max(0,arrival-at)
    const begin=arrival+wait
    now=begin+minutes
    if(place.food)meals+=minutes
    else sights+=minutes
    waiting+=wait
    return {id,j,leg,arrival,at,wait,late,begin,minutes,suggested,leave:now,...(visit?{visit:true}:{})}
  })
  const moving=travel.reduce((sum,n)=>sum+n,0)
  const total=now-start,slack=end-now
  const lateMeals=rows.filter(r=>r.late>0)
  const next=trip.days[d.i+1]
  const overlap=next?Math.max(0,now-(dayMinutes+clockFor(trip,next).start)):0
  // Work backwards to check whether leaving earlier can actually solve the
  // conflict. An anchored meal may make the deadline impossible at any start.
  let latest=next?Math.min(end,dayMinutes+clockFor(trip,next).start):end
  for(let i=rows.length-1;i>=0;i--){
    const r=rows[i]
    latest-=r.minutes
    if(r.at!==undefined){
      if(r.at>latest){latest=null;break}
      latest=r.at
    }
    latest-=r.leg
  }
  if(latest!==null)latest=latest<0?null:Math.min(latest,dayMinutes-1)
  const level=overlap||slack<0||lateMeals.length?'over':slack<buffer||slack===0?'tight':'ok'
  return {rows,start,end,buffer,finish:now,slack,moving,sights,meals,waiting,total,lateMeals,overlap,latest,level}
}
