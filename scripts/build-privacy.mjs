import { readdir, readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const link = '<a href="/privacy" data-privacy-footer>Privacy Policy</a>';
const disclosure = '<p class="signup__privacy"><small>By signing up you agree to our <a href="/privacy">Privacy Policy</a></small></p>';
function escapeHTML(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
export function renderPolicy(text) {
  return text.trim().split(/\n\s*\n/).map((block, index) => {
    if (index === 0) return `<h1 id="privacy-title">${escapeHTML(block)}</h1>`;
    if (block.startsWith('## ')) return `<h2>${escapeHTML(block.slice(3))}</h2>`;
    const content = escapeHTML(block).replaceAll('\n', '<br>')
      .replace('joyce@docostrips.com', '<a href="mailto:joyce@docostrips.com">joyce@docostrips.com</a>');
    return `<p${index === 1 ? ' class="privacy-policy__date"' : ''}>${content}</p>`;
  }).join('\n');
}
export function renderPrivacyPage(shopHTML, policy) {
  // Reuse the actual storefront header, navigation, footer and scripts instead
  // of creating another copy that could drift from the rest of the website.
  const body = shopHTML.indexOf('<body');
  const main = shopHTML.indexOf('<main', body);
  const endMain = shopHTML.indexOf('</main>', main);
  if (body < 0 || main < 0 || endMain < 0) throw new Error('Storefront shell was not found');
  const resources = (shopHTML.slice(0, body).match(/<link\b[^>]*>/g) || [])
    .filter(tag => /rel="(?:preconnect|stylesheet|icon)"/.test(tag)).join('\n');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<meta name="theme-color" content="#f7941d">
<title>Privacy Policy — DOCO</title>
<meta name="description" content="DOCO Privacy Policy">
<link rel="canonical" href="https://docostrips.com/privacy">
<script src="/js/meta-pixel.js"></script>
${resources}
</head>
${shopHTML.slice(body, main)}
<main id="main" class="privacy-main">
<article class="container privacy-policy" aria-labelledby="privacy-title">
${renderPolicy(policy)}
</article>
</main>
${shopHTML.slice(endMain + '</main>'.length)}`;
}
export function addPrivacyLinks(html) {
  if (!/<footer\b/i.test(html)) {
    // Utility/error pages have no storefront newsletter or footer. Add just
    // the required policy link without replacing their existing page design.
    return html.replace('</body>', `<footer class="privacy-footer">${link}</footer>\n</body>`);
  }
  return html.replace(/<footer\b[\s\S]*?<\/footer>/gi, footer => {
    if (!footer.includes('data-privacy-footer')) {
      if (footer.includes('class="footer__legal"')) {
        footer = footer.replace(/<p class="footer__legal"/, `<p>${link}</p>\n    <p class="footer__legal"`);
      } else {
        footer = footer.replace('</footer>', `<p>${link}</p>\n</footer>`);
      }
    }
    if (!footer.includes('class="signup__privacy"')) {
      footer = footer.replace(/(<form\b[^>]*class="signup__form"[\s\S]*?<\/form>)/,
        `$1\n        ${disclosure}`);
    }
    return footer;
  });
}
async function install(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const file = `${directory}/${entry.name}`;
    if (entry.isDirectory()) await install(file);
    else if (entry.name.endsWith('.html')) await writeFile(file, addPrivacyLinks(await readFile(file, 'utf8')));
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [shop, policy] = await Promise.all([
    readFile('dist/shop.html', 'utf8'), readFile('content/privacy-policy.txt', 'utf8'),
  ]);
  await writeFile('dist/privacy.html', renderPrivacyPage(shop, policy));
  await install('dist');
}
