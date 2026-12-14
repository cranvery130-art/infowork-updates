const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1360, height: 900 } });
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto('file://' + process.cwd() + '/renderer/index.html');
  await p.waitForTimeout(400);
  for (let i = 0; i < 4; i++) {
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
