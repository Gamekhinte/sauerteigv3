'use strict';
const SB_URL='https://rsirxtxeiolsaultreuz.supabase.co';
const SB_KEY='sb_publishable_VYVOJ--pfOlhIES2swipGg_E33b0185';
const CONTACT=''; // Kontakt für die Datenschutzerklärung, z. B. 'name@example.com' (leer = Zeile wird nicht angezeigt)
const IMPRESSUM={name:'',addr:'',mail:CONTACT}; // Pflichtangaben nach § 5 DDG, vor dem Launch ausfüllen (Name, Straße, PLZ Ort)
const BUILD='37';
const $=id=>document.getElementById(id);
const LS={get:(k,d)=>{try{const v=localStorage.getItem(k);return v===null?d:JSON.parse(v)}catch{return d}},set:(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del:k=>{try{localStorage.removeItem(k)}catch{}}};
const ICON=n=>`<svg class="ic"><use href="#i-${n}"/></svg>`;
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
let ueb=false; // läuft gerade der Übungsplan aus dem Tutorial?
{const u=LS.get('sb_ueb',null);if(u){if(u.plan)LS.set('sb_plan',u.plan);else LS.del('sb_plan');LS.del('sb_ueb')}} // Tutorial wurde mittendrin geschlossen: echten Plan zurückholen
const NUR_HIER=['sb_key','sb_breads','sb_dev','sb_konto','sb_wartet','sb_first','sb_ueb','sb_hallo']; // gehört nicht in Export und Import
let breads=[],plan=LS.get('sb_plan',null),chat=LS.get('sb_chat',[]),pend=null;
const ALLDAYS=[0,1,2,3,4,5,6];
let quiet=LS.get('sb_quiet',null); // {on, wins:[{from,to,days}]}, bis zu 3 Zeitfenster
if(!quiet)quiet={on:false,wins:[{from:'18:00',to:'06:00',days:ALLDAYS}]};
else if(!quiet.wins)quiet={on:quiet.on,wins:[{from:quiet.from||'18:00',to:quiet.to||'06:00',days:ALLDAYS}]};
let units=LS.get('sb_units','metric'); // metric oder us
const US=()=>units==='us';
const tUnit=()=>US()?'°F':'°C';
const tShow=c=>US()?Math.round(c*9/5+32):Math.round(c);
const tStr=c=>tShow(c)+' '+tUnit();           // Temperatur für Texte
const tIn=v=>US()?(+v-32)*5/9:+v;             // Eingabe zurück nach °C
let ck={recipes:[],folders:[],...LS.get('sb_ck',{})};
ck.recipes.forEach(r=>{delete r.data;r.notes=r.notes||{ing:'',steps:''}}); // frühere, von Fremdseiten geladene Rezepttexte werden nicht mehr gespeichert
applyLang(); // statische Texte in der gewählten Sprache

/* ---------- Eigene Rückfragen statt Browser-Fenster ---------- */
// ask('Text') liefert true/false, mit {input:'Vorgabe'} den eingegebenen Text oder null
let askDone=null;
function ask(text,o={}){
  askDone?.(null);
  return new Promise(res=>{
    const back=document.activeElement,inp=o.input!==undefined;
    $('askT').textContent=text;$('askIn').hidden=!inp;$('askIn').value=o.input||'';
    $('askOk').textContent=o.ok||tr('OK');$('askOk').className='btn'+(o.danger?' danger':'');$('askNo').textContent=tr('Abbrechen');
    $('ask').hidden=false;
    setTimeout(()=>(inp?$('askIn'):o.danger?$('askNo'):$('askOk')).focus(),60); // erst nach dem Tastendruck, sonst bestätigt Enter die Frage gleich mit
    askDone=v=>{askDone=null;$('ask').hidden=true;back?.focus?.({preventScroll:true});res(inp?(v?$('askIn').value.trim():null):!!v)};
  });
}
document.querySelector('#ask form').onsubmit=e=>{e.preventDefault();askDone?.(true)};
$('askNo').onclick=()=>askDone?.(false);
$('ask').onclick=e=>{if(e.target===$('ask'))askDone?.(false)};
document.addEventListener('keydown',e=>{if(e.key==='Escape')askDone?.(false)});

/* ---------- Tabs ---------- */
const NAV=[...document.querySelectorAll('nav button')];
const SUB=['chat','pet','ck','set','jr','konto']; // liegen hinter „Mehr“
let curTab='bake';
function goTab(n,back){
  if(!back&&n!==curTab)try{history.pushState({tab:n},'')}catch{} // Zurück-Taste führt durch die Seiten statt aus der App
  curTab=n;if(n==='konto'&&typeof drawKonto==='function')drawKonto();const nb=SUB.includes(n)?'more':n;
  NAV.forEach(x=>x.classList.toggle('on',x.dataset.tab===nb));
  document.querySelectorAll('.tab').forEach(t=>t.classList.toggle('active',t.id==='tab-'+n));
  window.scrollTo(0,0);
}
NAV.forEach(b=>b.onclick=()=>{if(b.dataset.tab!==curTab)goTab(b.dataset.tab)});
document.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>goTab(b.dataset.go));
addEventListener('popstate',e=>{
  askDone?.(false);if(!$('vid').hidden)$('vClose').click();
  if(typeof closeTour==='function')closeTour();if(LS.get('sb_first',0)&&LEVEL)return firstDone();
  goTab(e.state?.tab||'bake',true);
});

/* ---------- Daten aus Supabase ---------- */
let breadsReady=false,breadTouched=false,calcTouched=false,timeTouched=false;
function useBreads(list){
  breads=[...list];EXTRA_BREADS.forEach(x=>{if(!breads.some(b=>b.slug===x.slug))breads.push(x)});
  syncCkBreads();fillSelects();if(!timeTouched)setMode(mode);render();
}
// Erst mit den gespeicherten Sorten zeichnen, dann im Hintergrund auffrischen: so hängt die App nie am Netz
async function loadBreads(){
  const cached=LS.get('sb_breads',[]);useBreads(cached);
  try{
    const ac=new AbortController(),to=setTimeout(()=>ac.abort(),10000);
    const r=await fetch(`${SB_URL}/rest/v1/breads?select=*,bread_steps(*)&order=sort_order`,{headers:{apikey:SB_KEY},signal:ac.signal});
    if(!r.ok)throw new Error(r.status);
    const list=await r.json();clearTimeout(to);
    list.forEach(b=>b.bread_steps.sort((a,c)=>a.position-c.position));
    breadsReady=true;
    if(JSON.stringify(list)!==JSON.stringify(cached)){LS.set('sb_breads',list);useBreads(list)}
  }catch(e){if(!cached.length)toast(tr('Ein paar Brotsorten fehlen noch. Sie erscheinen, sobald du Internet hast.'))}
  if(plan&&!pb()&&(breadsReady||plan.slug.startsWith('ck-'))){plan=null;LS.del('sb_plan');render();toast(tr('Das Rezept zu deinem Plan gibt es nicht mehr. Der Plan wurde beendet.'))}
}
addEventListener('online',()=>{if(!breadsReady)loadBreads()});
// Rezepte, die zu einer Brotsorte passen (Stichwörter im Rezepttitel)
const KW={glutenfrei:['glutenfrei'],weizen:['weizen','weißbrot','baguette'],dinkel:['dinkel'],roggen:['roggen','bauernbrot'],vollkorn:['vollkorn'],koerner:['körner','saaten','mehrkorn'],mischbrot:['mischbrot'],walnuss:['walnuss'],kartoffel:['kartoffel'],sonnenblumen:['sonnenblume'],ciabatta:['ciabatta'],baguette:['baguette'],broetchen:['brötchen','semmel'],focaccia:['focaccia']};
const match=b=>{const k=KW[b.slug]||[b.name.toLowerCase()];return ck.recipes.filter(r=>k.some(w=>r.title.toLowerCase().includes(w)))};
function fillSelects(){
  const own=breads.filter(b=>!b.raw),raws=breads.filter(b=>b.raw),sc=Object.fromEntries(own.map(b=>[b.slug,match(b).length]));
  const opts=[...own].sort((a,b)=>sc[b.slug]-sc[a.slug]).map(b=>`<option value="${esc(b.slug)}">${esc(td(b.name))}</option>`).join('');
  const optR=raws.length?`<optgroup label="${esc(tr('Meine Rezepte'))}">${raws.map(b=>`<option value="${esc(b.slug)}">${esc(b.name)}</option>`).join('')}</optgroup>`:'';
  [['bread',opts+optR],['cBread',opts]].forEach(([id,h])=>{const e=$(id),v=e.value;e.innerHTML=h;if(v&&(id==='bread'?breadTouched:calcTouched)&&getBread(v)&&(id==='bread'||!getBread(v).raw))e.value=v});
  showInfo();fillSetup();calc();
}
const getBread=s=>breads.find(b=>b.slug===s);
function showInfo(){
  const b=getBread($('bread').value);if(!b){$('breadInfo').textContent='';$('ckMatch').innerHTML='';return}
  $('amountRow').hidden=!!b.raw;$('scaleL').hidden=!b.raw;$('doughInfo').textContent='';
  if(b.raw){
    const n=b.raw.starterG,r=RATIOS[1],a=Math.max(1,Math.ceil(n/(1+2*r[0])));$('ckMatch').innerHTML='';
    $('breadInfo').textContent=tr('Eigenes Rezept, {0} Schritte. Die Dauer der Schritte wurde aus deinem Text abgelesen und kann abweichen.',b.bread_steps.length)
      +(n?' '+tr('Das Rezept braucht ca. {0} g Starter. Füttere dafür z. B. {1} g Anstellgut mit {2} Wasser und {3} Mehl ({4}).',n,a,fmt(a*r[0]),fmt(a*r[0]),rLbl(r)):'');
    return;
  }
  $('breadInfo').textContent=td(b.tagline)+'. '+allergyText(b);
  $('doughInfo').textContent=tr('Teig: {0} % Wasser, {1} % Starter, {2} % Salz (bezogen auf das Mehl).',b.hydration_pct,b.starter_pct,b.salt_pct)+' '+(fit(b)||'');
  const m=match(b).slice(0,3);
  $('ckMatch').innerHTML=m.length?`<p class="muted" style="margin:0 0 4px">${esc(tr('Aus deinen Rezepten:'))}</p>`+m.map(r=>`<a href="${esc(r.url)}" target="_blank" rel="noopener">${ICON('link')} ${esc(r.title)}</a>`).join(''):'';
}
$('bread').onchange=()=>{breadTouched=true;showInfo()};

/* ---------- Mengen ---------- */
const dec=x=>String(x).replace('.',LANG==='de'?',':'.');
const fmtG=g=>g<10?dec(g.toFixed(1))+' g':Math.round(g)+' g';
const fmt=g=>{if(!US())return fmtG(g);const oz=g/28.3495;return (oz>=16?dec(+(oz/16).toFixed(2))+' lb':dec(+oz.toFixed(oz<10?1:0))+' oz')+' ('+fmtG(g)+')'};
function ingredients(b,flour){
  const L=[];
  if(b.fl)b.fl.forEach(([n,s])=>L.push({n,g:flour*s}));
  else if(b.slug==='roggen'){L.push({n:'Roggenmehl 1150',g:flour*.7},{n:'Weizenmehl 550',g:flour*.3})}
  else L.push({n:{weizen:'Weizenmehl 550',dinkel:'Dinkelmehl 630',vollkorn:'Vollkornmehl (Weizen)',koerner:'Weizenmehl 550'}[b.slug]||'Mehl',g:flour});
  L.push({n:'Wasser (lauwarm)',g:flour*b.hydration_pct/100},{n:'Sauerteig-Starter (aktiv)',g:flour*b.starter_pct/100},{n:'Salz',g:flour*b.salt_pct/100});
  (b.extras||[]).forEach(e=>L.push({n:e.name,g:flour*e.pct/100}));
  return L;
}
const ingName=n=>n==='Sauerteig-Starter (aktiv)'&&pet.active?tr('Starter {0} (aktiv)',pet.name):td(n);
const ingHTML=L=>{const w=L.findIndex(i=>i.n==='Wasser (lauwarm)'),fl=w>0?L.slice(0,w).reduce((s,i)=>s+i.g,0):0;
  return L.map(i=>`<div><span>${esc(ingName(i.n))}</span><b>${fmt(i.g)}${LEVEL==='pro'&&fl?`<span class="bp">${dec(Math.round(i.g/fl*1000)/10)} %</span>`:''}</b></div>`).join('')};
const persons=n=>`${n} ${n==1?tr('Person'):tr('Personen')}`;

/* ---------- Rechner ---------- */
function calc(){
  const b=getBread($('cBread').value);if(!b){$('cResult').innerHTML='';return}
  const am=parseFloat($('cAmount').value),pe=parseFloat($('cPersons').value);let flour=0,head='';
  if(am>0){flour=am;head=tr('Für {0} Mehl:',fmt(am))}
  else if(pe>0){flour=pe*b.flour_per_person_g;head=tr('Für {0}:',persons(pe))}
  $('cResult').innerHTML=flour?`<p class="muted" style="margin:0">${esc(head)}</p>`+ingHTML(ingredients(b,flour)):`<p class="muted">${esc(tr('Gib Personen oder eine Menge ein.'))}</p>`;
}
[['cPersons','cAmount'],['cAmount','cPersons']].forEach(([a,b])=>$(a).addEventListener('input',()=>{if($(a).value)$(b).value='';calc()})); // es gilt immer nur eine Angabe
$('cBread').addEventListener('input',()=>{calcTouched=true;calc()});

/* ---------- Wasser-Guide: Wasseraufnahme je Mehlsorte (Richtwerte, Wasser auf 500 g Mehl) ---------- */
const FLOURS=[
  ['Weizen 405',275,310,55,62,'w'],['Weizen 550',300,350,60,70,'w'],['Weizen 1050',325,375,65,75,'w'],['Weizenvollkorn',350,425,70,85,'v'],
  ['Dinkel 630',290,340,58,68,'d'],['Dinkel 1050',310,365,62,73,'d'],['Dinkelvollkorn',350,400,70,80,'dv'],
  ['Roggen 1150',350,425,70,85,'r'],['Roggenvollkorn',400,475,80,95,'rv']];
const FTIP={
  w:'Weizen: elastisch und gut dehnbar. Verträgt bei guter Glutenentwicklung oft auch höhere Wassermengen.',
  v:'Vollkorn braucht meist mehr Wasser, weil Schalenbestandteile und Ballaststoffe zusätzlich Wasser binden.',
  d:'Dinkel: weich und dehnbar, aber empfindlicher. Das Klebergerüst leidet bei zu viel Wasser, daher lieber schrittweise zugeben.',
  dv:'Dinkel: weich und dehnbar, aber empfindlicher. Vollkorn braucht dazu mehr Wasser. Lieber schrittweise zugeben.',
  r:'Roggen: klebrig und pastös, bindet viel Wasser. Er hat kein elastisches Klebergerüst wie Weizen.',
  rv:'Roggen: klebrig und pastös, bindet viel Wasser. Vollkorn braucht noch mehr, und der Teig bleibt weich und streichfähig.'};
