// The visible home-page FAQ is authoritative; publish identical search-engine answers.
// The source contains an empty FAQ node; fill it from the reviewed visible answers.
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

export function plainText(html) {
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", rsquo: '’', lsquo: '‘',
    ldquo: '“', rdquo: '”', mdash: '—', ndash: '–', nbsp: ' ', reg: '®' };
  return html.replace(/<[^>]*>/g, '').replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (all, entity) => {
    if (entity[0] === '#') return String.fromCodePoint(
      entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1)));
    return entities[entity] ?? all;
  }).replace(/\s+/g, ' ').trim();
}
export function synchronizeFAQ(html) {
  const section = html.match(/<section class="faq" id="faq">([\s\S]*?)<\/section>/)?.[1];
  if (!section) throw new Error('Missing visible home FAQ');
  const questions = [...section.matchAll(/<details\b[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)]
    .map(([, question, answer]) => ({
      '@type': 'Question', name: plainText(question),
      acceptedAnswer: { '@type': 'Answer', text: plainText(answer) },
    }));
  if (questions.length !== 8) throw new Error('Expected all eight home FAQ answers');
  let replaced = false;
  const output = html.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/g, (_, start, json, end) => {
    const data = JSON.parse(json);
    for (const entry of data['@graph'] || []) {
      if (entry['@type'] !== 'FAQPage') continue;
      entry.mainEntity = questions;
      replaced = true;
    }
    return start + JSON.stringify(data).replace(/</g, '\\u003c') + end;
  });
  if (!replaced) throw new Error('Missing FAQ structured data');
  return output;
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = 'dist/index.html';
  await writeFile(file, synchronizeFAQ(await readFile(file, 'utf8')));
}
