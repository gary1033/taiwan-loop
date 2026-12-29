# 旅行手冊元件

下列檔案隨本站提供，瀏覽器在匯出時才載入。專案不需要雲端 PDF 服務。

- `pdf-lib.js` 取自 [pdf-lib 1.17.1](https://www.npmjs.com/package/pdf-lib/v/1.17.1) 的 `dist/pdf-lib.esm.min.js`，僅移除指向未附帶來源映射檔的末行註解。[MIT 授權](pdf-lib-LICENSE.md)與[文件](https://pdf-lib.js.org/docs/api/classes/pdfdocument)。
- `fontkit.js` 取自 [@pdf-lib/fontkit 1.1.1](https://www.npmjs.com/package/@pdf-lib/fontkit/v/1.1.1) 的 `dist/fontkit.umd.min.js`。[pdf-lib 版本](https://github.com/Hopding/fontkit)和 [fontkit 上游](https://github.com/foliojs/fontkit)採 [MIT 授權](fontkit-LICENSE.txt)。
- 套件所用的其他元件包括 [@pdf-lib/standard-fonts](standard-fonts-LICENSE.md)、[@pdf-lib/upng](upng-LICENSE.txt)、[pako](pako-LICENSE.txt) 和 [tslib](tslib-LICENSE.txt)。
- `LoopTC.ttf` 是 [Noto Sans CJK TC](https://github.com/notofonts/noto-cjk/tree/main/Sans) 的繁體中文字型子集，原始字型著作權為 Adobe 2014–2021，依 [SIL Open Font License 1.1](OFL.txt) 散布。修改版使用 Loop TC Medium 名稱，固定字重 500，僅保留網站需要的字元，移除提示與部分排版表。隨 PDF 嵌入相同的字型檔，避免再次裁切字型造成缺字。

## 重新建立字型

在專案根目錄使用已安裝 fonttools 的 Python 環境。以下 PowerShell 指令從 [Noto CJK 原始碼庫](https://github.com/notofonts/noto-cjk) 下載繁中可變字型並確認版本。若上游更換檔案，請先核對新版本和授權。

```powershell
New-Item -ItemType Directory -Force .work/fontsrc
$source = '.work/fontsrc/NotoSansCJKtc-VF.ttf'
Invoke-WebRequest -Uri 'https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/Variable/TTF/NotoSansCJKtc-VF.ttf' -OutFile $source
if ((Get-FileHash -LiteralPath $source).Hash -ne '6B40DD16CF1B73B5A7A0ED2472D641B60E3E85E87211ABD20009F67D841425DA') { throw '請核對字型版本' }
python tools/bookfont.py $source
```

字元來源為根目錄 JavaScript 和 `assets` 的第一層 JSON。`pdf-layout.js` 會將原始字型不支援的 `ˍ`、`≒`、`✨` 分別轉為 `_`、`約`、`★`，並將相容漢字 `金` 正規化為 `金`。更換資料後請檢查新增字元並實際渲染測試。
