"""Extract a compact searchable index of public attractions on Taiwan's main island.
PowerShell: python tools/catalog.py .work/route/scenic.zip assets/catalog.json
Source: 交通部觀光署 2026 景點－觀光資訊資料庫 V2.1 (https://data.gov.tw/dataset/7777).
License: Open Government Data License v1.0 (https://data.gov.tw/license).
"""
from pathlib import Path
import argparse
import html
import json
import re
import zipfile

# Disconnected islands, a sandbar, and a river record whose Dec 2026 point was offshore.
EXCLUDE = {'基隆嶼', '龜山島', '外傘頂洲沙灘', '鹿港溪'}
CLOSED = re.compile(r'暫停開放|暫不開放|暫時關閉|整修中|封閉|休館中|停止營業|歇業|停止開放|停業中|維修中|修繕中')
NOT_MAINLAND = {'澎湖縣', '連江縣', '金門縣', '綠島鄉', '蘭嶼鄉', '琉球鄉'}
# Prefer the complete street address, description or a second matching official
# record where the 2026 export has a different township in its Town field.
TOWNS = {
    '345040000g_000018':'瑞穗鄉', '376440000a_000595':'關西鎮',
    '376470000a_000036':'埔鹽鄉', '376470000a_000060':'竹塘鄉',
    '376470000a_000409':'埔鹽鄉', '376470000a_000414':'埔鹽鄉',
    '376470000a_000453':'福興鄉', '376470000a_000519':'埔鹽鄉',
    '376470000a_000564':'二林鎮', '376490000a_000117':'四湖鄉',
    'a13020000g_000004':'埔里鎮', 'a13020000g_000032':'香山區',
    'a15010400h_000471':'牡丹鄉', 'a15010600h_000156':'魚池鄉',
}


def extract(data):
    result = []
    ids = set()
    for record in data['Attractions']:
        if record.get('ServiceStatus') != 1 or record.get('IsPublicAccess') != 1:
            continue
        address = record.get('PostalAddress') or {}
        city = address.get('City') or ''
        town = address.get('Town') or ''
        if not city or not town or city in NOT_MAINLAND or town in NOT_MAINLAND:
            continue
        name = ' '.join(record['AttractionName'].split()).replace('臺', '台')
        if not name or name in EXCLUDE or CLOSED.search(name):
            continue
        if CLOSED.match((record.get('ServiceTimeInfo') or '').strip()):
            continue
        lon, lat = record.get('PositionLon'), record.get('PositionLat')
        if not lon or not lat or not (119.96 < lon < 122.03 and 21.88 < lat < 25.32):
            continue
        key = record['AttractionID'].removeprefix('Attraction_').lower()
        if not re.fullmatch(r'[a-z0-9]+_[a-z0-9]+', key) or key in ids:
            raise ValueError(f'Invalid or duplicate attraction ID {key}')
        ids.add(key)
        town=TOWNS.get(key,town)
        if key == 'a13020000g_000068':
            # Same museum and street as 376420000a_000023 in Su'ao, not Yilan City.
            lon,lat=121.82917,24.61456
        if key == '376470000a_000564':
            name='二林和平公園'
        # Keep the original five columns first so existing point IDs and links survive.
        result.append([key, name, (city + town).replace('臺', '台'), round(lon, 5), round(lat, 5),
                       record['AttractionClasses']])
    return result


def detail_files(data, rows, folder):
    """Only fetch the relevant county when a visitor opens a place card."""
    def plain(s):
        return ' '.join(re.sub('<[^>]+>', ' ', html.unescape(s or '')).split())
    def short(s, maximum):
        if len(s) <= maximum:
            return s
        end = max(s.rfind(mark, 0, maximum) for mark in '。！？')
        return s[:end+1] if end >= 30 else s[:maximum].rstrip('，、') + '…'

    details = {}
    selected = {r[0] for r in rows}
    for r in data['Attractions']:
        key = r['AttractionID'].removeprefix('Attraction_').lower()
        if key not in selected:
            continue
        addr = r['PostalAddress']
        desc = plain(r['Description'])
        # Remove standalone links, e-mails and unusual runs of punctuation.
        desc = re.sub(r'https?://\S+|[\w.+-]+@[\w.-]+', '', desc)
        desc = re.sub(r'[-=_★☆*]{3,}', ' ', desc).strip()
        desc = re.sub(r'【(?:評鑑|優良)有效期間[^】]+】\s*', '', desc).strip()
        street=plain(addr.get('StreetAddress')).replace('臺','台')
        if street in ('無', '無資料','-'):
            street=''
        obj = {'about': short(desc, 140), 'street': street}
        hours = plain(r['ServiceTimeInfo'])
        if hours and len(hours) <= 130 and hours not in ['無', '無資料', '-']:
            obj['hours'] = hours
        details.setdefault(addr['City'].replace('臺','台'), {})[key] = obj
    folder.mkdir(exist_ok=True)
    for county, obj in details.items():
        (folder / (county+'.json')).write_bytes(json.dumps(obj,ensure_ascii=False,separators=(',',':')).encode())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    with zipfile.ZipFile(args.archive) as archive:
        filename = next(f for f in archive.namelist() if f.split('/')[-1] == 'AttractionList.json')
        data = json.loads(archive.read(filename).decode('utf-8-sig'))
    rows = extract(data)
    for term in ('台北101', '日月潭', '墾丁', '阿里山', '九份老街'):
        assert any(term in r[1] for r in rows), f'No result for {term}'
    args.output.write_bytes(json.dumps(rows, ensure_ascii=False, separators=(',', ':')).encode('utf-8'))
    detail_files(data, rows, args.output.parent / 'guide')
    print(data['UpdateTime'], len(data['Attractions']), '=>', len(rows), 'places,', args.output.stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
