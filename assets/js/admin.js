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
      /* 員工名冊（後端第 3 版起）：舊版後端沒有這個功能，回覆裡不會有 roster */
      const ro = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'action=roster&tenant=' + encodeURIComponent(App.tenantId) + '&key=' + encodeURIComponent(key))).json().catch(() => ({}));
      rosterRemote = Array.isArray(ro.roster) ? 'ok' : 'old';
      if (ro.targets && typeof ro.targets === 'object') targetsMem = ro.targets;
      if (Array.isArray(ro.roster)) setRoster(ro.roster.map(cleanPerson).filter((x) => x.empId));
      App.toast('已載入 ' + remote.length + ' 筆後端紀錄' + (Array.isArray(ro.roster) ? '、名冊 ' + ro.roster.length + ' 人' : ''));
    } catch (e) { if (/金鑰/.test(e.message)) sessionStorage.removeItem(keyName()); App.toast('載入失敗：' + e.message, 'err'); }
    App.render();
  }
  function recTab() {
    const recs = allRecords().filter((r) => !App.authOn() || r.role === 'employee'), hasBackend = !!(App.tenant.backend && App.tenant.backend.url);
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
        h('p', {}, h('b', {}, '本公司的專屬網址：'), h('code', { class: 'code', style: { display: 'block', wordBreak: 'break-all' } }, location.origin + location.pathname.replace(/index\.html$/, '') + '?t=' + t.id),
          h('button', { class: 'btn small', onclick: async () => { try { await navigator.clipboard.writeText(location.origin + location.pathname.replace(/index\.html$/, '') + '?t=' + t.id); App.toast('已複製網址'); } catch (e) { App.toast('請手動複製上面的網址'); } } }, '📋 複製網址')),
        h('ul', { class: 'hint' }, h('li', {}, '每家企業有自己的網址（結尾的 ?t=企業代號 決定是哪一家）、自己的管理進入碼、自己的 Google 試算表與金鑰；同仁用這個網址進來，看到的就是本公司的政策、年度計畫與名單。'),
          h('li', {}, '政策與守則、年度計畫、員工名單、應訓名單：由本公司承辦人在這個管理區自行設定。'),
          h('li', {}, '公司名稱、通報窗口、保密切結書、管理進入碼與後端網址：寫在平台的企業設定檔，由平台維護者（Allan 顧問）設定。新增一家企業也是由平台維護者建立。'))),
      h('div', { class: 'card' }, h('h3', {}, '📦 已上架課程'), h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['代號', '課程', '類別', '時數', '單元', '台詞', '題庫', '語音', '簡介／通知'].map((x) => h('th', {}, x)))),
        h('tbody', {}, App.courses().map((c) => h('tr', {}, h('td', {}, c.id), h('td', {}, h('a', { href: '#course/' + c.id }, c.title)), h('td', {}, App.TYPE[c.type].name), h('td', {}, c.hours), h('td', {}, c.units), h('td', {}, c.lines), h('td', {}, c.questions), h('td', {}, c.voiced ? '🔊' : '瀏覽器語音'), h('td', {}, App.shareButton(c)))))),
        h('p', { class: 'hint' }, '新增課程：在 Claude Code 輸入 /course-topics 取得當年度熱門主題建議，確認後輸入 /course-build 產生教材、題庫與語音並自動上架。')));
  }

  /* ---------- 員工名冊：登入帳號與未完訓比對的依據。含個人資料：有後端時只存在後端（需金鑰），這裡只放在記憶體；不進網站檔案 ---------- */
  let rosterRemote = '', rosterMem = null;   /* rosterRemote：''＝還沒向後端要過；'ok'；'old'＝後端是舊版 */
  const nid = (s) => String(s || '').trim().toUpperCase();
  const cleanPerson = (x) => ({ empId: nid(x.empId), name: String(x.name || '').trim(), dept: String(x.dept || '').trim(), group: String(x.group || '').trim(), email: String(x.email || '').trim() });
  const roster = () => (App.backendUrl() ? rosterMem || [] : App.store.get('roster', []));
  const setRoster = (list) => { if (App.backendUrl()) { rosterMem = list; App.store.del('roster'); } else App.store.set('roster', list); };
  /* 各課程的應訓名單：沒有指定時依類別（年度宣導＝全體；專業課程＝資訊與資安人員；新進人員課程＝新進人員） */
  let targetsMem = null;
  const targets = () => (App.backendUrl() ? targetsMem || {} : App.store.get('targets', {}));
  async function saveTarget(courseId, ids) {
    if (!App.backendUrl()) { const m = App.store.get('targets', {}); if (ids) m[courseId] = ids; else delete m[courseId]; App.store.set('targets', m); return; }
    const key = await adminKey();
    if (!key) throw new Error('需要管理金鑰');
    const out = await App.post({ action: 'saveDoc', key, name: 'target:' + courseId, doc: ids ? { ids } : null });
    if (!out || !out.ok) { if (out && /金鑰/.test(out.error || '')) sessionStorage.removeItem(keyName()); throw new Error((out && out.error === 'bad request' ? '後端是舊版，請更新 Apps Script' : out && out.error) || '後端拒絕'); }
    if (!(+out.version >= 6)) throw new Error('後端是舊版，請更新 Apps Script');
    targetsMem = targetsMem || {}; if (ids) targetsMem[courseId] = ids; else delete targetsMem[courseId];
  }
  const defaultTarget = (c, ros) => (c.type === 'annual' ? ros : c.type === 'pro' ? ros.filter(isPro) : ros.filter(isNew));
  const targetOf = (c, ros) => { const ex = targets()[c.id]; if (!Array.isArray(ex)) return defaultTarget(c, ros); const s = new Set(ex.map(nid)); return ros.filter((x) => s.has(x.empId)); };
  function targetDialog(c) {
    const ros = roster(), explicit = Array.isArray(targets()[c.id]), sel = new Set(targetOf(c, ros).map((x) => x.empId));
    const DEF = { annual: '全體員工', pro: '類別含「資訊」或「資安」的人', onboarding: '類別含「新進」的人' }[c.type];
    const q = h('input', { placeholder: '用代號、姓名、部門或類別篩選', maxlength: 40 }), box = h('div', { class: 'picklist' }), info = h('p', { class: 'hint' }), save = h('button', { class: 'btn primary' }, '儲存應訓名單');
    const shown = () => { const k = q.value.trim().toLowerCase(); return k ? ros.filter((x) => [x.empId, x.name, x.dept, x.group].join(' ').toLowerCase().includes(k)) : ros; };
    const count = () => { info.classList.remove('err'); info.textContent = '已選 ' + sel.size + ' 人／名單共 ' + ros.length + ' 人'; };
    const paint = () => { box.replaceChildren(...shown().map((x) => h('label', {}, h('input', { type: 'checkbox', checked: sel.has(x.empId), onchange: (e) => { if (e.target.checked) sel.add(x.empId); else sel.delete(x.empId); count(); } }),
      h('b', {}, x.empId), ' ' + x.name, h('small', {}, [x.dept, x.group].filter(Boolean).join('｜'))))); count(); };
    q.addEventListener('input', paint);
    const all = (on) => { shown().forEach((x) => (on ? sel.add(x.empId) : sel.delete(x.empId))); paint(); };
    const run = async (ids, done) => { save.disabled = true; try { await saveTarget(c.id, ids); dlg.close(); App.render(); App.toast(done); } catch (e) { info.textContent = '儲存失敗：' + e.message; info.classList.add('err'); save.disabled = false; } };
    const dlg = App.dialog(h('form', { class: 'dialog-form', onsubmit: (e) => { e.preventDefault(); if (!sel.size) { info.textContent = '至少要勾選一位；如果這門課不指定對象，請按「改回預設」。'; info.classList.add('err'); return; } run([...sel], '已儲存「' + c.title + '」的應訓名單 ' + sel.size + ' 人'); } },
      h('h2', {}, '🎯 應訓名單｜' + c.title),
      h('p', {}, explicit ? '目前是指定名單。' : '目前是預設：' + DEF + '。', '勾選這門課要上的同仁，統計的應訓人數、完訓率與未完訓名單都會以這份名單為準。'),
      h('p', {}, q), h('p', { class: 'noprint' }, h('button', { type: 'button', class: 'btn small', onclick: () => all(true) }, '全選（篩選結果）'), ' ', h('button', { type: 'button', class: 'btn small', onclick: () => all(false) }, '全部取消（篩選結果）')),
      box, info,
      h('div', { class: 'dialog-actions' }, save, explicit ? h('button', { type: 'button', class: 'btn', onclick: () => run(null, '已改回預設') }, '改回預設（' + DEF + '）') : null, h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'))), 'wide');
    paint();
  }
  const isPro = (x) => /資訊|資安|IT|MIS|專業/i.test(x.group), isNew = (x) => /新進|新人/.test(x.group);
  const csvDown = (rows, name) => { const txt = '﻿' + rows.map((a) => a.map((v) => { let s = String(v === null || v === undefined ? '' : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; }).join(',')).join('\r\n');
    const a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'text/csv' })), download: name }); document.body.append(a); a.click(); a.remove(); };
  /* 名單文字（Excel 貼上的 Tab 分隔，或 CSV）：員工代號、姓名、部門、類別、電子信箱；第一列是標題時自動略過 */
  function parseRoster(txt) {
    const out = new Map();
    const cells = (line) => { if (line.includes('\t')) return line.split('\t'); const c = []; let cur = '', q = false;
      for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { cur += '"'; i += 1; } else if (ch === '"') q = false; else cur += ch; } else if (ch === '"') q = true; else if (ch === ',' || ch === '，') { c.push(cur); cur = ''; } else cur += ch; }
      c.push(cur); return c; };
    txt.replace(/^﻿/, '').split(/\r?\n/).forEach((line) => {
      if (!line.trim()) return;
      const c = cells(line).map((s) => s.trim());
      if (/員工編號|員工代號|工號|empid|編號|代號|帳號/i.test(c[0])) return;
      const x = cleanPerson({ empId: c[0], name: c[1], dept: c[2], group: c[3], email: c[4] });
      if (x.empId) out.set(x.empId, x);
    });
    return [...out.values()];
  }
  async function rosterDialog() {
    if (App.backendUrl() && rosterRemote === '') { await loadRemote(); if (rosterRemote === '') return; }   /* 先取得後端現有的名單，避免用空白名單蓋掉 */
    const cur = roster(), be = !!App.backendUrl();
    const ta = h('textarea', { class: 'notice-text', rows: 11, placeholder: '員工代號\t姓名\t部門\t類別\t電子信箱\nA001\t王小明\t業務部\t\tming@example.com\nA002\t陳小華\t資訊部\t資訊\thua@example.com\nA003\t林新人\t管理部\t新進\t' },
      cur.map((x) => [x.empId, x.name, x.dept, x.group, x.email].join('\t')).join('\n'));
    const info = h('p', { class: 'hint' });
    const count = () => { const l = parseRoster(ta.value); info.textContent = '辨識到 ' + l.length + ' 人（資訊與資安人員 ' + l.filter(isPro).length + ' 人、新進人員 ' + l.filter(isNew).length + ' 人' + '）'; return l; };
    ta.addEventListener('input', count);
    const file = h('input', { type: 'file', accept: '.csv,.txt,.tsv,text/csv,text/plain', onchange: async (e) => { const f = e.target.files[0]; if (!f) return;
      const buf = await f.arrayBuffer(); let txt = new TextDecoder('utf-8').decode(buf);
      if (txt.includes('�')) try { txt = new TextDecoder('big5').decode(buf); } catch (x) { /* 沿用 UTF-8 的結果 */ }   /* Excel 另存的 CSV 常是 Big5 */
      ta.value = txt; count(); } });
    const btn = h('button', { class: 'btn primary' }, be ? '上傳名單' : '儲存名冊');
    const dlg = App.dialog(h('form', { class: 'dialog-form', onsubmit: async (e) => {
      e.preventDefault();
      const list = count();
      if (!be) { setRoster(list.map(cleanPerson)); dlg.close(); App.render(); App.toast('已儲存名冊 ' + list.length + ' 人（這台裝置）'); return; }
      const key = await adminKey();
      if (!key) return;
      btn.disabled = true;
      try {
        const out = await App.post({ action: 'saveRoster', key, roster: list });
        if (out && out.ok && out.saved !== undefined) {
          rosterRemote = out.version >= 4 ? 'ok' : 'old';
          setRoster(list.map(cleanPerson));
          await App.loadPlans();   /* 名冊有人之後，平台就改為員工登入模式 */
          dlg.close(); App.render();
          App.toast('已上傳名單 ' + out.saved + ' 人' + (rosterRemote === 'old' ? '；後端是舊版，還不能登入，請更新 Apps Script' : ''));
        } else if (out && out.error && out.error !== 'bad request') { if (/金鑰/.test(out.error)) sessionStorage.removeItem(keyName()); throw new Error(out.error); }
        else { rosterRemote = 'old'; throw new Error('後端是舊版，還不能保存名單（請更新 Apps Script）'); }
      } catch (err) { info.textContent = '上傳失敗：' + err.message; info.classList.add('err'); btn.disabled = false; }
    } },
      h('h2', {}, '👥 員工名單' + (be ? '（批次上傳）' : '')),
      h('p', {}, '選擇 CSV 檔，或從 Excel 複製後直接貼上（一人一列）。欄位依序是：', h('b', {}, '員工代號、姓名、部門、類別、電子信箱'), '。'),
      h('p', {}, file),
      h('ul', { class: 'hint' },
        be ? h('li', {}, '名單上的人才能登入上課；', h('b', {}, '送出的名單會取代原本的名單'), '，不在名單上的人（例如離職）就不能再登入。') : h('li', {}, '貼上的內容會取代原本的名冊。'),
        be ? h('li', {}, '同仁用「員工代號」登入，不需要密碼；登入後畫面會顯示名單上的姓名請本人確認。代號不分大小寫。') : null,
        h('li', {}, '類別留白＝一般員工（年度宣導）；「資訊」或「資安」＝另外要上 4 門專業課程；「新進」＝本年度新進人員。兩種都是就寫「資訊、新進」。')),
      ta, info,
      h('p', { class: 'hint' }, be ? '名單含個人資料，只會存在公司的後端試算表（roster 工作表，讀寫都需要管理金鑰）。不會寫進網站檔案，也不會留在這台裝置。' : '名冊含個人資料，只存在你這台裝置的瀏覽器，不會寫進網站的任何檔案。'),
      h('div', { class: 'dialog-actions' }, btn,
        h('button', { type: 'button', class: 'btn', onclick: () => csvDown([['員工代號', '姓名', '部門', '類別', '電子信箱'], ['A001', '王小明', '業務部', '', 'ming@example.com'], ['A002', '陳小華', '資訊部', '資訊', 'hua@example.com']], '員工名單範本.csv') }, '下載範本'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'))), 'wide');
    count();
  }

  /* 訓練統計：依年度彙整各類課程的參訓、測驗與完訓情形 */
  let statYear = null;
  function statTab() {
    const auth = App.authOn(), raw = allRecords();
    const recs = raw.filter((r) => r.empId && (!auth || r.role === 'employee')).map((r) => Object.assign({}, r, { empId: nid(r.empId) })), hasBackend = !!App.backendUrl();
    const guests = raw.filter((r) => r.role === 'guest' && r.type === 'view').sort((a, b) => b.ts - a.ts);
    const ros = roster(), hasRos = ros.length > 0;
    const years = [...new Set(App.courses().map((c) => String(c.year)))].sort();
    if (!statYear || !years.includes(statYear)) statYear = years.includes(String(App.now().getFullYear())) ? String(App.now().getFullYear()) : years.find((y) => +y > App.now().getFullYear()) || years[years.length - 1];
    const courses = App.courses().filter((c) => String(c.year) === statYear), ids = new Set(courses.map((c) => c.id));
    const plan = plans()[statYear], tgts = new Map(courses.map((c) => [c.id, hasRos ? targetOf(c, ros) : []]));
    /* 每類課程：誰要上、要上哪幾門（依各課程的應訓名單） */
    const reqOf = (type) => { const m = new Map(); courses.filter((c) => c.type === type).forEach((c) => tgts.get(c.id).forEach((x) => { const a = m.get(x.empId) || { x, cs: [] }; a.cs.push(c); m.set(x.empId, a); })); return m; };
    const rA = reqOf('annual'), rP = reqOf('pro'), rN = reqOf('onboarding');
    const tg = hasRos ? { annual: rA.size, pro: rP.size, onboarding: rN.size } : (plan && plan.targets) || {};   /* 有名冊時，應訓人數以各課程的應訓名單為準 */
    const pct = (n, d) => (d ? Math.round((n / d) * 100) : null);
    const rate = (n, d) => { const v = pct(n, d); return v === null ? h('span', { class: 'muted' }, '—') : h('span', { class: 'ratebar' }, h('span', { class: 'bar' }, h('i', { style: { width: Math.min(v, 100) + '%' } })), h('b', {}, v + '%')); };
    /* 每門課、每位學員：是否簽到、最高分、次數、是否及格 */
    const per = new Map();   /* courseId -> Map(empId -> {...}) */
    const people = new Map();
    recs.forEach((r) => {
      if (!ids.has(r.courseId)) return;
      people.set(r.empId, { name: r.name, dept: r.dept || '（未填部門）' });
      const m = per.get(r.courseId) || new Map(); per.set(r.courseId, m);
      const x = m.get(r.empId) || { checkin: false, onsite: false, score: null, tries: 0, pass: false };
      if (r.type === 'checkin') { x.checkin = true; if (!/^線上/.test(r.mode || '')) x.onsite = true; }
      if (r.type === 'quiz') { x.tries += 1; if (x.score === null || +r.score > x.score) x.score = +r.score; if (r.pass) x.pass = true; }
      m.set(r.empId, x);
    });
    const row = (c) => { const v = [...(per.get(c.id) || new Map()).values()], tested = v.filter((x) => x.tries), passed = v.filter((x) => x.pass), done = v.filter((x) => x.pass && x.checkin);
      return { c, joined: v.length, onsite: v.filter((x) => x.onsite).length, online: v.filter((x) => x.checkin && !x.onsite).length, tested: tested.length, passed: passed.length, done: done.length,
        avg: tested.length ? Math.round(tested.reduce((s, x) => s + x.score, 0) / tested.length) : null, tries: tested.length ? (tested.reduce((s, x) => s + x.tries, 0) / tested.length).toFixed(1) : null }; };
    const rows = courses.map(row);
    const doneSet = (type) => { const cnt = new Map(); courses.filter((c) => c.type === type).forEach((c) => (per.get(c.id) || new Map()).forEach((x, id) => { if (x.pass && x.checkin) cnt.set(id, (cnt.get(id) || 0) + 1); })); return cnt; };
    const dA = doneSet('annual'), dP = doneSet('pro'), dN = doneSet('onboarding');
    const isDone = (c, id) => { const s = (per.get(c.id) || new Map()).get(id); return !!(s && s.pass && s.checkin); };
    const doneIn = (a) => a.cs.filter((c) => isDone(c, a.x.empId)).length, need = (a) => Math.min(4, a.cs.length);
    const okA = [...rA.values()].filter((a) => doneIn(a) >= 1).length, okP = [...rP.values()].filter((a) => doneIn(a) >= need(a)).length, okN = [...rN.values()].filter((a) => doneIn(a) >= 1).length;
    const pro4 = hasRos ? okP : [...dP.values()].filter((n) => n >= 4).length;
    const uniq = (type) => new Set(recs.filter((r) => r.type === type).map((r) => r.empId)).size;
    const target = (k, label) => h('label', {}, label + ' ', h('input', { type: 'number', min: 0, max: 99999, value: tg[k] || '', placeholder: '人數', style: { width: '6em' }, disabled: !plan,
      onchange: (e) => { plan.targets = Object.assign({}, plan.targets, { [k]: Math.max(0, parseInt(e.target.value, 10) || 0) }); savePlan(statYear, plan); App.render(); } }));
    const kpi = (emo, label, n, sub, d) => h('div', { class: 'kpi' }, h('span', { class: 'emo' }, emo), h('b', {}, n), h('span', {}, label), sub ? h('small', {}, sub) : null, d ? rate(n, d) : null);
    /* 部門別 */
    const depts = new Map();
    people.forEach((p, id) => { const d = depts.get(p.dept) || { n: 0, annual: 0, pro: 0, done: 0 }; d.n += 1; if (dA.has(id)) d.annual += 1; if (dP.has(id)) d.pro += 1; d.done += (dA.get(id) || 0) + (dP.get(id) || 0) + (dN.get(id) || 0); depts.set(p.dept, d); });
    /* 場次出席 */
    const ses = App.sessions(statYear, true).filter((s) => s.courseId || s.libId).map((s) => { const l = recs.filter((r) => r.type === 'checkin' && r.sessionId === s.id); const ids2 = (f) => new Set(l.filter(f).map((r) => r.empId)).size;
      return { s, onsite: ids2((r) => !/^線上/.test(r.mode || '')), online: ids2((r) => /^線上/.test(r.mode || '')) }; });
    /* 最常答錯的題目（測驗紀錄只留題目前 24 個字） */
    const wrongTop = (c) => { const cnt = new Map(); let n = 0; recs.filter((r) => r.type === 'quiz' && r.courseId === c.id).forEach((r) => { n += 1; String(r.wrong || '').split('；').filter(Boolean).forEach((q) => cnt.set(q, (cnt.get(q) || 0) + 1)); });
      return { n, top: [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5) }; };
    const th = (list) => h('thead', {}, h('tr', {}, list.map((x) => h('th', {}, x))));
    /* 未完訓名單：名冊上的人逐一比對 */
    const stOf = (x) => (!x ? '尚未開始' : x.pass ? '測驗及格，缺上課紀錄' : x.tries ? '測驗未及格（最高 ' + x.score + ' 分）' : '已上課，尚未測驗');
    const best = (type, id) => { let b = null; courses.filter((c) => c.type === type).forEach((c) => { const x = (per.get(c.id) || new Map()).get(id); if (x && (!b || (x.tries && !b.tries))) b = x; }); return b; };
    const signed = (type) => new Set(recs.filter((r) => r.type === type).map((r) => r.empId));
    const ackS = signed('ack'), ndaS = signed('nda'), proList = courses.filter((c) => c.type === 'pro');
    const bestIn = (a) => { let b = null; a.cs.forEach((c) => { const x = (per.get(c.id) || new Map()).get(a.x.empId); if (x && (!b || (x.tries && !b.tries))) b = x; }); return b; };
    const todo = !hasRos ? [] : [
      { k: 'annual', name: '年度資安宣導', list: courses.some((c) => c.type === 'annual') ? [...rA.values()].filter((a) => doneIn(a) < 1).map((a) => [a.x, stOf(bestIn(a))]) : null },
      { k: 'pro', name: '資安專業課程', list: proList.length ? [...rP.values()].filter((a) => doneIn(a) < need(a)).map((a) => [a.x, '已完訓 ' + doneIn(a) + ' 門（應完訓 ' + need(a) + ' 門）；未完訓：' + a.cs.filter((c) => !isDone(c, a.x.empId)).map((c) => c.title).join('、')]) : null },
      { k: 'onboarding', name: '新進人員課程', list: courses.some((c) => c.type === 'onboarding') ? [...rN.values()].filter((a) => doneIn(a) < 1 || !ackS.has(a.x.empId) || !ndaS.has(a.x.empId)).map((a) => [a.x, [doneIn(a) >= 1 ? '' : '課程' + stOf(bestIn(a)), ackS.has(a.x.empId) ? '' : '守則未簽收', ndaS.has(a.x.empId) ? '' : '保密切結書未簽署'].filter(Boolean).join('；')]) : null }
    ].filter((g) => g.list);
    const inRos = new Set(ros.map((x) => x.empId)), strangers = hasRos ? [...people.entries()].filter(([id]) => !inRos.has(id)) : [];
    const dl = csvDown;
    const todoCsv = () => dl([['課程類別', '員工編號', '姓名', '部門', '電子信箱', '狀態']].concat(...todo.map((g) => g.list.map(([x, s]) => [g.name, x.empId, x.name, x.dept, x.email, s]))), App.tenantId + '_' + statYear + '_未完訓名單_' + App.ymd() + '.csv');
    const mails = (g) => [...new Set(g.list.map(([x]) => x.email).filter(Boolean))];
    const copyMails = async (g) => { const m = mails(g).join('; '); try { await navigator.clipboard.writeText(m); App.toast('已複製 ' + mails(g).length + ' 個電子信箱'); } catch (e) { App.dialog(h('div', { class: 'dialog-form' }, h('p', {}, '請手動複製：'), h('textarea', { class: 'notice-text', rows: 6, readonly: true }, m))); } };
    const num = (v) => (v === null || v === undefined ? '—' : v);
    const csv = () => { const L = [['課程代號', '課程', '類別', '參訓人數', '實體簽到', '線上', '受測人數', '及格人數', '及格率%', '平均最高分', '平均作答次數', '完訓人數']].concat(rows.map((r) => [r.c.id, r.c.title, App.TYPE[r.c.type].name, r.joined, r.onsite, r.online, r.tested, r.passed, num(pct(r.passed, r.tested)), num(r.avg), num(r.tries), r.done]));
      const txt = '﻿' + L.map((a) => a.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(',')).join('\r\n');
      const a = h('a', { href: URL.createObjectURL(new Blob([txt], { type: 'text/csv' })), download: App.tenantId + '_' + statYear + '_訓練統計_' + App.ymd() + '.csv' }); document.body.append(a); a.click(); a.remove(); };
    return h('div', {},
      h('div', { class: 'noprint toolbar' }, h('label', {}, '年度 ', h('select', { onchange: (e) => { statYear = e.target.value; App.render(); } }, years.map((y) => h('option', { value: y, selected: y === statYear }, y)))),
        hasBackend ? h('button', { class: 'btn small primary', onclick: loadRemote }, remote ? '↻ 重新載入後端紀錄' : '載入全公司紀錄（後端）') : h('span', { class: 'pill' }, '未設定紀錄後端：只統計這台裝置的紀錄'),
        h('button', { class: 'btn small', onclick: rosterDialog }, hasRos ? '👥 員工名單（' + ros.length + ' 人）' : hasBackend && !remote ? '👥 員工名單（請先載入紀錄）' : '👥 上傳員工名單'),
        h('button', { class: 'btn small', onclick: csv }, '匯出統計（CSV）'), hasRos ? h('button', { class: 'btn small', onclick: todoCsv }, '匯出未完訓名單（CSV）') : null, h('button', { class: 'btn small', onclick: () => App.print() }, '🖨️ 列印統計表')),
      hasBackend ? h('p', { class: 'noprint pubstate ' + (auth ? 'ok' : 'local') }, auth ? '🔐 員工登入已啟用：名單上的同仁登入後才會留下上課紀錄；沒登入的是訪客，只記瀏覽，不列入下面的員工統計。' : '🔓 員工登入尚未啟用：請按「員工名單」批次上傳名單。上傳後，同仁用員工代號登入（不需密碼）才會留下紀錄。') : null,
      hasBackend && !remote ? h('p', { class: 'noprint pubstate wait' }, '⚠️ 目前只統計這台裝置的紀錄。請按「載入全公司紀錄（後端）」並輸入管理金鑰，才是全公司的數字。') : null,
      h('div', { class: 'sheet' },
        h('h2', {}, App.tenant.name), h('h3', {}, statYear + ' 年度資安教育訓練統計'),
        h('p', { class: 'muted', style: { textAlign: 'center' } }, '統計時間 ' + App.fmtTime(Date.now()) + '｜資料來源：' + (remote ? '紀錄後端（全公司 ' + remote.length + ' 筆紀錄）' : '這台裝置的紀錄')),
        hasRos ? h('p', { class: 'targets' }, h('b', {}, '應訓人數（依各課程的應訓名單）：'), '年度宣導 ' + tg.annual + ' 人', '專業課程 ' + tg.pro + ' 人', '新進人員課程 ' + tg.onboarding + ' 人') :
        h('p', { class: 'targets noprint' }, h('b', {}, '應訓人數：'), target('annual', '全體員工'), target('pro', '資訊與資安人員'), target('onboarding', '本年度新進人員'),
          plan ? h('small', { class: 'muted' }, '填了才會算完成率；匯入員工名冊後會改用名冊人數，並列出未完訓名單。') : h('small', { class: 'muted' }, '這個年度還沒有年度計畫，請先到「年度計畫」新增。')),
        h('div', { class: 'kpis' },
          kpi('👥', '參訓人數', people.size, '有簽到或測驗紀錄的人'),
          kpi('📣', '年度宣導完訓', hasRos ? okA : dA.size, tg.annual ? '應訓 ' + tg.annual + ' 人' : '人', tg.annual),
          kpi('🛡️', hasRos ? '完成應訓的專業課程' : '完成 4 門專業課程', pro4, tg.pro ? '應訓 ' + tg.pro + ' 人' : '人（至少完成 1 門：' + dP.size + ' 人）', tg.pro),
          kpi('🎒', '新進人員完訓', hasRos ? okN : dN.size, tg.onboarding ? '應訓 ' + tg.onboarding + ' 人' : '人', tg.onboarding)),
        h('h4', {}, '一、各課程統計'),
        h('table', { class: 'tbl stat' }, th(['課程', '類別', '參訓', '實體簽到', '線上', '受測', '及格', '及格率', '平均最高分', '平均作答次數', '完訓', '應訓', '完訓率']),
          h('tbody', {}, rows.map((r) => { const d = tg[r.c.type]; return h('tr', {}, h('td', {}, r.c.emoji + ' ' + r.c.title), h('td', {}, App.TYPE[r.c.type].name), h('td', {}, r.joined), h('td', {}, r.onsite), h('td', {}, r.online), h('td', {}, r.tested), h('td', {}, r.passed),
            h('td', {}, rate(r.passed, r.tested)), h('td', {}, num(r.avg)), h('td', {}, num(r.tries)), h('td', {}, r.done),
            h('td', {}, hasRos ? [tgts.get(r.c.id).length + ' 人', Array.isArray(targets()[r.c.id]) ? h('small', { class: 'muted' }, '（指定）') : null, ' ', h('button', { class: 'btn small noprint', onclick: () => targetDialog(r.c) }, '🎯 設定')] : num(d)),
            h('td', {}, hasRos ? rate(tgts.get(r.c.id).filter((x) => isDone(r.c, x.empId)).length, tgts.get(r.c.id).length) : rate(r.done, d))); }))),
        h('p', { class: 'hint' }, '參訓：有簽到或測驗紀錄的人數。及格率＝及格人數÷受測人數。完訓：有簽到（或線上上課）紀錄且測驗及格。應訓：這門課的應訓名單人數，按「🎯 設定」可指定誰要上；沒指定時依類別（年度宣導＝全體、專業課程＝資訊與資安人員、新進人員課程＝新進人員）。完訓率＝應訓名單中已完訓的人數÷應訓人數。同一人多次作答只算一人，分數取最高分。'),
        h('h4', {}, '二、新進人員簽署情形'),
        h('table', { class: 'tbl stat' }, th(['新進人員課程完訓', '員工資安守則簽收', '保密切結書簽署']), h('tbody', {}, h('tr', {}, h('td', {}, dN.size + ' 人'), h('td', {}, uniq('ack') + ' 人'), h('td', {}, uniq('nda') + ' 人')))),
        h('p', { class: 'hint' }, '守則簽收與保密切結書為累計人數，不分年度。'),
        h('h4', {}, '三、場次出席'),
        ses.length ? h('table', { class: 'tbl stat' }, th(['日期', '課程', '方式', '實體簽到', '線上報到']), h('tbody', {}, ses.map((x) => h('tr', {}, h('td', {}, x.s.date), h('td', {}, itemTitle(x.s)), h('td', {}, x.s.mode), h('td', {}, x.onsite), h('td', {}, x.online))))) : h('p', { class: 'muted' }, '這個年度沒有排定場次。'),
        h('h4', {}, '四、部門別'),
        depts.size ? h('table', { class: 'tbl stat' }, th(['部門', '參訓人數', '年度宣導完訓', '完成專業課程（至少 1 門）', '完訓課程數合計']),
          h('tbody', {}, [...depts.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant')).map(([d, v]) => h('tr', {}, h('td', {}, d), h('td', {}, v.n), h('td', {}, v.annual), h('td', {}, v.pro), h('td', {}, v.done))))) : h('p', { class: 'muted' }, '尚無紀錄。'),
        h('p', { class: 'hint' }, '部門是學員自己填的，寫法不一致時會分成不同列。'),
        h('h4', {}, '五、最常答錯的題目'),
        courses.map((c) => { const w = wrongTop(c); return w.top.length ? h('div', {}, h('p', {}, h('b', {}, c.emoji + ' ' + c.title), h('small', { class: 'muted' }, '　共 ' + w.n + ' 次作答')),
          h('ol', { class: 'wrongs' }, w.top.map(([q, n]) => h('li', {}, q + '…', h('small', { class: 'muted' }, '　答錯 ' + n + ' 次（' + pct(n, w.n) + '%）'))))) : null; }),
        rows.some((r) => r.tested) ? h('p', { class: 'hint' }, '每次測驗隨機抽題，所以每題被抽到的次數不同；比例以該課程的作答次數為分母，僅供調整教材與宣導重點參考。') : h('p', { class: 'muted' }, '尚無測驗紀錄。'),
        h('h4', {}, '六、未完訓名單'),
        !hasRos ? h('p', { class: 'muted' }, hasBackend && !remote ? '請先按「載入全公司紀錄（後端）」，名單會一併載入。' : '上傳員工名單後，這裡會列出還沒完訓的同仁。', h('button', { class: 'btn small noprint', style: { marginLeft: '8px' }, onclick: rosterDialog }, '👥 上傳員工名單')) : null,
        hasRos && hasBackend && !remote ? h('p', { class: 'hint err noprint' }, '還沒載入全公司紀錄，下面的名單只比對了這台裝置的紀錄，不能當作催辦依據。') : null,
        rosterRemote === 'old' ? h('p', { class: 'hint err noprint' }, '後端是舊版，還不能使用員工登入與名單。請依 backend/README.md 更新 Apps Script（管理部署作業 → 編輯 → 新版本）。') : null,
        todo.map((g) => h('div', {}, h('p', {}, h('b', {}, g.name), h('small', { class: 'muted' }, '　應訓 ' + tg[g.k] + ' 人，未完訓 ' + g.list.length + ' 人'),
            g.list.length && mails(g).length ? h('button', { class: 'btn small noprint', style: { marginLeft: '8px' }, onclick: () => copyMails(g) }, '📋 複製這些人的電子信箱') : null),
          g.list.length ? h('table', { class: 'tbl' }, th(['員工編號', '姓名', '部門', '狀態']), h('tbody', {}, g.list.map(([x, s]) => h('tr', {}, h('td', {}, x.empId), h('td', {}, x.name), h('td', {}, x.dept), h('td', {}, s)))))
            : h('p', {}, '✅ 名冊上的人都完訓了。'))),
        strangers.length ? h('div', {}, h('p', {}, h('b', {}, '不在名冊上的參訓者'), h('small', { class: 'muted' }, '　' + strangers.length + ' 人：可能是員工編號填法不同、已離職，或名冊漏列，請核對。')),
          h('table', { class: 'tbl' }, th(['員工編號（學員自填）', '姓名', '部門']), h('tbody', {}, strangers.map(([id, v]) => h('tr', {}, h('td', {}, id), h('td', {}, v.name), h('td', {}, v.dept)))))) : null,
        auth || guests.length ? h('h4', {}, '七、訪客瀏覽紀錄（不列入員工統計）') : null,
        auth || guests.length ? (guests.length ? h('div', {},
          h('p', {}, '沒有登入的人只能瀏覽課程內容。共 ' + guests.length + ' 筆瀏覽紀錄，來自 ' + new Set(guests.map((r) => r.ip || '（查不到）')).size + ' 個 IP。'),
          h('table', { class: 'tbl stat' }, th(['連線地區', '瀏覽次數', 'IP 數']), h('tbody', {}, (() => { const m = new Map(); guests.forEach((r) => { const k = r.region || '（查不到）', v = m.get(k) || { n: 0, ips: new Set() }; v.n += 1; v.ips.add(r.ip || ''); m.set(k, v); });
            return [...m.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, v]) => h('tr', {}, h('td', {}, k), h('td', {}, v.n), h('td', {}, v.ips.size))); })())),
          h('details', {}, h('summary', {}, '最近 ' + Math.min(guests.length, 50) + ' 筆瀏覽明細'),
            h('table', { class: 'tbl' }, th(['時間', '課程', '單元', 'IP', '連線地區']), h('tbody', {}, guests.slice(0, 50).map((r) => h('tr', {}, h('td', {}, App.fmtTime(r.ts)), h('td', {}, (App.courseMeta(r.courseId) || {}).title || r.courseId || ''), h('td', {}, r.unit || ''), h('td', {}, r.ip || ''), h('td', {}, r.region || '')))))))
          : h('p', { class: 'muted' }, '尚無訪客瀏覽紀錄。')) : null,
        auth || guests.length ? h('p', { class: 'hint' }, 'IP 與地區是訪客的瀏覽器查詢後回報的，可能因 VPN、公司出口或行動網路而與實際所在地不同，也可能查不到；僅供參考，不能當作身分證明。') : null,
        hasRos ? h('p', { class: 'hint' }, '比對依據是員工代號（不分大小寫）。誰要上哪門課，以上方「一、各課程統計」每門課的應訓名單為準。年度宣導：完訓任一門應訓的課；專業課程：完訓自己應訓的課（超過 4 門時以 4 門計）；新進人員：完成課程、守則簽收與保密切結書。') : null));
  }

  /* 政策與守則：承辦人在這裡設定，存到公司的後端；沒設定時用預設內容 */
  function docTab() {
    const t = App.tenant, be = !!App.backendUrl(), custom = App.docsCustom;
    if (!be) return h('div', { class: 'card' }, h('h3', {}, '📜 政策與守則'), h('p', {}, '這家企業還沒有設定紀錄後端，政策與守則目前使用網站設定檔的內容。'), h('p', { class: 'hint' }, '部署後端（backend/README.md）並把網址設定好之後，就能在這裡編輯，儲存後所有同仁看到的就是新內容。'));
    const p = t.policy || {}, r = t.rules || {}, dd = r.dosdonts || {};
    const inp = (v, ph) => h('input', { value: v || '', placeholder: ph || '', maxlength: 80 });
    const area = (v, rows) => h('textarea', { class: 'notice-text', rows: rows || 4 }, v || '');
    const fld = (label, el, hint) => h('label', { class: 'field' }, h('span', {}, label), el, hint ? h('small', { class: 'hint' }, hint) : null);
    const lines = (el) => el.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const f = { pNo: inp(p.docNo, '例如 ISMS-L1-01'), pTitle: inp(p.title || '資訊安全政策'), pVer: inp(p.version, '例如 V1.0'), stmt: area(p.statement, 4), commit: area((p.commitments || []).join('\n'), 5),
      rNo: inp(r.docNo, '例如 ISMS-L3-01'), rTitle: inp(r.title || '員工資安守則'), rVer: inp(r.version, '例如 V1.0'), dos: area((dd.dos || []).join('\n'), 10), donts: area((dd.donts || []).join('\n'), 10) };
    const base = (App.baseDocs.rules || {}).topics || {};
    const keys = [...new Set(Object.keys(base).concat(Object.keys(r.topics || {})))];
    const tf = keys.map((k) => { const s = (r.topics || {})[k], b = s || base[k];
      return { k, on: h('input', { type: 'checkbox', checked: !!s }), no: inp(b.no, '章節'), emoji: inp(b.emoji || '📌'), title: inp(b.title, '主題名稱'), items: area((b.items || []).map((i) => (i.no ? i.no + ' ' : '') + i.text).join('\n'), Math.min(10, Math.max(3, (b.items || []).length + 1))) }; });
    const msg = h('p', { class: 'hint' }), save = h('button', { class: 'btn primary' }, '儲存並發布');
    const collect = () => {
      const topics = {};
      tf.forEach((x) => { if (!x.on.checked) return; const no = x.no.value.trim();
        topics[x.k] = { no, title: x.title.value.trim(), emoji: x.emoji.value.trim() || '📌', items: lines(x.items).map((l, i) => { const m = l.match(/^(\d+(?:\.\d+)+)[\s、.．]+(.+)$/); return m ? { no: m[1], text: m[2] } : { no: (no ? no + '.' : '') + (i + 1), text: l }; }) }; });
      return { policy: { docNo: f.pNo.value.trim(), title: f.pTitle.value.trim(), version: f.pVer.value.trim(), statement: f.stmt.value.trim(), commitments: lines(f.commit) },
        rules: { docNo: f.rNo.value.trim(), title: f.rTitle.value.trim(), version: f.rVer.value.trim(), topics, dosdonts: { dos: lines(f.dos), donts: lines(f.donts) } }, updatedAt: App.fmtTime(Date.now()) };
    };
    const send = async (doc, done) => {
      const key = await adminKey();
      if (!key) return;
      save.disabled = true; msg.classList.remove('err'); msg.textContent = '儲存中…';
      try { await App.pushDoc(doc, key); App.toast(done); App.render(); }
      catch (e) { if (/金鑰/.test(e.message)) sessionStorage.removeItem(keyName()); msg.textContent = '儲存失敗：' + e.message; msg.classList.add('err'); save.disabled = false; }
    };
    return h('form', { class: 'docedit', onsubmit: (e) => { e.preventDefault(); const doc = collect();
      if (!doc.policy.statement) { msg.textContent = '請填寫資訊安全政策的內容。'; msg.classList.add('err'); return; }
      const empty = Object.values(doc.rules.topics).find((s) => !s.title || !s.items.length);
      if (empty) { msg.textContent = '守則主題「' + (empty.title || empty.no || '未命名') + '」需要名稱與至少一條條文；不需要這個主題請取消勾選。'; msg.classList.add('err'); return; }
      send(doc, '已儲存，所有同仁重新整理後就會看到新的政策與守則'); } },
      h('p', { class: 'pubstate ' + (custom ? 'ok' : 'local') }, custom ? '🟢 目前使用：本公司在後台設定的內容' + (custom.updatedAt ? '（' + custom.updatedAt + ' 更新）' : '') : '📄 目前使用：預設內容。修改後按「儲存並發布」，就會改用本公司自己的內容。'),
      h('div', { class: 'card' }, h('h3', {}, '一、資訊安全政策'),
        h('div', { class: 'row3' }, fld('文件編號', f.pNo), fld('文件名稱', f.pTitle), fld('版本', f.pVer)),
        fld('政策內容', f.stmt, '顯示在首頁、政策與守則頁與課程中的公司政策黑板。'), fld('管理階層的承諾（一行一項）', f.commit)),
      h('div', { class: 'card' }, h('h3', {}, '二、員工資安守則'),
        h('div', { class: 'row3' }, fld('文件編號', f.rNo), fld('文件名稱', f.rTitle), fld('版本', f.rVer)),
        h('p', { class: 'hint' }, '下面的主題與課程教材互相對應（課程講到帳號密碼時，會顯示「帳號與密碼」這個主題的公司規定），所以主題是固定的：可以改名稱與條文，不需要的取消勾選。條文一行一條，開頭可寫條號（例如 5.3.1），沒寫會自動編號。'),
        tf.map((x) => h('details', { class: 'topic' }, h('summary', {}, h('label', { onclick: (e) => e.stopPropagation() }, x.on), ' ' + (x.emoji.value || '📌') + ' ' + x.no.value + ' ' + x.title.value, h('small', {}, x.on.checked ? lines(x.items).length + ' 條' : '未使用')),
          h('div', { class: 'row3' }, fld('章節編號', x.no), fld('圖示', x.emoji), fld('主題名稱', x.title)), fld('條文（一行一條）', x.items)))),
      h('div', { class: 'card' }, h('h3', {}, '三、宣導口訣（要／不要）'), h('div', { class: 'row2' }, fld('⭕ 要（一行一項）', f.dos), fld('❌ 不要（一行一項）', f.donts))),
      h('div', { class: 'card' }, msg,
        h('p', {}, save, ' ', custom ? h('button', { type: 'button', class: 'btn', onclick: async () => { if (await App.confirm('要恢復預設內容嗎？本公司在後台設定的政策與守則會被刪除。')) send(null, '已恢復預設內容'); } }, '恢復預設內容') : null,
          ' ', h('a', { class: 'btn ghost', href: '#rules' }, '看前台的樣子')),
        h('ul', { class: 'hint' }, h('li', {}, '儲存需要管理金鑰；存在公司自己的後端試算表（docs 工作表），不會寫進網站檔案。'),
          h('li', {}, '改了政策內容後，「聽 Allan 朗讀政策」會先改用瀏覽器語音（不是 Allan 的聲音）；需要 Allan 的聲音請把新的政策文字交給平台維護者重新合成。'),
          h('li', {}, '守則改版後，已經簽收舊版的同仁不會自動被要求重新簽收；簽收紀錄上會保留當時簽收的文件編號與版本。'),
          h('li', {}, '保密切結書與通報窗口不在這裡，仍由企業設定檔維護。'))));
  }

  App.route(/^admin$/, () => {
    if (!unlocked()) return gate();
    const TABS = [['plan', '📅 年度計畫'], ['qr', '✍️ 場次簽到'], ['rec', '📋 訓練紀錄'], ['stat', '📊 訓練統計'], ['doc', '📜 政策與守則'], ['set', '⚙️ 企業與課程']];
    return h('div', { class: 'page admin' }, h('h1', { class: 'ptitle noprint' }, '⚙️ 訓練管理', h('small', {}, App.tenant.short + '｜訓練管理')),
      h('div', { class: 'tabs noprint' }, TABS.map(([k, n]) => h('button', { class: 'tab' + (tab === k ? ' on' : ''), onclick: () => { tab = k; App.render(); } }, n))),
      { plan: planTab, qr: qrTab, rec: recTab, stat: statTab, doc: docTab, set: setTab }[tab]());
  });
})();
