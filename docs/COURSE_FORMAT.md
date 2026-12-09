# 課程教材格式（course.js）

每門課一個資料夾：`courses/<年度>/<課程代號>/course.js`，純資料檔（瀏覽器直接以 `<script>` 載入，不需建置）。
語音由 `tools/build_voice.py` 依台詞自動產生到同資料夾的 `voice/`。寫完務必執行 `node tools/validate.mjs <課程代號>`，必須 0 錯誤。

課程代號：`<年度>-N<序號>` 新進人員、`<年度>-A<序號>` 年度資安宣導、`<年度>-P<序號>` 資安專業課程。

## 整體結構

```js
window.COURSES = window.COURSES || {};
window.COURSES['2027-A1'] = {
  id: '2027-A1', year: 2027, type: 'annual',          // onboarding | annual | pro
  title: '課程名稱（20 字內）', subtitle: '副標（30 字內）', emoji: '🤖',
  hours: 3,                                            // 新進人員課程為 1.5
  audience: '全體員工與各級主管', level: '通識',        // 通識 | 進階 | 專業
  summary: '2～3 句課程簡介。',
  objectives: ['學完能做到的事', '…'],                  // 4～5 條，動詞開頭
  controls: ['A.6.3 資訊安全認知、教育及訓練', '…'],    // 對應 ISO/IEC 27001:2022 附錄 A 或條文，3～8 條
  sources: [{ title: '公開報導或法規名稱', url: 'https://…' }],   // 只放確實存在、你確定的來源；不確定就不放 url
  agenda: [                                            // 講師帶課的流程表，min 加總必須 = hours × 60
    { min: 10, title: '開場與簽到', how: '簽到' },      // how：簽到 | 動畫 | 講授 | 討論 | 遊戲 | 演練 | 休息 | 測驗
  ],
  units: [ /* 見下 */ ],
  quiz: { pass: 80, draw: 10, questions: [ /* 見下 */ ] },
  takeaways: ['帶走的一句話', '…'],                     // 5 條，每條 30 字內
  credits: { plan: 'Allan Lo 顧問（http://www.123hi.org），2026 年 12 月', content: '課程內容由 AI 依公開資安情資與法規生成，使用前請經顧問審閱' }
};
```

## 單元 units

年度宣導與專業課程：6 個單元；新進人員：5 個單元。每個單元 5～6 個場景（scene）＋ 1 題隨堂小考（check）＋ 1 個互動（activity）。

```js
{
  id: 'u1', title: '單元名稱', minutes: 25, goal: '這個單元要解決的一個問題',
  scenes: [
    {
      bg: 'office',                 // office meeting server alert night darkweb city home cafe classroom
      title: '場景小標（14 字內）',
      board: { kind: 'bullets', items: ['…'] },     // 對話旁的「黑板」，見下方 board 種類
      lines: [                      // 3～5 句對話，Allan 講解、阿拉蕾串場提問
        ['allan', 'smile', '台詞'],
        ['arale', 'surprise', '台詞']
      ]
    }
  ],
  check: { q: '題目', options: ['A', 'B', 'C', 'D'], answer: 0, why: '解析' },
  activity: { /* 見下方 activity 種類 */ }
}
```

### 台詞規則（會配語音，務必遵守）

- 角色只有 `allan`（講師，沉穩、用實務與稽核經驗講重點）與 `arale`（AI 小助手阿拉蕾，活潑、代替學員發問、偶爾吐槽，自稱「阿拉蕾」）。
- 表情：allan 只能用 `smile laugh think trouble surprise point wink shock`；arale 只能用 `laugh think surprise confused explain cry thumb cheer`。
- 每句 12～70 個字，口語、繁體中文、臺灣用語（資安、程式、軟體、網路、資料、登入、螢幕、硬碟、簡訊、影片）。
- 台詞不可出現 `{{…}}`、Markdown、表情符號、網址、括號補充；英文縮寫可以用（EDR、MFA、SBOM…）。
- 公司一律稱「公司」或「我們公司」，不寫特定企業名稱（平台給多家企業共用）。
- 同一門課內不要有兩句完全相同的台詞。
- 引用真實事件時只講已公開、你確定的事實，不捏造數字、公司名與日期；不確定就改用「某製造業」這類虛構情境並明講是情境。

### board 種類

