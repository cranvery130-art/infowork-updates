// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/**
 * 정보업무 프로그램 · 구글 공유판 (Google Apps Script)
 * ------------------------------------------------------------
 * - 웹 앱 배포: "다음 사용자 인증정보로 실행 = 웹 앱에 액세스하는 사용자", "액세스 권한 = Google 계정이 있는 모든 사용자"
 * - 공유 대장 하나 = 구글 시트 하나. 그 시트의 "편집자"인 사람만 그 대장을 열고 고칠 수 있어요.
 *   (스크립트가 접속한 사람 계정으로 실행되니까, 시트 권한이 없으면 구글이 막아요.)
 * - 권한 주기·회수와 설정 바꾸기는 관리자(setup을 실행한 사람)만 할 수 있어요.
 * - 처음 한 번: 편집기에서 setup 함수를 실행해요.
 */

var APP_TITLE = '정보업무 프로그램';
var DATA_SHEET = '기록';
var JSON_MARK = 'json:';

function props_() { return PropertiesService.getScriptProperties(); }
function me_() { return String(Session.getActiveUser().getEmail() || '').toLowerCase(); }
function owner_() { return String(props_().getProperty('OWNER') || '').toLowerCase(); }
function isOwner_() { var m = me_(); return !!m && m === owner_(); }
function cfg_() {
  var t = props_().getProperty('CFG');
  var c = t ? JSON.parse(t) : {};
  c.ledgers = c.ledgers || {};
  c.settings = c.settings || {};
  return c;
}
function saveCfg_(c) { props_().setProperty('CFG', JSON.stringify(c)); }
function needOwner_() { if (!isOwner_()) throw new Error('관리자만 할 수 있어요.'); }

/** 처음 한 번 편집기에서 실행해요. 실행한 계정이 관리자가 돼요. */
function setup() {
  var m = me_();
  if (!m) throw new Error('계정 이메일을 확인할 수 없어요. 권한 허용 후 다시 실행해 주세요.');
  var cur = owner_();
  if (cur && cur !== m) throw new Error('이미 다른 관리자(' + cur + ')가 정해져 있어요.');
  props_().setProperty('OWNER', m);
  if (!props_().getProperty('CFG')) saveCfg_({ ledgers: {}, settings: {} });
  Logger.log('관리자: ' + m + ' · 이제 "배포 > 새 배포 > 웹 앱"으로 배포해요.');
}

