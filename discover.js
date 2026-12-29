import {get,points,distance} from './planner.js'

export const counties='台北市 新北市 基隆市 桃園市 新竹市 新竹縣 苗栗縣 台中市 彰化縣 南投縣 雲林縣 嘉義市 嘉義縣 台南市 高雄市 屏東縣 宜蘭縣 花蓮縣 台東縣'.split(' ')
export const types={
  sights:['山海自然','老街市集','藝文歷史','步道戶外','親子休閒','溫泉','車站','海岸沙灘','夜市','博物展館','觀景台','公園綠地','瀑布'],
  foods:['地方特色','早餐輕食','小吃點心','飯麵主食','海鮮漁獲','餐廳合菜','甜品冰飲','咖啡茶飲','伴手好禮','蔬食素食','在地餐飲'],
  stays:['青年旅舍','背包客棧','背包房型','膠囊旅宿','青旅候選']
}
export const nearRail='近台鐵站'
export const amenities=[nearRail,'自行車友善','機車車位','汽車車位','停車場','單車租借','接送服務','自助洗衣','免費自助洗衣','Wi-Fi','無障礙客房','寵物友善']
export const roomFeatures=['女性房','混合房','上下舖','床簾','置物櫃','行李寄存','共用衛浴','共用廚房','交誼空間']
export const facilities=[...amenities,...roomFeatures]
// Hand-picked names are a tie-breaker for discovery only, never a rating.
const highlights=/正濱漁港色彩屋|和平島地質公園|潮境公園|望幽谷|基隆廟口|陽明山國家公園|大稻埕碼頭|象山親山步道|台北101|迪化街|士林觀光夜市|國立故宮博物院|松山文創園區|龍山寺|中正紀念堂|台灣博物館|九份老街|十分瀑布|野柳地質公園|淡水老街|淡水漁人碼頭|鼻頭角步道|烏來老街|猴硐貓村|老梅綠石槽|大溪老街|石門水庫|竹圍漁港|小烏來天空步道|永安漁港|新竹市立動物園|新竹都城隍廟|新竹漁港|香山濕地|內灣老街|北埔老街|綠世界生態農場|峨眉湖|勝興車站|龍騰斷橋|南庄老街|白沙屯拱天宮|飛牛牧場|竹南龍鳳漁港|高美濕地|逢甲觀光夜市|審計新村|台中國家歌劇院|國立自然科學博物館|宮原眼科|彩虹村|台中公園|鹿港天后宮|扇形車庫|八卦山大佛|芳苑海空步道|日月潭|向山行政|清境農場|車埕火車站|集集火車站|北港朝天宮|西螺大橋|雲林布袋戲館|古坑綠色隧道|華山咖啡大街|檜意森活村|阿里山森林鐵路車庫園區|文化路夜市|嘉義公園|嘉義市立美術館|阿里山國家森林|奮起湖老街|高跟鞋教堂|東石漁人碼頭|安平古堡|赤崁樓|奇美博物館|安平樹屋|安平老街|神農街|四草綠色隧道|旗津老街|美麗島捷運站|衛武營|大港橋|田寮月世界|佛光山佛陀紀念館|大鵬灣遊客中心|墾丁|屏東縣民公園|勝利星村|鵬灣跨海大橋|東港海鮮街|頭城老街|外澳海灘|烏石港$|湯圍溝|冬山河親水公園|羅東觀光夜市|幾米廣場|清水地熱|蘇澳冷泉|豆腐岬|內埤海灘|南方澳觀景台|清水斷崖|七星柴魚博物館|松園別館|花蓮文化創意|花蓮鐵道文化園區|鯉魚潭|雲山水|立川漁場|遠雄海洋公園|北回歸線|石梯坪|大石鼻山$|芭崎|東大門夜市|太平洋公園|秀姑巒溪|瑞穗牧場|林田山林業|鹿野高台|大坡池|三仙台|加路蘭|小野柳|金樽|多良火車站|台東森林公園|伯朗大道|初鹿牧場|知本國家森林|大武漁港|水往上流/
const interests=[
  [/海灘|海灣|海岸|漁港|濕地|瀑布|峽谷|觀景|沙灘|海水浴場|珊瑚礁|斷崖|潮間帶|海蝕|磯崎|七星潭|三仙台|石梯坪|芭崎|外澳/, [2,7,11,16,17,18,24]],
  [/老街|商圈|夜市|市集|市場|美食|廟口|海鮮街|迪化街|神農街|小吃/,[6]],
  [/博物|文創|文物|藝文|藝術|美術|文化|音樂|紀念|史蹟|古堡|古蹟|文學|故居|教堂|書店|眷村|寺$|廟$|宮$|老街|古城|古砲台|駁二/,[1,3,4,5,21,22,25]],
  [/步道|古道|自行車|登山|單車|健行|親山|木棧道|林道|登山口|森林遊樂區/,[13,16]],
  [/親子|兒童|公園|牧場|農場|動物園|遊樂園|觀光工廠|海生館|海洋生物博物館|天文館|科學博物館/,[9,14,15,19,20,26,27]],
  [/溫泉|冷泉|湯屋|足湯/,[10]],
  [/車站$|火車站$|轉運站$/,[]],
  [/海岸|海灘|海水浴場|海灣|沙灘|海濱|海蝕|礫灘|海角|海岬|潮間帶|七星潭|三仙台|石梯坪|外澳/,[]],
  [/夜市/,[]],
  [/博物|美術館|文物館|紀念館|歷史館|文學館|展覽館|科學館|故事館|展示館|文化館|海生館|天文館|藝術館/,[]],
  [/觀景|眺望台|瞭望台|展望台|景觀台|觀海平台|觀星台|觀日台/,[]],
  [/公園|綠地|植物園|綠園道/,[]],
  [/瀑布/,[]]
]
const themes={市集:'老街市集',展館:'博物展館',史蹟:'藝文歷史',觀景:'觀景台',步道:'步道戶外',
  公園:'公園綠地',海岸:'海岸沙灘',山海:'山海自然',遊憩:'親子休閒',燈塔:'藝文歷史'}
