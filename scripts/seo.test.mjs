import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import robots from '../app/robots.ts';
import sitemap from '../app/sitemap.ts';
import { aiCrawlers, faqs, guidePaths, homeSchema, publicPaths, SITE_DESCRIPTION, SITE_URL } from '../lib/site.ts';
import { PLANS, planIds } from '../lib/plans.ts';
import { moods } from '../lib/gift.ts';
import { readConcepts } from '../lib/lexicon.ts';
import { flowerMeanings, HUB_DESCRIPTION, HUB_TITLE, MEANINGS_DESCRIPTION, MEANINGS_TITLE, occasionPages, studioLink } from '../lib/seo-pages.ts';
import { llmsText } from '../lib/llms.ts';

test('search engines and AI crawlers alike stay out of gifts, checkouts and the API', () => {
  const { rules, sitemap: map } = robots();
  assert.equal(rules[0].userAgent, '*');
  for (const rule of rules) {
    assert.ok(rule.disallow.includes('/*?'));
    assert.ok(rule.disallow.includes('/api/'));
  }
  for (const bot of ['GPTBot', 'ClaudeBot', 'PerplexityBot', 'Google-Extended']) assert.ok(aiCrawlers.includes(bot));
  assert.equal(map, `${SITE_URL}/sitemap.xml`);
});

test('gift links also say noindex, in case a crawler ignores robots.txt', () => {
  const config = readFileSync(new URL('../next.config.ts', import.meta.url), 'utf8');
  for (const key of ['tx', 'id']) assert.match(config, new RegExp(`key: "${key}" \\}\\], headers: noIndex`));
});

test('the sitemap lists only real public pages, and never a gift', () => {
  const urls = sitemap().map(entry => entry.url);
  assert.equal(urls.length, publicPaths.length + guidePaths.length);
  assert.equal(new Set(urls).size, urls.length);
  assert.ok(urls.every(url => url.startsWith(`${SITE_URL}/`) && !url.includes('?')));
  for (const path of [...publicPaths, ...guidePaths].filter(p => p !== '/' && !p.startsWith('/flowers/'))) assert.ok(existsSync(new URL(`../app${path}/page.tsx`, import.meta.url)), `${path} has no page`);
  assert.ok(existsSync(new URL('../app/flowers/[slug]/page.tsx', import.meta.url)));
  assert.ok(occasionPages.every(p => urls.includes(`${SITE_URL}/flowers/${p.slug}`)));
});

test('every guide page has its own address, a real occasion, and links only to real pages', () => {
  const slugs = occasionPages.map(p => p.slug);
  assert.equal(new Set(slugs).size, slugs.length);
  assert.ok(slugs.every(s => /^[a-z0-9-]+$/.test(s)));
  for (const page of occasionPages) {
    assert.ok(moods.includes(page.occasion), `${page.slug}: unknown occasion ${page.occasion}`);
    for (const r of page.related) assert.ok(slugs.includes(r) && r !== page.slug, `${page.slug}: bad related page ${r}`);
    assert.ok(page.scenes.length >= 3 && page.faqs.length >= 3 && page.notes.length >= 3, `${page.slug} is too thin`);
  }
});

test('every guide title and description fits in a search result, and none repeats another', () => {
  const titles = [...occasionPages.map(p => p.title), HUB_TITLE, MEANINGS_TITLE];
  const descriptions = [...occasionPages.map(p => p.description), HUB_DESCRIPTION, MEANINGS_DESCRIPTION];
  for (const t of titles) assert.ok(t.length <= 60, `${t.length} characters: ${t}`);
  for (const d of descriptions) assert.ok(d.length <= 160, `${d.length} characters: ${d}`);
  assert.equal(new Set(titles).size, titles.length);
  assert.equal(new Set(descriptions).size, descriptions.length);
});

test('every scene a guide page offers grows a real flower in the studio', () => {
  const prompts = [...occasionPages.flatMap(p => p.scenes.map(s => s.prompt)), ...flowerMeanings.map(f => f.prompt)];
  for (const prompt of prompts) {
    assert.ok(readConcepts(prompt).some(m => m.concept.group === 'flower'), `no flower understood in: ${prompt}`);
    assert.ok(prompt.length <= 300);
  }
});

test('studio links carry the occasion and scene, and never look like a gift link', () => {
  const link = new URL(studioLink('I’m sorry', 'White tulips in the rain — I’m sorry'), SITE_URL);
  assert.equal(link.pathname, '/');
  assert.equal(link.hash, '#create');
  assert.equal(link.searchParams.get('occasion'), 'I’m sorry');
  assert.equal(link.searchParams.get('flowers'), 'White tulips in the rain — I’m sorry');
  assert.ok(!link.searchParams.has('tx') && !link.searchParams.has('id'));
});

test('llms.txt quotes the real prices and lists every guide page and FAQ', () => {
  const text = llmsText();
  for (const id of planIds) assert.ok(text.includes(`$${PLANS[id].usd} (${PLANS[id].php})`), `${id} price missing`);
  for (const path of guidePaths) assert.ok(text.includes(`${SITE_URL}${path})`), `${path} missing`);
  for (const f of faqs) assert.ok(text.includes(f.question), `${f.question} missing`);
});

test('structured data states the real prices', () => {
  const graph = JSON.parse(homeSchema())['@graph'];
  const app = graph.find(node => node['@type'] === 'WebApplication');
  assert.deepEqual(app.offers.map(o => o.price), planIds.map(id => PLANS[id].usd));
  assert.equal(graph.find(node => node['@type'] === 'FAQPage').mainEntity.length, faqs.length);
});

test('the FAQ quotes each pass as it is sold', () => {
  const text = faqs.map(f => f.answer).join(' ');
  for (const id of ['month', 'quarter', 'year']) assert.ok(text.includes(`$${PLANS[id].usd}`));
  for (const id of ['month', 'quarter', 'year', 'lifetime']) assert.ok(text.includes(`${PLANS[id].giftDays} days on the ${PLANS[id].label} pass`));
  for (const id of ['month', 'quarter']) assert.ok(text.includes(`${PLANS[id].words.toLocaleString('en-US')} words on the ${PLANS[id].label} pass`));
  assert.ok(text.includes(`${PLANS.year.words.toLocaleString('en-US')} words on the ${PLANS.year.label} and ${PLANS.lifetime.label} passes`));
  assert.ok(text.includes('deleted after 6 hours'));
});

test('the description fits in a search result', () => {
  assert.ok(SITE_DESCRIPTION.length <= 160, `${SITE_DESCRIPTION.length} characters`);
});

test('the logo is drawn with shapes, so it looks the same where its font is missing', () => {
  const svg = readFileSync(new URL('../public/favicon.svg', import.meta.url), 'utf8');
  assert.doesNotMatch(svg, /<text/);
  assert.ok(existsSync(new URL('../app/favicon.ico', import.meta.url)));
});

test('every icon the manifest and structured data name is a real file', async () => {
  const { default: manifest } = await import('../app/manifest.ts');
  const logo = JSON.parse(homeSchema())['@graph'].find(node => node['@type'] === 'Organization').logo.url;
  for (const src of [...manifest().icons.map(icon => icon.src), logo.slice(SITE_URL.length)]) {
    assert.ok(existsSync(new URL(`../public${src}`, import.meta.url)), `${src} is missing`);
  }
});
