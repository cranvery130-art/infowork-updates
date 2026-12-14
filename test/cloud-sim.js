// 구글 Apps Script를 흉내 낸 환경에서 공유판을 시험해요 (권한 있는 사람·없는 사람·회수 후).
const fs = require('fs');
const vm = require('vm');
const { chromium } = require('playwright');

// ---------------- 가짜 구글
let CUR = '';
const props = {};
const files = {};
let seq = 0;
function makeRange(sh, r, c, nr, nc) {
  return {
    getDisplayValues() { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push(((sh.cells[r - 1 + i] || [])[c - 1 + j]) ?? ''); out.push(row); } return out; },
    setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { (sh.cells[r - 1 + i] = sh.cells[r - 1 + i] || [])[c - 1 + j] = String(x); })); return this; },
    setNumberFormat() { return this; }, setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; }, setFontSize() { return this; },
  };
}
function makeSheet(name) {
  const sh = { name, cells: [] };
  Object.assign(sh, {
    setName(n) { sh.name = n; return sh; },
    getLastRow() { return sh.cells.length; },
    getLastColumn() { return Math.max(0, ...sh.cells.map((r) => (r || []).length)); },
    getRange(r, c, nr, nc) { return makeRange(sh, r, c, nr, nc); },
    clearContents() { sh.cells = []; return sh; },
    setFrozenRows() {},
  });
  return sh;
}
function access(f) { if (CUR !== f.owner && !f.editors.has(CUR)) throw new Error('Exception: You do not have permission to access the requested document.'); }
const SpreadsheetApp = {
  create(name) { const id = 'ss' + (++seq); files[id] = { id, name, owner: CUR, editors: new Set(), sheets: [makeSheet('Sheet1')] }; return wrap(files[id]); },
  openById(id) { const f = files[id]; if (!f) throw new Error('not found'); access(f); return wrap(f); },
};
function wrap(f) {
  return {
    getName: () => f.name,
    copy: (name) => { const id = 'ss' + (++seq); files[id] = { id, name, owner: CUR, editors: new Set(), sheets: f.sheets.map((sh) => { const n = makeSheet(sh.name); n.cells = JSON.parse(JSON.stringify(sh.cells)); return n; }) }; return wrap(files[id]); },
    getId: () => f.id, getUrl: () => 'https://docs.google.com/spreadsheets/d/' + f.id,
    getSheets: () => f.sheets, getSheetByName: (n) => f.sheets.find((s) => s.name === n) || null,
    insertSheet: (n) => { const s = makeSheet(n); f.sheets.push(s); return s; },
    getEditors: () => [f.owner, ...f.editors].map((e) => ({ getEmail: () => e })),
    addEditor: (e) => { if (CUR !== f.owner) throw new Error('no'); f.editors.add(e); },
    removeEditor: (e) => { if (CUR !== f.owner) throw new Error('no'); f.editors.delete(e); },
    removeViewer: () => {},
  };
}
const ctx = {
  console,
  Session: { getActiveUser: () => ({ getEmail: () => CUR }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: (k) => props[k] ?? null, setProperty: (k, v) => { props[k] = v; }, deleteProperty: (k) => { delete props[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  SpreadsheetApp,
  ScriptApp: { getService: () => ({ getUrl: () => 'https://script.google.com/macros/s/TEST/exec' }) },
  Logger: { log: (m) => console.log('[Logger]', m) },
  HtmlService: {},
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync('dist/cloud/Code.gs', 'utf8'), ctx);
function gas(user, fn, args) { CUR = user; return JSON.parse(JSON.stringify(ctx[fn](...args) ?? null)); }

// ---------------- 브라우저
const TPL = fs.readFileSync('dist/cloud/Index.html', 'utf8').replace('<script src="https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"></script>', '<script src="file:///home/user/info-app/renderer/vendor/exceljs.min.js"></script>');
const pageFor = (ledger) => TPL.replace('<?!= JSON.stringify(ledger) ?>', JSON.stringify(ledger));
const OUT = 'test/cloud/';
(async () => {
  CUR = 'owner@school.kr'; ctx.setup();
  const b = await chromium.launch();
  const errs = [];
  async function open(user, ledger) {
    const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
    p.on('pageerror', (e) => errs.push(user + ': ' + e.message));
    await p.exposeFunction('__gas', (fn, args) => { try { return { ok: gas(user, fn, args) }; } catch (e) { return { err: e.message }; } });
    await p.addInitScript(() => { try { localStorage.setItem('infowork-guide-hidden', '1'); } catch (e) {} });
    await p.addInitScript(() => {
      function runner() {
        const h = { ok: () => {}, fail: () => {} };
        const proxy = new Proxy({}, { get(_, name) {
          if (name === 'withSuccessHandler') return (f) => { h.ok = f; return proxy; };
          if (name === 'withFailureHandler') return (f) => { h.fail = f; return proxy; };
          return (...args) => { window.__gas(name, args).then((r) => (r.err ? h.fail(new Error(r.err)) : h.ok(r.ok))); };
        } });
        return proxy;
      }
      window.google = { script: { get run() { return runner(); } } };
    });
    const f = `/tmp/claude-0/-home-user/2cf9495f-e5cf-5d60-8fa3-cdb906a33947/scratchpad/cloud_${user.split('@')[0]}_${ledger || 'home'}.html`;
    fs.writeFileSync(f, pageFor(ledger));
    await p.goto('file://' + f);
    await p.waitForTimeout(600);
    return p;
  }
  // 1) 관리자: 공유 대장 만들기, 권한 주기
  let p = await open('owner@school.kr', '');
  await p.screenshot({ path: OUT + '01_owner_home_empty.png' });
  await p.click('[data-go=settings]');
  await p.waitForTimeout(300);
  await p.fill('[name=schoolName]', '○○중학교');
  await p.click('#sform button[type=submit]');
  await p.waitForTimeout(300);
  for (const id of ['carry', 'spycam']) {
    await p.click(`[data-share-create=${id}]`);
    await p.click('.modal-foot [data-v=true]');
    await p.waitForTimeout(400);
  }
  await p.fill('[data-grant-email=carry]', 'kim@gmail.com');
  await p.click('[data-grant=carry]');
  await p.waitForTimeout(400);
  console.log('link:', await p.inputValue('[data-linkbox=carry]'));
  await p.evaluate(() => document.querySelector('#shareSec').scrollIntoView());
  await p.screenshot({ path: OUT + '02_owner_share.png' });
  console.log('files', Object.values(files).map((f) => [f.name, f.owner, [...f.editors]]));
  await p.close();

  // 2) 김 선생님: 링크로 반출·입 대장 열고 기록
  p = await open('kim@gmail.com', 'carry');
  await p.screenshot({ path: OUT + '03_kim_ledger.png' });
  console.log('kim nav:', await p.$$eval('#nav a', (as) => as.map((a) => a.textContent.trim())));
  await p.click('.head-act [data-new=carry]');
  await p.fill('[data-key=equipName]', '노트북');
  await p.fill('[data-key=handler]', '김교사');
  await p.fill('[data-key=reason]', '연수 자료 지참');
  await p.click('#form button[type=submit]');
  await p.waitForTimeout(500);
  await p.screenshot({ path: OUT + '04_kim_saved.png' });
  console.log('sheet carry:', JSON.stringify(Object.values(files).find((f) => f.name.includes('반출')).sheets[0].cells.slice(0, 3)).slice(0, 400));
  // 권한 없는 대장 직접 호출 시도
  console.log('kim→spycam direct:', await p.evaluate(() => window.__gas('saveRows', ['spycam', ['id'], ['id'], [{ id: 'x' }], []])));
  await p.close();

  // 3) 링크를 넘겨받은 이 선생님
  p = await open('lee@gmail.com', 'carry');
  await p.screenshot({ path: OUT + '05_lee_denied.png' });
  console.log('lee banner:', await p.$eval('.banner', (e) => e.innerText).catch(() => 'none'));
  await p.close();

  // 4) 관리자가 회수 → 김 선생님 다시 열기
  p = await open('owner@school.kr', '');
  await p.click('[data-go=settings]');
  await p.waitForTimeout(300);
  await p.click('[data-revoke="carry|kim@gmail.com"]');
  await p.click('.modal-foot [data-v=true]');
  await p.waitForTimeout(400);
  await p.close();
  p = await open('kim@gmail.com', 'carry');
  console.log('kim after revoke:', await p.$eval('.banner', (e) => e.innerText).catch(() => 'none'));
  await p.screenshot({ path: OUT + '06_kim_revoked.png' });
  await p.close();
  // 관리자가 보는 기록
  p = await open('owner@school.kr', 'carry');
  console.log('owner sees carry rows:', await p.evaluate(() => window.__app.data.ledgers.carry.map((r) => [r.equipName, r.handler, r.reason])));
  await p.close();
  // 5) 담당자 인계: tj → new
  p = await open('owner@school.kr', '');
  await p.click('[data-go=settings]');
  await p.waitForTimeout(300);
  await p.fill('#hoEmail', 'new@gmail.com');
  await p.click('#hoStart');
  await p.click('.modal-foot [data-v=true]');
  await p.waitForTimeout(400);
  await p.evaluate(() => document.querySelector('#handoverSec').scrollIntoView());
  await p.screenshot({ path: OUT + '07_owner_handover_pending.png' });
  await p.close();
  // kim에게 다시 권한(인계 후에도 유지되는지 보려고)
  CUR = 'owner@school.kr'; ctx.grant('spycam', 'kim@gmail.com');
  p = await open('new@gmail.com', '');
  await p.screenshot({ path: OUT + '08_new_home_accept.png' });
  await p.click('[data-handover-accept]');
  await p.waitForTimeout(200);
  await p.screenshot({ path: OUT + '09_new_accept_modal.png' });
  await p.click('.modal-foot [data-v=true]');
  await p.waitForTimeout(800);
  console.log('new is owner:', await p.evaluate(() => window.__app.data.cloud.isOwner), 'nav:', await p.$$eval('#nav a', (as) => as.map((a) => a.textContent.trim()).join(' | ')));
  await p.close();
  console.log('owner prop:', props.OWNER, 'cfg:', props.CFG);
  console.log('files after:', Object.values(files).map((f) => [f.id, f.name, f.owner, [...f.editors]]));
  p = await open('owner@school.kr', '');
  console.log('tj still owner?', await p.evaluate(() => window.__app.data.cloud.isOwner), 'tj nav:', await p.$$eval('#nav a', (as) => as.map((a) => a.textContent.trim()).join(' | ')));
  await p.close();
  p = await open('kim@gmail.com', 'spycam');
  console.log('kim spycam after handover:', await p.evaluate(() => Object.keys(window.__app.data.cloud.access)));
  await p.close();
  console.log('errors:', JSON.stringify(errs));
  await b.close();
})();
