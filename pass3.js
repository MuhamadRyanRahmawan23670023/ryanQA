const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const shot = (page, n) => page.screenshot({ path: path.join(EVID, n + '.png'), fullPage: true }).then(() => n + '.png').catch(() => null);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();
  const out = { steps: [] };

  await page.goto(BASE + '/harga/', { waitUntil: 'networkidle' }).catch(() => {});
  await sleep(2000);

  out.initial = await page.evaluate(() => {
    const activeSvc = document.querySelector('.ph-tab--active');
    const activeSec = document.querySelector('.ph-section--active');
    const activeCat = document.querySelector('.ppob-cat-tab--active');
    const c = document.querySelector('#ppob-products-container');
    return {
      activeServiceTab: activeSvc?.dataset.section || activeSvc?.innerText?.trim(),
      activeSection: activeSec?.id || null,
      activeCategory: activeCat?.dataset.slug || activeCat?.innerText?.trim() || null,
      containerText: c?.innerText?.trim().slice(0, 120),
      containerVisible: !!c?.offsetParent || (c?.getBoundingClientRect().height > 0),
    };
  });
  out.initial.shot = await shot(page, 'MTC-08b_initial_state');

  // click PPOB service tab if exists
  const svc = page.locator('.ph-tab[data-section="ppob"]').first();
  if (await svc.count()) { await svc.click().catch(() => {}); await sleep(6000); }

  out.afterPpobTab = await page.evaluate(() => {
    const c = document.querySelector('#ppob-products-container');
    return { text: c?.innerText?.trim().slice(0, 200), cards: c?.children.length, rows: document.querySelectorAll('#ppob-products-container tr').length };
  });
  out.afterPpobTab.shot = await shot(page, 'MTC-09b_ppob_loaded');

  const clickCat = async (slug) => {
    await page.locator(`.ppob-cat-tab[data-slug="${slug}"]`).first().click().catch(() => {});
    await sleep(5000);
    return page.evaluate(() => {
      const c = document.querySelector('#ppob-products-container');
      const rows = [...document.querySelectorAll('#ppob-products-container tr')];
      return {
        text: c?.innerText?.trim().slice(0, 160),
        rows: rows.length,
        firstRows: rows.slice(0, 4).map(r => r.innerText.replace(/\s+/g, ' ').trim().slice(0, 100)),
        active: document.querySelector('.ppob-cat-tab--active')?.dataset.slug,
      };
    });
  };

  out.catPln = await clickCat('pln');
  out.catPln.shot = await shot(page, 'MTC-09c_tab_pln_loaded');

  const doSearch = async (kw, name) => {
    await page.locator('#ppob-search').fill(kw);
    await sleep(2500);
    const r = await page.evaluate(() => {
      const c = document.querySelector('#ppob-products-container');
      const rows = [...document.querySelectorAll('#ppob-products-container tr')];
      return { rows: rows.length, text: c?.innerText?.trim().slice(0, 160), empty: /tidak|kosong|not found/i.test(c?.innerText || '') };
    });
    if (name) r.shot = await shot(page, name);
    return r;
  };

  out.searchPLN = await doSearch('PLN', 'MTC-11b_search_PLN');
  out.searchLower = await doSearch('pln', 'MTC-13b_search_lower');
  out.searchPartial = await doSearch('5.000', 'MTC-13c_search_partial');
  out.searchNone = await doSearch('xyzproduk999', 'MTC-12b_search_none');

  // switch tab while search contains text
  await page.locator('#ppob-search').fill('PLN');
  await sleep(1200);
  const beforeTab = await page.inputValue('#ppob-search');
  await page.locator('.ppob-cat-tab[data-slug="pulsa"]').first().click().catch(() => {});
  await sleep(5000);
  out.tabSwitchDuringSearch = await page.evaluate((b) => {
    const c = document.querySelector('#ppob-products-container');
    return { searchBefore: b, searchAfter: document.querySelector('#ppob-search').value, rows: document.querySelectorAll('#ppob-products-container tr').length, text: c?.innerText?.trim().slice(0, 120) };
  }, beforeTab);
  out.tabSwitchDuringSearch.shot = await shot(page, 'MTC-14_tab_switch_with_search');

  // perf: big category
  const t0 = Date.now();
  await page.locator('.ppob-cat-tab[data-slug="data"]').first().click().catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll('#ppob-products-container tr').length > 100, { timeout: 20000 }).catch(() => {});
  out.perfData = { ms: Date.now() - t0, rows: await page.evaluate(() => document.querySelectorAll('#ppob-products-container tr').length) };
  out.perfData.shot = await shot(page, 'MTC-10b_data_category');

  fs.writeFileSync(path.join(__dirname, 'results3.json'), JSON.stringify(out, null, 2));
  await browser.close();
  console.log('DONE3');
})();
