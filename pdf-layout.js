import {PDFDocument,PDFName,PDFString,PDFHexString,StandardFonts,rgb} from './vendor/pdf/pdf-lib.js'
import './vendor/pdf/fontkit.js'

// Coordinates in this module are points from the upper-left corner of A4.
const W=595.28,H=841.89,L=32,R=W-L,C=R-L
const ink='#153448',muted='#465f70',pale='#e0e9eb',green='#08766c',paper='#ffffff'
const palette={ok:['#096451','#e3f5ed'],tight:['#8b480a','#fff0d7'],over:['#a73928','#ffebe6']}
const tagColors={place:['#205884','#e8f1f8'],food:['#994207','#fef0df'],bed:['#644492','#f1edf9'],start:palette.ok}
const color=hex=>rgb(...hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255))
const number=n=>String(n).padStart(2,'0')
const clean=value=>String(value).replace(/[\u0000-\u001f\u007f]/g,' ').replaceAll('ˍ','_').replaceAll('≒','約').replaceAll('✨','★').replaceAll('金','金').replaceAll('\u3000',' ')
const route=d=>!d.from?'尚未安排':d.from===d.to?d.from:d.from+' → '+d.to

// Register a normal file attachment. Keep its payload uncompressed so the
// site can restore its own files without parsing arbitrary PDF instructions.
function attachPlan(doc,payload){
  const ctx=doc.context,name='taiwan-loop.json'
  const bytes=new TextEncoder().encode(payload)
  const file=ctx.register(ctx.stream(bytes,{Type:'EmbeddedFile',Subtype:'application/json',Params:{Size:bytes.length}}))
  const spec=ctx.register(ctx.obj({Type:'Filespec',F:PDFString.of(name),UF:PDFHexString.fromText(name),
    EF:{F:file,UF:file},AFRelationship:'Data',Desc:PDFHexString.fromText('環島日和可編輯行程')}))
  doc.catalog.set(PDFName.of('Names'),ctx.obj({EmbeddedFiles:{Names:[PDFString.of(name),spec]}}))
  doc.catalog.set(PDFName.of('AF'),ctx.obj([spec]))
}

function tools(doc,tc,bold){
  const widths=new Map()
  function width(value,size,font=tc){
    const s=clean(value)
    if(font===bold)return font.widthOfTextAtSize(s,size)
    let units=0
    for(const c of s){
      if(!widths.has(c))widths.set(c,tc.widthOfTextAtSize(c,1))
      units+=widths.get(c)
    }
    return units*size
  }
  function wrap(s,max,size){
    const lines=[]
    let line=''
    // Keep words, times and closing punctuation together where possible.
    const tokens=clean(s).match(/[（「『(]?(?:[a-z0-9]+(?:[.:/-][a-z0-9]+)*|.)[，。！？、：；）」』)]*/giu)||[]
    for(const token of tokens){
      if(line&&width(line+token,size)>max){
        lines.push(line.trimEnd())
        line=''
      }
      if(token===' '&&!line)continue
      if(width(token,size)<=max)line+=token
      else for(const c of token){
        if(line&&width(line+c,size)>max){lines.push(line);line=''}
        line+=c
      }
    }
    if(line)lines.push(line.trimEnd())
    return lines
  }
  function pageTools(page){
    const text=(s,x,top,size,fill=ink,font=tc)=>page.drawText(clean(s),{x,y:H-top-size*.89,size,font,color:color(fill)})
    const right=(s,x,y,size,fill=ink,font=tc)=>text(s,x-width(s,size,font),y,size,fill,font)
    const center=(s,x,y,size,fill=ink,font=tc)=>text(s,x-width(s,size,font)/2,y,size,fill,font)
    const box=(x,top,w,h,fill)=>page.drawRectangle({x,y:H-top-h,width:w,height:h,color:color(fill)})
    const line=(x,top,x2,y2,fill=pale,thickness=.7)=>page.drawLine({start:{x,y:H-top},end:{x:x2,y:H-y2},thickness,color:color(fill)})
    const circle=(x,y,size,fill)=>page.drawCircle({x,y:H-y,size,color:color(fill)})
    function pill(x,top,w,h,fill){
      const r=h/2
      box(x+r,top,w-h,h,fill)
      circle(x+r,top+r,r,fill)
      circle(x+w-r,top+r,r,fill)
    }
    function link(x,top,w,h,urlOrPage){
      const target=typeof urlOrPage==='string'?{A:{Type:'Action',S:'URI',URI:PDFString.of(urlOrPage)}}:{Dest:[urlOrPage.ref,'Fit']}
      const annot=doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,H-top-h,x+w,H-top],Border:[0,0,0],...target})
      page.node.addAnnot(doc.context.register(annot))
    }
    function header(label){
      circle(43,36,11,green)
      circle(46.5,31.5,2.3,'#ffd27a')
      page.drawSvgPath('M0 10 L6 2 L10 7 L12 5 L18 10 L12 8 L10 10 L6 6 Z M1 12 Q5 10 9 12 T17 12 Q14 16 9 14 T1 14 Z',
        {x:34,y:H-27,color:color(paper)})
      text('環島日和',62,27.5,15,ink)
      text('TAIWAN LOOP',133,32,9.2,green,bold)
      right(label,R,30,11,muted)
      line(L,56,R,56)
    }
    return {text,right,center,box,line,circle,pill,link,header}
  }
  return {pageTools,wrap,width}
}

