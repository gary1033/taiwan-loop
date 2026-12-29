import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {maxDays,maxVisits,weeklyRest} from '../calendar.js'
import {decode,defaults,describe,describeDay,encode,get,modes,plan,points,restore,setup,valid} from '../planner.js'
import {customized,reschedule} from '../reschedule.js'
import {foodWeek} from '../sample.js'
import {clockFor,clockKeys,defaultsClock,maxValue,minutesOf,onDate,packTime,period,setTime,timeText,timetable,travelMinutes,unpackTime} from '../timing.js'
import {warnings} from '../timing-ui.js'

const data=n=>JSON.parse(readFileSync(new URL('../assets/'+n+'.json',import.meta.url),'utf8'))
setup(...['spots','roads','stations','catalog','hostels','extra'].map(data),[...data('food'),...data('food-osm')])
const eat='fn5392524822', tea='fn5392692524'
const legacy='MHwtMXwxfGNhcnx8cDB8Y2FyLHA0LHAxLHAyLHAzfGNhcixwOCxwNSxwNixwN3xjYXIscDEyLHA5LHAxMCxwMTF8Y2FyLHAxNixwMTMscDE0LHAxNXxjYXIscDAscDE3LHAxOCxwMTk'
const make=()=>plan({...defaults})
function trial({start=480,end=1200,buffer=60,at,minutes=45,next,after=false}={}){
  const stops=['p0','p1',eat,...(after?[tea]:[]),'h002376']
  const legs=[30,20,...(after?[10]:[]),10].map(min=>({min}))
  const times={p1:{minutes:75},[eat]:{minutes}}
  if(at!==undefined)times[eat].at=at
  if(after)times[tea]={at:620,minutes:15}
  const days=[{clock:{start,end},times}]
  if(next!==undefined)days.push({clock:{start:next}})
  return timetable({i:0,stops,legs},{clock:{buffer},days},get)
}

test('首次開啟與舊版分享連結有相同的時間預設，不改動原始網址',()=>{
  const t=make()
  assert.equal(encode(t),legacy)
  assert.deepEqual(decode(legacy).trip,t)
  assert.deepEqual(clockFor(t),defaultsClock)
  const first=describeDay(t,0)
  assert.equal(first.min,215)
  assert.equal(first.schedule.start,480)
  assert.equal(first.schedule.finish,935)
  assert.equal(first.schedule.sights,240)
  assert.equal(first.schedule.level,'ok')
  assert.equal(first.schedule.rows[0].minutes,0)
  assert.equal(describe(t).at(-1).schedule.rows.at(-1).minutes,0)
  t.clock={meal:35,sight:70,start:520}
  t.days[0].clock={start:0}
  assert.deepEqual(clockFor(t,t.days[0]),{...defaultsClock,sight:70,meal:35,start:0})
  assert.equal(describeDay(t,1).schedule.start,520)
  assert.equal(describeDay(t,0).schedule.sights,280)
  assert.ok(customized(t))
})

test('整日移動四捨五入後仍與各段總和一致，極短路段、靜止日可計算',()=>{
  const round=a=>travelMinutes(a.map(min=>({min})))
  assert.deepEqual(round([.05,.03,0,.03]),[2,2,0,1])
  assert.deepEqual(round([0,0]),[0,0])
  assert.deepEqual(round([12.5]),[15])
  assert.deepEqual(round([22,16,12]),[22,16,12])
  const t=make()
  t.days=[{via:[],mode:'car',to:'p0'}]
  const s=describeDay(t,0).schedule
  assert.equal(s.total,0)
  assert.equal(s.finish,s.start)
  assert.equal(s.level,'ok')
  setTime(t.days[0],'p0',{minutes:20})
  assert.deepEqual(describeDay(t,0).schedule.rows.map(r=>r.minutes),[0,20])
})

test('逐站累加停留和餐期，區分抵達、候餐、開飯與離開，晚到仍保留用餐長度',()=>{
  const s=trial({at:660})
  assert.deepEqual(s.rows.map(r=>[r.arrival,r.begin,r.leave]),[[480,480,480],[510,510,585],[605,660,705],[715,715,715]])
  assert.deepEqual([s.moving,s.sights,s.meals,s.waiting,s.total],[60,75,45,55,235])
  assert.equal(trial().finish,660)
  assert.equal(trial({at:605,minutes:0}).finish,615)
  const late=trial({at:575})
  assert.equal(late.lateMeals[0].late,30)
  assert.equal(late.level,'over')
  assert.equal(late.finish,660)
  assert.equal(late.latest,450)
  assert.equal(trial({at:575,start:late.latest}).lateMeals.length,0)
  assert.equal(trial({at:575,start:late.latest+1}).lateMeals.length,1)
  assert.match(warnings(late),/07:30/)
  assert.match(warnings(late,{finish:1440+451}),/會和前一天重疊/)
})

