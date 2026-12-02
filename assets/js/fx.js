'use strict';
(() => {
  const root=document.querySelector('[data-fx-root]');
  if (!root) return;
  const lang=root.dataset.fxLang || 'uz';
  const copy={
    uz:{intro:'Qiymatlar ma’lumot uçun. «Sotib oliş» bankning sizdan valyuta sotib olişini, «sotiş» bankning sizga valyuta sotişini anglatadi. Şartlar filial, kanal va komissiyaga qarab farq qilişi mumkin. Operatsiyadan oldin bankdan tasdiqlang.',currency:'Valyuta',channel:'Kanal',channels:{all:'Barça kanallar',BANK:'Bank ayirbaşlaş şoxobçasi',APP:'Mobil ilova',ATM:'Bankomat'},cbu:'Markaziy bankning rasmiy ma’lumot kursi',cbuHint:'Bankning sotib oliş yoki sotiş taklifi emas.',certain:'Kanal tasdiqlangan bank kurslari',certainHint:'Banklarning öz açiq ma’lumotlari. Taqqoslaş faqat bir xil kanal bo‘yicha.',more:'Boşqa banklar: kanali körsatilmagan',moreHint:'Manba ayirbaşlaş kanalini körsatmagan. Bu qatorlar naqd pul, karta yoki mobil ilova kursi sifatida talqin qilinmasin.',buy:'Bank sotib oladi',sell:'Bank sotadi',bank:'Bank',asOf:'Bank e’lon qilgan vaqt',seen:'Manba tekşirgan vaqt',date:'Amal qiliş sanasi',last:'Oxirgi ma’lum qiymat',missing:'Bu tanlovda kurs mavjud emas.',load:'Ma’lumot olinmoqda…',error:'Hozir kurslarni yuklab bölmadi.',source:'Manba',coverage:n=>n+' ta bank manbada xato, eskirgan yoki tekşiriladigan kurs bermagan; joriy jadvalga olinmagan.'},
    ru:{intro:'Справочная информация. «Покупка» — банк покупает валюту у вас; «продажа» — банк продаёт вам. Курсы и комиссии зависят от отделения и канала. Перед обменом уточните условия в банке.',currency:'Валюта',channel:'Канал',channels:{all:'Все каналы',BANK:'Обменный пункт',APP:'Мобильное приложение',ATM:'Банкомат'},cbu:'Официальный справочный курс Центрального банка',cbuHint:'Не является курсом покупки или продажи коммерческого банка.',certain:'Курсы банков с указанным каналом',certainHint:'Собственные открытые данные банков. Сопоставляйте предложения только в одном канале.',more:'Другие банки: канал не указан',moreHint:'Источник не указывает канал обмена. Эти данные нельзя считать курсом наличных, карты или мобильного приложения.',buy:'Банк покупает',sell:'Банк продаёт',bank:'Банк',asOf:'Время котировки банка',seen:'Когда источник проверил',date:'Дата действия',last:'Последнее известное значение',missing:'Нет курса для выбранного фильтра.',load:'Загрузка…',error:'Не удалось загрузить курсы.',source:'Источник',coverage:n=>n+' банков с ошибкой, устаревшими данными или без проверяемой котировки исключены из актуальной таблицы.'},
    en:{intro:'Indicative only. “Bank buys” means the bank buys the foreign currency from you; “bank sells” means it sells the currency to you. Branch, channel and fees can differ. Confirm terms with the bank before exchanging.',currency:'Currency',channel:'Channel',channels:{all:'All channels',BANK:'Exchange office',APP:'Mobile app',ATM:'ATM'},cbu:'Central Bank official reference rate',cbuHint:'Not a commercial bank’s buy or sell offer.',certain:'Bank rates with verified channels',certainHint:'Published bank open data. Compare quotes only in the same channel.',more:'Other banks: channel unspecified',moreHint:'The provider does not identify an exchange channel. Do not treat these as cash, card or mobile-app quotes.',buy:'Bank buys',sell:'Bank sells',bank:'Bank',asOf:'Bank’s quoted time',seen:'Time checked by the source',date:'Effective date',last:'Last known value',missing:'No quote for this selection.',load:'Loading rates…',error:'Could not load the exchange rates now.',source:'Source',coverage:n=>n+' banks were excluded as failed, stale or without a usable quote.'},
    zh:{intro:'仅供参考。“银行买入”指银行向您买入外币，“银行卖出”指银行向您卖出外币。网点、渠道和手续费可能不同，交易前请向银行确认。',currency:'币种',channel:'渠道',channels:{all:'所有渠道',BANK:'兑换网点',APP:'手机银行',ATM:'自动柜员机'},cbu:'中央银行官方参考汇率',cbuHint:'并非商业银行的买入价或卖出价。',certain:'已核实渠道的银行报价',certainHint:'来自银行发布的开放数据。请仅在相同渠道内比较。',more:'其他银行：渠道未注明',moreHint:'来源未注明兑换渠道，请勿将这些汇率视为现金、银行卡或手机银行报价。',buy:'银行买入',sell:'银行卖出',bank:'银行',asOf:'银行报价时间',seen:'来源查询时间',date:'生效日期',last:'最近已知报价',missing:'当前筛选没有可用报价。',load:'正在加载汇率…',error:'暂时无法加载汇率。',source:'来源',coverage:n=>'有 '+n+' 家银行因获取失败、数据过期或无可用报价而未列入当前表格。'}
  }[lang] || {};
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const n=x=>typeof x==='number'?new Intl.NumberFormat(lang,{maximumFractionDigits:6}).format(x):'—';
  const ta=x=>{const d=new Date(x);return x&&Number.isFinite(+d) ? new Intl.DateTimeFormat('en-GB',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:'Asia/Tashkent'}).format(d).replaceAll('/', '.').replace(',', '')+' (UTC+5)' : '—';};
  const td=x=>x?esc(x):'—';
  const options=(keys,labels={})=>keys.map(k=>'<option value="'+esc(k)+'">'+esc(labels[k]||k)+'</option>').join('');
  const state=(value,style='')=>'<p class="fx-state '+style+'">'+esc(value)+'</p>';
  const source=v=>v?.site?'<p class="fx-source">'+esc(copy.source)+': <a href="'+esc(v.site)+'" rel="noopener noreferrer" target="_blank">'+esc(v.name)+'</a></p>':'';
  const tab=(heads,rows)=>'<div class="fx-table-wrap" tabindex="0" role="region" aria-label="'+esc(heads.join(', '))+'"><table class="fx-table"><thead><tr>'+heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>';
  const row=(name,cells)=>'<tr><th scope="row">'+esc(name)+'</th>'+cells.map(x=>'<td>'+x+'</td>').join('')+'</tr>';
  const rate=(v,units,ccy)=>esc(n(v))+(v===null?'':' UZS / '+esc(units)+' '+esc(ccy));
  root.innerHTML=state(copy.load);
  fetch('/api/exchange-rates').then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{
    root.innerHTML='<p>'+esc(copy.intro)+'</p><div class="fx-controls"><label>'+esc(copy.currency)+'<select data-fx-currency>'+options(data.currencies)+'</select></label><label>'+esc(copy.channel)+'<select data-fx-channel>'+options(['all',...data.channels],copy.channels)+'</select></label></div><div data-fx-sections></div>';
    const output=root.querySelector('[data-fx-sections]'), c=root.querySelector('[data-fx-currency]'), ch=root.querySelector('[data-fx-channel]');
    ch.value='BANK';
    const latestLabel={uz:'Tanlangan kanalda eng so‘nggi bank vaqti',ru:'Последнее время котировки в выбранном канале',en:'Latest bank quote in this selection',zh:'所选渠道最近的银行报价时间'}[lang];
    function render(){
      const cur=c.value, channel=ch.value;
      const cbu=data.sources.cbu, ref=(cbu.data||[]).find(a=>a.currency===cur);
      let official=ref?'<p class="fx-ref"><strong>'+rate(ref.rate,ref.units,cur)+'</strong></p><p>'+esc(copy.date)+' <time datetime="'+esc(ref.asOf)+'">'+td(ref.asOf)+'</time></p>':state(copy.missing);
      if (cbu.status==='last-known') official+=state(copy.last);
      const heads=[copy.bank,copy.channel,copy.buy,copy.sell,copy.asOf];
      const bankSources=['poytaxt','turon'].map(key=>data.sources[key]);
      const entries=bankSources.flatMap(s=>(s.data||[]).filter(x=>x.currency===cur&&(channel==='all'||x.channel===channel)).map(x=>({...x,name:s.name})));
      const newest=entries.filter(x=>!x.stale).sort((a,b)=>Date.parse(b.asOf)-Date.parse(a.asOf))[0];
      const dateStamp=newest?'<p class="fx-datestamp"><span>'+esc(latestLabel)+'</span><time datetime="'+esc(newest.asOf)+'">'+esc(ta(newest.asOf))+'</time></p>':'';
      const confirmedRows=entries.map(i=>row(i.name,[esc(copy.channels[i.channel]),rate(i.buy,i.units,cur),rate(i.sell,i.units,cur),esc(ta(i.asOf))+(i.stale?' '+state(copy.last):'')]));
      const sourceFoot=bankSources.map(s=>source(s)+(s.status!=='available'?state(s.name+': '+(s.status==='last-known'?copy.last:copy.missing)):'')).join('');
      const confirmed=dateStamp+(confirmedRows.length?tab(heads,confirmedRows):state(copy.missing))+sourceFoot;
      const s=data.sources.commercial;
      const banks=(s.data?.banks||[]).slice().sort((a,b)=>a.name.localeCompare(b.name));
      const broader=banks.map(b=>{
        const r=b.rates.find(x=>x.currency===cur);
        return r?row(b.name,[rate(r.buy,r.units,cur),rate(r.sell,r.units,cur),esc(ta(b.checkedAt))+(b.stale?' '+state(copy.last):'')]):'';
      }).filter(Boolean);
      output.innerHTML='<section><h2>'+esc(copy.certain)+'</h2><p>'+esc(copy.certainHint)+'</p>'+confirmed+'</section>'+
        '<section><h2>'+esc(copy.cbu)+'</h2><p>'+esc(copy.cbuHint)+'</p>'+official+source(cbu)+'</section>'+
        '<section><h2>'+esc(copy.more)+'</h2><p>'+esc(copy.moreHint)+'</p>'+source(s)+(broader.length?tab([copy.bank,copy.buy,copy.sell,copy.seen],broader):state(copy.missing))+
        (s.status==='last-known'?state(copy.last):'')+(s.data?.reportedMissing?state(copy.coverage(s.data.reportedMissing)):'')+'</section>';
    }
    c.addEventListener('change',render);ch.addEventListener('change',render);render();
  }).catch(()=>{root.innerHTML=state(copy.error);});
})();
