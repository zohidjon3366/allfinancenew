const assert=require('node:assert/strict');
const test=require('node:test');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {parseSource,createRatesStore,SOURCE_CONFIG}=require('../fx-rates');
const now=Date.parse('2026-12-02T07:00:00Z');
const payload={
 cbu:JSON.stringify(['USD','EUR','RUB'].map((Ccy,i)=>({Ccy,Nominal:i===2?'10':'1',Rate:'12021.82',Date:'02.12.2026'}))),
 poytaxt:JSON.stringify([{G1:'02.12.2026 09:00:00',G2:'BANK',G3:'USD',G4:'11970',G5:'12070'},{G1:'02.12.2026 09:00:00',G2:'APP',G3:'USD',G4:'11965',G5:'12075'},{G1:'27.08.2026 09:00:00',G2:'ATM',G3:'EUR',G4:'11970',G5:'12070'}]),
 turon:'<root><element><G1>02.12.2026 09:00:00</G1><G2>ATM</G2><G3>EUR</G3><G4>12000</G4><G5>-</G5></element></root>',
 commercial:JSON.stringify({metadata:{baseCurrency:'UZS',updatedAt:'2026-12-02T04:36:01.698Z'},banks:[
   {id:'nbu',name:'NBU',success:true,stale:false,fetchedAt:'2026-12-02T04:36:02Z',rates:{USD:{buy:12000,sell:12070}}},
   {id:'turonbank',name:'Turonbank',success:true,stale:false,fetchedAt:'2026-12-02T04:36:02Z',rates:{USD:{buy:11970,sell:12050}}},
   {id:'old',name:'Old data',success:false,stale:true,fetchedAt:'2026-08-27T19:21:47Z',rates:{USD:{buy:12000,sell:12070}}},
   {id:'bad',name:'Bad data',success:true,stale:false,fetchedAt:'2026-12-02T04:36:02Z',rates:{USD:{buy:13180,sell:12070}}}
 ]})
};
test('reference keeps CBU original date and nominal',()=>{
 const d=parseSource('cbu',payload.cbu,now);
 assert.equal(d.find(x=>x.currency==='RUB').units,10);
 assert.equal(d[0].asOf,'2026-12-02');
});
test('bank quotes preserve channel/units, discard old dates and keep missing side null',()=>{
 const poy=parseSource('poytaxt',payload.poytaxt,now);
 assert.deepEqual(poy.map(r=>r.channel),['BANK','APP']);
 assert.equal(poy[0].asOf,'2026-12-02T09:00:00+05:00');
 const turon=parseSource('turon',payload.turon,now);
 assert.equal(turon[0].sell,null);
 assert.throws(()=>parseSource('turon','<!DOCTYPE html>'+payload.turon,now));
});
test('unlabelled provider data excludes failures, stale records, duplicates and crossed prices',()=>{
 const d=parseSource('commercial',payload.commercial,now);
 assert.deepEqual(d.banks.map(x=>x.id),['nbu']);
 assert.equal(d.reportedMissing,2);
 assert.equal(d.banks[0].channel,undefined);
});
test('server cache deduplicates in-flight requests, survives restart and retains labeled last-good data on outage',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fx-test-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 let miss=false, calls=0;
 const retrieve=async url=>{calls++; await new Promise(r=>setTimeout(r,5)); if(miss)throw Error('outage');
  return payload[Object.keys(SOURCE_CONFIG).find(k=>SOURCE_CONFIG[k].url===url)];};
 const f=createRatesStore({dir,retrieve,now:()=>now});
 assert.equal(f.getView().sources.cbu.status,'unavailable');
 await Promise.all([f.refresh(),f.refresh(),f.refresh()]);
 assert.equal(calls,4);
 assert.equal(f.getView().sources.poytaxt.data[0].buy,11970);
 const other=createRatesStore({dir,retrieve,now:()=>now});
 assert.equal(other.getView().sources.commercial.status,'available');
 miss=true;
 await other.refresh();
 assert.equal(other.getView().sources.commercial.status,'last-known');
 assert.equal(other.getView().sources.commercial.data.banks[0].stale,true);
 assert.equal(other.getView().sources.poytaxt.data[0].buy,11970);
});

test('one daily refresh window at 10:00 Tashkent, including failed runs and restarts',async t=>{
 const {nextRefreshAt}=require('../fx-rates');
 const d=Date.parse('2026-12-02T05:00:00Z'), day=86400000;
 assert.equal(nextRefreshAt(d-1,d-day),d);
 assert.equal(nextRefreshAt(d,d-day),d);
 assert.equal(nextRefreshAt(d+1,d),d+day);
 assert.equal(nextRefreshAt(d+1,NaN),d+1);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'fx-schedule-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 let clock=d+1,calls=0, queue=[];
 const mk=()=>createRatesStore({dir,now:()=>clock,retrieve:async()=>{calls++;throw Error('offline');},
   setTimer:(fn,ms)=>{queue.push({fn,ms});return {unref(){}};}});
 const f=mk();f.schedule();f.schedule();
 assert.equal(queue.length,1);
 assert.equal(queue[0].ms,1);
 await queue.shift().fn();
 assert.equal(calls,4);
 assert.equal(f.getView().attemptedAt,new Date(clock).toISOString());
 assert.equal(queue[0].ms,day-1);
 queue=[];
 const restarted=mk();restarted.schedule();
 assert.equal(queue[0].ms,day-1);
 clock=d+day;
 await queue.shift().fn();
 assert.equal(calls,8);
 assert.equal(queue[0].ms,day);
});
