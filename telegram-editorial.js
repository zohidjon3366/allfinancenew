'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {isCoverPath,readCover} = require('./editorial-covers');
const dayFormat = new Intl.DateTimeFormat('sv-SE', {timeZone:'Asia/Tashkent', dateStyle:'short'});
const validId = id => typeof id === 'string' && /^[a-z0-9](?:[a-z0-9-]{0,159})$/.test(id);
const validDay = date => typeof date === 'string' && /^\d{4}-\d\d-\d\d$/.test(date) &&
  Number.isFinite(Date.parse(date)) && new Date(date).toISOString().slice(0,10) === date;
const localDay = time => dayFormat.format(new Date(time));
// Owner requested website-only editions from 25 through 31 December 2026.
// Preserve the pause for those edition dates after January; never backfill them.
const siteOnlyDay = day => validDay(day) && day >= '2026-12-25' && day <= '2026-12-31';

// One-time instruction to send these two live 2 December articles.
const SAME_DAY_SEND = new Map([['2026-12-02',new Set([
  '2026-12-02-valyuta-va-mxik',
  'ikkinchi-imkon-2026-soliq-qarzi-penya'
])]]);
const forceForToday = (article, now) => article?.date === localDay(now) &&
  SAME_DAY_SEND.get(article.date)?.has(article.id) === true;
const COVERS = new Map([
  ['2026-12-02-valyuta-va-mxik','mxik.jpg'],
  ['ikkinchi-imkon-2026-soliq-qarzi-penya','ikkinchi.jpg']
]);

function plain(value) {
  return typeof value === 'string' ? value.replace(/<[^>]*>/g,' ')
    .replace(/https?:\/\/[^\s]+/gi,' ').replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g,' ')
    .replace(/\s+/gu,' ').trim() : '';
}

function editorialCommand(article, {startedDay, now = Date.now()} = {}) {
  if (!article || article.status !== 'published' || !validId(article.id) || !validDay(article.date) ||
      siteOnlyDay(localDay(now)) || siteOnlyDay(article.date) ||
      !validDay(startedDay) || article.date < startedDay || article.date > localDay(now) ||
      article.date < localDay(now - 48*3600*1000)) return null;
  const title = plain(article.title), excerpt = plain(article.excerpt), category = plain(article.category);
  if (title.length < 5 || title.length > 180 || excerpt.length < 15 || excerpt.length > 500 || !category) return null;
  const tags = Array.isArray(article.editorialTopics) ? article.editorialTopics : [];
  const label = tags.includes('briefing') || /\bkunlik\b|kun yangilik|kun şarhi|kun sharhi|\byangilik/i.test(category) ? '📰 Kun yangiliklari' :
    tags.includes('expert') || article.id === 'ikkinchi-imkon-2026-soliq-qarzi-penya' || /ekspert|expert|tahlil/i.test(category) ? '📊 Ekspert maqolasi' : '📄 Maqola · ' + category;
  const url = 'https://allfinance.uz/maqola.html?id=' + article.id;
  const replacement = forceForToday(article, now);
  if (replacement && article.id === '2026-12-02-valyuta-va-mxik') {
    return {id:'site-video-v3.'+article.id,method:'sendVideo',articleUrl:url,
      videoFile:'mxik-action-2026-12-02.mp4',payload:{
        duration:20,width:1080,height:1920,supports_streaming:true,
        caption:'🎬 84 ta umumiy MXIK kodi: nimalarni tekşiriş kerak?\n\n2026-yil 11-dekabrdan majburiy raqamli markirovkalanadigan mahsulotlarga tegişli 84 ta umumiy MXIK nofaol böladi. Videoda röyxat, mos kod va EHF hamda kassa çekini tekşirişni körsatdik.\n\nTo‘liq maqola: '+url,
        reply_markup:{inline_keyboard:[[{text:'Saytda o‘qish',url}]]}
      }
    };
  }
  const imagePath=isCoverPath(article.image)?article.image:null;
  const legacyCover=(!imagePath&&replacement)?COVERS.get(article.id):null;
  if(!imagePath&&!legacyCover)return null;
  return {id:(replacement ? 'site-cover-v2.' : 'site.')+article.id,method:'sendPhoto',articleUrl:url,
    ...(imagePath?{imagePath}:{coverFile:legacyCover}),payload:{
      caption:label + '\n\n' + title + '\n\n' + excerpt + '\n\nTo‘liq o‘qish: ' + url,
      reply_markup:{inline_keyboard:[[{text:'Saytda o‘qish',url}]]}
    }
  };
}

