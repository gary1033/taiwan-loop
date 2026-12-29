import {get,modes,encode} from './planner.js'
import {terrainBounds} from './atlas.js'
import {rangeText,durationText,mealLabels,weeklyRest} from './calendar.js'
import {timeText,onDate,period} from './timing.js'
import {levelText} from './timing-ui.js'
import {dateText,routeDistance} from './ui.js'
import {backupText} from './trip-files.js'

// Draw the same local terrain and geographic route at print resolution.
// Never capture the visible viewport, street tiles, UI or personal annotations.
async function routeArt(days){
  const image=new Image()
  image.src=new URL('./assets/terrain.webp',import.meta.url).href
  await image.decode()
  const canvas=document.createElement('canvas')
  const w=532,h=284
  canvas.width=w*3
  canvas.height=h*3
  const ctx=canvas.getContext('2d',{alpha:false})
  if(!ctx)throw Error('無法繪製路線')
  ctx.scale(3,3)
  ctx.fillStyle='#d9f0f4'
  ctx.fillRect(0,0,w,h)
  const merc=y=>Math.log(Math.tan(Math.PI/4+y*Math.PI/360))*180/Math.PI
  const unit=239/(merc(25.32)-merc(21.88))
  const xy=([lon,lat])=>[391+(lon-120.97)*unit,23+(merc(25.32)-merc(lat))*unit]
  const location=id=>xy([get(id).lon,get(id).lat])
  const [[south,west],[north,east]]=terrainBounds
  const [x,y]=xy([west,north]),[x1,y1]=xy([east,south])
  ctx.drawImage(image,x,y,x1-x,y1-y)
  const wash=ctx.createLinearGradient(232,0,340,0)
  wash.addColorStop(0,'#edf7f5')
  wash.addColorStop(1,'rgba(237,247,245,0)')
  ctx.fillStyle=wash
  ctx.fillRect(0,0,w,h)
  ctx.lineJoin='round'
  ctx.lineCap='round'
  for(const outline of [true,false])for(const d of days){
    ctx.beginPath()
    for(const l of d.legs){
      ctx.moveTo(...xy(l.line[0]))
      for(const p of l.line.slice(1))ctx.lineTo(...xy(p))
    }
    ctx.lineWidth=outline?5.3:2.85
    ctx.strokeStyle=outline?'#fff':d.color
    ctx.stroke()
  }
  function pin([x,y],color,r,label){
    ctx.fillStyle=color
    ctx.strokeStyle='white'
    ctx.lineWidth=1.7
    ctx.beginPath()
    ctx.arc(x,y,r,0,Math.PI*2)
    ctx.fill()
    ctx.stroke()
    if(label){
      ctx.font='bold 9.5px Arial, sans-serif'
      ctx.fillStyle='white'
      ctx.textAlign='center'
      ctx.textBaseline='middle'
      ctx.fillText(label,x,y+.35)
    }
  }
  const origin=days.find(d=>d.from)?.from
  const first=origin&&location(origin)
  const marked=first?[first]:[]
  for(const d of days){
    if(!d.to)continue
    const p=location(d.to)
    const label=days.length<=15&&marked.every(b=>Math.hypot(b[0]-p[0],b[1]-p[1])>19)
    if(label)marked.push(p)
    pin(p,d.color,label?9:3,label?String(d.i+1):'')
  }
  if(first){
    pin(first,'#143f50',10,'')
    ctx.fillStyle='white'
    ctx.fillRect(first[0]-3.5,first[1]-5.5,1.5,11)
    ctx.fillRect(first[0]-2.5,first[1]-5.5,6.5,5.5)
  }
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.94))
  return new Uint8Array(await blob.arrayBuffer())
}

