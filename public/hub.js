// Relikvie Aréna — hub: sign-in, character, inventory, skill tree, market, shop, leaderboard and match rewards.
import * as D from './data.js';
import * as Social from './social.js';
import * as Snd from './audio.js';
import * as Cfg from './settings.js';
import {isEn} from './i18n.js';
import {AWAY,HOME,awake,goLive} from './site.js';

const $=s=>document.querySelector(s);
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ICONS={
  slash:'<path d="M6 26 22 6M12 28 28 10"/>',eye:'<path d="M3 16s5-8 13-8 13 8 13 8-5 8-13 8S3 16 3 16Z"/><circle cx="16" cy="16" r="3.5"/><path d="M5 27 27 5"/>',
  arrow:'<path d="M5 27 25 7M17 6h9v9M5 22l5 5M9 19l4 4"/>',bolt:'<path d="m18 3-10 15h7l-2 11 11-16h-7Z"/>',
  anchor:'<path d="M16 6v21M10 11h12M6 18c0 6 5 9 10 9s10-3 10-9"/><circle cx="16" cy="5" r="2"/>',charge:'<path d="M4 16h18M15 8l9 8-9 8M4 10v12"/>',
  dome:'<path d="M4 24a12 12 0 0 1 24 0Z M10 24a6 6 0 0 1 12 0"/>',slam:'<path d="M16 3v14M10 11l6 6 6-6M3 26h26M7 21l-3 5M25 21l3 5"/>',
  nano:'<circle cx="9" cy="10" r="2"/><circle cx="21" cy="8" r="2"/><circle cx="15" cy="17" r="2"/><circle cx="8" cy="23" r="2"/><circle cx="23" cy="22" r="2"/><circle cx="16" cy="16" r="12"/>',
  heal:'<path d="M12 5h8v7h7v8h-7v7h-8v-7H5v-8h7Z"/>',emp:'<circle cx="16" cy="16" r="3"/><path d="M9 9a10 10 0 0 0 0 14M23 9a10 10 0 0 1 0 14M5 5a16 16 0 0 0 0 22M27 5a16 16 0 0 1 0 22"/>',
  chain:'<path d="M4 6l8 7-5 4 9 9M16 26l4-7 8 3"/>',
  double:'<path d="M5 7l12 12M27 7 15 19M9 25l3-3M23 25l-3-3"/><circle cx="16" cy="20" r="2"/>',
  dodge:'<path d="M4 22c6 0 8-12 16-12M16 6l5 4-5 4"/><path d="M4 27h10" stroke-dasharray="2 3"/>',
  decon:'<path d="M16 4 6 8v8c0 6 4 10 10 12 6-2 10-6 10-12V8Z"/><path d="M11 16h10M16 11v10"/>',
  beacon:'<circle cx="16" cy="13" r="3"/><path d="M10 7a8 8 0 0 0 0 12M22 7a8 8 0 0 1 0 12M16 16v12M11 28h10"/>',
  cleave:'<path d="M5 22a14 14 0 0 1 22 0M8 26l18-16M16 6v6"/>',rend:'<path d="M6 26 26 6M10 8l2 6M18 18l2 6M22 10l4 2"/><circle cx="9" cy="24" r="2"/>',
  drive:'<path d="M4 16h20M18 9l7 7-7 7M4 10l6 6-6 6"/>',ambush:'<circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="3"/><path d="M16 2v6M16 24v6M2 16h6M24 16h6"/>',
  feint:'<path d="M9 6c-4 4-4 16 0 20M23 6c4 4 4 16 0 20M16 8v16" stroke-dasharray="3 3"/>',scatter:'<path d="M5 27 16 16M16 16l12-4M16 16l10 8M16 16l6-12M16 16 4 9"/>',
  arcs:'<path d="M4 20l6-8 5 7 5-9 4 6 4-4"/>',leak:'<path d="M16 4c-4 6-8 10-8 15a8 8 0 0 0 16 0c0-5-4-9-8-15Z M12 20h8"/>',
  pulse:'<circle cx="16" cy="16" r="4"/><circle cx="16" cy="16" r="9"/><circle cx="16" cy="16" r="14" stroke-dasharray="4 3"/>',
  bulwark:'<path d="M6 8h20v8c0 6-5 10-10 12-5-2-10-6-10-12Z M11 14h10M11 19h10"/>',patch:'<path d="M8 12l12 12M12 8l12 12M6 18l8 8M18 6l8 8"/>',
  intercept:'<path d="M4 24 14 14M14 14h-6M14 14v6"/><path d="M18 6h8v8l-4 6h-8v-8Z"/>',
  striker:'<path d="M6 27 25 8M15 8h10v10M9 7l4 5M24 23l4 4"/>',guardian:'<path d="M7 6h18v12l-9 9-9-9Z M11 12h10M16 12v11"/>',technician:'<rect x="9" y="9" width="14" height="14" rx="2"/><path d="M13 4v5M19 4v5M13 23v5M19 23v5M4 13h5M4 19h5M23 13h5M23 19h5"/>',
  pyro:'<path d="M16 3c2 5 8 8 8 15a8 8 0 0 1-16 0c0-4 2-6 4-8 0 3 1 5 3 5-1-4 0-9 1-12Z"/><path d="M13 22a3 3 0 0 0 6 0c0-2-1-3-3-5-2 2-3 3-3 5Z"/>',
  flame:'<path d="M4 16c4-1 6-5 9-5M4 16c4 1 6 5 9 5M13 11c5 0 9 2 15 5-6 3-10 5-15 5"/><path d="M18 14l3 2-3 2"/>',
  firezone:'<ellipse cx="16" cy="23" rx="12" ry="4"/><path d="M11 21c0-4 2-5 2-9 2 2 3 4 3 6 1-2 1-4 0-7 3 3 5 6 5 10"/>',
  blink:'<path d="M4 24h7M6 19h5" stroke-dasharray="2 2"/><path d="M14 22 26 10M20 9h7v7"/><circle cx="12" cy="24" r="2"/>',
  inferno:'<circle cx="16" cy="16" r="4"/><path d="M16 2c1 3 3 4 3 7M30 16c-3 1-4 3-7 3M16 30c-1-3-3-4-3-7M2 16c3-1 4-3 7-3M6 6c3 1 4 3 5 5M26 26c-3-1-4-3-5-5M26 6c-1 3-3 4-5 5M6 26c1-3 3-4 5-5"/>',
  // Kryonik: a snowflake, a frost cone, an ice shield, a mine and a frozen burst
  cryo:'<path d="M16 3v26M5 9.5l22 13M5 22.5l22-13M13 5l3 3 3-3M13 27l3-3 3 3M5 13l4 1-1 4M27 19l-4-1 1-4M5 19l4-1-1-4M27 13l-4 1 1 4"/>',
  frostcone:'<path d="M4 16 27 7M4 16l23 9"/><path d="M14 13v6M20 11v10M12 16h10M17 13l3 3-3 3"/>',
  iceshield:'<path d="M16 4 26 8v8c0 6-5 10-10 12-5-2-10-6-10-12V8Z"/><path d="M16 10v12M11 13l10 6M11 19l10-6"/>',
  icemine:'<circle cx="16" cy="18" r="7"/><path d="M16 4v4M16 11v14M10 15l12 6M10 21l12-6M8 6l3 3M24 6l-3 3"/>',
  freeze:'<path d="M16 2v28M3 9l26 14M3 23 29 9"/><circle cx="16" cy="16" r="5"/><path d="M12 4l4 3 4-3M12 28l4-3 4 3"/>',
  iceslide:'<path d="M4 24h22" /><path d="M6 20c5 0 8-9 15-9M18 7l4 4-4 4"/><path d="M8 28l2-4M14 28l2-4M20 28l2-4"/>',
  // Hákař: a hook on a chain, a chain leap, a shackle and a vortex of chains
  hook:'<path d="M16 3v12"/><path d="M16 15c-6 0-8 5-6 9 2 4 9 4 11 0 1-2 0-4-2-5"/><path d="M19 19l3-2"/><circle cx="16" cy="4" r="1.5"/>',
  chainleap:'<path d="M4 26l6-6M12 18l4-4M18 12l4-4" /><path d="M20 6h7v7"/><circle cx="7" cy="23" r="2"/><circle cx="14" cy="16" r="2"/>',
  shackle:'<circle cx="9" cy="16" r="5"/><circle cx="23" cy="16" r="5"/><path d="M14 16h4"/>',
  vortex:'<path d="M16 16m-2 0a2 2 0 1 0 4 0 6 6 0 1 0-12 0 10 10 0 1 0 20 0 13 13 0 0 0-13-13"/><path d="M27 5l-3 3"/>'
};
export const svg=k=>`<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[k]}</svg>`;
const hex=c=>'#'+c.toString(16).padStart(6,'0');
const num=n=>Math.round(n).toLocaleString('cs-CZ');
const store={get(k,d){try{const v=localStorage.getItem('rel.'+k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem('rel.'+k,JSON.stringify(v))}catch{}}};

{const r=new URLSearchParams(location.search).get('ref');if(D.REF_RE.test(r||'')&&!(store.get('ref',null)?.at>Date.now()-30*864e5))store.set('ref',{c:r,at:Date.now()})}
if(new URLSearchParams(location.search).get('tut')==='1')store.set('tutDone',true);
const refCode=()=>{const r=store.get('ref',null);return r&&D.REF_RE.test(r.c||'')&&r.at>Date.now()-30*864e5?r.c:null};
export const H={token:store.get('token',null),profile:null,guest:false,offline:false,tab:'play',cb:null,
  cls:store.get('cls','striker'),play:store.get('play',{mode:'arena',map:'core',boss:'collector',diff:'normal'}),guestName:store.get('nick',''),
  inv:{slot:'',minR:0,sel:null},tree:{cls:null,draft:null},mk:{slot:'',r:'',sort:'price',mine:false,list:null},top:null};
if(!D.CLASSES[H.cls])H.cls='striker';
if(!H.play||typeof H.play!=='object')H.play={mode:'arena',map:'core',boss:'collector',diff:'normal'};

async function api(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(H.token?{Authorization:'Bearer '+H.token}:{})},body:body?JSON.stringify(body):undefined});
  let j={};try{j=await r.json()}catch{}
  if(!r.ok){if(r.status===401&&H.token&&!path.includes('/login')){Social.disconnect();H.token=null;store.set('token',null);H.profile=null;showAuth()}throw new Error(j.error||'Chyba serveru.')}
  return j;
}
async function act(name,body,okMsg){
  try{const j=await api('/api/act/'+name,body);H.profile=j.profile;if(okMsg)toast(typeof okMsg==='function'?okMsg(j):okMsg);renderHub();return j}
  catch(e){toast(e.message,true);return null}
}
let toastT;
export function toast(msg,bad){const t=$('#toast');t.textContent=msg;t.className=bad?'bad':'';t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3500)}
export const token=()=>H.token;
// a random key for this browser's guest progress (see GUEST_DAYS); it carries no identity and goes only to our server
export function guestKey(){let k=store.get('gk',null);if(typeof k!=='string'||!/^[a-f0-9]{24}$/.test(k)){k=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,'0')).join('');store.set('gk',k)}return k}
export function goRegister(){authMode='register';H.guest=false;showAuth()}
export const profile=()=>H.profile;
export const playerClass=()=>H.cls;
export const isOffline=()=>H.offline;
export function setProfile(p){if(p){H.profile=p;H.cls=p.cls||H.cls}}

export async function init(cb){
  H.cb=cb;if(AWAY){H.offline=H.waking=true;wake();return showAuth()}
  try{const r=await fetch('/api/status',{cache:'no-store'});if(!r.ok)throw 0;await r.json()}catch{H.offline=true}
  if(!H.offline&&H.token){try{H.profile=(await api('/api/me')).profile;H.cls=H.profile.cls;return showHub()}catch{}}
  showAuth();
}

// ---------- the stand-in copy on another web (see site.js) ----------
// Asks until the server answers, then reloads: the first script of the page opens the live game. A match in progress is
// played to the end, the reload waits for the way back to the menu.
async function wake(){
  const t0=Date.now();
  while(Date.now()-t0<15*60000){
    if(await awake()){H.live=true;if(!$('#auth').hidden||!$('#hub').hidden)goLive();return}
    if(H.waking&&Date.now()-t0>3*60000){H.waking=false;if(!$('#auth').hidden)showAuth();else if(!$('#hub').hidden)renderHub()}
    await new Promise(r=>setTimeout(r,3000))}
}

export const toLive=()=>{if(H.live)goLive();return!!H.live};

// ---------- sign-in ----------
let authMode='login';
export function showAuth(){
  if(H.live)return goLive();
  H.cb.showOnly('auth');
  const b=$('#authBody');
  if(H.waking){
    b.innerHTML=`<div class="authbox now"><button class="go big" id="nowBtn" type="button">Hrát hned</button><p class="help">Bez registrace, rovnou do hry proti botům.</p></div>
      <div class="authbox"><b>Server se probouzí</b><p class="help">Trvá to asi minutu. Online hra s ostatními, účty a postup se pak zapnou samy.</p></div>`;
    $('#nowBtn').onclick=()=>playNow('');return;
  }
  if(H.offline){
    b.innerHTML=`<div class="authbox"><b>Server není dostupný</b><p class="help">Účty, inventář, tržiště a online hra fungují, jen když stránku otevřeš ze spuštěného serveru Relikvie Aréna. Bez něj si můžeš zahrát trénink proti botům ve všech režimech, postup se ale neukládá.</p>
      <div><button class="go" id="offBtn" type="button">Trénink proti botům</button></div></div>`;
    $('#offBtn').onclick=()=>{H.guest=true;showHub()};return;
  }
  const reg=authMode==='register',invite=roomFromUrl();
  b.innerHTML=`<div class="authbox now"><button class="go big" id="nowBtn" type="button">${invite?`Připojit se do místnosti ${invite}`:'Hrát hned'}</button>
      <p class="help">${invite?'Bez registrace, rovnou do místnosti, kam tě pozvali.':'Bez registrace, rovnou do hry. Účet si můžeš založit kdykoli později.'}</p></div>
    <form class="authbox" id="authForm">
      <div class="seg" role="tablist"><button type="button" data-m="login" aria-pressed="${!reg}">Přihlásit</button><button type="button" data-m="register" aria-pressed="${reg}">Nový účet</button></div>
      <label class="field">Přezdívka<input id="aNick" maxlength="16" autocomplete="username" required value="${esc(H.guestName)}"></label>
      <label class="field">Heslo<input id="aPass" type="password" maxlength="100" autocomplete="${reg?'new-password':'current-password'}" required></label>
      ${reg?'<label class="field">Heslo znovu<input id="aPass2" type="password" maxlength="100" autocomplete="new-password" required></label>':''}
      <div class="btns"><button class="go" type="submit">${reg?'Založit účet':'Přihlásit'}</button></div>
      <div class="err" id="authErr" role="status"></div>
      <p class="help">${reg?'Heslo má alespoň 8 znaků. Server ukládá jen jeho otisk, ne heslo samotné.':'Účet drží tvou úroveň, implantáty, strom dovedností a kredity.'}</p>
    </form>
    <div class="authbox"><b>Bez účtu</b><p class="help">Jako host můžeš hrát online i proti botům, ale nezískáš zkušenosti ani kořist.</p>
      <div><button class="ghost" id="guestBtn" type="button">Hrát jako host</button></div></div>`;
  b.querySelectorAll('[data-m]').forEach(x=>x.onclick=()=>{authMode=x.dataset.m;showAuth()});
  $('#guestBtn').onclick=()=>{H.guest=true;H.guestName=$('#aNick').value.trim()||H.guestName;showHub()};
  $('#nowBtn').onclick=()=>playNow($('#aNick').value.trim());
  $('#authForm').onsubmit=async e=>{
    e.preventDefault();const nick=$('#aNick').value.trim(),pass=$('#aPass').value;
    if(reg&&pass!==$('#aPass2').value){$('#authErr').textContent='Hesla se neshodují.';return}
    try{const j=await api('/api/'+(reg?'register':'login'),reg?{nick,pass,gk:store.get('gk',null),ref:refCode()}:{nick,pass});H.token=j.token;store.set('token',j.token);store.set('nick',nick);H.profile=j.profile;H.cls=j.profile.cls;H.guest=false;H.tab='play';
      if(j.merged){store.set('gk',null);store.set('guestPend',null)}if(reg)store.set('ref',null);
      showHub();
      if(reg&&j.refBy)setTimeout(()=>toast(`Pozval tě ${j.refBy}. Na ${D.REFERRAL.level}. úrovni dostanete oba ${num(D.REFERRAL.credits)} kreditů a implantát.`),3800);
      if(reg)toast(j.merged?'Účet založen. Všechno, co jsi získal jako host, je teď v účtu.':'Účet založen. Dostal jsi tři startovní implantáty a 200 kreditů.')}
    catch(err){$('#authErr').textContent=err.message}
  };
}
// "Hrát hned": no sign-up. A guest with the typed (or a made-up) nickname goes to the room from an invite link,
// otherwise to the tutorial the first time in this browser and to a match against easy bots after that.
const guestPend=()=>{const g=store.get('guestPend',null);return g&&typeof g==='object'&&Date.now()-(g.at||0)<D.GUEST_DAYS*864e5?g:null};
const roomFromUrl=()=>{const r=(new URLSearchParams(location.search).get('room')||'').toUpperCase();return /^[A-Z]{4}$/.test(r)?r:''};
const NICK_OK=/^[\p{L}\p{N} ._-]{3,16}$/u;
const guestSaveBox=(g,id='guestReg')=>`<div class="guestsave"><b>Tvůj postup hosta</b><p class="help">Úroveň ${g.level} · kredity ${num(g.credits)} · implantáty ${g.items} · odehrané zápasy ${g.matches}. Podržíme ti to ${D.GUEST_DAYS} dní od posledního zápasu. Založ si účet a zůstane ti napořád.</p><div class="btns"><button class="go sm" type="button" id="${id}">Založit účet</button></div></div>`;
function playNow(typed){
  const name=[typed,H.guestName].find(n=>n&&NICK_OK.test(n))||'Pilot'+(1000+Math.floor(Math.random()*9000));
  H.guest=true;H.guestName=name;store.set('nick',name);H.tab='play';showHub();
  const room=roomFromUrl(),o={cls:H.cls,name};
  if(room)return H.cb.join(room,o);
  if(!store.get('tutDone',false))return H.cb.tutorial({...o,account:false});
  H.cb[H.offline?'local':'solo']({mode:'arena',map:'core',diff:'easy',...o});
}
async function logout(){Social.disconnect();try{await api('/api/logout',{})}catch{}H.token=null;store.set('token',null);H.profile=null;H.guest=false;showAuth()}

// ---------- hub frame ----------
const TABS=[['play','Hrát'],['campaign','Kampaň'],['goals','Cíle'],['pass','Průkaz'],['ach','Úspěchy'],['hero','Postava'],['prof','Profese'],['tree','Dovednosti'],['mastery','Mistrovství'],['inv','Inventář'],['forge','Dílna'],['market','Tržiště'],['shop','Obchod'],['friends','Přátelé'],['guild','Klan'],['stats','Statistiky'],['top','Žebříček']];
export function showHub(tab){if(H.live)return goLive();if(tab)H.tab=tab;if(H.profile&&!H.offline)Social.connect(H.token);H.cb.showOnly('hub');renderHub();
  if(!H.newsChecked){H.newsChecked=true;setTimeout(()=>{if(!$('#hub').hidden)newsOnStart()},700)}}
