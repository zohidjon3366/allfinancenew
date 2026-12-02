const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const langs = ['uz', 'ru', 'en', 'zh'];
const iso = value => {
  const date = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value) throw Error('Invalid date: ' + value);
  return date;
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
      if (!/^[a-z0-9-]+$/.test(entry.id || '') || !['hisobot','hisobot_tolov','tolov','ariza','boshqa'].includes(entry.type)) throw Error('Invalid id or category for ' + entry.title.uz);
      const key = entry.id;
      if (keys.has(key)) throw Error('Duplicate event: ' + key);
      keys.add(key);
    }
  }
}
console.log('Verified calendar and rental sources passed validation.');
