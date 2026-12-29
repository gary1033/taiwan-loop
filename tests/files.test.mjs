import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {bookData} from '../book.js'
import {maxDays,maxVisits} from '../calendar.js'
import {defaults,describe,encode,plan,points,setup,valid} from '../planner.js'
import {foodFive,foodWeek} from '../sample.js'
import {backupText,deleteVersion,fileStem,openVersion,parseBackup,prefix,readBackup,renameVersion,saveVersion,tripInfo,tripLabel,versions} from '../trip-files.js'

const data=n=>JSON.parse(readFileSync(new URL('../assets/'+n+'.json',import.meta.url),'utf8'))
setup(...['spots','roads','stations','catalog','hostels','extra'].map(data),[...data('food'),...data('food-osm')])
const site='https://example.org/loop/'
function storage(){
  const records=new Map()
  return {
    get length(){return records.size},
    key:i=>[...records.keys()][i],getItem:k=>records.get(k)??null,
    setItem:(k,v)=>records.set(k,v),removeItem:k=>records.delete(k)
  }
}
function week(){
  const t=foodWeek()
  t.date='2028-02-28'
  t.clock={start:442,sight:53,meal:47,buffer:90,end:1260}
  t.days[1].mode='rail'
  t.days[0].clock.start=1439
  t.days[0].times.fa15011300h_020113.at=1500
  return t
}

test('五天美食範例含四晚旅宿、十個用餐時刻，重開不影響原始內容',()=>{
  const t=foodFive()
  assert.ok(valid(t))
  assert.deepEqual(parseBackup(backupText(t)).trip,t)
  assert.equal(t.date,'')
  const book=bookData(t,describe(t),site)
  assert.equal(book.days.length,5)
  assert.equal(book.foods,10)
  assert.equal(book.stays,4)
  assert.equal(book.issues,0)
  for(const d of book.days){
    assert.ok(d.finish<'19:00')
    assert.equal(d.stops.filter(r=>r.kind==='food'&&r.info.includes('預計')).length,2)
  }
  t.days[0].clock.start=0
  assert.equal(foodFive().days[0].clock.start,500)
})

test('同名存檔彼此獨立，重新命名、刪除及重開皆不改動其他資料',()=>{
  const store=storage(),t=week(),original=structuredClone(t)
  store.setItem('taiwan-loop.plan.1',JSON.stringify(t))
  store.setItem('other-app','other')
  store.setItem(prefix+'bad','{')
  const a=saveVersion(store,'  我的環島  ',t)
  t.days[0].clock.start=7
  const b=saveVersion(store,'我的環島',t)
  assert.notEqual(a,b)
  assert.equal(versions(store).length,2)
  assert.deepEqual(openVersion(store,a),{trip:original,missing:0})
  assert.deepEqual(openVersion(store,b).trip,t)
  const time=versions(store).find(i=>i.key===a).time
  renameVersion(store,a,'<週末> "環島"')
  assert.deepEqual(versions(store).find(i=>i.key===a),{key:a,name:'<週末> "環島"',route:encode(original),time})
  deleteVersion(store,a)
  assert.equal(openVersion(store,a),null)
  assert.throws(()=>renameVersion(store,a,'已經移除'))
  for(const key of ['taiwan-loop.plan.1','other-app',prefix+'bad',null]){
    assert.throws(()=>deleteVersion(store,key))
    assert.equal(openVersion(store,key),null)
  }
  assert.equal(store.getItem('other-app'),'other')
  assert.deepEqual(JSON.parse(store.getItem('taiwan-loop.plan.1')),original)
  assert.equal(versions(store)[0].name,'我的環島')
})

test('名稱、空間與寫入驗證失敗時保護原存檔',()=>{
  const store=storage(),t=week()
  const key=saveVersion(store,'原稿',t)
  for(const name of ['  ','台'.repeat(49)]){
    assert.throws(()=>saveVersion(store,name,t))
    assert.throws(()=>renameVersion(store,key,name))
  }
  store.setItem=()=>{}
  assert.throws(()=>saveVersion(store,'空白回應',t))
  store.setItem=()=>{throw Error('QuotaExceededError')}
  assert.throws(()=>saveVersion(store,'空間不足',t))
  assert.throws(()=>renameVersion(store,key,'新名稱'))
  assert.equal(versions(store).length,1)
  assert.equal(versions(store)[0].name,'原稿')
  assert.deepEqual(openVersion(store,key).trip,t)
})

