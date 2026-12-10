/**
 * 資安學堂｜紀錄後端（Google Apps Script + Google 試算表）
 * 收學員的簽到、測驗、簽收與簽署紀錄，寫進試算表的「records」工作表；管理者以金鑰讀取。
 * 也保存承辦人在管理區編輯的年度訓練計畫（「plans」工作表）：任何人可讀取，寫入需要金鑰。
 * 員工名冊（「roster」工作表）用來比對未完訓名單：讀取與寫入都需要金鑰；也可以直接在試算表裡維護。
 * 部署步驟見 backend/README.md。每家企業各自部署一份，資料留在該企業自己的 Google 帳號。
 */
var ADMIN_KEY = '請改成一組長的隨機字串';   // 管理區載入全公司紀錄、儲存年度計畫時輸入；不要寫進網站設定檔
var SHEET = 'records';
var COLS = ['id', 'ts', 'time', 'tenant', 'type', 'name', 'empId', 'dept', 'email', 'courseId', 'sessionId', 'mode', 'date', 'score', 'pass', 'attempt', 'wrong', 'doc', 'signed', 'hours', 'approver'];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(COLS);
  return sh;
}
var PLAN_SHEET = 'plans';
var PLAN_COLS = ['tenant', 'year', 'plan', 'updatedAt'];
function planSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(PLAN_SHEET) || ss.insertSheet(PLAN_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(PLAN_COLS);
  return sh;
}
function keyOk_(k) {
  return !!k && k === ADMIN_KEY && ADMIN_KEY.indexOf('請改成') !== 0;
}
/* 儲存或刪除一個年度的訓練計畫（需要金鑰）。plan 為 null 表示刪除 */
function writePlan_(tenant, year, plan) {
  var sh = planSheet_(), last = sh.getLastRow(), row = 0;
  if (last > 1) sh.getRange(2, 1, last - 1, 2).getValues().forEach(function (r, i) { if (String(r[0]) === tenant && String(r[1]) === year) row = i + 2; });
  if (plan === null) { if (row) sh.deleteRow(row); return; }
  var vals = [[tenant, year, JSON.stringify(plan), Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss')]];
  sh.getRange(row || last + 1, 1, 1, PLAN_COLS.length).setValues(vals);
}
var ROSTER_SHEET = 'roster';
var ROSTER_COLS = ['tenant', 'empId', 'name', 'dept', 'group', 'email'];   // group：留白＝一般員工；含「資訊」「資安」＝要上專業課程；含「新進」＝本年度新進人員
function rosterSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(ROSTER_SHEET) || ss.insertSheet(ROSTER_SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(ROSTER_COLS);
  return sh;
}
function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
/* 避免試算表把 = + - @ 開頭的文字當成公式執行 */
function safe_(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(v)) return "'" + v;
  return typeof v === 'string' ? v.slice(0, 500) : v;
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var body = JSON.parse(e.postData.contents);
    if (body.action === 'saveRoster') {   /* 以送來的名冊取代這家企業原有的名冊（需要金鑰） */
      if (!keyOk_(body.key)) return json_({ ok: false, error: '金鑰不正確' });
      var rt = String(body.tenant || '');
      if (!/^[\w-]{1,40}$/.test(rt) || !Array.isArray(body.roster) || body.roster.length > 5000) return json_({ ok: false, error: 'bad request' });
      lock.waitLock(20000);
      var rs = rosterSheet_(), all = rs.getDataRange().getValues();
      all.shift();
      var keep = all.filter(function (r) { return String(r[0]) !== rt; });
      var add = body.roster.filter(function (r) { return r && r.empId; }).map(function (r) { return [rt, safe_(String(r.empId)), safe_(r.name), safe_(r.dept), safe_(r.group), safe_(r.email)]; });
      var out = keep.concat(add);
      if (rs.getLastRow() > 1) rs.getRange(2, 1, rs.getLastRow() - 1, ROSTER_COLS.length).clearContent();
      if (out.length) rs.getRange(2, 1, out.length, ROSTER_COLS.length).setValues(out);
      return json_({ ok: true, saved: add.length });
    }
    if (body.action === 'savePlan' || body.action === 'deletePlan') {
      if (!keyOk_(body.key)) return json_({ ok: false, error: '金鑰不正確' });
      var tenant = String(body.tenant || ''), year = String(body.year || '');
      if (!/^[\w-]{1,40}$/.test(tenant) || !/^\d{4}$/.test(year)) return json_({ ok: false, error: 'bad request' });
      var plan = body.action === 'deletePlan' ? null : body.plan;
      if (plan !== null && (typeof plan !== 'object' || Array.isArray(plan) || JSON.stringify(plan).length > 45000)) return json_({ ok: false, error: '計畫內容格式不正確或太長' });
      lock.waitLock(20000);
      writePlan_(tenant, year, plan);
      return json_({ ok: true });
    }
    if (body.action !== 'append' || !Array.isArray(body.records) || body.records.length > 200) return json_({ ok: false, error: 'bad request' });
    lock.waitLock(20000);
    var sh = sheet_();
    var last = sh.getLastRow();
    var seen = {};
    if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r) { seen[r[0]] = true; });
    var rows = [];
    body.records.forEach(function (r) {
      if (!r || !r.id || seen[r.id]) return;   // 同一筆重送時略過
      seen[r.id] = true;
      r.time = Utilities.formatDate(new Date(Number(r.ts) || Date.now()), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm:ss');
      rows.push(COLS.map(function (c) { return safe_(r[c]); }));
    });
    if (rows.length) sh.getRange(sh.getLastRow() + 1, 1, rows.length, COLS.length).setValues(rows);
    return json_({ ok: true, added: rows.length });
  } catch (err) {
    return json_({ ok: false, error: String(err) });
  } finally {
    try { lock.releaseLock(); } catch (x) {}
  }
}

function doGet(e) {
  var p = e.parameter || {};
  if (p.action === 'plans') {   /* 年度計畫：公開讀取（學員的年度計畫頁要用） */
    var pv = planSheet_().getDataRange().getValues(), plans = {};
    pv.shift();
    pv.forEach(function (r) { if (String(r[0]) === String(p.tenant || '')) { try { plans[String(r[1])] = JSON.parse(r[2]); } catch (x) {} } });
    return json_({ ok: true, plans: plans });
  }
  if (p.action === 'roster') {   /* 員工名冊含個人資料：需要金鑰 */
    if (!keyOk_(p.key)) return json_({ ok: false, error: '金鑰不正確' });
    var rv = rosterSheet_().getDataRange().getValues();
    rv.shift();
    return json_({ ok: true, roster: rv.filter(function (r) { return String(r[0]) === String(p.tenant || '') && r[1] !== ''; })
      .map(function (r) { return { empId: String(r[1]), name: String(r[2]), dept: String(r[3]), group: String(r[4]), email: String(r[5]) }; }) });
  }
  if (p.action !== 'list') return json_({ ok: true, service: 'security-academy-records', version: 3 });
  if (!keyOk_(p.key)) return json_({ ok: false, error: '金鑰不正確' });
  var v = sheet_().getDataRange().getValues();
  var head = v.shift();
  var out = v.map(function (row) { var o = {}; head.forEach(function (h, i) { o[h] = row[i]; }); return o; })
    .filter(function (r) { return !p.tenant || r.tenant === p.tenant; });
  return json_({ ok: true, records: out });
}