export function tutorialDone(){if(H.profile&&!H.profile.tutorial)act('tutorialDone',{},j=>j.already?'':`Odměna za výcvik: +${num(j.credits)} kreditů a ${j.item.name}.`)}
export function joinRoom(code){H.cb.join(code,{cls:H.cls,name:H.profile?H.profile.nick:H.guestName||'Host'})}
export function renderHub(){
  const p=H.profile;
  if(!p&&H.tab!=='play'&&H.tab!=='top')H.tab='play';
  $('#hubTop').innerHTML=p?`<div class="who"><div class="lvl">${p.level}</div><div><div class="nick">${esc(p.nick)}${p.title?` <small class="help" style="color:var(--gold)">◇ ${esc(p.title)}</small>`:''}</div>
      <div class="xpbar" title="${p.xpNext?`${num(p.xp)} / ${num(p.xpNext)} zkušeností`:'Maximální úroveň'}"><i style="width:${p.xpNext?Math.min(100,p.xp/p.xpNext*100):100}%"></i></div></div></div>
    <div class="btns"><div class="cred">${num(p.credits)} <small>KREDITŮ</small></div>${sndBtn()}<button class="ghost sm" id="logoutBtn" type="button">Odhlásit</button></div>`
    :`<div class="who"><div class="nick">${H.offline?'Offline trénink':'Host'}</div><small class="help">${H.waking?'Server se probouzí, online hra se pak zapne sama.':H.offline?'Postup se neukládá.':'Bez účtu se postup neukládá.'}</small></div>
    <div class="btns">${sndBtn()}${H.offline?'':'<button class="ghost sm" id="loginBtn" type="button">Přihlásit nebo založit účet</button>'}</div>`;
  $('#cfgBtn').onclick=()=>Cfg.open();bindAppBtn();$('#newsBtn').onclick=newsDialog;
  $('#sndBtn').onclick=()=>{const P=$('#sndPop');P.hidden=!P.hidden;if(!P.hidden){P.innerHTML=Snd.panelHTML();Snd.bindPanel(P)}};
  $('#logoutBtn')&&($('#logoutBtn').onclick=logout);
  $('#loginBtn')&&($('#loginBtn').onclick=()=>{H.guest=false;showAuth()});
  if(H.tab==='mod'&&!p?.admin)H.tab='play';
  $('#hubNav').innerHTML=TABS.concat(p?.admin?[['mod','Moderace']]:[]).map(([k,n])=>{const off=!p&&k!=='play'&&!(k==='top'&&!H.offline);return`<button type="button" data-t="${k}" ${H.tab===k?'aria-current="page"':''} ${off?'disabled title="Jen s účtem"':''}>${n}${k==='friends'?navBadge():k==='ach'&&p?.achView?.ready?` <b>${p.achView.ready}</b>`:k==='pass'&&passReady(p)?` <b>${passReady(p)}</b>`:k==='goals'&&p?.loginView?.can?' <b>1</b>':''}</button>`}).join('');
  $('#hubNav').querySelectorAll('button').forEach(b=>b.onclick=()=>{H.tab=b.dataset.t;renderHub()});
  if(H.tab!=='hero')H.cb.preview(null);
  ({play:tabPlay,campaign:tabCampaign,goals:tabGoals,hero:tabHero,prof:tabProf,inv:tabInv,tree:tabTree,market:tabMarket,shop:tabShop,forge:tabForge,mastery:tabMastery,friends:tabFriends,guild:tabGuild,ach:tabAch,pass:tabPass,mod:tabMod,stats:tabStats,top:tabTop})[H.tab]();
}
// ---------- installable app ----------
// Chrome and Edge offer an install prompt; iPhone Safari needs Share → Add to Home Screen, so it gets a hint instead
let installEvt=null;
const standalone=()=>matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches||navigator.standalone===true;
const isIOS=/iPhone|iPad|iPod/.test(navigator.userAgent)&&!window.MSStream;
addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvt=e;if(!$('#hub').hidden)renderHub()});
addEventListener('appinstalled',()=>{installEvt=null;toast('Relikvie je nainstalovaná. Najdeš ji mezi aplikacemi.');if(!$('#hub').hidden)renderHub()});
const appBtn=()=>standalone()||AWAY||self!==top?'':installEvt||isIOS?'<button class="go sm" id="appBtn" type="button">Nainstalovat</button>':'';
function bindAppBtn(){const b=$('#appBtn');if(!b)return;b.onclick=async()=>{
  if(installEvt){installEvt.prompt();const r=await installEvt.userChoice.catch(()=>null);if(r?.outcome==='accepted')installEvt=null;renderHub()}
  else toast('Na iPhonu: v Safari klepni na Sdílet a pak na „Přidat na plochu“.')}}
// ---------- Novinky ----------
// the latest changes; a dot until the newest entry was opened, shown once by itself to players who played before
const newsUnseen=()=>store.get('news',null)!==D.CHANGELOG[0].id;
function newsDialog(){
  // everything above the entry seen last time is new (several updates may arrive at once); unknown id = all new
  const seen=store.get('news',null),si=D.CHANGELOG.findIndex(c=>c.id===seen),nNew=seen===null?0:si<0?D.CHANGELOG.length:si;
  store.set('news',D.CHANGELOG[0].id);
  document.querySelector('#newsDlg')?.remove();
  const d=document.createElement('div');d.id='newsDlg';d.className='overlay';
  d.innerHTML=`<div class="center"><div class="card news" role="dialog" aria-label="Novinky"><div class="row"><h2 class="sec" style="margin:0">Novinky</h2><button class="ghost sm" type="button" data-x aria-label="Zavřít">×</button></div>
    ${nNew>1?`<p class="help" style="margin:0">Od tvé poslední návštěvy ${nNew<5?`přibyly ${nNew} aktualizace`:`přibylo ${nNew} aktualizací`}.</p>`:''}
    ${D.CHANGELOG.map((c,i)=>`<section class="${i<nNew?'new':'old'}">${i===nNew&&nNew>0?'<div class="newsSep">Starší</div>':''}<div class="lbl"><span translate="no">${esc(c.title)}</span>${i<nNew?' <span class="newTag">NOVÉ</span>':''}</div><ul translate="no">${c.items.map(i=>`<li>${esc(i)}</li>`).join('')}</ul></section>`).join('')}
    <p class="help">Podrobnosti najdeš v nápovědě u jednotlivých karet a režimů.</p>${isEn?'<p class="help">The patch notes are written in Czech.</p>':''}</div></div>`;
  document.body.appendChild(d);
  const close=()=>{d.remove();renderHub()};
  d.querySelector('[data-x]').onclick=close;d.querySelector('[data-x]').focus();
  d.addEventListener('pointerdown',e=>{if(e.target===d||e.target.classList.contains('center'))close()});
  d.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
}
// a brand-new player starts with the tutorial, not with a list of changes
function newsOnStart(){
  const seen=store.get('news',null);
  if(seen===null&&!H.profile?.tutorial&&!store.get('tutHide',false)){store.set('news',D.CHANGELOG[0].id);renderHub();return}
  if(newsUnseen())newsDialog();
}
const sndBtn=()=>`${appBtn()}<button class="ghost sm" id="newsBtn" type="button">Novinky${newsUnseen()?' <b class="dotn"></b>':''}</button><button class="ghost sm" id="sndBtn" type="button" aria-label="Nastavení zvuku">${Snd.settings().mute?'Zvuk ✕':'Zvuk'}</button><button class="ghost sm" id="cfgBtn" type="button">Nastavení</button>`;
Snd.onChange(()=>{const b=$('#sndBtn');if(b)b.textContent=Snd.settings().mute?'Zvuk ✕':'Zvuk'});
// the sound popover closes on a click elsewhere and whenever the hub is left
document.addEventListener('pointerdown',e=>{const P=$('#sndPop');if(P&&!P.hidden&&!P.contains(e.target)&&e.target.id!=='sndBtn')P.hidden=true});
const navBadge=()=>{const n=Social.pending();return n?` <b>${n}</b>`:''};
// friend list updates arrive every few seconds; only the list part is redrawn so a half-typed nick stays
Social.onChange(()=>{
  const b=document.querySelector('#hubNav [data-t="friends"]');if(b)b.innerHTML='Přátelé'+navBadge();
  if(H.tab==='friends'&&!$('#hub').hidden&&$('#frList'))friendList();
});
function setCls(k){H.cls=k;store.set('cls',k);const tried=store.get('tried',[]);if(!tried.includes(k))store.set('tried',[...tried,k]);if(H.profile&&H.profile.cls!==k)act('cls',{cls:k});else renderHub()}

// ---------- shared pieces ----------
function derived(k){
  const C=D.CLASSES[k],L=D.computeLoadout(H.profile,k),m=L.mods,g=x=>m[x]||0;
  return{L,rows:[['Zdraví',Math.round(C.hp*(1+g('hp')/100))+' HP'],['Útok',Math.round(C.atk*(1+g('atk')/100))],['TECH',Math.round(C.tech*(1+g('tech')/100))],
    ['Obrana',Math.round(Math.min(60,C.def*100+g('def')))+' %'],['Rychlost',(C.speed*(1+g('speed')/100)).toFixed(1)+' m/s'],['Váha',C.mass+' kg'],
    ['Obnova energie',(9*(1+g('regen')/100)).toFixed(1)+' /s'],['Zkrácení čekání',Math.min(40,g('cdr')).toFixed(1)+' %']]};
}
function classDetail(k){
  const c=D.CLASSES[k],lab=['Výdrž','Útok','TECH','Rychlost'];
  const rows=H.profile?derived(k).rows.map(([a,b])=>`<div class="stat">${a}<b>${b}</b></div>`).join(''):c.bars.map((v,i)=>`<div class="stat">${lab[i]}<i style="--v:${v*100}%"></i></div>`).join('')+`<div class="stat">Váha<b>${c.mass} kg</b></div>`;
  return`<div class="detail" style="--c:${c.css}"><p class="hlore"><b translate="no">${c.hero||c.name}</b> · ${c.lore||c.role}</p><div class="stats">${rows}<p class="talent"><b>${c.talent}.</b> ${c.talentDesc}<br><b>Relikvie.</b> ${c.relic}</p></div>
    <div class="skl"><div class="sk"><kbd>${isEn?'LMB':'LTM'}</kbd><div><b>${c.basic.name}</b>${c.basic.type==='melee'?'Úder na blízko do oblouku.':'Rychlá střela na dálku.'} <span style="color:${D.DOTS[c.basic.dot?.kind]?.color||'inherit'}">${D.basicFxText(k)}</span></div></div>
    ${c.skills.map((s,i)=>`<div class="sk"><kbd>${'QER'[i]}</kbd><div><b>${s.name}</b>${s.desc} <small>${s.cost} en · ${s.cd} s</small></div></div>`).join('')}
    <div class="sk"><kbd class="u">F</kbd><div><b>${c.ult.name}</b>${c.ult.desc}</div></div></div></div>`;
}
// a hero added lately carries a NOVÝ badge until you pick it once or its date passes
const isNewCls=k=>{const d=D.NEW_CLASSES?.[k];return!!d&&Date.now()<Date.parse(d)&&!store.get('tried',[]).includes(k)};
const classCards=()=>`<div class="classes">${Object.entries(D.CLASSES).map(([k,c])=>`<button type="button" class="cc" data-k="${k}" style="--c:${c.css}" aria-pressed="${k===H.cls}"><span class="cpic"><img src="art/${k}.jpg" alt="" loading="lazy" onerror="this.remove()">${svg(k)}</span><b>${c.name}${isNewCls(k)?'<span class="newTag">NOVÝ</span>':''}</b><i class="hname" translate="no">${c.hero||''}</i><small>${c.role}</small></button>`).join('')}</div>`;
const bindClassCards=()=>document.querySelectorAll('#hubBody .cc').forEach(b=>b.onclick=()=>setCls(b.dataset.k));
export function itemCard(it,o={}){
  if(!it)return`<div class="item empty"><b>${o.slot?D.SLOTS[o.slot].name:'Prázdné'}</b><small>Prázdný slot</small></div>`;
  return`<button type="button" class="item r${it.r}${it.set?' set':''}" data-id="${it.id}" aria-pressed="${!!o.sel}">${o.eq?'<span class="eqd">VYBAVENO</span>':''}<b>${esc(it.name)}${it.up?` <span class="iup">+${it.up}</span>`:''}${it.lock?' <span class="ilk" title="Zamčeno">🔒</span>':''}</b><small>${D.RARITIES[it.r].name} · ${D.SLOTS[it.slot].name} · úr. ${it.lvl}</small>${it.set?`<small class="setn">Sada ${D.SETS[it.set].name}</small>`:''}${sockDots(it)}</button>`;
}
const sockDots=it=>it.sock?.length?`<span class="socks">${it.sock.map(s=>{const c=s&&D.parseCrystal(s);return`<i style="${c?`--c:${c.C.color}`:''}" class="${c?'on':''}" title="${c?D.crystalName(s):'Prázdná zdířka'}"></i>`}).join('')}</span>`:'';
const affixes=it=>D.itemStats(it).map(a=>D.fmtStat(a.k,a.v)).join(' · ')+(it.up?` · +${it.up}`:'');
// the set of a piece: which pieces the player owns and wears, and the two bonuses (lit when active)
const setTag=it=>it.set?` · <span style="color:${D.SET_COLOR}">sada ${D.SETS[it.set].name}</span>`:'';
function setBlock(it){
  const S=D.SETS[it.set];if(!S)return'';const p=H.profile,n=D.setCounts(p)[it.set]||0;
  const pieces=D.SLOT_KEYS.map(s=>{const own=p.inv.some(i=>i.set===it.set&&i.slot===s),on=p.inv.some(i=>i.set===it.set&&i.slot===s&&isEq(i));
    return`<span class="${on?'on':own?'own':''}">${S.pieces[s]}</span>`}).join('');
  return`<div class="setb"><b>Sada ${S.name} · vybaveno ${n} / 3</b><div class="setp">${pieces}</div>
    <p class="${n>=2?'on':''}"><b>2 kusy:</b> ${S.b2.desc}</p><p class="${n>=3?'on':''}"><b>3 kusy:</b> ${S.b3.desc}</p></div>`;
}
const isEq=it=>H.profile&&Object.values(H.profile.eq).includes(it.id);

// ---------- Hrát ----------
function tabPlay(){
  // settings come from localStorage and may be from an older version or damaged
  const P=H.play;if(!D.MODES[P.mode])P.mode='arena';if(!D.BOSSES[P.boss])P.boss='collector';if(!D.DIFF_REWARD[P.diff])P.diff='normal';
  const M=D.MODES[P.mode];if(!M.maps.includes(P.map))P.map=M.maps[0];
  // new players (no tutorial yet, low level, not hidden) get the tutorial offered first
  const offer=!store.get('tutHide',false)&&(H.profile?!H.profile.tutorial&&H.profile.level<=5:true);
  const FD=D.featuredOfDay(),fPct=Math.round(FD.bonus*100);
  $('#hubBody').innerHTML=`
    ${offer?`<section class="panel tutoffer"><div class="row"><div><h3>Nový v aréně?</h3><p class="help">Výcvik tě za pár minut provede pohybem, útokem, schopnostmi, ultimátkou, taktickou akcí, základnou a relikvií.${H.profile?' Za dokončení dostaneš 300 kreditů a implantát.':''}</p></div>
      <div class="btns"><button class="go" type="button" id="tutBtn">Spustit výcvik</button><button class="ghost sm" type="button" id="tutHide">Skrýt</button></div></div></section>`:''}
    <section class="panel featured"><div class="row"><div><h3>Režim dne: ${D.MODES[FD.mode].name}</h3><p class="help">Dnes za zápasy v tomto režimu +${fPct} % zkušeností a kreditů${FD.weekend?' (víkendový bonus)':', o víkendu +'+Math.round(D.FEATURED.weekend*100)+' %'}. Tady se dnes potkáš s nejvíc hráči.</p></div>
      ${P.mode===FD.mode?'<span class="tag feat">VYBRÁNO</span>':'<button class="go sm" type="button" id="featBtn">Vybrat</button>'}</div></section>
    ${!H.profile&&!H.offline&&guestPend()?`<section class="panel">${guestSaveBox(guestPend())}</section>`:''}
    ${weeklyClaimPanel()}
    ${H.profile?.loginView?.can?loginPanel():''}
    <section class="panel"><h3>Povolání</h3>${classCards()}${classDetail(H.cls)}</section>
    <section class="panel"><h3>Režim</h3>
      <div class="modes">${Object.entries(D.MODES).map(([k,m])=>`<button type="button" class="mc" data-mode="${k}" aria-pressed="${k===P.mode}"><span class="tag">${m.pvp?`PVP · ${m.team||3} PROTI ${m.team||3}`:'KOOPERACE · AŽ 4'}</span>${k===FD.mode?`<span class="tag feat">REŽIM DNE +${fPct} %</span>`:''}<b>${m.name}</b><small>${m.desc}${m.mutators?`<br><span style="color:var(--gold)">Tento týden: ${D.mutatorsOfWeek().map(x=>D.MUTATORS[x].name).join(' + ')}</span>`:''}</small></button>`).join('')}</div>
      <div><div class="lbl">Mapa</div><div class="chips">${M.maps.map(k=>`<button type="button" class="chip mapc" data-map="${k}" aria-pressed="${k===P.map}"><img src="maps/${k}.jpg" alt="" loading="lazy" onerror="this.remove()"><b>${D.MAPS[k].name}</b><small>${D.MAPS[k].desc}</small></button>`).join('')}</div></div>
      ${P.mode==='boss'?`<div><div class="lbl">Boss</div><div class="chips">${Object.entries(D.BOSSES).map(([k,b])=>`<button type="button" class="chip bossc" data-boss="${k}" aria-pressed="${k===P.boss}"><img src="art/boss-${k}.jpg" alt="" loading="lazy" onerror="this.remove()"><b>${b.name} · ${b.title}</b><small>${b.desc}</small></button>`).join('')}</div></div>`:''}
      <div><div class="lbl">Obtížnost</div><div class="seg" id="pDiff">${[['easy','Lehká'],['normal','Normální'],['hard','Těžká']].map(([k,n])=>`<button type="button" data-d="${k}" aria-pressed="${k===P.diff}">${n}</button>`).join('')}</div>
        <p class="help">${H.profile?'Těžší obtížnost dává víc zkušeností a kreditů (lehká ×0,6, těžká ×1,35).':''}${H.profile?.firstWinReady?` <span class="fwin">◆ Bonus za první výhru dne čeká: +${D.FIRST_WIN.xp} zkušeností a +${D.FIRST_WIN.cr} kreditů</span>`:H.profile?' <span class="help">Bonus za první výhru dne už máš, další bude zítra.</span>':''}</p></div>
      <div class="btns"><button class="go" id="soloBtn" type="button">${H.offline?'Spustit trénink':'Hrát s boty'}</button><button class="ghost" id="tutBtn2" type="button">Výcvik</button><button class="ghost" id="rangeBtn" type="button" title="Vyzkoušej svou sestavu na terčích s měřičem poškození">Střelnice</button></div>
      ${H.offline?'':`<div class="lbl">Online s lidmi</div>
      <div class="inline">${H.profile?'':`<label class="field">Přezdívka hosta<input id="gNick" maxlength="16" value="${esc(H.guestName)}" placeholder="Např. Petan"></label>`}
        <button class="go" id="quickBtn" type="button">Rychlá hra · ${M.name}</button>
        <button class="go alt" id="createBtn" type="button">Založit místnost</button>
        <button type="button" class="chip" id="pubBtn" aria-pressed="${!!P.pub}">${P.pub?'Veřejná':'Soukromá'}<small>${P.pub?'Uvidí ji všichni v seznamu':'Jen přes kód'}</small></button>
        <label class="field">Kód místnosti<input id="roomCode" class="code" maxlength="4" autocomplete="off" placeholder="ABCD" value="${esc(new URLSearchParams(location.search).get('room')||'')}"></label>
        <button class="ghost" id="joinBtn" type="button">Připojit</button></div>
      <p class="help">Rychlá hra tě přidá do otevřené místnosti stejného režimu, nebo založí novou. Zápas začne do ${20} s, zbytek doplní boti.</p>`}
      <div class="err" id="netErr" role="status"></div>
    </section>
    ${rankedPanel()}
    ${H.offline?'':`<section class="panel"><div class="row"><h3>Veřejné místnosti <small class="help" id="onlineN"></small></h3><button class="ghost sm" id="roomsRef" type="button">Obnovit</button></div><div class="list" id="roomList"><p class="help">Načítám…</p></div></section>`}
    <p class="help" id="helpText">${H.cb.isTouch()?'Levým palcem pohyb, tlačítkem Útok střelba na nejbližšího soupeře. Schopnosti míří automaticky.':'<kbd>W A S D</kbd> pohyb · <kbd>myš</kbd> míření · <kbd>levé tlačítko</kbd> útok · <kbd>Q</kbd> <kbd>E</kbd> <kbd>R</kbd> schopnosti · <kbd>F</kbd> ultimátka · <kbd>Mezerník</kbd> úskok · <kbd>Tab</kbd> skóre · <kbd>Esc</kbd> menu'}. Vlastní základna léčí a dobíjí energii.</p>`;
  bindClassCards();bindLogin();$('#guestReg')&&($('#guestReg').onclick=goRegister);
  const save=()=>{store.set('play',P);tabPlay()};
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{P.mode=b.dataset.mode;save()});
  $('#featBtn')&&($('#featBtn').onclick=()=>{P.mode=FD.mode;save()});
  document.querySelectorAll('[data-map]').forEach(b=>b.onclick=()=>{P.map=b.dataset.map;save()});
  document.querySelectorAll('[data-boss]').forEach(b=>b.onclick=()=>{P.boss=b.dataset.boss;save()});
  document.querySelectorAll('#pDiff button').forEach(b=>b.onclick=()=>{P.diff=b.dataset.d;save()});
  const opts=()=>({...P,cls:H.cls,name:H.profile?H.profile.nick:($('#gNick')?.value.trim()||H.guestName||'Host')});
  $('#soloBtn').onclick=()=>H.offline?H.cb.local(opts()):H.cb.solo(opts());
  const tut=()=>H.cb.tutorial({cls:H.cls,name:opts().name,account:!!H.profile&&!H.profile.tutorial});
  $('#tutBtn2').onclick=tut;$('#rangeBtn').onclick=()=>H.cb.range({cls:H.cls,name:opts().name});$('#tutBtn')&&($('#tutBtn').onclick=tut);
  $('#tutHide')&&($('#tutHide').onclick=()=>{store.set('tutHide',true);tabPlay()});
  if($('#createBtn')){
    const nameOk=()=>{if(H.profile)return true;const n=$('#gNick').value.trim();if(!n){$('#netErr').textContent='Zadej přezdívku hosta.';return false}H.guestName=n;store.set('nick',n);return true};
    $('#createBtn').onclick=()=>nameOk()&&H.cb.create(opts());
    $('#quickBtn').onclick=()=>nameOk()&&H.cb.quick(opts());
    $('#pubBtn').onclick=()=>{P.pub=!P.pub;save()};
    $('#joinBtn').onclick=()=>{const code=$('#roomCode').value.trim().toUpperCase();if(code.length!==4){$('#netErr').textContent='Kód místnosti má 4 písmena.';return}nameOk()&&H.cb.join(code,opts())};
    const loadRooms=async()=>{try{const j=await api('/api/rooms');if(H.tab!=='play'||!$('#roomList'))return;
      $('#onlineN').textContent=`· právě hraje ${j.online}`;
      $('#roomList').innerHTML=j.rooms.map(r=>`<div class="lrow"><div><b>${r.ranked?'Hodnocená · ':''}${D.MODES[r.mode]?.name||r.mode} · ${D.MAPS[r.map]?.name||''}${r.mode==='boss'?' · '+(D.BOSSES[r.boss]?.name||''):''}</b>
          <small>${r.code} · hostitel ${esc(r.host)}${r.custom?' · vlastní pravidla':''} · ${r.state==='lobby'?(r.quick?'rychlá hra, brzy začne':'čeká v místnosti'):'zápas běží, nahradíš bota'}</small></div>
        <div class="price">${r.players}/${r.max}</div><button class="ghost sm" type="button" data-room="${r.code}" ${r.players>=r.max||r.ranked&&(r.state!=='lobby'||!H.profile)?'disabled':''}>Připojit</button></div>`).join('')||'<p class="help">Žádná veřejná místnost. Zkus Rychlou hru, nebo založ veřejnou místnost.</p>';
      document.querySelectorAll('[data-room]').forEach(b=>b.onclick=()=>nameOk()&&H.cb.join(b.dataset.room,opts()))}
      catch(e){if($('#roomList'))$('#roomList').innerHTML=`<p class="err">${esc(e.message)}</p>`}};
    $('#roomsRef').onclick=loadRooms;loadRooms();
  }
  document.querySelectorAll('[data-ranked]').forEach(b=>b.onclick=()=>H.cb.ranked(b.dataset.ranked,opts()));
  $('#claimWeekly')&&($('#claimWeekly').onclick=()=>act('claimWeekly',{},j=>`Odměna Hvězd týdne (${j.rank}. místo): +${num(j.credits)} kreditů${j.item?' a implantát':''}${j.title?`, titul ${j.title}`:''}.`));
  $('#claimSeason')&&($('#claimSeason').onclick=()=>act('claimSeason',{},j=>`Odměna za sezónu: +${num(j.credits)} kreditů${j.item?' a implantát':''}${j.title?`, titul ${j.title}`:''}.`));
}
// Hvězdy týdne: what a place pays, and the waiting reward of last week
const weeklyRewardTxt=W=>`${num(W.credits)} kreditů${W.minR?` · ${W.minR>=4?'legendární implantát':`implantát ${D.RARITIES[W.minR].name.toLowerCase()} nebo lepší`}`:''}${W.title?` · titul ${W.title}`:''}`;
function weeklyClaimPanel(){const P=H.profile?.weeklyPrev,W=P&&!P.claimed&&D.weeklyReward(P.rank);if(!W)return'';
  return`<section class="panel featured"><div class="row"><div><h3>Hvězdy týdne: ${P.rank}. místo</h3><p class="help">Minulý týden jsi získal ${P.pts} bodů. Odměna: ${weeklyRewardTxt(W)}.</p></div><button class="go sm" type="button" id="claimWeekly">Vyzvednout</button></div></section>`}
