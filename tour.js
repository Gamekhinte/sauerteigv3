'use strict';
/* Geführtes Tutorial: Hanz zeigt auf echte Knöpfe, und der Nutzer tippt selbst. Dafür läuft ein Übungsplan (ueb=true).
   Er wird nicht gesichert, meldet sich nicht und ist am Ende weg. Ein echter Plan liegt solange in sb_ueb.
   v: Nummer der Aufnahme tut/t-de-N.mp3. klick: weiter geht es nur mit dem markierten Knopf. frei: Ziel darf bedient werden. */
const TOUR=[
  {tab:'bake',t:'Hallo, ich bin Hefe Hanz. Ich zeige dir kurz, wie LilDough funktioniert.',v:1,u:'Wir planen zusammen ein Brot zur Übung. Danach ist alles wie vorher.'},
  {tab:'bake',z:()=>$('bread').closest('label'),frei:1,t:'Hier wählst du dein Brot.',u:'Such dir eins aus oder lass es so.'},
  {tab:'bake',z:()=>document.querySelector('[data-st="1"]'),klick:1,t:'Für wie viele Leute backst du?',u:'Tippe einmal auf Plus.',vor:()=>setAmt('p')},
  {tab:'bake',z:()=>$('start').closest('label'),frei:1,t:'Sag mir einfach, wann dein Brot fertig sein soll. Ich rechne rückwärts und sage dir, wann du anfangen musst.',v:2,vor:()=>{timeTouched=false;setMode('end')}},
  {tab:'bake',z:()=>$('makePlan'),klick:1,t:'Das war schon alles.',u:'Tippe auf „Plan erstellen“.'},
  {tab:'bake',z:()=>$('doneBtn'),klick:1,t:'Das ist dein erster Schritt. Im Glas siehst du, wie weit er ist.',u:'Tu so, als wärst du fertig: Tippe auf „Schritt erledigt“.'},
  {tab:'bake',z:()=>$('backBtn'),klick:1,t:'Vertippt? Kein Problem.',u:'Tippe auf „Einen Schritt zurück“.'},
  {tab:'bake',z:()=>$('remBox'),frei:1,t:'Für jeden Schritt bekommst du eine Erinnerung, auch wenn die App zu ist. Tippe dafür im Plan auf Aktivieren.',v:3,u:'Das kannst du auch später machen.',vor:()=>{$('remBox').open=true}},
  {tab:'bake',z:()=>$('quietBox'),t:'Schläfst du nachts? Trag unter Ruhezeit ein, wann nichts anstehen soll. Dann startet kein Schritt mitten in der Nacht.',v:4,vor:()=>{$('quietBox').open=false}},
  {tab:'bake',z:()=>document.querySelector('nav [data-tab=more]'),klick:1,t:'Unter Mehr findest du den Brot-Coach, deinen Starter, deine Rezepte und die Optionen.',v:5,u:'Tippe auf „Mehr“.'},
  {tab:'more',z:()=>document.querySelector('.menu [data-go=pet]'),klick:1,t:'Hier wohne ich.',u:'Tippe auf „Starter“.'},
  {tab:'pet',z:()=>pet.active?$('petFeed'):$('petNew'),t:'Trag hier ein, wenn du deinen Starter fütterst. Dann wachse ich mit und sage dir, wann er bereit ist.'},
  {tab:'bake',z:()=>document.querySelector('header .hb'),t:'Dein Niveau kannst du in den Optionen jederzeit ändern. Es bestimmt, welche Begriffe und Einstellungen du siehst. Alles dort wirkt sofort auf die ganze App.',v:6,u:'Der Übungsplan ist jetzt weg. Viel Spaß beim Backen!',ende:1}];
let toI=0,toEl=null,toBox=null,toHole=null,toRaf=0,toTok=0,toPers='';

