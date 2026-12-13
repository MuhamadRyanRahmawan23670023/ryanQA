const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BASE = 'https://grnstore.my.id';
const DL = path.join(__dirname, 'evidence', 'downloads');
fs.mkdirSync(DL, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];

async function download(page, label) {
  const promise = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('button[type="submit"], input[type="submit"], button:has-text("Generate")').first().click({ timeout: 10000 });
  const dl = await promise;
  const suggested = dl.suggestedFilename();
  const target = path.join(DL, `${label}_${suggested}`);
  await dl.saveAs(target);
  const buf = fs.readFileSync(target);
  return {
    suggestedFilename: suggested,
    savedAs: path.basename(target),
    bytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
}

async function run(browser, spec) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();
  const entry = { ...spec };
  try {
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(1200);
    await page.selectOption('#preset', spec.preset);
    await sleep(400);

    entry.enhancedDom = await page.evaluate(() => {
      const e = document.getElementById('enhanced');
      const label = document.querySelector('label[for="enhanced"]');
      return e ? {
        checked: e.checked,
        visible: !!(e.offsetParent || e.getBoundingClientRect().width),
        className: e.className,
        rect: e.getBoundingClientRect().toJSON(),
        labelText: label?.innerText?.trim().slice(0, 120) || null,
        labelVisible: label ? !!(label.offsetParent || label.getBoundingClientRect().width) : null,
      } : null;
    });

    if (spec.enhanced) {
      const label = page.locator('label[for="enhanced"]').first();
      if (await label.count() && await label.isVisible().catch(() => false)) {
        await label.click({ timeout: 5000 });
      } else {
        await page.evaluate(() => { const e = document.getElementById('enhanced'); if (e && !e.checked) e.click(); });
      }
      await sleep(500);
    }

    entry.enhancedCheckedAfter = await page.evaluate(() => document.getElementById('enhanced')?.checked);
    entry.fieldVisibility = await page.evaluate(() => {
      const ids = ['host','port','username','password','v2ray_uri','wildcard_addr','name'];
      const out = {};
      for (const id of ids) {
        const e = document.getElementById(id);
        out[id] = e ? { visible: !!(e.offsetParent || e.getBoundingClientRect().width), required: !!e.required } : null;
      }
      return out;
    });

    const values = {
      host: spec.host ?? 'sg1.example.com',
      port: spec.port ?? '443',
      username: spec.username ?? 'user',
      password: spec.password ?? 'pass',
      v2ray_uri: spec.v2ray_uri ?? 'vless://test-user@sg1.example.com:443?type=ws&security=tls#QA-TEST',
      wildcard_addr: spec.wildcard_addr ?? '*.example.com',
      name: spec.name ?? 'MY CONFIG',
    };
    entry.filled = {};
    for (const [id, value] of Object.entries(values)) {
      const loc = page.locator('#' + id);
      const visible = await loc.count().then(n => n > 0).catch(() => false) && await loc.isVisible().catch(() => false);
      entry.filled[id] = visible;
      if (visible) await loc.fill(String(value), { timeout: 5000 });
    }

    entry.beforeSubmit = await page.evaluate(() => ({
      formValid: document.querySelector('form')?.checkValidity(),
      invalid: [...document.querySelectorAll('form [required]')].filter(e => !e.checkValidity()).map(e => ({ id: e.id, message: e.validationMessage })),
    }));

    if (entry.beforeSubmit.formValid) {
      entry.download = await download(page, spec.label);
      await sleep(700);
      entry.afterUrl = page.url();
    } else {
      entry.download = { ok: false, reason: 'invalid form' };
    }
  } catch (e) {
    entry.error = String(e.message).split('\n')[0];
    entry.pageText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 250)).catch(() => null);
  } finally {
    await ctx.close();
  }
  results.push(entry);
  return entry;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const cases = [
    { label: 'ssh_enhanced_on', preset: 'axis-whatsapp-sni-ssh', enhanced: true },
    { label: 'wildcard_base', preset: 'conference-ip-ws-wilcard-ntls', enhanced: false },
    { label: 'wildcard_changed', preset: 'conference-ip-ws-wilcard-ntls', enhanced: false, wildcard_addr: '*.changed.example.com' },
    { label: 'v2ray_enhanced_on', preset: 'wa-timur', enhanced: true },
  ];
  for (const spec of cases) await run(browser, spec);
  await browser.close();

  const by = Object.fromEntries(results.map(r => [r.label, r.download?.sha256 || null]));
  const summary = {
    sshEnhancedChecked: results.find(r => r.label === 'ssh_enhanced_on')?.enhancedCheckedAfter,
    sshOffHashKnown: '2a3810e1b6b69705a0ff52e3608063185503c0b1a8aa247b16847b8f660796d1',
    sshEnhancedHash: by.ssh_enhanced_on,
    sshEnhancedChangesFile: by.ssh_enhanced_on !== '2a3810e1b6b69705a0ff52e3608063185503c0b1a8aa247b16847b8f660796d1',
    wildcardBaseHash: by.wildcard_base,
    wildcardChangedHash: by.wildcard_changed,
    wildcardChangesFile: by.wildcard_base !== by.wildcard_changed,
    v2rayEnhancedChecked: results.find(r => r.label === 'v2ray_enhanced_on')?.enhancedCheckedAfter,
    v2rayBaseHashKnown: '13ff294890871a30e94a2c0fe55957a862937378d4967301ff64bdc394e06756',
    v2rayEnhancedChangesFile: by.v2ray_enhanced_on !== '13ff294890871a30e94a2c0fe55957a862937378d4967301ff64bdc394e06756',
  };
  fs.writeFileSync(path.join(__dirname, 'results8.json'), JSON.stringify({ cases: results, summary }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
})();
