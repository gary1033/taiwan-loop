"""Additional Taiwan POIs from the Geofabrik Taiwan GeoPackage (OSM, ODbL).
Run after catalog.py and foods.py. Keep the earlier published IDs intact.
"""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re
import sqlite3

from foods import boundaries, clean, geometry, normalized, write, EXCLUDE, NONFOOD, SKIP
from flavors import describe, standard
from catalog import CLOSED

FOOD = {'restaurant', 'fast_food', 'bakery', 'cafe', 'food_court', 'beverages'}
PLACES = {'museum', 'arts_centre', 'zoo', 'theme_park', 'marketplace', 'lighthouse',
          'fort', 'castle', 'beach', 'park', 'attraction', 'viewpoint',
          'observation_tower', 'monument', 'memorial', 'picnic_site'}
INVALID = re.compile(r'暫不對外|不對外開放|已結束|永久關閉|施工|整修|整建|暫停|已關|歇業|已拆|廢棄|已停|停業|停用|規劃中|已遷|已廢|未開放|禁止|勿入|私人|非開放|管制|軍事|空軍基地|危險|落石|崩塌|坍方|封閉|封鎖|受損|無法|不開放|廁所|停車|辦公室|便利商店|管理站|登記站|哨所|售票|救護站|營業所|http|@|[?？<>]|[0-9]\s*[kK]\+|[0-9]\.[0-9]k|closed', re.I)


def mainland(area, x, y):
    return (119.96 < x < 122.03 and 21.88 < y < 25.32 and
            not area[3:].startswith(('蘭嶼', '綠島', '琉球')) and
            not (x > 121.755 and 25.187 < y < 25.205 and x < 121.80) and  # 基隆嶼
            not (x > 121.925 and 24.83 < y < 24.87))  # 龜山島


def entries(db):
    locate = boundaries(db)
    kinds = sorted(PLACES | FOOD)
    for table, prefix in [('pois','n'), ('pois_a','w'), ('natural_a','w')]:
        sql = ('SELECT osm_id,name,fclass,geom FROM gis_osm_'+table+'_free '
               'WHERE name IS NOT NULL AND fclass in ('+','.join('?' for _ in kinds)+')')
        for key, name, kind, shape in db.execute(sql, kinds):
            # Negative area IDs are multipolygon relations, not way links.
            if int(key) <= 0 or not name.strip():
                continue
            p = geometry(shape).representative_point()
            area = locate(p)
            if area:
                yield [prefix+str(key), clean(name), area, round(p.x,6), round(p.y,6), kind]


def viable(rows):
    for key, name, area, x, y, kind in rows:
        if (3 <= len(name) <= 32 and mainland(area, x, y) and not INVALID.search(name)
                and not CLOSED.search(name) and not SKIP.search(name)):
            yield [key, name, area, x, y, kind]


class NearNames:
    """Collapse a node, a building and an existing Tourism record at the same site."""
    def __init__(self, rows, normal):
        self.normal = normal
        self.local = defaultdict(set)
        self.nearby = defaultdict(list)
        for _, name, area, x, y, *_ in rows:
            self.remember(name, area, x, y)

    def remember(self, name, area, x, y):
        value = self.normal(name)
        self.local[area].add(value)
        self.nearby[int(x*100), int(y*100)].append((value, x, y))

    def duplicate(self, name, area, x, y, radius):
        value = self.normal(name)
        if not value or value in self.local[area]:
            return True
        for i in range(int(x*100)-1, int(x*100)+2):
            for j in range(int(y*100)-1, int(y*100)+2):
                for other, a, b in self.nearby.get((i,j), ()):
                    km2 = ((a-x)*102)**2+((b-y)*111.2)**2
                    if value == other and km2 < 1:
                        return True
                    if km2 > radius**2 or min(len(value),len(other)) < 2:
                        continue
                    if value in other or other in value:
                        return True
                    if (km2 < .1**2 and (value[:3] == other[:3] or value[-4:] == other[-4:])):
                        return True
        return False


