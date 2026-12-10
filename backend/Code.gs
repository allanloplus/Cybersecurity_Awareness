/**
 * 資安學堂｜紀錄後端（Google Apps Script + Google 試算表）第 7 版
 *
 * - records 工作表：簽到、測驗、簽收、簽署、完訓與瀏覽紀錄。員工登入後送出的紀錄標為 employee（姓名與部門以名冊為準）；
 *   沒登入的是 guest（訪客），只會有瀏覽紀錄，不列入員工統計。每筆都帶連線 IP 與地區（由瀏覽器查詢後回報）。
 * - roster 工作表：員工名冊。由承辦人在管理區批次上傳；讀寫都需要金鑰。員工以名冊上的員工代號登入，不需要密碼。
 * - plans 工作表：年度訓練計畫。任何人可讀取，寫入需要金鑰。
 * - docs 工作表也保存各課程的應訓名單（target:<課程代號>），這部分含員工代號，讀寫都需要金鑰。
 * - docs 工作表：承辦人在管理區設定的資訊安全政策與員工資安守則。任何人可讀取，寫入需要金鑰；沒有設定時網站用預設內容。
 *
 * 部署步驟見 backend/README.md。每家企業各自部署一份，資料留在該企業自己的 Google 帳號。
 */
var ADMIN_KEY = '請改成一組長的隨機字串';   // 管理區載入紀錄、上傳名冊、儲存年度計畫時輸入；不要寫進網站設定檔
var VERSION = 7;
var SHEET = 'records';
var COLS = ['id', 'ts', 'time', 'tenant', 'type', 'name', 'empId', 'dept', 'email', 'courseId', 'sessionId', 'mode', 'date', 'score', 'pass', 'attempt', 'wrong', 'doc', 'signed', 'hours', 'approver',
  'role', 'unit', 'ip', 'region'];
var PLAN_SHEET = 'plans';
var PLAN_COLS = ['tenant', 'year', 'plan', 'updatedAt'];
var DOC_SHEET = 'docs';
var DOC_COLS = ['tenant', 'name', 'json', 'updatedAt'];
var ROSTER_SHEET = 'roster';
var ROSTER_COLS = ['tenant', 'empId', 'name', 'dept', 'group', 'email', 'updatedAt'];   // group：留白＝一般員工；含「資訊」「資安」＝要上專業課程；含「新進」＝本年度新進人員
var SESSION_HOURS = 12;        // 登入後多久要重新登入
var GUEST_TYPES = { view: true };   // 訪客只能留下瀏覽紀錄

/* 取得工作表；沒有就建立。標題列比程式的欄位少時（舊版建立的），補上新欄位 */
function table_(name, cols) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) sh.appendRow(cols);
  else if (sh.getLastColumn() < cols.length) sh.getRange(1, 1, 1, cols.length).setValues([cols]);
  return sh;
}
function sheet_() { return table_(SHEET, COLS); }
function planSheet_() { return table_(PLAN_SHEET, PLAN_COLS); }
function docSheet_() { return table_(DOC_SHEET, DOC_COLS); }
function rosterSheet_() { return table_(ROSTER_SHEET, ROSTER_COLS); }

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
/* 避免試算表把 = + - @ 開頭的文字當成公式執行 */
function safe_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return typeof v === 'string' ? v.slice(0, 500) : v;
}
function keyOk_(k) {
  return !!k && k === ADMIN_KEY && ADMIN_KEY.indexOf('請改成') !== 0;
}
function hex_(bytes) {
  return bytes.map(function (b) { return ('0' + ((b + 256) % 256).toString(16)).slice(-2); }).join('');
}
function nid_(s) { return String(s === undefined || s === null ? '' : s).trim().toUpperCase(); }

