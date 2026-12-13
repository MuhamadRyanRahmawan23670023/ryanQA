const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
fs.mkdirSync(EVID, { recursive: true });
fs.mkdirSync(path.join(EVID, 'downloads'), { recursive: true });

const results = { startedAt: new Date().toISOString(), pages: {}, checks: [], console: {} };
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function shot(page, name) {
  const f = path.join(EVID, name.replace(/[^a-z0-9._-]/gi, '_') + '.png');
  return page.screenshot({ path: f, fullPage: true }).then(() => path.basename(f)).catch(() => null);
}

async function openPage(ctx, url, id) {
  const page = await ctx.newPage();
  const errors = [];
  const failed = [];
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e.message).slice(0, 300)));
  page.on('requestfailed', r => failed.push(r.url().slice(0, 120) + ' :: ' + (r.failure()?.errorText || '')));

  let status = null, err = null;
  try {
    const resp = await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    status = resp ? resp.status() : null;
  } catch (e) { err = String(e.message).split('\n')[0]; }

  await sleep(2500);
  const title = await page.title().catch(() => '');
  const shotName = await shot(page, `${id}_${url.replace(/[^a-z0-9]/gi, '_') || 'home'}`);

  const info = await page.evaluate(() => {
    const imgs = [...document.images];
    return {
      h1: document.querySelector('h1')?.innerText?.trim().slice(0, 160) || null,
      visibleModal: [...document.querySelectorAll('[role="dialog"],[class*="modal"],[class*="popup"]')]
        .filter(el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 50 && r.height > 50 && s.display !== 'none' && s.visibility !== 'hidden' && s.opacity !== '0'; })
        .map(el => ({ cls: el.className?.toString().slice(0, 80), text: el.innerText?.trim().replace(/\s+/g, ' ').slice(0, 120) })),
      brokenImages: imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.currentSrc || i.src).slice(0, 10),
      imgCount: imgs.length,
      bodyTextLen: document.body.innerText.length,
      cfChallenge: /just a moment|cf-challenge|challenge-platform/i.test(document.documentElement.innerHTML),
    };
  }).catch(() => ({}));

  results.console[url] = { consoleErrors: errors, failedRequests: failed.slice(0, 10) };
  results.pages[url] = { id, status, title, shot: shotName, err, ...info };
  return page;
}

async function captureInit(ctx) {
  const page = await ctx.newPage();
  let popupFirst = null, popupSecond = null, closeBtn = null;
  try {
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(3000);
    const detect = () => page.evaluate(() => {
      const els = [...document.querySelectorAll('[role="dialog"],[class*="modal"],[class*="popup"],[class*="promo"]')]
        .filter(el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 60 && r.height > 60 && s.display !== 'none' && s.visibility !== 'hidden' && parseFloat(s.opacity) > 0.1; });
      const cand = els.map(el => {
        const btn = el.querySelector('button[aria-label],button[class*="close"],.close,[type="button"]');
        return { cls: el.className?.toString().slice(0, 100), text: el.innerText?.trim().replace(/\s+/g, ' ').slice(0, 150), hasClose: !!btn };
      });
      return cand;
    });
    popupFirst = await detect();
    results.checks.push({ id: 'MTC-02', item: 'Popup promo saat kunjungan pertama', found: popupFirst, shot: await shot(page, 'MTC-02_popup_first') });

    // try close then reload
    await page.evaluate(() => {
      const els = [...document.querySelectorAll('[role="dialog"],[class*="modal"],[class*="popup"],[class*="promo"]')]
        .filter(el => { const r = el.getBoundingClientRect(); return r.width > 60 && r.height > 60; });
      for (const el of els) {
        const btn = el.querySelector('button[aria-label],button[class*="close"],.close,[type="button"]');
        if (btn) { btn.click(); return; }
      }
    }).catch(() => {});
    await sleep(1200);
    await shot(page, 'MTC-03_popup_closed');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await sleep(3000);
    popupSecond = await detect();
    results.checks.push({ id: 'MTC-03', item: 'Popup muncul lagi setelah refresh', found: popupSecond, shot: await shot(page, 'MTC-03_popup_after_refresh') });

    // nav + whatsapp
    const links = await page.evaluate(() => {
      const as = [...document.querySelectorAll('a')].map(a => ({ t: (a.innerText || '').trim().slice(0, 40), h: a.getAttribute('href') || '' }));
      return { wa: as.filter(x => /wa\.me|whatsapp/i.test(x.h)).map(x => x.h).slice(0, 3), nav: as.filter(x => /^\/[a-z0-9\-\/]*$/.test(x.h)).slice(0, 20) };
    }).catch(() => ({}));
    results.checks.push({ id: 'MTC-06', item: 'Link WhatsApp di landing', found: links.wa, nav: links.nav });
  } catch (e) {
    results.checks.push({ id: 'MTC-02/03/06', item: 'Landing checks error', error: String(e.message).split('\n')[0] });
  } finally { await page.close(); }
}

