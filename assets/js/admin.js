/* 訓練管理（管理區）：年度訓練計畫與核准、場次 QR 簽到、訓練紀錄與報表、企業設定與課程上架狀態 */
(function () {
  'use strict';
  const { h } = App;
  let tab = 'plan', year = null, remote = null, sesPick = null;

  const unlocked = () => sessionStorage.getItem('sa:admin:' + App.tenantId) === '1';
  function gate() {
    const inp = h('input', { type: 'password', placeholder: '管理進入碼', autocomplete: 'off' }), msg = h('p', { class: 'hint' }, '進入碼設定在企業設定檔的 adminPin。它只是避免學員誤入，不是安全機制；個資與成績請以紀錄後端的存取權限管控。');
    return h('div', { class: 'page narrow' }, h('h1', { class: 'ptitle' }, '⚙️ 訓練管理'), App.say('allan', 'smile', '這裡是訓練承辦人與講師用的管理區。'),
      h('form', { class: 'card', onsubmit: (e) => { e.preventDefault(); if (inp.value === String(App.tenant.adminPin || '')) { sessionStorage.setItem('sa:admin:' + App.tenantId, '1'); App.render(); } else { msg.textContent = '進入碼不正確。'; msg.classList.add('err'); } } },
        h('label', { class: 'field' }, h('span', {}, '進入碼'), inp), msg, h('p', {}, h('button', { class: 'btn primary' }, '進入'))));
  }

  /* 年度計畫：以企業設定檔為底。有紀錄後端時，修改存到後端對所有人生效；沒有時存在本機（planOverride），可匯出貼回設定檔 */
  const plans = () => App.tenant.plans || {};
  function savePlan(y, p) {
    const over = App.store.get('planOverride', {});
    over[y] = p;
    App.store.set('planOverride', over);
    App.applyPlans();
    publishSoon();
  }
  /* ---- 有紀錄後端時：修改直接存到後端，所有人看到的就是最新版本 ---- */
  const keyName = () => 'sa:adminkey:' + App.tenantId;
  async function adminKey(again) {
    let k = again ? '' : sessionStorage.getItem(keyName());
    if (!k) { k = await App.ask('請輸入紀錄後端的管理金鑰（部署 Apps Script 時設定的 ADMIN_KEY）', '', 'password'); if (k) sessionStorage.setItem(keyName(), k); }
    return k;
  }
  const pending = () => Object.keys(App.store.get('planOverride', {}));
  let pubTimer = null, pubBusy = false, pubMsg = '';
  function pubState() {
    const el = document.getElementById('pubstate');
    if (!el) return;
    const n = pending().length;
    el.className = 'noprint pubstate ' + (!App.backendUrl() ? 'local' : n ? 'wait' : 'ok');
    el.replaceChildren(!App.backendUrl() ? '💾 尚未設定紀錄後端：這裡的修改只存在你這台裝置。要讓所有人看到，請用「匯出設定」交給網站維護者。'
      : pubBusy ? '⏳ 儲存中…' : n ? h('span', {}, '⚠️ ' + (pubMsg || '有修改尚未存到後端') + '（' + pending().join('、') + ' 年度），目前只有這台裝置看得到。 ', h('button', { class: 'btn small primary', onclick: () => publish(true) }, '存到後端'))
        : '🟢 已連線紀錄後端：這裡的修改會直接存到後端，所有人重新整理後就會看到。');
  }
  function publishSoon() { pubState(); if (!App.backendUrl()) return; clearTimeout(pubTimer); pubTimer = setTimeout(() => publish(false), 800); }
  async function publish(askAgain) {
    if (!App.backendUrl() || pubBusy || !pending().length) return pubState();
    const key = await adminKey(askAgain && /金鑰/.test(pubMsg));
    if (!key) { pubMsg = '尚未輸入管理金鑰'; return pubState(); }
    pubBusy = true; pubState();
    try {
      for (const y of pending()) {
        const sent = JSON.stringify(App.store.get('planOverride', {})[y]);
        await App.pushPlan(y, JSON.parse(sent), key);
        const over = App.store.get('planOverride', {});
        if (JSON.stringify(over[y]) === sent) { delete over[y]; App.store.set('planOverride', over); }   /* 送出期間又改過的，留著下一輪再送 */
      }
      pubMsg = '';
    } catch (e) {
      pubMsg = '存到後端失敗：' + e.message;
      if (/金鑰/.test(e.message)) sessionStorage.removeItem(keyName());
    }
    pubBusy = false; pubState();
    if (pending().length && !pubMsg) publishSoon();
  }
  /* 刪除一個年度的計畫：設定檔裡有的年度會回到設定檔的內容 */
  async function removePlan(y) {
    const inBase = !!App.basePlans[y];
    if (!await App.confirm(inBase ? '把 ' + y + ' 年度計畫還原成企業設定檔的內容？這裡做過的修改會消失。' : '刪除 ' + y + ' 年度計畫？', inBase ? '還原' : '刪除')) return;
    const over = App.store.get('planOverride', {});
    delete over[y]; App.store.set('planOverride', over);
    if (App.backendUrl() && App.store.get('plansRemote', {})[y]) {
      const key = await adminKey();
      if (!key) return;
      try { await App.pushPlan(y, null, key); } catch (e) { if (/金鑰/.test(e.message)) sessionStorage.removeItem(keyName()); App.toast('刪除失敗：' + e.message, 'err'); return; }
    }
    App.applyPlans(); year = null; App.render();
    App.toast(inBase ? '已還原 ' + y + ' 年度計畫' : '已刪除 ' + y + ' 年度計畫');
  }
  const itemTitle = (s) => { const m = s.courseId ? App.courseMeta(s.courseId) : App.libItem(s.libId); return m ? (m.emoji || m.e) + ' ' + (m.title || m.t) : (s.courseId || s.libId); };
  const itemHours = (s) => { const m = s.courseId ? App.courseMeta(s.courseId) : App.libItem(s.libId); return (m && m.hours) || ''; };

  /* 新增年度計畫（如 2028，或補建 2026），或編輯計畫的名稱、文件編號、制訂人與訓練目標 */
  function planDialog(cur) {
    const isNew = !cur, base = plans()[year] || {}, p = cur || {};
    const f = (label, el, hint) => h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', { class: 'hint' }, hint) : null);
    const yr = h('input', { type: 'number', min: 2000, max: 2100, step: 1, required: true, value: isNew ? Math.max(App.now().getFullYear(), ...Object.keys(plans()).map(Number).filter(Boolean)) + 1 : year, disabled: !isNew });
    const title = h('input', { value: p.title || '', placeholder: '留白則為「＜年度＞ 年度資訊安全訓練計畫」', maxlength: 60 });
    const docNo = h('input', { value: p.docNo || (isNew ? base.docNo || '' : ''), maxlength: 30 });
    const prep = h('input', { value: p.preparedBy || (isNew ? base.preparedBy || '' : ''), maxlength: 40 });
    const role = h('input', { value: p.approverRole || (isNew ? base.approverRole || '' : ''), placeholder: '主管', maxlength: 40 });
    const goals = h('textarea', { rows: 5, class: 'notice-text' }, (isNew ? base.goals || [] : p.goals || []).join('\n'));
    const err = h('p', { class: 'hint err' });
    const dlg = App.dialog(h('form', { class: 'dialog-form', onsubmit: (e) => {
      e.preventDefault();
      const y = String(parseInt(yr.value, 10));
      if (!/^\d{4}$/.test(y)) { err.textContent = '請輸入四位數的年度，例如 2028。'; return; }
      if (isNew && plans()[y]) { err.textContent = y + ' 年度已經有計畫了，請直接在「年度」選單切換。'; return; }
      const np = Object.assign(isNew ? { approvedBy: '', approvedDate: '', sessions: [] } : p, { title: title.value.trim() || y + ' 年度資訊安全訓練計畫', docNo: docNo.value.trim(), preparedBy: prep.value.trim(), approverRole: role.value.trim() || '主管',
        goals: goals.value.split('\n').map((x) => x.trim()).filter(Boolean) });
      savePlan(y, np); year = y; dlg.close(); App.render();
      App.toast(isNew ? '已建立 ' + y + ' 年度計畫，接著在下方新增場次。' : '已更新計畫資訊');
    } },
      h('h2', {}, isNew ? '＋ 新增年度計畫' : '✏️ 編輯計畫資訊'),
      isNew ? h('p', { class: 'hint' }, '可以建立下一年度（如 2028），也可以補建過去的年度（如 2026）。文件編號、制訂人與訓練目標先帶入 ' + year + ' 年度的內容，可直接修改。') : null,
      f('年度', yr), f('計畫名稱', title, ''), f('文件編號', docNo), f('制訂人／單位', prep), f('核准人職稱', role), f('訓練目標（一行一項）', goals), err,
      h('div', { class: 'dialog-actions' }, h('button', { class: 'btn primary' }, isNew ? '建立' : '儲存'), h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'))), 'wide');
  }

  function planTab() {
    setTimeout(pubState, 0);
    const ys = Object.keys(plans()).sort();
    if (!year || !plans()[year]) {   /* 預設顯示接下來有場次的年度；沒有的話顯示最後一個排了場次的年度 */
      const up = App.sessions(null, true).find((s) => s.date >= App.ymd()), has = ys.filter((y) => (plans()[y].sessions || []).length);
      year = (up && String(up.year)) || has[has.length - 1] || ys[ys.length - 1] || String(App.now().getFullYear() + 1);
    }
    const p = plans()[year] || { title: year + ' 年度資訊安全訓練計畫', preparedBy: '', approverRole: '主管', approvedBy: '', approvedDate: '', goals: [], sessions: [] };
    const edit = (s, k, ph, w) => h('input', { value: s[k] || '', placeholder: ph, style: { width: w || '100%' }, onchange: (e) => { s[k] = e.target.value.trim(); savePlan(year, p); } });
    const opts = [h('optgroup', { label: '平台課程' }, App.courses().filter((c) => c.type !== 'onboarding').map((c) => h('option', { value: 'c:' + c.id }, c.id + ' ' + c.title))),
      App.LIBRARY.filter((c) => c.cat !== 'game').map((c) => h('optgroup', { label: '資料庫｜' + c.name }, c.items.map((x) => h('option', { value: 'l:' + x.id }, x.t))))];
    const sel = h('select', {}, opts);
    const types = { onboarding: 0, annual: 0, pro: 0 }, onbs = App.courses().filter((c) => c.type === 'onboarding' && String(c.year) === String(year));
    p.sessions = p.sessions.filter((s) => !App.selfPaced(s.courseId));
    p.sessions.forEach((s) => { const m = s.courseId && App.courseMeta(s.courseId); if (m) types[m.type] += 1; });
    const proN = new Set(p.sessions.map((s) => s.courseId).filter((id) => (App.courseMeta(id) || {}).type === 'pro')).size;
    return h('div', {},
      h('div', { class: 'noprint toolbar' }, h('label', {}, '年度 ', h('select', { onchange: (e) => { year = e.target.value; App.render(); } }, ys.map((y) => h('option', { value: y, selected: y === year }, y + (App.planShown(y) ? '' : '（前台不顯示）'))))),
        h('button', { class: 'btn small primary', onclick: () => planDialog() }, '＋ 新增年度計畫'), h('button', { class: 'btn small', onclick: () => planDialog(p) }, '✏️ 編輯計畫資訊'),
        h('button', { class: 'btn small', onclick: () => App.print() }, '🖨️ 列印計畫表'), h('button', { class: 'btn small', onclick: () => exportPlan(p) }, '匯出設定（貼回 tenant.js）'),
        !App.basePlans[year] || (App.store.get('planOverride', {})[year] || App.store.get('plansRemote', {})[year]) ? h('button', { class: 'btn small ghost', onclick: () => removePlan(year) }, App.basePlans[year] ? '還原為設定檔內容' : '刪除這份計畫') : null),
      h('p', { id: 'pubstate', class: 'noprint pubstate' }),
      h('p', { class: 'noprint showbar' + (App.planShown(year) ? ' on' : '') },
        h('label', {}, h('input', { type: 'checkbox', checked: App.planShown(year), onchange: (e) => { p.show = e.target.checked; savePlan(year, p); App.render(); } }), ' 在前台顯示這份計畫（學員的「年度計畫」頁、首頁的接下來的課、課程頁的場次）'),
        h('small', { class: 'muted' }, typeof p.show === 'boolean' ? '已手動設定。' : '未設定時，前台只顯示今年度與明年度的計畫。',
          typeof p.show === 'boolean' ? h('button', { class: 'btn small ghost', onclick: () => { delete p.show; savePlan(year, p); App.render(); } }, '改回自動') : null)),
      h('div', { class: 'sheet' },
        h('h2', {}, App.tenant.name), h('h3', {}, p.title + (p.docNo ? '（' + p.docNo + '）' : '')),
        h('h4', {}, '一、訓練目標'), h('ol', {}, (p.goals || []).map((g) => h('li', {}, g))),
        h('h4', {}, '二、課程與場次'),
        h('table', { class: 'tbl plan' }, h('thead', {}, h('tr', {}, ['日期', '時間', '課程', '時數', '方式', '地點', '講師', '簽到碼', ''].map((x) => h('th', { class: x === '簽到碼' || x === '' ? 'noprint' : '' }, x)))),
          h('tbody', {}, p.sessions.slice().sort((a, b) => a.date.localeCompare(b.date)).map((s) => h('tr', {},
            h('td', {}, h('input', { type: 'date', value: s.date, onchange: (e) => { s.date = e.target.value; savePlan(year, p); App.render(); } })),
            h('td', {}, edit(s, 'time', '14:00-17:00', '7.5em')), h('td', {}, itemTitle(s), s.note ? h('small', { class: 'muted' }, s.note) : null), h('td', {}, itemHours(s)),
            h('td', {}, edit(s, 'mode', '實體／線上', '6em')), h('td', {}, edit(s, 'place', '地點')), h('td', {}, edit(s, 'instructor', '講師')),
            h('td', { class: 'noprint' }, edit(s, 'code', '簽到碼', '6em')),
            h('td', { class: 'noprint' }, s.courseId && App.courseMeta(s.courseId) ? h('button', { class: 'btn small', title: '這個場次的課程簡介與上課通知', onclick: () => App.shareCourse(App.courseMeta(s.courseId), s.id) }, '📣 通知') : null, ' ', h('button', { class: 'btn small ghost', title: '刪除場次', onclick: () => { App.confirm('刪除這個場次？', '刪除').then((ok) => { if (ok) { p.sessions.splice(p.sessions.indexOf(s), 1); savePlan(year, p); App.render(); } }); } }, '✕')))))),
        onbs.length ? h('p', {}, h('b', {}, '新進人員課程（不排場次）：'), onbs.map((c) => c.title + '（' + c.hours + ' 小時）').join('、') + '。新人到職當日於平台自行上課並登記上課日期，完成課後測驗、守則簽收與保密切結書後，下載完訓證明（PDF）交人資單位留存。') : null,
        p.sessions.length ? null : h('p', { class: 'hint noprint' }, '這個年度還沒有場次。請在下方選課程後按「＋ 加入」，再調整日期、時間、地點與講師。'),
        h('p', { class: 'noprint' }, '新增場次：', sel, ' ', h('button', { class: 'btn small', onclick: () => {
          const [k, id] = sel.value.split(':'), n = { id: 'S' + Date.now().toString(36).toUpperCase(), date: year + '-01-01', time: '14:00-17:00', mode: '實體', place: '', instructor: '', code: Math.random().toString(36).slice(2, 7).toUpperCase() };
          n[k === 'c' ? 'courseId' : 'libId'] = id; p.sessions.push(n); savePlan(year, p); App.render(); } }, '＋ 加入')),
        h('h4', {}, '三、法規與制度要求檢核'),
        h('ul', { class: 'checks' },
          h('li', { class: onbs.length ? 'ok' : 'ng' }, '新進人員到職資安宣導（含政策、守則與保密切結書）：' + (onbs.length ? '到職當日自行上課，不排場次；以完訓證明交人資留存' : '本年度尚未上架新進人員課程')),
          h('li', { class: types.annual ? 'ok' : 'ng' }, '年度資安宣導至少 1 次（每次 3 小時）：已排 ' + types.annual + ' 場'),
          h('li', { class: proN >= 4 ? 'ok' : 'ng' }, '資安專業課程至少 4 門（每門 3 小時）：已排 ' + proN + ' 門'),
          h('li', { class: 'ok' }, '所有課程均含課後測驗，簽到與成績留存紀錄')),
        h('h4', {}, '四、核准'),
        h('table', { class: 'tbl sign' }, h('tbody', {}, h('tr', {}, h('th', {}, '制訂'), h('td', {}, p.preparedBy || ''), h('th', {}, '核准（' + (p.approverRole || '主管') + '）'),
          h('td', {}, p.approvedBy ? p.approvedBy + '　' + p.approvedDate : h('span', { class: 'muted' }, '尚未核准'))))),
        h('p', { class: 'noprint' }, p.approvedBy ? h('button', { class: 'btn small ghost', onclick: () => { p.approvedBy = ''; p.approvedDate = ''; savePlan(year, p); App.render(); } }, '撤回核准（計畫有調整時）')
          : h('button', { class: 'btn primary', onclick: () => { App.ask('核准人姓名（' + (p.approverRole || '主管') + '）').then((n) => { if (n) { p.approvedBy = n; p.approvedDate = App.ymd(); savePlan(year, p); App.addRecord('plan-approve', { doc: p.title, approver: n }); App.render(); } }); } }, '主管核准本計畫'))));
  }
  function exportPlan(p) {
    const txt = '/* 貼到 tenants/' + App.tenantId + '/tenant.js 的 plans 內，取代 ' + year + ' 年的內容 */\n' + year + ': ' + JSON.stringify(p, null, 2) + '\n';
    const ta = h('textarea', { class: 'code', readonly: true, rows: 16 }, txt);
    App.dialog(h('div', { class: 'dialog-form wide' }, h('h2', {}, '匯出年度計畫設定'), h('p', { class: 'hint' }, App.backendUrl() ? '已連線紀錄後端，修改會直接對所有人生效，不需要匯出。這份內容可當作備份，或交給網站維護者寫回企業設定檔。' : '管理區的調整（含新增的年度計畫）只存在你這台裝置。要讓所有學員看到，請把下面的內容交給網站維護者貼回企業設定檔（或請 Claude Code 代為更新）。'), ta,
      h('div', { class: 'dialog-actions' }, h('button', { class: 'btn primary', onclick: () => { ta.select(); navigator.clipboard && navigator.clipboard.writeText(txt).then(() => App.toast('已複製')); } }, '複製'))), 'wide');
  }

  /* 場次簽到：QR Code 投影給學員掃描 */
  function qrTab() {
    const ses = App.sessions(null, true);
    if (!ses.length) return h('p', { class: 'muted' }, '年度計畫還沒有場次。');
    const today = App.ymd();
    if (!sesPick || !ses.find((s) => s.id === sesPick)) sesPick = (ses.find((s) => s.date >= today) || ses[ses.length - 1]).id;
    const s = ses.find((x) => x.id === sesPick);
    const url = location.origin + location.pathname + '?t=' + App.tenantId + '#checkin/' + s.id + '/' + encodeURIComponent(s.code || '');
    const qr = window.qrcode(0, 'M');
    qr.addData(url); qr.make();
    const list = allRecords().filter((r) => r.type === 'checkin' && r.sessionId === s.id);
    return h('div', {}, h('p', { class: 'noprint' }, '場次 ', h('select', { onchange: (e) => { sesPick = e.target.value; App.render(); } }, ses.map((x) => h('option', { value: x.id, selected: x.id === sesPick }, x.date + ' ' + itemTitle(x))))),
      h('div', { class: 'qrbox' }, h('div', { class: 'qr', html: qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }) }),
        h('div', {}, h('h2', {}, itemTitle(s)), h('p', {}, s.date + ' ' + (s.time || '') + '｜' + s.mode + '｜' + (s.place || '')), h('p', { class: 'code-big' }, '簽到碼　', h('b', {}, s.code || '')),
          h('p', {}, '① 手機掃描 QR Code　② 填姓名與員工編號　③ 按「我要簽到」'), h('p', { class: 'muted small' }, url))),
      h('h3', {}, '已簽到（' + list.length + '）', remote ? '' : h('small', { class: 'muted' }, '　目前只看得到這台裝置的紀錄；載入後端紀錄請到「訓練紀錄」分頁')),
      list.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['時間', '姓名', '員工編號', '部門'].map((x) => h('th', {}, x)))), h('tbody', {}, list.map((r) => h('tr', {}, h('td', {}, App.fmtTime(r.ts)), h('td', {}, r.name), h('td', {}, r.empId), h('td', {}, r.dept))))) : h('p', { class: 'muted' }, '還沒有人簽到。'));
  }

  /* 訓練紀錄 */
  const allRecords = () => remote || App.records();
  async function loadRemote() {
    const url = App.tenant.backend && App.tenant.backend.url;
    const key = await adminKey();
    if (!key) return;
    try {
      const out = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'action=list&tenant=' + encodeURIComponent(App.tenantId) + '&key=' + encodeURIComponent(key))).json();
      if (!out.ok) throw new Error(out.error || '後端拒絕');
      remote = out.records.map((r) => Object.assign({}, r, { ts: +r.ts, pass: r.pass === true || r.pass === 'true', score: r.score === '' ? undefined : +r.score }));
      App.toast('已載入 ' + remote.length + ' 筆後端紀錄');
    } catch (e) { if (/金鑰/.test(e.message)) sessionStorage.removeItem(keyName()); App.toast('載入失敗：' + e.message, 'err'); }
    App.render();
  }
  function recTab() {
    const recs = allRecords(), hasBackend = !!(App.tenant.backend && App.tenant.backend.url);
    const courses = App.courses();
    /* 每門課、每位學員一列：簽到、最高分、是否完訓 */
    const report = (c) => {
      const by = new Map();
      recs.filter((r) => r.courseId === c.id && r.empId).forEach((r) => {
        const x = by.get(r.empId) || { name: r.name, empId: r.empId, dept: r.dept, checkin: null, mode: '', score: null, pass: false, tries: 0, date: '', dts: 0, done: null };
        if (r.type === 'checkin' && (!x.checkin || r.ts < x.checkin)) { x.checkin = r.ts; x.mode = r.mode; }
        if (r.type === 'checkin' && r.date && !x.done && r.ts >= x.dts) { x.date = String(r.date).slice(0, 10); x.dts = r.ts; }   /* 新人自行登記的上課日期，以最後一次登記為準 */
        if (r.type === 'complete' && !x.done) { x.done = r; if (r.date) x.date = String(r.date).slice(0, 10); }
        if (r.type === 'quiz') { x.tries += 1; if (x.score === null || r.score > x.score) x.score = r.score; if (r.pass) x.pass = true; }
        by.set(r.empId, x);
      });
      return [...by.values()].sort((a, b) => a.empId.localeCompare(b.empId));
    };
    /* 每位學員最早的一筆簽署紀錄（守則簽收、保密切結書），可下載 PDF 證明 */
    const signed = (type) => { const m = new Map(); recs.filter((r) => r.type === type && r.empId).sort((a, b) => a.ts - b.ts).forEach((r) => { if (!m.has(r.empId)) m.set(r.empId, r); }); return m; };
    const proofCell = (m, id) => h('td', {}, m.has(id) ? [h('span', { class: 'printonly' }, '✅ ' + App.fmtTime(m.get(id).ts)), App.proofButton(m.get(id), '✅ PDF', 'btn small noprint')] : '—');
    const nda = signed('nda'), ack = signed('ack');
    App.proofPool = recs;   /* 讓完訓證明查得到同一位學員的守則簽收與保密切結書紀錄 */
    const allProofs = [...ack.values(), ...nda.values(), ...recs.filter((r) => r.type === 'complete' && r.empId && App.selfPaced(r.courseId))];
    return h('div', {},
      h('div', { class: 'noprint toolbar' },
        hasBackend ? h('button', { class: 'btn small primary', onclick: loadRemote }, remote ? '↻ 重新載入後端紀錄' : '載入全公司紀錄（後端）') : h('span', { class: 'pill' }, '未設定紀錄後端：只看得到這台裝置的紀錄'),
        h('button', { class: 'btn small', onclick: () => App.downloadCsv(recs, App.tenantId + '_訓練紀錄_' + App.ymd() + '.csv') }, '匯出全部紀錄（CSV）'), h('button', { class: 'btn small', onclick: () => App.print() }, '🖨️ 列印簽到暨測驗紀錄表'),
        allProofs.length ? h('button', { class: 'btn small', onclick: async (e) => { e.target.disabled = true; for (const r of allProofs) { await App.downloadProof(r); await new Promise((ok) => setTimeout(ok, 400)); } e.target.disabled = false; } }, '📄 下載全部簽署與完訓證明（' + allProofs.length + ' 份 PDF）') : null),
      hasBackend ? null : h('p', { class: 'hint' }, '要彙整全公司的簽到與成績，請依 backend/README.md 部署 Google 試算表後端，並把網址填入企業設定檔的 backend.url。'),
      courses.map((c) => { const rows = report(c); return h('div', { class: 'sheet' }, h('h3', {}, c.emoji + ' ' + c.title + '　教育訓練簽到暨測驗紀錄表'),
        h('p', { class: 'muted' }, App.tenant.name + '｜' + c.year + ' 年度｜' + App.TYPE[c.type].name + '｜' + c.hours + ' 小時｜應到人數請對照人事名冊'),
        rows.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['員工編號', '姓名', '部門', c.type === 'onboarding' ? '上課日期（自填）' : '簽到時間', '方式', '測驗最高分', '次數', '結果'].concat(c.type === 'onboarding' ? ['守則簽收', '保密切結書', '完訓證明'] : []).map((x) => h('th', {}, x)))),
          h('tbody', {}, rows.map((r) => h('tr', {}, h('td', {}, r.empId), h('td', {}, r.name), h('td', {}, r.dept), h('td', {}, c.type === 'onboarding' ? (r.date || '—') : r.checkin ? App.fmtTime(r.checkin) : '—'), h('td', {}, r.mode || ''), h('td', {}, r.score === null ? '—' : r.score), h('td', {}, r.tries || ''),
            h('td', {}, r.pass && r.checkin ? '✅ 完訓' : r.pass ? '測驗及格' : '未完成'), c.type === 'onboarding' ? [proofCell(ack, r.empId), proofCell(nda, r.empId), h('td', {}, r.done ? App.proofButton(r.done, '📄 PDF', 'btn small noprint') : '—')] : null)))) : h('p', { class: 'muted' }, '尚無紀錄。')); }));
  }

  /* 企業設定與上架狀態 */
  function setTab() {
    const t = App.tenant, r = t.rules || {}, topics = Object.keys(r.topics || {});
    const ALL = ['basic', 'info', 'account', 'endpoint', 'mail', 'physical', 'remote', 'ip', 'leave', 'violation'];
    return h('div', {},
      h('div', { class: 'card' }, h('h3', {}, '🏢 目前企業：' + t.name), h('table', { class: 'tbl' }, h('tbody', {},
        [['企業代號（網址 ?t=）', t.id], ['資訊安全政策', t.policy ? (t.policy.docNo || '') + ' ' + (t.policy.version || '') + '｜' + (t.policy.statement || '').slice(0, 40) + '…' : '未設定'],
          ['員工資安守則', r.title ? (r.docNo || '') + ' ' + r.title + ' ' + (r.version || '') + '｜' + topics.length + ' / 10 個主題' + (topics.length < 10 ? '（未對應：' + ALL.filter((k) => !topics.includes(k)).join('、') + '）' : '') : '未設定'],
          ['通報窗口', App.fill('{{contact}}')], ['保密切結書', (t.nda && ((t.nda.docNo || '') + ' ' + t.nda.title)) || '未設定'],
          ['紀錄後端', t.backend && t.backend.url ? '已設定（Google 試算表）：訓練紀錄會彙整，年度計畫的修改對所有人生效' : '未設定：紀錄與年度計畫的修改只存在各自的瀏覽器']].map(([k, v]) => h('tr', {}, h('th', {}, k), h('td', {}, v))))),
        h('p', { class: 'hint' }, '更換政策與守則：把企業的 Word 檔交給 Claude Code，執行 /tenant-new（或 python3 tools/import_tenant.py），就會產生 tenants/<代號>/ 的設定檔。課程內容不用改，黑板會自動顯示該企業的條文。')),
      h('div', { class: 'card' }, h('h3', {}, '📦 已上架課程'), h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['代號', '課程', '類別', '時數', '單元', '台詞', '題庫', '語音', '簡介／通知'].map((x) => h('th', {}, x)))),
        h('tbody', {}, App.courses().map((c) => h('tr', {}, h('td', {}, c.id), h('td', {}, h('a', { href: '#course/' + c.id }, c.title)), h('td', {}, App.TYPE[c.type].name), h('td', {}, c.hours), h('td', {}, c.units), h('td', {}, c.lines), h('td', {}, c.questions), h('td', {}, c.voiced ? '🔊' : '瀏覽器語音'), h('td', {}, App.shareButton(c)))))),
        h('p', { class: 'hint' }, '新增課程：在 Claude Code 輸入 /course-topics 取得當年度熱門主題建議，確認後輸入 /course-build 產生教材、題庫與語音並自動上架。')));
  }

  App.route(/^admin$/, () => {
    if (!unlocked()) return gate();
    const TABS = [['plan', '📅 年度計畫'], ['qr', '✍️ 場次簽到'], ['rec', '📊 訓練紀錄'], ['set', '⚙️ 企業與課程']];
    return h('div', { class: 'page admin' }, h('h1', { class: 'ptitle noprint' }, '⚙️ 訓練管理', h('small', {}, App.tenant.short + '｜訓練管理')),
      h('div', { class: 'tabs noprint' }, TABS.map(([k, n]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), onclick: () => { tab = k; App.render(); } }, n))),
      { plan: planTab, qr: qrTab, rec: recTab, set: setTab }[tab]());
  });
})();
