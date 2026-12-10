/* 簽署證明（PDF）：把「閱讀並簽署」的紀錄（守則簽收、保密切結書）做成 A4 的 PDF 檔。
   做法：用 canvas 排版（瀏覽器自己畫中文字），每頁轉成 JPEG 後包成 PDF，不需要外部函式庫與字型檔。 */
(function () {
  'use strict';
  const { h } = App;
  const W = 1240, H = 1754, M = 104;            /* A4 @150dpi */
  const INK = '#1b2340', MUTED = '#5b6480', LINE = '#c9cfdd';
  const FONT = '"Noto Sans TC", "PingFang TC", "Microsoft JhengHei", "Heiti TC", sans-serif';

  /* 需要閱讀及簽署的紀錄類別 */
  const KIND = {
    ack: { title: '閱讀簽收證明', file: '簽收證明', act: '於平台閱讀全文後，按下「我已閱讀並同意遵守」', declare: '本人已閱讀下列文件全文，瞭解其內容並同意遵守。' },
    nda: { title: '線上簽署證明', file: '簽署證明', act: '於平台逐條勾選確認、輸入姓名並手寫簽名後，按下「確認簽署」', declare: '本人已逐條閱讀並瞭解下列義務，同意遵守並完成簽署。' }
  };
  App.proofTypes = Object.keys(KIND).concat('complete');   /* complete：課程完訓證明（新進人員課程會提醒交給人資） */

  const two = (n) => String(n).padStart(2, '0');
  function fullTime(ts) {
    const d = new Date(ts), off = -d.getTimezoneOffset();
    return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()) + ' ' + two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) +
      '（UTC' + (off < 0 ? '-' : '+') + two(Math.floor(Math.abs(off) / 60)) + ':' + two(Math.abs(off) % 60) + '）';
  }
  async function sha256(text) {
    if (!(window.crypto && crypto.subtle)) return '';
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
  }
  const loadImg = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

  /* ---------- 排版 ---------- */
  function Doc(head, foot) {
    const pages = [];
    let cv, ctx, y;
    const font = (size, bold) => { ctx.font = (bold ? '700 ' : '500 ') + size + 'px ' + FONT; };
    function newPage() {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      ctx = cv.getContext('2d');
      ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'top';
      pages.push(cv);
      font(20, false); ctx.fillStyle = MUTED;
      ctx.textAlign = 'left'; ctx.fillText(head[0], M, 56);
      ctx.textAlign = 'right'; ctx.fillText(head[1], W - M, 56);
      ctx.textAlign = 'left';
      ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, 92); ctx.lineTo(W - M, 92); ctx.stroke();
      y = 124;
    }
    const room = (need) => { if (y + need > H - 136) newPage(); };
    /* 中文逐字、英數整個詞一起換行 */
    function wrap(str, maxW) {
      const out = [];
      String(str).split('\n').forEach((para) => {
        const toks = para.match(/[A-Za-z0-9@._\-/:+#%&=?]+|\s+|[^]/g) || [''];
        let line = '';
        toks.forEach((t) => {
          if (ctx.measureText(line + t).width <= maxW) { line += t; return; }
          /* 行首不放收尾標點：把它留在上一行 */
          if (/^[，。、；：！？）」』】,.;:!?)]$/.test(t) && line) { line += t; return; }
          if (line.trim()) out.push(line.replace(/\s+$/, ''));
          line = t.trim() ? t : '';
          while (ctx.measureText(line).width > maxW) {   /* 超長的英數字串硬切 */
            let n = line.length - 1;
            while (n > 1 && ctx.measureText(line.slice(0, n)).width > maxW) n -= 1;
            out.push(line.slice(0, n)); line = line.slice(n);
          }
        });
        out.push(line.replace(/\s+$/, ''));
      });
      return out;
    }
    const api = {
      gap(n) { y += n; },
      text(str, o) {
        o = Object.assign({ size: 24, bold: false, color: INK, indent: 0, lh: 1.6, after: 10, align: 'left', label: '' }, o);
        font(o.size, o.bold);
        const x = M + o.indent, lines = wrap(str, W - M - x), step = Math.round(o.size * o.lh);
        lines.forEach((ln, i) => {
          room(step);
          font(o.size, o.bold); ctx.fillStyle = o.color;
          if (i === 0 && o.label) { ctx.textAlign = 'left'; ctx.fillText(o.label, M + o.labelAt, y); }
          if (o.align === 'center') { ctx.textAlign = 'center'; ctx.fillText(ln, W / 2, y); ctx.textAlign = 'left'; } else ctx.fillText(ln, x, y);
          y += step;
        });
        y += o.after;
      },
      rule() { room(20); ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(W - M, y); ctx.stroke(); y += 18; },
      /* 欄位表：左欄名稱、右欄內容 */
      table(rows) {
        const kw = 230, size = 23, step = 34, pad = 11;
        rows.forEach(([k, v]) => {
          font(size, false);
          const lines = wrap(v || '—', W - 2 * M - kw - 2 * pad), hh = lines.length * step + 2 * pad - 6;
          room(hh);
          ctx.fillStyle = '#f1f3f9'; ctx.fillRect(M, y, kw, hh);
          ctx.strokeStyle = LINE; ctx.lineWidth = 2; ctx.strokeRect(M, y, W - 2 * M, hh);
          ctx.beginPath(); ctx.moveTo(M + kw, y); ctx.lineTo(M + kw, y + hh); ctx.stroke();
          font(size, true); ctx.fillStyle = INK; ctx.fillText(k, M + pad, y + pad);
          font(size, false);
          lines.forEach((ln, i) => ctx.fillText(ln, M + kw + pad, y + pad + i * step));
          y += hh;
        });
        y += 26;
      },
      /* 醒目的提醒框 */
      notice(title, str) {
        font(24, false);
        const lines = wrap(str, W - 2 * M - 56), hh = 62 + lines.length * 38 + 20;
        room(hh + 20);
        ctx.fillStyle = '#fff6d6'; ctx.fillRect(M, y, W - 2 * M, hh);
        ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(M, y, W - 2 * M, hh);
        font(26, true); ctx.fillStyle = INK; ctx.fillText(title, M + 28, y + 20);
        font(24, false);
        lines.forEach((ln, i) => ctx.fillText(ln, M + 28, y + 62 + i * 38));
        y += hh + 28;
      },
      heading(str) { room(90); api.text(str, { size: 27, bold: true, after: 4 }); api.rule(); },
      sign(img, name, note) {
        const bw = 470, bh = 160;
        room(bh + 70);
        ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(M, y, bw, bh);
        if (img) {
          const k = Math.min((bw - 24) / img.width, (bh - 24) / img.height);
          ctx.drawImage(img, M + (bw - img.width * k) / 2, y + (bh - img.height * k) / 2, img.width * k, img.height * k);
        } else { font(40, true); ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText(name, M + bw / 2, y + bh / 2 - 26); ctx.textAlign = 'left'; }
        font(21, false); ctx.fillStyle = MUTED;
        wrap(note, W - 2 * M - bw - 36).forEach((ln, i) => ctx.fillText(ln, M + bw + 36, y + 8 + i * 34));
        y += bh + 30;
      },
      finish() {
        pages.forEach((p, i) => {
          const c = p.getContext('2d');
          c.strokeStyle = LINE; c.lineWidth = 2; c.beginPath(); c.moveTo(M, H - 118); c.lineTo(W - M, H - 118); c.stroke();
          c.font = '500 19px ' + FONT; c.fillStyle = MUTED; c.textBaseline = 'top';
          c.textAlign = 'left'; c.fillText(foot[0], M, H - 100); c.fillText(foot[1], M, H - 70);
          c.textAlign = 'right'; c.fillText('第 ' + (i + 1) + ' / ' + pages.length + ' 頁', W - M, H - 100);
        });
        return pages;
      }
    };
    newPage();
    return api;
  }

  /* ---------- PDF：每頁一張 JPEG ---------- */
  function b64bytes(dataUrl) {
    const s = atob(dataUrl.slice(dataUrl.indexOf(',') + 1)), u = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  const utf16hex = (s) => { let o = 'FEFF'; for (let i = 0; i < s.length; i++) o += s.charCodeAt(i).toString(16).padStart(4, '0').toUpperCase(); return '<' + o + '>'; };
  function pdfDate(d) { const u = (n) => two(n); return 'D:' + d.getUTCFullYear() + u(d.getUTCMonth() + 1) + u(d.getUTCDate()) + u(d.getUTCHours()) + u(d.getUTCMinutes()) + u(d.getUTCSeconds()) + 'Z'; }
  function buildPdf(pages, meta) {
    const enc = new TextEncoder(), parts = [], offs = [];
    let len = 0;
    const put = (x) => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
    const obj = (n, body, stream) => {
      offs[n] = len;
      put(n + ' 0 obj\n' + body + '\n');
      if (stream) { put('stream\n'); put(stream); put('\nendstream\n'); }
      put('endobj\n');
    };
    put('%PDF-1.4\n%âãÏÓ\n');
    const n = pages.length, kids = pages.map((p, i) => (4 + i * 3) + ' 0 R').join(' ');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>');
    obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + kids + '] >>');
    obj(3, '<< /Title ' + utf16hex(meta.title) + ' /Author ' + utf16hex(meta.author) + ' /Subject ' + utf16hex(meta.subject) + ' /Creator ' + utf16hex('資安學堂 企業資安教育訓練平台') + ' /CreationDate (' + pdfDate(new Date()) + ') >>');
    pages.forEach((cv, i) => {
      const pg = 4 + i * 3, jpg = b64bytes(cv.toDataURL('image/jpeg', 0.9));
      const content = 'q 595.28 0 0 841.89 0 0 cm /Im0 Do Q';
      obj(pg, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 ' + (pg + 2) + ' 0 R >> >> /Contents ' + (pg + 1) + ' 0 R >>');
      obj(pg + 1, '<< /Length ' + content.length + ' >>', content);
      obj(pg + 2, '<< /Type /XObject /Subtype /Image /Width ' + cv.width + ' /Height ' + cv.height + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>', jpg);
    });
    const total = 3 + n * 3, xref = len;
    let x = 'xref\n0 ' + (total + 1) + '\n0000000000 65535 f \n';
    for (let i = 1; i <= total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    put(x + 'trailer\n<< /Size ' + (total + 1) + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + xref + '\n%%EOF\n');
    return new Blob(parts, { type: 'application/pdf' });
  }

  /* ---------- 文件內容（簽署當下所讀的全文） ---------- */
  function docOf(type) {
    const t = App.tenant;
    if (type === 'ack') {
      const r = t.rules || {};
      return { label: (r.docNo || '') + ' ' + (r.title || '') + ' ' + (r.version || ''), name: r.title || '員工資安守則',
        sections: Object.values(r.topics || {}).map((s) => ({ title: s.no + ' ' + s.title, items: s.items.map((it) => [it.no, App.fill(it.text)]) })), note: '條文以公司公告之正式文件為準。' };
    }
    const n = t.nda || {};
    return { label: (n.docNo || '') + ' ' + (n.title || '保密切結書'), name: n.title || '保密切結書',
      sections: [{ title: '立切結書人確認瞭解之義務', items: (n.points || []).map((p, i) => [String(i + 1), App.fill(p)]) }], note: n.note || '' };
  }

  /* 產生一筆紀錄的證明；回傳 { blob, name } */
  App.proofBlob = async function (rec) {
    if (rec.type === 'complete') return completeBlob(rec);
    const K = KIND[rec.type];
    if (!K) throw new Error('這類紀錄不需要簽署證明');
    const t = App.tenant, d = docOf(rec.type), me = App.me() || {};
    /* 紀錄上的文件版次與平台現行版次相同，才附上全文 */
    const same = (rec.doc || '').replace(/\s+/g, '') === d.label.replace(/\s+/g, '');
    const body = d.sections.map((s) => s.title + '\n' + s.items.map((x) => x[0] + ' ' + x[1]).join('\n')).join('\n');
    const hash = same ? await sha256(d.label + '\n' + body) : '';
    const mine = rec.empId && rec.empId === me.empId;
    const sig = rec.type === 'nda' && mine && App.store.get('ndaSig') ? await loadImg(App.store.get('ndaSig')) : null;
    if (document.fonts && document.fonts.load) await Promise.all([document.fonts.load('500 24px "Noto Sans TC"', '資安'), document.fonts.load('700 24px "Noto Sans TC"', '資安')]).catch(() => {});

    const title = d.name + ' ' + K.title;
    const doc = Doc([t.name, title], ['紀錄編號 ' + rec.id + '｜產生時間 ' + fullTime(Date.now()), '本證明由「資安學堂」企業資安教育訓練平台依線上簽署紀錄產生。']);
    doc.gap(4);
    doc.text(title, { size: 44, bold: true, align: 'center', after: 6 });
    doc.text(t.name, { size: 25, color: MUTED, align: 'center', after: 26 });
    doc.table([['文件', rec.doc || d.label], ['姓名', rec.name], ['員工編號', rec.empId], ['部門', rec.dept], ['電子信箱', rec.email],
      ['簽署時間', fullTime(rec.ts)], ['簽署方式', K.act], ['紀錄編號', rec.id]]);
    doc.heading('聲明');
    doc.text(K.declare, { after: 22 });
    doc.sign(sig, rec.name, sig ? '左為簽署人於平台手寫之簽名。\n簽署人：' + rec.name + '（' + rec.empId + '）\n簽署時間：' + fullTime(rec.ts)
      : (rec.type === 'nda' ? '手寫簽名圖檔只保存在簽署人當時使用的裝置，本份證明未能附上；以平台的簽署紀錄為憑。' : '本項為電子簽收，沒有手寫簽名；以平台的簽收紀錄為憑。') + '\n簽署人：' + rec.name + '（' + rec.empId + '）\n簽署時間：' + fullTime(rec.ts));
    doc.heading('簽署之文件內容');
    if (same) {
      doc.text(d.label, { bold: true, after: 14 });
      d.sections.forEach((s) => {
        doc.text(s.title, { size: 24, bold: true, after: 6 });
        s.items.forEach(([no, text]) => doc.text(text, { size: 22, indent: 96, label: no, labelAt: 8, after: 8 }));
        doc.gap(10);
      });
      if (hash) doc.text('內容指紋（SHA-256）：' + hash, { size: 18, color: MUTED, after: 6 });
    } else {
      doc.text('簽署時的文件為「' + (rec.doc || '') + '」，與平台現行版本「' + d.label + '」不同，故本證明不附條文；請對照當時公告之正式文件。', { after: 12 });
    }
    doc.heading('說明');
    ['本證明依簽署人在平台留下的紀錄（姓名、員工編號、時間與紀錄編號）產生，可與訓練承辦人保存的訓練紀錄核對。',
      d.note, rec.type === 'nda' ? '是否另需簽署紙本正本，依 ' + t.short + ' 的人事規定辦理。' : ''].filter(Boolean).forEach((s) => doc.text('・' + s, { size: 21, color: MUTED, after: 4 }));
    const pages = doc.finish();
    const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '');
    const dt = new Date(rec.ts);
    return { blob: buildPdf(pages, { title: title + '｜' + rec.name, author: t.name, subject: rec.doc || d.label }),
      name: [K.file, safe(d.name), safe(rec.empId), safe(rec.name), dt.getFullYear() + two(dt.getMonth() + 1) + two(dt.getDate())].join('_') + '.pdf', pages: pages.length };
  };

  /* 課程完訓證明；新進人員課程會列出守則簽收與保密切結書的狀態，並提醒交給人資 */
  async function completeBlob(rec) {
    const t = App.tenant, m = App.courseMeta(rec.courseId) || {}, T = App.TYPE[m.type] || { name: '' }, onb = m.type === 'onboarding';
    const seen = new Set(), pool = (App.proofPool || []).concat(App.records()).filter((r) => r.empId === rec.empId && !seen.has(r.id) && seen.add(r.id));
    const firstOf = (type) => pool.filter((r) => r.type === type).sort((a, b) => a.ts - b.ts)[0];
    const date = (rec.date && String(rec.date).slice(0, 10)) || '';
    if (document.fonts && document.fonts.load) await Promise.all([document.fonts.load('500 24px "Noto Sans TC"', '資安'), document.fonts.load('700 24px "Noto Sans TC"', '資安')]).catch(() => {});
    const title = (onb ? '新進人員資安課程' : '資安課程') + '完訓證明';
    const doc = Doc([t.name, title], ['紀錄編號 ' + rec.id + '｜產生時間 ' + fullTime(Date.now()), '本證明由「資安學堂」企業資安教育訓練平台依線上訓練紀錄產生。']);
    doc.gap(4);
    doc.text(title, { size: 44, bold: true, align: 'center', after: 6 });
    doc.text(t.name, { size: 25, color: MUTED, align: 'center', after: 26 });
    if (onb) doc.notice('請將本證明提供給人資單位（HR）', '本證明用來向人資單位說明：' + rec.name + ' 已完成新進人員資安課程。請將本檔案（或列印後的紙本）交給人資單位留存。');
    const rows = [['課程', (m.title || rec.courseId) + '（' + rec.courseId + '）'], ['課程類別', (m.year ? m.year + ' 年度｜' : '') + T.name + '課程'], ['訓練時數', (rec.hours || m.hours || '') + ' 小時'],
      ['姓名', rec.name], ['員工編號', rec.empId], ['部門', rec.dept], ['電子信箱', rec.email],
      ['上課日期', date ? date + (onb ? '（學員自行登記）' : '') : '—'], ['課後測驗', rec.score + ' 分（及格）'], ['完訓時間', fullTime(rec.ts)]];
    if (onb) {
      const ack = firstOf('ack'), nda = firstOf('nda');
      rows.push(['員工資安守則簽收', ack ? '已簽收｜' + fullTime(ack.ts) + (ack.doc ? '｜' + ack.doc : '') : '尚未簽收（產生本證明時查無紀錄）']);
      rows.push(['保密切結書簽署', nda ? '已簽署｜' + fullTime(nda.ts) + (nda.doc ? '｜' + nda.doc : '') : '尚未簽署（產生本證明時查無紀錄）']);
    }
    rows.push(['紀錄編號', rec.id]);
    doc.table(rows.filter((r) => r[0] !== '電子信箱' || r[1]));
    doc.heading('聲明');
    doc.text('本人已於上列上課日期完成本課程，並通過課後測驗。', { after: 22 });
    doc.sign(null, rec.name, '本項為線上訓練紀錄，沒有手寫簽名；以平台的訓練紀錄為憑。\n學員：' + rec.name + '（' + rec.empId + '）\n完訓時間：' + fullTime(rec.ts));
    if (onb) {
      doc.heading('人資單位收執');
      doc.table([['收件人／日期', ' ']]);
    }
    doc.heading('說明');
    [onb ? '上課日期由學員自行登記；完訓時間、測驗成績與紀錄編號由平台記錄，可與訓練承辦人保存的訓練紀錄核對。' : '本證明依學員在平台留下的紀錄產生，可與訓練承辦人保存的訓練紀錄核對。',
      onb ? '守則簽收與保密切結書另有各自的簽署證明（PDF），可於平台下載。' : ''].filter(Boolean).forEach((s) => doc.text('・' + s, { size: 21, color: MUTED, after: 4 }));
    const pages = doc.finish();
    const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '');
    return { blob: buildPdf(pages, { title: title + '｜' + rec.name, author: t.name, subject: m.title || rec.courseId }),
      name: ['完訓證明', safe(rec.courseId), safe(rec.empId), safe(rec.name), (date || App.ymd(new Date(rec.ts))).replace(/-/g, '')].join('_') + '.pdf', pages: pages.length };
  }

  App.downloadProof = async function (rec) {
    try {
      const out = await App.proofBlob(rec);
      const a = h('a', { href: URL.createObjectURL(out.blob), download: out.name });
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      App.toast('已產生 ' + out.name);
    } catch (e) { App.toast('產生 PDF 失敗：' + e.message, 'err'); }
  };
  /* 下載按鈕 */
  App.proofButton = function (rec, label, cls) {
    const btn = h('button', { type: 'button', class: cls || 'btn small', onclick: async () => { btn.disabled = true; await App.downloadProof(rec); btn.disabled = false; } }, label || '📄 下載證明（PDF）');
    return btn;
  };
})();
