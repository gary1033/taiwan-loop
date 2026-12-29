import {config} from './cloud-config.js'
import {readRoute} from './merge.js'
import {Client,Account,ID,TablesDB,Realtime,Channel,Functions,ExecutionMethod} from './vendor/appwrite/sdk.js'

const client=new Client().setEndpoint(config.endpoint).setProject(config.project)
const account=new Account(client)
const db=new TablesDB(client)
const actions=new Functions(client)
const failure=code=>Object.assign(Error(code),{code})
const byStatus={401:'unauthenticated',403:'permission-denied',404:'not-found',409:'retry',429:'rate-limit'}
const changed='taiwan-loop.account.changed.1'
let current,observe
async function call(fn){
  try{return await fn()}
  catch(e){
    if(typeof e.code==='string')throw e
    if(e.type==='project_is_paused')throw failure('paused')
    throw failure(byStatus[e.code]||'unavailable')
  }
}
async function bounded(fn){
  let handle
  try{
    return await Promise.race([call(fn),new Promise((_,reject)=>{
      handle=setTimeout(()=>reject(failure('unavailable')),20000)
    })])
  }finally{clearTimeout(handle)}
}
async function loadUser(){
  try{
    const user=await bounded(()=>account.get())
    if(!user.emailVerification||!user.status)throw failure('unauthenticated')
    current={uid:user.$id,email:user.email}
  }catch(e){
    if(e.code!=='unauthenticated')throw e
    current=null
  }
  observe?.(current)
  return current
}
function signal(){
  try{localStorage.setItem(changed,current?String(Date.now()):'')}catch{}
}
window.addEventListener('storage',event=>{
  if(event.key===changed&&observe)loadUser().catch(()=>{})
})
export async function observeUser(callback){
  observe=callback
  // The first visit can display the form without a failed Account.get().
  // No address or token is stored here; the SDK handles session persistence.
  let known=true
  try{known=!!localStorage.getItem(changed)}catch{}
  if(!known&&!current){observe(null);return}
  await loadUser()
}
export async function sendPin(email){
  const token=await call(()=>account.createEmailToken({userId:ID.unique(),email,phrase:true}))
  return {id:token.$id,phrase:token.phrase,email,issued:Date.now()}
}
export async function login(token,secret){
  try{await account.createSession({tokenId:token.id,secret})}
  catch(e){
    if(e.code===429)throw failure('rate-limit')
    if(e.code===409)throw failure('already-logged-in')
    if([400,401,404].includes(e.code))throw failure('invalid-code')
    throw failure('unavailable')
  }
  const user=await loadUser()
  if(!user)throw failure('session-unavailable')
  signal()
  return user
}
export async function logout(){
  try{await call(()=>account.deleteSession({sessionId:'current'}))}
  catch(e){if(e.code!=='unauthenticated')throw e}
  current=null
  signal()
}
async function command(op,values){
  const result=await call(()=>actions.createExecution({
    functionId:'trip-sync',async:false,method:ExecutionMethod.POST,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...values})
  }))
  let data
  try{data=JSON.parse(result.responseBody)}catch{throw failure('unavailable')}
  if(!data||data.error||result.responseStatusCode!==200)throw failure(data?.error||'unavailable')
  return data
}
function parseHead(head,id){
  if(!head||head.id!==id||typeof head.name!=='string'||!Number.isSafeInteger(head.rev))throw failure('route-invalid')
  readRoute(head.route)
  return head
}
function row(tableId,rowId){
  return bounded(()=>db.getRow({databaseId:'loop',tableId,rowId}))
}
export async function recentlyOpened(uid,onlyLatest=false){
  try{
    const data=JSON.parse((await row('recent',uid)).record)
    return onlyLatest?data.slice(0,5):data
  }catch(e){
    if(e.code==='not-found')return []
    throw e
  }
}
export const fetchTrip=async id=>parseHead(JSON.parse((await row('trips',id)).record),id)
export const remember=(uid,id)=>command('remember',{id})
export const manage=id=>command('manage',{id})
export const issue=id=>command('issue',{id})
export const revoke=id=>command('revoke',{id})
export const removeMember=(id,uid)=>command('remove',{id,uid})
export const leave=(id,account)=>command('leave',{id,account})
export const deleteProject=(id,rev)=>command('delete',{id,rev})
export async function create(uid,name,route){
  readRoute(route)
  const data=await command('create',{name,route})
  return parseHead(data,data.id)
}
export async function join(uid,id,code,name){
  return parseHead(await command('join',{id,code,name}),id)
}
export async function write(uid,id,base,route){
  readRoute(route)
  const data=await command('write',{id,rev:base.rev,route})
  return {head:parseHead(data.head,id),stale:!!data.stale}
}

// All updates use server-side revision checks. Realtime only supplies
// snapshots. Re-read on reconnect and foregrounding to recover missed events.
export function watch(id,receive,failed,uid,connection){
  const socket=new Realtime(client)
  const channel=(table,key)=>Channel.tablesdb('loop').table(table).row(key)
  const channels=[channel('trips',id)]
  if(uid)channels.push(channel('recent',uid))
  let stopped=false,reading=false,again=false,connected=false,timer,refreshTimer
  function network(ok){
    if(stopped)return
    connected=ok
    connection(ok)
    clearTimeout(timer)
    // A restrictive network may block WebSockets. Retry visible trips only.
    if(!ok)timer=setTimeout(async()=>{
      await refresh()
      if(!connected&&!stopped)network(false)
    },20000)
  }
  async function refresh(){
    if(stopped||document.hidden||!navigator.onLine)return
    if(reading){again=true;return}
    reading=true
    try{
      const head=await fetchTrip(id)
      if(!stopped)receive(head)
    }catch(e){if(!stopped)failed(e)}
    finally{
      reading=false
      if(again){again=false;refresh()}
    }
  }
  socket.onOpen(()=>{
    if(stopped)return
    network(true)
    clearTimeout(refreshTimer)
    refreshTimer=setTimeout(refresh,650)
  })
  socket.onClose(()=>network(false))
  socket.onError(()=>network(false))
  function onEvent({payload,events=[]}){
    if(stopped)return
    try{
      if(payload.$tableId==='recent'&&payload.$id===uid){
        if(!JSON.parse(payload.record).includes(id))failed(failure('permission-denied'))
      }else if(payload.$id===id&&events.some(event=>event.endsWith('.delete'))){
        failed(failure('not-found'))
      }else if(payload.$id===id)receive(parseHead(JSON.parse(payload.record),id))
      else refresh()
    }catch{refresh()}
  }
  socket.subscribe(channels,onEvent).catch(()=>network(false))
  function resume(){if(!document.hidden)refresh()}
  document.addEventListener('visibilitychange',resume)
  window.addEventListener('online',resume)
  return ()=>{
    stopped=true
    clearTimeout(timer)
    clearTimeout(refreshTimer)
    document.removeEventListener('visibilitychange',resume)
    window.removeEventListener('online',resume)
    socket.disconnect().catch(()=>{})
  }
}