/* ---------- 員工名冊 ---------- */
function rosterRows_(tenant) {
  var v = rosterSheet_().getDataRange().getValues();
  v.shift();
  return v.filter(function (r) { return String(r[0]) === tenant && r[1] !== ''; });
}
function findMember_(tenant, empId) {
  var id = nid_(empId), rows = rosterRows_(tenant);
  for (var i = 0; i < rows.length; i++) if (nid_(rows[i][1]) === id) return { empId: nid_(rows[i][1]), name: String(rows[i][2]), dept: String(rows[i][3]), group: String(rows[i][4]), email: String(rows[i][5]) };
  return null;
}
/* 這位員工在「有指定應訓名單」的課程裡是否應訓：{ 課程代號: true／false }；沒指定名單的課程不列出，由網站依類別判斷 */
function assigned_(tenant, empId) {
  var v = docSheet_().getDataRange().getValues(), out = {};
  v.shift();
  v.forEach(function (r) { if (String(r[0]) === tenant && /^target:/.test(String(r[1]))) { try { out[String(r[1]).slice(7)] = (JSON.parse(r[2]).ids || []).map(nid_).indexOf(empId) >= 0; } catch (x) {} } });
  return out;
}
function publicMember_(m) { return { empId: m.empId, name: m.name, dept: m.dept, group: m.group, email: m.email }; }

