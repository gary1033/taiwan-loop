// An allocation is a request, not a property's inventory. Zero means that
// dorm beds are sold individually, one means a private single room.
export const maxPeople=99
export const roomTypes=new Map([[0,'青旅床位'],[1,'單人房'],[2,'雙人房'],[3,'三人房'],[4,'四人房'],[5,'五人房'],[6,'六人房'],[8,'八人房'],[10,'十人房'],[12,'十二人房']])
export const validPeople=n=>Number.isInteger(n)&&n>=1&&n<=maxPeople
export function validParty(t){
  return (t.people===undefined||validPeople(t.people))&&(t.room===undefined||roomTypes.has(t.room))
}

export function rooms(people=1,room=0){
  if(!validPeople(people)||!roomTypes.has(room))throw RangeError('請確認人數與房型')
  const type=roomTypes.get(room),unit=room?'間':'床'
  const count=room?Math.ceil(people/room):people
  const min=Math.floor(people/count),extra=people%count
  const groups=Array.from({length:count},(_,i)=>min+(i<extra?1:0))
  const split=extra?(extra+' 間住 '+(min+1)+' 人、'+(count-extra)+' 間住 '+min+' 人'):'每間住 '+min+' 人'
  const detail=!room?'每人 1 床，同房需洽旅宿':count===1?people+' 人同住':split
  return {people,room,type,unit,count,groups,detail,summary:type+' '+count+' '+unit}
}

export function roomFor(t,day){
  return rooms(t.people,day?.room??t.room)
}
export function setParty(t,people,room){
  if(!validPeople(people)||!roomTypes.has(room))throw RangeError('請確認人數與房型')
  if(people===1)delete t.people
  else t.people=people
  if(room===0)delete t.room
  else t.room=room
}

// Keep legacy share URLs and exported files unchanged until a party size
// or room preference is specified. An empty field inherits its default.
export function packParty(token,t){
  if(t.people===undefined&&t.room===undefined)return token
  return token+'!'+(t.people??'')+'.'+(t.room??'')
}
export function unpackParty(token,night=false){
  const [value,s,...extra]=token.split('!')
  if(s===undefined)return [value,{}]
  if(extra.length||!/^([1-9]\d?)?\.(0|[1-9]\d?)?$/.test(s)||s==='.')throw Error('分房資料不完整')
  const [people,room]=s.split('.'),party={}
  if(people)party.people=Number(people)
  if(room)party.room=Number(room)
  if((night&&people)||!validParty(party))throw Error('分房設定超出範圍')
  return [value,party]
}

export function quoteTotal(cost,basis,group){
  if(!Number.isInteger(cost)||cost<0||cost>9999999)return null
  const n=basis==='person'?group.people:basis==='unit'?group.count:1
  return cost*n
}
