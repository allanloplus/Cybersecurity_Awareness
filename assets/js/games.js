/* 夜市遊樂場：釣魚信找碴、資安快打、密碼強度實驗室、資安翻翻樂 */
(function () {
  'use strict';
  const { h } = App;
  const D = () => App.DAILY;
  const best = (k, v) => { const b = App.store.get('best:' + k, 0); if (v > b) App.store.set('best:' + k, v); return Math.max(b, v); };
  const GAMES = [
    { id: 'phish', e: '🎣', t: '釣魚信找碴', d: '點出信裡所有可疑的地方' },
    { id: 'swipe', e: '⚡', t: '資安快打', d: '30 秒內判斷安全或危險' },
    { id: 'pw', e: '🔐', t: '密碼強度實驗室', d: '看看駭客要花多久破解' },
    { id: 'memory', e: '🧠', t: '資安翻翻樂', d: '把名詞和白話解釋配成對' }
  ];
  App.route(/^games$/, () => h('div', { class: 'page' },
    h('h1', { class: 'ptitle' }, '🎪 夜市遊樂場', h('small', {}, '玩遊戲賺資安點數')),
    App.say('arale', 'cheer', '每個遊戲只要一兩分鐘！午休來玩一局，順便把資安觀念練起來。'),
    h('div', { class: 'stalls' }, GAMES.map((g, i) => h('a', { class: 'stall', href: '#game/' + g.id, style: { '--i': i } }, h('span', { class: 'emo' }, g.e), h('b', {}, g.t), h('small', {}, g.d),
      App.store.get('best:' + g.id, 0) ? h('span', { class: 'pill' }, '最佳 ' + App.store.get('best:' + g.id)) : null))),
    h('h2', { class: 'stitle' }, 'Allan 顧問的其他遊戲'),
    h('div', { class: 'tiles' }, App.LIBRARY.find((c) => c.cat === 'game').items.map((x) => h('a', { class: 'tile', href: x.u, target: '_blank', rel: 'noopener' }, h('i', {}, x.e), h('b', {}, x.t), h('small', {}, x.d))))));

  const frame = (title, body) => h('div', { class: 'page narrow game' }, h('p', {}, h('a', { href: '#games' }, '← 夜市遊樂場')), h('h1', { class: 'ptitle' }, title), body);

  /* 釣魚信找碴 */
  App.route(/^game\/phish$/, () => {
    const mails = D().phish, mail = mails[(App.dayNo() + App.store.get('phishN', 0)) % mails.length];
    const found = new Set(), wrong = new Set();
    const total = mail.parts.filter((p) => p.bad).length;
    const box = h('div', {});
    let over = false;
    const paint = () => {
      const done = found.size === total;
      box.replaceChildren(
        App.say('arale', done ? 'cheer' : 'think', done ? '全部找到了！這封信有 ' + total + ' 個可疑點。' + (wrong.size ? '（誤判 ' + wrong.size + ' 處）' : '眼睛好利！') : '這封「' + mail.title + '」有 ' + total + ' 個可疑的地方，點點看。已找到 ' + found.size + ' 個。'),
        h('div', { class: 'mailbox' }, mail.parts.map((p, i) => h('button', { type: 'button', class: 'mpart' + (found.has(i) ? ' hit' : '') + (wrong.has(i) ? ' miss' : ''), disabled: found.has(i) || wrong.has(i) || over,
          onclick: () => { (p.bad ? found : wrong).add(i); paint(); } }, h('small', {}, p.k), h('span', {}, p.t), found.has(i) ? h('em', {}, '🚩 ' + p.why) : wrong.has(i) ? h('em', {}, '這裡看起來正常') : null))),
        done || over ? h('p', { class: 'cta' }, h('button', { class: 'btn primary', onclick: () => { App.store.set('phishN', App.store.get('phishN', 0) + 1); App.render(); } }, '再來一封'), h('a', { class: 'btn', href: '#games' }, '回遊樂場'))
          : h('p', {}, h('button', { class: 'btn small', onclick: () => { over = true; mail.parts.forEach((p, i) => p.bad && found.add(i)); paint(); } }, '我放棄，看答案')));
      if (done && !over) { over = true; const sc = Math.max(2, total * 3 - wrong.size * 2); best('phish', sc); App.game.addXp(sc, '釣魚信找碴'); if (!wrong.size) App.game.badge('phish'); paint(); }
    };
    paint();
    return frame('🎣 釣魚信找碴', box);
  });

  /* 資安快打 */
  App.route(/^game\/swipe$/, () => {
    const box = h('div', {});
    let cards, i, score, miss, left, tick;
    App.onCleanup(() => clearInterval(tick));
    const intro = () => box.replaceChildren(App.say('arale', 'explain', '畫面會出現一個行為，覺得安全按「⭕ 安全」，有風險按「❌ 危險」。30 秒內答愈多愈好，答錯扣一分！'),
      h('p', {}, h('button', { class: 'btn primary big', onclick: start }, '開始！')), App.store.get('best:swipe', 0) ? h('p', { class: 'muted' }, '你的最佳紀錄：' + App.store.get('best:swipe') + ' 分') : null);
    function start() {
      cards = App.shuffle(D().swipe); i = 0; score = 0; miss = []; left = 30;
      clearInterval(tick);
      tick = setInterval(() => { left -= 1; if (left <= 0) end(); else paint(); }, 1000);
      paint();
    }
    function answer(safe) {
      const [t, ok] = cards[i];
      if (safe === ok) score += 1; else { score = Math.max(0, score - 1); miss.push(t + '（' + (ok ? '其實安全' : '有風險') + '）'); }
      i += 1;
      if (i >= cards.length) end(); else paint(safe === ok ? 'good' : 'bad');
    }
    function paint(fx) {
      box.replaceChildren(h('div', { class: 'hud' }, h('span', {}, '⏱ ' + left + ' 秒'), h('span', {}, '⭐ ' + score + ' 分')),
        h('div', { class: 'swipecard ' + (fx || '') }, cards[i][0]),
        h('div', { class: 'bins' }, h('button', { class: 'opt safe', onclick: () => answer(true) }, '⭕ 安全'), h('button', { class: 'opt danger', onclick: () => answer(false) }, '❌ 危險')));
    }
    function end() {
      clearInterval(tick);
      const b = best('swipe', score);
      App.game.addXp(Math.min(20, score), '資安快打 ' + score + ' 分');
      if (score >= 12) App.game.badge('swipe');
      box.replaceChildren(App.say('arale', score >= 12 ? 'cheer' : 'thumb', '時間到！你拿到 ' + score + ' 分（最佳 ' + b + ' 分）。'),
        miss.length ? h('div', { class: 'card' }, h('h3', {}, '剛剛判斷錯的'), h('ul', {}, miss.map((m) => h('li', {}, m)))) : null,
        h('p', { class: 'cta' }, h('button', { class: 'btn primary', onclick: start }, '再玩一次'), h('a', { class: 'btn', href: '#games' }, '回遊樂場')));
    }
    intro();
    return frame('⚡ 資安快打', box);
  });

  /* 密碼強度實驗室：全部在瀏覽器內計算，不會送出任何資料 */
  App.route(/^game\/pw$/, () => {
    const COMMON = ['password', '123456', 'qwerty', 'iloveyou', 'admin', 'welcome', 'abc123', '111111', 'letmein', 'p@ssw0rd', '5201314', 'taiwan'];
    const out = h('div', { class: 'card pwout' }, h('p', { class: 'muted' }, '輸入後這裡會顯示估算結果。'));
    const inp = h('input', { type: 'text', placeholder: '輸入一組「範例」密碼', autocomplete: 'off', spellcheck: 'false', maxlength: 64 });
    let rewarded = false;
    const human = (sec) => { const u = [[31557600 * 1e6, '百萬年以上'], [31557600, '年'], [86400, '天'], [3600, '小時'], [60, '分鐘']]; if (sec < 1) return '瞬間'; if (sec >= u[0][0]) return u[0][1]; for (const [s, n] of u.slice(1)) if (sec >= s) return Math.round(sec / s).toLocaleString() + ' ' + n; return Math.round(sec) + ' 秒'; };
    inp.addEventListener('input', () => {
      const p = inp.value;
      if (!p) return out.replaceChildren(h('p', { class: 'muted' }, '輸入後這裡會顯示估算結果。'));
      let pool = 0;
      if (/[a-z]/.test(p)) pool += 26; if (/[A-Z]/.test(p)) pool += 26; if (/\d/.test(p)) pool += 10; if (/[^A-Za-z0-9]/.test(p)) pool += 33;
      let bits = p.length * Math.log2(pool || 1);
      const tips = [], low = p.toLowerCase();
      if (COMMON.some((c) => low.includes(c))) { bits = Math.min(bits, 12); tips.push('含有常見密碼字串，字典攻擊幾秒就中。'); }
      if (/^(.)\1+$/.test(p) || /(0123|1234|2345|3456|4567|5678|6789|abcd|qwer|asdf)/i.test(p)) { bits *= 0.5; tips.push('連續或重複的字元很容易被猜到。'); }
      if (/(19|20)\d{2}/.test(p)) { bits -= 8; tips.push('年份、生日是駭客最先嘗試的組合。'); }
      if (p.length < 12) tips.push('長度不到 12 個字元。長度比複雜度更重要。');
      if (pool <= 36) tips.push('只用了一兩種字元類型，可以混用大小寫、數字與符號，或直接改用更長的通關密語。');
      const sec = Math.pow(2, Math.max(0, bits)) / 2 / 1e10;   /* 假設每秒嘗試一百億次 */
      const lv = bits < 40 ? ['弱', 'wrong'] : bits < 60 ? ['普通', 'soso'] : bits < 80 ? ['強', 'right'] : ['很強', 'right'];
      if (!rewarded) { rewarded = true; App.game.addXp(5, '做了密碼實驗'); }
      out.replaceChildren(h('p', { class: 'pwlv ' + lv[1] }, '強度：' + lv[0]), h('div', { class: 'meter' }, h('i', { style: { width: Math.min(100, bits) + '%' } })),
        h('p', {}, '離線暴力破解大約需要：', h('b', {}, human(sec))), tips.length ? h('ul', {}, tips.map((t) => h('li', {}, t))) : h('p', {}, '👍 這個結構不錯：夠長、不含常見字串。'),
        h('p', { class: 'muted' }, '這是教學用的粗略估算；再強的密碼只要重複使用或被釣魚騙走，一樣失守，所以還要搭配 MFA。'));
    });
    return frame('🔐 密碼強度實驗室', h('div', {},
      App.say('allan', 'point', '請不要輸入你真正在用的密碼。用類似結構的範例就好，例如把「四個不相關的詞」串起來，感受一下長度的威力。'),
      h('label', { class: 'field' }, h('span', {}, '範例密碼（只在你的瀏覽器裡計算，不會送出）'), inp), out));
  });

  /* 資安翻翻樂 */
  App.route(/^game\/memory$/, () => {
    const pairs = App.shuffle(D().memory).slice(0, 6);
    const cards = App.shuffle(pairs.flatMap(([a, b], i) => [{ i, t: a, k: 'term' }, { i, t: b, k: 'mean' }]));
    const open = [], got = new Set();
    let flips = 0, lock = false;
    const box = h('div', {});
    const paint = () => {
      const done = got.size === pairs.length;
      box.replaceChildren(App.say('arale', done ? 'cheer' : 'explain', done ? '全部配對完成！你翻了 ' + flips + ' 次。' : '翻開兩張牌，把資安名詞和它的白話解釋配成一對。已配對 ' + got.size + ' / ' + pairs.length + '。'),
        h('div', { class: 'memgrid' }, cards.map((c, n) => { const up = open.includes(n) || got.has(c.i); return h('button', { type: 'button', class: 'mem ' + c.k + (up ? ' up' : '') + (got.has(c.i) ? ' got' : ''), disabled: up || lock, 'aria-label': up ? c.t : '蓋著的牌',
          onclick: () => { open.push(n); flips += 1; if (open.length === 2) { const [x, y] = open.map((k) => cards[k]); if (x.i === y.i) { got.add(x.i); open.length = 0; } else { lock = true; setTimeout(() => { open.length = 0; lock = false; paint(); }, 900); } } paint(); } }, up ? c.t : '🏮'); })),
        done ? h('p', { class: 'cta' }, h('button', { class: 'btn primary', onclick: () => App.render() }, '再玩一次'), h('a', { class: 'btn', href: '#games' }, '回遊樂場')) : null);
      if (done && !box.dataset.done) { box.dataset.done = 1; const sc = Math.max(4, 30 - flips); best('memory', sc); App.game.addXp(Math.min(15, sc), '資安翻翻樂'); App.game.badge('memory'); }
    };
    paint();
    return frame('🧠 資安翻翻樂', box);
  });
})();
