// Each day has intermediate visits, a destination and an optional bed for the night.
// Keep the last sight even when the user chooses a hostel and starts there tomorrow.
export const modes = {
  car:   { label:'汽車', icon:'car-front', speed:50, nav:'driving', hint:'範例依公路路線概估。加選與調序的路段為示意，請用導航確認。' },
  moto:  { label:'機車', icon:'moto', speed:33, nav:'two-wheeler', hint:'機車線為沿途站點示意。出發前確認車種限制，特別留意蘇花與南迴路段。' },
  rail:  { label:'火車', icon:'train-front', speed:65, nav:'transit', hint:'幹線依台鐵站序示意。另加景點需轉乘，時間未含候車，請查實際班次。' },
  bike:  { label:'自行車', icon:'bike', speed:15, nav:'bicycling', hint:'五天騎完全島強度很高。路線僅示意，建議縮短路程或搭配火車，留意路段限制。' }
}
export const cityNames = ['台北','基隆','宜蘭','花蓮','台東','屏東','高雄','台南','嘉義','雲林','彰化','台中','苗栗','新竹','桃園','新北','南投']
const roadIndex = [0,.4,1.4,4,8,11.5,12,13,14,14.45,15,16,17.55,18,19,19.7,14.8]
const railCity = ['台北','八堵','宜蘭','花蓮','台東','屏東','高雄','台南','嘉義','斗六','彰化','台中','苗栗','新竹','桃園','板橋','南投']
const railTour = '台北 瑞芳 福隆 宜蘭 花蓮 瑞穗 玉里 池上 台東 太麻里 枋寮 潮州 高雄 台南 嘉義 彰化 台中 苗栗 新竹 桃園'.split(' ')
const hubs = [0,3,4,6,11]
const roadRegions = '台北 宜蘭 宜蘭 花蓮 花蓮 花蓮 花蓮 台東 台東 台東 台東 屏東 高雄 台南 嘉義 彰化 台中 台中 新竹 桃園'.split(' ')
export const defaults = {start:0,end:-1,dir:1,mode:'car',date:''}
export const colors = ['#ef5d4e','#ed9419','#1da681','#4185df','#9564d7']
export const dayPhotos = ['cliffs','taitung','kaohsiung','taichung','taipei']
export const points = new Map()
const roadTour = []
let trainLine, carLegs, railStops, tracks
const outings = new Map()
const mod = (x,n) => ((x%n)+n)%n
export const get = id => points.get(id)
const add = (id, data) => {points.set(id,{id,...data});return id}
// OSM (ODbL, Geofabrik 2026-12-28) locations checked against the official
// addresses. The source coordinates for these three points were in other towns.
const correctedLocations={
  '376490000a_000158':[120.46253,23.80194], // 西螺延平老街文化館, 377700460
  '376490000a_000241':[120.377439,23.748414], // 港尾順天宮, 1310853811
  '376530000a_000033':[120.637898,22.838499] // 青葉部落, 4252468454
}
// Preserve existing links to ambiguous, moving or offshore locations but
// don't offer them as new stops without a reliable fixed access point.
const uncertain=new Set(['395000000a_000920','376490000a_000252','376490000a_000048','a15010600h_000138'])
// A county may span several hours of travel. Use its town in route headings
// so a night in Chishang isn't shown as an arrival in Taitung City.
function locationName(area){
  const town=area.slice(3,-1)
  if(town.length>=2&&town.length<=3&&(area[2]==='縣'||area.startsWith('新北市')))return town
  return area.slice(0,2)
}
export function setup(spots, roads, rail, catalog, hostels={items:[]},extra=[]) {
  points.clear()
  outings.clear()
  carLegs = roads
  trainLine = rail.map(({lon,lat})=>[lon,lat])
  roadTour.length = 0
  const guideKeys={6:'a15010100h_000012',7:'a15010100h_000041',9:'376540000a_000429'}
  spots.forEach((p,i) => {
    const guide=guideKeys[i]??p.source.split('attraction_')[1]
    roadTour.push(add('p'+i,{...p,city:roadRegions[i],guide}))
  })
  rail.forEach(({name,lat,lon,area},i)=>{
    if(name==='枋野') return
    add('r'+name,{name:name+'車站',city:name,lon,lat,station:i,area})
  })
  railStops = railTour.map(name=>'r'+name)
  tracks = [...points.values()].filter(p=>p.station!=null).map(p=>trainLine[p.station])
  cityNames.forEach((name,i)=>{
    const station=get('r'+railCity[i])
    if(name==='基隆') add('c1',{name:'基隆車站',city:name,area:'基隆市中山區',lat:25.1346,lon:121.7392})
    else if(name==='南投') add('c16',{name:'南投縣政府',city:name,area:'南投縣南投市',lat:23.9023,lon:120.6905})
    else add('c'+i,{...station,id:'c'+i,city:name})
  })
  for (const [id,name,area,lon,lat,classes] of catalog) {
    const city=locationName(area)
    const title=name==='水社碼頭'&&area==='南投縣魚池鄉'?'日月潭水社碼頭':name.replaceAll('_','・')
    const [x,y]=correctedLocations[id]??[lon,lat]
    const review=uncertain.has(id)?{unlisted:true,note:'此處的抵達位置尚待確認，請另查交通方式及實際入口。'}:{}
    add('a'+id,{name:title,alias:name,area,city,lon:x,lat:y,classes,guide:id,...review})
  }
  for(const id of roadTour){
    const p=get(id), source=get('a'+p.guide)
    p.area=source?.area??(id==='p12'?'高雄市鹽埕區':p.city)
    p.classes=source?.classes??[5,25]
    p.alias=source?.name
  }
  for(const h of hostels.items){
    const city=locationName(h.county+h.town)
    add(h.id,{...h,city,area:h.county+h.town,hostel:true})
  }
  for(const p of extra)add(p.id,{...p,city:locationName(p.area)})
}
const cityPoint = (i,rail) => {
  if(rail) return [1,16].includes(i)?'c'+i:'r'+railCity[i]
  return hubs.includes(i)?roadTour[hubs.indexOf(i)*4]:'c'+i
}
const coord = id => [get(id).lon,get(id).lat]
const kmBetween = ([x,y],[a,b])=>Math.hypot((x-a)*102,(y-b)*111.2)
export const distance = (a,b) => kmBetween(coord(a),coord(b))
const length = line=>line.slice(1).reduce((total,p,i)=>total+kmBetween(line[i],p),0)
// Distances are measured around the loop rather than by how many stops it has.
// The four night stops must stay in travel order, including on short trips.
function overnightStops(candidates, origin, destination) {
  if(candidates.length<4) {
    // A short trip can use the same town as a base on consecutive days.
    const bases = [origin,...candidates,destination]
    return [1,2,3,4].map(i=>bases[Math.round(i*(bases.length-1)/5)])
  }
  // Minimize the sum of squared daily distances for the fixed total distance.
  // This considers the next legs as well when two towns are very close.
  let paths=[{pos:0,cost:0,stops:[]}]
  for(let night=1;night<=5;night++){
    const choices=night===5?[destination]:candidates.slice(night-1)
    paths=choices.map(stop=>{
      let best, cost=Infinity
      for(const path of paths){
        if(path.pos>=stop.pos)break
        const score=path.cost+(stop.pos-path.pos)**2
        if(score<cost){best=path; cost=score}
      }
      return {pos:stop.pos,cost,stops:[...best.stops,stop]}
    })
  }
  return paths[0].stops.slice(0,4)
}

