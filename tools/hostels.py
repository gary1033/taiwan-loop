"""Build the mainland hostel index from the Tourism Administration's two open datasets.

Run with Python 3.10+ and local snapshots of the Chinese and English Hotel-json.zip.
Use the registered Chinese record as the source of the location, license and telephone.
"""
import argparse
from collections import Counter
import html
import json
from pathlib import Path
import re
from zipfile import ZipFile

NAME = re.compile('(?<!文)青旅|背包|青年旅|國際青年館|青年民宿|青年館')
ENGLISH = re.compile(r'\b(?:backpackers?|youth hostel)\b', re.I)
# In English, "Hostel" alone can also mean an ordinary inn.
DESCRIPTION = re.compile(
    '背包(?:客[房民床棧站旅]|型上下|床位|房|住宿|客上下|客旅行客房)|青年旅[店館舍]|'
    '青年旅遊房|青旅[，。、！ ]|床位出租|混合宿舍|男女混宿|[女男]生宿舍|單人床位')
# The following descriptions refer to other hostels or only describe a concept.
SKIP = {'010006', '018952', '008831', '018528'}
# Additional registered names in the two official snapshots plus a verified dorm property.
# N-Square single beds: https://tw.trip.com/hotels/miaoli-hotel-detail-19832796/n-square-hostel/
ALSO = {'004169': '背包房型', '026002': '膠囊旅宿', '026440': '青旅候選',
        '025908': '青旅候選', '038066': '青旅候選'}
ISLANDS = {'澎湖縣', '連江縣', '金門縣', '綠島鄉', '蘭嶼鄉', '琉球鄉'}
FEATURES = {
    '自行車友善旅宿': '自行車友善', '自助洗衣(免費)': '免費自助洗衣',
    '自助洗衣(收費)': '付費自助洗衣', '洗衣服務': '洗衣服務', '停車場': '停車場',
    '無線網路': 'Wi-Fi', '自行車租借': '單車租借', '無障礙客房': '無障礙客房',
    '接送服務': '接送服務', '寵物友善旅宿': '寵物友善', '行動支付': '行動支付',
    '貴重物品保管專櫃': '貴重物品保管', '咖啡廳': '咖啡廳',
}
# Public links in the hotel dataset which resolved to a matching property
# or brand name over HTTPS. Check these manually when refreshing the snapshot.
WEBSITES = {
    '001137': 'https://www.hualienwow.com/',
    '003484': 'https://www.uij.com.tw/',
    '004034': 'https://mayrooms.info/ntu/',
    '006250': 'https://ahiruyah.com/',
    '006555': 'https://www.lukang-star.tw/zh/product.html',
    '006632': 'https://www.onmywayhostel.com/',
    '007519': 'https://mayrooms.info/main-station/',
    '009249': 'https://hamuguesthouse.com/zh/',
    '010742': 'https://www.nordenruder.com/',
    '010830': 'https://anlanjiehostel.com/',
    '012244': 'https://www.touristbunny.com/',
    '012507': 'https://www.twspa.com.tw/',
    '015344': 'https://hualien.bayhouse.tw/',
    '015796': 'https://taiwanyh.com/tw/',
    '015967': 'https://taipeiyeshostel.com/',
    '017674': 'https://www.wecomehostel.com/',
    '017941': 'https://www.cozyhousetw.com/',
    '018144': 'https://www.cavemen.com.tw/',
    '020004': 'https://www.funinn.com.tw/',
    '020968': 'https://lightinn.com.tw/',
    '021507': 'https://www.lane62.com/',
    '021574': 'https://www.onmywayhostel.com/',
    '021591': 'https://www.onmywayhostel.com/',
    '023064': 'https://journeyhostel.com/',
    '026002': 'https://www.owlhostel.com/',
    '026194': 'https://chostay.com/',
    '027667': 'https://www.forest3030hostel.com.tw/',
    '031661': 'https://www.chiayipetitehostel.com.tw/',
    '035750': 'https://likehbco.com/hostel/',
}
DETAILS = {
    '女生房|女生宿舍|女性專用背包客房': '女性房',
    '男女混宿|男女混合背包|混合宿舍|男女混住': '混合房',
    '上下舖|上下鋪|上下床舖': '上下舖',
    '床簾|床邊窗簾': '床簾',
    '置物櫃|儲物櫃': '置物櫃',
    '共用衛浴|公共衛浴|共用浴室': '共用衛浴',
    '行李寄存': '行李寄存',
    '共用廚房': '共用廚房',
    '交誼廳|交誼空間': '交誼空間',
}
# Correct only persistent IDs with a matching registered street address.
# Taipei City doorplates: TWD97 TM2 (EPSG:3826) to WGS84, Dec 2026.
# https://data.taipei/dataset/detail?id=b7c8e724-1e98-45ee-a0bd-f3840623ed97
# New Taipei Tourism and Travel: https://newtaipei.travel/zh-tw/accommodation/detail/302717
LOCATIONS = {
    '014544': ('承德路一段66號', 121.517149, 25.052049),
    '037681': ('忠孝西路1段23號', 121.518961, 25.046021),
    '015707': ('重新路2段1號', 121.49975, 25.06309),
}


