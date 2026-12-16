const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const covers = require('./editorial-covers');

const LANGS = ['uz','ru','en','zh'];
const TOPICS = new Set(['tax','finance','banking','accounting','audit','economy','briefing']);
const ROOT_SOURCES = ['gov.uz','davlat.uz','lex.uz','cbu.uz','stat.uz','soliq.uz','soliq.gov.uz','ach.gov.uz','regulation.gov.uz'];
const SOURCE_TEXT = {
  uz: ['Rasmiy manbalar','E’lon sanasi','Tegişli sana'],
  ru: ['Официальные источники','Опубликовано','Дата действия'],
  en: ['Official sources','Published','Applies on/from'],
  zh: ['官方来源','发布日期','适用或生效日期']
};
const isDate = value => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const dt = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+dt) && dt.toISOString().slice(0,10) === value;
};
const html = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const text = (value, min, max, label) => {
  if (typeof value !== 'string' || value.trim().length < min || value.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value)) throw new Error('Invalid ' + label);
  return value.trim();
};
function officialURL(value) {
  const u = new URL(value);
  if (u.protocol !== 'https:' || u.username || u.password || u.port ||
      !ROOT_SOURCES.some(host => u.hostname === host || u.hostname.endsWith('.' + host))) {
    throw new Error('Invalid primary source URL: ' + value);
  }
  return u.href;
}
function buildRelease(value, name, root) {
  if (!value || !isDate(value.date) || typeof value.id !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value.id) ||
      !value.id.startsWith(value.date + '-') || value.id.length > 90 || name !== value.id + '.json' ||
      !Array.isArray(value.topics) || !value.topics.length || value.topics.some(x => !TOPICS.has(x))) {
    throw new Error('Invalid name, ID, date or topics: ' + name);
  }
  if (!Array.isArray(value.sources) || !value.sources.length || value.sources.length > 8) throw new Error('Invalid number of primary sources: ' + name);
  const urls = new Set();
  const sources = value.sources.map(source => {
    const url = officialURL(source.url);
    if (urls.has(url)) throw new Error('Duplicate primary source: ' + url);
    urls.add(url);
    if (!source.publishedOn && !source.appliesOn) throw new Error('Missing source date: ' + url);
    for (const key of ['publishedOn','appliesOn']) if (source[key] !== undefined && !isDate(source[key])) throw new Error('Invalid source date: ' + url);
    if (source.publishedOn && source.publishedOn > value.date) throw new Error('Source publication is later than the edition date: ' + url);
    return {...source,url};
  });
  const image = value.image;
  if (image !== '/assets/img/news/' + value.id + '.jpg' ||
      covers.readCover(image,{root})?.photoMime !== 'image/jpeg') {
    throw new Error('A dedicated topic JPG is required for ' + name);
  }
  const translations = {};
  for (const lang of LANGS) {
    const item = value.translations?.[lang];
    const title = text(item?.title, 5, 160, lang + ' title');
    const category = text(item?.category, 2, 60, lang + ' category');
    const excerpt = text(item?.excerpt, 15, 400, lang + ' excerpt');
    if (!Array.isArray(item?.blocks) || !item.blocks.length || item.blocks.length > 8) throw new Error('Invalid article blocks for ' + lang);
    const body = item.blocks.map(block => {
      if (!Array.isArray(block?.paragraphs) || !block.paragraphs.length || block.paragraphs.length > 8) throw new Error('Invalid paragraphs for ' + lang);
      return (block.heading ? '<h3>' + html(text(block.heading, 2, 160, lang + ' heading')) + '</h3>' : '') +
        block.paragraphs.map(p => '<p>' + html(text(p, 8, 1800, lang + ' paragraph')) + '</p>').join('');
    }).join('');
    const [sourceHeading,published,applies] = SOURCE_TEXT[lang];
    const references = sources.map(source => '<li><a href="' + html(source.url) + '" target="_blank" rel="noopener noreferrer">' +
      html(text(source.label?.[lang], 2, 180, lang + ' source label')) + '</a>' +
      (source.publishedOn ? ' (' + published + ': ' + source.publishedOn + ')' : '') +
      (source.appliesOn ? ' (' + applies + ': ' + source.appliesOn + ')' : '') + '</li>').join('');
    translations[lang] = {title,category,excerpt,content:body + '<h3>' + sourceHeading + '</h3><ul>' + references + '</ul>'};
  }
  return {id:value.id,date:value.date,status:'published',image,translations,availableLangs:LANGS,editorialTopics:value.topics};
}
function loadReleases(root) {
  const dir = path.join(root, 'data', 'editorial', 'releases');
  const seen=new Set();
  return fs.readdirSync(dir).filter(name => name.endsWith('.json')).sort().map(name => {
    const item=buildRelease(JSON.parse(fs.readFileSync(path.join(dir,name),'utf8')),name,root);
    const hash=covers.digest(covers.readCover(item.image,{root}).photoBytes);
    if(seen.has(hash))throw new Error('An editorial cover is reused: '+name);
    seen.add(hash);
    return item;
  });
}
function installReleases({items, newsFile, receiptDir, writeNews, today}) {
  const current = JSON.parse(fs.readFileSync(newsFile,'utf8'));
  if (!Array.isArray(current)) throw new Error('Cannot publish over invalid CMS data');
  const eligible = items.filter(item => item.date <= today);
  if (!eligible.length) return 0;
  fs.mkdirSync(receiptDir, {recursive:true});
  let inserted = 0;
  for (const item of eligible) {
    const receipt = path.join(receiptDir, item.id);
    if (fs.existsSync(receipt)) continue;
    if (!current.some(saved => saved?.id === item.id)) {
      current.unshift(item);
      writeNews(current);
      inserted++;
    }
    // An existing edited/draft item owns the ID. Record it without replacing it.
    // The server cannot accept admin mutations before this startup pass returns.
    const fd = fs.openSync(receipt, 'wx', 0o600);
    try { fs.writeFileSync(fd, item.date + '\n', 'utf8'); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  }
  return inserted;
}
function reviseRelease({items, updated, writeNews, previousDigest}) {
  if (!updated) return false;
  const index = items.findIndex(item=>item?.id===updated.id);
  if (index<0) return false;
  const old = items[index];
  const tuples = LANGS.map(lang=>['title','category','excerpt','content'].map(field=>old.translations?.[lang]?.[field]));
  const digest = createHash('sha256').update(JSON.stringify(tuples)).digest('hex');
  if (digest!==previousDigest) return false;
  const revised = items.slice();
  revised[index] = {...old, translations:updated.translations, editorialTopics:updated.editorialTopics};
  writeNews(revised);
  return true;
}
module.exports = {loadReleases, buildRelease, installReleases, reviseRelease};
if (require.main === module) console.log('Validated editorial releases:', loadReleases(__dirname).length);
