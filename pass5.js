const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 40);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'id-ID' });
  const page = await ctx.newPage();
  const out = {};

  // success page evidence
  await page.goto(BASE + '/generator-config-http-custom/', { waitUntil: 'domcontentloaded' });
  await sleep(1200);
  const firstPreset = await page.evaluate(() => [...document.querySelectorAll('#preset option')].map(o => o.value).filter(Boolean)[0]);
  await page.selectOption('#preset', firstPreset);
  await page.fill('#host', 'sg1.example.com');
  await page.fill('#port', '443');
  await page.fill('#username', 'user');
  await page.fill('#password', 'pass');
  await page.fill('#name', 'MY CONFIG');
  const nav = page.waitForNavigation({ timeout: 20000 }).catch(() => null);
  await page.locator('button[type="submit"], button:has-text("Generate")').first().click().catch(() => {});
  await nav;
  await sleep(3000);
  out.successPage = {
    url: page.url(),
    text: await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 300)),
    downloadLinks: await page.evaluate(() => [...document.querySelectorAll('a[href*="download"],a[download]')].map(a => a.getAttribute('href')).slice(0, 5)),
    shot: await page.screenshot({ path: path.join(EVID, 'MTC-18c_success_page.png'), fullPage: true }).then(() => 'MTC-18c_success_page.png').catch(() => null),
  };

  // direct POST comparison
  async function post(extra) {
    const r = await ctx.request.get(BASE + '/generator-config-http-custom/');
    const html = await r.text();
    const token = /name="csrfmiddlewaretoken" value="([^"]+)"/.exec(html)?.[1];
    const cookies = await ctx.cookies(BASE);
    const csrfCookie = cookies.find(c => c.name === 'csrftoken')?.value;
    const form = {
      csrfmiddlewaretoken: token, preset: firstPreset, host: 'sg1.example.com', port: '443',
      username: 'user', password: 'pass', name: 'MY CONFIG', ...extra,
    };
    const resp = await ctx.request.post(BASE + '/generator-config-http-custom/download/', {
      form, maxRedirects: 0,
      headers: { Referer: BASE + '/generator-config-http-custom/', 'X-CSRFToken': csrfCookie || '' },
    });
    const buf = await resp.body();
    return { status: resp.status(), bytes: buf.length, sha256: hash(buf), contentType: resp.headers()['content-type'], cd: resp.headers()['content-disposition'] };
  }

  out.postOff = await post({});
  out.postOn = await post({ enhanced: 'on' });
  out.postWithV2ray = await post({ preset: 'wa-timur', v2ray_uri: 'vless://abc@host:443?type=ws#TEST', wildcard_addr: 'example.com' });
  out.postXSS = await post({ name: '<script>alert(1)</script>', host: '<img src=x onerror=alert(1)>' });

  out.identicalOffOn = out.postOff.sha256 === out.postOn.sha256 && out.postOff.bytes === out.postOn.bytes;

  fs.writeFileSync(path.join(__dirname, 'results5.json'), JSON.stringify(out, null, 2));
  await browser.close();
  console.log('DONE5');
})();
