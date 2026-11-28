import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPolicy, renderPrivacyPage, addPrivacyLinks } from '../scripts/build-privacy.mjs';
import { cleanRedirect } from '../server/clean-urls.mjs';

const policy = readFileSync('content/privacy-policy.txt', 'utf8');
const shop = readFileSync('shop.html', 'utf8');
function text(html) {
  return html.replace(/<[^>]+>/g, ' ').replaceAll('&amp;', '&').replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>').replace(/\s+/g, ' ').trim();
}
test('policy rendering preserves every supplied word, punctuation, paragraph and heading in order', () => {
  const rendered = renderPolicy(policy);
  assert.equal(text(rendered), policy.replace(/^## /gm, '').replace(/\s+/g, ' ').trim());
  assert.equal((rendered.match(/<h1\b/g) || []).length, 1);
  assert.equal((rendered.match(/<h2>/g) || []).length, 11);
  assert.equal((rendered.match(/<p\b/g) || []).length,
    policy.trim().split(/\n\s*\n/).filter((block, index) => index > 0 && !block.startsWith('## ')).length);
  assert.match(rendered, /DOCO \(The Do Company LLC\)<br>12940 Express Ct, Ste 8<br>Fort Myers, FL 33913<br><a href="mailto:joyce@docostrips.com">joyce@docostrips.com<\/a>/);
  assert.match(rendered, /Last updated: November 28, 2026/);
  assert.doesNotMatch(rendered, /¶|## /);
});
test('privacy page reuses actual storefront header/footer/fonts and has no shop product schema', () => {
  const page = renderPrivacyPage(shop, policy);
  const header = shop.match(/<header class="site-header"[\s\S]*?<\/header>/)[0];
  const footer = shop.match(/<footer\b[\s\S]*?<\/footer>/)[0];
  assert.ok(page.includes(header));
  assert.ok(page.includes(footer));
  assert.ok(page.includes(shop.match(/<link href="https:\/\/fonts\.googleapis\.com[^>]+>/)[0]));
  assert.match(page, /<title>Privacy Policy — DOCO<\/title>/);
  assert.match(page, /href="https:\/\/docostrips.com\/privacy"/);
  assert.doesNotMatch(page, /application\/ld\+json|Shop DOCO Strips —/);
  assert.equal(cleanRedirect('/privacy.html'), '/privacy');
  assert.equal(cleanRedirect('/privacy.html?source=footer'), '/privacy?source=footer');
});
test('footer additions preserve everything outside footer and keep newsletter behavior intact', () => {
  const updated = addPrivacyLinks(shop);
  assert.equal(updated.replace(/<footer\b[\s\S]*?<\/footer>/, ''),
    shop.replace(/<footer\b[\s\S]*?<\/footer>/, ''));
  assert.match(updated, /<p class="signup__privacy"><small>By signing up you agree to our <a href="\/privacy">Privacy Policy<\/a><\/small><\/p>/);
  assert.match(updated, /<a href="\/privacy" data-privacy-footer>Privacy Policy<\/a>/);
  assert.ok(updated.includes(shop.match(/<form class="signup__form"[\s\S]*?<\/form>/)[0]));
  assert.equal(addPrivacyLinks(updated), updated, 'build transform must be idempotent');
});
test('every existing page footer receives its policy link, including utility/error pages', () => {
  for (const name of ['index', 'shop', 'product', 'thanks', 'creators', 'black-friday', '404', 'admin']) {
    const source = readFileSync(`${name}.html`, 'utf8');
    const updated = addPrivacyLinks(source);
    assert.match(updated, /<footer\b[\s\S]*?<a href="\/privacy" data-privacy-footer>Privacy Policy<\/a>[\s\S]*?<\/footer>/, name);
    if (/<footer\b[\s\S]*?class="signup__form"/.test(source)) assert.match(updated, /class="signup__privacy"/, name);
    assert.equal(addPrivacyLinks(updated), updated, name);
  }
  assert.match(readFileSync('build.sh', 'utf8'), /node scripts\/build-privacy\.mjs\nnode scripts\/build-klaviyo\.mjs/);
});
