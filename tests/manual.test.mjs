import test from 'node:test'
import assert from 'node:assert/strict'
import {blankTrip,resizeManual,describe,encode,decode,valid,defaults,plan} from '../planner.js'
import {memoryStore} from './local-db.mjs'
import {mergeRoutes,readRoute} from '../merge.js'
import {insertion,buildIndex,browse} from '../discover.js'
import {bookData} from '../book.js'
import {foodFive} from '../sample.js'

test('空白行程不產生站點、里程及路線，換交通方式和增加天數也不配站',()=>{
  const base=blankTrip()
  for(const mode of ['car','moto','rail','bike']){
    for(const n of [1,2,5,7,365]){
      const t=resizeManual(base,{...base,mode,date:'2028-02-29'},n)
      assert.deepEqual(readRoute(encode(t)),t)
      assert.equal(t.days.length,n)
      assert.ok(describe(t).every(d=>!d.stops.length&&!d.legs.length&&!d.km&&!d.schedule.total))
      assert.equal(bookData(t,describe(t),'').stops,0)
    }
  }
  assert.equal(valid({...base,from:'p0'}),false)
  assert.equal(valid({...base,days:[{mode:'car',via:[],to:'p1'}]}),false)
  for(const old of [plan(defaults),foodFive()])assert.equal(encode(decode(encode(old)).trip),encode(old))
})

test('首站可為餐廳，計算用餐等候及時長，保留加入順序與跨日住宿',()=>{
  const base=blankTrip()
  const t=resizeManual(base,base,3)
  const id='fa15011300h_020113'
  t.days[0].via=[id,'p3']
  t.days[0].times={[id]:{at:540,minutes:50},p3:{minutes:25}}
  t.days[0].stay='h003807'
  assert.deepEqual(readRoute(encode(t)),t)
  const [a,b,c]=describe(t)
  assert.equal(a.schedule.rows[0].wait,60)
  assert.equal(a.schedule.rows[0].leave,590)
  assert.equal(a.schedule.rows[1].minutes,25)
  assert.equal(insertion(a,'p1').index,2)
  assert.deepEqual(b.stops,['h003807'])
  assert.equal(c.stops.length,0)
  assert.equal(resizeManual(t,t,1),null)
  const more=resizeManual(t,{...t,mode:'bike',start:3,end:4},4)
  assert.deepEqual(describe(more).map(d=>d.stops),[['c3',id,'p3','h003807'],['h003807'],[],['c4']])
  assert.deepEqual(readRoute(encode(more)),more)
  assert.equal(resizeManual(more,{...more,start:-1,end:-1},4),null)
})

test('空白日可搜尋所有類別，可先入住，再加入景點',()=>{
  const t=resizeManual(blankTrip(),blankTrip(),2)
  const index=buildIndex()
  for(const type of ['sights','foods','stays']){
    const {rows}=browse(index,describe(t)[0],{type,scope:'all'})
    assert.ok(rows.length)
    assert.ok(rows.every(r=>r.anchor===undefined&&Number.isFinite(r.score)))
  }
  t.days[0].stay='h003807'
  assert.deepEqual(readRoute(encode(t)),t)
  assert.deepEqual(describe(t)[0].stops,['h003807'])
  t.days[0].via.push('p3')
  assert.deepEqual(describe(t)[0].stops,['p3','h003807'])
  assert.equal(describe(t)[0].schedule.sights,60)
})

test('共編空白專案支援不同帳號各自加入第一站與合併',async()=>{
  const base=blankTrip(),db=memoryStore(),route=encode(base)
  const {id}=await db.run('owner',{op:'create',name:'自由行',route})
  const {code}=await db.run('owner',{id,op:'issue'})
  const head=await db.run('guest',{id,op:'join',name:'同行者',code})
  assert.equal(describe(readRoute(head.route))[0].stops.length,0)
  const a=blankTrip(),b=blankTrip()
  a.days[0].via.push('p3')
  b.days[0].via.push('p5')
  const merged=mergeRoutes(route,encode(a),encode(b))
  assert.deepEqual(merged.conflicts,[])
  const result=await db.run('guest',{id,op:'write',rev:head.rev,route:merged.route})
  assert.deepEqual(new Set(readRoute(result.head.route).days[0].via),new Set(['p3','p5']))
})
