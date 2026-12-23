/* 課程：課程清單、課程資料庫、課程介紹、動畫播放器（對話＋黑板＋隨堂小考＋互動）、課後測驗、完訓證明、線上簽到、保密切結書簽署 */
(function () {
  'use strict';
  const { h } = App;
  const F = (s) => App.fill(s);

  /* 完訓條件：課後測驗及格，且（看完全部單元 或 有該課程的簽到紀錄，例如出席實體課） */
  App.courseState = function (meta) {
    const p = App.progress(meta.id);
    const seen = Object.keys(p.units || {}).length;
    const pass = !!(p.quiz && p.quiz.pass);
    const attended = App.findRecords('checkin', (r) => r.courseId === meta.id && !/^線上/.test(r.mode || '')).length > 0;   /* 只有實體課簽到算出席；線上報到與線上自學仍須看完單元 */
    const all = seen >= (meta.units || 0);
    return { seen, total: meta.units || 0, pass, attended, all, done: pass && (all || attended), score: p.quiz ? p.quiz.score : undefined, p };
  };

  /* ---------- 簽到 ---------- */
  App.checkedIn = (sid) => App.findRecords('checkin', (r) => r.sessionId === sid)[0];
  App.checkin = function (ses, mode) {
    if (App.checkedIn(ses.id)) return App.toast('這一場你已經簽到過了');
    App.addRecord('checkin', { courseId: ses.courseId || ses.libId, sessionId: ses.id, mode: mode || ses.mode, date: ses.date });
    App.game.addXp(10, '完成簽到');
  };
  /* 場次有沒有實體課：有才需要講師公布的簽到碼；純線上梯次直接報到 */
  const onsite = (s) => /實體/.test(s.mode || '');
  function checkinDialog(ses) {
    App.needMe(() => {
      const head = [h('h2', {}, onsite(ses) ? '✍️ 實體課簽到' : '✍️ 線上梯次報到'), h('p', {}, h('b', {}, sesTitle(ses)), h('br'), ses.date + ' ' + (ses.time || '') + '｜' + ses.mode + (ses.place ? '｜' + ses.place : ''))];
      const online = () => { App.checkin(ses, '線上'); dlg.close(); App.render(); };
      let dlg;
      if (!onsite(ses)) {
        dlg = App.dialog(h('div', { class: 'dialog-form' }, ...head,
          h('p', {}, '這一梯次是線上課，不需要簽到碼。按下「報到」會記錄你參加這一梯次，接著請看完所有單元並通過課後測驗。'),
          h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'), h('button', { type: 'button', class: 'btn primary', onclick: online }, '報到'))));
        return;
      }
      const inp = h('input', { placeholder: '例如 AB12CD', autocomplete: 'off', maxlength: 20 });
      const msg = h('p', { class: 'hint' }, '');
      const hybrid = /線上/.test(ses.mode || '');
      dlg = App.dialog(h('form', { class: 'dialog-form', onsubmit: (e) => {
        e.preventDefault();
        if (inp.value.trim().toUpperCase() !== String(ses.code || '').toUpperCase()) { msg.textContent = '簽到碼不對。請看講師投影的畫面，或請講師再念一次。'; msg.classList.add('err'); return; }
        App.checkin(ses, '實體');
        dlg.close();
        App.render();
      } }, ...head,
        h('ol', { class: 'howto' }, h('li', {}, h('b', {}, '簽到碼哪裡來？'), '上課時講師會把 QR Code 和簽到碼投影在螢幕上。'), h('li', {}, h('b', {}, '最快的方式：'), '用手機掃那個 QR Code，不必輸入簽到碼。'), h('li', {}, h('b', {}, '不方便掃碼：'), '在下面輸入螢幕上的簽到碼。')),
        h('label', { class: 'field' }, h('span', {}, '講師公布的簽到碼'), inp), msg,
        h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'), h('button', { class: 'btn primary' }, '簽到')),
        hybrid ? h('p', { class: 'alt' }, '不在現場、改上線上課？', h('button', { type: 'button', class: 'btn small', onclick: online }, '線上報到（不需簽到碼）')) : null));
    }, '簽到需要你的姓名與員工編號。');
  }
  /* ---------- 新進人員課程：不排場次，由新人自行登記上課日期 ---------- */
  App.HR_NOTE = '請下載完訓證明（PDF）並提供給人資單位（HR），作為已完成新進人員資安課程的證明。';
  App.classDate = (id) => App.progress(id).classDate || '';
  App.setClassDate = function (id, date) {
    const p = App.progress(id);
    if (p.classDate === date) return;
    p.classDate = date; App.setProgress(id, p);
    App.addRecord('checkin', { courseId: id, sessionId: 'SELF-' + id, mode: '線上自學', date });
  };
  App.completeRec = (id) => App.findRecords('complete', (r) => r.courseId === id)[0];
  function classDateDialog(c, then) {
    App.needMe(() => {
      const today = App.ymd(), cur = App.classDate(c.id);
      const inp = h('input', { type: 'date', value: cur || today, max: today, required: true });
      const err = h('p', { class: 'hint err' });
      const dlg = App.dialog(h('form', { class: 'dialog-form', onsubmit: (e) => {
        e.preventDefault();
        const v = inp.value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) { err.textContent = '請選擇上課日期。'; return; }
        if (v > today) { err.textContent = '上課日期不能是未來的日期。'; return; }
        App.setClassDate(c.id, v); dlg.close();
        if (then) then(); else App.render();
      } },
        h('h2', {}, '🗓️ 登記上課日期'),
        h('p', {}, '新進人員課程不排固定場次，請登記你上這門課的日期（通常就是到職當天）。這個日期會印在完訓證明上。'),
        h('label', { class: 'field' }, h('span', {}, '上課日期', h('b', { class: 'req' }, ' *')), inp), err,
        h('p', { class: 'cta' }, h('button', { class: 'btn primary' }, then ? '確認並開始上課' : '確認'), h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'))));
    }, '登記上課日期前，先讓我們知道你是誰。');
  }
  /* 新進人員完訓後的提醒與證明下載 */
  App.hrBox = function (id) {
    const rec = App.completeRec(id);
    if (!rec) return null;
    const ack = App.findRecords('ack').length, nda = App.findRecords('nda').length;
    return h('section', { class: 'card hrbox' }, h('h3', {}, '📮 最後一步：把完訓證明交給人資（HR）'),
      h('p', {}, App.HR_NOTE),
      ack && nda ? null : h('p', { class: 'hint err' }, '證明上會列出守則簽收與保密切結書的狀態，建議先完成：',
        ack ? null : h('a', { href: '#rules' }, '簽收員工資安守則'), ack || nda ? null : '、', nda ? null : h('a', { href: '#nda' }, '簽署保密切結書'), '。'),
      h('p', { class: 'cta' }, App.proofButton(rec, '📄 下載完訓證明（PDF）', 'btn primary big')));
  };

  /* 訪客提示：沒登入只能瀏覽，不留上課紀錄 */
  App.guestBar = () => (App.isGuest() ? h('p', { class: 'guestbar noprint' }, h('b', {}, '👀 訪客模式'), '　你還沒登入，可以瀏覽課程內容，但不會留下上課紀錄，也不能簽到、測驗與簽署。',
    h('button', { class: 'btn small primary', onclick: () => App.loginDialog(() => App.render()) }, '員工登入')) : null);

  const sesTitle = (s) => { const m = s.courseId ? App.courseMeta(s.courseId) : App.libItem(s.libId); return m ? (m.title || m.t) : (s.courseId || s.libId); };
  App.sesRow = sesRow;
  function sesRow(s) {
    const ok = App.checkedIn(s.id), lib = s.libId && App.libItem(s.libId);
    return h('li', { class: 'ses' + (ok ? ' ok' : '') },
      h('span', { class: 'when' }, h('b', {}, s.date.slice(5).replace('-', '/')), h('small', {}, s.time || '')),
      h('span', { class: 'what' }, lib ? h('a', { href: lib.u, target: '_blank', rel: 'noopener' }, sesTitle(s) + ' ↗') : h('a', { href: '#course/' + s.courseId }, sesTitle(s)),
        h('small', {}, s.mode + '｜' + (s.place || '') + (s.instructor ? '｜' + s.instructor : '')), s.note ? h('small', { class: 'muted' }, s.note) : null),
      ok ? h('span', { class: 'pill ok' }, ok.mode === '線上' ? '已報到' : '已簽到') : h('button', { class: 'btn small', onclick: () => checkinDialog(s) }, onsite(s) ? '簽到' : '線上報到'));
  }
  /* 掃 QR Code 進來：#checkin/<場次>/<簽到碼> */
  App.route(/^checkin\/([^/]+)\/?(.*)$/, (sid, code) => {
    const ses = App.sessions(null, true).find((s) => s.id === sid);
    const box = h('div', { class: 'page narrow' });
    if (!ses) { box.append(App.say('arale', 'confused', '找不到這個場次，請向講師確認 QR Code。')); return box; }
    const paint = () => {
      const ok = App.checkedIn(ses.id), me = App.me();
      box.replaceChildren(h('h1', { class: 'ptitle' }, '✍️ 課程簽到'),
        h('div', { class: 'card' }, h('h3', {}, sesTitle(ses)), h('p', {}, ses.date + ' ' + (ses.time || '') + '｜' + ses.mode + '｜' + (ses.place || ''))),
        ok ? App.say('arale', 'cheer', ok.name + ' 簽到成功！時間 ' + App.fmtTime(ok.ts) + '。上課加油！')
          : String(code).toUpperCase() !== String(ses.code || '').toUpperCase() ? App.say('arale', 'confused', '簽到碼不正確，請重新掃描講師螢幕上的 QR Code。')
            : h('div', {}, App.say('arale', 'explain', me ? me.name + '，按下面的按鈕完成簽到。' : '先告訴阿拉蕾你是誰，再按簽到。'),
              h('p', {}, h('button', { class: 'btn primary big', onclick: () => App.needMe(() => { App.checkin(ses, onsite(ses) ? '實體' : '線上'); paint(); }) }, '我要簽到'))),
        h('p', {}, ses.courseId ? h('a', { class: 'btn', href: '#course/' + ses.courseId }, '前往課程') : null, ' ', h('a', { class: 'btn ghost', href: '#home' }, '回首頁')));
    };
    paint();
    return box;
  });

  /* ---------- 課程分享：每門課有自己的網址 courses/<年度>/<代號>/（tools/publish.mjs 產生） ---------- */
  App.courseUrl = (m) => new URL('courses/' + m.year + '/' + m.id + '/?t=' + encodeURIComponent(App.tenantId), location.href.split(/[?#]/)[0]).href;
  /* 課程簡介與上課通知：承辦人複製這段文字（含課程連結）通知要上課的同仁 */
  App.courseNotice = function (c, ses, brief) {
    const t = App.tenant, T = App.TYPE[c.type], url = App.courseUrl(c), onb = c.type === 'onboarding';
    const L = ['【資安教育訓練通知】' + c.title, '', '各位同仁好：', ''];
    L.push(onb ? '歡迎加入' + t.short + '！請於到職當天完成下列新進人員資安課程。'
      : ses ? t.short + '將舉辦下列資安教育訓練，請準時參加。' : '請於期限內完成下列資安教育訓練。', '');
    L.push('■ 課程：' + c.title + (c.subtitle ? '－' + c.subtitle : ''));
    L.push('■ 類別／時數：' + c.year + ' 年度｜' + T.name + '課程｜' + c.hours + ' 小時');
    L.push('■ 對象：' + c.audience);
    if (ses) {
      L.push('■ 時間：' + ses.date + ' ' + (ses.time || ''));
      L.push('■ 方式／地點：' + ses.mode + (ses.place ? '｜' + ses.place : ''));
      if (ses.instructor) L.push('■ 講師：' + ses.instructor);
      if (ses.note) L.push('■ 備註：' + ses.note);
    } else if (onb) L.push('■ 時間：到職當天，於線上自行上課（不排固定場次）');
    else L.push('■ 方式：線上自學', '■ 完成期限：＿＿月＿＿日前');
    L.push('■ 課程連結：' + url, '');
    L.push('【課程簡介】', App.fill(c.summary));
    if (!brief) {
      L.push('', '【學完你能】'); c.objectives.forEach((x) => L.push('・' + App.fill(x)));
      L.push('', '【課程單元】'); c.units.forEach((u, i) => L.push((i + 1) + '. ' + u.title));
    }
    L.push('', '【上課方式】');
    const steps = ['點選上方課程連結，第一次使用請輸入姓名與員工編號。'];
    if (onb) steps.push('登記上課日期，看完全部單元。');
    else if (ses && onsite(ses)) steps.push('實體課：到場後用手機掃描講師螢幕上的 QR Code 簽到。' + (/線上/.test(ses.mode) ? '無法到場者，請在課程頁按「線上報到」並看完全部單元。' : ''));
    else steps.push('在課程頁' + (ses ? '按「線上報到」，並' : '') + '看完全部單元。');
    steps.push('完成課後測驗（' + c.quiz.pass + ' 分及格，可重考）。');
    if (onb) steps.push('簽收員工資安守則、簽署保密切結書。', '下載完訓證明（PDF）並交給人資單位（HR）。');
    steps.forEach((x, i) => L.push((i + 1) + '. ' + x));
    L.push('', '如有問題請洽：' + App.fill('{{contact}}'));
    return L.join('\n');
  };
  App.shareCourse = async function (m, sesId) {
    const c = await App.loadCourse(m.id), url = App.courseUrl(c);
    const list = App.sessions(null, true).filter((x) => x.courseId === c.id && (App.planShown(x.year) || x.id === sesId)), today = App.ymd();
    let ses = list.find((x) => x.id === sesId) || (sesId === undefined && list.find((x) => x.date >= today)) || null, brief = false;
    const qr = window.qrcode(0, 'M');
    qr.addData(url); qr.make();
    const ta = h('textarea', { class: 'notice-text', rows: 14, 'aria-label': '課程簡介與上課通知' });
    const inp = h('input', { class: 'share-url', readonly: true, value: url, 'aria-label': '課程網址', onfocus: (e) => e.target.select() });
    const fill = () => { ta.value = App.courseNotice(c, ses, brief); };
    const copy = async (text, el, msg) => {
      try { await navigator.clipboard.writeText(text); } catch (e) { el.focus(); el.select(); document.execCommand('copy'); }
      App.toast(msg);
    };
    const subject = '【資安教育訓練通知】' + c.title;
    const mail = () => {
      let body = ta.value;
      if (encodeURIComponent(body).length > 1800) { body = App.courseNotice(c, ses, true).split('\n【上課方式】')[0] + '\n（完整課程簡介請見課程連結）'; App.toast('郵件軟體有長度限制，已帶入精簡內容；完整內容可用「複製通知內容」貼上。'); }
      location.href = 'mailto:?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body);
    };
    fill();
    const dlg = App.dialog(h('div', { class: 'share notice' },
      h('h3', {}, '📣 課程簡介與上課通知'), h('p', {}, h('b', {}, c.emoji + ' ' + c.title)),
      h('p', { class: 'muted small' }, '給訓練承辦人：把下面的課程簡介與連結複製到電子郵件或通訊軟體，通知要上課的同仁。內容可以直接修改。'),
      h('div', { class: 'notice-opts' },
        list.length ? h('label', {}, '場次 ', h('select', { onchange: (e) => { ses = list.find((x) => x.id === e.target.value) || null; fill(); } },
          h('option', { value: '' }, '不指定（線上自學）'), list.map((x) => h('option', { value: x.id, selected: ses && x.id === ses.id }, x.date + ' ' + (x.time || '') + '｜' + x.mode)))) : null,
        h('label', {}, h('input', { type: 'checkbox', onchange: (e) => { brief = e.target.checked; fill(); } }), ' 精簡版（不列學習目標與單元）')),
      ta,
      h('div', { class: 'dialog-actions' },
        h('button', { type: 'button', class: 'btn primary', onclick: () => copy(ta.value, ta, '已複製通知內容') }, '📋 複製通知內容'),
        h('button', { type: 'button', class: 'btn', onclick: mail }, '✉️ 用電子郵件寄出'),
        navigator.share ? h('button', { type: 'button', class: 'btn', onclick: () => navigator.share({ title: subject, text: ta.value }).catch(() => {}) }, '📤 分享…') : null),
      h('details', {}, h('summary', {}, '只要課程網址或 QR Code'),
        inp, h('div', { class: 'qr share-qr', html: qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }) }),
        h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: () => copy(url, inp, '已複製課程網址') }, '複製網址'))),
      h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '關閉'))));
  };
  App.shareButton = (m, label, cls) => h('button', { type: 'button', class: cls || 'btn small', title: '課程簡介、連結與上課通知', 'aria-label': '「' + m.title + '」的課程簡介與上課通知', onclick: () => App.shareCourse(m) }, label || '📣 簡介／通知');

  /* ---------- 課程清單 ---------- */
  function courseCard(m) {
    const s = App.courseState(m), T = App.TYPE[m.type];
    return h('div', { class: 'ccard-wrap' }, h('a', { class: 'ccard', href: '#course/' + m.id, style: { '--c': T.color } },
      h('span', { class: 'emo' }, m.emoji), h('span', { class: 'tag' }, T.emo + ' ' + T.name + '｜' + m.hours + ' 小時'), App.reqPill(m),
      h('b', {}, m.title), h('small', {}, m.subtitle),
      h('span', { class: 'bar' }, h('i', { style: { width: (s.done ? 100 : Math.round((s.seen / Math.max(1, s.total)) * 90)) + '%' } })),
      h('span', { class: 'st' }, s.done ? '✅ 已完訓' : s.seen ? '已看 ' + s.seen + '/' + s.total + ' 單元' : s.attended ? '已簽到，待測驗' : '尚未開始')),
      App.shareButton(m, '📣 通知', 'btn small ccard-share'));
  }
  App.route(/^courses$/, () => {
    const all = App.courses(), years = [...new Set(all.map((c) => c.year))].sort((a, b) => b - a);
    return h('div', { class: 'page' },
      h('h1', { class: 'ptitle' }, '🏫 課程', h('small', {}, '線上課隨時上，實體課記得簽到')),
      years.map((y) => h('section', {}, h('h2', { class: 'stitle' }, y + ' 年度課程'),
        Object.keys(App.TYPE).map((type) => { const list = all.filter((c) => c.year === y && c.type === type); return list.length ? h('div', { class: 'cgrid' }, list.map(courseCard)) : null; }))),
      all.length ? null : h('p', { class: 'muted' }, '目前還沒有上架的課程。'),
      h('section', { class: 'card libteaser' }, h('h3', {}, '📖 課程資料庫'), h('p', {}, 'Allan 顧問歷年製作的 ISO 27001、ISO 27701、ISO 42001、ISMS 運作流程、個案研討、測驗與遊戲，都收在這裡。'),
        h('p', {}, h('a', { class: 'btn', href: '#library' }, '逛課程資料庫'))));
  });

  /* 年度訓練計畫（學員看的版本）：全年場次、簽到與我的完成狀況 */
  App.route(/^plan$/, () => {
    const plans = App.tenant.plans || {}, ys = Object.keys(plans).filter(App.planShown).sort(), today = App.ymd();
    if (!ys.length) return h('div', { class: 'page' }, h('h1', { class: 'ptitle' }, '📅 年度訓練計畫'), h('p', { class: 'muted' }, '目前沒有公告中的年度計畫。'));
    return h('div', { class: 'page' }, ys.map((y) => { const p = plans[y], ses = App.sessions(y);
      const up = ses.filter((s) => s.date >= today), past = ses.filter((s) => s.date < today);
      return h('section', {}, h('h1', { class: 'ptitle' }, '📅 ' + (p.title || y + ' 年度訓練計畫'), h('small', {}, p.approvedBy ? '已核准：' + p.approvedBy + ' ' + p.approvedDate : '待主管核准')),
        (p.goals || []).length ? h('div', { class: 'card' }, h('h3', {}, '🎯 訓練目標'), h('ol', {}, p.goals.map((g) => h('li', {}, g)))) : null,
        h('div', { class: 'card' }, h('h3', {}, '🗓️ 課程場次與簽到'), up.length ? h('ul', { class: 'seslist' }, up.map(sesRow)) : h('p', { class: 'muted' }, ses.length ? '這個年度的場次都已結束。' : '這個年度尚未排定場次。'),
          past.length ? h('details', {}, h('summary', {}, '已過的場次（' + past.length + '）'), h('ul', { class: 'seslist' }, past.map(sesRow))) : null,
          h('p', { class: 'hint' }, '實體課：掃描講師螢幕上的 QR Code，或按「簽到」輸入簽到碼。無法出席者請於期限內完成線上課程與課後測驗。'))); }));
  });

  App.route(/^library$/, () => h('div', { class: 'page' },
    h('h1', { class: 'ptitle' }, '📖 課程資料庫', h('small', {}, 'Allan 顧問的課程、測驗與遊戲')),
    App.say('allan', 'smile', '這些是我歷年做的線上教材，各自是獨立的網站。想補強哪個主題就點進去；公司也可以把它們排進年度訓練計畫。'),
    App.LIBRARY.map((c) => h('section', {}, h('h2', { class: 'stitle' }, c.emo + ' ' + c.name),
      h('div', { class: 'tiles' }, c.items.map((x) => h('a', { class: 'tile', href: x.u, target: '_blank', rel: 'noopener' }, h('i', {}, x.e), h('b', {}, x.t), h('small', {}, x.d + (x.hours ? '｜約 ' + x.hours + ' 小時' : ''))))))),
    h('p', { class: 'muted' }, '資料庫課程的課後測驗與證書以各課程網站為準；排入年度計畫的場次，可在「年度計畫」簽到留下紀錄。')));

  /* ---------- 課程介紹 ---------- */
  App.route(/^course\/([\w-]+)$/, async (id) => {
    const c = await App.loadCourse(id), m = App.courseMeta(id) || { id, units: c.units.length }, T = App.TYPE[c.type];
    const s = App.courseState(m), ses = App.sessions().filter((x) => x.courseId === id);
    const next = c.units.findIndex((u) => !s.p.units[u.id]);
    const canQuiz = s.all || s.attended;
    const onb = c.type === 'onboarding', nda = onb ? App.findRecords('nda')[0] : null, cd = App.classDate(id);
    const playHref = '#play/' + id + '/' + (next < 0 ? 0 : next);
    return h('div', { class: 'page course' },
      h('p', {}, h('a', { href: '#courses' }, '← 全部課程')), App.guestBar(),
      h('section', { class: 'chero', style: { '--c': T.color } },
        h('span', { class: 'emo' }, c.emoji),
        h('div', {}, h('span', { class: 'tag' }, c.year + '｜' + T.emo + ' ' + T.name + '｜' + c.hours + ' 小時｜' + c.level), App.reqPill(c), h('h1', {}, c.title), h('p', { class: 'sub' }, c.subtitle), h('p', {}, F(c.summary)),
          h('p', { class: 'muted' }, '對象：' + c.audience),
          h('p', { class: 'cta' },
            h('a', { class: 'btn primary big', href: playHref, onclick: onb && !cd && !App.isGuest() ? (e) => { e.preventDefault(); classDateDialog(c, () => App.go(playHref)); } : null }, s.seen === 0 ? '▶ 開始上課' : next < 0 ? '↺ 重看課程' : '▶ 繼續第 ' + (next + 1) + ' 單元'),
            App.isGuest() ? h('button', { class: 'btn big', onclick: () => App.loginDialog(() => App.render(), '課後測驗需要登入，成績才會記在你的名下。') }, '🔒 課後測驗（需登入）') : canQuiz ? h('a', { class: 'btn big', href: '#quiz/' + id }, s.pass ? '📝 再測一次' : '📝 課後測驗') : h('span', { class: 'btn big disabled', title: '看完所有單元或完成實體課簽到後開放' }, '🔒 課後測驗'),
            s.done ? h('a', { class: 'btn big', href: '#cert/' + id }, '🎓 完訓證明') : null,
            App.shareButton(Object.assign({ year: c.year, emoji: c.emoji, title: c.title }, m), '📣 課程簡介／通知同仁', 'btn big')))),
      h('section', { class: 'steps-row' },
        h('span', { class: s.all || s.attended ? 'on' : '' }, '① 上課', h('small', {}, s.attended ? '已簽到' : s.seen + '/' + s.total + ' 單元' + (onb && cd ? '｜' + cd : ''))),
        h('span', { class: s.pass ? 'on' : '' }, '② 課後測驗', h('small', {}, s.score !== undefined ? s.score + ' 分' : c.quiz.pass + ' 分及格')),
        c.type === 'onboarding' ? h('span', { class: nda ? 'on' : '' }, '③ 簽署保密切結書', h('small', {}, nda ? '已簽署' : h('a', { href: '#nda' }, '前往簽署'))) : null,
        h('span', { class: s.done ? 'on' : '' }, (c.type === 'onboarding' ? '④' : '③') + ' 完訓', h('small', {}, s.done ? '🎉' : '尚未完成'))),
      onb && s.done ? App.hrBox(id) : null,
      onb ? h('section', { class: 'card' }, h('h3', {}, '🗓️ 我的上課日期'),
        h('p', {}, '這門課不排固定場次，到職當天自己上完即可；上課日期由你自行登記，會印在完訓證明上。'),
        h('p', {}, cd ? h('b', { class: 'bigdate' }, cd) : h('span', { class: 'muted' }, '尚未登記'), ' ',
          s.done ? null : h('button', { class: 'btn small', onclick: () => classDateDialog(c) }, cd ? '修改日期' : App.isGuest() ? '登入後登記上課日期' : '登記上課日期'))) : null,
      ses.length ? h('section', { class: 'card' }, h('h3', {}, '🗓️ 本課程場次與簽到'), h('ul', { class: 'seslist' }, ses.map(sesRow))) : null,
      h('section', { class: 'grid2' },
        h('div', { class: 'card' }, h('h3', {}, '🎯 學完你能'), h('ul', {}, c.objectives.map((x) => h('li', {}, x)))),
        h('div', { class: 'card' }, h('h3', {}, '🧩 對應 ISO/IEC 27001:2022'), h('ul', { class: 'chips' }, c.controls.map((x) => h('li', {}, x))))),
      h('h2', { class: 'stitle' }, '單元'),
      h('ol', { class: 'units' }, c.units.map((u, i) => h('li', { class: s.p.units[u.id] ? 'seen' : '' },
        h('a', { href: '#play/' + id + '/' + i }, h('b', {}, (i + 1) + '. ' + u.title), h('small', {}, u.goal), h('span', { class: 'min' }, (s.p.units[u.id] ? '✅ ' : '') + '課堂 ' + u.minutes + ' 分'))))),
      h('details', { class: 'card' }, h('summary', {}, '🧑‍🏫 講師帶課流程表（' + c.hours * 60 + ' 分鐘）'),
        h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['時間', '內容', '方式'].map((x) => h('th', {}, x)))),
          h('tbody', {}, (() => { let t = 0; return c.agenda.map((a) => { const from = t; t += a.min; return h('tr', {}, h('td', {}, from + '–' + t + ' 分'), h('td', {}, a.title), h('td', {}, a.how)); }); })())),
        h('p', { class: 'muted' }, '實體課：講師投影播放動畫，並帶領互動與討論；學員以手機掃 QR Code 簽到，課後在自己的裝置完成測驗。')),
      (c.sources || []).length ? h('details', { class: 'card' }, h('summary', {}, '📎 參考來源'), h('ul', {}, c.sources.map((x) => h('li', {}, x.url ? h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title) : x.title)))) : null,
      h('p', { class: 'muted credits' }, '創意規劃：' + c.credits.plan + '｜' + c.credits.content));
  });

  /* ---------- 黑板 ---------- */
  const ul = (items, cls) => h('ul', { class: cls || '' }, (items || []).map((x) => h('li', {}, F(x))));
  const flags = (list) => (list || []).length ? h('div', { class: 'flags' }, h('b', {}, '🚩 可疑點'), ul(list)) : null;
  function board(b) {
    const k = b.kind;
    if (k === 'bullets') return ul(b.items, 'b-bullets');
    if (k === 'compare') return h('div', { class: 'b-compare' }, [b.left, b.right].map((s, i) => h('div', { class: i ? 'r' : 'l' }, h('h4', {}, F(s.title)), ul(s.items))));
    if (k === 'steps') return h('ol', { class: 'b-steps' }, b.items.map((x) => h('li', {}, h('b', {}, F(x.t)), h('span', {}, F(x.d)))));
    if (k === 'stat') return h('div', { class: 'b-stat' }, h('b', {}, F(b.value)), h('p', {}, F(b.label)), b.note ? h('small', {}, F(b.note)) : null);
    if (k === 'case') return h('div', { class: 'b-case' }, h('h4', {}, '📁 ' + F(b.title)), ul(b.facts), h('p', { class: 'lesson' }, '💡 ' + F(b.lesson)));
    if (k === 'mail') return h('div', { class: 'b-mail' }, h('p', { class: 'mh' }, h('b', {}, '寄件人 '), F(b.from)), h('p', { class: 'mh' }, h('b', {}, '主旨 '), F(b.subject)),
      h('div', { class: 'mb' }, (b.body || []).map((x) => h('p', {}, F(x)))), flags(b.flags));
    if (k === 'chat') return h('div', { class: 'b-chat' }, b.app ? h('p', { class: 'app' }, F(b.app)) : null,
      b.messages.map((x) => h('div', { class: 'msg' + (x.me ? ' me' : '') }, h('small', {}, F(x.who)), h('p', {}, F(x.text)))), flags(b.flags));
    if (k === 'quote') return h('blockquote', { class: 'b-quote' }, h('p', {}, F(b.text)), b.by ? h('cite', {}, '— ' + F(b.by)) : null);
    if (k === 'table') return h('table', { class: 'tbl b-table' }, h('thead', {}, h('tr', {}, b.head.map((x) => h('th', {}, F(x))))), h('tbody', {}, b.rows.map((r) => h('tr', {}, r.map((x) => h('td', {}, F(x)))))));
    if (k === 'tenant') return App.tenantBlock(b.show, b.topic);
    return h('p', {}, '');
  }

  /* ---------- 選擇題（隨堂小考與今日一題共用的樣式） ---------- */
  function oneQuestion(q, onDone) {
    const order = App.shuffle(q.options.map((o, i) => i));
    const box = h('div', { class: 'qbox' });
    const paint = (picked) => box.replaceChildren(h('p', { class: 'q' }, F(q.q)),
      h('div', { class: 'opts' }, order.map((i) => h('button', { type: 'button', disabled: picked !== null,
        class: 'opt' + (picked !== null && i === q.answer ? ' right' : '') + (picked === i && i !== q.answer ? ' wrong' : ''),
        onclick: () => { paint(i); onDone(i === q.answer); } }, F(q.options[i])))),
      picked !== null ? App.say('allan', picked === q.answer ? 'smile' : 'point', (picked === q.answer ? '答對了。' : '再想一下。') + F(q.why)) : null);
    paint(null);
    return box;
  }

  /* ---------- 互動 ---------- */
  function activity(a, done) {
    const box = h('div', { class: 'act act-' + a.kind });
    const head = [h('h3', {}, '🎮 ' + F(a.title)), a.intro ? h('p', { class: 'intro' }, F(a.intro)) : null];
    if (a.kind === 'scenario') {
      let ri = 0, score = 0;
      const max = a.rounds.length * 2;
      const paint = (picked) => {
        if (ri >= a.rounds.length) {
          box.replaceChildren(...head, App.say('arale', score >= max * 0.75 ? 'cheer' : 'explain', '模擬結束！你拿到 ' + score + ' / ' + max + ' 分。' + (score >= max * 0.75 ? '判斷很到位！' : '沒關係，重點是記住 Allan 的講評。')));
          return done(score >= max * 0.5 ? 8 : 4);
        }
        const r = a.rounds[ri];
        box.replaceChildren(...head, h('p', { class: 'round' }, '第 ' + (ri + 1) + ' / ' + a.rounds.length + ' 回合'), App.say(r.who === 'allan' ? 'allan' : 'arale', r.who === 'allan' ? 'think' : 'surprise', F(r.situation)),
          h('div', { class: 'opts' }, r.options.map((o) => h('button', { type: 'button', disabled: !!picked, class: 'opt' + (picked === o ? (o.score === 2 ? ' right' : o.score === 1 ? ' soso' : ' wrong') : ''), onclick: () => { score += o.score; paint(o); } }, F(o.text)))),
          picked ? App.say('allan', picked.score === 2 ? 'smile' : picked.score === 1 ? 'think' : 'trouble', F(picked.feedback)) : null,
          picked ? h('p', {}, h('button', { class: 'btn primary', onclick: () => { ri += 1; paint(null); } }, ri + 1 < a.rounds.length ? '下一回合' : '看結果')) : null);
      };
      paint(null);
    } else if (a.kind === 'sort') {
      const cards = App.shuffle(a.cards);
      let i = 0, ok = 0;
      const paint = (picked) => {
        if (i >= cards.length) {
          box.replaceChildren(...head, App.say('arale', ok === cards.length ? 'cheer' : 'thumb', '分類完成！' + cards.length + ' 張卡你分對了 ' + ok + ' 張。'));
          return done(ok >= cards.length * 0.6 ? 8 : 4);
        }
        const c = cards[i];
        box.replaceChildren(...head, h('p', { class: 'round' }, '第 ' + (i + 1) + ' / ' + cards.length + ' 張'), h('div', { class: 'sortcard' }, F(c.text)),
          h('div', { class: 'bins' }, a.bins.map((b, bi) => h('button', { type: 'button', disabled: picked !== null, class: 'opt' + (picked !== null && bi === c.bin ? ' right' : '') + (picked === bi && bi !== c.bin ? ' wrong' : ''),
            onclick: () => { if (bi === c.bin) ok += 1; paint(bi); } }, F(b)))),
          picked !== null ? App.say('allan', picked === c.bin ? 'smile' : 'point', F(c.why)) : null,
          picked !== null ? h('p', {}, h('button', { class: 'btn primary', onclick: () => { i += 1; paint(null); } }, i + 1 < cards.length ? '下一張' : '看結果')) : null);
      };
      paint(null);
    } else if (a.kind === 'match') {
      const left = a.pairs.map((p, i) => ({ i, t: p.a })), right = App.shuffle(a.pairs.map((p, i) => ({ i, t: p.b })));
      const got = new Set();
      let sel = null, miss = 0;
      const paint = (bad) => {
        box.replaceChildren(...head, h('div', { class: 'matchgrid' },
          h('div', {}, left.map((x) => h('button', { type: 'button', disabled: got.has(x.i), class: 'opt' + (got.has(x.i) ? ' right' : '') + (sel === x.i ? ' sel' : ''), onclick: () => { sel = x.i; paint(); } }, F(x.t)))),
          h('div', {}, right.map((x) => h('button', { type: 'button', disabled: got.has(x.i) || sel === null, class: 'opt' + (got.has(x.i) ? ' right' : '') + (bad === x.i ? ' wrong' : ''),
            onclick: () => { if (x.i === sel) { got.add(x.i); sel = null; paint(); } else { miss += 1; paint(x.i); } } }, F(x.t))))),
          h('p', { class: 'hint' }, got.size === a.pairs.length ? '' : sel === null ? '先點左邊一項，再點右邊對應的一項。' : '現在點右邊對應的那一項。'),
          got.size === a.pairs.length ? App.say('arale', 'cheer', '全部配對成功！' + (miss ? '中間點錯 ' + miss + ' 次，沒關係。' : '而且一次都沒錯！')) : null);
        if (got.size === a.pairs.length) done(8);
      };
      paint();
    } else {
      const open = new Set();
      const paint = () => {
        box.replaceChildren(...head, a.questions.map((q, i) => h('div', { class: 'dq-item' }, h('p', { class: 'q' }, (i + 1) + '. ' + F(q.q)), App.say('arale', 'think', '提示：' + F(q.hint)),
          open.has(i) ? h('div', { class: 'points' }, h('b', {}, 'Allan 的參考要點'), ul(q.points))
            : h('button', { class: 'btn small', onclick: () => { open.add(i); paint(); if (open.size === a.questions.length) done(6); } }, '我想好了，看參考要點'))),
          h('p', { class: 'hint' }, '實體課由講師帶領分組討論；線上課請先自己想一想，再看參考要點。'));
      };
      paint();
    }
    return box;
  }

  /* ---------- 播放器 ---------- */
  App.route(/^play\/([\w-]+)\/(\d+)$/, async (id, ui) => {
    const c = await App.loadCourse(id);
    const u = c.units[+ui];
    if (!u) return App.go('#course/' + id);
    /* 訪客：只留瀏覽紀錄（每次開啟瀏覽器，同一單元記一次） */
    if (App.isGuest()) { const k = 'sa:view:' + App.tenantId + ':' + id + ':' + u.id; try { if (!sessionStorage.getItem(k)) { sessionStorage.setItem(k, '1'); App.addRecord('view', { courseId: id, unit: u.id }); } } catch (e) { /* 略過 */ } }
    /* 線上自學：第一次開始上課時自動留下線上簽到紀錄 */
    if (c.type === 'onboarding') { if (App.me() && !App.classDate(id)) App.setClassDate(id, App.ymd()); }
    else if (App.me() && !App.findRecords('checkin', (r) => r.courseId === id).length) App.addRecord('checkin', { courseId: id, sessionId: 'ONLINE-' + id, mode: '線上自學', date: App.ymd() });

    const steps = u.scenes.map((s, i) => ({ t: 'scene', i })).concat([{ t: 'check' }, { t: 'activity' }, { t: 'done' }]);
    let si = 0, li = 0, auto = App.store.get('autoplay', true), timer = null, gate = false;
    const root = h('div', { class: 'player' });
    const stage = h('div', { class: 'stage' }), ctrl = h('div', { class: 'p-ctrl' }), dots = h('div', { class: 'dots' });
    const clear = () => { clearTimeout(timer); App.Voice.stop(); };
    App.onCleanup(clear);

    function speak() {
      const s = u.scenes[steps[si].i], [who, , text] = s.lines[li];
      const my = si + ':' + li;
      const nextSoon = (ms) => { if (auto && my === si + ':' + li) timer = setTimeout(() => my === si + ':' + li && go(1), ms); };
      if (!App.Voice.on()) return nextSoon(Math.max(2200, [...text].length * 190));
      stage.classList.add('talking');
      const off = () => stage.classList.remove('talking');
      App.Voice.say(id, who, text, { onEnd: () => { off(); nextSoon(450); }, onStop: off, onError: () => { off(); nextSoon(Math.max(2200, [...text].length * 190)); }, onBlocked: () => { off(); App.toast('點一下「下一句」開始播放語音'); } });
    }
    function paint() {
      clear();
      const st = steps[si];
      dots.replaceChildren(...steps.map((x, i) => h('i', { class: (i < si ? 'past' : i === si ? 'cur' : '') + ' ' + x.t, title: x.t === 'scene' ? u.scenes[x.i].title : x.t === 'check' ? '隨堂小考' : x.t === 'activity' ? '互動' : '完成' })));
      gate = false;
      if (st.t === 'scene') {
        const s = u.scenes[st.i], [who, face, text] = s.lines[li];
        stage.className = 'stage bg-' + s.bg;
        stage.replaceChildren(h('div', { class: 'scene-title' }, h('small', {}, '場景 ' + (st.i + 1) + ' / ' + u.scenes.length), h('b', {}, F(s.title))),
          h('div', { class: 'board bk-' + s.board.kind }, board(s.board)),
          h('div', { class: 'talk talk-' + who, onclick: () => go(1) }, App.charImg(who, face), h('div', { class: 'bubble' }, h('b', { class: 'who' }, App.cast[who].name), h('p', {}, text),
            h('small', { class: 'cnt' }, (li + 1) + ' / ' + s.lines.length))));
        speak();
      } else if (st.t === 'check') {
        stage.className = 'stage bg-classroom quiet';
        gate = true;
        stage.replaceChildren(h('div', { class: 'panel' }, h('h3', {}, '✏️ 隨堂小考'), oneQuestion(u.check, (ok) => { gate = false; if (ok) App.game.addXp(5, '隨堂小考答對'); paintCtrl(); })));
      } else if (st.t === 'activity') {
        stage.className = 'stage bg-classroom quiet';
        gate = true;
        stage.replaceChildren(h('div', { class: 'panel' }, activity(u.activity, (xp) => { if (gate) { gate = false; App.game.addXp(xp, '完成互動'); paintCtrl(); } })));
      } else {
        const p = App.progress(id), first = !p.units[u.id];
        p.units[u.id] = Date.now();
        App.setProgress(id, p);
        if (first && App.me()) App.addRecord('unit', { courseId: id, unit: u.id });   /* 看完單元的紀錄：登入後換裝置也能還原進度 */
        if (first) App.game.addXp(15, '完成單元');
        const last = +ui >= c.units.length - 1;
        stage.className = 'stage bg-classroom quiet';
        stage.replaceChildren(h('div', { class: 'panel center' }, App.say('arale', 'cheer', '第 ' + (+ui + 1) + ' 單元「' + u.title + '」完成！' + (last ? '全部單元都看完了，去挑戰課後測驗吧！' : '休息一下，或直接進下一單元。')),
          last ? h('div', { class: 'card' }, h('h3', {}, '🎁 帶走這幾句'), ul(c.takeaways)) : null,
          h('p', { class: 'cta' }, last ? h('a', { class: 'btn primary big', href: '#quiz/' + id }, '📝 前往課後測驗') : h('a', { class: 'btn primary big', href: '#play/' + id + '/' + (+ui + 1) }, '▶ 下一單元：' + c.units[+ui + 1].title),
            h('a', { class: 'btn big', href: '#course/' + id }, '回課程首頁'))));
      }
      paintCtrl();
    }
    function paintCtrl() {
      const st = steps[si];
      ctrl.replaceChildren(
        h('button', { class: 'btn', disabled: si === 0 && li === 0, onclick: () => go(-1) }, '← 上一步'),
        st.t === 'scene' ? h('button', { class: 'btn small' + (auto ? ' on' : ''), 'aria-pressed': String(auto), onclick: () => { auto = !auto; App.store.set('autoplay', auto); paint(); } }, auto ? '⏸ 自動播放中' : '▶ 自動播放') : h('span', {}),
        st.t === 'scene' ? h('button', { class: 'btn small', onclick: () => { clear(); speak(); } }, '↻ 重聽') : h('span', {}),
        st.t === 'done' ? h('span', {}) : h('button', { class: 'btn primary', disabled: gate, onclick: () => go(1) }, st.t === 'scene' ? '下一句 →' : gate ? '先完成這一關' : '繼續 →'));
    }
    function go(d) {
      const st = steps[si];
      if (d > 0) {
        if (gate) return;
        if (st.t === 'scene' && li < u.scenes[st.i].lines.length - 1) li += 1;
        else if (si < steps.length - 1) { si += 1; li = 0; }
        else return;
      } else {
        if (st.t === 'scene' && li > 0) li -= 1;
        else if (si > 0) { si -= 1; const p = steps[si]; li = p.t === 'scene' ? u.scenes[p.i].lines.length - 1 : 0; }
        else return;
      }
      paint();
    }
    const onKey = (e) => {
      if (e.target.closest('input,textarea,button,a')) return;
      if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); go(1); }
      if (e.key === 'ArrowLeft') go(-1);
    };
    document.addEventListener('keydown', onKey);
    App.onCleanup(() => document.removeEventListener('keydown', onKey));

    root.append(h('div', { class: 'p-head' }, h('a', { href: '#course/' + id, class: 'back' }, '← ' + c.title),
      h('b', {}, '第 ' + (+ui + 1) + ' 單元｜' + u.title), dots, App.Voice.ownButton(id, () => { if (steps[si].t === 'scene') { clear(); speak(); } }), App.Voice.toggleButton()), stage, ctrl);
    paint();
    return root;
  });

  /* ---------- 課後測驗 ---------- */
  App.route(/^quiz\/([\w-]+)$/, async (id) => {
    const c = await App.loadCourse(id), Q = c.quiz;
    const box = h('div', { class: 'page narrow quiz' });
    const intro = () => box.replaceChildren(h('p', {}, h('a', { href: '#course/' + id }, '← ' + c.title)), h('h1', { class: 'ptitle' }, '📝 課後測驗'),
      App.say('allan', 'smile', '從題庫隨機抽 ' + Q.draw + ' 題，' + Q.pass + ' 分及格。沒過可以再考，每次題目和選項順序都會不一樣。'),
      h('p', {}, h('button', { class: 'btn primary big', onclick: () => (App.isGuest() ? App.needMe(() => App.go('#course/' + id), '課後測驗需要登入，成績才會記在你的名下。') : App.needMe(run, '測驗成績需要記在你的名下。')) }, '開始作答')));
    function run() {
      if (c.type === 'onboarding') { if (!App.classDate(id)) App.setClassDate(id, App.ymd()); }
      else if (!App.findRecords('checkin', (r) => r.courseId === id).length) App.addRecord('checkin', { courseId: id, sessionId: 'ONLINE-' + id, mode: '線上自學', date: App.ymd() });
      const qs = App.shuffle(Q.questions).slice(0, Q.draw).map((q) => ({ q, order: App.shuffle([0, 1, 2, 3]), pick: null }));
      const form = h('form', { onsubmit: (e) => { e.preventDefault(); const miss = qs.findIndex((x) => x.pick === null); if (miss >= 0) { App.toast('第 ' + (miss + 1) + ' 題還沒作答'); form.children[miss].scrollIntoView({ behavior: 'smooth', block: 'center' }); return; } result(qs); } },
        qs.map((x, n) => h('fieldset', { class: 'qitem' }, h('legend', {}, (n + 1) + '. ' + F(x.q.q)),
          x.order.map((i) => h('label', { class: 'ropt' }, h('input', { type: 'radio', name: 'q' + n, onchange: () => { x.pick = i; } }), h('span', {}, F(x.q.options[i])))))),
        h('p', {}, h('button', { class: 'btn primary big' }, '交卷')));
      box.replaceChildren(h('h1', { class: 'ptitle' }, '📝 ' + c.title, h('small', {}, '共 ' + qs.length + ' 題')), form);
      window.scrollTo(0, 0);
    }
    function result(qs) {
      const right = qs.filter((x) => x.pick === x.q.answer).length, score = Math.round((right / qs.length) * 100), pass = score >= Q.pass;
      const p = App.progress(id), best = p.quiz && p.quiz.pass && p.quiz.score > score;
      if (!best) p.quiz = { score, pass, ts: Date.now() };
      p.attempts = (p.attempts || 0) + 1;
      App.setProgress(id, p);
      App.addRecord('quiz', { courseId: id, score, pass, attempt: p.attempts, wrong: qs.filter((x) => x.pick !== x.q.answer).map((x) => x.q.q.slice(0, 24)).join('；') });
      if (pass) { App.game.addXp(30, '通過課後測驗'); App.game.badge('firstquiz'); if (score === 100) App.game.badge('perfect'); }
      const st = App.courseState(App.courseMeta(id) || { id, units: c.units.length });
      if (st.done && !App.findRecords('complete', (r) => r.courseId === id).length) {
        const first = App.findRecords('checkin', (r) => r.courseId === id).sort((a, b) => a.ts - b.ts)[0];
        App.addRecord('complete', { courseId: id, score, hours: c.hours, date: App.classDate(id) || (first && first.date) || App.ymd() });
        if (c.type === 'annual') App.game.badge('allyear');
      }
      box.replaceChildren(h('h1', { class: 'ptitle' }, '成績：' + score + ' 分', h('small', {}, pass ? '及格 🎉' : '未達 ' + Q.pass + ' 分')),
        App.say(pass ? 'arale' : 'allan', pass ? 'cheer' : 'think', pass ? '答對 ' + right + ' / ' + qs.length + ' 題，通過！' + (st.done ? '這門課完訓囉。' : '再把單元看完或完成簽到，就完訓了。') : '答對 ' + right + ' / ' + qs.length + ' 題。看看下面的解析，準備好再考一次。'),
        h('p', { class: 'cta' }, pass && st.done ? h('a', { class: 'btn primary big', href: '#cert/' + id }, '🎓 完訓證明') : null,
          pass && c.type === 'onboarding' && !App.findRecords('nda').length ? h('a', { class: 'btn primary big', href: '#nda' }, '🤐 下一步：簽署保密切結書') : null,
          pass ? null : h('button', { class: 'btn primary big', onclick: run }, '再考一次'), h('a', { class: 'btn big', href: '#course/' + id }, '回課程首頁')),
        pass && st.done && c.type === 'onboarding' ? App.hrBox(id) : null,
        h('h2', { class: 'stitle' }, '逐題解析'),
        qs.map((x, n) => { const ok = x.pick === x.q.answer; return h('div', { class: 'review ' + (ok ? 'ok' : 'ng') }, h('p', { class: 'q' }, (ok ? '⭕ ' : '❌ ') + (n + 1) + '. ' + F(x.q.q)),
          ok ? null : h('p', {}, '你的答案：' + F(x.q.options[x.pick])), h('p', {}, h('b', {}, '正確答案：'), F(x.q.options[x.q.answer])), h('p', { class: 'why' }, F(x.q.why))); }));
      window.scrollTo(0, 0);
    }
    intro();
    return box;
  });

  /* ---------- 完訓證明 ---------- */
  App.route(/^cert\/([\w-]+)$/, async (id) => {
    const c = await App.loadCourse(id), st = App.courseState(App.courseMeta(id) || { id, units: c.units.length }), me = App.me();
    if (!st.done || !me) return h('div', { class: 'page narrow' }, App.say('arale', 'explain', '完成上課（或實體課簽到）並通過課後測驗後，就能領完訓證明。'), h('p', {}, h('a', { class: 'btn', href: '#course/' + id }, '回課程')));
    const t = App.tenant, rec = App.completeRec(id), onb = c.type === 'onboarding', cd = (rec && rec.date) || App.classDate(id);
    return h('div', { class: 'page narrow' },
      h('div', { class: 'cert' }, h('div', { class: 'cert-in' },
        h('p', { class: 'org' }, t.logo + ' ' + t.name), h('h1', {}, '完訓證明'),
        h('p', { class: 'nm' }, me.name), h('p', {}, me.empId + (me.dept ? '｜' + me.dept : '')),
        h('p', {}, '已完成 ' + c.year + ' 年度' + App.TYPE[c.type].name + '課程'), h('h2', {}, c.emoji + ' ' + c.title),
        h('p', {}, '訓練時數 ' + c.hours + ' 小時｜課後測驗 ' + st.score + ' 分｜' + (onb && cd ? '上課日期 ' + cd : App.ymd(new Date(st.p.quiz.ts)))),
        h('div', { class: 'cert-foot' }, App.charImg('allan', 'smile'), h('p', {}, '講師：Allan Lo 顧問 與 AI 小助手阿拉蕾', h('br'), h('small', {}, '資安學堂｜企業資安教育訓練平台')), App.charImg('arale', 'thumb')))),
      onb ? h('div', { class: 'noprint' }, App.hrBox(id)) : null,
      h('p', { class: 'cta noprint' }, !onb && rec ? App.proofButton(rec, '📄 下載完訓證明（PDF）', 'btn primary') : null, h('button', { class: 'btn' + (rec ? '' : ' primary'), onclick: () => App.print() }, '🖨️ 列印這一頁'), h('a', { class: 'btn', href: '#course/' + id }, '回課程')));
  });

  /* ---------- 保密切結書線上簽署 ---------- */
  App.route(/^nda$/, () => {
    const t = App.tenant, n = t.nda || {}, done = App.findRecords('nda')[0];
    const box = h('div', { class: 'page narrow' });
    if (done) {
      box.append(h('h1', { class: 'ptitle' }, '🤐 ' + (n.title || '保密切結書')), App.say('arale', 'thumb', done.name + ' 已於 ' + App.fmtTime(done.ts) + ' 完成線上簽署。'),
        App.store.get('ndaSig') ? h('img', { class: 'sigimg', src: App.store.get('ndaSig'), alt: '簽名' }) : null, h('p', {}, App.proofButton(done, '📄 下載簽署證明（PDF）', 'btn primary'), ' ', h('a', { class: 'btn', href: '#courses' }, '回課程')));
      return box;
    }
    const cv = h('canvas', { class: 'sig', width: 600, height: 180, 'aria-label': '簽名區' });
    const ctx = cv.getContext('2d');
    let drawing = false, inked = false;
    const pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * (cv.width / r.width), (e.clientY - r.top) * (cv.height / r.height)]; };
    ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.strokeStyle = '#1b2340';
    cv.addEventListener('pointerdown', (e) => { drawing = true; inked = true; cv.setPointerCapture(e.pointerId); ctx.beginPath(); ctx.moveTo(...pos(e)); });
    cv.addEventListener('pointermove', (e) => { if (drawing) { ctx.lineTo(...pos(e)); ctx.stroke(); } });
    cv.addEventListener('pointerup', () => { drawing = false; });
    const checks = (n.points || []).map((x) => h('label', { class: 'ropt' }, h('input', { type: 'checkbox', required: true }), h('span', {}, x)));
    const nameIn = h('input', { placeholder: '請輸入姓名', required: true, autocomplete: 'off' });
    const msg = h('p', { class: 'hint' }, n.note || '');
    box.append(h('h1', { class: 'ptitle' }, '🤐 ' + (n.title || '保密切結書'), h('small', {}, (n.docNo || '') + '｜' + t.name)),
      App.say('allan', 'point', '簽名之前，請逐條確認你瞭解這些義務。有任何疑問，先問人資或資安窗口再簽。'),
      h('form', { class: 'card', onsubmit: (e) => {
        e.preventDefault();
        App.needMe((me) => {
          if (nameIn.value.trim() !== me.name) { msg.textContent = '輸入的姓名與你的學員資料（' + me.name + '）不一致。'; msg.classList.add('err'); return; }
          if (!inked) { msg.textContent = '請在簽名區簽名。'; msg.classList.add('err'); return; }
          App.store.set('ndaSig', cv.toDataURL('image/png'));
          App.addRecord('nda', { doc: (n.docNo || '') + ' ' + (n.title || '保密切結書'), signed: true });
          App.game.addXp(20, '完成保密切結書簽署'); App.game.badge('nda');
          App.render();
        }, '簽署紀錄需要你的姓名與員工編號。');
      } }, h('h3', {}, '我已閱讀並瞭解：'), checks, h('label', { class: 'field' }, h('span', {}, '立切結書人（姓名）'), nameIn),
        h('p', {}, '簽名：'), cv, h('p', {}, h('button', { type: 'button', class: 'btn small', onclick: () => { ctx.clearRect(0, 0, cv.width, cv.height); inked = false; } }, '清除重簽')),
        msg, h('p', {}, h('button', { class: 'btn primary big' }, '確認簽署'))),
      h('p', { class: 'muted' }, '線上簽署會留下姓名、員工編號與時間紀錄；簽名圖檔只存在這台裝置。是否另需簽署紙本正本，依 ' + t.short + ' 的人事規定辦理。'));
    return box;
  });
})();
