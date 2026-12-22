'use strict';
/* Konto: Anmelden mit dem screame-Konto (dasselbe wie in Gymlimpix) und Sicherung der Daten.
   - Anmeldung läuft bei screame (Supabase Auth, Code per Mail). Token und Passwort werden nie gespeichert.
   - Danach gibt der LilDough-Server (konto-api) diesem Gerät einen eigenen Schlüssel, damit wird gesichert.
   - Ohne Konto läuft die App wie bisher. Fotos und Coach-Chat bleiben immer auf dem Gerät. */
const SC_URL='https://fgjtokbluxqnzotblnly.supabase.co';
const SC_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZnanRva2JsdXhxbnpvdGJsbmx5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTE0MDQ1NTEsImV4cCI6MjEwNjk4MDU1MX0.pDD_2szeVPLCj9e0e-aUUnOg_4zryKODeNgP3cj4AKM'; // öffentlich
const TS_KEY='0x4AAAAAAGMDff6bXsehEyVU'; // öffentlicher Site Key (Cloudflare Turnstile, "screame Konto")
const KONTO_API=SB_URL+'/functions/v1/konto-api',KONTOSEITE='https://screame.de/konto/';
const SYNC=['sb_plan','sb_ck','sb_journal','sb_jdraft','sb_pet','sb_temp','sb_q','sb_quiet','sb_level','sb_units','sb_lang','sb_tut'];
let konto=LS.get('sb_konto',null); // {mail, key, rev, h, at}
let kView='neu',kMail='',kBusy=false,kMsg='',syncBusy=false,syncStop=false;

/* ---------- Sicherung ---------- */
const kHash=s=>{let a=5381,b=52711;for(let i=0;i<s.length;i++){const c=s.charCodeAt(i);a=a*33^c;b=b*31^c}return (a>>>0).toString(36)+(b>>>0).toString(36)+s.length};
const kCollect=()=>{const o={};for(const k of SYNC){const v=LS.get(k,null);if(v!==null)o[k]=v}return o};
const kApply=o=>{for(const k of SYNC)if(o[k]===undefined||o[k]===null)LS.del(k);else LS.set(k,o[k])};
const kUnion=(a=[],b=[],id)=>{const s=new Set(a.map(id));return [...a,...b.filter(x=>!s.has(id(x)))]};
// Zwei Stände zusammenführen: Listen vereinen, bei einzelnen Werten gewinnt a
function kMerge(a,b){
  const o={...b,...a};
  if(a.sb_journal||b.sb_journal)o.sb_journal=kUnion(a.sb_journal,b.sb_journal,e=>e.id).sort((x,y)=>(y.at||0)-(x.at||0)).slice(0,100);
  if(a.sb_ck||b.sb_ck){const x=a.sb_ck||{},y=b.sb_ck||{};o.sb_ck={...y,...x,recipes:kUnion(x.recipes,y.recipes,r=>r.url),folders:kUnion(x.folders,y.folders,f=>f.id)}}
  const p=a.sb_pet,q=b.sb_pet;if(p&&q)o.sb_pet=(q.active&&!p.active)||(!!q.active===!!p.active&&(q.xp||0)>(p.xp||0))?q:p;
  return o;
}
async function kApi(body){
  const r=await fetch(KONTO_API,{method:'POST',headers:{'Content-Type':'application/json',apikey:SB_KEY},body:JSON.stringify(body)});
  return {s:r.status,...await r.json().catch(()=>({}))};
}
const kSave=()=>LS.set('sb_konto',konto);
// Neu laden nur, wenn gerade niemand etwas eintippt oder liest
const kRuhig=()=>['bake','calc','more'].includes(curTab)&&!timeTouched&&!ueb&&['ask','onb','vid'].every(i=>$(i).hidden)&&!/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName||'');
async function kSync(){
  if(!konto||syncBusy||syncStop||ueb||navigator.onLine===false)return;
  syncBusy=true;
  try{
    const o=kCollect(),h=kHash(JSON.stringify(o));
    const r=h!==konto.h?await kApi({action:'sichern',schluessel:konto.key,rev:konto.rev,daten:o}):await kApi({action:'laden',schluessel:konto.key,rev:konto.rev});
    if(!konto||syncStop)return;
    if(r.s===401){konto=null;LS.del('sb_konto');drawKonto();toast(tr('Du wurdest abgemeldet. Deine Daten auf diesem Gerät sind noch da.'));return}
    if(r.s===413){konto.voll=true;kSave();drawKonto();return}
    if(r.s===409||(r.s===200&&r.daten)){ // ein anderes Gerät war schneller
      if(!kRuhig()||kHash(JSON.stringify(kCollect()))!==h)return; // nächste Runde
      const neu=r.s===409?kMerge(o,r.daten||{}):r.daten;
      kApply(neu);konto.rev=r.rev;konto.h=r.s===409?'':kHash(JSON.stringify(kCollect()));konto.at=Date.now();kSave();syncStop=true;location.reload();return;
    }
    if(r.s===200){konto.rev=r.rev;konto.h=h;konto.at=Date.now();delete konto.voll;kSave();if(curTab==='konto')drawKonto()}
  }catch{}finally{syncBusy=false}
}
setInterval(()=>{if(!document.hidden&&konto&&kHash(JSON.stringify(kCollect()))!==konto.h)kSync()},15000);
document.addEventListener('visibilitychange',()=>kSync());addEventListener('online',()=>kSync());

