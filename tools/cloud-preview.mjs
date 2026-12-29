// Appwrite protocol fixture for local browser tests. No production keys,
// email delivery or real data. Only accept reserved example.com addresses.
import {createServer} from 'node:http'
import {createReadStream,statSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve,extname} from 'node:path'
import {randomUUID} from 'node:crypto'
import {memoryStore} from '../tests/local-db.mjs'
const {WebSocketServer}=createRequire(resolve('.work/appwrite/package.json'))('ws')
const origin='http://127.0.0.1:4188'
const types={'.css':'text/css','.js':'text/javascript','.html':'text/html','.png':'image/png',
  '.svg':'image/svg+xml','.jpg':'image/jpeg','.webp':'image/webp','.json':'application/json','.ttf':'font/ttf'}
const tokens=new Map(),sessions=new Map(),accounts=new Map()
const demoId=()=>randomUUID().replaceAll('-','').slice(0,20)
function who(req){
  const cookie=req.headers.cookie?.match(/(?:^|; )loop_test=([a-f0-9]+)/)?.[1]
  return sessions.get(cookie)
}
function record(table,id,value){
  return {$databaseId:'loop',$tableId:table,$id:id,record:JSON.stringify(value)}
}
const store=memoryStore(({table,id,value,readers,deleted})=>{
  const channel='tablesdb.loop.tables.'+table+'.rows.'+id
  for(const ws of sockets.clients){
    if(!readers.includes(ws.uid)||ws.readyState!==1)continue
    const subscriptions=[...ws.subs].filter(([,list])=>list.includes(channel)).map(([k])=>k)
    if(!subscriptions.length)continue
    const data={channels:[channel],events:[channel+(deleted?'.delete':'.update')],payload:record(table,id,value),timestamp:new Date().toISOString(),subscriptions}
    ws.send(JSON.stringify({type:'event',data}))
  }
})
const server=createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  const reply=(data,code=200)=>{
    res.writeHead(code,{'Content-Type':'application/json'})
    res.end(JSON.stringify(data))
  }
  const reject=(code,type)=>reply({code,type,message:type},code)
  try{
    if(req.headers.host!=='127.0.0.1:4188'||(req.headers.origin&&req.headers.origin!==origin))return reject(403,'origin')
    const path=decodeURIComponent(new URL(req.url,origin).pathname)
    if(!path.startsWith('/v1/')){
      const src=path==='/'?'index.html':path.slice(1)
      if(!/^(?:index\.html|[\w-]+\.(?:js|css)|(?:assets|vendor)\/[\w./-]+)$/.test(src)||src.includes('..')||
         !statSync(src,{throwIfNoEntry:false})?.isFile())return reject(404,'missing')
      res.writeHead(200,{'Content-Type':types[extname(src)]??'application/octet-stream'})
      createReadStream(src).pipe(res)
      return
    }
    if(req.headers['x-appwrite-project']!=='loop-local')return reject(400,'invalid_project')
    let raw=''
    for await(const part of req){raw+=part;if(raw.length>400000)return reject(413,'limit')}
    const data=raw?JSON.parse(raw):{}
    if(path==='/v1/account/tokens/email'&&req.method==='POST'){
      const email=data.email.toLowerCase()
      if(!/^[\w+.-]+@example\.com$/.test(email))return reject(400,'mock_email')
      const id=demoId()
      tokens.set(id,{email,expires:Date.now()+900000})
      return reply({$id:id,phrase:'Taiwan Loop 測試'},201)
    }
    if(path==='/v1/account/sessions/token'&&req.method==='POST'){
      const t=tokens.get(data.tokenId)
      if(!t||t.expires<=Date.now()||data.secret!=='123456')return reject(401,'user_invalid_token')
      tokens.delete(data.tokenId)
      if(!accounts.has(t.email))accounts.set(t.email,{$id:demoId(),email:t.email,emailVerification:true,status:true})
      const id=demoId()
      sessions.set(id,accounts.get(t.email))
      res.setHeader('Set-Cookie','loop_test='+id+'; HttpOnly; SameSite=Strict; Path=/')
      return reply({$id:id},201)
    }
    const user=who(req)
    if(!user)return reject(401,'user_unauthorized')
    if(path==='/v1/account')return reply(user)
    if(path==='/v1/account/sessions/current'&&req.method==='DELETE'){
      res.setHeader('Set-Cookie','loop_test=; Path=/; HttpOnly; Max-Age=0')
      return reply({})
    }
    const found=path.match(/^\/v1\/tablesdb\/loop\/tables\/(recent|trips)\/rows\/([\w-]+)$/)
    if(found&&req.method==='GET'){
      const [,table,id]=found,value=store.read(user.$id,table,id)
      return value?reply(record(table,id,value)):reject(404,'row_not_found')
    }
    if(path==='/v1/functions/trip-sync/executions'&&req.method==='POST'){
      try{
        const result=await store.run(user.$id,JSON.parse(data.body))
        return reply({status:'completed',responseStatusCode:200,responseBody:JSON.stringify(result)},201)
      }catch(e){
        return reply({status:'completed',responseStatusCode:403,responseBody:JSON.stringify({error:e.code||'invalid-input'})},201)
      }
    }
    return reject(404,'unsupported_route')
  }catch{return reject(400,'bad_request')}
})
const sockets=new WebSocketServer({server,path:'/v1/realtime'})
sockets.on('connection',(ws,req)=>{
  const user=who(req)
  if(req.headers.origin!==origin||!user){ws.close();return}
  ws.uid=user.$id
  ws.subs=new Map()
  ws.send(JSON.stringify({type:'connected',data:{user,channels:[]}}))
  ws.on('message',packet=>{
    try{
      const {type,data}=JSON.parse(packet.toString())
      if(type==='subscribe')for(const item of data)ws.subs.set(item.subscriptionId,item.channels)
      if(type==='ping')ws.send(JSON.stringify({type:'pong'}))
    }catch{ws.close()}
  })
})
server.listen(4188,'127.0.0.1',()=>console.log('環島日和 · 本機模擬 '+origin+'/'))