test('同一份行程可由 JSON 或跨區塊的 PDF 附件還原，保留用餐、跨日和交通設定',async()=>{
  const t=week(),json=backupText(t),block=256*1024
  assert.equal(fileStem(t),'環島日和-2028-02-28-7天6夜行程')
  assert.match(tripLabel(t),/台北出發環島 · 7 天 6 夜 · 混搭/)
  assert.match(tripInfo(t),/美食 12 處 · 住宿 6 晚/)
  assert.deepEqual((await readBackup(new Blob([json]))).trip,t)
  for(const before of [0,1,10,41,42,100,json.length-1]){
    const pdf=new Blob(['%PDF-1.7\n',new Uint8Array(block-9-before),json,'\nendstream\n%%EOF'])
    assert.deepEqual((await readBackup(pdf)).trip,t)
  }
  const changed=week()
  changed.days[0].stay='h999999'
  const read=parseBackup(backupText(changed))
  assert.equal(read.missing,1)
  assert.equal(read.trip.days[0].stay,undefined)
  assert.equal(valid(read.trip),true)
})

test('只匯入支援的檔案版本和有效行程，錯誤檔案不會被當成預設路線',async()=>{
  const s=backupText(week())
  const empty=JSON.stringify({app:'taiwan-loop',version:1,route:''})
  for(const body of ['',empty,'{}','%PDF-1.5\n%%EOF','%PDF-\n'+s.slice(0,-2),
    s.replace('taiwan-loop','another'),s.replace('"version":1','"version":2'),
    s.replace('"route":"','"route":"?!'),s.slice(0,-8)+'"}','a'.repeat(310000)]){
    await assert.rejects(readBackup(new Blob([body])))
  }
})

test('匯出內容與分享網址一致，含實際排程且沒有本機私人資料',()=>{
  const t=week(),original=structuredClone(t)
  t.privateNote='private booking'
  t.days[0].cost=7654321
  t.days[0].booked=true
  const days=describe(t),book=bookData(t,days,site)
  assert.equal(book.url,site+'#trip='+encode(original))
  assert.equal(book.backup,backupText(original))
  assert.equal(book.mode,'混合交通')
  assert.equal(book.stays,6)
  assert.equal(book.foods,12)
  assert.equal(book.days[0].start,'23:59')
  assert.match(book.days[0].finish,/隔天/)
  assert.match(book.days[0].stops[3].info,/隔天 01:00/)
  assert.match(book.days[1].date,/2\/29/)
  assert.equal(book.days[0].stops.at(-1).kind,'bed')
  assert.ok(book.days.flatMap(d=>d.stops).every(r=>r.url.startsWith('https://www.google.com/maps/search/')))
  assert.doesNotMatch(JSON.stringify(book),/private booking|7654321|booked/)
  assert.deepEqual(parseBackup(book.backup).trip,original)
})

test('一日遊及滿載 365 天都能備份，超長路線改由附件完整匯入',async()=>{
  const direct=plan({...defaults,end:2},1)
  assert.match(tripLabel(direct),/台北到宜蘭 · 1 日遊/)
  assert.equal(bookData(direct,describe(direct),site).title,'台灣旅行計畫')
  const t=plan({...defaults},maxDays)
  const ids=[...points.values()].filter(p=>p.food).slice(0,maxVisits).map(p=>p.id)
  for(const day of t.days){
    day.via=ids
    day.times=Object.fromEntries(ids.map(id=>[id,{at:2879,minutes:1440}]))
    day.meals=Object.fromEntries(ids.map(id=>[id,5]))
  }
  assert.equal(valid(t),true)
  const book=bookData(t,describe(t),site)
  assert.equal(book.direct,false)
  assert.equal(book.url,site)
  assert.equal(book.foods,maxDays*maxVisits)
  const pdf=new Blob(['%PDF-1.7\n',new Uint8Array(256*1024-54),book.backup,'\n%%EOF'])
  assert.deepEqual((await readBackup(pdf)).trip,t)
})
