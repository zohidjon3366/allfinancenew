'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const path=require('node:path');
const os=require('node:os');
const {editorialCommand,publishEditorial,verifiedPublicArticle}=require('./telegram-editorial');
const {deliver}=require('./telegram-crosspost');
const now=Date.parse('2026-12-03T06:30:00Z');
const old={id:'existing-article',status:'published',date:'2026-12-03',title:'Mavjud maqola',excerpt:'Bu oldin chop etilgan maqola.',category:'Soliq'};
const fresh={...old,id:'daily-new',title:'Soliqdagi yangi o‘zgarishlar',category:'Kunlik şarh',excerpt:'O‘zgarish kimga tegishli va qachon kuchga kiradi?'};
const options={now,startedDay:'2026-12-03'};
test('Uzbek title, exact native article link, mobile-friendly reading button',()=>{
  const job=editorialCommand(fresh,options);
  const url='https://allfinance.uz/maqola.html?id=daily-new';
  assert.equal(job.id,'site.daily-new');
  assert.equal(job.method,'sendMessage');
  assert.match(job.payload.text,/📰 Kun yangiliklari\n\nSoliqdagi yangi o‘zgarishlar/);
  assert.match(job.payload.text,/O‘zgarish kimga tegishli/);
  assert.ok(job.payload.text.endsWith(url));
  assert.equal(job.payload.reply_markup.inline_keyboard[0][0].url,url);
  assert.match(editorialCommand({...fresh,category:'Ekspert tahlili'},options).payload.text,/Ekspert maqolasi/);
});
test('exclude drafts, missing publication, invalid slugs, backdated and future articles',()=>{
  for (const delta of [{status:'draft'},{status:undefined},{date:'2026-12-02'},{date:'2026-12-04'},{date:'2026-11-31'},{id:'..%2Fforeign'},{excerpt:''}])
    assert.equal(editorialCommand({...fresh,...delta},options),null);
});
test('require the live canonical article and do not accept redirected or placeholder pages',async()=>{
  const job=editorialCommand(fresh,options);
  const reply = (link,status=200)=>new Response('<html><link href="'+link+'" rel="canonical"></html>',{status,headers:{'content-type':'text/html'}});
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply('https://allfinance.uz/maqola.html')}),false);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply(job.payload.link_preview_options.url,404)}),false);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply(job.payload.link_preview_options.url)}),true);
  const social=(url,type)=>new Response('<meta property="og:type" content="'+type+'"><meta property="og:url" content="'+url+'">',{headers:{'content-type':'text/html'}});
  assert.equal(await verifiedPublicArticle(job,{request:async()=>social(job.payload.link_preview_options.url,'article')}),true);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>social(job.payload.link_preview_options.url,'website')}),false);
});
test('persistent baseline ignores existing content; first live article is delivered only once across scans',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'af-edtg-'));
  const log=[];
  const sent=[];
  let live=false;
  try {
    const shared={dir,deliver,verifiedChat:-101,log:x=>log.push(x),now,
      request:async url=>new Response(live?'<link rel="canonical" href="'+url+'">':'',{status:live?200:503,headers:{'content-type':'text/html'}}),
      api:async(method,payload)=>{sent.push({method,payload});return {message_id:27};}
    };
    await publishEditorial({...shared,items:[old]});
    await publishEditorial({...shared,items:[old,fresh,{...fresh,id:'draft',status:'draft'}]});
    assert.equal(sent.length,0);
    live=true;
    await publishEditorial({...shared,items:[old,fresh,{...fresh,id:'draft',status:'draft'}]});
    await publishEditorial({...shared,items:[{...old,title:'Yangilangan eski maqola'},{...fresh,title:'Tahrirlangan sarlavha'}]});
    assert.equal(sent.length,1);
    assert.equal(sent[0].method,'sendMessage');
    assert.equal(sent[0].payload.chat_id,-101);
    assert.match(log.join('\n'),/published site\.daily-new messages=27/);
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});
