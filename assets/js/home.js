/* 首頁（我的訓練任務）、下課十分鐘、政策與守則、我的學習護照、延伸資源 */
(function () {
  'use strict';
  const { h } = App;
  const D = () => App.DAILY;

  /* ---------- 共用：企業內容區塊（課程黑板與政策與守則頁共用） ---------- */
  App.tenantBlock = function (show, topic) {
    const t = App.tenant, r = t.rules || {}, none = (msg) => h('p', { class: 'muted' }, msg);
    if (show === 'policy') {
      const p = t.policy;
      if (!p || !p.statement) return none('本公司尚未設定資訊安全政策。');
      return h('div', { class: 'tb tb-policy' }, h('span', { class: 'tag' }, t.short + '｜' + (p.title || '資訊安全政策') + (p.version ? ' ' + p.version : '')),
        h('blockquote', {}, App.fill(p.statement)), App.Voice.readButton('allan', App.fill(p.statement), '聽 Allan 朗讀政策'));
    }
    if (show === 'commit') {
      const c = (t.policy && t.policy.commitments) || [];
      if (!c.length) return none('本公司未另列管理階層承諾。');
      return h('div', { class: 'tb' }, h('span', { class: 'tag' }, '管理階層的承諾'), h('ol', { class: 'commit' }, c.map((x) => h('li', {}, App.fill(x)))));
    }
    if (show === 'rules') {
      const s = (r.topics || {})[topic];
      if (!s) return h('div', { class: 'tb' }, h('span', { class: 'tag' }, r.title || '員工資安守則'), none('本公司守則未另訂這個主題，請依課程說明的原則辦理；有疑問請洽 ' + App.fill('{{contact}}') + '。'));
      return h('div', { class: 'tb tb-rules' }, h('span', { class: 'tag' }, (s.emoji || '📌') + ' ' + (r.title || '員工資安守則') + '｜' + s.no + ' ' + s.title),
        h('ul', {}, s.items.map((i) => h('li', {}, h('b', {}, i.no), h('span', {}, App.fill(i.text))))));
    }
    if (show === 'dosdonts') {
      const d = r.dosdonts || {};
      if (!(d.dos || []).length) return none('本公司未另訂宣導口訣。');
      return h('div', { class: 'tb tb-dd' }, h('div', { class: 'do' }, h('h4', {}, '⭕ 要'), h('ul', {}, d.dos.map((x) => h('li', {}, x)))),
        h('div', { class: 'dont' }, h('h4', {}, '❌ 不要'), h('ul', {}, (d.donts || []).map((x) => h('li', {}, x)))));
    }
    if (show === 'contact') {
      const c = t.contact || {};
      return h('div', { class: 'tb tb-contact' }, h('span', { class: 'tag' }, '🚨 資安通報窗口'),
        h('p', { class: 'big' }, c.name || '資安聯絡窗口'), h('p', {}, [c.email, c.phone].filter(Boolean).join('｜') || '（待設定）'),
        c.hours ? h('p', { class: 'muted' }, c.hours) : null, h('ol', {}, (c.steps || []).map((x) => h('li', {}, x))));
    }
    if (show === 'nda') {
      const n = t.nda || {};
      return h('div', { class: 'tb' }, h('span', { class: 'tag' }, '🤐 ' + (n.title || '保密切結書') + (n.docNo ? '（' + n.docNo + '）' : '')),
        h('ul', {}, (n.points || []).map((x) => h('li', {}, x))), n.note ? h('p', { class: 'muted' }, n.note) : null);
    }
    return none('');
  };

  /* ---------- 今日內容 ---------- */
  function todayTip() { const a = D().tips; return a[App.dayNo() % a.length]; }
  function todayQuiz() { const a = D().quiz; return a[(App.dayNo() * 7) % a.length]; }

  function quizCard() {
    const [q, opts, ans, why] = todayQuiz(), key = 'dq:' + App.ymd();
    const done = App.store.get(key, null);
    const box = h('div', { class: 'card dq' });
    const paint = (picked) => {
      box.replaceChildren(h('h3', {}, '📝 今日一題', picked === null ? h('span', { class: 'new' }, '答對 +10') : null), h('p', { class: 'q' }, q),
        h('div', { class: 'opts' }, opts.map((o, i) => h('button', { type: 'button', disabled: picked !== null,
          class: 'opt' + (picked !== null && i === ans ? ' right' : '') + (picked === i && i !== ans ? ' wrong' : ''),
          onclick: () => {
            App.store.set(key, i);
            if (i === ans) App.game.addXp(10, '今日一題答對'); else App.game.addXp(2, '有來作答就給鼓勵');
            paint(i);
          } }, o))),
        picked !== null ? App.say('allan', picked === ans ? 'smile' : 'point', (picked === ans ? '答對了。' : '這題要小心。') + why) : null);
    };
    paint(done);
    return box;
  }
  function tipCard() {
    const [face, text] = todayTip();
    return h('div', { class: 'card tip' }, h('h3', {}, '💡 阿拉蕾今日小叮嚀'), App.say('arale', face, text));
  }
  /* 最新情資：讀 Allan 顧問的情資蒐集紀錄網站最近一天的資料 */
  function intelCard() {
    const box = h('div', { class: 'card intel' }, h('h3', {}, '🛰️ 今日資安情資'), h('p', { class: 'muted' }, '讀取中…'));
    (async () => {
      const INTEL = D().INTEL, now = App.now();
      try {
        const idx = await (await fetch(INTEL + 'data/index.json', { cache: 'no-store' })).json();
        const nowKey = now.getFullYear() * 12 + now.getMonth();
        const cur = Object.entries(idx.years || {}).flatMap(([y, v]) => (v.months || []).map((m) => Object.assign({}, m, { year: +y })))
          .filter((m) => m.count > 0 && m.year * 12 + m.month - 1 <= nowKey).sort((a, b) => b.year * 12 + b.month - (a.year * 12 + a.month))[0];
        const recs = await (await fetch(INTEL + cur.data, { cache: 'no-store' })).json();
        const score = (x) => (x.kev === '是' ? 40 : 0) + ({ 高: 30, 中: 15, 低: 5 }[x.severity] || 0) + (/事件/.test(x.category || '') ? 20 : 0);
        const items = recs.filter((r) => r.title && r.date).sort((a, b) => String(b.date).localeCompare(String(a.date)));
        const top = items.filter((x) => x.date === items[0].date).sort((a, b) => score(b) - score(a)).slice(0, 3);
        box.replaceChildren(h('h3', {}, '🛰️ 今日資安情資', h('small', {}, ' ' + items[0].date)),
          h('ul', { class: 'intel-list' }, top.map((x) => h('li', {},
            /^https?:\/\//i.test(x.url || '') ? h('a', { href: x.url, target: '_blank', rel: 'noopener' }, x.title) : h('span', {}, x.title),
            x.kev === '是' ? h('span', { class: 'pill hot' }, '已知被利用') : null, x.severity === '高' ? h('span', { class: 'pill' }, '威脅高') : null))),
          h('p', {}, h('a', { href: INTEL, target: '_blank', rel: 'noopener' }, '看完整的情資蒐集紀錄 →')));
      } catch (e) {
        box.replaceChildren(h('h3', {}, '🛰️ 今日資安情資'), h('p', { class: 'muted' }, '暫時讀不到情資，請到 ', h('a', { href: INTEL, target: '_blank', rel: 'noopener' }, '資安內外部情資蒐集紀錄'), ' 查看。'));
      }
    })();
    return box;
  }
  /* ---------- 首頁：我的年度訓練任務 ---------- */
  function greet(todo) {
    const hr = App.now().getHours(), me = App.me();
    const hi = hr < 11 ? '早安' : hr < 14 ? '午安' : hr < 18 ? '午後好' : '晚安';
    return hi + (me ? '，' + me.name : '') + '！' + (todo ? '今年還有 ' + todo + ' 門課等你完成，我和阿拉蕾陪你一門一門上。' : '今年的課你都完成了，辛苦了！記得把學到的用在每天的工作上。');
  }
  /* 三類課程的任務卡：新進人員、年度宣導、資安專業 */
  function missionCard(type, list) {
    const T = App.TYPE[type], st = list.map((m) => [m, App.courseState(m)]);
    const done = st.filter(([, s]) => s.done).length;
    const need = { onboarding: '到職當天完成・上課日期自行登記', annual: '每年至少 1 次・3 小時', pro: '每年至少 4 門・每門 3 小時' }[type];
    const req = st.filter(([m]) => App.required(m)), reqDone = req.filter(([, s]) => s.done).length;
    const next = req.find(([, s]) => !s.done) || st.find(([, s]) => !s.done);
    return h('div', { class: 'mission' + (done === list.length && list.length ? ' done' : ''), style: { '--c': T.color } },
      h('div', { class: 'm-head' }, h('span', { class: 'emo' }, T.emo), h('div', {}, h('h3', {}, T.name + '課程'), h('small', {}, need)), h('b', { class: 'count' }, done + ' / ' + list.length)),
      h('ul', {}, st.map(([m, s]) => h('li', { class: s.done ? 'ok' : '' }, h('a', { href: '#course/' + m.id }, (s.done ? '✅ ' : s.seen || s.attended ? '▶ ' : '○ ') + m.title), App.reqPill(m),
        h('small', {}, s.done ? s.score + ' 分' : s.seen ? s.seen + '/' + s.total + ' 單元' : s.attended ? '待測驗' : m.hours + ' 小時')))),
      App.session() && App.authOn() ? h('p', { class: 'reqline' }, req.length ? '📌 你的應訓課程 ' + req.length + ' 門，已完訓 ' + reqDone + ' 門' : '這一類沒有指定你要上的課，歡迎自行選修') : null,
      next ? h('a', { class: 'btn small primary', href: '#course/' + next[0].id }, next[1].seen ? '繼續上課' : '開始上課') : list.length ? h('span', { class: 'pill ok' }, '全部完訓') : h('small', { class: 'muted' }, '尚未上架'));
  }
  App.route(/^home$/, () => {
    const t = App.tenant, today = App.ymd(), year = (App.courses()[0] || {}).year || App.now().getFullYear();
    const all = App.courses().filter((c) => c.year === year), by = (k) => all.filter((c) => c.type === k);
    const todo = all.filter((m) => !App.courseState(m).done).length;
    const ses = App.sessions().filter((s) => s.date >= today).slice(0, 3);
    const p = t.policy || {}, dq = App.store.get('dq:' + App.ymd(), null), [face, tip] = todayTip();
    return h('div', { class: 'page home' },
      h('section', { class: 'hero' },
        h('div', { class: 'hero-txt' }, h('span', { class: 'tag' }, t.logo + ' ' + t.name), h('h1', {}, year + ' 年度資安教育訓練'),
          h('div', { class: 'bubble hello' }, h('b', { class: 'who' }, 'Allan 顧問'), h('p', {}, greet(todo))),
          h('p', { class: 'cta' }, h('a', { class: 'btn primary big', href: '#courses' }, '🏫 進入課程'), h('a', { class: 'btn big', href: '#plan' }, '📅 年度計畫與簽到'), h('a', { class: 'btn big', href: '#rules' }, '📌 政策與守則'))),
        h('div', { class: 'duo' }, App.charImg('allan', 'full', 'allan'), App.charImg('arale', 'full', 'arale'))),
      App.guestBar(),
      h('h2', { class: 'stitle' }, '我的訓練任務'),
      h('section', { class: 'missions' }, missionCard('onboarding', by('onboarding')), missionCard('annual', by('annual')), missionCard('pro', by('pro'))),
      h('section', { class: 'grid2' },
        h('div', { class: 'card' }, h('h3', {}, '🗓️ 接下來的課'), ses.length ? h('ul', { class: 'seslist' }, ses.map(App.sesRow)) : h('p', { class: 'muted' }, '近期沒有排定的場次。'),
          h('p', {}, h('a', { href: '#plan' }, '看完整的年度計畫 →'))),
        h('div', { class: 'card' }, h('h3', {}, '📜 我們的資訊安全政策'), p.statement ? h('blockquote', { class: 'pol' }, App.fill(p.statement)) : h('p', { class: 'muted' }, '尚未設定。'),
          h('p', {}, '🚨 發現異常請立即通報：', h('b', {}, App.fill('{{contact}}'))), h('p', {}, h('a', { href: '#rules' }, '閱讀員工資安守則 →')))),
      h('section', { class: 'card breakbar' }, h('h3', {}, '☕ 下課十分鐘', dq === null ? h('span', { class: 'new' }, '今日一題還沒答') : null),
        App.say('arale', face, tip), h('p', { class: 'cta' }, h('a', { class: 'btn small', href: '#break' }, '今日一題・資安情資・小遊戲'))));
  });

  /* ---------- 下課十分鐘：每日內容與小遊戲（配角，放在同一頁） ---------- */
  const breakPage = () => h('div', { class: 'page' },
    h('h1', { class: 'ptitle' }, '☕ 下課十分鐘', h('small', {}, App.ymd() + '｜每天三分鐘，把課堂學到的練熟')),
    h('section', { class: 'grid2' }, quizCard(), tipCard(), intelCard(),
      h('div', { class: 'card' }, h('h3', {}, '📰 從新聞看個案'), h('p', {}, 'Allan 顧問把近期的資安新聞改寫成個案，附互動模擬。'),
        h('p', {}, h('a', { class: 'btn small', href: D().NEWS, target: '_blank', rel: 'noopener' }, '去看最新個案 →')))),
    h('h2', { class: 'stitle' }, '🎮 資安小遊戲'), App.gameStalls(),
    h('p', {}, h('a', { class: 'btn', href: '#library' }, '📖 課程資料庫'), ' ', h('a', { class: 'btn', href: '#more' }, '📚 延伸資源')));
  App.route(/^(break|today|games)$/, breakPage);

  /* ---------- 政策與守則頁 ---------- */
  App.route(/^rules$/, () => {
    const t = App.tenant, r = t.rules || {};
    const ack = App.findRecords('ack')[0];
    const topics = Object.entries(r.topics || {});
    return h('div', { class: 'page' },
      h('h1', { class: 'ptitle' }, '📌 政策與守則', h('small', {}, t.name)),
      h('section', { class: 'board-wall' },
        h('div', { class: 'note n1' }, h('h2', {}, '資訊安全政策'), App.tenantBlock('policy'), App.tenantBlock('commit')),
        h('div', { class: 'note n2' }, h('h2', {}, '出事了找誰'), App.tenantBlock('contact')),
        h('div', { class: 'note n3 wide' }, h('h2', {}, '十要十不要'), App.tenantBlock('dosdonts'))),
      h('h2', { class: 'stitle' }, (r.title || '員工資安守則') + (r.docNo ? '（' + r.docNo + ' ' + (r.version || '') + '）' : '')),
      h('div', { class: 'acc' }, topics.map(([k, s]) => h('details', {}, h('summary', {}, (s.emoji || '📌') + ' ' + s.no + ' ' + s.title, h('small', {}, s.items.length + ' 條')), App.tenantBlock('rules', k)))),
      h('div', { class: 'card ackbox' },
        ack ? h('div', {}, h('p', {}, '✅ ' + ack.name + ' 已於 ' + App.fmtTime(ack.ts) + ' 簽收本守則。'), h('p', {}, App.proofButton(ack, '📄 下載簽收證明（PDF）')))
          : h('div', {}, h('p', {}, '閱讀完畢後請簽收，代表你已瞭解並同意遵守。'),
            h('button', { class: 'btn primary', onclick: () => App.needMe(() => { App.addRecord('ack', { doc: (r.docNo || '') + ' ' + (r.title || '') + ' ' + (r.version || '') }); App.game.addXp(10, '簽收資安守則'); App.render(); }, '簽收紀錄需要你的姓名與員工編號。') }, '我已閱讀並同意遵守'))),
      h('p', { class: 'muted' }, '以上內容由 ' + t.short + ' 提供；條文以公司公告之正式文件為準。'));
  });

  /* ---------- 延伸資源 ---------- */
  const tile = (x) => h('a', { class: 'tile', href: x.u, target: '_blank', rel: 'noopener' }, h('i', {}, x.e), h('b', {}, x.t), h('small', {}, x.d));
  App.linkTile = tile;
  App.route(/^more$/, () => h('div', { class: 'page' },
    h('h1', { class: 'ptitle' }, '📚 延伸資源', h('small', {}, 'Allan 顧問的網站')),
    App.say('allan', 'smile', '課堂上講不完的，都整理在我的網站。想深入 ISMS、看每日情資或讀個案，從這裡出發。'),
    h('div', { class: 'tiles' }, D().links.learn.map(tile)),
    h('p', {}, h('a', { class: 'btn', href: '#library' }, '📖 逛課程資料庫（課程、測驗與遊戲）'))));

  /* ---------- 我的學習護照 ---------- */
  App.route(/^me$/, () => {
    const me = App.me(), g = App.game.state(), lv = App.game.level(), sync = App.syncState();
    const recs = App.records().filter((r) => !/^(unit|login|view)$/.test(r.type)).reverse();
    const label = { checkin: '簽到', quiz: '測驗', nda: '保密切結書簽署', ack: '守則簽收', complete: '完訓', unit: '看完單元', login: '登入', view: '瀏覽' };
    const auth = App.authOn();
    return h('div', { class: 'page' },
      h('h1', { class: 'ptitle' }, '🎒 我的學習護照'),
      h('section', { class: 'grid2' },
        h('div', { class: 'card passport' },
          auth ? (me ? h('div', {}, h('h3', {}, me.name), h('p', {}, me.empId + (me.dept ? '｜' + me.dept : '')),
              h('p', {}, h('button', { class: 'btn small', onclick: () => App.confirm('登出後，這台裝置上的個人紀錄會清除（後端的紀錄不受影響）。', '登出').then((ok) => ok && App.logout()) }, '登出')),
              h('p', { class: 'hint' }, '姓名與部門以公司名冊為準，要修改請洽訓練承辦人。用完公用電腦請記得登出。'))
            : h('div', {}, h('p', {}, '你目前是訪客，只能瀏覽課程內容。'), h('button', { class: 'btn primary', onclick: () => App.loginDialog(() => App.render()) }, '員工登入')))
          : me ? h('div', {}, h('h3', {}, me.name), h('p', {}, me.empId + (me.dept ? '｜' + me.dept : '')), h('button', { class: 'btn small', onclick: () => App.profileDialog(() => App.render()) }, '修改資料'))
            : h('div', {}, h('p', {}, '還沒告訴阿拉蕾你是誰。'), h('button', { class: 'btn primary', onclick: () => App.profileDialog(() => App.render()) }, '填寫我的資料')),
          h('div', { class: 'stats' }, h('span', {}, h('b', {}, '🔥 ' + (g.streak || 0)), '連續天數'), h('span', {}, h('b', {}, '⭐ ' + g.xp), '資安點數'), h('span', {}, h('b', {}, '📅 ' + (g.days || 0)), '造訪天數')),
          h('p', {}, '稱號：', h('b', {}, lv.cur.name), lv.next ? '（再 ' + (lv.next.xp - lv.xp) + ' 點升為「' + lv.next.name + '」）' : '')),
        h('div', { class: 'card' }, h('h3', {}, '徽章'), h('div', { class: 'badges' }, App.BADGES.map((b) => h('span', { class: 'badge' + (g.badges[b.id] ? ' got' : ''), title: b.how }, h('i', {}, b.emo), b.name))))),
      h('h2', { class: 'stitle' }, '課程進度'),
      h('div', { class: 'acc' }, App.courses().map((m) => { const s = App.courseState(m); return h('a', { class: 'rowlink', href: '#course/' + m.id }, m.emoji + ' ' + m.title,
        h('small', {}, s.done ? '✅ 已完訓（' + s.score + ' 分）' : '已看 ' + s.seen + '/' + s.total + ' 單元' + (s.score !== undefined ? '｜測驗 ' + s.score + ' 分' : ''))); })),
      h('h2', { class: 'stitle' }, '我的紀錄'),
      h('p', { class: 'muted' }, sync.mode === 'backend' ? (sync.pending ? '有 ' + sync.pending + ' 筆尚未同步，連上網路後會自動補送。' : '紀錄已同步給訓練承辦人。') : '本公司尚未設定紀錄後端，紀錄只存在這台裝置；可匯出檔案交給訓練承辦人。'),
      recs.length ? h('table', { class: 'tbl' }, h('thead', {}, h('tr', {}, ['時間', '項目', '內容', '證明'].map((x) => h('th', {}, x)))),
        h('tbody', {}, recs.map((r) => h('tr', {}, h('td', {}, App.fmtTime(r.ts)), h('td', {}, label[r.type] || r.type),
          h('td', {}, [r.courseId && ((App.courseMeta(r.courseId) || {}).title || r.courseId), r.score !== undefined ? r.score + ' 分' + (r.pass ? '（及格）' : '（未及格）') : '', r.sessionId || '', r.doc || ''].filter(Boolean).join('｜')), h('td', {}, App.proofTypes.includes(r.type) ? App.proofButton(r, '📄 PDF') : ''))))) : h('p', { class: 'muted' }, '還沒有紀錄。'),
      recs.length ? h('p', {}, h('button', { class: 'btn small', onclick: () => App.downloadCsv(recs, '我的資安訓練紀錄.csv') }, '匯出我的紀錄（CSV）')) : null);
  });

  App.downloadCsv = function (recs, name) {
    const cols = ['ts', 'type', 'name', 'empId', 'dept', 'email', 'courseId', 'sessionId', 'score', 'pass', 'mode', 'doc', 'id'];
    const head = ['時間', '類別', '姓名', '員工編號', '部門', '信箱', '課程', '場次', '分數', '及格', '方式', '文件', '紀錄編號'];
    /* 以單引號開頭，避免試算表把 = + - @ 開頭的內容當成公式 */
    const cell = (v) => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const rows = [head.join(',')].concat(recs.map((r) => cols.map((c) => cell(c === 'ts' ? App.fmtTime(r.ts) : r[c])).join(',')));
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + rows.join('\r\n')], { type: 'text/csv' })), download: name });
    document.body.append(a); a.click(); a.remove();
  };
})();