test('緩衝以結束目標衡量，過短、剛好排滿、超時及無法提早的餐期均有區別',()=>{
  assert.equal(trial({end:720}).level,'ok')
  assert.equal(trial({end:719}).level,'tight')
  assert.equal(trial({end:660,buffer:0}).level,'tight')
  assert.equal(trial({end:661,buffer:0}).level,'ok')
  assert.equal(trial({end:659}).level,'over')
  assert.equal(trial({end:659}).latest,479)
  assert.equal(trial({end:50}).latest,null)
  const impossible=trial({end:714,at:660})
  assert.equal(impossible.latest,null)
  assert.match(warnings(impossible),/只提早出發仍會有衝突/)
  assert.equal(trial({end:715,at:660}).latest,535)
  assert.equal(trial({at:620,after:true}).latest,null)
  assert.match(warnings(trial({start:880,end:120})),/隔天結束/)
})

test('午夜與跨日的時刻不回捲，隔天出發衝突與週休改用實際用餐日',()=>{
  for(const [value,n] of [['00:00',0],['08:04',484],['23:59',1439]]){
    assert.equal(minutesOf(value),n)
    assert.equal(timeText(n),value)
  }
  for(const x of ['8:50','24:00','23:60','',-1,undefined])assert.equal(minutesOf(x),null)
  assert.equal(timeText(1440),'隔天 00:00')
  assert.equal(timeText(2881),'2 天後 00:01')
  assert.equal(period(65),'1 小時 5 分')
  const s=trial({start:1350,end:1700,next:80})
  assert.equal(s.finish,1530)
  assert.equal(s.level,'over')
  assert.equal(s.overlap,10)
  assert.equal(s.latest,1340)
  assert.equal(trial({start:1350,end:1700,next:90}).overlap,0)
  const leap=new Date('2028-02-28T12:00:00')
  assert.equal(onDate(leap,1440).getDate(),29)
  assert.equal(leap.getDate(),28)
  assert.equal(onDate(null,1840),null)
  const last=new Date('2028-12-31T12:00:00')
  assert.equal(onDate(last,1441).getFullYear(),2029)
  assert.equal(weeklyRest({rest:'一'},onDate(last,1439)),false)
  assert.equal(weeklyRest({rest:'一'},onDate(last,1440)),true)
})

test('反推最晚出發時間與逐分鐘列舉一致，符合所有固定餐期與兩天交界',()=>{
  for(const end of [160,620,715,1200,1700,2879])for(const at of [undefined,0,575,660,1470]){
    for(const after of [false,true]){
      const args={end,at,after,next:180}
      let latest=null
      for(let start=1439;start>=0;start--){
        const s=trial({...args,start})
        if(!s.lateMeals.length&&s.slack>=0&&!s.overlap){latest=start;break}
      }
      assert.equal(trial(args).latest,latest,JSON.stringify(args))
    }
  }
})

test('各日、景點和餐點的時間能往返分享，移除已下架的餐廳會連同時間移除',()=>{
  const t=foodWeek()
  t.clock={start:0,end:2879,sight:145,meal:0,buffer:10}
  t.days[6].clock={start:1439,end:1440}
  setTime(t.days[6],'p0',{minutes:1440})
  setTime(t.days[2],eat,{minutes:0,at:0})
  setTime(t.days[2],tea,{at:2879})
  assert.ok(valid(t))
  assert.deepEqual(decode(encode(t)),{trip:t,missing:0})
  const next=make()
  const old=next.days[1],id='fn999999999991'
  old.via.push(id)
  old.meals={[id]:2}
  old.times={[id]:{minutes:45,at:715}}
  assert.deepEqual(decode(encode(next)),{trip:make(),missing:1})
  assert.deepEqual(restore(next),{trip:make(),missing:1})
  setTime(t.days[2],eat,null)
  assert.ok(!Object.hasOwn(t.days[2].times,eat))
})

