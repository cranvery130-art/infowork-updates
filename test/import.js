// 옛 기록 불러오기 시험: 옛 대장 모양 엑셀(제목 줄 + 칸 이름 줄)을 휴대용 매체 대장에 넣어요.
const { _electron: electron } = require('playwright');
const ExcelJS = require('exceljs');
const path = require('path'), os = require('os'), fs = require('fs');
(async () => {
  const out = path.join(__dirname, 'import'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const wb = new ExcelJS.Workbook(); const ws = wb.addWorksheet('대장');
  ws.addRow(['휴대용 저장매체 관리대장(2019)']); ws.addRow([]);
  ws.addRow(['연번', '부서', '관리번호', '시리얼 번호', '매체 형태', '취급자', '등록일자(매체 등록 일자)', '비고']);
  ws.addRow([1, '교무실', '교무실-일반-01', 'AA11', 'USB 메모리', '김교사', new Date(Date.UTC(2023, 2, 2)), '']);
  ws.addRow([2, '행정실', '행정실-일반-01', 'BB22', '외장형 HDD', '이주무관', '2023. 9. 6.', '백업용']);
  ws.addRow([]);
  const file = path.join(out, '옛대장.xlsx'); await wb.xlsx.writeFile(file);
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-imp-'));
  // v2.6: 새 설치는 대장 없이 시작하니, 예전부터 쓰던 PC(지침 대장)로 시험해요
  fs.mkdirSync(path.join(home, '정보업무 프로그램', '기록'), { recursive: true });
  fs.writeFileSync(path.join(home, '정보업무 프로그램', '기록', 'data.json'), JSON.stringify({ app: 'infowork', version: 1, settings: {}, ledgers: {} }));
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, INFOWORK_UPDATE_URL: 'http://127.0.0.1:9/x' } });
  const p = await app.firstWindow(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (m) => console.log('console:', m.type(), m.text()));
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1280, 800));
  await p.waitForSelector('#nav a'); await p.waitForTimeout(300); await p.keyboard.press('Escape');
  await p.click('[data-go="ledger:media"]');
  await p.screenshot({ path: out + '/1_ledger_buttons.png' });
  await p.click('[data-import=media]'); await p.waitForSelector('.modal');
  await p.screenshot({ path: out + '/2_import_modal.png' });
  await app.evaluate(({ dialog }, f) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [f] }); }, file);
  await p.click('.modal-foot .btn.primary');
  await p.waitForSelector('.imp-prev'); await p.waitForTimeout(200);
  await p.screenshot({ path: out + '/3_import_preview.png' });
  await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(500);
  const rows = await p.evaluate(() => window.__app.data.ledgers.media.map((r) => [r.dept, r.mgmtNo, r.serial, r.mediaType, r.handler, r.regDate, r.note]));
  console.log('rows', JSON.stringify(rows));
  // 같은 파일을 다시 넣으면 0건
  await p.click('[data-import=media]'); await p.waitForSelector('.modal');
  await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(800);
  console.log('again:', await p.textContent('#toast'));
  await p.keyboard.press('Escape');
  await p.click('[data-go=settings]'); await p.waitForTimeout(300);
  await p.$eval('#cloudLinkSec', (el) => el.scrollIntoView({ block: 'start' }));
  await p.click('#cloudLinkSec details.more summary'); await p.waitForTimeout(200);
  await p.screenshot({ path: out + '/4_cloud_easy.png' });
  await p.$eval('#updateSec', (el) => el.scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: out + '/5_update_btn.png' });
  console.log('errors:', errs);
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
