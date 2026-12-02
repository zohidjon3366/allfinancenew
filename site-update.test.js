'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const security = require('./consult-security');
const read = file => fs.readFileSync(require('node:path').join(__dirname, file), 'utf8');
const source = read('assets/js/site.js');

function element(value = '') {
  return { value, handlers: {}, addEventListener(event, fn) { this.handlers[event] = fn; },
    reportValidity: () => true, hasAttribute: () => true, focus() {} };
}
function initialize(elements, { search = '', fetch, values = [] } = {}) {
  const document = { querySelectorAll: () => [], getElementById: id => elements[id],
    addEventListener() {}, body: { dataset: { lang: 'uz' } }, documentElement: { lang: 'uz' } };
  const window = { matchMedia: () => ({ matches: true }) };
  class FormData { entries() { return values; } }
  vm.runInNewContext(source, { document, window, location: { search }, URLSearchParams, fetch, FormData });
}

test('new article is dated, canonical, cites official guidance, and forwards campaign', () => {
  const html = read('qqsdan-aosga-otish.html');
  assert.match(html, /rel="canonical" href="https:\/\/allfinance\.uz\/qqsdan-aosga-otish\.html"/);
  assert.match(html, /18-dekabrga qadar/);
  assert.match(html, /kamida 12 oy/);
  assert.match(html, /gov\.uz\/oz\/soliq\/news\/view\/253396/);
  assert.match(html, /id="campaignConsult" href="\/index.html#consult"/);
  assert.match(read('index.html'), /href="\/maxfiylik\.html"/);
});

test('article preserves only inbound known attribution and never tags organic clicks', () => {
  for (const [search, expected] of [
    ['', '/index.html#consult'],
    ['?utm_campaign=qqs-aos-2026', '/index.html#consult'],
    ['?utm_source=instagram&utm_campaign=unrecognized', '/index.html?utm_source=instagram#consult'],
    ['?utm_source=instagram&utm_campaign=qqs-aos-2026', '/index.html?utm_source=instagram&utm_campaign=qqs-aos-2026#consult']
  ]) {
    const link = { href: '/index.html#consult', setAttribute(name, value) { this[name] = value; } };
    initialize({ campaignConsult: link }, { search });
    assert.equal(link.href, expected);
  }
});

test('estimator preserves baseline, import cost and existing incremental rounding', () => {
  const el = {
    calcBtn: element(), employees: element('5'), invoices: element('30'), bankOps: element('50'),
    taxType: element('turnover'), importExport: element(), calcPrice: element(),
    calcExplanation: element(), calcBasis: element(), calcBreakdown: element()
  };
  initialize(el);
  el.calcBtn.handlers.click();
  assert.match(el.calcPrice.textContent, /1.500.000/);
  assert.match(el.calcBasis.textContent, /Basic/);
  assert.match(el.calcBreakdown.textContent, /50 ta bank/);
  assert.equal(el.calcExplanation.hidden, false);
  el.employees.value = '6'; el.invoices.value = '32'; el.bankOps.value = '54';
  el.taxType.value = 'vat'; el.importExport.checked = true;
  el.employees.handlers.input();
  assert.equal(el.calcExplanation.hidden, true);
  el.calcBtn.handlers.click();
  assert.match(el.calcPrice.textContent, /4.900.000/);
  assert.match(el.calcBreakdown.textContent, /Import-eksport/);
  assert.match(el.calcBreakdown.textContent, /Yaxlitlaş/);
});

test('consultation keeps source label, reports stored-only result and handles failure', async () => {
  const el = { consultForm: element(), formMessage: element(), consultFallback: element() };
  const button = {};
  el.consultForm.querySelector = () => button;
  let resets = 0; el.consultForm.reset = () => { resets++; };
  let payload, response = { ok: true, notified: false }, status = true;
  initialize(el, { search: '?utm_source=instagram&utm_campaign=qqs-aos-2026',
    values: [['name', 'Sinov Mijoz'], ['phone', '998000000001']],
    fetch: async (url, req) => { assert.equal(url, '/api/consult'); payload = JSON.parse(req.body);
      return { ok: status, json: async () => response }; }
  });
  await el.consultForm.handlers.submit({ preventDefault() {} });
  assert.equal(payload.source, 'instagram');
  assert.equal(payload.campaign, 'qqs-aos-2026');
  assert.match(el.formMessage.textContent, /Murojaat saqlandi/);
  assert.equal(el.consultFallback.hidden, false);
  response = { ok: true, notified: true };
  await el.consultForm.handlers.submit({ preventDefault() {} });
  assert.match(el.formMessage.textContent, /yuborildi/);
  assert.equal(el.consultFallback.hidden, true);
  status = false;
  await el.consultForm.handlers.submit({ preventDefault() {} });
  assert.match(el.formMessage.textContent, /muammo/);
  assert.equal(el.consultFallback.hidden, false);
  assert.equal(resets, 2);
  assert.equal(button.disabled, false);
});

test('server intake only retains the recognized Instagram campaign', () => {
  const input = { name: 'Sinov Mijoz', phone: '998000000001' };
  assert.deepEqual(security.validate({ ...input, source: 'instagram', campaign: 'qqs-aos-2026' }),
    { ...input, company: '', comment: '', service: '', source: 'instagram', campaign: 'qqs-aos-2026' });
  assert.equal(security.validate({ ...input, source: 'instagram', campaign: 'unexpected' }).campaign, undefined);
  assert.equal(security.validate({ ...input, source: 'unknown', campaign: 'qqs-aos-2026' }).source, undefined);
});
