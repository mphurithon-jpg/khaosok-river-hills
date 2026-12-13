(function(){
const D=window.SITE_DATA,I=window.I18N,page=document.body.dataset.page;
let lang=localStorage.getItem('lang')||'en';
const t=k=>I[lang][k]||k, L=o=>o==null?'':(typeof o==='object'&&!Array.isArray(o)?(o[lang]??o.en??''):o);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const S=D.settings||{}, P=D.policies||{}, Tport=D.transport||{};
const waList=(S.whatsapp||[]).filter(w=>w&&w.url);

/* ===== Booking selection state (check-in bar + live summary) ===== */
const BK_KEY='bk1';
const pad=n=>String(n).padStart(2,'0');
const isoOf=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const todayStr=()=>isoOf(new Date());
const dOf=s=>new Date(s+'T00:00:00');
const findIt=(type,slug)=>slug?(D[type]||[]).find(x=>x.slug===slug):null;
let B=(function(){
  let s={};try{s=JSON.parse(localStorage.getItem(BK_KEY))||{}}catch(e){}
  const b=Object.assign({checkin:'',checkout:'',guests:2,room:'',tours:{},transfers:{}},s);
  if(b.checkin&&b.checkin<todayStr()){b.checkin='';b.checkout=''}
  if(!findIt('rooms',b.room))b.room='';
  ['tours','transfers'].forEach(k=>{b[k]=b[k]||{};Object.keys(b[k]).forEach(x=>{if(!findIt(k,x))delete b[k][x]})});
  b.guests=Math.min(20,Math.max(1,parseInt(b.guests)||2));
  return b;
})();
const saveB=()=>{try{localStorage.setItem(BK_KEY,JSON.stringify(B))}catch(e){}};
const baht=n=>'฿'+Number(n).toLocaleString('en-US');
/* Room pricing: per_night is a number, or a list of date ranges [{until,price},{from,price},{from,until,price}] */
function seasonsOf(it){
  const pn=it&&it.pricing&&it.pricing.per_night;
  if(typeof pn==='number'&&pn>0)return [{price:pn}];
  if(Array.isArray(pn))return pn.filter(x=>x&&typeof x.price==='number'&&x.price>0);
  return null;
}
function priceForDate(it,date){
  const ss=seasonsOf(it);if(!ss)return null;
  for(const x of ss){if((!x.from||date>=x.from)&&(!x.until||date<=x.until))return x.price}
  return null;
}
const addDays=(s,n)=>{const d=dOf(s);d.setDate(d.getDate()+n);return isoOf(d)};
function stayPrices(it){
  const n=nights();if(!n||!seasonsOf(it))return null;
  const out=[];for(let i=0;i<n;i++){const dt=addDays(B.checkin,i),pr=priceForDate(it,dt);if(pr==null)return null;out.push({date:dt,price:pr})}
  return out;
}
function groupNights(list){
  const g=[];list.forEach(x=>{const l=g[g.length-1];if(l&&l.price===x.price){l.n++;l.to=x.date}else g.push({price:x.price,n:1,from:x.date,to:x.date})});
  return g;
}
const fmtShort=s=>dOf(s).toLocaleDateString(lang==='th'?'th-TH':'en-GB',{day:'numeric',month:'short'});
function seasonText(it){
  const ss=seasonsOf(it);if(!ss)return '';
  if(ss.length===1&&!ss[0].from&&!ss[0].until)return baht(ss[0].price)+' / '+t('night_word');
  return ss.map(x=>{
    let w='';
    if(x.until&&!x.from)w=t('until_date')+' '+fmtDate(x.until);
    else if(x.from&&!x.until)w=t('from_date')+' '+fmtDate(x.from);
    else if(x.from&&x.until)w=fmtShort(x.from)+' – '+fmtDate(x.until);
    return baht(x.price)+' / '+t('night_word')+(w?' '+w:'');
  }).join(' · ');
}
function roomCardPrice(it){
  const txt=seasonText(it);if(!txt)return '';
  return '<span class="rp">'+esc(txt)+'</span><small class="rpn">'+t('rate_for_2')+(it.booking_url?' · <a href="'+esc(it.booking_url)+'" target="_blank" rel="noopener">Booking.com</a>':'')+'</small>';
}
const fmtDate=s=>dOf(s).toLocaleDateString(lang==='th'?'th-TH':'en-GB',{day:'numeric',month:'short',year:'numeric'});
const nightsTxt=n=>lang==='th'?n+' คืน':n+(n===1?' night':' nights');
function nights(){
  if(!B.checkin||!B.checkout)return 0;
  const n=Math.round((dOf(B.checkout)-dOf(B.checkin))/864e5);
  return n>0?n:0;
}
function defCounts(it){
  const p=it.pricing||{},g=B.guests;
  if(p.roles){const c={};Object.keys(p.roles).forEach(k=>{c[k]=k==='child'?0:k==='rider'?1:k==='passenger'?Math.max(g-1,0):g});return c}
  return {person:g};
}
function addItem(type,slug){
  const it=findIt(type,slug);if(!it)return;
  if(type==='rooms')B.room=slug;
  else if(type==='tours'){if(!B.tours[slug])B.tours[slug]={c:defCounts(it),auto:true}}
  else if(!B.transfers[slug])B.transfers[slug]={opt:'',dir:'one',n:B.guests,auto:true};
  saveB();
}
function removeItem(type,slug){if(type==='rooms')B.room='';else delete B[type][slug];saveB()}
const isSel=(type,slug)=>type==='rooms'?B.room===slug:!!B[type][slug];
function transferRows(it){
  const p=it.pricing;if(!p||!p.options_from)return null;
  const g=Tport[p.options_from];return g&&g.rows?g.rows:null;
}
function tourCalc(it,c){
  const p=it.pricing;if(!p)return null;
  if(p.roles){
    let cost=0;const parts=[];
    Object.keys(p.roles).forEach(k=>{const n=c[k]||0;if(n){cost+=n*p.roles[k];parts.push(n+' × '+t('role_'+k)+' @ '+baht(p.roles[k]))}});
    return {cost,parts};
  }
  const n=c.person||0;let u=p.price;
  if(p.tiers){const tr=p.tiers.filter(x=>x.min<=n).pop()||p.tiers[0];u=tr.price}
  return {cost:n*u,parts:n?[n+' × '+baht(u)]:[]};
}
function transferCalc(it,s){
  const rows=transferRows(it);if(!rows||s.opt===''||s.opt==null)return null;
  const r=rows[+s.opt];if(!r)return null;
  const m=s.dir==='round'?2:1;
  return {cost:r.price*s.n*m,unit:r.price,m,dest:L(r.dest)};
}
function calc(){
  const nts=nights();
  const o={nts,room:null,tours:[],transfers:[],sub:{room:0,tours:0,transfers:0},req:{room:false,tours:false,transfers:false},reqNames:[]};
  const rm=findIt('rooms',B.room);
  if(rm){
    const sp=stayPrices(rm);
    if(sp){
      const cost=sp.reduce((a,x)=>a+x.price,0),groups=groupNights(sp);
      o.room={it:rm,cost,groups,detail:groups.map(g=>g.n+' × '+baht(g.price)+(groups.length>1?' ('+fmtShort(g.from)+(g.n>1?'–'+fmtShort(g.to):'')+')':'')).join(' + ')};
      o.sub.room=cost;
    }else{
      o.room={it:rm,cost:null,season:seasonText(rm)};o.req.room=true;o.reqNames.push(L(rm.name));
    }
  }
  Object.keys(B.tours).forEach(slug=>{
    const it=findIt('tours',slug),e=B.tours[slug];if(!it)return;
    const r=tourCalc(it,e.c);
    o.tours.push({it,e,r});
    if(r)o.sub.tours+=r.cost;else{o.req.tours=true;o.reqNames.push(L(it.name))}
  });
  Object.keys(B.transfers).forEach(slug=>{
    const it=findIt('transfers',slug),e=B.transfers[slug];if(!it)return;
    const r=transferCalc(it,e);
    o.transfers.push({it,e,r});
    if(r)o.sub.transfers+=r.cost;else{o.req.transfers=true;o.reqNames.push(L(it.name))}
  });
  o.grand=o.sub.room+o.sub.tours+o.sub.transfers;
  return o;
}
function subTxt(c,k,has){
  if(!has)return baht(0);
  if(c.sub[k]>0)return baht(c.sub[k])+(c.req[k]?' + '+t('on_request_short'):'');
  return c.req[k]?t('on_request'):baht(0);
}
const xBtn=(type,slug)=>'<button type="button" class="x" data-act="rm" data-type="'+type+'" data-slug="'+esc(slug)+'" aria-label="'+t('remove')+'">×</button>';
function stepper(type,slug,role,n,label){
  return '<span class="st"><em>'+label+'</em><button type="button" data-act="step" data-type="'+type+'" data-slug="'+esc(slug)+'" data-role="'+role+'" data-d="-1" aria-label="-">−</button><b>'+n+'</b><button type="button" data-act="step" data-type="'+type+'" data-slug="'+esc(slug)+'" data-role="'+role+'" data-d="1" aria-label="+">+</button></span>';
}
function summaryHtml(){
  return `<div id="booking-summary" class="sum">
    <h3>${t('sum_title')}</h3><p class="meta">${t('sum_sub')}</p>
    <div class="sum-box">
      <div><span>${t('sum_dates')}</span><b id="summary-dates">-</b></div>
      <div><span>${t('sum_nights')}</span><b id="summary-nights">-</b></div>
      <div><span>${t('f_guests')}</span><b id="summary-guests">-</b></div>
    </div>
    <h4>${t('f_room')}</h4><div id="selected-room-display" class="sl"></div>
    <h4>${t('sum_tours')}</h4><div id="selected-tours-display" class="sl"></div>
    <h4>${t('sum_transfers')}</h4><div id="selected-transfers-display" class="sl"></div>
    <div class="tot">
      <div><span>${t('sub_room')}</span><b id="subtotal-room">฿0</b></div>
      <div><span>${t('sub_tours')}</span><b id="subtotal-tours">฿0</b></div>
      <div><span>${t('sub_transfers')}</span><b id="subtotal-transfers">฿0</b></div>
      <div class="gt"><span>${t('grand')}<small>${t('thb')}</small></span><b id="grand-total">฿0</b></div>
      <p class="meta" id="req-note"></p>
    </div>
    ${page==='booking'?'':`<a class="btn big" href="booking.html#bf">${t('req_booking')}</a>`}
    <p class="meta rdiff">${t('price_diff_note')}</p>
    <p class="meta">${t('sum_note')}</p>
  </div>`;
}
function barHtml(){
  return `<div class="bar-in">
    <label>${t('f_checkin')}<input type="date" id="checkin-date" min="${todayStr()}" value="${B.checkin}"></label>
    <label>${t('f_checkout')}<input type="date" id="checkout-date" min="${B.checkin||todayStr()}" value="${B.checkout}"></label>
    <label>${t('f_guests')}<input type="number" id="guest-count" min="1" max="20" value="${B.guests}"></label>
    <div class="nts" id="bar-nights"></div></div>`;
}
const shop=html=>`<div class="shop"><div class="shop-main">${html}</div><aside class="shop-side">${summaryHtml()}</aside></div>`;
function refreshSelBtns(){
  document.querySelectorAll('[data-sel]').forEach(b=>{
    const on=isSel(b.dataset.sel,b.dataset.slug);
    b.classList.toggle('on',on);
    b.textContent=on?t('selected'):(b.dataset.sel==='rooms'?t('select_room'):t('add_trip'));
  });
}
function updateSummary(){
  const c=calc(),$=id=>document.getElementById(id);
  const bn=$('bar-nights');
  if(bn)bn.textContent=c.nts?nightsTxt(c.nts):t('choose_dates');
  const ci=$('checkin-date'),co=$('checkout-date'),gc=$('guest-count');
  if(ci&&ci.value!==B.checkin)ci.value=B.checkin;
  if(co){co.min=B.checkin||todayStr();if(co.value!==B.checkout)co.value=B.checkout}
  if(gc&&document.activeElement!==gc)gc.value=B.guests;
  const rs=document.querySelector('#bf select[name=rooms]');if(rs)rs.value=B.room;
  refreshSelBtns();
  if(!$('booking-summary'))return;
  $('summary-dates').textContent=B.checkin&&B.checkout?fmtDate(B.checkin)+' → '+fmtDate(B.checkout):(B.checkin?fmtDate(B.checkin):'-');
  $('summary-nights').textContent=c.nts?nightsTxt(c.nts):'-';
  $('summary-guests').textContent=lang==='th'?B.guests+' ท่าน':B.guests+(B.guests===1?' guest':' guests');
  // room
  let h='';
  if(c.room){
    const it=c.room.it;
    const sub=c.room.cost!=null?c.room.detail:(c.room.season?(nights()?t('no_rate_dates'):t('choose_dates'))+'<br>'+esc(c.room.season):t('on_request'));
    h='<div class="si"><div class="sh"><b>'+esc(L(it.name))+'</b><span class="sc">'+(c.room.cost!=null?baht(c.room.cost):'<i>'+t('on_request')+'</i>')+xBtn('rooms',it.slug)+'</span></div><small>'+sub+'</small>'+(it.guests&&B.guests>it.guests?'<small class="warn">'+t('cap_warn').replace('{n}',it.guests)+'</small>':'')+'</div>';
  }else h='<p class="empty">'+t('none_room')+'</p>';
  $('selected-room-display').innerHTML=h;
  // tours
  $('selected-tours-display').innerHTML=c.tours.length?c.tours.map(({it,e,r})=>{
    const roles=it.pricing&&it.pricing.roles?Object.keys(it.pricing.roles):['person'];
    return '<div class="si"><div class="sh"><b>'+esc(L(it.name))+'</b><span class="sc">'+(r?baht(r.cost):'<i>'+t('on_request')+'</i>')+xBtn('tours',it.slug)+'</span></div>'
     +'<div class="sts">'+roles.map(k=>stepper('tours',it.slug,k,e.c[k]||0,t('role_'+k))).join('')+'</div>'
     +'<small>'+(r?(r.parts.join(' + ')||'-'):t('on_request'))+'</small></div>';
  }).join(''):'<p class="empty">'+t('none_tours')+'</p>';
  // transfers
  $('selected-transfers-display').innerHTML=c.transfers.length?c.transfers.map(({it,e,r})=>{
    const rows=transferRows(it);
    let ctl='';
    if(rows){
      ctl='<div class="sts"><select data-act="topt" data-slug="'+esc(it.slug)+'" aria-label="'+t('dest')+'"><option value="">'+t('choose_dest')+'</option>'+rows.map((x,i)=>'<option value="'+i+'"'+(String(e.opt)===String(i)?' selected':'')+'>'+esc(L(x.dest))+' · '+baht(x.price)+'</option>').join('')+'</select>'
       +'<select data-act="tdir" data-slug="'+esc(it.slug)+'" aria-label="'+t('one_way')+'"><option value="one"'+(e.dir==='one'?' selected':'')+'>'+t('one_way')+'</option><option value="round"'+(e.dir==='round'?' selected':'')+'>'+t('round_trip')+'</option></select>'
       +stepper('transfers',it.slug,'n',e.n,t('role_person'))+'</div>';
    }
    const note=r?(r.dest+': '+e.n+' × '+baht(r.unit)+(r.m===2?' × 2':'')):(rows?t('choose_dest'):t('on_request'));
    return '<div class="si"><div class="sh"><b>'+esc(L(it.name))+'</b><span class="sc">'+(r?baht(r.cost):'<i>'+t('on_request')+'</i>')+xBtn('transfers',it.slug)+'</span></div>'+ctl+'<small>'+esc(note)+'</small></div>';
  }).join(''):'<p class="empty">'+t('none_transfers')+'</p>';
  // totals
  $('subtotal-room').textContent=subTxt(c,'room',!!c.room);
  $('subtotal-tours').textContent=subTxt(c,'tours',c.tours.length>0);
  $('subtotal-transfers').textContent=subTxt(c,'transfers',c.transfers.length>0);
  const g=baht(c.grand);
  $('grand-total').textContent=g;
  const mg=$('mobile-grand-total');if(mg)mg.textContent=g;
  $('req-note').textContent=c.reqNames.length?t('req_excluded')+' '+c.reqNames.join(', '):'';
}
function summaryText(f){
  const c=calc(),g=n=>f.elements[n]?f.elements[n].value:'';
  const ln=[t('wa_greeting'),t('f_name')+': '+g('name'),t('f_phone')+': '+g('phone'),
    t('f_checkin')+': '+(B.checkin?fmtDate(B.checkin):'-'),t('f_checkout')+': '+(B.checkout?fmtDate(B.checkout):'-'),
    t('sum_nights')+': '+(c.nts||'-'),t('f_guests')+': '+B.guests];
  ln.push(t('f_room')+': '+(c.room?L(c.room.it.name)+(c.room.cost!=null?' ('+c.room.detail+' = '+baht(c.room.cost)+')':' ('+t('on_request')+')'):'-'));
  ln.push(t('sum_tours')+': '+(c.tours.length?'':'-'));
  c.tours.forEach(({it,r})=>ln.push('  - '+L(it.name)+': '+(r?(r.parts.join(' + ')+' = '+baht(r.cost)):t('on_request'))));
  ln.push(t('sum_transfers')+': '+(c.transfers.length?'':'-'));
  c.transfers.forEach(({it,e,r})=>ln.push('  - '+L(it.name)+': '+(r?(r.dest+', '+e.n+' × '+baht(r.unit)+(r.m===2?' × 2 ('+t('round_trip').replace(/\s*\(.*\)/,'')+')':'')+' = '+baht(r.cost)):t('on_request'))));
  ln.push(t('grand')+': '+baht(c.grand)+' '+t('thb')+(c.reqNames.length?' ('+t('req_excluded')+' '+c.reqNames.join(', ')+')':''));
  ln.push(t('f_note')+': '+g('note'));
  return ln.join('\n');
}
(function(){
  const q=new URLSearchParams(location.search);let ch=false;
  [['rooms'],['tours'],['transfers']].forEach(([k])=>{const v=q.get(k);if(v&&findIt(k,v)){addItem(k,v);ch=true}});
  if(ch&&page==='booking')history.replaceState(null,'',location.pathname+location.hash);
})();
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.sel){
    const ty=b.dataset.sel,sl=b.dataset.slug;
    if(isSel(ty,sl))removeItem(ty,sl);else addItem(ty,sl);
    updateSummary();return;
  }
  if(b.dataset.act==='rm'){removeItem(b.dataset.type,b.dataset.slug);updateSummary();return}
  if(b.dataset.act==='step'){
    const ty=b.dataset.type,e2=B[ty][b.dataset.slug];if(!e2)return;
    const d=+b.dataset.d;e2.auto=false;
    if(ty==='transfers')e2.n=Math.min(50,Math.max(1,e2.n+d));
    else e2.c[b.dataset.role]=Math.min(50,Math.max(0,(e2.c[b.dataset.role]||0)+d));
    saveB();updateSummary();
  }
});
document.addEventListener('change',e=>{
  const el=e.target;
  if(el.id==='checkin-date'){
    B.checkin=el.value;
    if(B.checkin&&(!B.checkout||B.checkout<=B.checkin)){const n=dOf(B.checkin);n.setDate(n.getDate()+1);B.checkout=isoOf(n)}
    saveB();updateSummary();
  }else if(el.id==='checkout-date'){
    B.checkout=el.value;
    if(B.checkin&&B.checkout&&B.checkout<=B.checkin){const n=dOf(B.checkin);n.setDate(n.getDate()+1);B.checkout=isoOf(n)}
    saveB();updateSummary();
  }else if(el.id==='guest-count'){
    B.guests=Math.min(20,Math.max(1,parseInt(el.value)||1));el.value=B.guests;
    Object.keys(B.tours).forEach(s=>{const e2=B.tours[s];if(e2.auto)e2.c=defCounts(findIt('tours',s))});
    Object.keys(B.transfers).forEach(s=>{const e2=B.transfers[s];if(e2.auto)e2.n=B.guests});
    saveB();updateSummary();
  }else if(el.dataset&&el.dataset.act==='topt'){B.transfers[el.dataset.slug].opt=el.value;saveB();updateSummary()}
  else if(el.dataset&&el.dataset.act==='tdir'){B.transfers[el.dataset.slug].dir=el.value;saveB();updateSummary()}
});