async function toSpeak(s){
  const tok=++toTok,h=toBox.querySelector('.hz'),f=s.v&&`tut/t-${LANG}-${s.v}.mp3`;aStop();
  if(f&&await aProbe(f)){
    await V.unlockP;await vWire();if(tok!==toTok)return;
    V.audio.src=f;V.audio.onended=()=>{if(tok===toTok)hzMouth(h,false)};
    try{await V.audio.play();if(tok!==toTok)return;hzMouth(h,true,!!V.an);if(V.an)vLip(h);return}catch{}
  }
  if(tok===toTok)hzTalkFor(toBox,Math.min(3500,s.t.split(' ').length*260));
}
function toPlace(){ // läuft mit, weil die Seite scrollt und Bereiche auf- und zugehen
  if(!toBox)return;const W=innerWidth,H=innerHeight,kh=toBox.offsetHeight,r=toEl&&toEl.isConnected&&toEl.getClientRects().length?toEl.getBoundingClientRect():null;
  if(!r){toHole.classList.add('voll');toBox.style.top=Math.max(8,(H-kh)/2)+'px'}
  else{
    toHole.classList.remove('voll');const x=Math.max(4,r.left-6),y=Math.max(4,r.top-6),x2=Math.min(W-4,r.right+6),y2=Math.min(H-4,r.bottom+6);
    Object.assign(toHole.style,{left:x+'px',top:y+'px',width:x2-x+'px',height:Math.max(0,y2-y)+'px'});
    toBox.style.top=(H-y2>=kh+18?y2+10:y>=kh+18?y-kh-10:H-kh-8)+'px';
  }
  toRaf=requestAnimationFrame(toPlace);
}
function toShow(){
  const s=TOUR[toI];
  if(s.ende)toPlanWeg();
  if(s.tab&&curTab!==s.tab)goTab(s.tab,true);
  s.vor?.();toEl=s.z?s.z():null;
  toEl?.scrollIntoView({block:'center',behavior:'instant'});
  const last=toI===TOUR.length-1;
  toBox.querySelector('.tonr').textContent=tr('{0} von {1}',toI+1,TOUR.length);
  toBox.querySelector('.tot').innerHTML=`<p>${esc(tr(s.t))}</p>${s.u?`<p class="tou">${esc(tr(s.u))}</p>`:''}`;
  const b=toBox.querySelector('.btn');b.hidden=!!s.klick;b.textContent=last?tr('Los geht’s'):tr('Weiter');
  toHole.classList.toggle('puls',!!s.klick);
  if(!s.klick)b.focus({preventScroll:true});else toEl?.focus({preventScroll:true});
  toSpeak(s);
}
function toNext(){vUnlock();if(toI>=TOUR.length-1)return closeTour();toI++;toShow()}
// Nur die Karte und das markierte Ziel reagieren, alles andere ist gesperrt
function toGate(e){
  if(!toBox||toBox.contains(e.target)||e.target.closest?.('#ask'))return;
  const s=TOUR[toI],drin=toEl&&toEl.contains(e.target);
  if(drin&&s.klick){if(e.type==='click')setTimeout(()=>toBox&&toNext(),60);return}
  if(drin&&s.frei)return;
  e.preventDefault();e.stopPropagation();
}
const toKey=e=>{if(e.key==='Escape'&&$('ask').hidden)closeTour()};
function toPlanWeg(){ // Übungsplan weg, echter Plan zurück
  if(!ueb)return;const s=LS.get('sb_ueb',{});plan=s.plan||null;
  if(plan)LS.set('sb_plan',plan);else LS.del('sb_plan');
  LS.del('sb_ueb');ueb=false;overdue=false;$('persons').value=toPers||4;timeTouched=false;render();setMode('end');
}
function openTour(){
  if(toBox)return;
  LS.set('sb_ueb',{plan});ueb=true;plan=null;LS.del('sb_plan');toPers=$('persons').value;render();$('banner').hidden=true;
  document.documentElement.classList.add('tour');
  toHole=document.createElement('div');toHole.className='tohole voll';
  toBox=document.createElement('div');toBox.className='tobox';toBox.setAttribute('role','dialog');toBox.setAttribute('aria-label',tr('Tutorial'));
  toBox.innerHTML=`<div class="tohead"><span class="tonr"></span><button type="button" class="link">${esc(tr('Beenden'))}</button></div><div class="torow">${hanzSVG({label:'Hefe Hanz'})}<div class="tot" aria-live="polite"></div></div><button type="button" class="btn"></button>`;
  document.body.append(toHole,toBox);
  toBox.querySelector('.link').onclick=closeTour;toBox.querySelector('.btn').onclick=toNext;
  ['mousedown','click'].forEach(t=>document.addEventListener(t,toGate,true));document.addEventListener('keydown',toKey);
  toI=0;vUnlock('tut/t-'+LANG+'-1.mp3');toShow();toPlace();
}
function closeTour(){
  if(!toBox)return;toTok++;aStop();cancelAnimationFrame(toRaf);
  ['mousedown','click'].forEach(t=>document.removeEventListener(t,toGate,true));document.removeEventListener('keydown',toKey);
  toBox.remove();toHole.remove();toBox=toHole=toEl=null;document.documentElement.classList.remove('tour');
  toPlanWeg();LS.set('sb_tut',1);goTab('bake');if(typeof kSync==='function')kSync();
}
$('tutAgain').onclick=openTour;
