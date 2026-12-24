// v2.6 새로 설치: 대장 없이 시작 → 서식(엑셀·한글)으로 대장 만들기 → 적기·인쇄·원본 보관·숨기기·백업 복원
// 실행: FORMS=/폴더 node test/custom.js   (폴더에 ap.xlsx(두 줄 머리글 엑셀 대장), storage.hwp(저장매체 지침 전문), crisis.hwpx). 파일 이름은 영문으로(시험 도구가 한글 경로를 못 넣어요)
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const DIR = process.env.FORMS || '/tmp/lmtest';
const OUT = path.join(__dirname, 'custom');
fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1280, height: 800 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && errs.push(m.text()));
  await p.addInitScript(() => { try { localStorage.setItem('infowork-guide-hidden', '1'); } catch (e) {} });
  await p.goto('file://' + path.join(__dirname, '..', 'renderer', 'index.html'));
  await p.waitForTimeout(400);
  const shot = (n) => p.screenshot({ path: path.join(OUT, n + '.png') });

  // 1) 새로 설치: 대장 메뉴가 없어요
  const navItems = await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length);
  ok(navItems === 0, `새 설치 메뉴에 대장 없음 (${navItems})`);
  ok(await p.$('.start-box [data-lm-drop]') != null, '시작 화면에 서식 넣는 곳');
  ok((await p.textContent('.top-sub')) === '학교 업무 대장', '제목줄 부제');
  await shot('01_new_install_home');

  // 2) 엑셀 서식 고르기
  const pick = async (file) => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.click('[data-lm-pick]')]);
    await fc.setFiles(path.join(DIR, file));
    try { await p.waitForSelector('.modal.lm', { timeout: 15000 }); } catch (e) { throw new Error('편집 창이 안 열림: ' + (await p.textContent('#toast'))); }
  };
  await pick('ap.xlsx');
  ok((await p.inputValue('#lmTitle')) === '교내 무선 AP 관리대장', '엑셀 표 제목 읽기');
  const labels = await p.$$eval('#lmCols input[data-f=label]', (a) => a.map((x) => x.value));
  ok(labels.join('|') === '연번|설치 장소|AP 모델|관리번호|설치 일자|점검 일자|확인자 서명', '엑셀 칸 이름(두 줄 머리글): ' + labels.join('|'));
  const types = await p.$$eval('#lmCols select[data-f=type]', (a) => a.map((x) => x.value));
  ok(types.join('|') === 'serial|text|text|text|date|date|sign', '칸 종류 추측: ' + types.join('|'));
  ok(await p.isChecked('#lmMgr'), '관리자 줄 알아봄');
  // 고르기 칸 하나 바꿔 보기
  await p.selectOption('#lmCols tr[data-i="2"] select[data-f=type]', 'select');
  await p.fill('#lmCols tr[data-i="2"] input[data-f=options]', 'ipTIME, 넷기어');
  await p.dispatchEvent('#lmCols tr[data-i="2"] input[data-f=options]', 'input');
  await p.check('#lmCols tr[data-i="1"] input[data-f=required]');
  await shot('02_editor_xlsx');
  await p.click('.modal.lm .modal-foot .btn.primary');
  await p.waitForTimeout(300);
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 1, '대장 하나 생김');
  await shot('03_ledger_empty');

  // 3) 서식 모양으로 적기
  await p.click('.head-act [data-new]');
  await p.fill('.p-edit [data-key=c2]', '본관 2층 복도');
  await p.fill('.p-edit [data-key=c3]', 'ipTIME');
  await p.fill('.p-edit [data-key=c4]', 'AP-01');
  await shot('04_form_paper');
  await p.click('#form button[type=submit]');
  await p.waitForTimeout(200);
  const rows = await p.evaluate(() => { const d = window.__app.data; const id = d.customLedgers[0].id; return d.ledgers[id]; });
  ok(rows.length === 1 && rows[0].c2 === '본관 2층 복도', '기록 저장');
  // 인쇄 미리보기 HTML
  const printHtml = await p.evaluate(() => { const d = window.__app.data; const def = window.LedgerMaker.toDef(d.customLedgers[0]); return window.Printer.buildHTML(def, d.ledgers[def.id], d.settings); });
  ok(/교내 무선 AP 관리대장/.test(printHtml) && /점검/.test(printHtml) && /본관 2층 복도/.test(printHtml) && /관리자 :/.test(printHtml), '인쇄 서식에 제목·두 줄 머리글·기록·관리자 줄');
  ok(!/국가정보원/.test(printHtml), '인쇄에 지침 출처 안 붙음');
  // 엑셀 내보내기
  const xbytes = await p.evaluate(async () => { const d = window.__app.data; const def = window.LedgerMaker.toDef(d.customLedgers[0]); const buf = await window.XlsxExport.build(def, d.ledgers[def.id], d.settings); return buf.byteLength; });
  ok(xbytes > 3000, '엑셀 내보내기 ' + xbytes + 'B');
  ok(await p.evaluate(() => !!window.__app.data.customLedgers[0].form.b64), '원본 서식 보관');

  // 4) 한글(.hwp) 서식: 표가 여러 개라 고르기
  await p.click('[data-go=home]');
  await pick('storage.hwp');
  const nCand = await p.$$eval('#lmCand option', (o) => o.length);
  ok(nCand > 5, 'hwp 표 후보 ' + nCand + '개');
  const opt = await p.$$eval('#lmCand option', (o) => o.map((x) => x.textContent));
  const i1 = opt.findIndex((t) => t.includes('휴대용 저장매체 관리대장(일반용)'));
  ok(i1 >= 0, 'hwp 제1호 서식 표 찾기');
  await p.selectOption('#lmCand', String(i1));
  ok((await p.inputValue('#lmTitle')) === '휴대용 저장매체 관리대장(일반용)', 'hwp 제목');
  ok((await p.inputValue('#lmFormNo')) === '제1호 서식', 'hwp 서식 번호');
  await shot('05_editor_hwp');
  await p.click('.modal.lm .modal-foot .btn.primary');
  await p.waitForTimeout(300);

  // 5) hwpx
  await p.click('[data-go=home]');
  await pick('crisis.hwpx');
  const hl = await p.$$eval('#lmCols input[data-f=label]', (a) => a.map((x) => x.value));
  ok(hl.length >= 3, 'hwpx 칸: ' + hl.join('|'));
  await p.fill('#lmTitle', '');
  await p.click('.modal.lm .modal-foot .btn.primary');
  await p.waitForSelector('.lm-msg');
  ok(/대장 이름/.test(await p.textContent('.lm-msg')), '이름 비면 다시 물어요');
  await p.fill('#lmTitle', '위기대응 조직 점검');
  await p.click('.modal.lm .modal-foot .btn.primary');
  await p.waitForTimeout(300);
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 3, '대장 3개');
  await p.click('[data-go=home]');
  await shot('06_home_three');

  // 6) 끌어다 놓기
  const b64 = fs.readFileSync(path.join(DIR, 'ap.xlsx')).toString('base64');
  await p.evaluate((b64) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const dt = new DataTransfer(); dt.items.add(new File([u], '끌어놓기.xlsx'));
    const z = document.querySelector('[data-lm-drop]');
    z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await p.waitForSelector('.modal.lm', { timeout: 10000 });
  ok(true, '끌어다 놓기로 편집 창 열림');
  await p.click('.modal.lm .modal-foot .btn:not(.primary)');

  // 7) 설정: 대장 관리(숨기기·순서·칸 고치기)
  await p.click('[data-go=settings]');
  ok(await p.$('#ledgerSec') != null, '설정에 대장 관리');
  ok(!(await p.isVisible('[name=subOfficerName]')), '새 설치는 지침 전용 설정 칸 숨김');
  await shot('07_settings_manage');
  const firstId = await p.evaluate(() => window.__app.data.customLedgers[0].id);
  await p.uncheck(`[data-lo-show="${firstId}"]`);
  await p.waitForTimeout(150);
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 2, '숨기면 메뉴에서 빠짐');
  await p.check(`[data-lo-show="${firstId}"]`);
  await p.click(`[data-lo-move="${firstId}|1"]`);
  await p.waitForTimeout(150);
  const order = await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.map((x) => x.dataset.go.slice(7)));
  ok(order[1] === firstId, '순서 바꾸기');
  await p.click(`[data-lm-edit="${firstId}"]`);
  await p.waitForSelector('.modal.lm');
  ok((await p.$$eval('.modal.lm p.muted', (a) => a.map((x) => x.textContent).join(' '))).includes('1건'), '기록 있는 대장 고칠 때 안내');
  await p.click('#lmAdd');
  await p.fill('#lmCols tr:last-child input[data-f=label]', '비고');
  await p.dispatchEvent('#lmCols tr:last-child input[data-f=label]', 'input');
  await p.click('.modal.lm .modal-foot .btn.primary');
  await p.waitForTimeout(200);
  const nf = await p.evaluate(() => window.__app.data.customLedgers[0].fields.map((f) => f.key + ':' + f.label).join(','));
  ok(/비고/.test(nf) && /c2:설치 장소/.test(nf), '칸 추가해도 옛 키 유지: ' + nf);
  // 기록 있는 대장 지우기는 막아요
  await p.click(`[data-lm-del="${firstId}"]`);
  await p.waitForSelector('.modal-wrap');
  ok(/기록이 있는 대장/.test(await p.textContent('.modal-head h3')), '기록 있으면 지우지 않음');
  await p.click('.modal-wrap .modal-foot .btn');

  // 8) 다시 열기(저장 유지)와 옛 기록(v2.5) 불러올 때 지침 대장 유지
  await p.reload(); await p.waitForTimeout(400);
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 3, '다시 열어도 대장 3개');
  const keepMode = await p.evaluate(() => { const d = window.Store.normalize({ app: 'infowork', version: 1, settings: { schoolName: 'x' }, ledgers: { media: [] } }); return d.settings.ledgerMode; });
  ok(keepMode === 'builtin', 'v2.5 기록은 지침 대장 그대로(builtin)');
  const fresh = await p.evaluate(() => window.Store.normalize(null).settings.ledgerMode);
  ok(fresh === 'custom', '새 설치는 custom');

  // 휴대폰 크기(이 앱은 PC 전용이지만 깨지지 않는지만)
  await p.setViewportSize({ width: 960, height: 700 });
  await p.click('[data-go=home]');
  await shot('08_narrow_home');

  ok(!errs.length, '콘솔 오류 없음 ' + JSON.stringify(errs));
  await b.close();
})();