function gallery(it){
  if(!it.photos||!it.photos.length) return `<div class="noimg">${t('no_photo')}</div>`;
  return `<div class="gal">${it.photos.map((p,i)=>`<img src="${p}" alt="${esc(L(it.name))}" loading="lazy" class="${i?'':'on'}">`).join('')}${it.photos.length>1?'<button class="nx" aria-label="next">›</button>':''}</div>`;
}
function list(v){
  const a=L(v); if(!a||!a.length) return '';
  const items=Array.isArray(a)?a:[a];
  return `<ul class="feat">${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`;
}
function priceOf(it){
  const txt=L(it.price)||'';
  if(!txt) return '';
  if(it.booking_url) return `<a class="bookcom" href="${esc(it.booking_url)}" target="_blank" rel="noopener">${esc(txt)}</a>`;
  return esc(txt);
}
function badges(it){
  let h='';
  if(it.category) h+=`<span class="badge">${esc(L(it.category))}</span>`;
  if(it.type) h+=`<span class="badge">${esc(L(it.type))}</span>`;
  return h;
}
function card(it,type,opts={}){
  const f=L(it.features)||[];
  const more=opts.details?`<a class="btn ghost2" href="tours.html?id=${encodeURIComponent(it.slug)}">${t('details')}</a>`:'';
  return `<article class="card">${gallery(it)}<div class="cb">
    ${type==='tours'?badges(it):''}
    <h3>${esc(L(it.name))}</h3><p>${esc(L(it.description))}</p>
    ${it.size?`<p class="meta">${t('size')}: ${esc(L(it.size))}</p>`:''}
    ${it.guests?`<p class="meta">${t('guests')}: ${it.guests}</p>`:''}
    ${it.beds?`<p class="meta">${t('beds')}: ${esc(L(it.beds))}</p>`:''}
    ${it.duration?`<p class="meta">${t('duration')}: ${esc(L(it.duration))}</p>`:''}
    ${it.times?`<p class="meta">${esc(L(it.times))}</p>`:''}
    ${f.length?`<ul class="feat">${f.map(x=>`<li>${esc(x)}</li>`).join('')}</ul>`:''}
    ${type==='rooms'&&seasonsOf(it)?'<p class="price">'+roomCardPrice(it)+'</p>':'<p class="price">'+priceOf(it)+'</p>'}
    <div class="acts"><button type="button" class="btn sel" data-sel="${type}" data-slug="${it.slug}"></button><a class="btn ghost2" href="booking.html?${type}=${it.slug}">${t('request')}</a>${more}</div>
  </div></article>`;
}
const grid=(type,listItems,opts)=>`<div class="grid">${(listItems||D[type]).map(i=>card(i,type,opts)).join('')}</div>`;
const note=()=>`<p class="ph">${t('placeholder_note')}</p>`;

