import {buildBook} from './pdf-layout.js'

self.onmessage=async({data:{data,artwork}})=>{
  try{
    const bytes=await buildBook(data,artwork,message=>self.postMessage({message}))
    self.postMessage({bytes},[bytes.buffer])
  }catch(e){
    self.postMessage({error:e.message||'PDF 產生失敗'})
  }
}
