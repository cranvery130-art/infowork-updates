// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
// v2.5 전자서명 시험: 등록(약정·PIN) → 서명(체크·그리기·PIN) → 인쇄·엑셀 → 고치면 "서명 후 바뀜" → 다시 서명 → PIN 초기화 → 이력
const { _electron: electron } = require('playwright');
const path = require('path'), os = require('os'), fs = require('fs');
const out = path.join(__dirname, 'esign'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
const R = []; const ok = (name, v, extra) => { R.push([v ? 'PASS' : 'FAIL', name, extra || '']); };
(async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-es-'));
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, INFOWORK_UPDATE_URL: 'http://127.0.0.1:9/x' } });
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0] && BrowserWindow.getAllWindows()[0].setSize(1280, 800));
  const p = await app.firstWindow(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.waitForSelector('#nav a'); await p.waitForTimeout(300); await p.keyboard.press('Escape');
  const toast = async () => { await p.waitForTimeout(700); return (await p.textContent('#toast')) || ''; };
  const draw = async () => {
    await p.locator('.sigpad canvas').scrollIntoViewIfNeeded();
    const b = await p.locator('.sigpad canvas').boundingBox();
    await p.mouse.move(b.x + 40, b.y + 120); await p.mouse.down();
    for (let i = 0; i <= 24; i++) await p.mouse.move(b.x + 40 + i * 18, b.y + 120 - Math.sin(i / 2.2) * 50, { steps: 2 });
    await p.mouse.up();
  };

  // 1) 첫 등록 = 관리자
  await p.click('[data-go=settings]'); await p.waitForTimeout(300);
  ok('설정에 전자서명 칸', await p.$('#esignSec'));
  await p.click('[data-es-add]');
  await p.fill('#esName', '김점검'); await p.fill('#esRank', '정보부장');
  await p.fill('#esPin1', '135790'); await p.fill('#esPin2', '135790');
  await p.click('.modal-foot .btn.primary');
  ok('약정 동의 없으면 막힘', (await toast()).includes('약정'));
  await p.check('#esAgree'); await p.fill('#esPin1', '111111'); await p.fill('#esPin2', '111111');
  await p.click('.modal-foot .btn.primary');
  ok('같은 숫자 PIN 막힘', (await toast()).includes('연속'));
  await p.fill('#esPin1', '135790'); await p.fill('#esPin2', '135790');
  await p.screenshot({ path: out + '/01_등록.png' });
  await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(1200);
  ok('첫 등록', (await p.textContent('#toast')).includes('등록'));
  // 2) 두 번째 등록 (관리자 PIN 필요)
  await p.click('[data-es-add]'); await p.fill('#esAdmPin', '000000'); await p.click('.modal-foot .btn.primary');
  ok('관리자 PIN 틀리면 막힘', (await toast()).includes('맞지'));
  await p.fill('#esAdmPin', '135790'); await p.click('.modal-foot .btn.primary'); await p.waitForSelector('#esName');
  await p.fill('#esName', '이확인'); await p.fill('#esRank', '분임사이버보안담당관'); await p.check('#esAgree');
  await p.fill('#esPin1', '246813'); await p.fill('#esPin2', '246813'); await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(1200);
  const signers = await p.evaluate(() => window.__app.data.signers.map((s) => ({ n: s.name, a: s.isAdmin, by: s.by, pinPlain: JSON.stringify(s).includes('135790') || JSON.stringify(s).includes('246813') })));
  ok('관리자·등록자 2명, PIN 평문 없음', signers.length === 2 && signers[0].a && !signers[1].a && signers[1].by === '김점검' && !signers.some((s) => s.pinPlain), JSON.stringify(signers));
  await p.$eval('#esignSec', (el) => el.scrollIntoView()); await p.waitForTimeout(800); await p.screenshot({ path: out + '/02_설정_전자서명.png' });

  // 3) 점검 기록에 서명
  await p.evaluate(() => {
    const d = window.__app.data; d.ledgers.inspect = d.ledgers.inspect || [];
    d.ledgers.inspect.push({ id: 'r1', date: '2026-12-14', checked: [], cntII: 0, cntIII: 0, cntConf: 0, cntGen: 3, cntSep: 1, abnormal: '무', inspector: '' });
    window.__app.go('ledger:inspect');
  });
  await p.waitForSelector('[data-sign="inspect:r1"]'); await p.click('[data-sign="inspect:r1"]');
  await p.waitForSelector('.sigpad canvas');
  await p.click('.modal-foot .btn.primary'); ok('체크 없으면 막힘', (await toast()).includes('확인했어요'));
  await p.check('#esOk'); await p.click('.modal-foot .btn.primary'); ok('서명 안 그리면 막힘', (await toast()).includes('그려'));
  await draw(); await p.fill('#esPin', '999999'); await p.click('.modal-foot .btn.primary');
  ok('틀린 PIN 막힘', (await toast()).includes('맞지'));
  await p.fill('#esPin', '135790');
  await p.screenshot({ path: out + '/03_서명창.png' });
  await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(1200);
  ok('서명 완료', (await p.textContent('#toast')).includes('서명했어요'), await p.textContent('#toast'));
  const st = await p.evaluate(() => { const def = window.APP_DEF.LEDGERS.find((x) => x.id === 'inspect'); const r = window.__app.data.ledgers.inspect[0]; return { s: window.ESign.status(def, r).state, name: r.inspector }; });
  ok('상태 ok, 점검자 칸에 이름', st.s === 'ok' && st.name === '김점검', JSON.stringify(st));
  await p.screenshot({ path: out + '/04_목록_서명됨.png' });

  // 4) 인쇄·엑셀
  const outp = await p.evaluate(async () => {
    const def = window.APP_DEF.LEDGERS.find((x) => x.id === 'inspect'); const rows = window.__app.data.ledgers.inspect;
    const html = window.Printer.buildHTML(def, rows, window.__app.data.settings);
    const buf = await window.XlsxExport.build(def, rows, window.__app.data.settings);
    const b = new Uint8Array(buf); let s = ''; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    return { html, xmedia: s.includes('xl/media/image'), fp: window.ESign.fp(rows[0].signs.inspector) };
  });
  fs.writeFileSync(out + '/print.html', outp.html);
  ok('인쇄물에 서명 그림·지문', outp.html.includes('<img src="data:image/png') && outp.html.includes(outp.fp), outp.fp);
  ok('엑셀에 서명 그림', outp.xmedia);
  const pv = await app.evaluate(async ({ BrowserWindow }, f) => { const w = new BrowserWindow({ width: 1123, height: 794, show: false }); await w.loadFile(f); const img = await w.webContents.capturePage(); w.destroy(); return img.toPNG().toString('base64'); }, out + '/print.html');
  fs.writeFileSync(out + '/05_인쇄미리보기.png', Buffer.from(pv, 'base64'));

  // 5) 고치면 "서명 후 바뀜"
  await p.evaluate(() => { window.__app.data.ledgers.inspect[0].abnormal = '유'; window.__app.render(); });
  await p.waitForTimeout(300);
  ok('고친 뒤 목록에 서명 후 바뀜', (await p.textContent('.signcell')).includes('서명 후 바뀜'));
  const html2 = await p.evaluate(() => { const def = window.APP_DEF.LEDGERS.find((x) => x.id === 'inspect'); return window.Printer.buildHTML(def, window.__app.data.ledgers.inspect, window.__app.data.settings); });
  ok('고친 뒤 인쇄물에 수정됨 표시', html2.includes('서명 후 수정됨') && !html2.includes('<img src="data:image/png'));
  await p.screenshot({ path: out + '/06_서명후바뀜.png' });
  // 다시 서명
  await p.click('[data-sign="inspect:r1"]'); await p.waitForSelector('.sigpad canvas');
  await p.check('#esOk'); await draw(); await p.fill('#esPin', '135790'); await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(1200);
  ok('다시 서명', (await p.textContent('.signcell')).includes('김점검'));

  // 6) 저장 화면에서 고칠 때 경고
  await p.click('[data-edit="inspect:r1"]'); await p.waitForSelector('#form');
  await p.$eval('#form [data-key=note]', (el) => { el.value = '서명 뒤 고침'; });
  await p.$eval('#form', (f) => f.requestSubmit());
  await p.waitForSelector('.modal'); const warnTxt = await p.textContent('.modal');
  await p.screenshot({ path: out + '/06b_고칠때경고.png' });
  await p.click('.modal-foot .btn:not(.primary)'); await p.waitForTimeout(400);
  const kept = await p.evaluate(() => { const def = window.APP_DEF.LEDGERS.find((x) => x.id === 'inspect'); const r = window.__app.data.ledgers.inspect[0]; return { s: window.ESign.status(def, r).state, note: r.note || '' }; });
  ok('서명한 기록 고칠 때 경고, 취소하면 그대로', warnTxt.includes('서명한 기록') && kept.s === 'ok' && kept.note !== '서명 뒤 고침', JSON.stringify(kept));
  // 7) PIN 초기화 (관리자)
  await p.click('[data-go=settings]'); await p.waitForTimeout(300);
  const id2 = await p.evaluate(() => window.__app.data.signers[1].id);
  await p.click(`[data-es-reset="${id2}"]`); await p.fill('#esAdmPin', '135790'); await p.click('.modal-foot .btn.primary');
  await p.waitForSelector('#esPin1'); await p.fill('#esPin1', '864209'); await p.fill('#esPin2', '864209'); await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(1200);
  ok('PIN 초기화', (await p.textContent('#toast')).includes('바꿨'));

  // 8) 이력과 저장 파일
  await p.click('[data-es-log]'); await p.waitForTimeout(300); await p.screenshot({ path: out + '/07_서명이력.png' }); await p.keyboard.press('Escape');
  const types = await p.evaluate(() => window.__app.data.signLog.map((e) => e.type));
  ok('이력 순서', JSON.stringify(types) === JSON.stringify(['register', 'register', 'sign', 'resign', 'pin-reset']), JSON.stringify(types));
  await p.waitForTimeout(500);
  const file = path.join(await app.evaluate(({ app }) => app.getPath('userData')), '기록', 'data.json');
  const disk = JSON.parse(fs.readFileSync(file, 'utf8'));
  ok('파일에 저장됨', disk.signLog.length === 5 && disk.ledgers.inspect[0].signs.inspector.seal);

  // 9) 불용처리 확인서(문서형) 확인자 서명 → 인쇄
  await p.evaluate(() => { const d = window.__app.data; d.ledgers.dispose8 = d.ledgers.dispose8 || []; d.ledgers.dispose8.push({ id: 'd1', confirmDate: '2026-12-14', reqPos: '정보부', reqName: '박요청', confName: '', items: [{ kind: '휴대용', mgmtNo: 'T-01', mediaType: 'USB', method: '불용처리' }] }); window.__app.go('ledger:dispose8'); });
  await p.waitForSelector('[data-sign="dispose8:d1"]'); await p.click('[data-sign="dispose8:d1"]'); await p.waitForSelector('.sigpad canvas');
  await p.selectOption('#esWho', { index: 1 }); await p.check('#esOk'); await draw(); await p.fill('#esPin', '864209'); await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(1200);
  const d8 = await p.evaluate(() => { const def = window.APP_DEF.LEDGERS.find((x) => x.id === 'dispose8'); const r = window.__app.data.ledgers.dispose8[0]; return { s: window.ESign.status(def, r).state, n: r.confName, html: window.Printer.buildHTML(def, [r], window.__app.data.settings) }; });
  fs.writeFileSync(out + '/print_d8.html', d8.html);
  ok('확인서 서명·이름·인쇄 그림', d8.s === 'ok' && d8.n === '이확인' && d8.html.includes('<img src="data:image/png'), d8.s + ' ' + d8.n);
  const pv2 = await app.evaluate(async ({ BrowserWindow }, f) => { const w = new BrowserWindow({ width: 794, height: 1123, show: false }); await w.loadFile(f); const img = await w.webContents.capturePage(); w.destroy(); return img.toPNG().toString('base64'); }, out + '/print_d8.html');
  fs.writeFileSync(out + '/08_확인서_인쇄.png', Buffer.from(pv2, 'base64'));

  ok('화면 오류 없음', errs.length === 0, JSON.stringify(errs));
  for (const r of R) console.log(r.join(' | '));
  await app.close();
  process.exit(R.every((r) => r[0] === 'PASS') ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
