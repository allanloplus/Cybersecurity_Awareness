---
description: 新增一家企業，或更換企業的資訊安全政策與員工資安守則
argument-hint: "<企業代號> <企業名稱> <守則 Word 檔路徑> <管理手冊 Word 檔路徑>"
---
要設定的企業：$ARGUMENTS

1. 執行 `python3 tools/import_tenant.py --id <代號> --name "<全名>" --short "<簡稱>" --rules <守則.docx> --manual <手冊.docx>`。
   它會產生 `tenants/<代號>/policy.js`（政策與守則，每次覆寫），並在第一次時建立 `tenant.js` 樣板與登錄到 `tenants/registry.js`。
2. 看輸出的 △ 提醒：守則有章節對不到平台的 10 個主題時，讀原文後手動併入 `policy.js` 的適當主題；政策抓不到時手動填入。
3. 請 Allan 提供並填入 `tenant.js`：通報窗口、保密切結書重點、螢幕鎖定分鐘數、核准的 AI 工具、管理進入碼、年度計畫場次，以及紀錄後端網址（`backend/README.md`）。
4. 執行 `python3 tools/build_voice.py tenants`，產生政策與守則頁「聽 Allan 朗讀政策」的語音（`tenants/<代號>/voice/`，一併提交）。政策或 `tenant.js` 參數有改就要重跑，否則會退回瀏覽器語音（不是 Allan 的聲音）。
5. 開 `index.html?t=<代號>#rules` 與新進人員課程，確認黑板顯示的是這家企業的條文。
6. 企業文件屬客戶資料：若這個 repo 是公開的，先向 Allan 確認可以公開再 commit。
