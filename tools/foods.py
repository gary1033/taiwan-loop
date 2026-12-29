"""Build two independent food indexes. See README for provenance and commands.

1. Tourism Administration Restaurant V2.1, open data licence v1.
2. Selected OpenStreetMap POIs, Geofabrik Taiwan, ODbL v1.
"""
import argparse
from collections import Counter,defaultdict
import html
import json
from pathlib import Path
import re
import sqlite3
from zipfile import ZipFile

import shapely as shp
from districts import geometry
from flavors import describe,REGIONS,standard

def clean(s):
    return ' '.join(re.sub('<[^>]+>', ' ', html.unescape(s or '')).split()).replace('臺','台')

def write(file,data):
    file.write_bytes(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())

def boundaries(db):
    def polygons(kind):
        for name,blob in db.execute('SELECT name,geom FROM gis_osm_adminareas_a_free WHERE fclass IN ('+kind+')'):
            yield clean(name),geometry(blob)
    counties=list(polygons("'admin_level4'"))
    for _,polygon in counties:shp.prepare(polygon)
    areas=[]
    for name,polygon in polygons("'admin_level7','admin_level8'"):
        center=polygon.representative_point()
        county=next((c for c,shape in counties if shape.contains(center)),None)
        # Kaohsiung has district boundaries but no level-4 polygon in this extract.
        if not county and 120<polygon.centroid.x<121 and 22.4<polygon.centroid.y<23.5:county='高雄市'
        if county in REGIONS and name not in ('琉球鄉','蘭嶼鄉','綠島鄉'):
            areas.append((county+name,polygon))
    names,geoms=zip(*areas)
    tree=shp.STRtree(geoms)
    def area_at(point):
        ids=tree.query(point,predicate='within')
        if len(ids):return names[ids[0]]
        # Cijin is missing level 7, so use village polygons for its footprint.
        if 120.24<point.x<120.33 and 22.55<point.y<22.62 and any(g.contains(point) for g in cijin):
            return '高雄市旗津區'
        return ''
    cijin=[g for _,g in polygons("'admin_level9'") if 120.24<g.centroid.x<120.33 and 22.55<g.centroid.y<22.62]
    return area_at

def normalized(name):
    return re.sub(r'[\s・.－_（）()｜–~【】,，\-]|(?:店|老店|本店|總店|創始店)$','',standard(name)).lower()

def weekly_rest(hours):
    """Use explicit whole-day closures only. Do not infer opening on other days."""
    if not hours:return ''
    days='一二三四五六日'
    h=re.sub(r'\s+','',hours).replace('周','週').replace('星期','週').replace('週天','週日')
    if re.search('每月|隔週|不定|另行|例外|除外|若遇|逢|單週|雙週|調整|預約|第[一二三四五0-9]|暫停',h):return ''
    # Accept "星期三: 休息", "週一、二公休" or "每週二及週三休".
    matches=re.findall(r'(?<![～~至到－\-、及])週([一二三四五六日](?:[、及]週?[一二三四五六日])*)[:：]?(?:固定)?(?:公休|店休|休息|休)(?=週|[。；;、，,）)]|$)',h)
    return ''.join(d for d in days if any(d in group for group in matches))

def clean_detail(r):
    desc=re.sub(r'https?://\S+|[\w.+-]+@[\w.-]+','',clean(r['Description']))
    desc=re.sub(r'[-=_★☆＊*]{3,}',' ',desc).strip()
    if len(desc)>130:
        pos=max(desc.rfind(mark,0,130) for mark in '。！？')
        desc=desc[:pos+1] if pos>=34 else desc[:130].rstrip('，、')+'…'
    detail={'street':clean(r['PostalAddress']['StreetAddress']),'about':desc}
    phone=next((clean(t.get('Tel')) for t in r['Telephones'] if t.get('Tel')),None)
    if phone and re.fullmatch(r'[\d ()+\-]{7,22}',phone):
        detail['phone']=phone
    hours=clean(r['ServiceTimeInfo'])
    if hours and len(hours)<=(320 if hours.startswith('星期一:') else 160) and hours not in ('無','無資料','-','詳見官網','依店家公告'):
        detail['hours']=hours
    return detail

