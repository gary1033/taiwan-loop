import {decode,encode,get,modes} from './planner.js'
import {durationText,rangeText} from './calendar.js'

// Use the same public allow-list as share links. Personal notes, prices,
// bookmarks, checklist state and locally chosen titles never enter the file.
export const prefix='taiwan-loop.version.1.'
const maxCode=300000
const marker='{"app":"taiwan-loop","version":1,"route":"'
export const backupText=trip=>marker+encode(trip)+'"}'
export function fileStem(trip){
  return '環島日和-'+(trip.date?trip.date+'-':'')+durationText(trip.days.length).replaceAll(' ','')+'行程'
}
export function tripLabel(t){
  const mode=t.days.every(d=>d.mode===t.mode)?modes[t.mode].label:'混搭'
  const route=t.manual?manualLabel(t):t.end<0||t.start===t.end?get(t.from).city+'出發環島':get(t.from).city+'到'+get(t.days.at(-1).to).city
  return route+' · '+durationText(t.days.length)+' · '+mode+' · '+(t.people??1)+' 人'
}
export function manualLabel(t){
  const all=[t.from,...t.days.flatMap(d=>[...d.via,d.to,d.stay])].filter(Boolean)
  if(!all.length)return '尚未加入地點'
  const first=get(all[0]).city,last=get(all.at(-1)).city
  return first===last?first:first+' → '+last
}
export function tripInfo(t){
  const meals=t.days.flatMap(d=>d.via).filter(id=>get(id).food).length
  const beds=t.days.filter(d=>d.stay).length
  return [t.date?rangeText(t.date,t.days.length):'未指定日期','美食 '+meals+' 處','住宿 '+beds+' 晚'].join(' · ')
}
const validCode=s=>typeof s==='string'&&s.length>0&&s.length<=maxCode&&/^[A-Za-z0-9_-]+$/.test(s)
export function parseBackup(text){
  const data=JSON.parse(text)
  if(data?.app!=='taiwan-loop'||data.version!==1||!validCode(data.route))throw Error('檔案格式不符')
  const read=decode(data.route)
  if(!read||(!read.missing&&encode(read.trip)!==data.route))throw Error('行程不完整')
  return read
}
export async function readBackup(file){
  if(!file||!file.size)throw Error('檔案是空的')
  const bytes=async(start,end)=>new TextDecoder().decode(await file.slice(start,end).arrayBuffer())
  if(await bytes(0,5)!=='%PDF-'){
    if(file.size>maxCode+512)throw Error('不是環島日和備份')
    return parseBackup(await bytes(0,file.size))
  }
  // Our PDF has an uncompressed, ASCII JSON file attachment. Look for just
  // that payload in bounded blocks. Never open, interpret or run an uploaded PDF.
  const block=256*1024
  let carry=''
  for(let offset=0;offset<Math.min(file.size,64*1024*1024);offset+=block){
    const part=carry+await bytes(offset,offset+block)
    const start=part.indexOf(marker)
    if(start>=0){
      const end=part.indexOf('"}',start+marker.length)
      if(end!==-1)return parseBackup(part.slice(start,end+2))
      if(part.length-start>maxCode+marker.length+1)break
      carry=part.slice(start)
    }else carry=part.slice(1-marker.length)
  }
  throw Error('PDF 未附可編輯的行程')
}

// A version is an immutable snapshot of the route. Each has its own key so
// saving from two tabs cannot replace the other tab's entire collection.
function record(store,key){
  if(typeof key!=='string'||!key.startsWith(prefix))return null
  try{
    const item=JSON.parse(store.getItem(key))
    if(!item||!Number.isSafeInteger(item.time)||item.time<=0||item.time>8640000000000000||
      typeof item.name!=='string'||!item.name.trim()||item.name.length>48||!validCode(item.route))return null
    return {key,name:item.name,time:item.time,route:item.route}
  }catch{return null}
}
export function versions(store){
  const list=[]
  for(let i=0;i<store.length;i++){
    const item=record(store,store.key(i))
    if(item)list.push(item)
  }
  return list.sort((a,b)=>b.time-a.time||b.key.localeCompare(a.key))
}
function put(store,key,name,time,route){
  name=name.trim()
  if(!name||name.length>48)throw Error('請填寫 1 到 48 字的名稱')
  const text=JSON.stringify({name,time,route})
  store.setItem(key,text)
  if(store.getItem(key)!==text)throw Error('無法確認儲存結果')
  return key
}
export function saveVersion(store,name,trip){
  const now=Date.now()
  let key=prefix+now
  for(let i=1;store.getItem(key)!==null;i++)key=prefix+now+'-'+i
  return put(store,key,name,now,encode(trip))
}
export function renameVersion(store,key,name){
  const item=record(store,key)
  if(!item)throw Error('找不到這份存檔')
  return put(store,key,name,item.time,item.route)
}
export function deleteVersion(store,key){
  if(!record(store,key))throw Error('找不到這份存檔')
  store.removeItem(key)
}
export function openVersion(store,key){
  const item=record(store,key)
  return item?decode(item.route):null
}