function waLinks(){
  if(!waList.length) return '';
  return waList.map(w=>`<a href="${esc(w.url)}" target="_blank" rel="noopener">${esc(w.label||w.url)}</a>`).join(' · ');
}
function header(){
  const nav=[['index','nav_home'],['rooms','nav_rooms'],['tours','nav_tours'],['transfers','nav_transfers']];
  return `<header class="hd"><a class="logo" href="index.html"><span class="lm">⛰</span><span>KHAOSOK<br>RIVER HILLS<small>RESORT</small></span></a>
 <input type="checkbox" id="mt"><label for="mt" class="burger">☰</label>
 <nav>${nav.map(([p,k])=>`<a href="${p}.html" class="${p===page?'act':''}">${t(k)}</a>`).join('')}<a class="btn" href="booking.html">${t('nav_book')}</a></nav>
 <button id="lang" class="lang" aria-label="language">${t('switch')}</button></header>`;
}
function footer(){
  const wa=waLinks();
  return `<footer class="ft"><div><b>Khaosok River Hills Resort</b><br>${t('address')}</div>
 <div><b>${t('contact')}</b><br>
 ${wa?`${t('whatsapp')}: ${wa}<br>`:''}
 ${S.phone&&!waList.length?`${t('phone')}: ${esc(S.phone)}<br>`:''}
 ${S.line_id?`${t('line')}: ${esc(S.line_id)}<br>`:''}
 ${S.email?`${t('email')}: ${esc(S.email)}`:''}
 </div>${note()}</footer>`;
}

