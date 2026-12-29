import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {defaults,get,points,plan,describe,valid,setup,encode,decode,restore,navigation,distance} from '../planner.js'
import {browse,buildIndex,counties,facilities,insertion,search,stayLink,types} from '../discover.js'
import {nightKey,totals} from '../nights.js'

const data = name=>JSON.parse(readFileSync(new URL('../assets/'+name+'.json',import.meta.url),'utf8'))
const catalog=data('catalog'),hostels=data('hostels'),extra=data('extra')
setup(data('spots'),data('roads'),data('stations'),catalog,hostels,extra,[],{sights:data('places-osm').sights})
const index=buildIndex()
const make=(options={})=>plan({...defaults,...options})
const days=describe(make())
const sights=(o,d=days[0])=>search(index,d,{type:'sights',...o})
const stays=(o,d=days[0])=>search(index,d,{type:'stays',...o})
const nearest=days.slice(0,4).map(d=>stays({},d)[0].row.p.id)
function withBeds(config={}){
  const t=make(config)
  describe(t).slice(0,4).forEach(d=>t.days[d.i].stay=stays({scope:'all'},d)[0].row.p.id)
  return t
}

test('各縣市的景點、車站、補充地點及旅宿都能在對應區域找到',()=>{
  assert.deepEqual(new Set(index.areas.keys()),new Set(counties))
  assert.equal(index.byId.size,points.size)
  assert.equal(new Set(hostels.items.map(h=>h.county)).size,17)
  assert.equal(get(hostels.items.find(h=>h.town==='池上鄉').id).city,'池上')
  assert.equal(get(hostels.items.find(h=>h.town==='恆春鎮').id).city,'恆春')
  assert.equal(index.records.stays.length,hostels.items.length)
  assert.equal(new Set(hostels.items.map(r=>r.license)).size,hostels.items.length)
  const guides=Object.fromEntries(counties.map(county=>[county,data('guide/'+county)]))
  for(const [id,p] of points){
    const county=p.area.slice(0,3)
    assert.ok(index.byId.get(id),p.name)
    assert.ok(counties.includes(county),p.name)
    assert.ok(p.lat>21.87&&p.lat<25.34&&p.lon>119.96&&p.lon<122.03,p.name)
    if(p.guide)assert.ok(guides[county][p.guide],p.name)
    if(p.hostel){
      assert.match(id,/^h\d{6}$/)
      assert.ok(p.license&&p.street&&p.phone&&types.stays.includes(p.kind))
      assert.equal(new URL(stayLink(p)).searchParams.get('hohi_id'),String(Number(id.slice(1))))
      if(p.url)assert.equal(new URL(p.url).protocol,'https:')
    }
  }
  for(const p of extra){
    assert.equal(new URL(p.source).protocol,'https:')
    const matches=search(index,days[0],{type:p.food?'foods':'sights',scope:p.area.slice(0,3),town:p.area.slice(3)})
    assert.ok(matches.some(s=>s.row.p.id===p.id))
  }
  for(const county of counties){
    const list=sights({scope:county})
    assert.ok(list.length>0&&list.every(item=>item.row.county===county))
  }
})

test('預設沿途推薦分散各站，單站與鄉鎮篩選符合距離及分類',()=>{
  for(const day of days){
    const suggestions=sights({},day)
    assert.deepEqual(suggestions.slice(0,day.stops.length).map(s=>s.anchor),day.stops)
    for(const {km,row} of suggestions)assert.ok(km<=12&&!day.stops.includes(row.p.id))
    for(const scope of day.stops){
      const nearby=sights({scope},day)
      assert.ok(nearby.length)
      nearby.forEach((s,i)=>assert.ok(s.anchor===scope&&s.km<=15&&(!i||s.km>=nearby[i-1].km)))
    }
  }
  const market=sights({scope:'台中市',town:'西屯區',filter:'老街市集',q:'逢甲夜市'})
  assert.equal(market[0].row.p.name,'逢甲觀光夜市')
  assert.ok(market.every(x=>x.row.p.area==='台中市西屯區'&&x.row.tags.includes('老街市集')))
  assert.equal(sights({q:'七星潭'}).filter(s=>s.selected).length,1)
  assert.ok(sights({q:'阿里山'})[0].row.p.name.includes('阿里山國家森林'))
  assert.equal(sights({q:'海生館'})[0].row.p.name,'國立海洋生物博物館')
  assert.equal(sights({q:'臺北 101'})[0].row.p.name,'台北101')
  assert.equal(sights({q:'池上車站'})[0].row.p.id,'r池上')
  assert.equal(sights({q:'九份'})[0].row.p.name,'九份老街')
  assert.equal(sights({q:'洄游青旅民宿'}).length,0)
})

