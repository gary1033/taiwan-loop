# 環島日和

[打開台灣五天環島地圖](https://gary1033.github.io/taiwan-loop/)

![台灣東海岸公路封面](assets/hero.png)

用 5 天 4 夜繞台灣一圈，也可以規劃一段單程旅行。從地圖挑選沿途景點，找晚上落腳的青年旅舍，再把路線分享給旅伴。預設從台北開車順時針出發，經花蓮、台東、高雄、台中回台北。

## 安排行程

1. **選路線**　在「行程設定」選擇 17 個出發地之一、方向、交通方式及日期。終點選「回到出發地」會繞行一圈，另選城市則沿指定方向走到目的地。每日可以另選運具。改全程起訖、方向或主要交通方式會重排五天並清除自訂站點與住宿，可復原上一步。只改日期會保留地點。
2. **挑選景點**　切換天數，按「沿途」或指定某一站。也能從本島 19 個縣市挑鄉鎮、主題，搜尋夜市、登山步道或車站。共整理 5,339 個可選地點，包含車站。地圖 A 至 F 對應本頁清單，點圖釘或名稱看介紹，按「加入」排進當天。每一天最多 12 個中途站，可調序、移除或換天。
3. **挑選青年旅舍**　切換第 1 至 4 晚，查看抵達點附近的住宿。可先收藏、比較，再按「選入」。選好後會保留當天最後一個景點，隔天從旅宿出發。想改住宿區域，可先在前四天的行程按「更換抵達點」。
4. **核對四晚住宿**　在總覽按「住宿」查看四晚，能手填當晚總金額、勾選已自行訂妥。合計只加總有填金額的晚數。網站不查即時空床、不接受預訂或付款。請利用電話、旅宿網或官網確認床位、房價及入住時間。
5. **看導航**　實線為汽車範例路線，虛線為推估。每天有 Google 地圖路線連結，每段至多三個中途點，火車按站分段。Google 地圖可能依裝置、運具支援度及路況另排路線，請確認顯示的車種和站序。

## 找景點與住宿

- 沿途推薦取當天各站直線 12 公里內的地點，輪流列出各站候選。指定單站看 15 公里內，找旅宿預設看抵達點 20 公里內。若附近找不到符合條件的旅宿，會另標示 40 公里內最近的至多三間。直接在預設範圍輸入關鍵字可搜全台本島，也可指定縣市縮小範圍。
- 新景點會插到增加直線距離最少的位置，保留其他站的順序。估計多繞超過 45 公里時會先詢問。更換既選旅宿或旅宿距抵達點逾 15 公里時也會提醒。直線距離無法反映河流、高山或步行出入口。
- 「房型與設施」可以複選，結果須符合全部條件。「近台鐵站」表示與收錄的沿線台鐵站直線距離在 1 公里內。最近的站不一定是最適合上下車的站。未標示的設施代表資料不足。
- 本版涵蓋 17 個縣市，共 195 間青年旅舍、背包客棧、含背包房型的旅宿、膠囊旅宿與其他候選。以登記名稱、介紹、英文資料和房型線索篩選，分類供搜尋使用，部分旅宿僅有少數房型適用。新竹市、縣尚未收錄，可改到[台灣旅宿網](https://www.taiwanstay.net.tw/TSA/web_page/TSA020100.jsp)查詢。旅宿登記房價不等同單床費用，請以實際報價為準。

## 儲存與分享

- 個人行程、收藏、行前清單、金額及訂房註記存於目前瀏覽器的 `localStorage`。金額與註記依旅宿和入住日期分開。尚未選日期時依第幾晚暫存，選定日期後需重新填寫。清除網站資料或結束私密瀏覽可能遺失紀錄。
- 分享連結將日期、交通方式、景點和旅宿 ID 編入網址片段，任何拿到連結的人都能讀取。收藏、行前清單、金額及訂房註記不隨連結分享。開啟分享副本後，編輯只更新當前網址，請另存新連結保留修改。舊版行程仍可讀取。網站沒有帳號或行程資料庫。
- 地形、街區概圖與查詢資料由本站提供。手動切到「街道圖」才會向 OpenStreetMap 要求可見區域圖磚，依[圖磚政策](https://operations.osmfoundation.org/policies/tiles/)使用。點開外部地圖或旅宿相關連結會前往對應服務。

## 路線估算

預設汽車行程共約 968 公里，數字為各日四捨五入後加總。地圖顏色對應天數，數字圖釘為當日抵達點，旗幟為出發地。照片只作區域示意。

| 交通方式 | 資料與算法 |
| --- | --- |
| 汽車 | 20 個範例站相鄰路段取自 OSRM 雙向路線快照，使用路網里程、車程和簡化線條。其他路段以示意里程及每小時 50 公里估算。 |
| 機車 | 沿途地點及公路走向示意，每小時 33 公里。沒有檢核排氣量、隧道或各路段機車通行權。 |
| 自行車 | 以每小時 15 公里估算，未計坡度、風勢或路權。五天騎完一圈的強度很高，建議縮短距離或搭配火車。 |
| 火車 | 沿台鐵西部山線、北迴、花東及南迴線站序連線，以較短路徑的折線長度乘 1.045、每小時 65 公里估算。非車站的停靠點另估接駁，接駁距離約為折線的 1.2 倍，每小時 27 公里。 |

示意公路距離使用地理折線長度乘 1.13，直接連接的短程乘 1.24。住在原抵達點 12 公里內、離隔天汽車範例線 8 公里內時，用一小段虛線接回範例公路，按剩餘折線比例估算車程。這些倍率與速度都是行程分配假設。每日公里取整、移動時間取到最接近的 5 分鐘，未計入休息、用餐、停留、塞車和候車。手動新增景點後可依實際位置調整順序。

本圖無即時路況、車班或營業時間，點位可能在周邊道路或景區中心。行前請核對[公路局路況](https://168.thb.gov.tw/thb168)、[台鐵班次](https://tip.railway.gov.tw/tra-tip-web/tip/tip001/tip112/querybytime)和[天氣](https://www.cwa.gov.tw/V8/C/W/County/index.html)。三仙台範例僅在岸邊遠眺，開放情形見[東部海岸國家風景區公告](https://www.eastcoast-nsa.gov.tw/zh-tw/attractions/detail/211/)。

## 開發與驗證

網站以原生 HTML、CSS、JavaScript 和 Leaflet 製作，GIS 資料與相依套件均隨站提供。GitHub Pages 由 main 分支根目錄發佈，不需要設定 API 金鑰。使用 PowerShell 在根目錄啟動靜態伺服器。

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

開啟 [localhost:8080](http://127.0.0.1:8080/)。可在另一個 PowerShell 視窗執行排程測試（Node.js 24）與桌機、手機版互動測試（Python Playwright 與 Chromium）。

```powershell
node --test tests/*.test.mjs
python tests/browser.py http://127.0.0.1:8080/
python tests/explore.py http://127.0.0.1:8080/
```

測試涵蓋出發地、終點、方向及運具的 2,448 種組合，也會檢查四晚接續、原有分享連結、景點篩選、旅宿距離及金額隱私。互動測試使用 Chromium，開啟外部街道圖時由本機模擬圖磚回應，不會發送訂房要求。

### 更新圖資與索引

資料檔已隨站提供，只需在更新資料時執行下列步驟。準備觀光署 V2.1 景點中文與旅館民宿中英文 ZIP 檔，並將 Geofabrik 台灣套件 `taiwan-latest-free.gpkg.zip` 解壓出 GeoPackage。以下以專案根目錄執行為例。需要 Python 3.10 以上，生成街區概圖另需 Shapely 2。

```powershell
python tools/catalog.py .work/Attraction-json.zip assets/catalog.json
python tools/hostels.py .work/Hotel-zh.zip .work/Hotel-en.zip assets/hostels.json
python tools/districts.py .work/taiwan.gpkg assets/districts
```

景點介紹會按縣市輸出到 `assets/guide`。更新時請核對既有 ID、旅宿官網、資料修正清單與例外座標，再重跑測試。地形可在空白的 `.work/terrain` 目錄內執行 `python ../../tools/dem.py` 取得高程格網，再從專案根目錄執行 `python tools/relief.py` 生成 WebP。這兩步使用 requests、numpy、Pillow 和 scipy。

## 地圖與資料來源

- 交通部觀光署（2026）[景點－觀光資訊資料庫](https://data.gov.tw/dataset/7777)，觀光資料標準 V2.1，資料日期 2026-12-26。篩選本島 5,265 筆，整理分類、地點、簡介和開放時間。補充 14 個常訪地點，來源見 [extra.json](assets/extra.json)。合併同地點的重複項目，保留少數位置待確認的 ID 以讀取舊連結。
- 交通部觀光署（2026）[旅館民宿中文資料](https://data.gov.tw/dataset/7780)及[英文資料](https://data.gov.tw/dataset/73280)，資料日期 2026-12-29。彙整旅宿名稱、登記編號、地址、電話與設施，連至對應的台灣旅宿網介紹頁。部分座標另核對[臺北市門牌資料](https://data.taipei/dataset/detail?id=b7c8e724-1e98-45ee-a0bd-f3840623ed97)與[新北市觀光旅遊網](https://newtaipei.travel/zh-tw/accommodation/detail/302717)。
- 國營臺灣鐵路股份有限公司（2026）[臺鐵車站基本資料集](https://data.gov.tw/dataset/33425)。篩選及排列 195 個沿線位置，枋野只作繪圖。上述政府開放資料依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)公開釋出，使用者遵守條款即可利用。
- 街區概圖、公路、補充景點及部分修正座標採用 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，對應衍生資料依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。街區資料取自 [Geofabrik Taiwan](https://download.geofabrik.de/asia/taiwan.html) 2026-12-28 UTC 快照，簡化後分區存放於 [assets/districts](assets/districts)。補充點位與修正見 [extra.json](assets/extra.json) 與 [planner.js](planner.js) 的 `correctedLocations`。2026-12-29 透過 [OSRM](https://project-osrm.org/) 估算雙向相鄰汽車路段，見 [roads.json](assets/roads.json)。可以[協助修正地圖](https://www.openstreetmap.org/fixthemap)。
- 地形取自 [Mapzen Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（2026-12-29），參見[來源與署名說明](https://github.com/tilezen/joerd/blob/master/docs/attribution.md)。SRTM and GMTED2010 data courtesy of the U.S. Geological Survey. ETOPO1: National Centers for Environmental Information, NESDIS, NOAA, U.S. Department of Commerce. 本站裁切、拼接及陰影著色，海上波紋為裝飾，不表示水深。
- [Leaflet 1.9.4](vendor/leaflet/LICENSE) 與 [Lucide 0.468.0](vendor/lucide/LICENSE) 各依原授權使用。海岸公路封面以內建 ImageGen 生成，[封面提示詞](tools/cover.md)。

## 景點照片

本站採用 Wikimedia Commons 提供的縮圖。照片各自沿用下列授權，頁面可能依顯示比例裁切畫面。

| 地點 | 作品及來源 | 作者 | 授權 |
| --- | --- | --- | --- |
| 花蓮清水斷崖 | [Qingshui Cliffs](https://commons.wikimedia.org/wiki/File:Qingshui_Cliffs.jpg) | Andrewhaimerl | [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| 台東三仙台八拱橋 | [Sansiantai Bridge, Chenggong](https://commons.wikimedia.org/wiki/File:Sansiantai_Bridge,_Chenggong.jpg) | Mark Kao | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| 高雄市景 | [2018 Kaohsiung, Taiwan Skyline](https://commons.wikimedia.org/wiki/File:2018_Kaohsiung,_Taiwan_Skyline.jpg) | 季霖 李 | [CC BY-SA 2.0](https://creativecommons.org/licenses/by-sa/2.0/) |
| 台中高美濕地 | [Sunset of Gaomei Wetland](https://commons.wikimedia.org/wiki/File:Sunset_of_Gaomei_Wetland.JPG) | 阿爾特斯 | [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/) |
| 台北 101 | [Dusk descends on Taipei's Skyline](https://commons.wikimedia.org/wiki/File:Taipei_skyline_at_dusk.jpg) | Debjyoti Bardhan | [CC BY 2.0](https://creativecommons.org/licenses/by/2.0/) |