/* ---------- screame-Anmeldung (Supabase Auth, ohne Bibliothek) ---------- */
const KERR={invalid_credentials:'E-Mail oder Passwort stimmt nicht.',email_not_confirmed:'Bestätige zuerst deine E-Mail. Schau auch im Spam-Ordner.',weak_password:'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.',
  over_email_send_rate_limit:'Gerade zu viele Mails. Versuch es in ein paar Minuten nochmal.',over_request_rate_limit:'Zu viele Versuche. Warte kurz.',user_already_exists:'Zu dieser E-Mail gibt es schon ein Konto. Melde dich an.',
  email_address_invalid:'Diese E-Mail-Adresse geht nicht.',otp_expired:'Der Code ist abgelaufen oder stimmt nicht. Fordere eine neue Mail an.',same_password:'Das ist dein altes Passwort. Nimm ein neues.',signup_disabled:'Registrieren ist gerade aus.',captcha_failed:'Die Sicherheitsprüfung hat nicht geklappt. Versuch es nochmal.'};
const kFail=k=>Object.assign(new Error(tr(k)),{k:true});
let tsLoad=null,tsPre=null,tsAt=0;
function tsScript(){return tsLoad||(tsLoad=new Promise((ok,no)=>{if(window.turnstile)return ok(window.turnstile);
  const s=document.createElement('script');s.src='https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';s.async=true;s.onload=()=>ok(window.turnstile);s.onerror=()=>{tsLoad=null;no(new Error('ts'))};document.head.appendChild(s)}))}
async function tsToken(){const t=await tsScript();return new Promise((ok,no)=>{
  const box=document.createElement('div');box.className='tsbox';document.body.appendChild(box);let id;const weg=()=>{try{t.remove(id)}catch{}box.remove()},bad=()=>{weg();no(kFail(KERR.captcha_failed))};
  id=t.render(box,{sitekey:TS_KEY,appearance:'interaction-only',callback:x=>{weg();ok(x)},'error-callback':bad,'timeout-callback':bad})})}