function doGet(e) {
  var t = HtmlService.createTemplateFromFile('Index');
  t.ledger = String((e && e.parameter && e.parameter.ledger) || '').replace(/[^a-z0-9_]/gi, '');
  return t.evaluate()
    .setTitle(APP_TITLE)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function webUrl_() {
  try { return ScriptApp.getService().getUrl() || ''; } catch (e) { return ''; }
}

// ------------------------------------------------------------------ 시트 읽기·쓰기
function sheetOf_(ss) {
  var sh = ss.getSheetByName(DATA_SHEET);
  if (!sh) sh = ss.insertSheet(DATA_SHEET);
  return sh;
}
function enc_(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') return JSON_MARK + JSON.stringify(v);
  return String(v);
}
function dec_(v) {
  if (v === '' || v === null || v === undefined) return undefined;
  var s = String(v);
  if (s.indexOf(JSON_MARK) === 0) { try { return JSON.parse(s.slice(JSON_MARK.length)); } catch (e) { return s; } }
  return s;
}
/** 1행: 칸 이름(사람이 읽는 것), 2행: 키, 3행부터 기록 */
function readRows_(ss) {
  var sh = sheetOf_(ss);
  var last = sh.getLastRow(), lc = sh.getLastColumn();
  if (last < 2 || lc < 1) return { keys: [], labels: [], rows: [] };
  var head = sh.getRange(1, 1, 2, lc).getDisplayValues();
  var labels = head[0], keys = head[1];
  var rows = [];
  if (last >= 3) {
    var vals = sh.getRange(3, 1, last - 2, lc).getDisplayValues();
    for (var i = 0; i < vals.length; i++) {
      var r = {};
      for (var j = 0; j < keys.length; j++) { if (keys[j]) { var d = dec_(vals[i][j]); if (d !== undefined) r[keys[j]] = d; } }
      if (r.id) rows.push(r);
    }
  }
  return { keys: keys, labels: labels, rows: rows };
}
function writeRows_(ss, keys, labels, rows) {
  var sh = sheetOf_(ss);
  sh.clearContents();
  var n = keys.length;
  var data = [labels, keys];
  for (var i = 0; i < rows.length; i++) {
    var line = [];
    for (var j = 0; j < n; j++) line.push(enc_(rows[i][keys[j]]));
    data.push(line);
  }
  var rng = sh.getRange(1, 1, data.length, n);
  rng.setNumberFormat('@'); // 글자 그대로 (날짜·숫자로 바뀌지 않게)
  rng.setValues(data);
  sh.setFrozenRows(2);
  sh.getRange(1, 1, 1, n).setFontWeight('bold').setBackground('#eeeeee');
  sh.getRange(2, 1, 1, n).setFontColor('#999999').setFontSize(8);
}

// ------------------------------------------------------------------ 화면에서 부르는 함수
/** 접속한 사람이 열 수 있는 대장과 기록을 모두 보내요. */
function getState() {
  var m = me_(), own = isOwner_(), c = cfg_();
  var h = handover_();
  var st = { me: m, isOwner: own, owner: owner_(), ownerSet: !!owner_(), settings: c.settings, ledgers: {}, access: {}, share: {}, webUrl: webUrl_() || c.settings.webUrl || '',
    handover: h && (own || h.to === m) ? { to: h.to, from: h.from, at: h.at } : null, history: own ? history_() : [] };
  for (var id in c.ledgers) {
    var fid = c.ledgers[id];
    try {
      var ss = SpreadsheetApp.openById(fid);
      var editors = [];
      try { editors = ss.getEditors().map(function (u) { return String(u.getEmail()).toLowerCase(); }); } catch (e) { editors = []; }
      var canEdit = own || editors.indexOf(m) >= 0;
      if (!canEdit) continue; // 보기 권한만 있으면 프로그램에서는 열지 않아요
      st.ledgers[id] = readRows_(ss).rows;
      st.access[id] = 'edit';
      if (own) st.share[id] = { fileId: fid, url: ss.getUrl(), editors: editors.filter(function (e) { return e !== m; }) };
    } catch (e) {
      if (own) st.share[id] = { fileId: fid, error: String(e.message || e) };
      // 권한이 없으면 구글이 여기서 막아요. 이 사람에게는 보이지 않아요.
    }
  }
  return st;
}

/** 바뀐 줄만 합쳐서 저장해요(동시에 두 사람이 고쳐도 서로 지우지 않게). */
function saveRows(id, keys, labels, upserts, deletes) {
  var c = cfg_();
  var fid = c.ledgers[id];
  if (!fid) throw new Error('공유 대장이 아니에요: ' + id);
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = SpreadsheetApp.openById(fid); // 권한 없으면 여기서 막혀요
    if (!isOwner_()) {
      var eds = ss.getEditors().map(function (u) { return String(u.getEmail()).toLowerCase(); });
      if (eds.indexOf(me_()) < 0) throw new Error('이 대장을 고칠 권한이 없어요.');
    }
    upserts = upserts || []; deletes = deletes || [];
    if (upserts.length > 1000 || deletes.length > 1000) throw new Error('한 번에 1,000줄까지만 저장할 수 있어요.');
    var KEY_RE = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;
    upserts.forEach(function (r) {
      if (!r || typeof r !== 'object' || !/^[A-Za-z0-9_-]{1,64}$/.test(String(r.id || ''))) throw new Error('기록 번호가 올바르지 않아요.');
      Object.keys(r).forEach(function (k) {
        if (!KEY_RE.test(k)) throw new Error('알 수 없는 칸이에요: ' + k);
        if (enc_(r[k]).length > 20000) throw new Error('한 칸에 너무 긴 내용이 있어요.');
      });
    });
    var cur = readRows_(ss);
    var K = cur.keys.length ? cur.keys.slice() : [], L = cur.labels.length ? cur.labels.slice() : [];
    // 칸 구성은 관리자만 늘릴 수 있어요. 권한 받은 사람이 보낸 새 칸은 저장하지 않아요.
    var canAddCols = isOwner_() || !K.length;
    var addCol = function (k, label) { if (K.indexOf(k) >= 0) return; if (!canAddCols || !KEY_RE.test(k)) return; K.push(k); L.push(String(label || k).slice(0, 100)); };
    for (var i = 0; i < (keys || []).length; i++) addCol(String(keys[i]), labels && labels[i]);
    upserts.forEach(function (r) { Object.keys(r).forEach(function (k) { addCol(k, k); }); });
    if (!canAddCols) upserts = upserts.map(function (r) { var o = {}; K.forEach(function (k) { if (r[k] !== undefined) o[k] = r[k]; }); return o; });
    var byId = {}, order = [];
    cur.rows.forEach(function (r) { byId[r.id] = r; order.push(r.id); });
    deletes.forEach(function (rid) { delete byId[rid]; });
    upserts.forEach(function (r) {
      var old = byId[r.id];
      if (old && old.updatedAt && r.updatedAt && String(old.updatedAt) > String(r.updatedAt)) return; // 더 최근 것이 이미 있으면 그대로
      if (!old) order.push(r.id);
      byId[r.id] = r;
    });
    var rows = order.filter(function (x, i) { return byId[x] && order.indexOf(x) === i; }).map(function (x) { return byId[x]; });
    writeRows_(ss, K, L, rows);
    return { ok: true, rows: rows, by: me_(), at: new Date().toISOString() };
  } finally {
    lock.releaseLock();
  }
}