| kind | 欄位 |
|---|---|
| `bullets` | `items: ['…']`（3～5 條，每條 28 字內） |
| `compare` | `left: {title, items[]}`, `right: {title, items[]}`（各 3～4 條） |
| `steps` | `items: [{t:'步驟名', d:'說明'}]`（3～5 步） |
| `stat` | `value: '3 小時'`, `label: '這個數字是什麼'`, `note: '補充（可省略）'` |
| `case` | `title`, `facts: ['經過…']`（3～4 條）, `lesson: '學到什麼'` |
| `mail` | `from`, `subject`, `body: ['段落…']`, `flags: ['可疑點…']`（釣魚信範例） |
| `chat` | `app: 'LINE'`, `messages: [{who:'總經理', text:'…', me:false}]`, `flags: ['可疑點…']` |
| `quote` | `text`, `by` |
| `table` | `head: ['欄1','欄2']`, `rows: [['…','…']]`（最多 3 欄 5 列） |
| `tenant` | 顯示各企業自己的內容，見下 |

`tenant` 黑板（內容來自 `tenants/<企業>/tenant.js`，換企業就自動換內容）：

- `{ kind:'tenant', show:'policy' }` 資訊安全政策全文
- `{ kind:'tenant', show:'commit' }` 管理階層承諾
- `{ kind:'tenant', show:'rules', topic:'account' }` 員工資安守則的某一主題；topic 只能是
  `basic`（基本責任）`info`（資訊處理與 AI 工具）`account`（帳號密碼）`endpoint`（電腦與行動裝置）`mail`（郵件與上網）`physical`（實體安全與桌面螢幕淨空）`remote`（遠距與出差）`ip`（智慧財產與軟體）`leave`（離職與異動）`violation`（違規處理）
- `{ kind:'tenant', show:'dosdonts' }` 十要十不要
- `{ kind:'tenant', show:'contact' }` 資安通報窗口
- `{ kind:'tenant', show:'nda' }` 保密切結書重點

黑板文字（非台詞）可用 `{{company}}`（企業簡稱）、`{{contact}}`（通報窗口）、`{{lockMinutes}}`（螢幕自動鎖定分鐘數）。

### activity 種類（每單元一個，全課至少用到 3 種）

```js
// 情境抉擇：3～4 回合，每回合 3 個選項，score 0～2
{ kind: 'scenario', title: '…', intro: '…',
  rounds: [{ who: 'arale', situation: '情境描述（80 字內）',
             options: [{ text: '做法', score: 2, feedback: 'Allan 的講評' }] }] }
// 分類卡：6～8 張卡，分到 2～3 個桶
{ kind: 'sort', title: '…', intro: '…', bins: ['可以做', '不可以做'],
  cards: [{ text: '把客戶名單貼進免費 AI 工具', bin: 1, why: '原因' }] }
// 配對：5～6 組
{ kind: 'match', title: '…', intro: '…', pairs: [{ a: '名詞或情境', b: '對應的做法或定義' }] }
// 討論題（實體課由講師帶，線上課自我檢核）：2～3 題
{ kind: 'discuss', title: '…', questions: [{ q: '題目', hint: '阿拉蕾的提示', points: ['參考要點', '…'] }] }
```

## 課後測驗 quiz

- 年度宣導、專業課程題庫至少 20 題；新進人員至少 15 題。每次隨機抽 `draw` 題，`pass` 分及格。
- `{ q: '題目', options: ['…','…','…','…'], answer: 2, why: '解析（為什麼對、其他為什麼錯）', unit: 'u3' }`
- 四個選項、單選。平台會隨機排列選項順序，所以**不可使用「以上皆是／以上皆非／A 和 B」這類選項**。
- 每個單元至少 3 題；題目要考「遇到情境該怎麼做」，不要只考名詞背誦；正確答案的位置（answer）要平均分散在 0～3。
- 題目與解析不可寫特定企業名稱；牽涉企業自訂數值（密碼長度、鎖定分鐘數）的題目不要出，改考原則。

## 寫作品質

- 一堂 3 小時的課 = 線上動畫（對話）＋ 隨堂小考 ＋ 互動 ＋ 討論 ＋ 課後測驗，`agenda` 要能讓講師照表帶完 180 分鐘。
- 每個單元先丟一個貼近工作現場的情境，再講原則，最後給「明天就能做」的動作。
- 專業課程要對應 ISO/IEC 27001:2022 控制措施與臺灣法規（資通安全管理法、個人資料保護法等），並放入稽核員觀點（稽核時會看什麼佐證）。
- 法規與標準的條號、時限只寫你確定的；不確定的用原則性描述。