const divBadge=(r,sm)=>{const d=D.DIVISIONS[D.divisionOf(r)];return`<span class="rkb${sm?' sm':''}" style="--c:${d.color}">${d.name}</span>`};
const seasonRewardTxt=W=>`${num(W.credits)} kreditů${W.minR?` · implantát ${D.RARITIES[W.minR].name.toLowerCase()} nebo lepší`:''}${W.title?` · titul ${W.title}`:''}`;
// ranked: division, rating, season countdown, the two queues and a waiting season reward
function rankedPanel(){
  const p=H.profile;if(!p||H.offline||!p.ranked)return'';
  const R=p.ranked,di=D.divisionOf(R.rating),nx=D.DIVISIONS[di+1],placed=R.games>=D.PLACEMENT,P=p.rankedPrev;
  const days=Math.max(0,Math.ceil((D.seasonEnd(R.season)-Date.now())/864e5));
  return`<section class="panel"><div class="row"><h3>Hodnocená hra · sezóna ${D.seasonName(R.season)}</h3><small class="help">končí za ${days} ${days===1?'den':days>=2&&days<=4?'dny':'dní'}</small></div>
    ${P&&!P.claimed?`<div class="rew"><div class="lvup">Sezóna ${D.seasonName(P.season)} skončila</div><p class="help">Nejlepší divize: ${divBadge(D.DIVISIONS[P.div].min,true)} · odměna ${seasonRewardTxt(D.DIVISIONS[P.div].reward)}</p>
      <div class="btns"><button class="go sm" id="claimSeason" type="button">Vyzvednout odměnu</button></div></div>`:''}
    <div class="rank">${divBadge(R.rating)}<div><b>${placed?R.rating:`Umisťovací zápasy ${R.games} / ${D.PLACEMENT}`}</b>
      <small class="help">${placed?(nx?`${nx.min-R.rating} bodů do divize ${nx.name}`:'Nejvyšší divize'):`Zatím hodnocení ${R.rating}, v umisťovacích zápasech se mění rychleji`} · ${R.wins} výher · ${R.losses} proher · maximum ${R.peak}</small></div></div>
    <div class="btns"><button class="go" type="button" data-ranked="duel">Hodnocený souboj 1 proti 1</button><button class="go alt" type="button" data-ranked="arena">Hodnocená aréna 3 proti 3</button></div>
    <p class="help">Hraje se o hodnocení Elo. Hledání páruje hráče s podobným hodnocením a týmy se rozdělí vyrovnaně, chybějící místa doplní boti. Zápas se hodnotí, jen když na každé straně hraje aspoň jeden hráč s účtem. Kdo odejde před koncem, prohrává. Na konci měsíce dostaneš odměnu podle nejlepší dosažené divize a nová sezóna začne s polovičním odstupem od 1000.</p>
    <div class="divs">${D.DIVISIONS.map((d,i)=>`<span class="${i===di?'on':''}" style="--c:${d.color}">${d.name} ${d.min||''}${d.min?'+':''} · ${seasonRewardTxt(d.reward)}</span>`).join('')}</div>
  </section>`;
}
export function netError(msg){const e=$('#netErr');if(e)e.textContent=msg;const l=$('#lobbyErr');if(l)l.textContent=msg;if(msg&&!e&&!l)toast(msg,true)}

// ---------- Přátelé ----------
function invitePanel(){
  const p=H.profile;if(!p||H.offline)return'';const R=D.REFERRAL,link=`${HOME}/?ref=${p.id}&src=pozvi`,r=p.ref||{joined:0,paid:0,log:[]};
  return`<section class="panel featured"><h3>Pozvi kamaráda</h3>
    <p class="help">Pošli kamarádovi svůj odkaz. Když si přes něj založí účet a dohraje do ${R.level}. úrovně, dostanete oba ${num(R.credits)} kreditů a vzácný implantát. Odměnu dostaneš nejvýš za ${R.max} kamarádů.</p>
    <div class="inline"><label class="field" style="flex:1">Tvůj odkaz<input id="refLink" readonly value="${esc(link)}"></label><button class="go" type="button" id="refCopy">Kopírovat odkaz</button>${navigator.share?'<button class="ghost" type="button" id="refShare">Sdílet</button>':''}</div>
    <p class="help">Přes tvůj odkaz se zaregistrovalo: <b>${r.joined}</b> · odměny: <b>${r.paid} / ${R.max}</b>${r.log.length?` · poslední: ${r.log.slice(0,5).map(x=>esc(x.nick)).join(', ')}`:''}</p></section>`;
}
function tabFriends(){
  $('#hubBody').innerHTML=`${invitePanel()}<section class="panel"><h3>Přidat přítele</h3>
      <form class="inline" id="frAdd" autocomplete="off"><label class="field">Přezdívka hráče<input id="frNick" maxlength="16" placeholder="Přesná přezdívka"></label><button class="go" type="submit">Poslat žádost</button></form>
      <p class="help">Přátelé vidí, jestli jsi online a co hraješ, můžou se k tobě připojit do otevřené místnosti, pozvat tě do hry a psát ti soukromé zprávy. Hráče můžeš přidat i kliknutím na jeho jméno v chatu.</p></section>
    <div id="frList" class="grid2" style="align-items:start"></div>`;
  $('#refCopy')&&($('#refCopy').onclick=async()=>{const v=$('#refLink').value;try{await navigator.clipboard.writeText(v)}catch{$('#refLink').select();document.execCommand?.('copy')}toast('Odkaz zkopírován. Pošli ho kamarádovi.')});
  $('#refShare')&&($('#refShare').onclick=()=>navigator.share({title:'Relikvie Aréna',text:isEn?'Play Relikvie Aréna with me, it is free in the browser:':'Zahraj si se mnou Relikvie Arénu, je zdarma v prohlížeči:',url:$('#refLink').value}).catch(()=>{}));
  $('#frAdd').onsubmit=e=>{e.preventDefault();const n=$('#frNick').value.trim();if(!n)return;if(!Social.connected())return toast('Chat a přátelé se teprve připojují, zkus to za chvíli.',true);Social.fr('add',n);$('#frNick').value=''};
  friendList();
}
// "před 5 min", "před 3 h", "před 2 dny"
function ago(t){const m=Math.max(0,Math.round((Date.now()-t)/60000));if(m<1)return'právě teď';if(m<60)return`před ${m} min`;const h=Math.round(m/60);if(h<24)return`před ${h} h`;
  const d=Math.round(h/24);return`před ${d} ${d===1?'dnem':'dny'}`}
function friendList(){
  const F=Social.friends(),on=F.friends.filter(f=>f.st!=='offline').length;
  const row=(f,btns,sub)=>`<div class="fr"><i class="dot ${f.st||'offline'}"></i><span><button type="button" class="pname" data-prof="${esc(f.id)}" title="Profil hráče">${esc(f.nick)}</button>${f.title?` <small style="display:inline;color:var(--gold)">◇ ${esc(f.title)}</small>`:''}<small>${sub}</small></span><div class="btns">${btns}</div></div>`;
  const info=f=>`úr. ${f.lv} · ${D.CLASSES[f.cls]?.name||''}`;
  const b=(k,id,n,cls='ghost sm')=>`<button type="button" class="${cls}" data-f="${k}" data-id="${esc(id)}">${n}</button>`;
  $('#frList').innerHTML=`<section class="panel"><div class="row"><h3>Přátelé · ${on} online</h3><small class="help">${F.friends.length} / ${D.FRIENDS_MAX}</small></div>
      ${Social.connected()?'':'<p class="help">Připojuji k serveru přátel…</p>'}
      <div class="flist">${F.friends.map(f=>row(f,`${f.code?b('join',f.code,'Připojit','go sm'):''}${f.watch?b('watch',f.id,'Sledovat'):''}${f.st==='online'||f.st==='lobby'?b('duel',f.id,'Souboj'):''}${b('dm',f.id,'Zpráva')}${b('remove',f.id,'Odebrat')}${b('report',f.id,'Nahlásit')}`,`${Social.statusText(f)} · ${info(f)}`)).join('')
        ||'<p class="help">Zatím nemáš žádné přátele. Pošli žádost přes přezdívku nahoře.</p>'}</div></section>
    <div style="display:grid;gap:22px">
    ${F.inReq.length?`<section class="panel"><h3>Žádosti o přátelství</h3><div class="flist">${F.inReq.map(f=>row(f,`${b('accept',f.id,'Přijmout','go sm')}${b('decline',f.id,'Odmítnout')}${b('block',f.id,'Blokovat')}${b('report',f.id,'Nahlásit')}`,info(f))).join('')}</div></section>`:''}
    ${F.outReq.length?`<section class="panel"><h3>Odeslané žádosti</h3><div class="flist">${F.outReq.map(f=>row(f,b('decline',f.id,'Zrušit'),'čeká na odpověď')).join('')}</div></section>`:''}
    <section class="panel"><h3>Nedávní spoluhráči</h3><p class="help">Hráči s účtem z tvých posledních zápasů (spoluhráči i soupeři). Kliknutím na jméno otevřeš profil.</p>
      ${F.recent?.length?`<div class="flist">${F.recent.map(f=>{const rel=F.friends.some(x=>x.id===f.id)?'<small class="help">přítel</small>':F.outReq.some(x=>x.id===f.id)?'<small class="help">žádost čeká</small>':F.inReq.some(x=>x.id===f.id)?b('accept',f.id,'Přijmout','go sm'):b('addId',f.nick,'Přidat');
        return row({...f,st:'recent'},`${rel}${b('report',f.id,'Nahlásit')}`,`${f.ally?'spoluhráč':'soupeř'} · ${esc(D.MODES[f.mode]?.name||(f.mode==='campaign'?'Kampaň':''))} · ${ago(f.at)} · ${info(f)}`)}).join('')}</div>`
        :'<p class="help">Zatím žádní. Objeví se tu hráči s účtem, se kterými dohraješ zápas.</p>'}</section>
    ${F.blocked.length?`<section class="panel"><h3>Zablokovaní</h3><p class="help">Jejich zprávy ani žádosti nevidíš.</p><div class="flist">${F.blocked.map(f=>row(f,b('unblock',f.id,'Odblokovat'),'')).join('')}</div></section>`:''}
    </div>`;
  document.querySelectorAll('#frList [data-f]').forEach(x=>x.onclick=()=>{const k=x.dataset.f,id=x.dataset.id;
    if(k==='join')return joinRoom(id);
    if(k==='watch')return H.cb.spectate(id);
    if(k==='duel')return H.cb.challenge(id,{cls:H.cls,name:H.profile.nick});
    if(k==='report')return Social.reportDialog(id,[...F.friends,...F.inReq,...(F.recent||[])].find(f=>f.id===id)?.nick||'hráče');
    if(k==='addId'){if(!Social.connected())return toast('Chat a přátelé se teprve připojují, zkus to za chvíli.',true);return Social.fr('add',id)}
    if(k==='dm')return Social.openDM(id);
    // removing and blocking ask for a second click
    if((k==='remove'||k==='block')&&!x.dataset.sure){x.dataset.sure='1';x.textContent='Opravdu?';setTimeout(()=>{if(x.isConnected){delete x.dataset.sure;x.textContent=k==='remove'?'Odebrat':'Blokovat'}},3000);return}
    Social.fr(k,id)});
}

