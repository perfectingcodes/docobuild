import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Home owns the image list, alt text and seamless-loop duplicates.
// Reuse its scroller markup at build time, leaving the shop heading alone.
export function synchronizeShopLineup(home, shop) {
  const scroller = home.match(/<div class="wild__scroller">[\s\S]*?<\/ul><\/div>/)?.[0];
  if (!scroller) throw new Error('Missing home lineup scroller');
  const target = /<div class="wild__scroller">[\s\S]*?<\/ul><\/div>/;
  if (!target.test(shop)) throw new Error('Missing shop lineup scroller');
  return shop.replace(target, () => scroller);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [home, shop] = await Promise.all([
    readFile('dist/index.html', 'utf8'), readFile('dist/shop.html', 'utf8'),
  ]);
  await writeFile('dist/shop.html', synchronizeShopLineup(home, shop));
}