function photoSection(){
  const albums=D.gallery||[];
  const imgs=[];
  albums.forEach(a=>(a.photos||[]).forEach(p=>imgs.push({src:p,alt:L(a.name)})));
  if(!imgs.length) return '';
  return `<section class="wrap"><h2>${t('gallery_title')}</h2><p class="meta">${t('gallery_sub')}</p>
    <div class="photogrid">${imgs.map(i=>`<img src="${i.src}" alt="${esc(i.alt)}" loading="lazy">`).join('')}</div>
  </section>`;
}

function policyBlock(){
  if(!P.important) return '';
  const imp=P.important, can=P.cancellation||{}, park=P.park_fees||{};
  return `<section class="policy" id="tour-info">
    <h2>${esc(L(imp.title))}</h2>
    <p>${esc(L(imp.intro))}</p>
    ${list(imp.items)}
    <p><em>${esc(L(imp.insurance))}</em></p>
    ${can.title?`<h3>${esc(L(can.title))}</h3>${list(can.items)}`:''}
    ${park.title?`<h3>${esc(L(park.title))}</h3><p>${esc(L(park.text))}</p>`:''}
  </section>`;
}

function groups(list){
  const order=[], map=new Map();
  (list||[]).forEach(it=>{
    const key=L(it.category)||'';
    if(!map.has(key)){map.set(key,[]);order.push(key)}
    map.get(key).push(it);
  });
  return order.map(k=>({name:k,items:map.get(k)}));
}

