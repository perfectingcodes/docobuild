import { readFile, writeFile } from 'node:fs/promises';
const dir = 'generated-artifacts/home-boxes';
const before = JSON.parse(await readFile('generated-artifacts/home-media/boxes-before.json','utf8'));
const after = JSON.parse(await readFile('generated-artifacts/home-media/boxes-after.json','utf8'));
const labels = {hero:'Four-box hero',lineup:'Meet the lineup',sachets:'Original interactive sachets',science:'Made to be easy to take — original restored'};
const image = async (file,alt) => `<img alt="${alt}" loading="lazy" src="data:image/jpeg;base64,${(await readFile(`${dir}/${file}`)).toString('base64')}">`;
let sections='';
for(const [name,label] of Object.entries(labels)){
  sections+=`<section><h2>${label}</h2><div class="pair">`;
  for(const [width,height] of [[1440,900],[390,844]]){
    const file=name==='hero'?`hero-${width}.jpg`:`${name}-viewport-${width}.jpg`;
    sections+=`<article class="${width===390?'mobile':''}"><h3>${width} × ${height}</h3>${await image(file,`${label} at ${width} by ${height}`)}`;
    if(name==='lineup'||name==='science') sections+=`<details><summary>Show the entire section</summary>${await image(`${name}-${width}.jpg`,`${label} full section`)}</details>`;
    sections+='</article>';
  }
  sections+='</div></section>';
}
const mb=b=>`${(b/1000000).toFixed(2)} MB`;
const sec=n=>`${(n/1000).toFixed(2)} s`;
await writeFile(`${dir}/homepage-review.html`,`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DOCO homepage box-hero preview</title>
<style>
body{margin:0;background:#f7f5f0;color:#151515;font:16px/1.5 system-ui,sans-serif}
main{max-width:1380px;margin:auto;padding:32px 20px}h1{font-size:36px;line-height:1.15}h2{margin:0 0 18px}
section,.metrics{background:white;border:1px solid #ddd;border-radius:16px;padding:24px;margin:28px 0}
.pair{display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:24px}
img{width:100%;height:auto;display:block;border:1px solid #ddd}
details{margin-top:16px}summary{cursor:pointer;font-weight:650;margin-bottom:12px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:10px;border-bottom:1px solid #ddd}
.status{font-weight:750}small{color:#555}@media(max-width:800px){.pair{grid-template-columns:1fr}.mobile{max-width:390px}section{padding:16px}}
</style><main>
<h1>DOCO homepage box-hero preview</h1>
<p class="status">Preview only — not published. Black Friday, checkout, prices and footer unchanged.</p>
<div class="metrics"><h2>Mobile performance comparison</h2>
<table><tr><th>Metric</th><th>Before revision</th><th>After revision</th></tr>
<tr><td>Largest Contentful Paint</td><td>${sec(before.lcpMs)}</td><td>${sec(after.lcpMs)}</td></tr>
<tr><td>Initial transfer</td><td>${mb(before.initialBytes)}</td><td>${mb(after.initialBytes)}</td></tr>
<tr><td>Full-page transfer</td><td>${mb(before.fullPageBytes)}</td><td>${mb(after.fullPageBytes)}</td></tr></table>
<p><small>${after.method}. This is a repeatable Chromium lab check, not a Google PageSpeed score.
Transfer includes actual downloads during the defined visit, not the entire asset folder.</small></p></div>
<p>All homepage videos and creator labels were removed. The original tongue image, story image and
interactive 3D sachets were restored. The six-photo lineup remains, fountain first.
Screenshots use reduced-motion mode for stable review; normal browsing has subtle box motion and pointer depth.</p>
${sections}</main></html>`);
console.log(`${dir}/homepage-review.html`);