# Exclude generic signs, waypoints and subdivisions of a larger attraction.
GENERIC = re.compile(r'^(?:觀景|瞭望|展望|景觀|休憩|日出|賞鳥|賞景|觀海|觀星|夕陽|瀑布|紀念|海景|拍照|賞櫻|遊客|生態|親水|河濱|運動|森林|藝文|藝術|文化|親子|兒童|原住民|公有|黃昏|傳統|可愛動物|水上|眺望|全景|山頂|木棧|登山|歷史|迎曦|休閒|遊憩|社區|環保|自然|水岸|彩虹|地標|中央|天空|空中|木造|愛心|幸福|海濱|北側|東側|南側|西側|第?[零一二三四五六七八九十0-9A-Za-z]+號?)*(?:觀景台|景觀台|瞭望台|平台|台|塔|公園|遊戲場|廣場|涼亭|景點|中心|休息區|入口|步道|展覽館|展示館|文化館|展區|動物區|沙灘|海灘|市場|夜市|森林|園區|博物館|觀景點|景觀點)$')
SKIP_SITE = re.compile(r'指標|可跟|展望基隆嶼|眺望高鐵|組合|眺望楠梓|看不到|路邊攤|不定時|VIP|V.I.P ZONE|糖廠線|叉路|岔路|號碼頭|第一碼頭|海軍|軍區|機場到|台鐵日出|瞰眺望|鐵道迷|玄關|電梯|塔頂|展示場|大壩|高鐵進洞|台北港|頭燈塔|台中港燈塔|花蓮港燈塔|蘇澳燈塔|塭港堆|鼻頭角燈塔|三仙台燈塔|福寶燈塔|公路旁|管制|行政中心|發展館辦公|軍史館|導覽牌|隊史館|解說牆|牆面|觀看|步道舖面|橋柱遺蹟|樓梯|合影|電塔|拍照|拍攝|鐵路涵洞|牌樓|向山自行車道中段|神木（[0-9]|隧道西口|^[往（(]|登山入口|[0-9]\+|[0-9]公尺|瞭望所|[東南西北]側入口|拍賣市場|第三拍賣|^觀景平|^人工濕地$|^地標塔$|^區域探索館$|^地方文化館$|民眾活動中心|里程|路標|標示|標誌|告示|步道口$|步道入口$|登山口$|休息站|休息處|觀察點|三角點|基石|紀念碑$|紀念石$|攤位|批發|倉庫|營區|停機坪|信號|導標|小學|高中|國小|國中|學院|教室|教學|教學樓|大學.*館|警察局|辦事處|鄉公所|區公所|村辦|旅館|民宿|旅店|飯店|博覽會|露營|烤肉區|廟埕|[0-9一二三四五六七八九十]號公園|公[園兒][0-9一二三四五六七八九十]|[0-9]K|龜山島燈塔|基隆島燈塔|北方三島|離島|私有|重建中|新建中|台灣水泥|抽水站|發電廠|廠區|兒童遊戲區|親子遊戲區|園內|售票口|聯絡道|聯外道|出入口|值班室|地圖|學校|教官|坑道口|[0-9]公尺|景點[一二三四五六七八九十]$')
LANDMARK = re.compile(r'老街|市集|夜市|歷史|古蹟|古厝|古橋|古堡|古城|歷史建築|洋樓|砲台|車站|驛站|紀念館|書院|展覽|文物|文創|文化|博物|故事館|美術|藝術|眷村|老宅|彩繪村|教堂|教會|遺址|聚落|鐵道|鐵路|林場|園區|燈塔|廣場|花園|農場|牧場|莊園|樂園|親子|休閒|觀光|動物園|植物園|生態|公園|樹屋|休憩區|步道|自行車道|古道|木棧|綠色隧道|自行車道|觀景|展望|風景區|觀海|看海|海岸|海灘|沙灘|海灣|海水浴場|海濱|海堤|吊橋|天空步道|自行車橋|瀑布|冷泉|溫泉|湧泉|地熱|漁港|碼頭|水庫|濕地|溼地|落羽松|蓮花|草原|隧道|梯田|茶園|向日葵|林蔭|稻田|花海|賞鳥|神木|老樹|親水|景觀|峽谷|斷崖|仙境|大橋$|棧橋$|湖畔$|峽$|湖$|埤$|潭$|岩$|奇石$|廣場$|神社$|古寺$')
GREEN = re.compile(r'海洋|共融|文創|生態埤塘|火車公園|中央公園|樹木園|濕地|生態|海濱|運動公園|眷村|歷史|自然|藝術|水岸|水上|海岸|河濱|觀景|親水|親子|森林|海景|鐵路|鐵道|地景|河岸|落羽松|兒童|特色|紀念|花海|木棉|櫻花|水鳥|地質|湖濱|環湖|河堤|客家|文化|原住民|紅樹林|自行車|漁港|堤岸|風車|恐龍|飛機|濱海|草原|賞鳥')
VIEW = re.compile(r'觀景|展望|看台|眺望|瞭望|景觀台|觀海|景觀塔|觀日|日出|雲海|賞鳥|賞景|賞鯨|觀星')


