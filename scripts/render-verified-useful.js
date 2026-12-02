const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const langs = ['uz', 'ru', 'en', 'zh'];
const apply = process.argv.includes('--write');
const mark = /<!-- verified-useful:start -->.*?<!-- verified-useful:end -->\r?\n?/s;
const esc = value => value.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const iso = value => {
  const date = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) throw Error('Invalid date: ' + value);
  return date;
};
const words = {
  uz: ['Tanlangan muhim muddatlar', 'Bu töliq soliq taqvimi emas. Taalluqli muddatni soliq kabinetingizdan tekşiring. Avvalgi taqvim quyida saqlangan.', 'Rasmiy manba', 'Tekşirilgan sana'],
  ru: ['Избранные важные сроки', 'Это не полный налоговый календарь. Проверьте применимый срок в налоговом кабинете. Прежний календарь сохранён ниже.', 'Официальный источник', 'Дата проверки'],
  en: ['Selected key deadlines', 'This is not a complete tax calendar. Check the deadline that applies to you in your taxpayer account. The existing calendar is retained below.', 'Official source', 'Checked'],
  zh: ['部分重要期限', '本清单并非完整税务日历。请在纳税人账户中核对适用期限。原日历保留在下方。', '官方来源', '核实日期']
};
const validateEntry = entry => {
  const u = new URL(entry.source);
  if (u.protocol !== 'https:' || !['lex.uz', 'gov.uz', 'soliq.uz', 'cbu.uz', 'e-qaror.gov.uz'].includes(u.hostname) || u.username || u.password || u.port)
    throw Error('Not an approved official source: ' + entry.source);
  for (const key of ['title', 'note']) for (const lang of langs) {
    if (typeof entry[key]?.[lang] !== 'string' || !entry[key][lang].trim()) throw Error('Missing ' + key + ' in ' + lang);
  }
};
for (const section of ['calendar', 'rent']) {
  const data = JSON.parse(fs.readFileSync(path.join(root, 'data', 'verified-useful', section + '.json'), 'utf8'));
  iso(data.checked);
  const calendar = section === 'calendar';
  const entries = calendar ? data.entries : [data];
  if (!entries.length) throw Error('No entries in ' + section);
  const keys = new Set();
  for (const entry of entries) {
    validateEntry(entry);
    if (calendar) {
      iso(entry.date);
      const key = entry.date + ' ' + entry.title.uz;
      if (keys.has(key)) throw Error('Duplicate event: ' + key);
      keys.add(key);
    }
  }
  if (calendar) entries.sort((a, b) => a.date.localeCompare(b.date));
  const month = calendar && entries.every(entry => entry.date.slice(0, 7) === entries[0].date.slice(0, 7)) ? entries[0].date : null;
  for (const lang of langs) {
    const [heading, intro, source, checked] = words[lang];
    const dateText = date => new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(iso(date));
    const calendarHeading = month ? heading + ': ' + new Intl.DateTimeFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(iso(month)) : heading;
    const anchor = entry => `<a href="${esc(entry.source)}" target="_blank" rel="noopener noreferrer">${source}</a>`;
    const content = calendar ? `${intro ? '<p>' + intro + '</p>' : ''}<div class="bp-calendar-list">${entries.map(entry => `<article class="bp-deadline-card"><div class="bp-deadline-body"><time datetime="${entry.date}">${esc(dateText(entry.date))}</time><h3>${esc(entry.title[lang])}</h3><p>${esc(entry.note[lang])}</p>${anchor(entry)}</div></article>`).join('')}</div>` :
      `<p>${esc(data.note[lang])}</p><p>${anchor(data)}</p>`;
    const block = `<!-- verified-useful:start -->\n<section class="bp-panel" aria-labelledby="verified-useful-title"><h2 id="verified-useful-title">${esc(calendar ? calendarHeading : data.title[lang])}</h2><p><small>${checked}: <time datetime="${data.checked}">${esc(dateText(data.checked))}</time></small></p>${content}</section>\n<!-- verified-useful:end -->\n`;
    const file = path.join(root, lang === 'uz' ? '' : lang, `foydali-${section}.html`);
    const original = fs.readFileSync(file, 'utf8');
    const marker = `<div class="bp-panel" data-useful-custom-page="${section}">`;
    if (original.split(marker).length !== 2) throw Error('CMS insertion anchor not unique: ' + file);
    const updated = mark.test(original) ? original.replace(mark, block) : original.replace(marker, block + marker);
    if (apply) fs.writeFileSync(file, updated);
    else if (original !== updated) throw Error('Stale page: ' + file + '; run node scripts/render-verified-useful.js --write');
  }
}
console.log(`Verified useful pages: 8 (${apply ? 'updated' : 'checked'})`);