async function captureHarga(ctx) {
  const page = await ctx.newPage();
  const out = {};
  try {
    await page.goto(BASE + '/harga/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(2500);
    out.tabs = await page.evaluate(() => {
      const t = document.querySelector('#ppob-cat-tabs');
      if (!t) return { found: false };
      const items = [...t.querySelectorAll('[data-slug]')];
      return { found: true, count: items.length, slugs: items.map(i => i.getAttribute('data-slug')), labels: items.map(i => i.innerText.trim()) };
    });
    out.shotTabs = await shot(page, 'MTC-08_tabs');

    // click PLN then Data
    const clickSlug = async (slug) => {
      const el = page.locator(`[data-slug="${slug}"]`).first();
      await el.click({ timeout: 8000 }).catch(() => {});
      await sleep(2000);
      return page.evaluate(() => {
        const c = document.querySelector('#ppob-products-container');
        return { text: (c?.innerText || '').replace(/\s+/g, ' ').slice(0, 400), cards: c ? c.children.length : 0 };
      });
    };
    out.pln = await clickSlug('pln');
    out.shotPln = await shot(page, 'MTC-09_tab_pln');
    out.data = await clickSlug('data');

    // search
    const search = async (kw, shotName) => {
      const s = page.locator('#ppob-search').first();
      await s.fill('', { timeout: 8000 }).catch(() => {});
      await s.fill(kw, { timeout: 8000 }).catch(() => {});
      await sleep(2000);
      const r = await page.evaluate(() => {
        const c = document.querySelector('#ppob-products-container');
        return { text: (c?.innerText || '').replace(/\s+/g, ' ').slice(0, 500), cards: c ? c.children.length : 0, html: (c?.innerHTML || '').length };
      });
      if (shotName) r.shot = await shot(page, shotName);
      return r;
    };
    await clickSlug('pln');
    out.searchPLN = await search('PLN', 'MTC-11_search_PLN');
    out.searchLower = await search('pln', 'MTC-13_search_lowercase');
    out.searchNone = await search('xyzproduk999', 'MTC-12_search_none');

    // tab switch while search active
    out.searchThenTab = await clickSlug('games');
  } catch (e) { out.error = String(e.message).split('\n')[0]; }
  results.checks.push({ id: 'MTC-08..16', item: 'Harga: tab + search', detail: out });
  await page.close();
}

async function captureGenerator(ctx) {
  const page = await ctx.newPage();
  const out = {};
  try {
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(2000);

    out.fields = await page.evaluate(() => [...document.querySelectorAll('form [id]')].map(e => ({ id: e.id, type: e.type, required: !!e.required, min: e.min || null, max: e.max || null })));
    out.shotForm = await shot(page, 'MTC-17_form_fields');

    const fill = async (vals) => {
      for (const [k, v] of Object.entries(vals)) {
        const loc = page.locator('#' + k).first();
        if (k === 'enhanced') await loc.setChecked(!!v, { timeout: 5000 }).catch(() => {});
        else await loc.fill(String(v), { timeout: 5000 }).catch(() => {});
      }
    };

    // valid submit + download
    let dialogFired = null;
    page.on('dialog', async d => { dialogFired = d.message(); await d.dismiss().catch(() => {}); });
    await fill({ preset: 'testqa', host: 'sg1.example.com', port: '443', username: 'user', password: 'pass', name: 'MY CONFIG' });
    let dlPath = null, dlName = null, dlErr = null;
    try {
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 25000 }),
        page.locator('button[type="submit"], input[type="submit"], button:has-text("Generate")').first().click({ timeout: 8000 }),
      ]);
      dlName = dl.suggestedFilename();
      dlPath = path.join(EVID, 'downloads', dlName);
      await dl.saveAs(dlPath);
    } catch (e) { dlErr = String(e.message).split('\n')[0]; }
    await sleep(1500);
    out.validSubmit = { downloaded: !!dlPath, filename: dlName, error: dlErr, shot: await shot(page, 'MTC-18_valid_submit') };
    if (dlPath && fs.existsSync(dlPath)) {
      const content = fs.readFileSync(dlPath, 'utf8');
      out.validSubmit.contentPreview = content.slice(0, 1200);
      out.validSubmit.containsHost = content.includes('sg1.example.com');
      out.validSubmit.containsUser = content.includes('user');
      out.validSubmit.containsName = content.includes('MY CONFIG');
      out.validSubmit.size = content.length;
    }

    // empty preset
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
    await sleep(1200);
    await fill({ preset: '', host: 'h', port: '443' });
    out.emptyPreset = await page.evaluate(() => {
      const f = document.querySelector('form');
      const p = document.querySelector('#preset');
      return { formValid: f?.checkValidity(), presetValid: p?.checkValidity(), msg: p?.validationMessage || '' };
    });
    out.emptyPreset.shot = await shot(page, 'MTC-20_empty_preset');

    // port out of range
    const portCheck = async (val, id) => {
      await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
      await sleep(1000);
      await fill({ preset: 'testqa', port: String(val) });
      const r = await page.evaluate(() => {
        const p = document.querySelector('#port');
        return { valid: p?.checkValidity(), msg: p?.validationMessage || '', value: p?.value };
      });
      r.shot = await shot(page, id);
      return r;
    };
    out.port99999 = await portCheck(99999, 'MTC-21_port_99999');
    out.port0 = await portCheck(0, 'MTC-22_port_0');
    out.port65536 = await portCheck(65536, 'MTC-22_port_65536');

    // XSS in name
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
    await sleep(1000);
    dialogFired = null;
    await fill({ preset: 'testqa', host: 'x.example.com', port: '443', name: '<script>alert(1)</script>' });
    let xssDl = null;
    try {
      const [dl] = await Promise.all([
        page.waitForEvent('download', { timeout: 20000 }),
        page.locator('button[type="submit"], input[type="submit"], button:has-text("Generate")').first().click({ timeout: 8000 }),
      ]);
      const p = path.join(EVID, 'downloads', 'xss_' + dl.suggestedFilename());
      await dl.saveAs(p);
      xssDl = { file: path.basename(p), content: fs.readFileSync(p, 'utf8').slice(0, 800) };
    } catch (e) { xssDl = { error: String(e.message).split('\n')[0] }; }
    await sleep(1500);
    out.xss = { dialogFired, download: xssDl, shot: await shot(page, 'MTC-24_xss_name') };

    // GET download endpoint directly
    const resp = await page.request.get(BASE + '/generator-config-http-custom/download/', { maxRedirects: 0 }).catch(e => ({ status: () => 'err:' + e.message }));
    out.downloadGet = { status: typeof resp.status === 'function' ? resp.status() : resp.status };
  } catch (e) { out.error = String(e.message).split('\n')[0]; }
  results.checks.push({ id: 'MTC-17..28', item: 'Generator Config', detail: out });
  await page.close();
}

