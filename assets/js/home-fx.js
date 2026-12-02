'use strict';
(() => {
  const root=document.querySelector('[data-home-fx]');
  if(!root) return;
  const lang=root.dataset.homeFx;
  const [logo,bank,buy,sell,checked,desk,other,more,less,last,missing,higher,lower,within]={
    uz:['Logotip','Bank nomi','Sotib oliş','Sotiş','Oxirgi tekşiruv · Taşkent','Ayirbaşlaş şoxobçalari','Kanal körsatilmagan bank kurslari','Barça banklarni köriş','Qisqartiriş','Oxirgi ma’lum kurs','Bank kurslari hozirça mavjud emas.','Eng yuqori','Eng past','Har bir guruh içida'],
    ru:['Логотип','Банк','Покупка','Продажа','Последняя проверка · Ташкент','Обменные пункты','Курсы банков без указания канала','Показать все банки','Свернуть','Последний известный курс','Курсы банков пока недоступны.','Самый высокий','Самый низкий','Внутри каждой группы'],
    en:['Logo','Bank','Bank buys','Bank sells','Last checked · Tashkent','Exchange offices','Bank rates without a stated channel','Show all banks','Show fewer','Last known rate','Bank rates are currently unavailable.','Highest','Lowest','Within each group'],
    zh:['标志','银行名称','银行买入','银行卖出','最后检查 · 塔什干','兑换网点','未注明渠道的银行汇率','查看所有银行','收起','最近已知汇率','银行汇率暂不可用。','最高','最低','按组比较']
  }[lang];
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  const rate=x=>typeof x!=='number'||!Number.isFinite(x)?'—':lang==='uz'
    ?fmt.formatToParts(x).map(p=>p.type==='group'?' ':p.type==='decimal'?',':p.value).join('')
    :fmt.format(x);
  const dateFmt=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Tashkent',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  const ids={poytaxt:'poytaxtbank',turon:'turonbank'};
  const logoIds=new Set(["agrobank","aloqabank","anorbank","apexbank","asakabank","asia_alliance_bank","avobank","brb","davrbank","garant_bank","hamkorbank","hayot_bank","infinbank","ipak_yoli_bank","ipoteka_bank","kapitalbank","kdb_bank_uzbekiston","madad_invest_bank","mkbank","nbu","octobank","openbank","orient_finans_bank","poytaxtbank","soderot_bank","sqb","tbc_bank","tenge_bank","trastbank","turonbank","universalbank","uzumbank","xalq_bank","ziraat_bank_uzbekistan"]);
  const keys=['buy','sell'];
  // Numerical extrema only, within a single displayed group. No stale quote
  // participates; a single value or a completely tied column has no extrema.
  const extrema=rows=>Object.fromEntries(keys.map(k=>{
    const values=rows.filter(r=>r.stale===false).map(r=>r[k]).filter(Number.isFinite);
    const min=Math.min(...values),max=Math.max(...values);
    return [k,min<max?{min,max}:null];
  }));
  const indicator=(row,k,ext)=>{
    if(row.stale!==false || !ext[k])return '';
    return row[k]===ext[k].max?'high':row[k]===ext[k].min?'low':'';
  };
  const cell=(b,k,ext)=>{
    const mark=indicator(b,k,ext);
    const caption=mark==='high'?higher:lower;
    return '<td'+(mark?' class="home-fx-'+mark+'" title="'+esc(caption)+'"':'')+'>'+esc(rate(b[k]))+
      (mark?'<span class="home-fx-sr"> ('+esc(caption)+')</span>':'')+'</td>';
  };
  const row=(b,extra,ext)=>'<tr'+(extra?' hidden data-home-fx-extra':'')+'><td class="home-fx-logo">'+(logoIds.has(b.id)?'<img src="/assets/img/banks/'+b.id+'.webp" alt="" loading="lazy" width="104" height="32">':'<span aria-hidden="true">—</span>')+'</td><th scope="row">'+esc(b.name)+(b.stale?'<small>'+esc(last)+'</small>':'')+'</th>'+keys.map(k=>cell(b,k,ext)).join('')+'</tr>';
  function group(title,rows,limit,id){
    if(!rows.length)return '';
    const ext=extrema(rows);
    const preview=new Set();
    // A collapsed preview still shows one representative for each extreme.
    for(const k of keys)for(const mark of ['high','low']){
      const i=rows.findIndex(b=>indicator(b,k,ext)===mark);
      if(i>=0)preview.add(i);
    }
    for(let i=0;preview.size<limit&&i<rows.length;i++)preview.add(i);
    return '<tbody'+(id?' id="'+id+'"':'')+'><tr class="home-fx-group"><th scope="rowgroup" colspan="4">'+esc(title)+'</th></tr>'+rows.map((b,i)=>row(b,!preview.has(i),ext)).join('')+'</tbody>';
  }
  const sort=(a,b)=>a.name.localeCompare(b.name,lang);
  const out=root.querySelector('[data-home-fx-result]');
  fetch('/api/exchange-rates').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
    const time=root.querySelector('time');
    if(data.attemptedAt&&Number.isFinite(Date.parse(data.attemptedAt))){
      time.dateTime=data.attemptedAt;
      time.textContent=dateFmt.format(new Date(data.attemptedAt)).replaceAll('/','.').replace(',','');
      time.previousElementSibling.textContent=checked;
      time.parentElement.hidden=false;
    }
    const direct=Object.keys(ids).flatMap(k=>{
      const s=data.sources[k];
      return (s?.data||[]).filter(x=>x.currency==='USD'&&x.channel==='BANK').map(x=>({...x,id:ids[k],name:s.name}));
    }).sort(sort);
    const external=(data.sources.commercial?.data?.banks||[]).flatMap(b=>{
      const r=b.rates.find(x=>x.currency==='USD');
      return r?[{...r,id:b.id,name:b.name,stale:b.stale}]:[];
    }).sort(sort);
    if(!direct.length&&!external.length){out.textContent=missing;return;}
    const limit=Math.max(4,6-direct.length);
    const total=direct.length+external.length;
    const hasExtrema=[direct,external].some(rs=>Object.values(extrema(rs)).some(Boolean));
    const legend=hasExtrema?'<p class="home-fx-legend"><span>'+esc(within)+':</span><span class="home-fx-high">'+esc(higher)+'</span><span class="home-fx-low">'+esc(lower)+'</span></p>':'';
    out.innerHTML=legend+'<table class="home-fx-table"><thead><tr>'+[logo,bank,buy,sell].map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead>'+
      group(desk,direct,Infinity)+group(other,external,limit,'home-fx-other')+'</table>'+
      (external.length>limit?'<button class="home-fx-more" type="button" aria-expanded="false" aria-controls="home-fx-other">'+esc(more)+' ('+total+')</button>':'');
    const toggle=out.querySelector('button');
    if(toggle) toggle.addEventListener('click',()=>{
      const expand=toggle.getAttribute('aria-expanded')==='false';
      toggle.setAttribute('aria-expanded',String(expand));
      for(const tr of out.querySelectorAll('#home-fx-other [data-home-fx-extra]'))tr.hidden=!expand;
      toggle.textContent=expand?less:more+' ('+total+')';
    });
  }).catch(()=>{out.textContent=missing;});
})();