function drawCover(page,model,map,t,bold){
  const {text,box,right,center,link,header,line}=t.pageTools(page)
  header('旅行手冊   /   全程總覽')
  page.drawImage(map,{x:L,y:H-68-284,width:C,height:284})
  text('TAIWAN  /  TRIP PLAN',53,90,10,green,bold)
  text(model.title,51,109,29)
  text(model.date,53,153,14,muted)
  text(model.duration,53,184,Math.min(19,110/t.width(model.duration,1)),green)
  text('約 '+model.distance+' km',174,188,14,ink)
  line(53,218,273,218,'#bdd9d5',.9)
  const origin=model.from&&model.from===model.to?model.from+'出發':route(model)
  const path=origin+'   /   '+model.direction+'   /   '+model.mode+'   /   '+model.people+' 人'
  text(path,53,231,Math.min(13,252/t.width(path,1)))
  text(model.stops+' 個地點   ·   美食 '+model.foods+' 處   ·   住宿 '+model.stays+' 晚',53,256,12,muted)
  const action=model.direct?'線上開啟這份行程  ↗':'開啟網站匯入檔案  ↗'
  box(53,295,151,33,green)
  center(action,128.5,304,12.6,paper)
  link(53,295,151,33,model.url)
  text('N',R-26,87,9,'#315c6b',bold)
  page.drawSvgPath('M0 14 L4 0 L8 14 L4 11 Z',{x:R-27,y:H-100,color:color('#315c6b')})
  right('路線示意',R-12,329,9.5,'#436777')
}

function drawIndex(page,part,first,links,model,t,bold){
  const {text,right,center,pill,box,line,circle,link,header}=t.pageTools(page)
  if(!first)header('旅行手冊   /   每日路線')
  const top=first?372:79
  text(first?'每日路線':'每日路線  /  續',L,top,18)
  const message=first?(model.issues?model.issues+' 天需留意時間':'每天都在目標內'):'第 '+part[0].number+' 至 '+part.at(-1).number+' 天'
  right(message,R,top+4,11,model.issues&&first?'#9b5117':green)
  const table=top+32
  box(L,table,C,25,'#f0f5f6')
  const cols=[44,103,167,296,416,488]
  for(const [i,label] of ['天數','日期','出發地與抵達地','出發至結束','交通','鬆緊'].entries()){
    text(label,cols[i],table+6,10.4,muted)
  }
  let y=table+25
  const height=first?(part.length<=4?43:Math.min(56,306/part.length)):Math.min(43,599/part.length)
  for(const d of part){
    const mid=y+height/2
    circle(47,mid,4.1,d.color)
    text(number(d.number),57,mid-6,11.5,ink,bold)
    text(d.date||'—',cols[1],mid-6,10.4,muted)
    const title=route(d)
    text(title,cols[2],mid-6.5,Math.min(12,120/t.width(title,1)))
    const span=d.start+' - '+d.finish
    text(span,cols[3],mid-6,Math.min(11.4,113/t.width(span,1)),ink)
    text(d.mode,cols[4],mid-11.5,10.5,ink)
    text(d.km+' km',cols[4],mid+1,9.7,muted)
    const [fg,bg]=palette[d.level]
    pill(480,mid-10,61,20,bg)
    center(d.pace,510.5,mid-5.4,10.5,fg)
    text('›',549,mid-8,14,green)
    line(L,y+height,R,y+height)
    link(L,y,C,height,links[d.number-1])
    y+=height
  }
  if(first){
    if(part.length<=4)drawShortSummary(page,part,y+19,t)
    text('點選日期列可跳至當天。回到網站的「儲存 / PDF」匯入此檔，即可繼續編輯。',L,748,10.5,green)
    text('圖資  © OpenStreetMap contributors · OSRM · Mapzen / USGS / NOAA   |   地點  交通部觀光署、臺鐵',L,769,9,muted)
    link(L,767,C,16,'https://github.com/gary1033/taiwan-loop#readme')
  }
}

