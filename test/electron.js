// 실제 데스크톱 앱(일렉트론)으로 저장·PDF·엑셀·백업이 되는지 확인
const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const out = path.join(__dirname, process.env.OUT || 'out');
  fs.mkdirSync(out, { recursive: true });
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' } });
  // 저장 대화상자를 자동으로 통과시켜요
  await app.evaluate(({ dialog }, out) => {
    let n = 0;
    dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: out + '/saved_' + (++n) + '_' + o.defaultPath.split('/').pop() });
  }, out);
  const p = await app.firstWindow();
  // v2.6: 새 설치는 대장 없이 시작하니, 예전부터 쓰던 PC(지침 대장)로 바꿔서 시험해요
  await p.waitForSelector('#nav a');
  await p.evaluate(async () => { const d = window.__app.data; if (d.settings.ledgerMode !== 'builtin') { d.settings.ledgerMode = 'builtin'; await window.Store.save(d); window.__app.render(); } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.waitForSelector('#nav a');
  await p.waitForTimeout(200); await p.keyboard.press('Escape'); // 첫 실행 안내창 닫기
  console.log('dataPath:', await p.evaluate(() => window.api.dataPath()));
  await p.click('[data-go="ledger:media"]');
  await p.click('.head-act [data-new=media]');
  await p.fill('[data-key=dept]', '정보부');
  await p.dispatchEvent('[data-key=dept]', 'change');
  await p.fill('[data-key=mediaType]', 'USB 메모리');
  await p.fill('[data-key=handler]', '교사 테스트');
  await p.click('#form button[type=submit]');
  await p.waitForTimeout(300);
  await p.click('[data-preview=media]');
  await p.waitForTimeout(400);
  await p.click('[data-pv=pdf]');
  await p.waitForTimeout(2500);
  await p.click('[data-pv=xlsx]');
  await p.waitForTimeout(1500);
  await p.click('[data-pv=close]');
  await p.click('[data-go=settings]');
  await p.click('#bk');
  await p.waitForTimeout(800);
  // 외부 연결 차단 확인
  const blocked = await p.evaluate(() => new Promise((r) => { const i = new Image(); i.onload = () => r('loaded'); i.onerror = () => r('blocked'); i.src = 'https://example.com/x.png'; }));
  console.log('external request:', blocked);
  console.log('files:', fs.readdirSync(out));
  console.log('errors:', errs);
  await app.close();
})();