async function captureBlog(ctx) {
  const page = await ctx.newPage();
  const out = {};
  try {
    await page.goto(BASE + '/blog/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(2000);
    out.list = await page.evaluate(() => {
      const links = [...new Set([...document.querySelectorAll('a[href^="/blog/"]')].map(a => a.getAttribute('href')))];
      return { count: links.length, sample: links.slice(0, 8) };
    });
    const first = out.list.sample.find(h => h && h !== '/blog/' && !h.includes('/kategori/') && h.split('/').length > 3);
    if (first) {
      await page.goto(BASE + first, { waitUntil: 'domcontentloaded' });
      await sleep(2000);
      out.detail = await page.evaluate(() => ({ title: document.title, h1: document.querySelector('h1')?.innerText?.slice(0, 120), textLen: document.body.innerText.length, brokenImgs: [...document.images].filter(i => !i.complete || i.naturalWidth === 0).length }));
      out.detail.url = first;
      out.detail.shot = await shot(page, 'MTC-30_blog_detail');
    }
    await page.goto(BASE + '/blog/kategori/produk-digital/', { waitUntil: 'domcontentloaded' });
    await sleep(2000);
    out.kategori = await page.evaluate(() => ({ status: 'loaded', title: document.title, h1: document.querySelector('h1')?.innerText?.slice(0, 120), links: [...document.querySelectorAll('a[href^="/blog/"]')].length }));
    out.kategori.shot = await shot(page, 'MTC-31_blog_kategori');
  } catch (e) { out.error = String(e.message).split('\n')[0]; }
  results.checks.push({ id: 'MTC-29..34', item: 'Blog', detail: out });
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID', userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36' });

  const targets = [
    ['/login/', 'MTC-35'], ['/register/', 'MTC-42'], ['/halaman-tidak-ada-404/', 'MTC-07'],
    ['/blog/', 'MTC-29'], ['/harga/', 'MTC-08'], ['/generator-config-http-custom/', 'MTC-17'], ['/', 'MTC-01'],
  ];
  for (const [u, id] of targets) {
    await openPage(ctx, u, id);
  }

  await captureInit(ctx);
  await captureHarga(ctx);
  await captureGenerator(ctx);
  await captureBlog(ctx);

  await browser.close();

  // headful retry for CF pages
  results.headful = {};
  for (const u of ['/login/', '/register/']) {
    try {
      const b2 = await chromium.launch({ headless: false, args: ['--disable-blink-features=AutomationControlled'] });
      const c2 = await b2.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
      const p = await c2.newPage();
      const resp = await p.goto(BASE + u, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await sleep(8000);
      const t = await p.title();
      const cf = await p.evaluate(() => /just a moment|challenge-platform/i.test(document.documentElement.innerHTML)).catch(() => null);
      results.headful[u] = { status: resp?.status(), title: t, cfChallenge: cf, shot: await shot(p, 'MTC_HEADFUL_' + u.replace(/\W/g, '_')) };
      await b2.close();
    } catch (e) { results.headful[u] = { error: String(e.message).split('\n')[0] }; }
  }

  results.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(results, null, 2));
  console.log('DONE');
})();