test('時間範圍、錯誤欄位及不在當日的地點不混入分享行程',()=>{
  for(const key of clockKeys){
    const t=make()
    for(const n of [-1,1.25,maxValue[key]+1,null,'5',Infinity]){
      t.clock={[key]:n}
      assert.equal(valid(t),false)
    }
    const clock={[key]:maxValue[key]}
    assert.deepEqual(unpackTime(packTime('car',clock,clockKeys),clockKeys),['car',clock])
  }
  for(const bad of ['car@','car@h.','car@.a.1.1.1.0','car@-1','car@zzz','car@6@1','car@!']){
    assert.throws(()=>unpackTime(bad,clockKeys))
  }
  for(const patch of [
    {clock:{meal:10}},{clock:{start:1440}},{clock:{}},{times:[]},{times:{}},
    {times:{p0:{minutes:30}}},{times:{p1:{at:390}}},{times:{p1:{minutes:-1}}},
    {times:{p1:{minutes:1441}}},{times:{p1:{minutes:60,wrong:20}}}
  ]){
    const t=make()
    Object.assign(t.days[0],patch)
    assert.equal(valid(t),false,JSON.stringify(patch))
  }
  for(const bad of ['car,p0,p1@.0','car,p0@xyz','car,p0,p1@1.','car@14.aaa,p0','car,p0,__proto__@3']){
    assert.equal(decode(Buffer.from('0|-1|1|car||p0|'+bad).toString('base64url')),null,bad)
  }
})

test('景點和餐廳自訂時間隨拆分、合併和換車保留，合併取首日出發與末日結束',()=>{
  const t=foodWeek()
  t.clock={meal:35,buffer:40}
  const times=t=>Object.assign({},...t.days.map(d=>d.times))
  for(const [count,mode] of [[6,'car'],[9,'moto'],[7,'rail'],[12,'bike']]){
    const next=reschedule(t,count,'2029-01-21',mode)
    assert.ok(valid(next))
    assert.deepEqual(times(next),times(t))
    assert.deepEqual(next.clock,t.clock)
    assert.deepEqual(decode(encode(next)).trip,next)
  }
  const original=make()
  original.days=[
    {mode:'car',to:'p2',via:['p1'],clock:{start:405,end:800},times:{p2:{minutes:32}}},
    {mode:'car',to:'p0',via:[eat],clock:{start:450,end:1270},times:{[eat]:{at:700}}}
  ]
  const next=reschedule(original,1)
  assert.deepEqual(next.days[0].clock,{start:405,end:1270})
  assert.deepEqual(next.days[0].times,times(original))
  next.days[0].times.p2.minutes++
  assert.equal(original.days[0].times.p2.minutes,32)
})

test('範例 12 餐都有安排時刻，第六天偏緊，所有交通方式的累計誤差均為零',()=>{
  const days=describe(foodWeek())
  const meals=days.flatMap(d=>d.schedule.rows.filter(r=>get(r.id).food))
  assert.equal(meals.length,12)
  assert.ok(meals.every(r=>r.at!==undefined&&!r.late&&r.wait<=45))
  assert.equal(timeText(days[5].schedule.finish),'19:04')
  assert.deepEqual(days.filter(d=>d.schedule.level!=='ok').map(d=>d.i),[5])
  assert.equal(days[5].schedule.slack,56)
  for(const mode in modes)for(const count of [1,3,5,7,15,35,365]){
    const t=plan({...defaults,mode},count)
    t.clock={sight:89,meal:75,buffer:30,start:623,end:1011}
    for(const d of describe(t)){
      const {rows,total,sights,meals,moving,waiting,start,finish}=d.schedule
      assert.equal(d.min,moving)
      assert.equal(rows.length,d.stops.length)
      assert.equal(total,finish-start)
      assert.equal(total,sights+meals+moving+waiting)
      assert.equal(rows[0].arrival,start)
      assert.equal(rows.at(-1).leave,finish)
      for(const [j,r] of rows.entries()){
        if(j)assert.equal(r.arrival,rows[j-1].leave+r.leg)
        assert.equal(r.leave,r.arrival+r.minutes+r.wait)
        assert.ok(Number.isInteger(r.leave))
      }
    }
  }
})

test('一年中每天 12 站含餐別、到店時間與旅宿，仍在本站可讀取的分享長度內',()=>{
  const t=make()
  const via=[...points.values()].filter(p=>p.food).map(p=>p.id).sort((a,b)=>b.length-a.length).slice(0,maxVisits)
  t.days=Array.from({length:maxDays},(_,i)=>({
    mode:'car',to:i===maxDays-1?'p0':'a397000000a_001053',via,clock:{start:1439,end:2879},
    ...(i===maxDays-1?{}:{stay:'h002376'}),
    meals:Object.fromEntries(via.map(id=>[id,5])),
    times:Object.fromEntries(via.map(id=>[id,{minutes:1440,at:2879}]))
  }))
  assert.ok(valid(t))
  assert.deepEqual(decode(encode(t)).trip,t)
})
