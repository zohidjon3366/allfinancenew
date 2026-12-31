'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const {createHash} = require('node:crypto');
const {publishEditorial} = require('./telegram-editorial');
const CHANNEL = '@allfinanceuz';
const BOT = 'allfinance_posts_bot';
const QUEUE = 'https://raw.githubusercontent.com/zohidjon3366/allfinancenew/refs/heads/telegram-published/telegram-published.json';
const START = Date.parse('2026-12-02T13:24:00Z');
const MAX_AGE = 48 * 3600 * 1000;

const CARD_TIME = Date.parse('2026-12-07T19:01:00Z'); // Dec 8, 00:01 Asia/Tashkent
const CARD_PHOTO = 'constitution-day-2026.jpg';
const CARD_RECEIPT = 'holiday.constitution-day-2026';
const CARD_INSTAGRAM_MEDIA = new Set(["https://static.metricool.com/planner/202612/8508241-file-9027286561699066964.jpeg","https://static.metricool.com/planner/202612/8508241-file-15004085033017499675.jpeg","https://static.metricool.com/planner/202612/8508241-file-10534304885216808955.jpeg","https://static.metricool.com/planner/202612/8508241-file-3452068785668685260.jpeg"]);
const CARD_SHA256 = '48153ce240dcbf5fb1cd986bbcfc3d1dae7c606cf6188e8d624c5826c8a311af';
const CARD_CAPTION = "🇺🇿 8-dekabr, O‘zbekiston Respublikasi Konstitutsiyasi kuni muborak bo‘lsin!\n\nYurtimizga tinchlik, oilalaringizga farovonlik va ishlaringizga rivoj tilaymiz.\n\nHurmat bilan, ALL FINANCE jamoasi.";

// Owner explicitly authorized the New Year card for Telegram on Dec 31.
const NEW_YEAR_START = Date.parse('2026-12-31T04:15:00Z');
const NEW_YEAR_END = Date.parse('2026-12-31T08:00:00Z');
const NEW_YEAR_RECEIPT = 'holiday.new-year-2027';
const NEW_YEAR_PHOTO = 'new-year-2027.jpg';
const NEW_YEAR_SHA256 = '0b0236dcfc030d88eb7d0d42f57b3e2a94d925d1ea2f3c9ada483f8127a05a75';
const NEW_YEAR_CAPTION = "🎄 2027-yil muborak!\n\nYangi yil xonadoningizga tinchlik va farovonlik, ishlaringizga baraka hamda ulkan muvaffaqiyatlar olib kelsin!\n\nHurmat bilan, ALL FINANCE jamoasi.";

function scheduledCard(now = Date.now()) {
  if (now >= NEW_YEAR_START && now < NEW_YEAR_END)
    return {id:NEW_YEAR_RECEIPT, method:'sendPhoto', payload:{chat_id:CHANNEL,caption:NEW_YEAR_CAPTION}};
  if (now < CARD_TIME || now >= CARD_TIME + 10 * 60 * 1000) return null;
  return {id:CARD_RECEIPT, method:'sendPhoto', payload:{chat_id:CHANNEL,caption:CARD_CAPTION}};
}

async function sendScheduledCard({dir,api,log,verifiedChat}) {
  const job = scheduledCard();
  if (!job) return;
  try { await fs.access(path.join(dir,job.id+'.json')); return; }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
  const newYear = job.id === NEW_YEAR_RECEIPT;
  const photoBytes = await fs.readFile(path.join(__dirname,'assets','social',newYear ? NEW_YEAR_PHOTO : CARD_PHOTO));
  if (createHash('sha256').update(photoBytes).digest('hex') !== (newYear ? NEW_YEAR_SHA256 : CARD_SHA256))
    throw new Error('holiday_photo_mismatch');
  await deliver({job:{...job,photoBytes},dir,api,verifiedChat,log});
}