const normalize=s=>String(s).toLowerCase().replaceAll('臺','台').replaceAll('溼','濕').replace(/[\s\-‧·_()（）]+/g,'')
const simple=s=>normalize(s).replaceAll('觀光','').replaceAll('火車站','車站').replace(/^台鐵/,'')
const duplicateNames=new Map([
  ['三仙台風景區','三仙台'],['阿里山林業村暨檜意森活村','檜意森活村'],
  ['高美濕地・高美野生動物保護區','高美濕地'],['內埤海灣','內埤海灘'],
  ['加路蘭遊憩區','加路蘭'],['蘇澳冷泉公園','蘇澳冷泉'],
  ['豆腐岬遊憩區','豆腐岬'],['豆腐岬風景區','豆腐岬'],
  ['七股鹽山園區','七股鹽山']
])
const aliasesByName=new Map([['日月潭水社碼頭','日月潭 水社'],['彩虹村','彩虹眷村'],['台東舊站特區','鐵花村 鐵花新聚落'],['鹿野高台','熱氣球']])
export const taste=s=>simple(s).replaceAll('魯肉','滷肉').replace(/[控焢扣]肉/g,'爌肉')
  .replaceAll('豆乾','豆干').replaceAll('板條','粄條').replaceAll('米台目','米苔目')
  .replace(/鼎邊[銼糊]/g,'鼎邊趖').replaceAll('海產','海鮮').replaceAll('麻薯','麻糬')
  .replaceAll('炸蛋蔥油餅','炸彈蔥油餅').replace(/[刨挫]冰/g,'剉冰').replaceAll('焿','羹')
  .replaceAll('池上便當','池上飯包').replaceAll('珍奶','珍珠奶茶').replaceAll('割包','刈包').replaceAll('鹹酥雞','鹽酥雞')
