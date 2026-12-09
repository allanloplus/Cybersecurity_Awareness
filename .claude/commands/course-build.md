---
description: 依 Allan 確認的主題產生課程教材、課後測驗與語音，並上架到平台
argument-hint: "<課程代號，例如 2028-P1> <主題與重點>"
---
Allan 已確認要製作的課程：$ARGUMENTS

1. 先完整閱讀 `docs/COURSE_FORMAT.md`，並參考一門既有課程（例如 `courses/2027/2027-P3/course.js`）的份量與寫法。
   主題不明確或沒有課程代號時，先看 `plans/<年度>/proposal.md`；還是不清楚才問 Allan。
2. 撰寫 `courses/<年度>/<課程代號>/course.js`：單元、場景、Allan 與阿拉蕾的對話、黑板、隨堂小考、互動、3 小時流程表、課後測驗題庫。
   - 平台給多家企業共用：台詞不寫特定企業名稱與自訂數值；要呈現公司規定時用 `tenant` 黑板。
   - 事實只寫確定的；不確定的寫成虛構情境。法規條號與時限不確定就寫原則。
   - 一次要做多門課時，可以每門課派一個子代理平行撰寫。
3. `node tools/validate.mjs <課程代號>`，修到 0 個錯誤。
4. `python3 tools/build_voice.py <課程代號>` 產生語音（需 `pip install edge-tts`）。聲音設定不可更換；新的英文縮寫加到 `SPOKEN`。
5. `node tools/publish.mjs` 更新課程清單（自動上架）。
6. 需要排入某企業的年度計畫時，在 `tenants/<企業>/tenant.js` 的 `plans.<年度>.sessions` 加場次。
7. 依 `CLAUDE.md`「發布前檢查」用瀏覽器實測這門課，然後 commit 並 push。
8. 回報：課程代號、單元與題數、語音句數，以及需要 Allan 審閱的內容（引用的事件、法規敘述、以 Allan 口吻寫的稽核觀點）。
