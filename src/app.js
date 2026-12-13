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
    <div class="sum-head"><div><h3>${t('sum_title')}</h3><p class="next" id="next-hint"></p></div><button type="button" class="sum-close" data-act="closesheet" aria-label="${t('close')}">×</button></div>
    <div class="sum-scroll">
      <div class="sum-box">
        <div><span>${t('sum_dates')}</span><b id="summary-dates">-</b></div>
        <div><span>${t('sum_nights')}</span><b id="summary-nights">-</b></div>
        <div><span>${t('f_guests')}</span><b id="summary-guests">-</b></div>
      </div>
      <h4>${t('f_room')}</h4><div id="selected-room-display" class="sl"></div>
      <h4>${t('sum_tours')}</h4><div id="selected-tours-display" class="sl"></div>
      <h4>${t('sum_transfers')}</h4><div id="selected-transfers-display" class="sl"></div>
      <p class="meta">${t('sum_note')}</p>
    </div>
    <div class="sum-foot">
      <div class="tot">
        <div><span>${t('sub_room')}</span><b id="subtotal-room">฿0</b></div>
        <div><span>${t('sub_tours')}</span><b id="subtotal-tours">฿0</b></div>
        <div><span>${t('sub_transfers')}</span><b id="subtotal-transfers">฿0</b></div>
        <div class="gt"><span>${t('grand')}<small>${t('thb')}</small></span><b id="grand-total">฿0</b></div>
        <p class="meta" id="req-note"></p>
      </div>
      ${page==='booking'?`<a class="btn big" href="#bf">${t('fill_form')}</a>`:`<button type="button" class="btn big" data-act="openreq">${t('req_booking')}</button>`}
      <p class="meta mini">${t('price_diff_note')}</p>
    </div>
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
const PH_SLUG=()=>{const x=(D.transfers||[]).find(y=>y.pricing&&y.pricing.options_from);return x?x.slug:''};
function refreshSelBtns(){
  const ps=PH_SLUG();
  document.querySelectorAll('[data-trow]').forEach(b=>{
    const e=B.transfers[ps],on=!!e&&String(e.opt)===b.dataset.trow;
    b.classList.toggle('on',on);b.textContent=on?t('selected_short'):t('add_trip');
  });
  document.querySelectorAll('.card select[data-act=topt]').forEach(sel=>{const e=B.transfers[sel.dataset.slug];sel.value=e&&e.opt!=null?String(e.opt):''});
  document.querySelectorAll('[data-sel]').forEach(b=>{
    const on=isSel(b.dataset.sel,b.dataset.slug);
    b.classList.toggle('on',on);
    b.textContent=on?t('selected'):(b.dataset.sel==='rooms'?t('select_room'):t('add_trip'));
  });
}
function updateSummary(){
  const c=calc(),$=id=>document.getElementById(id);
  const bb=document.getElementById('bar');if(bb)document.documentElement.style.setProperty('--bar-h',bb.offsetHeight+'px');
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
  const nh=$('next-hint');if(nh){nh.textContent=!(B.checkin&&B.checkout)?t('hint_dates'):!B.room?t('hint_room'):t('hint_ready');nh.className='next'+(B.checkin&&B.checkout&&B.room?' ok':'')}
  // room
  let h='';
  if(c.room){
    const it=c.room.it;
    const sub=c.room.cost!=null?c.room.detail:(c.room.season?(nights()?t('no_rate_dates'):t('choose_dates'))+'<br>'+esc(c.room.season):t('on_request'));
    h='<div class="si"><div class="sh"><b>'+esc(L(it.name))+'</b><span class="sc">'+(c.room.cost!=null?baht(c.room.cost):'<i>'+t('on_request')+'</i>')+xBtn('rooms',it.slug)+'</span></div><small>'+sub+'</small>'+(it.guests&&B.guests>it.guests?'<small class="warn">'+t('cap_warn').replace('{n}',it.guests)+'</small>':'')+'</div>';
  }else h='<p class="empty">'+t('none_room')+(page!=='rooms'?' <a href="rooms.html">'+t('browse_rooms')+'</a>':'')+'</p>';
  $('selected-room-display').innerHTML=h;
  // tours
  $('selected-tours-display').innerHTML=c.tours.length?c.tours.map(({it,e,r})=>{
    const roles=it.pricing&&it.pricing.roles?Object.keys(it.pricing.roles):['person'];
    return '<div class="si"><div class="sh"><b>'+esc(L(it.name))+'</b><span class="sc">'+(r?baht(r.cost):'<i>'+t('on_request')+'</i>')+xBtn('tours',it.slug)+'</span></div>'
     +'<div class="sts">'+roles.map(k=>stepper('tours',it.slug,k,e.c[k]||0,t('role_'+k))).join('')+'</div>'
     +'<small>'+(r?(r.parts.join(' + ')||'-'):t('on_request'))+'</small></div>';
  }).join(''):'<p class="empty">'+t('none_tours')+(page!=='tours'?' <a href="tours.html">'+t('browse_tours')+'</a>':'')+'</p>';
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
  }).join(''):'<p class="empty">'+t('none_transfers')+(page!=='transfers'?' <a href="transfers.html">'+t('browse_transfers')+'</a>':'')+'</p>';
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
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeReq();sheet(false)}});
window.addEventListener('resize',()=>{const bb=document.getElementById('bar');if(bb)document.documentElement.style.setProperty('--bar-h',bb.offsetHeight+'px')});
document.addEventListener('click',e=>{
  if(e.target.id==='reqmodal'){closeReq();return}
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.req!=null){
    if(b.dataset.req&&b.dataset.slug)addItem(b.dataset.req,b.dataset.slug);
    updateSummary();
    if(page==='booking'){const f=document.getElementById('bf');if(f)f.scrollIntoView({behavior:'smooth',block:'start'});return}
    sheet(false);openReq();return;
  }
  if(b.dataset.act==='openreq'){sheet(false);openReq();return}
  if(b.dataset.act==='closereq'){closeReq();return}
  if(b.dataset.act==='sheet'){sheet(true);return}
  if(b.dataset.act==='closesheet'){sheet(false);return}
  if(b.dataset.trow!=null){
    const ps=PH_SLUG();if(!ps)return;
    const cur=B.transfers[ps];
    if(cur&&String(cur.opt)===b.dataset.trow)removeItem('transfers',ps);
    else{addItem('transfers',ps);B.transfers[ps].opt=b.dataset.trow;saveB()}
    updateSummary();return;
  }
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
  }else if(el.dataset&&el.dataset.act==='topt'){if(!B.transfers[el.dataset.slug]){if(!el.value)return;addItem('transfers',el.dataset.slug)}B.transfers[el.dataset.slug].opt=el.value;saveB();updateSummary()}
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
function destSelect(it){
  const rows=transferRows(it);
  return `<label class="dsel">${t('choose_dest')}<select data-act="topt" data-slug="${esc(it.slug)}"><option value="">${t('choose')}</option>${rows.map((x,i)=>`<option value="${i}">${esc(L(x.dest))} · ${baht(x.price)} / ${t('per_person')}</option>`).join('')}</select></label>`;
}
function card(it,type,opts={}){
  const f=L(it.features)||[];
  const more=opts.details?`<a class="lnk" href="tours.html?id=${encodeURIComponent(it.slug)}">${t('details')} →</a>`:'';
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
    ${type==='transfers'&&transferRows(it)?destSelect(it):''}
    <div class="acts"><button type="button" class="btn sel" data-sel="${type}" data-slug="${it.slug}"></button>${more}</div>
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
 <nav>${nav.map(([p,k])=>`<a href="${p}.html" class="${p===page?'act':''}">${t(k)}</a>`).join('')}<button type="button" class="btn" data-req>${t('nav_book')}</button></nav>
 <button id="lang" class="lang" aria-label="language">${t('switch')}</button></header>`;
}
function footer(){
  const wa=waLinks();
  return `<footer class="ft"><div><b>Khaosok River Hills Resort</b><br>${t('address')}</div>
 <div><b>${t('contact')}</b><br>
 ${wa?`${t('whatsapp')}: ${wa}<br>`:''}
 ${S.phone&&!waList.length?`${t('phone')}: ${esc(S.phone)}<br>`:''}
 ${S.line_id?`${t('line')}: ${esc(S.line_id)}<br>`:''}
 ${S.email?`${t('email')}: <a href="mailto:${esc(S.email)}">${esc(S.email)}</a>`:''}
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
        <p class="acts"><button type="button" class="btn sel big" data-sel="tours" data-slug="${it.slug}"></button><button type="button" class="btn big" data-req="tours" data-slug="${it.slug}">${t('request')}</button></p>
      </div>
    </article>
    ${policyBlock()}
    ${note()}
  </section>`;
}

function toursHome(){
  const featured=(D.tours||[]).filter(x=>['01-village-tour-khaosok','04-full-day-lake-diamond-cave','18-night-safari'].includes(x.slug));
  return `<section class="hero"><div class="hi"><h1>${t('hero_title')}</h1><p>${t('hero_sub')}</p>
    <button type="button" class="btn big" data-req>${t('hero_cta')}</button> <a class="btn ghost big" href="rooms.html">${t('hero_rooms')}</a></div></section>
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
  const gs=groups(D.tours);
  const chips=gs.length>1?`<nav class="chips" aria-label="${t('tours_title')}">${gs.map((g,i)=>`<a href="#cat-${i}">${esc(g.name)} <span>${g.items.length}</span></a>`).join('')}</nav>`:'';
  const blocks=gs.map((g,i)=>`<h2 class="cat-h" id="cat-${i}">${esc(g.name||t('tours_title'))}</h2>${grid('tours',g.items,{details:true})}`).join('');
  return `<section class="wrap"><h1>${t('tours_title')}</h1>${note()}${chips}${blocks}${policyBlock()}</section>`;
}

