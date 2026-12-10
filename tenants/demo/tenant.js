/* 企業基本設定：請手動維護。政策與守則在 policy.js（由 tools/import_tenant.py 從 Word 檔產生）。 */
window.TENANTS = window.TENANTS || {};
window.TENANTS["demo"] = Object.assign(window.TENANTS["demo"] || {}, {
  id: "demo",
  name: "艾倫普拉斯科技股份有限公司（示範企業）",
  short: "艾倫普拉斯",
  logo: '🏙️',
  /* 守則條文中 {{…}} 會換成這裡的值 */
  params: {
    company: "艾倫普拉斯",
    contact: '資安聯絡窗口（isms@example.com／分機 119）',
    lockMinutes: 10,
    aiTools: '核准清單公告於內部平台，目前為公司版 AI 助理'
  },
  contact: {
    name: '資安聯絡窗口',
    email: 'isms@example.com',
    phone: '分機 119',
    hours: '上班時間；重大事件不分時段',
    steps: ['發現異常，先不要自行處理、不要關機重灌', '立刻通報資安聯絡窗口，說明看到什麼、何時、哪一台設備', '依指示斷網或保留現場，配合後續調查']
  },
  nda: {
    docNo: 'ISMS-L4-21',
    title: '保密切結書',
    points: ['任職期間與離職後，對業務上知悉的機密資訊負保密義務', '機密資訊僅用於執行職務，不得洩漏、交付或提供第三人', '離職或異動時歸還所有資料、設備與識別證，不得複製或攜出', '違反者依公司規定懲處，造成損害或觸法者依法追究'],
    note: '以上為重點摘要，實際權利義務以您簽署的保密切結書正本為準。'
  },
  /* 紀錄後端（Google 試算表）：依 backend/README.md 部署後把網址貼在這裡；留空則紀錄只存在學員自己的瀏覽器 */
  backend: { url: 'https://script.google.com/macros/s/AKfycbwO0tUCUTdpv-BirreUYi6Hrfs9jdcSJsMLJVtv9vSAuX6YoL8iNJShsvwyukBczuQ1Ug/exec' },
  /* 管理區進入碼：只是避免誤入，不是安全機制 */
  adminPin: '2027',
  /* 年度訓練計畫與場次：可在平台「訓練管理」編輯後匯出貼回這裡 */
  plans: {
    2026: {   /* 補建的計畫：場次請依實際辦理的日期填入 */
      /* 可加 show: true／false 指定前台要不要顯示；不寫時，前台只顯示今年度與明年度的計畫 */
      docNo: 'ISMS-L4-22',
      title: '2026 年度資訊安全管理訓練計畫',
      preparedBy: '資訊安全工作小組',
      approverRole: '資訊安全專責主管',
      approvedBy: '',
      approvedDate: '',
      goals: ['新進人員到職當日完成資安規定宣導與保密切結書簽署，完成率 100%', '全員每年至少完成 1 次資安認知訓練（3 小時）並通過測驗，完成率 100%', '資訊與資安人員全年完成 4 門專業課程（合計 12 小時）'],
      sessions: []
    },
    2027: {
      docNo: 'ISMS-L4-22',
      title: '2027 年度資訊安全管理訓練計畫',
      preparedBy: '資訊安全工作小組',
      approverRole: '資訊安全專責主管',
      approvedBy: '',          /* 主管核准後填入姓名與日期（可在「訓練管理」簽核後匯出） */
      approvedDate: '',
      goals: ['新進人員到職當日完成資安規定宣導與保密切結書簽署，完成率 100%', '全員每年至少完成 1 次資安認知訓練（3 小時）並通過測驗，完成率 100%', '資訊與資安人員全年完成 4 門專業課程（合計 12 小時）'],
      sessions: [
        { id: 'S2702', courseId: '2027-P1', date: '2027-02-24', time: '14:00-17:00', mode: '實體', place: '大會議室', instructor: 'Allan Lo 顧問', code: 'AGENT' },
        { id: 'S2703', courseId: '2027-A1', date: '2027-03-17', time: '14:00-17:00', mode: '實體＋線上', place: '大會議室／線上同步', instructor: 'Allan Lo 顧問', code: 'AI2027', note: '未能出席者於 4/30 前完成線上課程與測驗' },
        { id: 'S2704', courseId: '2027-P2', date: '2027-05-19', time: '14:00-17:00', mode: '實體', place: '大會議室', instructor: 'Allan Lo 顧問', code: 'PASSKEY' },
        { id: 'S2705', courseId: '2027-P3', date: '2027-08-18', time: '14:00-17:00', mode: '實體', place: '大會議室', instructor: 'Allan Lo 顧問', code: 'BACKUP' },
        { id: 'S2706', courseId: '2027-A1', date: '2027-09-15', time: '14:00-17:00', mode: '線上', place: '線上自學', instructor: '資訊安全工作小組', code: 'AI2027B', note: '下半年梯次：新進與上半年未完成者' },
        { id: 'S2707', courseId: '2027-P4', date: '2027-11-17', time: '14:00-17:00', mode: '實體', place: '大會議室', instructor: 'Allan Lo 顧問', code: 'SBOM' }
      ]
    },
    2028: {   /* 場次待 2028 年課程主題確認後排定 */
      docNo: 'ISMS-L4-22',
      title: '2028 年度資訊安全管理訓練計畫',
      preparedBy: '資訊安全工作小組',
      approverRole: '資訊安全專責主管',
      approvedBy: '',
      approvedDate: '',
      goals: ['新進人員到職當日完成資安規定宣導與保密切結書簽署，完成率 100%', '全員每年至少完成 1 次資安認知訓練（3 小時）並通過測驗，完成率 100%', '資訊與資安人員全年完成 4 門專業課程（合計 12 小時）'],
      sessions: []
    }
  }
});
