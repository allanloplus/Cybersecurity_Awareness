---
description: 建議當年度最熱門的資安課程主題（先提案、等 Allan 確認，不直接產生教材）
argument-hint: "[年度] [類別：annual｜pro｜onboarding] [補充需求]"
---
Allan 想規劃資安課程：$ARGUMENTS

請依下列步驟提出「主題建議方案」，**這一步只提案，不要產生教材**：

1. 用 WebSearch 搜尋最近三個月的資安趨勢、重大事件、臺灣法規異動（資通安全管理法、個資法、金管會／主管機關指引）。
   同時讀 Allan 的情資蒐集紀錄 `https://allanloplus.github.io/intelligence/data/index.json` 找近期高風險情資。
2. 讀 `courses/registry.js` 與 `plans/` 了解已經上過什麼，避免重複。
3. 提出建議：年度宣導 2～3 個候選主題、專業課程 6～8 個候選主題（未指定類別時兩者都給）。每個主題寫：
   課名、一句話選題理由（對應哪個趨勢或事件）、對象、6 個單元大綱、對應的 ISO/IEC 27001:2022 控制措施、可搭配的課程資料庫項目（`assets/js/library-data.js`）。
4. 把方案寫到 `plans/<年度>/proposal.md`（已存在則更新並保留已採用的紀錄），附上參考來源連結。
5. 在對話中用一張表列出候選主題與你的推薦組合，請 Allan 確認要做哪幾門、各自的課程代號與預定月份。

Allan 確認後，再用 `/course-build` 產生教材。