function tourDetail(it){
  const itin=L(it.itinerary)||[];
  return `<section class="wrap">
    <p><a href="tours.html">${t('back_tours')}</a></p>
    <article class="detail">
      ${gallery(it)}
      <div style="padding-top:16px">${badges(it)}
        <h1>${esc(L(it.name))}</h1>
        <p class="lead">${esc(L(it.description))}</p>
        ${it.duration?`<p class="meta">${t('duration')}: ${esc(L(it.duration))}</p>`:''}
        ${it.times?`<p class="meta">${esc(L(it.times))}</p>`:''}
        <p class="price">${priceOf(it)}</p>
        ${it.highlights?`<h3>${t('highlights')}</h3>${list(it.highlights)}`:''}
        ${itin.length?`<h3>${t('itinerary')}</h3><ol class="itin">${itin.map(x=>`<li><span class="tm">${esc(x.time||'')}</span><span>${esc(x.text||'')}</span></li>`).join('')}</ol>`:''}
        ${it.includes?`<h3>${t('includes')}</h3>${list(it.includes)}`:''}
        ${it.excludes?`<h3>${t('excludes')}</h3>${list(it.excludes)}`:''}
        ${it.bring?`<h3>${t('bring')}</h3>${list(it.bring)}`:''}
        ${it.notes?`<h3>${t('notes')}</h3><p>${esc(L(it.notes))}</p>`:''}
        <p class="acts"><button type="button" class="btn sel big" data-sel="tours" data-slug="${it.slug}"></button><a class="btn ghost2 big" href="booking.html?tours=${it.slug}">${t('request')}</a></p>
      </div>
    </article>
    ${policyBlock()}
    ${note()}
  </section>`;
}

