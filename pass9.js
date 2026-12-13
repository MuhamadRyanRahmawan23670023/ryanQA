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

async function tryDownload(page, label) {
  try {
    const promise = page.waitForEvent('download', { timeout: 25000 });
    await page.locator('button[type="submit"], button:has-text("Generate")').first().click({ timeout: 10000 });
    const dl = await promise;
    const suggested = dl.suggestedFilename();
    const target = path.join(DL, `${label}_${suggested}`);
    await dl.saveAs(target);
    const buf = fs.readFileSync(target);
    return { ok: true, suggestedFilename: suggested, savedAs: path.basename(target), bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  } catch (e) {
    return { ok: false, error: String(e.message).split('\n')[0] };
  }
}

async function run(browser, spec) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();
  const entry = { ...spec };
  try {
    await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded', timeout: 45000 });
    await sleep(1200);
    await page.selectOption('#preset', spec.preset);
    await sleep(500);

    entry.stateAfterPreset = await page.evaluate(() => {
      const vis = (id) => { const e = document.getElementById(id); return e ? !!(e.offsetParent || e.getBoundingClientRect().width) : null; };
      const enh = document.getElementById('enhanced');
      return {
        enhancedFieldVisible: vis('enhanced-field'),
        enhancedChecked: enh?.checked,
        sshVisible: vis('group-ssh'),
        v2rayVisible: vis('group-v2ray'),
        wildcardVisible: vis('wildcard-field'),
        wildcardPlaceholder: document.getElementById('wildcard_addr')?.placeholder,
      };
    });

    if (spec.enhanced) {
      await page.locator('label[for="enhanced"], #enhanced-field label').first().click({ timeout: 5000 });
      await sleep(400);
    }
    entry.enhancedChecked = await page.evaluate(() => document.getElementById('enhanced')?.checked);

    const values = {
      host: 'sg1.example.com', port: '443', username: 'user', password: 'pass',
      v2ray_uri: spec.v2ray_uri ?? 'vless://test-user@sg1.example.com:443?type=ws&security=tls#QA-TEST',
      wildcard_addr: spec.wildcard_addr ?? '',
      name: spec.name ?? 'MY CONFIG',
    };
    entry.filled = {};
    for (const [id, value] of Object.entries(values)) {
      const loc = page.locator('#' + id);
      const visible = (await loc.count().catch(() => 0)) > 0 && await loc.isVisible().catch(() => false);
      entry.filled[id] = visible;
      if (visible) await loc.fill(String(value), { timeout: 5000 });
    }

    entry.beforeSubmit = await page.evaluate(() => ({
      formValid: document.querySelector('form')?.checkValidity(),
      invalid: [...document.querySelectorAll('form [required]')].filter(e => !e.checkValidity()).map(e => e.id),
    }));

    entry.download = await tryDownload(page, spec.label);
    await sleep(1500);
    entry.afterUrl = page.url();
    entry.afterText = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 350)).catch(() => null);
    if (!entry.download.ok || spec.shot) {
      entry.shot = await page.screenshot({ path: path.join(EVID, `MTC-${spec.label}.png`), fullPage: true }).then(() => `MTC-${spec.label}.png`).catch(() => null);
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
    { label: 'edu_enhanced_off', preset: 'edu-sumatra-ssh-enhanced', enhanced: false },
    { label: 'edu_enhanced_on', preset: 'edu-sumatra-ssh-enhanced', enhanced: true },
    { label: 'wildcard_empty', preset: 'ilped-all-tkp-ws-wc', enhanced: false, wildcard_addr: '' },
    { label: 'wildcard_explicit_default', preset: 'ilped-all-tkp-ws-wc', enhanced: false, wildcard_addr: '104.18.17.214' },
    { label: 'wildcard_changed_ip', preset: 'ilped-all-tkp-ws-wc', enhanced: false, wildcard_addr: '1.2.3.4' },
    { label: 'wildcard_invalid_domain_pattern', preset: 'ilped-all-tkp-ws-wc', enhanced: false, wildcard_addr: '*.example.com', shot: true },
  ];
  for (const spec of cases) await run(browser, spec);
  await browser.close();

  const by = Object.fromEntries(results.map(r => [r.label, r.download?.sha256 || null]));
  const summary = {
    hashes: by,
    eduEnhancedToggleVisible: results.find(r => r.label === 'edu_enhanced_off')?.stateAfterPreset?.enhancedFieldVisible,
    eduEnhancedChangesFile: by.edu_enhanced_off !== by.edu_enhanced_on,
    wildcardEmptyEqualsExplicitDefault: by.wildcard_empty === by.wildcard_explicit_default && by.wildcard_empty !== null,
    wildcardChangedChangesFile: by.wildcard_explicit_default !== by.wildcard_changed_ip,
    wildcardInvalidDownloaded: results.find(r => r.label === 'wildcard_invalid_domain_pattern')?.download?.ok,
  };
  fs.writeFileSync(path.join(__dirname, 'results9.json'), JSON.stringify({ cases: results, summary }, null, 2));
  console.log(JSON.stringify(summary, null, 2));
})();
