// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
// 정보업무 프로그램 - 데스크톱 앱(일렉트론) 메인 프로세스
// 데이터는 이 PC의 사용자 폴더(%APPDATA%\정보업무 프로그램\기록\data.json)에만 저장하고, 인터넷 연결은 모두 막아요.
const { app, BrowserWindow, ipcMain, dialog, shell, session, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

app.setName('정보업무 프로그램');
// 기록 폴더: %APPDATA%\정보업무 프로그램 (설치판·바로 실행판이 같은 기록을 써요)
app.setPath('userData', path.join(app.getPath('appData'), '정보업무 프로그램'));
const DATA_DIR = path.join(app.getPath('userData'), '기록');
const DATA_FILE = path.join(DATA_DIR, 'data.json');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');

if (!app.requestSingleInstanceLock()) app.quit();

let win;
function createWindow() {
  win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    title: '정보업무 프로그램',
    backgroundColor: '#f4f6f8',
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

app.whenReady().then(() => {
  // 외부 전송 차단: http/https/ws 요청은 모두 막아요.
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (_d, cb) => cb({ cancel: true }));
  session.defaultSession.setPermissionRequestHandler((_wc, _p, cb) => cb(false));
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: '파일', submenu: [{ role: 'reload', label: '새로 고침' }, { type: 'separator' }, { role: 'quit', label: '끝내기' }] },
    { label: '보기', submenu: [{ role: 'zoomIn', label: '크게' }, { role: 'zoomOut', label: '작게' }, { role: 'resetZoom', label: '원래 크기' }, { type: 'separator' }, { role: 'togglefullscreen', label: '전체 화면' }] },
    { label: '편집', submenu: [{ role: 'undo', label: '실행 취소' }, { role: 'redo', label: '다시 실행' }, { type: 'separator' }, { role: 'cut', label: '잘라내기' }, { role: 'copy', label: '복사' }, { role: 'paste', label: '붙여넣기' }, { role: 'selectAll', label: '모두 선택' }] },
  ]));
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// ------------------------------------------------------------ 데이터 저장
ipcMain.handle('data:load', () => {
  try { return fs.existsSync(DATA_FILE) ? fs.readFileSync(DATA_FILE, 'utf8') : null; } catch (e) { return null; }
});

ipcMain.handle('data:save', (_e, text) => {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, text, 'utf8');
  fs.renameSync(tmp, DATA_FILE); // 쓰는 도중 꺼져도 원래 파일이 깨지지 않게
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const d = new Date();
    const name = `data-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}.json`;
    fs.writeFileSync(path.join(BACKUP_DIR, name), text, 'utf8');
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => /^data-\d{8}\.json$/.test(f)).sort();
    for (const f of files.slice(0, Math.max(0, files.length - 30))) fs.unlinkSync(path.join(BACKUP_DIR, f));
  } catch (e) { /* 자동 백업 실패는 무시 */ }
  return true;
});

ipcMain.handle('data:path', () => DATA_FILE);
// 업데이트·불러오기 직전 백업처럼 쌓이는 파일은 최근 것만 남겨요(오래된 것부터 지움)
function trimBackups(re, keep) {
  try {
    const files = fs.readdirSync(BACKUP_DIR).filter((f) => re.test(f))
      .map((f) => ({ f, t: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs })).sort((a, b) => a.t - b.t);
    for (const x of files.slice(0, Math.max(0, files.length - keep))) fs.unlinkSync(path.join(BACKUP_DIR, x.f));
  } catch (e) { /* 정리 실패는 무시 */ }
}
// 옛 기록 불러오기처럼 기록이 한꺼번에 바뀌기 직전에 따로 백업해 둬요
ipcMain.handle('data:backupNow', (_e, tag) => {
  if (!fs.existsSync(DATA_FILE)) return null;
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const d = new Date(), p2 = (n) => String(n).padStart(2, '0');
  const name = `${String(tag || 'before').replace(/[^a-z0-9-]/gi, '')}-${d.getFullYear()}${p2(d.getMonth() + 1)}${p2(d.getDate())}-${p2(d.getHours())}${p2(d.getMinutes())}${p2(d.getSeconds())}.json`;
  fs.copyFileSync(DATA_FILE, path.join(BACKUP_DIR, name));
  const now = new Date(); fs.utimesSync(path.join(BACKUP_DIR, name), now, now);
  trimBackups(/^(?!data-\d{8}\.json$).+\.json$/, 20);
  return name;
});
ipcMain.handle('app:version', () => app.getVersion());
ipcMain.handle('data:openFolder', () => shell.openPath(DATA_DIR));