const districts=new Map([
  ['九份','新北市瑞芳區'],['金瓜石','新北市瑞芳區'],['大稻埕','台北市大同區'],
  ['西門町','台北市萬華區'],['池上','台東縣池上鄉'],['羅東','宜蘭縣羅東鎮'],
  ['礁溪','宜蘭縣礁溪鄉'],['淡水','新北市淡水區'],['東港','屏東縣東港鎮'],
  ['恆春','屏東縣恆春鎮'],['墾丁','屏東縣恆春鎮'],['鹿港','彰化縣鹿港鎮'],
  ['三義','苗栗縣三義鄉'],['安平','台南市安平區'],['美濃','高雄市美濃區'],
  ['大溪','桃園市大溪區'],['玉里','花蓮縣玉里鎮'],['中壢','桃園市中壢區'],
  ['新營','台南市新營區'],['民雄','嘉義縣民雄鄉'],['太麻里','台東縣太麻里鄉']
])
const countyTerms=[...counties,...new Set(counties.map(c=>c.slice(0,2)))]
function regionTerm(word){
  const label=countyTerms.find(c=>word.startsWith(c))??[...districts.keys()].find(t=>word.startsWith(t))
  return label?{label,area:districts.get(label)??label}:null
}
function categories(p){
  if(p.food)return [...p.tags]
  if(p.hostel){
    const tags=new Set([p.kind,...p.tags])
    if(p.tags.some(t=>t.endsWith('自助洗衣')))tags.add('自助洗衣')
    if(p.tags.some(t=>t.endsWith('車位')))tags.add('停車場')
    return [...tags]
  }
  if(p.station!=null)return ['車站']
  const found=interests.flatMap(([match],i)=>match.test(p.name)?[types.sights[i]]:[])
  if(p.theme&&themes[p.theme]&&!found.includes(themes[p.theme]))found.push(themes[p.theme])
  // Prefer the explicit name when a national scenic area's database code is
  // also used for a market, museum or station in that area.
  for(const [i,[,codes]] of interests.entries()){
    const category=types.sights[i]
    if(i===0&&found.length&&![7,16,18,24].some(code=>p.classes?.includes(code)))continue
    if(!found.includes(category)&&codes.some(n=>p.classes?.includes(n)))found.push(category)
  }
  return found.length?found:['在地景點']
}
export function buildIndex(){
  const records={sights:[],stays:[],foods:[]}
  const byId=new Map(), guides=new Map(), names=new Map(), areas=new Map()
  // Only stations in this itinerary's Taiwan Railway data. The closest
  // by air can differ from the best station or the shortest walk.
  const rail=[...points.values()].filter(p=>p.id[0]==='r'||p.id==='c1')
  for(const p of points.values()){
    if(p.id[0]==='c'&&p.station!=null)continue
    const county=p.area.slice(0,3),town=p.area.slice(3)
    const type=p.hostel?'stays':p.food?'foods':'sights'
    const tags=categories(p)
    let station
    if(p.hostel){
      for(const stop of rail){
        const km=distance(stop.id,p.id)
        if(!station||km<station.km)station={id:stop.id,km}
      }
      if(station?.km<=1)tags.push(nearRail)
    }
    const name=simple(duplicateNames.get(p.name)??p.name.replace(/^..：/,''))
    const location=type+' '+p.area+' '+name
    let same
    if(!p.hostel&&!p.food){
      same=(p.guide&&guides.get(p.guide))??names.get(location)
      if(same&&distance(same.p.id,p.id)>.95)same=null
    }
    const aliases=aliasesByName.get(p.name)??''
    const keywords=[p.area,p.name,p.alias??'',aliases,p.en??'',p.street??'',...(p.dishes??[]),...tags].join(' ')
    const query=p.food?taste(keywords):normalize(keywords)+' '+simple(keywords)
    if(same){
      same.query+=' '+query
      same.tags=[...new Set([...same.tags,...tags])]
      byId.set(p.id,same)
      continue
    }
    const featured=p.food?!!p.featured:/^[ps]/.test(p.id)||highlights.test(p.name)
    const item={p,county,town,name:p.food?taste(p.name):simple(p.name),query,tags,featured,station,aliases:aliases.split(' ')}
    if(!p.hostel){
      if(p.guide)guides.set(p.guide,item)
      names.set(location,item)
    }
    byId.set(p.id,item)
    if(!p.unlisted){
      if(!areas.has(county))areas.set(county,new Set())
      areas.get(county).add(town)
      records[type].push(item)
    }
  }
  for(const p of points.values())if(!byId.has(p.id)&&p.station!=null)byId.set(p.id,byId.get('r'+p.name.slice(0,-2)))
  return {records,byId,areas}
}

