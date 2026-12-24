const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + process.cwd() + '/renderer/index.html');
  await p.waitForTimeout(400);
  const pages = await p.$$eval('[data-g=tab]', (a) => a.length); // v2.6 새 설치는 2쪽(화면·대장 만드는 순서)
  for (let i = 0; i < pages; i++) {
    await p.screenshot({ path: `test/guide/0${i + 1}.png` });
    await p.click('[data-g=next]');
    await p.waitForTimeout(100);
  }
  console.log('closed:', !(await p.$('.guide-wrap')));
  await p.click('#guideBtn');
  console.log('reopened:', !!(await p.$('.guide-wrap')));
  await p.keyboard.press('Escape');
  await p.screenshot({ path: 'test/guide/05_home.png' });
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
