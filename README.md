# LOC 判車助手 PWA (LightsOUT Racing Club)

將桌面版 **LOC Program (`steward_helper.py`)** 的「判車助手 / CCTV 事件即時記錄工具」完整移植並優化為手機可用的 **PWA (Progressive Web App)**。

## 主要功能

- **⚡ 單手極速記錄**：內建 5 個官方預設違規按鈕（起步違規、碰撞、危險駕駛、無視旗號、超越賽道範圍）+ 自訂事件與常用違規快選。
- **🏁 一鍵快捷彎道格 (`T1`–`T12` / 最多可設 `T20`)**：點一下即可鎖定彎道，預設 `T1`，記錄後自動還原，並保留手動輸入（如 `Pit`、`T15`）。
- **🕒 即時時鐘 / 手動鎖定**：平時自動抓取精準 `HH:MM:SS` 即時時間；點擊時間欄即可鎖定為手動時間，方便事後翻查 CCTV 補記。
- **🏎️ 車號快輸入**：留空自動記錄為 `N/A`，支援 `,` / `/` 快捷鍵輸入多車事故（如 `12, 24`），記錄後自動清空還原。
- **✏️ 點擊卡片即時補編輯 & 撤銷 (Undo)**：賽道現場先一鍵按事件搶時間戳，事後點卡片補填車號與備註；誤按可於 5 秒內一鍵撤銷。
- **☀️ 日間高亮 / 🌙 夜間賽道模式**：一鍵切換主題，烈日戶外賽道與室內監控室都清晰易讀。
- **📊 100% 相容桌面版導出格式**：
  - **導出 CSV (Excel)**：UTF-8 BOM (`CCTV_Log_YYYYMMDD.csv`)，欄位與桌面版完全一致，Excel 直接開啟不亂碼。
  - **📤 分享 / 複製摘要**：手機上可直接呼叫系統分享傳送到 WhatsApp / WeChat / Line 群組。
  - **🔄 桌面版 JSON 同步**：可匯入桌面版 `loc_autosave_state.json`，自動同步配重表的組別選單及事件記錄。
- **📶 完全離線運作 (Offline-First PWA)**：採用 Service Worker 快取與 `localStorage` 自動存檔，賽道無訊號也能照常記錄。

---

## 如何在手機上使用並安裝為 App？

### 方法一：免費部署到線上（最推薦，隨時隨地 4G/5G 打開）
本專案為純靜態網頁（HTML/CSS/JS），零後端依賴，直接把整個 `loc-steward-pwa` 資料夾拖曳上傳至以下任一免費 HTTPS 平台即可：

- **Cloudflare Pages**：登入 → Workers & Pages → Create → Pages → Direct Upload → 拖曳 `loc-steward-pwa` 資料夾。
- **Netlify Drop**：前往 [app.netlify.com/drop](https://app.netlify.com/drop) 直接拖曳整個資料夾，10 秒取得 HTTPS 網址。
- **GitHub Pages**：上傳到 GitHub Repository → Settings → Pages 啟用即可。

取得 HTTPS 網址後，在手機開啟：
- **iPhone (Safari)**：點擊底部「分享 ⎋」→「加入主畫面」。
- **Android (Chrome)**：點擊畫面上方「立即安裝」提示，或右上角選單 `⋮` →「安裝應用程式」。

### 方法二：本機電腦測試
在 `loc-steward-pwa` 目錄執行：
```powershell
npx serve .
```
或在瀏覽器直接開啟 `index.html`（註：Service Worker 離線安裝功能需透過 `http://localhost` 或 `https://` 運作）。
