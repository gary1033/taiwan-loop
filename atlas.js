import {get,colors} from './planner.js'
const ll = id => [get(id).lat,get(id).lon]
const pos = ([x,y])=>[y,x]
const escape = s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const mainland = [[21.88,119.94],[25.32,122.03]]
const bounds = [[21.69954147598265,119.14947509765625],[25.45071496435027,122.2503662109375]]
const cities = [
  ['基隆',25.131,121.745,1],['宜蘭',24.751,121.8,1],['屏東',22.66,120.49,1],
  ['台南',23.0,120.19,-1],['嘉義',23.486,120.45,-1],['彰化',24.06,120.45,-1],
  ['苗栗',24.56,120.72,-1],['新竹',24.84,120.94,-1],['桃園',24.97,121.3,-1],
  ['花蓮',23.978,121.6,1],['台東',22.75,121.146,1],['高雄',22.63,120.3,-1],
  ['台中',24.15,120.67,-1],['台北',25.047,121.52,-1],['恆春',22.0,120.74,-1]
]
const icon = html => L.divIcon({html,className:'atlas-icon',iconSize:[0,0],iconAnchor:[0,0]})
export class Atlas {
  constructor(select,showPoint){
    this.select=select
    this.showPoint=showPoint
    this.map=L.map('map',{zoomControl:false,attributionControl:false,zoomSnap:0,zoomDelta:.55,
      maxZoom:13,minZoom:5.8,zoomAnimation:false,markerZoomAnimation:false,fadeAnimation:false,
      maxBounds:[[19,115],[28,127]],maxBoundsViscosity:.9,preferCanvas:true}).setView([23.6,121],7)
    L.imageOverlay('assets/terrain.webp',bounds,{alt:'台灣地形'}).addTo(this.map)
    this.ink=L.layerGroup().addTo(this.map)
    this.markers=L.layerGroup().addTo(this.map)
    this.background=L.layerGroup().addTo(this.map)
    this.map.on('zoomend',()=>this.labels())
    new ResizeObserver(()=>this.resize()).observe(document.getElementById('map'))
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
    const shown=full?this.days:[this.days[this.selected]]
    const loop=full && this.days[0].from===this.days.at(-1).to
    const extent=L.latLngBounds(loop?mainland:[])
    for(const day of shown)day.legs.forEach(l=>l.line.forEach(c=>extent.extend(pos(c))))
    const pad=loop?(compact?44:70):(compact?62:115)
    const top=loop?(compact?16:27):(compact?47:80)
    const bottom=loop?(compact?58:87):(compact?78:120)
    this.map.fitBounds(extent,{paddingTopLeft:[offset+pad,top],paddingBottomRight:[pad,bottom],maxZoom:loop?9:11.6,animate:false})
    this.labels()
  }
  show(days,selected,refit=true){
    this.days=days
    this.selected=selected
    this.ink.clearLayers()
    const lines=[]
    days.forEach(d=>d.legs.forEach(l=>lines.push({...l,i:d.i})))
    const current=lines.filter(l=>selected===-1||l.i===selected)
    const draw=(l,opts)=>L.polyline(l.line.map(pos),{lineCap:'round',lineJoin:'round',smoothFactor:1.35,...opts}).addTo(this.ink)
    const width = (this.map.getSize().y<550?3.6:5.2)+(selected>=0?1:0)
    if(selected>=0) lines.filter(l=>l.i!==selected).forEach(l=>draw(l,{color:'#4a695f',weight:3,opacity:.28,interactive:false}))
    current.forEach(l=>draw(l,{weight:width+3.3,color:'white',opacity:.94,interactive:false}))
    current.forEach(l=>{
      draw(l,{color:colors[l.i],weight:width,interactive:false,dashArray:l.estimate?'9 6':null})
      draw(l,{color:'transparent',weight:18}).on('click',()=>this.select(l.i))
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
    if(full){
      const start=this.days[0].from
      const overnight=[start,...this.days.map(d=>d.to)]
      const seen=new Set()
      overnight.forEach((id,i)=>{
        if(seen.has(id))return
        seen.add(id)
        const pt=ll(id),p=get(id)
        const x=this.map.latLngToContainerPoint(pt).x, width=this.map.getSize().x
        const right=x<100 || ((p.lon>121.36||p.city==='台東')&&p.city!=='桃園'&&x<width-(min?106:120))
        const name=p.city
        endNames.add(name)
        const flag='<svg viewBox="0 0 24 24"><path d="M5 21V4c6-5 8 4 15 0v11c-6 4-10-5-15 0" fill="none" stroke="white" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/><path d="M5 4c6-5 8 4 15 0v11c-6 4-10-5-15 0" fill="white"/></svg>'
        const shift=(right?1:-1)*(min?28:43)
        const fits=reserve(pt,min?74:106,min?32:43,shift,-12)
        const col=i===0?'#145466':colors[i-1]
        if(!fits&&i!==0){
          press(pt,`<span class="stop-dot" style="--accent:${col}"></span>`,p.name,()=>this.select(i-1),1400+i)
          return
        }
        press(pt,`<span class="pin" style="--accent:${col}"><b>${i===0?flag:i}</b></span>
          <span class="station ${right?'right':'left'}">${escape(name)}</span>`,i?'第 '+i+' 天 抵達'+p.name:'出發地 '+p.name,
          ()=>this.select(i===0?0:i-1),1600)
      })
      for(const d of this.days){
        for(const id of d.stops.slice(1,-1)){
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
      const order=[0,...(d.from===d.to?[]:[ids.length-1]),...ids.slice(1,-1).map((_,j)=>j+1)]
      for(const n of order){
        const id=ids[n],p=get(id),pt=ll(id)
        const name=p.name.length>12?p.name.slice(0,11)+'…':p.name
        const w=name.length*(min?13:15)+17
        const x=this.map.latLngToContainerPoint(pt).x
        const orderOfSides=x>this.map.getSize().x-w-60?[-1,1]:[1,-1]
        const side=orderOfSides.find(s=>reserve(pt,w+4,32,s*(w/2+18),-3))
        const show=side?'<span class="spot-label '+(side===1?'right':'left')+'">'+escape(name)+'</span>':''
        press(pt,`<span class="number-dot" style="--accent:${d.color}">${n+1}</span>${show}`,p.name,()=>this.showPoint(d.i,id),1500+(side?150:0))
      }
    }
    if(full){
      for(const [name,lat,lon,side] of cities){
        const pt=[lat,lon]
        if(endNames.has(name) || (min&&!['宜蘭','台南','新竹','嘉義'].includes(name)))continue
        if(!reserve(pt, min?43:56, min?20:27,side*(min?27:36),0)) continue
        tag(pt,`<span class="city ${side===1?'right':'left'}">${name}</span>`,800)
      }
    }
    if(zoom<9.5 && full){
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