def site_kind(name, kind):
    if (len(name) < 4 or not re.search('[一-龥]',name) or SKIP_SITE.search(name)
            or GENERIC.fullmatch(name) or name in ('農村動物園','天空之城觀景平台','原生植物園')):
        return ''
    if kind == 'marketplace' or re.search('夜市|市集',name):
        return '市集' if re.search(r'夜市|市集|早市|晚市|花市|漁市|魚市|黃昏市場|傳統市場|觀光市場|商圈|假日市',name) else ''
    if kind in ('museum','arts_centre'):
        return '展館' if re.search(r'館|文創|劇場|美術|藝術|文化|藝文|書院|博物|文物|展示|藝廊|美學|展覽|文學|園區|故事屋',name) else ''
    if kind in ('fort','castle','memorial','monument'):
        return '史蹟' if re.search('砲台|炮台|古城|城堡|紅毛城|紀念館|歷史|古蹟|古堡|古厝|紀念園區|紀念公園|文物|故居',name) else ''
    if kind in ('zoo','theme_park'):
        return '遊憩' if re.search('園|場|館|村|樂|世界|山莊|動物|森林|農莊',name) else ''
    if kind == 'beach':
        return '海岸' if re.search('灘|灣|岸|海水浴場|海濱|沙洲',name) else ''
    if kind == 'park':
        if '文創園區' in name:return '史蹟'
        if '濱海遊憩區' in name:return '海岸'
        return '公園' if GREEN.search(name) and re.search('公園|園區|綠地|綠園|廣場|湖畔|花園|植物園|生態園|生態埤塘|共融遊戲場',name) else ''
    if kind == 'lighthouse':
        return '燈塔' if name.endswith('燈塔') else ''
    if kind in ('viewpoint','observation_tower'):
        if VIEW.search(name) and len(re.sub(VIEW,'',name).strip('平台塔點亭區()（）0123456789 -')) >= 2:
            return '觀景'
        if kind == 'observation_tower' and name.endswith('塔') and not re.search('水塔|哨塔',name):
            return '觀景'
    if not LANDMARK.search(name):
        return ''
    if re.search('博物|展覽|文物|美術|故事館|紀念館',name):
        return '展館'
    if re.search('老街|商圈',name):
        return '市集'
    if re.search('古厝|古蹟|古城|古堡|歷史|教堂|教會|眷村|文創|洋樓|書院|遺址|鐵道|彩繪村|神社|古寺|藝術|文化|聚落|古橋',name):
        return '史蹟'
    if re.search('步道|古道|自行車道|吊橋|木棧道|綠色隧道',name):
        return '步道'
    if re.search('沙灘|海水浴場|海灘|海岸|海濱',name):
        return '海岸'
    if re.search('親子|農場|牧場|樂園|園區|觀光工廠|莊園|動物園|花園|公園',name):
        return '遊憩'
    if re.search('瀑布|海灣|斷崖|溪谷|峽谷|湖|埤|岩|潭|濕地|溼地|生態|神木|梯田|漁港|碼頭|水庫|湧泉|溫泉|冷泉|地熱|風景區|落羽松|草原|茶園|花海|沙灘|海岸|親水',name):
        return '山海'
    return ''


def site_key(name):
    name = standard(name).replace('溼','濕').replace('炮台','砲台').replace('彩虹眷村','彩虹村')
    name = re.sub(r'（.*?）|\(.*?\)|^國立|台鐵|台灣鐵路|觀光|歷史建築|舊稱|風景區|遊憩區|休憩區|火車|鐵路|[^\w]','',name)
    return name.lower()


