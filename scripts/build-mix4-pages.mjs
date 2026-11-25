// Regular-catalog aliases only. Campaign pages are intentionally not transformed.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
export function mix4Page(html) {
  return html.replace(/(?:The |the )?(?:Four-Box )?Variety Pack/g, 'Mix &amp; Match 4')
    .replace(/Mix &amp; Match 4(?=[^<]*<\/script>)/g, 'Mix & Match 4')
    .replaceAll('product?sku=stack', 'product?sku=mix-match-4')
    .replace('All four DOCO formulas — Multivitamin, Sports Energy, Calm + Stress and Sleep. 120 strips.',
      'Choose exactly 4 boxes in any combination of Sleep, Sports Energy, Calm + Stress and Multivitamin. 120 strips.')
    .replace('DOCO Variety Pack lineup', 'DOCO Mix &amp; Match 4 lineup');
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const name of ['index', 'shop', 'product', 'thanks', 'creators', 'admin', '404']) {
    const file = `dist/${name}.html`;
    await writeFile(file, mix4Page(await readFile(file, 'utf8')));
  }
}
