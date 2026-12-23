# 資安學堂：企業資安教育訓練平台｜專案規範

使用者是 ISMS／PIMS 輔導顧問，也是驗證公司的稽核員（專長資安與企業 MIS 管理）。一律以繁體中文（臺灣用語）溝通與撰寫內容。

## 這是什麼

給多家企業共用的資安課程平台（純靜態網站，沒有建置步驟，可直接放 GitHub Pages）。
三類課程：新進人員（到職當天，含政策、守則、保密切結書）、年度資安宣導（每年至少 1 次、3 小時）、資安專業課程（每年至少 4 門、每門 3 小時）。所有課程都有線上簽到與課後測驗。
角色固定是 Allan 顧問（講師）與 AI 小助手阿拉蕾（活潑串場）。

**定位（Allan 指定）**：這是企業的資安教育訓練平台，資安宣導與資安課程是主角。平台名稱、首頁與選單都以課程、年度計畫、政策與守則為主；每日一題、情資與小遊戲是配角，收在「下課十分鐘」，不可喧賓奪主。貼紙漫畫風格 Allan 很喜歡，保留。

## 三個工作流程（slash command）

- `/course-topics`：搜尋當下熱門資安主題，提出建議方案（只提案，等 Allan 確認）。
- `/course-build`：依確認的主題產生教材、題庫、語音並上架。
- `/tenant-new`：用企業的 Word 檔新增企業或更換政策與守則。

## 結構

- `index.html`、`assets/js/*.js`、`assets/css/app.css`（漫畫版，預設）、`assets/css/theme-lms.css`（正式版）：平台本體。`core.js` 核心、`home.js` 首頁（我的訓練任務）、下課十分鐘、政策與守則、`course.js` 課程播放器／測驗／簽到／保密切結書、`games.js` 小遊戲、`admin.js` 管理區（年度計畫、場次簽到、訓練紀錄、訓練統計、政策與守則、企業與課程）。
- `assets/js/proof.js`：簽署證明 PDF。需要「閱讀並簽署」的紀錄（`ack` 守則簽收、`nda` 保密切結書）都能下載 PDF 證明（政策與守則頁、保密切結書頁、我的紀錄、管理區訓練紀錄）。**新增需要閱讀簽署的紀錄類別時，在 `proof.js` 的 `KIND` 與 `docOf` 補上，讓它也能產生 PDF。**
- `courses/<年度>/<代號>/course.js`：教材，格式見 `docs/COURSE_FORMAT.md`。`voice/` 與 `courses/registry.js` 是工具產生的，不要手改。
  每門課有獨立的分享網址 `courses/<年度>/<代號>/?t=<企業>`（同資料夾的 `index.html`，由 `node tools/publish.mjs` 產生，會轉到課程介紹頁）；課程卡片、課程介紹頁與管理區（年度計畫的每個場次、已上架課程）都有「📣 課程簡介／通知」按鈕：`App.courseNotice` 用教材的簡介、對象、目標、單元加上場次與課程連結，組成一段可複製或用電子郵件寄出的上課通知，**主要用途是讓承辦人通知要上課的同仁**；同一視窗也能只拿網址與 QR Code。
- `tenants/<企業>/tenant.js`（手動維護的設定）與 `policy.js`（由 Word 檔產生的政策與守則）。網址 `?t=<企業代號>` 切換。
- `assets/js/library-data.js`：課程資料庫，收錄 Allan 其他 repo 的課程、測驗與遊戲（以連結方式）。Allan 有新的課程網站時加在這裡。
- `assets/js/daily-data.js`：每日小叮嚀、今日一題、小遊戲題庫（依日期輪流）。
- `backend/`：選用的紀錄後端（Google Apps Script）。除了訓練紀錄，也保存管理區編輯的年度計畫：年度計畫 = 設定檔 ← 後端（`plansRemote` 快取）← 本機未發布的修改（`planOverride`），見 `core.js` 的 `App.applyPlans`。員工名冊（比對未完訓名單）含個資，只存在承辦人的瀏覽器與後端 `roster` 工作表（讀寫都要金鑰），**不可寫進 repo 的任何檔案**。後端要由企業用自己的 Google 帳號部署，Claude 無法代為部署；改了 `Code.gs` 要提醒 Allan 重新部署新版本。