// ---------- Moderace (only for nicks in ADMIN_NICKS) ----------
const MOD_UI={nick:''};
const tShort=t=>new Date(t).toLocaleString('cs-CZ',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'});
const until=t=>t>=8e15?'natrvalo':'do '+tShort(t);
async function tabMod(){
  if(!$('#modBody'))$('#hubBody').innerHTML='<div id="modBody" style="display:grid;gap:22px"><section class="panel"><p class="help">Načítám…</p></section></div>';
  try{renderMod(await api('/api/mod?nick='+encodeURIComponent(MOD_UI.nick)))}catch(e){$('#modBody')&&($('#modBody').innerHTML=`<section class="panel"><p class="err">${esc(e.message)}</p></section>`)}
}
async function modAct(body,msg){try{renderMod(await api('/api/mod',{...body,lookup:MOD_UI.nick}));if(msg)toast(msg)}catch(e){toast(e.message,true)}}
// Odkud přišli: visits by source over the shown days, the biggest first; what has no source is a direct visit
function srcLine(days){
  const sum={};let v=0;for(const d of days){v+=d.v;for(const [k,n] of Object.entries(d.src||{}))sum[k]=(sum[k]||0)+n}
  const tagged=Object.values(sum).reduce((a,b)=>a+b,0),all=Object.entries(sum).sort((a,b)=>b[1]-a[1]),list=all.slice(0,12),rest=all.slice(12).reduce((a,e)=>a+e[1],0);
  if(!v)return'';
  return`<p class="help">Odkud přišli (14 dní): ${[...list.map(([k,n])=>`<b>${esc(k==='share'?'sdílená karta':k)}</b> ${n}`),...(rest?[`<b>ostatní</b> ${rest}`]:[]),`<b>přímo</b> ${Math.max(0,v-tagged)}`].join(' · ')}. Vlastní odkaz pro propagaci: přidej na konec adresy <code>?src=nazev</code>, třeba <code>?src=reddit</code>.</p>`;
}
function renderMod(v){
  if(H.tab!=='mod'||!$('#modBody'))return;
  const state=s=>s?`${s.muteUntil?`<span class="bad">zákaz chatu ${until(s.muteUntil)}</span> `:''}${s.banUntil?`<span class="bad">zablokován ${until(s.banUntil)}</span> `:''}${s.warns?`varování ${s.warns}× · `:''}nahlášení celkem ${s.reports}`:'';
  const acts=(target,rid='')=>`<div class="btns modacts" data-t="${target}" data-r="${rid}">
    ${rid?'<button class="ghost sm" type="button" data-m="dismiss">Zamítnout</button>':''}
    <button class="ghost sm" type="button" data-m="warn">Varovat</button>
    <button class="ghost sm" type="button" data-m="mute" data-min="60">Chat 1 h</button><button class="ghost sm" type="button" data-m="mute" data-min="1440">Chat 24 h</button><button class="ghost sm" type="button" data-m="mute" data-min="10080">Chat 7 dní</button>
    <button class="ghost sm" type="button" data-m="ban" data-min="10080">Blok 7 dní</button><button class="ghost sm" type="button" data-m="ban" data-min="43200">Blok 30 dní</button><button class="ghost sm bad" type="button" data-m="ban" data-min="0">Blok natrvalo</button></div>`;
  const P=v.player;
  // Návštěvnost: anonymous day totals from the server's player counter
  const ST=v.stats,MODE_N=k=>D.MODES[k]?.name||k,td=ST?.days?.[0];
  const statsHTML=ST?`<section class="panel"><div class="row"><h3>Návštěvnost</h3><small class="help">teď online ${ST.online}</small></div>
      ${td?`<p class="help">Dnes: návštěvníci <b>${td.v}</b> (noví ${td.nw}, vracející se ${td.ret}) · online zápasy <b>${td.m}</b>${td.m?` (${Object.entries(td.modes).sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${esc(MODE_N(k))} ${n}`).join(', ')})`:''} · nejvíc najednou ${td.peak}</p>`:''}
      <div style="overflow-x:auto"><table class="st"><thead><tr><th>Den</th><th title="Různí návštěvníci za den">Návštěvy</th><th>Noví</th><th title="Byli tu už dřív">Vracející</th><th>S účtem</th><th>Mobil</th><th>Zápasy</th><th title="Hráči (bez botů) v online zápasech, součet">Hráči v zápasech</th><th>Max online</th><th title="Kolikrát hráči sdíleli kartu s výsledkem">Sdílení</th></tr></thead>
      <tbody>${ST.days.slice(0,14).map(d=>`<tr><td>${new Date(d.day+'T12:00').toLocaleDateString('cs-CZ',{weekday:'short',day:'numeric',month:'numeric'})}</td><td><b>${d.v}</b></td><td>${d.nw}</td><td>${d.ret}${d.v?` <small>(${Math.round(d.ret/d.v*100)} %)</small>`:''}</td><td>${d.acc}</td><td>${d.mob}</td><td>${d.m}</td><td>${d.hm}</td><td>${d.peak}</td><td>${d.sh||0}</td></tr>`).join('')||'<tr><td colspan="10">Zatím žádná data.</td></tr>'}</tbody></table></div>
      ${srcLine(ST.days.slice(0,14))}
      <p class="help">Čísla jsou anonymní: server neukládá adresy ani identifikátory, návštěvník se rozlišuje jen v rámci jednoho dne. Trénink bez serveru se do zápasů nepočítá.</p></section>`:'';
  $('#modBody').innerHTML=statsHTML+`<section class="panel"><div class="row"><h3>Moderace</h3><small class="help">${v.open.length} nevyřízených nahlášení</small></div>
      <form class="inline" id="modFind" autocomplete="off"><label class="field">Najít hráče<input id="modNick" maxlength="16" value="${esc(MOD_UI.nick)}"></label><button class="ghost" type="submit">Hledat</button></form>
      <label class="field">Poznámka k trestu (uvidí ji hráč)<input id="modNote" maxlength="200" placeholder="Např. urážky v chatu"></label>
      ${P?`<div class="rep"><div><b>${esc(P.nick)}</b> <small class="help">úr. ${P.level} · účet od ${new Date(P.created).toLocaleDateString('cs-CZ')}${P.admin?' · moderátor':''}</small></div><small class="help">${state(P)}</small>
        ${P.admin?'':acts(P.id)}<div class="btns">${P.muteUntil?`<button class="go sm" type="button" data-q="unmute" data-id="${P.id}">Zrušit zákaz chatu</button>`:''}${P.banUntil?`<button class="go sm" type="button" data-q="unban" data-id="${P.id}">Odblokovat</button>`:''}</div>
        ${P.history.length?`<div class="lbl">Nahlášení</div>${P.history.map(r=>`<small class="help">${tShort(r.at)} · ${esc(D.REPORT_REASONS[r.reason]||r.reason)} · od ${esc(r.fromNick)} · ${r.status==='open'?'čeká':esc(r.status)}${r.note?` · „${esc(r.note)}“`:''}</small>`).join('')}`:''}</div>`:MOD_UI.nick?'<p class="help">Hráč nenalezen.</p>':''}
    </section>
    <section class="panel"><h3>Nahlášení</h3>${v.open.map(r=>`<div class="rep"><div class="row"><div><b>${esc(r.targetNick)}</b> · ${esc(D.REPORT_REASONS[r.reason]||r.reason)}<small class="help" style="display:block">nahlásil ${esc(r.fromNick)} · ${tShort(r.at)}${r.targetState?' · '+state(r.targetState):''}</small></div></div>
        ${r.note?`<p class="help">„${esc(r.note)}“</p>`:''}
        ${r.ctx.length?`<div class="ctx">${r.ctx.map(m=>`<div><small>${tShort(m.t)} · ${m.ch==='world'?'svět':m.ch==='room'?'místnost':m.ch==='guild'?'klan':'soukromě'}</small> <span translate="no">${esc(m.text)}</span></div>`).join('')}</div>`:'<small class="help">Bez zpráv v chatu.</small>'}
        ${r.targetState?.admin?'<button class="ghost sm" type="button" data-q="dismiss" data-r="'+r.id+'">Zamítnout</button>':acts(r.target,r.id)}</div>`).join('')||'<p class="help">Žádné nevyřízené nahlášení.</p>'}</section>
    <div class="grid2" style="align-items:start">
      <section class="panel"><h3>Potrestaní</h3><div class="flist">${v.sanctioned.map(s=>`<div class="fr"><span><b>${esc(s.nick)}</b><small>${state(s)}</small></span><div class="btns">${s.muteUntil?`<button class="ghost sm" type="button" data-q="unmute" data-id="${s.id}">Zrušit chat</button>`:''}${s.banUntil?`<button class="ghost sm" type="button" data-q="unban" data-id="${s.id}">Odblokovat</button>`:''}</div></div>`).join('')||'<p class="help">Nikdo.</p>'}</div></section>
      <section class="panel"><h3>Záznam</h3><div class="tline">${v.log.map(l=>`<div><small>${tShort(l.t)}</small><span>${esc(l.by)} · ${esc(l.kind)} · ${esc(l.target)}${l.detail?' · '+esc(l.detail):''}</span></div>`).join('')||'<small class="help">Zatím nic.</small>'}</div></section></div>`;
  $('#modFind').onsubmit=e=>{e.preventDefault();MOD_UI.nick=$('#modNick').value.trim();tabMod()};
  const NAMES={dismiss:'Nahlášení zamítnuto.',warn:'Varování odesláno.',mute:'Zákaz chatu udělen.',ban:'Hráč zablokován.',unmute:'Zákaz chatu zrušen.',unban:'Hráč odblokován.'};
  document.querySelectorAll('#modBody .modacts [data-m]').forEach(b=>b.onclick=()=>{const box=b.parentElement,kind=b.dataset.m;
    if(kind==='ban'&&!sure(b,b.textContent))return;
    modAct({kind,target:box.dataset.t,report:box.dataset.r||undefined,minutes:b.dataset.min?+b.dataset.min:undefined,note:$('#modNote').value},NAMES[kind])});
  document.querySelectorAll('#modBody [data-q]').forEach(b=>b.onclick=()=>modAct({kind:b.dataset.q,target:b.dataset.id,report:b.dataset.r},NAMES[b.dataset.q]));
}

// ---------- Sezónní průkaz ----------
const passReady=p=>{if(!p?.pass)return 0;const t=D.passTier(p.pass.xp);let n=0;for(let i=1;i<=t;i++)if(!p.pass.claimed.includes(i))n++;return n};
function tabPass(){
  const p=H.profile,P=p.pass,tier=D.passTier(P.xp),max=D.PASS.tiers,inTier=P.xp-tier*D.PASS.xp,ready=passReady(p);
  const days=Math.max(0,Math.ceil((D.seasonEnd(P.season||D.seasonKey())-Date.now())/864e5));
  const skins=D.CLASS_KEYS.map(k=>[k,D.SKINS[k].find(s=>s.req?.pass)]);
  const cell=(R,n)=>{const got=P.claimed.includes(n),open=n<=tier,big=R.skin||R.title||R.minR===4;
    let act='';
    if(open&&!got){if(R.skin==='pick'){const left=skins.filter(([k,s])=>!D.skinOwned(p,k,s.k));
        act=`<div class="btns">${(left.length?left:skins).map(([k,s])=>`<button class="go sm" type="button" data-pt="${n}" data-cls="${k}" title="${esc(s.name)}">${D.CLASSES[k].name}</button>`).join('')}</div>`}
      else act=`<button class="go sm" type="button" data-pt="${n}">Vyzvednout</button>`}
    return`<div class="ptc${got?' got':open?' open':''}${big?' big':''}"><div class="ptn">${n}</div><small>${D.passRewardText(R)}</small>${R.skin?`<div class="psw">${skins.map(([k,s])=>`<i style="--a:${hex(s.armor)};--g:${hex(s.glow)}" title="${esc(s.name)}"></i>`).join('')}</div>`:''}
      ${got?'<small class="help">Vyzvednuto</small>':act||(open?'':`<small class="help">${num(n*D.PASS.xp-P.xp)} bodů</small>`)}</div>`};
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><div><div class="brand">ZDARMA PRO VŠECHNY S ÚČTEM</div><h3>Sezónní průkaz · ${D.seasonName(P.season||D.seasonKey())}</h3></div><small class="help">končí za ${days} ${days===1?'den':days>=2&&days<=4?'dny':'dní'}</small></div>
      ${P.auto?`<p class="help">Za průkaz sezóny ${D.seasonName(P.auto.season)} ti automaticky přišlo ${P.auto.n} nevyzvednutých odměn.</p>`:''}
      <div class="rank"><span class="rkb" style="--c:#3fffd2">Stupeň ${tier} / ${max}</span><div style="flex:1;min-width:200px"><b style="font-size:18px">${tier>=max?'Průkaz je dokončený':`${num(inTier)} / ${num(D.PASS.xp)} bodů do stupně ${tier+1}`}</b>
        <div class="xpbar" style="width:100%"><i style="width:${tier>=max?100:inTier/D.PASS.xp*100}%"></i></div>
        <small class="help">Body dostaneš ze zkušeností za každý zápas, za denní cíl +${D.PASS.goalXp}, za všechny tři denní cíle navíc +${D.PASS.bonusXp} a za týdenní cíl +${D.PASS.weeklyXp}. Nevyzvednuté odměny ti po konci sezóny přijdou samy.</small></div>
        ${ready?`<button class="go" type="button" id="passAll">Vyzvednout vše (${ready})</button>`:''}</div>
      <div class="psk">${skins.map(([k,s])=>`<div class="skin${D.skinOwned(p,k,s.k)?' cur':''}" style="--a:${hex(s.armor)};--g:${hex(s.glow)}"><div class="sw"></div><b>${esc(s.name)}</b><small>${D.CLASSES[k].name} · ${D.skinOwned(p,k,s.k)?'vlastníš':'stupeň 15 nebo 30'}</small></div>`).join('')}</div></section>
    <section class="panel"><h3>Odměny</h3><div class="ptg">${D.PASS_REWARDS.map((R,i)=>cell(R,i+1)).join('')}</div></section>`;
  const msg=j=>[j.credits?`+${num(j.credits)} kreditů`:'',j.item?j.item.name:'',...(j.items||[]).map(i=>i.name),...(j.skins||[]).map(s=>`vzhled ${s}`),j.title?`titul ${j.title}`:'',...(j.titles||[]).map(t=>`titul ${t}`)].filter(Boolean).join(' · ')||'Vyzvednuto.';
  document.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>act('passClaim',{n:+b.dataset.pt,cls:b.dataset.cls},msg));
  $('#passAll')&&($('#passAll').onclick=()=>act('passClaimAll',{},j=>msg(j)+(p.pass.claimed.includes(15)||D.passTier(p.pass.xp)<15?'':' · vzhled na stupni 15 si vyber sám')));
}

