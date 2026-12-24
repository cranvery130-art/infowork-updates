// 기록 정리 기능 확인 (일렉트론)
const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = path.join(__dirname, 'archive_out');
  fs.mkdirSync(out, { recursive: true });
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'] });
  await app.evaluate(({ dialog }, out) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [out] }); }, out);
  const p = await app.firstWindow();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.waitForSelector('#nav a');
  await p.waitForTimeout(200); await p.keyboard.press('Escape'); // 첫 실행 안내창 닫기
  // 테스트 기록 넣기: 오래된 것과 지금 것 섞어서
  await p.evaluate(async () => {
    const d = window.__app.data;
    const now = new Date().toISOString();
    const L = d.ledgers;
    for (const k of Object.keys(L)) L[k] = [];
    L.media.push({ id: 'm1', mgmtNo: '정보부-일반-01', mediaType: 'USB 메모리', handler: 'A', regDate: '2024-03-02', disposeDate: '2025-01-10', disposeMethod: '물리적 파괴', createdAt: now });
    L.media.push({ id: 'm2', mgmtNo: '정보부-일반-02', mediaType: '외장형 HDD', handler: 'B', regDate: '2024-03-02', disposeDate: '', createdAt: now });
    L.sep.push({ id: 's1', serial: 'S1', mediaType: 'HDD', handler: 'C', sepDate: '2024-05-01', disposeDate: '2024-12-01', disposeMethod: '디가우징', createdAt: now });
    L.inspect.push({ id: 'i1', date: '2024-09-10', cntGen: 2, abnormal: '무', inspector: 'A', createdAt: now });
    L.inspect.push({ id: 'i2', date: '2026-10-10', cntGen: 1, abnormal: '무', inspector: 'A', createdAt: now });
    L.carry.push({ id: 'c1', equipName: '노트북', handler: 'B', reason: '연수', outTime: '2024-07-01T09:00', inTime: '2024-07-02T09:00', createdAt: now });
    L.carry.push({ id: 'c2', equipName: 'USB 메모리', handler: 'B', reason: '출장', outTime: '2024-08-01T09:00', inTime: '', createdAt: now });
    L.dispose7.push({ id: 'd1', confirmDate: '2025-01-10', reqPos: '정보부 교사', reqName: 'A', confName: 'K', items: [{ kind: '불용처리', mgmtNo: '정보부-일반-01', mediaType: 'USB 메모리', method: '물리적 파괴' }], createdAt: now });
    d.settings.warnMB = 1;
    d.settings.ledgerMode = 'builtin'; // v2.6: 예전부터 쓰던 PC(지침 대장)로 시험
    window.__app.go('settings');
  });
  await p.waitForTimeout(300);
  await p.click('#archiveSec [data-archive]');
  await p.waitForTimeout(300);
  await p.screenshot({ path: path.join(__dirname, 'archive_modal.png') });
  await p.check('input[name=agree]');
  await p.click('.modal-foot [data-v=true]');
  await p.waitForTimeout(2500);
  const left = await p.evaluate(() => Object.fromEntries(Object.entries(window.__app.data.ledgers).map(([k, v]) => [k, v.map((x) => x.id)])));
  console.log('남은 기록:', JSON.stringify(left));
  console.log('정리 내역:', JSON.stringify(await p.evaluate(() => window.__app.data.archives)));
  console.log('파일:', fs.readdirSync(out));
  await p.screenshot({ path: path.join(__dirname, 'archive_after.png') });
  console.log('errors:', errs);
  await app.close();
})();
