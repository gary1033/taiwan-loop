import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {bookData} from '../book.js'
import {nightKey,totals} from '../nights.js'
import {setup,defaults,plan,valid,describe,decode,encode} from '../planner.js'
import {reschedule} from '../reschedule.js'
import {foodFive} from '../sample.js'
import {roomFor,roomTypes,rooms,maxPeople,quoteTotal,setParty,unpackParty} from '../party.js'
import {parseBackup,backupText} from '../trip-files.js'

const data=n=>JSON.parse(readFileSync(new URL('../assets/'+n+'.json',import.meta.url),'utf8'))
setup(...['spots','roads','stations','catalog','hostels','extra'].map(data),[...data('food'),...data('food-osm')])

test('人數與適用房型的所有組合均放得下，間數最少，各間人數差不超過一人',()=>{
  for(let n=1;n<=maxPeople;n++)for(const k of roomTypes.keys()){
    const g=rooms(n,k)
    assert.equal(g.groups.reduce((a,b)=>a+b,0),n)
    assert.equal(g.count,g.groups.length)
    assert.equal(g.count,Math.ceil(n/(k||1)))
    assert.ok(Math.max(...g.groups)<=Math.max(1,k))
    assert.ok(Math.max(...g.groups)-Math.min(...g.groups)<=1)
    assert.equal(g.unit,k?'間':'床')
  }
  assert.deepEqual(rooms(5,4).groups,[3,2])
  assert.deepEqual(rooms(7,2).groups,[2,2,2,1])
  assert.equal(rooms(6).summary,'青旅床位 6 床')
})

test('超出人數、非整數、無效容量、最後一晚多餘房型都不能儲存',()=>{
  const t=foodFive()
  for(const n of [0,-1,1.1,NaN,'9',null,100]){
    assert.equal(valid({...t,people:n}),false)
    assert.throws(()=>rooms(n))
    assert.throws(()=>setParty(t,n,0))
  }
  for(const k of [7,-1,13,2.1,null,'4'])assert.equal(valid({...t,room:k}),false)
  for(const token of ['car!.','car!0.1','car!32.7','car!01.0','car!99.1!.0','car!1.2.3','car!100.4']){
    assert.throws(()=>unpackParty(token))
  }
  assert.throws(()=>unpackParty('car!2.2',true))
  t.days.at(-1).room=4
  assert.equal(valid(t),false)
})

test('保留舊版分享格式，設定人數與每晚房型後，可由網址、備份檔與 PDF 資料還原',()=>{
  const t=foodFive(),link=encode(t)
  setParty(t,1,0)
  assert.equal(encode(t),link)
  assert.equal(atob(link.replaceAll('-','+').replaceAll('_','/')).includes('!'),false)
  setParty(t,5,4)
  t.days[1].room=2
  t.days[2].room=0
  t.days[3].room=12
  assert.equal(valid(t),true)
  const days=describe(t),book=bookData(t,days,'https://example.org/')
  assert.equal(book.people,5)
  assert.deepEqual(book.days.map(d=>d.need),['四人房 2 間','雙人房 3 間','青旅床位 5 床','十二人房 1 間',''])
  assert.deepEqual(parseBackup(backupText(t)).trip,t)
  assert.deepEqual(parseBackup(book.backup).trip,t)
  assert.deepEqual(decode(encode(t)).trip,t)
  assert.equal(roomFor(t,t.days[2]).room,0)
  assert.equal(roomFor(t,t.days[0]).count,2)
  assert.equal(book.url.includes('#join='),false)
})

test('延長天數不挪用原旅宿房型，縮短日數和切換交通仍保留同行人數及預設房型',()=>{
  const t=foodFive()
  setParty(t,8,4)
  t.days[2].room=0
  const longer=reschedule(t,8,'2027-02-02')
  assert.equal(longer.days.find(d=>d.stay===t.days[2].stay).room,0)
  // A five-day route will exceed the per-day limit if compressed into one.
  assert.equal(reschedule(plan({...defaults,people:8,room:4}),1),null)
  for(const count of [2,4,6,10,30]){
    const a=reschedule(plan({...defaults,people:8,room:4}),count,'2027-02-02','moto')
    assert.ok(valid(a))
    assert.equal(a.people,8)
    assert.equal(a.room,4)
    assert.deepEqual(decode(encode(a)).trip,a)
  }
})

test('每床、每人、每間、整晚計價與私人報價分開儲存',()=>{
  const g=rooms(5,4)
  assert.equal(quoteTotal(1250,'unit',g),2500)
  assert.equal(quoteTotal(1250,'person',g),6250)
  assert.equal(quoteTotal(1250,'total',g),1250)
  assert.equal(quoteTotal(500,'unit',rooms(5)),2500)
  for(const price of [null,undefined,-1,1.25,1e7])assert.equal(quoteTotal(price,'unit',g),null)
  assert.deepEqual(totals([{cost:1750,basis:'unit',group:g,booked:true},{cost:300,basis:'person',group:g},{cost:null}]),
    {count:2,booked:1,cost:5000})
  const d=describe(foodFive())[0]
  const old=nightKey(d)
  assert.equal(old,'taiwan-loop.night.1.'+d.stay+'.draft-0')
  const keys=[g,rooms(5),rooms(5,2),rooms(6,4),rooms()].map(group=>nightKey({...d,group}))
  assert.equal(new Set(keys).size,5)
  assert.equal(keys.at(-1),old)
})
