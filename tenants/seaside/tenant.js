/* 第二家示範企業：用來示範「換一家企業，政策、守則、通報窗口與計畫就跟著換」。 */
window.TENANTS = window.TENANTS || {};
window.TENANTS['seaside'] = Object.assign(window.TENANTS['seaside'] || {}, {
  id: 'seaside',
  name: '海風連鎖餐飲股份有限公司（示範企業二）',
  short: '海風餐飲',
  logo: '🌊',
  params: {
    company: '海風餐飲',
    contact: '資訊部資安專線（security@example.org／0800-000-119）',
    lockMinutes: 5,
    aiTools: '僅限總部核准之企業版 AI 助理'
  },
  contact: {
    name: '資訊部資安專線',
    email: 'security@example.org',
    phone: '0800-000-119',
    hours: '全年無休（門市營業時間以外轉值班手機）',
    steps: ['門市 POS、訂位或會員系統異常時，先停止操作並拍照留存畫面', '立刻打資安專線，告知門市代號、設備與看到的狀況', '依總部指示處理，不自行重開機、不插入任何隨身碟']
  },
  nda: {
    docNo: 'HR-F-07',
    title: '員工保密暨個資保護同意書',
    points: ['顧客會員資料、訂位紀錄與消費明細屬個人資料，僅能用於服務顧客', '食譜、進貨成本與展店計畫為營業秘密，不得對外透露', '不得拍攝或轉傳後場系統畫面與顧客資料到私人通訊軟體', '離職後保密義務持續有效，並應歸還制服、門禁卡與設備'],
    note: '以上為重點摘要，實際內容以您簽署的同意書正本為準。'
  },
  backend: { url: '' },
  adminPin: '0000',
  plans: {
    2027: {
      docNo: 'IT-P-03-F01',
      title: '2027 年度資安暨個資教育訓練計畫',
      preparedBy: '資訊部',
      approverRole: '營運長',
      approvedBy: '', approvedDate: '',
      goals: ['新進門市與總部人員到職當日完成資安守則宣導', '全體員工每年完成 1 次資安宣導並通過測驗'],
      sessions: [
        { id: 'H2701', courseId: '2027-N1', date: '2027-01-11', time: '10:00-11:30', mode: '線上', place: '線上自學', instructor: '人資部', code: 'HELLO' },
        { id: 'H2702', courseId: '2027-A1', date: '2027-04-14', time: '14:00-17:00', mode: '線上', place: '線上自學（門市分批）', instructor: '資訊部', code: 'SEA27' }
      ]
    }
  }
});