## 員工登入與訪客（Allan 指定，2026/12/10）

- 企業的後端 `roster` 工作表有名單時（`App.authOn()`），員工用**員工代號**登入，**不需密碼、不需註冊**；名單由承辦人在管理區「訓練統計 → 員工名單」批次上傳（CSV 或從 Excel 貼上）。登入後先顯示名冊上的姓名請本人確認。
- 登入後的紀錄以後端為準（`role: employee`），登出時清除這台裝置的個人資料；換裝置登入由 `App.pullMine` 還原進度。
- 沒登入的是訪客：只能瀏覽課程，不能簽到、測驗、簽署；只留瀏覽紀錄（`view`，`role: guest`），**不列入員工統計**。每筆紀錄帶 IP 與連線地區。
- 每家企業用自己的 Google 試算表與金鑰，各自作業；沒有後端或沒有名單的企業維持自行填寫姓名的舊模式。

## 各課程的應訓名單（Allan 指定，2026/12/10）

- 匯入員工名單後，管理區「訓練統計 → 一、各課程統計」每門課可按「🎯 設定」指定應訓的同仁；沒指定時依類別（年度宣導＝全體、專業課程＝資訊與資安人員、新進人員課程＝新進人員）。應訓人數、完訓率與未完訓名單都以此為準（`admin.js` 的 `targetOf`）。
- 員工登入後仍看得到所有課程；自己應訓的課在課程卡片、課程頁與首頁「我的訓練任務」標示「📌 應訓」（`App.required`，後端登入時回傳本人在各指定名單中的結果）。
- 應訓名單含員工代號（就是登入用的代號），存在後端 `docs` 工作表的 `target:<課程代號>`，**讀寫都要金鑰，不可放進公開可讀的資料或 repo**。
- 頁尾的企業切換只在示範企業（`App.DEMO_TENANTS`）之間顯示；正式企業的頁面不可列出其他企業。
- 自動測試一律攔掉 `script.google.com`（或把後端換成本機的模擬後端），不可把測試資料寫進企業的試算表。

## 政策與守則由各企業後台設定（Allan 指定，2026/12/10）

- 管理區「📜 政策與守則」分頁可編輯資訊安全政策、員工資安守則（主題的鍵固定，與教材的 `tenant` 黑板對應）與宣導口訣，存到該企業後端的 `docs` 工作表；`App.applyDocs`：後端有設定就用後端，沒有就用預設。
- 預設內容：企業自己的 `tenants/<企業>/policy.js`；沒有這個檔的企業用示範企業（`tenants/demo/policy.js`）的政策與守則。
- 後台改過政策文字後，預先合成的 Allan 朗讀語音對不上，會退回瀏覽器語音；保密切結書與通報窗口仍在 `tenant.js`。

## 年度計畫的顯示（Allan 指定，2026/12/10）

- 前台（年度計畫頁、首頁接下來的課、課程頁場次）只顯示**今年度與明年度**的計畫；其他年度（補建的舊年度、更遠的年度）預設不顯示。
- 承辦人在管理區可新增、編輯任何年度的計畫，並用「在前台顯示這份計畫」決定要不要顯示（`plan.show` 為 `true`／`false`；不寫就是自動）。判斷在 `App.planShown`；管理區與掃碼簽到用 `App.sessions(null, true)` 取全部場次。

## 新進人員課程（Allan 指定，2026/12/10）

- 新進人員課程**不排場次、不設課程日期**：年度計畫的 `sessions` 不放新進人員課程（放了也會被 `App.sessions` 濾掉）。
- 新人自己登記「上課日期」（課程介紹頁，完訓前可修改），日期會寫進簽到與完訓紀錄的 `date`。
- 完訓後產生「完訓證明 PDF」（`proof.js` 的 `completeBlob`），內含守則簽收與保密切結書狀態；畫面與 PDF 都要提醒新人**把證明交給人資（HR）**。

## 兩種版面風格（Allan 指定，2026/12/10）