// ------------------------------------------------------------------ 관리자 전용
/** 대장을 공유 대장으로 만들어요(구글 시트 하나를 새로 만들어요). */
function createLedger(id, title, keys, labels, rows) {
  needOwner_();
  var c = cfg_();
  if (c.ledgers[id]) return getState();
  var ss = SpreadsheetApp.create('[정보업무] ' + title);
  var first = ss.getSheets()[0];
  first.setName(DATA_SHEET);
  writeRows_(ss, keys, labels, rows || []);
  c.ledgers[id] = ss.getId();
  saveCfg_(c);
  return getState();
}
function grant(id, email) {
  needOwner_();
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('구글 계정 주소가 맞는지 봐 주세요.');
  var fid = cfg_().ledgers[id];
  if (!fid) throw new Error('먼저 공유 대장으로 만들어요.');
  SpreadsheetApp.openById(fid).addEditor(email);
  return getState();
}
function revoke(id, email) {
  needOwner_();
  email = String(email || '').trim().toLowerCase();
  var fid = cfg_().ledgers[id];
  if (!fid) throw new Error('공유 대장이 아니에요.');
  var ss = SpreadsheetApp.openById(fid);
  try { ss.removeEditor(email); } catch (e) {}
  try { ss.removeViewer(email); } catch (e) {}
  return getState();
}
function saveSettings(settings) {
  needOwner_();
  var c = cfg_();
  c.settings = settings || {};
  saveCfg_(c);
  return true;
}
/** 공유를 그만둬요. 시트는 지우지 않고 목록에서만 빼요(기록은 시트에 남아요). */
function unlinkLedger(id) {
  needOwner_();
  var c = cfg_();
  delete c.ledgers[id];
  saveCfg_(c);
  return getState();
}

// ------------------------------------------------------------------ 담당자 인계 (관리자 구글 계정 바꾸기)
/*
 * 1) 지금 관리자가 새 담당자 구글 주소를 적어 "인계 시작" → 새 담당자가 모든 공유 대장 시트의 편집자가 되고, 인계 대기 상태가 돼요.
 * 2) 새 담당자가 같은 공유판 주소로 들어와 "인계 받기" → 관리자가 새 담당자로 바뀌어요.
 *    "시트를 내 드라이브로 옮기기"를 고르면 대장 시트를 새 담당자 드라이브에 복사해서 그 사본을 쓰고,
 *    권한을 받았던 선생님들도 새 사본에 그대로 다시 넣어요. 옛 시트는 이전 담당자 드라이브에 보관본으로 남아요.
 * 3) 인계가 끝나면 이전 관리자는 관리 권한이 없어요(옮기기를 골랐다면 새 시트에도 권한이 없어요).
 */
function handover_() { var t = props_().getProperty('HANDOVER'); return t ? JSON.parse(t) : null; }
function history_() { var t = props_().getProperty('HISTORY'); return t ? JSON.parse(t) : []; }

function startHandover(email) {
  needOwner_();
  email = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('새 담당자 구글 계정 주소가 맞는지 봐 주세요.');
  if (email === me_()) throw new Error('지금 관리자와 같은 주소예요.');
  var c = cfg_(), added = [];
  for (var id in c.ledgers) {
    var ss = SpreadsheetApp.openById(c.ledgers[id]);
    var eds = ss.getEditors().map(function (u) { return String(u.getEmail()).toLowerCase(); });
    if (eds.indexOf(email) < 0) { ss.addEditor(email); added.push(id); }
  }
  props_().setProperty('HANDOVER', JSON.stringify({ to: email, from: me_(), at: new Date().toISOString(), added: added }));
  return getState();
}

function cancelHandover() {
  needOwner_();
  var h = handover_();
  if (h) {
    var c = cfg_();
    (h.added || []).forEach(function (id) { try { SpreadsheetApp.openById(c.ledgers[id]).removeEditor(h.to); } catch (e) {} });
  }
  props_().deleteProperty('HANDOVER');
  return getState();
}

function acceptHandover(moveSheets) {
  var h = handover_();
  var m = me_();
  if (!h || h.to !== m) throw new Error('이 계정으로 받을 인계가 없어요.');
  var c = cfg_(), moved = [];
  if (moveSheets) {
    for (var id in c.ledgers) {
      var old = SpreadsheetApp.openById(c.ledgers[id]);
      var keep = old.getEditors().map(function (u) { return String(u.getEmail()).toLowerCase(); })
        .filter(function (e) { return e !== m && e !== h.from; });
      var copy = old.copy(old.getName()); // 새 담당자 드라이브에 사본이 생겨요
      keep.forEach(function (e) { try { copy.addEditor(e); } catch (err) {} });
      c.ledgers[id] = copy.getId();
      moved.push(id);
    }
    saveCfg_(c);
  }
  props_().setProperty('OWNER', m);
  props_().deleteProperty('HANDOVER');
  var hist = history_();
  hist.push({ from: h.from, to: m, at: new Date().toISOString(), moved: moved.length });
  props_().setProperty('HISTORY', JSON.stringify(hist.slice(-20)));
  return getState();
}
