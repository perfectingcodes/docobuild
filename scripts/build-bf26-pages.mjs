// One shared, external clock script on all public/admin/error HTML pages.
// Build-time injection avoids maintaining divergent copies of the schedule.
import { readdir, readFile, writeFile } from 'node:fs/promises';
for (const name of await readdir('dist')) {
  if (!name.endsWith('.html')) continue;
  const file = 'dist/' + name;
  let html = await readFile(file, 'utf8');
  html = html.replace('</head>', '<link rel="stylesheet" href="/css/bf26-site.css?v=2">\n<script defer src="/js/bf26-site.js?v=2"></script>\n</head>');
  await writeFile(file, html);
}
