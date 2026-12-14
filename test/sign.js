// 배포 담당자 도구 시험: 열쇠 만들기 → SHA256SUMS.txt 서명 → 공개 열쇠로 확인
const { _electron: electron } = require('playwright');
const path = require('path'), os = require('os'), fs = require('fs'), crypto = require('crypto');
(async () => {
  const out = path.join(__dirname, 'sign'); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const keyFile = path.join(out, 'infowork-서명열쇠.pem'), sums = path.join(out, 'SHA256SUMS.txt');
  fs.writeFileSync(sums, 'a'.repeat(64) + '  InfoWork-Setup-2.4.0.exe\n');
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'iw-sign-'));
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'], env: { ...process.env, HOME: home, XDG_CONFIG_HOME: home, INFOWORK_UPDATE_URL: 'http://127.0.0.1:9/x' } });
  await app.evaluate(({ dialog }, [k, s]) => { dialog.showSaveDialog = async () => ({ canceled: false, filePath: k }); let n = 0; dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [n++ % 2 ? s : k] }); }, [keyFile, sums]);
  const p = await app.firstWindow(); const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.waitForSelector('#nav a'); await p.waitForTimeout(300); await p.keyboard.press('Escape');
  await p.click('[data-go=settings]'); await p.waitForTimeout(300);
  await p.$eval('#signGen', (el) => el.closest('details').open = true);
  await p.click('#signGen'); await p.fill('[name=p1]', 'testpass123'); await p.fill('[name=p2]', 'testpass123'); await p.click('.modal-foot .btn.primary');
  await p.waitForSelector('.modal pre'); await p.screenshot({ path: out + '/1_key.png' }); await p.keyboard.press('Escape');
  await p.click('#signDo'); await p.fill('[name=p1]', 'wrongpass'); await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(600);
  console.log('wrong pass:', await p.textContent('#toast'));
  await p.click('#signDo'); await p.fill('[name=p1]', 'testpass123'); await p.click('.modal-foot .btn.primary'); await p.waitForTimeout(600);
  console.log('sign:', await p.textContent('#toast'));
  const pub = fs.readFileSync(keyFile.replace(/\.pem$/, '') + '-공개열쇠.txt', 'utf8');
  const ok = crypto.verify(null, fs.readFileSync(sums), pub, Buffer.from(fs.readFileSync(sums + '.sig', 'utf8').trim(), 'base64'));
  console.log('verify:', ok, '| key encrypted:', fs.readFileSync(keyFile, 'utf8').includes('ENCRYPTED'));
  console.log('errors:', errs);
  await app.close();
})().catch((e) => { console.error(e); process.exit(1); });
