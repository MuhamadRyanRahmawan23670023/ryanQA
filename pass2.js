const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const out = {};
function shot(page, name) {
  return page.screenshot({ path: path.join(EVID, name + '.png'), fullPage: true }).then(() => name + '.png').catch(() => null);
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });

  // ---------- HARGA: why products stuck ----------
  {
    const page = await ctx.newPage();
    const net = [];
    page.on('response', r => { const u = r.url(); if (!/\.(css|js|png|jpg|svg|woff2?|ico)/.test(u)) net.push(r.status() + ' ' + u.slice(0, 150)); });
    page.on('requestfailed', r => net.push('FAIL ' + r.url().slice(0, 150) + ' :: ' + (r.failure()?.errorText || '')));
    await page.goto(BASE + '/harga/', { waitUntil: 'domcontentloaded' });
    await sleep(12000);
    const before = await page.evaluate(() => ({
      container: document.querySelector('#ppob-products-container')?.innerText?.slice(0, 300),
      html: document.querySelector('#ppob-products-container')?.innerHTML?.slice(0, 300),
      activeTab: document.querySelector('#ppob-cat-tabs .active')?.getAttribute('data-slug') || null,
    }));
    await page.locator('[data-slug="pln"]').first().click().catch(() => {});
    await sleep(12000);
    const after = await page.evaluate(() => ({
      container: document.querySelector('#ppob-products-container')?.innerText?.slice(0, 400),
      cards: document.querySelector('#ppob-products-container')?.children.length,
      activeTab: document.querySelector('#ppob-cat-tabs .active')?.getAttribute('data-slug') || null,
    }));
    out.harga = { before, after, network: net.slice(0, 25), shot: await shot(page, 'MTC-09_after_wait_15s') };
    await page.close();
  }

  // ---------- GENERATOR ----------
  {
    const page = await ctx.newPage();
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
    await sleep(1500);

    const state = async () => page.evaluate(() => {
      const vis = (id) => { const e = document.getElementById(id); if (!e) return null; const s = getComputedStyle(e); return s.display !== 'none' && s.visibility !== 'hidden' && e.offsetParent !== null; };
      return {
        presetOptions: [...(document.querySelector('#preset')?.options || [])].map(o => o.value).slice(0, 8),
        presetRequired: document.querySelector('#preset')?.required,
        required: [...document.querySelectorAll('form [required]')].map(e => e.id),
        groupSshVisible: vis('group-ssh'),
        groupV2rayVisible: vis('group-v2ray'),
        wildcardVisible: vis('wildcard-field'),
      };
    });

    const before = await state();
    await page.locator('#enhanced').check().catch(() => {});
    await sleep(800);
    const afterEnhanced = await state();
    out.generatorFields = { before, afterEnhanced };

    const fillRequired = async (opts = {}) => {
      await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
      await sleep(1200);
      if (opts.enhanced) await page.locator('#enhanced').check().catch(() => {});
      if (!opts.skipPreset) {
        const vals = await page.evaluate(() => [...document.querySelectorAll('#preset option')].map(o => o.value).filter(Boolean));
        if (vals.length) await page.selectOption('#preset', vals[0]).catch(() => {});
      }
      const set = async (id, v) => { if (opts[id] === null) return; await page.locator('#' + id).fill(String(v)).catch(() => {}); };
      await set('host', opts.host ?? 'sg1.example.com');
      await set('port', opts.port ?? '443');
      await set('username', opts.username ?? 'user');
      await set('password', opts.password ?? 'pass');
      await set('name', opts.name ?? 'MY CONFIG');
      if (opts.v2ray) await page.locator('#v2ray_uri').fill(opts.v2ray).catch(() => {});
      await sleep(300);
    };

    const submit = async (timeout = 25000) => {
      try {
        const [dl] = await Promise.all([
          page.waitForEvent('download', { timeout }),
          page.locator('button[type="submit"], input[type="submit"], button:has-text("Generate")').first().click({ timeout: 8000 }),
        ]);
        const f = path.join(EVID, 'downloads', dl.suggestedFilename());
        await dl.saveAs(f);
        const buf = fs.readFileSync(f);
        return { ok: true, file: path.basename(f), bytes: buf.length, head: buf.slice(0, 32).toString('hex') };
      } catch (e) { return { ok: false, error: String(e.message).split('\n')[0] }; }
    };

    // A. valid
    await fillRequired({});
    const validForm = await page.evaluate(() => ({ valid: document.querySelector('form').checkValidity(), msg: document.querySelector('form').validationMessage }));
    out.validSubmit = { form: validForm, dl: await submit(), shot: await shot(page, 'MTC-18b_valid_download') };

    // B. enhanced on + v2ray uri
    await fillRequired({ enhanced: true, v2ray: 'vless://abc@host:443?type=ws#TEST' });
    const enhancedVis = await page.evaluate(() => {
      const v2 = document.getElementById('v2ray_uri'); const wc = document.getElementById('wildcard_addr');
      return { v2rayVisible: !!v2?.offsetParent, wildcardVisible: !!wc?.offsetParent, formValid: document.querySelector('form').checkValidity() };
    });
    out.enhancedSubmit = { vis: enhancedVis, dl: await submit(), shot: await shot(page, 'MTC-26_enhanced') };

    // C. empty required fields
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
    await sleep(1000);
    const emptyAll = await page.evaluate(() => {
      const f = document.querySelector('form');
      const invalid = [...document.querySelectorAll('form [required]')].map(e => ({ id: e.id, valid: e.checkValidity(), msg: e.validationMessage }));
      return { formValid: f.checkValidity(), invalid };
    });
    out.emptyFields = { ...emptyAll, shot: await shot(page, 'MTC-20b_empty_all') };

    // D. only preset cleared
    await fillRequired({ skipPreset: true });
    const onlyPresetEmpty = await page.evaluate(() => {
      const p = document.querySelector('#preset');
      return { presetValue: p.value, presetValid: p.checkValidity(), msg: p.validationMessage, formValid: document.querySelector('form').checkValidity() };
    });
    out.onlyPresetEmpty = { ...onlyPresetEmpty, shot: await shot(page, 'MTC-20c_only_preset_empty') };

    // E. XSS in name with all required filled
    let dlg = null;
    page.on('dialog', async d => { dlg = d.message(); await d.dismiss().catch(() => {}); });
    await fillRequired({ name: '<script>alert(1)</script>' });
    const xssRes = await submit(20000);
    let xssInFile = false;
    if (xssRes.ok) {
      const buf = fs.readFileSync(path.join(EVID, 'downloads', xssRes.file));
      xssInFile = buf.includes(Buffer.from('<script>alert(1)</script>'));
    }
    out.xss = { dialog: dlg, dl: xssRes, scriptTextInFile: xssInFile, shot: await shot(page, 'MTC-24b_xss') };

    // F. double submit
    await fillRequired({});
    const d1 = submit(15000); const d2 = submit(15000);
    out.doubleSubmit = { a: await d1, b: await d2 };

    await page.close();
  }

  // ---------- HOME: whatsapp links ----------
  {
    const page = await ctx.newPage();
    const resp = await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' });
    await sleep(3000);
    const wa = await page.evaluate(() => ({
      anchors: [...document.querySelectorAll('a')].map(a => a.href).filter(h => /wa\.me|whatsapp|api\.whatsapp/i.test(h)).slice(0, 10),
      anyWhatsappText: /whatsapp/i.test(document.body.innerText),
      textSnippet: (document.body.innerText.match(/.{0,60}whatsapp.{0,60}/i) || [])[0] || null,
    }));
    out.home = { status: resp.status(), wa, shot: await shot(page, 'MTC-06_home_whatsapp') };
    await page.close();
  }

  await browser.close();
  fs.writeFileSync(path.join(__dirname, 'results2.json'), JSON.stringify(out, null, 2));
  console.log('DONE2');
})();
