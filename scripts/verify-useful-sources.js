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
      if (!/^[a-z0-9-]+$/.test(entry.id || '') || !['hisobot','hisobot_tolov','tolov','ariza','boshqa','tartib'].includes(entry.type)) throw Error('Invalid id or category for ' + entry.title.uz);
      const key = entry.id;
      if (keys.has(key)) throw Error('Duplicate event: ' + key);
      keys.add(key);
    }
  }
}
const directory = JSON.parse(fs.readFileSync(path.join(root, 'data', 'verified-useful', 'links.json'), 'utf8'));
const approvedHosts = new Set(['lex.uz','gov.uz','my.soliq.uz','oldmy.soliq.uz','my.gov.uz','nps.xb.uz','faktura.uz','cbu.uz']);
const seenIds = new Set();
function verifyUsefulURL(raw) {
  if (raw === '/foydali-valyuta.html') {
    for (const lang of langs) if (!fs.existsSync(path.join(root, lang === 'uz' ? '' : lang, raw.slice(1)))) throw new Error('Missing local exchange rates page: ' + lang);
    return;
  }
  const url = new URL(raw);
  if (url.protocol !== 'https:' || url.port || url.username || url.password || !approvedHosts.has(url.hostname)) throw new Error('Unverified Useful URL: ' + raw);
}
function verifyCopy(value) {
  for (const lang of langs) if (typeof value?.[lang] !== 'string' || !value[lang].trim()) throw new Error('Missing Useful text in ' + lang);
}
for (const item of [...directory.links, ...directory.guides]) {
  if (!/^[a-z0-9-]+$/.test(item.id) || seenIds.has(item.id)) throw new Error('Invalid/duplicate Useful item: ' + item.id);
  seenIds.add(item.id);
  verifyCopy(item.title);
  if (item.url) {
    verifyUsefulURL(item.url);
    verifyCopy(item.note);
  } else {
    verifyCopy(item.preview);
    if (!item.paragraphs?.length || !item.sources?.length) throw new Error('Missing article body or source for ' + item.id);
    item.paragraphs.forEach(verifyCopy);
    for (const source of item.sources) { verifyUsefulURL(source.url); verifyCopy(source.label); }
  }
}
for (const item of directory.laws) item.urls.forEach(verifyUsefulURL);
console.log('Verified calendar, rental and directory sources passed validation.');
