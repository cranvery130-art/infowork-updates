// v2.6 실제 데스크톱 앱: 새 설치는 대장 없이 시작, 서식을 끌어다 놓아 대장 만들기, 원본 서식 꺼내기,
// 예전 기록(data.json에 ledgerMode 없음)은 지침 대장 그대로인지 확인해요.
// 실행: FORMS=/폴더 node test/electron-custom.js   (폴더에 ap.xlsx)
const { _electron: electron } = require('playwright');
const path = require('path');
const fs = require('fs');
const os = require('os');
const DIR = process.env.FORMS || '/tmp/lmtest';
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

async function launch(cfg) {
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'],
    env: { ...process.env, XDG_CONFIG_HOME: cfg, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' } });
  const p = await app.firstWindow();
  await p.waitForSelector('#nav a');
  await p.waitForTimeout(300);
  await p.keyboard.press('Escape'); // 첫 실행 안내창 닫기
  return { app, p };
}

(async () => {
  // 1) 새로 설치
  const cfg = fs.mkdtempSync(path.join(os.tmpdir(), 'infowork-new-'));
  let { app, p } = await launch(cfg);
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 0, '새 설치: 대장 메뉴 없음');
  const b64 = fs.readFileSync(path.join(DIR, 'ap.xlsx')).toString('base64');
  await p.evaluate((b64) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const dt = new DataTransfer(); dt.items.add(new File([u], '무선 AP 대장.xlsx'));
    const z = document.querySelector('[data-lm-drop]');
    z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
    z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, b64);
  await p.waitForSelector('.modal.lm', { timeout: 15000 });
  await p.click('.modal.lm .modal-foot .btn.primary');
  await p.waitForTimeout(500);
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 1, '끌어다 놓아 대장 만듦');
  const dataFile = await p.evaluate(() => window.api.dataPath());
  const saved = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
  ok(saved.settings.ledgerMode === 'custom' && saved.customLedgers.length === 1 && saved.customLedgers[0].form.b64.length > 1000, '기록 파일에 대장·원본 서식 저장');
  // 원본 서식 꺼내기(리눅스 시험 PC에는 엑셀이 없어서 열기 자체는 실패할 수 있어요 → 파일이 꺼내졌는지만 봐요)
  await p.evaluate((sp) => window.api.openForm({ name: sp.form.name, base64: sp.form.b64 }), saved.customLedgers[0]);
  const formFile = path.join(path.dirname(dataFile), '서식', '무선 AP 대장.xlsx');
  ok(fs.existsSync(formFile) && fs.statSync(formFile).size === fs.statSync(path.join(DIR, 'ap.xlsx')).size, '원본 서식을 기록 폴더\\서식에 꺼냄');
  const bad = await p.evaluate(() => window.api.openForm({ name: '../../x.exe', base64: 'AAAA' }));
  ok(bad === false, '서식이 아닌 파일(exe)은 안 열어요');
  const bad2 = await p.evaluate(() => window.api.openForm({ name: '..\\..\\evil.hwp', base64: 'AAAA' }));
  ok(!fs.existsSync(path.join(path.dirname(dataFile), '..', 'evil.hwp')) && !fs.readdirSync(path.join(path.dirname(dataFile), '서식')).some((f) => f.includes('/')), '폴더 밖으로 못 꺼내요 (' + bad2 + ')');
  // 다시 켜도 그대로
  await app.close();
  ({ app, p } = await launch(cfg));
  ok((await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length)) === 1, '다시 켜도 대장 그대로');
  await p.screenshot({ path: path.join(__dirname, 'custom', 'e1_desktop_after_restart.png') });
  ok(!errs.length, '오류 없음 ' + JSON.stringify(errs));
  await app.close();

  // 2) 예전부터 쓰던 PC: v2.5 기록 파일
  const cfg2 = fs.mkdtempSync(path.join(os.tmpdir(), 'infowork-old-'));
  const dir2 = path.join(cfg2, '정보업무 프로그램', '기록');
  fs.mkdirSync(dir2, { recursive: true });
  fs.writeFileSync(path.join(dir2, 'data.json'), JSON.stringify({ app: 'infowork', version: 1, settings: { schoolName: '시험중학교' }, ledgers: { media: [{ id: 'a1', mgmtNo: '정보부-일반-01', mediaType: 'USB 메모리', handler: '교사', regDate: '2026-03-02', createdAt: '2026-03-02T00:00:00Z', updatedAt: '2026-03-02T00:00:00Z' }] } }));
  ({ app, p } = await launch(cfg2));
  const n = await p.$$eval('#nav a[data-go^="ledger:"]', (a) => a.length);
  ok(n === 8, '예전 PC: 지침 대장 8개 그대로 (' + n + ')');
  ok((await p.textContent('#nav a[data-go="ledger:media"] .cnt')) === '1', '예전 기록 그대로');
  ok(await p.$('#nav [data-lm-add]') != null, '예전 PC에서도 대장 추가 가능');
  await p.screenshot({ path: path.join(__dirname, 'custom', 'e2_desktop_old_pc.png') });
  await app.close();
})();
