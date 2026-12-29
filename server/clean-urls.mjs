// Clean page addresses: /shop instead of /shop.html. Old .html links keep working via a 301.
export const PAGES = ['index', 'shop', 'product', 'thanks', 'creators', 'admin', 'privacy', 'christmas', 'trainers', 'trainer', 'trainer-studio', 'trainer-signup', 'trainer-sop', 'trainer-preview', 'our-trainers', 'trainer-directory', 'consult', 'our-story', 'links', 'ditching-pills', 'for-work', 'four-formulas', 'try'];

/** Returns the clean path for a legacy .html request path, or null when no redirect applies. */
export function cleanRedirect(url) {
  const parsed = new URL(url, 'https://local.invalid');
  if (['/black-friday', '/black-friday.html', '/bf26', '/bf26.html'].includes(parsed.pathname)) {
    return '/shop';
  }
  if (['/mix-match-2', '/product/mix-match-2'].includes(parsed.pathname) ||
      (['/product', '/product.html'].includes(parsed.pathname) &&
        ['mix2', 'duo-domore', 'duo-relax'].includes(parsed.searchParams.get('sku')))) {
    parsed.searchParams.set('sku', 'mix-match-2');
    return '/product?' + parsed.searchParams.toString();
  }
  if (['/mix-match-3', '/product/mix-match-3'].includes(parsed.pathname) ||
      (['/product', '/product.html'].includes(parsed.pathname) && parsed.searchParams.get('sku') === 'mix3')) {
    parsed.searchParams.set('sku', 'mix-match-3');
    return '/product?' + parsed.searchParams.toString();
  }
  if (['/variety-pack', '/mix-match-4', '/product/variety-pack', '/product/mix-match-4'].includes(parsed.pathname) ||
      (['/product', '/product.html'].includes(parsed.pathname) && ['stack', 'variety-pack'].includes(parsed.searchParams.get('sku')))) {
    parsed.searchParams.set('sku', 'mix-match-4');
    return '/product?' + parsed.searchParams.toString();
  }
  const trainer = /^\/trainer\/([a-z0-9-]{1,60})\/?$/.exec(parsed.pathname);
  if (trainer) { parsed.searchParams.set('t', trainer[1]); return '/trainer?' + parsed.searchParams.toString(); }
  const q = url.indexOf('?');
  const path = q === -1 ? url : url.slice(0, q);
  const query = q === -1 ? '' : url.slice(q);
  const m = /^\/([a-z-]+)\.html$/.exec(path);
  if (!m || !PAGES.includes(m[1])) return null;
  return (m[1] === 'index' ? '/' : '/' + m[1]) + query;
}

export function cleanUrls(req, res, next) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  const target = cleanRedirect(req.originalUrl);
  if (!target) return next();
  res.redirect(301, target);
}