// ---------- Úspěchy ----------
const fmtN=n=>n>=1e6?(n/1e6).toLocaleString('cs-CZ',{maximumFractionDigits:1})+' mil.':num(n);
function tabAch(){
  const p=H.profile,V=p.achView,by=Object.fromEntries(V.list.map(x=>[x.id,x])),T=D.ACH_TIERS;
  const total=D.ACH.length*3,got=V.list.reduce((a,x)=>a+x.reached,0);
  const card=a=>{const s=by[a.id],next=a.t[s.reached],prev=s.reached?a.t[s.reached-1]:0,ready=s.reached-s.claimed;
    const pr=next?Math.max(0,Math.min(1,(s.val-prev)/(next-prev))):1;
    return`<div class="ach${s.reached===3?' done':''}"><div class="achh"><b>${esc(a.name)}</b><span class="pips">${T.map((t,i)=>`<i style="--c:${t.color}" class="${i<s.reached?'on':''}" title="${t.name}: ${fmtN(a.t[i])}"></i>`).join('')}</span></div>
      <small class="help">${esc(a.desc)} ${next?`<b style="color:var(--ink)">${fmtN(Math.min(s.val,next))} / ${fmtN(next)}</b> · další stupeň ${T[s.reached].name.toLowerCase()} za ${num(T[s.reached].credits)} kreditů${s.reached===2&&a.title?` a titul „${esc(a.title)}“`:''}`:`<b style="color:var(--gold)">Hotovo · ${fmtN(s.val)}</b>`}</small>
      ${next?`<div class="xpbar" style="width:100%"><i style="width:${pr*100}%"></i></div>`:''}
      ${ready?`<button class="go sm" type="button" data-ach="${a.id}">Vyzvednout ${ready>1?ready+' stupně':T[s.claimed].name.toLowerCase()}</button>`:''}</div>`};
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><div><h3>Úspěchy</h3><p class="help">${got} / ${total} stupňů · bronz ${num(T[0].credits)}, stříbro ${num(T[1].credits)}, zlato ${num(T[2].credits)} kreditů a titul.</p></div>
      <div class="rank"><span class="rkb" style="--c:var(--gold)">${num(V.pts)} bodů</span>${V.ready?`<button class="go" type="button" id="achAll">Vyzvednout vše (${V.ready})</button>`:''}</div></div>
      <div class="xpbar" style="width:100%"><i style="width:${got/total*100}%"></i></div></section>
    ${Object.entries(D.ACH_CATS).map(([k,n])=>`<section class="panel"><h3>${n}</h3><div class="achs">${D.ACH.filter(a=>a.cat===k).map(card).join('')}</div></section>`).join('')}`;
  const msg=j=>`+${num(j.credits)} kreditů${j.titles.length?` · nový titul ${j.titles.join(', ')}`:''}.`;
  document.querySelectorAll('[data-ach]').forEach(b=>b.onclick=()=>act('achClaim',{id:b.dataset.ach},msg));
  $('#achAll')&&($('#achAll').onclick=()=>act('achClaim',{},msg));
}

// ---------- Klan ----------
Social.onGuild(()=>{if(H.tab==='guild'&&!$('#hub').hidden)tabGuild()});
const sure=(x,label)=>{if(x.dataset.sure)return true;x.dataset.sure='1';x.textContent='Opravdu?';setTimeout(()=>{if(x.isConnected){delete x.dataset.sure;x.textContent=label}},3000);return false};
const gtag=t=>`<span class="cg">[${esc(t)}]</span>`;
async function tabGuild(){
  if(!$('#gBody'))$('#hubBody').innerHTML='<div id="gBody" style="display:grid;gap:22px"><section class="panel"><h3>Klan</h3><p class="help">Načítám…</p></section></div>';
  let v;try{v=await api('/api/guild')}catch(e){if($('#gBody'))$('#gBody').innerHTML=`<section class="panel"><p class="err">${esc(e.message)}</p></section>`;return}
  if(H.tab!=='guild'||!$('#gBody'))return;
  if(v.guild)guildMine(v.guild);else guildNone(v);
}
const gact=(name,body,msg)=>act(name,body,msg);
function guildNone(v){
  const p=H.profile,canCreate=p.level>=v.minLevel,G=H.gnew??={name:'',tag:'',desc:'',open:true,q:''};
  const card=(g,btns)=>`<div class="fr"><span>${gtag(g.tag)} <b>${esc(g.name)}</b><small>úroveň ${g.level} · ${g.n} / ${g.max} členů · ${g.open?'otevřený vstup':'vstup na žádost'}${g.desc?` · ${esc(g.desc)}`:''}</small></span><div class="btns">${btns}</div></div>`;
  $('#gBody').innerHTML=`
    ${v.invites.length?`<section class="panel"><h3>Pozvánky do klanů</h3><div class="flist">${v.invites.map(g=>card(g,`<button class="go sm" type="button" data-g="accept" data-id="${g.id}">Přijmout</button><button class="ghost sm" type="button" data-g="decline" data-id="${g.id}">Odmítnout</button>`)).join('')}</div></section>`:''}
    ${v.applied.length?`<section class="panel"><h3>Tvoje žádosti o vstup</h3><div class="flist">${v.applied.map(g=>card(g,`<button class="ghost sm" type="button" data-g="cancel" data-id="${g.id}">Zrušit žádost</button>`)).join('')}</div></section>`:''}
    <div class="grid2" style="align-items:start">
    <section class="panel"><h3>Najít klan</h3>
      <form class="inline" id="gFind" autocomplete="off"><label class="field">Název nebo zkratka<input id="gQ" maxlength="24" value="${esc(G.q)}"></label><button class="ghost" type="submit">Hledat</button></form>
      <div class="flist" id="gList"><p class="help">Načítám…</p></div></section>
    <section class="panel"><h3>Založit klan</h3>
      <p class="help">Klan roste s každým zápasem svých členů a každá úroveň dává všem členům +1 % zkušeností a kreditů a přidá dvě místa. Členové spolu plní týdenní cíl výher s odměnou pro každého, kdo za klan hrál. Klan má vlastní chat a jeho zkratka se ukazuje u jmen.</p>
      <form id="gNew" style="display:grid;gap:10px" autocomplete="off">
        <div class="inline"><label class="field" style="flex:3 1 160px">Název<input id="gName" maxlength="24" value="${esc(G.name)}" placeholder="Např. Neonoví vlci"></label>
          <label class="field" style="flex:1 1 80px">Zkratka<input id="gTag" class="code" maxlength="4" value="${esc(G.tag)}" placeholder="NV"></label></div>
        <label class="field">Popis (nepovinný)<input id="gDesc" maxlength="160" value="${esc(G.desc)}" placeholder="Koho hledáte, kdy hrajete…"></label>
        <div class="btns"><button type="button" class="chip" id="gOpen" aria-pressed="${G.open}">${G.open?'Otevřený vstup':'Vstup na žádost'}<small>${G.open?'Kdokoli se rovnou přidá':'Žádosti schvaluje vůdce nebo důstojník'}</small></button>
          <button class="go" type="submit" ${canCreate&&p.credits>=v.cost?'':'disabled'}>Založit za ${num(v.cost)} kreditů</button></div>
        ${canCreate?(p.credits<v.cost?`<p class="help">Chybí ti ${num(v.cost-p.credits)} kreditů.</p>`:''):`<p class="help">Klan můžeš založit od úrovně ${v.minLevel}. Do cizího klanu můžeš vstoupit hned.</p>`}
      </form></section></div>`;
  const keep=()=>{G.name=$('#gName').value;G.tag=$('#gTag').value;G.desc=$('#gDesc').value};
  $('#gOpen').onclick=()=>{keep();G.open=!G.open;guildNone(v)};
  $('#gNew').onsubmit=async e=>{e.preventDefault();keep();const j=await gact('guildCreate',{name:G.name,tag:G.tag,desc:G.desc,open:G.open},'Klan založen.');if(j)H.gnew=null};
  const bind=()=>document.querySelectorAll('#gBody [data-g]').forEach(b=>b.onclick=()=>{const id=b.dataset.id;
    ({accept:()=>gact('guildAccept',{id},'Vítej v klanu!'),decline:()=>gact('guildDecline',{id}),cancel:()=>gact('guildCancelApp',{id},'Žádost zrušena.'),
      apply:()=>gact('guildApply',{id},j=>j.joined?'Vítej v klanu!':'Žádost odeslána. Rozhodne vůdce nebo důstojník klanu.')})[b.dataset.g]()});
  const load=async()=>{try{const j=await api('/api/guilds?q='+encodeURIComponent(G.q));if(!$('#gList'))return;const ap=new Set(v.applied.map(g=>g.id));
    $('#gList').innerHTML=j.guilds.map(g=>card(g,ap.has(g.id)?'<small class="help">žádost čeká</small>':g.n>=g.max?'<small class="help">plný</small>':`<button class="${g.open?'go':'ghost'} sm" type="button" data-g="apply" data-id="${g.id}">${g.open?'Vstoupit':'Požádat'}</button>`)).join('')
      ||`<p class="help">${G.q?'Žádný klan neodpovídá hledání.':'Zatím neexistuje žádný klan. Založ první!'}</p>`;bind()}
    catch(e){if($('#gList'))$('#gList').innerHTML=`<p class="err">${esc(e.message)}</p>`}};
  $('#gFind').onsubmit=e=>{e.preventDefault();G.q=$('#gQ').value.trim();load()};
  bind();load();
}
function guildMine(g){
  const lead=g.role==='leader',off=g.role!=='member',W=g.week,R=W.reward;
  const mrow=m=>{const self=m.id===H.profile.id,acts=[];
    if(!self&&lead){acts.push(m.role==='member'?`<button class="ghost sm" type="button" data-gm="up" data-id="${m.id}">Povýšit</button>`:`<button class="ghost sm" type="button" data-gm="down" data-id="${m.id}">Degradovat</button>`);
      acts.push(`<button class="ghost sm" type="button" data-gm="lead" data-id="${m.id}">Předat vedení</button>`)}
    if(!self&&off&&(lead||m.role==='member'))acts.push(`<button class="ghost sm" type="button" data-gm="kick" data-id="${m.id}">Vyhodit</button>`);
    return`<div class="fr"><i class="dot ${m.st}"></i><span><small style="display:inline;color:${m.role==='leader'?'var(--gold)':m.role==='officer'?'var(--cyan)':'var(--muted)'}">${D.GUILD_ROLES[m.role]}</small> <b>${esc(m.nick)}</b>
      <small>úr. ${m.lv} · ${D.CLASSES[m.cls]?.name||''} · tento týden ${m.wk} ${m.wk===1?'zápas':m.wk>=2&&m.wk<=4?'zápasy':'zápasů'}, ${m.ww} ${m.ww===1?'výhra':m.ww>=2&&m.ww<=4?'výhry':'výher'} · ${esc(Social.statusText(m))}</small></span><div class="btns">${acts.join('')}</div></div>`};
  const pr=Math.min(1,W.wins/W.target);
  $('#gBody').innerHTML=`<section class="panel"><div class="row"><div><div class="brand">KLAN · ${D.GUILD_ROLES[g.role].toUpperCase()}</div><h2 class="sec">${gtag(g.tag)} ${esc(g.name)}</h2></div>
      <div class="btns"><button class="go sm" type="button" id="gChat">Klanový chat</button></div></div>
      <div class="rank"><span class="rkb" style="--c:var(--gold)">Úroveň ${g.level}</span><div><b style="font-size:20px">Bonus +${g.bonus} % zkušeností a kreditů</b>
        <small class="help">${g.n} / ${g.max} členů · ${g.open?'otevřený vstup':'vstup na žádost'}${g.xpNext?` · ${num(g.xp)} / ${num(g.xpNext)} zkušeností klanu do další úrovně`:' · nejvyšší úroveň'}</small>
        ${g.xpNext?`<div class="xpbar" style="width:min(320px,70vw)"><i style="width:${g.xp/g.xpNext*100}%"></i></div>`:''}</div></div>
      ${g.desc?`<p class="help">${esc(g.desc)}</p>`:''}
      <p class="help">Každý tvůj zápas dá klanu třetinu zkušeností, které získáš. Každá úroveň klanu přidá všem členům +1 % zkušeností a kreditů (nejvýš +10 %) a dvě místa.</p></section>
    <section class="panel"><div class="row"><h3>Týdenní cíl klanu</h3><small class="help">nový cíl každé pondělí</small></div>
      <div class="lrow ${W.claimed?'r0':W.wins>=W.target?'r4':'r2'}"><div><b>Vyhrajte společně ${W.target} zápasů</b><small>${W.wins} / ${W.target} výher · odměna ${num(R.credits)} kreditů a implantát ${D.RARITIES[R.minR].name.toLowerCase()} nebo lepší · tvoje zápasy tento týden: ${W.mine} (potřeba ${D.GUILD.weekMin})</small>
        <div class="xpbar" style="width:100%"><i style="width:${pr*100}%"></i></div></div>
        <div class="price">${W.wins}/${W.target}</div>${W.claimed?'<small class="help">Vyzvednuto</small>':`<button class="go sm" type="button" id="gClaim" ${W.can?'':'disabled'}>Vyzvednout</button>`}</div></section>
    <div class="grid2" style="align-items:start">
      <section class="panel"><h3>Členové · ${g.members.filter(m=>m.st!=='offline').length} online</h3><div class="flist">${g.members.map(mrow).join('')}</div></section>
      <div style="display:grid;gap:22px">
        ${off?`<section class="panel"><h3>Pozvat do klanu</h3><form class="inline" id="gInv" autocomplete="off"><label class="field">Přezdívka hráče<input id="gInvNick" maxlength="16"></label><button class="go sm" type="submit">Pozvat</button></form>
          ${g.apps.length?`<div class="lbl">Žádosti o vstup</div><div class="flist">${g.apps.map(a=>`<div class="fr"><span><b>${esc(a.nick)}</b><small>úr. ${a.lv} · ${D.CLASSES[a.cls]?.name||''}</small></span><div class="btns"><button class="go sm" type="button" data-ga="1" data-id="${a.id}">Přijmout</button><button class="ghost sm" type="button" data-ga="0" data-id="${a.id}">Odmítnout</button></div></div>`).join('')}</div>`:'<p class="help">Žádné nevyřízené žádosti o vstup.</p>'}</section>`:''}
        ${lead?`<section class="panel"><h3>Nastavení klanu</h3><label class="field">Popis<input id="gEdDesc" maxlength="160" value="${esc(g.desc)}"></label>
          <div class="btns"><button type="button" class="chip" id="gEdOpen" aria-pressed="${g.open}">${g.open?'Otevřený vstup':'Vstup na žádost'}<small>klikni pro změnu</small></button><button class="ghost sm" type="button" id="gEdSave">Uložit popis</button></div></section>`:''}
        <section class="panel"><h3>Dění v klanu</h3><div class="tline">${g.log.map(e=>`<div><small>${new Date(e.t).toLocaleDateString('cs-CZ',{day:'numeric',month:'numeric'})}</small><span>${esc(e.msg)}</span></div>`).join('')||'<small class="help">Zatím nic.</small>'}</div></section>
        <section class="panel"><div class="btns">${lead&&g.n>1?'<p class="help">Než klan opustíš, předej vedení jinému členovi.</p>':`<button class="ghost" type="button" id="gLeave">${g.n<=1?'Rozpustit klan':'Opustit klan'}</button>`}${lead&&g.n>1?'<button class="ghost" type="button" id="gDisband">Rozpustit klan</button>':''}</div></section>
      </div></div>`;
  $('#gChat').onclick=()=>Social.openGuildChat();
  $('#gClaim')&&($('#gClaim').onclick=()=>gact('guildClaim',{},j=>`Odměna klanu: +${num(j.credits)} kreditů a ${j.item.name}.`));
  document.querySelectorAll('#gBody [data-gm]').forEach(b=>b.onclick=()=>{const id=b.dataset.id,k=b.dataset.gm;
    if((k==='kick'||k==='lead')&&!sure(b,k==='kick'?'Vyhodit':'Předat vedení'))return;
    ({up:()=>gact('guildRole',{id,role:'officer'}),down:()=>gact('guildRole',{id,role:'member'}),kick:()=>gact('guildKick',{id}),lead:()=>gact('guildLead',{id},'Vedení předáno.')})[k]()});
  document.querySelectorAll('#gBody [data-ga]').forEach(b=>b.onclick=()=>gact('guildApp',{id:b.dataset.id,ok:b.dataset.ga==='1'}));
  $('#gInv')&&($('#gInv').onsubmit=e=>{e.preventDefault();const n=$('#gInvNick').value.trim();if(n)gact('guildInvite',{nick:n},'Pozvánka odeslána.')});
  $('#gEdOpen')&&($('#gEdOpen').onclick=()=>gact('guildEdit',{open:!g.open}));
  $('#gEdSave')&&($('#gEdSave').onclick=()=>gact('guildEdit',{desc:$('#gEdDesc').value},'Popis uložen.'));
  $('#gLeave')&&($('#gLeave').onclick=e=>{if(sure(e.currentTarget,g.n<=1?'Rozpustit klan':'Opustit klan'))gact('guildLeave',{},g.n<=1?'Klan rozpuštěn.':'Opustil jsi klan.')});
  $('#gDisband')&&($('#gDisband').onclick=e=>{if(sure(e.currentTarget,'Rozpustit klan'))gact('guildDisband',{},'Klan rozpuštěn.')});
}

// ---------- Kampaň ----------
const modeLabel=m=>m.mode==='waves'?`Vlny · ${m.waves}${m.waveBoss?` · boss ${D.BOSSES[m.waveBoss].name}`:''}`:`Boss · ${D.BOSSES[m.boss].name}`;
function tabCampaign(){
  const p=H.profile,c=p.campaign,cv=Object.fromEntries(p.campaignView.map(x=>[x.id,x])),E=p.echo,P=H.play;
  const done=c.cleared.length;
  const play=(id)=>`<div class="btns"><button class="go sm" type="button" data-ms="${id}" data-solo="1">Hrát s boty</button><button class="ghost sm" type="button" data-ms="${id}">Založit místnost s přáteli</button></div>`;
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><h3>Kampaň relikvií · ${done} / ${D.MISSIONS.length}</h3>
      <div class="seg" id="cDiff">${[['easy','Lehká'],['normal','Normální'],['hard','Těžká']].map(([k,n])=>`<button type="button" data-d="${k}" aria-pressed="${k===P.diff}">${n}</button>`).join('')}</div></div>
      <p class="help">Mise se odemykají postupně a podle úrovně. První dokončení dává velkou odměnu a titul. Opakované výhry dávají střepy bosse: za ${D.SHARDS_FOR_PLAN} střepů vyrobíš legendární implantát. Hrát můžeš s boty nebo až se třemi přáteli.</p>
      <div class="lrow r2"><div><b>Týdenní cíl kampaně</b><small>${Math.min(c.weekWins,D.WEEKLY_CAMPAIGN_WINS)} / ${D.WEEKLY_CAMPAIGN_WINS} výher v misích nebo Ozvěně · odměna 400 kreditů a vzácný implantát</small></div>
        <div class="price">${Math.min(c.weekWins,D.WEEKLY_CAMPAIGN_WINS)}/${D.WEEKLY_CAMPAIGN_WINS}</div>${c.weekClaimed?'<small class="help">Vyzvednuto</small>':`<button class="go sm" type="button" id="cWeek" ${c.weekWins<D.WEEKLY_CAMPAIGN_WINS?'disabled':''}>Vyzvednout</button>`}</div></section>
    <div class="list">${D.MISSIONS.map((m,i)=>{const st=cv[m.id],key=m.boss||m.waveBoss,sh=key?c.shards[key]|0:0,r=m.reward;
      return`${!i||(m.act||1)!==(D.MISSIONS[i-1].act||1)?`<h2 class="sec">${D.ACTS[m.act||1]}</h2>`:''}<section class="panel" style="${st.open?'':'opacity:.6'}"><div class="row"><h3>${String(i+1).padStart(2,'0')} · ${m.name}</h3><span class="help">${st.cleared?'<b style="color:var(--green)">Dokončeno</b>':st.open?'<b style="color:var(--gold)">Odemčeno</b>':`Zamčeno · úroveň ${m.level}${i?` a mise ${D.MISSIONS[i-1].name}`:''}`}</span></div>
        <p class="help">${m.desc}</p><p class="help">${modeLabel(m)} · ${D.MAPS[m.map].name}</p>
        <p class="help">${st.cleared?(key?`Střepy ${D.BOSSES[key].name}: <b>${sh} / ${D.SHARDS_FOR_PLAN}</b> (+${D.SHARDS_PER_WIN} za výhru)`:'Opakování dává běžné odměny.'):`Odměna za první dokončení: ${num(r.xp)} zkušeností, ${num(r.credits)} kreditů, implantát ${D.RARITIES[r.minR].name.toLowerCase()} nebo lepší, titul „${r.title}“${r.skin?' a relikviový vzhled povolání, se kterým misi dokončíš':''}.`}</p>
        ${st.open?play(m.id):''}${key&&sh>=D.SHARDS_FOR_PLAN?`<button class="go alt sm" type="button" data-craft="${key}">Vyrobit plán ${D.BOSSES[key].name}</button>`:''}</section>`}).join('')}
      <section class="panel" style="${p.echoOpen?'':'opacity:.6'}"><div class="row"><h3>Ozvěna jádra · týdenní výzva</h3><span class="help">${p.echoOpen?(c.echoWon?'<b style="color:var(--green)">Tento týden pokořeno</b>':'<b style="color:var(--gold)">Otevřeno</b>'):'Odemkne se po misi Omega'}</span></div>
        <p class="help">Tento týden: ${D.BOSSES[E.boss].name} na mapě ${D.MAPS[E.map].name}. Modifikátory: ${E.mods.map(k=>`<b>${D.ECHO_MODS[k].name}</b> (${D.ECHO_MODS[k].desc.toLowerCase()})`).join(', ')}.</p>
        <p class="help">První výhra v týdnu: 600 zkušeností a epický implantát. Výzva se mění každé pondělí.</p>${p.echoOpen?play('echo'):''}</section></div>`;
  document.querySelectorAll('#cDiff button').forEach(b=>b.onclick=()=>{P.diff=b.dataset.d;store.set('play',P);tabCampaign()});
  document.querySelectorAll('[data-ms]').forEach(b=>b.onclick=()=>H.cb.mission(b.dataset.ms,{solo:!!b.dataset.solo,diff:P.diff,cls:H.cls,name:p.nick}));
  document.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>act('craftPlan',{boss:b.dataset.craft},j=>`Vyroben: ${j.item.name}.`));
  $('#cWeek')&&($('#cWeek').onclick=()=>act('claimWeekly',{},j=>`+${j.credits} kreditů a ${j.item.name}.`));
}

// ---------- Cíle ----------
// daily login reward: seven days in a row, the claimed ones ticked, today's highlighted
function loginPanel(){
  const L=H.profile?.loginView;if(!L)return'';
  const days=D.LOGIN_DAYS.map((R,i)=>{const n=i+1,done=n<=L.claimed,today=L.can&&n===L.day;
    return`<div class="lday${done?' done':''}${today?' today':''}${n===7?' big':''}"><b>Den ${n}</b><small>${D.loginRewardText(R)}</small>${done?'<i aria-label="vyzvednuto">✓</i>':''}</div>`}).join('');
  return`<section class="panel loginp"><div class="row"><div><h3>Denní odměna</h3><p class="help">${L.can?`Dnes je den ${L.day} ze 7.${L.broken?' Včera jsi nepřišel, řada začíná znovu.':''}`:`Dnešní odměna vyzvednuta. Zítra den ${L.next} ze 7, když nevynecháš den.`} Odměna se mění o půlnoci (Praha).</p></div>
    ${L.can?'<button class="go" type="button" id="loginClaim">Vyzvednout</button>':''}</div><div class="ldays">${days}</div></section>`;
}
function bindLogin(){$('#loginClaim')&&($('#loginClaim').onclick=()=>act('loginClaim',{},j=>`Den ${j.day}: +${num(j.credits)} kreditů${j.essence?`, +${j.essence} esence`:''}${j.item?`, ${j.item.name}`:''}${j.crystal?`, ${D.crystalName(j.crystal)}`:''}${j.pass?`, +${j.pass.gain} bodů průkazu`:''}`))}
function tabGoals(){
  const p=H.profile,G=p.goals;
  const card=(g,def,weekly)=>{const pr=Math.min(g.prog,def.target),ok=pr>=def.target;
    return`<div class="lrow ${g.claimed?'r0':ok?'r4':'r2'}"><div><b>${def.name}</b><small>${num(pr)} / ${num(def.target)} · ${num(def.xp)} zkušeností, ${num(def.cr)} kreditů${weekly?' a epický implantát':''}</small>
      <div class="xpbar" style="width:100%"><i style="width:${pr/def.target*100}%"></i></div></div>
      ${g.claimed?'<small class="help">Vyzvednuto</small>':`<button class="go sm" type="button" data-claim="${weekly?'weekly':g.id}" ${ok?'':'disabled'}>Vyzvednout</button>`}
      ${!weekly&&!g.claimed&&!G.rerolled?`<button class="ghost sm" type="button" data-reroll="${g.id}">Vyměnit</button>`:'<span></span>'}</div>`};
  $('#hubBody').innerHTML=`${loginPanel()}<section class="panel"><h3>Denní cíle</h3><p class="help">Nové cíle každý den o půlnoci (Praha). Jeden cíl denně můžeš vyměnit. Za vyzvednutí všech tří získáš navíc ${D.DAILY_BONUS.xp} zkušeností, ${D.DAILY_BONUS.cr} kreditů a implantát.${G.bonus?' <b style="color:var(--green)">Bonus za dnešek vyzvednut.</b>':''}</p>
      <div class="list">${G.list.map(g=>card(g,D.GOALS[g.id])).join('')}</div></section>
    <section class="panel"><h3>Týdenní cíl</h3><p class="help">Mění se každé pondělí.</p><div class="list">${G.weekly?card(G.weekly,D.WEEKLY_GOALS[G.weekly.id],true):''}</div></section>`;
  bindLogin();
  document.querySelectorAll('[data-claim]').forEach(b=>b.onclick=()=>act('claimGoal',{id:b.dataset.claim},j=>`+${num(j.xp)} zkušeností, +${num(j.credits)} kreditů${j.item?`, ${j.item.name}`:''}${j.levelUps.length?` · úroveň ${j.levelUps.at(-1)}!`:''}`));
  document.querySelectorAll('[data-reroll]').forEach(b=>b.onclick=()=>act('rerollGoal',{id:b.dataset.reroll},'Cíl vyměněn.'));
}

