import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {cityNames,dayPhotos,defaults,describe,distance,get,leg,modes,navigation,plan,setup,valid} from '../planner.js'

const data = name=>JSON.parse(readFileSync(new URL('../assets/'+name+'.json',import.meta.url),'utf8'))
setup(...['spots','roads','stations','catalog'].map(data))
const make = (start,end=-1,mode='car',dir=1)=>plan({...defaults,start,end,mode,dir})
const coords = id=>[get(id).lon,get(id).lat]

test('五個標準出發地，雙向完整輪替五組汽車路線',()=>{
  for(const [section,start] of [0,3,4,6,11].entries()){
    for(const dir of [1,-1]){
      const trip=make(start,-1,'car',dir)
      assert.deepEqual(trip.days,make(start,start,'car',dir).days)
      const days=describe(trip)
      const expected=i=>'p'+((section*4+i*dir+20)%20)
      days.forEach((d,i)=>{
        assert.deepEqual(d.stops,Array.from({length:5},(_,j)=>expected(i*4+j)))
        assert.ok(d.legs.every(l=>!l.estimate))
        assert.equal(d.photo,dayPhotos[(section+(dir===1?i:-i-1)+5)%5])
      })
    }
  }
})

test('全部 2,448 種設定都連續五天，終點不折返，環島日程保持均衡',()=>{
  let count=0
  for(const mode in modes)for(const dir of [1,-1]){
    for(let start=0;start<cityNames.length;start++)for(let end=-1;end<cityNames.length;end++){
      const trip=make(start,end,mode,dir)
      const label=[mode,dir,start,end].join('/')
      assert.ok(valid(trip),label)
      const days=describe(trip)
      const nights=[trip.from,...days.map(d=>d.to)]
      const route=nights.filter((id,i)=>id!==nights[i-1])
      for(const d of days){
        assert.equal(d.from,nights[d.i],label)
        assert.equal(d.legs.length,d.stops.length-1,label)
        assert.ok(d.km>0 && d.min>0 && d.min%5===0,label)
        assert.ok(d.legs.every(l=>Number.isFinite(l.km+l.min)&&l.line.length>=2),label)
      }
      if(start===end || end===-1){
        assert.equal(route.pop(),trip.from,label)
        assert.equal(route.length,5,label)
        const km=days.map(d=>d.km)
        assert.ok(Math.max(...km)/Math.min(...km)<1.65,label)
        assert.ok(km.reduce((a,b)=>a+b)>850,label)
      }
      assert.equal(new Set(route).size,route.length,label)
      count++
    }
  }
  assert.equal(count,2448)
})

test('短程在出發與抵達城鎮安排不同景點，不會離開終點再折返上一座城鎮',()=>{
  for(const mode in modes){
    const trip=make(0,1,mode)
    const days=describe(trip)
    const from=trip.from, to=days[4].to
    assert.deepEqual(days.map(d=>d.to),[from,from,to,to,to])
    const visits=days.filter(d=>d.from===d.to).map(d=>{
      assert.equal(d.stops.length,3)
      assert.ok(distance(d.from,d.stops[1])<=7)
      return d.stops[1]
    })
    assert.equal(new Set(visits).size,4)
    assert.deepEqual([...new Set(days.map(d=>d.photo))],['taipei'])
  }
})

test('機車、自行車與自訂路段沿陸地轉折，不再強制經過被移除的景點',()=>{
  for(const mode of ['car','moto','bike']){
    const south=leg('p8','p12',mode).line
    assert.ok(south.some(([x,y])=>x>120.68&&x<120.8&&y<22.3))
    assert.ok(leg('p0','p4',mode).line.some(([x,y])=>x>121.75&&y>24.4&&y<24.9))
    assert.ok(leg('p17','p0',mode).line.some(([x,y])=>x>120.85&&x<121.1&&y>24.65))
    for(const id of ['p9','p10','p11'])assert.ok(!south.some(p=>p.every((v,i)=>v===coords(id)[i])))
    assert.deepEqual(leg('p12','p8',mode).line,south.toReversed())
  }
})

test('台鐵依里程較短的方向沿車站串接，非車站景點另算接駁時間',()=>{
  const east=leg('r台北','r台東','rail')
  assert.ok(east.line.some(p=>p[0]===get('r花蓮').lon))
  assert.deepEqual(east.line[0],coords('r台北'))
  assert.deepEqual(east.line.at(-1),coords('r台東'))
  assert.equal(get('r枋野'),undefined)
  const shuttle=leg('r台北','c16','rail')
  assert.deepEqual(shuttle.line.at(-2),coords('r員林'))
  assert.deepEqual(shuttle.line.at(-1),coords('c16'))
  assert.ok(shuttle.min>shuttle.km*60/modes.rail.speed)
  const local=leg('r台北','p0','rail')
  assert.equal(local.line.length,2)
})

test('編輯與分享保留每日自選模式、地點與日期，拒絕無效資料',()=>{
  const t=make(0)
  t.date='2028-02-28'
  t.days[1].mode='moto'
  t.days[0].via.splice(0,1)
  assert.equal(valid(t),true)
  const days=describe(t)
  assert.equal(days[1].date.getDate(),29)
  assert.equal(days[2].date.getDate(),1)
  assert.ok(days[0].legs[0].estimate)
  const params=new URL(navigation(days[1].stops,days[1].mode)).searchParams
  assert.equal(params.get('travelmode'),'two-wheeler')
  assert.equal(params.get('waypoints').split('|').length,3)
  for(const patch of [{mode:['car']},{date:'2027-02-29'},{dir:0},{end:1},{days:[]},{from:'unknown'}]){
    assert.ok(!valid({...t,...patch}))
  }
  t.days[0].via.push('unknown')
  assert.ok(!valid(t))
})
