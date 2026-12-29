import assert from 'node:assert/strict'
import test from 'node:test'
import {setTimeout as delay} from 'node:timers/promises'
import {readFileSync} from 'node:fs'
import {setup,defaults,plan,valid,encode,get} from '../planner.js'
import {foodFive} from '../sample.js'
import {mergeTrips,mergeRoutes,readRoute} from '../merge.js'
import {LiveTrip} from '../live-trip.js'

const data=n=>JSON.parse(readFileSync(new URL('../assets/'+n+'.json',import.meta.url),'utf8'))
setup(...['spots','roads','stations','catalog','hostels','extra'].map(data),[...data('food'),...data('food-osm')])
const versions=t=>[t,structuredClone(t),structuredClone(t)]
const roundtrip=t=>readRoute(encode(t))

test('不同旅伴在同一天分別修改用餐時間、停留、住宿與人數都保留',()=>{
  const [base,a,b]=versions(foodFive())
  a.days[0].times.fa15011300h_020113.at=799
  a.days[0].room=3
  a.people=5
  b.days[0].times.fa15011300h_020113.minutes=40
  b.days[0].clock.start=448
  b.room=2
  b.date='2029-12-30'
  const m=mergeRoutes(...[base,a,b].map(encode))
  const t=readRoute(m.route)
  assert.deepEqual(m.conflicts,[])
  assert.deepEqual(t.days[0].times.fa15011300h_020113,{at:799,minutes:40})
  assert.equal(t.room,2)
  assert.equal(t.people,5)
  assert.equal(t.days[0].clock.start,448)
  assert.equal(t.days[0].room,3)
  assert.equal(t.date,b.date)
  assert.deepEqual(mergeTrips(base,b,a).trip,t)
  assert.deepEqual(base,foodFive())
})

test('同一個修改不重複送出，衝突保留雙方實際時間與可讀的地點名稱',()=>{
  const [base,a,b]=versions(foodFive())
  a.days[0].times.fa15011300h_020113.at=780
  b.days[0].times.fa15011300h_020113.at=1500
  a.days[1].room=0
  b.days[1].room=3
  b.people=3
  a.date=b.date='2027-05-01'
  const m=mergeTrips(base,a,b)
  assert.equal(m.conflicts.length,2)
  assert.ok(m.conflicts[0].includes(get('fa15011300h_020113').name))
  assert.equal(m.details[0].mine,'13:00')
  assert.equal(m.details[0].other,'隔天 01:00')
  assert.equal(m.details[1].mine,'青旅床位')
  assert.equal(m.details[1].other,'三人房')
  assert.equal(m.trip.people,3)
  assert.equal(m.trip.days[1].room,0)
  assert.equal(mergeTrips(base,a,b,false).trip.days[1].room,3)
  assert.deepEqual(mergeTrips(base,a,structuredClone(a)).conflicts,[])
})

test('兩人同時增加不同站點，或一人增站、一人刪站，保留順序與限制',()=>{
  const [base,a,b]=versions(plan({...defaults}))
  a.days[0].via.push('p12')
  b.days[0].via.push('p13')
  const m=mergeTrips(base,a,b)
  assert.ok(valid(m.trip))
  assert.equal(m.conflicts.length,0)
  assert.deepEqual(m.trip.days[0].via,[...base.days[0].via,'p13','p12'])
  b.days[0].via=base.days[0].via.slice(1)
  assert.deepEqual(mergeTrips(base,a,b).trip.days[0].via,[...b.days[0].via,'p12'])
  b.days[0].via=base.days[0].via.toReversed()
  assert.ok(mergeTrips(base,a,b).conflicts[0].includes('站點順序'))
})

test('調整天數或站點跨天時不誤套時間，不接受截斷的資料',()=>{
  const [t,a,b]=versions(foodFive())
  a.people=4
  const different=plan({...defaults},3)
  assert.deepEqual(mergeTrips(t,a,different).trip,a)
  assert.deepEqual(mergeTrips(t,a,different,false).trip,different)
  const [old,one,two]=versions(plan({...defaults}))
  const id=old.days[0].via[0]
  for(const [trip,i] of [[one,1],[two,2]]){
    trip.days[0].via.shift()
    trip.days[i].via.push(id)
  }
  assert.equal(mergeTrips(old,one,two).conflicts.length,1)
  b.days[0].via.shift()
  delete b.days[0].times.p1
  a.days[0].times.p1.minutes=80
  assert.ok(mergeTrips(t,a,b).conflicts.length)
  assert.ok(valid(mergeTrips(t,a,b).trip))
  assert.throws(()=>readRoute(encode(t)+'*'),{code:'route-invalid'})
  assert.throws(()=>readRoute(''),{code:'route-invalid'})
})

