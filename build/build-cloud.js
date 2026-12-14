// 구글 공유판(Apps Script 웹 앱) 파일 3개를 만들어요: Code.gs, Index.html, appsscript.json
// 구글 Apps Script 편집기에 그대로 붙여 넣으면 돼요.
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'renderer');
const OUT = process.argv[2] || path.join(__dirname, '..', 'dist', 'cloud');
fs.mkdirSync(OUT, { recursive: true });
let html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\n?/, '');
html = html.replace(/<link rel="stylesheet" href="style.css">/, () => `<style>\n${fs.readFileSync(path.join(R, 'style.css'), 'utf8')}\n</style>`);
html = html.replace(/<script src="vendor\/exceljs.min.js"><\/script>/, '<script src="https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"></script>');
html = html.replace('<script src="store.js"></script>', '<script src="store.js"></script>\n<script src="store-cloud.js"></script>');
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  if (/^https?:/.test(src)) return `<script src="${src}"></script>`;
  const code = fs.readFileSync(path.join(R, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  if (code.includes('<?')) throw new Error(src + ' 안에 <? 가 있어서 Apps Script 템플릿과 겹쳐요.');
  return `<script>\n${code}\n</script>`;
});
html = html.replace('<div id="modal-root"></div>', '<div id="modal-root"></div>\n<script>window.CLOUD = { ledger: <?!= JSON.stringify(ledger) ?> };</script>');
html = html.replace('<span class="top-sub">저장매체 보안관리 대장</span>', '<span class="top-sub">구글 공유판</span>');
fs.writeFileSync(path.join(OUT, 'Index.html'), html, 'utf8');
fs.copyFileSync(path.join(__dirname, '..', 'cloud', 'Code.gs'), path.join(OUT, 'Code.gs'));
fs.writeFileSync(path.join(OUT, 'appsscript.json'), JSON.stringify({
  timeZone: 'Asia/Seoul',
  exceptionLogging: 'STACKDRIVER',
  runtimeVersion: 'V8',
  oauthScopes: ['https://www.googleapis.com/auth/spreadsheets', 'https://www.googleapis.com/auth/userinfo.email'],
  webapp: { executeAs: 'USER_ACCESSING', access: 'ANYONE' },
}, null, 2));
console.log('written', OUT, (html.length / 1024).toFixed(0) + 'KB');