function transfersPage(){
  const ph=Tport.shared_phuket||{};
  const rows=(ph.rows||[]).map((r,i)=>`<tr><td>${esc(L(r.dest))}</td><td>฿${Number(r.price).toLocaleString()} / ${lang==='th'?'ท่าน':'person'}</td><td class="ta"><button type="button" class="btn sel mini" data-trow="${i}"></button></td></tr>`).join('');
  const mb=Tport.minibus||{}, pv=Tport.private_van||{}, oth=Tport.shared_other||{};
  return `<section class="wrap"><h1>${t('transfers_title')}</h1>${note()}
    <div class="block" id="shared-phuket">
      <h2>${esc(L(ph.title)||t('transport_shared'))}</h2>
      ${ph.times?`<p class="meta">${esc(L(ph.times))}</p>`:''}
      ${rows?`<table class="tbl"><thead><tr><th>${t('dest')}</th><th>${t('fare')}</th><th></th></tr></thead><tbody>${rows}</tbody></table>`:''}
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
function requestFormHtml(id){
  const waBtns=waList.map(w=>`<button type="button" class="btn wa big" data-wa="${esc(w.url)}">${t('send_wa')}${waList.length>1?' · '+esc(w.label):''}</button>`).join('');
  const em=S.email?`<button type="button" data-em class="btn em big">✉ ${t('send_email')}</button>`:'';
  const ln=S.line_url?`<button type="button" data-ln class="btn line big">LINE · ${t('send_line')}</button>`:'';
  return `<form id="${id}" class="rq"><div class="two">
    <label>${t('f_name')}<input name="name" required autocomplete="name"></label><label>${t('f_phone')}<input name="phone" type="tel" autocomplete="tel"></label>
    <label class="span">${t('f_note')}<textarea name="note" rows="2"></textarea></label></div>
    <div class="acts">${waBtns}${em}${ln}</div>
    <p class="meta">${t('copy_hint')}</p><p class="meta msg"></p></form>`;
}
function bookingPage(){
  return `<section class="wrap bk"><div class="panel"><h1>${t('book_title')}</h1><p>${t('book_sub')}</p>
    <div class="recap" id="bk-recap"></div>
    <p class="meta bk-hint">${t('bk_hint')} <a href="rooms.html">${t('nav_rooms')}</a> · <a href="tours.html">${t('nav_tours')}</a> · <a href="transfers.html">${t('nav_transfers')}</a></p>
    ${requestFormHtml('bf')}${note()}</div>
    ${policyBlock()}
  </section>`;
}
function modalHtml(){
  return `<div id="reqmodal" class="modal" role="dialog" aria-modal="true" aria-label="${t('req_title')}"><div class="modal-box">
    <button type="button" class="sum-close show" data-act="closereq" aria-label="${t('close')}">×</button>
    <h2>${t('req_title')}</h2><p class="meta">${t('req_sub')}</p>
    <div class="recap" id="rq-recap"></div>
    ${requestFormHtml('rf')}</div></div>`;
}
function mailSubject(f){
  const nm=(f.elements.name?f.elements.name.value:'').trim();
  const dates=B.checkin&&B.checkout?fmtDate(B.checkin)+' - '+fmtDate(B.checkout):(B.checkin?fmtDate(B.checkin):'');
  return [t('mail_subject'),nm,dates].filter(Boolean).join(' - ');
}
function mailtoFor(f){
  const body=summaryText(f).replace(/\r?\n/g,'\r\n');
  return 'mailto:'+S.email+'?subject='+encodeURIComponent(mailSubject(f))+'&body='+encodeURIComponent(body);
}
function bindRequestForm(f){
  const msg=f.querySelector('.msg'),copy=s=>navigator.clipboard?navigator.clipboard.writeText(s):Promise.reject();
  f.querySelectorAll('[data-wa]').forEach(b=>b.onclick=()=>{
    if(!f.reportValidity())return;
    const s=summaryText(f),url=b.dataset.wa;
    const go=()=>window.open(url+(url.includes('?')?'&':'?')+'text='+encodeURIComponent(s),'_blank');
    copy(s).then(()=>{msg.textContent=t('copied');go()}).catch(()=>go());
  });
  const em=f.querySelector('[data-em]');
  if(em)em.onclick=()=>{if(!f.reportValidity())return;location.href=mailtoFor(f)};
  const ln=f.querySelector('[data-ln]');
  if(ln)ln.onclick=()=>{const s=summaryText(f);copy(s).then(()=>{msg.textContent=t('copied')}).catch(()=>{});window.open(S.line_url,'_blank')};
}
function recapHtml(){
  const c=calc();
  return `<div><span>${t('grand')}</span><b>${baht(c.grand)}</b></div>${(!B.checkin||!B.checkout)?`<p class="warn">${t('recap_dates')}</p>`:''}${!c.room?`<p class="warn">${t('recap_room')}</p>`:''}`;
}
function openReq(){
  const m=document.getElementById('reqmodal');if(!m)return;
  const c=calc();
  document.getElementById('rq-recap').innerHTML=recapHtml();
  m.classList.add('open');document.body.classList.add('modal-open');
  const n=m.querySelector('input[name=name]');if(n)setTimeout(()=>n.focus(),50);
}
function closeReq(){const m=document.getElementById('reqmodal');if(m)m.classList.remove('open');document.body.classList.remove('modal-open')}
const sheet=on=>document.body.classList.toggle('sheet',on);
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
  document.body.insertAdjacentHTML('beforeend',`<div id="mbar" class="mbar"><div><small>${t('grand')}</small><b id="mobile-grand-total">฿0</b></div><button type="button" class="btn" data-act="sheet">${t('review_request')}</button></div>`);
  const om=document.getElementById('reqmodal');if(om)om.remove();
  document.body.insertAdjacentHTML('beforeend',modalHtml());
  document.body.classList.remove('sheet','modal-open');
  document.getElementById('main').innerHTML=views[page]();
  document.getElementById('footer').innerHTML=footer();
  updateSummary();
  const bkr=document.getElementById('bk-recap');if(bkr)bkr.innerHTML=recapHtml();
  document.getElementById('lang').onclick=()=>{lang=lang==='en'?'th':'en';localStorage.setItem('lang',lang);render()};
  document.querySelectorAll('.gal .nx').forEach(b=>b.onclick=()=>{const im=[...b.parentNode.querySelectorAll('img')],i=im.findIndex(x=>x.classList.contains('on'));im[i].classList.remove('on');im[(i+1)%im.length].classList.add('on')});
  document.querySelectorAll('form.rq').forEach(bindRequestForm);
}
const q=new URLSearchParams(location.search).get('lang');if(q==='th'||q==='en'){lang=q;localStorage.setItem('lang',lang)}
render();
})();
