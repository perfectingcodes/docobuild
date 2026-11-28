import { readdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Run last so generated campaign/preview pages receive the same global head.
export function addKlaviyoHead(html) {
  if (html.includes('data-doco-klaviyo')) return html;
  return html.replace(/<head(?:\s[^>]*)?>/i, head => head +
    '\n<script data-doco-klaviyo src="/js/klaviyo-tracking.js"></script>' +
    '\n<script async src="https://static.klaviyo.com/onsite/js/klaviyo.js?company_id=WpNWgs"></script>');
}
async function install(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) await install(file);
    else if (entry.name.endsWith('.html')) {
      await writeFile(file, addKlaviyoHead(await readFile(file, 'utf8')));
    }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await install('dist');
