import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {setup,points,blankTrip,describe,get,encode,decode} from '../planner.js'
import {buildIndex,search,counties,types} from '../discover.js'
import {readRoute} from '../merge.js'
import {memoryStore} from './local-db.mjs'
import {bookData} from '../book.js'
import {routeDistance} from '../ui.js'

const asset=name=>JSON.parse(readFileSync(new URL('../assets/'+name+'.json',import.meta.url),'utf8'))
const more=asset('places-osm')
const original=[...asset('food'),...asset('food-osm')]
const args=[...['spots','roads','stations','catalog','hostels','extra'].map(asset),original]
setup(...args)
const before=new Set(points.keys())
setup(...args,more)
const index=buildIndex()
const day=describe(blankTrip())[0]
const find=(type,options)=>search(index,day,{type,scope:'all',...options}).map(hit=>hit.row.p)

test('相鄰的景點與美食用公尺顯示，跨日及 PDF 先加總再取整',()=>{
  const trip=blankTrip()
  trip.days[0].via=['fo1008','xw1049513661']
  const days=describe(trip)
  assert.equal(routeDistance(days[0].km,true),'約 140 m')
  const pdf=bookData(trip,days,'')
  assert.equal(pdf.distance,'約 140 m')
  assert.equal(pdf.days[0].distance,'140 m')
  assert.equal(pdf.days[0].estimate,'約 140 m')
  assert.equal(routeDistance(0,true),'0 km')
  assert.equal(routeDistance(.012,true),'不足 50 m')
  assert.equal(routeDistance(1040.8,true),'約 1,041 km')
  trip.days.push({...trip.days[0]})
  assert.equal(bookData(trip,describe(trip),'').distance,'約 290 m')
})

test('補充點位不覆寫既有 ID，能查到來源、行政區與分類',()=>{
  for(const id of before)assert.ok(get(id),id)
  const ids=new Set()
  for(const type of ['sights','foods']){
    const places=more[type]
    assert.deepEqual(new Set(places.map(row=>row[2].slice(0,3))),new Set(counties))
    const displayed=new Set(index.records[type].map(item=>item.p.id))
    for(const [key,name,area,lon,lat] of places){
      const id=(type==='sights'?'x':'f')+key
      assert.match(key,/^[nw][1-9]\d{1,11}$/)
      assert.ok(!before.has(id)&&!ids.has(id)&&displayed.has(id),name)
      ids.add(id)
      const row=index.byId.get(id)
      assert.equal(row.p.name,name)
      assert.equal(row.p.area,area)
      assert.ok(row.town&&!/蘭嶼鄉|綠島鄉|琉球鄉/.test(row.town),area)
      assert.ok(119.96<lon&&lon<122.03&&21.88<lat&&lat<25.32,name)
      assert.ok(row.tags.some(tag=>types[type].includes(tag)),name)
      if(type==='sights')assert.equal(row.p.source,'https://www.openstreetmap.org/'+(key[0]==='n'?'node/':'way/')+key.slice(1))
      else assert.ok(row.p.dishes.length&&row.p.menu===key)
    }
  }
  assert.equal(new Set(index.records.sights.map(item=>item.p.area)).size,349)
  assert.deepEqual(new Set(index.records.foods.map(item=>item.p.area)),new Set(index.records.sights.map(item=>item.p.area)))
})

test('新類型、鄉鎮與關鍵字能交叉查詢，純地標名稱仍以直接命中優先',()=>{
  for(const filter of ['海岸沙灘','觀景台','公園綠地','博物展館','夜市','瀑布']){
    const results=find('sights',{filter})
    assert.ok(results.length>0&&results.every(p=>index.byId.get(p.id).tags.includes(filter)),filter)
  }
  assert.equal(find('sights',{q:'九份'})[0].name,'九份老街')
  assert.ok(find('sights',{q:'宜蘭夜市'}).some(p=>p.name==='羅東觀光夜市'))
  assert.ok(find('sights',{q:'滿州吊橋'}).some(p=>p.name==='港口吊橋'))
  assert.equal(find('foods',{q:'霧台神山愛玉'})[0].area,'屏東縣霧台鄉')
  assert.equal(find('foods',{scope:'嘉義縣',town:'鹿草鄉',dish:'黑麥汁'})[0].name,'冷研食驗室')
  assert.equal(find('foods',{q:'潮州燒冷冰'})[0].name,'正老牌潮州冷熱冰')
  assert.equal(find('foods',{q:'卓溪布農風味餐'})[0].name,'貓頭鷹快樂廚房')
})

test('新景點及餐飲可存入同一天，分享與雲端保留餐別和停留時間',async()=>{
  const region={scope:'台東縣',town:'太麻里鄉'}
  const sight=find('sights',{...region,filter:'觀景台',q:'華源海灣觀景點'})[0].id
  const meal=find('foods',{...region,dish:'臭豆腐'})[0].id
  const trip=blankTrip()
  Object.assign(trip.days[0],{via:[sight,meal],meals:{[meal]:2},times:{[sight]:{minutes:35},[meal]:{minutes:45}}})
  const code=encode(trip)
  assert.deepEqual(decode(code).trip,trip)
  assert.deepEqual(readRoute(code),trip)
  const store=memoryStore()
  const {id}=await store.run('owner',{op:'create',name:'太麻里',route:code})
  assert.deepEqual(readRoute(store.read('owner','trips',id).route),trip)
})