// ---------- Profese ----------
function tabProf(){
  const p=H.profile,L=D.PROF_LV,lv=p.level;
  const norm=x=>JSON.stringify(Object.fromEntries(Object.entries({...x,slots:x.slots||{}}).filter(([,v])=>v!=null&&v!==false).sort()));
  if(!H.pd||H.pd.key!==JSON.stringify(p.prof))H.pd={key:JSON.stringify(p.prof),base:norm(p.prof||{}),d:JSON.parse(JSON.stringify(p.prof||{}))};
  const d=H.pd.d;d.slots??={};
  const dirty=norm(d)!==H.pd.base,S=d.main?D.SCHOOLS[d.main]:null,k=H.cls;
  const gate=(need,body,title)=>`<section class="panel" style="${lv>=need?'':'opacity:.55'}"><div class="row"><h3>${title}</h3><span class="help">úroveň ${need}${lv>=need?'':' · zamčeno'}</span></div>${lv>=need?body:''}</section>`;
  const chips=(name,items,cur,dis)=>`<div class="chips">${items.map(([id,t,s])=>`<button type="button" class="chip" data-f="${name}" data-v="${id}" aria-pressed="${cur===id}" ${dis?'disabled':''}>${t}<small>${s}</small></button>`).join('')}</div>`;
  const passList=S?Object.entries(D.PASSIVES).filter(([,x])=>x.school===d.main):[];
  const pass=(f,other)=>S?chips(f,passList.filter(([id])=>!other.includes(id)).map(([id,x])=>[id,x.name,x.desc]),d[f]):'<p class="help">Nejdřív zvol hlavní profesi.</p>';
  const avail=D.availableSkills({level:lv,prof:d},k),cur=d.slots[k]||['c0','c1','c2'];
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><h3>Profese</h3><div class="btns"><button class="go" id="pSave" type="button" ${dirty?'':'disabled'}>Uložit profesi</button><button class="ghost" id="pUndo" type="button" ${dirty?'':'disabled'}>Zahodit změny</button></div></div>
      <p class="help">Profese platí pro všechna povolání. Odemyká nové schopnosti do slotů Q, E a R, pasivky a úpravy. Změny jsou zdarma mimo zápas.</p>
      ${lv<L.main?`<p class="help">Profesi zvolíš od úrovně ${L.main}. Tvoje úroveň je ${lv}.</p>`:''}</section>
    ${gate(L.main,`<div class="modes">${Object.entries(D.SCHOOLS).map(([id,s])=>`<button type="button" class="mc" data-main="${id}" aria-pressed="${d.main===id}"><span class="tag" style="color:${s.color}">PROFESE</span><b>${s.name}</b><small>${s.desc}</small><small>${s.skills.map(x=>D.PROF_SKILLS[x].name).join(' · ')}</small></button>`).join('')}</div>`,'Hlavní profese')}
    ${gate(L.main,pass('p1',[d.p2,d.p3]),'Talent profese')}
    ${gate(L.skills,S?`<div class="skl">${S.skills.map(id=>{const s=D.PROF_SKILLS[id];return`<div class="sk"><kbd>${svg(s.icon)}</kbd><div><b>${s.name}</b>${s.desc} <small>${s.cost} en · ${s.cd} s</small></div></div>`}).join('')}</div>
      <div class="lbl">Větev schopnosti · +15 % síly a −15 % čekání</div>${chips('branch',S.skills.map(id=>[id,D.PROF_SKILLS[id].name,'Posílit tuto schopnost']),d.branch)}`:'<p class="help">Nejdřív zvol hlavní profesi.</p>','Schopnosti profese a větev')}
    ${gate(L.pass2,pass('p2',[d.p1,d.p3]),'Druhá pasivka')}
    ${gate(L.second,`<p class="help">Jedna schopnost jiné profese, kterou si můžeš dát do slotu.</p>${chips('second',Object.entries(D.SCHOOLS).filter(([id])=>id!==d.main).map(([id,s])=>[id,s.name,s.desc]),d.second)}
      ${d.second&&D.SCHOOLS[d.second]?chips('secondSkill',D.SCHOOLS[d.second].skills.map(id=>[id,D.PROF_SKILLS[id].name,D.PROF_SKILLS[id].desc]),d.secondSkill):''}`,'Vedlejší profese')}
    ${gate(L.mod,S?`<p class="help">Jeden aktivní protokol mění, jak funguje jedna schopnost hlavní profese. Platí, jen když ji máš ve slotu. Každá schopnost má dva protokoly.</p>
      <div class="chips">${S.skills.flatMap(id=>['a','b'].map(v=>{const P=v==='a'?D.PROF_SKILLS[id].mod:D.PROF_SKILLS[id].proto,on=d.mod===id&&(d.proto==='b'?'b':'a')===v;
        return`<button type="button" class="chip" data-pr="${id}|${v}" aria-pressed="${on}">${P.name} · ${D.PROF_SKILLS[id].name}<small>${P.desc}</small></button>`})).join('')}</div>`:'','Protokoly')}
    ${gate(L.pass3,pass('p3',[d.p1,d.p2]),'Třetí pasivka')}
    ${gate(L.ult,`<div class="chips"><button type="button" class="chip" id="pUlt" aria-pressed="${!!d.ultMod}">${d.ultMod?'Zapnuto':'Vypnuto'}<small>Platí pro ultimátku povolání, které hraješ.</small></button></div>
      <div class="skl">${Object.entries(D.ULT_MODS).map(([c,u])=>`<div class="sk"><kbd>F</kbd><div><b>${D.CLASSES[c].name}: ${u.name}</b>${u.desc}</div></div>`).join('')}</div>`,'Úprava ultimátky')}
    ${gate(L.cap,S?`<p class="talent" style="--c:${S.color}"><b>${S.cap.name}.</b> ${S.cap.desc}</p>`:'','Vrchol profese')}
    <section class="panel"><div class="row"><h3>Sloty schopností</h3><div class="seg" id="pCls">${D.CLASS_KEYS.map(c=>`<button type="button" data-k="${c}" aria-pressed="${c===k}">${D.CLASSES[c].name}</button>`).join('')}</div></div>
      <p class="help">Vyber tři různé schopnosti pro klávesy Q, E a R. Ultimátka na F zůstává.</p>
      <div class="inline">${[0,1,2].map(i=>`<label class="field">${'QER'[i]}<select data-slot="${i}">${avail.map(id=>`<option value="${id}" ${cur[i]===id?'selected':''}>${D.skillDef(k,id).name}</option>`).join('')}</select></label>`).join('')}</div>
      <div class="err" id="pErr"></div></section>`;
  const re=()=>tabProf();
  document.querySelectorAll('[data-main]').forEach(b=>b.onclick=()=>{if(d.main===b.dataset.main)return;const old=d.main?D.SCHOOLS[d.main].skills:[];
    Object.assign(d,{main:b.dataset.main,p1:null,p2:null,p3:null,branch:null,mod:null,proto:null});if(d.second===d.main){d.second=null;d.secondSkill=null}
    for(const c of Object.keys(d.slots))if(d.slots[c].some(x=>old.includes(x)))delete d.slots[c];re()});
  document.querySelectorAll('[data-pr]').forEach(b=>b.onclick=()=>{const [id,v]=b.dataset.pr.split('|');if(d.mod===id&&(d.proto==='b'?'b':'a')===v){d.mod=null;d.proto=null}else{d.mod=id;d.proto=v==='b'?'b':null}re()});
  document.querySelectorAll('[data-f]').forEach(b=>b.onclick=()=>{const f=b.dataset.f;d[f]=d[f]===b.dataset.v?null:b.dataset.v;if(f==='second')d.secondSkill=null;re()});
  $('#pUlt')&&($('#pUlt').onclick=()=>{d.ultMod=!d.ultMod;re()});
  document.querySelectorAll('#pCls button').forEach(b=>b.onclick=()=>{H.cls=b.dataset.k;store.set('cls',H.cls);re()});
  document.querySelectorAll('[data-slot]').forEach(s=>s.onchange=()=>{const a=[...cur];a[+s.dataset.slot]=s.value;d.slots[k]=a;re()});
  $('#pUndo').onclick=()=>{H.pd=null;re()};
  $('#pSave').onclick=()=>{
    for(const [c,s] of Object.entries(d.slots))if(new Set(s).size!==3){$('#pErr').textContent=`${D.CLASSES[c].name}: každý slot musí mít jinou schopnost.`;return}
    const body={...d};for(const x of Object.keys(body))if(body[x]==null)delete body[x];
    act('prof',body,'Profese uložena.').then(j=>{if(j)H.pd=null;renderHub()});
  };
}

// ---------- Postava ----------
function tabHero(){
  const p=H.profile,k=H.cls,d=derived(k),cur=p.skin?.[k]||'default',st=p.stats;
  const mods=Object.entries(d.L.mods).filter(([x])=>D.STATS[x]).map(([x,v])=>`<span>${D.fmtStat(x,v)}</span>`).join('')||'<span>Žádné bonusy</span>';
  const uniq=d.L.uniq.filter(u=>D.UNIQUES[u]).map(u=>`<p class="talent"><b style="color:var(--gold)">${D.UNIQUES[u].name}.</b> ${D.UNIQUES[u].desc}</p>`).join('')
    +Object.entries(d.L.sets||{}).filter(([,n])=>n>=2).map(([k,n])=>{const S=D.SETS[k];return`<p class="talent"><b style="color:${D.SET_COLOR}">Sada ${S.name} (${n}/3).</b> ${S.b2.desc}${n>=3?' '+S.b3.desc:''}</p>`}).join('');
  $('#hubBody').innerHTML=`${classCards()}
    <div class="grid2">
      <section class="panel"><h3>${D.CLASSES[k].name} · vzhled</h3><canvas id="preview" width="520" height="520"></canvas>
        <div class="skins">${D.SKINS[k].map(s=>{const own=D.skinOwned(p,k,s.k),r=s.req;
          const note=own?(s.k===cur?'Nasazeno':'Vlastníš'):D.skinReqText(r);
          return`<button type="button" class="skin${s.k===cur?' cur':''}${s.legend?' legend':''}${own?'':' locked'}${H.trySkin===s.k?' try':''}" data-skin="${s.k}" data-own="${own?1:''}" title="${esc(s.desc||'')}" style="--a:${hex(s.armor)};--g:${hex(s.glow)};--x:${hex(s.accent??s.armor)}"><div class="sw"></div><b>${s.name}</b><small>${note}</small></button>`}).join('')}</div>
        <p class="help">${(()=>{const s=D.skinOf(k,H.trySkin||cur);return s.desc?`<b style="color:${hex(s.glow)}">${esc(s.name)}:</b> ${esc(s.desc)}`:'Kliknutím na zamčený vzhled si ho prohlédneš na modelu.'})()}</p></section>
      <section class="panel"><h3>Vlastnosti</h3><div class="stats">${d.rows.map(([a,b])=>`<div class="stat">${a}<b>${b}</b></div>`).join('')}</div>
        <div class="lbl">Bonusy z implantátů a stromu</div><div class="mods">${mods}</div>${uniq}
        <div class="lbl">Implantáty</div><div class="items">${D.SLOT_KEYS.map(s=>itemCard(p.inv.find(i=>i.id===p.eq[s]),{slot:s,eq:true})).join('')}</div>
        <div class="lbl">Taktická akce · klávesa T</div><div class="chips">${D.TACTIC_KEYS.map(t=>{const T=D.TACTICS[t],ok=p.level>=T.lvl;
          return`<button type="button" class="chip" data-tac="${t}" aria-pressed="${(p.tactic||'dodge')===t}" ${ok?'':'disabled'}>${T.name} · ${T.cd} s<small>${ok?T.desc:`Od úrovně ${T.lvl}`}</small></button>`}).join('')}</div>
        <div class="lbl">Titul</div>${p.titles.length?`<div class="chips">${['',...p.titles].map(t=>`<button type="button" class="chip" data-title="${esc(t)}" aria-pressed="${(p.title||'')===t}">${t?esc(t):'Bez titulu'}</button>`).join('')}</div>`:'<p class="help">Tituly získáš za první dokončení misí kampaně.</p>'}
      </section></div>
    <section class="panel"><div class="row"><h3>Sestavy · ${p.builds.length} / ${D.BUILDS_MAX}</h3>
        <div class="inline"><label class="field">Název sestavy<input id="bName" maxlength="24" placeholder="Např. Boss tank"></label><button class="go sm" id="bSave" type="button">Uložit aktuální</button></div></div>
      <p class="help">Sestava si pamatuje povolání, vybavené implantáty, strom dovedností, vzhled a sloty profese. Načtení je zdarma, mimo zápas. Stejný název přepíše starou sestavu.</p>
      <div class="list">${p.builds.map(b=>{const eq=D.SLOT_KEYS.map(s=>p.inv.find(i=>i.id===b.eq[s])).filter(Boolean);
        return`<div class="lrow"><div><b>${esc(b.name)}</b><small>${D.CLASSES[b.cls].name} · ${D.treeSpent(b.tree)} b. ve stromu · ${eq.map(i=>`<span style="color:${D.RARITIES[i.r].color}">${esc(i.name)}</span>`).join(', ')||'bez implantátů'}${b.slots?' · '+b.slots.map(id=>D.skillDef(b.cls,id)?.name).join(', '):''}</small></div>
          <button class="go sm" type="button" data-bl="${b.id}">Načíst</button><button class="ghost sm" type="button" data-bd="${b.id}">Smazat</button></div>`}).join('')||'<p class="help">Zatím žádná sestava.</p>'}</div></section>`;
  bindClassCards();
  // an owned skin is equipped; a locked one is only shown on the preview model
  document.querySelectorAll('[data-skin]').forEach(b=>b.onclick=()=>{if(b.dataset.own){H.trySkin=null;act('skin',{cls:k,skin:b.dataset.skin},'Vzhled nasazen.')}else{H.trySkin=b.dataset.skin;tabHero()}});
  document.querySelectorAll('[data-tac]').forEach(b=>b.onclick=()=>act('tactic',{tactic:b.dataset.tac},'Taktická akce nastavena.'));
  document.querySelectorAll('[data-title]').forEach(b=>b.onclick=()=>act('title',{title:b.dataset.title||null},'Titul nastaven.'));
  document.querySelectorAll('#hubBody .item[data-id]').forEach(b=>b.onclick=()=>{H.inv.sel=b.dataset.id;H.tab='inv';renderHub()});
  $('#bSave').onclick=()=>act('buildSave',{name:$('#bName').value,cls:k},j=>`Sestava ${j.build.name} uložena.`);
  document.querySelectorAll('[data-bl]').forEach(b=>b.onclick=async()=>{const j=await act('buildLoad',{id:b.dataset.bl},j=>j.missing.length?`Načteno, chybí: ${j.missing.join(', ')}.`:'Sestava načtena.');
    if(j){H.cls=j.profile.cls;store.set('cls',H.cls);H.pd=null;H.tree.draft=null;renderHub()}});
  document.querySelectorAll('[data-bd]').forEach(b=>b.onclick=()=>act('buildDelete',{id:b.dataset.bd},'Sestava smazána.'));
  if(H.trySkin&&!D.SKINS[k].some(s=>s.k===H.trySkin))H.trySkin=null;
  H.cb.preview($('#preview'),k,H.trySkin||cur);
}

// ---------- Inventář ----------
function tabInv(){
  const p=H.profile,I=H.inv;
  const list=p.inv.filter(i=>(!I.slot||i.slot===I.slot)&&i.r>=I.minR).sort((a,b)=>b.r-a.r||b.lvl-a.lvl);
  const sel=p.inv.find(i=>i.id===I.sel);
  const cheap=p.inv.filter(i=>i.r===0&&!isEq(i)&&!i.lock);
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><h3>Inventář · ${p.inv.length} / ${D.INV_MAX}</h3>
      <div class="btns"><span class="res">${num(p.essence|0)} <small>ESENCE</small></span><span class="res">${p.frags|0} <small>FRAGMENTŮ</small></span>
      <button class="ghost sm" id="sellCommon" type="button" ${cheap.length?'':'disabled'}>Prodat běžné nevybavené (${cheap.length}) za ${num(cheap.reduce((a,i)=>a+D.itemValue(i),0))} kr.</button></div></div>
      <div class="row"><div class="seg" id="fSlot"><button type="button" data-s="" aria-pressed="${!I.slot}">Vše</button>${D.SLOT_KEYS.map(s=>`<button type="button" data-s="${s}" aria-pressed="${I.slot===s}">${D.SLOTS[s].name}</button>`).join('')}</div>
      <div class="seg" id="fR">${D.RARITIES.map((r,i)=>`<button type="button" data-r="${i}" aria-pressed="${I.minR===i}">${i?r.name+' +':'Všechny'}</button>`).join('')}</div></div></section>
    <div class="grid2"><section class="panel"><div class="items">${list.map(it=>itemCard(it,{sel:it.id===I.sel,eq:isEq(it)})).join('')||'<p class="help">Žádné předměty v tomto filtru. Implantáty padají z NPC, bossů a po zápasech. Koupit je můžeš v Obchodě nebo na Tržišti.</p>'}</div></section>
      <section class="panel">${sel?itemDetail(sel):'<p class="help">Vyber implantát a uvidíš jeho vlastnosti. Vybavit můžeš jeden do každého slotu: Jádro, Derma a Neurál. Implantáty platí pro všechna povolání.</p>'}</section></div>`;
  document.querySelectorAll('#fSlot button').forEach(b=>b.onclick=()=>{I.slot=b.dataset.s;tabInv()});
  document.querySelectorAll('#fR button').forEach(b=>b.onclick=()=>{I.minR=+b.dataset.r;tabInv()});
  document.querySelectorAll('#hubBody .item[data-id]').forEach(b=>b.onclick=()=>{I.sel=b.dataset.id;tabInv()});
  $('#sellCommon').onclick=()=>act('sell',{ids:cheap.map(i=>i.id)},j=>`Prodáno za ${num(j.credits)} kreditů.`);
  if(sel)bindItemDetail(sel);
}
const costTxt=c=>[c.credits?`${num(c.credits)} kr.`:'',c.essence?`${num(c.essence)} esence`:'',c.fragments?`${c.fragments} fragmentů`:''].filter(Boolean).join(' + ');
function itemDetail(it){
  const p=H.profile,eq=isEq(it),v=D.itemValue(it),st=D.itemStats(it),m=D.upgradeMult(it);
  const uc=D.upgradeCost(it),rc=D.retuneCost(it),ns=it.sock?.length||0,smax=D.SOCKETS_MAX[it.r];
  const next=uc?D.itemStats({...it,up:(it.up|0)+1}):null;
  const owned=Object.entries(p.crystals||{}).filter(([,n])=>n>0).sort();
  const essOut=D.ESSENCE[it.r]+Array.from({length:it.up|0},(_,n)=>Math.floor((D.upgradeCost(it,n)?.essence||0)/2)).reduce((a,b)=>a+b,0);
  return`<div class="idet r${it.r}"><h4>${esc(it.name)}${it.up?` <span class="iup">+${it.up}</span>`:''}</h4><small class="help">${D.RARITIES[it.r].name} · ${D.SLOTS[it.slot].name} · úroveň ${it.lvl}${eq?' · vybaveno':''}${it.lock?' · zamčeno':''}</small>
    <ul>${it.aff.map((a,i)=>`<li>${D.fmtStat(a.k,Math.round(a.v*m*10)/10)}${next?` <small class="help">→ ${Math.round(a.v*(m+D.UPGRADE_STEP)*10)/10}</small>`:''}${p.level>=rc.level&&!it.offer&&it.aff.length?` <button class="ghost xs" type="button" data-rt="${i}" title="Přeladit za ${costTxt(rc)}">přeladit</button>`:''}</li>`).join('')}
      ${st.filter(a=>a.crystal).map(a=>`<li style="color:${D.parseCrystal(a.crystal).C.color}">${D.fmtStat(a.k,a.v)} <small class="help">· ${D.crystalName(a.crystal)}</small></li>`).join('')}</ul>${it.u?`<p class="uq">${D.UNIQUES[it.u].desc}</p>`:''}${setBlock(it)}
    ${it.offer?`<div class="rew"><b>Přeladění · ${D.fmtStat(it.aff[it.offer.i].k,it.aff[it.offer.i].v)} → <span style="color:var(--green)">${D.fmtStat(it.offer.k,it.offer.v)}</span></b><small class="help">Hodnoty jsou bez vylepšení, to se počítá navíc.</small>
      <div class="btns"><button class="go sm" type="button" id="rtYes">Vzít novou</button><button class="ghost sm" type="button" id="rtNo">Nechat původní</button></div></div>`:''}
    <div class="btns"><button class="go sm" id="eqBtn" type="button">${eq?'Sundat':'Vybavit'}</button><button class="ghost sm" id="lockBtn" type="button">${it.lock?'Odemknout':'Zamknout'}</button>
      ${it.lock?'':`<button class="ghost sm" id="sellBtn" type="button">Prodat za ${num(v)} kr.</button><button class="ghost sm" id="salvBtn" type="button">Rozložit · ${essOut} esence${D.FRAGMENTS[it.r]?` + ${D.FRAGMENTS[it.r]} fragmenty`:''}</button>`}</div>
    <div class="forge"><div class="lbl">Dílna</div>
      ${uc?`<div class="frow"><span>Vylepšit na <b>+${(it.up|0)+1}</b> (+${D.UPGRADE_STEP*100} % ke všem vlastnostem)<small>${costTxt(uc)}${p.level<uc.level?` · od úrovně ${uc.level}`:''}</small></span><button class="go sm" id="upBtn" type="button" ${p.level<uc.level||it.offer?'disabled':''}>Vylepšit</button></div>`:`<div class="frow"><span>Nejvyšší stupeň <b>+${D.UPGRADE_MAX}</b></span></div>`}
      <div class="frow"><span>Přeladění vlastnosti<small>${p.level>=rc.level?`U vlastnosti klikni na „přeladit“ · ${costTxt(rc)} · nabídne náhodnou jinou vlastnost`:`Od úrovně ${rc.level}`}</small></span></div>
      <div class="frow"><span>Zdířky ${ns} / ${smax}<small>${smax?(ns<smax?`Další zdířka: ${costTxt(D.SOCKET_COST[ns])}`:'Všechny zdířky otevřené'):'Běžný implantát zdířky nemá'}</small></span>${ns<smax?'<button class="ghost sm" id="sockOpen" type="button">Otevřít</button>':''}</div>
      ${ns?`<div class="sockrow">${it.sock.map((s,i)=>{const c=s&&D.parseCrystal(s);return c?`<div class="sock on" style="--c:${c.C.color}"><b>${D.crystalName(s)}</b><small>${D.fmtStat(c.C.stat,c.v)}</small><button class="ghost xs" type="button" data-take="${i}">Vyjmout · ${30*c.tier} kr.</button></div>`
        :`<div class="sock"><b>Prázdná zdířka</b>${owned.length?`<select data-put="${i}"><option value="">Zasadit krystal…</option>${owned.map(([k,n])=>`<option value="${k}">${D.crystalName(k)} (${n}×) · ${D.fmtStat(D.parseCrystal(k).C.stat,D.parseCrystal(k).v)}</option>`).join('')}</select>`:'<small class="help">Nemáš krystaly. Padají ze zápasů a z rozložených epických implantátů.</small>'}</div>`}).join('')}</div>`:''}
    </div>
    ${it.lock?'':`<div class="inline"><label class="field">Cena na tržišti<input id="listPrice" type="number" min="10" max="1000000" value="${Math.max(10,v*3)}"></label><button class="ghost sm" id="listBtn" type="button">Nabídnout</button></div>
    <p class="help">Tržiště si z prodeje bere ${D.MARKET_FEE*100} %. Nabídka vyprší po 7 dnech a předmět se ti vrátí. Vylepšení i krystaly v zdířkách se prodávají s implantátem.</p>`}</div>`;
}
function bindItemDetail(sel){
  const I=H.inv,eq=isEq(sel),id=sel.id;
  $('#eqBtn').onclick=()=>act('equip',{slot:sel.slot,itemId:eq?null:id},eq?'Implantát sundán.':'Implantát vybaven.');
  $('#lockBtn').onclick=()=>act('lock',{itemId:id},j=>j.lock?'Implantát zamčen: nejde prodat ani rozložit.':'Implantát odemčen.');
  $('#sellBtn')&&($('#sellBtn').onclick=()=>{I.sel=null;act('sell',{ids:[id]},j=>`Prodáno za ${num(j.credits)} kreditů.`)});
  $('#salvBtn')&&($('#salvBtn').onclick=e=>{if(sel.r>=3&&!sure(e.currentTarget,e.currentTarget.textContent))return;I.sel=null;act('salvage',{ids:[id]},salvMsg)});
  $('#listBtn')&&($('#listBtn').onclick=()=>{const price=+$('#listPrice').value;I.sel=null;act('marketList',{itemId:id,price},`Nabídnuto na tržišti za ${num(price)} kreditů.`)});
  $('#upBtn')&&($('#upBtn').onclick=()=>act('upgrade',{itemId:id},j=>`Vylepšeno na +${j.up}.`));
  document.querySelectorAll('[data-rt]').forEach(b=>b.onclick=()=>act('retune',{itemId:id,i:+b.dataset.rt}));
  $('#rtYes')&&($('#rtYes').onclick=()=>act('retuneResolve',{itemId:id,accept:true},'Nová vlastnost nastavena.'));
  $('#rtNo')&&($('#rtNo').onclick=()=>act('retuneResolve',{itemId:id,accept:false},'Původní vlastnost zůstala.'));
  $('#sockOpen')&&($('#sockOpen').onclick=()=>act('socketOpen',{itemId:id},'Zdířka otevřena.'));
  document.querySelectorAll('[data-put]').forEach(s=>s.onchange=()=>s.value&&act('socketSet',{itemId:id,idx:+s.dataset.put,crystal:s.value},'Krystal zasazen.'));
  document.querySelectorAll('[data-take]').forEach(b=>b.onclick=()=>act('socketTake',{itemId:id,idx:+b.dataset.take},'Krystal vyjmut a vrácen do zásoby.'));
}
const salvMsg=j=>`Rozloženo ${j.n}× · +${num(j.essence)} esence${j.frags?` · +${j.frags} fragmentů`:''}${j.crystals.length?` · krystal ${j.crystals.map(D.crystalName).join(', ')}`:''}.`;