test('旅宿按抵達點直線距離排序，複選條件、區域及收藏可組合',()=>{
  for(const day of days.slice(0,4)){
    const sorted=stays({},day)
    assert.ok(sorted.length>1)
    sorted.forEach((r,i)=>{
      assert.equal(r.anchor,day.base)
      assert.equal(r.km,distance(r.row.p.id,day.base))
      assert.ok(r.km<=20&&(!i||sorted[i-1].km<=r.km))
    })
  }
  const hits=stays({features:['自助洗衣','自行車友善']})
  assert.ok(hits.length>1&&hits.every(s=>s.row.p.tags.includes('自行車友善')&&s.row.p.tags.some(t=>t.includes('自助洗衣'))))
  for(const f of facilities)assert.ok(stays({scope:'all',features:[f]}).length,f)
  for(const scope of ['新竹縣','新竹市'])assert.deepEqual(stays({scope}),[])
  const saved=new Set([nearest[0],nearest[1],'p0'])
  const list=search(index,days[0],{type:'stays',saved:true},saved)
  assert.deepEqual(list.map(r=>r.row.p.id),nearest.slice(0,2))
  const featured=stays({scope:'高雄市',filter:'青年旅舍'})
  assert.ok(featured.length&&featured.every(s=>s.row.p.county==='高雄市'&&s.row.p.kind==='青年旅舍'))
})

test('附近無住宿才另列較遠選項，遵守縣市與設施，預設 2,448 組路線每晚均有候選',()=>{
  const options={type:'stays',scope:'route'}
  const sample={...days[0],base:'r新營'}
  const wider=browse(index,sample,options)
  assert.deepEqual(wider.wider,{nearby:20,anchor:'r新營'})
  assert.equal(wider.rows.length,3)
  assert.deepEqual(wider.rows,stays({scope:'all'},sample).slice(0,3))
  assert.equal(browse(index,sample,{...options,scope:'新竹市'}).rows.length,0)
  assert.equal(browse(index,sample,{...options,saved:true}).rows.length,0)
  assert.equal(browse(index,sample,{...options,q:'無此關鍵字'}).rows.length,0)
  const filtered=browse(index,sample,{...options,features:['自行車友善']})
  assert.ok(filtered.rows.length&&filtered.rows.every(r=>r.row.tags.includes('自行車友善')))
  const checked=new Map()
  for(let start=0;start<17;start++)for(let end=-1;end<17;end++)for(const dir of [-1,1])for(const mode of ['car','bike','moto','rail']){
    for(const day of describe(make({start,end,dir,mode})).slice(0,4)){
      if(checked.has(day.base))continue
      const {rows,wider}=browse(index,day,options)
      assert.ok(rows.length>0,day.base)
      if(wider)assert.ok(rows.length<=3&&rows.every(r=>r.km>20&&r.km<=40))
      else assert.ok(rows.every(r=>r.km<=20))
      checked.set(day.base,rows.length)
    }
  }
})

test('插入新景點只移動新站，不會移除原本的最後景點、改變舊順序或排在旅舍之後',()=>{
  const t=withBeds()
  const day=describe(t)[0]
  const next=sights({q:'烏石港'},day)[0].row.p.id
  const slot=insertion(day,next)
  assert.ok([slot.after,slot.before].includes('p1'))
  const prev=day.stops.toSpliced(-1,1)
  const delta=prev.slice(1).map((b,i)=>distance(prev[i],next)+distance(next,b)-distance(prev[i],b))
  assert.ok(Math.abs(slot.extra-Math.min(...delta))<1e-7)
  t.days[0].via.splice(slot.index,0,next)
  const changed=describe(t)[0]
  assert.deepEqual(changed.stops.filter(s=>s!==next),day.stops)
  assert.deepEqual(changed.stops.slice(-2),['p4',t.days[0].stay])
  assert.equal(changed.legs.length,changed.stops.length-1)
})

test('依旅宿位置比對沿線台鐵站，近台鐵站只收直線一公里內',()=>{
  const stationIds=[...points.keys()].filter(id=>id.startsWith('r')||id==='c1')
  const nearby=new Set(stays({scope:'all',features:['近台鐵站']}).map(r=>r.row.p.id))
  assert.ok(nearby.size>0&&nearby.size<hostels.items.length)
  for(const {p,station} of index.records.stays){
    const km=Math.min(...stationIds.map(id=>distance(id,p.id)))
    assert.equal(station.km,km)
    assert.equal(distance(station.id,p.id),km)
    assert.equal(nearby.has(p.id),km<=1)
    assert.notEqual(station.id,'r枋野')
  }
})