// Prüft, ob die Wassermenge einer Sorte (in % vom Mehl, wie in der Tabelle) zum Wasserbedarf ihrer Mehle passt
const FIDX={'Weizenmehl 550':1,'Dinkelmehl 630':4,'Vollkornmehl (Weizen)':3,'Roggenmehl 1150':7};
function fit(b){
  const L=ingredients(b,100),fl=L.filter(x=>x.n in FIDX);
  if(!fl.length||fl.reduce((s,x)=>s+x.g,0)<99)return null;
  let lo=0,hi=0;fl.forEach(x=>{const f=FLOURS[FIDX[x.n]];lo+=x.g/100*f[3];hi+=x.g/100*f[4]});
  const p=b.hydration_pct,a=Math.round(lo),z=Math.round(hi),name=fl.map(x=>td(x.n)).join(' + ');
  return p<lo-3?tr('Wasser-Check: {0} % Wasser, für {1} üblich sind {2} bis {3} %. Der Teig wird eher fest.',p,name,a,z)
    :p>hi+3?tr('Wasser-Check: {0} % Wasser, für {1} üblich sind {2} bis {3} %. Der Teig wird feucht. Lass beim Mischen 20 bis 30 g Wasser weg und gib sie nur zu, wenn nötig.',p,name,a,z)
    :tr('Wasser-Check: {0} % Wasser passen zu {1} (üblich {2} bis {3} %).',p,name,a,z);
}
function fillFlours(){const v=$('wFlour').value||1;$('wFlour').innerHTML=FLOURS.map((f,i)=>`<option value="${i}">${esc(tr(f[0]))}</option>`).join('');$('wFlour').value=v}
function waterGuide(){
  const f=FLOURS[+$('wFlour').value],m=parseFloat($('wAmount').value);
  if(!(m>0)){$('wResult').innerHTML='';$('wTip').textContent=tr('Gib die Mehlmenge ein.');return}
  const k=m/500;
  $('wResult').innerHTML=`<div><span>${esc(tr('Wasser'))}</span><b>${Math.round(f[1]*k)} ${tr('bis')} ${Math.round(f[2]*k)} g</b></div><div><span>${esc(tr('Hydration'))}</span><b>${f[3]} ${tr('bis')} ${f[4]} %</b></div><div><span>${esc(tr('Zurückhalten beim Mischen'))}</span><b>20 ${tr('bis')} 30 g</b></div>`;
  $('wTip').textContent=tr(FTIP[f[5]]);
}
['wFlour','wAmount'].forEach(id=>$(id).addEventListener('input',waterGuide));

/* ---------- Ruhezeit ---------- */
const toMin=s=>{const [h,m]=s.split(':');return +h*60+ +m};
// Schiebt einen Zeitpunkt aus der Ruhezeit auf deren Ende
// Ende des Ruhefensters, in dem t liegt (Fenster gelten an den gewählten Wochentagen, über Mitternacht zählt der Starttag), sonst null
function quietEnd(t){
  const d=new Date(t),m=d.getHours()*60+d.getMinutes(),dow=d.getDay();let best=null;
  for(const w of quiet.wins){
    const f=toMin(w.from),e=toMin(w.to),days=w.days||ALLDAYS;if(f===e)continue;
    let inside=false,next=false;
    if(f<e)inside=m>=f&&m<e&&days.includes(dow);
    else if(m>=f){inside=days.includes(dow);next=true}
    else if(m<e)inside=days.includes((dow+6)%7);
    if(!inside)continue;
    const r=new Date(t);r.setHours(Math.floor(e/60),e%60,0,0);if(next)r.setDate(r.getDate()+1);
    if(best===null||r.getTime()>best)best=r.getTime();
  }
  return best;
}
function adj(t){
  if(!quiet.on)return t;
  for(let k=0;k<12;k++){const e=quietEnd(t);if(e===null)return t;t=e}
  return t;
}
const saveQuiet=()=>{LS.set('sb_quiet',quiet);quietUI();render();preview()};
function quietUI(){
  $('quietState').textContent=quiet.on?quiet.wins.map(w=>tr('{0} bis {1}',w.from,w.to)).join(', '):tr('Aus');
  $('qOn').checked=quiet.on;$('qWins').style.opacity=quiet.on?1:.5;$('qAdd').hidden=quiet.wins.length>=3;
  const dn=ALLDAYS.map(i=>new Date(2024,0,7+i).toLocaleDateString(LOCALE(),{weekday:'short'}).slice(0,2)); // 7.1.2024 war ein Sonntag
  $('qWins').innerHTML=quiet.wins.map((w,i)=>`<div class="qw"><div class="row"><label>${esc(tr('Von'))}<input type="time" data-q="from" data-i="${i}" value="${w.from}"></label><label>${esc(tr('Bis'))}<input type="time" data-q="to" data-i="${i}" value="${w.to}"></label></div><div class="days">${[1,2,3,4,5,6,0].map(d=>`<button type="button" data-d="${d}" data-i="${i}" class="${w.days.includes(d)?'on':''}">${esc(dn[d])}</button>`).join('')}${quiet.wins.length>1?`<button type="button" class="rm" data-rm="${i}" aria-label="${esc(tr('Entfernen'))}">${ICON('trash')}</button>`:''}</div></div>`).join('');
  const W=$('qWins');
  W.querySelectorAll('input[data-q]').forEach(x=>x.onchange=()=>{if(x.value){quiet.wins[+x.dataset.i][x.dataset.q]=x.value;saveQuiet()}});
  W.querySelectorAll('button[data-d]').forEach(x=>x.onclick=()=>{const w=quiet.wins[+x.dataset.i],d=+x.dataset.d;w.days=w.days.includes(d)?(w.days.length>1?w.days.filter(y=>y!==d):w.days):[...w.days,d];saveQuiet()});
  W.querySelectorAll('button[data-rm]').forEach(x=>x.onclick=()=>{quiet.wins.splice(+x.dataset.rm,1);saveQuiet()});
}
$('qOn').addEventListener('change',()=>{quiet.on=$('qOn').checked;saveQuiet()});
$('qAdd').onclick=()=>{if(quiet.wins.length<3){quiet.wins.push({from:'12:00',to:'14:00',days:[...ALLDAYS]});saveQuiet()}};

/* ---------- Plan ---------- */
// Fütterungsverhältnisse: [Teile Mehl/Wasser je Teil Anstellgut, Peak von Std, Peak bis Std, Hinweis]
const RATIOS=[[1,3,6,'Schnelle Reifung. Sinnvoll, wenn du zeitnah backen möchtest oder die Aktivität deines Starters beobachten willst.'],
  [2,4,7,'Alltagsfütterung. Praktisch für regelmäßige Fütterungen und zum Auffrischen eines aktiven Starters.'],
  [3,5,8,'Ausgewogen: etwas längere Reifezeit bei kräftiger Aktivität.'],[4,6,9,'Längere Reifezeit mit viel frischem Futter.'],
  [5,7,10,'Längere Reifezeit. Sinnvoll, wenn du morgens fütterst und erst später backen möchtest.'],[6,8,11,'Lange Reifezeit, wenig Anstellgut im Verhältnis zum Futter.'],
  [10,8,14,'Sehr lange Reifezeit. Kann als Vorbereitung auf eine Kühlschrankpause sinnvoll sein.']];
const rLbl=r=>`1:${r[0]}:${r[0]}`;
const withOver=(b,o)=>o?{...b,bread_steps:b.bread_steps.map((s,i)=>o[i]!=null?{...s,minutes:o[i]}:s)}:b;
// Der Plan trägt sein Brot selbst mit: gelöschte oder geänderte Rezepte bringen ihn nicht durcheinander
const planBase=()=>plan?(plan.bread?.raw?plan.bread:getBread(plan.slug)||plan.bread||null):null;
const pb=()=>{const b=planBase();return b?withOver(b,plan.over):null};
const isBake=s=>s.bake||/^Backen/.test(s.title);
const bakeIdx=S=>S.findIndex(isBake);
const lastBake=S=>S.reduce((k,s,i)=>isBake(s)?i:k,-1);
// Zeitpunkt, zu dem das Ziel erreicht ist, wenn man bei Schritt from um start beginnt
const goalStop=(S,goal)=>{const bi=bakeIdx(S);return goal==='oven'&&bi>0?bi-1:goal==='out'&&bi>=0?lastBake(S):S.length-1};
function milestone(b,goal,from,start){
  const S=b.bread_steps,stop=goalStop(S,goal);let t=adj(start);
  for(let i=from;i<=stop;i++)t=stepEnd(S[i],t);
  return t;
}
// Spätester Start, damit das Ziel zur Zielzeit erreicht ist (Ruhezeit eingerechnet)
function startFor(b,goal,from,target){
  const S=b.bread_steps,stop=goalStop(S,goal);
  // milestone() wächst mit dem Start; also den spätesten Start per Halbierung suchen (auf die Minute genau)
  let lo=target-S.slice(from,stop+1).reduce((a,x)=>a+x.minutes,0)*6e4-14*864e5,hi=target;
  for(let k=0;k<45&&hi-lo>6e4;k++){const mid=Math.floor((lo+hi)/2);if(milestone(b,goal,from,mid)<=target)lo=mid;else hi=mid}
  return adj(lo);
}
const GOALS={oven:'Backbeginn im Ofen',out:'Brot kommt aus dem Ofen',eat:'Essfertig'};
const goalName=k=>tr(GOALS[k]);
let mode='start';
/* Gehzeiten an Raumtemperatur und Starter anpassen. Rezepte gelten bei ca. 22 °C; die Gärung verdoppelt ihr Tempo etwa alle 8 °C. */
let temp=LS.get('sb_temp',22);
const TREF=22;
const tempFactor=t=>Math.min(2.2,Math.max(.5,Math.pow(2,(TREF-t)/LS.get('sb_q',8))));
// Persönliche Starter-Geschwindigkeit aus den eingetragenen Peaks (1 = wie in der Tabelle). Erst mit mehreren Messungen voll wirksam.
function petSpeed(){
  const L=(pet.active&&pet.log||[]).slice(-8);if(!L.length)return 1;
  const xs=L.map(e=>{const r=RATIOS[e.r]||RATIOS[1];return e.h/tempFactor(e.t)/((r[1]+r[2])/2)}).sort((a,b)=>a-b);
  const med=xs[Math.floor(xs.length/2)];
  return Math.min(2,Math.max(.5,1+(med-1)*Math.min(1,L.length/3)));
}
// Schritte, deren Dauer von der Gärung abhängt (Kühlschrank-Gare über Nacht bleibt unverändert)
const scalable=s=>s.bake!==undefined?(!s.bake&&s.minutes>=20&&s.minutes<480&&/gehen lassen|aufgehen|ruhen|gare|rise|proof|ferment|rest/i.test(s.description))
  :/Teig ruhen lassen|Dehnen und Falten/.test(s.title)||(/Stückgare/.test(s.title)&&s.minutes<480);
// Angepasste Minuten je Schritt (nur Abweichungen). ratio: '' = Zeit aus dem Rezept
function overFor(b,ratio,tempC,fromIdx=0){
  const o={},f=tempFactor(tempC),sp=petSpeed();
  b.bread_steps.forEach((s,i)=>{
    if(i<fromIdx)return;let m=s.minutes;
    if(/Starter füttern/.test(s.title)){if(ratio!==''&&ratio!=null)m=(RATIOS[ratio][1]+RATIOS[ratio][2])/2*60;m=m*f*sp}
    else if(scalable(s))m=m*f*Math.sqrt(sp);
    else return;
    m=Math.max(5,Math.round(m/5)*5);if(m!==s.minutes)o[i]=m;
  });
  return Object.keys(o).length?o:null;
}
function tempNote(){
  const f=tempFactor(temp),sp=petSpeed(),p=Math.round((f*sp-1)*100);
  return (Math.abs(p)<3?tr('Wie im Rezept (gilt für ca. {0}).',tStr(TREF)):p>0?tr('Bei {0} dauern die Gehzeiten etwa {1} % länger als im Rezept.',tStr(temp),p):tr('Bei {0} dauern die Gehzeiten etwa {1} % kürzer als im Rezept.',tStr(temp),-p))
    +(sp!==1?' '+tr('Dein Starter ist dabei eingerechnet.'):'');
}
function setTemp(v,el){
  v=v===''?NaN:Math.round(tIn(v));
  if(!(v>=5&&v<=40)){if(el){el.value=tShow(temp);toast(tr('Bitte eine Temperatur zwischen {0} und {1} eingeben.',tStr(5),tStr(40)))}return}
  temp=v;LS.set('sb_temp',v);
  document.querySelectorAll('.tempIn').forEach(i=>{if(document.activeElement!==i)i.value=tShow(v)});
  document.querySelectorAll('.tempNote').forEach(e=>e.textContent=tempNote());stateUI();
  if(plan&&pb()){const keep=Object.fromEntries(Object.entries(plan.over||{}).filter(([i])=>+i<=plan.idx)),fut=overFor(planBase(),'',v,plan.idx+1);plan.temp=v;plan.over=Object.keys({...keep,...fut}).length?{...keep,...fut}:null;LS.set('sb_plan',plan);render()}
  preview();feedGuide();
}
document.querySelectorAll('.tempIn').forEach(i=>i.addEventListener('change',()=>setTemp(i.value,i)));
function tempLabels(){document.querySelectorAll('.tempLbl').forEach(e=>e.textContent=tr('Raumtemperatur')+' ('+tUnit()+')')}
const setupBread=()=>{const b=getBread($('bread').value);if(!b)return null;
  const from=+$('fromStep').value||0,ri=$('ratio').value,o=overFor(b,from===0?ri:'',temp);
  return {b:withOver(b,o),over:o,from,ratio:ri===''?null:+ri}};
const stateUI=()=>{$('fineState').textContent=$('tempState').textContent=tStr(temp)};
function preview(){
  const s=setupBread(),p=$('planPrev');$('earliest').hidden=true;$('planRes').classList.remove('warn');if(!s){p.textContent='';return}
  const raw=new Date($('start').value).getTime();if(!raw){p.textContent='';return}
  if(mode==='end'){
    const g=$('goal').value,st=startFor(s.b,g,s.from,raw);
    const no=st<Date.now()-6e4;$('earliest').hidden=!no;$('planRes').classList.toggle('warn',no);
    p.textContent=no?tr('Bis dahin reicht die Zeit nicht mehr. Frühestens möglich: {0} um {1}.',goalName(g),hhmm(milestone(s.b,g,s.from,Date.now())))
      :tr('Los geht es {0}.',hhmm(st));
  }else p.textContent=tr('In den Ofen {0}, essfertig {1}.',hhmm(milestone(s.b,'oven',s.from,raw)),hhmm(milestone(s.b,'eat',s.from,raw)));
}
function fillSetup(){
  const b=getBread($('bread').value);if(!b)return;
  const fs=$('fromStep'),old=fs.value;
  fs.innerHTML=b.bread_steps.map((s,i)=>`<option value="${i}">${i+1}. ${esc(td(s.title))}</option>`).join('');if(old&&+old<b.bread_steps.length)fs.value=old;
  const ro=$('ratio'),rv=ro.value;
  ro.innerHTML=`<option value="">${esc(tr('Wie im Rezept ({0})',dur(b.bread_steps[0].minutes)))}</option>`+RATIOS.map((r,i)=>`<option value="${i}">${rLbl(r)}, ${esc(tr('Peak nach {0} bis {1} Std',r[1],r[2]))}</option>`).join('');ro.value=rv;
  ro.parentElement.hidden=!/Starter füttern/.test(b.bread_steps[0].title)||+fs.value!==0;
  preview();
}
const localIso=t=>new Date(t-new Date(t).getTimezoneOffset()*6e4).toISOString().slice(0,16);
function modeLabels(){$('startLbl').textContent=mode==='end'?tr('Bis wann soll es fertig sein?'):tr('Wann startest du?')}
function setMode(m){
  mode=m;$('mStart').classList.toggle('on',m==='start');$('mEnd').classList.toggle('on',m==='end');
  $('goal').parentElement.hidden=m!=='end';modeLabels();
  const d=new Date();if(m==='end'){ // nächster machbarer Abend um 18 Uhr
    d.setHours(18,0,0,0);d.setDate(d.getDate()+1);
    const s=setupBread();if(s){const e=milestone(s.b,$('goal').value,s.from,Date.now());while(d.getTime()<e)d.setDate(d.getDate()+1)}
    $('start').value=localIso(d)}else $('start').value=localIso(Date.now());
  preview();
}
$('mStart').onclick=()=>{timeTouched=false;setMode('start')};$('mEnd').onclick=()=>{timeTouched=false;setMode('end')};
$('earliest').onclick=()=>{const s=setupBread();if(!s)return;const q=3e5; // mit etwas Luft, auf 5 Minuten gerundet
  $('start').value=localIso(Math.ceil((milestone(s.b,$('goal').value,s.from,Date.now()+9e5))/q)*q);timeTouched=true;preview()};