function drawShortSummary(page,days,top,t){
  const {text,right,line,link,box}=t.pageTools(page)
  if(days.length===1){
    const d=days[0],n=d.stops.length
    text('沿途站點',L,top,16)
    right(n>6?'前 6 站   /   全部 '+n+' 站詳見次頁':'全程 '+d.total,R,top+3,11,muted)
    if(!n){text('尚未安排',L,top+34,12,muted);return}
    const height=Math.min(52,(728-top-28)/Math.min(n,6))
    for(const [i,r] of d.stops.slice(0,6).entries()){
      const y=top+28+i*height,mid=y+height/2
      const name=t.wrap(r.name,296,11.5)
      text(r.arrival,L+7,mid-6,11,ink)
      text(r.tag,132,mid-6,10.7,tagColors[r.kind][0])
      text(name.length>1?name[0]+'…':name[0],181,mid-6,11.5)
      right('地圖 ↗',R-8,mid-6,11,green)
      line(L,y+height,R,y+height)
      link(L,y,C,height,r.url)
    }
    return
  }
  text('時間分配',L,top,16)
  const height=Math.min(70,(728-top-27)/days.length)
  for(const [i,d] of days.entries()){
    const y=top+27+i*height,mid=y+height/2
    box(L,y+5,3,height-10,d.color)
    text('第 '+d.number+' 天',L+12,mid-6,11)
    const parts=d.parts.join('  /  ')||'在地停留'
    text(parts,98,mid-6,Math.min(11,361/t.width(parts,1)),muted)
    right(d.total,R-5,mid-6,11,green)
    line(L,y+height,R,y+height)
  }
}

function partition(days,t){
  const sections=[]
  for(const d of days){
    const note=d.note?t.wrap(d.note,508,10.6):[]
    const firstY=206+(note.length?12+note.length*15:0)
    const allowed=754-firstY
    const rows=d.stops.map((r,i)=>{
      const title=t.wrap(r.name,274,13.5)
      const detail=[r.area,r.leg?'移動 '+r.leg:'',r.stay].filter(Boolean).join('  /  ')
      const attrs=t.wrap(detail,331,10.7)
      const info=t.wrap(r.info,331,10.5)
      const height=Math.max(47,14+18*title.length+15*(attrs.length+info.length))
      return {i,r,title,attrs,info,height}
    })
    // Balance continuation pages rather than leaving a single isolated stop.
    let count=1,total=0
    for(const r of rows){
      if(total+r.height>allowed){count++;total=0}
      total+=r.height
    }
    const parts=[]
    if(!rows.length)parts.push({rows:[],firstY,note,extra:0})
    while(rows.length){
      const batch=[],mean=rows.reduce((n,r)=>n+r.height,0)/count
      let used=0
      while(rows.length){
        const h=rows[0].height
        if(batch.length&&(used+h>allowed||count>1&&used>=mean-h*.5))break
        batch.push(rows.shift())
        used+=h
      }
      parts.push({rows:batch,firstY,note,extra:Math.max(0,Math.min(34,(allowed-used)/batch.length))})
      count=Math.max(1,count-1)
    }
    parts.forEach((part,j)=>sections.push({...part,d,j,n:parts.length}))
  }
  return sections
}

