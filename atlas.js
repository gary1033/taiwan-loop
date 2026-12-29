import {get} from './planner.js'
import {Districts} from './districts.js'
const ll = id => [get(id).lat,get(id).lon]
const pos = ([x,y])=>[y,x]
const escape = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const mainland = [[21.88,119.94],[25.32,122.03]]
export const terrainBounds = [[21.69954147598265,119.14947509765625],[25.45071496435027,122.2503662109375]]
const cities = [
  ['基隆',25.131,121.745,1],['宜蘭',24.751,121.8,1],['屏東',22.66,120.49,1],
  ['台南',23.0,120.19,-1],['嘉義',23.486,120.45,-1],['彰化',24.06,120.45,-1],
  ['苗栗',24.56,120.72,-1],['新竹',24.84,120.94,-1],['桃園',24.97,121.3,-1],
  ['花蓮',23.978,121.6,1],['台東',22.75,121.146,1],['高雄',22.63,120.3,-1],
  ['台中',24.15,120.67,-1],['台北',25.047,121.52,-1],['恆春',22.0,120.74,-1]
]
const icon = html => L.divIcon({html,className:'atlas-icon',iconSize:[0,0],iconAnchor:[0,0]})
export class Atlas {
  constructor(select,showPoint,notify,chooseCity){
    this.select=select
    this.showPoint=showPoint
    this.chooseCity=chooseCity
    this.map=L.map('map',{zoomControl:false,attributionControl:false,zoomSnap:0,zoomDelta:.55,
      maxZoom:14.8,minZoom:5.8,zoomAnimation:false,markerZoomAnimation:false,fadeAnimation:false,
      maxBounds:[[19,115],[28,127]],maxBoundsViscosity:.9,preferCanvas:true}).setView([23.6,121],7)
    this.terrain=L.imageOverlay('assets/terrain.webp',terrainBounds,{alt:'台灣地形',pane:'tilePane'}).addTo(this.map)
    // Optional, interactive use only. Do not preload or cache map tiles in the app.
    this.streets=L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
      maxZoom:18,updateWhenIdle:true,keepBuffer:0
    })
    this.streets.on('tileerror',()=>{
      if(!this.map.hasLayer(this.streets))return
      this.toggleStreets()
      notify('街道圖暫時無法載入，已切回地形圖。')
    })
    this.districts=new Districts(this.map,this.streets)
    this.ink=L.layerGroup().addTo(this.map)
    this.markers=L.layerGroup().addTo(this.map)
    this.background=L.layerGroup().addTo(this.map)
    this.map.on('moveend',()=>this.labels())
    new ResizeObserver(()=>this.resize()).observe(document.getElementById('map'))
  }
  toggleStreets(){
    const on=!this.map.hasLayer(this.streets)
    const button=document.querySelector('[data-action="streets"]')
    button.setAttribute('aria-pressed',on)
    button.title=on?'切回地形圖':'切換至 OpenStreetMap 街道圖'
    button.querySelector('span').textContent=on?'地形圖':'街道圖'
    document.body.classList.toggle('street-mode',on)
    if(on){
      this.map.setMaxZoom(18)
      this.terrain.remove()
      this.streets.addTo(this.map)
    }else{
      this.streets.remove()
      this.map.setMaxZoom(14.8)
      this.terrain.addTo(this.map)
    }
    this.districts.refresh()
    this.labels()
  }
  resize(){
    this.map.invalidateSize({pan:false})
    if(this.days) this.fit()
  }
  fit(){
    const full=this.selected===-1
    const compact = this.map.getSize().y<550
    const panel = document.getElementById('panel')
    const offset = matchMedia('(min-width: 851px)').matches&&!document.body.classList.contains('expanded')?panel.offsetWidth+24:0
    if(this.preview?.ids.length){
      const {ids,anchor}=this.preview
      const extent=L.latLngBounds(ids.map(ll))
      if(anchor)extent.extend(ll(anchor))
      this.map.fitBounds(extent,{paddingTopLeft:[offset+(compact?44:125),compact?40:105],
        paddingBottomRight:[compact?78:157,compact?87:137],maxZoom:this.map.hasLayer(this.streets)?16:14.8,animate:false})
      this.labels()
      return
    }
    const shown=full?this.days:[this.days[this.selected]]
    const loop=shown.every(d=>!d.stops.length)||full&&this.days[0].from&&this.days[0].from===this.days.at(-1).to
    const extent=L.latLngBounds(loop?mainland:[])
    for(const day of shown)for(const id of day.stops)extent.extend(ll(id))
    for(const day of shown)day.legs.forEach(l=>l.line.forEach(c=>extent.extend(pos(c))))
    const pad=loop?(compact?44:70):(compact?62:115)
    const top=loop?(compact?25:32):(compact?47:80)
    const bottom=loop?(compact?58:87):(compact?78:120)
    this.map.fitBounds(extent,{paddingTopLeft:[offset+pad,top],paddingBottomRight:[pad,bottom],maxZoom:loop?9:11.6,animate:false})
    this.labels()
  }
  show(days,selected,refit=true,preview=null){
    this.days=days
    this.selected=selected
    this.preview=preview
    this.ink.clearLayers()
    const lines=[]
    // Only the current day needs focus when comparing candidates.
    days.forEach(d=>d.legs.forEach(l=>{
      if(!l.km)return
      if(l.parts){
        for(const part of l.parts)lines.push({...part,i:d.i})
      }else lines.push({...l,i:d.i})
    }))
    const current=lines.filter(l=>selected===-1||l.i===selected)
    const draw=(l,opts)=>L.polyline(l.line.map(pos),{lineCap:'round',lineJoin:'round',smoothFactor:1.35,...opts}).addTo(this.ink)
    const width = (this.map.getSize().y<550?3.6:5.2)+(selected>=0?1:0)
    if(selected>=0) lines.filter(l=>l.i!==selected).forEach(l=>draw(l,{color:'#4a695f',weight:3,opacity:.28,interactive:false}))
    current.forEach(l=>draw(l,{weight:width+3.3,color:'white',opacity:preview ? .5 : .94,interactive:false}))
    current.forEach(l=>{
      draw(l,{color:days[l.i].color,weight:width,opacity:preview ? .55 : 1,interactive:false,dashArray:l.estimate?'9 6':null})
      if(!preview)draw(l,{color:'transparent',weight:18}).on('click',()=>this.select(l.i))
    })
    if(refit)this.fit()
    else this.labels()
  }
  labels(){
    if(!this.days) return
    this.markers.clearLayers()
    this.background.clearLayers()
    const full=this.selected===-1
    const min = this.map.getSize().y<550
    const zoom=this.map.getZoom()
    const tag=(coord,html,z=0,layer=this.background)=> L.marker(coord,{icon:icon(html),interactive:false,keyboard:false,zIndexOffset:z}).addTo(layer)
    const mapXY=coord=>this.map.latLngToLayerPoint(coord)
    const boxes=[]
    const reserve=(coord,w,h,shiftX=0,shiftY=0,force=false)=>{
      const p=mapXY(coord), x=p.x+shiftX,y=p.y+shiftY
      if(!force && boxes.some(b=>Math.abs(x-b.x)<(b.w+w)/2 && Math.abs(y-b.y)<(b.h+h)/2))return false
      boxes.push({x,y,w,h});return true
    }
    const press=(coord,html,label,handler,z)=>{
      const el=tag(coord,`<button type="button" class="marker" aria-label="${escape(label)}">${html}</button>`,z,this.markers).getElement().firstElementChild
      L.DomEvent.disableClickPropagation(el)
      el.addEventListener('click',handler)
    }
    const endNames=new Set()
    {
      const {x:w,y:h}=this.map.getSize()
      const container=this.map.getContainer().getBoundingClientRect()
      const obstacles=['.map-controls','.day-switch','.street-toggle','.compass','#panel']
      const occupy=(left,top,width,height)=>{
        const center=this.map.containerPointToLayerPoint([left+width/2,top+height/2])
        boxes.push({x:center.x,y:center.y,w:width+6,h:height+6})
      }
      for(const selector of obstacles){
        const r=document.querySelector(selector).getBoundingClientRect()
        if(r.width&&r.height&&r.top<container.bottom)occupy(r.x-container.x,r.y-container.y,r.width,r.height)
      }
      occupy(-100,-100,100,h+200)
      occupy(w,-100,100,h+200)
      occupy(0,-100,w,100)
      occupy(0,h-10,w,110)
    }
    // Resolve dense clusters before placing captions. A displaced pin always
    // has a leader to the real position, and panning never pins data to a border.
    const place=(id,n,offset=0,limit=5)=>{
      const real=ll(id),origin=mapXY(real)
      const screen=this.map.latLngToContainerPoint(real)
      if(screen.x<0||screen.y<0||!this.map.getSize().contains(screen))return {id,n,coord:real}
      const step=min?29:38
      if(reserve(real,step,step,0,offset))return {id,n,coord:real}
      for(let r=1;r<=limit;r++){
        for(let j=0;j<8*r;j++){
          const angle=2*Math.PI*((j+n+8*r)%(8*r))/(8*r)
          const radius=r*step/Math.max(Math.abs(Math.sin(angle)),Math.abs(Math.cos(angle)))
          const shift=L.point(Math.cos(angle)*radius,Math.sin(angle)*radius).round()
          const coord=this.map.layerPointToLatLng(origin.add(shift))
          if(!reserve(coord,step,step,0,offset))continue
          L.polyline([real,coord],{weight:1.5,opacity:.8,color:'#254f5c',interactive:false}).addTo(this.background)
          tag(real,'<span class="source-dot"></span>',850)
          return {id,n,coord}
        }
      }
      reserve(real,step,step,0,offset,true)
      return {id,n,coord:real,crowded:true}
    }
    if(this.preview){
      const {ids,anchor}=this.preview
      const placed=[]
      if(anchor&&!ids.includes(anchor))placed.push(place(anchor,-1))
      ids.forEach((id,n)=>placed.push(place(id,n)))
      for(const {id,n,coord} of placed){
        const p=get(id), isBase=n<0
        const key=isBase?'★':String.fromCharCode(65+n)
        const name=p.name.length>10?p.name.slice(0,9)+'…':p.name
        const w=name.length*(min?12:15)+20
        const x=this.map.latLngToContainerPoint(coord).x
        const side=(x>this.map.getSize().x-w-62?[-1,1]:[1,-1]).find(s=>reserve(coord,w+6,32,s*(w/2+23),0))
        const caption=side?`<span class="spot-label ${side===1?'right':'left'}">${escape(name)}</span>`:''
        const symbol=`<span data-pin="${escape(id)}" class="index-pin ${isBase?'anchor-pin':''}">${key}</span>`
        if(isBase)tag(coord,symbol+caption,1900)
        else press(coord,symbol+caption,key+' '+p.name,()=>this.showPoint(this.selected,id),1800-n)
      }
      if(!this.map.hasLayer(this.streets)&&zoom<11){
        for(const [name,lat,lon,side] of cities){
          const pt=[lat,lon]
          if(reserve(pt,60,25,side*32,0))tag(pt,`<span class="city ${side===1?'right':'left'}">${name}</span>`,800)
        }
      }
      return
    }else if(full){
      const start=this.days.find(d=>d.from)?.from
      const overnight=[start,...this.days.map(d=>d.to)]
      // Keep captions from covering another day's destination on small screens.
      const offset=min?-16:-22
      const arrivals=overnight.flatMap((id,i)=>id&&overnight.indexOf(id)===i?[place(id,i,offset,overnight.length<=16?2:0)]:[])
      arrivals.forEach(({id,n:i,coord:pt,crowded})=>{
        const p=get(id)
        const x=this.map.latLngToContainerPoint(pt).x, width=this.map.getSize().x
        const right=x<100 || ((p.lon>121.36||p.area?.startsWith('台東'))&&p.city!=='桃園'&&x<width-(min?88:114))
        const name=p.city
        endNames.add(name)
        const flag='<svg viewBox="0 0 24 24"><path d="M5 21V4c6-5 8 4 15 0v11c-6 4-10-5-15 0" fill="none" stroke="white" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M5 4c6-5 8 4 15 0v11c-6 4-10-5-15 0" fill="white"/></svg>'
        const labelWidth=name.length*(min?17:22)+5
        const col=i===0?'#145466':this.days[i-1].color
        if(crowded&&i!==0){
          press(pt,`<span class="stop-dot" style="--accent:${col}"></span>`,'第 '+i+' 天 抵達'+p.name,()=>this.select(i-1),1400)
          return
        }
        const labelRight=[right,!right].find(side=>reserve(pt,labelWidth,min?26:34,
          (side?1:-1)*(labelWidth/2+(min?17:23)),offset))
        const caption=labelRight===undefined?'':`<span class="station ${labelRight?'right':'left'}">${escape(name)}</span>`
        press(pt,`<span class="pin${i>=100?' three-digits':''}" style="--accent:${col}"><b>${i===0?flag:i}</b></span>${caption}`,i?'第 '+i+' 天 抵達'+p.name:'出發地 '+p.name,
          ()=>this.select(i===0?this.days.find(d=>d.from)?.i??0:i-1),1600)
      })
      for(const d of this.days){
        for(const id of d.stops.slice(d.manual&&d.from!==start?0:1,-1)){
          const p=get(id),pt=ll(id)
          if(!reserve(pt,12,12)) continue
          const show=zoom>9&&reserve(pt,100,22,70,0)
          press(pt,`<span class="stop-dot" style="--accent:${d.color}"></span>${show?'<span class="spot-label right">'+escape(p.name)+'</span>':''}`,p.name,()=>this.showPoint(d.i,id),1100)
        }
        const pts=d.legs.flatMap(l=>l.line.map(c=>mapXY(pos(c))))
        const dist=pts.slice(1).map((p,i)=>p.distanceTo(pts[i]))
        const total=dist.reduce((s,v)=>s+v,0)
        if(total>80){
          for(const fraction of [.46,.65,.29,.82,.18]){
            let remain=total*fraction
            const index=dist.findIndex(d=>(remain-=d)<=0)
            if(index<0||!dist[index]) continue
            const p=pts[index], q=pts[index+1]
            const angle=Math.atan2(q.y-p.y,q.x-p.x)
            const at=this.map.layerPointToLatLng(q.add(q.subtract(p).multiplyBy(remain/dist[index])))
            if(!reserve(at,14,14))continue
            tag(at,`<span class="direction" style="--accent:${d.color};transform: translate(-50%,-50%) rotate(${angle}rad)"></span>`,1050)
            break
          }
        }
      }
    } else {
      const d=this.days[this.selected]
      const ids=d.stops
      const order=ids.length?[0,...(d.from===d.to?[]:[ids.length-1]),...ids.slice(1,-1).map((_,j)=>j+1)]:[]
      for(const {id,n,coord:pt} of order.map(n=>place(ids[n],n))){
        const p=get(id)
        const name=p.name.length>12?p.name.slice(0,11)+'…':p.name
        const w=name.length*(min?13:15)+17
        const x=this.map.latLngToContainerPoint(pt).x
        const orderOfSides=x>this.map.getSize().x-w-60?[-1,1]:[1,-1]
        const side=orderOfSides.find(s=>reserve(pt,w+4,32,s*(w/2+21),0))
        const show=side?'<span class="spot-label '+(side===1?'right':'left')+'">'+escape(name)+'</span>':''
        press(pt,`<span class="number-dot" style="--accent:${d.color}">${n+1}</span>${show}`,p.name,()=>this.showPoint(d.i,id),1500+(side?150:0))
      }
    }
    if(full&&!this.map.hasLayer(this.streets)){
      // Leave a tap target around place names, including those next to a stop.
      // The second offset lets us clear a nearby route dot on compact screens.
      if(zoom<9.5){
        reserve([24.25,119.53],min?67:113,min?24:41,0,0,true)
        reserve([24.62,119.57],min?42:70,min?32:57,0,0,true)
        reserve([23.3,122.28],min?60:94,min?24:41,0,0,true)
      }
      for(const [name,lat,lon,side] of cities){
        const pt=[lat,lon]
        if(endNames.has(name) || (min&&!['宜蘭','台南','新竹','嘉義'].includes(name)))continue
        const screen=this.map.latLngToContainerPoint(pt),size=this.map.getSize()
        if(screen.y<15||screen.y>size.y-15)continue
        const pad=(min?[14,21]:[18,25]).find(gap=>{
          const shift=side*(gap+(min?13:16))
          const x=screen.x+shift
          return x>=22&&x<=size.x-22&&reserve(pt,min?38:46,min?26:31,shift,0)
        })
        if(!pad)continue
        const edge=side===1?'left':'right'
        press(pt,`<span class="city ${side===1?'right':'left'}" style="${edge}:${pad}px">${name}</span>`,'挑選'+name+'景點',()=>this.chooseCity(name,lat,lon),800)
      }
    }
    if(zoom<9.5 && full&&!this.map.hasLayer(this.streets)){
      const sea=(pt,cn,en)=>tag(pt,`<span class="ocean">${cn}<small>${en}</small></span>`,-500)
      sea([24.25,119.53],'台灣海峽','TAIWAN STRAIT')
      sea([23.3,122.28],'太平洋','PACIFIC OCEAN')
      tag([24.62,119.57],'<img class="boat" alt="" src="assets/sailboat.svg">',-500)
      tag([22.97,122.3],'<img class="whale" alt="" src="assets/whale.svg">',-500)
      if(!min){
        tag([23.47,120.96],'<span class="mountain">▲ 玉山<small>3,952 m</small></span>',-300)
        tag([23.32,119.51],'<span class="isle">澎湖群島</span>',-300)
        tag([22.66,121.49],'<span class="isle right">綠島</span>',-300)
        tag([22.04,121.55],'<span class="isle right">蘭嶼</span>',-300)
      }
    }
  }
  zoom(direction){ this.map.setZoom(this.map.getZoom()+direction*.6) }
}