// Order only the new visit. All manually arranged stops keep their relative order.
export function insertion(day,id,slot=0){
  if(day.manual){
    const index=day.visits
    const next=day.offset+index
    return {index,extra:0,after:day.stops[next-1],before:day.stops[next]}
  }
  const stops=day.stay?day.stops.slice(0,-1):day.stops
  let cost=Infinity,index=0,penalty=Infinity
  for(let j=1;j<stops.length;j++){
    const a=stops[j-1],b=stops[j]
    const delta=distance(a,id)+distance(id,b)-distance(a,b)
    // Prefer a compatible meal sequence before optimizing the detour.
    // A manually reordered itinerary still keeps its existing order.
    let inversions=0
    if(slot)for(const [k,stop] of stops.entries()){
      const assigned=day.meals?.[stop]
      if(assigned&&(k<j?assigned>slot:assigned<slot))inversions++
    }
    if(inversions<penalty||(inversions===penalty&&delta<cost)){
      penalty=inversions;cost=delta;index=j-1
    }
  }
  return {index,extra:Math.max(0,cost),after:stops[index],before:stops[index+1]}
}
export function search(index,day,options,favorites=new Set()){
  const {type,scope='route',town='',filter='',features=[],q='',saved=false}=options
  const stay=type==='stays',food=type==='foods'
  const county=counties.includes(scope)?scope:''
  const words=q.trim().split(/\s+/).map(food?taste:normalize).filter(Boolean)
  // A bare landmark (九份) shouldn't match everything in the broader
  // district (瑞芳). For compound queries the region can qualify a type.
  const region=!stay&&words.map(regionTerm).find(r=>r&&(food||!districts.has(r.label)||!words.includes(r.label)))
  const isAnchor=!!get(scope)
  const around=stay?day.base:day.to
  const anchors=isAnchor?[scope]:stay?(around?[around]:[]):Array.from(new Set(day.stops))
  const byRoute=anchors.length>0&&scope==='route'&&!stay&&!words.length&&!saved
  const selected=new Set(day.stops.map(id=>index.byId.get(id)))
  const results=[]
  for(const row of index.records[type]){
    if(county&&row.county!==county||town&&row.town!==town||filter&&!row.tags.includes(filter))continue
    if(features.length&&!features.every(tag=>row.tags.includes(tag)))continue
    const {p}=row
    if(saved&&!favorites.has(p.id))continue
    if(options.dish&&!p.dishes?.includes(options.dish))continue
    // Match compound searches such as 宜蘭夜市 and 礁溪蔥油餅.
    if(!words.every(w=>{
      if(row.query.includes(w)||row.query.includes(simple(w)||w))return true
      if(stay)return false
      let rest=w
      if(region&&p.area.startsWith(region.area)&&w.startsWith(region.label))rest=w.slice(region.label.length)
      for(const prefix of [row.county,row.county.slice(0,-1),row.town,row.town.slice(0,-1)]){
        if(prefix.length>1&&rest.startsWith(prefix))rest=rest.slice(prefix.length)
      }
      return rest!==w&&(!rest||row.query.includes(rest))
    }))continue
    if(!stay&&(byRoute||isAnchor)&&!words.length&&!saved&&selected.has(row)&&!options.added?.has(p.id))continue
    if(byRoute&&!filter&&(/服務中心|遊客中心|公車站|停車場|轉運站|休息區|自行車路線起點/.test(p.name)||p.station!=null))continue
    let km=anchors.length?Infinity:0,anchor
    for(const id of anchors){
      const d=distance(p.id,id)
      if(d<km){km=d;anchor=id}
    }
    if((byRoute&&km>12||isAnchor&&km>(options.radius??15))&&!saved)continue
    if(stay&&scope==='route'&&!words.length&&!saved&&km>(options.radius??20))continue
    const rank=words.reduce((s,w)=>{
      if(!food&&row.name===simple(w))return s-1
      const term=region&&p.area.startsWith(region.area)&&w.startsWith(region.label)?w.slice(region.label.length):w
      const word=simple(term)||term
      if(!word)return s
      return s+(row.name===word ? 0 : row.aliases.includes(word) ? .5 : row.name.startsWith(word) ? 1 : row.name.includes(word) ? 2 : 3)
    },0)
    // Nearby hostels and a single anchor use distance. Distribute the first page
    // of sights across the route rather than listing six places in the same city.
    const preferred=byRoute?4:county||scope==='all'?100:0
    const popular=food&&p.featured===2&&(byRoute||county||words.length)&&!isAnchor
    const locality=region&&!p.area.startsWith(region.area)?6000:0
    const score=locality+rank*1000+km+(!stay&&!row.featured?(words.length?30:preferred):0)-(popular?(byRoute?2:20):0)
    results.push({row,anchor,km,score,selected:stay?day.stay===p.id:selected.has(row)})
  }
  results.sort((a,b)=>a.score-b.score)
  if(!byRoute)return results
  const buckets=new Map(anchors.map(id=>[id,[]]))
  for(const item of results)buckets.get(item.anchor).push(item)
  const ordered=[]
  const groups=Array.from(buckets.values()).filter(group=>group.length)
  for(let n=0;ordered.length<results.length;n++)for(const group of groups)if(group[n])ordered.push(group[n])
  return ordered
}
// Retain explicit town, county, keyword and bookmark selections. For an empty
// proximity search, clearly distinguish nearby results from the wider area.
export function browse(index,day,options,favorites){
  const rows=search(index,day,options,favorites)
  const {scope='route',type,saved,q=''}=options
  const anchor=scope==='route'?day.base:scope
  if(rows.length||type!=='stays'||saved||q.trim()||!get(anchor))return {rows}
  const nearby=scope==='route'?20:15
  const wider=search(index,day,{...options,radius:40},favorites).slice(0,3)
  return wider.length?{rows:wider,wider:{nearby,anchor}}:{rows}
}
export const stayLink=p=>'https://www.taiwanstay.net.tw/TSA/web_page/TSA020200.jsp?hohi_id='+Number(p.id.slice(1))+'&sendurl=TSA020100'
export const staySearch='https://www.taiwanstay.net.tw/TSA/web_page/TSA020100.jsp'