function stop(d,r){
  const p=get(r.id),slot=d.meals[p.id],last=r.j===d.stops.length-1
  const departure=!r.j&&!r.visit&&d.offset!==0
  const tag=departure?'出發':p.hostel?'住宿':p.food?mealLabels[slot]||'用餐':last&&!r.visit?(d.last?'終點':'抵達點'):p.station!=null?'車站':'景點'
  const kind=departure?'start':p.hostel?'bed':p.food?'food':'place'
  const info=[]
  const date=onDate(d.date,r.begin)
  if(!departure){
    if(p.hostel)info.push((p.area||'')+(p.street||''),p.phone||'')
    else if(p.food){
      info.push(p.dishes.join('、'))
      if(r.at!=null)info.push('預計 '+timeText(r.at)+' 用餐')
      if(r.wait)info.push('等候 '+period(r.wait))
      if(r.late)info.push('晚到 '+period(r.late))
      if(weeklyRest(p,date))info.push('可能公休')
    }else if(p.note)info.push(p.note)
  }
  return {
    name:p.name,tag,kind,info:info.filter(Boolean).join('  /  '),area:p.area||p.city,
    arrival:timeText(r.arrival),leave:r.leave===r.arrival?'':timeText(r.leave),
    stay:!departure&&p.hostel?'需求 '+d.group.summary:r.minutes?(p.food?'用餐 ':'停留 ')+period(r.minutes):'',leg:r.j?period(r.leg):'',
    url:'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.lat+','+p.lon),
    warn:r.late>0||weeklyRest(p,date)
  }
}
function bookDay(d,previous){
  const s=d.schedule
  const parts=[['移動',s.moving],['停留',s.sights],['用餐',s.meals],['等候',s.waiting]].filter(a=>a[1])
  const notes=[]
  if(previous?.schedule.overlap)notes.push('與前一天重疊 '+period(previous.schedule.overlap))
  if(s.slack<0)notes.push('超出目標 '+period(-s.slack))
  else if(s.level==='tight')notes.push('剩餘 '+period(s.slack)+'，緩衝目標 '+period(s.buffer))
  if(s.lateMeals.length)notes.push(s.lateMeals.length+' 餐可能晚到')
  if(s.overlap)notes.push('與隔天重疊 '+period(s.overlap))
  if(!s.meals&&s.total>=240)notes.push('未計用餐時間')
  if(!d.last&&!d.stay)notes.push('尚未選住宿')
  return {
    number:d.i+1,color:d.color,date:dateText(d.date),from:get(d.from)?.city||'',to:get(d.to)?.city||'',
    distance:routeDistance(d.km),estimate:routeDistance(d.km,true),
    need:d.last?'':d.group.summary,
    mode:modes[d.mode].label,start:timeText(s.start),finish:timeText(s.finish),end:timeText(s.end),
    pace:levelText(s),level:s.level,total:period(s.total),parts:parts.map(([label,n])=>label+' '+period(n)),
    note:notes.join('  /  '),stops:s.rows.map(r=>stop(d,r))
  }
}
export function bookData(trip,days,base){
  const code=encode(trip)
  return {
    title:trip.end===-1||trip.start===trip.end?'台灣環島行程':'台灣旅行計畫',people:trip.people??1,
    from:get(days.find(d=>d.from)?.from)?.city||'',to:get(days.findLast(d=>d.to)?.to)?.city||'',direction:trip.manual?'自由行':trip.dir===1?'順時針':'逆時針',
    mode:days.every(d=>d.mode===trip.mode)?modes[trip.mode].label:'混合交通',
    date:trip.date?rangeText(trip.date,days.length):'未指定日期',
    duration:durationText(days.length),distance:routeDistance(days.reduce((n,d)=>n+d.km,0),true),
    stops:new Set(days.flatMap(d=>d.stops)).size,
    foods:days.reduce((n,d)=>n+d.stops.filter(id=>get(id).food).length,0),
    stays:days.filter(d=>d.stay).length,issues:days.filter(d=>d.schedule.level!=='ok').length,
    days:days.map((d,i)=>bookDay(d,days[i-1])),backup:backupText(trip),
    // Avoid very long annotation targets in PDF viewers. Even a year-long
    // itinerary can be restored from the attached file without a URL.
    url:code.length+base.length<1900?base+'#trip='+code:base,
    direct:code.length+base.length<1900
  }
}

export async function makeBook(trip,days,signal,report){
  const data=bookData(trip,days,location.origin+location.pathname)
  report('正在繪製 '+days.length+' 天的路線…')
  const artwork=await routeArt(days)
  signal.throwIfAborted()
  report('正在準備繁體中文字型與時間表…')
  if(!window.Worker){
    const {buildBook}=await import('./pdf-layout.js')
    return new Blob([await buildBook(data,artwork,report)],{type:'application/pdf'})
  }
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./pdf-worker.js',import.meta.url),{type:'module'})
    const finish=(callback,value)=>{
      worker.terminate()
      signal.removeEventListener('abort',cancel)
      callback(value)
    }
    const cancel=()=>finish(reject,new DOMException('匯出已取消','AbortError'))
    signal.addEventListener('abort',cancel,{once:true})
    worker.onerror=()=>finish(reject,Error('PDF 模組無法載入'))
    worker.onmessage=({data:result})=>{
      if(result.message)report(result.message)
      else if(result.error)finish(reject,Error(result.error))
      else finish(resolve,new Blob([result.bytes],{type:'application/pdf'}))
    }
    worker.postMessage({data,artwork},[artwork.buffer])
  })
}
