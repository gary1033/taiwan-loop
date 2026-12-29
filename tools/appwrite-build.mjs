// Build only the public SDK modules and the server's route validation data.
// All CLI state and the isolated upload directory stay out of the website.
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {copyFileSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {points,setup} from '../planner.js'
const base=resolve('.work/appwrite')
const require=createRequire(resolve(base,'package.json'))
const {build}=require('esbuild')
const version=require('appwrite/package.json').version
const dir=resolve(base,'deploy')
mkdirSync(dir,{recursive:true})
mkdirSync('vendor/appwrite',{recursive:true})
const sdk="export {Client,Account,ID,Functions,TablesDB,Realtime,Channel,ExecutionMethod} from 'appwrite'"
const client=await build({
  metafile:true,stdin:{contents:sdk,resolveDir:base},bundle:true,format:'esm',charset:'utf8',
  minify:true,target:'es2022',legalComments:'linked',outfile:'vendor/appwrite/sdk.js',
  banner:{js:`/*! Appwrite Web SDK ${version} | BSD-3-Clause | see LICENSE */`}
})
copyFileSync(resolve(base,'node_modules/appwrite/LICENSE'),'vendor/appwrite/LICENSE')

const bundled=Object.values(client.metafile.outputs).flatMap(file=>Object.keys(file.inputs))
const libs=new Set(bundled.filter(file=>file.includes('node_modules/')).map(file=>file.split('node_modules/').at(-1).split('/')[0]))
const notices=[]
for(const name of [...libs].sort()){
  if(name==='appwrite')continue
  const path=resolve(base,'node_modules',name)
  const license=readdirSync(path).find(file=>/^licen[cs]e(\.\w+)?$/i.test(file))
  if(!license)throw Error('License not found: '+name)
  notices.push(name+'\n\n'+readFileSync(resolve(path,license),'utf8').replaceAll('\r\n','\n').trim())
}
if(notices.length)writeFileSync('vendor/appwrite/NOTICE.txt',notices.join('\n\n')+'\n')
console.log('Web SDK includes: '+[...libs].sort().join(', '))
const data=name=>JSON.parse(readFileSync('assets/'+name+'.json','utf8'))
const spots=data('spots'),rail=data('stations')
setup(spots,{},rail,data('catalog'),data('hostels'),data('extra'),[...data('food'),...data('food-osm')],data('places-osm'))
const ids=[...points.values()].map(p=>[p.id,p.food?1:p.hostel?2:0])
const stub=`import {setup,points} from './planner.js'
import handler from './backend/main.mjs'
setup(${JSON.stringify(spots.map(()=>({source:''})))},{},[],[])
for(const [id,kind] of ${JSON.stringify(ids)})points.set(id,{id,food:kind===1,hostel:kind===2})
export default handler`
await build({
  stdin:{contents:stub,resolveDir:resolve('.')},platform:'node',target:'node24',
  bundle:true,format:'esm',charset:'utf8',external:['node-appwrite'],outfile:resolve(dir,'main.mjs')
})
for(const name of ['package.json','package-lock.json'])copyFileSync('backend/'+name,resolve(dir,name))
console.log(`Appwrite ${version}，後端驗證 ${ids.length} 個可識別的站點、餐飲及旅宿 ID。`)
