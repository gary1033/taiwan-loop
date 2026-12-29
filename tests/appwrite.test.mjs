import assert from 'node:assert/strict'
import test from 'node:test'
import {memoryStore} from './local-db.mjs'
import {encode} from '../planner.js'
import {foodFive} from '../sample.js'
import {lifetime} from '../backend/sync.mjs'

const route=encode(foodFive())
const owner='owner',guest='guest'
const denied={code:'permission-denied'}
async function room(){
  const notes=[]
  const db=memoryStore(event=>notes.push(event))
  const head=await db.run(owner,{op:'create',name:'東海岸',route,owner:guest})
  const id=head.id
  const call=(uid,op,args={},now=100)=>db.run(uid,{id,op,...args},now)
  const invite=async()=>call(owner,'issue')
  const join=async()=>{
    const {code}=await invite()
    return call(guest,'join',{code,name:'同行者'})
  }
  return {db,head,id,call,notes,invite,join}
}

test('新行程只給建立者讀取，資料庫不含信箱或私人成本，邀請資訊只經過管理功能取得',async()=>{
  const {db,id,head,call,notes}=await room()
  assert.equal(head.owner,owner)
  assert.equal(head.rev,1)
  assert.deepEqual(db.read(owner,'trips',id),head)
  assert.deepEqual(db.read(owner,'recent',owner),[id])
  assert.equal(db.read(owner,'access',id),null)
  assert.equal(db.read(guest,'access',id),null)
  assert.equal(db.read(guest,'trips',id),null)
  assert.equal(db.read(guest,'recent',owner),null)
  await assert.rejects(call('', 'remember'),{code:'unauthenticated'})
  for(const op of ['remember','write','manage','issue','revoke','leave','remove']){
    await assert.rejects(call(guest,op),denied)
  }
  assert.equal(notes.length,3)
  assert.deepEqual(Object.keys(head).sort(),['id','name','owner','rev','route','writer'])
})

test('邀請僅能在七天內加入，停用或重發連結不影響已加入成員',async()=>{
  const {call,invite,db,id}=await room()
  const {code,expires}=await invite()
  assert.equal(expires,100+lifetime)
  assert.match(code,/^[a-f0-9]{48}$/)
  await assert.rejects(call(guest,'join',{code,name:'甲'},expires),denied)
  const next=await call(owner,'issue',{},expires+1)
  assert.notEqual(next.code,code)
  await assert.rejects(call(guest,'join',{code,name:'甲'},expires+2),denied)
  await call(guest,'join',{code:next.code,name:'甲'},next.expires-1)
  const result=await call(owner,'revoke',{},next.expires)
  assert.equal(result.code,null)
  assert.deepEqual(db.read(guest,'recent',guest),[id])
  assert.equal(db.read(guest,'trips',id).route,route)
  await assert.rejects(call('late','join',{code:next.code,name:'乙'}),denied)
  for(const op of ['manage','issue','revoke','remove'])await assert.rejects(call(guest,op),denied)
  assert.equal(db.read(guest,'access',id),null)
})

test('同一版同時寫入只採用一份，另一份用最新版本重算，不能直接覆蓋行程',async()=>{
  const {join,call,db,id}=await room()
  await join()
  const updates=[owner,guest].map((uid,i)=>call(uid,'write',{
    rev:1,owner:'third',writer:'third',name:'ignored',cost:7654321,route:encode({...foodFive(),people:i+4})
  }))
  const responses=await Promise.all(updates)
  assert.equal(responses.filter(r=>r.stale).length,1)
  assert.deepEqual(responses[0].head,responses[1].head)
  const saved=db.read(guest,'trips',id)
  assert.equal(saved.owner,owner)
  assert.equal(saved.rev,2)
  assert.equal(saved.name,'東海岸')
  assert.equal(saved.cost,undefined)
  assert.notEqual(saved.writer,'third')
  assert.deepEqual(db.read(owner,'trips',id),saved)
  await assert.rejects(call(guest,'write',{rev:2,route:'not_a_trip'}),{code:'route-invalid'})
  assert.deepEqual(db.read(owner,'trips',id),saved)
})

