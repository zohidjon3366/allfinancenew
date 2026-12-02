'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const {command,verify,deliver,telegram} = require('./telegram-crosspost');
const now = Date.parse('2026-12-04T14:15:00Z');
const url = 'https://static.metricool.com/planner/202612/8508241-file-12636091394726471143.jpeg';
const video = 'https://static.metricool.com/planner/202612/8508241-file-4798443194229553414.mp4';
const example = {account:'@allfinanceuz',permalink:'https://www.instagram.com/p/Synthetic007/',verifiedAt:'2026-12-04T14:14:00Z',caption:'Mazmun',media:[url]};
test('fixed channel, single photo, video and ordered album',()=>{
  assert.equal(command(example,now).method,'sendPhoto');
  assert.equal(command({...example,media:[video]},now).method,'sendVideo');
  const album=command({...example,media:[url,video]},now);
  assert.equal(album.method,'sendMediaGroup');
  assert.equal(album.payload.chat_id,'@allfinanceuz');
  assert.deepEqual(album.payload.media.map(x=>x.media),[url,video]);
  assert.match(album.payload.media[0].caption,/Mazmun\n\nInstagram:/);
});
test('rejects early, stale, long, duplicated, unapproved-host and cross-account entries',()=>{
  for (const delta of [{account:'@another'},{verifiedAt:'2026-12-05T00:00:00Z'},{verifiedAt:'2026-11-04T14:00:00Z'},{caption:'a'.repeat(1024)},{media:[url,url]},{media:['https://example.org/a.jpeg']},{media:[url.replace('8508241','9999999')]},{permalink:'https://instagram.example/p/Synthetic007/'}]) {
    assert.equal(command({...example,...delta},now),null);
  }
});
test('read-only checks use exact bot and channel and require posting permission',async()=>{
  const responses={getMe:{id:7,is_bot:true,username:'allfinance_posts_bot'},getChat:{id:-10012,type:'channel',username:'allfinanceuz'},getChatMember:{status:'administrator',can_post_messages:true,user:{id:7}}};
  let calls=[];
  const api=(method,body)=>{calls.push([method,body]);return responses[method];};
  assert.equal(await verify(api),-10012);
  assert.deepEqual(calls.map(x=>x[0]),['getMe','getChat','getChatMember']);
  assert.deepEqual(calls[2][1],{chat_id:-10012,user_id:7});
  responses.getChatMember.can_post_messages=false;
  await assert.rejects(verify(api),/posting_permission_missing/);
});
test('durable exclusive claims, exact receipts and unconfirmed deliveries never replay',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'af-tg-'));
  try {
    let calls=0;
    const job=command({...example,media:[url,video]},now);
    const args={job,verifiedChat:-10012,dir,log:()=>{},api:async(method,body)=>{
      calls++;assert.equal(body.chat_id,-10012);assert.equal(method,'sendMediaGroup');return [{message_id:1},{message_id:2}];}};
    const out=await Promise.all([deliver(args),deliver(args)]);
    assert.deepEqual(out.sort(),['duplicate','published']);
    assert.equal(calls,1);
    assert.deepEqual(JSON.parse(await fs.readFile(path.join(dir,job.id+'.json'))).ids,[1,2]);
    const failed={...args,job:{...job,id:'Synthetic008'},api:async()=>{throw new Error('simulated network timeout');}};
    assert.equal(await deliver(failed),'needs_review');
    assert.equal(await deliver(failed),'duplicate');
  } finally { await fs.rm(dir,{recursive:true,force:true}); }
});
test('request failures cannot expose token in error messages',async()=>{
  const api=telegram('synthetic-token',async url=>{throw new Error(url);});
  await assert.rejects(api('getMe'),e=>e.message==='transport_or_response');
});

test('carousel video publishing only accepts the precise first-party MP4 for the Instagram post',()=>{
  const good={...example,kind:'carousel-video',videoUrl:'https://allfinance.uz/assets/social/story-Synthetic007.mp4'};
  const j=command(good,now);
  assert.equal(j.method,'sendVideo');
  assert.equal(j.videoPath,'story-Synthetic007.mp4');
  assert.equal(j.payload.supports_streaming,true);
  assert.equal(command({...good,videoUrl:'https://allfinance.uz/assets/social/story-other.mp4'},now),null);
  assert.equal(command({...good,kind:'unverified'},now),null);
});
test('uploads video as multipart with caption, width, height and streaming',async()=>{
  const dir=await fs.mkdtemp(path.join(os.tmpdir(),'af-tgv-'));
  try {
   const j={id:'sample',method:'sendVideo',videoBytes:Buffer.from('mockvideo'),payload:{caption:'Post',duration:20,width:1080,height:1920,supports_streaming:true}};
   assert.equal(await deliver({job:j,dir,verifiedChat:-10012,log:()=>{},api:async(method,body)=>{
    assert.equal(method,'sendVideo');
    assert.equal(body.get('chat_id'),'-10012');
    assert.equal(body.get('supports_streaming'),'true');
    assert.equal(body.get('width'),'1080');
    assert.equal(body.get('video').type,'video/mp4');
    assert.equal(body.get('caption'),'Post');
    return {message_id:1};
   }}),'published');
  } finally {await fs.rm(dir,{recursive:true,force:true});}
});