let amtMode='p'; // p: nach Personen, f: nach Mehl
function setAmt(m){amtMode=m;$('amtP').hidden=m!=='p';$('amtF').hidden=m!=='f';document.querySelectorAll('#amtSeg button').forEach(b=>b.classList.toggle('on',b.dataset.a===m));
  if(m==='f'&&!$('flourG').value){const b=getBread($('bread').value);$('flourG').value=Math.round((+$('persons').value||4)*(b?.flour_per_person_g||60))}}
document.querySelectorAll('#amtSeg button').forEach(b=>b.onclick=()=>setAmt(b.dataset.a));
document.querySelectorAll('[data-st]').forEach(b=>b.onclick=()=>{$('persons').value=Math.min(50,Math.max(1,(Math.round(+$('persons').value)||0)+ +b.dataset.st))});
['bread','fromStep','ratio','goal','start'].forEach(id=>$(id).addEventListener('change',()=>{if(id==='start')timeTouched=true;if(id==='bread'||id==='fromStep'){fillSetup();if(!timeTouched)setMode(mode)}else preview()}));
$('start').addEventListener('input',()=>{timeTouched=true;preview()});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!plan&&!timeTouched)setMode(mode)}); // App lag lange im Hintergrund: Zeit auffrischen
$('goal').value='eat';setMode('end'); // Einstieg: „Wann soll das Brot fertig sein?“
$('makePlan').onclick=()=>{
  const s=setupBread();if(!s)return;const b=getBread($('bread').value);
  const n=Math.round(+$('persons').value),fg=amtMode==='f'?Math.round(+$('flourG').value):0;
  if(!b.raw&&amtMode==='p'&&!(n>=1))return toast(tr('Bitte die Personenzahl eingeben.'));
  if(!b.raw&&amtMode==='f'&&!(fg>=50&&fg<=5000))return toast(tr('Bitte eine Mehlmenge zwischen 50 und 5000 g eingeben.'));
  const rawIn=new Date($('start').value).getTime()||Date.now(),goal=$('goal').value;let raw=rawIn,note='';
  if(mode==='end'){raw=startFor(s.b,goal,s.from,rawIn);if(raw<Date.now()){raw=Date.now();note=tr('Bis dahin reicht die Zeit nicht ganz: {0} erst um {1}.',goalName(goal),hhmm(milestone(s.b,goal,s.from,raw)))}}
  const st=adj(raw);
  plan={slug:b.slug,bread:b,from:s.from,persons:Math.min(n||1,50),flour:fg>=50?Math.min(fg,5000):0,scale:b.raw?Math.max(.1,Math.min(20,+$('scale').value||1)):1,starts:[...Array(s.from).fill(st),st],idx:s.from,fired:[],over:s.over,temp,ratio:s.ratio,goal:mode==='end'?{type:goal,t:rawIn}:null};
  LS.set('sb_plan',plan);timeTouched=false;$('remBox').open=!pushOn;render();scrollTo(0,0);
  if(note)toast(note);
  // Berechtigungen müssen per Tipp angefragt werden: jetzt Ton freischalten und ggf. Benachrichtigungen erfragen
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume()}catch{}
  if(!ueb&&'Notification' in window&&Notification.permission==='default')Notification.requestPermission().then(()=>{notifState();syncPush(true)});
  keepAwake();
  if(st!==raw)toast(tr('Start auf {0} verschoben (Ruhezeit).',hhmm(st)));
};
$('newBake').onclick=async()=>{
  if(!await ask(tr('Plan wirklich stoppen? Der Ablauf und alle Erinnerungen werden gelöscht.'),{ok:tr('Stoppen'),danger:true}))return;
  plan=null;LS.del('sb_plan');pushLast='';
  render();setMode(mode);scrollTo(0,0);toast(tr('Plan gestoppt und gelöscht.'));
  try{const r=await navigator.serviceWorker?.ready;(await r?.getNotifications())?.forEach(n=>n.close())}catch{} // Meldungen wegräumen, ohne den Stopp zu blockieren
};
const hhmm=t=>{const d=new Date(t),n=new Date(),same=d.toDateString()===n.toDateString();
  return (same?'':d.toLocaleDateString(LOCALE(),{weekday:'short'})+' ')+d.toLocaleTimeString(LOCALE(),{hour:'2-digit',minute:'2-digit'})};
const dur=m=>m>=60?`${Math.floor(m/60)} ${tr('Std')}${m%60?' '+m%60+' '+tr('Min'):''}`:`${m} ${tr('Min')}`;
const stepEnd=(s,st)=>adj(st+s.minutes*6e4);
function schedule(b){ // projizierte Startzeiten; sh[i]: wegen Ruhezeit verschoben
  const S=b.bread_steps,T=[],sh=[];
  for(let i=0;i<S.length;i++){
    if(i<plan.starts.length){T.push(plan.starts[i]);sh.push(false)}
    else{const e=T[i-1]+S[i-1].minutes*6e4,raw=i===plan.idx+1?Math.max(e,Date.now()):e,a=adj(raw);T.push(a);sh.push(a!==raw)}
  }
  return {T,sh};
}

/* ---------- Ofen: Temperatur, Einstellung und Dauer für jeden Backschritt ---------- */
const POT=['weizen','dinkel','koerner','vollkorn','roggen','mischbrot','walnuss','kartoffel','sonnenblumen']; // im Topf gebacken
const OVEN={ciabatta:{bake:{t:250,m:[20,25],how:'steam',core:96}},baguette:{bake:{t:250,m:[20,25],how:'steam',core:96}},
  broetchen:{bake:{t:240,m:[18,22],how:'steam'}},focaccia:{bake:{t:230,m:[20,25],how:'low'}}};
function ovenFor(b,s){
  if(!b||b.raw||!s)return null;const ti=s.title;
  const k=/vorheiz/i.test(ti)?'pre':/mit Deckel/i.test(ti)?'lid':/ohne Deckel/i.test(ti)?'open':/^Backen$/i.test(ti)?'bake':null;if(!k)return null;
  if(POT.includes(b.slug)){const rog=b.slug==='roggen',core=rog||b.slug==='vollkorn'?98:96;
    return ({pre:{t:250,m:[45,60],how:'pot'},lid:{t:250,m:rog?[30,35]:[20,25],how:'lowrack'},open:{t:220,m:rog?[10,15]:[15,25],core}})[k]||null}
  return (OVEN[b.slug]||{})[k]||null;
}
const ovenShort=o=>tr('{0} Ober-/Unterhitze',tStr(o.t));
function ovenHTML(o){
  const tips={pot:tr('Den Topf mit Deckel gleich mit aufheizen.'),lowrack:tr('Untere Schiene. Mit Deckel entsteht Dampf, also den Ofen nicht öffnen.'),
    steam:tr('Mit Dampf: eine Schale mit heißem Wasser auf den Ofenboden stellen und nach 10 Min den Dampf kurz ablassen.'),low:tr('Unteres Drittel, ohne Dampf.')};
  const L=[tr('Ober-/Unterhitze {0}, bei Umluft etwa {1}',tStr(o.t),tStr(o.t-20)),tr('Dauer ca. {0} bis {1} Min',o.m[0],o.m[1])];
  if(o.how)L.push(tips[o.how]);
  if(o.core)L.push(tr('Fertig, wenn die Kruste kräftig braun ist und der Boden beim Klopfen hohl klingt. Innen hat das Brot dann etwa {0}.',tStr(o.core)));
  return `<div class="oven"><b>${ICON('flame')} ${esc(tr('Ofen'))}</b>${L.map(x=>`<span>${esc(x)}</span>`).join('')}</div>`;
}
let overdue=false,lateMin=0;
function render(){
  const b=pb();
  $('setup').hidden=!!b;$('plan').hidden=$('stopRow').hidden=!b;
  keepAwake();notifState();syncPush();stateUI();
  if(!b)return;
  const flour=plan.flour||plan.persons*b.flour_per_person_g;
  $('planTitle').textContent=b.raw?b.name+(plan.scale&&plan.scale!==1?' ×'+dec(plan.scale):''):tr('{0} für {1}',td(b.name),plan.flour?fmt(plan.flour)+' '+tr('Mehl'):persons(plan.persons));
  $('planIngr').innerHTML=b.raw?b.raw.ingredients.map(l=>`<div><span>${esc(scaleLine(l,plan.scale||1))}</span></div>`).join(''):ingHTML(ingredients(b,flour));
  $('planFit').textContent=fit(b)||'';
  drawSteps(b);drawNow(b);tick();
}
const durTxt=(s,i)=>{const o=planBase().bread_steps[i];return tr('Dauer: {0}',dur(s.minutes))+(o&&o.minutes!==s.minutes?' '+tr('(Rezept: {0})',dur(o.minutes)):'')};
// Ablauf und voraussichtliches Ende. Ist der aktuelle Schritt überfällig, rückt alles Weitere nach hinten.
function drawSteps(b){
  const S=b.bread_steps,{T,sh}=schedule(b),g=plan.goal,cur=Math.max(stepEnd(S[plan.idx],plan.starts[plan.idx]),Date.now());
  const passed=g&&goalStop(S,g.type)<plan.idx,ty=g&&!passed?g.type:'eat',eta=milestone(b,ty,plan.idx+1,cur),cmp=g&&!passed,late=cmp&&eta>g.t+5*6e4;
  $('planEta').textContent=(cmp?tr('Ziel: {0} um {1}.',goalName(ty),hhmm(g.t))+' ':'')+tr('Voraussichtlich: {0} {1}.',goalName(ty),hhmm(eta))
    +(late?' '+tr('Das ist ca. {0} später als geplant.',dur(Math.round((eta-g.t)/6e4))):'')
    +(cmp&&eta<g.t-30*6e4?' '+tr('Das ist ca. {0} früher. Verlängere die Stückgare im Kühlschrank.',dur(Math.round((g.t-eta)/6e4))):'');
  $('steps').innerHTML=S.map((s,i)=>{
    const done=i<plan.idx,cur=i===plan.idx,ov=ovenFor(b,s);
    return `<li class="step${done?' done':cur?' cur':''}"${cur?' aria-current="step"':''}><span class="n">${done?ICON('check'):i+1}</span><span class="t">${esc(td(s.title))}${done?'':`<small>${esc(durTxt(s,i))}${ov&&!cur?', '+esc(ovenShort(ov)):''}</small>`}</span><span class="when">${done?'':cur?esc(tr('Jetzt')):(sh[i]?ICON('moon')+' ':'')+hhmm(T[i])}</span></li>`}).join('');
}
// Einmachglas: Der Teig steigt mit der Zeit bis zum Gummiring
const JAR=`<svg class="jar" viewBox="0 0 96 132" aria-hidden="true"><defs><clipPath id="jarc"><path d="M12 30h72a5 5 0 0 1 5 5v80a12 12 0 0 1-12 12H19a12 12 0 0 1-12-12V35a5 5 0 0 1 5-5z"/></clipPath></defs>
<g clip-path="url(#jarc)"><rect class="jg" width="96" height="132"/><g id="jarDough"><path class="jd" d="M-4 10Q20-3 48 1T100 8V140H-4z"/><circle class="jb" cx="24" cy="30" r="5"/><circle class="jb" cx="66" cy="22" r="3.5"/><circle class="jb" cx="50" cy="44" r="6"/><circle class="jb" cx="76" cy="52" r="4"/><circle class="jb" cx="30" cy="62" r="3.5"/></g></g>
<path class="jo" d="M12 30h72a5 5 0 0 1 5 5v80a12 12 0 0 1-12 12H19a12 12 0 0 1-12-12V35a5 5 0 0 1 5-5z"/><rect class="jr" x="4" y="46" width="88" height="6" rx="2"/><path class="jl" d="M14 14h68v12H14zM20 6h56v8H20z"/></svg>`;
function drawNow(b){
  const S=b.bread_steps,i=plan.idx,s=S[i],end=stepEnd(s,plan.starts[i]),late=end!==plan.starts[i]+s.minutes*6e4,ov=ovenFor(b,s),nx=S[i+1];
  overdue=end<Date.now();
  $('now').innerHTML=`<p class="nowno">${esc(tr('Schritt {0} von {1}',i+1,S.length))}</p><h2>${esc(td(s.title))}</h2>
<div class="jarrow">${JAR}<div class="clock"><span>${esc(overdue?tr('Fertig seit'):tr('Noch'))}</span><div class="count${overdue?' over':''}" id="count" role="timer" aria-live="off">--:--</div><span>${esc(overdue?tr('War um {0} fertig',hhmm(end)):tr('Fertig um {0}',hhmm(end)))}</span></div></div>
<p>${esc(td(s.description))}</p>${ov?ovenHTML(ov):''}${/Falten/.test(s.title)?`<p class="muted">${esc(tr('Erinnerung alle {0} Min',foldGap(s)))}</p>`:''}${late?`<p class="muted">${ICON('moon')} ${esc(tr('Wegen der Ruhezeit erst um {0}.',hhmm(end)))}</p>`:''}
<button class="btn main" id="doneBtn">${esc(nx?tr('Schritt erledigt'):tr('Fertig, guten Appetit'))}</button>${nx?`<p class="next">${esc(tr('Danach: {0}',td(nx.title)))}</p>`:''}${i>(plan.from||0)?`<button class="link" id="backBtn" type="button">${esc(tr('Einen Schritt zurück'))}</button>`:''}`;
  $('doneBtn').onclick=nextStep;if($('backBtn'))$('backBtn').onclick=prevStep;
}
function nextStep(){
  const b=pb();if(!b)return;const S=b.bread_steps;
  if(!ueb&&pet.active&&/Starter füttern/.test(S[plan.idx].title))feedPet(true); // Schritt erledigt = Starter gefüttert
  if(plan.idx>=S.length-1){jDraft={bread:b.name,temp:plan.temp??temp,hours:Math.round((Date.now()-plan.starts[0])/36e5*2)/2};LS.set('sb_jdraft',jDraft);plan=null;LS.del('sb_plan');setTimeout(()=>openJournal(jDraft),400);if(pet.active){pet.bakes++;addXp(50);drawPet()}render();setMode(mode);toast(pet.active?tr('Fertig! Lass es gut auskühlen. {0} bekommt +50 XP.',pet.name):tr('Fertig! Lass es gut auskühlen.'));return}
  plan.idx++;plan.starts[plan.idx]=Date.now();LS.set('sb_plan',plan);render();if(curTab==='bake')scrollTo(0,0);
}
// Verklickt? Der vorige Schritt läuft mit seiner alten Startzeit weiter
function prevStep(){
  if(!plan||plan.idx<=(plan.from||0))return;
  plan.starts.length=plan.idx;plan.idx--;
  const k=plan.idx+':';plan.fired=plan.fired.filter(x=>!x.startsWith((plan.idx+1)+':')&&!x.startsWith(k));
  events().forEach(e=>{if(e.t<=Date.now())plan.fired.push(e.k)}); // Vergangenes nicht noch einmal melden
  LS.set('sb_plan',plan);render();
}

