# 環島日和 · Appwrite 後端

GitHub Pages 負責地圖、行程編輯和匯出。只有使用者開啟雲端功能、開啟有效邀請或先前已啟用同步時才載入 Appwrite Web SDK。正式站使用新加坡區，公開的專案 ID 和端點在 `cloud-config.js`。網站不持有管理金鑰。

## 本機驗證

在儲存庫根目錄使用 PowerShell、Node.js 24、Python Playwright 執行。首次準備測試與建置工具。

```powershell
npm install --prefix .work/appwrite --save-exact --ignore-scripts --no-audit --no-fund appwrite@30.1.0 esbuild@0.28.2 ws@8.23.4
node tools/appwrite-build.mjs
node --test tests/*.test.mjs
node tools/cloud-preview.mjs
```

預覽網址為 [http://127.0.0.1:4188/](http://127.0.0.1:4188/)。預覽限此電腦，在兩個獨立瀏覽器或一般與無痕視窗使用 `owner@example.com` 和 `guest@example.com`，依畫面上的測試碼登入。此服務僅接受 `example.com` 測試信箱，不會寄信。關閉伺服器後清空記憶體中的測試資料。一般 8080 靜態預覽不會連到後端。

在另一個 PowerShell 視窗執行下列測試。測試使用真正的 Appwrite Web SDK、同一份共編邏輯和本機模擬的登入、資料表、函式及 Realtime 服務。不會向正式專案送出請求。各瀏覽器核心須已在本機安裝。projects.py 驗證專案首頁、分開儲存、邀請與登入後接續。cloud.py 驗證同步、衝突和移除成員。

```powershell
python tests/projects.py chromium
python tests/projects.py firefox
python tests/projects.py webkit
python tests/cloud.py chromium
python tests/cloud.py firefox
python tests/cloud.py webkit
```

## 正式設定

| 項目 | 設定 |
| --- | --- |
| 網站 | `gary1033.github.io` 的 `/taiwan-loop/`，公開設定只在此路徑啟用 |
| Authentication | Email OTP，預設寄信服務。驗證信箱後建立工作階段。保留供後端查證使用者的 JWT 功能 |
| TablesDB | 共用型 `loop`，三張表皆開啟 Row Security，表層權限為空。每表一個必填的 MediumText 欄位 `record`，以 JSON 儲存 |
| Function | `trip-sync`，Node 24，進入點 `main.mjs`，執行權限 `users/verified`，動態金鑰只有 `rows.read` 和 `rows.write`，不記錄請求內容 |
| 函式建置 | `npm ci --omit=dev --ignore-scripts --no-audit --no-fund`，以 `backend/package-lock.json` 鎖定版本 |

- `trips` 的行程主檔只授予建立者和已加入成員個別讀取權。`access` 記錄成員暱稱、擁有者及邀請期限，只由後端處理。`recent` 依帳號保存可開啟的行程順序，只供本人讀取。帳號信箱不進入這三張表。
- 所有寫入都經過函式。函式以 Appwrite 轉交的使用者 JWT 查證身分、確認信箱已驗證，再進行權限與版本檢查。一次交易更新成員、讀取授權及本人清單。受邀成員離開或遭移除時，其清單會更新。移除成員時同時撤銷現有邀請。一般分享連結和 PDF 無法拿來加入共編。
- 只有建立者可以從「我的專案」刪除雲端行程。伺服器會核對身分、兩份擁有者紀錄及使用者看到的版本號。若有新編輯則拒絕刪除，請重新檢視。成功時，同一筆交易會刪除 `trips` 與 `access` 兩列，並從全部成員的 `recent` 移除該 ID。受邀成員只能退出，退出不影響原行程。個人另存版本和已下載的備份不會一起刪除。
- 瀏覽器監聽目前行程的變更，離線草稿記錄原始版本，重連後先比對版本。同欄位的不同修改會要求使用者選擇。Realtime 連線中斷時，使用者正在看的行程會定期嘗試取得新版本。
- 地點清單或編碼格式若改動，請同時重建後端驗證資料與網站。`tools/appwrite-build.mjs` 將站點 ID 與類別和驗證程式打包進函式，只將 `main.mjs`、`package.json`、`package-lock.json` 放入 `.work/appwrite/deploy/`。函式原始碼、測試工具與登入資訊不會混在一起。
- Appwrite 控制台登入資料、專案管理設定與任何本機工作資料都不應提交。部署前先確認 CLI 連到正確專案。停止使用免費專案後，請留意[閒置暫停政策](https://appwrite.io/changelog/entry/2026-02-20-1)與[暫停後的資料保留期限](https://appwrite.io/changelog/entry/2026-06-29)。

## 更新函式

只有在要將新版本發布到已授權的專案時才需要這一步。先透過官方 Appwrite CLI 的 `login` 和 `init project` 在 `.work/appwrite` 連結現有專案，核對設定，不要建立重複專案。回根目錄重新建置並部署。此命令沿用既有函式的權限與建置命令。

```powershell
node tools/appwrite-build.mjs
appwrite functions create-deployment --function-id trip-sync --code .work/appwrite/deploy --entrypoint main.mjs --activate=true --config-file .work/appwrite/appwrite.config.json
appwrite functions list-deployments --function-id trip-sync --config-file .work/appwrite/appwrite.config.json
```

部署完成後確認目前版本為 `ready` 且已啟用。不可把僅供本機測試的 `tools/cloud-preview.mjs` 當成雲端函式部署。正式登入流程可參考 [Appwrite Email OTP](https://appwrite.io/docs/products/auth/email-otp)。