function model(overrides={}){
  const t=foodFive(),ledger=new Map(),archives=[],views=[]
  let listener,closed=false
  const head={id:'id',owner:'owner',route:encode(t),rev:1}
  const live=new LiveTrip({
    uid:'owner',head,blocked:()=>false,read:k=>ledger.get(k),
    save:(k,v)=>{ledger.set(k,v);return true},
    fail:e=>assert.fail(e.message),apply:x=>views.push(x),status:()=>{},
    archive:x=>{archives.push(x);return true},
    store:{watch:(id,fn)=>{listener=fn;return ()=>{closed=true}},
      write:async(uid,id,base,route)=>({head:{...base,route,rev:base.rev+1}})},
    ...overrides
  })
  const receive=(n,d)=>listener({...head,rev:n,route:encode(d)})
  live.start()
  return {t,live,ledger,archives,views,head,receive,stopped:()=>closed}
}
async function until(predicate){
  for(let i=0;i<150&&!predicate();i++)await delay(8)
  assert.ok(predicate())
}

test('同步送出期間再修改，第一次寫入的回覆不會洗掉新草稿',async()=>{
  const {live,t,ledger,stopped}=model()
  try{
    let ack
    const send=live.store.write
    live.store.write=(uid,id,base,route)=>new Promise(resolve=>{
      ack=()=>resolve(send(uid,id,base,route))
    })
    live.edit(encode({...t,people:4}))
    const wait=live.pump()
    assert.equal(live.state,'saving')
    live.edit(encode({...t,people:6}))
    live.store.write=send
    ack()
    await wait
    await until(()=>!live.dirty)
    assert.equal(live.head.rev,3)
    assert.equal(readRoute(live.head.route).people,6)
    assert.equal(ledger.get(live.key),null)
  }finally{live.stop()}
  assert.ok(stopped())
})

test('未儲存的表單暫緩套用更新，過時的快照不能回滾新資料',async()=>{
  let blocked=false
  const {t,live,views,receive}=model({blocked:()=>blocked})
  try{
    blocked=true
    receive(4,{...t,people:7})
    receive(2,{...t,people:8})
    assert.equal(live.state,'incoming')
    assert.equal(views.length,1)
    live.edit(encode({...t,date:'2028-02-28'}))
    blocked=false
    await live.pump()
    await until(()=>!live.dirty)
    assert.equal(live.head.rev,5)
    assert.equal(views.at(-1).people,7)
    assert.equal(views.at(-1).date,'2028-02-28')
    receive(3,{...t,people:2})
    assert.equal(views.at(-1).people,7)
  }finally{live.stop()}
})

test('離線編輯、遇到衝突保留另一版，重連後自動合併並同步',async()=>{
  for(const decision of ['local','remote']){
    const {t,live,receive,ledger,archives}=model()
    try{
      live.connectivity(false)
      live.edit(encode({...t,people:6,room:3}))
      assert.equal(live.state,'offline')
      assert.equal(ledger.get(live.key).base,encode(t))
      receive(3,{...t,people:8,date:'2027-04-04'})
      assert.equal(live.state,'conflict')
      assert.equal(live.resolve(decision),true)
      assert.equal(archives[0].people,decision==='local'?8:6)
      live.connectivity(true)
      await until(()=>live.state==='synced')
      const trip=readRoute(live.head.route)
      assert.equal(trip.people,decision==='local'?6:8)
      assert.equal(trip.date,'2027-04-04')
      assert.equal(trip.room,3)
      assert.equal(ledger.get(live.key),null)
    }finally{live.stop()}
  }
})

test('另一個分頁的離線草稿不會被未修改的分頁清除',async()=>{
  const {live,t,ledger,receive}=model()
  try{
    const other={base:encode(t),route:encode({...t,people:7})}
    ledger.set(live.key,other)
    receive(3,{...t,people:5})
    await live.pump()
    assert.deepEqual(ledger.get(live.key),other)
  }finally{live.stop()}
})
