# 環島日和

[打開台灣五天環島地圖](https://gary1033.github.io/taiwan-loop/)

![台灣東海岸公路封面](assets/hero.png)

用 5 天 4 夜繞台灣一圈，也可以規劃一段單程旅行。開啟「行程設定」，選出發地、終點、方向、主要交通方式和日期。預設從台北開車順時針出發，經花蓮、台東、高雄、台中回台北。

## 安排行程

- **選路線**　在 17 個出發地之間選擇。終點選「回到出發地」會繞行一圈，另選城市則沿指定方向走到目的地。五天都會排入活動，短程可連住同一地。
- **改景點**　點地圖上的日期、路線或行程列查看細節。搜尋縣市、鄉鎮、景點、車站，能新增、調序、移除或換天。每一天最多 12 個中途站。
- **改住宿與交通**　前四天可以更換住宿參考點，隔天自動接續。交通方式可以按天混搭。更改全程起訖、方向或主要交通方式會重排五天，可以復原上一次修改。
- **看導航**　實線為汽車範例路線，虛線為推估。點單站可以查看地點，每天有 Google 地圖路線連結。每段至多三個中途點，火車按站分段。Google 地圖可能依裝置、運具支援度及路況另排路線，請確認顯示的車種和站序。
- **儲存與分享**　個人行程與清單保存在目前瀏覽器的 localStorage。分享連結將日期、交通方式及站點 ID 編入網址片段，任何拿到連結的人都能讀取，請留意隱私。開啟分享副本後，編輯只更新當前網址，請再次複製連結保留新版本。分享不含行前清單，也不會同步後續改動。網站沒有帳號或行程資料庫。

## 路線估算

預設汽車行程共約 968 公里，數字為各日四捨五入後加總。地圖顏色對應天數，數字圖釘為當日抵達點，旗幟為出發地。照片只作區域示意。

| 交通方式 | 資料與算法 |
| --- | --- |
| 汽車 | 20 個範例站相鄰路段取自 OSRM 雙向路線快照，使用路網里程、車程和簡化線條。其他路段以示意里程及每小時 50 公里估算。 |
| 機車 | 沿途地點及公路走向示意，每小時 33 公里。沒有檢核排氣量、隧道或各路段機車通行權。 |
| 自行車 | 以每小時 15 公里估算，未計坡度、風勢或路權。五天騎完一圈的強度很高，建議縮短距離或搭配火車。 |
| 火車 | 沿台鐵西部山線、北迴、花東及南迴線站序連線，以較短路徑的折線長度乘 1.045、每小時 65 公里估算。非車站的停靠點另估接駁，接駁距離約為折線的 1.2 倍，每小時 27 公里。 |

示意公路距離使用地理折線長度乘 1.13，直接連接的短程乘 1.24。這些倍率與速度都是行程分配假設。每日公里取整、移動時間取到最接近的 5 分鐘，未計入休息、用餐、停留、塞車和候車。手動新增景點後可依實際位置調整順序。

本圖無即時路況、車班或營業時間，點位可能在周邊道路或景區中心。行前請核對[公路局路況](https://168.thb.gov.tw/thb168)、[台鐵班次](https://tip.railway.gov.tw/tra-tip-web/tip/tip001/tip112/querybytime)和[天氣](https://www.cwa.gov.tw/V8/C/W/County/index.html)。三仙台範例僅在岸邊遠眺，開放情形見[東部海岸國家風景區公告](https://www.eastcoast-nsa.gov.tw/zh-tw/attractions/detail/211/)。

## 開發與驗證

網站以原生 HTML、CSS、JavaScript 和 Leaflet 製作，GIS 資料與相依套件均隨站提供。GitHub Pages 由 main 分支根目錄發佈，不需要設定 API 金鑰。使用 PowerShell 在根目錄啟動靜態伺服器。

```powershell
python -m http.server 8080 --bind 127.0.0.1
```

開啟 [localhost:8080](http://127.0.0.1:8080/)。可在另一個 PowerShell 視窗執行排程測試（Node.js 24）與桌機、手機版互動測試（Python Playwright 與 Chromium）。

```powershell
node --test tests/planner.test.mjs
python tests/browser.py http://127.0.0.1:8080/
```

地形可在空白的 `.work/terrain` 目錄內執行 `python ../../tools/dem.py` 取得高程格網，再從專案根目錄執行 `python tools/relief.py` 生成 WebP。這兩步使用 requests、numpy、Pillow 和 scipy。景點索引可用 `python tools/catalog.py 下載的景點壓縮檔.zip assets/catalog.json` 更新，更新後請重跑測試確認引用的地點仍存在。

## 地圖與資料來源

- 交通部觀光署（2026）[景點－觀光資訊資料庫](https://data.gov.tw/dataset/7777)，觀光資料標準 V2.1，資料日期 2026-12-26。篩選本島開放景點及所需欄位，調整字形與座標精度，保留 5,265 筆供本機搜尋。範例點位另參照管理單位及周邊道路。
- 國營臺灣鐵路股份有限公司（2026）[臺鐵車站基本資料集](https://data.gov.tw/dataset/33425)。篩選及排列 195 個沿線位置，枋野只作繪圖。上述兩項開放資料依[政府資料開放授權條款第 1 版](https://data.gov.tw/license)公開釋出，使用者遵守條款即可利用。
- 公路及範例站點周邊道路資料 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，依 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供。2026-12-29 透過 [OSRM](https://project-osrm.org/) 估算雙向相鄰汽車路段，`assets/roads.json` 提供對應資料。可以[協助修正地圖](https://www.openstreetmap.org/fixthemap)。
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
