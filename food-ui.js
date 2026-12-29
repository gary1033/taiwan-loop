import {mealLabels,weeklyRest} from './calendar.js'
import {esc,icon,link,dateText} from './ui.js'
import {get} from './planner.js'
import {taste} from './discover.js'

// Choose from the dishes actually present in this result set. The order is
// editorial, so a frequent category like coffee won't drown out local snacks.
const regional={
  台北市:'牛肉麵 滷肉飯 小籠包 胡椒餅 豆漿 蚵仔煎 麵線 芒果冰',
  新北市:'芋圓 阿給 草仔粿 臭豆腐 魚丸 鐵蛋 金牛角',
  基隆市:'鼎邊趖 泡泡冰 營養三明治 天婦羅 海鮮 肉羹',
  桃園市:'大溪豆干 米干 牛肉麵 豆干 客家菜 仙草',
  新竹市:'米粉 貢丸 鴨香飯 肉圓 潤餅',
  新竹縣:'粄條 擂茶 野薑花粽 仙草 柿餅 客家菜',
  苗栗縣:'客家小炒 粄條 桂花釀 草莓 擂茶',
  台中市:'太陽餅 珍珠奶茶 大麵羹 肉蛋吐司 麻薏 芋頭酥 冰淇淋',
  彰化縣:'肉圓 爌肉飯 蛋黃酥 蚵仔煎 肉包 麵線糊',
  南投縣:'意麵 紅茶 竹筒飯 甕仔雞 香菇 筍包',
  雲林縣:'鴨肉羹 魷魚羹 古坑咖啡 花生糖 醬油 肉圓',
  嘉義市:'火雞肉飯 雞肉飯 砂鍋魚頭 方塊酥 豆花 涼麵',
  嘉義縣:'奮起湖便當 鵝肉 火雞肉飯 鴨肉羹 蚵嗲 阿里山茶',
  台南市:'牛肉湯 虱目魚 擔仔麵 碗粿 蝦捲 鱔魚意麵 豆花 米糕 東山鴨頭',
  高雄市:'鴨肉飯 鴨肉 木瓜牛奶 旗魚黑輪 粄條 牛肉麵 海鮮',
  屏東縣:'萬巒豬腳 綠豆蒜 黑鮪魚 生魚片 櫻花蝦 海鮮',
  宜蘭縣:'蔥油餅 蔥油派 卜肉 羊肉湯 蒜味肉羹 芋冰 三星蔥 海鮮',
  花蓮縣:'扁食 炸彈蔥油餅 公正包子 麻糬 玉里麵 臭豆腐 海鮮',
  台東縣:'池上飯包 米苔目 東河包子 豬血湯 地瓜酥 便當 釋迦'
}

export function dishPicker(rows,view,day){
  if(view.type!=='foods'||view.q.trim()||view.saved)return ''
  const dishes=new Map()
  for(const {row:{county,p}} of rows){
    if(!dishes.has(county))dishes.set(county,new Set())
    for(const d of p.dishes)dishes.get(county).add(d)
  }
  const places=[...new Set([get(view.scope)?.area.slice(0,3),...day.stops.map(id=>get(id).area.slice(0,3)),...dishes.keys()])]
  const groups=places.filter(place=>dishes.has(place)).map(place=>{
    const group=dishes.get(place)
    return [...new Set([...(regional[place]||'').split(' ').filter(d=>group.has(d)),...group])]
  })
  const choices=new Set()
  if(view.dish)choices.add(view.dish)
  for(let i=0;i<10;i++)for(const group of groups)if(group[i]&&choices.size<9)choices.add(group[i])
  if(!choices.size)return ''
  const total=new Set(groups.flat()).size
  return `<div class="dish-picker" aria-label="按餐點篩選">${[...choices].map(d=>`<button type="button" data-action="dish" data-dish="${esc(d)}" aria-pressed="${view.dish===d}">${esc(d)}${view.dish===d?icon('x',13):''}</button>`).join('')}</div>
    ${total>3?`<button data-action="all-dishes" aria-haspopup="dialog" class="more-dishes">${icon('list-plus',17)}全部菜色</button>`:''}`
}

export function openDishes(rows,selected,popup){
  const counts=new Map()
  for(const {row:{p}} of rows)for(const dish of p.dishes)counts.set(dish,(counts.get(dish)??0)+1)
  const choices=[...counts].sort(([a,x],[b,y])=>y-x||a.localeCompare(b,'zh-TW'))
  popup('按菜色找店家',`
    <p>目前範圍有 ${choices.length} 種菜色與餐飲類別。數字是符合條件的地點數。</p>
    <label class="search-bar">${icon('search',18)}<input type="search" id="dish-search" aria-label="搜尋菜色" autocomplete="off" placeholder="輸入菜名，例如豆花、米苔目"></label>
    <div id="dish-results"></div>`,'dish-modal')
  const input=document.getElementById('dish-search')
  const list=document.getElementById('dish-results')
  function render(){
    const term=taste(input.value)
    list.innerHTML=choices.filter(([name])=>taste(name).includes(term)).map(([name,n])=>
      `<button data-action="dish" data-dish="${esc(name)}" aria-pressed="${selected===name}">${esc(name)}<small>${n}</small></button>`
    ).join('')||'<p role="status">這個範圍沒有符合的菜色，試試其他關鍵字。</p>'
    list.scrollTop=0
  }
  input.oninput=render
  render()
}

