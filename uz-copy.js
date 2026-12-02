'use strict';

// Presentation only. URLs, media, technical identifiers and stored CMS records
// are not rewritten; apply this only to known Uzbek display fields.
const protectedNames = /\b(?:Google (?:Sheets|Search(?: Console)?|Chrome)|WhatsApp|ChatGPT|BuxgalterPRO|LinkedIn|Telegram|Instagram|Microsoft (?:Excel|SharePoint)|Chrome|Shan(?:ghai|xi)|Tashkent)\b/giu;
const linksAndNames = new RegExp(
  "(?:https?://|mailto:|tel:|www\\.)[^\\s<>“”«»]+|[\\p{L}\\d._+-]+@[\\p{L}\\d.-]+\\.[a-z]{2,}|(?:[a-z0-9-]+\\.)+(?:uz|com|org|net)(?:/[^\\s<>“”«»]*)?|"
  + protectedNames.source, 'giu');
const apostrophe = "[‘’ʻʼ'\`´ʽʹ]";
const white = '[\\t \\u00a0\\u202f]';
const joinVowel = new RegExp(`([oOgG])${white}*${apostrophe}${white}*(?=[\\p{L}])`, 'gu');
const tutuq = new RegExp(`(\\p{L})${white}*${apostrophe}${white}*(?=\\p{L})`, 'gu');
const nativePhrases = new Map([
  ['Amaldagi info', 'Amaldagi körsatkiçlar'],
  ['Foydali linklar', 'Foydali havolalar'],
  ['Qonun hujjatlar', 'Qonun hujjatlari'],
  ['5 kunlik va 6 kunlik iş haftasi böyiça kalendar va iş vaqti balansi', '5 va 6 kunlik iş haftasi uçun taqvim va iş vaqti balansi'],
]);
const letters = {
  а:'a', б:'b', в:'v', г:'g', д:'d', ж:'j', з:'z', и:'i', й:'y', к:'k', л:'l',
  м:'m', н:'n', о:'o', п:'p', р:'r', с:'s', т:'t', у:'u', ф:'f', х:'x',
  ч:'ç', ш:'ş', щ:'şç', ы:'i', э:'e', ю:'yu', я:'ya', ё:'yo', ў:'ö', қ:'q', ғ:'ğ', ҳ:'h',
  ъ:'ʼ', ь:''
};
const calendarExceptions = { сентябрь: 'sentabr', октябрь: 'oktabr', июнь: 'iyun', июль: 'iyul', ноябрь: 'noyabr', декабрь: 'dekabr', январь: 'yanvar', субъект: 'subyekt' };
function fromUzbekCyrillic(text) {
  return text.replace(/[А-Яа-яЁёЎўҚқҒғҲҳ]+/gu, word => {
    // Keep the Russian alias in the source alongside the Uzbek acronym.
    if (word === 'ИНПС') return word;
    const lower = word.toLowerCase();
    const isUpper = word === word.toUpperCase();
    const initialUpper = word[0] !== lower[0];
    const exception = Object.entries(calendarExceptions).find(([key]) => lower.startsWith(key));
    const suffixStart = exception ? exception[0].length : 0;
    let result = exception ? exception[1] : '';
    for (let i = suffixStart; i < lower.length; i++) {
      const ch = lower[i];
      const prev = lower[i - 1] || '';
      const mapped = ch === 'е' ? (!i || /[аиоуэеёюяўъь]/.test(prev) ? 'ye' : 'e')
        : ch === 'ц' ? (/[аиоуэеёюяў]/.test(prev) ? 'ts' : 's')
        : letters[ch] ?? ch;
      result += mapped;
    }
    if (isUpper) return result.toUpperCase();
    return initialUpper ? result.charAt(0).toUpperCase() + result.slice(1) : result;
  });
}
function reviseChunk(value, cyrillic) {
  const vowel = { o:'ö', O:'Ö', g:'ğ', G:'Ğ' };
  const digraph = { sh:'ş', ch:'ç' };
  const clean = (cyrillic ? fromUzbekCyrillic(value) : value)
    .replace(joinVowel, (_, letter) => vowel[letter])
    .replace(tutuq, '$1ʼ')
    // sh/ch separated by a real tutuq (Isʼhoq) are not single letters.
    .replace(/[sc]h/gi, found => found[0] === found[0].toUpperCase()
      ? digraph[found.toLowerCase()].toUpperCase()
      : digraph[found.toLowerCase()])
    .replace(/[\t \u00a0\u202f]{2,}/gu, ' ');
  return clean;
}
function uzDisplay(value, { cyrillic = false } = {}) {
  if (typeof value !== 'string') return value;
  let result = '';
  let offset = 0;
  for (const hit of value.matchAll(linksAndNames)) {
    result += reviseChunk(value.slice(offset, hit.index), cyrillic) + hit[0];
    offset = hit.index + hit[0].length;
  }
  result += reviseChunk(value.slice(offset), cyrillic);
  return nativePhrases.get(result.trim()) || result;
}
const apostropheEntities = /&(?:lsquo|rsquo|apos|#(?:0*39|0*699|0*700|0*8216|0*8217)|#x(?:0*27|0*2bb|0*2bc|0*2018|0*2019));/gi;
// This function is formatting only, not a sanitizer. Keep HTML attributes,
// entities other than apostrophes, links and other inline markup unchanged.
function uzArticleHtml(value) {
  const marks = /(<(?:!--[\s\S]*?--|\/?[a-zA-Z][\w:-]*(?:"[^"]*"|'[^']*'|[^"'>])*)>|&(?:#[0-9]+|#x[0-9a-f]+|[a-z][a-z0-9]+);)/giu;
  let result = '';
  let buffer = '';
  for (const [i, bit] of String(value || '').split(marks).entries()) {
    if (i % 2 === 0) { buffer += bit; continue; }
    if (bit.match(apostropheEntities)) { buffer += 'ʼ'; continue; }
    result += uzDisplay(buffer) + bit;
    buffer = '';
  }
  return result + uzDisplay(buffer);
}
const displayFields = new Set([
  'title','subtitle','summary','text','label','badge','name','headline','caption','description','content','note','noteText',
  'titleUz','warning','categoryLabel','tavsif','izoh','nomi','sarlavha','oyinomi','oy_nomi','hafta_kuni','kun_nomi',
  'weekday','weekDay','dayName','tuzilma_izohi','matn','eslatma','mavzu','subject','kochirish_sababi','moveReason','reason',
  'metric','olchov_birligi','region','zone','unit','hudud','hudud_nomi','viloyat','tuman','oblast','weekdays','hafta_kunlari',
  'bo_lim', 'sourceTitle', 'title_uz', 'description_uz','dam_olish_kuni'
]);
const collectionFields = new Set(['items','links','posts','metrics','months','groups','rows','holidays']);
const languageKeys = new Set(['uz','ru','en','zh']);
function uzUsefulView(node, { cyrillic = false } = {}, active = false) {
  if (Array.isArray(node)) return node.map(value => uzUsefulView(value, { cyrillic }, active));
  if (node && typeof node === 'object') {
    const keys = Object.keys(node);
    if (keys.length && keys.every(key => languageKeys.has(key))) {
      return node.uz == null ? node : { ...node, uz: uzUsefulView(node.uz, { cyrillic }, true) };
    }
    return Object.fromEntries(Object.entries(node).map(([key, value]) => {
      const inherited = typeof value === 'string' && (active && collectionFields.has(key));
      return [key, uzUsefulView(value, { cyrillic }, inherited || displayFields.has(key) || collectionFields.has(key))];
    }));
  }
  return active ? uzDisplay(node, { cyrillic }) : node;
}
module.exports = { uzDisplay, uzArticleHtml, uzUsefulView };