function command(post, now = Date.now()) {
  if (Array.isArray(post?.media) && post.media.length === 1 && CARD_INSTAGRAM_MEDIA.has(post.media[0])) return null;
  const permalink = typeof post?.permalink === 'string' && /^https:\/\/www\.instagram\.com\/(?:p|reel)\/([A-Za-z0-9_-]{5,24})\/$/.exec(post.permalink);
  const verified = typeof post?.verifiedAt === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{3})?Z$/.test(post.verifiedAt) ? Date.parse(post.verifiedAt) : NaN;
  if (!permalink || post.account !== CHANNEL || !Number.isFinite(verified) || verified < Math.max(START, now - MAX_AGE) || verified > now) return null;
  if (typeof post.caption !== 'string' || !post.caption.trim()) return null;
  const caption = post.caption.trim() + '\n\nInstagram: ' + post.permalink;
  if (caption.length > 1024) return null;
  if (post.kind === 'carousel-video') {
    const video = 'https://allfinance.uz/assets/social/story-'+permalink[1]+'.mp4';
    if (post.videoUrl !== video) return null;
    return {id:permalink[1],method:'sendVideo',videoPath:'story-'+permalink[1]+'.mp4',
      payload:{chat_id:CHANNEL,caption,supports_streaming:true,width:1080,height:1920}};
  }
  if (post.kind !== undefined || !Array.isArray(post.media) || post.media.length < 1 || post.media.length > 10) return null;
  const media = post.media.map(url => {
    if (typeof url !== 'string' || !/^https:\/\/static\.metricool\.com\/planner\/\d{6}\/8508241-file-\d{6,30}\.(jpe?g|png|mp4)$/i.test(url)) return null;
    return { type: url.toLowerCase().endsWith('.mp4') ? 'video' : 'photo', media: url };
  });
  if (media.some(x => !x) || new Set(post.media).size !== media.length) return null;
  if (media.length > 1) {
    media[0].caption = caption;
    return { id: permalink[1], method: 'sendMediaGroup', payload: {chat_id: CHANNEL, media} };
  }
  const [first] = media;
  return { id: permalink[1], method: first.type === 'video' ? 'sendVideo' : 'sendPhoto',
    payload: {chat_id: CHANNEL, [first.type]: first.media, caption} };
}

function telegram(token, request = fetch) {
  return async (method, body = {}) => {
    let response, json;
    try {
      const multipart = body instanceof FormData;
      response = await request('https://api.telegram.org/bot' + token + '/' + method, {
        method: 'POST', redirect: 'error', headers: multipart ? undefined : {'content-type':'application/json'},
        signal: AbortSignal.timeout(method.startsWith('send') ? 30000 : 8000), body: multipart ? body : JSON.stringify(body)
      });
      json = await response.json();
    } catch { throw new Error('transport_or_response'); }
    if (!response.ok || json?.ok !== true) {
      const code = json?.error_code;
      throw new Error(Number.isInteger(code) && code >= 400 && code < 500 ? 'telegram_' + code : 'transport_or_response');
    }
    return json.result;
  };
}

async function verify(api) {
  const me = await api('getMe');
  if (me?.username?.toLowerCase() !== BOT || me.is_bot !== true || !Number.isSafeInteger(me.id)) throw new Error('bot_mismatch');
  const chat = await api('getChat', {chat_id: CHANNEL});
  if (chat?.type !== 'channel' || chat.username?.toLowerCase() !== CHANNEL.slice(1) || !Number.isSafeInteger(chat.id)) throw new Error('channel_mismatch');
  const role = await api('getChatMember', {chat_id: chat.id, user_id: me.id});
  if (role?.status !== 'administrator' || role.can_post_messages !== true || role.user?.id !== me.id) throw new Error('posting_permission_missing');
  return chat.id;
}

async function deliver({job, verifiedChat, dir, api, log}) {
  const file = path.join(dir, job.id + '.json');
  let claim;
  try { claim = await fs.open(file, 'wx', 0o600); }
  catch (err) { if (err.code === 'EEXIST') return 'duplicate'; throw err; }
  try { await claim.writeFile(JSON.stringify({state:'claimed',at:new Date().toISOString()})); await claim.sync(); }
  finally { await claim.close(); }
  let entry;
  try {
    let payload = {...job.payload, chat_id:verifiedChat};
    if (job.photoBytes || job.videoBytes) {
      const form = new FormData();
      form.set('chat_id',String(verifiedChat));
      form.set('caption',payload.caption);
      if (payload.reply_markup) form.set('reply_markup',JSON.stringify(payload.reply_markup));
      if (job.videoBytes) {
        for (const k of ['duration','width','height','supports_streaming']) if (payload[k] !== undefined) form.set(k,String(payload[k]));
        form.set('video',new Blob([job.videoBytes],{type:'video/mp4'}),'ALL_FINANCE.mp4');
      } else {
        const type=job.photoMime||'image/jpeg';
        form.set('photo',new Blob([job.photoBytes],{type}),'all-finance.'+({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[type]||'jpg'));
      }
      payload = form;
    }
    const result = await api(job.method,payload);
    const ids = (Array.isArray(result) ? result : [result]).map(x => x?.message_id);
    const expected = job.method === 'sendMediaGroup' ? job.payload.media.length : 1;
    if (ids.length !== expected || ids.some(x => !Number.isSafeInteger(x) || x <= 0)) throw new Error('invalid_receipt');
    entry = {state:'published',ids};
  } catch (err) { entry = {state:'needs_review',reason: err.message === 'invalid_receipt' || /^telegram_[45]\d\d$/.test(err.message) ? err.message : 'uncertain_delivery'}; }
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, JSON.stringify({...entry,at:new Date().toISOString()}), {mode:0o600});
  await fs.rename(tmp,file);
  log('[telegram-crosspost] ' + entry.state + ' ' + job.id + (entry.ids ? ' messages=' + entry.ids.join(',') : ' ' + entry.reason));
  return entry.state;
}

