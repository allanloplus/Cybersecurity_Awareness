/**
 * 資安學堂｜紀錄後端（Google Apps Script + Google 試算表）
 * 收學員的簽到、測驗、簽收與簽署紀錄，寫進試算表的「records」工作表；管理者以金鑰讀取。
 * 部署步驟見 backend/README.md。每家企業各自部署一份，資料留在該企業自己的 Google 帳號。
 */
var ADMIN_KEY = '請改成一組長的隨機字串';   // 管理區「載入全公司紀錄」時輸入；不要寫進網站設定檔
var SHEET = 'records';
var COLS = ['id', 'ts', 'time', 'tenant', 'type', 'name', 'empId', 'dept', 'email', 'courseId', 'sessionId', 'mode', 'date', 'score', 'pass', 'attempt', 'wrong', 'doc', 'signed', 'hours', 'approver'];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET) || ss.insertSheet(SHEET);
  if (sh.getLastRow() === 0) sh.appendRow(COLS);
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
  if (p.action !== 'list') return json_({ ok: true, service: 'security-alley-records' });
  if (!p.key || p.key !== ADMIN_KEY || ADMIN_KEY.indexOf('請改成') === 0) return json_({ ok: false, error: '金鑰不正確' });
  var v = sheet_().getDataRange().getValues();
  var head = v.shift();
  var out = v.map(function (row) { var o = {}; head.forEach(function (h, i) { o[h] = row[i]; }); return o; })
    .filter(function (r) { return !p.tenant || r.tenant === p.tenant; });
  return json_({ ok: true, records: out });
}
