const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const seed = require('../data/useful-admin-data.json').sections.workdays;
const verified = require('../data/verified-useful/workdays.json');
const client = fs.readFileSync(require.resolve('../assets/js/useful-custom.js'),'utf8');
function makeButton(mode) {
  return {dataset:{workMode:mode},classList:{toggle(){}},setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this[k]=fn;}};
}
for (const lang of ['uz','ru','en','zh']) test('Workday toggles and official date treatments: '+lang, async () => {
  const buttons = ['5','6'].map(makeButton);
  const months = {innerHTML:''}, body={innerHTML:''};
  const root={dataset:{usefulCustomPage:'workdays'},innerHTML:'',
    querySelector(k){return {'[data-balance]':body,'.bp-workday-months':months}[k];},
    querySelectorAll(){return buttons;}};
  vm.runInNewContext(client,{
    document:{documentElement:{lang},querySelector:k=>k==='[data-useful-custom-page]'?root:null,querySelectorAll:()=>[]},
    fetch:async path=>{assert.match(path,/\/api\/useful-custom\/workdays/);return {ok:true,json:async()=>({...seed,verifiedUseful:verified})};},
    URL, Intl, Date, String, Number, Array, console, location:{href:'https://allfinance.uz/foydali-workdays.html'}
  });
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(buttons[0]['aria-pressed'],'true');
  assert.match(body.innerHTML,/<td>22<\/td><td>175<\/td><\/tr>$/);
  assert.match(root.innerHTML,/149/);
  assert.match(root.innerHTML,/https:\/\/gov.uz\/oz\/bv\/news\/view\/117360/);
  const check = (day,klass) => assert.match(months.innerHTML, new RegExp('data-work-date="2026-12-'+day+'" class="'+klass+'"'));
  check('01','work'); check('07','shortened'); check('08','holiday');
  check('05','weekend'); check('12','moved-work'); check('21','work'); check('31','rest');
  buttons[1].click();
  assert.equal(buttons[0]['aria-pressed'],'false'); assert.equal(buttons[1]['aria-pressed'],'true');
  assert.match(body.innerHTML,/<td>25<\/td><td>166<\/td><\/tr>$/);
  assert.equal((body.innerHTML.match(/<td>—<\/td><td>—<\/td>/g)||[]).length,11);
  check('05','work'); check('12','work'); check('31','rest');
  buttons[0].click(); check('05','weekend'); check('12','moved-work');
});
