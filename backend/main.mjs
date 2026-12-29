import {Client,Account,TablesDB,Permission,Role} from 'node-appwrite'
import {change,TripError} from './sync.mjs'

// The SDK uses a per-execution dynamic key. No privileged key is bundled.
const client=()=>new Client()
  .setEndpoint(process.env.APPWRITE_FUNCTION_API_ENDPOINT)
  .setProject(process.env.APPWRITE_FUNCTION_PROJECT_ID)
const ref=(tableId,rowId,transactionId)=>({databaseId:'loop',tableId,rowId,transactionId})
function storage(tables,transactionId){
  function send(method){
    return (table,id,record,readers)=>tables[method]({
      ...ref(table,id,transactionId),data:{record:JSON.stringify(record)},
      ...(readers?{permissions:readers.map(user=>Permission.read(Role.user(user)))}:{})
    })
  }
  return {
    create:send('createRow'),update:send('updateRow'),put:send('upsertRow'),
    // Stage both rows together. The SDK gets a transaction receipt instead of
    // having to parse an empty HTTP 204 response for each individual delete.
    drop:(rowId,tableIds)=>tables.createOperations({
      transactionId,
      operations:tableIds.map(tableId=>({action:'delete',databaseId:'loop',tableId,rowId}))
    }),
    async get(table,id){
      try{
        const row=await tables.getRow(ref(table,id,transactionId))
        return JSON.parse(row.record)
      }catch(e){
        if(e.code===404&&['row_not_found','document_not_found'].includes(e.type))return null
        throw e
      }
    }
  }
}

async function atomic(tables,work){
  const {$id:transactionId}=await tables.createTransaction({ttl:60})
  try{
    const data=await work(storage(tables,transactionId))
    if(data?.stale)await tables.updateTransaction({transactionId,rollback:true})
    else await tables.updateTransaction({transactionId,commit:true})
    return data
  }catch(e){
    await tables.updateTransaction({transactionId,rollback:true}).catch(()=>{})
    throw e
  }
}

export default async function({req,res}){
  const headers={'Cache-Control':'no-store'}
  const reply=(body,code=200)=>res.json(body,code,headers)
  try{
    const jwt=req.headers['x-appwrite-user-jwt']
    const actor=req.headers['x-appwrite-user-id']
    if(!jwt||!actor)return reply({error:'unauthenticated'},401)
    const account=await new Account(client().setJWT(jwt)).get()
    if(actor!==account.$id||!account.status||!account.emailVerification){
      return reply({error:'unauthenticated'},401)
    }
    const tables=new TablesDB(client().setKey(req.headers['x-appwrite-key']))
    let request
    try{request=JSON.parse(req.bodyText)}catch{return reply({error:'invalid-input'},400)}
    if(request?.op==='manage')return reply(await change(storage(tables),actor,request))
    for(let attempt=0;attempt<3;attempt++){
      try{
        return reply(await atomic(tables,store=>change(store,actor,request)))
      }catch(e){
        if(e.code!==409||attempt===2)throw e
      }
    }
  }catch(e){
    if(e instanceof TripError)return reply({error:e.code},e.code==='permission-denied'?403:400)
    // Never log caller headers, itinerary data, names or invitation links.
    if(e.code===409)return reply({error:'retry'},409)
    if(e.code===429)return reply({error:'rate-limit'},429)
    if(e.code===401&&e.type?.startsWith('user_'))return reply({error:'unauthenticated'},401)
    return reply({error:'unavailable'},503)
  }
}