// Additional town centers for short routes or routes that start away from a hub.
// Fractional indices place those towns between successive sights on the road.
const roadTowns = [
  [1.1,'r頭城'],[1.4,'c2'],[1.7,'r羅東'],[1.93,'r蘇澳新'],[2.23,'r南澳'],[2.8,'r新城'],
  [5.56,'a376550000a_000302'],[7.1,'a376540000a_000337'], // 豐濱、成功
  [8.7,'r太麻里'],[9.9,'r大武'],[10.7,'r枋寮'],
  [11.5,'c5'],[12.57,'r岡山'],[13.58,'r新營'],[14.45,'c9'],[17.55,'c12'],[18.64,'r中壢'],[19.7,'c15']
]
const railTowns = '松山 南港 汐止 頭城 礁溪 羅東 蘇澳新 南澳 新城 壽豐 鳳林 關山 知本 大武 屏東 新左營 岡山 新營 斗六 員林 豐原 竹南 中壢 板橋'.split(' ')

function localOuting(base,used){
  if(!outings.has(base)){
    const places=[]
    for(const [id,p] of points) {
      if(!id.startsWith('a') || p.unlisted || /服務中心|車站|停車場|休息區/.test(p.name))continue
      const km=distance(id,base)
      if(km>.2 && km<=7){
        const preferred=/博物館|公園|老街|美術館|文創|夜市|藝文|文化館|歷史|紀念堂|步道|書院/.test(p.name)
        places.push({id,score:km+(preferred?0:2)})
      }
    }
    outings.set(base,places.sort((a,b)=>a.score-b.score))
  }
  return outings.get(base).find(({id})=>used.every(other=>distance(id,other)>.18))?.id
}

