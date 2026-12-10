/* 課程資料庫：Allan 顧問既有的線上課程、測驗與遊戲（各自是獨立網站，平台以連結方式收錄）。
   可排入企業年度計畫（場次的 libId 填這裡的 id），平台負責簽到與完成紀錄；課後測驗以各課程網站為準。
   新增項目：在對應分類加一筆 { id, e, t, d, u, hours }。 */
(function () {
  'use strict';
  const G = 'https://allanloplus.github.io/';
  const flow = (no, name, d) => ({ id: 'A' + no, e: '🧭', t: 'A' + no + '「' + name + '」流程', d, u: G + 'ISO27001_A' + no + '/', hours: 1 });
  App.LIBRARY = [
    { cat: 'awareness', name: '資安宣導', emo: '📣', items: [
      { id: 'PROMO', e: '🙋', t: '資安從我做起｜年度資安宣導動畫課程', d: '給全體員工的年度資安宣導動畫', u: G + 'Cybersecurity_Promotion/course/', hours: 0.5 },
      { id: 'THINK', e: '🗞️', t: "Allan's ISMS 智庫", d: '每月更新的資安宣導月刊、法規庫與情資雷達', u: G + 'ISMS_think-tank/' },
      { id: 'CSMA-B', e: '🚨', t: '資通安全管理法：資安事件通報應變', d: 'B 級機關的事件通報應變教育訓練', u: G + 'ISMS_CSMA_B/', hours: 1 }
    ] },
    { cat: 'standard', name: '標準與管理制度', emo: '📘', items: [
      { id: 'ISO27001-3MIN', e: '⏱️', t: '3 分鐘快速了解 ISO 27001', d: '最短時間掌握 ISMS 在做什麼', u: G + 'ISO27001_course/' },
      { id: 'ISO27001-MAP', e: '🗺️', t: '用心智圖了解 ISO 27001', d: '以心智圖展開標準架構', u: G + 'ISO27001_Mind-Map/' },
      { id: 'ISO27001-3HR', e: '🎓', t: 'ISMS 標準簡介線上課', d: '從條文到驗證實務，含課後測驗與結業證書', u: G + 'ISO27001_3hr/', hours: 3 },
      { id: 'ISO27701', e: '🔏', t: 'ISO 27701 線上課程', d: '隱私資訊管理系統完整課程', u: G + 'ISO27701_course/', hours: 3 },
      { id: 'ISO42001', e: '🤖', t: 'ISO 42001 線上課程', d: '人工智慧管理系統完整課程', u: G + 'ISO42001_Course/', hours: 3 }
    ] },
    { cat: 'flow', name: 'ISMS 運作流程（A01～A15）', emo: '🧭', items: [
      flow('01', '治理', '資安治理、政策與組織'), flow('02', '人員安全', '任用前、任用中與離職的人資安全'), flow('03', '資訊保護', '資訊分級與保護生命週期'),
      flow('04', '資產管理', '資產清冊與可接受使用'), flow('05', '存取管理', '身分與存取管理'), flow('06', '保全組態', '組態管理'),
      flow('07', '實體安全', '實體與環境安全'), flow('08', '威脅與弱點管理', '威脅情資與技術脆弱性'), flow('09', '應用程式安全', '安全開發與測試'),
      flow('10', '系統與網路安全', '網路與系統維運安全'), flow('11', '供應者安全管理', '供應者關係與雲端服務'), flow('12', '資安事件管理', '事件通報、應變與學習'),
      flow('13', '持續性', '營運持續與 ICT 備妥性'), flow('14', '資訊安全保證', '稽核、審查與持續改善'), flow('15', '遵循性', '法律、法規與契約遵循'),
      { id: 'CTI', e: '🛰️', t: 'CTI 情資作業全景', d: '內外部情資蒐集、脆弱性識別與稽核證據', u: G + 'CTI/', hours: 1 }
    ] },
    { cat: 'case', name: '個案研討', emo: '🔬', items: [
      { id: 'CASE', e: '🔬', t: 'CASE 資安個案研究室', d: '真實事件改編的企業個案，含決策模擬', u: G + 'CASE/', hours: 1.5 },
      { id: 'NEWS', e: '📰', t: '從新聞．看個案', d: '把資安新聞變成一堂管理課', u: G + 'case_isnews/' }
    ] },
    { cat: 'quiz', name: '測驗', emo: '📝', items: [
      { id: 'QUIZ-ISMS', e: '📝', t: 'ISMS 課程課後測驗', d: 'ISMS 專業課程課後測驗與結業證書', u: G + 'ISMS_QUIZ/' },
      { id: 'QUIZ-LA', e: '🕵️', t: 'ISMS Auditor 知識測驗', d: 'ISO/IEC 27001 知識能力自我挑戰', u: G + 'ISO27001LA/docs/' },
      { id: 'QUIZ-IT', e: '💡', t: "Allan's IT 知識測驗", d: '110 題中英雙語題庫，含環島闖關與夜市搶答', u: G + 'IS_Quiz/' }
    ] },
    { cat: 'game', name: '遊戲', emo: '🎲', items: [
      { id: 'GAME-TOWN', e: '🏘️', t: 'ISMS 資安小鎮', d: '點選建築，認識 ISMS 的日常、每月、每季與每年工作', u: G + 'ISMS_WORK/isms-town/' },
      { id: 'GAME-ZONE', e: '🏢', t: '實體安全大冒險｜自由探索版', d: '自由探索辦公區，認識 ISO/IEC 27001 實體安全控制項', u: G + 'ISO27001_A07/zone-explore/index.html' },
      { id: 'GAME-BOARD', e: '🎲', t: 'ISMS 大富翁', d: '1～4 人擲骰子走完資安的一年，迎接年底外部稽核', u: G + 'ISMS_WORK/isms-boardgame/' }
    ] }
  ];
  App.libItem = function (id) {
    for (const c of App.LIBRARY) { const x = c.items.find((i) => i.id === id); if (x) return x; }
    return null;
  };
})();