// ---------- Mistrovství ----------
function tabMastery(){
  const p=H.profile,k=H.mcls&&D.CLASSES[H.mcls]?H.mcls:H.cls,M=D.MASTERY;
  const card=key=>{
    const ult=key.endsWith(':ult'),basic=key.endsWith(':basic'),m=p.mastery?.[key]||{xp:0,br:[]},R=D.masteryRank(m.xp|0),r=R.rank,B=ult?D.MASTERY_ULT_BRANCHES:basic?D.MASTERY_BASIC_BRANCHES:D.MASTERY_BRANCHES;
    const kind=ult?'Ultimátka':basic?'Základní útok':key.includes(':')?'Schopnost povolání':'Schopnost profese';
    const dot=basic?D.CLASSES[k].basic.dot:null,el=dot?D.DOTS[dot.kind]:null;
    // the per-rank bonus stops growing at bonusCap; higher ranks only open milestones
    const rb=Math.min(r,M.bonusCap);
    const bonus=(ult?`+${rb*M.ultPerRank} % nabíjení ultimátky`:basic?`+${(rb*D.MASTERY_BASIC.dmgPerRank*100).toFixed(1).replace('.',',')} % poškození základního útoku${r>=D.MASTERY_BASIC.elementRank?` · ${el.name.toLowerCase()} ${dot.dps} HP/s`:''}`:`−${(rb*M.perRank*100).toFixed(1).replace('.',',')} % energie a čekání`)+(r>M.bonusCap?' (bonus za úroveň do 20, dál jen milníky)':'');
    const next=M.tiers.find(t=>t>r);
    return`<div class="mst${r>=M.max?' done':''}"><div class="row"><div><small class="help">${kind}</small><b>${esc(D.masteryName(key))}</b></div><span class="rkb sm" style="--c:${r>=100?'#ff7de9':r>=50?'var(--gold)':r>=20?'#c08bff':'#4fb4ff'}" title="Úroveň mistrovství této schopnosti (ne úroveň postavy)">${r} / ${M.max}</span></div>
      ${r<M.max?`<div class="xpbar" style="width:100%"><i style="width:${R.into/R.need*100}%"></i></div><small class="help">${R.into} / ${R.need} do úrovně ${r+1} · ${ult?`každé použití ${M.ultXp} bodů`:basic?`1 bod za ${D.MASTERY_BASIC.hitsPerXp} zásahy`:'každé použití 1 bod'}</small>`:'<small class="help" style="color:var(--gold)">Plné mistrovství</small>'}
      <small class="help">Teď: ${r?bonus:'zatím bez bonusu'}${next?` · další milník na mistrovství ${next}`:''}</small>
      ${basic?`<small style="color:${el.color}">Živel · ${el.name}: ${el.desc} ${dot.dps} HP/s na ${dot.t} s při každém zásahu${r>=D.MASTERY_BASIC.elementRank?' · odemčeno':` · odemkne se na úrovni ${D.MASTERY_BASIC.elementRank}`}</small>`:''}
      <div class="msl">${M.tiers.map((t,i)=>`<div class="msr${r>=t?'':' lock'}${i===4?' hi':''}"><small title="Úroveň mistrovství schopnosti (ne úroveň postavy)">M${t}</small>${B[i].map((b,j)=>`<button type="button" class="chip" data-mk="${esc(key)}" data-t="${i}" data-c="${j}" aria-pressed="${m.br?.[i]===j}" ${r>=t?'':'disabled'} title="${esc(b.desc)}">${b.name}<small>${b.desc}</small></button>`).join('')}</div>`).join('')}</div></div>`};
  const keys=D.masteryKeys(p,k),total=keys.reduce((a,key)=>a+D.masteryRank(p.mastery?.[key]?.xp|0).rank,0);
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><div><h3>Mistrovství schopností</h3><p class="help">Mistrovství je vlastní úroveň každé schopnosti (0–${M.max}), nezávislá na úrovni postavy: roste tím, jak schopnost používáš v zápasech s účtem. Úrovně do ${M.bonusCap} zlevní energii a zkrátí čekání o ${(M.perRank*100).toLocaleString('cs-CZ')} % (ultimátce zrychlí nabíjení o ${M.ultPerRank} %, základnímu útoku přidají ${(D.MASTERY_BASIC.dmgPerRank*100).toLocaleString('cs-CZ')} % poškození). Na mistrovství ${M.tiers.join(', ')} (značka M) si vybereš jednu ze dvou větví; měnit je můžeš zdarma mimo zápas. V hodnocené hře se počítá nejvýš mistrovství ${M.rankedCap}.</p></div>
      <span class="rkb" style="--c:var(--gold)">${total} / ${keys.length*M.max}</span></div>
      <div class="seg" id="mCls">${D.CLASS_KEYS.map(c=>`<button type="button" data-k="${c}" aria-pressed="${c===k}">${D.CLASSES[c].name}</button>`).join('')}</div></section>
    <div class="msts">${keys.map(card).join('')}</div>
    ${keys.length<=4?'<p class="help">Schopnosti profese se tu objeví, až si zvolíš profesi (od úrovně 10).</p>':''}`;
  document.querySelectorAll('#mCls button').forEach(b=>b.onclick=()=>{H.mcls=b.dataset.k;tabMastery()});
  document.querySelectorAll('[data-mk]').forEach(b=>b.onclick=()=>{const cur=b.getAttribute('aria-pressed')==='true';
    act('masteryBranch',{key:b.dataset.mk,tier:+b.dataset.t,choice:cur?null:+b.dataset.c},cur?'Větev zrušena.':'Větev zvolena.')});
}

// ---------- Dílna: essence, bulk salvage, crystals, crafting ----------
function tabForge(){
  const p=H.profile,eqs=new Set(Object.values(p.eq)),C=p.crystals||{};
  const bulk=r=>p.inv.filter(i=>i.r<=r&&!eqs.has(i.id)&&!i.lock&&!(i.up>0)&&!(i.sock||[]).some(Boolean)&&!i.offer);
  const essOf=list=>list.reduce((a,i)=>a+D.ESSENCE[i.r],0);
  const types=Object.entries(D.CRYSTALS);
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><h3>Dílna</h3><div class="btns"><span class="res">${num(p.credits)} <small>KREDITŮ</small></span><span class="res">${num(p.essence|0)} <small>ESENCE</small></span><span class="res">${p.frags|0} <small>LEGENDÁRNÍCH FRAGMENTŮ</small></span></div></div>
      <p class="help">Rozložením implantátu získáš esenci (běžný ${D.ESSENCE[0]}, neobvyklý ${D.ESSENCE[1]}, vzácný ${D.ESSENCE[2]}, epický ${D.ESSENCE[3]}, legendární ${D.ESSENCE[4]} a ${D.FRAGMENTS[4]} fragmenty). Epické a legendární navíc můžou dát krystal. Esence a kredity platí vylepšení +1 až +${D.UPGRADE_MAX}, přeladění vlastností a otevírání zdířek; to děláš u konkrétního implantátu v Inventáři. Zamčené implantáty nejde prodat ani rozložit.</p></section>
    <div class="grid2" style="align-items:start">
      <section class="panel"><h3>Hromadné rozložení</h3><p class="help">Jen nevybavené, nezamčené a neupravené implantáty (bez vylepšení a krystalů).</p>
        <div class="list">${[0,1,2].map(r=>{const L=bulk(r);return`<div class="lrow r${r}"><div><b>Do ${['běžných','neobvyklých','vzácných'][r]} včetně</b><small>${L.length} implantátů · +${num(essOf(L))} esence</small></div><span></span><button class="ghost sm" type="button" data-bulk="${r}" ${L.length?'':'disabled'}>Rozložit</button></div>`}).join('')}</div></section>
      <section class="panel"><h3>Výroba</h3>
        ${Object.entries(D.CRAFT).map(([k,c])=>`<div class="rew"><b class="r${c.minR}" style="color:var(--rc)">${k==='epic'?'Epický':'Legendární'} implantát</b><small class="help">Cena ${costTxt(c)} · implantát tvé úrovně ve zvoleném slotu${k==='legendary'?' s unikátním efektem':''}.</small>
          <div class="btns">${D.SLOT_KEYS.map(s=>`<button class="ghost sm" type="button" data-craft="${k}" data-slot="${s}">${D.SLOTS[s].name}</button>`).join('')}</div></div>`).join('')}</section></div>
    <section class="panel"><div class="row"><h3>Krystaly</h3><button class="ghost sm" type="button" id="distill">Destilovat náhodný krystal I · ${D.DISTILL.essence} esence</button></div>
      <p class="help">Krystaly se zasazují do zdířek implantátů (neobvyklý a vzácný 1, epický 2, legendární 3; zdířky se otevírají v Inventáři). Do jednoho implantátu jde každý druh jen jednou. Tři stejné krystaly spojíš do vyššího stupně. Padají ze zápasů (častěji po výhře a po bossech) a z rozložených epických a legendárních implantátů.</p>
      <div class="cryst">${types.map(([t,c])=>`<div class="cr" style="--c:${c.color}"><b>${c.name}</b><small>${D.STATS[c.stat].name}</small>
        ${D.CRYSTAL_TIERS.map((n,i)=>{const k=D.crystalKey(t,i+1),have=Object.hasOwn(C,k)?C[k]:0;return`<div class="crt${have?'':' none'}"><span>${n} · +${c.v[i]}${D.STATS[c.stat].unit}</span><b>${have}×</b>${i<4&&have>=3?`<button class="ghost xs" type="button" data-comb="${k}" title="Spojit 3 za ${D.CRYSTAL_COMBINE[i]} kr.">3 → ${D.CRYSTAL_TIERS[i+1]}</button>`:''}</div>`}).join('')}</div>`).join('')}</div></section>`;
  document.querySelectorAll('[data-bulk]').forEach(b=>b.onclick=e=>{if(!sure(e.currentTarget,'Rozložit'))return;act('salvageBulk',{maxR:+b.dataset.bulk},salvMsg)});
  document.querySelectorAll('[data-craft]').forEach(b=>b.onclick=()=>act('craft',{kind:b.dataset.craft,slot:b.dataset.slot},j=>`Vyrobeno: ${j.item.name}.`));
  document.querySelectorAll('[data-comb]').forEach(b=>b.onclick=()=>act('crystalCombine',{key:b.dataset.comb},j=>`Nový krystal: ${D.crystalName(j.crystal)}.`));
  $('#distill').onclick=()=>act('distill',{},j=>`Destilován krystal: ${D.crystalName(j.crystal)}.`);
}

// ---------- Dovednosti ----------
function tabTree(){
  const p=H.profile,T=H.tree;
  if(!T.cls)T.cls=H.cls;
  if(!T.draft||T.draft.cls!==T.cls)T.draft={cls:T.cls,a:{...(p.tree[T.cls]||{})}};
  const a=T.draft.a,total=Math.max(0,p.level-1),spent=D.treeSpent(a),C=D.CLASSES[T.cls];
  const dirty=JSON.stringify(a)!==JSON.stringify(p.tree[T.cls]||{});
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><div class="seg" id="tCls">${D.CLASS_KEYS.map(k=>`<button type="button" data-k="${k}" aria-pressed="${k===T.cls}">${D.CLASSES[k].name}</button>`).join('')}</div>
      <div class="cred">${total-spent} <small>VOLNÝCH BODŮ Z ${total}</small></div></div>
      <p class="help">Každá úroveň přináší jeden bod do stromu každého povolání. Další řádek větve se odemkne po 3 bodech v té větvi, poslední schopnost po 12. Přerozdělení je zdarma.</p></section>
    <div class="tree" style="--c:${C.css}">${D.TREES[T.cls].map(br=>{let inBr=0;br.nodes.forEach(n=>inBr+=a[n.id]|0);
      return`<div class="branch"><h4>${br.name}</h4><small>${br.desc} · ${inBr} b.</small>${br.nodes.map((n,t)=>{const r=a[n.id]|0,locked=spentIn(br,a,t)<t*3;
        return`<div class="node${r?' on':''}${t===4?' cap':''}${locked&&!r?' locked':''}"><span class="tier">ŘÁDEK ${t+1}${t?` · ${t*3} b. ve větvi`:''}</span><span class="rk">${r} / ${n.max}</span><b>${n.name}</b><small>${n.desc}</small>
          <div class="btns" style="grid-column:1/-1"><button class="ghost sm" type="button" data-add="${n.id}" ${r>=n.max||locked||spent>=total?'disabled':''}>Přidat bod</button>${r?`<button class="ghost sm" type="button" data-rm="${n.id}">Odebrat</button>`:''}</div></div>`}).join('')}</div>`}).join('')}</div>
    <div class="btns"><button class="go" id="tSave" type="button" ${dirty?'':'disabled'}>Uložit strom</button><button class="ghost" id="tUndo" type="button" ${dirty?'':'disabled'}>Zahodit změny</button><button class="ghost" id="tReset" type="button" ${spent?'':'disabled'}>Vrátit všechny body</button></div>`;
  document.querySelectorAll('#tCls button').forEach(b=>b.onclick=()=>{T.cls=b.dataset.k;tabTree()});
  const tryA=next=>{if(D.safeTree(T.cls,next,p.level)){T.draft.a=next;tabTree()}else toast('Tento bod nejde odebrat, vyšší řádky na něm závisí.',true)};
  document.querySelectorAll('[data-add]').forEach(b=>b.onclick=()=>tryA({...a,[b.dataset.add]:(a[b.dataset.add]|0)+1}));
  document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=()=>{const n={...a};n[b.dataset.rm]--;if(!n[b.dataset.rm])delete n[b.dataset.rm];tryA(n)});
  $('#tSave').onclick=()=>act('tree',{cls:T.cls,alloc:a},'Strom uložen.').then(()=>{T.draft=null});
  $('#tUndo').onclick=()=>{T.draft=null;tabTree()};
  $('#tReset').onclick=()=>{T.draft.a={};tabTree()};
}
function spentIn(br,a,t){let s=0;for(let i=0;i<t;i++)s+=a[br.nodes[i].id]|0;return s}

// ---------- Tržiště ----------
async function loadMarket(){const K=H.mk;try{const q=new URLSearchParams({slot:K.slot,r:K.r,sort:K.sort,mine:K.mine?'1':''});K.list=(await api('/api/market?'+q)).listings}catch(e){toast(e.message,true);K.list=[]}if(H.tab==='market')tabMarket()}
function tabMarket(){
  const K=H.mk;if(!K.list){K.list=[];loadMarket()}
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><h3>Tržiště</h3><button class="ghost sm" id="mRef" type="button">Obnovit</button></div>
      <div class="row"><div class="seg" id="mSlot"><button type="button" data-s="" aria-pressed="${!K.slot}">Vše</button>${D.SLOT_KEYS.map(s=>`<button type="button" data-s="${s}" aria-pressed="${K.slot===s}">${D.SLOTS[s].name}</button>`).join('')}</div>
      <div class="seg" id="mR">${D.RARITIES.map((r,i)=>`<button type="button" data-r="${i||''}" aria-pressed="${String(K.r)===String(i||'')}">${i?r.name+' +':'Všechny'}</button>`).join('')}</div>
      <div class="seg" id="mSort"><button type="button" data-o="price" aria-pressed="${K.sort==='price'}">Nejlevnější</button><button type="button" data-o="new" aria-pressed="${K.sort==='new'}">Nejnovější</button></div>
      <div class="seg"><button type="button" id="mMine" aria-pressed="${K.mine}">Moje nabídky</button></div></div>
      <p class="help">Předmět nabídneš v Inventáři. Kupuješ za kredity, prodávající dostane cenu bez ${D.MARKET_FEE*100} % poplatku.</p></section>
    <section class="panel"><div class="list">${K.list.map(l=>`<div class="lrow r${l.item.r}"><div><b>${esc(l.item.name)}</b><small>${D.RARITIES[l.item.r].name}${setTag(l.item)} · ${D.SLOTS[l.item.slot].name} · úr. ${l.item.lvl} · ${esc(affixes(l.item))}${l.item.u?' · '+esc(D.UNIQUES[l.item.u].desc):''}</small><small>Prodává ${esc(l.sellerNick)}</small></div>
      <div class="price">${num(l.price)}</div>${l.mine?`<button class="ghost sm" type="button" data-cancel="${l.id}">Stáhnout</button>`:`<button class="go sm" type="button" data-buy="${l.id}" ${H.profile.credits<l.price?'disabled':''}>Koupit</button>`}</div>`).join('')||'<p class="help">Žádné nabídky. Buď první, kdo něco nabídne.</p>'}</div></section>`;
  const re=()=>{K.list=null;tabMarket()};
  $('#mRef').onclick=re;
  document.querySelectorAll('#mSlot button').forEach(b=>b.onclick=()=>{K.slot=b.dataset.s;re()});
  document.querySelectorAll('#mR button').forEach(b=>b.onclick=()=>{K.r=b.dataset.r;re()});
  document.querySelectorAll('#mSort button').forEach(b=>b.onclick=()=>{K.sort=b.dataset.o;re()});
  $('#mMine').onclick=()=>{K.mine=!K.mine;re()};
  document.querySelectorAll('[data-buy]').forEach(b=>b.onclick=async()=>{const j=await act('marketBuy',{id:b.dataset.buy},j=>`Koupeno: ${j.item.name}.`);if(j)re()});
  document.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=async()=>{const j=await act('marketCancel',{id:b.dataset.cancel},'Nabídka stažena, předmět je zpět v inventáři.');if(j)re()});
}