export function plan(config) {
  const {start,end,mode,dir}=config
  const finish=end<0?start:end
  const train = mode==='rail'
  const tour=train?railStops:roadTour
  const from=cityPoint(start,train), last=cityPoint(finish,train)
  const days=[]
  if(!train && start===finish && hubs.includes(start)){
    const offset=hubs.indexOf(start)*4
    const stop=i=>tour[mod(offset+i*dir,tour.length)]
    for(let i=0;i<20;i+=4) days.push({via:[stop(i+1),stop(i+2),stop(i+3)],to:stop(i+4),mode})
    return {...config,from,days}
  }

  const line=train?trainLine:tour.map(coord)
  const km=[0]
  line.forEach((pt,i)=>km.push(km[i]+(train?kmBetween(pt,line[(i+1)%line.length]):carLegs[i+'-'+mod(i+1,20)][0])))
  const at=index=>{
    const i=Math.floor(index)
    return km[i]+(km[i+1]-km[i])*(index-i)
  }
  const cityKm=i=>train?km[stationFor(cityPoint(i,true))]:at(roadIndex[i])
  const startKm=cityKm(start)
  const position=x=>mod((x-startKm)*dir,km.at(-1))
  const span=start===finish?km.at(-1):position(cityKm(finish))
  const inside=v=>v.pos>.01 && v.pos<span-.01
  const visits=tour.map((id,i)=>({id,pos:position(train?km[get(id).station]:km[i])}))
    .filter(inside).sort((a,b)=>a.pos-b.pos)
  const towns=train
    ? railTowns.map(name=>({id:'r'+name,pos:position(km[get('r'+name).station])}))
    : roadTowns.filter(([,id])=>get(id)).map(([i,id])=>({id,pos:position(at(i))}))
  const nights=visits.filter(v=>train || ['p0','p4','p8','p11','p12','p13','p14','p15','p16','p18','p19'].includes(v.id))
    .concat(towns.filter(inside)).sort((a,b)=>a.pos-b.pos)
  const origin={id:from,pos:0}, destination={id:last,pos:span}
  const breaks=overnightStops(span<40?[]:nights,origin,destination)
  const used=[from,last,...visits.map(v=>v.id),...breaks.map(v=>v.id)]
  let previous=origin
  for(const next of [...breaks,destination]){
    const via=visits.filter(v=>v.pos>previous.pos && v.pos<next.pos)
      .map(v=>v.id).filter(id=>distance(id,previous.id)>1.2 && distance(id,next.id)>1.2)
    if(!via.length && distance(previous.id,next.id)<10){
      const outing=localOuting(next.id,used)
      if(outing){via.push(outing); used.push(outing)}
    }
    days.push({via,to:next.id,mode})
    previous=next
  }
  return {...config,from,days}
}

// Neutral bends roughly follow land corridors. Skipping a sight must not insert
// it again as a shape point or apply a car-only itinerary to bikes.
const north = [[121.52,25.04],[121.56,24.97],[121.63,24.93],[121.71,24.86],[121.78,24.83]]
const northeast = [[121.52,25.04],[121.68,25.07],[121.67,25.12],[121.74,25.10],[121.81,25.10],[121.87,25.04],[121.94,25.01],[121.91,24.97],[121.83,24.87],[121.78,24.83]]
const suhua = [[121.77,24.76],[121.79,24.67],[121.83,24.60],[121.84,24.55],[121.82,24.49],[121.77,24.44],[121.75,24.31],[121.67,24.21],[121.63,24.13],[121.60,24.06],[121.60,23.98]]
const valley = [[121.51,23.87],[121.42,23.7],[121.37,23.5],[121.31,23.33],[121.22,23.13],[121.16,23.05],[121.13,22.87]]
const coast = [[121.59,23.92],[121.58,23.82],[121.55,23.73],[121.51,23.60],[121.49,23.49],[121.45,23.35],[121.41,23.26],[121.38,23.15],[121.36,23.09],[121.30,23.0],[121.23,22.89],[121.19,22.86],[121.17,22.80]]
const south = [[121.14,22.76],[121.05,22.71],[120.99,22.60],[120.94,22.48],[120.89,22.35],[120.83,22.25],[120.74,22.21],[120.69,22.22],[120.65,22.30],[120.59,22.39],[120.51,22.45],[120.45,22.49],[120.38,22.54],[120.31,22.64]]
const west = [[120.30,22.70],[120.27,22.77],[120.26,22.88],[120.21,23.00],[120.20,23.06],[120.24,23.15],[120.32,23.31],[120.44,23.48],[120.5,23.7],[120.52,23.93],[120.54,24.08],[120.66,24.15],[120.68,24.30],[120.73,24.5],[120.88,24.69],[120.92,24.76],[120.97,24.8],[121.13,24.89],[121.3,24.95],[121.46,25.01]]

