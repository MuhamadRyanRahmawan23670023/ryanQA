const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const BASE = 'https://grnstore.my.id';
const EVID = path.join(__dirname, 'evidence');
const hash = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 40);

(async () => {
  const browser = await chromium.launch({ headless: true });
  const ctx = await browser.newContext();
  const out = {};

  const firstPreset = async () => {
    const r = await ctx.request.get(BASE + '/generator-config-http-custom/');
    const html = await r.text();
    const token = /name="csrfmiddlewaretoken" value="([^"]+)"/.exec(html)?.[1];
    const values = [...html.matchAll(/<option value="([^"]+)"/g)].map(m => m[1]).filter(Boolean);
    const cookies = await ctx.cookies(BASE);
    return { token, preset: values[0], csrf: cookies.find(c => c.name === 'csrftoken')?.value };
  };

  async function run(extra, label) {
    const { token, preset, csrf } = await firstPreset();
    const form = { csrfmiddlewaretoken: token, preset, host: 'sg1.example.com', port: '443', username: 'user', password: 'pass', name: 'MY CONFIG', ...extra };
    const resp = await ctx.request.post(BASE + '/generator-config-http-custom/download/', {
      form, maxRedirects: 0, headers: { Referer: BASE + '/generator-config-http-custom/', 'X-CSRFToken': csrf },
    });
    const loc = resp.headers()['location'];
    if (!loc) return { label, post: resp.status(), error: 'no redirect', body: (await resp.text()).slice(0, 200) };
    const pageUrl = new URL(loc, BASE).toString();
    const rp = await ctx.request.get(pageUrl);
    const html = await rp.text();
    const links = [...html.matchAll(/href="([^"]*(?:download|\.hc)[^"]*)"/gi)].map(m => m[1]);
    const meta = /<meta[^>]+http-equiv="refresh"[^>]+url=([^">]+)/i.exec(html)?.[1];
    const cand = [...new Set([...links, ...(meta ? [meta] : [])])];
    let file = null;
    for (const c of cand) {
      const u = new URL(c, pageUrl).toString();
      const fr = await ctx.request.get(u, { maxRedirects: 0 }).catch(() => null);
      if (!fr) continue;
      const ct = fr.headers()['content-type'] || '';
      const body = await fr.body().catch(() => Buffer.alloc(0));
      if (/octet-stream|attachment/.test(ct) || /\.hc/.test(fr.headers()['content-disposition'] || '')) {
        const f = path.join(EVID, 'downloads', `${label}.hc`);
        fs.writeFileSync(f, body);
        file = { url: u, status: fr.status(), bytes: body.length, sha256: hash(body), cd: fr.headers()['content-disposition'] };
        break;
      }
    }
    return { label, resultPage: pageUrl, linkCandidates: cand.slice(0, 5), file };
  }

  out.off = await run({}, 'cmp_off');
  out.on = await run({ enhanced: 'on' }, 'cmp_on');
  out.v2ray = await run({ preset: 'wa-timur', v2ray_uri: 'vless://abc@host:443?type=ws#TEST', wildcard_addr: 'example.com' }, 'cmp_v2ray');
  out.xss = await run({ name: '<script>alert(1)</script>', host: '<img src=x onerror=alert(1)>' }, 'cmp_xss');

  out.offVsOn = { sameBytes: out.off.file?.bytes === out.on.file?.bytes, sameHash: out.off.file?.sha256 === out.on.file?.sha256 };

  fs.writeFileSync(path.join(__dirname, 'results6.json'), JSON.stringify(out, null, 2));
  await browser.close();
  console.log('DONE6');
})();