export function mealField(id,value=0,inPlan=false){
  const label=inPlan?'安排餐別':'加入時安排餐別'
  return `<label class="meal-field">${icon('utensils',15)}${inPlan?'':'餐別'}
    <select ${inPlan?'data-meal="'+esc(id)+'"':'id="meal-slot"'} aria-label="${esc(get(id).name)}，${label}">
      ${mealLabels.map((name,i)=>`<option value="${i}" ${i===value?'selected':''}>${i===0&&inPlan?'設定餐別':name}</option>`).join('')}
    </select></label>`
}

export const restNote=(p,date)=>weeklyRest(p,date)
  ?`<span class="rest-day">${dateText(date)}可能公休，請向店家確認</span>`:''

export function foodInfo(p,item,selected,view,date){
  const osm=/^[nw]\d+$/.test(p.menu)
  const tags=item.tags.filter(t=>t!=='在地餐飲')
  const source=p.source?p.source:osm?'https://www.openstreetmap.org/'+(p.menu[0]==='n'?'node/':'way/')+p.menu.slice(1):
    'https://media.taiwan.net.tw/zh-tw/portal/travel/details/restaurant_'+p.menu
  return `<div class="food-feature">${icon('utensils',19)}<strong>${p.dishes.map(esc).join('、')}</strong></div>
    <div class="tag-list">${tags.map(t=>`<span>${esc(t)}</span>`).join('')}</div>
    ${restNote(p,date)}
    ${view&&!selected?mealField(p.id):''}
    ${p.source?`<dl class="place-info"><dt>位置</dt><dd>${esc(p.area+p.street)}</dd></dl><p class="note">${esc(p.note)}</p>`:
    osm?'<p class="note">位置來自 OpenStreetMap。請開啟地圖確認地址、營業時間和當日菜單。</p>':
      '<div id="menu-detail" aria-live="polite">正在讀取店家資料…</div>'}
    ${link(source,(p.source?'查看地點資料':osm?'查看地圖資料':'查看觀光署資料')+' '+icon('external-link',15),'source-link')}`
}
const menus=new Map()
export function openingHours(hours,date){
  if(!hours)return '未提供，請先向店家確認'
  // Group adjacent weekdays with exactly matching published hours.
  const week=Array.from(hours.matchAll(/星期([一二三四五六日]):\s*(.*?)(?=星期[一二三四五六日]:|$)/g))
  if(!hours.startsWith('星期一:')||week.map(m=>m[1]).join('')!=='一二三四五六日')return esc(hours)
  const groups=[]
  for(const [,day,text] of week){
    if(groups.at(-1)?.text===text)groups.at(-1).days+=day
    else groups.push({days:day,text})
  }
  return groups.map(({days,text})=>{
    const range=days.length===7?'每日':'週'+days[0]+(days.length>1?'至週'+days.at(-1):'')
    const current=date&&days.includes('日一二三四五六'[date.getDay()])
    return `<span class="hours-row${current?' current-hours':''}">${range} ${esc(text)}</span>`
  }).join('')
}
export async function menuDetail(p,element,date){
  const county=p.area.slice(0,3)
  try{
    if(!menus.has(county))menus.set(county,fetch('assets/menus/'+encodeURIComponent(county)+'.json').then(r=>{
      if(!r.ok)throw Error('menu')
      return r.json()
    }))
    const info=(await menus.get(county))[p.menu]
    if(!info)throw Error('missing')
    const street=info.street.startsWith(county)?info.street:
      info.street.startsWith(p.area.slice(3))?county+info.street:p.area+info.street
    const phone=info.phone?.replace(/[^0-9+]/g,'')
    element.innerHTML=`${info.about?`<p>${esc(info.about)}</p>`:''}
      <dl class="place-info">
        <dt>地址</dt><dd>${esc(street)}</dd>
        ${phone?`<dt>電話</dt><dd><a href="tel:${phone}">${esc(info.phone)}</a></dd>`:''}
        <dt>時間</dt><dd>${openingHours(info.hours,date)}</dd>
      </dl>
      <p class="note">觀光署餐飲資料摘要。菜單、價格與營業時間請以店家最新公告為準。</p>`
  }catch{
    menus.delete(county)
    element.textContent='暫時無法載入店家資料，請使用下方連結。'
  }
}
