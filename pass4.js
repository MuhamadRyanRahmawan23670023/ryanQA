const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();
  const out = {};

  await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
  await sleep(1500);

  out.presets = await page.evaluate(() => [...document.querySelectorAll('#preset option')].map(o => ({ v: o.value, t: o.textContent.trim() })));

  const vis = async () => page.evaluate(() => {
    const v = (id) => { const e = document.getElementById(id); return e ? !!(e.offsetParent || e.getBoundingClientRect().height) : null; };
    return { ssh: v('group-ssh'), v2ray: v('group-v2ray'), wildcard: v('wildcard-field') };
  });

  out.visibilityPerPreset = [];
  for (const p of out.presets.filter(x => x.v)) {
    await page.selectOption('#preset', p.v).catch(() => {});
    await sleep(250);
    out.visibilityPerPreset.push({ preset: p.v, ...(await vis()) });
  }

  const fillAll = async () => {
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
    await sleep(1000);
    await page.selectOption('#preset', (await page.evaluate(() => [...document.querySelectorAll('#preset option')].map(o => o.value).filter(Boolean)))[0]);
    await page.fill('#host', 'sg1.example.com');
    await page.fill('#port', '443');
    await page.fill('#username', 'user');
    await page.fill('#password', 'pass');
    await page.fill('#name', 'MY CONFIG');
    await sleep(200);
  };

  const grab = async (tag) => {
    try {
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 20000 }),
        page.locator('button[type="submit"], button:has-text("Generate")').first().click(),
      ]);
      const f = path.join(EVID, 'downloads', `${tag}_${dl.suggestedFilename()}`);
      await dl.saveAs(f);
      const buf = fs.readFileSync(f);
      return { ok: true, file: path.basename(f), bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex').slice(0, 32), printableRatio: (buf.toString('latin1').match(/[\x20-\x7e]/g) || []).length / buf.length };
    } catch (e) {
      const body = await page.evaluate(() => document.body.innerText.slice(0, 200)).catch(() => null);
      return { ok: false, error: String(e.message).split('\n')[0], pageText: body };
    }
  };

  await fillAll();
  out.off = await grab('off');
  await page.locator('#enhanced').check().catch(() => {});
  await sleep(500);
  out.onVis = await vis();
  out.on = await grab('on');

  // empty name -> default filename
  await fillAll();
  await page.fill('#name', '');
  out.emptyName = await grab('noname');
  await page.screenshot({ path: path.join(EVID, 'MTC-28_empty_name.png'), fullPage: true }).catch(() => {});

  fs.writeFileSync(path.join(__dirname, 'results4.json'), JSON.stringify(out, null, 2));
  await browser.close();
  console.log('DONE4');
})();
