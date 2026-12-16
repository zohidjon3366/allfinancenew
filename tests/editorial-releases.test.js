const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {loadReleases,buildRelease,installReleases} = require('../editorial-releases');
const root = path.join(__dirname,'..');
const releasePath = path.join(root,'data/editorial/releases/2026-12-02-valyuta-va-mxik.json');
const record = () => JSON.parse(fs.readFileSync(releasePath,'utf8'));
const fixture = t => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(),'af-editorial-test-'));
  t.after(() => fs.rmSync(d,{recursive:true,force:true}));
  const newsFile = path.join(d,'news.json');
  const writeNews = items => { fs.writeFileSync(newsFile+'.tmp',JSON.stringify(items));fs.renameSync(newsFile+'.tmp',newsFile); };
  const read = () => JSON.parse(fs.readFileSync(newsFile,'utf8'));
  const args = {newsFile, receiptDir:path.join(d,'releases'),writeNews,today:'2026-12-02',items:loadReleases(root)};
  return {writeNews,read,args,newsFile};
};
test('reviewed source data renders four-language safely escaped article', () => {
  const row = record();
  row.translations.en.blocks[0].paragraphs.push('<img src="elsewhere" onerror="redirect()">');
  const article = buildRelease(row,path.basename(releasePath),root);
  assert.deepEqual(Object.keys(article.translations),['uz','ru','en','zh']);
  assert.match(article.translations.en.content, /&lt;img/);
  assert.doesNotMatch(article.translations.en.content, /<img/);
  assert.match(article.translations.en.content, /11 December/);
  assert.match(article.translations.en.content, /2026-11-11/);
});
test('reject untrusted source, foreign filename, nonexistent date or missing translation', () => {
  for (const mutate of [
    d => {d.sources[0].url='https://cbu.uz.evil.test/s';},
    d => {d.sources[0].url='https://victim@cbu.uz/date';},
    d => {d.id='../../index';},
    d => {d.date='2026-02-30';},
    d => {d.sources[0].publishedOn='2026-12-03';},
    d => {delete d.translations.zh;},
    d => {delete d.image;},
    d => {d.image='/assets/img/og/og-uz.jpg';}
  ]) {
    const row = record();mutate(row);
    assert.throws(() => buildRelease(row,path.basename(releasePath),root));
  }
});
test('legacy writes, admin changes and deletions survive the same release across restarts', t => {
  const {writeNews,read,args} = fixture(t);
  const old = {id:'old-cms',status:'draft',custom:{preserve:true}};
  writeNews([old]);
  assert.ok(installReleases(args) >= 1);
  assert.equal(read().filter(x=>x.id===args.items[0].id).length,1);
  assert.deepEqual(read().find(x=>x.id===old.id),old);
  const edit=read().map(x=>x.id===args.items[0].id?{...x,status:'draft',adminEdit:true}:x);
  writeNews(edit);
  assert.equal(installReleases(args),0);
  assert.deepEqual(read(),edit);
  writeNews([old]);
  assert.equal(installReleases(args),0);
  assert.deepEqual(read(),[old]);
});
test('same-ID administrator draft preempts unseen releases without overwrites or resurrection', t => {
  const {writeNews,read,args} = fixture(t);
  args.items=[args.items[0]];
  const own={id:args.items[0].id,status:'draft',ownerText:'do not overwrite'};
  writeNews([own]);
  assert.equal(installReleases(args),0);
  assert.deepEqual(read(),[own]);
  writeNews([]);
  assert.equal(installReleases(args),0);
  assert.deepEqual(read(),[]);
});
test('future releases are not installed early; invalid CMS cannot be overwritten', t => {
  const {writeNews,read,args,newsFile} = fixture(t);
  writeNews([]);
  assert.equal(installReleases({...args,today:'2026-12-01'}),0);
  assert.deepEqual(read(),[]);
  fs.writeFileSync(newsFile,'not valid JSON');
  assert.throws(() => installReleases(args));
  assert.equal(fs.readFileSync(newsFile,'utf8'),'not valid JSON');
});

test('scoped correction changes only the known old edition and preserves draft and later edits', () => {
  const {createHash}=require('node:crypto');
  const {reviseRelease}=require('../editorial-releases');
  const old=loadReleases(root).find(x=>x.id==='2026-12-02-valyuta-va-mxik');
  const copy=structuredClone(old);
  copy.translations.en.excerpt='A new amended copy.';
  const previousDigest=createHash('sha256').update(JSON.stringify(Object.values(old.translations).map(t=>[t.title,t.category,t.excerpt,t.content]))).digest('hex');
  const other={id:'unrelated',status:'published',content:'Keep intact'};
  const adminOld={...old,status:'draft',custom:'keep'};
  let saved;
  const args={updated:copy,writeNews:x=>{saved=x;},previousDigest};
  assert.equal(reviseRelease({...args,items:[other,adminOld]}),true);
  assert.deepEqual(saved,[other,{...adminOld,translations:copy.translations}]);
  assert.equal(reviseRelease({...args,items:saved}),false);
  assert.equal(reviseRelease({...args,items:[other]}),false);
});

test('archive cover resolution preserves custom CMS choices and does not mutate records',()=>{
 const {effectiveCover}=require('../editorial-covers');
 const rows=loadReleases(root);
 const defaults=new Map(rows.map(x=>[x.id,x.image]));
 assert.equal(new Set(rows.map(x=>x.image)).size,rows.length);
 for(const row of rows){
  const old={id:row.id,image:'',status:'published'};
  assert.equal(effectiveCover(old,defaults),row.image);
  assert.equal(old.image,'');
  assert.equal(effectiveCover({...old,image:'/media/keep.jpg'},defaults),'/media/keep.jpg');
 }
 assert.equal(effectiveCover({id:'unmatched',image:'../private.jpg'},defaults),'');
});