function toursHome(){
  const featured=(D.tours||[]).filter(x=>['01-village-tour-khaosok','04-full-day-lake-diamond-cave','18-night-safari'].includes(x.slug));
  return `<section class="hero"><div class="hi"><h1>${t('hero_title')}</h1><p>${t('hero_sub')}</p>
    <a class="btn big" href="booking.html">${t('hero_cta')}</a> <a class="btn ghost big" href="rooms.html">${t('hero_rooms')}</a></div></section>
    <section class="why">${[1,2,3].map(n=>`<div><span>${['🌿','🏞','🚤'][n-1]}</span><h3>${t('why'+n)}</h3><p>${t('why'+n+'d')}</p></div>`).join('')}</section>
    ${photoSection()}
    ${shop(`<section class="wrap"><h2>${t('featured_rooms')}</h2>${grid('rooms')}
    <h2>${t('featured_tours')}</h2>${grid('tours',featured.length?featured:(D.tours||[]).slice(0,3),{details:true})}
    <p><a class="btn ghost2" href="tours.html">${t('see_all_tours')}</a></p>
    ${note()}</section>`)}`;
}

function toursPage(){
  const id=new URLSearchParams(location.search).get('id');
  if(id){
    const it=(D.tours||[]).find(x=>x.slug===id);
    if(it) return tourDetail(it);
  }
  const blocks=groups(D.tours).map(g=>`<h2 class="cat-h">${esc(g.name||t('tours_title'))}</h2>${grid('tours',g.items,{details:true})}`).join('');
  return `<section class="wrap"><h1>${t('tours_title')}</h1>${note()}${blocks}${policyBlock()}</section>`;
}