SKIP=re.compile('暫停營業|歇業|搬遷中|永久停業|尚未開放|結束營業|停業中|整修中|公休中|遷址中')
NONFOOD=re.compile(r'工業\(股\)|木工坊|社區發展協會|飲料博物館|遊客中心|派克.*雞排|[0-9]派克|露營區|文化體驗園區|高爾夫|口罩|襪|文具|香皂|肥皂|手工皂|民宿|自行車|精油|玩具|香水|陶藝|紫砂壺|香包|文創商品|茶器|禮品店|帆布|美妝|工藝|體驗營|木雕|竹編|毛巾|足浴|溫泉會館|旅行社|旅遊服務中心|紀念品|手提袋|手工包|按摩|女裝|製鞋|皮件|珠寶|夜市$|觀光漁市$|商圈$|老街$')
# Prefer the newer record of Gongzheng Baozi on Ren'ai St to the older address.
OLD={'376550000a_001342'}
# Dishes stated in the Tourism Administration descriptions but absent from
# the general vocabulary. Do not add regional dishes based on location alone.
DETAIL_TERMS={'376500000a_000029':['田鼠料理'], '376500000a_000030':['黑麥汁','氣泡飲']}
def government(doc,area_at,output):
    candidates=[]
    for r in doc['Restaurants']:
        ident=r['RestaurantID'].removeprefix('Restaurant_').lower()
        addr=r['PostalAddress']
        county,town=clean(addr.get('City')),clean(addr.get('Town'))
        name=clean(r['RestaurantName'])
        lon,lat=r.get('PositionLon'),r.get('PositionLat')
        if not lon or not lat or county not in REGIONS or not name or r['ServiceStatus']!=1:continue
        area=county+town
        if ident in OLD or SKIP.search(name) or NONFOOD.search(name) or '暫停營業整頓' in r['Description']:continue
        if not addr.get('StreetAddress') or area_at(shp.Point(lon,lat))!=area:continue
        detail=clean_detail(r)
        more=['珍珠奶茶'] if name.startswith('春水堂-') else ['奮起湖便當'] if name=='奮起湖大飯店' else DETAIL_TERMS.get(ident,[])
        dishes,tags,special=describe(name,county,clean(r['Description']),r['CuisineClasses'],more)
        if not dishes:continue
        if re.search('機器人|文物館|創布|床墊|醫療|高爾夫|購物中心|休閒飯店|觀光工廠|故事館|有限公司|度假村|休閒農場|遊樂區|酒莊|休閒園區',name) and not any(d in name for d in dishes):continue
        # Prioritize a named regional dish, not a generic brand in a nearby city.
        if FOCUS.search(name) or re.search('文章牛肉湯|周氏蝦捲|春水堂-四維|阿國獅魷魚羹|公正包子|奮起湖大飯店|液香扁食|阿宗芋冰|林聰明|赤崁棺材板|大房豆干|度小月擔仔麵原始|黑金燒麻糬|海鴻飯店|籃記東山鴨頭',name):
            special=2
            if '地方特色' not in tags:tags.insert(0,'地方特色')
        row=[ident,name,area,round(lon,6),round(lat,6),dishes,tags,special]
        rest=weekly_rest(detail.get('hours'))
        if rest:row.append(rest)
        candidates.append((r['UpdateTime'],row,detail))
    # Multiple public agencies sometimes list the same business. Keep branches
    # with different addresses and avoid collapsing neighbours in a food street.
    seen=defaultdict(list)
    details=defaultdict(dict)
    rows=[]
    for _,row,detail in sorted(candidates,reverse=True):
        ident,name,area,x,y,*_=row
        key=area,normalized(name)
        if any(street==detail['street'] or (phone and phone==detail.get('phone')) or
               ((x-a)*102)**2+((y-b)*111.2)**2<.25**2 for street,phone,a,b in seen[key]):continue
        seen[key].append((detail['street'],detail.get('phone'),x,y))
        rows.append(row)
        details[area[:3]][ident]=detail
    write(output/'food.json',sorted(rows))
    folder=output/'menus'
    folder.mkdir(exist_ok=True)
    for county,items in details.items():write(folder/(county+'.json'),items)
    print('Restaurants',doc['UpdateTime'],len(rows))
    return rows


