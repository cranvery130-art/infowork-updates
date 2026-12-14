// 브라우저로 여는 한 파일짜리 버전(정보업무프로그램.html)을 만들어요.
// 설치가 막힌 PC에서 크롬·엣지로 열어 쓸 수 있어요. 기록은 그 브라우저 안에 저장돼요.
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..', 'renderer');
let html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; frame-src about: data:; connect-src 'none'">`);
html = html.replace(/<link rel="stylesheet" href="style.css">/, () => `<style>\n${fs.readFileSync(path.join(R, 'style.css'), 'utf8')}\n</style>`);
html = html.replace('src="brand.png"', () => `src="data:image/png;base64,${fs.readFileSync(path.join(R, 'brand.png')).toString('base64')}"`);
html = html.replace(/<script src="([^"]+)"><\/script>/g, (_, src) => {
  const code = fs.readFileSync(path.join(R, src), 'utf8').replace(/<\/script/gi, '<\\/script');
  return `<script>\n${code}\n</script>`;
});
const out = process.argv[2] || path.join(__dirname, '..', 'dist', '정보업무프로그램_브라우저판.html');
fs.writeFileSync(out, html, 'utf8');
console.log('written', out, (html.length / 1024).toFixed(0) + 'KB');