function transfersPage(){
  const ph=Tport.shared_phuket||{};
  const rows=(ph.rows||[]).map(r=>`<tr><td>${esc(L(r.dest))}</td><td>฿${Number(r.price).toLocaleString()} / ${lang==='th'?'ท่าน':'person'}</td></tr>`).join('');
  const mb=Tport.minibus||{}, pv=Tport.private_van||{}, oth=Tport.shared_other||{};
  return `<section class="wrap"><h1>${t('transfers_title')}</h1>${note()}
    <div class="block" id="shared-phuket">
      <h2>${esc(L(ph.title)||t('transport_shared'))}</h2>
      ${ph.times?`<p class="meta">${esc(L(ph.times))}</p>`:''}
      ${rows?`<table class="tbl"><thead><tr><th>${t('dest')}</th><th>${t('fare')}</th></tr></thead><tbody>${rows}</tbody></table>`:''}
      ${ph.notes?`<p>${esc(L(ph.notes))}</p>`:''}
    </div>
    ${oth.title?`<div class="block"><h2>${esc(L(oth.title))}</h2><p>${esc(L(oth.text))}</p></div>`:''}
    ${mb.title?`<div class="block"><h2>${esc(L(mb.title))}</h2>
      ${mb.departures?`<p class="meta">${esc((mb.departures||[]).join(' · '))}</p>`:''}
      ${mb.effective?`<p class="meta">${esc(L(mb.effective))}</p>`:''}
      ${mb.notes?`<p>${esc(L(mb.notes))}</p>`:''}</div>`:''}
    ${pv.title?`<div class="block"><h2>${esc(L(pv.title))}</h2><p>${esc(L(pv.text))}</p></div>`:''}
    <h2>${t('request')}</h2>
    ${grid('transfers')}
  </section>`;
}

function firstBaht(p){
  const m=String(p||'').match(/฿[\d,]+/);
  return m?m[0]:'';
}
function optName(it,type){
  let n=L(it.name)||'';
  if(type==='tours'){
    n=n.replace(/^Khao Sok\s+/i,'').replace(/\s+เขาสก$/,'');
    const b=firstBaht(L(it.price));
    if(b) n=`${n} · ${b}`;
  }
  return n;
}
function bookingPage(){
  const opt=(type,none)=>`${none?`<option value="">${t('choose')}</option>`:''}${(D[type]||[]).map(i=>`<option value="${i.slug}">${esc(optName(i,type))}</option>`).join('')}`;
  const fld=(k,inp,hint)=>`<label>${t(k)}${inp}${hint?`<span class="sel-hint" id="${hint}"></span>`:''}</label>`;
  const waBtns=waList.map((w,i)=>`<button type="button" class="btn wa big" data-wa="${esc(w.url)}">${t('send_wa')}${waList.length>1?' · '+esc(w.label):''}</button>`).join('');
  const em=S.email?`<button type="button" id="em" class="btn big">✉ ${t('send_email')}</button>`:'';
  const ln=S.line_url?`<button type="button" id="ln" class="btn line big">LINE · ${t('send_line')}</button>`:'';
  return `<section class="wrap bk"><form id="bf" class="panel"><h1>${t('book_title')}</h1><p>${t('book_sub')}</p>
    <div class="two">
    ${fld('f_name','<input name="name" required autocomplete="name">')}${fld('f_phone','<input name="phone" type="tel" autocomplete="tel">')}
    <p class="meta span bk-hint">${t('bk_hint')}</p>
    ${fld('f_room',`<select name="rooms" data-type="rooms" aria-describedby="hint-rooms">${opt('rooms',1)}</select>`,'hint-rooms')}
    ${fld('f_tour',`<select name="tours" data-type="tours" aria-describedby="hint-tours">${opt('tours',1)}</select>`,'hint-tours')}${fld('f_transfer',`<select name="transfers" data-type="transfers" aria-describedby="hint-transfers">${opt('transfers',1)}</select>`,'hint-transfers')}
    <label class="span">${t('f_note')}<textarea name="note" rows="3"></textarea></label>
    </div>
    <div class="acts">${waBtns}${em}${ln}</div>
    <p class="meta">${t('copy_hint')}</p><p id="msg" class="meta"></p>${note()}</form>
    ${policyBlock()}
  </section>`;
}