# These are points of interest, not a ranking. Limit repeat branches and
# widespread generic place names, and favour different dishes per district.
EXCLUDE=re.compile(r'未知|無名|全家便利|7-11|7-ELEVEN|麥當勞|摩斯漢堡|八方雲集|四海遊龍|三商巧福|鬍鬚張|阿寶早餐|拉亞|美而美|小北百貨|美廉社|全聯|萊爾富|肯德基|星巴克|爭鮮|大潤發|COMEBUY|85度C|50嵐|老賴茶棧|飲料店|超商|麥味登|Q Burger|休息站|量販店|嫁妝|員工餐廳|學生餐廳|員生社|美食街$|餐廳區|風味街|攤位$|便利商店|批發|辦公室|工廠$|加工廠|養殖場|計畫|測試|無招牌|流動攤販|行動餐車|已搬遷|過期|已關閉|closed',re.I)
FOCUS=re.compile('台灣太陽餅博物館|宮原眼科|鼎泰豐|阜杭豆漿|永康牛肉麵|富宏牛肉麵|劉山東牛肉麵|林東芳牛肉麵|金峰魯肉飯|阿宗麵線|福州世祖胡椒餅|陳記腸蚵麵線|豆花莊|龍都冰果|永樂米苔目|雙連圓仔湯|大稻埕魯肉飯|阿城鵝肉|大橋頭老牌筒仔米糕|一甲子|淡水老牌阿給|阿給|阿柑姨芋圓|賴阿婆芋圓|邢記鼎邊|沈記泡泡冰|柯氏蔥油餅|義豐蔥油派|頂埔阿嬤蔥油餅|阿灶伯當歸羊肉湯|味珍香卜肉|北門蒜味肉羹|海瑞貢丸|鴨香飯|廟口米粉|黑貓包|肉圓生|阿璋肉圓|北門口肉圓|阿三肉圓|奮起湖便當|噴水雞肉飯|民主火雞肉飯|民雄鵝肉|新港鴨肉羹|林聰明砂鍋魚頭|阿堂鹹粥|阿松割包|安平豆花|鴨肉珍|港園牛肉麵|老江紅茶|海之冰|旗魚黑輪|鄭老牌木瓜牛奶|萬巒海鴻|萬巒豬腳|綠豆蒜|小杜包子|家鄉池上飯包|池上飯包文化故事館|老東台米苔目|榕樹下米苔目|東河包子|卑南豬血湯|寶桑豆花|周家蒸餃|玉里麵|戴記扁食|炸彈蔥油餅')
# Unambiguous alternate ways of writing the same food in the POI name.
SPECIALS={'宮原眼科':'冰淇淋','鼎泰豐':'小籠包','雙連圓仔湯':'湯圓','阿松割包':'刈包','阿宗麵線':'麵線','海之冰':'冰品','龍都冰果專業家':'冰品'}
def supplemental(db,area_at,official,output):
    candidates=[]
    for field,prefix in [('pois','n'),('pois_a','w')]:
        sql=f"""SELECT osm_id,name,geom FROM gis_osm_{field}_free WHERE name IS NOT NULL AND
            (name='台灣太陽餅博物館' OR name='臺灣太陽餅博物館' OR fclass IN ('restaurant','fast_food','bakery','cafe','ice_cream','confectionery','food_court','beverages','deli'))"""
        for osm_id,name,blob in db.execute(sql):
            name=clean(name)
            if len(name)>32 or len(name)<3 or EXCLUDE.search(name) or NONFOOD.search(name) or SKIP.search(name):continue
            p=geometry(blob).representative_point()
            area=area_at(p)
            if not area:continue
            dishes,tags,regional=describe(name,area[:3],extra=[SPECIALS[name]] if name in SPECIALS else [])
            focus=bool(FOCUS.search(name))
            if not dishes or not (focus or regional):continue
            if focus and '地方特色' not in tags:tags.insert(0,'地方特色')
            if not focus and (name in dishes or not re.search('[一-龥]',name) or len(name)<4):continue
            if not focus and ('池上飯包' in name and area!='台東縣池上鄉' or '永和豆漿' in name):continue
            if '民雄鵝肉' in name and not area.startswith('嘉義'):continue
            if '鴨肉珍' in name and '總店' not in name:continue
            if '劉山東' in name and area[:3]!='台北市':continue
            if prefix=='w' and int(osm_id)<=0:continue
            candidates.append((0 if focus else 1,[prefix+str(osm_id),name,area,round(p.x,6),round(p.y,6),dishes,tags,2 if focus else regional]))
    seen=defaultdict(set)
    for _,name,area,*_ in official:seen[area].add(normalized(name))
    available=Counter((area,dish) for _,_,area,_,_,dishes,*_ in official for dish in dishes)
    rows=[]
    for normal,row in sorted(candidates):
        _,name,area,_,_,dishes,*_=row
        key=normalized(name)
        if any(other==key or (min(len(key),len(other))>=4 and (key in other or other in key)) for other in seen[area]):continue
        limit=3 if area[:3] in ('台北市','宜蘭縣','新北市','高雄市','台東縣') else 1
        if normal and available[area,dishes[0]]>=limit:continue
        seen[area].add(key)
        available[area,dishes[0]]+=1
        rows.append(row)
    write(output/'food-osm.json',sorted(rows))
    print('Supplemental OSM',len(rows))
    return rows

if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive',type=Path)
    parser.add_argument('database',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with ZipFile(args.archive) as archive:
        name=next(n for n in archive.namelist() if n.endswith('RestaurantList.json'))
        doc=json.loads(archive.read(name).decode('utf-8-sig'))
    db=sqlite3.connect(args.database.resolve().as_uri()+'?mode=ro',uri=True)
    area_at=boundaries(db)
    official=government(doc,area_at,args.output)
    supplement=supplemental(db,area_at,official,args.output)
    db.close()
    total=official+supplement
    print('Total',len(total),'featured',sum(bool(r[7]) for r in total),'weekly rest',sum(len(r)>8 for r in total))
    print(Counter(r[2][:3] for r in total))