- 同一套內容與功能，兩種外觀：**漫畫版**（`comic`，貼紙漫畫風，預設）與**正式版**（`lms`，企業 LMS 風格）。使用者用頁首右側或頁尾的切換鈕自己選，選擇記在這台裝置（`localStorage` 的 `sa:theme`，各企業共用，登出不清除）。
- 套用順序：網址 `?theme=lms`／`?theme=comic` → 使用者上次的選擇 → 企業設定 `tenant.js` 的 `theme: 'lms'`（選用，該企業的預設）→ 漫畫版。程式在 `core.js` 的 `App.initTheme`／`App.setTheme`，`index.html` 開頭有一小段先套用以免閃爍。
- 正式版的樣式全部在 `assets/css/theme-lms.css`，每條規則都以 `[data-theme="lms"]` 開頭，只覆寫外觀，**不改 HTML 結構與文字**。在 `app.css` 新增元件時，檢查正式版看起來是否一致（粗框、硬陰影、圓角膠囊、旋轉要在 `theme-lms.css` 補上對應的覆寫）。
- 發布前檢查兩種風格都要走過（測試可用 `?theme=lms`）。

## 必須遵守

1. **多企業共用**：教材台詞不寫特定企業名稱、文件編號與自訂數值（密碼長度、鎖定分鐘數）；公司規定一律用 `tenant` 黑板從企業設定顯示。
2. **語音（必做）**：Allan 預設用**本人聲音**（`voice_allan/`，由 allan-voice-tools 產生，清單 `courses/voice_allan.js`），雲哲版保留、可切換；新台詞還沒有本人聲音時自動用雲哲。以下系統語音照舊產生，不可更換。Allan `zh-TW-YunJheNeural` rate `+6%`；阿拉蕾 `zh-TW-HsiaoYuNeural` rate `+12%` pitch `+28Hz`。
   改完台詞後執行 `python3 tools/build_voice.py <代號>` 並把 `voice/` 一併提交。網站以「角色|台詞文字」對應語音檔，找不到時改用瀏覽器語音。
   政策與守則頁「聽 Allan 朗讀政策」同樣用預先合成的語音：新增企業或改政策後執行 `python3 tools/build_voice.py tenants`，並提交 `tenants/<企業>/voice/`（瀏覽器語音不是 Allan 的聲音，只當備援）。
3. **事實**：不捏造事件、金額、公司名與統計數字；法規條號與時限只寫確定的。回報時列出需要 Allan 審閱的內容。
4. **製作資訊**：`credits.plan` 寫「Allan Lo 顧問（http://www.123hi.org），＜製作年月＞」；內容註明由 AI 生成、經顧問審閱。
5. 角色表情：Allan `smile laugh think trouble surprise point wink shock`；阿拉蕾 `laugh think surprise confused explain cry thumb cheer`。
6. 企業提供的文件是客戶資料，公開前先向 Allan 確認。

## 平台會被嵌在其他網站（Allan 的 Google Sites）

嵌入（iframe）時瀏覽器會擋掉 `window.print()`、`confirm()`、`prompt()`、`alert()`，按了沒反應。一律改用 `App.print()`（嵌入時把畫面開到新分頁列印）、`App.confirm()`、`App.ask()`，不要直接呼叫瀏覽器內建的。

## 發布（Allan 已授權，2026/12/10）

- GitHub Pages 從預設分支 `claude/festive-maxwell-fiahjq` 發佈（https://allanloplus.github.io/Cybersecurity_Awareness/）。
- **修改完成並通過下方檢查後，直接推送到發佈分支上線，不需要再詢問。** 不可 force push；改了 `assets/` 的檔案要換 `index.html` 與 `core.js` 的版本號。

## 發布前檢查

- `node tools/publish.mjs`（內含格式檢查）與 `node --check assets/js/*.js`。
- 起本機伺服器（`python3 -m http.server`），用 headless Chromium 在桌機與手機寬度走過：首頁、年度計畫、課程介紹、播放一個單元到底（含隨堂小考與互動）、課後測驗、管理區六個分頁；不能有 console 錯誤或水平捲動。
- 測試可用 `?today=2027-03-17` 指定日期、`?t=seaside` 切換第二家示範企業。