function start({dataDir,mediaDir, readPublishedEditorial, env = process.env, log = console.log} = {}) {
  const token = env.ALLFINANCE_TELEGRAM_BOT_TOKEN;
  if (!token) { if (env.RENDER === 'true') log('[telegram-crosspost] token_missing'); return; }
  if (!/^\d{5,16}:[A-Za-z0-9_-]{20,100}$/.test(token) || typeof dataDir !== 'string' || !dataDir.startsWith('/var/data/')) {
    log('[telegram-crosspost] invalid_runtime_configuration'); return;
  }
  const dir = path.join(dataDir, '.telegram-crosspost-receipts');
  const api = telegram(token);
  let busy = false, previousStatus;
  const status = (value) => {
    if (previousStatus !== value) log('[telegram-crosspost] ' + value);
    previousStatus = value;
  };
  async function tick() {
    if (busy) return;
    busy = true;
    try {
      await fs.mkdir(dir, {recursive:true,mode:0o700});
      let verifiedChat;
      try { verifiedChat = await verify(api); }
      catch (error) { status(['bot_mismatch','channel_mismatch','posting_permission_missing','telegram_400','telegram_401','telegram_403'].includes(error.message) ? error.message : 'telegram_check_unavailable'); return; }
      try { await sendScheduledCard({dir,api,log,verifiedChat}); }
      catch { log('[telegram-crosspost] holiday_card_check_unavailable'); }
      if (typeof readPublishedEditorial === 'function') {
        try { await publishEditorial({items:readPublishedEditorial(),dir,mediaDir,api,deliver,verifiedChat,log}); }
        catch { status('editorial_check_unavailable'); }
      }
      const res = await fetch(QUEUE + '?slot=' + Math.floor(Date.now()/90000), {signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
      if (!res.ok) { status('queue_unavailable'); return; }
      const body = await res.text();
      if (body.length > 80000) { status('queue_invalid'); return; }
      let queue;
      try { queue = JSON.parse(body); } catch { status('queue_invalid'); return; }
      if (queue.version !== 1 || !Array.isArray(queue.posts) || queue.posts.length > 30) { status('queue_invalid'); return; }
      status('ready: verified bot, channel and posting permission');
      for (const post of queue.posts) {
        if (Array.isArray(post?.media) && post.media.length === 1 && CARD_INSTAGRAM_MEDIA.has(post.media[0])) continue;
        const job = command(post);
        if (job?.videoPath) {
          let videoBytes;
          try { videoBytes = await fs.readFile(path.join(__dirname,'assets','social',job.videoPath)); }
          catch (error) { if (error.code !== 'ENOENT') throw error; }
          if (videoBytes?.length > 1000 && videoBytes.length < 20000000 && videoBytes.subarray(4,8).toString()==='ftyp')
            await deliver({job:{...job,videoBytes},verifiedChat,dir,api,log});
          else log('[telegram-crosspost] carousel_video_not_ready ' + job.id);
        } else if (job) await deliver({job,verifiedChat,dir,api,log});
        else if (typeof post?.permalink === 'string' && Date.parse(post.verifiedAt) >= Date.now()-MAX_AGE) status('queue_entry_needs_review');
      }
    } catch { status('crosspost_check_unavailable'); }
    finally { busy = false; }
  }
  const untilCard = CARD_TIME - Date.now();
  if (untilCard > 0 && untilCard <= 2147483647) {
    const cardTimer = setTimeout(async () => {
      try {
        await fs.mkdir(dir, {recursive:true,mode:0o700});
        if (scheduledCard()) await sendScheduledCard({dir,api,log,verifiedChat:await verify(api)});
      } catch { log('[telegram-crosspost] holiday_card_check_unavailable'); }
    }, untilCard);
    cardTimer.unref();
  }
  void tick();
  const timer = setInterval(tick, 90000);
  timer.unref();
}

module.exports = {start, command, verify, deliver, telegram, scheduledCard};
