import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {dateSpan,validDate,shiftDate,rangeText,durationText,maxDays,maxVisits,setMeal,removeMeal,weeklyRest} from '../calendar.js'
import {openingHours} from '../food-ui.js'
import {cityNames,defaults,describe,distance,get,modes,plan,setup,valid,encode,decode,restore} from '../planner.js'
import {buildIndex,counties,types,insertion,search} from '../discover.js'
import {customized,reschedule} from '../reschedule.js'
import {foodWeek} from '../sample.js'

const data=name=>JSON.parse(readFileSync(new URL('../assets/'+name+'.json',import.meta.url),'utf8'))
const govt=data('food'),osm=data('food-osm'),lodgings=data('hostels'),more=data('places-osm')
setup(data('spots'),data('roads'),data('stations'),data('catalog'),lodgings,data('extra'),[...govt,...osm],more)
const index=buildIndex()
const make=(days,extra={})=>plan({...defaults,...extra},days)
const first=describe(make())[0]
const foods=(options,day=first)=>search(index,day,{type:'foods',...options})
const add=(trip,i,id,slot=0)=>{
  const {index}=insertion(describe(trip)[i],id,slot)
  trip.days[i].via.splice(index,0,id)
  setMeal(trip.days[i],id,slot)
}
const flat=trip=>trip.days.flatMap(d=>[...d.via,d.to])
const meals=trip=>trip.days.flatMap(d=>d.via.filter(id=>get(id).food).map(id=>[id,d.meals?.[id]]))
const beds=trip=>trip.days.map(d=>d.stay).filter(Boolean)
const tags=['fn2861307508','fn2876188525','f395000000a_006505']

test('七天美食範例可獨立編輯與分享，每天有餐點，六晚旅宿接續',()=>{
  const t=foodWeek()
  assert.ok(valid(t))
  assert.equal(t.date,'')
  assert.equal(t.days.length,7)
  assert.equal(beds(t).length,6)
  assert.equal(meals(t).length,12)
  for(const d of describe(t)){
    assert.ok(Object.keys(d.meals).length)
    if(d.stay)assert.ok(distance(d.base,d.stay)<5)
    if(d.i)assert.equal(d.from,t.days[d.i-1].stay)
    assert.ok(d.min<300)
  }
  assert.deepEqual(decode(encode(t)).trip,t)
  t.days[0].mode='bike'
  assert.equal(foodWeek().days[0].mode,'car')
})

test('天數含首尾、日期可留白，閏日、跨年及日光節約時間不改變天數',()=>{
  assert.equal(durationText(1),'1 日遊')
  assert.equal(rangeText('',5),'設定日期')
  assert.equal(rangeText('2028-02-29',1),'2028/2/29')
  assert.equal(rangeText('2028-12-29',6),'2028/12/29 – 2029/1/3')
  assert.equal(shiftDate('2028-02-27',2),'2028-02-29')
  assert.equal(shiftDate('2028-03-04',-6),'2028-02-27')
  assert.equal(shiftDate('9999-12-31',1),'')
  assert.equal(dateSpan('2027-03-10','2027-03-20'),11)
  assert.equal(dateSpan('2028-02-27','2028-03-04'),7)
  assert.equal(dateSpan('2028-03-04','2028-03-04'),1)
  assert.equal(dateSpan('2028-03-04','2028-03-03'),0)
  for(const date of ['2027-02-29','2028-09-31','0000-01-01','1-2-3',null,'2029-01-01T00:00:00Z']){
    assert.equal(validDate(date),false)
    assert.equal(valid(make(5,{date})),false)
  }
  for(const n of [0,1.1,-1,maxDays+1,'7',null])assert.throws(()=>make(n),RangeError)
  assert.ok(!valid(make(2,{date:'9999-12-31'})))
  const d=describe(make(7,{date:'2028-02-27'}))
  assert.deepEqual(d.map(day=>day.date.getDate()),[27,28,29,1,2,3,4])
})

test('保留自訂行程換交通方式時，沿用餐廳、住宿和各站順序，起訖點對應新運具',()=>{
  const t=foodWeek()
  for(const mode of ['rail','bike','moto']){
    const next=reschedule(t,7,'2028-01-01',mode)
    assert.ok(valid(next))
    assert.equal(next.from,make(7,{mode}).from)
    assert.equal(next.from,next.days.at(-1).to)
    assert.ok(next.days.every(d=>d.mode===mode))
    assert.deepEqual(flat(next).slice(0,-1),flat(t).slice(0,-1))
    assert.deepEqual(meals(next),meals(t))
    assert.deepEqual(beds(next),beds(t))
    assert.deepEqual(decode(encode(next)).trip,next)
  }
})