/* ---------- Timer & Erinnerungen ---------- */
const foldGap=s=>Math.max(5,Math.round(s.minutes/4/5)*5); // 4 Faltrunden gleichmäßig über den Schritt verteilt
function eventsFor(b,i,st){ // Erinnerungen eines Schritts, der um st beginnt
  const s=b.bread_steps[i],nx=b.bread_steps[i+1],E=[];
  if(/Falten/.test(s.title))for(let n=1;n<=3;n++){const t=st+n*foldGap(s)*6e4;if(adj(t)===t)E.push({k:`${i}:f${n}`,t,title:tr('Dehnen und Falten'),body:tr('Runde {0} von 4: Teig einmal dehnen und falten.',n+1)})}
  const en=stepEnd(s,st),ov=ovenFor(b,nx);
  E.push({k:`${i}:end`,t:en,kind:'end',title:tr('{0}: fertig',td(s.title)),body:nx?tr('Weiter mit: {0}',td(nx.title))+(ov?', '+ovenShort(ov):''):tr('Dein Brot ist durch. Gut auskühlen lassen!')});
  // Nicht bestätigt? Nachfragen statt Meldungen zu Schritten, die noch gar nicht dran sind
  [20,60].forEach((m,n)=>{const t=en+m*6e4;if(adj(t)===t)E.push({k:`${i}:n${n+1}`,t,kind:'end',title:tr('{0} ist fertig',td(s.title)),body:tr('Tippe auf „Erledigt“, dann plane ich den nächsten Schritt.')})});
  return E;
}
function events(){const b=pb();return b?eventsFor(b,plan.idx,plan.starts[plan.idx]):[]}

// „Erledigt“ in der Mitteilung: Schritt abschließen, wenn er wirklich fertig ist
function doneFromNotif(tries=0){
  if(!plan)return;const b=pb();if(!b){if(tries<20)setTimeout(()=>doneFromNotif(tries+1),300);return}
  const s=b.bread_steps[plan.idx];
  if(stepEnd(s,plan.starts[plan.idx])>Date.now()+6e4)return toast(tr('„{0}“ läuft noch.',td(s.title)));
  const t=td(s.title);nextStep();toast(tr('„{0}“ erledigt.',t));
}
navigator.serviceWorker?.addEventListener('message',e=>{if(e.data&&e.data.type==='done')doneFromNotif()});
if(new URLSearchParams(location.search).get('done')){try{history.replaceState(null,'',location.pathname)}catch{}setTimeout(doneFromNotif,500)}

/* ---------- Push (auch bei geschlossener App, über Supabase) ---------- */
const PUSH=SB_URL+'/functions/v1/push-api';
let pushEp=null,pushOn=false,pushLast='',pushT;
const pushCall=body=>fetch(PUSH,{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},body:JSON.stringify(body)}).then(r=>r.json());
const b64=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4)),c=>c.charCodeAt(0));
async function ensurePush(){
  if(pushEp)return pushEp;
  if(!('serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window)||Notification.permission!=='granted')return null;
  try{
    const reg=await navigator.serviceWorker.ready;let sub=await reg.pushManager.getSubscription();
    if(!sub){const c=await pushCall({action:'config'});sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64(c.publicKey)})}
    const j=sub.toJSON(),r=await pushCall({action:'subscribe',endpoint:j.endpoint,keys:j.keys});
    if(!r.ok)throw new Error(r.error);
    pushEp=j.endpoint;pushOn=true;notifState();return pushEp;
  }catch(e){pushOn=false;return null}
}
// Schickt die Erinnerungen des aktuellen Schritts an den Server. Die nächsten folgen erst, wenn der Schritt erledigt ist,
// damit nie eine Meldung zu einem Schritt kommt, der noch gar nicht dran ist.
function syncPush(force){
  clearTimeout(pushT);if(ueb)return; // Übungsplan meldet sich nicht
  pushT=setTimeout(async()=>{
    if(ueb)return;const b=pb();
    if(!b&&!pushEp)return;
    const ep=await ensurePush();if(!ep)return;
    let jobs=[];
    if(b){const now=Date.now();eventsFor(b,plan.idx,plan.starts[plan.idx]).forEach(e=>{if(e.t>now)jobs.push({t:e.t,title:e.title,body:e.body,kind:e.kind||null})})}
    const sig=JSON.stringify(jobs);if(!force&&sig===pushLast)return;
    try{const r=await pushCall(jobs.length?{action:'schedule',endpoint:ep,jobs}:{action:'cancel',endpoint:ep});if(r.ok)pushLast=sig}catch{}
  },600);
}
function tick(){
  const b=pb();if(!b)return;
  const s=b.bread_steps[plan.idx],st=plan.starts[plan.idx],end=stepEnd(s,st),left=end-Date.now();
  if((left<0)!==overdue){drawNow(b);drawSteps(b)}
  else if(left<0&&Math.floor(-left/6e4)!==lateMin){lateMin=Math.floor(-left/6e4);drawSteps(b)}
  const c=$('count'),j=$('jarDough');
  if(c){const a=Math.abs(left)/1e3,H=Math.floor(a/3600),M=Math.floor(a%3600/60),S=Math.floor(a%60),p=n=>String(n).padStart(2,'0');
    c.textContent=(H?H+':':'')+p(M)+':'+p(S)}
  if(j){const f=Math.min(1,Math.max(0,(Date.now()-st)/Math.max(1,end-st)));j.setAttribute('transform',`translate(0 ${(98-f*52).toFixed(1)})`)}
  // War die App zu, ist evtl. mehreres fällig: nur das Neueste melden
  const due=events().filter(e=>e.t<=Date.now()&&!plan.fired.includes(e.k)).sort((x,y)=>x.t-y.t);
  if(due.length){plan.fired.push(...due.map(e=>e.k));LS.set('sb_plan',plan);const e=due[due.length-1];notify(e.title,e.body,e.kind)}
}
setInterval(tick,1000);document.addEventListener('visibilitychange',()=>!document.hidden&&tick());
let actx;
function beep(){ // kurzer Signalton, damit man es auch ohne Blick aufs Handy mitbekommt
  try{actx=actx||new (window.AudioContext||window.webkitAudioContext)();actx.resume();
    [0,.25,.5].forEach(d=>{const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;g.gain.value=.2;o.connect(g);g.connect(actx.destination);o.start(actx.currentTime+d);o.stop(actx.currentTime+d+.15)})}catch{}
}
let wl;
async function keepAwake(){ // Bildschirm anlassen, solange ein Plan läuft und die App sichtbar ist
  try{if(plan&&!document.hidden&&navigator.wakeLock&&!wl){wl=await navigator.wakeLock.request('screen');wl.onrelease=()=>wl=null}
    else if(!plan&&wl){wl.release();wl=null}}catch{}
}
document.addEventListener('visibilitychange',keepAwake);
function notifState(){
  const txt=!('Notification' in window)?tr('Dieses Gerät unterstützt keine Browser-Benachrichtigungen. Auf dem iPhone zuerst „Zum Home-Bildschirm“ wählen.')
    :Notification.permission==='granted'?(pushOn?tr('Benachrichtigungen sind aktiv, auch bei geschlossener App (Push).'):tr('Benachrichtigungen sind aktiv, solange die App offen ist. Push im Hintergrund wird eingerichtet …'))
    :Notification.permission==='denied'?tr('Benachrichtigungen sind blockiert. Erlaube sie in den Browser- oder Handy-Einstellungen für diese Seite.'):tr('Noch nicht aktiviert.');
  document.querySelectorAll('[data-notif]').forEach(n=>n.textContent=txt);
  const on='Notification' in window&&Notification.permission==='granted';
  $('remState').textContent=on?tr('An'):tr('Aus');['notifBtn','notifBtn2'].forEach(i=>$(i).textContent=on?tr('Testen'):tr('Aktivieren'));
}
function notify(title,body,kind){
  toast(`${title}: ${body}`,12000);navigator.vibrate&&navigator.vibrate([300,150,300,150,300]);beep();
  if('Notification' in window&&Notification.permission==='granted'){
    const o={body,icon:'icon-192.png',badge:'badge-96.png',tag:'step',renotify:true,requireInteraction:true,vibrate:[300,150,300,150,300],data:{kind:kind||null}};
    if(kind==='end')o.actions=[{action:'done',title:tr('Erledigt')}];
    navigator.serviceWorker?.ready.then(r=>r.showNotification(title,o)).catch(()=>{try{new Notification(title,o)}catch{}});
  }
}
let bt;function toast(m,ms){const e=$('banner');e.textContent=m;e.hidden=false;clearTimeout(bt);bt=setTimeout(()=>e.hidden=true,ms||Math.max(4500,m.length*75));e.onclick=()=>e.hidden=true}
async function enableNotif(){
  if(!('Notification' in window))return toast(tr('Dieses Gerät unterstützt keine Benachrichtigungen im Browser. Auf dem iPhone zuerst „Zum Home-Bildschirm“ wählen.'));
  const p=await Notification.requestPermission();notifState();toast(p==='granted'?tr('Benachrichtigungen sind aktiv.'):tr('Benachrichtigungen wurden nicht erlaubt.'));
  if(p==='granted'){notify(tr('Test'),tr('So melde ich mich, wenn ein Schritt ansteht.'));syncPush(true)}
}
$('notifBtn').onclick=enableNotif;$('notifBtn2').onclick=enableNotif;
$('icsBtn').onclick=()=>{
  const b=pb();if(!b)return;const {T}=schedule(b),z=t=>new Date(t).toISOString().replace(/[-:]|\.\d+/g,'');
  const esc2=t=>t.replace(/\\/g,'\\\\').replace(/;/g,'\\;').replace(/,/g,'\\,');
  let o='BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//LilDough//DE\r\n';
  b.bread_steps.forEach((s,i)=>{if(i<plan.idx)return;o+=`BEGIN:VEVENT\r\nUID:${plan.starts[0]}-${i}@lildough\r\nDTSTAMP:${z(Date.now())}\r\nDTSTART:${z(T[i])}\r\nDTEND:${z(T[i]+Math.max(s.minutes,5)*6e4)}\r\nSUMMARY:${esc2(td(s.title))}\r\nDESCRIPTION:${esc2(td(s.description))}\r\nBEGIN:VALARM\r\nACTION:DISPLAY\r\nDESCRIPTION:${esc2(td(s.title))}\r\nTRIGGER:PT0M\r\nEND:VALARM\r\nEND:VEVENT\r\n`});
  o+='END:VCALENDAR\r\n';
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([o],{type:'text/calendar'}));a.download='lildough.ics';a.click();
};

