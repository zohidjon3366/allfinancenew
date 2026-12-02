'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { mkdtempSync } = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { createServer } = require('node:net');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { uzDisplay, uzArticleHtml, uzUsefulView } = require('./uz-copy');

test('fixes split modifiers but keeps tutuq and proper literals', () => {
  assert.equal(uzDisplay("Soliq hisobotlari va to  ‘lov muddatlari · O  ‘zbekiston"), 'Soliq hisobotlari va tölov muddatlari · Özbekiston');
  assert.equal(uzDisplay("Is’hoq va ma 'lumot. Google Sheets, Chrome va HTTPS://gov.uz/oz/soliq?o%27zg"), 'Isʼhoq va maʼlumot. Google Sheets, Chrome va HTTPS://gov.uz/oz/soliq?o%27zg');
  assert.equal(uzDisplay("QOʻSHIMCHA  ish, cho’qqi."), 'QÖŞIMÇA iş, çöqqi.');
  assert.equal(uzDisplay('    Jadval  birligi'), ' Jadval birligi');
});

test('leaves article markup, IDs, and linked values intact', () => {
  assert.equal(uzArticleHtml('<p data-code="9 sh" title="14 ch">Ma&rsquo;lumot va o&lsquo;zgarishlar: <a href="https://lex.uz/docs/-8442717?sh=2">Ish</a></p>'),
    '<p data-code="9 sh" title="14 ch">Maʼlumot va özgarişlar: <a href="https://lex.uz/docs/-8442717?sh=2">Iş</a></p>');
});

test('transliterates historic calendar display without rewriting other locales, identifiers, dates or source URLs', () => {
  const s = { id: 'ish-muddati', date: '2026-07-16', title: { uz: 'Тўлов', ru: 'Платёж' },
    manba: 'https://lex.uz/hisobot-topshirish', sanalar: [{ hafta_kuni: 'Душанба', hisobot_davri: '2026-06',
      muddatlar: [{ nomi: 'ҚҚС ҳисоботини тақдим этиш ва тўлаш', kategoriya: 'hisobot_va_tolov' }] }] };
  const out = uzUsefulView(s, { cyrillic: true });
  assert.deepEqual(out, { ...s, title: { uz: 'Tölov', ru: 'Платёж' }, sanalar: [{ ...s.sanalar[0], hafta_kuni: 'Duşanba',
    muddatlar: [{ nomi: 'QQS hisobotini taqdim etiş va tölaş', kategoriya: 'hisobot_va_tolov' }] }] });
  assert.deepEqual(s.title, { uz: 'Тўлов', ru: 'Платёж' });
});

test('public server applies display layer in Uzbek only and preserves approved expert article, seed records, route names and homepage/guide copy', async t => {
  const portProbe = createServer().listen(0, '127.0.0.1');
  await once(portProbe, 'listening');
  const port = portProbe.address().port;
  await new Promise(resolve => portProbe.close(resolve));
  const dir = mkdtempSync(path.join(tmpdir(), 'af-uz-imlo-'));
  const src = require('./data/useful-admin-data.json');
  const injected = JSON.parse(JSON.stringify(src));
  injected.sections.calendar.subtitle.uz = 'Soliq hisobotlari va to  ‘lov muddatlari · O  ‘zbekiston';
  const file = path.join(dir, 'useful-admin-data.json');
  await fs.writeFile(file, JSON.stringify(injected));
  const child = spawn(process.execPath, ['server.js'], {
    cwd: __dirname, env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir,
      TELEGRAM_BOT_TOKEN: '', TELEGRAM_CHAT_ID: '' }, stdio: 'ignore'
  });
  t.after(async () => { if (child.exitCode === null) { child.kill(); await once(child, 'exit'); } await fs.rm(dir, { recursive: true, force: true }); });
  const get = p => fetch('http://127.0.0.1:' + port + p);
  for (let i = 0; i < 40; i++) {
    try { if ((await get('/health')).ok) break; } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 35));
  }
  const c = await (await get('/api/useful-custom/calendar?lang=uz')).json();
  assert.equal(c.subtitle.uz, 'Soliq hisobotlari va tölov muddatlari · Özbekiston');
  assert.equal(c.sanalar[0].hafta_kuni, 'Duşanba');
  assert.equal(c.sanalar[0].muddatlar[0].id, injected.sections.calendar.langData.uz.sanalar[0].muddatlar[0].id);
  assert.equal(c.sanalar[0].muddatlar[0].hisobot_davri, injected.sections.calendar.langData.uz.sanalar[0].muddatlar[0].hisobot_davri);
  for (const lang of ['ru', 'en', 'zh']) {
    const payload = await (await get('/api/useful-custom/calendar?lang=' + lang)).json();
    assert.deepEqual(payload.subtitle, injected.sections.calendar.subtitle);
    assert.equal(payload.sarlavha, injected.sections.calendar.langData[lang].sarlavha ?? injected.sections.calendar.sarlavha);
  }
  const hub = await (await get('/api/useful-custom?lang=uz')).json();
  assert.equal(hub.sections.info.title.uz, 'Amaldagi körsatkiçlar');
  assert.equal(hub.sections.links.title.uz, 'Foydali havolalar');
  assert.equal(hub.sections.laws.title.uz, 'Qonun hujjatlari');
  assert.equal(hub.sections.workdays.subtitle.uz, '5 va 6 kunlik iş haftasi uçun taqvim va iş vaqti balansi');
  assert.deepEqual(JSON.parse(await fs.readFile(file, 'utf8')), injected);
  const approved = require('./data/editorial/ikkinchi-imkon-2026.json');
  const news = await (await get('/api/news?lang=uz')).json();
  const item = news.find(x => x.id === approved.id);
  assert.equal(item.title, approved.translations.uz.title);
  assert.equal(item.image, approved.image);
  assert.equal(item.content, approved.translations.uz.content);
  for (const href of item.content.matchAll(/href="([^"]+)"/g)) assert.ok(approved.translations.uz.content.includes(href[1]));
  const seo = await (await get('/maqola.html?id=' + approved.id)).text();
  assert.match(seo, /<title>«Ikkinçi imkon»/);
  const calculator = await (await get('/narxlar.html')).text();
  assert.match(calculator, /id="calcBtn"/);
  const guide = await (await get('/qqsdan-aosga-otish.html')).text();
  assert.match(guide, /kamida 12 oy/);
  assert.match(guide, /18-dekabrga qadar/);
  assert.match(guide, /2027-yil 1-yanvardan ötişga tegişli/);
  assert.match(guide, /https:\/\/gov\.uz\/oz\/soliq\/news\/view\/253396/);
});
