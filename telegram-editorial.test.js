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
const image='/assets/img/news/2026-12-16-orq-1205-soliq-imtiyozlari.jpg';
const fresh={...old,image,id:'daily-new',title:'Soliqdagi yangi o‘zgarishlar',category:'Kunlik şarh',excerpt:'O‘zgarish kimga tegishli va qachon kuchga kiradi?'};
const options={now,startedDay:'2026-12-03'};
test('Uzbek title, exact native article link, mobile-friendly reading button',()=>{
  const job=editorialCommand(fresh,options);
  const url='https://allfinance.uz/maqola.html?id=daily-new';
  assert.equal(job.id,'site.daily-new');
  assert.equal(job.method,'sendPhoto');
  assert.equal(job.imagePath,image);
  assert.equal(editorialCommand({...fresh,image:''},options),null);
  assert.equal(editorialCommand({...fresh,image:'/assets/img/news/../secret.jpg'},options),null);
  assert.match(job.payload.caption,/📰 Kun yangiliklari\n\nSoliqdagi yangi o‘zgarishlar/);
  assert.match(job.payload.caption,/O‘zgarish kimga tegishli/);
  assert.ok(job.payload.caption.endsWith(url));
  assert.equal(job.payload.reply_markup.inline_keyboard[0][0].url,url);
  assert.match(editorialCommand({...fresh,category:'Ekspert tahlili'},options).payload.caption,/Ekspert maqolasi/);
});
test('exclude drafts, missing publication, invalid slugs, backdated and future articles',()=>{
  for (const delta of [{status:'draft'},{status:undefined},{date:'2026-12-02'},{date:'2026-12-04'},{date:'2026-11-31'},{id:'..%2Fforeign'},{excerpt:''}])
    assert.equal(editorialCommand({...fresh,...delta},options),null);
});
test('website-only interval stops December sends and excludes December pause editions after January reset',()=>{
  const at=(iso)=>({startedDay:'2026-12-03',now:Date.parse(iso)});
  const entry=date=>({...fresh,date});
  assert.ok(editorialCommand(entry('2026-12-24'),at('2026-12-24T18:59:59Z')));
  assert.equal(editorialCommand(entry('2026-12-24'),at('2026-12-24T19:00:00Z')),null);
  assert.equal(editorialCommand(entry('2026-12-25'),at('2026-12-25T10:00:00Z')),null);
  assert.equal(editorialCommand(entry('2026-12-31'),at('2026-12-31T18:59:59Z')),null);
  assert.equal(editorialCommand(entry('2026-12-31'),at('2026-12-31T19:00:00Z')),null);
  assert.ok(editorialCommand(entry('2027-01-01'),at('2026-12-31T19:00:00Z')));
  assert.equal(editorialCommand(entry('2026-12-31'),at('2027-01-02T06:00:00Z')),null);
  assert.ok(editorialCommand(entry('2027-01-02'),at('2027-01-02T06:00:00Z')));
});
test('require the live canonical article and do not accept redirected or placeholder pages',async()=>{
  const job=editorialCommand(fresh,options);
  const cover=(asset=image)=>'<meta property="og:image" content="https://allfinance.uz'+asset+'">';
  const reply = (link,status=200,asset=image)=>new Response('<html><link href="'+link+'" rel="canonical">'+cover(asset)+'</html>',{status,headers:{'content-type':'text/html'}});
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply('https://allfinance.uz/maqola.html')}),false);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply(job.articleUrl,404)}),false);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply(job.articleUrl)}),true);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>reply(job.articleUrl,200,'/assets/img/og/og-uz.jpg')}),false);
  const social=(url,type)=>new Response(cover()+'<meta property="og:type" content="'+type+'"><meta property="og:url" content="'+url+'">',{headers:{'content-type':'text/html'}});
  assert.equal(await verifiedPublicArticle(job,{request:async()=>social(job.articleUrl,'article')}),true);
  assert.equal(await verifiedPublicArticle(job,{request:async()=>social(job.articleUrl,'website')}),false);
});
test('persistent baseline ignores existing content; first live article is delivered only once across scans',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'af-edtg-'));
  const log=[];
  const sent=[];
  let live=false;
  try {
    const shared={dir,deliver,verifiedChat:-101,log:x=>log.push(x),now,
      request:async url=>new Response(live?'<link rel="canonical" href="'+url+'"><meta property="og:image" content="https://allfinance.uz'+image+'">':'',{status:live?200:503,headers:{'content-type':'text/html'}}),
      api:async(method,payload)=>{sent.push({method,payload});return {message_id:27};}
    };
    await publishEditorial({...shared,items:[old]});
    await publishEditorial({...shared,items:[old,fresh,{...fresh,id:'draft',status:'draft'}]});
    assert.equal(sent.length,0);
    live=true;
    await publishEditorial({...shared,items:[old,fresh,{...fresh,id:'draft',status:'draft'}]});
    await publishEditorial({...shared,items:[{...old,title:'Yangilangan eski maqola'},{...fresh,title:'Tahrirlangan sarlavha'}]});
    assert.equal(sent.length,1);
    assert.equal(sent[0].method,'sendPhoto');
    assert.equal(sent[0].payload.get('chat_id'),'-101');
    assert.ok(sent[0].payload.get('photo').size > 3000);
    assert.equal(sent[0].payload.get('photo').type, 'image/jpeg');
    assert.deepEqual(Buffer.from(await sent[0].payload.get('photo').arrayBuffer()),await fs.readFile(path.join(__dirname,image.slice(1))));
    assert.equal(JSON.parse(sent[0].payload.get('reply_markup')).inline_keyboard[0][0].url,'https://allfinance.uz/maqola.html?id=daily-new');
    assert.match(log.join('\n'),/published site\.daily-new messages=27/);
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});

test('the two specifically requested replacements get topic covers and separate receipts only today',()=>{
 const at=Date.parse('2026-12-02T14:00:00Z');
 const article={...fresh,id:'2026-12-02-valyuta-va-mxik',date:'2026-12-02'};
 const job=editorialCommand(article,{now:at,startedDay:article.date});
 assert.equal(job.id,'site-video-v3.2026-12-02-valyuta-va-mxik');
 assert.equal(job.videoFile,'mxik-action-2026-12-02.mp4');
 assert.equal(job.method,'sendVideo');
 const expert=editorialCommand({...article,id:'ikkinchi-imkon-2026-soliq-qarzi-penya',image:'',category:'Soliq'}, {now:at,startedDay:article.date});
 assert.equal(expert.coverFile,'ikkinchi.jpg');
 assert.match(expert.payload.caption,/Ekspert maqolasi/);
 assert.equal(editorialCommand(article,{now:at+24*3600*1000,startedDay:article.date}).id,'site.2026-12-02-valyuta-va-mxik');
});
