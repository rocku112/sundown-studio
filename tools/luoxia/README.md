# 落霞千頁 · SunDown Studio 文件工具

純本機（不上傳伺服器）的 PDF／圖片工具套件，12 個工具，部署於 GitHub Pages。

## 結構

單一 HTML 進入點 + 外部 JS/CSS（無 build step，`<script src>` / `<link>` 直接載入，GitHub Pages 直接服務）。

```
index.html            進入點：landing page + 各工具面板 HTML + 小膠水腳本
css/
  app.css             App 主樣式
  landing.css         首頁樣式
js/
  core.js             共用 helper（switchTab/toast/dlBlob/parsePageRange/ensurePdfLib…）
                      + 工具 1–6：PDF→JPG、HEIC、圖片壓縮、尺寸調整、PDF 合併拆分、PDF 壓縮
  photo.js            HEIC 解碼、拍攝時間／地點（EXIF）讀出再寫回 JPG
  tool-mix.js         工具 7：混合合併 PDF（prefix mx）
  tool-pageman.js     工具 8：PDF 頁面管理（prefix pm）
  tool-watermark.js   工具 9：PDF 浮水印（prefix wm）
  tool-annotate.js    工具 10：標註/簽名/圖章/改字（prefix an）
  tool-officeimg.js   工具 11：Office 取圖（prefix of）
  tool-redact.js      工具 12：個資遮蔽（prefix rd）
  folder.js           整個資料夾（見下）
  app.js              launchTool、hash routing、鍵盤快捷鍵、CHAIN_MAP/showChain、範例載入
test.html             自動化測試頁（見下）
test-suite.js         測試案例
```

**載入順序很重要**：`core.js` 先，再來 `photo.js`，各 `tool-*.js`，`folder.js`，最後 `app.js`。都是 classic script，依文件順序執行、共用全域作用域（top-level `const`/`let` 跨檔可用、`function` 宣告掛在 window）。改動時保持 `<script src>` 在原位即可維持既有行為。

外部相依：**已自架於 `vendor/`**（不依賴 CDN，離線/CDN 故障也能用）——pdf.js 3.11（含 pdf.worker）、jszip、FileSaver、lucide、pdf-lib 1.17（`ensurePdfLib()` 懶載入）、heic2any（遇到 HEIC 才載入）、`cmaps/`＋`standard_fonts/`（pdf.js 顯示未內嵌字型的中文 PDF 必需，缺了整頁空白；版本要跟 pdf.js 一致）。不使用任何 CDN 程式。更新版本＝換掉 `vendor/` 對應檔＋改引用的版本字串。唯一仍走外部的是 Google Fonts CSS（純字型，被擋時自動退回系統字型，不影響功能）。

## 整個資料夾（js/folder.js）

用瀏覽器的 File System Access API，只有電腦版 Chrome／Edge 有按鈕；其他瀏覽器把資料夾拖進來會改成加進清單。規則：

- 原檔只讀不寫，已經存在的檔案不覆蓋、不刪除。
- 換格式的（PDF→JPG、HEIC、Office 取圖）存在原檔旁邊。已經有結果、而且比原檔新的就略過；勾「重新轉」才再做一次，檔名加 (2)。
- 同格式的（圖片壓縮、尺寸調整、PDF 壓縮、浮水印）存到所選資料夾裡新開的「圖片壓縮後」等資料夾（`FB_OUT`），子資料夾照原樣。再跑一次開 (2)。這些資料夾掃描時會跳過。
- 合併、混合合併是把整個資料夾依檔名排好加進清單（`FB_ADD`）。
- 頁面管理、標註、個資遮蔽、拆分刻意不做整批。

每個工具「做一個檔案」的函式（`pdfPlan`/`pdfDraw`、`hOne`、`cpOne`、`rzOne`、`pcOne`、`wmStamp`、`ofExtract`）由清單模式和資料夾模式共用，改行為只要改一處。新增工具要支援資料夾，在 `FB` 加一筆。

## 測試

直接用瀏覽器開 `test.html`（需經 http，非 file://；本機可 `python -m http.server` 後開 `/tools/luoxia/test.html`）。它會在隱藏 iframe 載入真實 `index.html`，把 `test-suite.js` 注入其作用域執行，顯示 PASS/FAIL 表。其中 `folder:` 開頭的案例會在瀏覽器給這個網站的私有空間（OPFS）建一個真的測試資料夾，跑完就刪，不碰使用者的檔案。涵蓋：分頁切換、頁碼解析、頁面管理/浮水印/標註/混合合併的匯出（頁數、旋轉、嵌圖）、改字偵測與還原、縮放數學、字體偵測、壓縮/縮放邏輯邊界。

注意：pdf.js 的 `page.render()` 畫到 canvas 在某些無頭環境會 hang，因此測試以 stub（如 `pmThumbFor`）或直接設定狀態的方式避開實際渲染，只驗證資料邏輯與 pdf-lib 匯出。

## SEO：每工具獨立頁面 + 英文版

除了 SPA 進入點 `index.html`（中文首頁，工具卡為 `<a href>` 連到各工具頁），另有**每個工具的獨立可索引頁**：
- 中文：`pdf-to-jpg.html`、`heic-to-jpg.html`…（同層）
- 英文：`en/pdf-to-jpg.html`…（`en/` 子資料夾，相對路徑用 `../`，`window.SD_VENDOR='../vendor/'` 讓 core.js 的 vendor 路徑正確）

每頁有專屬 `<title>`／meta description／`<h1>`（面板標題）＋頁尾介紹（`.sd-seo` 區塊，SEO 內容，放在 `<!--seo-->`；語言切換放在 `<!--lang-->`）／canonical／hreflang(zh-Hant↔en↔x-default)，並用 `window.SD_TOOL='<tab>'` 於載入時直接開啟該工具（app.js 末尾的 hook）。`sitemap.xml` 列出全部頁面。

**這些頁由 `gen-pages.js` 從 `index.html` 產生**（工具中英文文案在腳本內的 `TOOLS` 設定）。改了 index.html 結構或文案後，重跑：
```
cd tools/luoxia && node gen-en-index.js && node gen-pages.js
```
會覆寫 22 個工具頁（英文工具頁會沿用 `en/index.html` 的英文首頁，所以要先跑 gen-en-index.js）。**英文首頁** `en/index.html` 另由 `gen-en-index.js` 產生（landing 文案的中→英對照表在腳本內；只翻 landing，App UI 仍為中文＝已知限制）。改 index.html landing 後重跑 `node gen-en-index.js`。改 slug/新增工具時，記得同步更新 `sitemap.xml`。

## 新增工具時要同步的地方

`switchTab` valid 陣列、hash 路由 valid、`TAB_KEYS`、Enter `btnMap`、Escape `clrMap`、`CHAIN_MAP`、`showChain` bannerId、首頁 `.tc` 卡片（英文對照在 gen-en-index.js）、og:description 的「十二種」。

## 版面

1100px 以上左側工具列＋右側設定欄；901–1099px 頂列＋「換工具」選單；900px 以下設定欄收到底部，按「設定」展開。所有樣式都在 `css/app.css`、`css/landing.css`，HTML 不放內嵌樣式（JS 會切換的 display 除外）。