function nearest(line,pt) {
  let best=0, shortest=Infinity
  for(let i=0;i<line.length;i++){
    const d=kmBetween(line[i],pt)
    if(d<shortest){best=i; shortest=d}
  }
  return best
}
function arc(line,i,j) {
  if(i===j)return [line[i]]
  const path=(a,b)=>a<b?line.slice(a,b+1):line.slice(a).concat(line.slice(0,b+1))
  const cw=path(i,j),ccw=path(j,i).reverse()
  return length(cw)<length(ccw)?cw:ccw
}
function roadPath(a,b) {
  const direct=kmBetween(a,b)
  if(direct<8)return [a,b]
  const eastCoast=([x,y])=>y<23.95 && y>22.82 && x>121.19+(y-22.82)*.31
  const northCoast=([x,y])=>x>121.68 && y>24.96
  const path=[...([a,b].some(northCoast)?northeast:north),...suhua,...([a,b].some(eastCoast)?coast:valley),...south,...west]
  const part=arc(path,nearest(path,a),nearest(path,b))
  // Drop backtracking from the nearest vertex on short, local connectors.
  while(part.length>1 && kmBetween(part[1],a)<kmBetween(part[0],part[1])) part.shift()
  while(part.length>1 && kmBetween(part.at(-2),b)<kmBetween(part.at(-1),part.at(-2))) part.pop()
  const via=[a,...part,b]
  return direct<40 && length(via)>direct*1.4 ? [a,b]:via
}
function stationFor(id){
  if(id==='c1')return get('r八堵').station
  if(id==='c16')return get('r員林').station
  if(get(id).lat<22.24)return get('r枋寮').station
  return get(id).station ?? trainLine.indexOf(tracks[nearest(tracks,coord(id))])
}
export function leg(a,b,mode){
  const start=coord(a), end=coord(b)
  if(a===b) return {km:0,min:0,line:[start,end]}
  if(mode==='car' && a[0]==='p' && b[0]==='p'){
    const data=carLegs[a.slice(1)+'-'+b.slice(1)]
    if(data) return {km:data[0],min:data[1],line:data[2]}
  }
  if(mode==='rail'){
    const i=stationFor(a), j=stationFor(b)
    if(i!==j && (get(a).station!=null && get(b).station!=null || distance(a,b)>8)){
      const rail=arc(trainLine,i,j)
      const first=get(a).station!=null?[]:roadPath(start,rail[0])
      const last=get(b).station!=null?[]:roadPath(rail.at(-1),end)
      const transfer=(length(first)+length(last))*1.2
      const km=length(rail)*1.045
      return {km:km+transfer,min:60*(km/modes.rail.speed+transfer/27),line:[...first.slice(0,-1),...rail,...last.slice(1)],estimate:true}
    }
  }
  const line=roadPath(start,end)
  const km=length(line)*(line.length>2?1.13:1.24)
  return {km,min:km/(mode==='rail'?27:modes[mode].speed)*60,line,estimate:true}
}
function regionalPhoto(stops){
  const [x,y]=[0,1].map(axis=>stops.reduce((sum,id)=>sum+coord(id)[axis],0)/stops.length)
  if(y>=24.97)return dayPhotos[4]
  if(x>121.46 && y>23.9)return dayPhotos[0]
  if(x>121.02 && y<23.91)return dayPhotos[1]
  if(y<23.17)return dayPhotos[2]
  return dayPhotos[y<24.42?3:4]
}
// A hostel close to yesterday's last sight should not turn an entire measured
// morning drive into a straight-line estimate. Project onto the original road
// polyline and keep its remaining length. Only the short link is schematic.
function morningDrive(from,base,next){
  if(base[0]!=='p'||next[0]!=='p'||distance(from,base)>12)return null
  const road=carLegs[base.slice(1)+'-'+next.slice(1)]
  if(!road)return null
  const [km,min,route]=road
  const start=coord(from)
  let best=Infinity,tail
  for(let i=1;i<route.length;i++){
    const [x,y]=route[i-1]
    const dx=route[i][0]-x,dy=route[i][1]-y
    if(!dx&&!dy)continue
    const t=Math.max(0,Math.min(1,
      ((start[0]-x)*dx*102**2+(start[1]-y)*dy*111.2**2)/((dx*102)**2+(dy*111.2)**2)))
    const join=[x+t*dx,y+t*dy]
    const near=kmBetween(start,join)
    if(near<best){best=near;tail=[join,...route.slice(i)]}
  }
  if(!tail||best>8)return null
  const fraction=length(tail)/length(route)
  const local=best*1.24
  return {km:km*fraction+local,min:min*fraction+local*60/modes.car.speed,
    line:[start,...tail],estimate:true,measuredTail:tail}
}
export function describe(trip){
  return trip.days.map(({via,to:base,mode,stay},i)=>{
    const previous=trip.days[i-1]
    const from=i?(previous.stay??previous.to):trip.from
    const to=stay??base
    const stops=[from,...via,base,...(stay?[stay]:[])]
    const legs=stops.slice(1).map((b,j)=>{
      if(j===0&&previous?.stay&&mode==='car'){
        const morning=morningDrive(from,previous.to,b)
        if(morning)return morning
      }
      return leg(stops[j],b,mode)
    })
    const km=Math.round(legs.reduce((s,x)=>s+x.km,0))
    const minutes=legs.reduce((s,x)=>s+x.min,0)
    const min=minutes ? Math.max(5,Math.round(minutes/5)*5) : 0
    const date=trip.date?new Date(trip.date+'T12:00:00'):null
    if(date)date.setDate(date.getDate()+i)
    return {from,to,base,stay,mode,stops,legs,km,min,date,photo:regionalPhoto(stops),color:colors[i],i}
  })
}
export function valid(t){
  const hasCity = i=>Number.isInteger(i)&&i>=0&&i<cityNames.length
  const place = id=>points.has(id)&&!get(id).hostel
  return t!=null && hasCity(t.start) && (t.end===-1||hasCity(t.end)) && [1,-1].includes(t.dir) &&
    typeof t.date==='string' && (t.date===''||(/^\d{4}-\d{2}-\d{2}$/.test(t.date)&&Number.isFinite(Date.parse(t.date)) &&
      new Date(t.date).toISOString().slice(0,10)===t.date)) &&
    typeof t.mode==='string' && Object.hasOwn(modes,t.mode) && t.from===cityPoint(t.start,t.mode==='rail') &&
    Array.isArray(t.days) && t.days.length===5 && t.days.every((d,i)=>d && typeof d.mode==='string' && Object.hasOwn(modes,d.mode) &&
      (d.stay===undefined||(i<4&&get(d.stay)?.hostel)) &&
      place(d.to) && Array.isArray(d.via)&& d.via.length<=12 && d.via.every(place)) &&
    t.days.at(-1).to===cityPoint(t.end<0?t.start:t.end,t.mode==='rail')
}
// Append an optional hostel to the original destination field. Unchanged trips
// keep the old format, including IDs containing Chinese characters.
export function encode(t){
  const visit=d=>[d.mode,d.stay?d.to+'~'+d.stay:d.to,...d.via].join(',')
  const record=[t.start,t.end,t.dir,t.mode,t.date,t.from,...t.days.map(visit)].join('|')
  return btoa(String.fromCharCode(...new TextEncoder().encode(record))).replaceAll('+','-').replaceAll('/','_').replaceAll('=','')
}
export function restore(t){
  let missing=0
  if(Array.isArray(t?.days))for(const d of t.days){
    if(typeof d?.stay==='string'&&/^h\d{6}$/.test(d.stay)&&!points.has(d.stay)){
      delete d.stay
      missing++
    }
  }
  return valid(t)?{trip:t,missing}:null
}
export function decode(code){
  if(typeof code!=='string'||code.length>6000)return null
  try{
    const bin=atob(code.replaceAll('-','+').replaceAll('_','/'))
    const record=new TextDecoder('utf-8',{fatal:true}).decode(Uint8Array.from(bin,c=>c.charCodeAt(0)))
    const [a,b,c,mode,date,from,...visits]=record.split('|')
    if(!a||!b||!c)return null
    const days=visits.map(v=>{
      const [mode,destination,...via]=v.split(',')
      const [to]=destination.split('~',1)
      if(destination.includes('~'))return {mode,to,stay:destination.slice(to.length+1),via}
      return {mode,to,via}
    })
    return restore({start:+a,end:+b,dir:+c,mode,date,from,days})
  }catch{return null}
}
export function navigation(ids,mode){
  const url=new URL('https://www.google.com/maps/dir/')
  const places=ids.map(id=>get(id).lat+','+get(id).lon)
  url.searchParams.set('api','1')
  url.searchParams.set('origin',places[0])
  url.searchParams.set('destination',places.at(-1))
  url.searchParams.set('travelmode',modes[mode].nav)
  if(places.length>2)url.searchParams.set('waypoints',places.slice(1,-1).join('|'))
  return url.href
}
