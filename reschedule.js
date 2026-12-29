import {cityPoint,distance,get,plan,valid} from './planner.js'
import {maxVisits,validLength} from './calendar.js'
import {setTime} from './timing.js'

export function customized(trip){
  const {start,end,mode,dir,date}=trip
  const base=plan({start,end,mode,dir,date},trip.days.length)
  return base.days.some((d,i)=>{
    const current=trip.days[i]
    return current.stay||current.room!==undefined||current.times||current.clock||d.to!==current.to||d.mode!==current.mode||current.via.join(',')!==d.via.join(',')
  })
}

function part(day,via,to,stay,room){
  const value={mode:day.mode,via,to}
  if(stay)value.stay=stay
  if(room!==undefined)value.room=room
  const assigned=via.filter(id=>day.meals?.[id]).map(id=>[id,day.meals[id]])
  if(assigned.length)value.meals=Object.fromEntries(assigned)
  if(day.clock)value.clock={...day.clock}
  for(const id of [...via,to])if(day.times?.[id])setTime(value,id,day.times[id])
  return value
}

const from=(trip,i)=>i?trip.days[i-1].to:trip.from
const extent=(start,day)=>{
  let length=0,at=start
  for(const id of [...day.via,day.to]){
    length+=distance(at,id)
    at=id
  }
  return length
}

// A split turns an existing attraction into a destination. Meals stay as
// editable visits, and a selected hostel stays on its original side of the split.
function divide(trip){
  let best=-1,choice
  for(const [i,d] of trip.days.entries()){
    let at=from(trip,i)
    const total=extent(at,d)
    let km=0
    for(const [j,id] of d.via.entries()){
      km+=distance(at,id)
      at=id
      if(get(id).food)continue
      const utility=Math.min(km,total-km)+.1*d.via.length
      if(utility>best){best=utility;choice={i,j}}
    }
  }
  if(!choice)return false
  const {i,j}=choice,day=trip.days[i]
  trip.days.splice(i,1,part(day,day.via.slice(0,j),day.via[j]),
    part(day,day.via.slice(j+1),day.to,day.stay,day.room))
  return true
}

// Combine neighbouring days. Prefer an unbooked night, then matching modes,
// then the shortest total transfer. Never silently discard visits to hit a cap.
function combine(trip){
  const {days}=trip
  let best=Infinity,choice
  for(let i=0;i<days.length-1;i++){
    const a=days[i],b=days[i+1],start=from(trip,i)
    const keep=a.to!==start&&a.to!==b.to
    const via=[...a.via,...(keep?[a.to]:[]),...b.via]
    if(via.length>maxVisits||new Set(via).size!==via.length)continue
    const score=(a.stay?1e6:0)+(a.mode!==b.mode?1e4:0)+extent(start,a)+extent(a.to,b)
    if(score>=best)continue
    // The first departure and the second finish target frame the merged day.
    const clock={}
    if(a.clock?.start!==undefined)clock.start=a.clock.start
    if(b.clock?.end!==undefined)clock.end=b.clock.end
    const merged=part({...a,meals:{...a.meals,...b.meals},times:{...a.times,...b.times},
        clock:Object.keys(clock).length?clock:undefined},via,b.to,b.stay,b.room)
    choice={i,merged}
    best=score
  }
  if(!choice)return false
  days.splice(choice.i,2,choice.merged)
  return true
}

export function reschedule(original,count,date=original.date,mode=original.mode){
  if(!validLength(count))return null
  const trip=JSON.parse(JSON.stringify(original))
  trip.date=date
  if(mode!==original.mode){
    trip.mode=mode
    for(const day of trip.days)day.mode=mode
    trip.from=cityPoint(trip.start,mode==='rail')
    const day=trip.days.at(-1),old=day.to
    day.to=cityPoint(trip.end<0?trip.start:trip.end,mode==='rail')
    if(old!==day.to&&!day.via.includes(old))setTime(day,old,null)
  }
  while(trip.days.length>count)if(!combine(trip))return null
  while(trip.days.length<count){
    if(divide(trip))continue
    // Keep the chosen return destination. Extra free days are editable.
    const last=trip.days.at(-1)
    while(trip.days.length<count)trip.days.push({mode:last.mode,to:last.to,via:[]})
  }
  return valid(trip)?trip:null
}
