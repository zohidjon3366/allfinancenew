const fs = require('node:fs');
const path = require('node:path');
const CURRENCIES = ['USD', 'EUR', 'RUB'];
const CHANNELS = ['BANK', 'APP', 'ATM'];
const SOURCE_CONFIG = {
  cbu: {url:'https://cbu.uz/uz/arkhiv-kursov-valyut/json/', site:'https://cbu.uz/uz/arkhiv-kursov-valyut/', name:'CBU'},
  poytaxt: {url:'https://poytaxtbank.uz/ru/services/open_data/rates/json/', site:'https://poytaxtbank.uz/ru/services/open_data/138497/', name:'Poytaxt Bank'},
  turon: {url:'https://turonbank.uz/ru/services/open_data/rates/xml/', site:'https://turonbank.uz/ru/services/open_data/148171/', name:'Turonbank'},
  commercial: {url:'https://dollar-kurs.uz/rates/latest.json', site:'https://dollar-kurs.uz/about', name:'dollar-kurs.uz'}
};
const MAX_AGE = 36 * 3600 * 1000;
// 10:00 Tashkent equals 05:00 UTC. Use a persisted window, not time since
// the last success, so outages and deploys do not trigger extra daily fetches.
const DAY = 86400000;
const DAILY_START_UTC = 5 * 3600000;
const dailyWindow = t => Math.floor((t - DAILY_START_UTC)/DAY)*DAY + DAILY_START_UTC;
function nextRefreshAt(now, lastAttempt) {
  const start=dailyWindow(now);
  return Number.isFinite(lastAttempt) && lastAttempt>=start ? start+DAY : now;
}
const strDate = dt => {
  if (typeof dt !== 'string' || !/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d(?:\.\d{1,3})?(?:Z|\+05:00))?$/.test(dt)) return NaN;
  const date = new Date(dt.slice(0,10) + 'T00:00:00Z');
  if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== dt.slice(0,10)) return NaN;
  return Date.parse(dt);
};
function uzDate(raw, withTime = true) {
  const m = String(raw).match(/^(\d\d)\.(\d\d)\.(\d{4})(?: (\d\d:\d\d:\d\d))?$/);
  if (!m || (withTime && !m[4])) return null;
  const d = m[3] + '-' + m[2] + '-' + m[1] + (withTime ? 'T' + m[4] + '+05:00' : '');
  return Number.isFinite(strDate(d)) ? d : null;
}
function amount(v) {
  if (typeof v !== 'number' && (typeof v !== 'string' || !/^\d{1,8}(?:\.\d{1,8})?$/.test(v.trim()))) return null;
  const n = Number(v); return n > 0 && n < 100000000 ? n : null;
}
function validQuote(buy,sell) {
  return (buy !== null || sell !== null) && !(buy !== null && sell !== null && buy > sell);
}
const dateOnly = d => new Intl.DateTimeFormat('sv-SE',{dateStyle:'short',timeZone:'Asia/Tashkent'}).format(d);
function isRecent(time, now) {
  return Number.isFinite(strDate(time)) && strDate(time) <= now + 15*60*1000 && strDate(time) >= now-MAX_AGE;
}
function parseCbu(raw, now) {
  const x = JSON.parse(raw);
  if (!Array.isArray(x)) throw Error('Expected a CBU array');
  const rows = x.filter(r => CURRENCIES.includes(r?.Ccy)).flatMap(x => {
    const asOf = uzDate(x.Date,false);
    const units = amount(x.Nominal), rate = amount(x.Rate);
    return asOf && asOf <= dateOnly(new Date(now)) && units && rate ? [{currency:x.Ccy,units,rate,asOf}] : [];
  });
  if (new Set(rows.map(x=>x.currency)).size !== CURRENCIES.length || rows.length !== CURRENCIES.length) throw Error('Incomplete CBU currencies');
  return rows;
}
function parseBank(raw, now, source) {
  let sourceRows;
  if (source === 'turon') {
    if (/<!DOCTYPE|<!ENTITY/i.test(raw)) throw Error('Unexpected XML document type');
    const match = [...raw.matchAll(/<element>\s*<G1>([^<>]*)<\/G1>\s*<G2>([^<>]*)<\/G2>\s*<G3>([^<>]*)<\/G3>\s*<G4>([^<>]*)<\/G4>\s*<G5>([^<>]*)<\/G5>\s*<\/element>/g)];
    if ((raw.match(/<element>/g)||[]).length !== match.length) throw Error('Incomplete bank XML data');
    sourceRows = match.map(([,G1,G2,G3,G4,G5])=>({G1,G2,G3,G4,G5}));
  } else sourceRows = JSON.parse(raw);
  if (!Array.isArray(sourceRows) || sourceRows.length > 1000) throw Error('Unexpected bank format');
  const byQuote = new Map();
  for (const p of sourceRows) {
    if (!CHANNELS.includes(p?.G2) || !CURRENCIES.includes(p.G3)) continue;
    const asOf = uzDate(p.G1), buy=amount(p.G4), sell=amount(p.G5);
    if (!isRecent(asOf,now) || !validQuote(buy,sell)) continue;
    const key = p.G2+':'+p.G3;
    if (byQuote.has(key) && strDate(byQuote.get(key).asOf) >= strDate(asOf)) continue;
    byQuote.set(key,{currency:p.G3,channel:p.G2,units:1,buy,sell,asOf});
  }
  if (!byQuote.size) throw Error('No recent usable quote');
  return [...byQuote.values()];
}
function parseCommercial(raw, now) {
  const x=JSON.parse(raw);
  if (x.metadata?.baseCurrency !== 'UZS' || !isRecent(x.metadata.updatedAt,now) || !Array.isArray(x.banks) || x.banks.length>100) throw Error('Stale or invalid aggregator file');
  const banks=[], ids=new Set();
  for (const b of x.banks) {
    if (!b || typeof b.id !== 'string' || !/^[a-z0-9_-]{1,60}$/.test(b.id) || ids.has(b.id) ||
      typeof b.name !== 'string' || !b.name.trim() || b.name.length>100) continue;
    ids.add(b.id);
    if (['poytaxtbank','turonbank'].includes(b.id) || b.success!==true || b.stale!==false || !isRecent(b.fetchedAt,now)) continue;
    const rates=CURRENCIES.flatMap(currency => {
      const buy=amount(b.rates?.[currency]?.buy),sell=amount(b.rates?.[currency]?.sell);
      return validQuote(buy,sell)?[{currency,buy,sell,units:1}]:[];
    });
    if (rates.length) banks.push({id:b.id,name:b.name.trim(),checkedAt:b.fetchedAt,rates});
  }
  if (!banks.length) throw Error('No recent commercial-bank data');
  return {providerCheckedAt:x.metadata.updatedAt, reportedMissing:x.banks.length-banks.length-[...ids].filter(id=>['poytaxtbank','turonbank'].includes(id)).length,banks};
}
function parseSource(id,raw,now) {
  return id==='cbu'?parseCbu(raw,now):id==='commercial'?parseCommercial(raw,now):parseBank(raw,now,id);
}
async function fetchPublic(url) {
  const res=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(9000),headers:{'User-Agent':'AllFinance/1.0 (public FX reference display)'}});
  if (!res.ok || !res.body) throw Error('HTTP '+res.status);
  const chunks=[]; let bytes=0;
  for await (const chunk of res.body) {
    bytes+=chunk.length;
    if (bytes>500000) throw Error('FX response exceeds limit');
    chunks.push(Buffer.from(chunk));
  }
  return Buffer.concat(chunks).toString('utf8');
}
const safeStored = file => {
  try {const x=JSON.parse(fs.readFileSync(file,'utf8'));return x.version===1 && x.sources && typeof x.sources==='object'?x:{version:1,sources:{}};}
  catch {return {version:1,sources:{}};}
};
function createRatesStore({dir, retrieve=fetchPublic, now=Date.now, disabled=false, setTimer=setTimeout}) {
  const filename=path.join(dir,'fx-rates-cache.json');
  let state=safeStored(filename), pending, scheduled=false;
  const attemptedAt = () => state.attemptedAt || Object.values(state.sources)
    .map(x=>x.checkedAt).filter(x=>Number.isFinite(strDate(x))).sort().at(-1) || null;
  const sourceIDs=Object.keys(SOURCE_CONFIG);
  function getView() {
    const t=now();
    const sources={};
    for (const id of sourceIDs) {
      const {site,name}=SOURCE_CONFIG[id], saved=state.sources[id];
      if (!saved?.data) {sources[id]={site,name,status:'unavailable'};continue;}
      const stale = saved.error === true || t-strDate(saved.checkedAt)>MAX_AGE;
      let rows=saved.data;
      // Outdated FX snapshots remain viewable only as last-known values.
      if (id==='commercial') rows={...rows,banks:rows.banks.map(b=>({...b,stale:stale||!isRecent(b.checkedAt,t)}))};
      if (id==='poytaxt'||id==='turon') rows=rows.map(r=>({...r,stale:stale||!isRecent(r.asOf,t)}));
      // CBU does not quote a new reference rate on every calendar day.
      sources[id]={site,name,checkedAt:saved.checkedAt,status:stale?'last-known':'available',data:rows};
    }
    return {currencies:CURRENCIES,channels:CHANNELS,attemptedAt:attemptedAt(),sources};
  }
  function refresh() {
    if (disabled) return Promise.resolve();
    if (pending) return pending;
    const startedAt=new Date(now()).toISOString();
    pending=Promise.all(sourceIDs.map(async id => {
      try {
        const raw=await retrieve(SOURCE_CONFIG[id].url);
        const at=now();
        const data=parseSource(id,raw,at);
        const previous=state.sources[id]?.data;
        if (id==='commercial'&&previous&&strDate(data.providerCheckedAt)<strDate(previous.providerCheckedAt)) throw Error('Provider reverted to an older quote set');
        if (id==='cbu'&&previous&&data.some(r=>previous.some(other=>other.currency===r.currency && other.asOf>r.asOf))) throw Error('Older official date');
        if (['poytaxt','turon'].includes(id)&&previous&&data.some(r=>previous.some(other=>other.channel===r.channel && other.currency===r.currency && strDate(other.asOf)>strDate(r.asOf)))) throw Error('Older bank date');
        return [id,{data,checkedAt:new Date(at).toISOString(),error:false}];
      } catch { return [id,{...(state.sources[id]||{}),error:true}]; }
    })).then(entries=>{
      const next={version:1,attemptedAt:startedAt,sources:Object.fromEntries(entries)};
      fs.mkdirSync(dir,{recursive:true});
      fs.writeFileSync(filename+'.tmp',JSON.stringify(next),'utf8');
      fs.renameSync(filename+'.tmp',filename);
      state=next;
      console.log('FX sources updated:',entries.map(([id,status])=>id+'='+(status.error?'unavailable':'ok')).join(' '));
    }).finally(()=>{pending=null;});
    return pending;
  }
  function schedule() {
    if(disabled || scheduled) return;
    scheduled=true;
    const arm = due => setTimer(run,Math.max(1,due-now())).unref();
    async function run(){
      const t=now(), due=nextRefreshAt(t,strDate(attemptedAt()));
      if(due>t){arm(due);return;}
      try { await refresh(); }
      catch(err){console.error('FX cache update:',err.message);}
      finally {arm(dailyWindow(now())+DAY);}
    }
    const t=now();
    arm(nextRefreshAt(t,strDate(attemptedAt())));

  }
  return {getView,refresh,schedule};
}
module.exports={createRatesStore,parseSource,SOURCE_CONFIG,nextRefreshAt};