/* ---------- Rezepte: Links, Ordner und eigene Notizen ---------- */
let ckFilter='all',ckOpen=-1;
// Foto einsetzen. Liegt es auf einem anderen Gerät, bleibt der Platz leer statt kaputt
const photoIn=(im,id)=>photoGet(id).then(d=>{if(d)im.src=d;else im.remove()}).catch(()=>im.remove());
const saveCk=()=>LS.set('sb_ck',ck);
// Erkennt einen Link (auch aus Teilen-Text) und leitet den Titel aus dem Text oder der Adresse ab
function parseLink(txt){
  const m=txt.match(/https?:\/\/[^\s]+/);if(!m)return null;
  let u;try{u=new URL(m[0])}catch{return null}
  if(u.protocol!=='https:'&&u.protocol!=='http:')return null;
  let title=txt.replace(m[0],'').split('\n').map(x=>x.trim()).find(Boolean)||'';
  title=title.replace(/^[^:]*:\s*/,'').replace(/^[„"“]+|[“”"]+$/g,'').slice(0,80); // alles vor dem ersten Doppelpunkt samt Doppelpunkt entfernen
  if(!title){try{title=decodeURIComponent((u.pathname.split('/').filter(Boolean).pop()||'').replace(/\.html?$/,'')).replace(/[-_]+/g,' ').trim()}catch{}}
  if(!title||/^\d+$/.test(title))title=u.hostname.replace(/^www\./,'');
  return {url:`${u.protocol}//${u.hostname}${u.pathname}`,title};
}
// Nimmt einen oder mehrere Links (oder Teilen-Text) auf und gibt die Zahl der neuen Rezepte zurück
function addRecipes(txt){
  const urls=[...txt.matchAll(/https?:\/\/[^\s]+/g)].map(m=>m[0]);let n=0,bad=0;
  (urls.length===1?[txt]:urls).forEach(t=>{
    const r=parseLink(t);if(!r){bad++;return}
    if(ck.recipes.some(x=>x.url===r.url)||ck.recipes.length>=50)return;
    ck.recipes.unshift({...r,f:ckFilter!=='all'&&ckFilter!=='none'?ckFilter:null,notes:{ing:'',steps:''}});n++;
  });
  if(n){ckOpen=-1;saveCk();drawCk();fillSelects()}
  return {n,bad};
}
function drawCk(){
  if(ckFilter!=='all'&&ckFilter!=='none'&&!ck.folders.some(f=>f.id===ckFilter))ckFilter='all';
  const cnt=id=>ck.recipes.filter(r=>id==='all'?true:id==='none'?!r.f:r.f===id).length;
  $('ckFolders').innerHTML=[['all',tr('Alle')],...ck.folders.map(f=>[f.id,f.name]),...(ck.folders.length?[['none',tr('Ohne Ordner')]]:[])]
    .map(([id,n])=>`<button class="${ckFilter===id?'on':''}" data-f="${esc(id)}">${ICON('folder')} ${esc(n)} (${cnt(id)})</button>`).join('')+`<button data-f="+">${ICON('plus')} ${esc(tr('Ordner'))}</button>`;
  $('ckFolders').querySelectorAll('button').forEach(b=>b.onclick=async()=>{
    if(b.dataset.f==='+'){const n=(await ask(tr('Name des neuen Ordners'),{input:'',ok:tr('Anlegen')})||'').slice(0,24);if(!n)return;const id='f'+Date.now().toString(36);ck.folders.push({id,name:n});ckFilter=id;saveCk()}
    else ckFilter=b.dataset.f;
    ckOpen=-1;drawCk();
  });
  const real=ckFilter!=='all'&&ckFilter!=='none';$('ckFolderTools').hidden=!real;
  const opts=sel=>`<option value="">${esc(tr('Ohne Ordner'))}</option>`+ck.folders.map(f=>`<option value="${esc(f.id)}"${sel===f.id?' selected':''}>${esc(f.name)}</option>`).join('');
  const rows=ck.recipes.map((r,i)=>[r,i]).filter(([r])=>ckFilter==='all'||(ckFilter==='none'?!r.f:r.f===ckFilter));
  const panel=(r,i)=>ckOpen!==i?'':`<div class="rn">${r.own?`<label>${esc(tr('Name'))}<input data-nt="${i}" maxlength="80" value="${esc(r.title)}" autocomplete="off"></label>`:''}<p class="lbl">${esc(tr('Foto'))}</p><div class="row" style="margin-bottom:12px"><button class="btn ghost ib" data-cam="${i}">${ICON('cam')} ${esc(tr('Kamera'))}</button><button class="btn ghost ib" data-gal="${i}">${ICON('image')} ${esc(tr('Galerie'))}</button></div><label>${esc(tr('Zutaten (eine pro Zeile)'))}<span class="micwrap"><textarea data-ni="${i}" rows="4">${esc(r.notes.ing)}</textarea><button type="button" class="mic" data-mic aria-label="${esc(tr('Diktieren'))}">${ICON('mic')}</button></span></label><label>${esc(tr('Schritte (eine pro Zeile, Zeiten wie „30 Min“ werden erkannt)'))}<span class="micwrap"><textarea data-ns="${i}" rows="6">${esc(r.notes.steps)}</textarea><button type="button" class="mic" data-mic aria-label="${esc(tr('Diktieren'))}">${ICON('mic')}</button></span></label><button class="btn" data-go="${i}">${ICON('play')} ${esc(tr('Plan aus Notizen'))}</button></div>`;
  $('ckList').innerHTML=rows.length?rows.map(([r,i])=>`<div class="rec"><div class="rh">${r.photo?`<img class="rthumb" alt="" data-rph="${esc(r.photo)}">`:''}<div class="rhb">${r.own?`<b class="rt">${esc(r.title)}</b>`:`<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.title)}</a>`}<div class="rs">${[1,2,3,4,5].map(n=>`<button type="button" data-rate="${i}" data-n="${n}" aria-label="${esc(tr('{0} Sterne',n))}">${star((r.rating||0)>=n)}</button>`).join('')}</div></div></div><div class="ra"><select data-mv="${i}" aria-label="${esc(tr('Ordner'))}">${opts(r.f)}</select><button class="go${ckOpen===i?' on':''}" data-note="${i}">${ICON('note')} ${esc(tr('Notizen'))}</button><button data-del="${i}" aria-label="${esc(tr('Entfernen'))}">${ICON('trash')}</button></div>${panel(r,i)}</div>`).join('')
    :`<p class="muted" style="margin:6px 0 0">${esc(ck.recipes.length?tr('In diesem Ordner ist noch nichts.'):tr('Noch keine Rezepte. Teile eines mit dieser App oder füge einen Link ein.'))}</p>`;
  const L=$('ckList');
  L.querySelectorAll('[data-mv]').forEach(s=>s.onchange=()=>{ck.recipes[+s.dataset.mv].f=s.value||null;saveCk();drawCk()});
  L.querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{const rr=ck.recipes[+b.dataset.del];if(!rr||!await ask(tr('„{0}“ wirklich löschen?',rr.title),{ok:tr('Löschen'),danger:true}))return;if(rr.photo)photoDel(rr.photo).catch(()=>{});ck.recipes=ck.recipes.filter(x=>x!==rr);ckOpen=-1;saveCk();syncCkBreads();drawCk();fillSelects()});
  L.querySelectorAll('[data-note]').forEach(b=>b.onclick=()=>{ckOpen=ckOpen===+b.dataset.note?-1:+b.dataset.note;drawCk()});
  L.querySelectorAll('[data-ni]').forEach(t=>t.onchange=()=>{ck.recipes[+t.dataset.ni].notes.ing=t.value;saveCk();syncCkBreads()});
  L.querySelectorAll('[data-ns]').forEach(t=>t.onchange=()=>{ck.recipes[+t.dataset.ns].notes.steps=t.value;saveCk();syncCkBreads()});
  L.querySelectorAll('[data-go]').forEach(b=>b.onclick=()=>startRecipe(+b.dataset.go));
  L.querySelectorAll('[data-rate]').forEach(b=>b.onclick=()=>{const r=ck.recipes[+b.dataset.rate],n=+b.dataset.n;r.rating=(r.rating||0)===n?0:n;saveCk();drawCk()});
  L.querySelectorAll('[data-nt]').forEach(x=>x.onchange=()=>{const r=ck.recipes[+x.dataset.nt];r.title=x.value.trim().slice(0,80)||r.title;saveCk();syncCkBreads();drawCk();fillSelects()});
  L.querySelectorAll('[data-cam]').forEach(b=>b.onclick=()=>{rPhotoFor=+b.dataset.cam;$('rCam').click()});
  L.querySelectorAll('[data-gal]').forEach(b=>b.onclick=()=>{rPhotoFor=+b.dataset.gal;$('rPhoto').click()});
  L.querySelectorAll('img[data-rph]').forEach(im=>photoIn(im,im.dataset.rph));
}
// Eigene Rezepte (ohne Link) und Fotos zu jedem Rezept; Fotos liegen wie im Tagebuch in IndexedDB
let rPhotoFor=-1;
$('rPhoto').onchange=$('rCam').onchange=async e=>{const f=e.target.files[0];e.target.value='';const r=ck.recipes[rPhotoFor];if(!f||!r)return;
  try{const d=await shrink(f,900,.72),k=r.photo||('r'+Date.now().toString(36));await photoPut(k,d);r.photo=k;saveCk();drawCk();toast(tr('Foto gespeichert.'))}catch{toast(tr('Das Foto konnte nicht gespeichert werden.'))}};
$('ckOwn').onclick=async()=>{
  if(ck.recipes.length>=50)return toast(tr('Es passen höchstens 50 Rezepte in die Liste.'));
  const n=(await ask(tr('Wie heißt dein Rezept?'),{input:'',ok:tr('Anlegen')})||'').slice(0,80);if(!n)return;
  ck.recipes.unshift({url:'own:'+Date.now().toString(36),title:n,own:true,rating:0,f:ckFilter!=='all'&&ckFilter!=='none'?ckFilter:null,notes:{ing:'',steps:''}});
  ckOpen=0;saveCk();drawCk();toast(tr('Rezept angelegt. Trag Zutaten und Schritte ein.'));
};
$('ckRen').onclick=async()=>{const f=ck.folders.find(x=>x.id===ckFilter);if(!f)return;const n=(await ask(tr('Neuer Name'),{input:f.name,ok:tr('Speichern')})||'').slice(0,24);if(n){f.name=n;saveCk();drawCk()}};
$('ckDelF').onclick=async()=>{const f=ck.folders.find(x=>x.id===ckFilter);if(!f||!await ask(tr('Ordner „{0}“ löschen? Die Rezepte bleiben erhalten.',f.name),{ok:tr('Löschen'),danger:true}))return;
  ck.recipes.forEach(r=>{if(r.f===f.id)r.f=null});ck.folders=ck.folders.filter(x=>x!==f);ckFilter='all';saveCk();drawCk()};
function addFromInput(){
  const v=$('ckUrl').value.trim();if(!v)return;
  const {n,bad}=addRecipes(v);$('ckUrl').value='';
  toast(n?(n==1?tr('1 Rezept hinzugefügt.'):tr('{0} Rezepte hinzugefügt.',n)):bad?tr('Bitte einen gültigen Link einfügen.'):tr('Schon in der Liste.'));
}
$('ckAdd').onclick=addFromInput;$('ckUrl').addEventListener('keydown',e=>e.key==='Enter'&&addFromInput());
$('ckPaste').onclick=async()=>{
  try{const t=await navigator.clipboard.readText();if(!t)return toast(tr('Die Zwischenablage ist leer.'));$('ckUrl').value=t;addFromInput()}
  catch{toast(tr('Zugriff auf die Zwischenablage nicht erlaubt. Füge den Link bitte ins Feld ein.'))}
};
function updateHints(){ // Hinweis passend zum Gerät: Teilen-Menü gibt es nur bei installierten Android-Apps
  const ios=/iPhone|iPad|iPod/.test(navigator.userAgent),app=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
  $('ckHint').innerHTML=ios?esc(tr('Auf dem iPhone kann diese App nicht im Teilen-Menü auftauchen. Kopiere den Link des Rezepts und tippe hier auf das Einfügen-Symbol neben dem Feld. Mehrere Links gehen auch. Zutaten und Schritte schreibst du selbst bei „Notizen“.'))
    :app?esc(tr('Tippe beim Rezept auf Teilen und wähle diese App. Wird sie nicht angezeigt, installiere die App neu (Menü, „App installieren“). Sonst Link kopieren und das Einfügen-Symbol nutzen. Zutaten und Schritte schreibst du selbst bei „Notizen“.'))
    :esc(tr('Im Teilen-Menü erscheint die App nur, wenn sie richtig installiert ist (Chrome-Menü, „App installieren“, nicht nur „Zum Startbildschirm“). Sonst Link kopieren und das Einfügen-Symbol nutzen. Zutaten und Schritte schreibst du selbst bei „Notizen“.'));
}
// Vom Teilen-Menü (Android, installierte App): Link kommt per Adresse an
(function handleShare(){
  const p=new URLSearchParams(location.search);if(!['url','text','title'].some(k=>p.get(k)))return;
  const txt=[p.get('title'),p.get('text'),p.get('url')].filter(Boolean).join('\n');
  try{history.replaceState(null,'',location.pathname)}catch{}
  setTimeout(()=>{const {n,bad}=addRecipes(txt);goTab('ck');toast(n?tr('Rezept übernommen.'):bad?tr('Das war kein gültiger Link.'):tr('Das Rezept ist schon in der Liste.'))},0);
})();

/* ---------- Plan aus eigenen Notizen ---------- */
function stepMinutes(t){
  let m=/über nacht|overnight/i.test(t)?600:0;
  for(const x of t.matchAll(/(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|bis|to)\s*(\d+(?:[.,]\d+)?))?\s*(Stunden?|Std\.?|hours?|hrs?|h\b|Minuten?|Min\.?|minutes?|mins?)/gi)){
    const n=parseFloat((x[2]||x[1]).replace(',','.'));m=Math.max(m,Math.round(n*(/^(S|h)/i.test(x[3])?60:1)));
  }
  return Math.min(m||10,1440);
}
function shortTitle(t){
  let s=t.replace(/\b(ca|bzw|ggf|evtl|Min|Std|z\.\s?B)\./gi,'$1').split(/[.:;!?]/)[0].trim();if(s.length>48){s=s.slice(0,48);s=s.slice(0,s.lastIndexOf(' ')>20?s.lastIndexOf(' '):48)+' …'}
  return s||tr('Schritt');
}
const lines=s=>String(s||'').split('\n').map(x=>x.trim()).filter(Boolean);
function recipeToBread(r){
  const ing=lines(r.notes.ing),steps=lines(r.notes.steps),id=String(Math.abs([...r.url].reduce((a,c)=>(a*31+c.charCodeAt(0))|0,7)));
  const sg=ing.map(l=>/anstellgut|sauerteig|starter|ansatz|sourdough/i.test(l)?l.match(/(\d+(?:[.,]\d+)?)\s*(kg|g)\b/i):null).find(Boolean);
  return {id:'ck-'+id,slug:'ck-'+id,name:r.title,tagline:'',emoji:'',flour_per_person_g:0,hydration_pct:0,starter_pct:0,salt_pct:0,extras:[],sort_order:900,
    bread_steps:steps.map((t,i)=>({id:`ck-${id}-${i}`,position:i+1,title:shortTitle(t),description:t,minutes:stepMinutes(t),bake:/backofen|\bofen\b|backen|oven|bake/i.test(t)})),
    raw:{ingredients:ing,url:r.url,starterG:sg?Math.round(parseFloat(sg[1].replace(',','.'))*(sg[2].toLowerCase()==='kg'?1000:1)):0}};
}
function syncCkBreads(){breads=breads.filter(b=>!b.raw);ck.recipes.forEach(r=>{if(lines(r.notes&&r.notes.steps).length)breads.push(recipeToBread(r))})}
function startRecipe(i){
  const r=ck.recipes[i];if(!r)return;
  if(!lines(r.notes.steps).length)return toast(tr('Schreibe zuerst mindestens einen Schritt unter „Notizen“ auf.'));
  syncCkBreads();const b=breads.find(x=>x.raw&&x.raw.url===r.url);
  fillSelects();breadTouched=true;$('bread').value=b.slug;showInfo();fillSetup();goTab('bake');
  toast(plan?tr('„{0}“ ist ausgewählt. Es läuft aber schon ein Plan: Stoppe ihn zuerst.',b.name):tr('„{0}“ ist ausgewählt. Wähle jetzt die Zeit und erstelle den Plan.',b.name));
}
const activeRec=()=>{const b=planBase();return b&&b.raw?b:null};