// ---------- Obchod ----------
function tabShop(){
  const p=H.profile,MR=p.merchant;
  $('#hubBody').innerHTML=`<section class="panel"><div class="row"><h3>Obchodník · dnešní zboží</h3>
      ${MR.rerolled?'<small class="help">Zboží dnes už vyměněno</small>':`<button class="ghost sm" type="button" id="mrRe" ${p.credits<D.MERCHANT.rerollCost?'disabled':''}>Vyměnit zboží za ${D.MERCHANT.rerollCost} kr.</button>`}</div>
      <p class="help">Každý den o půlnoci přiveze čtyři vybrané implantáty tvé úrovně: vzácný nebo lepší do každého slotu a jeden epický nebo legendární. Každý kus koupíš jen jednou, na rozdíl od zásobníku víš předem, co dostaneš.</p>
      <div class="list">${MR.offers.map((o,i)=>`<div class="lrow r${o.item.r}" style="${o.sold?'opacity:.5':''}"><div><b>${esc(o.item.name)}</b><small>${D.RARITIES[o.item.r].name}${setTag(o.item)} · ${D.SLOTS[o.item.slot].name} · úr. ${o.item.lvl} · ${esc(affixes(o.item))}${o.item.u?' · '+esc(D.UNIQUES[o.item.u].desc):''}</small></div>
        <div class="price">${num(o.price)}</div>${o.sold?'<small class="help">Koupeno</small>':`<button class="go sm" type="button" data-mr="${i}" ${p.credits<o.price?'disabled':''}>Koupit</button>`}</div>`).join('')}</div></section>
    <div class="grid2"><section class="panel"><h3>Zásobníky</h3>${Object.entries(D.CRATES).map(([k,c])=>{const lock=c.level&&p.level<c.level;return`<div class="lrow r${c.minR}"><div><b>${c.name}</b><small>${c.desc}${lock?` Od úrovně ${c.level}.`:''}</small></div><div class="price">${num(c.price)}</div><button class="go sm" type="button" data-crate="${k}" ${p.credits<c.price||lock?'disabled':''}>Koupit</button></div>`}).join('')}
      <p class="help">Šance na vzácnost: ${D.RARITIES.map(r=>`${r.name} ${r.weight} %`).join(', ')}. Vzácný a epický zásobník šance na vyšší vzácnost zvyšují.</p>
      <p class="help"><b style="color:${D.SET_COLOR}">Setové implantáty:</b> ${D.SET_KEYS.map(k=>D.SETS[k].name).join(', ')}. Každá sada má kus do každého slotu, 2 kusy dají bonus a 3 kusy silnější bonus se zvláštním efektem. Padají z epického zásobníku, občas je nabízí obchodník a některé epické implantáty ze zápasů jsou setové.</p></section>
    <section class="panel"><h3>Vzhledy</h3><div class="list">${D.CLASS_KEYS.flatMap(k=>D.SKINS[k].filter(s=>s.req?.credits).map(s=>{const own=D.skinOwned(p,k,s.k);
      return`<div class="lrow"><div><b style="color:${hex(s.glow)}">${s.name}</b><small>${D.CLASSES[k].name}</small></div><div class="price">${num(s.req.credits)}</div>${own?'<small class="help">Vlastníš</small>':`<button class="go sm" type="button" data-bk="${k}" data-bs="${s.k}" ${p.credits<s.req.credits?'disabled':''}>Koupit</button>`}</div>`})).join('')}</div>
      <p class="help">Další vzhledy se odemknou na úrovni 5. Relikviové vzhledy padají jen z poražených bossů.</p></section></div>`;
  document.querySelectorAll('[data-crate]').forEach(b=>b.onclick=()=>act('crate',{type:b.dataset.crate},j=>`Získáno: ${j.item.name} (${D.RARITIES[j.item.r].name}${j.item.set?', sada '+D.SETS[j.item.set].name:''}).`));
  document.querySelectorAll('[data-bk]').forEach(b=>b.onclick=()=>act('buySkin',{cls:b.dataset.bk,skin:b.dataset.bs},'Vzhled koupen a nasazen.'));
  document.querySelectorAll('[data-mr]').forEach(b=>b.onclick=()=>act('merchantBuy',{i:+b.dataset.mr},j=>`Koupeno: ${j.item.name}.`));
  $('#mrRe')&&($('#mrRe').onclick=()=>act('merchantReroll',{},'Obchodník přivezl nové zboží.'));
}

// ---------- Statistiky ----------
const RES={win:['Výhra','var(--green)'],loss:['Prohra','var(--red)'],draw:['Remíza','var(--muted)'],short:['Krátký','var(--muted)']};
const pct=(a,b)=>b?Math.round(a/b*100)+' %':'—';
const dur=s=>s>=3600?`${Math.floor(s/3600)} h ${Math.floor(s%3600/60)} min`:`${Math.floor(s/60)} min`;
function tabStats(){
  const p=H.profile,st=p.stats;
  const modeName=k=>k==='campaign'?'Kampaň':D.MODES[k]?.name||k;
  const rows=(obj,name)=>Object.entries(obj).sort((a,b)=>b[1].m-a[1].m).map(([k,v])=>`<tr><td>${name(k)}</td><td>${v.m}</td><td>${v.w}</td><td>${pct(v.w,v.m)}</td></tr>`).join('');
  $('#hubBody').innerHTML=`<section class="panel"><h3>Souhrn</h3><div class="stats">${[['Zápasy',num(st.matches)],['Výhry',`${num(st.wins)} · ${pct(st.wins,st.matches)}`],['MVP zápasu',num(st.mvp)],['Odehraný čas',dur(st.time)],
      ['Zničení hráčů',num(st.kills)],['Zničení NPC',num(st.npcKills)],['Poražení bossové',num(st.bossKills)],['Poškození celkem',num(st.dmg)],['Léčení celkem',num(st.heal)],
      ['Nejlepší vlna',num(st.bestWave)],['Rekord v Nekonečnu',num(st.bestEndless)],['Nejdelší série v PvP',num(st.bestStreak|0)],['Nejvíc zničení naráz',num(st.bestMulti|0)]].map(([a,b])=>`<div class="stat">${a}<b>${b}</b></div>`).join('')}</div></section>
    <div class="grid2"><section class="panel"><h3>Podle povolání</h3><div class="tbl"><table class="st"><thead><tr><th>Povolání</th><th>Zápasy</th><th>Výhry</th><th>Úspěšnost</th></tr></thead><tbody>${rows(st.byCls,k=>D.CLASSES[k]?.name||k)||'<tr><td colspan="4">Zatím nic</td></tr>'}</tbody></table></div></section>
      <section class="panel"><h3>Podle režimu</h3><div class="tbl"><table class="st"><thead><tr><th>Režim</th><th>Zápasy</th><th>Výhry</th><th>Úspěšnost</th></tr></thead><tbody>${rows(st.byMode,modeName)||'<tr><td colspan="4">Zatím nic</td></tr>'}</tbody></table></div></section></div>
    <section class="panel"><h3>Poražení bossové</h3><div class="stats">${D.BOSS_KEYS.map(k=>`<div class="stat" style="${st.byBoss[k]?'':'opacity:.5'}">${D.BOSSES[k].name}<b>${num(st.byBoss[k]|0)}×</b></div>`).join('')}</div></section>
    <section class="panel"><h3>Posledních ${D.HISTORY_MAX} zápasů</h3><div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Kdy</th><th>Režim</th><th>Výsledek</th><th>Povolání</th><th>Z / P</th><th>Poškození</th><th>Léčení</th><th>Odměna</th></tr></thead><tbody>
      ${p.history.map(h=>{const [rn,rc]=RES[h.res]||[h.res,''],ms=h.mission==='echo'?'Ozvěna jádra':h.mission?D.missionById(h.mission)?.name:null;
        return`<tr><td>${new Date(h.at).toLocaleString('cs-CZ',{day:'numeric',month:'numeric',hour:'2-digit',minute:'2-digit'})}</td>
        <td>${ms?'Kampaň · '+esc(ms):modeName(h.mode)}${h.boss?' · '+D.BOSSES[h.boss].name:''}${h.wave?' · vlna '+h.wave:''}<br><small class="help">${D.MAPS[h.map]?.name||''} · ${dur(h.dur)}</small></td>
        <td style="color:${rc}">${rn}${h.score?` ${h.score[0]}:${h.score[1]}`:''}${h.mvp?' <b style="color:var(--gold)">MVP</b>':''}${h.rk!=null?`<br><small class="help">hodnocená ${h.rk>=0?'+':''}${h.rk}</small>`:''}</td><td>${D.CLASSES[h.cls]?.name||''}</td>
        <td>${D.MODES[h.mode]?.pvp?h.ki:h.nk} / ${h.de}</td><td>${num(h.dm)}</td><td>${num(h.he)}</td><td>+${num(h.xp)} zk. · +${num(h.cr)} kr.</td></tr>`}).join('')||'<tr><td colspan="8">Zatím žádný zápas s účtem.</td></tr>'}</tbody></table></div></section>`;
}

// ---------- Žebříček ----------
const pname=nick=>`<button type="button" class="pname" data-profnick="${esc(nick)}" title="Profil hráče">${esc(nick)}</button>`;
async function tabTop(){
  $('#hubBody').innerHTML='<section class="panel"><h3>Žebříček</h3><p class="help">Načítám…</p></section>';
  try{const j=await api('/api/top');if(H.tab!=='top')return;
    const me=x=>H.profile&&x.nick===H.profile.nick?'mine':'';
    const R=D.WEEKLY.rewards;
    $('#hubBody').innerHTML=`<section class="panel"><h3>Hvězdy týdne</h3><p class="help">Body za každý zápas s účtem: výhra ${D.WEEKLY.win}, remíza ${D.WEEKLY.draw}, prohra ${D.WEEKLY.loss}, MVP +${D.WEEKLY.mvp}. V pondělí dostanou nejlepší (aspoň ${j.weeklyMin} bodů) odměnu: 1. místo ${weeklyRewardTxt(R[0])}; 2.–3. místo ${weeklyRewardTxt(R[1])}; 4.–10. místo ${weeklyRewardTxt(R[2])}.${j.lastWeek?.length?` Minulý týden vyhráli: ${j.lastWeek.map((n,i)=>`${i+1}. ${pname(n)}`).join(', ')}.`:''}</p>
      ${j.weekly?.length?`<div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Hráč</th><th>Povolání</th><th>Body</th><th>Výhry</th><th>MVP</th></tr></thead><tbody>
      ${j.weekly.map((x,i)=>`<tr class="${me(x)}"><td>${i+1}. ${x.tag?`<span class="cg">[${esc(x.tag)}]</span> `:''}${pname(x.nick)}</td><td>${D.CLASSES[x.cls]?.name||''}</td><td><b>${x.pts}</b></td><td>${x.wins}</td><td>${x.mvp}</td></tr>`).join('')}</tbody></table></div>`:'<p class="help">Tento týden zatím nikdo nebodoval. Buď první!</p>'}</section>
    <section class="panel"><h3>Hodnocená hra · sezóna ${D.seasonName(j.season)}</h3>${j.ranked?.length?`<div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Hráč</th><th>Divize</th><th>Hodnocení</th><th>Zápasy</th><th>Výhry</th><th>Úspěšnost</th></tr></thead><tbody>
      ${j.ranked.map((x,i)=>`<tr class="${me(x)}"><td>${i+1}. ${pname(x.nick)} <small class="help">${D.CLASSES[x.cls]?.name||''}</small></td><td>${divBadge(x.rating,true)}</td><td>${x.placed?x.rating:`${x.rating} <small class="help">umisťuje se</small>`}</td><td>${x.games}</td><td>${x.wins}</td><td>${pct(x.wins,x.games)}</td></tr>`).join('')}</tbody></table></div>`
      :'<p class="help">V této sezóně zatím nikdo neodehrál hodnocený zápas.</p>'}</section>
    ${j.guildWeek?.length?`<section class="panel"><h3>Klany tohoto týdne</h3><p class="help">Výhry členů klanu od pondělí. Počítají se zápasy, ve kterých člen hrál za klan.</p><div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Klan</th><th>Zkratka</th><th>Výhry</th><th>Aktivní členové</th><th>Úroveň</th></tr></thead><tbody>
      ${j.guildWeek.map((g,i)=>`<tr class="${H.profile?.guild===g.id?'mine':''}"><td>${i+1}. ${esc(g.name)}</td><td class="cg">[${esc(g.tag)}]</td><td>${g.wins}</td><td>${g.active} / ${g.n}</td><td>${g.level}</td></tr>`).join('')}</tbody></table></div></section>`:''}
    ${j.streaks?.length?`<section class="panel"><h3>Nejdelší série v PvP</h3><p class="help">Nejvíc zničení soupeřů bez vlastního pádu v jednom zápase.</p><div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Hráč</th><th>Povolání</th><th>Série</th><th>Nejvíc naráz</th></tr></thead><tbody>
      ${j.streaks.map((x,i)=>`<tr class="${H.profile&&x.nick===H.profile.nick?'mine':''}"><td>${i+1}. ${x.tag?`<span class="cg">[${esc(x.tag)}]</span> `:''}${pname(x.nick)}</td><td>${D.CLASSES[x.cls]?.name||''}</td><td>${x.streak}</td><td>${x.multi>1?x.multi:'—'}</td></tr>`).join('')}</tbody></table></div></section>`:''}
    ${j.guilds?.length?`<section class="panel"><h3>Klany</h3><div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Klan</th><th>Zkratka</th><th>Úroveň</th><th>Členové</th><th>Vstup</th></tr></thead><tbody>
      ${j.guilds.map((g,i)=>`<tr class="${H.profile?.guild===g.id?'mine':''}"><td>${i+1}. ${esc(g.name)}</td><td class="cg">[${esc(g.tag)}]</td><td>${g.level}</td><td>${g.n} / ${g.max}</td><td>${g.open?'otevřený':'na žádost'}</td></tr>`).join('')}</tbody></table></div></section>`:''}
    <section class="panel"><h3>Žebříček · nejvyšší úrovně</h3><div class="tbl" style="overflow-x:auto"><table class="st"><thead><tr><th>Hráč</th><th>Povolání</th><th>Úroveň</th><th>Úspěchy</th><th>Výhry</th><th>Bossové</th><th>Nejlepší vlna</th><th>Nekonečno</th></tr></thead><tbody>
      ${j.players.map((x,i)=>`<tr class="${H.profile&&x.nick===H.profile.nick?'mine':''}"><td>${i+1}. ${pname(x.nick)}</td><td>${D.CLASSES[x.cls]?.name||''}</td><td>${x.level}</td><td>${num(x.ach|0)}</td><td>${x.wins}</td><td>${x.bossKills}</td><td>${x.bestWave}</td><td>${x.bestEndless|0}</td></tr>`).join('')}</tbody></table></div></section>`}
  catch(e){$('#hubBody').innerHTML=`<section class="panel"><p class="err">${esc(e.message)}</p></section>`}
}

// ---------- rewards after a match ----------
export function showRewards(m){
  const el=$('#endRewards');
  if(!m){el.innerHTML='';return}
  if(m.guest&&(!m.pend||m.res==='short')){el.innerHTML=`<div class="rew"><p class="help">${m.res==='short'?'Zápas trval méně než 45 sekund, odměny se nepočítají.':'Hraješ jako host, odměny se neukládají. Přihlas se a získávej zkušenosti, kredity a implantáty.'}</p></div>`;return}
  if(m.guest){store.set('guestPend',{...m.pend,at:Date.now()});
    el.innerHTML=`<div class="rew"><div class="big"><div><span>+${num(m.xp)}</span> zkušeností</div><div><span>+${num(m.credits)}</span> kreditů</div></div>
      ${m.levelUps.length?`<div class="lvup">Nová úroveň ${m.levelUps.at(-1)}!</div>`:''}
      ${m.featured?`<div class="lvup">Režim dne · +${Math.round(m.featured*100)} % zkušeností a kreditů (už v odměně)</div>`:''}
      ${m.items.length?`<div class="lbl">Kořist</div><div class="items">${m.items.map(i=>itemCard(i)).join('')}</div>`:''}
      ${guestSaveBox(m.pend,'guestRegEnd')}</div>`;
    $('#guestRegEnd').onclick=()=>{H.cb.leave();goRegister()};return}
  const R=m.ranked,rk=R?`<div class="rank">${divBadge(R.rating)}<div><span class="rkd" style="color:${R.delta>=0?'var(--green)':'var(--red)'}">${R.delta>=0?'+':''}${R.delta}</span> hodnocení · nyní <b style="display:inline;font-size:20px">${R.rating}</b>
      ${R.div>R.prevDiv?`<div class="lvup">Postup do divize ${D.DIVISIONS[R.div].name}</div>`:R.div<R.prevDiv?`<p class="help">Sestup do divize ${D.DIVISIONS[R.div].name}.</p>`:''}
      ${R.games<=D.PLACEMENT?`<p class="help">Umisťovací zápas ${R.games} / ${D.PLACEMENT}.</p>`:''}</div></div>`:m.rankedNone?`<p class="help">${esc(m.rankedNone)}</p>`:'';
  if(m.res==='short'){el.innerHTML=`<div class="rew">${rk}<p class="help">Zápas trval méně než 45 sekund, odměny se nepočítají.${m.items.length?' Sebraná kořist ti zůstává.':''}</p>${m.items.length?`<div class="items">${m.items.map(i=>itemCard(i)).join('')}</div>`:''}</div>`}
  else el.innerHTML=`<div class="rew">${rk}<div class="big"><div><span>+${num(m.xp)}</span> zkušeností</div><div><span>+${num(m.credits)}</span> kreditů</div></div>
    ${m.levelUps.length?`<div class="lvup">Nová úroveň ${m.levelUps.at(-1)}! Bod do stromu dovedností a bonus kreditů.</div>`:''}
    ${m.skin?`<div class="lvup">Odemčen vzhled: ${esc(D.skinOf(...m.skin.split(':')).name)}</div>`:''}
    ${m.camp?.first?`<div class="lvup">Mise dokončena poprvé: ${esc(m.camp.first)}</div>`:''}
    ${m.camp?.title?`<p class="help">Nový titul: <b style="color:var(--gold)">${esc(m.camp.title)}</b></p>`:''}
    ${m.camp?.shards?`<p class="help">Střepy ${esc(D.BOSSES[m.camp.shards.boss].name)}: ${m.camp.shards.n} / ${D.SHARDS_FOR_PLAN}${m.camp.shards.n>=D.SHARDS_FOR_PLAN?' · plán můžeš vyrobit v Kampani':''}</p>`:''}
    ${m.camp?.echo?'<div class="lvup">Ozvěna jádra pokořena · bonus týdne</div>':''}
    ${m.record?`<div class="lvup">Nový rekord v Nekonečnu · vlna ${m.record}</div>`:''}
    ${m.mvp?'<div class="lvup">MVP zápasu · +15 % zkušeností a kreditů</div>':''}
    ${m.featured?`<div class="lvup">Režim dne · +${Math.round(m.featured*100)} % zkušeností a kreditů (už v odměně)</div>`:''}
    ${m.refBonus?`<div class="lvup">Bonus za pozvání: +${num(m.refBonus.credits)} kreditů a implantát${m.refBonus.by?` (pozval tě ${esc(m.refBonus.by)}, dostal stejnou odměnu)`:''}</div>`:''}
    ${m.weekly?`<p class="help">Hvězdy týdne: <b style="color:var(--gold)">+${m.weekly.gain} ${m.weekly.gain<5?'body':'bodů'}</b> · celkem ${m.weekly.pts}${m.weekly.pos?` · ${m.weekly.pos}. místo`:''}</p>`:''}
    ${m.firstWin?`<div class="lvup">První výhra dne · +${num(m.firstWin.xp)} zkušeností a +${num(m.firstWin.cr)} kreditů (už v odměně)</div>`:''}
    ${m.masteryUps?.length?`<p class="help">Mistrovství: ${m.masteryUps.map(x=>`<b style="color:#c08bff">${esc(x.name)} ${x.rank}</b>${x.milestone?' · nový milník':''}`).join(', ')}${m.masteryUps.some(x=>x.milestone)?' · větev si vyber na kartě Mistrovství.':''}</p>`:''}
    ${m.crystals?.length?`<p class="help">Krystal: ${m.crystals.map(k=>`<b style="color:${D.parseCrystal(k)?.C.color}">${D.crystalName(k)}</b>`).join(', ')} · zasadíš ho do zdířky v Inventáři.</p>`:''}
    ${m.pass?.gain?`<p class="help">Sezónní průkaz: <b style="color:#3fffd2">+${num(m.pass.gain)} bodů</b> · stupeň ${m.pass.tier} / ${D.PASS.tiers}</p>${m.pass.tier>m.pass.before?`<div class="lvup" style="color:#3fffd2">Nový stupeň průkazu ${m.pass.tier}! Odměnu vyzvedneš na kartě Průkaz.</div>`:''}`:''}
    ${m.achNew?.length?`<div class="achnew">${m.achNew.map(a=>`<span style="--c:${D.ACH_TIERS[a.tier].color}">Úspěch · ${esc(a.name)} · ${D.ACH_TIERS[a.tier].name}</span>`).join('')}<small class="help">Odměnu vyzvedneš v Úspěších.</small></div>`:''}
    ${m.guild?`<p class="help">Klan <b class="cg">[${esc(m.guild.tag)}]</b>: +${num(m.guild.gx)} zkušeností klanu${m.guild.bx||m.guild.bc?` · klanový bonus už v odměně: +${num(m.guild.bx)} zkušeností, +${num(m.guild.bc)} kreditů`:''}</p>${m.guild.up?`<div class="lvup">Klan dosáhl úrovně ${m.guild.up}!</div>`:''}`:''}
    ${m.goalsDone?.length?`<p class="help">Splněné cíle: <b style="color:var(--green)">${m.goalsDone.map(esc).join(', ')}</b>. Odměnu vyzvedneš v Cílech.</p>`:''}
    ${m.items.length?`<div class="lbl">Kořist</div><div class="items">${m.items.map(i=>itemCard(i)).join('')}</div>`:'<p class="help">Tentokrát bez kořisti.</p>'}
    ${m.sold?`<p class="help">Inventář byl plný, ${m.sold} ${m.sold===1?'předmět byl prodán':'předměty byly prodány'} automaticky.</p>`:''}</div>`;
  if(m.profile){H.profile=m.profile;H.cls=m.profile.cls}
}
