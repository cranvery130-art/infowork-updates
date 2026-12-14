// 자동 업데이트 시험: 가짜 릴리스 서버로 확인 → 받기 → 해시 검사 → 설치 실행 → 기록 백업을 확인해요.
const { _electron: electron } = require('playwright');
const http = require('http');
const path = require('path');
const fs = require('fs');
const os = require('os');
const crypto = require('crypto');
(async () => {
  const out = path.join(__dirname, 'update');
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'infowork-upd-'));
  const marker = path.join(out, 'installer-ran.txt');
  const BAD = process.env.BAD === '1';
  // 가짜 설치 파일: 실행되면 받은 인자를 marker에 적어요
  const setup = Buffer.from(`#!/bin/sh\necho "ran $@" > '${marker}'\n` + '#'.repeat(200000));
  const sum = crypto.createHash('sha256').update(BAD ? Buffer.from('x') : setup).digest('hex');
  const BADSIG = process.env.BADSIG === '1';
  const kp = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const other = crypto.generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
  const sumsTxt = `${sum}  InfoWork-Setup-9.9.9.exe\n`;
  const sig = crypto.sign(null, Buffer.from(sumsTxt), BADSIG ? other.privateKey : kp.privateKey).toString('base64');
  let port;
  const srv = http.createServer((req, res) => {
    if (req.url === '/latest') {
      res.setHeader('content-type', 'application/json');
      return res.end(JSON.stringify({ tag_name: 'v9.9.9', body: '- 시험용 새 버전\n- 기록은 그대로', assets: [
        { name: 'InfoWork-Setup-9.9.9.exe', size: setup.length, browser_download_url: `http://127.0.0.1:${port}/setup` },
        { name: 'SHA256SUMS.txt', size: 100, browser_download_url: `http://127.0.0.1:${port}/sums` },
        { name: 'SHA256SUMS.txt.sig', size: 100, browser_download_url: `http://127.0.0.1:${port}/sig` }] }));
    }
    if (req.url === '/setup') { res.setHeader('content-length', setup.length); return res.end(setup); }
    if (req.url === '/sums') return res.end(sumsTxt);
    if (req.url === '/sig') return res.end(sig + '\n');
    res.statusCode = 404; res.end();
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); port = srv.address().port;

  // 기존 기록이 있는 상태로 시작
  const dataDir = path.join(home, '.config', '정보업무 프로그램', '기록');
  fs.mkdirSync(dataDir, { recursive: true });
  const before = JSON.stringify({ app: 'infowork', version: 1, settings: { school: '시험중학교' }, ledgers: { media: [{ id: 'm1', dept: '정보부', mediaType: 'USB 메모리', createdAt: '2026-01-01', updatedAt: '2026-01-01' }] } });
  fs.writeFileSync(path.join(dataDir, 'data.json'), before);

  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'],
    env: { ...process.env, HOME: home, XDG_CONFIG_HOME: path.join(home, '.config'), INFOWORK_UPDATE_URL: `http://127.0.0.1:${port}/latest`, INFOWORK_UPDATE_PUBKEY: kp.publicKey, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' } });
  console.log('launched');
  const p = await app.firstWindow();
  console.log('window');
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  await p.waitForSelector('#nav a');
  await p.waitForTimeout(200); await p.keyboard.press('Escape');
  await p.waitForSelector('.banner.update', { timeout: 8000 });
  console.log('home banner:', (await p.textContent('.banner.update')).trim());
  await p.screenshot({ path: path.join(out, '1_home_banner.png') });
  // 업데이트 서버 말고 다른 곳은 여전히 막혀요
  const blocked = await p.evaluate(() => new Promise((r) => { const i = new Image(); i.onload = () => r('loaded'); i.onerror = () => r('blocked'); i.src = 'https://example.com/x.png'; }));
  console.log('external request from window:', blocked);
  await p.click('[data-go=settings]');
  await p.waitForSelector('#updBox [data-upd-do]');
  await p.$eval('#updateSec', (el) => el.scrollIntoView({ block: 'center' }));
  await p.screenshot({ path: path.join(out, '2_settings.png') });
  await p.click('#updBox [data-upd-do]');
  await p.waitForSelector('.modal');
  await p.screenshot({ path: path.join(out, '3_confirm.png') });
  const closed = new Promise((r) => app.process().on('exit', r));
  await p.click('.modal-foot .btn.primary');
  if (BAD || BADSIG) {
    await p.waitForTimeout(2000);
    console.log('toast:', await p.evaluate(() => document.querySelector('#toast').textContent));
    await app.close();
  } else {
    await Promise.race([closed, new Promise((r) => setTimeout(r, 10000))]);
  }
  srv.close();
  await new Promise((r) => setTimeout(r, 800));
  const ran = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : '(실행 안 됨)';
  const bk = fs.existsSync(path.join(dataDir, 'backups')) ? fs.readdirSync(path.join(dataDir, 'backups')) : [];
  const after = JSON.parse(fs.readFileSync(path.join(dataDir, 'data.json'), 'utf8'));
  console.log('installer:', ran);
  console.log('backups:', bk.join(', '));
  console.log('data kept:', after.ledgers.media.length === 1 && after.ledgers.media[0].id === 'm1');
  console.log('errors:', errs);
})().catch((e) => { console.error(e); process.exit(1); });
