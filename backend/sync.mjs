// Authenticated Appwrite function. Callers supply itinerary content only.
// The actor, grants, timestamps, trip IDs and revision live on the server.
import {randomBytes} from 'node:crypto'
import {readRoute} from '../merge.js'

export const lifetime=7*24*60*60*1000
export class TripError extends Error {
  constructor(code){super(code);this.code=code}
}
const fail=(reason='permission-denied')=>{throw new TripError(reason)}
function label(text,max){
  const value=typeof text==='string'?text.trim():''
  if(!value||value.length>max||/[\u0000-\u001f\u007f]/.test(value))fail('invalid-input')
  return value
}
function validate(route){
  if(typeof route!=='string'||route.length>300000||!/^[A-Za-z0-9_-]+$/.test(route))fail('route-invalid')
  try{readRoute(route)}catch{fail('route-invalid')}
  return route
}
async function mark(store,uid,id,forget=false){
  const recent=await store.get('recent',uid)??[]
  const ids=recent.filter(other=>other!==id)
  if(!forget)ids.unshift(id)
  await store.put('recent',uid,ids,[uid])
}
function summary(group,now){
  const active=group.invite&&group.invite.expires>now
  return {people:group.people,code:active?group.invite.code:null,expires:active?group.invite.expires:0}
}

export async function change(store,uid,body,now=Date.now()){
  if(!uid)fail('unauthenticated')
  if(!body||typeof body!=='object')fail('invalid-input')
  const {op,id}=body
  if(op==='create'){
    const key=randomBytes(10).toString('hex')
    const head={id:key,owner:uid,writer:uid,name:label(body.name,48),route:validate(body.route),rev:1}
    await store.create('trips',key,head,[uid])
    await store.create('access',key,{owner:uid,people:[],invite:null},[])
    await mark(store,uid,key)
    return head
  }
  if(typeof id!=='string'||!/^[A-Za-z0-9]{20}$/.test(id))fail('invalid-input')
  const group=await store.get('access',id)
  if(!group)fail()
  const owner=group.owner===uid
  const belongs=owner||group.people.some(p=>p.uid===uid)
  if(!belongs&&op!=='join')fail()
  if(!owner&&!['join','leave','remember','write'].includes(op))fail()
  if(op==='leave'&&body.account!==undefined&&body.account!==uid)fail()

  if(op==='delete'){
    // Recheck the version the owner saw, including on transaction retries.
    // A collaborator's intervening edit must require a new confirmation.
    const head=await store.get('trips',id)
    if(!head||head.owner!==uid)fail()
    if(head.rev!==body.rev)fail('project-changed')
    await store.drop(id,['trips','access'])
    for(const member of [uid,...group.people.map(p=>p.uid)])await mark(store,member,id,true)
    return {deleted:id}
  }
  if(op==='remember'){
    await mark(store,uid,id)
    return {}
  }
  if(op==='write'){
    const head=await store.get('trips',id)
    if(!head)fail('not-found')
    if(body.rev!==head.rev)return {head,stale:true}
    const route=validate(body.route)
    if(route===head.route)return {head}
    const next={...head,route,writer:uid,rev:head.rev+1}
    await store.update('trips',id,next)
    return {head:next}
  }
  if(op==='manage')return summary(group,now)
  if(op==='issue'||op==='revoke'){
    group.invite=op==='issue'?{code:randomBytes(24).toString('hex'),expires:now+lifetime}:null
    await store.update('access',id,group)
    return summary(group,now)
  }
  if(!['join','remove','leave'].includes(op))fail('invalid-input')
  if(op==='join'&&!belongs){
    const link=group.invite
    if(!link||typeof body.code!=='string'||link.code!==body.code||link.expires<=now)fail()
    group.people.push({uid,name:label(body.name,24)})
  }
  if(op==='leave'||op==='remove'){
    const target=op==='leave'?uid:body.uid
    if(!group.people.some(p=>p.uid===target))fail()
    group.people=group.people.filter(p=>p.uid!==target)
    if(op==='remove')group.invite=null
    await mark(store,target,id,true)
  }else await mark(store,uid,id)
  const head=await store.get('trips',id)
  if(!head)fail('not-found')
  if(op!=='join'||!belongs){
    // One atomic commit covers permissions, invitation and membership.
    // The removed user's private index also notifies already-open devices.
    await store.update('access',id,group)
    await store.update('trips',id,head,[group.owner,...group.people.map(p=>p.uid)])
  }
  if(op==='join')return head
  return owner?summary(group,now):{}
}
