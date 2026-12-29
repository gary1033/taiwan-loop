// Local street overview. Coordinates are generalized for trip planning.
// Source and ODbL attribution in README. See tools/districts.py for encoding.
const grid=4, scale=20000
const base='assets/districts/'
const palette={
  land:'#f5f2e7', urban:'#efebe1', wood:'#cbe3cd',green:'#bcdcc3',water:'#b4dce7'
}
async function load(name){
  const r=await fetch(base+name+'.json')
  if(!r.ok)throw Error(name)
  return r.json()
}
function trace(path,line,originX,originY,x,y){
  let pos=0,a=originX,b=originY
  const delta=()=>{
    let code,bits=0,d=0
    do{
      code=line.charCodeAt(pos++)-63
      d|=(code&31)<<bits
      bits+=5
    }while(code>=32&&pos<line.length)
    return d>>>1 ^ -(d&1)
  }
  a+=delta();b+=delta()
  path.moveTo(x(a),y(b))
  while(pos<line.length){
    a+=delta();b+=delta()
    path.lineTo(x(a),y(b))
  }
}
function draw(canvas,map,tiles){
  const size=map.getSize()
  const zoom=map.getZoom()
  const ratio=Math.min(2,devicePixelRatio||1)
  const margin=70
  const width=size.x+margin*2,height=size.y+margin*2
  canvas.style.width=width+'px'
  canvas.style.height=height+'px'
  canvas.width=width*ratio
  canvas.height=height*ratio
  const ctx=canvas.getContext('2d')
  ctx.scale(ratio,ratio)
  ctx.lineJoin='round'
  ctx.lineCap='round'
  ctx.fillStyle='#c2e4ee'
  ctx.fillRect(0,0,width,height)
  const offset=map.containerPointToLayerPoint([-margin,-margin])
  L.DomUtil.setPosition(canvas,offset)
  const origin=map.getPixelOrigin().add(offset)
  const pixels=map.options.crs.scale(zoom)
  const x=lon=>(lon/scale/360+.5)*pixels-origin.x
  const latitudes=new Map()
  const y=lat=>{
    if(!latitudes.has(lat)){
      const mercator=Math.asinh(Math.tan(lat/scale*Math.PI/180))
      latitudes.set(lat,(.5-mercator/(2*Math.PI))*pixels-origin.y)
    }
    return latitudes.get(lat)
  }
  const geometry=key=>{
    const path=new Path2D()
    for(const {i,j,data} of tiles){
      if(!data[key])continue
      for(const line of data[key])trace(path,line,i*scale/grid,j*scale/grid,x,y)
    }
    return path
  }
  for(const [key,color] of Object.entries(palette)){
    ctx.fillStyle=color
    ctx.fill(geometry(key))
  }
  function stroke(path,width,color,dashes=[]){
    ctx.lineWidth=width
    ctx.strokeStyle=color
    ctx.setLineDash(dashes)
    ctx.stroke(path)
  }
  const growth=Math.max(.6,Math.min(2.2,2**((zoom-13)*.5)))
  stroke(geometry('river'),2.4*growth,'#b4dce7')
  if(zoom>=12.1)stroke(geometry('local'),1.6*growth,'#fffefa')
  for(const [key,width,color,border] of [
    ['minor',2.3,'#fff','#d7d6c9'],['major',3.1,'#fffdf3','#d6d2c4'],
    ['main',3.8,'#ffe6a8','#dfc690'],['express',4.3,'#ffce8d','#e3b57f']
  ]){
    const path=geometry(key)
    stroke(path,width*growth+1.2,border)
    stroke(path,width*growth,color)
  }
  const rail=geometry('rail')
  stroke(rail,2.1*growth,'#97a5a6')
  stroke(rail,1.15*growth,'#fff',[5,4])
  ctx.setLineDash([])
  ctx.textBaseline='middle'
  ctx.textAlign='center'
  const used=[]
  const label=([lon,lat,title,level],isStreet)=>{
    const left=x(lon),top=y(lat)
    if(left<0||top<0||left>width||top>height)return
    const font=isStreet?11:level===0?16:12
    const max=title.length*font+10
    const angle=isStreet?((level+270)%180-90)*Math.PI/180:0
    const w=Math.abs(max*Math.cos(angle))+Math.abs(font*Math.sin(angle))+17
    const h=Math.abs(max*Math.sin(angle))+Math.abs(font*Math.cos(angle))+14
    if(used.some(p=>2*Math.abs(left-p.left)<w+p.w&&2*Math.abs(top-p.top)<h+p.h))return
    used.push({left,top,w,h})
    ctx.save()
    ctx.translate(left,top)
    ctx.rotate(angle)
    ctx.font=`${isStreet?500:650} ${font}px "Microsoft JhengHei",sans-serif`
    ctx.lineWidth=3
    ctx.strokeStyle='#ffffffe0'
    ctx.fillStyle=isStreet?'#81867e':level===2?'#567da0':'#657e78'
    const text=!isStreet&&level===2&&!title.endsWith('站')?title+'站':title
    ctx.strokeText(text,0,0)
    ctx.fillText(text,0,0)
    ctx.restore()
  }
  const names=tiles.flatMap(t=>t.data.names||[])
  for(const level of [0,2,1]){
    if(level>0&&zoom<12.3)continue
    for(const pt of names)if(pt[3]===level)label(pt,false)
  }
  if(zoom>=13.1){
    for(const t of tiles)for(const r of t.data.labels){
      if(r[4]*pixels/360/scale>=r[2].length*12)label(r,true)
    }
  }
}

export class Districts{
  constructor(map,streets){
    this.cache=new Map()
    this.frame=0
    const layer=map.createPane('districts')
    layer.style.zIndex='265'
    layer.style.pointerEvents='none'
    this.canvas=L.DomUtil.create('canvas','leaflet-zoom-hide district-layer',layer)
    this.canvas.setAttribute('aria-hidden','true')
    this.canvas.hidden=true
    this.map=map
    this.streets=streets
    map.on('moveend resize',()=>this.refresh())
  }
  async refresh(){
    const {map,canvas}=this
    const current=++this.frame
    if(map.getZoom()<11.4||map.hasLayer(this.streets)){
      canvas.hidden=true
      return
    }
    const bounds=map.getBounds()
    try{
      if(!this.index)this.index=load('index').then(names=>new Set(names))
      const keys=await this.index
      if(current!==this.frame)return
      const pending=[]
      for(let i=Math.floor(bounds.getWest()*grid);i<=Math.floor(bounds.getEast()*grid);i++){
        for(let j=Math.floor(bounds.getSouth()*grid);j<=Math.floor(bounds.getNorth()*grid);j++){
          const name=i+'-'+j
          if(!keys.has(name))continue
          if(!this.cache.has(name))this.cache.set(name,load(name))
          pending.push(this.cache.get(name).then(data=>({i,j,data})))
        }
      }
      const tiles=await Promise.all(pending)
      if(current!==this.frame)return
      if(!tiles.length){canvas.hidden=true;return}
      draw(canvas,map,tiles)
      canvas.hidden=false
      while(this.cache.size>18)this.cache.delete(this.cache.keys().next().value)
    }catch{
      if(current!==this.frame)return
      this.cache.clear()
      this.index=null
      canvas.hidden=true
    }
  }
}