// ------------------------------------------------------------ 파일 저장·열기
ipcMain.handle('file:save', async (_e, { name, text, base64, filters }) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), name), filters });
  if (r.canceled || !r.filePath) return false;
  fs.writeFileSync(r.filePath, base64 ? Buffer.from(base64, 'base64') : text, base64 ? undefined : 'utf8');
  return true;
});

// 기록 정리: 폴더 하나를 고르고 그 안에 파일 여러 개를 저장해요
ipcMain.handle('dir:pick', async () => {
  const r = await dialog.showOpenDialog(win, { title: '내보낼 폴더 고르기', defaultPath: app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
  if (r.canceled || !r.filePaths[0]) return null;
  PICKED_DIRS.add(path.resolve(r.filePaths[0]));
  return r.filePaths[0];
});
// 화면이 보낸 폴더는 믿지 않아요: 이번에 선생님이 대화상자로 직접 고른 폴더만 쓰고 열어요
const PICKED_DIRS = new Set();
function pickedDir(dir) {
  const d = path.resolve(String(dir || ''));
  if (!PICKED_DIRS.has(d)) throw new Error('직접 고른 폴더가 아니어서 쓰지 않았어요.');
  return d;
}

ipcMain.handle('dir:write', (_e, { dir, name, text, base64 }) => {
  dir = pickedDir(dir);
  const safe = path.basename(String(name)).replace(/[\\/:*?"<>|]/g, '_').replace(/^\.+/, '_') || '기록';
  let target = path.join(dir, safe);
  const ext = path.extname(safe), stem = safe.slice(0, safe.length - ext.length);
  for (let i = 2; fs.existsSync(target); i++) target = path.join(dir, `${stem}(${i})${ext}`);
  fs.writeFileSync(target, base64 ? Buffer.from(base64, 'base64') : text, base64 ? undefined : 'utf8');
  const size = fs.statSync(target).size;
  if (!size) throw new Error('빈 파일이 만들어졌어요: ' + target);
  return target;
});

ipcMain.handle('dir:open', (_e, dir) => {
  const d = pickedDir(dir);
  if (!fs.statSync(d).isDirectory()) return false; // 폴더만 열어요(실행 파일은 열지 않아요)
  return shell.openPath(d);
});
// 구글 공유판 주소만 기본 브라우저로 열어요(다른 주소는 열지 않아요).
ipcMain.handle('open:external', (_e, url) => {
  if (typeof url !== 'string' || !/^https:\/\/(script\.google\.com|yangssaem\.com)\//.test(url)) return false;
  shell.openExternal(url);
  return true;
});

// 옛 기록 불러오기: 엑셀·CSV 파일을 골라 내용(base64)과 이름을 돌려줘요
ipcMain.handle('file:openBinary', async (_e, { filters }) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  const st = fs.statSync(r.filePaths[0]);
  if (st.size > 30 * 1048576) throw new Error('파일이 너무 커요(30MB까지).');
  return { name: path.basename(r.filePaths[0]), base64: fs.readFileSync(r.filePaths[0]).toString('base64') };
});

// 직접 만든 대장의 원본 서식 열기(v2.6): 기록 안에 보관한 서식을 기록 폴더\서식 에 꺼내 한글·엑셀로 열어요.
// 서식 파일 형식(xlsx·hwp·hwpx·csv)만 열고, 이름은 프로그램이 정해요(실행 파일은 열지 않아요).
const FORM_DIR = path.join(DATA_DIR, '서식');
ipcMain.handle('form:open', async (_e, { name, base64 }) => {
  const ext = (String(name || '').match(/\.(xlsx|hwp|hwpx|csv)$/i) || [])[1];
  if (!ext || typeof base64 !== 'string' || base64.length > 8 * 1048576) return false;
  const stem = path.basename(String(name)).slice(0, -(ext.length + 1)).replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '_').slice(0, 80) || '서식';
  fs.mkdirSync(FORM_DIR, { recursive: true });
  const buf = Buffer.from(base64, 'base64');
  let target = '';
  for (let i = 1; i < 20 && !target; i++) { // 한글·엑셀에서 열어 둔 파일은 덮어쓸 수 없어서 이름 뒤에 (2)를 붙여요
    const t = path.join(FORM_DIR, `${stem}${i > 1 ? `(${i})` : ''}.${ext.toLowerCase()}`);
    if (path.dirname(t) !== FORM_DIR) return false;
    try { fs.writeFileSync(t, buf); target = t; } catch (e) { /* 다음 이름으로 */ }
  }
  if (!target) return false;
  const err = await shell.openPath(target);
  return !err;
});

ipcMain.handle('file:open', async (_e, { filters }) => {
  const r = await dialog.showOpenDialog(win, { properties: ['openFile'], filters });
  if (r.canceled || !r.filePaths[0]) return null;
  return fs.readFileSync(r.filePaths[0], 'utf8');
});

// ------------------------------------------------------------ 인쇄·PDF
async function loadHidden(html) {
  const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
  const file = path.join(app.getPath('temp'), `infowork-print-${Date.now()}.html`);
  fs.writeFileSync(file, html, 'utf8');
  await w.loadFile(file);
  return { w, cleanup: () => { try { fs.unlinkSync(file); } catch (e) {} if (!w.isDestroyed()) w.destroy(); } };
}

ipcMain.handle('print:html', async (_e, html, opts) => {
  const { w, cleanup } = await loadHidden(html);
  return new Promise((resolve) => {
    w.webContents.print({ silent: false, printBackground: true, landscape: !!(opts && opts.landscape) }, (ok) => { cleanup(); resolve(ok); });
  });
});

ipcMain.handle('print:pdf', async (_e, html, opts) => {
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `${(opts && opts.name) || '대장'}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
  if (r.canceled || !r.filePath) return false;
  const { w, cleanup } = await loadHidden(html);
  try {
    const buf = await w.webContents.printToPDF({ pageSize: 'A4', landscape: !!(opts && opts.landscape), printBackground: true, preferCSSPageSize: true });
    fs.writeFileSync(r.filePath, buf);
    shell.openPath(r.filePath);
    return true;
  } finally { cleanup(); }
});

// ------------------------------------------------------------ 업데이트
// 공개 저장소의 "최신 릴리스"만 확인해요. 기록 파일은 보내지 않고, 버전 번호와 설치 파일만 받아요.
// 받은 설치 파일은 SHA256SUMS.txt와 맞는지 확인한 뒤에만 실행해요.
const UPDATE_REPO = 'cranvery130-art/infowork-updates';
// 시험용 환경 변수는 개발 중(설치 파일로 묶지 않은 상태)에만 받아요. 설치된 프로그램은 무시해요.
const TEST_ENV = app.isPackaged ? {} : process.env;
const UPDATE_URL = TEST_ENV.INFOWORK_UPDATE_URL || `https://api.github.com/repos/${UPDATE_REPO}/releases/latest`;
const UPDATE_PAGE = `https://github.com/${UPDATE_REPO}/releases/latest`;
// 릴리스 서명 확인용 공개 열쇠(Ed25519). 짝이 되는 비밀 열쇠는 배포 저장소의 비밀 금고(GitHub Secrets)에만 있어요.
// 두 개까지 믿어요: [0] 지금 쓰는 열쇠, [1] 예비 열쇠(비밀 열쇠는 배포 담당자 구글 드라이브에 보관).
// 지금 열쇠를 잃어버려도 예비 열쇠로 서명하면 자동 업데이트가 끊기지 않아요. 그때 새 예비 열쇠를 [1]에 넣어요.
// 비어 있으면 서명 확인을 할 수 없어서 자동 업데이트를 하지 않아요.
const UPDATE_PUBKEYS = TEST_ENV.INFOWORK_UPDATE_PUBKEY ? [TEST_ENV.INFOWORK_UPDATE_PUBKEY] : [
  // [0] 지금 열쇠 (2026-12-21)
  `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAvsHH9K6g+91PMigONzUk1cpNnesGUlHbdggW+EO8l1M=
-----END PUBLIC KEY-----`,
  // [1] 예비 열쇠 (2026-12-21, 비밀 열쇠는 금고에 넣지 않음)
  `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEA8WGPwqNHV1mqzVNRbv09YAJTakTu92XCs4YzAIOri9s=
-----END PUBLIC KEY-----`,
].filter((k) => k && k.includes('PUBLIC KEY'));
// 배포 담당자 도구(서명 열쇠 만들기·릴리스 서명)는 --release-tools 로 켤 때만 보여요. 일반 사용자 화면에는 없어요.
const RELEASE_TOOLS = !app.isPackaged || process.argv.includes('--release-tools');
const UPDATE_HOSTS = ['api.github.com', 'github.com', 'objects.githubusercontent.com', 'release-assets.githubusercontent.com', 'github-releases.githubusercontent.com'];
let upSession = null;
let upInfo = null; // { version, notes, setupUrl, sumsUrl, name }
let upFile = null;

function updaterSession() {
  if (upSession) return upSession;
  upSession = session.fromPartition('infowork-updater');
  const testHost = TEST_ENV.INFOWORK_UPDATE_URL ? new URL(TEST_ENV.INFOWORK_UPDATE_URL).host : null;
  // 업데이트 확인에 필요한 깃허브 주소만 열어요.
  upSession.webRequest.onBeforeRequest((d, cb) => {
    let ok = false;
    try { const u = new URL(d.url); ok = (u.protocol === 'https:' && UPDATE_HOSTS.includes(u.hostname)) || (testHost && u.host === testHost); } catch (e) {}
    cb({ cancel: !ok });
  });
  return upSession;
}

function cmpVer(a, b) {
  const pa = String(a).replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/i, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) { if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) > (pb[i] || 0) ? 1 : -1; }
  return 0;
}

ipcMain.handle('update:check', async () => {
  const cur = app.getVersion();
  try {
    const res = await updaterSession().fetch(UPDATE_URL, { headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'InfoWork-Updater' } });
    if (res.status === 404) return { ok: true, current: cur, latest: cur, hasUpdate: false, note: '아직 올라온 업데이트가 없어요.' };
    if (!res.ok) throw new Error('업데이트 서버 응답 ' + res.status);
    const j = await res.json();
    const latest = String(j.tag_name || '').replace(/^v/i, '');
    const assets = j.assets || [];
    const setup = assets.find((a) => /^InfoWork-Setup-[\d.]+\.exe$/i.test(a.name));
    const sums = assets.find((a) => /^SHA256SUMS\.txt$/i.test(a.name));
    const sig = assets.find((a) => /^SHA256SUMS\.txt\.sig$/i.test(a.name));
    upInfo = latest && setup && sums && sig ? { version: latest, notes: String(j.body || '').slice(0, 3000), setupUrl: setup.browser_download_url, sumsUrl: sums.browser_download_url, sigUrl: sig.browser_download_url, name: setup.name, size: setup.size } : null;
    return { ok: true, current: cur, latest: latest || cur, hasUpdate: !!upInfo && cmpVer(latest, cur) > 0, notes: upInfo ? upInfo.notes : '', size: upInfo ? upInfo.size : 0, portable: !!process.env.PORTABLE_EXECUTABLE_FILE, page: UPDATE_PAGE };
  } catch (e) {
    return { ok: false, current: cur, error: '인터넷에 연결되지 않았거나 업데이트 서버에 닿지 않았어요.' };
  }
});

ipcMain.handle('update:download', async (e) => {
  if (!upInfo) throw new Error('먼저 업데이트를 확인해 주세요.');
  const ses = updaterSession();
  if (!UPDATE_PUBKEYS.length) throw new Error('이 버전에는 서명 확인 열쇠가 없어서 자동 업데이트를 할 수 없어요. 양쌤스튜디오에서 새 설치 파일을 받아 주세요.');
  const sumsBuf = Buffer.from(await (await ses.fetch(upInfo.sumsUrl, { headers: { 'User-Agent': 'InfoWork-Updater' } })).arrayBuffer());
  const sigB64 = (await (await ses.fetch(upInfo.sigUrl, { headers: { 'User-Agent': 'InfoWork-Updater' } })).text()).trim();
  let okSig = false;
  for (const k of UPDATE_PUBKEYS) { try { if (require('crypto').verify(null, sumsBuf, k, Buffer.from(sigB64, 'base64'))) { okSig = true; break; } } catch (er) { /* 다음 열쇠 */ } }
  if (!okSig) throw new Error('서명이 맞지 않아요. 공식 배포가 아닐 수 있어 설치하지 않았어요.');
  const sumsText = sumsBuf.toString('utf8');
  const line = sumsText.split(/\r?\n/).find((l) => l.trim().endsWith(upInfo.name));
  const want = line ? line.trim().split(/\s+/)[0].toLowerCase() : '';
  if (!/^[0-9a-f]{64}$/.test(want)) throw new Error('확인용 파일(SHA256SUMS)에 설치 파일 정보가 없어요.');
  const res = await ses.fetch(upInfo.setupUrl, { headers: { 'User-Agent': 'InfoWork-Updater' } });
  if (!res.ok || !res.body) throw new Error('설치 파일을 받지 못했어요 (' + res.status + ').');
  const total = Number(res.headers.get('content-length')) || upInfo.size || 0;
  const dir = path.join(app.getPath('temp'), 'infowork-update');
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, upInfo.name);
  const hash = require('crypto').createHash('sha256');
  const out = fs.createWriteStream(target);
  const reader = res.body.getReader();
  let got = 0, lastPct = -1;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    const buf = Buffer.from(value);
    hash.update(buf); got += buf.length;
    if (!out.write(buf)) await new Promise((r) => out.once('drain', r));
    const pct = total ? Math.floor((got / total) * 100) : 0;
    if (pct !== lastPct) { lastPct = pct; try { e.sender.send('update:progress', { got, total, pct }); } catch (er) {} }
  }
  await new Promise((r, j) => out.end((err) => (err ? j(err) : r())));
  const have = hash.digest('hex');
  if (have !== want) { try { fs.unlinkSync(target); } catch (er) {} throw new Error('받은 설치 파일이 확인용 값과 달라요. 설치하지 않았어요.'); }
  upFile = target;
  return { ok: true, version: upInfo.version };
});