def read(path):
    with ZipFile(path) as archive:
        f = next(n for n in archive.namelist() if n.split('/')[-1] == 'HotelList.json')
        return json.loads(archive.read(f).decode('utf-8-sig'))

def clean(s):
    return ' '.join(html.unescape((s or '').replace('& #', '&#')).split()).replace('臺', '台')

def kind(ident, name, en, desc):
    if ident in SKIP:
        return None
    if ident in ALSO:
        return ALSO[ident]
    if '膠囊' in name or '單人膠囊' in desc or re.search(r'capsule (hostel|hotel)', en, re.I):
        return '膠囊旅宿'
    if NAME.search(name):
        return '背包客棧' if '背包' in name else '青年旅舍'
    if re.search('背包(客房|房|床位|型上下|客上下|客旅行客房)|單人床位', desc):
        return '背包房型'
    if DESCRIPTION.search(desc):
        return '青旅候選'
    if ENGLISH.search(en):
        return '青旅候選'
    return None

def build(doc, translation):
    eng = {p['HotelID']:p for p in translation['Hotels']}
    rows = {}
    for r in doc['Hotels']:
        addr = r.get('PostalAddress') or {}
        county, town = addr.get('City'), addr.get('Town')
        lat, lon = r.get('PositionLat'), r.get('PositionLon')
        lic = r.get('HotelLicenseNumber')
        if not all([county, town, lat, lon, lic, addr.get('StreetAddress')]):
            continue
        if r['ServiceStatus'] != 1 or county in ISLANDS or town in ISLANDS:
            continue
        if not (119.96 < lon < 122.03 and 21.88 < lat < 25.32):
            continue
        ident = r['HotelID'].removeprefix('Hotel_A15010000H_')
        name = clean(r['HotelName'])
        en_object = eng.get(r['HotelID'],{})
        en = clean(en_object.get('HotelName'))
        if en and (abs(en_object['PositionLon'] - lon) > .002 or abs(en_object['PositionLat'] - lat) > .002):
            en = ''
        group = kind(ident, name, en, clean(r['Description']))
        if not group or re.search('停業|歇業|暫停營業',name):
            continue
        if not re.fullmatch(r'\d{6}',ident) or ident in rows:
            raise ValueError('Unexpected ID: '+ident)
        phone = next((clean(t['Tel']) for t in r['Telephones'] if t.get('Tel')), '')
        features = set(clean(r['ServiceInfo']).split(','))
        parking = r.get('ParkingInfo') or ''
        tags = [v for k, v in DETAILS.items() if re.search(k, r.get('Description') or '')]
        if re.search('機車[1-9]', parking):
            tags.append('機車車位')
        # Omit implausible property counts, e.g. shared airport parking.
        if re.search(r'小客車[1-9][0-9]?輛', parking):
            tags.append('汽車車位')
        tags.extend(label for key,label in FEATURES.items() if key in features)
        row = {
            'id':'h'+ident, 'name':name, 'county':clean(county), 'town':clean(town),
            'street':clean(addr['StreetAddress']), 'lat':round(lat,6), 'lon':round(lon,6),
            'license':lic, 'phone':phone, 'kind':group,
            'tags':tags,
        }
        if ident in LOCATIONS:
            addr, x, y = LOCATIONS[ident]
            if not row['street'].startswith(addr):
                raise ValueError('Registered address changed, review '+ident)
            row.update(lon=x,lat=y)
        if ident in WEBSITES:
            row['url'] = WEBSITES[ident]
        if en and en != name and en not in ('無', '.', '-'):
            row['en'] = en
        rows[ident] = row
    return {'date': doc['UpdateTime'][:10], 'items':[rows[i] for i in sorted(rows)]}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('chinese', type=Path)
    parser.add_argument('english', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    data = build(read(args.chinese), read(args.english))
    items = data['items']
    print(data['date'], len(items), 'properties')
    print(Counter(r['county'] for r in items))
    print(Counter(r['kind'] for r in items))
    args.output.write_bytes(json.dumps(data,ensure_ascii=False,separators=(',',':')).encode())