test('移除成員同時停止邀請並更新該成員的私人清單，其他成員可以繼續編輯',async()=>{
  const {db,id,notes,call,join}=await room()
  await join()
  const {code}=await call(owner,'manage')
  await call('third','join',{code,name:'丙'})
  const m=await call(owner,'remove',{uid:guest})
  assert.deepEqual(m.people,[{uid:'third',name:'丙'}])
  assert.equal(m.code,null)
  assert.equal(db.read(guest,'trips',id),null)
  assert.deepEqual(db.read(guest,'recent',guest),[])
  assert.ok(notes.find(n=>n.table==='recent'&&n.id===guest&&!n.value.length&&n.readers.includes(guest)))
  await assert.rejects(call(guest,'join',{code,name:'乙'}),denied)
  await assert.rejects(call(guest,'write',{rev:1,route}),denied)
  const {head}=await call('third','write',{rev:1,route:encode({...foodFive(),room:4})})
  assert.equal(head.rev,2)
  await call('third','leave')
  assert.equal(db.read('third','trips',id),null)
  assert.deepEqual(db.read('third','recent','third'),[])
  assert.equal(db.read(owner,'trips',id).rev,2)
})

test('相同帳號在多個行程間切換，最近開啟排序與內容不相互覆寫',async()=>{
  const {db,id,head,call}=await room()
  const second=await db.run(owner,{op:'create',name:'同名也分開',route})
  assert.deepEqual(db.read(owner,'recent',owner),[second.id,id])
  await call(owner,'remember')
  await call(owner,'remember')
  assert.deepEqual(db.read(owner,'recent',owner),[id,second.id])
  assert.deepEqual(db.read(owner,'trips',id),head)
  await assert.rejects(call(owner,'leave'),denied)
  await assert.rejects(call(owner,'create',{name:'  ',route}),{code:'invalid-input'})
  await assert.rejects(call(owner,'create',{name:'壞資料',route:'!'}),{code:'route-invalid'})
  assert.deepEqual(db.read(owner,'recent',owner),[id,second.id])
})

test('只有建立者可確認刪除最新版，連同成員清單和邀請一起撤下，同名專案保留',async()=>{
  const {db,id,head,call,join,notes}=await room()
  await join()
  const {code}=await call(owner,'manage')
  await call('third','join',{code,name:'丙'})
  const keep=await db.run(owner,{op:'create',name:head.name,route})
  const personal=await db.run(guest,{op:'create',name:head.name,route})
  for(const uid of [guest,'third','outsider'])await assert.rejects(call(uid,'delete',{rev:1}),denied)
  await assert.rejects(call(guest,'leave',{account:'third'}),denied)
  await assert.rejects(call(owner,'delete'),{code:'project-changed'})
  const {head:next}=await call(guest,'write',{rev:1,route:encode({...foodFive(),people:4})})
  await assert.rejects(call(owner,'delete',{rev:1}),{code:'project-changed'})
  assert.deepEqual(db.read(guest,'trips',id),next)
  assert.deepEqual((await call(owner,'manage')).people.map(p=>p.uid),[guest,'third'])
  assert.deepEqual(await call(owner,'delete',{rev:next.rev}),{deleted:id})
  for(const uid of [owner,guest,'third'])assert.equal(db.read(uid,'trips',id),null)
  assert.deepEqual(db.read(owner,'recent',owner),[keep.id])
  assert.deepEqual(db.read(guest,'recent',guest),[personal.id])
  assert.deepEqual(db.read('third','recent','third'),[])
  assert.deepEqual(db.read(owner,'trips',keep.id),keep)
  assert.deepEqual(db.read(guest,'trips',personal.id),personal)
  assert.deepEqual(notes.filter(r=>r.deleted).map(r=>r.table).sort(),['access','trips'])
  await assert.rejects(call('late','join',{code,name:'新旅伴'}),denied)
  for(const op of ['remember','issue','manage','delete','write'])await assert.rejects(call(owner,op,{rev:next.rev,route}),denied)
})