def attractions(rows, existing):
    seen = NearNames(existing, site_key)
    used = {x[0] for x in existing}
    result = []
    counts = Counter()
    choices = []
    for key, name, area, x, y, kind in rows:
        # Conflicting township, duplicate Baoshan market and generic sign.
        if kind not in PLACES or key in {'w559444562','n5679695046'} or name=='第一觀景台˙':
            continue
        tag = site_kind(name, kind)
        if tag:
            priority = 0 if tag=='市集' and '夜市' in name else 1 if tag=='展館' else 2
            choices.append((priority, key, name, area, x, y, tag))
    for _, key, name, area, x, y, tag in sorted(choices):
        if key in used or seen.duplicate(name, area, x, y, .55):
            continue
        if tag == '公園' and counts[area,tag] >= 5:
            continue
        seen.remember(name, area, x, y)
        counts[area,tag] += 1
        used.add(key)
        result.append([key, name, area, x, y, tag])
    return result


# General dishes are tied to explicit words in a POI's name. Do not infer
# menu items from nearby restaurants, a county's specialties or a chain.
MORE = re.compile('外省麵|麵店|大腸包小腸|羊肉炒麵|麻油雞|羊肉湯|豬血糕|牛肉捲|甕窯雞|桶子雞|地瓜餅|魚丸湯|小米燒|三杯雞|雪綿冰|燒冷冰|冷熱冰|綠豆湯|米粉羹|土魠魚羹|豬腳麵線|白斬雞|鹹水雞|鹽水雞|胡椒蝦|鐵板燒|麵疙瘩|越南河粉|鮮蝦|花枝丸|水晶餃|風味餐|風味料理|原住民料理|手工麵|肉羹麵|蝦仁飯|魚皮湯|麵線羹|蔥肉餅|鮮肉包|四神湯|雞蛋糕|麻辣燙|紅豆湯|黑糖糕|燒餅|豆乳|意大利麵|烏龍麵|炒米粉|滷味|自助餐|素齋|港式點心|甜湯|早點|早餐|飯包|烤鴨|茶館|果茶|雞湯|簡餐|家常菜|鮮奶茶|米糕|小吃|河粉|糯米飯|雞蛋仔|飯糰|米苔目|豆花|薏仁湯|芋頭冰|鵝肉|雞排|原味餐|水產|排骨|雞腿飯|米粉湯|鹹粥|餛飩|肉包|蘿蔔糕|生煎包|煎包|麵食|鍋燒意麵|鱔魚麵|扁食|香腸|茶樓|炭烤')
BRANDS = re.compile('餐車|早餐車|免費結緣|服務中心|每月|星期[一二三四五六日]|週[一二三四五六日]|禮拜|假日限定|city cafe|弘爺|路易莎|拉亞|漢堡王|可不可|拿坡里|必勝客|達美樂|胖老爹|爭鮮|藏壽司|壽司郎|悟饕|早安美芝城|清心福全|茶的魔手|摩斯|星巴克|麥當勞|星巴客|永和豆漿|大苑子|晨間廚房|早安山丘|三商|五十嵐|五桐號|迷客夏|老先覺|小蒙牛|八方雲集|王品|統一超商|丹丹漢堡|美又美|四海遊龍|鍋貼水餃專賣|築間|玉口香|美廉社|鮮茶道|小北百貨|85度|cama cafe|MOS Burger|KFC|7-eleven|ikea|711|85°C|Subway',re.I)
# Keep proper names, including short ones such as 肉圓林. Reject menu
# lists and generic signs such as 手工水餃, 紅麵線 and 牛肉麵專賣店.
BLAND = re.compile(
    r'^(?:傳統|手工|古早味|正宗|台式|台灣|現做|手作|美味|原味|自製|精緻|日式|素食|素|老牌|原住民|在地|鮮|早餐|無名|純|鄉村|新鮮|道地|中式|西式|中西式|美式|特色|小|好吃|平價|健康|現烤|現炸|大|香|手沖|海鮮|專業|天然|香酥|老字號|美食|人氣|風味|便當|早安|熱炒|早|早午餐|小吃|素食者|家常|之家|地方|鮮榨|鮮奶|果汁|現煮|有機|烘焙|餐飲|飯麵|餐館|越南|自助餐|燒肉|法式|義式|古早|旗魚|炸|好味|酥炸|清蒸|酥脆|[0-9]+'
    r'|台南|台北|台中|北港|嘉義|阿里山|池上|關山|高雄|新竹|大腸|南投|中壢|彰化|麻辣|黑|紅|白|草魚|米|飯|麵|冰'
    r'|店|專賣|坊|總|攤|館|餐廳|鋪|屋|舖|餐坊|麵店|小館|小吃部|小吃店|專賣店|美食館|連鎖|老店|包子店|小舖|麵館|麵攤|早餐店|早點|早點店|城|小站|站|廳|小吃攤|小吃館|室|快餐|飲品|簡餐|餐|茶|茶飲|飲料|美食坊|吧|廚房|小棧|店家|館子|工坊|分店|飲料店|小屋|總店|商行|廣場){0,5}$')