test('短途到長天數共 22,032 種設定都依指定站點出發、連續到達終點',()=>{
  let count=0
  for(const mode in modes)for(const dir of [1,-1]){
    for(let start=0;start<cityNames.length;start++)for(let end=-1;end<cityNames.length;end++){
      for(const n of [1,2,3,4,6,7,10,14,30]){
        const t=make(n,{start,end,dir,mode,date:'2028-02-25'})
        const label=[mode,dir,start,end,n].join('/')
        assert.ok(valid(t),label)
        const days=describe(t)
        assert.equal(days.length,n,label)
        assert.equal(days.at(-1).last,true)
        assert.equal(days.at(-1).to,make(1,{start:end<0?start:end,mode}).from,label)
        for(const d of days){
          assert.equal(d.from,d.i?days[d.i-1].to:t.from,label)
          assert.ok(d.km>=0 && d.min>=0 && d.min%5===0,label)
          assert.ok(d.stops.length<=maxVisits+2,label)
          assert.equal(d.legs.length,d.stops.length-1,label)
          assert.ok(d.legs.every(l=>Number.isFinite(l.km+l.min)&&l.line.length>=2),label)
          assert.equal(d.last,d.i===n-1,label)
        }
        count++
      }
    }
  }
  assert.equal(count,22032)
})

test('依路程與青旅距離分配，七天範例有六個可用的近距離住宿候選',()=>{
  const t=make(7)
  for(const d of describe(t).slice(0,-1)){
    const [best]=search(index,d,{type:'stays'})
    assert.ok(best?.km<5,get(d.base).name)
    t.days[d.i].stay=best.row.p.id
  }
  assert.equal(beds(t).length,6)
  assert.ok(valid(t))
  for(const d of describe(t).slice(1))assert.equal(d.from,t.days[d.i-1].stay)
  t.days.at(-1).stay=t.days[0].stay
  assert.ok(!valid(t))
})

test('餐飲資料、縣市、菜名、分類、座標與各區介紹一一對應',()=>{
  const {foods:rows}=index.records
  assert.deepEqual(new Set(rows.map(r=>r.county)),new Set(counties))
  assert.equal(rows.length,govt.length+osm.length+more.foods.length+data('extra').filter(p=>p.food).length-1)
  assert.ok(get('fn3511114597').unlisted)
  assert.ok(!rows.some(r=>r.town.startsWith('蘭嶼')))
  assert.equal(new Set(rows.map(r=>r.p.id)).size,rows.length)
  const menus=new Map([...new Set(govt.map(r=>r[2].slice(0,3)))].map(c=>[c,data('menus/'+c)]))
  for(const {p,county,town} of rows){
    assert.ok(p.food&&p.name&&p.dishes.length&&p.tags.length&&town&&p.area===county+town,p.name)
    assert.ok(p.tags.every(t=>types.foods.includes(t)),p.name)
    assert.ok(p.lat>21.87&&p.lat<25.34&&p.lon>119.96&&p.lon<122.03,p.name)
    if(p.source)assert.ok(p.street&&p.note&&new URL(p.source).protocol==='https:',p.name)
    else if(p.menu.includes('_'))assert.ok(menus.get(county)[p.menu].street,p.name)
    else assert.match(p.menu,/^[nw]\d+$/)
  }
  for(const scope of counties){
    const list=foods({scope,filter:'地方特色'})
    assert.ok(list.length>0&&list.every(r=>r.row.county===scope),scope)
  }
})

test('搜尋接受地名加菜名、常見異體字、單站距離與餐點交集',()=>{
  for(const [q,prefix,term] of [
    ['臺南牛肉湯','台南市','牛肉湯'],['嘉義火雞肉飯','嘉義','火雞肉飯'],
    ['池上便當','台東縣池上鄉','飯包'],['九份芋圓','新北市瑞芳區','芋圓'],
    ['礁溪蔥油餅','宜蘭縣礁溪鄉','蔥油餅'],['鼎邊銼','基隆市','鼎邊趖']
  ]){
    const p=foods({q})[0].row.p
    assert.ok(p.area.startsWith(prefix)&&p.dishes.some(d=>d.includes(term)),q)
  }
  for(const [a,b] of [['珍奶','珍珠奶茶'],['魯肉飯','滷肉飯'],['控肉飯','爌肉飯'],['鼎邊銼','鼎邊趖']]){
    const hits=q=>foods({q}).map(r=>r.row.p.id)
    assert.ok(hits(a).length)
    assert.deepEqual(hits(a),hits(b))
  }
  const matches=foods({scope:'台北市',town:'中正區',dish:'牛肉麵',filter:'飯麵主食'})
  assert.ok(matches.length&&matches.every(r=>r.row.p.area==='台北市中正區'&&r.row.p.dishes.includes('牛肉麵')))
  const near=foods({scope:first.from})
  assert.ok(near.length&&near.every((r,i)=>r.km<=15&&(!i||near[i-1].km<=r.km)))
  assert.ok(foods({}).every(r=>r.km<=12))
})