/* ---------- 登入憑證：empId 與到期時間，用金鑰簽章；改 ADMIN_KEY 會讓所有人重新登入 ---------- */
function sign_(text) {
  return hex_(Utilities.computeHmacSha256Signature(text, 'session|' + ADMIN_KEY));
}
function makeToken_(tenant, empId) {
  var exp = Date.now() + SESSION_HOURS * 3600 * 1000, body = encodeURIComponent(tenant) + '.' + encodeURIComponent(empId) + '.' + exp;
  return { token: body + '.' + sign_(body), exp: exp };
}
/* 回傳登入中的員工（名冊上已不存在的人視為未登入） */
function whoIs_(tenant, token) {
  if (!token || typeof token !== 'string') return null;
  var p = token.split('.');
  if (p.length !== 4 || sign_(p[0] + '.' + p[1] + '.' + p[2]) !== p[3]) return null;
  if (decodeURIComponent(p[0]) !== tenant || Number(p[2]) < Date.now()) return null;
  return findMember_(tenant, decodeURIComponent(p[1]));
}
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse(e.postData.contents);
    var tenant = String(body.tenant || '');
    if (body.action !== 'append' && !/^[\w-]{1,40}$/.test(tenant)) return json_({ ok: false, error: 'bad request' });

    /* 員工登入 */
    if (body.action === 'login') {
      var m = findMember_(tenant, body.empId);
      if (!m) return json_({ ok: false, error: '名單上找不到這個員工代號，請確認後再試，或洽訓練承辦人' });
      var t = makeToken_(tenant, m.empId);
      return json_({ ok: true, me: publicMember_(m), token: t.token, exp: t.exp, assigned: assigned_(tenant, m.empId) });
    }
    /* 員工讀取自己的紀錄（換裝置時還原進度） */
    if (body.action === 'my') {
      var who = whoIs_(tenant, body.token);
      if (!who) return json_({ ok: false, error: '登入已過期，請重新登入' });
      var v = sheet_().getDataRange().getValues(), head = v.shift();
      var mine = v.map(function (row) { var o = {}; head.forEach(function (h, i) { o[h] = row[i]; }); return o; })
        .filter(function (r) { return r.tenant === tenant && r.role === 'employee' && nid_(r.empId) === who.empId; });
      return json_({ ok: true, me: publicMember_(who), records: mine, assigned: assigned_(tenant, who.empId) });
    }
    /* 承辦人批次上傳名冊：以送來的名單取代這家企業原有的名冊 */
    if (body.action === 'saveRoster') {
      if (!keyOk_(body.key)) return json_({ ok: false, error: '金鑰不正確' });
      if (!Array.isArray(body.roster) || body.roster.length > 5000) return json_({ ok: false, error: 'bad request' });
      lock.waitLock(20000);
      var rs = rosterSheet_(), all = rs.getDataRange().getValues();
      all.shift();
      var keep = all.filter(function (r) { return String(r[0]) !== tenant && r[1] !== ''; }).map(function (r) { return r.slice(0, ROSTER_COLS.length); });
      var seen = {}, add = [];
      body.roster.forEach(function (r) {
        var id = nid_(r && r.empId);
        if (!id || seen[id]) return;
        seen[id] = true;
        add.push([tenant, id, safe_(String(r.name || '')), safe_(String(r.dept || '')), safe_(String(r.group || '')), safe_(String(r.email || '')), stamp_()]);
      });
      var out = keep.concat(add);
      if (rs.getLastRow() > 1) rs.getRange(2, 1, rs.getLastRow() - 1, Math.max(rs.getLastColumn(), ROSTER_COLS.length)).clearContent();
      if (out.length) rs.getRange(2, 1, out.length, ROSTER_COLS.length).setValues(out);
      return json_({ ok: true, saved: add.length, version: VERSION });
    }
    /* 政策與守則：doc 為 null 表示刪除（恢復預設內容） */
    if (body.action === 'saveDoc') {
      if (!keyOk_(body.key)) return json_({ ok: false, error: '金鑰不正確' });
      var dn = String(body.name || ''), doc = body.doc === undefined ? null : body.doc;
      if (dn !== 'policy' && !/^target:[\w-]{1,40}$/.test(dn)) return json_({ ok: false, error: 'bad request' });
      if (doc !== null && (typeof doc !== 'object' || Array.isArray(doc) || JSON.stringify(doc).length > 45000)) return json_({ ok: false, error: '內容格式不正確或太長（上限約 4 萬 5 千字）' });
      lock.waitLock(20000);
      var ds = docSheet_(), dl = ds.getLastRow(), dr = 0;
      if (dl > 1) ds.getRange(2, 1, dl - 1, 2).getValues().forEach(function (r, i) { if (String(r[0]) === tenant && String(r[1]) === dn) dr = i + 2; });
      if (doc === null) { if (dr) ds.deleteRow(dr); }
      else ds.getRange(dr || dl + 1, 1, 1, DOC_COLS.length).setValues([[tenant, dn, JSON.stringify(doc), stamp_()]]);
      return json_({ ok: true, version: VERSION });
    }
    /* 年度計畫 */
    if (body.action === 'savePlan' || body.action === 'deletePlan') {
      if (!keyOk_(body.key)) return json_({ ok: false, error: '金鑰不正確' });
      var year = String(body.year || '');
      if (!/^\d{4}$/.test(year)) return json_({ ok: false, error: 'bad request' });
      var plan = body.action === 'deletePlan' ? null : body.plan;
      if (plan !== null && (typeof plan !== 'object' || Array.isArray(plan) || JSON.stringify(plan).length > 45000)) return json_({ ok: false, error: '計畫內容格式不正確或太長' });
      lock.waitLock(20000);
      writePlan_(tenant, year, plan);
      return json_({ ok: true });
    }

    /* 寫入紀錄：有登入憑證的是員工紀錄（身分以名冊為準）；沒有的是訪客，只收瀏覽紀錄 */
    if (body.action !== 'append' || !Array.isArray(body.records) || body.records.length > 200) return json_({ ok: false, error: 'bad request' });
    var emp = body.token ? whoIs_(tenant, body.token) : null;
    if (body.token && !emp) return json_({ ok: false, error: '登入已過期，請重新登入', expired: true });
    lock.waitLock(20000);
    var sh = sheet_();
    var last = sh.getLastRow();
    var seenId = {};
    if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { seenId[r[0]] = true; });
    var rows = [], skipped = [];
    body.records.forEach(function (r) {
      if (!r || !r.id) return;
      if (seenId[r.id]) return;   // 同一筆重送時略過
      /* 名冊上有人（已啟用登入）時，沒登入的人只能留下瀏覽紀錄 */
      if (!emp && rosterOn_(String(r.tenant || tenant)) && !GUEST_TYPES[r.type]) { skipped.push(r.id); return; }
      seenId[r.id] = true;
      if (emp) { r.tenant = tenant; r.empId = emp.empId; r.name = emp.name; r.dept = emp.dept; r.email = emp.email; r.role = 'employee'; }
      else if (rosterOn_(String(r.tenant || tenant))) { r.role = 'guest'; r.empId = ''; r.name = ''; r.dept = ''; r.email = ''; }
      else r.role = '';   // 還沒上傳名冊的企業：沿用自行填寫姓名與員工編號的舊模式
      r.time = Utilities.formatDate(new Date(Number(r.ts) || Date.now()), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
      rows.push(COLS.map(function (c) { return safe_(r[c]); }));
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, COLS.length).setValues(rows);
    return json_({ ok: true, added: rows.length, skipped: skipped });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}
function stamp_() { return Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss'); }
var rosterOnCache_ = {};
function rosterOn_(tenant) {
  if (rosterOnCache_[tenant] === undefined) rosterOnCache_[tenant] = rosterRows_(tenant).length > 0;
  return rosterOnCache_[tenant];
}
/* 儲存或刪除一個年度的訓練計畫。plan 為 null 表示刪除 */
function writePlan_(tenant, year, plan) {
  var sh = planSheet_(), last = sh.getLastRow(), row = 0;
  if (last > 1) sh.getRange(2, 1, last - 1, 2).getValues().forEach(function (r, i) { if (String(r[0]) === tenant && String(r[1]) === year) row = i + 2; });
  if (plan === null) { if (row) sh.deleteRow(row); return; }
  sh.getRange(row || last + 1, 1, 1, PLAN_COLS.length).setValues([[tenant, year, JSON.stringify(plan), stamp_()]]);
}

function doGet(e) {
  var p = e.parameter || {}, tenant = String(p.tenant || '');
  if (p.action === 'plans') {   /* 年度計畫：公開讀取。同時告訴網站後端版本，以及這家企業是否已啟用員工登入（名冊上有人） */
    var pv = planSheet_().getDataRange().getValues(), plans = {};
    pv.shift();
    pv.forEach(function (r) { if (String(r[0]) === tenant) { try { plans[String(r[1])] = JSON.parse(r[2]); } catch (x) {} } });
    var dv = docSheet_().getDataRange().getValues(), docs = {};
    dv.shift();
    dv.forEach(function (r) { if (String(r[0]) === tenant && String(r[1]) === 'policy') { try { docs.policy = JSON.parse(r[2]); } catch (x) {} } });   /* 應訓名單（target:…）不公開 */
    return json_({ ok: true, plans: plans, docs: docs, version: VERSION, auth: rosterOn_(tenant) });
  }
  if (p.action === 'roster') {   /* 員工名冊含個人資料：需要金鑰 */
    if (!keyOk_(p.key)) return json_({ ok: false, error: '金鑰不正確' });
    var tv = docSheet_().getDataRange().getValues(), targets = {};
    tv.shift();
    tv.forEach(function (r) { if (String(r[0]) === tenant && /^target:/.test(String(r[1]))) { try { targets[String(r[1]).slice(7)] = JSON.parse(r[2]).ids || []; } catch (x) {} } });
    return json_({ ok: true, version: VERSION, targets: targets, roster: rosterRows_(tenant).map(function (r) { return { empId: nid_(r[1]), name: String(r[2]), dept: String(r[3]), group: String(r[4]), email: String(r[5]) }; }) });
  }
  if (p.action !== 'list') return json_({ ok: true, service: 'security-academy-records', version: VERSION });
  if (!keyOk_(p.key)) return json_({ ok: false, error: '金鑰不正確' });
  var v = sheet_().getDataRange().getValues();
  var head = v.shift();
  var out = v.map(function (row) { var o = {}; head.forEach(function (h, i) { o[h] = row[i]; }); return o; })
    .filter(function (r) { return !tenant || r.tenant === tenant; });
  return json_({ ok: true, records: out, version: VERSION });
}