test('四晚接續、移除和更換住宿，保留每一站及真正的第五天終點',()=>{
  for(const mode of ['car','rail','moto','bike']){
    for(const config of [{},{start:0,end:1},{start:4,end:6,dir:-1}]){
      const t=withBeds({mode,...config})
      const before=describe(make({mode,...config}))
      assert.ok(valid(t))
      const updated=describe(t)
      for(const [i,d] of updated.entries()){
        assert.equal(d.base,before[i].to)
        assert.equal(d.from,i?t.days[i-1].stay:t.from)
        assert.equal(d.to,i<4?t.days[i].stay:before[i].to)
        assert.deepEqual(d.stops.slice(1,i<4?-1:undefined),before[i].stops.slice(1))
        assert.ok(d.legs.every(l=>Number.isFinite(l.min+l.km)))
        const link=new URL(navigation(d.stops.slice(-2),mode))
        assert.equal(link.searchParams.get('destination'),[get(d.to).lat,get(d.to).lon].join(','))
      }
      t.days[0].stay=stays({scope:'all'},updated[0])[1].row.p.id
      assert.equal(describe(t)[1].from,t.days[0].stay)
      delete t.days[0].stay
      assert.equal(describe(t)[1].from,before[0].to)
    }
  }
})

test('附近旅舍接回原汽車路線時保留公路里程，其他交通方式獨立計算',()=>{
  const t=withBeds()
  const current=describe(t)
  for(const day of current.slice(1)){
    const morning=day.legs[0],original=days[day.i].legs[0],stay=get(day.from)
    assert.ok(morning.estimate&&morning.measuredTail.length>1)
    assert.deepEqual(morning.line[0],[stay.lon,stay.lat])
    assert.deepEqual(morning.line.slice(1),morning.measuredTail)
    assert.deepEqual(morning.line.at(-1),original.line.at(-1))
    assert.ok(Math.abs(morning.km-original.km)<1,day.from)
    assert.ok(Number.isFinite(morning.min)&&morning.min>0)
  }
  for(const mode of ['moto','bike','rail']){
    for(const d of t.days)d.mode=mode
    assert.ok(describe(t).every(day=>!day.legs.some(leg=>leg.measuredTail)))
  }
  t.days[1].mode='car'
  t.days[0].stay=nearest[2]
  assert.equal(describe(t)[1].legs[0].measuredTail,undefined)
})

test('相容舊版行程、中文車站與全新四晚分享。缺少單一旅宿時保留行程',()=>{
  const t=make()
  const legacy='0|-1|1|car||p0|car,p4,p1,p2,p3|car,p8,p5,p6,p7|car,p12,p9,p10,p11|car,p16,p13,p14,p15|car,p0,p17,p18,p19'
  const code=Buffer.from(legacy).toString('base64url')
  assert.equal(encode(t),code)
  assert.deepEqual(decode(code).trip,t)
  const current=withBeds({date:'2028-02-28',mode:'rail',start:4,dir:-1})
  current.days[2].mode='bike'
  current.days[3].via.push('s1741566804')
  assert.deepEqual(decode(encode(current)),{trip:current,missing:0})
  current.days[2].stay='h999999'
  const recovered=decode(encode(current))
  assert.equal(recovered.missing,1)
  delete current.days[2].stay
  assert.deepEqual(recovered.trip,current)
  assert.deepEqual(restore(current).trip,current)
  assert.equal(decode('invalid!!'),null)
  assert.equal(decode('a'.repeat(6001)),null)
  for(const stay of [nearest[0]+'~'+nearest[1],'<script>',null,'p0','r台東','',{},false]){
    const bad=make()
    bad.days[0].stay=stay
    assert.ok(!valid(bad))
  }
  for(const mutate of [t=>t.days[4].stay=nearest[0],t=>t.days[0].to=nearest[0],t=>t.days[0].via.push(nearest[1])]){
    const bad=make()
    mutate(bad)
    assert.ok(!valid(bad))
    assert.equal(decode(encode(bad)),null)
  }
})

test('費用與已訂狀態依旅宿和日期獨立，空白金額不列入已填晚數',()=>{
  const t=withBeds()
  const draft=nightKey(describe(t)[0])
  t.date='2028-02-28'
  const dated=nightKey(describe(t)[0])
  assert.notEqual(draft,dated)
  t.days[0].stay=nearest[1]
  assert.notEqual(dated,nightKey(describe(t)[0]))
  assert.deepEqual(totals([{cost:880,booked:true},{cost:0},{cost:null},{cost:720},{cost:-1}]),{count:3,cost:1600,booked:1})
  assert.doesNotMatch(Buffer.from(encode(t),'base64url').toString(),/booked|cost|夜|住宿金額/)
})