// Prüfung schon beim Öffnen des Formulars starten, damit der Knopf nicht warten muss
function tsVorab(){if(tsPre&&Date.now()-tsAt<24e4)return;tsAt=Date.now();tsPre=tsToken().catch(()=>null)}
async function scAuth(pfad,body,o={}){
  if(/^(signup|token|resend|recover)/.test(pfad)){
    let t=tsPre&&Date.now()-tsAt<24e4?await tsPre:null;tsPre=null;
    if(!t)try{t=await tsToken()}catch(e){if(e.k)throw e} // Skript blockiert: der Server entscheidet
    if(t)body={...body,gotrue_meta_security:{captcha_token:t}};
  }
  const r=await fetch(SC_URL+'/auth/v1/'+pfad,{method:o.method||'POST',headers:{apikey:SC_KEY,'Content-Type':'application/json',...(o.token?{Authorization:'Bearer '+o.token}:{})},body:JSON.stringify(body)});
  const j=await r.json().catch(()=>({}));
  if(!r.ok)throw kFail(KERR[j.error_code]||KERR[j.code]||'Das hat nicht geklappt. Versuch es später nochmal.');
  return j;
}
const KREDIR='?redirect_to='+encodeURIComponent(KONTOSEITE);
async function kLogin(token){
  const r=await kApi({action:'anmelden',token});
  scAuth('logout?scope=local',{},{token}).catch(()=>{}); // das screame-Token wird nicht mehr gebraucht
  if(r.s!==200)throw kFail('Das hat nicht geklappt. Versuch es später nochmal.');
  LS.del('sb_wartet');
  const da=r.daten&&Object.keys(r.daten).length>0;
  konto={mail:kMail,key:r.schluessel,rev:r.rev,h:'',at:0};
  if(da){const neu=kMerge(r.daten,kCollect());syncStop=true;kApply(neu);kSave();LS.set('sb_hallo',1);if(LS.get('sb_tut',0))LS.del('sb_first');location.reload();return}
  kSave();kPw='';drawKonto();toast(tr('Angemeldet. Deine Daten werden ab jetzt gesichert.'));
  await kSync();if(LS.get('sb_first',0))firstDone();
}
let kPw='';

