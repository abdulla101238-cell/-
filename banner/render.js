// Renders banner.html to a print PDF (850 × 2000 mm, vector) and PNG previews.
const { chromium } = require('playwright');
const path = require('path');
const dir = __dirname; const url = 'file://' + path.join(dir, 'banner.html');
(async () => {
  const b = await chromium.launch();
  // preview: 1rem = 0.5px → 425 × 1000 CSS px
  const prev = async (scale, out) => {
    const p = await b.newPage({ viewport: { width: 425, height: 1000 }, deviceScaleFactor: scale });
    await p.goto(url); await p.addStyleTag({ content: 'html{--mm:.5px}' }); await p.evaluate(() => document.fonts.ready); await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(dir, out) }); await p.close();
  };
  await prev(2, 'banner-preview.png');
  await prev(8.82, 'banner-print.png'); // 3748 × 8820 px (~112 dpi at 85 × 200 cm)
  const p = await b.newPage(); await p.goto(url); await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: path.join(dir, 'banner-85x200cm.pdf'), width: '850mm', height: '2000mm', printBackground: true, pageRanges: '1' });
  await b.close();
})();
