// Local test fixture only. It never connects to Appwrite Cloud.
import {change} from '../backend/sync.mjs'
import {setup} from '../planner.js'
import {readFileSync} from 'node:fs'
const file=name=>JSON.parse(readFileSync(new URL('../assets/'+name+'.json',import.meta.url),'utf8'))
setup(...['spots','roads','stations','catalog','hostels','extra'].map(file),[...file('food'),...file('food-osm')],file('places-osm'))

export function memoryStore(onChange=()=>{}){
  const rows=new Map()
  let tail=Promise.resolve()
  function read(uid,table,id){
    const row=rows.get(table+'/'+id)
    if(!row?.readers.includes(uid))return null
    return structuredClone(row.value)
  }
  // Serialize transactions; only commit writes after successful validation.
  function run(uid,body,now){
    const tx=async()=>{
      const staged=new Map()
      function save(method){
        return async(table,id,value,readers)=>{
          const k=table+'/'+id
          const old=staged.get(k)??rows.get(k)
          if(method==='create'&&old)throw new Error('Duplicate ID')
          if(method==='update'&&!old)throw new Error('Missing ID')
          staged.set(k,{table,id,value:structuredClone(value),readers:readers??old.readers})
        }
      }
      const model={
        create:save('create'),put:save('put'),update:save('update'),
        drop:async(id,tables)=>{
          for(const table of tables){
            const key=table+'/'+id
            const old=staged.get(key)??rows.get(key)
            if(!old||old.deleted)throw new Error('Missing ID')
            staged.set(key,{table,id,deleted:true,readers:old.readers})
          }
        },
        get:async(table,id)=>structuredClone((staged.get(table+'/'+id)??rows.get(table+'/'+id))?.value??null)
      }
      const result=await change(model,uid,body,now)
      for(const [k,row] of staged){
        if(row.deleted)rows.delete(k)
        else rows.set(k,row)
      }
      for(const row of staged.values())onChange(row)
      return result
    }
    const result=tail.then(tx)
    tail=result.catch(()=>{})
    return result
  }
  return {read,run}
}