/* ---------- Seite ---------- */
const kFeld=(id,typ,label,ac,extra='')=>`<label>${esc(tr(label))}<input id="${id}" type="${typ}" autocomplete="${ac}" ${extra}></label>`;
function drawKonto(){
  const first=!!LS.get('sb_first',0),el=$('kBox'),alt=$('kMail')?.value;if(alt!==undefined&&alt)kMail=alt.trim();
  $('mKonto').textContent=konto?tr('Angemeldet, deine Daten sind gesichert'):tr('Daten sichern und auf jedem Handy nutzen');
  $('kBack').hidden=first;let h='';
  const msg=`<p class="kmsg" role="alert"${kMsg?'':' hidden'}>${esc(kMsg)}</p>`,mail=kFeld('kMail','email','E-Mail','email',`inputmode="email" maxlength="80" value="${esc(kMail)}"`);
  const zeig=`<label class="chk"><input type="checkbox" id="kZeig">${esc(tr('Passwort zeigen'))}</label>`,code=kFeld('kCode','text','Code aus der Mail','one-time-code','inputmode="numeric" maxlength="12"');
  const go=t=>`<button class="btn main" type="submit">${esc(tr(t))}</button>`,link=(a,t)=>`<button class="link" type="button" data-k="${a}">${esc(tr(t))}</button>`;
  if(konto){
    h=`<h2>${esc(tr('Konto'))}</h2><p>${esc(tr('Angemeldet mit {0}.',konto.mail))}</p>
<p class="muted">${esc(konto.voll?tr('Deine Sicherung ist zu groß. Neue Änderungen werden nicht gesichert. Exportiere deine Daten in den Optionen.'):konto.at?tr('Zuletzt gesichert: {0}',hhmm(konto.at)):tr('Wird gesichert, sobald du Netz hast.'))}</p>
<p class="muted">${esc(tr('Gesichert werden Plan, Rezepte, Tagebuch, Starter und Einstellungen. Fotos und der Chat bleiben auf diesem Gerät.'))}</p>
<button class="btn ghost" type="button" data-k="jetzt">${esc(tr('Jetzt sichern'))}</button>
<div class="klinks">${link('aus','Abmelden')}${link('weg','Sicherung löschen')}<a class="link" href="${KONTOSEITE}" target="_blank" rel="noopener">${esc(tr('Konto auf screame.de verwalten'))}</a></div>`;
  }else if(kView==='code'||kView==='reset'){
    h=`<h2>${esc(tr(kView==='code'?'Fast fertig':'Neues Passwort'))}</h2><p>${esc(tr(kView==='code'?'Wir haben dir einen Code an {0} geschickt. Gib ihn hier ein.':'Falls es zu {0} ein Konto gibt, haben wir dir einen Code geschickt.',kMail))}</p>
<form id="kForm" novalidate>${code}${kView==='reset'?kFeld('kPw','password','Neues Passwort','new-password','maxlength="72"')+zeig:''}${msg}${go(kView==='code'?'Bestätigen':'Passwort speichern')}</form>
<p class="muted">${esc(tr('Nichts da? Schau im Spam-Ordner. Die Mail kommt von noreply@screame.de.'))}</p><div class="klinks">${kView==='code'?link('nochmal','Neuen Code senden'):''}${link('an','Zum Anmelden')}</div>`;
  }else{
    const neu=kView==='neu';if(curTab==='konto')tsVorab();
    h=`<h2>${esc(tr(neu?'Sichere deine Brote':'Willkommen zurück'))}</h2>
<p class="muted">${esc(tr(neu?'Mit einem Konto sind Rezepte, Tagebuch und Starter auch auf dem nächsten Handy da.':'Melde dich mit deinem screame-Konto an. Es ist dasselbe wie in Gymlimpix.'))}</p>
<div class="seg"><button type="button" data-k="neu" class="${neu?'on':''}">${esc(tr('Konto erstellen'))}</button><button type="button" data-k="an" class="${neu?'':'on'}">${esc(tr('Anmelden'))}</button></div>
<form id="kForm" novalidate>${mail}${kFeld('kPw','password','Passwort',neu?'new-password':'current-password','maxlength="72"')}${zeig}${msg}${go(neu?'Konto erstellen':'Anmelden')}</form>
${neu?`<p class="muted">${esc(tr('Mindestens 8 Zeichen. Danach schicken wir dir einen Code per Mail. Das Konto gilt auch für Gymlimpix und screame.de.'))}</p>`:`<div class="klinks">${link('vergessen','Passwort vergessen?')}</div>`}
<p class="muted"><a href="datenschutz.html${LANG==='en'?'#en':''}" target="_blank" rel="noopener">${esc(tr('Datenschutz'))}</a></p>`;
  }
  if(first&&!konto)h+=`<button class="btn ghost" type="button" data-k="ohne">${esc(tr('Ohne Konto weiter'))}</button>`;
  el.innerHTML=h;
}
const kGo=(v,m='')=>{kView=v;kMsg=m;drawKonto();scrollTo(0,0)};
const kShow=m=>{kMsg=m;const e=document.querySelector('.kmsg');if(e){e.textContent=m;e.hidden=!m}};
async function kRun(fn){
  if(kBusy)return;kBusy=true;kShow('');const b=document.querySelector('#kForm .btn');if(b)b.disabled=true;
  try{await fn()}catch(e){const m=e.k?e.message:tr('Keine Verbindung. Versuch es später nochmal.');if($('kForm'))kShow(m);else toast(m)}
  finally{kBusy=false;const b=document.querySelector('#kForm .btn');if(b)b.disabled=false}
}
const kCode=()=>{const c=$('kCode').value.replace(/\s/g,'');if(c.length<6)throw kFail('Gib den Code aus der Mail ein.');return c};
const kNeuPw=()=>{const p=$('kPw').value;if(p.length<8)throw kFail('Das Passwort braucht mindestens 8 Zeichen.');return p};
const kLies=()=>{const m=$('kMail').value.trim().toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(m))throw kFail('Das sieht nicht nach einer E-Mail aus.');return kMail=m};
$('kBox').addEventListener('submit',e=>{e.preventDefault();kRun(async()=>{
  if(kView==='neu'){
    const email=kLies(),password=kNeuPw(),j=await scAuth('signup'+KREDIR,{email,password}),u=j.user||j;
    // Schon ein Konto da: Supabase liefert dann keine Identitäten und schickt keine Mail
    if(Array.isArray(u.identities)&&!u.identities.length)return kGo('an',tr('Zu dieser E-Mail gibt es schon ein Konto. Melde dich an.'));
    LS.set('sb_wartet',{mail:email,bis:Date.now()+36e5});kGo('code');
  }else if(kView==='an'){
    const email=kLies(),password=$('kPw').value;if(!password)throw kFail('Gib dein Passwort ein.');
    await kLogin((await scAuth('token?grant_type=password',{email,password})).access_token);
  }else if(kView==='code')await kLogin((await scAuth('verify',{type:'signup',email:kMail,token:kCode()})).access_token);
  else{
    const token=kCode(),password=kNeuPw();if(!kPw)kPw=(await scAuth('verify',{type:'recovery',email:kMail,token})).access_token; // Code gilt nur einmal, bei zu schwachem Passwort weiterverwenden
    await scAuth('user',{password},{method:'PUT',token:kPw});await kLogin(kPw);
  }
})});
$('kBox').addEventListener('change',e=>{if(e.target.id==='kZeig')$('kPw').type=e.target.checked?'text':'password'});
$('kBox').addEventListener('click',e=>{const a=e.target.closest('[data-k]')?.dataset.k;if(!a||kBusy)return;
  if(a==='neu'||a==='an'){LS.del('sb_wartet');kPw='';kGo(a)}
  else if(a==='ohne')firstDone();
  else if(a==='vergessen')kRun(async()=>{const email=kLies();await scAuth('recover'+KREDIR,{email});kPw='';kGo('reset')});
  else if(a==='nochmal')kRun(async()=>{await scAuth('resend'+KREDIR,{type:'signup',email:kMail});toast(tr('Neuer Code ist unterwegs.'))});
  else if(a==='jetzt')(async()=>{konto.h='';await kSync();toast(konto&&konto.h?tr('Gesichert.'):tr('Keine Verbindung. Versuch es später nochmal.'))})();
  else if(a==='aus')(async()=>{if(!await ask(tr('Abmelden? Deine Daten bleiben auf diesem Gerät und in deinem Konto.'),{ok:tr('Abmelden')}))return;
    await kSync();const k=konto?.key;konto=null;LS.del('sb_konto');kGo('an');if(k)kApi({action:'abmelden',schluessel:k}).catch(()=>{})})();
  else if(a==='weg')(async()=>{if(!await ask(tr('Sicherung wirklich vom Server löschen? Du wirst auf allen Geräten abgemeldet. Die Daten auf diesem Gerät bleiben.'),{ok:tr('Löschen'),danger:true}))return;
    try{const r=await kApi({action:'loeschen',schluessel:konto.key});if(r.s!==200)throw 0;konto=null;LS.del('sb_konto');kGo('an');toast(tr('Die Sicherung ist gelöscht.'))}catch{toast(tr('Keine Verbindung. Versuch es später nochmal.'))}})();
});

/* ---------- Erster Start: Niveau, dann Konto, dann Tutorial ---------- */
function firstStart(){LS.set('sb_first',1);document.documentElement.classList.add('first');kView='neu';goTab('konto')}
function firstDone(){LS.del('sb_first');LS.del('sb_wartet');document.documentElement.classList.remove('first');if(LS.get('sb_tut',0))goTab('bake');else openTour()}
{const w=LS.get('sb_wartet',null);
  if(w&&w.bis>Date.now()&&!konto){kMail=w.mail;kView='code'} // App wurde beim Wechsel in die Mail-App neu geladen
  else if(w)LS.del('sb_wartet');
  if(LS.get('sb_first',0)&&LEVEL){if(konto)firstDone();else{document.documentElement.classList.add('first');goTab('konto',true)}}
  else if(kView==='code')goTab('konto',true);
  if(LS.get('sb_hallo',0)){LS.del('sb_hallo');toast(tr('Angemeldet. Deine Daten sind da.'))}}
drawKonto();kSync();
