// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
// v2.4 보안점검 ①④: 직접 고르지 않은 폴더는 쓰거나 열지 않고, 직전 백업은 20개만 남는지 확인해요
const { _electron: electron } = require('playwright');
const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
  const pick = fs.mkdtempSync(path.join(os.tmpdir(), 'pick-'));
  const other = fs.mkdtempSync(path.join(os.tmpdir(), 'other-'));
  const app = await electron.launch({ executablePath: require(path.join(__dirname, '..', 'node_modules', 'electron')), args: [path.join(__dirname, '..'), '--no-sandbox'] });
  await app.evaluate(({ dialog, shell }, d) => {
    dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [d] });
    global.__opened = []; shell.openPath = async (p) => { global.__opened.push(p); return ''; };
  }, pick);
  const p = await app.firstWindow();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.waitForSelector('#nav a'); await p.keyboard.press('Escape');
  const bdir = path.join(await app.evaluate(({ app }) => app.getPath('userData')), '기록', 'backups');
  fs.mkdirSync(bdir, { recursive: true });
  for (let i = 0; i < 30; i++) { const f = path.join(bdir, `import-before-2020010${i % 9}-0000${String(i).padStart(2, '0')}.json`); fs.writeFileSync(f, '{}'); const t = new Date(2020, 0, 1, 0, i); fs.utimesSync(f, t, t); }
  const r = await p.evaluate(async ([other]) => {
    const out = {};
    try { await window.api.writeToDir({ dir: other, name: 'x.txt', text: 'a' }); out.unpicked = 'written'; } catch (e) { out.unpicked = 'refused'; }
    try { await window.api.openDir(other); out.openUnpicked = 'opened'; } catch (e) { out.openUnpicked = 'refused'; }
    const d = await window.api.pickDir();
    out.picked = await window.api.writeToDir({ dir: d, name: '../../evil.txt', text: 'a' });
    out.openPicked = await window.api.openDir(d);
    if (!(await window.api.load())) await window.api.save('{}');
    out.newest = await window.api.backupNow('import-before');
    return out;
  }, [other]);
  console.log(r);
  console.log('other dir files:', fs.readdirSync(other));
  console.log('picked dir files:', fs.readdirSync(pick));
  const n = fs.readdirSync(bdir).filter((f) => f.startsWith('import-before')).length;
  console.log('import-before backups kept:', n);
  console.log('opened:', await app.evaluate(() => global.__opened));
  const ok = r.unpicked === 'refused' && r.openUnpicked === 'refused' && fs.readdirSync(other).length === 0 && path.dirname(r.picked) === pick && n === 20 && fs.existsSync(path.join(bdir, r.newest));
  console.log(ok ? 'PASS' : 'FAIL', 'errors:', errs);
  await app.close();
  process.exit(ok ? 0 : 1);
})();
