/* 語音：依「角色|台詞」找課程或企業 voice/ 資料夾裡預先合成的語音檔（tools/build_voice.py 產生）。
   找不到檔案時，才改用瀏覽器內建的中文語音朗讀（那不是 Allan 的聲音）。 */
(function () {
  'use strict';
  const { h } = App;
  const Voice = (App.Voice = {});
  const el = new Audio();   /* 共用一個 audio 元素：手機解鎖一次後，後續台詞都能接著播 */
  el.preload = 'auto';
  let token = 0, cbs = null;
  const listeners = new Set();
  const finish = (name) => { const c = cbs; cbs = null; if (c && c[name]) c[name](); };
  el.addEventListener('ended', () => finish('onEnd'));
  el.addEventListener('error', () => finish('onError'));

  Voice.on = () => App.store.get('voice', true);
  Voice.set = function (on) {
    App.store.set('voice', on);
    if (!on) Voice.stop();
    listeners.forEach((fn) => fn(on));
  };
  /* Allan 的聲音：預設本人（voice_allan/，清單在 courses/voice_allan.js），可切換回雲哲（voice/）。
     還沒有本人聲音的句子一律用雲哲。網址加 ?v=yunjhe 或 ?v=allan 可直接指定；選擇記在這台裝置。 */
  const OWN = new Set(window.VOICE_ALLAN || []);
  const ownPick = () => { try { return localStorage.getItem('sa:allanVoice'); } catch (e) { return null; } };
  const ownQuery = new URLSearchParams(location.search).get('v');
  let own = ownQuery === 'yunjhe' || ownQuery === 'allan' ? ownQuery === 'allan' : ownPick() !== 'yunjhe';
  const pickOwn = (url) => (own && url && OWN.has(url) ? url.replace('/voice/', '/voice_allan/') : url);
  Voice.url = (courseId, who, text) => pickOwn(baseUrl(courseId, who, text));
  /* 切換鈕：這門課有本人聲音時才出現 */
  Voice.ownButton = function (courseId, onChange) {
    const dir = 'courses/' + courseId.slice(0, 4) + '/' + courseId + '/';
    if (![...OWN].some((u) => u.startsWith(dir))) return null;
    const btn = h('button', { type: 'button', class: 'btn small', onclick: () => {
      own = !own;
      try { localStorage.setItem('sa:allanVoice', own ? 'allan' : 'yunjhe'); } catch (e) { /* 無痕模式：只有這次有效 */ }
      paint();
      if (onChange) onChange();
    } });
    const paint = () => { btn.textContent = 'Allan：' + (own ? '本人聲音' : '雲哲') + ' ⇄'; btn.title = '切換 Allan 的聲音：改用' + (own ? '雲哲（系統語音）' : '本人聲音'); };
    paint();
    return btn;
  };
  function baseUrl(courseId, who, text) {
    if (!courseId) {   /* 企業自己的文字（政策朗讀） */
      const t = (window.TENANT_VOICE || {})[App.tenantId];
      const tf = t && t[who + '|' + text];
      return tf ? 'tenants/' + App.tenantId + '/voice/' + tf : null;
    }
    const m = (window.COURSE_VOICE || {})[courseId];
    const f = m && m[who + '|' + text];
    return f ? 'courses/' + courseId.slice(0, 4) + '/' + courseId + '/voice/' + f : null;
  }

  /* 瀏覽器語音（備援）：同一個中文聲音，用音高與速度區分兩個角色 */
  const TTS = { allan: [0.85, 1.05], arale: [1.5, 1.15] };
  function browserSpeak(who, text, my) {
    if (!('speechSynthesis' in window)) return false;
    const vs = speechSynthesis.getVoices();
    const v = vs.find((x) => /zh[-_]TW/i.test(x.lang)) || vs.find((x) => /zh[-_](HK|Hant)/i.test(x.lang)) || vs.find((x) => /^zh/i.test(x.lang));
    const u = new SpeechSynthesisUtterance(text.replace(/Allan/g, '艾倫'));
    u.lang = v ? v.lang : 'zh-TW';
    if (v) u.voice = v;
    [u.pitch, u.rate] = TTS[who] || TTS.allan;
    u.onend = () => my === token && finish('onEnd');
    u.onerror = () => my === token && finish('onError');
    speechSynthesis.speak(u);
    return true;
  }

  /* 播放一句台詞。callbacks：onEnd（播完）、onStop（被中斷）、onError、onBlocked（瀏覽器不允許自動播放） */
  Voice.say = function (courseId, who, text, callbacks) {
    Voice.stop();
    cbs = callbacks || {};
    const my = ++token;
    const url = Voice.url(courseId, who, text);
    if (!url) {
      if (!browserSpeak(who, text, my)) finish('onError');
      return;
    }
    el.src = url;
    const p = el.play();
    if (p && p.catch) p.catch(() => my === token && finish('onBlocked'));
  };
  Voice.stop = function () {
    token += 1;
    if (!el.paused) el.pause();
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    finish('onStop');
  };

  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="w1" d="M16 9.5a3.5 3.5 0 0 1 0 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path class="w2" d="M18.5 7a7 7 0 0 1 0 10" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
  Voice.ICON = ICON;
  Voice.toggleButton = function () {
    const btn = h('button', { type: 'button', class: 'btn small voice-toggle', onclick: () => Voice.set(!Voice.on()) });
    const paint = (on) => {
      btn.setAttribute('aria-pressed', String(on));
      btn.innerHTML = ICON + '<span>語音' + (on ? '開' : '關') + '</span>';
      btn.classList.toggle('off', !on);
    };
    paint(Voice.on());
    listeners.add(paint);
    App.onCleanup(() => listeners.delete(paint));
    return btn;
  };
  /* 朗讀按鈕：給政策等企業自訂文字用（tenants/<企業>/voice/ 的語音檔） */
  Voice.readButton = function (who, text, label) {
    return h('button', { type: 'button', class: 'btn small', html: ICON + '<span>' + (label || '聽 Allan 朗讀') + '</span>', onclick: () => Voice.say(null, who, text, {}) });
  };
})();
