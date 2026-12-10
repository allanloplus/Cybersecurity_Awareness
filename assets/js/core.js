/* 資安學堂（企業資安教育訓練平台）：共用核心（DOM 小工具、企業設定、學員資料與紀錄、路由）。純靜態網站，沒有建置步驟。 */
(function () {
  'use strict';
  const App = (window.App = {});
  const VER = '20261210o';

  /* ---------- DOM ---------- */
  App.h = function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'html') el.innerHTML = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(el.dataset, v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid === null || kid === undefined || kid === false) continue;
      el.append(kid.nodeType ? kid : document.createTextNode(String(kid)));
    }
    return el;
  };
  const h = App.h;
  App.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  App.$ = (sel, root) => (root || document).querySelector(sel);
  App.shuffle = function (arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor((rnd || Math.random)() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  };
  /* 依字串產生固定的亂數（每日題目、每日小叮嚀用） */
  App.seeded = function (seed) {
    let x = 0;
    for (const ch of String(seed)) x = (x * 31 + ch.charCodeAt(0)) >>> 0;
    return () => ((x = (x * 1664525 + 1013904223) >>> 0) / 4294967296);
  };
  App.loadScript = function (src) {
    return new Promise((res, rej) => {
      const s = h('script', { src: src + (src.includes('?') ? '' : '?v=' + VER) });
      s.onload = res;
      s.onerror = () => rej(new Error('讀不到 ' + src));
      document.head.append(s);
    });
  };
  App.toast = function (msg, kind) {
    const t = App.$('#toast');
    const item = h('div', { class: 'toast-item ' + (kind || '') }, msg);
    t.append(item);
    setTimeout(() => item.classList.add('out'), 2600);
    setTimeout(() => item.remove(), 3100);
  };

  /* ---------- 日期 ---------- */
  const qs = new URLSearchParams(location.search);
  App.now = function () {
    const m = (qs.get('today') || '').match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);   /* 測試用：?today=2027-03-17 */
    if (!m) return new Date();
    const n = new Date();
    return new Date(+m[1], +m[2] - 1, +m[3], n.getHours(), n.getMinutes(), n.getSeconds());
  };
  App.ymd = function (d) {
    d = d || App.now();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  App.dayNo = (d) => { d = d || App.now(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
  App.fmtTime = (ts) => { const d = new Date(ts); return App.ymd(d) + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };

  /* ---------- 企業（tenant） ---------- */
  App.tenantId = (function () {
    const list = window.TENANT_LIST || ['demo'];
    const want = qs.get('t') || localStorage.getItem('sa:tenant');
    const id = list.includes(want) ? want : list[0];
    if (qs.get('t') && list.includes(qs.get('t'))) localStorage.setItem('sa:tenant', id);
    return id;
  })();
  App.tenant = null;
  App.loadTenant = async function () {
    const base = 'tenants/' + App.tenantId + '/';
    await App.loadScript(base + 'tenant.js');
    await App.loadScript(base + 'policy.js').catch(() => {});
    await App.loadScript(base + 'voice/voice.js').catch(() => {});   /* 政策朗讀的語音；沒有時改用瀏覽器語音 */
    App.tenant = (window.TENANTS || {})[App.tenantId];
    if (!App.tenant) throw new Error('找不到企業設定 ' + App.tenantId);
    App.basePlans = App.tenant.plans || {};
    App.applyPlans();
    if (App.backendUrl()) {   /* 有紀錄後端：年度計畫以後端為準。有快取就先用，背景更新；第一次則等一下 */
      const fresh = App.loadPlans().then((changed) => { if (changed && App.started && !/^#?(play|quiz|nda|game)/.test(location.hash)) App.render(); });
      if (!App.store.get('plansRemote')) await Promise.race([fresh, new Promise((ok) => setTimeout(ok, 3500))]);
    }
    return App.tenant;
  };
  /* 年度計畫 = 企業設定檔 ← 後端保存的版本 ← 這台裝置還沒發布的修改 */
  App.backendUrl = () => (App.tenant && App.tenant.backend && App.tenant.backend.url) || '';
  App.applyPlans = function () {
    const remote = App.backendUrl() ? App.store.get('plansRemote', {}) : {};
    App.tenant.plans = Object.assign({}, App.basePlans, remote, App.store.get('planOverride', {}));
  };
  App.loadPlans = async function () {
    const url = App.backendUrl();
    try {
      const out = await (await fetch(url + (url.includes('?') ? '&' : '?') + 'action=plans&tenant=' + encodeURIComponent(App.tenantId))).json();
      if (!out || !out.ok || !out.plans) return false;
      const changed = JSON.stringify(out.plans) !== JSON.stringify(App.store.get('plansRemote', null));
      App.store.set('plansRemote', out.plans);
      App.applyPlans();
      return changed;
    } catch (e) { return false; }   /* 離線或後端異常：沿用快取 */
  };
  /* 把一個年度的計畫存到後端（plan 為 null 表示刪除）；需要管理金鑰 */
  App.pushPlan = async function (year, plan, key) {
    const res = await fetch(App.backendUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: plan ? 'savePlan' : 'deletePlan', key, tenant: App.tenantId, year: String(year), plan }) });
    const out = await res.json();
    if (!out || !out.ok) throw new Error((out && out.error) || '後端拒絕');
    const remote = App.store.get('plansRemote', {});
    if (plan) remote[year] = plan; else delete remote[year];
    App.store.set('plansRemote', remote);
  };
  /* 把 {{company}} 這類標記換成企業設定的值 */
  App.fill = function (s) {
    const p = (App.tenant && App.tenant.params) || {};
    return String(s ?? '').replace(/\{\{(\w+)\}\}/g, (m, k) => (p[k] !== undefined && p[k] !== '' ? p[k] : '（待設定）'));
  };

  /* ---------- 本機儲存（每家企業分開） ---------- */
  App.store = {
    key: (k) => 'sa:' + App.tenantId + ':' + k,
    get(k, dflt) {
      try {
        const v = localStorage.getItem(this.key(k));
        return v === null ? dflt : JSON.parse(v);
      } catch (e) { return dflt; }
    },
    set(k, v) {
      try { localStorage.setItem(this.key(k), JSON.stringify(v)); } catch (e) { /* 無痕模式或空間不足：略過 */ }
    },
    del(k) { try { localStorage.removeItem(this.key(k)); } catch (e) { /* 略過 */ } }
  };

  /* ---------- 學員 ---------- */
  App.me = () => App.store.get('me', null);
  App.setMe = (me) => App.store.set('me', me);
  /* 需要學員資料的動作：沒填過就先跳出表單 */
  App.needMe = function (then, why) {
    const me = App.me();
    if (me && me.name && me.empId) return then(me);
    App.profileDialog(then, why);
  };
  App.profileDialog = function (then, why) {
    const me = App.me() || {};
    const f = (id, label, val, ph, req) => h('label', { class: 'field' }, h('span', {}, label, req ? h('b', { class: 'req' }, ' *') : null),
      h('input', { id, value: val || '', placeholder: ph, required: req, autocomplete: 'off', maxlength: 40 }));
    const form = h('form', { class: 'dialog-form', onsubmit: (e) => {
      e.preventDefault();
      const v = (id) => App.$('#' + id, form).value.trim();
      const nu = { name: v('pf-name'), empId: v('pf-emp'), dept: v('pf-dept'), email: v('pf-mail') };
      if (!nu.name || !nu.empId) return;
      App.setMe(nu);
      dlg.close();
      App.renderTop();
      App.toast('嗨，' + nu.name + '！阿拉蕾記住你了');
      if (then) then(nu);
    } },
      h('div', { class: 'dialog-head' }, h('img', { src: App.charSrc('arale', 'explain'), alt: '' }),
        h('div', {}, h('h2', {}, '先讓阿拉蕾認識你'), h('p', {}, why || '簽到、測驗與完訓紀錄都會記在這個名字下。'))),
      f('pf-name', '姓名', me.name, '王小明', true),
      f('pf-emp', '員工編號', me.empId, '例如 A1234', true),
      f('pf-dept', '部門', me.dept, '例如 業務部'),
      f('pf-mail', '公司信箱', me.email, '選填'),
      h('p', { class: 'hint' }, '資料存在你這台裝置的瀏覽器；公司若有設定紀錄後端，簽到與測驗結果會同步給訓練承辦人。'),
      h('div', { class: 'dialog-actions' },
        h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '先不要'),
        h('button', { type: 'submit', class: 'btn primary' }, '記住我')));
    const dlg = App.dialog(form);
  };
  App.dialog = function (content, cls) {
    const dlg = h('dialog', { class: 'dlg ' + (cls || '') }, content);
    document.body.append(dlg);
    dlg.addEventListener('close', () => dlg.remove());
    dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
    dlg.showModal();
    return dlg;
  };

  /* 確認與輸入視窗：平台嵌在其他網站（iframe）時，瀏覽器會擋掉內建的 confirm／prompt，所以用自己的對話框 */
  App.confirm = (msg, okLabel) => new Promise((done) => {
    let ans = false;
    const dlg = App.dialog(h('div', { class: 'dialog-form' }, h('p', {}, msg),
      h('div', { class: 'dialog-actions' }, h('button', { type: 'button', class: 'btn primary', onclick: () => { ans = true; dlg.close(); } }, okLabel || '確定'),
        h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'))));
    dlg.addEventListener('close', () => done(ans));
  });
  App.ask = (msg, val, type) => new Promise((done) => {
    let ans = null;
    const inp = h('input', { type: type || 'text', value: val || '', required: true, maxlength: 200, autocomplete: 'off' });
    const dlg = App.dialog(h('form', { class: 'dialog-form', onsubmit: (e) => { e.preventDefault(); ans = inp.value.trim(); dlg.close(); } }, h('label', { class: 'field' }, h('span', {}, msg), inp),
      h('div', { class: 'dialog-actions' }, h('button', { class: 'btn primary' }, '確定'), h('button', { type: 'button', class: 'btn ghost', onclick: () => dlg.close() }, '取消'))));
    dlg.addEventListener('close', () => done(ans));
  });
  /* 列印：平台嵌在其他網站時，瀏覽器不讓內嵌頁面呼叫列印，改把目前畫面開到新分頁再列印 */
  App.embedded = () => { try { return window.self !== window.top; } catch (e) { return true; } };
  App.print = function () {
    if (!App.embedded()) return window.print();
    const src = document.getElementById('app'), body = src.cloneNode(true);
    const from = src.querySelectorAll('input, select, textarea'), to = body.querySelectorAll('input, select, textarea');
    from.forEach((el, i) => { const c = to[i];
      if (el.tagName === 'SELECT') [...c.options].forEach((o, n) => { if (n === el.selectedIndex) o.setAttribute('selected', ''); else o.removeAttribute('selected'); });
      else if (el.tagName === 'TEXTAREA') c.textContent = el.value;
      else if (el.type === 'checkbox' || el.type === 'radio') { if (el.checked) c.setAttribute('checked', ''); else c.removeAttribute('checked'); }
      else c.setAttribute('value', el.value); });
    const css = [...document.querySelectorAll('link[rel=stylesheet]')].map((l) => '<link rel="stylesheet" href="' + l.href + '">').join('');
    const w = window.open('', '_blank');
    if (!w) { App.toast('瀏覽器擋住了新分頁。請允許彈出視窗，或在新分頁開啟平台後再列印。', 'err'); return; }
    w.document.write('<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + document.title.replace(/</g, '&lt;') + '</title>' +
      '<base href="' + location.href.split(/[?#]/)[0] + '">' + css + '</head><body class="' + document.body.className + ' printwin">' +
      '<p class="noprint printbar"><button class="btn primary" onclick="window.print()">🖨️ 列印</button> <button class="btn" onclick="window.close()">✕ 關閉</button> <span>這是列印專用的預覽頁，列印或取消後會自動關閉。若沒有跳出列印視窗，請按「列印」或 Ctrl＋P（Mac：⌘＋P）。</span></p>' +
      '<main id="app">' + body.innerHTML + '</main></body></html>');
    w.document.close();
    w.addEventListener('afterprint', () => setTimeout(() => { try { w.close(); } catch (e) { /* 關不掉時，使用者按「關閉」 */ } }, 300));   /* 印完或取消後自動關閉，避免留下一個按鈕都沒作用的分頁 */
    w.addEventListener('load', () => setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* 被擋時，使用者按畫面上的按鈕 */ } }, 600));
  };

  /* ---------- 紀錄：簽到、測驗、進度、簽署（本機保存，並同步到企業設定的後端） ---------- */
  App.records = () => App.store.get('records', []);
  App.addRecord = function (type, data) {
    const me = App.me() || {};
    const rec = Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type, ts: Date.now(), tenant: App.tenantId,
      name: me.name || '', empId: me.empId || '', dept: me.dept || '', email: me.email || '' }, data);
    const all = App.records();
    all.push(rec);
    App.store.set('records', all);
    App.sync();
    return rec;
  };
  App.findRecords = (type, pred) => App.records().filter((r) => r.type === type && (!pred || pred(r)));
  /* 把還沒送出的紀錄送到後端（Google Apps Script）；失敗就留著下次再送 */
  App.sync = async function () {
    const url = App.tenant && App.tenant.backend && App.tenant.backend.url;
    if (!url || App.sync.busy) return;
    const sent = new Set(App.store.get('synced', []));
    const todo = App.records().filter((r) => !sent.has(r.id));
    if (!todo.length) return;
    App.sync.busy = true;
    try {
      /* text/plain 可避開跨網域預檢；後端以 JSON 解析 */
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'append', records: todo }) });
      const out = await res.json();
      if (out && out.ok) {
        todo.forEach((r) => sent.add(r.id));
        App.store.set('synced', [...sent]);
      }
    } catch (e) { /* 離線或後端異常：下次再試 */ }
    App.sync.busy = false;
  };
  App.syncState = function () {
    const url = App.tenant && App.tenant.backend && App.tenant.backend.url;
    if (!url) return { mode: 'local', pending: 0 };
    const sent = new Set(App.store.get('synced', []));
    return { mode: 'backend', pending: App.records().filter((r) => !sent.has(r.id)).length };
  };

  /* ---------- 資安點數、連續造訪與徽章 ---------- */
  App.game = {
    state() { return App.store.get('game', { xp: 0, streak: 0, last: '', best: 0, badges: {}, days: 0 }); },
    save(s) { App.store.set('game', s); },
    addXp(n, why) {
      const s = this.state();
      s.xp += n;
      this.save(s);
      if (why) App.toast('＋' + n + ' 資安點數｜' + why, 'xp');
      this.checkBadges();
      App.renderTop();
    },
    /* 每天第一次進站：累計連續天數 */
    visit() {
      const s = this.state(), today = App.ymd();
      if (s.last === today) return s;
      const y = new Date(App.now()); y.setDate(y.getDate() - 1);
      s.streak = s.last === App.ymd(y) ? s.streak + 1 : 1;
      s.best = Math.max(s.best || 0, s.streak);
      s.days = (s.days || 0) + 1;
      s.last = today;
      s.xp += 5;
      this.save(s);
      this.checkBadges();
      return s;
    },
    badge(id) {
      const s = this.state();
      if (s.badges[id]) return;
      s.badges[id] = App.ymd();
      this.save(s);
      const b = App.BADGES.find((x) => x.id === id);
      if (b) App.toast('獲得徽章 ' + b.emo + ' ' + b.name, 'badge');
    },
    checkBadges() {
      const s = this.state();
      if (s.streak >= 3) this.badge('streak3');
      if (s.streak >= 7) this.badge('streak7');
      if (s.xp >= 100) this.badge('xp100');
      if (s.xp >= 500) this.badge('xp500');
    },
    level() {
      const xp = this.state().xp;
      const L = App.LEVELS.filter((l) => xp >= l.xp).pop();
      const next = App.LEVELS.find((l) => l.xp > xp);
      return { cur: L, next, xp };
    }
  };
  App.LEVELS = [
    { xp: 0, name: '資安新生' }, { xp: 50, name: '資安學員' }, { xp: 150, name: '資安小老師' },
    { xp: 300, name: '資安種子講師' }, { xp: 600, name: '資安守護者' }
  ];
  App.BADGES = [
    { id: 'streak3', emo: '🔥', name: '連續三天', how: '連續 3 天來學習' },
    { id: 'streak7', emo: '🌟', name: '一週全勤', how: '連續 7 天來學習' },
    { id: 'xp100', emo: '💯', name: '百點達人', how: '累積 100 資安點數' },
    { id: 'xp500', emo: '🏆', name: '五百點傳說', how: '累積 500 資安點數' },
    { id: 'firstquiz', emo: '📝', name: '初試啼聲', how: '第一次通過課後測驗' },
    { id: 'perfect', emo: '🎯', name: '滿分', how: '課後測驗拿到 100 分' },
    { id: 'nda', emo: '🤐', name: '守口如瓶', how: '完成保密切結書線上簽署' },
    { id: 'phish', emo: '🎣', name: '釣魚剋星', how: '釣魚信找碴全部找到' },
    { id: 'swipe', emo: '⚡', name: '快打高手', how: '資安快打拿到 12 分以上' },
    { id: 'memory', emo: '🧠', name: '過目不忘', how: '完成資安翻翻樂' },
    { id: 'allyear', emo: '🎓', name: '年度完訓', how: '完成年度資安宣導課程' }
  ];

  /* ---------- 角色 ---------- */
  App.cast = {
    allan: { name: 'Allan 顧問', dir: 'assets/img/allan/', faces: ['smile', 'laugh', 'think', 'trouble', 'surprise', 'point', 'wink', 'shock'], poses: ['full', 'stand'], fallback: 'smile' },
    arale: { name: '阿拉蕾', dir: 'assets/img/arale/', faces: ['laugh', 'think', 'surprise', 'confused', 'explain', 'cry', 'thumb', 'cheer'], poses: ['full', 'tablet'], fallback: 'explain' }
  };
  App.charSrc = function (who, face) {
    const c = App.cast[who] || App.cast.allan;
    return c.dir + (c.faces.includes(face) || c.poses.includes(face) ? face : c.fallback) + '.webp';
  };
  App.charImg = (who, face, cls) => h('img', { class: 'char ' + (cls || ''), src: App.charSrc(who, face), alt: (App.cast[who] || {}).name || '', loading: 'lazy' });
  /* 角色說話泡泡 */
  App.say = function (who, face, text, extra) {
    return h('div', { class: 'say say-' + who }, App.charImg(who, face),
      h('div', { class: 'bubble' }, h('b', { class: 'who' }, App.cast[who].name), h('p', {}, text), extra || null));
  };

  /* ---------- 課程 ---------- */
  App.TYPE = {
    onboarding: { name: '新進人員', emo: '🎒', color: 'var(--yellow)' },
    annual: { name: '年度宣導', emo: '📣', color: 'var(--teal)' },
    pro: { name: '資安專業', emo: '🛠️', color: 'var(--coral)' }
  };
  App.courses = () => (window.COURSE_REGISTRY || []).filter((c) => c.status !== 'draft');
  App.courseMeta = (id) => (window.COURSE_REGISTRY || []).find((c) => c.id === id);
  App.loadCourse = async function (id) {
    window.COURSES = window.COURSES || {};
    if (!window.COURSES[id]) {
      const dir = 'courses/' + id.slice(0, 4) + '/' + id + '/';
      await App.loadScript(dir + 'course.js');
      await App.loadScript(dir + 'voice/voice.js').catch(() => {});   /* 沒有語音檔時改用瀏覽器語音 */
    }
    if (!window.COURSES[id]) throw new Error('找不到課程 ' + id);
    return window.COURSES[id];
  };
  /* 學習進度：{ units: {u1: true}, quiz: {score, pass, ts}, done: ts } */
  App.progress = (id) => App.store.get('prog:' + id, { units: {} });
  App.setProgress = (id, p) => App.store.set('prog:' + id, p);
  App.courseState = function (meta) {
    const p = App.progress(meta.id);
    const seen = Object.keys(p.units || {}).length;
    const pass = !!(p.quiz && p.quiz.pass);
    return { seen, total: meta.units || 0, pass, done: pass && seen >= (meta.units || 0), score: p.quiz && p.quiz.score, p };
  };
  /* 企業年度計畫中的場次 */
  /* 新進人員課程不排場次：新人到職當日自行上課，並自行登記上課日期 */
  App.selfPaced = (id) => !!id && (App.courseMeta(id) || {}).type === 'onboarding';
  /* 前台只顯示今年度與明年度的計畫；承辦人可在管理區逐一指定顯示或隱藏（plan.show = true／false） */
  App.planShown = function (y) {
    const p = ((App.tenant && App.tenant.plans) || {})[y] || {}, now = App.now().getFullYear();
    return typeof p.show === 'boolean' ? p.show : (+y === now || +y === now + 1);
  };
  /* all = true：含前台不顯示的計畫（管理區、掃碼簽到用） */
  App.sessions = function (year, all) {
    const plans = (App.tenant && App.tenant.plans) || {};
    const out = [];
    for (const [y, p] of Object.entries(plans)) if ((!year || +y === +year) && (all || App.planShown(y))) (p.sessions || []).forEach((s) => { if (!App.selfPaced(s.courseId)) out.push(Object.assign({ year: +y }, s)); });
    return out.sort((a, b) => a.date.localeCompare(b.date));
  };

  /* ---------- 路由 ---------- */
  const routes = [];
  let cleanups = [];
  App.route = (re, fn) => routes.push([re, fn]);
  App.onCleanup = (fn) => cleanups.push(fn);
  App.go = (hash) => { if (location.hash === hash) App.render(); else location.hash = hash; };
  App.render = async function () {
    cleanups.forEach((fn) => { try { fn(); } catch (e) { /* 略過 */ } });
    cleanups = [];
    const hash = decodeURIComponent(location.hash.replace(/^#/, '')) || 'home';
    const app = App.$('#app');
    for (const [re, fn] of routes) {
      const m = hash.match(re);
      if (!m) continue;
      document.body.dataset.route = hash.split('/')[0];
      try {
        const view = await fn(...m.slice(1));
        if (view) { app.replaceChildren(view); window.scrollTo(0, 0); }
      } catch (e) {
        console.error(e);
        app.replaceChildren(h('div', { class: 'page narrow' }, App.say('arale', 'cry', '這一頁打不開：' + e.message), h('p', {}, h('a', { class: 'btn', href: '#home' }, '回首頁'))));
      }
      App.renderTop();
      return;
    }
    location.hash = '#home';
  };

  /* ---------- 頁首／頁尾 ---------- */
  const NAV = [['home', '🎓', '我的訓練'], ['courses', '🏫', '課程'], ['plan', '📅', '年度計畫'], ['rules', '📌', '政策與守則'], ['break', '☕', '下課十分鐘'], ['me', '🎒', '學習護照']];
  const NAV_OF = { course: 'courses', play: 'courses', quiz: 'courses', cert: 'courses', library: 'courses', nda: 'courses', checkin: 'plan', today: 'break', games: 'break', game: 'break', more: 'break' };
  App.renderTop = function () {
    const t = App.tenant, me = App.me(), g = App.game.state(), r0 = document.body.dataset.route, cur = NAV_OF[r0] || r0;
    App.$('#top').replaceChildren(
      h('a', { class: 'brand', href: '#home' }, h('span', { class: 'lantern' }, '🎓'), h('span', {}, h('b', {}, '資安學堂'), h('small', {}, t ? t.logo + ' ' + t.short + '｜資安教育訓練' : ''))),
      h('nav', { class: 'nav', 'aria-label': '主選單' }, NAV.map(([r, e, n]) => h('a', { href: '#' + r, class: cur === r ? 'on' : null, 'aria-current': cur === r ? 'page' : null }, h('i', {}, e), h('span', {}, n)))),
      h('a', { class: 'me-chip', href: '#me', title: '我的學習護照' }, h('span', { class: 'fire' }, '🔥' + (g.streak || 0)), h('span', { class: 'xp' }, '⭐' + g.xp), h('span', { class: 'nm' }, me ? me.name : '訪客')));
  };
  App.renderFoot = function () {
    const t = App.tenant;
    App.$('#foot').replaceChildren(
      h('p', {}, '創意規劃：', h('a', { href: 'https://www.123hi.org/', target: '_blank', rel: 'noopener' }, 'Allan Lo 顧問'), '｜角色：Allan 顧問與 AI 小助手阿拉蕾｜課程內容由 AI 依公開資安情資與法規生成，經顧問審閱'),
      h('p', {}, t ? '目前企業：' + t.name + '　' : '', h('a', { href: '#admin' }, '⚙️ 訓練管理（承辦人／講師）'),
        (window.TENANT_LIST || []).length > 1 ? h('span', {}, '　切換示範企業：', (window.TENANT_LIST || []).map((id) => h('a', { href: '?t=' + id + '#home', class: 'tswitch' + (id === App.tenantId ? ' on' : '') }, id))) : null));
  };

  App.start = async function () {
    try {
      await App.loadTenant();
    } catch (e) {
      App.$('#app').replaceChildren(h('p', { class: 'boot' }, '讀不到企業設定：' + e.message));
      return;
    }
    document.title = App.tenant.short + ' 資安教育訓練平台｜資安學堂';
    App.game.visit();
    App.renderFoot();
    window.addEventListener('hashchange', App.render);
    window.addEventListener('online', App.sync);
    App.started = true;
    App.render();
    App.sync();
  };
})();