function drawDay(page,part,t,bold){
  const {d,j,n,rows,note,firstY,extra}=part
  const {header,box,text,right,line,center,circle,pill,link}=t.pageTools(page)
  const heading=[d.date,d.mode,'約 '+d.km+' km',d.need?'需 '+d.need:'',n>1?'第 '+(j+1)+' / '+n+' 頁':''].filter(Boolean).join('  /  ')
  header(heading)
  box(L,74,5,32,d.color)
  text('DAY '+number(d.number),L+14,78,20,green,bold)
  text(route(d),151,75,23)
  const [fg,bg]=palette[d.level]
  pill(R-78,77,78,26,bg)
  center(d.pace,R-39,82.5,13,fg)
  const range=d.start+' - '+d.finish
  text(range,L,120,18,ink)
  right('當日 '+d.total+'   /   目標 '+d.end+' 前結束',R,124,11.8,muted)
  text(d.parts.join('    /    ')||'今天安排在地停留',L,150,11.5,muted)
  if(note.length){
    const warning=d.level==='over'
    box(L,173,C,12+note.length*15,warning?'#fff0ed':'#fff7e8')
    note.forEach((s,i)=>text(s,L+10,179+i*15,10.6,warning?'#972e23':'#884808'))
  }
  text('時間',65,firstY-20,10.2,muted)
  text('沿途站點',151,firstY-20,10.2,muted)
  right('地點連結',R-8,firstY-20,10.2,muted)
  line(L,firstY-1,R,firstY-1)
  let y=firstY,previous=null
  for(const {i,r,title,attrs,info,height} of rows){
    const h=height+extra
    const contentY=y+8+extra*.42
    const mid=contentY+7
    const [tag,tagFill]=tagColors[r.kind]
    if(previous!==null)line(43,previous+10,43,mid-10,'#c5dbdd',1.5)
    circle(43,mid,9.8,d.color)
    center(String(i+1),43,mid-5,10,paper,bold)
    // Preserve the day offset for late arrivals and departures.
    const when=r.arrival.split(' ')
    const hour=when.pop()
    text(hour,65,contentY-1,15,ink,bold)
    if(when.length)text(when.join(' '),112,contentY+1,9.6,muted)
    if(r.leave){
      const leave=r.leave+(i===d.stops.length-1?' 結束':' 離開')
      text(leave,65,contentY+21,Math.min(10.4,81/t.width(leave,1)),muted)
    }else text(i?'抵達':'出發',65,contentY+21,10.5,muted)
    pill(151,contentY-2,44,19,tagFill)
    center(r.tag,173,contentY+2,10.2,tag)
    title.forEach((s,k)=>text(s,203,contentY-1+k*18,13.5))
    const y2=contentY+title.length*18+3
    attrs.forEach((s,k)=>text(s,151,y2+k*15,10.7,muted))
    info.forEach((s,k)=>text(s,151,y2+(attrs.length+k)*15,10.5,r.warn?'#a23526':r.kind==='food'?tag:muted))
    right('地圖 ↗',R-8,contentY+1,11,green)
    link(131,y,R-131,h,r.url)
    line(64,y+h-1,R,y+h-1)
    previous=mid
    y+=h
  }
  text('時間為估算，請預留塞車、停車、候車與排隊時間，並向店家或旅宿確認營業和入住時間。',L,770,10.2,muted)
}

export async function buildBook(model,artwork,report=()=>{}){
  const res=await fetch(new URL('./vendor/pdf/LoopTC.ttf',import.meta.url))
  if(!res.ok)throw Error('字型無法載入')
  const doc=await PDFDocument.create()
  doc.setTitle('環島日和 | '+model.title+' · '+model.duration)
  doc.setAuthor('環島日和')
  doc.setSubject('台灣旅行路線、每日時間與站點')
  doc.setLanguage('zh-TW')
  doc.registerFontkit(globalThis.fontkit)
  attachPlan(doc,model.backup)
  // Loop TC was subset at build time. A second subset can corrupt short
  // TrueType outlines on small itineraries. Keep its original glyph IDs.
  const tc=await doc.embedFont(await res.arrayBuffer())
  const bold=await doc.embedFont(StandardFonts.HelveticaBold)
  const map=await doc.embedJpg(artwork)
  const t=tools(doc,tc,bold)
  const newPage=()=>doc.addPage([W,H])
  const first=newPage(),indexes=[{page:first,part:model.days.slice(0,8)}]
  for(let i=8;i<model.days.length;i+=16)indexes.push({page:newPage(),part:model.days.slice(i,i+16)})
  const sections=partition(model.days,t),links=[]
  for(const section of sections){
    section.page=newPage()
    if(!section.j)links.push(section.page)
  }
  drawCover(first,model,map,t,bold)
  for(const {page,part} of indexes)drawIndex(page,part,page===first,links,model,t,bold)
  for(const section of sections){
    const {d,page}=section
    if(d.number===1||d.number%10===0)report('正在排版第 '+d.number+' / '+model.days.length+' 天…')
    drawDay(page,section,t,bold)
  }
  const pages=doc.getPages()
  for(const [i,page] of pages.entries()){
    const {text,right,line,link}=t.pageTools(page)
    line(L,792,R,792)
    text('環島日和   /   '+(i?'回全程總覽 ↑':'旅行手冊'),L,802,10,green)
    if(i)link(L,794,128,24,first)
    right((i+1)+'   /   '+pages.length,R,802,10,muted,bold)
  }
  report('正在整理 '+pages.length+' 頁 PDF…')
  return doc.save({objectsPerTick:100})
}