// 설치 전에 기록을 한 번 더 백업하고, 설치 파일을 띄운 뒤 프로그램을 닫아요.
ipcMain.handle('update:install', () => {
  if (!upFile || !fs.existsSync(upFile)) throw new Error('받은 설치 파일이 없어요.');
  let backup = '';
  try {
    if (fs.existsSync(DATA_FILE)) {
      fs.mkdirSync(BACKUP_DIR, { recursive: true });
      backup = path.join(BACKUP_DIR, `update-before-v${upInfo.version}-from-v${app.getVersion()}.json`);
      fs.copyFileSync(DATA_FILE, backup);
      const now = new Date(); fs.utimesSync(backup, now, now); // 윈도우는 복사해도 옛 시각이 남아서 지금 시각으로 바꿔요
      trimBackups(/^(?!data-\d{8}\.json$).+\.json$/, 20);
    }
  } catch (er) { throw new Error('업데이트 전 기록 백업에 실패해서 멈췄어요: ' + er.message); }
  const { spawn } = require('child_process');
  if (process.platform !== 'win32') { try { fs.chmodSync(upFile, 0o755); } catch (er) {} }
  spawn(upFile, ['/UPDATE'], { detached: true, stdio: 'ignore' }).unref();
  setTimeout(() => app.quit(), 300);
  return { ok: true, backup };
});

