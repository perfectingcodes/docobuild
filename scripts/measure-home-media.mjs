// Repeatable mobile lab check: cold cache, 4x CPU, 1.6 Mbps / 150ms RTT.
import { chromium } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
const label = process.argv[2] || 'after';
const browser = await chromium.launch({ executablePath: '/repl/tools/bin/chromium', args: ['--no-sandbox'] });
const results = [];
for (let run = 0; run < 3; run++) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.setItem('doco_popup', '1');
    window.__lcp = 0;
    new PerformanceObserver(list => {
      for (const e of list.getEntries()) window.__lcp = e.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });
  const cdp = await context.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 1.6 * 1024 * 1024 / 8, uploadThroughput: 750 * 1024 / 8 });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  let bytes = 0;
  cdp.on('Network.dataReceived', e => { bytes += e.encodedDataLength; });
  cdp.on('Network.responseReceived', e => { bytes += e.response.encodedDataLength || 0; });
  await page.goto(`https://${process.env.REPLIT_DEV_DOMAIN}/`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForTimeout(20000);
  const initial = await page.evaluate(() => ({
    lcpMs: window.__lcp,
    resources: performance.getEntriesByType('resource').map(r => ({ name: new URL(r.name).pathname, bytes: r.encodedBodySize, duration: r.duration })),
  }));
  const initialBytes = bytes;
  // Full-page traversal includes all lazy media; use the same procedure both times.
  for (let y = 0; y < await page.evaluate(() => document.documentElement.scrollHeight); y += 650) {
    await page.evaluate(y => scrollTo(0, y), y);
    await page.waitForTimeout(180);
  }
  await page.waitForTimeout(12000);
  results.push({ run: run + 1, ...initial, initialBytes, fullPageBytes: bytes });
  await context.close();
}
await browser.close();
const median = key => results.map(r => r[key]).sort((a,b) => a-b)[1];
const report = { label, method: 'Chromium mobile lab; 390x844; cold cache; 4x CPU; 1.6 Mbps; 150 ms RTT; median of 3; initial 20 seconds, then full-page scroll and 12 seconds', lcpMs: median('lcpMs'), initialBytes: median('initialBytes'), fullPageBytes: median('fullPageBytes'), runs: results };
await mkdir('generated-artifacts/home-media', { recursive: true });
await writeFile(`generated-artifacts/home-media/${label}.json`, JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, runs: undefined }, null, 2));