/* ---------- Coach (Gemini) ---------- */
const devId=()=>{let d=LS.get('sb_dev',null);if(!d){d=(crypto.randomUUID?crypto.randomUUID():String(Math.random()).slice(2)+Date.now());LS.set('sb_dev',d)}return d};
const keyUI=()=>!!LS.get('sb_key','')||/[?&]key\b/.test(location.search); // Key-Feld nur für Entwickler (Aufruf mit ?key)
function keyState(){const k=LS.get('sb_key','');$('keyBox').hidden=!keyUI();$('coachMode').closest('.card').hidden=!keyUI();$('keyState').textContent=k?tr('gespeichert ({0})','••••'+k.slice(-4)):tr('fehlt');$('keyBox').open=keyUI()&&!k;coachState()}
function coachState(){$('coachMode').textContent=LS.get('sb_key','')?tr('Eigener Key gespeichert. Die Anfragen gehen direkt von deinem Gerät an Google, ohne Limit der App.'):tr('Ohne eigenen Key nutzt der Coach den App-Zugang, falls eingerichtet, mit Tageslimit. Mit eigenem Key (kostenlos bei Google) gibt es kein Limit.')}
$('keySave').onclick=()=>{const k=$('keyIn').value.trim();if(!k)return;LS.set('sb_key',k);$('keyIn').value='';keyState();toast(tr('Key gespeichert.'))};
$('keyDel').onclick=()=>{LS.del('sb_key');keyState()};
const HI=()=>({r:'a',t:tr('Hi, ich bin dein Brot-Coach. Frag mich, was dich beim Sauerteig beschäftigt, zum Beispiel zu Starter, Gare oder Kruste. Fotos von Teig oder Brot kannst du mir auch schicken.')});
function drawChat(){
  const log=$('chatLog');log.textContent='';
  (chat.length?chat:[HI()]).forEach(m=>{
    const d=document.createElement('div');d.className='msg '+m.r;
    if(m.p){const i=new Image();i.src=m.p;d.appendChild(i)}
    else if(m.img){const s=document.createElement('div');s.className='muted';s.innerHTML=ICON('image')+' '+esc(tr('Foto'));d.appendChild(s)}
    if(m.t){const s=document.createElement('span');s.textContent=m.t;d.appendChild(s)}
    if(m.r==='a'&&m.t&&m.t!=='…'&&!m.e&&window.speechSynthesis){const b=document.createElement('button');b.className='say';b.type='button';b.setAttribute('aria-label',tr('Vorlesen'));b.innerHTML=ICON('speak');b.onclick=()=>speak(m.t);d.appendChild(b)}
    log.appendChild(d);
  });
  log.scrollTop=1e9;coachChips();
}
// Foto klein rechnen: bis 384 px Kantenlänge zählt Gemini pauschal ca. 258 Tokens
function shrink(f,max=384,q=.6){return new Promise((ok,no)=>{ // f: Datei oder Bild-Adresse
  const isUrl=typeof f==='string',u=isUrl?f:URL.createObjectURL(f),im=new Image();
  im.onload=()=>{const s=Math.min(1,max/Math.max(im.width,im.height)),c=document.createElement('canvas');
    c.width=Math.round(im.width*s);c.height=Math.round(im.height*s);c.getContext('2d').drawImage(im,0,0,c.width,c.height);
    if(!isUrl)URL.revokeObjectURL(u);ok(c.toDataURL('image/jpeg',q))};
  im.onerror=()=>{if(!isUrl)URL.revokeObjectURL(u);no()};im.src=u;
})}
function setPend(d){pend=d;$('pend').hidden=!d;$('pendImg').src=d||''}
$('imgBtn').onclick=()=>$('imgIn').click();
$('imgIn').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{setPend(await shrink(f))}catch{toast(tr('Das Bild konnte nicht gelesen werden.'))}};
$('pendX').onclick=()=>setPend(null);
// Mehrere Modelle der Reihe nach: ist eines überlastet (503) oder das Kontingent leer (429), springt die App zum nächsten.
const MODELS=['gemini-3.8-flash','gemini-3.7-flash','gemini-2.5-flash','gemini-3.5-flash-lite'];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function coachError(msg){
  const e=new Error(/high demand|overload|unavailable|busy|upstream/i.test(msg)?tr('Gemini ist gerade überlastet. Ich habe mehrere Modelle probiert. Versuch es in einer Minute noch einmal.')
    :/quota|rate|exhaust|resource/i.test(msg)?tr('Das Gratis-Kontingent bei Google ist gerade aufgebraucht. Warte kurz oder versuch es später noch einmal.')
    :/api key|permission|invalid|expired|denied/i.test(msg)?tr('Google hat den API-Key abgelehnt. Prüfe ihn oben unter „API Key“.')
    :tr('Fehler: {0}',msg));e.friendly=true;return e;
}
async function geminiDirect(k,sys,hist){
  let last='';
  for(const m of MODELS){
    for(let a=0;a<2;a++){
      const ask=gc=>fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`,{method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':k},body:JSON.stringify({systemInstruction:{parts:[{text:sys}]},contents:hist,generationConfig:gc})});
      let r,j;
      try{
        // Gemini 3.x lässt Denken nicht ganz abschalten: "low" spart Tokens. Wird die Einstellung abgelehnt, ohne sie wiederholen.
        r=await ask({maxOutputTokens:1200,thinkingConfig:{thinkingLevel:'low'}});j=await r.json();
        if(!r.ok&&/think/i.test(j.error?.message||'')){r=await ask({maxOutputTokens:1200});j=await r.json()}
      }catch{last='network';await sleep(800);continue}
      if(r.ok)return j.candidates?.[0]?.content?.parts?.map(p=>p.text).join('')||tr('(keine Antwort)');
      last=j.error?.message||String(r.status);
      if(r.status===401||r.status===403||(r.status===400&&/api key/i.test(last)))throw coachError(last);
      if(r.status===404||r.status===429)break;               // Modell unbekannt oder Kontingent leer: nächstes Modell
      if(r.status>=500&&a===0){await sleep(1200);continue}   // kurz überlastet: einmal wiederholen
      break;
    }
  }
  throw coachError(last||'unavailable');
}
// Eigener Key: direkt an Google. Ohne Key: über den Server der App (mit Tageslimit), falls eingerichtet.
async function askCoach(sys,hist){
  if(!LS.get('sb_cons',false)){
    if(!await ask(tr('Deine Fragen und Fotos werden zur Beantwortung an Google (Gemini) geschickt. Schick keine Fotos von Personen oder privaten Dingen. Einverstanden?'),{ok:tr('Einverstanden')}))
      throw Object.assign(new Error(tr('Ohne deine Zustimmung kann der Coach nicht antworten.')),{friendly:true});
    LS.set('sb_cons',true);
  }
  const k=LS.get('sb_key','');
  if(k)return geminiDirect(k,sys,hist);
  let r,j;
  try{r=await fetch(SB_URL+'/functions/v1/coach',{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},body:JSON.stringify({device:devId(),system:sys,contents:hist})});j=await r.json()}
  catch{throw new Error('NOKEY')}
  if(r.status===429)throw Object.assign(new Error(tr('Das Tageslimit des Coachs ist für heute erreicht. Morgen geht es weiter.')),{friendly:true});
  if(j.error==='not_configured'||r.status===404)throw new Error('NOKEY');
  if(!r.ok||j.error)throw coachError(String(j.error||r.status));
  return j.text||tr('(keine Antwort)');
}
async function send(){
  if($('chatSend').disabled)return;
  const q=$('chatIn').value.trim();if(!q&&!pend)return;
  const img=pend;$('chatIn').value='';setPend(null);
  chat.push({r:'u',t:q,img:!!img,p:img||undefined});chat.push({r:'a',t:'…'});drawChat();$('chatSend').disabled=true;
  const b=pb(),rec=ck.recipes.slice(0,5).map(r=>r.title).join('; ');
  const sys=(LANG==='de'?'Du bist ein freundlicher, erfahrener Sauerteig-Bäcker. Antworte auf Deutsch, kurz und praktisch. Schreib wie ein normaler Mensch: keine Gedankenstriche, keine Emojis, keine Floskeln wie „Gerne!“ oder „Gute Frage!“, keine Aufzählungen, wenn zwei Sätze reichen.':'You are a friendly, experienced sourdough baker. Answer in English, briefly and practically. Write like a normal person: no dashes, no emojis, no filler like "Sure!" or "Great question!", no bullet lists when two sentences do.')
    +(b?(LANG==='de'?` Die Person backt gerade: ${b.name} (${b.raw?'eigenes Rezept':plan.flour?plan.flour+' g Mehl':plan.persons+' Personen'}), aktueller Schritt: ${b.bread_steps[plan.idx].title}.`:` The person is baking: ${td(b.name)} (${b.raw?'own recipe':plan.flour?plan.flour+' g flour':plan.persons+' people'}), current step: ${td(b.bread_steps[plan.idx].title)}.`):'')
    +lvNote()+(pet.active?(LANG==='de'?` Ihr Starter heißt ${pet.name}.`:` Their starter is called ${pet.name}.`):'')
    +(activeRec()?(LANG==='de'?` Aktuelles eigenes Rezept: ${activeRec().name}.`:` Current own recipe: ${activeRec().name}.`):'')
    +(rec?(LANG==='de'?` Gemerkte Rezepte: ${rec}.`:` Saved recipes: ${rec}.`):'');
  // Verlauf nur als Text (Fotos werden nie erneut gesendet), kurz gehalten
  const hist=chat.slice(0,-2).filter(m=>!m.e).slice(-6).map(m=>({role:m.r==='u'?'user':'model',parts:[{text:(m.img?'[Foto] ':'')+m.t}]}));
  while(hist.length&&hist[0].role!=='user')hist.shift();
  const parts=[{text:q||tr('Was siehst du auf dem Foto? Was sollte ich tun?')}];
  if(img)parts.push({inlineData:{mimeType:'image/jpeg',data:img.split(',')[1]}});
  hist.push({role:'user',parts});
  const last=chat[chat.length-1];
  try{last.t=await askCoach(sys,hist)}
  catch(e){
    if(e.message==='NOKEY'){chat.splice(-2,2);if(q)$('chatIn').value=q;if(img)setPend(img);if(keyUI()){$('keyBox').open=true;toast(tr('Bitte zuerst oben deinen Gemini API Key speichern.'))}else toast(tr('Der Coach ist gerade nicht erreichbar. Versuch es später noch einmal.'))}
    else{last.t=e.friendly?e.message:tr('Fehler: {0}',e.message);last.e=1}
  }
  chat=chat.slice(-30);LS.set('sb_chat',chat.map(({p,...m})=>m));drawChat();$('chatSend').disabled=false;
  if(LS.get('sb_tts',false)&&!last.e&&last.t&&typeof speak==='function')speak(last.t);
}
$('chatSend').onclick=send;$('chatIn').addEventListener('keydown',e=>e.key==='Enter'&&send());

/* ---------- Starter-Maskottchen ---------- */
const PCOL=[['Creme','#f1dcae'],['Gold','#e8a94f'],['Roggen','#b88a5a'],['Rosa','#f3b3c0'],['Mint','#b6e0c8'],['Lila','#cdb6ea']];
const PEYE=['Rund','Fröhlich','Müde','Cool'];
const PACC=[['Keins',0],['Kochmütze',1],['Blume',2],['Schleife',3],['Krone',5]]; // [Name, ab Level]
const PTITLE=['Frischling','Blubberer','Gärmeister','Sauerteig-Profi','Legende'];
const petStored=LS.get('sb_pet',null);
let pet={name:'Hanz',col:1,eye:0,acc:0,xp:0,bakes:0,fed:null,born:Date.now(),active:true,...petStored};
if(!petStored)pet.active=false; // noch kein Starter angelegt
const savePet=()=>LS.set('sb_pet',pet);
if(petStored&&!petStored.born)savePet();
const petDays=()=>Math.max(0,Math.floor((Date.now()-pet.born)/864e5));
const petLvl=()=>Math.floor(Math.sqrt(pet.xp/25))+1;
const petMood=()=>!pet.fed?0:Date.now()-pet.fed<12*36e5?2:Date.now()-pet.fed<24*36e5?1:0; // 2 satt, 1 hungrig, 0 sehr hungrig
function addXp(n){const l=petLvl();pet.xp+=n;savePet();if(petLvl()>l)toast(tr('Level-up: {0} ist jetzt Level {1}.',pet.name,petLvl()))}
function feedPet(auto){
  const fresh=!pet.fed||Date.now()-pet.fed>8*36e5;pet.fed=Date.now();pet.fedTemp=temp;pet.fedRatio=auto&&plan&&plan.ratio!=null?plan.ratio:(+$('feedRatio').value||1);
  if(fresh)addXp(5);else savePet();
  drawPet();if(!auto)hzReact('fed');if(!auto)toast(fresh?tr('Gefüttert, +5 XP für {0}.',pet.name):tr('{0} ist schon satt.',pet.name));
}
function petSVG(){return hanzSVG({col:PCOL[pet.col][1],eye:pet.eye,acc:pet.acc,mood:petMood(),label:esc(pet.name)})}
function drawPet(){
  $('petNew').hidden=pet.active;$('petMain').hidden=!pet.active;
  if(!pet.active)return;
  const l=petLvl(),lo=(l-1)**2*25,hi=l**2*25,m=petMood(),ago=pet.fed?Date.now()-pet.fed:0,h=Math.floor(ago/36e5),d=petDays();
  $('petArt').innerHTML=petSVG();$('petName').textContent=pet.name;
  $('petLvl').textContent=tr('Level {0}, {1}. {2} {3} alt, {4} {5} gebacken.',l,tr(PTITLE[Math.min(l-1,PTITLE.length-1)]),d,d==1?tr('Tag'):tr('Tage'),pet.bakes,pet.bakes==1?tr('Brot'):tr('Brote'));
  if(document.activeElement!==$('pAge'))$('pAge').value=d;
  if(document.activeElement!==$('pFedH'))$('pFedH').value=pet.fed?h:'';
  $('petXp').style.width=Math.round((pet.xp-lo)/(hi-lo)*100)+'%';
  $('petMood').textContent=!pet.fed?tr('{0} wurde noch nie gefüttert und hat Hunger.',pet.name):m==2?tr('{0} ist satt und zufrieden (zuletzt gefüttert vor {1} Std).',pet.name,h):m==1?tr('{0} wird hungrig. Zuletzt gefüttert vor {1} Std.',pet.name,h):tr('{0} hat großen Hunger. Zuletzt gefüttert vor {1} Tg {2} Std.',pet.name,Math.floor(h/24),h%24);
  drawPeaks();
  const chip=(id,arr,key,fn)=>{$(id).innerHTML=arr.map((a,i)=>fn(a,i)).join('');$(id).querySelectorAll('button:not([disabled])').forEach(b=>b.onclick=()=>{pet[key]=+b.dataset.i;savePet();drawPet()})};
  chip('pCol',PCOL,'col',(c,i)=>`<button class="sw${pet.col==i?' on':''}" data-i="${i}" style="background:${c[1]}" aria-label="${esc(tr(c[0]))}"></button>`);
  chip('pEye',PEYE,'eye',(e,i)=>`<button class="${pet.eye==i?'on':''}" data-i="${i}">${esc(tr(e))}</button>`);
  chip('pAcc',PACC,'acc',(a,i)=>`<button class="${pet.acc==i?'on':''}" data-i="${i}"${a[1]>l?' disabled':''}>${esc(tr(a[0]))}${a[1]>l?' '+esc(tr('(ab Lv {0})',a[1])):''}</button>`);
}
/* ---------- Peak-Tagebuch: der Starter lernt, wie schnell er wirklich ist ---------- */
function fillFeedRatio(){const e=$('feedRatio'),v=e.value||String(pet.lastRatio??1);e.innerHTML=RATIOS.map((r,i)=>`<option value="${i}">${rLbl(r)}</option>`).join('');e.value=v}
function drawPeaks(){
  const L=pet.log||[],sp=petSpeed(),p=Math.round((sp-1)*100);
  $('peakInfo').textContent=!L.length?tr('Noch keine Peaks eingetragen. Tippe auf „Peak erreicht“, sobald dein Starter am höchsten steht.')
    :Math.abs(p)<3?tr('Dein Starter liegt genau auf der Tabelle (Messungen: {0}).',L.length)
    :p<0?tr('Dein Starter ist ca. {0} % schneller als die Tabelle (Messungen: {1}).',-p,L.length):tr('Dein Starter ist ca. {0} % langsamer als die Tabelle (Messungen: {1}).',p,L.length);
  $('peakList').innerHTML=L.slice(-5).reverse().map(e=>`<div><span>${rLbl(RATIOS[e.r]||RATIOS[1])}, ${tStr(e.t)}</span><b>${String(e.h).replace('.',LANG==='de'?',':'.')} ${esc(tr('Std'))}</b></div>`).join('');
  $('peakUndo').hidden=!L.length;
}
$('feedRatio').addEventListener('change',()=>{pet.lastRatio=+$('feedRatio').value;savePet()});
$('petPeak').onclick=()=>{
  if(!pet.fed)return toast(tr('Trag zuerst ein, wann du gefüttert hast.'));
  if(pet.peakAt===pet.fed)return toast(tr('Für diese Fütterung ist der Peak schon eingetragen.'));
  const h=(Date.now()-pet.fed)/36e5;
  if(h<1||h>36)return toast(tr('Die Fütterung ist {0} Std her. Trag sie zuerst neu ein.',Math.round(h)));
  pet.log=[...(pet.log||[]),{h:Math.round(h*10)/10,r:pet.fedRatio??1,t:pet.fedTemp??temp,at:Date.now()}].slice(-20);
  pet.peakAt=pet.fed;savePet();drawPet();fillSetup();feedGuide();toast(tr('Peak nach {0} Std gespeichert.',(Math.round(h*10)/10).toString().replace('.',LANG==='de'?',':'.')));
};
$('peakUndo').onclick=()=>{const L=pet.log||[];if(!L.length)return;pet.log=L.slice(0,-1);pet.peakAt=null;savePet();drawPet();fillSetup();feedGuide()};
$('nGo').onclick=()=>{
  const fh=$('nFed').value;
  pet={name:$('nName').value.trim().slice(0,16)||'Hanz',col:1,eye:0,acc:0,xp:0,bakes:0,born:Date.now()-Math.max(0,+$('nAge').value||0)*864e5,fed:fh===''?null:Date.now()-Math.max(0,+fh)*36e5,active:true};
  savePet();$('petIn').value=pet.name;drawPet();render();toast(tr('{0} ist jetzt dabei.',pet.name));
};
$('pAge').addEventListener('change',()=>{pet.born=Date.now()-Math.max(0,+$('pAge').value||0)*864e5;savePet();drawPet()});
$('pFedH').addEventListener('change',()=>{const v=$('pFedH').value;pet.fed=v===''?null:Date.now()-Math.max(0,+v)*36e5;savePet();drawPet()});
$('petDel').onclick=async()=>{if(!await ask(tr('{0} wirklich löschen? Level und Aussehen gehen verloren.',pet.name),{ok:tr('Löschen'),danger:true}))return;
  pet={name:'Hanz',col:1,eye:0,acc:0,xp:0,bakes:0,fed:null,born:Date.now(),active:false};savePet();$('nName').value='';drawPet();render()};

/* ---------- Füttern-Guide ---------- */
$('gRatio').innerHTML=RATIOS.map((r,i)=>`<option value="${i}">${rLbl(r)}</option>`).join('');$('gRatio').value=1;
function feedGuide(){
  const r=RATIOS[+$('gRatio').value],a=parseFloat($('gAsg').value);
  if(!(a>0)){$('gRes').innerHTML='';$('gTip').textContent=tr('Gib die Menge Anstellgut ein.');return}
  const x=a*r[0],row=(n,v)=>`<div><span>${esc(n)}</span><b>${fmt(v)}</b></div>`;
  $('gRes').innerHTML=row(tr('Anstellgut (Starter)'),a)+row(tr('Wasser'),x)+row(tr('Mehl'),x)+row(tr('Gesamt'),a+2*x)+`<div><span>${esc(tr('Peak nach'))}</span><b>${r[1]} ${esc(tr('bis'))} ${r[2]} ${esc(tr('Std'))}</b></div>`+(tempFactor(temp)*petSpeed()!==1?`<div><span>${esc(tr('Dein Peak bei {0}',tStr(temp)))}</span><b>${(r[1]*tempFactor(temp)*petSpeed()).toFixed(1).replace('.',LANG==='de'?',':'.')} ${esc(tr('bis'))} ${(r[2]*tempFactor(temp)*petSpeed()).toFixed(1).replace('.',LANG==='de'?',':'.')} ${esc(tr('Std'))}</b></div>`:'');
  $('gTip').textContent=tr(r[3]);
}
['gRatio','gAsg'].forEach(id=>$(id).addEventListener('input',feedGuide));
$('petFeed').onclick=()=>feedPet(false);
$('petIn').value=pet.name;
$('petIn').addEventListener('input',()=>{pet.name=$('petIn').value.trim().slice(0,16)||'Starter';savePet();$('petName').textContent=pet.name});
$('petIn').addEventListener('change',drawPet);
setInterval(()=>{if(!document.hidden&&$('tab-pet').classList.contains('active')&&document.activeElement!==$('petIn'))drawPet()},60000);

/* ---------- Back-Tagebuch: Ergebnis, Foto und Notiz je Brot; Fotos liegen in IndexedDB ---------- */
let jr=LS.get('sb_journal',[]),jRating=0,jPhotoData=null,jEdit=null,jDraft=LS.get('sb_jdraft',null);
const idb=()=>new Promise((ok,no)=>{const r=indexedDB.open('lildough',1);r.onupgradeneeded=()=>r.result.createObjectStore('photos');r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const idbDo=async(mode,fn)=>{const d=await idb();return new Promise((ok,no)=>{const t=d.transaction('photos',mode),q=fn(t.objectStore('photos'));t.oncomplete=()=>{d.close();ok(q&&q.result)};t.onerror=()=>no(t.error)})};
const photoPut=(id,v)=>idbDo('readwrite',s=>s.put(v,id)),photoGet=id=>idbDo('readonly',s=>s.get(id)),photoDel=id=>idbDo('readwrite',s=>s.delete(id));
const star=on=>`<svg class="ic${on?'':' off'}"><use href="#i-star"/></svg>`;
function jInsight(){
  const R=jr.filter(e=>e.rating);
  if(R.length<3)return tr('Hier sammelst du deine Brote mit Foto, Bewertung und Notiz. Ab 3 bewerteten Broten siehst du, was bei dir am besten klappt.');
  const good=R.filter(e=>e.rating>=4),avg=(R.reduce((s,e)=>s+e.rating,0)/R.length).toFixed(1).replace('.',LANG==='de'?',':'.');
  if(!good.length)return tr('Noch kein Brot mit 4 oder 5 Sternen (Schnitt {0}). Trag auch die Temperatur ein, dann sieht man bald, was bei dir funktioniert.',avg);
  const m=k=>{const v=good.map(e=>e[k]).filter(x=>x>0);return v.length?Math.round(v.reduce((s,x)=>s+x,0)/v.length*10)/10:null};
  const t=m('temp'),h=m('hours');
  return tr('Deine besten Brote ({0}, ab 4 Sternen) entstanden im Schnitt{1}. Durchschnitt aller Brote: {2} Sterne.',good.length,
    (t?' '+tr('bei {0}',tStr(t)):'')+(h?(t?' '+tr('und')+' ':' ')+tr('nach {0} Std Gesamtzeit',String(h).replace('.',LANG==='de'?',':'.')):''),avg);
}
async function drawJournal(){
  $('jInfo').textContent=jInsight();
  $('jNew').hidden=!$('jForm').hidden;
  $('jStars').innerHTML=[1,2,3,4,5].map(n=>`<button type="button" data-n="${n}" class="${jRating>=n?'on':''}" aria-label="${esc(tr('{0} Sterne',n))}">${star(true)}</button>`).join('');
  $('jStars').querySelectorAll('button').forEach(b=>b.onclick=()=>{jRating=jRating===+b.dataset.n?0:+b.dataset.n;drawJournal()});
  $('jList').innerHTML=jr.length?jr.map(e=>`<div class="jitem" data-id="${e.id}">${e.photo?`<img alt="" data-ph="${e.id}">`:''}<div class="jb"><div class="jt">${esc(td(e.bread))}</div><div class="js">${[1,2,3,4,5].map(n=>star(e.rating>=n)).join('')}</div>${e.note?`<div class="jn">${esc(e.note)}</div>`:''}<div class="jm">${new Date(e.at).toLocaleDateString(LOCALE(),{day:'numeric',month:'short',year:'numeric'})}${e.temp?', '+tStr(e.temp):''}${e.hours?', '+String(e.hours).replace('.',LANG==='de'?',':'.')+' '+esc(tr('Std')):''}</div><div class="ja"><button data-edit="${e.id}">${ICON('note')} ${esc(tr('Bearbeiten'))}</button>${e.photo?`<button data-ask="${e.id}">${ICON('chat')} ${esc(tr('Coach fragen'))}</button>`:''}<button data-del="${e.id}" aria-label="${esc(tr('Entfernen'))}">${ICON('trash')}</button></div></div></div>`).join('')
    :`<p class="muted" style="margin:8px 0 0">${esc(tr('Noch keine Einträge.'))}</p>`;
  $('jList').querySelectorAll('[data-del]').forEach(b=>b.onclick=async()=>{
    if(!await ask(tr('Diesen Eintrag löschen?'),{ok:tr('Löschen'),danger:true}))return;const id=b.dataset.del;jr=jr.filter(e=>e.id!==id);LS.set('sb_journal',jr);try{await photoDel(id)}catch{}drawJournal()});
  $('jList').querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>openJournal(null,jr.find(x=>x.id===b.dataset.edit)));
  $('jList').querySelectorAll('[data-ask]').forEach(b=>b.onclick=async()=>{
    const e=jr.find(x=>x.id===b.dataset.ask);try{const p=await photoGet(e.id);setPend(await shrink(p));$('chatIn').value=tr('Bewerte bitte die Krume und Kruste meines Brotes ({0}) und gib mir einen Tipp.',td(e.bread));goTab('chat')}catch{toast(tr('Das Bild konnte nicht gelesen werden.'))}});
  // Vorschaubilder erst nach dem Zeichnen aus IndexedDB laden
  $('jList').querySelectorAll('img[data-ph]').forEach(im=>photoIn(im,im.dataset.ph));
}
function openJournal(d,ed){
  if(curTab!=='jr')goTab('jr');
  jEdit=ed||null;jRating=ed?ed.rating||0:0;jPhotoData=null;$('jPrev').hidden=true;$('jNote').value=ed?ed.note||'':'';if(ed){d=ed;if(ed.photo)photoGet(ed.id).then(s=>{if(s&&jEdit===ed){$('jPrev').src=s;$('jPrev').hidden=false}}).catch(()=>{})}
  $('jBread').value=d&&d.bread?td(d.bread):'';$('jTemp').value=tShow(d&&d.temp?d.temp:temp);$('jHours').value=d&&d.hours?d.hours:'';
  $('jForm').hidden=false;drawJournal();$('jForm').scrollIntoView({behavior:'smooth',block:'center'});
}
$('jNew').onclick=()=>openJournal(jDraft);
$('jCancel').onclick=()=>{$('jForm').hidden=true;drawJournal()};
$('jPhotoBtn').onclick=()=>$('jPhoto').click();$('jCamBtn').onclick=()=>$('jCam').click();
$('jPhoto').onchange=$('jCam').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{jPhotoData=await shrink(f,900,.72);$('jPrev').src=jPhotoData;$('jPrev').hidden=false}catch{toast(tr('Das Bild konnte nicht gelesen werden.'))}};
$('jSave').onclick=async()=>{
  const name=$('jBread').value.trim();if(!name)return toast(tr('Bitte gib dem Brot einen Namen.'));
  const old=jEdit,e={id:old?old.id:'j'+Date.now().toString(36),at:old?old.at:Date.now(),bread:name,rating:jRating,temp:$('jTemp').value===''?0:Math.round(tIn($('jTemp').value))||0,hours:Math.round((+$('jHours').value||0)*10)/10,note:$('jNote').value.trim().slice(0,600),photo:old?!!old.photo:false};
  let msg=tr('Eintrag gespeichert.');
  if(jPhotoData){try{await photoPut(e.id,jPhotoData);e.photo=true}catch{msg=tr('Das Foto konnte nicht gespeichert werden (Speicher voll oder privater Modus). Der Eintrag wurde ohne Foto gespeichert.')}}
  if(old)jr=jr.map(x=>x.id===old.id?e:x);else{jr=[e,...jr].slice(0,100);jDraft=null;LS.del('sb_jdraft')}
  LS.set('sb_journal',jr);jEdit=null;
  $('jForm').hidden=true;drawJournal();toast(msg);
};

/* ---------- Erfahrungsstufe, Anzeige, Einheiten, Begriffe ---------- */
const LV_INFO={neu:'Einfache Wörter und wenige Einstellungen. Fachbegriffe werden umschrieben.',fort:'Alle Funktionen. Fachbegriffe findest du unter „Begriffe erklärt“.',pro:'Alles, dazu Bäckerprozente, Gärformel und Skalieren eigener Rezepte.'};
function applyLevel(){document.documentElement.setAttribute('data-lvl',LEVEL||'fort')}
function setLevel(l){LEVEL=l;if(l==='neu'){$('goal').value='eat';$('fromStep').value='0';$('ratio').value=''} // ausgeblendete Felder dürfen nicht heimlich weiterwirken
  LS.set('sb_level',l);applyLevel();$('onb').hidden=true;applyLang();refreshAll()}
const applyBig=()=>document.documentElement.setAttribute('data-big',LS.get('sb_big',0)?'1':'0');
const GLOSS=[
  ['Starter (Anstellgut)','Lebendige Mischung aus Mehl und Wasser mit wilden Hefen und Milchsäurebakterien. Sie lässt das Brot aufgehen und gibt den Geschmack.'],
  ['Peak','Der Moment, in dem der Starter am höchsten steht. Dann ist er am aktivsten und gut zum Backen.'],
  ['Autolyse','Mehl und Wasser ruhen zuerst allein, ohne Starter und Salz. Das macht den Teig geschmeidiger und leichter zu formen.'],
  ['Hydration','Wie viel Wasser im Teig ist, in Prozent vom Mehl. Mehr Wasser gibt einen feuchteren, luftigeren Teig, der aber klebriger ist.'],
  ['Dehnen und Falten','Statt zu kneten ziehst du den Teig in Abständen kurz in die Länge und faltest ihn ein. So entsteht Struktur.'],
  ['Stückgare','Die letzte Gehzeit des geformten Brotes, bevor es in den Ofen kommt. Über Nacht im Kühlschrank bringt mehr Geschmack.'],
  ['Gärkorb','Eine Form oder Schüssel mit Tuch, in der das geformte Brot geht und seine Form behält.'],
  ['Krume','Das Innere des Brotes.'],
  ['Bäckerprozente','Alle Zutaten als Prozent vom Mehlgewicht. Das Mehl ist immer 100 %.']];
const ALG={weizen:['Gluten'],dinkel:['Gluten'],roggen:['Gluten'],vollkorn:['Gluten'],koerner:['Gluten','Saaten (Sonnenblumen, Lein, Kürbis)'],mischbrot:['Gluten'],walnuss:['Gluten','Walnüsse'],kartoffel:['Gluten'],sonnenblumen:['Gluten','Sonnenblumenkerne'],ciabatta:['Gluten'],baguette:['Gluten'],broetchen:['Gluten','Milch (Butter)'],focaccia:['Gluten']};
function allergyText(b){
  if(b.slug==='glutenfrei')return tr('Glutenfrei gedacht. Bei Zöliakie auf zertifiziert glutenfreie Zutaten, einen glutenfreien Starter und saubere Geräte achten. Das ersetzt keine ärztliche Beratung.');
  const x=ALG[b.slug];return x?tr('Enthält: {0}.',x.map(y=>tr(y)).join(', ')):'';
}
// Menge am Zeilenanfang eines eigenen Rezepts umrechnen (z. B. "500 g Mehl" mit Faktor 1,5)
function scaleLine(l,k){
  if(k===1)return l;
  return l.replace(/^(\s*)(\d+(?:[.,]\d+)?)(?:(\s*(?:-|–|bis)\s*)(\d+(?:[.,]\d+)?))?/,(m,sp,x,mid,y)=>{
    const f=v=>{const n=parseFloat(String(v).replace(',','.'))*k;return dec(n<10?+n.toFixed(1):Math.round(n))};
    return sp+f(x)+(mid?mid+f(y):'');
  });
}
const lvNote=()=>LEVEL==='neu'?(LANG==='de'?' Erkläre einfach und ohne Fachbegriffe, wie für einen Anfänger, in 2 bis 4 Sätzen.':' Explain simply and without jargon, as for a beginner, in 2 to 4 sentences.')
  :LEVEL==='pro'?(LANG==='de'?' Antworte fachlich und knapp, nenne wenn passend Bäckerprozente, Temperaturen und Zeiten.':' Answer technically and briefly, give baker percentages, temperatures and times where fitting.'):'';
function settingsUI2(){
  document.querySelectorAll('#lvSeg button').forEach(b=>b.classList.toggle('on',b.dataset.lv===LEVEL));
  document.querySelectorAll('#bigSeg button').forEach(b=>b.classList.toggle('on',(+b.dataset.b)===(LS.get('sb_big',0)?1:0)));
  document.querySelectorAll('#unitSeg button').forEach(b=>b.classList.toggle('on',b.dataset.u===units));
  document.querySelectorAll('#onbLang button').forEach(b=>b.classList.toggle('on',b.dataset.l===LANG));
  $('lvInfo').textContent=tr(LV_INFO[LEVEL||'fort']);
  $('gloss').innerHTML=GLOSS.map(([h,p])=>`<h3>${esc(tr(h))}</h3><p>${esc(tr(p))}</p>`).join('');
  $('qLbl').textContent=tr('Gärung verdoppelt ihr Tempo alle ({0})',tUnit());
  if(document.activeElement!==$('qTen'))$('qTen').value=Math.round(LS.get('sb_q',8)*(US()?1.8:1)*10)/10;
  $('gNote').textContent=tr('Richtwerte bei {0} bis {1}. Wie lange dein Starter wirklich braucht, hängt von Mehl, Temperatur und Aktivität ab. Über das Verhältnis steuerst du die Reifezeit.',tStr(21),tStr(22));
  tempLabels();
}
document.querySelectorAll('#lvSeg button').forEach(b=>b.onclick=()=>setLevel(b.dataset.lv));
document.querySelectorAll('.lv').forEach(b=>b.onclick=()=>{setLevel(b.dataset.lv);if(!LS.get('sb_tut',0))firstStart()});
document.querySelectorAll('#onbLang button').forEach(b=>b.onclick=()=>setLang(b.dataset.l));
document.querySelectorAll('#bigSeg button').forEach(b=>b.onclick=()=>{LS.set('sb_big',+b.dataset.b);applyBig();settingsUI2()});
document.querySelectorAll('#unitSeg button').forEach(b=>b.onclick=()=>{units=b.dataset.u;LS.set('sb_units',units);refreshAll()});
$('qTen').addEventListener('change',()=>{const v=+String($('qTen').value).replace(',','.');if(v>0){LS.set('sb_q',Math.min(12,Math.max(5,US()?v/1.8:v)));setTemp(tShow(temp));refreshAll()}});

/* ---------- Coach: Schnellfragen und Werkzeuge ---------- */
const QS=[
  [/Starter füttern/,['Wann ist mein Starter bereit?','Mein Starter blubbert kaum. Was tun?','Welches Mehl nehme ich zum Füttern?']],
  [/Mehl und Wasser mischen|Starter und Salz|anrühren|anmischen/,['Warum ist mein Teig so klebrig?','Wie lange soll ich den Teig verarbeiten?','Kann ich den Teig mit der Maschine kneten?']],
  [/Falten|Teig ruhen/,['Woran erkenne ich, dass der Teig reif ist?','Der Teig geht kaum auf. Was tun?','Wie dehne und falte ich richtig?']],
  [/formen|Stückgare|In die Form/,['Wie forme ich den Teig richtig?','Woran erkenne ich, dass die Gehzeit fertig ist?','Kann ich die Gehzeit im Kühlschrank verlängern?']],
  [/Ofen|Backen/,['Woran sehe ich, dass das Brot durch ist?','Die Kruste wird zu dunkel. Was tun?','Ich habe keinen Gusseisentopf. Was nun?']],
  [/Auskühlen/,['Warum muss das Brot auskühlen?','Wie bewahre ich das Brot auf?','Wie friere ich Brot am besten ein?']]];
const QS0=['Welches Brot passt für den Anfang?','Wie füttere ich meinen Starter richtig?','Mein Brot wird zu flach. Woran liegt das?'];
const QF=['Erklär das bitte einfacher.','Was kann ich dagegen tun?','Woran erkenne ich das beim nächsten Mal?'];
function coachChips(){
  const b=pb(),last=chat[chat.length-1],after=last&&last.r==='a'&&!last.e&&last.t!=='…';
  let qs=QS0;if(b){const m=QS.find(([re])=>re.test(b.bread_steps[plan.idx].title));qs=m?m[1]:QS0}
  if(after)qs=QF;
  const tools=[['Foto prüfen','photo'],...(chat.length?[['Chat leeren','clear']]:[])];
  $('qrow').innerHTML=qs.map(q=>`<button type="button" data-q="${esc(q)}">${esc(tr(q))}</button>`).join('')+tools.map(([t,k])=>`<button type="button" class="tool" data-t="${k}">${esc(tr(t))}</button>`).join('');
  $('qrow').querySelectorAll('[data-q]').forEach(x=>x.onclick=()=>{if($('chatSend').disabled)return;$('chatIn').value=tr(x.dataset.q);send()});
  $('qrow').querySelectorAll('[data-t]').forEach(x=>x.onclick=()=>{
    if(x.dataset.t==='photo'){$('chatIn').value=tr('Was siehst du auf dem Foto? Was sollte ich tun?');$('imgIn').click()}
    else ask(tr('Chat wirklich leeren?'),{ok:tr('Leeren'),danger:true}).then(y=>{if(y){chat=[];LS.set('sb_chat',chat);drawChat()}});
  });
}

/* ---------- Bedienhilfen: Zustand für Screenreader ---------- */
function syncAria(){
  document.querySelectorAll('.seg button,.chips button,.days button,.stars button').forEach(b=>{const v=String(b.classList.contains('on'));if(b.getAttribute('aria-pressed')!==v)b.setAttribute('aria-pressed',v)});
  document.querySelectorAll('nav button').forEach(b=>{if(b.classList.contains('on'))b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
}
new MutationObserver(()=>requestAnimationFrame(syncAria)).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});

/* ---------- Optionen: Sprache, Darstellung, Daten, Datenschutz ---------- */
const theme=()=>LS.get('sb_theme','auto');
function applyTheme(){
  const t=theme(),el=document.documentElement;
  if(t==='dark'||t==='light')el.setAttribute('data-theme',t);else el.removeAttribute('data-theme');
  const m=document.querySelector('meta[name=theme-color]');if(m)m.content=getComputedStyle(document.body).backgroundColor;
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change',applyTheme);
function settingsUI(){
  document.querySelectorAll('#langSeg button').forEach(b=>b.classList.toggle('on',b.dataset.l===LANG));
  document.querySelectorAll('#themeSeg button').forEach(b=>b.classList.toggle('on',b.dataset.th===theme()));
  const L=[[tr('Was auf deinem Gerät gespeichert wird'),tr('Ohne Konto bleiben Plan, Starter, Rezepte, Chat und Einstellungen nur in diesem Browser. In den Optionen kannst du alles exportieren oder löschen.')],
    [tr('Was an Server geht'),tr('Die Brotsorten kommen von unserem Server (Supabase, EU). Für Erinnerungen bei geschlossener App speichert der Server dein Push-Abo sowie Zeitpunkte und Texte der Erinnerungen, bis sie verschickt sind. Gegen Missbrauch wird deine IP-Adresse kurz für Zähler genutzt.')],
    [tr('Konto'),tr('Mit Konto sichert unser Server (Supabase, EU) Plan, Rezepte, Tagebuch, Starter und Einstellungen. Fotos und Chat bleiben auf dem Gerät. Angemeldet wirst du über dein screame-Konto, eine Prüfung von Cloudflare hält Bots ab.')],
    [tr('Coach'),tr('Fragen und Fotos gehen über unseren Server an Google (Gemini). Der Server speichert nur eine zufällige Geräte-ID für das Tageslimit. Schick keine Fotos von Personen oder privaten Dingen.')],
    [tr('Rezepte'),tr('Links, Ordner und Notizen bleiben ohne Konto auf deinem Gerät. Die App liest keine fremden Rezeptseiten aus.')],
    [tr('Diktieren und Vorlesen'),tr('Beim Diktieren nutzt die App die Spracherkennung deines Browsers. Je nach Gerät verarbeitet sie Google oder Apple. Vorlesen läuft über die Sprachausgabe deines Geräts.')]];
  $('legal').innerHTML=L.map(([h,p])=>`<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join('')+(CONTACT?`<h3>${esc(tr('Kontakt'))}</h3><p>${esc(CONTACT)}</p>`:'')+`<p><a href="datenschutz.html${LANG==='en'?'#en':''}" target="_blank" rel="noopener">${esc(tr('Vollständige Datenschutzerklärung und Impressum'))}</a></p>`;
  const I=IMPRESSUM;
  $('impr').innerHTML=(I.name||I.addr||I.mail)?`<h3>${esc(tr('Impressum'))}</h3><p>${[I.name,I.addr,I.mail].filter(Boolean).map(esc).join('<br>')}</p>`:'';
  $('ver').textContent='LilDough '+BUILD;
  const H=[[tr('Die App zeigt etwas Altes'),tr('Schließe die App ganz und öffne sie neu. Hilft das nicht, lösche in den Browser-Einstellungen die Website-Daten für diese Seite. Exportiere vorher deine Daten.')],
    [tr('Keine Erinnerungen bei geschlossener App'),tr('Aktiviere Benachrichtigungen unter „Optionen“. Auf dem iPhone geht das nur, wenn die App über „Zum Home-Bildschirm“ installiert ist.')],
    [tr('Erinnerungen kommen zu spät'),tr('Unser Server schickt sie pünktlich, aber Akkusparen auf dem Handy kann sie aufhalten. Samsung: Einstellungen, Akku, Hintergrundnutzungslimits, „Nie schlafende Apps“ und dort Chrome und LilDough hinzufügen. Andere Android-Handys: in den App-Infos von Chrome unter Akku „Nicht eingeschränkt“ wählen.')],
    [tr('Der Coach antwortet nicht'),tr('Bei Überlastung probiert die App andere Modelle. Warte kurz und versuch es dann erneut.')],
    [tr('Meine Daten sind weg'),tr('Ohne Konto liegt alles nur auf deinem Gerät. Erstell unter „Mehr“ ein Konto oder exportiere regelmäßig und lade die Datei mit „Importieren“ wieder ein.')]];
  $('helpBox').innerHTML=H.map(([h,p])=>`<h3>${esc(h)}</h3><p>${esc(p)}</p>`).join('');
}
function setLang(l){
  LANG=l;LS.set('sb_lang',l);applyLang();refreshAll();
}
document.querySelectorAll('#langSeg button').forEach(b=>b.onclick=()=>setLang(b.dataset.l));
document.querySelectorAll('#themeSeg button').forEach(b=>b.onclick=()=>{LS.set('sb_theme',b.dataset.th);applyTheme();settingsUI()});
$('goKey').onclick=()=>{goTab('chat');$('keyBox').open=true};
$('dataExp').onclick=async()=>{
  const o={};Object.keys(localStorage).filter(k=>k.startsWith('sb_')&&!NUR_HIER.includes(k)).forEach(k=>o[k]=LS.get(k,null));
  const ph={};for(const id of [...jr.filter(e=>e.photo).map(e=>e.id),...ck.recipes.map(x=>x.photo).filter(Boolean)])try{const d=await photoGet(id);if(d)ph[id]=d}catch{}
  if(Object.keys(ph).length)o._photos=ph;
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(o,null,1)],{type:'application/json'}));a.download='lildough-daten.json';a.click();
};
$('dataImp').onclick=()=>$('dataFile').click();
$('dataFile').onchange=async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  let o;try{o=JSON.parse(await f.text())}catch{return toast(tr('Die Datei konnte nicht gelesen werden.'))}
  const ks=o&&typeof o==='object'&&!Array.isArray(o)?Object.keys(o).filter(k=>k.startsWith('sb_')&&!NUR_HIER.includes(k)):[];
  if(!ks.length)return toast(tr('Das ist keine LilDough-Sicherung.'));
  if(!await ask(tr('Sicherung einlesen? Gleiche Daten auf diesem Gerät werden überschrieben.'),{ok:tr('Einlesen')}))return;
  for(const [id,d] of Object.entries(o._photos||{}))if(/^data:image\//.test(d))try{await photoPut(id,d)}catch{}
  ks.forEach(k=>LS.set(k,o[k]));
  location.reload();
};
$('dataDel').onclick=async()=>{
  if(!await ask(tr('Wirklich alles löschen? Plan, Starter, Rezepte, Chat und Einstellungen auf diesem Gerät sind dann weg.')+(konto?' '+tr('Die Sicherung in deinem Konto bleibt. Du löschst sie unter „Konto“.'):''),{ok:tr('Alles löschen'),danger:true}))return;
  const kk=konto?.key;syncStop=true;if(kk)kApi({action:'abmelden',schluessel:kk}).catch(()=>{});
  // Push abmelden, aber nie darauf hängen bleiben (kein Service Worker, kein Netz)
  await Promise.race([sleep(4000),(async()=>{try{
    const sub=await (await navigator.serviceWorker.ready).pushManager.getSubscription(),ep=pushEp||sub?.endpoint;
    if(ep)await pushCall({action:'cancel',endpoint:ep});await sub?.unsubscribe()}catch{}})()]);
  Object.keys(localStorage).filter(k=>k.startsWith('sb_')).forEach(k=>localStorage.removeItem(k));
  try{indexedDB.deleteDatabase('lildough')}catch{}
  location.reload();
};

/* ---------- Sprache neu zeichnen ---------- */
function syncTempUI(){tempLabels();document.querySelectorAll('.tempIn').forEach(i=>{if(document.activeElement!==i)i.value=tShow(temp)});document.querySelectorAll('.tempNote').forEach(e=>e.textContent=tempNote())}
function refreshAll(){
  applyLevel();settingsUI2();quietUI();fillFeedRatio();syncTempUI();fillFlours();waterGuide();feedGuide();fillSelects();modeLabels();preview();
  render();drawPet();drawCk();drawChat();keyState();notifState();updateHints();settingsUI();drawJournal();coachChips();if(typeof drawKonto==='function')drawKonto();syncAria();
}

/* ---------- Start ---------- */
applyLevel();applyBig();quietUI();applyTheme();fillFeedRatio();syncTempUI();fillFlours();$('wFlour').value=1;waterGuide();feedGuide();
keyState();drawChat();drawCk();drawPet();updateHints();settingsUI();notifState();drawJournal();settingsUI2();syncAria();if(plan)$('remBox').open=!('Notification' in window&&Notification.permission==='granted');if(!LEVEL)$('onb').hidden=false;loadBreads();
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
