"""Build the PDF-only Traditional Chinese face from Noto Sans CJK TC (SIL OFL).
Usage: python tools/bookfont.py path/to/NotoSansCJKtc-VF.ttf
"""
from pathlib import Path
import sys
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = Path(__file__).resolve().parent.parent
files = [*root.glob('*.js'), *root.joinpath('assets').glob('*.json')]
text = ''.join(path.read_text(encoding='utf-8') for path in files)
text += '台灣環島旅行手冊每日行程總覽路線示意圖地圖緩衝用餐抵達停留警示尚未指定日期過夜' \
        '時間開啟網頁重新匯入編輯附近住宿地點已選資訊發車交通方式等候遲到晚到' \
        '動線圖簡圖日期總距離公里目標合計搭乘全天搭配續頁預估網站另存版本' \
        '準時除外約計不含塞車停車排隊向業者確認入住營業公休導航查詢僅供參考' \
        ' ←→↗◎★、。〇市場專屬車班請預留機動提前未定頁碼海峽太平洋圖資來源編號'
font = TTFont(sys.argv[1], recalcTimestamp=False)
chars = {ord(c) for c in text if c.isprintable()} | set(range(32, 127)) | {0x3000}
missing = chars - set(font.getBestCmap())
print('Missing code points:', ' '.join(hex(n) + chr(n) for n in sorted(missing)))
options = subset.Options()
options.layout_features = []
options.hinting = False
options.drop_tables += ['vhea', 'vmtx', 'VORG', 'GDEF', 'GSUB', 'GPOS', 'BASE']
options.name_IDs += [13, 14]
subsetter = subset.Subsetter(options=options)
subsetter.populate(unicodes=chars)
subsetter.subset(font)
instantiateVariableFont(font, {'wght': 500}, inplace=True)
names = font['name']
for entry in names.names:
    value = {1: 'Loop TC', 2: 'Medium', 3: 'LoopTC-Medium', 4: 'Loop TC Medium',
             6: 'LoopTC-Medium', 16: 'Loop TC', 17: 'Medium'}.get(entry.nameID)
    if value:
        entry.string = value.encode(entry.getEncoding())
target = root / 'vendor/pdf/LoopTC.ttf'
font.save(target)
print('PDF glyph coverage', len(font.getBestCmap()), 'characters', target.stat().st_size, 'bytes')
