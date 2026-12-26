#!/usr/bin/env bash
set -euo pipefail

# Publish only the website, never repository metadata or workspace files.
# Black Friday pages and banners are unlinked until next year (files kept in repo).
cd "$(dirname "$0")"
rm -rf dist
mkdir dist
cp index.html shop.html product.html thanks.html creators.html admin.html christmas.html trainers.html trainer.html trainer-studio.html trainer-signup.html trainer-sop.html trainer-preview.html our-trainers.html trainer-directory.html consult.html our-story.html links.html ditching-pills.html for-work.html four-formulas.html try.html 404.html robots.txt sitemap.xml llms.txt dist/
cp -R assets css js dist/
node scripts/build-shop-lineup.mjs
node scripts/build-content-schema.mjs
node scripts/build-mix4-pages.mjs
node scripts/build-privacy.mjs
node scripts/build-klaviyo.mjs
echo "Static site ready in dist/"