// The first successful snapshot is written once on the persistent disk.
// It excludes all previously visible articles, including those from today.
async function loadBaseline(file, items, now) {
  try {
    const saved = JSON.parse(await fs.readFile(file,'utf8'));
    if (!validDay(saved.startedDay) || !Array.isArray(saved.ids) || saved.ids.some(id=>!validId(id))) throw new Error('baseline_invalid');
    return saved;
  } catch (err) { if (err.code !== 'ENOENT') throw err; }
  const ids = [...new Set(items.filter(x=>x?.status==='published' && validId(x.id)).map(x=>x.id))];
  if (!ids.length) throw new Error('baseline_empty');
  const state = {startedDay:localDay(now),ids};
  try {
    const f = await fs.open(file,'wx',0o600);
    try { await f.writeFile(JSON.stringify(state)); await f.sync(); }
    finally { await f.close(); }
    return {...state,created:true};
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    // An overlapping startup must not assume an empty or partial baseline.
    return loadBaseline(file, [], now);
  }
}

async function verifiedPublicArticle(job,{request=fetch}={}) {
  const url = job.articleUrl;
  try {
    const res=await request(url,{redirect:'error',signal:AbortSignal.timeout(6500),headers:{accept:'text/html'}});
    if (!res.ok || !res.headers.get('content-type')?.includes('text/html')) return false;
    const html=await res.text();
    const exactCanonical = (html.match(/<link\b[^>]*>/gi)||[]).some(tag=>
      /\brel=(["'])canonical\1/i.test(tag) && (tag.match(/\bhref=(["'])([^"']+)\1/i)?.[2]===url));
    const metas = html.match(/<meta\b[^>]*>/gi)||[];
    function property(name) {
      return metas.find(tag=>tag.match(/\bproperty=(["'])([^"']+)\1/i)?.[2]===name)
        ?.match(/\bcontent=(["'])([^"']+)\1/i)?.[2];
    }
    if(job.imagePath&&property('og:image')!=='https://allfinance.uz'+job.imagePath)return false;
    return exactCanonical || (property('og:type') === 'article' && property('og:url') === url);
  } catch {return false;}
}

async function publishEditorial({items,dir,mediaDir,api,deliver,verifiedChat,log,request,now=Date.now()}) {
  if (!Array.isArray(items) || !items.length) return;
  const baseline = await loadBaseline(path.join(dir,'site-baseline.json'),items,now);
  if (baseline.created) { log('[telegram-crosspost] editorial ready: baseline '+baseline.ids.length); return; }
  const previous = new Set(baseline.ids);
  const jobs = items.filter(x=>!previous.has(x?.id) || forceForToday(x, now))
    .map(x=>editorialCommand(x,{startedDay:baseline.startedDay,now})).filter(Boolean);
  let attempts = 0;
  for (const job of jobs) {
    try { await fs.access(path.join(dir,job.id+'.json')); continue; }
    catch (e) { if (e.code!=='ENOENT') throw e; }
    if (!(await verifiedPublicArticle(job,{request}))) continue;
    if (job.videoFile) {
      const videoBytes = await fs.readFile(path.join(__dirname,'assets','social',job.videoFile));
      await deliver({job:{...job,videoBytes},verifiedChat,dir,api,log});
      if (++attempts>=3) break;
      continue;
    }
    const cover = job.imagePath ? readCover(job.imagePath,{mediaDir}) : {photoBytes:await fs.readFile(path.join(__dirname,'assets','img','telegram',job.coverFile)),photoMime:'image/jpeg'};
    if(!cover){log('[telegram-crosspost] article cover missing: '+job.id);continue;}
    await deliver({job:{...job,...cover},verifiedChat,dir,api,log});
    if (++attempts>=3) break;
  }
}

module.exports = {editorialCommand,loadBaseline,verifiedPublicArticle,publishEditorial};