const views={
  index:toursHome,
  rooms:()=>shop(`<section class="wrap"><h1>${t('rooms_title')}</h1>${note()}${grid('rooms')}</section>`),
  tours:()=>shop(toursPage()),
  transfers:()=>shop(transfersPage()),
  booking:()=>shop(bookingPage())
};

function render(){
  document.documentElement.lang=lang;
  document.getElementById('header').innerHTML=header();
  let bar=document.getElementById('bar');
  if(!bar){bar=document.createElement('div');bar.id='bar';bar.className='bar';document.getElementById('header').after(bar)}
  bar.innerHTML=barHtml();
  const old=document.getElementById('mbar');if(old)old.remove();
  document.body.insertAdjacentHTML('beforeend',`<div id="mbar" class="mbar"><div><small>${t('grand')}</small><b id="mobile-grand-total">฿0</b></div><a class="btn ghost2" href="#booking-summary">${t('view_summary')}</a></div>`);
  document.getElementById('main').innerHTML=views[page]();
  document.getElementById('footer').innerHTML=footer();
  updateSummary();
  document.getElementById('lang').onclick=()=>{lang=lang==='en'?'th':'en';localStorage.setItem('lang',lang);render()};
  document.querySelectorAll('.gal .nx').forEach(b=>b.onclick=()=>{const im=[...b.parentNode.querySelectorAll('img')],i=im.findIndex(x=>x.classList.contains('on'));im[i].classList.remove('on');im[(i+1)%im.length].classList.add('on')});
  const f=document.getElementById('bf');
  if(f){
    const q=new URLSearchParams(location.search);
    const updateHint=sel=>{
      const hint=sel.parentElement.querySelector('.sel-hint');
      if(!hint) return;
      const it=(D[sel.dataset.type]||[]).find(x=>x.slug===sel.value);
      hint.textContent=it?(L(it.price)||''):'';
    };
    f.querySelectorAll('select[data-type]').forEach(sel=>{
      const ty=sel.dataset.type,hint=sel.parentElement.querySelector('.sel-hint');
      if(ty==='rooms'){
        sel.value=B.room;updateHint(sel);
        sel.addEventListener('change',()=>{B.room=sel.value;saveB();updateHint(sel);updateSummary()});
      }else{
        sel.addEventListener('change',()=>{
          if(!sel.value)return;
          const it=findIt(ty,sel.value);addItem(ty,sel.value);
          if(hint&&it)hint.textContent='✓ '+t('added_to_summary')+': '+L(it.name);
          sel.value='';updateSummary();
        });
      }
    });
    const sendWa=url=>{
      if(!f.reportValidity())return;
      const s=summaryText(f);
      const go=()=>window.open(url+(url.includes('?')?'&':'?')+'text='+encodeURIComponent(s),'_blank');
      (navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject()).then(()=>{document.getElementById('msg').textContent=t('copied');go()}).catch(()=>go());
    };
    document.querySelectorAll('[data-wa]').forEach(b=>b.onclick=()=>sendWa(b.dataset.wa));
    const em=document.getElementById('em');
    if(em) em.onclick=()=>{if(!f.reportValidity())return;location.href=`mailto:${S.email}?subject=${encodeURIComponent(t('mail_subject'))}&body=${encodeURIComponent(summaryText(f))}`};
    const ln=document.getElementById('ln');
    if(ln) ln.onclick=()=>{const s=summaryText(f);(navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject()).then(()=>{document.getElementById('msg').textContent=t('copied')}).catch(()=>{});window.open(S.line_url,'_blank')};
  }
}
const q=new URLSearchParams(location.search).get('lang');if(q==='th'||q==='en'){lang=q;localStorage.setItem('lang',lang)}
render();
})();
