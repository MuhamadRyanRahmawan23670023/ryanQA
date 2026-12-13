const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
const DL = path.join(EVID, 'downloads');
fs.mkdirSync(DL, { recursive: true });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const results = [];

async function submitDownload(page, label) {
  const downloadPromise = page.waitForEvent('download', { timeout: 30000 });
  await page.locator('button[type="submit"], input[type="submit"], button:has-text("Generate")').first().click({ timeout: 10000 });
  const dl = await downloadPromise;
  const suggested = dl.suggestedFilename();
  const target = path.join(DL, `${label}_${suggested}`);
  await dl.saveAs(target);
  const buf = fs.readFileSync(target);
  return {
    label,
    suggestedFilename: suggested,
    savedAs: path.basename(target),
    bytes: buf.length,
    sha256: crypto.createHash('sha256').update(buf).digest('hex'),
  };
}

async function runCase(browser, spec) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();
  const entry = { ...spec };
  try {
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(1200);
    await page.selectOption('#preset', spec.preset);
    await sleep(400);

    if (spec.enhanced) await page.locator('#enhanced').check({ timeout: 5000 });
    await sleep(300);

    entry.enhancedChecked = await page.locator('#enhanced').isChecked().catch(() => null);
    entry.formState = await page.evaluate(() => {
      const visible = (el) => !!(el && (el.offsetParent !== null || el.getBoundingClientRect().width > 0));
      const ids = ['preset', 'enhanced', 'host', 'port', 'username', 'password', 'v2ray_uri', 'wildcard_addr', 'name'];
      const fields = {};
      for (const id of ids) {
        const el = document.getElementById(id);
        fields[id] = el ? { visible: visible(el), required: !!el.required, disabled: !!el.disabled, type: el.type || el.tagName.toLowerCase() } : null;
      }
      return fields;
    });

    const values = {
      host: spec.host ?? 'sg1.example.com',
      port: spec.port ?? '443',
      username: spec.username ?? 'user',
      password: spec.password ?? 'pass',
      name: spec.name ?? 'MY CONFIG',
      v2ray_uri: spec.v2ray_uri ?? 'vless://test-user@sg1.example.com:443?type=ws&security=tls#QA-TEST',
      wildcard_addr: spec.wildcard_addr ?? '*.example.com',
    };
    entry.values = values;

    for (const [id, value] of Object.entries(values)) {
      const loc = page.locator('#' + id);
      if (await loc.count() && await loc.isVisible().catch(() => false)) {
        await loc.fill(String(value), { timeout: 5000 });
        entry.values[id + '_filled'] = true;
      } else {
        entry.values[id + '_filled'] = false;
      }
    }

    entry.beforeSubmit = await page.evaluate(() => ({
      url: location.href,
      formValid: document.querySelector('form')?.checkValidity(),
      invalidFields: [...document.querySelectorAll('form [required]')].filter(e => !e.checkValidity()).map(e => ({ id: e.id, message: e.validationMessage })),
    }));

    if (entry.beforeSubmit.formValid) {
      entry.download = await submitDownload(page, spec.label);
      await sleep(800);
      entry.afterSubmitUrl = page.url();
    } else {
      entry.download = { ok: false, reason: 'form invalid before submit' };
    }
  } catch (e) {
    entry.error = String(e.message).split('\n')[0];
    entry.pageText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)).catch(() => null);
  } finally {
    await ctx.close();
  }
  results.push(entry);
  return entry;
}

(async () => {
  const browser = await chromium.launch({ headless: true });
  const cases = [
    { label: 'ssh_off_1', preset: 'axis-whatsapp-sni-ssh', enhanced: false },
    { label: 'ssh_off_2', preset: 'axis-whatsapp-sni-ssh', enhanced: false },
    { label: 'ssh_on', preset: 'axis-whatsapp-sni-ssh', enhanced: true },
    { label: 'ssh_host_changed', preset: 'axis-whatsapp-sni-ssh', enhanced: false, host: 'sg2.example.com' },
    { label: 'ssh_name_changed', preset: 'axis-whatsapp-sni-ssh', enhanced: false, name: 'OTHER CONFIG' },
    { label: 'v2ray_base', preset: 'wa-timur', enhanced: false },
    { label: 'v2ray_uri_changed', preset: 'wa-timur', enhanced: false, v2ray_uri: 'vless://other@sg2.example.com:8443?type=ws&security=tls#QA-CHANGED' },
    { label: 'v2ray_wildcard_changed', preset: 'wa-timur', enhanced: false, wildcard_addr: '*.changed.example.com' },
    { label: 'v2ray_name_changed', preset: 'wa-timur', enhanced: false, name: 'OTHER V2RAY' },
  ];

  for (const spec of cases) {
    await runCase(browser, spec);
  }

  await browser.close();
  const byLabel = Object.fromEntries(results.map(r => [r.label, r.download?.sha256 || null]));
  const summary = {
    deterministicSameInput: byLabel.ssh_off_1 === byLabel.ssh_off_2,
    enhancedChangesFile: byLabel.ssh_off_1 !== byLabel.ssh_on,
    hostChangesFile: byLabel.ssh_off_1 !== byLabel.ssh_host_changed,
    nameChangesFile: byLabel.ssh_off_1 !== byLabel.ssh_name_changed,
    v2rayUriChangesFile: byLabel.v2ray_base !== byLabel.v2ray_uri_changed,
    wildcardChangesFile: byLabel.v2ray_base !== byLabel.v2ray_wildcard_changed,
    v2rayNameChangesFile: byLabel.v2ray_base !== byLabel.v2ray_name_changed,
    hashes: byLabel,
  };
  fs.writeFileSync(path.join(__dirname, 'results7.json'), JSON.stringify({ cases: results, summary }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
})();