test('先選晚餐再選早餐、午餐，維持既有景點順序及當晚旅舍',()=>{
  const t=make(5),day=t.days[0],original=[...day.via]
  day.stay=search(index,first,{type:'stays'})[0].row.p.id
  add(t,0,tags[2],4)
  add(t,0,tags[0],1)
  add(t,0,tags[1],2)
  assert.deepEqual(day.via.filter(id=>!get(id).food),original)
  assert.deepEqual(meals(t),[[tags[0],1],[tags[1],2],[tags[2],4]])
  assert.deepEqual(describe(t)[0].stops.slice(-2),[day.to,day.stay])
  setMeal(day,tags[0],0)
  assert.equal(day.meals[tags[0]],undefined)
  removeMeal(day,tags[1])
  removeMeal(day,tags[2])
  assert.equal(day.meals,undefined)
  assert.ok(valid(t))
})

test('僅已知的例休日期顯示公休提醒，連續相同時段合併顯示',()=>{
  const [sun,mon]=describe(make(2,{date:'2028-02-27'})).map(d=>d.date)
  const p=get('fa55000000a_004024')
  const hours=data('menus/花蓮縣')[p.menu].hours
  assert.equal(weeklyRest(p,sun),true)
  assert.equal(weeklyRest(p,mon),false)
  assert.equal(weeklyRest(p,null),false)
  assert.equal(weeklyRest(get(tags[0]),sun),false)
  assert.match(openingHours(hours,sun),/週一至週六 09:30/)
  assert.match(openingHours(hours,sun),/current-hours">週日 休息/)
  assert.match(openingHours('10:30–14:00（週二店休）',mon),/週二店休/)
  assert.match(openingHours(null,mon),/未提供/)
  assert.equal(weeklyRest(get('fa15011300h_020113'),new Date('2028-03-01T12:00:00')),true)
})

test('調整天數可保留選站、餐別、住宿及回程，遇到同日容量上限拒絕丟棄地點',()=>{
  const t=make(5),d=describe(t)
  assert.ok(!customized(t))
  t.days[1].stay=search(index,d[1],{type:'stays'})[0].row.p.id
  t.days[2].mode='moto'
  add(t,0,tags[0],1)
  add(t,0,tags[1],2)
  add(t,3,tags[2],4)
  const saved=structuredClone(t)
  assert.ok(customized(t))
  for(const n of [3,4,5,6,8,10,14]){
    const out=reschedule(t,n,'2028-12-31')
    assert.ok(valid(out))
    assert.equal(out.date,'2028-12-31')
    assert.equal(out.days.length,n)
    assert.deepEqual(flat(out),flat(saved))
    assert.deepEqual(meals(out),meals(saved))
    assert.deepEqual(beds(out),beds(saved))
    assert.deepEqual(decode(encode(out)).trip,out)
  }
  assert.equal(reschedule(t,1),null)
  assert.equal(reschedule(t,0),null)
  assert.deepEqual(t,saved)
})

test('分享支援全年、餐別、中文車站和混搭交通，移除已下架的店時仍保留其餘行程',()=>{
  const t=make(maxDays,{mode:'rail',date:'2028-01-01'})
  t.days[3].mode='moto'
  const ids=govt.slice(0,maxVisits).map(r=>'f'+r[0])
  for(const d of t.days){
    d.via=[...ids]
    ids.forEach((id,i)=>setMeal(d,id,1+i%5))
  }
  assert.ok(valid(t))
  assert.deepEqual(decode(encode(t)).trip,t)
  const small=make(3)
  add(small,0,tags[1],4)
  const copy=structuredClone(small)
  copy.days[0].via.push('fn999999999999')
  copy.days[0].meals.fn999999999999=1
  assert.deepEqual(restore(copy),{trip:small,missing:1})
  for(const [id,slot] of [[tags[1],0],[tags[1],6],[tags[1],1.5],[tags[1],'1'],[tags[0],1],['p1',2]]){
    const bad=structuredClone(small)
    bad.days[0].meals[id]=slot
    assert.ok(!valid(bad))
  }
  small.days[1].to=tags[0]
  assert.ok(!valid(small))
})

test('在汽車範例站一公里內加一間店，行程不會因此縮短或意外繞遠',()=>{
  const original=make(5)
  let checked=0
  for(const d of describe(original)){
    for(const {row} of foods({},d).filter(r=>r.km<=1)){
      const t=structuredClone(original)
      add(t,d.i,row.p.id)
      const next=describe(t)[d.i]
      assert.ok(next.km>=d.km && next.km<=d.km+5,row.p.name)
      assert.ok(next.stops.includes(row.p.id))
      assert.ok(next.stops.some(id=>id!==row.p.id&&distance(id,row.p.id)<=1))
      checked++
    }
  }
  assert.ok(checked>300)
})