ipcMain.handle('update:page', () => { shell.openExternal(UPDATE_PAGE); return true; });

// ------------------------------------------------------------ 배포 담당자 도구 (릴리스 서명)
// 비밀 열쇠는 암호로 잠가 파일로만 저장해요. 프로그램은 열쇠를 따로 보관하지 않아요.
ipcMain.handle('app:releaseTools', () => RELEASE_TOOLS);
ipcMain.handle('sign:genkey', async (_e, pass) => {
  if (!RELEASE_TOOLS) throw new Error('배포 담당자 도구가 꺼져 있어요.');
  if (typeof pass !== 'string' || pass.length < 8) throw new Error('암호는 8자 이상으로 정해 주세요.');
  const r = await dialog.showSaveDialog(win, { title: '서명 열쇠 저장 (저장한 뒤 깃허브 비밀 금고에 넣어요)', defaultPath: path.join(app.getPath('documents'), 'infowork-서명열쇠.pem'), filters: [{ name: '열쇠 파일', extensions: ['pem'] }] });
  if (r.canceled || !r.filePath) return null;
  const { publicKey, privateKey } = require('crypto').generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem', cipher: 'aes-256-cbc', passphrase: pass },
  });
  if (fs.existsSync(r.filePath)) throw new Error('같은 이름의 열쇠 파일이 이미 있어요. 다른 이름으로 저장해 주세요.');
  fs.writeFileSync(r.filePath, privateKey, { mode: 0o600 });
  fs.writeFileSync(r.filePath.replace(/\.pem$/i, '') + '-공개열쇠.txt', publicKey);
  return { file: r.filePath, publicKey };
});
ipcMain.handle('sign:sign', async (_e, pass) => {
  if (!RELEASE_TOOLS) throw new Error('배포 담당자 도구가 꺼져 있어요.');
  const k = await dialog.showOpenDialog(win, { title: '서명 열쇠 파일 고르기', properties: ['openFile'], filters: [{ name: '열쇠 파일', extensions: ['pem'] }] });
  if (k.canceled || !k.filePaths[0]) return null;
  const f = await dialog.showOpenDialog(win, { title: '릴리스의 SHA256SUMS.txt 고르기', properties: ['openFile'], filters: [{ name: 'SHA256SUMS.txt', extensions: ['txt'] }] });
  if (f.canceled || !f.filePaths[0]) return null;
  const crypto = require('crypto');
  let key;
  try { key = crypto.createPrivateKey({ key: fs.readFileSync(k.filePaths[0], 'utf8'), passphrase: String(pass || '') }); } catch (er) { throw new Error('열쇠를 열지 못했어요. 암호를 확인해 주세요.'); }
  const data = fs.readFileSync(f.filePaths[0]);
  if (!/^[0-9a-f]{64}\s+InfoWork-Setup-[\d.]+\.exe\s*$/i.test(data.toString('utf8').trim())) throw new Error('릴리스의 SHA256SUMS.txt가 아닌 것 같아요.');
  const sig = crypto.sign(null, data, key).toString('base64');
  const out = f.filePaths[0] + '.sig';
  fs.writeFileSync(out, sig + '\n');
  return { file: out, line: data.toString('utf8').trim() };
});