def restaurant_terms(name, county):
    clean_name = standard(name)
    dishes, tags, special = describe(name, county)
    if not dishes:
        dishes = list(dict.fromkeys('麵食' if d=='麵店' else d for d in MORE.findall(clean_name)))[:3]
        if not dishes and re.search(r'\b(caf[eé]|coffee)\b',name,re.I):
            dishes = ['咖啡']
    if not dishes:
        return None
    rest = re.sub(r'[^a-z0-9一-龥]', '', normalized(name))
    for dish in dishes:
        rest = rest.replace(dish, '')
    if BLAND.fullmatch(rest.replace('麵店','')) or len(name)<4 and not special:
        return None
    if tags == ['在地餐飲']:
        if re.search('早餐|早點',name):
            tags = ['早餐輕食']
        elif re.search('小吃|大腸包小腸|小米燒|雞蛋糕|鹽水雞|鹹水雞|香腸',name):
            tags = ['小吃點心']
        elif re.search('飯|麵|河粉|餛飩|自助餐',name):
            tags = ['飯麵主食']
        elif re.search('燒冷冰|冷熱冰|甜湯|薏仁湯',name):
            tags = ['甜品冰飲']
        elif re.search('餐|鐵板燒|烤鴨|家常菜|炭烤',name):
            tags = ['餐廳合菜']
    return dishes, tags, special


def restaurants(rows, existing):
    candidates = []
    seen = NearNames(existing, normalized)
    ids = {row[0] for row in existing}
    counts = Counter(normalized(row[1]) for row in rows if row[-1] in FOOD)
    for key, name, area, x, y, kind in rows:
        if (kind not in FOOD or key in ids or EXCLUDE.search(name) or NONFOOD.search(name)
                or BRANDS.search(name) or counts[normalized(name)] > 5 or len(name) > 26):
            continue
        if '池上飯包' in name and area!='台東縣池上鄉':
            continue
        details = restaurant_terms(name, area[:3])
        if not details:
            continue
        dishes, tags, special = details
        # Prefer named local specialties, then distinctive dishes per district.
        priority = 0 if special else 2 if dishes[0] in ['小吃','早餐','早點','咖啡','簡餐','餐廳','自助餐','茶飲','漢堡'] else 1
        candidates.append((priority, key, name, area, x, y, dishes, tags, special))
    added = Counter()
    used = Counter()
    result = []
    for priority, key, name, area, x, y, dishes, tags, special in sorted(candidates):
        if (key in ids or used[area,dishes[0]] >= (3 if priority==0 else 2 if priority==1 else 1)
                or added[area]>=36 or seen.duplicate(name,area,x,y,.32)):
            continue
        seen.remember(name,area,x,y)
        ids.add(key)
        used[area,dishes[0]] += 1
        added[area] += 1
        result.append([key,name,area,x,y,dishes,tags,special])
    return result


def generate(rows, folder):
    def data(key):
        return json.loads((folder/(key+'.json')).read_text('utf8'))
    rows = list(viable(rows))
    known = data('catalog')
    for r in data('stations'):
        known.append(['',r['name']+'車站',r['area'],r['lon'],r['lat']])
    for r in data('extra')+data('spots'):
        if r.get('food'):
            continue
        known.append([r.get('id',''),r['name'],r.get('area',''),r['lon'],r['lat']])
    sites = attractions(rows, known)
    picks = [[r['id'],r['name'],r['area'],r['lon'],r['lat']] for r in data('extra') if r.get('food')]
    food = restaurants(rows, data('food')+data('food-osm')+picks)
    for items, label in [(sites,'sights'),(food,'foods')]:
        assert len(set(r[0] for r in items)) == len(items)
        print(label, len(items), 'towns:', len(set(r[2] for r in items)), Counter(r[2][:3] for r in items))
    write(folder/'places-osm.json',{'sights':sites, 'foods':food})


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('database',type=Path)
    parser.add_argument('output',type=Path)
    args = parser.parse_args()
    with sqlite3.connect(args.database.resolve().as_uri()+'?mode=ro',uri=True) as db:
        generate(entries(db),args.output)
