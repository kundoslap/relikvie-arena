// Relikvie Aréna — authoritative simulation. Runs on the server and, for offline matches, in the browser.
// Pure logic: no rendering. Visual effects leave the simulation as events in M.events.
import {CLASSES,CLASS_KEYS,MAPS,MODES,NPCS,BOSSES,BOSS_KEYS,ENDLESS_MODS,ECHO_MODS,TACTICS,BOT_TACTIC,rollItem,skillDef,MASTERY,masteryKey,BURN,POISON_HEAL,MASTERY_BASIC,MUTATORS,mutatorsOfWeek,arenaLike,EVADES,SECONDARY,heightAt,depthAt,cliffAt,onPeak,LEVEL_STEP,LEVEL_EDGE,LEVEL_DMG,LEVEL_RANGE,PEAK,STORM,CELL,CELL_KIND} from './data.js';
export * from './data.js';

export const MATCH_TIME=360, RELIC_EVERY=40, TICK=1/30, TEAM_SIZE=3;
// lag compensation: a human's hits are judged against where targets were on their screen, at most this many seconds back
export const LAG_MAX=.3;
export const TEAM_COL=[0x3fb8ff,0xff3f8e], TEAM_NAME=['Modří','Rudí'];
export const BOT_NAMES=['Rys','Sova','Vega','Kobra','Orin','Mara','Jiskra','Stín','Kestrel','Dusk','Iskra','Nox'];
export const DIFF={easy:{err:2.4,react:.7,skill:.45,dmg:.8,hp:.75},normal:{err:1.3,react:.4,skill:.8,dmg:1,hp:1},hard:{err:.55,react:.2,skill:1,dmg:1.15,hp:1.3}};

Object.setPrototypeOf(DIFF,null); // indexed by the difficulty name a player sends; see the note at the end of data.js
const rnd=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export const d2=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const r2=v=>Math.round(v*100)/100;
// key moments also go to M.log, the timeline shown in the match debrief (hero ult banners carry i and are left out)
const LOGGED={ban:1,feed:1,waveClear:1,point:1};
const fx=(M,e)=>{M.events.push(e);if(LOGGED[e.t]&&!(e.t==='ban'&&e.i)&&M.state==='play'&&M.log.length<80)M.log.push({...e,at:Math.round(M.time)})};
const m=(u,k)=>u.mods[k]||0;

// ---------- match ----------
// Custom rules of a created room: the score to win and the match length relative to the mode (PvP only),
// and whether bots fill the empty seats. A PvP match with another target or length is "custom" (rewards scale with its length).
export const RULES={win:{short:.5,std:1,long:1.5},time:{short:2/3,std:1,long:1.5}};
export function ruleValues(mode,r){
  const D=MODES[mode];r=r||{};if(!D)return{win:0,time:0,bots:true};
  return{win:D.pvp?(D.fixedWin?D.win:Math.max(1,Math.ceil(D.win*(RULES.win[r.win]||1)))):0,time:D.pvp?Math.round((D.time||MATCH_TIME)*(RULES.time[r.time]||1)):0,bots:r.bots!==false};
}
export const isCustom=(r,mode)=>!!r&&!!MODES[mode]?.pvp&&(((r.win||'std')!=='std'&&!MODES[mode].fixedWin)||(r.time||'std')!=='std');
export function createMatch(o={}){
  if(typeof o==='string')o={diff:o};
  const mode=MODES[o.mode]?o.mode:'arena',D=o.win>0&&MODES[mode].pvp&&!MODES[mode].fixedWin?{...MODES[mode],win:o.win|0}:MODES[mode];
  const mapKey=MAPS[o.map]&&D.maps.includes(o.map)?o.map:D.maps[0],map=MAPS[mapKey];
  return{mode,D,mapKey,map,units:[],log:[],bossKeys:[],projs:[],zones:[],timers:[],events:[],beams:[],rings:[],loot:[],danger:[],
    cells:(map.cells||[]).map(([x,z])=>({x,z,hp:CELL.hp,t:0,own:-1,hurt:-9,h:heightAt(map,x,z)})),
    score:[0,0],time:0,timeLeft:D.waves?1e9:o.time>0?o.time:D.time||MATCH_TIME,countdown:3,state:'countdown',custom:!!o.custom,
    elim:D.rounds?{n:1,state:'fight',t:0,t0:-1,r:map.r}:null,
    relic:{state:arenaLike(mode)?'wait':'off',t:20},
    points:mode==='control'?map.points.map(p=>({x:p.x,z:p.z,r:4,own:-1,prog:0})):[],
    cart:mode==='convoy'?newCart(map):null,ball:mode==='relicball'?newBall():null,
    lives:D.lives||0,wave:0,waveState:'break',waveT:6,bossKey:BOSSES[o.boss]?o.boss:'collector',bossId:0,
    last:o.last||D.last||0,waveBoss:BOSSES[o.waveBoss]?o.waveBoss:null,emod:new Set(o.mods||(D.mutators?mutatorsOfWeek():[])),mission:o.mission||null,
    nextId:1,diffKey:DIFF[o.diff]?o.diff:'normal',diff:DIFF[o.diff]||DIFF.normal,winner:null,rosterVer:1,scoreAcc:0};
}
const NO_PROF={skills:['c0','c1','c2'],pass:[],branch:null,mod:null,ultMod:false,cap:null};
function baseUnit(M,C,team,ctrl,name,kind,key){
  return{id:M.nextId++,kind,key,C,team,ctrl,name,x:0,z:0,vx:0,vz:0,face:0,aimX:0,aimZ:0,maxHp:C.hp,radius:C.radius||.7,
    kills:0,deaths:0,dmgDealt:0,healDone:0,relics:0,npcKills:0,ult:0,input:null,queue:[],lastSeq:0,hist:[],lag:0,
    mods:{},uniq:new Set(),skin:'default',level:1,bag:[],hpScale:1,dmgScale:1,threat:{},prof:NO_PROF,pass:new Set(),title:null,
    ai:{think:0,target:null,strafe:1,strafeT:0,err:{x:0,z:0},lane:0,retreat:false,cd:{},lock:0,acc:0}};
}
export function addUnit(M,k,team,ctrl,name,load){
  if(!CLASSES[k])k='striker';
  const u=baseUnit(M,CLASSES[k],team,ctrl,name,'hero',k);u.clsKey=k;
  if(load){u.mods={...(load.mods||{})};u.uniq=new Set(load.uniq||[]);u.skin=load.skin||'default';u.level=load.level||1;u.title=load.title||null;
    if(load.prof&&Array.isArray(load.prof.skills)&&load.prof.skills.length===3&&load.prof.skills.every(id=>skillDef(k,id))){u.prof=load.prof;u.pass=new Set(load.prof.pass||[])}}
  u.tactic=TACTICS[load?.tactic]?load.tactic:ctrl==='bot'?BOT_TACTIC[k]:'dodge';u.tcd=0;
  // ability mastery: ranks and branches per ability, and how often each was used (the server turns that into mastery XP)
  u.mast=load?.mastery&&typeof load.mastery==='object'?load.mastery:{};u.mcount={};
  if(u.mast[k+':ult']?.b?.[0]===1)u.ult=25;
  if(M.emod.has('swift'))u.mods.cdr=(u.mods.cdr||0)+25;
  // Mutace týdne
  if(M.emod.has('haste'))u.mods.speed=(u.mods.speed||0)+20;
  if(M.emod.has('ultra'))u.mods.ult=(u.mods.ult||0)+100;
  u.maxHp=Math.round(u.C.hp*(1+m(u,'hp')/100)*(M.emod.has('glass')?.65:1));u.radius=k==='guardian'?.85:.7;
  resetUnit(u,M);M.units.push(u);M.rosterVer++;return u;
}
function addNpc(M,key,x,z,hpScale=1,dmgScale=1,team=1){
  const C=NPCS[key],u=baseUnit(M,C,team,'npc',C.name,'npc',key);
  if(team===1){if(M.emod.has('tough'))hpScale*=1.35;if(M.emod.has('fierce'))dmgScale*=1.25}
  u.hpScale=hpScale;u.dmgScale=dmgScale;u.maxHp=Math.round(C.hp*hpScale);
  spawnAt(u,x,z,M);M.units.push(u);M.rosterVer++;fx(M,{t:'spawn',x:r2(u.x),z:r2(u.z),g:u.id});return u;
}
// the tutorial places weak enemy NPCs by hand
export const addTrainingNpc=(M,key,x,z,hpScale=.6,dmgScale=.25)=>addNpc(M,key,x,z,hpScale,dmgScale,1);
function spawnBoss(M,key,scale){
  const C=BOSSES[key],u=baseUnit(M,C,1,'boss',C.name,'boss',key);
  const heroes=M.units.filter(x=>x.kind==='hero').length;
  u.hpScale=scale*(.6+.6*heroes)*M.diff.hp*(M.emod.has('tough')?1.35:1);u.dmgScale=M.diff.dmg*(M.mode==='waves'?.85:1)*(M.emod.has('fierce')?1.25:1);u.maxHp=Math.round(C.hp*u.hpScale);
  const at=M.map.bossAt;spawnAt(u,at.x,at.z,M);u.ai.cd={a:5,b:9,c:12};
  M.units.push(u);M.rosterVer++;M.bossId=u.id;
  fx(M,{t:'ban',ti:C.name,sub:C.title+' · '+C.desc,col:'var(--red)',d:3});fx(M,{t:'spawn',x:r2(u.x),z:r2(u.z),g:u.id});
  return u;
}
function spawnAt(u,x,z,M){
  u.x=x;u.z=z;u.lx=null;u.vx=u.vz=u.px=u.pz=0;u.hp=u.maxHp;u.shield=0;u.energy=0;u.cds=[0,0,0];u.atkCd=rnd(.2,1);u.dead=false;u.respawn=0;
  u.st={stun:0,slow:0,silence:0,cloak:0,inv:.5,relic:0,bleed:null,hot:null,fieldAcc:0,hazAcc:0,nanite:null,decon:0,marked:0};u.ambush=0;u.dash=null;u.lastHit=null;u.lastHitT=-99;
  u.face=Math.atan2(-x,-z);collide(u,M.map);u.hist=[];
}
export function resetUnit(u,M){
  const b=M.map.bases[u.team],a=rnd(0,Math.PI*2),r=rnd(0,2.4);
  u.x=b.x+Math.cos(a)*r;u.z=b.z+Math.sin(a)*r;u.vx=u.vz=u.px=u.pz=0;u.face=u.team===0?Math.PI/2:-Math.PI/2;
  u.hp=u.maxHp;u.dlog=[];u.ecd=0;u.scd=0;
  // Náskok (ultimate mastery 30): at least 15 % ultimate after every respawn
  if(u.mast?.[u.clsKey+':ult']?.b?.[4]===1)u.ult=Math.max(u.ult||0,15);u.shield=Math.max(u.pass.has('reserve')?60:0,u.uniq.has('setVault')?100:0);u.energy=u.uniq.has('capacitor')?100:Math.min(100,60+m(u,'start'));u.cds=[0,0,0];u.atkCd=0;u.dead=false;u.respawn=0;
  u.lx=null;u.fallH=0;u.st={stun:0,slow:0,silence:0,cloak:0,inv:1.5,relic:0,bleed:null,hot:null,fieldAcc:0,hazAcc:0,haste:0,hasteK:1,bulwark:0,nanite:null,decon:0,marked:0};
  u.ambush=0;u.ambushK=0;u.drive=null;u.bomb=null;u.hurtT=-99;u.dash=null;u.lastHit=null;u.lastHitT=-99;u.ai.retreat=false;u.ai.lane=rnd(-12,12);u.hist=[];
}
// Called once all heroes are in: spawns the boss or prepares the first wave.
export function startMatch(M){if(M.mode==='boss')spawnBoss(M,M.bossKey,1);if(M.mode==='ctf')ctfSetup(M)}

const atk=(M,u)=>u.C.atk*(1+m(u,'atk')/100)*(u.ctrl==='bot'?M.diff.dmg:1)*u.dmgScale;
const tech=(M,u)=>u.C.tech*(1+m(u,'tech')/100)*(u.ctrl==='bot'?M.diff.dmg:1);
export const speedOf=u=>u.spd??u.C.speed*(1+(u.mods?.speed||0)/100)*(u.st.slow>0?.6:1)*(u.st.cloak>0?1.12:1)*(u.st.haste>0?u.st.hasteK||1.2:1)*(u.carry!=null?.85:1)*(u.ball?BALL.slow:1);
const pw=(M,u)=>Math.max(atk(M,u),tech(M,u));
// ---------- weight ----------
// Units have a mass in kg (data.js); a carried relic adds to it. Legs give a limited force: `acc` m/s² and `rate` 1/s for a unit of
// `ref` kg, less for a heavier one, so it takes longer to start, stop and turn; braking is a little stronger. Whatever floats has less grip.
// A push gives a unit speed that friction (`fric` m/s²) takes away again: a light one slides further, one of `ref` kg exactly the given way.
export const WEIGHT={ref:100,rate:12,acc:66,brake:1.1,hover:.35,fric:52,hoverFric:30,maxPush:30};
export const massOf=u=>u.kg??(u.C?.mass||WEIGHT.ref)+(u.carry!=null?45:0)+(u.ball?30:0);
const fixed=u=>!!u.C&&!u.C.speed; // crystals and targets stand on the ground for good
// [rate, acceleration] of a unit's legs
function legs(u,brake){const q=WEIGHT.ref/massOf(u),g=u.C?.hover?WEIGHT.hover:1,b=brake?WEIGHT.brake:1;return[Math.max(3,WEIGHT.rate*Math.sqrt(q)*g)*b,Math.max(10,WEIGHT.acc*q**.95*g)*b]}
// how much of a push a unit feels
export const pushK=u=>fixed(u)?0:clamp((WEIGHT.ref/massOf(u))**.6,.15,1.6);
// pushes e along (dx, dz), `dist` metres for a unit of ref kg. Two pushes at once add up like energy, not like distance.
function shove(M,e,dx,dz,dist){
  const l=Math.hypot(dx,dz),k=pushK(e);if(e.dead||!k||l<1e-6)return;
  const v=Math.sqrt(2*(e.C.hover?WEIGHT.hoverFric:WEIGHT.fric)*dist*k),ox=e.px||0,oz=e.pz||0,sx=ox+dx/l*v,sz=oz+dz/l*v,s=Math.hypot(sx,sz)||1,w=Math.min(s,Math.hypot(v,ox,oz),WEIGHT.maxPush);
  e.px=sx/s*w;e.pz=sz/s*w;e.kbT=M.time;if(dist>1&&e.ai)e.ai.nav=null;
}
const shoveFrom=(M,e,p,dist)=>shove(M,e,e.x-p.x,e.z-p.z,dist);
// where a unit comes to rest when it stops walking now (a boss strikes the ground there, not where it began to brake)
function restAt(M,u){const v=Math.hypot(u.vx,u.vz);if(v<.2)return{x:u.x,z:u.z};const [r,a]=legs(u,true),f=a/r,d=v>f?(v*v-f*f)/(2*a)+f/r:v/r;return inArena(M,{x:u.x+u.vx/v*d,z:u.z+u.vz/v*d})}
const maxShield=u=>u.maxHp*.7;
// on a map with levels a unit deep on a higher top cannot be reached from below (see LEVEL_EDGE)
const reach=(map,a,e)=>!map.levels||heightAt(map,e.x,e.z)<=heightAt(map,a.x,a.z)+1||depthAt(map,e.x,e.z)<=LEVEL_EDGE;
const foes=(M,u)=>M.units.filter(e=>e.team!==u.team&&!e.dead&&reach(M.map,u,e));
const friends=(M,u)=>M.units.filter(e=>e.team===u.team&&!e.dead);
const heroesOf=(M,team)=>M.units.filter(e=>e.kind==='hero'&&e.team===team&&!e.dead);
const near=(arr,p,r)=>arr.filter(e=>d2(e,p)<r+e.radius);
const visibleTo=(u,e)=>!e.dead&&(e.st.cloak<=0||d2(u,e)<3.5);
const later=(M,t,fn)=>M.timers.push({t,fn});
function pillarBlocked(map,a,b,pad){
  const dx=b.x-a.x,dz=b.z-a.z,L=dx*dx+dz*dz||1;
  for(const [x,z,r] of map.pillars){const t=clamp(((x-a.x)*dx+(z-a.z)*dz)/L,0,1);if(Math.hypot(a.x+dx*t-x,a.z+dz*t-z)<r+pad)return true}
  return false;
}
// line of sight: pillars, and on maps with levels the top of a higher level (its edge does not hide anyone)
function blocked(map,a,b,pad=0){
  if(pillarBlocked(map,a,b,pad))return true;
  if(!map.levels)return false;
  const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz),h=heightAt(map,a.x,a.z);
  for(let s=.7;s<L;s+=.7)if(cliffAt(map,h,a.x+dx*s/L,a.z+dz*s/L))return true;
  return false;
}
// can a unit walk straight from a to b: no pillar in the way and no step up a cliff
function walkBlocked(map,a,b,pad=0){
  if(pillarBlocked(map,a,b,pad))return true;
  if(!map.levels)return false;
  const dx=b.x-a.x,dz=b.z-a.z,L=Math.hypot(dx,dz);let h=heightAt(map,a.x,a.z);
  for(let s=.5;s<L+.5;s+=.5){const k=Math.min(1,s/L),v=heightAt(map,a.x+dx*k,a.z+dz*k);if(v>h+LEVEL_STEP)return true;h=v}
  return false;
}
function inArena(M,p,mg=1){const R=M.map.r,l=Math.hypot(p.x,p.z);if(l>R-mg){p.x*=(R-mg)/l;p.z*=(R-mg)/l}return p}
function clampReach(M,u,p,max){let dx=p.x-u.x,dz=p.z-u.z;const l=Math.hypot(dx,dz);if(l>max){dx*=max/l;dz*=max/l}return inArena(M,{x:u.x+dx,z:u.z+dz})}
function aimDir(u,p){let dx=p.x-u.x,dz=p.z-u.z;const l=Math.hypot(dx,dz);if(l<.1){dx=Math.sin(u.face);dz=Math.cos(u.face)}else{dx/=l;dz/=l}u.face=Math.atan2(dx,dz);return{x:dx,z:dz}}
const ahead=(u,dir,k)=>({x:u.x+dir.x*k,z:u.z+dir.z*k});
function tele(M,e,dur,fn){e.t='tele';e.d=dur;fx(M,e);if(e.sh==='c')M.danger.push({x:e.x,z:e.z,r:e.r,until:M.time+dur});later(M,dur,fn)}

// ---------- combat ----------
function addShield(t,amt,src){t.shield=Math.min(maxShield(t),t.shield+amt*(1+(src?m(src,'shield'):0)/100)*(t.ball?BALL.carrierShield:1)*(src&&src!==t?1:t.atCart?CONVOY.shield:t.onPt?POINT_SHIELD:1))}
function damage(M,t,amt,src,o={}){
  if(!t||t.dead||t.st.inv>0)return 0;
  if(t.invuln){if(!o.dot&&Math.random()<.2)fx(M,{t:'txt',x:r2(t.x),z:r2(t.z),s:'Imunní',c:'info'});return 0}
  if(!o.dot&&src&&t.pass.has('reflex')&&Math.random()<.1){fx(M,{t:'txt',x:r2(t.x),z:r2(t.z),s:'Úhyb',c:'info'});return 0}
  if(src&&!o.dot){
    if(src.ambush>0){amt*=1.45+m(src,'ambush')/100+(src.ambushK||0);src.ambush=0;src.ambushK=0;fx(M,{t:'txt',x:r2(src.x),z:r2(src.z),s:'Přepad',c:'info'})}
    if(src.st.cloak>0)src.st.cloak=0;
  }
  if(src){if(src.pass.has('fury')&&src.hp<src.maxHp*.5)amt*=1.1;if(src.pass.has('executioner')&&t.hp<t.maxHp*.3)amt*=1.2}
  if(t.st.bulwark>0)amt*=.5;
  // výhoda výšky: a direct hit from a higher level
  if(src&&!o.dot&&M.map.levels&&heightAt(M.map,src.x,src.z)>heightAt(M.map,t.x,t.z)+1)amt*=LEVEL_DMG;
  if(o.ult&&src)amt*=(1+m(src,'ultDmg')/100)*(src.uniq.has('reactor')?1.3:1);
  if(src&&src.st.relic>0&&src.clsKey==='striker')amt*=1.25;
  if(src&&src.clsKey==='hook'&&t.hookBy===src.id&&t.hookT>M.time)amt*=1.2;
  if(t.vuln>M.time)amt*=1.25;
  if(t.ball){amt*=BALL.carrierDmg;(t.bHits||(t.bHits=[])).push([M.time,amt])} // Relikviobal: the relic wears its carrier down
  if(src&&src.kind==='hero'&&!o.dot){const bb=basicMastery(src).b;if((bb[1]===1||bb[6]===1)&&myDot(src,t))amt*=1+(bb[1]===1?.06:0)+(bb[6]===1?.05:0)}
  // mastery milestones 30–100: Zesílení / Popravčí on the attacker, Odolnost on the target, Oslabení from basic hits
  if(src){if(src.empT>M.time)amt*=1+src.empK;if(src.exT>M.time&&t.hp<t.maxHp*.35)amt*=1.15;if(src.weakT>M.time)amt*=.9}
  if(t.drT>M.time)amt*=1-t.drK;
  if(t.st.nanite?.rot)amt*=1.1;
  // Hákař's chain finds the gaps in armour: a target he marked keeps only half of its defence against him
  amt*=1-Math.min(.6,t.C.def+m(t,'def')/100)*(src&&src.clsKey==='hook'&&t.hookBy===src.id&&t.hookT>M.time?.5:1);
  if(t.st.relic>0&&t.clsKey==='guardian')amt*=.8;
  if(t.mods.lowDR&&t.hp<t.maxHp*.3)amt*=.75;
  amt=Math.max(1,Math.round(amt));
  let rest=amt;if(t.shield>0){const s=Math.min(t.shield,rest);t.shield-=s;rest-=s}
  t.hp-=rest;
  if(src){src.dmgDealt+=amt;t.lastHit=src;t.lastHitT=M.time;
    if(src.kind==='hero')src.ult=Math.min(100,src.ult+amt*.3*(1+m(src,'ult')/100));
    if(!o.dot&&m(src,'leech')>0&&!src.dead)heal(M,src,amt*m(src,'leech')/100,null,true);
    if(!o.dot&&src!==t&&src.kind==='hero'&&M.emod.has('vamp')&&!src.dead)heal(M,src,amt*.12,null,true);
    if(src!==t&&src.lsT>M.time&&!src.dead)heal(M,src,amt*src.lsK,null,true);
    if(t.kind==='boss')t.threat[src.id]=(t.threat[src.id]||0)+amt}
  if(t.kind==='hero'){t.ult=Math.min(100,t.ult+amt*.08);t.hurtT=M.time;t.dmgTaken=(t.dmgTaken||0)+amt;
    // for the death recap: who hit this hero lately, and whether directly, with an ultimate or over time
    const L=t.dlog||(t.dlog=[]);L.push({t:M.time,s:src?src.id:0,a:amt,k:o.dot?'d':o.ult?'u':'h'});
    while(L.length&&(M.time-L[0].t>RECAP_WIN||L.length>240))L.shift();
    if(src&&!o.dot&&src.kind!=='hero'&&M.emod.has('bleed')&&!t.st.bleed)t.st.bleed={dps:5,t:3,acc:0,src}}
  fx(M,{t:'dmg',x:r2(t.x),z:r2(t.z),a:amt,s:src?src.id:0,g:t.id,o:o.dot?1:0,c:o.color??0xffffff});
  if(src&&!o.dot&&!o.noThorn&&src!==t){
    if(t.uniq.has('thorns'))damage(M,src,amt*.15,t,{noThorn:true,dot:true,color:0xff8a3d});
    if(t.st.bulwark>0&&t.prof.mod==='bulwark'&&t.prof.proto!=='b')damage(M,src,amt*.3,t,{noThorn:true,dot:true,color:0x5dffa8})}
  if(t.hp>0&&t.hp<t.maxHp*.3&&t.uniq.has('bastion')&&M.time>=(t.bastionT||0)){t.shield+=120;t.bastionT=M.time+30;fx(M,{t:'txt',x:r2(t.x),z:r2(t.z),s:'Živý val',c:'info'})}
  if(t.hp<=0){
    if(t.uniq.has('phoenix')&&!t.phoenixUsed){t.phoenixUsed=true;t.hp=Math.round(t.maxHp*.4);t.st.inv=1;
      fx(M,{t:'txt',x:r2(t.x),z:r2(t.z),s:'Fénix',c:'info'});fx(M,{t:'ring',x:r2(t.x),z:r2(t.z),c:0xffc66d,a:.5,b:5,d:.7})}
    // Poslední vzdor (ultimate mastery 100): once a match, with the ultimate at least half charged
    else if(t.kind==='hero'&&!t.lastStand&&t.ult>=50&&t.mast?.[t.clsKey+':ult']?.b?.[11]===1){t.lastStand=true;t.hp=1;t.ult=0;t.st.inv=2;
      fx(M,{t:'txt',x:r2(t.x),z:r2(t.z),s:'Poslední vzdor',c:'info'});fx(M,{t:'ring',x:r2(t.x),z:r2(t.z),c:0xc08bff,a:.5,b:5,d:.7})}
    else kill(M,t,src);
  }
  return amt;
}
function heal(M,t,amt,src,quiet){if(t.dead)return;amt*=(1+(src?m(src,'heal'):0)/100)*(M.emod.has('noheal')&&t.team===0?.5:1)*(t.st.poison?POISON_HEAL:1);const h=Math.min(amt,t.maxHp-t.hp);if(h<=0)return;t.hp+=h;if(src)src.healDone+=h;if(!quiet)fx(M,{t:'heal',x:r2(t.x),z:r2(t.z),a:Math.round(h),g:t.id})}
function kill(M,t,src){
  if(t.dead)return;
  // Šíření: the killer's elements jump to enemies standing close to the fallen one
  const kk=src||(t.lastHit&&M.time-t.lastHitT<6?t.lastHit:null);
  if(kk&&kk.kind==='hero'&&basicMastery(kk).b[2]===1){
    const ds=['bleed','poison','shock','burn'].filter(x=>t.st[x]?.src===kk).map(x=>({kind:x,dps:t.st[x].dps,t:Math.max(1.5,t.st[x].t)}));
    if(ds.length)for(const e of near(foes(M,kk).filter(x=>x!==t&&!x.dead),t,4)){for(const d of ds)applyDot(e,kk,d);fx(M,{t:'burst',x:r2(e.x),z:r2(e.z),y:1,c:0xffc66d,n:10,s:3,u:2,l:.4})}
  }
  t.dead=true;t.hp=0;t.shield=0;t.deaths++;t.st.bleed=null;t.st.burn=null;t.st.poison=null;t.st.shock=null;t.st.nanite=null;t.bomb=null;t.st.hot=null;t.dash=null;
  const k=src||(t.lastHit&&M.time-t.lastHitT<6?t.lastHit:null);
  fx(M,{t:'death',x:r2(t.x),z:r2(t.z),g:t.id});
  if(t.kind==='hero'){
    deathRecap(M,t,k);
    t.respawn=(M.elim?1e9:M.D.pvp?5+Math.min(4,t.deaths*.4):6+Math.min(4,t.deaths*.5))*(M.emod.has('rapid')?.5:1);
    if(k&&k.team!==t.team&&k.kind==='hero'){k.kills++;k.ult=Math.min(100,k.ult+15+(k.mast?.[k.clsKey+':ult']?.b?.[7]===0?10:0));echoReset(M,k)
      // sada Lovec signálu (3 kusy): energy back and shorter cooldowns
      if(k.uniq.has('setHunter')){k.energy=Math.min(100,k.energy+30);k.cds=k.cds.map(c=>Math.max(0,c-2));fx(M,{t:'txt',x:r2(k.x),z:r2(k.z),s:'Lovec signálu',c:'info'})}}
    if(arenaLike(M.mode)||M.mode==='duel'){if(k&&k.team!==t.team)M.score[k.team]++;else M.score[1-t.team]++}
    if(!M.D.pvp){M.lives=Math.max(0,M.lives-1);if(M.lives<=0&&M.state==='play')endMatch(M,1)}
    fx(M,k&&k.team!==t.team?{t:'feed',k:'kill',a:k.id,b:t.id}:{t:'feed',k:'field',b:t.id});
    if(k&&k.team!==t.team&&k.kind==='hero')streakKill(M,k,t);
    t.streak=0;
  }else{
    t.remove=true;
    if(k&&k.kind==='hero'){k.npcKills++;k.ult=Math.min(100,k.ult+(t.kind==='boss'?40:6));echoReset(M,k)}
    if(t.kind==='npc'&&k&&k.ctrl==='human'&&Math.random()<.08+M.wave*.004)spawnLoot(M,t,k,rollItem(k.level,{boost:M.wave*.03}));
    if(t.kind==='boss'){
      fx(M,{t:'feed',k:'boss',a:k?k.id:0,n:t.name});for(const h of M.units)h.bomb=null;
      for(const h of M.units)if(h.kind==='hero'&&h.ctrl==='human')spawnLoot(M,t,h,rollItem(h.level,{minR:2,boost:.8}));
      M.bossKills=(M.bossKills||0)+1;M.bossKeys.push(t.key);
      if(M.mode==='boss'&&M.state==='play')endMatch(M,0);
    }
  }
  checkWin(M);
}
// Kill streaks (kills without falling) and multi-kills (each within MULTI_GAP s of the previous): announcement events
// at the STREAKS steps and from a double kill up; ending a streak of 3+ is a shutdown.
export const STREAKS={3:'Série',5:'Řádění',8:'Nezastavitelný',12:'Legenda arény'},MULTI_GAP=4;
export const MULTI_NAME=n=>n===2?'Dvojité zničení':n===3?'Trojité zničení':n===4?'Čtyřnásobné zničení':'Zničení ×'+n;
function streakKill(M,k,t){
  k.streak=(k.streak|0)+1;k.bestStreak=Math.max(k.bestStreak|0,k.streak);
  k.multi=M.time-(k.lastKillT??-99)<=MULTI_GAP?(k.multi|0)+1:1;k.lastKillT=M.time;k.bestMulti=Math.max(k.bestMulti|0,k.multi);
  if((t.streak|0)>=3)fx(M,{t:'feed',k:'shut',a:k.id,b:t.id,n:t.streak});
  if(k.multi>=2)fx(M,{t:'feed',k:'multi',a:k.id,n:k.multi});
  else if(STREAKS[k.streak])fx(M,{t:'feed',k:'streak',a:k.id,n:k.streak});
}
// Death recap, sent only to the fallen hero's player: damage taken in the last RECAP_WIN seconds per attacker
// (direct hits, ultimates, damage over time; the arena itself as id 0) and how much health the killer had left.
export const RECAP_WIN=10;
function deathRecap(M,t,k){
  const by=new Map();
  for(const e of t.dlog||[])if(M.time-e.t<=RECAP_WIN){const r=by.get(e.s)||{h:0,u:0,d:0};r[e.k]+=e.a;by.set(e.s,r)}
  t.dlog=[];
  const src=[...by].map(([id,r])=>{const u=id?M.units.find(x=>x.id===id):null;
    return{i:id,n:u?u.name:'',c:u?.kind==='hero'?u.clsKey:null,b:u?.kind==='boss'?u.key:null,tm:u?u.team:-1,h:Math.round(r.h),u:Math.round(r.u),d:Math.round(r.d)}})
    .sort((a,b)=>b.h+b.u+b.d-(a.h+a.u+a.d)).slice(0,5);
  fx(M,{t:'recap',only:t.id,k:k?k.id:0,kh:k&&!k.dead?[Math.ceil(k.hp),k.maxHp]:null,src});
}
function echoReset(M,k){
  if(!k.pass.has('echo'))return;let i=0;for(let j=1;j<3;j++)if(k.cds[j]>k.cds[i])i=j;
  if(k.cds[i]>0){k.cds[i]=0;fx(M,{t:'txt',x:r2(k.x),z:r2(k.z),s:'Ozvěna',c:'info'})}
}
function spawnLoot(M,at,owner,item){
  const a=rnd(0,Math.PI*2),r=rnd(.5,2.5),p=inArena(M,{x:at.x+Math.cos(a)*r,z:at.z+Math.sin(a)*r},2);
  M.loot.push({id:M.nextId++,x:p.x,z:p.z,owner:owner.id,item,t:120});
}
function checkWin(M){
  if(M.state!=='play')return;
  if(M.D.pvp){const w=M.D.win;if(M.score[0]>=w)endMatch(M,0);else if(M.score[1]>=w)endMatch(M,1)}
}
function endMatch(M,winner){
  if(M.state==='end')return;M.state='end';
  M.winner=winner??(M.score[0]>M.score[1]?0:M.score[1]>M.score[0]?1:-1);
}

// Where e stood `lag` seconds ago, from its position history (recorded at the end of every step).
// A jump longer than 4 m between samples is a teleport or blink; the nearer sample is used instead of a point between them.
function posAt(M,e,lag){
  const h=e.hist;if(lag<=0||!h.length)return e;
  const t=M.time-lag;if(t<=h[0][0])return{x:h[0][1],z:h[0][2]};
  for(let i=h.length-1;i>0;i--){const a=h[i-1],b=h[i];if(t<a[0])continue;
    if(t>=b[0])return e;
    const k=(t-a[0])/(b[0]-a[0]||1),dx=b[1]-a[1],dz=b[2]-a[2];
    if(dx*dx+dz*dz>16)return k<.5?{x:a[1],z:a[2]}:{x:b[1],z:b[2]};
    return{x:a[1]+dx*k,z:a[2]+dz*k}}
  return e;
}
function recordHist(M){
  for(const u of M.units){if(u.dead)continue;const h=u.hist;h.push([M.time,u.x,u.z]);while(h.length&&h[0][0]<M.time-LAG_MAX-.1)h.shift()}
}
function shoot(M,u,dir,o){
  // a shot keeps the height it was fired from; from a higher level it flies LEVEL_RANGE further
  const h=M.map.levels?heightAt(M.map,u.x,u.z):0,range=o.range+(h>=2&&!o.noHit?LEVEL_RANGE:0);
  M.projs.push({id:M.nextId++,x:u.x+dir.x*(u.radius+.2),z:u.z+dir.z*(u.radius+.2),vx:dir.x*o.speed,vz:dir.z*o.speed,life:range/o.speed,o,src:u,team:u.team,hit:new Set(),color:o.color,size:o.size||1,lag:u.ctrl==='human'?u.lag:0,h});
}
function updProjs(M,dt){
  for(let i=M.projs.length-1;i>=0;i--){
    const p=M.projs[i],o=p.o;let end=false;
    p.x+=p.vx*dt;p.z+=p.vz*dt;p.life-=dt;
    if(p.life<=0)end=true;
    if(!o.noHit){
      for(const [x,z,r] of M.map.pillars)if(Math.hypot(p.x-x,p.z-z)<r){end=true;break}
      // a shot damages a reactor cell on its way and flies on
      if(!end&&p.src?.kind==='hero')for(const c of M.cells)if(!p.hit.has(c)&&Math.hypot(p.x-c.x,p.z-c.z)<CELL.rad+.25*p.size&&Math.abs(c.h-p.h)<1.2){p.hit.add(c);hitCell(M,c,o.dmg,p.src)}
      if(!end&&M.map.levels&&cliffAt(M.map,p.h,p.x,p.z))end=true;
      if(!end)for(const e of M.units){if(e.team===p.team||e.dead||p.hit.has(e))continue;
        const q=posAt(M,e,p.lag);
        if(Math.hypot(p.x-q.x,p.z-q.z)<e.radius+.25*p.size){p.hit.add(e);damage(M,e,o.dmg,p.src,{color:o.color});if(e.kind==='npc'&&o.dmg)shove(M,e,p.vx,p.vz,Math.min(.5,o.dmg*.012));o.onHit&&o.onHit(e,p.src);if(!o.pierce){end=true;break}}}
    }
    if(end){fx(M,{t:'burst',x:r2(p.x),z:r2(p.z),y:1.3,c:o.color,n:8,s:4,u:2,l:.3});o.onEnd&&o.onEnd({x:p.x,z:p.z});M.projs.splice(i,1)}
  }
}
// ---------- reactor cells (see CELL in data.js) ----------
const sameLevel=(M,a,b)=>!M.map.levels||Math.abs(heightAt(M.map,a.x,a.z)-heightAt(M.map,b.x,b.z))<1.2;
const cellReady=c=>c.t<=0&&c.own<0;
function hitCell(M,c,dmg,src){
  if(!cellReady(c)||M.state!=='play')return;
  c.hp-=Math.max(12,dmg||0);c.hurt=M.time;fx(M,{t:'cell',x:c.x,z:c.z});
  if(c.hp<=0)armCell(M,c,src);
}
function armCell(M,c,src){
  c.own=src.team;tele(M,{sh:'c',x:c.x,z:c.z,r:CELL.r,tm:src.team},CELL.fuse,()=>blowCell(M,c,src));M.danger.at(-1).team=src.team;
}
function blowCell(M,c,src){
  const kind=M.map.cellKind,color=CELL_KIND[kind].color;c.own=-1;c.t=CELL.back;c.hp=CELL.hp;
  if(M.state!=='play')return;
  fx(M,{t:'blast',x:c.x,z:c.z,r:CELL.r,c:color,k:kind});
  for(const e of near(M.units.filter(e=>e.team!==src.team&&!e.dead&&sameLevel(M,e,c)),c,CELL.r)){
    if(pillarBlocked(M.map,c,e,0))continue;const boss=e.kind==='boss';
    if(!damage(M,e,CELL.dmg*(boss?CELL.boss:1),src,{color})||e.dead)continue;
    if(kind==='fire')burn(e,src,BURN.wave);else if(kind==='ice'||boss)chill(e,CELL.slow);else e.st.stun=Math.max(e.st.stun,CELL.stun);
    shoveFrom(M,e,c,CELL.kb)}
  // the blast also rolls away a loose relic
  const L=M.ball;if(L?.state==='loose'){const dx=L.x-c.x,dz=L.z-c.z,l=Math.hypot(dx,dz);if(l<CELL.r&&l>.1){L.vx+=dx/l*14;L.vz+=dz/l*14}}
  M.zones.push({id:M.nextId++,x:c.x,z:c.z,r:CELL.fieldR,t:CELL.field,acc:0,dps:CELL_KIND[kind].dps,slow:CELL_KIND[kind].slow,src,team:src.team,color});
  // one cell sets off another
  for(const o of M.cells)if(o!==c&&cellReady(o)&&d2(o,c)<CELL.r+CELL.rad)armCell(M,o,src);
}
function updCells(M,dt){
  for(const c of M.cells){
    if(c.t>0){c.t-=dt;if(c.t<=0){c.t=0;fx(M,{t:'cellUp',x:c.x,z:c.z})}}
    else if(c.own<0&&c.hp<CELL.hp&&M.time-c.hurt>CELL.heal)c.hp=CELL.hp}
}
// a cell worth shooting for unit u: ready, in reach and in sight, with the target t standing in its blast
export function cellNear(M,u,t){
  const B=u.C.basic;if(!B||!M.cells.length)return null;
  return M.cells.find(c=>cellReady(c)&&d2(t,c)<CELL.r-.6&&d2(u,c)<B.range&&sameLevel(M,u,c)&&!pillarBlocked(M.map,u,c,.1))||null;
}
function updZones(M,dt){
  for(let i=M.zones.length-1;i>=0;i--){const z=M.zones[i];z.t-=dt;z.acc+=dt;
    // on a map with levels an area hurts only those on its own level
    const lv=M.map.levels?(z.h??=heightAt(M.map,z.x,z.z)):0,same=e=>!M.map.levels||Math.abs(heightAt(M.map,e.x,e.z)-lv)<1.2;
    while(z.acc>=.5){z.acc-=.5;for(const e of near(M.units.filter(x=>x.team!==z.team&&!x.dead&&same(x)),z,z.r)){damage(M,e,z.dps*.5,z.src&&!z.src.dead?z.src:null,{dot:true,color:z.color});if(z.slow)e.st.slow=Math.max(e.st.slow,.6);if(z.burn&&z.src)burn(e,z.src,BURN.talent)}}
    if(z.t<=0)M.zones.splice(i,1)}
}
function updRings(M,dt){
  for(let i=M.rings.length-1;i>=0;i--){const g=M.rings[i];g.r+=g.v*dt;
    for(const e of M.units){if(e.team===g.team||e.dead||g.hit.has(e))continue;const d=d2(e,g);
      if(Math.abs(d-g.r)<.9+e.radius*.5){g.hit.add(e);if(!blocked(M.map,g,e)&&damage(M,e,g.dmg,g.src&&!g.src.dead?g.src:null,{color:g.color}))shoveFrom(M,e,g,1.3)}}
    if(g.r>g.max)M.rings.splice(i,1)}
}
function updBeams(M,dt){
  for(let i=M.beams.length-1;i>=0;i--){const b=M.beams[i],s=b.src;
    if(!s||s.dead){M.beams.splice(i,1);continue}
    b.x=s.x;b.z=s.z;
    if(b.warm>0){b.warm-=dt;continue}
    b.a+=b.w*dt;b.t-=dt;b.acc+=dt;
    if(b.acc>=.2){b.acc-=.2;const dx=Math.sin(b.a),dz=Math.cos(b.a);
      for(const e of M.units){if(e.team===s.team||e.dead)continue;const rx=e.x-b.x,rz=e.z-b.z,proj=rx*dx+rz*dz;if(proj<0||proj>b.len)continue;
        if(Math.abs(rx*dz-rz*dx)<e.radius+.5&&!blocked(M.map,b,e))damage(M,e,b.dps*.2*s.dmgScale,s,{color:0x6acbff})}}
    if(b.t<=0)M.beams.splice(i,1)}
}

function basic(M,u,pt){
  const B=u.C.basic;if(!B||u.dead||u.atkCd>0||u.st.stun>0||u.dash)return;
  const bm=u.kind==='hero'?basicMastery(u):{r:0,b:[]},bb=bm.b;
  u.atkCd=B.rate/(1+m(u,'rate')/100)/(bb[9]===0?1.06:1);
  // basic attack mastery: +0.5 % per rank up to the bonus cap, Těžká / Drtivá ruka, Mistr zbraně, every 4th a Kritický zásah
  let mul=(u.ctrl==='bot'?M.diff.dmg:1)*u.dmgScale*(1+Math.min(bm.r,MASTERY.bonusCap)*MASTERY_BASIC.dmgPerRank+(bb[5]===1?.06:0)+(bb[9]===1?.08:0)+(bb[11]===0?.1:0));
  if(bb[5]===0){u.critN=(u.critN||0)+1;if(u.critN%4===0)mul*=1.4}
  const dir=aimDir(u,pt);let col=u.C.color,pierce=false;
  if(u.drive&&u.drive.n>0){mul*=u.drive.mul;pierce=true;col=0xff7b5a;if(--u.drive.n<=0)u.drive=null}
  const razor=e=>{if(u.pass.has('razor')&&Math.random()<.15&&!e.dead)e.st.bleed={dps:6,t:3,acc:0,src:u};if(B.poison&&!e.dead)e.st.bleed={dps:7*u.dmgScale,t:4,acc:0,src:u}};
  fx(M,{t:'atk',i:u.id});
  if(B.type==='melee'){
    fx(M,{t:'arc',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:col,r:B.range+(u.radius-.7)});let hit=false;
    const lag=u.ctrl==='human'?u.lag:0;
    for(const e of foes(M,u)){const q=posAt(M,e,lag),dx=q.x-u.x,dz=q.z-u.z,d=Math.hypot(dx,dz);
      if(d<B.range+e.radius+(u.radius-.7)&&(dx*dir.x+dz*dir.z)/(d||1)>.55){const hp=damage(M,e,B.dmg*mul,u,{color:col}),push=B.push||(e.kind==='npc'?.35:0);if(hp&&push)shove(M,e,dx,dz,push);razor(e);basicHit(M,u,e);hit=true}}
    if(hit&&u.clsKey==='guardian')addShield(u,4,u);
    if(u.kind==='hero')for(const c of M.cells){const dx=c.x-u.x,dz=c.z-u.z,d=Math.hypot(dx,dz);if(d<B.range+CELL.rad&&(dx*dir.x+dz*dir.z)/(d||1)>.55&&sameLevel(M,u,c))hitCell(M,c,B.dmg*mul,u)}
  }else if(u.key==='voice'){
    for(const a of [-.18,0,.18]){const ca=Math.cos(a),sa=Math.sin(a);shoot(M,u,{x:dir.x*ca-dir.z*sa,z:dir.x*sa+dir.z*ca},{dmg:B.dmg*mul,speed:B.speed,range:B.range,color:col,size:B.size})}
  }else{
    shoot(M,u,dir,{dmg:B.dmg*mul,speed:B.speed,range:B.range,color:col,size:B.size,pierce,onHit:(e,s)=>{
      razor(e);basicHit(M,s,e);
      if(s.clsKey==='striker'){const c=.35+m(s,'comboCdr');s.cds=s.cds.map(x=>Math.max(0,x-c))}
      else if(s.clsKey==='technician')s.energy=Math.min(100,s.energy+5);
      // Podchlazení: every third hit on the same enemy slows it (with the relic every hit)
      else if(s.clsKey==='cryo'&&!e.dead){const c=s.chillHit?.id===e.id?s.chillHit:(s.chillHit={id:e.id,n:0});
        if(++c.n>=3||s.st.relic>0){c.n=0;e.st.slow=Math.max(e.st.slow,1)}}
    }});
  }
}

const SK={
  striker:[
    (M,u,pt)=>{const dir=aimDir(u,pt),dist=clamp(d2(u,pt),3,7+m(u,'dashLen'));u.st.cloak=0;const C=u.C.color,n=m(u,'triple')?3:2;
      const hit=(f,tilt)=>{if(u.dead)return;fx(M,{t:'slash',x:r2(u.x),z:r2(u.z),f:r2(u.face+f),c:C,tl:tilt});for(const e of near(foes(M,u),ahead(u,dir,1),2.6))damage(M,e,atk(M,u)*.9,u,{color:C})};
      u.dash={dx:dir.x,dz:dir.z,spd:30,t:dist/30,end:()=>{hit(0,.35);for(let i=1;i<n;i++)later(M,.15*i,()=>hit(.3*(i%2?1:-1),i%2?-.35:.35))}}},
    (M,u)=>{u.st.cloak=3.5+m(u,'cloakT');u.ambush=5;
      if(m(u,'cloakHeal')){heal(M,u,u.maxHp*.15,null);u.st.bleed=null}
      fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0xb38bff,n:30,s:3,u:3,l:.7});fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x6acbff,a:.5,b:3,d:.5})},
    (M,u,pt)=>{const dps=9*(1+m(u,'bleed')/100);shoot(M,u,aimDir(u,pt),{dmg:atk(M,u)*.6,speed:48,range:24,color:0xff4466,size:1.4,pierce:true,onHit:(e,s)=>{e.st.bleed={dps,t:4,acc:0,src:s}}})},
    (M,u,pt)=>{const dir=aimDir(u,pt),o={x:u.x,z:u.z},n=3+m(u,'stormN');
      for(let k=1;k<=n;k++)later(M,.13*k,()=>{const p=inArena(M,{x:o.x+dir.x*4.2*k,z:o.z+dir.z*4.2*k});
        fx(M,{t:'storm',x:r2(p.x),z:r2(p.z)});
        for(const e of near(foes(M,u),p,3.2)){damage(M,e,atk(M,u)*1.7,u,{color:0xffd27a,ult:true});if(u.prof.ultMod)e.st.slow=Math.max(e.st.slow,2)}});
      fx(M,{t:'ban',ti:'Bouřový průraz',col:'var(--amber)',d:1.2,i:u.id})}
  ],
  guardian:[
    (M,u)=>{addShield(u,70+m(u,'anchorSh'),u);fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x5dffa8,a:.5,b:5.5,d:.6});fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0x5dffa8,r:1.6,d:.5});for(const e of near(foes(M,u),u,5.5))e.st.slow=Math.max(e.st.slow,2)},
    (M,u,pt)=>{const dir=aimDir(u,pt),dist=clamp(d2(u,pt),3,8+m(u,'chargeLen')),stun=.9+m(u,'stunT');
      u.dash={dx:dir.x,dz:dir.z,spd:26,t:dist/26,end:()=>{fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x5dffa8,a:.5,b:3.2,d:.4});fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:0,c:0x5dffa8,n:24,s:8,u:3,l:.5});
        for(const e of near(foes(M,u),u,2.8)){damage(M,e,atk(M,u)*.9,u,{color:0x5dffa8});if(e.kind!=='boss')e.st.stun=Math.max(e.st.stun,stun);shoveFrom(M,e,u,2.5)}}}},
    (M,u)=>{const sh=55+m(u,'domeSh'),hot=m(u,'domeHeal');fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0x5dffa8,r:7,d:.9});
      for(const a of near(friends(M,u),u,7)){addShield(a,a===u?sh*.5:sh,u);if(hot)a.st.hot={hps:20,t:3,acc:0,src:u};fx(M,{t:'burst',x:r2(a.x),z:r2(a.z),y:1.2,c:0x5dffa8,n:10,s:2,u:3,l:.6})}},
    (M,u)=>{const um=u.prof.ultMod,R=8+m(u,'slamR')+(um?1:0),q=m(u,'quake');addShield(u,120,u);fx(M,{t:'slam',x:r2(u.x),z:r2(u.z),r:R});
      for(const e of near(foes(M,u),u,R)){
        if(um&&e.kind!=='boss')shove(M,e,u.x-e.x,u.z-e.z,Math.min(2,Math.max(0,d2(u,e)-u.radius-e.radius)));damage(M,e,atk(M,u)*2,u,{color:0x5dffa8,ult:true});if(e.kind!=='boss')e.st.stun=Math.max(e.st.stun,1.4+(q?.5:0));if(q)e.st.slow=Math.max(e.st.slow,3)}
      fx(M,{t:'ban',ti:'Titánův val',col:'var(--green)',d:1.2,i:u.id})}
  ],
  technician:[
    (M,u,pt)=>{const tp=clampReach(M,u,pt,15),dir=aimDir(u,tp),dist=Math.max(1,d2(u,tp)),T=tech(M,u),R=4+m(u,'zoneR'),long=m(u,'zoneLong');
      shoot(M,u,dir,{dmg:0,speed:22,range:dist,color:0x7dff9a,size:2.2,noHit:true,onEnd:(p)=>{
        M.zones.push({id:M.nextId++,x:p.x,z:p.z,r:R,t:5+(long?3:0),acc:0,dps:T*.42*(1+m(u,'zoneDps')/100),src:u,team:u.team,color:0x7dff9a,slow:!!long});
        fx(M,{t:'ring',x:r2(p.x),z:r2(p.z),c:0x7dff9a,a:.5,b:R,d:.4})}})},
    (M,u)=>{const hps=18+m(u,'restore'),sh=m(u,'restoreSh');fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x6affd8,a:.5,b:7.5,d:.6});
      for(const a of near(friends(M,u).filter(x=>x.kind==='hero'),u,7.5)){a.st.hot={hps,t:3,acc:0,src:u};a.st.bleed=null;a.st.slow=0;a.st.hasteK=a.st.haste>0?Math.max(a.st.hasteK||1,1.2):1.2;a.st.haste=Math.max(a.st.haste||0,2.5);if(sh)addShield(a,sh,u);fx(M,{t:'burst',x:r2(a.x),z:r2(a.z),y:1.2,c:0x6affd8,n:14,s:1.5,u:4,l:.8})}},
    (M,u,pt)=>{const tp=clampReach(M,u,pt,13),R=4.5+m(u,'empR'),ov=m(u,'overload');aimDir(u,tp);fx(M,{t:'beam',a:[r2(u.x),1.3,r2(u.z)],b:[r2(tp.x),.4,r2(tp.z)],c:0x6acbff,w:.06,d:.25});
      later(M,.2,()=>{fx(M,{t:'emp',x:r2(tp.x),z:r2(tp.z),r:R});
        for(const e of near(foes(M,u),tp,R)){damage(M,e,tech(M,u)*1.1*(ov?1.4:1),u,{color:0x6acbff});e.energy=Math.max(0,(e.energy||0)-40);e.st.silence=Math.max(e.st.silence,1.1+(ov?1:0))}})},
    (M,u)=>{const pool=foes(M,u).filter(e=>visibleTo(u,e)&&d2(u,e)<15).sort((a,b)=>d2(u,a)-d2(u,b));
      if(!pool.length)return false;
      // the first target takes the full bolt, each jump is weaker: strong in a duel without dominating team fights
      const hit=new Set(),n=4+m(u,'chain');let from=[u.x,1.6,u.z],cur=pool[0];
      for(let k=0;k<n&&cur;k++){const c=cur,f=from;hit.add(c);
        later(M,k*.09,()=>{if(c.dead)return;fx(M,{t:'bolt',a:f,b:[r2(c.x),1.2,r2(c.z)],c:0x9fd8ff});damage(M,c,tech(M,u)*(k?.9:1.6),u,{color:0x9fd8ff,ult:true});if(u.prof.ultMod)c.st.silence=Math.max(c.st.silence,1)});
        from=[r2(c.x),1.2,r2(c.z)];cur=foes(M,u).filter(e=>!hit.has(e)&&d2(e,c)<9).sort((a,b)=>d2(a,c)-d2(b,c))[0]}
      fx(M,{t:'ban',ti:'Řetězový výboj',col:'var(--cyan)',d:1.2,i:u.id})}
  ]
};
// ---------- basic attack damage over time (bleed, poison, shock, burn) ----------
// Basic attack mastery decides what a hit adds: the class element from rank 5 and the chosen milestone branches.
function basicMastery(u){const bm=u.mast?.[u.clsKey+':basic'];return{r:bm?.r||0,b:bm?.b||[]}}
function basicHit(M,u,e){
  if(u.kind!=='hero'||!e||e.dead)return;
  if(u.ctrl==='human'){const k=u.clsKey+':basic';u.mcount[k]=(u.mcount[k]||0)+1/MASTERY_BASIC.hitsPerXp}
  const {r,b}=basicMastery(u),B=u.C.basic;
  // the Žhář's talent burns from the start; the element replaces it from rank 5
  if(r<MASTERY_BASIC.elementRank){if(u.clsKey==='pyro')burn(e,u,BURN.talent);return}
  const d={...B.dot,dps:B.dot.dps*(b[0]===0?1.5:1)*(b[4]===0?1.25:1)*(b[11]===0?1.25:1),t:B.dot.t+(b[0]===1?2:0)+(b[4]===1?1:0)};applyDot(e,u,d);
  if(b[10]===1)applyDot(e,u,{kind:MASTERY_BASIC.second[u.clsKey]||'shock',dps:6,t:3});
  else if(b[3]===1)applyDot(e,u,{kind:MASTERY_BASIC.second[u.clsKey]||'shock',dps:3,t:2});
  u.hitN=(u.hitN||0)+1;const n=u.hitN;
  if(b[1]===0&&n%5===0)spark(M,u,e,d);
  if(b[6]===0&&n%6===0)spark(M,u,e,d);
  if(b[3]===0&&n%8===0||b[10]===0&&n%6===0)detonate(M,u,e);
  // ranks 30–100
  if(b[7]===0)heal(M,u,u.maxHp*.004,null,true);
  if(b[7]===1)u.energy=Math.min(100,u.energy+1);
  if(b[8]===0&&n%5===0)e.st.slow=Math.max(e.st.slow,1.5);
  if(b[8]===1&&n%5===0)e.weakT=M.time+2;
  if(b[11]===1&&n%10===0)for(const x of near(foes(M,u).filter(f=>f!==e&&!f.dead),e,6).slice(0,3)){
    fx(M,{t:'bolt',a:[r2(e.x),1.2,r2(e.z)],b:[r2(x.x),1.2,r2(x.z)],c:0x9fd8ff});damage(M,x,B.dmg*.5*u.dmgScale,u,{color:0x9fd8ff})}
}
const myDot=(u,e)=>['bleed','poison','shock','burn'].some(k=>e.st[k]?.src===u);
function detonate(M,u,e){let total=0;for(const k of ['bleed','poison','shock','burn']){const d=e.st[k];if(d?.src===u){total+=d.dps*Math.max(0,d.t);e.st[k]=null}}
  if(total>0){fx(M,{t:'blast',x:r2(e.x),z:r2(e.z),r:1.6,c:0xffc66d});damage(M,e,total,u,{color:0xffc66d})}}
function applyDot(e,src,d){
  if(!e||e.dead||!d)return;
  if(d.kind==='burn')return burn(e,src,d);
  if(e.st.decon>0&&d.kind!=='shock')return;
  const dps=d.dps*(src.dmgScale||1)*(src.ctrl==='bot'?1:1),cur=e.st[d.kind];
  if(!cur||cur.dps<=dps)e.st[d.kind]={dps,t:d.t,acc:cur?.acc||0,src};else cur.t=Math.max(cur.t,d.t);
}
// Jiskra: the hit jumps to another enemy nearby and carries the element
function spark(M,s,from,d){
  const t=foes(M,s).filter(e=>e!==from&&!e.dead&&visibleTo(s,e)&&d2(e,from)<6).sort((a,b)=>d2(a,from)-d2(b,from))[0];if(!t)return;
  fx(M,{t:'bolt',a:[r2(from.x),1.2,r2(from.z)],b:[r2(t.x),1.2,r2(t.z)],c:0x9fd8ff});
  damage(M,t,Math.max(atk(M,s),tech(M,s))*.25,s,{color:0x9fd8ff});applyDot(t,s,d);
}
// one damage-over-time tick; the Vysátí branch heals the source
function dotTick(M,u,d,amt,color){const got=damage(M,u,amt,d.src&&!d.src.dead?d.src:null,{dot:true,color});
  if(got&&d.src&&!d.src.dead&&basicMastery(d.src).b[2]===0)heal(M,d.src,got*.15,null,true)}
function tickDot(M,u,k,color,dt){
  const d=u.st[k];if(!d)return;d.acc+=dt;d.t-=dt;
  while(u.st[k]&&d.acc>=.5&&!u.dead){d.acc-=.5;dotTick(M,u,d,d.dps*.5,color)}
  if(u.st[k]&&d.t<=0)u.st[k]=null;
}

// ---------- Žhář: burning and fire zones ----------
function burn(e,src,B){if(!e||e.dead||e.st.decon>0)return;const dps=B.dps*(1+m(src,'burnDps')/100)*(src.dmgScale||1),t=B.t+m(src,'burnT');
  if(!e.st.burn||e.st.burn.dps<=dps)e.st.burn={dps,t,acc:e.st.burn?.acc||0,src};else e.st.burn.t=Math.max(e.st.burn.t,t)}
function fireZone(M,u,p,r,t,dpsMul){
  const R=(r+m(u,'fireR'))*(u.st.relic>0?1.5:1);
  M.zones.push({id:M.nextId++,x:p.x,z:p.z,r:R,t,acc:0,dps:tech(M,u)*dpsMul*(1+m(u,'fireDps')/100),src:u,team:u.team,color:0xff6a1a,burn:true});
  fx(M,{t:'ring',x:r2(p.x),z:r2(p.z),c:0xff6a1a,a:.5,b:R,d:.4});fx(M,{t:'burst',x:r2(p.x),z:r2(p.z),y:.4,c:0xffa64d,n:24,s:3,u:4,l:.7});
}
SK.pyro=[
  // Plamenná vlna: a cone of fire
  (M,u,pt)=>{const dir=aimDir(u,pt),R=6+m(u,'waveR');fx(M,{t:'arc',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0xff6a1a,r:R});
    for(let k=1;k<=3;k++)fx(M,{t:'burst',x:r2(u.x+dir.x*R*k/3),z:r2(u.z+dir.z*R*k/3),y:1,c:k%2?0xff6a1a:0xffd27a,n:14,s:4,u:3,l:.5});
    const lag=u.ctrl==='human'?u.lag:0;
    for(const e of foes(M,u)){const q=posAt(M,e,lag),dx=q.x-u.x,dz=q.z-u.z,d=Math.hypot(dx,dz);
      if(d<R+e.radius&&(dx*dir.x+dz*dir.z)/(d||1)>.5&&!blocked(M.map,u,q)){damage(M,e,tech(M,u)*1.1,u,{color:0xff6a1a});burn(e,u,BURN.wave)}}
    if(m(u,'waveZone'))fireZone(M,u,inArena(M,ahead(u,dir,R-1)),2.5,3,.35)},
  // Žhnoucí půda: a burning area at the aimed point
  (M,u,pt)=>{const tp=clampReach(M,u,pt,14),dir=aimDir(u,tp),dist=Math.max(1,d2(u,tp));
    shoot(M,u,dir,{dmg:0,speed:24,range:dist,color:0xff6a1a,size:2,noHit:true,onEnd:p=>fireZone(M,u,p,3.5,4,.45)})},
  // Fázový plamen: a short blink that leaves fire behind
  (M,u,pt)=>{const from={x:u.x,z:u.z},dir=aimDir(u,pt),dist=clamp(d2(u,pt),2,7+(m(u,'blinkCd')?2:0));
    fireZone(M,u,from,2.5,3,.35);u.st.inv=Math.max(u.st.inv,.2);
    u.dash={dx:dir.x,dz:dir.z,spd:42,t:dist/42,end:()=>{fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1,c:0xffa64d,n:26,s:5,u:3,l:.5});const sh=m(u,'blinkSh');if(sh)addShield(u,sh,u)}}},
  // Inferno: pulses of fire around the caster
  (M,u)=>{const um=u.prof.ultMod,R=8.5+(um?2:0),n=3+(um?1:0);
    for(let k=0;k<n;k++)later(M,.45*k,()=>{if(u.dead)return;fx(M,{t:'blast',x:r2(u.x),z:r2(u.z),r:R,c:0xff6a1a});
      for(const e of near(foes(M,u),u,R)){
        if(k===0&&m(u,'infernoPull')&&e.kind!=='boss'){const kx=u.x-e.x,kz=u.z-e.z,l=Math.hypot(kx,kz)||1,s=Math.min(2,Math.max(0,l-u.radius-e.radius));e.x+=kx/l*s;e.z+=kz/l*s;e.kbT=M.time;collide(e,M.map)}
        damage(M,e,tech(M,u)*1.15,u,{color:0xff6a1a,ult:true});burn(e,u,BURN.ult)}});
    fx(M,{t:'ban',ti:'Inferno',col:'#ff6a1a',d:1.2,i:u.id})}
];

// ---------- Kryonik: slowing and freezing ----------
// a freeze is a stun; bosses are only slowed
function freeze(M,e,src,t){if(e.dead)return;if(e.kind==='boss'){e.st.slow=Math.max(e.st.slow,t+1);return}
  const T=t+m(src,'freezeT');e.st.stun=Math.max(e.st.stun,T);e.st.frozen=Math.max(e.st.frozen||0,T);fx(M,{t:'burst',x:r2(e.x),z:r2(e.z),y:1.2,c:0xe9f8ff,n:12,s:2,u:2,l:.5})}
const chill=(e,t)=>{if(!e.dead)e.st.slow=Math.max(e.st.slow,t)};
SK.cryo=[
  // Mrazivý kužel: a cone of frost that slows
  (M,u,pt)=>{const dir=aimDir(u,pt),R=7+m(u,'coneR');fx(M,{t:'arc',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0xc3b5ff,r:R});
    for(let k=1;k<=3;k++)fx(M,{t:'burst',x:r2(u.x+dir.x*R*k/3),z:r2(u.z+dir.z*R*k/3),y:1,c:k%2?0xc3b5ff:0xe9f8ff,n:14,s:4,u:2,l:.5});
    const lag=u.ctrl==='human'?u.lag:0;
    for(const e of foes(M,u)){const q=posAt(M,e,lag),dx=q.x-u.x,dz=q.z-u.z,d=Math.hypot(dx,dz);
      if(d<R+e.radius&&(dx*dir.x+dz*dir.z)/(d||1)>.5&&!blocked(M.map,u,q)){damage(M,e,tech(M,u),u,{color:0xc3b5ff});chill(e,1.5);if(m(u,'coneFreeze'))freeze(M,e,u,.6)}}},
  // Ledový krunýř: a shield for you and a smaller one for allies close by
  (M,u)=>{const sh=70+m(u,'shellSh');addShield(u,sh,u);if(m(u,'shellHeal'))heal(M,u,u.maxHp*.1,u);
    fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0xc3b5ff,r:1.8,d:.7});fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0xe9f8ff,a:.5,b:6,d:.5});
    for(const a of near(friends(M,u).filter(x=>x.kind==='hero'&&x!==u),u,8)){addShield(a,75+m(u,'shellSh')/2,u);fx(M,{t:'dome',x:r2(a.x),z:r2(a.z),c:0xc3b5ff,r:1.5,d:.5})}},
  // Kryomina: lands at the aimed point and bursts a moment later
  (M,u,pt)=>{const tp=clampReach(M,u,pt,14),dir=aimDir(u,tp),dist=Math.max(1,d2(u,tp)),R=3+m(u,'mineR');
    const burst=(p,mul,hard)=>{if(M.state!=='play')return;fx(M,{t:'blast',x:r2(p.x),z:r2(p.z),r:R,c:0xc3b5ff});
      for(const e of near(foes(M,u),p,R)){damage(M,e,tech(M,u)*mul,u,{color:0xc3b5ff});if(hard)freeze(M,e,u,.7);else chill(e,2)}};
    shoot(M,u,dir,{dmg:0,speed:26,range:dist,color:0xc3b5ff,size:1.6,noHit:true,onEnd:p=>{const at={x:p.x,z:p.z};
      fx(M,{t:'ring',x:r2(at.x),z:r2(at.z),c:0xe9f8ff,a:.3,b:R,d:.7});
      later(M,.7,()=>burst(at,.9,true));if(m(u,'mineDouble'))later(M,2.2,()=>burst(at,.6,false))}})},
  // Absolutní nula: a frost storm at the aimed point, telegraphed, then a freeze
  (M,u,pt)=>{const um=u.prof.ultMod,tp=clampReach(M,u,pt,14),R=7.5+(um?1.5:0),T=1.2+(um?.5:0);aimDir(u,tp);
    fx(M,{t:'ring',x:r2(tp.x),z:r2(tp.z),c:0xe9f8ff,a:.5,b:R,d:.55});fx(M,{t:'ring',x:r2(tp.x),z:r2(tp.z),c:0xc3b5ff,a:R*.9,b:.5,d:.55});
    later(M,.55,()=>{if(M.state!=='play')return;fx(M,{t:'blast',x:r2(tp.x),z:r2(tp.z),r:R,c:0xc3b5ff});fx(M,{t:'dome',x:r2(tp.x),z:r2(tp.z),c:0xe9f8ff,r:R*.6,d:.8});
      for(const e of near(foes(M,u),tp,R)){damage(M,e,tech(M,u)*1.65,u,{color:0xc3b5ff,ult:true});freeze(M,e,u,T)}});
    fx(M,{t:'ban',ti:'Absolutní nula',col:'#c3b5ff',d:1.2,i:u.id})}
];

// ---------- Hákař: hooks, pulls and the chain ----------
// pulls e towards u until it stands `gap` from it; walls stop the pull (it is a short dash), bosses do not move
function pullTo(M,e,u,gap,maxD=99){
  if(e.dead||e.kind==='boss')return;const dx=e.x-u.x,dz=e.z-u.z,l=Math.hypot(dx,dz)||1,want=u.radius+e.radius+gap,go=Math.min(maxD,l-want);if(go<=.1)return;
  const v=34*clamp((WEIGHT.ref/massOf(e))**.35,.72,1.12);e.dash={dx:-dx/l,dz:-dz/l,spd:v,t:go/v,after:.05};e.kbT=M.time;if(e.ai)e.ai.nav=null;
}
const hookMark=(M,e,u)=>{e.hookBy=u.id;e.hookT=M.time+3};
const chainFx=(M,a,b,w=.07)=>fx(M,{t:'beam',a:[r2(a.x),1.3,r2(a.z)],b:[r2(b.x),1.2,r2(b.z)],c:0xd4ff4f,w,d:.3});
SK.hook=[
  // Hák: a skillshot; the first enemy hit is pulled in front of you
  (M,u,pt)=>{const dir=aimDir(u,pt);
    shoot(M,u,dir,{dmg:atk(M,u)*.9,speed:44,range:16+m(u,'hookR'),color:0xd4ff4f,size:1.5,onHit:(e,s)=>{if(e.dead)return;chainFx(M,s,e);
      pullTo(M,e,s,.8);e.st.slow=Math.max(e.st.slow,.5);hookMark(M,e,s);addShield(s,22,s);if(m(s,'hookBleed'))e.st.bleed={dps:10,t:3,acc:0,src:s};
      fx(M,{t:'txt',x:r2(e.x),z:r2(e.z),s:'Chycen',c:'info'})}})},
  // Řetězový skok: the chain pulls you to the aimed point, a stun where you land
  (M,u,pt)=>{const dir=aimDir(u,pt),dist=clamp(d2(u,pt),2,11),to={x:u.x+dir.x*dist,z:u.z+dir.z*dist};chainFx(M,u,to,.05);
    u.dash={dx:dir.x,dz:dir.z,spd:34,t:dist/34,after:.05,end:()=>{fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0xd4ff4f,a:.4,b:2.8,d:.4});fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:.2,c:0xd4ff4f,n:22,s:6,u:2,l:.45});
      for(const e of near(foes(M,u),u,2.5)){damage(M,e,atk(M,u)*.8,u,{color:0xd4ff4f});if(e.kind!=='boss')e.st.stun=Math.max(e.st.stun,.5+m(u,'leapStun'))}
      if(m(u,'leapShield'))addShield(u,60,u)}}},
  // Spoutání: a chain to the enemy closest to the aim; running too far snaps it back with a stun
  (M,u,pt)=>{const t=foes(M,u).filter(e=>visibleTo(u,e)&&d2(u,e)<6.5+e.radius).sort((a,b)=>d2(a,pt)-d2(b,pt))[0];if(!t)return false;aimDir(u,t);
    chainFx(M,u,t,.09);damage(M,t,atk(M,u)*.6,u,{color:0xd4ff4f});hookMark(M,t,u);
    if(t.kind==='boss'){t.st.slow=Math.max(t.st.slow,2);return}
    t.st.tether={src:u,t:2.5+m(u,'tetherT'),r:6.5,stun:.55+m(u,'tetherStun'),dmg:atk(M,u)*.5,fx:0};fx(M,{t:'txt',x:r2(t.x),z:r2(t.z),s:'Spoután',c:'info'})},
  // Vír řetězů: every enemy around is dragged in, then a hit and a stun (Dvojitý vír: once more a second later)
  (M,u)=>{const um=u.prof.ultMod,R=9+(um?2:0),T=1+(um?.4:0);
    const spin=(mul,first)=>{if(u.dead||M.state!=='play')return;const got=near(foes(M,u),u,R);fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0xd4ff4f,a:R,b:1,d:.35});
      for(const e of got){chainFx(M,u,e);pullTo(M,e,u,.6);hookMark(M,e,u);addShield(u,30,u)}
      later(M,.3,()=>{if(u.dead)return;fx(M,{t:'blast',x:r2(u.x),z:r2(u.z),r:3.5,c:0xd4ff4f});
        for(const e of got){if(e.dead)continue;damage(M,e,atk(M,u)*mul,u,{color:0xd4ff4f,ult:true});if(first&&e.kind!=='boss')e.st.stun=Math.max(e.st.stun,T)}})};
    spin(1.5,true);if(m(u,'vortexDouble'))later(M,1,()=>spin(.7,false));
    fx(M,{t:'ban',ti:'Vír řetězů',col:'#d4ff4f',d:1.2,i:u.id})}
];

// ---------- profession skills ----------
// B: +15 % when the skill is the chosen branch; md / pb: protocol A or B of the skill is active
const SKP={
  cleave(M,u,pt,B,md,pb){const dir=aimDir(u,pt),R=5*(md?1.5:1);fx(M,{t:'arc',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0xff7b5a,r:R});
    const lag=u.ctrl==='human'?u.lag:0;
    for(const e of foes(M,u)){const q=posAt(M,e,lag),dx=q.x-u.x,dz=q.z-u.z,d=Math.hypot(dx,dz);if(d<R+e.radius&&(dx*dir.x+dz*dir.z)/(d||1)>.45){damage(M,e,pw(M,u)*1.3*B,u,{color:0xff7b5a});if(pb&&!e.dead)e.st.bleed={dps:8,t:3,acc:0,src:u}}}},
  rend(M,u,pt,B,md,pb){const dir=aimDir(u,pt),dist=clamp(d2(u,pt),2,pb?8:5),dps=12*B*(md?2:1);
    u.dash={dx:dir.x,dz:dir.z,spd:28,t:dist/28,hits:{dmg:pw(M,u)*.8*B,r:1.8,kb:0,set:new Set()},end:()=>{
      for(const e of foes(M,u))if(u.dashHit?.has(e))e.st.bleed={dps,t:4,acc:0,src:u}}};
    u.dashHit=u.dash.hits.set;fx(M,{t:'slash',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0xff3355,tl:.3})},
  drive(M,u,pt,B,md,pb){u.drive={n:md?5:pb?2:3,mul:(pb?1.8:1.4)*B};fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0xff7b5a,a:.4,b:2.4,d:.4});fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Průnik',c:'info'})},
  ambush(M,u,pt,B,md,pb){
    const t=foes(M,u).filter(e=>visibleTo(u,e)&&d2(u,e)<10.5).sort((a,b)=>d2(a,pt)-d2(b,pt))[0];if(!t)return false;
    fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0xb388ff,n:24,s:3,u:3,l:.6});
    const dx=t.x-u.x,dz=t.z-u.z,l=Math.hypot(dx,dz)||1;u.x=t.x+dx/l*(t.radius+u.radius+.4);u.z=t.z+dz/l*(t.radius+u.radius+.4);collide(u,M.map);
    u.face=Math.atan2(-dx,-dz);u.ambush=3;u.ambushK=(md?.3:0)+(B-1);if(pb)u.st.cloak=Math.max(u.st.cloak,1.5);
    fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0xb388ff,n:24,s:3,u:3,l:.6});fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0xb388ff,a:.3,b:2.5,d:.35})},
  feint(M,u,pt,B,md,pb){if(pb)heal(M,u,u.maxHp*.12,u);u.st.inv=Math.max(u.st.inv,1.5);u.st.haste=2;u.st.hasteK=1.4;fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0xb388ff,n:30,s:4,u:2,l:.6});fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Klam',c:'info'})},
  scatter(M,u,pt,B,md,pb){const dir=aimDir(u,pt),n=md?8:5;
    for(let k=0;k<n;k++){const a=(k/(n-1)-.5)*.9,ca=Math.cos(a),sa=Math.sin(a);shoot(M,u,{x:dir.x*ca-dir.z*sa,z:dir.x*sa+dir.z*ca},{dmg:pw(M,u)*.55*B,speed:40,range:16,color:0xb388ff,size:1.1,onHit:pb?e=>{e.st.slow=Math.max(e.st.slow,2)}:null})}},
  arc(M,u,pt,B,md,pb){const dir=aimDir(u,pt),L=14,a={x:u.x,z:u.z},b=inArena(M,{x:u.x+dir.x*L,z:u.z+dir.z*L});
    fx(M,{t:'bolt',a:[r2(a.x),1.2,r2(a.z)],b:[r2(b.x),1.2,r2(b.z)],c:0x6acbff});
    const hit=new Set();for(const e of foes(M,u)){const rx=e.x-a.x,rz=e.z-a.z,pr=rx*dir.x+rz*dir.z;if(pr<0||pr>L)continue;if(Math.abs(rx*dir.z-rz*dir.x)<1.2+e.radius){hit.add(e);damage(M,e,pw(M,u)*1.2*B,u,{color:0x6acbff});if(pb)e.st.silence=Math.max(e.st.silence,1)}}
    if(md){const n=foes(M,u).filter(e=>!hit.has(e)&&d2(e,b)<8).sort((x,y)=>d2(x,b)-d2(y,b))[0];if(n){fx(M,{t:'bolt',a:[r2(b.x),1.2,r2(b.z)],b:[r2(n.x),1.2,r2(n.z)],c:0x6acbff});damage(M,n,pw(M,u)*.9*B,u,{color:0x6acbff})}}},
  leak(M,u,pt,B,md,pb){const tp=clampReach(M,u,pt,13);aimDir(u,tp);let got=0;fx(M,{t:'emp',x:r2(tp.x),z:r2(tp.z),r:4});
    for(const e of near(foes(M,u),tp,4)){const take=Math.min(30,e.energy||0);if(e.kind==='hero')e.energy-=take;got+=e.kind==='hero'?take:10;damage(M,e,pw(M,u)*.5*B,u,{color:0xc08bff});if(pb)e.st.slow=Math.max(e.st.slow,2);
      fx(M,{t:'beam',a:[r2(e.x),1.2,r2(e.z)],b:[r2(u.x),1.2,r2(u.z)],c:0xc08bff,w:.05,d:.3})}
    got=Math.min(60,got);u.energy=Math.min(100,u.energy+got);if(md&&got)heal(M,u,got,u)},
  pulse(M,u,pt,B,md,pb){const sh=(40+(md?30:0))*B;fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0x6acbff,r:6,d:.7});fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x6acbff,a:.5,b:5,d:.4});
    for(const a of near(friends(M,u).filter(x=>x.kind==='hero'),u,6))addShield(a,sh,u);
    for(const e of near(foes(M,u),u,5)){shoveFrom(M,e,u,pb?6:3);if(pb&&e.kind!=='boss')e.st.stun=Math.max(e.st.stun,.6)}},
  bulwark(M,u,pt,B,md,pb){const T=pb?5:3;u.st.bulwark=T;addShield(u,60*B,u);fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0x5dffa8,r:1.8,d:T})},
  patch(M,u,pt,B,md,pb){const hp=x=>x.maxHp*.25*B*(md?1.5:1)/2;
    const ally=near(friends(M,u).filter(x=>x.kind==='hero'&&x!==u),u,10).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
    for(const a of [u,ally].filter(Boolean)){if(pb)heal(M,a,hp(a)*2,u);else a.st.hot={hps:hp(a),t:2,acc:0,src:u};fx(M,{t:'burst',x:r2(a.x),z:r2(a.z),y:1.2,c:0x5dffa8,n:16,s:1.5,u:4,l:.8})}},
  intercept(M,u,pt,B,md,pb){
    const a=friends(M,u).filter(x=>x.kind==='hero'&&x!==u&&d2(u,x)<10.5).sort((x,y)=>d2(x,pt)-d2(y,pt))[0];if(!a)return false;
    const dx=a.x-u.x,dz=a.z-u.z,l=Math.hypot(dx,dz)||1,dist=Math.max(.1,l-u.radius-a.radius-.3),sh=(70+(md?40:0))*B;aimDir(u,a);
    u.dash={dx:dx/l,dz:dz/l,spd:28,t:dist/28,end:()=>{for(const x of [u,a]){addShield(x,sh,u);fx(M,{t:'ring',x:r2(x.x),z:r2(x.z),c:0x5dffa8,a:.4,b:2.4,d:.4})}if(md)a.st.bleed=null;
      if(pb){fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x5dffa8,a:.5,b:3,d:.4});for(const e of near(foes(M,u),u,3))if(e.kind!=='boss')e.st.stun=Math.max(e.st.stun,1)}}}},
  // Dvojúder: blink to one side of the target and cut, then to the opposite side and cut again
  double(M,u,pt,B,md,pb){
    const t=foes(M,u).filter(e=>visibleTo(u,e)&&d2(u,e)<8.5).sort((a,b)=>d2(a,pt)-d2(b,pt))[0];if(!t)return false;
    const home={x:u.x,z:u.z},a0=Math.atan2(u.x-t.x,u.z-t.z)+Math.PI/2,sides=md?[a0,a0+Math.PI,a0-Math.PI/2]:[a0,a0+Math.PI];
    sides.forEach((a,i)=>later(M,i*.22,()=>{if(u.dead||t.dead)return;const r=t.radius+u.radius+.3;
      fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0xffd16d,n:12,s:3,u:2,l:.35});
      u.x=t.x+Math.sin(a)*r;u.z=t.z+Math.cos(a)*r;collide(u,M.map);u.face=Math.atan2(t.x-u.x,t.z-u.z);
      fx(M,{t:'slash',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0xffd16d,tl:i%2?-.4:.4});damage(M,t,pw(M,u)*.75*B,u,{color:0xffd16d});
      if(pb&&i===sides.length-1)later(M,.25,()=>{if(u.dead)return;fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0xb388ff,n:16,s:3,u:2,l:.4});u.x=home.x;u.z=home.z;collide(u,M.map)})}))},
  // Mor nanitů: an infection that ticks once a second and jumps to enemies standing close
  nanites(M,u,pt,B,md,pb){
    const t=foes(M,u).filter(e=>visibleTo(u,e)&&d2(u,e)<14.5).sort((a,b)=>d2(a,pt)-d2(b,pt))[0];if(!t)return false;aimDir(u,t);
    shoot(M,u,aimDir(u,t),{dmg:0,speed:30,range:d2(u,t)+1,color:0x7dff9a,size:1.6,onHit:e=>infect(M,e,u,{dmg:pw(M,u)*.35*B,hits:md?8:6,r:md?5:3.5,rot:pb})})}
};
function infect(M,e,src,o){
  if(e.dead||e.st.decon>0||e.st.nanite||e.team===src.team)return;
  e.st.nanite={...o,src,acc:0};fx(M,{t:'txt',x:r2(e.x),z:r2(e.z),s:'Nákaza',c:'info'});fx(M,{t:'ring',x:r2(e.x),z:r2(e.z),c:0x7dff9a,a:.3,b:2,d:.4});
}
function updNanite(M,u,n,dt){
  n.acc+=dt;if(n.acc<1)return;n.acc-=1;
  const src=n.src&&!n.src.dead?n.src:null,got=damage(M,u,n.dmg,src,{dot:true,color:0x7dff9a});if(src)src.naniteDmg=(src.naniteDmg||0)+got;
  n.hits--;
  if(!u.dead&&n.hits>=2)for(const e of M.units)if(e!==u&&e.team===u.team&&!e.dead&&!e.st.nanite&&d2(e,u)<n.r){
    fx(M,{t:'beam',a:[r2(u.x),1.2,r2(u.z)],b:[r2(e.x),1.2,r2(e.z)],c:0x7dff9a,w:.05,d:.3});infect(M,e,n.src,{dmg:n.dmg,hits:Math.ceil(n.hits/2),r:n.r,rot:n.rot})}
  if(u.st.nanite===n&&n.hits<=0)u.st.nanite=null;
}
// Taktické akce on T: a universal action per hero with its own cooldown
function tactical(M,u,pt){
  if(u.kind!=='hero'||u.dead||u.tcd>0||M.state!=='play')return false;
  const T=TACTICS[u.tactic];if(!T||u.st.stun>0&&u.tactic!=='decon')return false;
  const s=u.st;
  switch(u.tactic){
    case 'dodge':{if(u.dash)return false;let dx=u.vx,dz=u.vz,l=Math.hypot(dx,dz);if(l<.5){dx=Math.sin(u.face);dz=Math.cos(u.face);l=1}
      s.inv=Math.max(s.inv,.4);u.dash={dx:dx/l,dz:dz/l,spd:32,t:6/32};fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1,c:0x9fd8ff,n:18,s:4,u:1,l:.4});break}
    case 'decon':s.nanite=null;s.bleed=null;s.burn=null;s.poison=null;s.shock=null;s.slow=0;s.silence=0;s.stun=0;s.decon=4;fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0x7dff9a,r:1.8,d:.6});fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Dekontaminace',c:'info'});break;
    case 'overload':u.energy=Math.min(100,u.energy+45);fx(M,{t:'ring',x:r2(u.x),z:r2(u.z),c:0x6acbff,a:.4,b:3,d:.4});fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'+45 energie',c:'info'});break;
    case 'beacon':{const p=clampReach(M,u,pt,16);fx(M,{t:'emp',x:r2(p.x),z:r2(p.z),r:6});let n=0;
      for(const e of M.units)if(e.team!==u.team&&!e.dead&&d2(e,p)<6+e.radius){e.vuln=Math.max(e.vuln||0,M.time+4);e.st.marked=4;e.st.cloak=0;n++}
      if(!n)fx(M,{t:'txt',x:r2(p.x),z:r2(p.z),s:'Nikdo',c:'info'});break}
    case 'barrier':addShield(u,u.maxHp*.22,null);fx(M,{t:'dome',x:r2(u.x),z:r2(u.z),c:0x9fd8ff,r:1.7,d:.8});break;
  }
  u.tcd=T.cd;fx(M,{t:'atk',i:u.id,s:4});return true;
}
// milestone effects that trigger on a successful use (the ultimate has stronger versions)
function masteryAfter(M,u,i,br){
  const ult=i===3;
  if(br[1]===0)addShield(u,u.maxHp*(ult?.08:.04),null);
  if(br[1]===1){const k=ult?1.2:1.15;u.st.hasteK=u.st.haste>0?Math.max(u.st.hasteK||1,k):k;u.st.haste=Math.max(u.st.haste||0,ult?3:2)}
  if(br[2]===0)heal(M,u,u.maxHp*(ult?.06:.03),null,true);
  if(br[2]===1)u.energy=Math.min(100,u.energy+(ult?20:5));
  if(ult&&br[3]===0)u.ult=25;
  if(ult&&br[3]===1)u.cds=u.cds.map(c=>Math.max(0,c-2));
  if(!ult&&br[3]===1)u.mfocus={t:M.time+3,i};
  // ranks 30–100 (branch index 4–11); timed buffs keep the stronger of two at once
  const buff=(k,t,v)=>{if(!(u[k+'T']>M.time)||(u[k+'K']||0)<=v){u[k+'K']=v}u[k+'T']=Math.max(u[k+'T']||0,M.time+t)};
  const cleanse=all=>{const s=u.st;s.slow=0;s.bleed=null;s.burn=null;s.poison=null;s.shock=null;if(all){s.stun=0;s.silence=0;s.nanite=null}};
  const haste=(k,t)=>{u.st.hasteK=u.st.haste>0?Math.max(u.st.hasteK||1,k):k;u.st.haste=Math.max(u.st.haste||0,t)};
  if(ult){
    if(br[5]===0)addShield(u,u.maxHp*.12,null);
    if(br[5]===1)heal(M,u,u.maxHp*.1,null,true);
    if(br[6]===0)buff('emp',5,.12);
    if(br[6]===1)buff('dr',4,.2);
    if(br[7]===1)for(const a of friends(M,u))if(a!==u&&!a.dead&&a.kind==='hero'&&d2(a,u)<8)addShield(a,a.maxHp*.06,u);
    if(br[8]===0)u.energy=Math.min(100,u.energy+30);
    if(br[8]===1)u.cds=u.cds.map(c=>Math.max(0,c-3));
    if(br[9]===0)u.ult=Math.max(u.ult,35);
    if(br[9]===1){haste(1.25,4);u.st.slow=0}
    if(br[10]===0)buff('ls',5,.12);
    if(br[10]===1)cleanse(true);
    if(br[11]===0)buff('emp',5,.1);
  }else{
    if(br[4]===0)buff('emp',3,.08);
    if(br[5]===0)buff('dr',3,.12);
    if(br[6]===1)u.ult=Math.min(100,u.ult+4);
    if(br[7]===0)buff('ls',3,.08);
    if(br[7]===1)cleanse(false);
    if(br[8]===0)addShield(u,u.maxHp*.06,null);
    if(br[8]===1)heal(M,u,u.maxHp*.04,null,true);
    if(br[9]===0)u.cds=u.cds.map((c,j)=>j===i?c:Math.max(0,c-1));
    if(br[9]===1)u.energy=Math.min(100,u.energy+8);
    if(br[10]===0)u.exT=M.time+3;
    if(br[10]===1)haste(1.2,3);
  }
}
// ---------- evade (Space) ----------
// dir: where the player is moving; without movement the hero evades the way it faces
function evade(M,u,dir){
  if(u.kind!=='hero'||u.dead||(u.ecd||0)>0||u.dash||u.st.stun>0||M.state!=='play')return false;
  const E=EVADES[u.clsKey];if(!E)return false;
  let dx=dir?.x||0,dz=dir?.z||0,l=Math.hypot(dx,dz);if(l<.3){dx=Math.sin(u.face);dz=Math.cos(u.face);l=1}dx/=l;dz/=l;
  const s=u.st,at={x:r2(u.x),z:r2(u.z)};
  switch(u.clsKey){
    case 'striker':s.inv=Math.max(s.inv,.3);u.dash={dx,dz,spd:30,t:6.5/30,after:.1};fx(M,{t:'burst',...at,y:.6,c:0xffd27a,n:16,s:4,u:1,l:.35});break;
    case 'guardian':s.bulwark=Math.max(s.bulwark,.8);u.dash={dx,dz,spd:22,t:4.5/22,after:.1,hits:{r:1.7,dmg:atk(M,u)*.6,kb:2.5,set:new Set()}};
      fx(M,{t:'dome',...at,c:0x5dffa8,r:1.4,d:.4});break;
    case 'technician':s.inv=Math.max(s.inv,.15);fx(M,{t:'burst',...at,y:1,c:0x6acbff,n:22,s:3,u:2,l:.4});
      u.dash={dx,dz,spd:80,t:7/80,after:0,end:()=>fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1,c:0x6acbff,n:26,s:4,u:2,l:.45})};break;
    case 'pyro':s.inv=Math.max(s.inv,.25);fireZone(M,u,{x:u.x,z:u.z},2.2,2,.25);u.dash={dx,dz,spd:28,t:5.5/28,after:.1};break;
    case 'hook':s.inv=Math.max(s.inv,.25);u.dash={dx,dz,spd:30,t:6/30,after:.1,hits:{r:1.5,dmg:atk(M,u)*.5,kb:0,set:new Set()}};
      fx(M,{t:'burst',...at,y:.6,c:0xd4ff4f,n:16,s:4,u:1,l:.35});break;
    case 'cryo':s.inv=Math.max(s.inv,.25);for(const e of near(foes(M,u),u,3))chill(e,1.5);
      fx(M,{t:'ring',...at,c:0xc3b5ff,a:.4,b:3,d:.4});fx(M,{t:'burst',...at,y:.4,c:0xe9f8ff,n:20,s:3,u:1,l:.5});u.dash={dx,dz,spd:30,t:6/30,after:.1};break;
  }
  u.face=Math.atan2(dx,dz);u.ecd=E.cd;fx(M,{t:'atk',i:u.id,s:5});return true;
}
// ---------- sekundární útok (right mouse button) ----------
function secondary(M,u,pt){
  if(u.kind!=='hero'||u.dead||(u.scd||0)>0||u.dash||u.st.stun>0||u.st.silence>0||M.state!=='play')return false;
  if(u.ball&&M.ball?.carrier===u.id)return throwBall(M,u,pt);
  const D=SECONDARY[u.clsKey];if(!D)return false;
  const dir=aimDir(u,pt),lag=u.ctrl==='human'?u.lag:0,C=u.C.color,mul=u.dmgScale;
  // a cone in front of the hero: every reachable enemy within R and the angle, not behind a pillar
  const cone=(R,dot,fn)=>{for(const e of foes(M,u)){const q=posAt(M,e,lag),dx=q.x-u.x,dz=q.z-u.z,d=Math.hypot(dx,dz);
    if(d<R+e.radius&&(dx*dir.x+dz*dir.z)/(d||1)>dot&&!blocked(M.map,u,q))fn(e,dx/(d||1),dz/(d||1))}};
  switch(u.clsKey){
    case 'striker':shoot(M,u,dir,{dmg:atk(M,u)*1.1,speed:55,range:26,color:0xffe9a8,size:1.5,pierce:true});break;
    case 'guardian':fx(M,{t:'arc',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0x5dffa8,r:3.5});addShield(u,20,u);
      cone(3.5,.45,(e,nx,nz)=>{damage(M,e,atk(M,u)*1.1,u,{color:0x5dffa8});e.st.slow=Math.max(e.st.slow,1);
        shove(M,e,nx,nz,3.5)});break;
    case 'technician':shoot(M,u,dir,{dmg:tech(M,u)*1.1*mul,speed:42,range:18,color:0x9fe8ff,size:1.3,onHit:(e,s)=>{
      heal(M,s,tech(M,s)*1.1*.5,s);if(e.kind==='hero'&&!e.dead){const take=Math.min(20,e.energy);e.energy-=take;s.energy=Math.min(100,s.energy+take);if(take)fx(M,{t:'txt',x:r2(s.x),z:r2(s.z),s:'+'+Math.round(take)+' energie',c:'info'})}}});break;
    case 'pyro':fx(M,{t:'arc',x:r2(u.x),z:r2(u.z),f:r2(u.face),c:0xff6a1a,r:5});
      for(let k=1;k<=3;k++)fx(M,{t:'burst',x:r2(u.x+dir.x*k*1.6),z:r2(u.z+dir.z*k*1.6),y:1,c:k%2?0xff6a1a:0xffd27a,n:10,s:3,u:2,l:.4});
      cone(5.5,.6,e=>{damage(M,e,tech(M,u)*.95,u,{color:0xff6a1a});burn(e,u,{dps:10,t:2})});break;
    case 'cryo':shoot(M,u,dir,{dmg:tech(M,u)*.6*mul,speed:40,range:20,color:0xe9f8ff,size:1.4,onHit:(e,s)=>{
      if(!e.dead)chill(e,1.5)}});break;
    case 'hook':shoot(M,u,dir,{dmg:atk(M,u)*.8*mul,speed:46,range:9,color:0xd4ff4f,size:1.3,onHit:(e,s)=>{if(e.dead)return;chainFx(M,s,e,.05);pullTo(M,e,s,.8,3);hookMark(M,e,s)}});break;
  }
  u.scd=D.cd*(1-Math.min(40,m(u,'cdr'))/100);fx(M,{t:'atk',i:u.id,s:6});return true;
}
export function cast(M,u,i,pt){
  if(i===4)return tactical(M,u,pt||{x:u.aimX,z:u.aimZ});
  if(i===5)return evade(M,u,pt);
  if(i===6)return secondary(M,u,pt);
  if(u.kind!=='hero'||u.dead||u.st.stun>0||u.st.silence>0||u.dash||M.state!=='play')return false;
  let s=null,id=null;
  if(i!==3)id=u.prof.skills[i];
  // mastery of this ability: cheaper and faster with rank, plus the chosen milestone branches
  // the per-rank bonus counts up to MASTERY.bonusCap; higher ranks add power only through their milestones
  const mk=masteryKey(u.clsKey,i===3?'ult':id),ms=u.mast?.[mk],mr=Math.min(ms?.r||0,MASTERY.bonusCap),br=ms?.b||[];
  const focus=u.mfocus&&u.mfocus.t>M.time&&u.mfocus.i!==i;
  const costMul=Math.max(.5,1-mr*MASTERY.perRank-(br[0]===0?.1:0)-(focus?.2:0)-(br[5]===1?.1:0)-(br[11]===0?.1:0))*(u.pass.has('overcharge')?.9:1);
  if(i===3){if(u.ult<100)return false}
  else{s=skillDef(u.clsKey,id);if(!s||u.cds[i]>0)return false;
    if(u.energy<s.cost*costMul)return false}
  const P=pt||{x:u.aimX,z:u.aimZ};
  const pm=u.prof.mod===id,pa=pm&&u.prof.proto!=='b',pb=pm&&u.prof.proto==='b';
  const res=i===3?SK[u.clsKey][3](M,u,P):id[0]==='c'&&id.length===2?SK[u.clsKey][+id[1]](M,u,P):SKP[id](M,u,P,u.prof.branch===id?1.15:1,pa,pb);
  if(res===false)return false;
  if(i===3)u.ult=0;
  else{
    // sada Ozvěnový mág (3 kusy): every fourth ability is free
    const free=u.uniq.has('setEcho')&&(u.echoN=(u.echoN||0)+1)%4===0;if(free)fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Ozvěna · zdarma',c:'info'});
    if(!free)u.energy-=s.cost*costMul;
    let cd=s.cd*(1-Math.min(45,m(u,'cdr'))/100)*(u.st.relic>0&&u.clsKey==='technician'?.7:u.st.relic>0&&u.clsKey==='cryo'?.8:u.st.relic>0&&u.clsKey==='hook'&&(id==='c0'||id==='c2')?.6:1)*(u.prof.branch===id?.85:1);
    if(id==='c1'&&u.clsKey==='technician'&&m(u,'restoreCd'))cd=Math.max(2,cd-4);
    if(id==='c2'&&u.clsKey==='pyro'&&m(u,'blinkCd'))cd=Math.max(2,cd-3);
    if(id==='feint'&&pa)cd=Math.max(2,cd-4);
    if(id==='rend'&&pb)cd=Math.max(2,cd-2);
    if(u.uniq.has('mirror')&&Math.random()<.25){cd=0;fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Zrcadlení',c:'info'})}
    cd*=Math.max(.4,1-mr*MASTERY.perRank-(br[0]===1?.08:0)-(br[4]===1?.08:0)-(br[11]===0?.1:0));
    const echo=(br[3]===0?.15:0)+(br[6]===0?.1:0);
    if(echo&&cd>0&&Math.random()<echo){cd=0;fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Ozvěna',c:'info'})}
    // Legenda: every 4th use of this ability skips its cooldown
    if(br[11]===1){u.mleg??={};u.mleg[mk]=(u.mleg[mk]||0)+1;if(u.mleg[mk]%4===0&&cd>0){cd=0;fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Legenda',c:'info'})}}
    u.cds[i]=cd}
  masteryAfter(M,u,i,br);
  if(mk&&u.ctrl==='human')u.mcount[mk]=(u.mcount[mk]||0)+1;
  if(u.pass.has('shadowstep')&&!(u.st.haste>0&&u.st.hasteK>1.2)){u.st.haste=2;u.st.hasteK=1.2}
  fx(M,{t:'atk',i:u.id,s:i});return true;
}

// ---------- movement (also used by the client for prediction) ----------
export function collide(u,map){
  for(const [x,z,r] of map.pillars){const dx=u.x-x,dz=u.z-z,d=Math.hypot(dx,dz),mn=r+u.radius;if(d<mn){const k=(mn-d)/(d||1);u.x+=dx*k;u.z+=dz*k;if(u.dash)u.dash.t=Math.min(u.dash.t,.02)}}
  const l=Math.hypot(u.x,u.z),lim=map.r-u.radius;if(l>lim){u.x*=lim/l;u.z*=lim/l}
  if(map.levels)levelCollide(u,map);
}
// Heights: a step up of more than LEVEL_STEP since the last position is a cliff, so the unit slides along it or stays;
// a step down is a drop, remembered in fallH for the simulation (landing, being thrown off). A jump pad flight skips it.
function levelCollide(u,map){
  let h=heightAt(map,u.x,u.z);
  if(u.lx==null||u.dash?.jump){u.lx=u.x;u.lz=u.z;u.lh=h;return}
  if(h>u.lh+LEVEL_STEP){
    if(heightAt(map,u.x,u.lz)<=u.lh+LEVEL_STEP)u.z=u.lz;else if(heightAt(map,u.lx,u.z)<=u.lh+LEVEL_STEP)u.x=u.lx;else{u.x=u.lx;u.z=u.lz}
    if(u.dash)u.dash.t=Math.min(u.dash.t,.02);h=heightAt(map,u.x,u.z)}
  if(h<u.lh-LEVEL_STEP)u.fallH=Math.max(u.fallH||0,u.lh-h);
  u.lx=u.x;u.lz=u.z;u.lh=h;
}
export function walk(u,mx,mz,dt,frozen,map){
  const sp=u.st.stun>0||frozen?0:speedOf(u),px=u.px||0,pz=u.pz||0,push=Math.hypot(px,pz),[rate,acc]=legs(u,!sp||!mx&&!mz);
  // the legs change the speed with a limited force; while a push slides the unit, they hardly hold
  let k=(1-Math.exp(-dt*rate))*(push>2?.4:1),ax=(mx*sp-u.vx)*k,az=(mz*sp-u.vz)*k;const a=Math.hypot(ax,az);if(a>acc*dt){k=acc*dt/a;ax*=k;az*=k}
  u.vx+=ax;u.vz+=az;let x=u.x+u.vx*dt,z=u.z+u.vz*dt;
  if(push>0){const left=Math.max(0,push-(u.C?.hover?WEIGHT.hoverFric:WEIGHT.fric)*dt),s=(push+left)/2*dt/push;x+=px*s;z+=pz*s;u.px=px*left/push;u.pz=pz*left/push}
  u.x=x;u.z=z;collide(u,map);
  // a wall takes away the speed that goes into it, a pushed unit bounces off it a little
  const nx=u.x-x,nz=u.z-z,l=Math.hypot(nx,nz);if(l<1e-4)return;
  const vn=(u.vx*nx+u.vz*nz)/l;if(vn<0){u.vx-=vn*nx/l;u.vz-=vn*nz/l}
  if(push>0){const pn=(u.px*nx+u.pz*nz)/l;if(pn<0){u.px-=1.3*pn*nx/l;u.pz-=1.3*pn*nz/l;u.thud=Math.max(u.thud||0,-pn)}}
}
function moveUnit(M,u,mx,mz,dt){
  // the last step covers only the time left, so a dash goes exactly its length
  if(u.dash){u.px=u.pz=0;const D=u.dash,st=Math.min(dt,Math.max(0,D.t));u.x+=D.dx*D.spd*st;u.z+=D.dz*D.spd*st;D.t-=dt;collide(u,M.map);u.vx=D.dx*D.spd;u.vz=D.dz*D.spd;
    if(D.hits)for(const e of foes(M,u))if(!D.hits.set.has(e)&&d2(e,u)<D.hits.r+e.radius){D.hits.set.add(e);damage(M,e,D.hits.dmg,u,{color:u.C.color});
      if(D.hits.kb)shoveFrom(M,e,u,D.hits.kb)}
    if(D.t<=0){u.dash=null;const k=(D.after??.2)*clamp(Math.sqrt(massOf(u)/WEIGHT.ref),.8,1.8);u.vx*=k;u.vz*=k;D.end&&D.end()}return}
  walk(u,mx,mz,dt,M.state==='countdown',M.map);
  if(Math.hypot(u.px||0,u.pz||0)>2)u.kbT=M.time;
  if(u.thud){if(u.thud>6)fx(M,{t:'thud',x:r2(u.x),z:r2(u.z),g:u.id,p:Math.round(u.thud)});u.thud=0}
}
// ---------- teleport gates ----------
// Maps with portals have pairs of gates: a hero, drone or crusher stepping into one comes out of the other, a few metres
// further in the direction it was going, and cannot use a gate again for a moment. Bosses are too big for them.
export const PORTAL={r:1.3,cd:3,exit:2.6};
function updPortals(M,dt){
  units:for(const u of M.units){
    if(u.tpCd>0){u.tpCd-=dt;continue}
    if(u.dead||u.kind==='boss'||u.dash)continue;
    for(const pair of M.map.portals)for(let e=0;e<2;e++){const a=pair[e],b=pair[1-e];if(d2(u,a)>=PORTAL.r)continue;
      // keep going the way the unit moved; a unit standing still is sent towards the middle of the map
      let dx=u.vx,dz=u.vz,l=Math.hypot(dx,dz);if(l<1){dx=-b.x;dz=-b.z;l=Math.hypot(dx,dz)||1}
      const x0=u.x,z0=u.z;u.x=b.x+dx/l*PORTAL.exit;u.z=b.z+dz/l*PORTAL.exit;collide(u,M.map);
      u.tpCd=PORTAL.cd;if(u.ai)u.ai.nav=null;
      fx(M,{t:'tp',g:u.id,x0:r2(x0),z0:r2(z0),x:r2(u.x),z:r2(u.z)});continue units}
  }
}
// ---------- levels: drops, jump pads, the summit ----------
function updLevels(M,dt){
  const map=M.map;
  for(const u of M.units){
    if(u.fallH){const f=u.fallH;u.fallH=0;
      if(!u.dead&&u.kind!=='boss'){fx(M,{t:'land',x:r2(u.x),z:r2(u.z),g:u.id});
        // thrown off by an enemy: slowed on landing; a jump from the summit down to the ground hits whoever is below
        if(M.time-(u.kbT??-9)<.6){u.st.slow=Math.max(u.st.slow,1.2);fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Shozen',c:'info'})}
        else if(f>=5&&u.kind==='hero'&&M.state==='play'){fx(M,{t:'blast',x:r2(u.x),z:r2(u.z),r:2.8,c:u.C.color});
          for(const e of near(foes(M,u),u,2.8)){damage(M,e,pw(M,u)*.6,u,{color:u.C.color});e.st.slow=Math.max(e.st.slow,.8)}}}}
    // jump pads: whoever steps on one (not mid-dash, not stunned) flies up to its landing spot
    if(u.dead||u.dash||u.kind==='boss'||u.st.stun>0||(u.padT||0)>M.time)continue;
    for(const P of map.pads||[])if(Math.hypot(u.x-P.x,u.z-P.z)<P.r){const dx=P.to.x-u.x,dz=P.to.z-u.z,l=Math.hypot(dx,dz)||1;
      u.dash={dx:dx/l,dz:dz/l,spd:16,t:l/16,jump:true,after:.1};u.padT=M.time+1.2;if(u.ai)u.ai.nav=null;
      fx(M,{t:'jump',g:u.id,x:P.x,z:P.z});break}
  }
  // Přetížení vrcholu: standing on the summit charges the ultimate; every PEAK.every seconds a warned discharge
  // hurts everyone up there and throws them off
  const pk=map.levels.find(L=>L.peak);if(!pk||M.state!=='play')return;
  for(const u of M.units)if(u.kind==='hero'&&!u.dead&&onPeak(map,u))u.ult=Math.min(100,u.ult+PEAK.ult*dt*(1+m(u,'ult')/100));
  M.peakT=(M.peakT??PEAK.every)-dt;
  if(M.peakT>0)return;
  M.peakT=PEAK.every;const [cx,cz,R]=pk.c;
  fx(M,{t:'txt',x:cx,z:cz,s:'Přetížení!',c:'info'});
  tele(M,{x:cx,z:cz,r:R+.3,sh:'c'},PEAK.warn,()=>{if(M.state!=='play')return;fx(M,{t:'emp',x:cx,z:cz,r:R+1.5});
    for(const u of M.units){if(u.dead||u.kind==='boss'||!onPeak(map,u))continue;damage(M,u,u.maxHp*PEAK.dmg,null,{color:0x5dffd8});if(u.dead)continue;
      let dx=u.x-cx,dz=u.z-cz,l=Math.hypot(dx,dz);if(l<.3){const a=Math.random()*Math.PI*2;dx=Math.cos(a);dz=Math.sin(a);l=1}
      u.dash={dx:dx/l,dz:dz/l,spd:18,t:Math.max(.12,(R+2-Math.hypot(u.x-cx,u.z-cz))/18),after:.2};u.kbT=M.time}});
}
// Bouřková elektrárna: warned lightning strikes (see STORM in data.js); bots already step out of warned circles
function updStorm(M,dt){
  if(M.state!=='play')return;
  M.stormT=(M.stormT??STORM.start)-dt;if(M.stormT>0)return;M.stormT=STORM.every;
  const map=M.map,R=map.r,heroes=M.units.filter(u=>u.kind==='hero'&&!u.dead),spots=[];
  for(let i=0;i<STORM.n;i++)for(let k=0;k<10;k++){
    const u=i<2&&heroes.length?heroes[Math.floor(Math.random()*heroes.length)]:null,a=Math.random()*Math.PI*2,d=u?Math.random()*3:Math.sqrt(Math.random())*(R-4);
    const x=(u?u.x:0)+Math.cos(a)*d,z=(u?u.z:0)+Math.sin(a)*d;
    if(Math.hypot(x,z)>R-2||map.bases.some(b=>Math.hypot(x-b.x,z-b.z)<STORM.r+5)||spots.some(s=>Math.hypot(x-s.x,z-s.z)<STORM.r*1.6))continue;
    spots.push({x:r2(x),z:r2(z)});break}
  for(const {x,z} of spots)tele(M,{x,z,r:STORM.r,sh:'c'},STORM.warn,()=>{if(M.state!=='play')return;
    fx(M,{t:'bolt',a:[r2(x+rnd(-1.5,1.5)),16,r2(z+rnd(-1.5,1.5))],b:[x,0,z],c:0xffe27a});fx(M,{t:'blast',x,z,r:STORM.r,c:0xffe27a});
    for(const u of M.units){if(u.dead||u.kind==='boss'||Math.hypot(u.x-x,u.z-z)>STORM.r+u.radius*.5)continue;
      damage(M,u,u.maxHp*STORM.dmg,null,{color:0xffe27a});if(u.dead)continue;u.st.slow=Math.max(u.st.slow,STORM.slow);
      if(u.kind==='hero'){u.ult=Math.min(100,u.ult+STORM.ult);fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Nabito!',c:'info'})}}});
}
function separate(M){
  const U=M.units;
  for(let i=0;i<U.length;i++)for(let j=i+1;j<U.length;j++){const a=U[i],b=U[j];if(a.dead||b.dead)continue;
    const dx=b.x-a.x,dz=b.z-a.z,d=Math.hypot(dx,dz),mn=a.radius+b.radius;if(d<mn&&d>0){
      // the lighter one gives way, and both trade speed: a runner who bumps into a heavy one stops, a unit thrown at another passes the push on
      const ma=fixed(a)?1e6:massOf(a),mb=fixed(b)?1e6:massOf(b),wa=mb/(ma+mb),wb=1-wa,nx=dx/d,nz=dz/d,k=mn-d;a.x-=nx*k*wa;a.z-=nz*k*wa;b.x+=nx*k*wb;b.z+=nz*k*wb;
      const pc=((a.px||0)-(b.px||0))*nx+((a.pz||0)-(b.pz||0))*nz;
      if(pc>3){const J=1.2*pc;a.px=(a.px||0)-J*wa*nx;a.pz=(a.pz||0)-J*wa*nz;b.px=(b.px||0)+J*wb*nx;b.pz=(b.pz||0)+J*wb*nz;if(pc>9)fx(M,{t:'thud',x:r2(a.x+nx*a.radius),z:r2(a.z+nz*a.radius),g:a.id,p:Math.round(pc*.7)})}
      if(a.dash||b.dash)continue;const vc=(a.vx-b.vx)*nx+(a.vz-b.vz)*nz;
      if(vc>1){const J=.7*vc;a.vx-=J*wa*nx;a.vz-=J*wa*nz;b.vx+=J*wb*nx;b.vz+=J*wb*nz}}}
}
// shared steering: push away from pillars and hazards ahead
// ---------- navigation ----------
// A 2 m grid of free cells per map (built once). When the straight way to a goal is blocked, a bot follows a
// breadth-first path and heads for the farthest path cell it can see, so it finds its way through walls and mazes.
const NAV_CELL=2,navCache={},NAV_DIRS=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function navGrid(map){
  const key=map.name;if(navCache[key])return navCache[key];
  const R=map.r,n=Math.ceil(2*R/NAV_CELL)+1,free=new Uint8Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){const x=-R+i*NAV_CELL,z=-R+j*NAV_CELL;
    free[j*n+i]=Math.hypot(x,z)<R-1&&!map.pillars.some(([px,pz,r])=>Math.hypot(x-px,z-pz)<r+1.1)&&!map.hazards.some(h=>Math.hypot(x-h.x,z-h.z)<h.r+.8)?1:0}
  // maps with levels: the height of every cell (a step to a neighbour may not climb a cliff) and the jump pads,
  // whose cell leads only to the cell they throw you to
  let hgt=null,edge=null;const pad=new Map();
  if(map.levels){hgt=new Float32Array(n*n);edge=new Uint8Array(n*n);
    for(let j=0;j<n;j++)for(let i=0;i<n;i++)hgt[j*n+i]=heightAt(map,-R+i*NAV_CELL,-R+j*NAV_CELL);
    // which of the 8 neighbours can be walked to in a straight line (no cliff on the way up, e.g. a ramp's side)
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){if(!free[j*n+i])continue;const a={x:-R+i*NAV_CELL,z:-R+j*NAV_CELL};
      NAV_DIRS.forEach(([di,dj],d)=>{const b={x:a.x+di*NAV_CELL,z:a.z+dj*NAV_CELL};if(!walkBlocked({pillars:[],levels:map.levels,ramps:map.ramps},a,b))edge[j*n+i]|=1<<d})}
    const cell=p=>clamp(Math.round((p.z+R)/NAV_CELL),0,n-1)*n+clamp(Math.round((p.x+R)/NAV_CELL),0,n-1);
    for(const P of map.pads||[])pad.set(cell(P),cell(P.to))}
  return navCache[key]={n,R,free,hgt,edge,pad,map};
}
function navCell(N,p){let i=Math.round((p.x+N.R)/NAV_CELL),j=Math.round((p.z+N.R)/NAV_CELL);i=clamp(i,0,N.n-1);j=clamp(j,0,N.n-1);
  // with levels the cell must also be on the point's level (a unit at a terrace edge is not on the ground below)
  const hp=N.hgt?heightAt(N.map,p.x,p.z):0,ok=k=>N.free[k]&&(!N.hgt||Math.abs(N.hgt[k]-hp)<1.3);
  if(ok(j*N.n+i))return j*N.n+i;
  // a point inside a wall: the nearest free cell around it
  for(let r=1;r<4;r++)for(let dj=-r;dj<=r;dj++)for(let di=-r;di<=r;di++){const a=i+di,b=j+dj;if(a>=0&&b>=0&&a<N.n&&b<N.n&&ok(b*N.n+a))return b*N.n+a}
  return j*N.n+i}
function navPath(M,from,to){
  const N=navGrid(M.map),s=navCell(N,from),g=navCell(N,to);if(s===g)return null;
  const prev=new Int32Array(N.n*N.n).fill(-1);prev[s]=s;const q=[s];let found=false;
  for(let h=0;h<q.length;h++){const c=q[h];if(c===g){found=true;break}const ci=c%N.n,cj=(c/N.n)|0;
    if(N.pad.has(c)){const k=N.pad.get(c);if(prev[k]===-1){prev[k]=c;q.push(k)}continue}
    for(let d=0;d<8;d++){const [di,dj]=NAV_DIRS[d],a=ci+di,b=cj+dj;if(a<0||b<0||a>=N.n||b>=N.n)continue;const k=b*N.n+a;
      if(prev[k]!==-1||!N.free[k])continue;if(di&&dj&&(!N.free[cj*N.n+a]||!N.free[b*N.n+ci]))continue;
      if(N.edge&&!(N.edge[c]&1<<d))continue;prev[k]=c;q.push(k)}}
  if(!found)return null;
  const path=[];for(let c=g;c!==s;c=prev[c])path.push({x:-N.R+(c%N.n)*NAV_CELL,z:-N.R+((c/N.n)|0)*NAV_CELL});return path.reverse();
}
// where to walk now on the way to goal: the goal itself when it is in sight, otherwise a waypoint on the path
function navNext(M,u,goal){
  // with levels the goal also has to be on this unit's level or below (the way up is along the path)
  const lvOk=p=>!M.map.levels||heightAt(M.map,p.x,p.z)<=heightAt(M.map,u.x,u.z)+LEVEL_STEP;
  if(lvOk(goal)&&!walkBlocked(M.map,u,goal,.8))return goal;
  const P=u.ai.nav;
  if(!P||M.time>P.at+.6||Math.hypot(P.gx-goal.x,P.gz-goal.z)>3){u.ai.nav={at:M.time,gx:goal.x,gz:goal.z,path:navPath(M,u,goal)}}
  const path=u.ai.nav.path;if(!path||!path.length)return goal;
  // nothing on the path in a straight line (pressed against a ramp's side wall): back to the middle of the own cell first
  let best=null;for(let i=Math.min(path.length-1,14);i>=0;i--){if(!walkBlocked(M.map,u,path[i],.8)){best=path[i];break}}
  if(!best){const N=navGrid(M.map),c=navCell(N,u);best=M.map.levels?{x:-N.R+(c%N.n)*NAV_CELL,z:-N.R+((c/N.n)|0)*NAV_CELL}:path[0];if(Math.hypot(best.x-u.x,best.z-u.z)<.4)best=path[0]}
  return best;
}
function steer(M,u,wx,wz){
  let wl=Math.hypot(wx,wz);if(wl>0){wx/=wl;wz/=wl}
  const obs=[...M.map.pillars,...M.map.hazards.map(h=>[h.x,h.z,h.r+.6])];
  for(const [x,z,r] of obs){const rx=x-u.x,rz=z-u.z,dist=Math.hypot(rx,rz);if(dist>r+u.radius+3)continue;
    const dot=(rx*wx+rz*wz)/(dist||1),lat=rx*wz-rz*wx;
    if(dot>.2&&Math.abs(lat)<r+u.radius+.5){
      // pick a side once and keep it, otherwise the unit wobbles in front of an obstacle on its path
      const s=Math.abs(lat)>.4?Math.sign(lat):(u.ai.side||(u.ai.side=Math.random()<.5?1:-1));
      const px=s>0?-wz:wz,pz=s>0?wx:-wx,k=1.6*(1-Math.min(1,(dist-r-u.radius)/3)*.5);
      wx+=px*k;wz+=pz*k;wl=Math.hypot(wx,wz)||1;wx/=wl;wz/=wl}}
  if(Math.random()<.01)u.ai.side=0;
  for(const h of M.map.hazards){const d=d2(u,h);if(d<h.r+.5){wx+=(u.x-h.x)/(d||1)*2;wz+=(u.z-h.z)/(d||1)*2}}
  for(const g of M.danger){if(g.own===u)continue;const d=d2(u,g);if(d<g.r+.8){wx+=(u.x-g.x)/(d||1)*3;wz+=(u.z-g.z)/(d||1)*3}}
  // laser bars: step away from a bar that is close
  for(const S of M.map.sweepers||[]){const P=sweepPose(S,M.time),cx=Math.cos(P.a),cz=Math.sin(P.a),dx=u.x-P.x,dz=u.z-P.z;
    if(Math.abs(dx*cx+dz*cz)>S.len+1)continue;const off=-dx*cz+dz*cx;if(Math.abs(off)>SWEEP.w+u.radius+1.6)continue;const sg=Math.sign(off)||1;wx-=cz*sg*2.5;wz+=cx*sg*2.5}
  wl=Math.hypot(wx,wz);if(wl>1){wx/=wl;wz/=wl}
  return[wx,wz];
}

// ---------- status ----------
function updStatus(M,u,dt){
  const s=u.st;
  for(const k of ['stun','slow','silence','cloak','inv','relic','haste','bulwark','decon','marked','frozen'])if(s[k]>0)s[k]=Math.max(0,s[k]-dt);
  if(s.decon>0){s.bleed=null;s.nanite=null;s.burn=null;s.poison=null;s.shock=null}
  if(s.marked>0)s.cloak=0;
  if(s.nanite)updNanite(M,u,s.nanite,dt);
  if(u.ambush>0){u.ambush-=dt;if(s.cloak<=0&&u.ambush>1.5)u.ambush=1.5}
  if(s.bleed){s.bleed.acc+=dt;s.bleed.t-=dt;
    while(s.bleed&&s.bleed.acc>=.5&&!u.dead){s.bleed.acc-=.5;damage(M,u,s.bleed.dps*.5,s.bleed.src,{dot:true,color:0xff3355})}
    if(s.bleed&&s.bleed.t<=0)s.bleed=null}
  tickDot(M,u,'poison',0x9dff5d,dt);tickDot(M,u,'shock',0x9fd8ff,dt);
  if(s.burn){s.burn.acc+=dt;s.burn.t-=dt;
    while(s.burn&&s.burn.acc>=.5&&!u.dead){s.burn.acc-=.5;const b=s.burn;dotTick(M,u,b,b.dps*.5*(b.src&&b.src.st.relic>0&&b.src.clsKey==='pyro'?2:1),0xff6a1a)}
    if(s.burn&&s.burn.t<=0)s.burn=null}
  if(s.tether){const T=s.tether,src=T.src;T.t-=dt;
    if(!src||src.dead||u.dead||T.t<=0||s.decon>0)s.tether=null;
    else if(d2(u,src)>T.r+u.radius){s.tether=null;chainFx(M,src,u,.12);pullTo(M,u,src,1.2);addShield(src,22,src);s.stun=Math.max(s.stun,T.stun);damage(M,u,T.dmg,src,{color:0xd4ff4f});hookMark(M,u,src);
      fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Škubnutí',c:'info'})}
    else{T.fx-=dt;if(T.fx<=0){T.fx=.25;chainFx(M,src,u,.04)}}}
  if(u.dead)return;
  if(s.hot){s.hot.acc+=dt;s.hot.t-=dt;while(s.hot&&s.hot.acc>=.5){s.hot.acc-=.5;heal(M,u,s.hot.hps*.5,s.hot.src)}if(s.hot&&s.hot.t<=0)s.hot=null}
  if(u.shield>0)u.shield=Math.max(0,u.shield-dt*(u.kind==='boss'?0:3));
  for(const h of M.map.hazards)if(d2(u,h)<h.r&&u.kind!=='boss'){s.hazAcc+=dt;while(s.hazAcc>=.5&&!u.dead){s.hazAcc-=.5;damage(M,u,h.dps*.5,null,{dot:true,color:0xff6a1a})}}
  if(u.kind!=='hero')return;
  const echo=s.relic>0&&u.clsKey==='technician';
  u.energy=Math.min(100,u.energy+dt*9*(1+m(u,'regen')/100)*(echo?1.8:1)*(M.emod.has('surge')?1.5:1));u.ult=Math.min(100,u.ult+dt*1.2*(1+m(u,'ult')/100));
  if(u.pass.has('recovery')&&M.time-u.hurtT>4&&u.hp<u.maxHp)u.hp=Math.min(u.maxHp,u.hp+u.maxHp*.015*dt);
  for(let i=0;i<3;i++)if(u.cds[i]>0)u.cds[i]=Math.max(0,u.cds[i]-dt);
  if(u.tcd>0)u.tcd=Math.max(0,u.tcd-dt);if(u.ecd>0)u.ecd=Math.max(0,u.ecd-dt);if(u.scd>0)u.scd=Math.max(0,u.scd-dt);
  if(u.atkCd>0)u.atkCd-=dt;
  if(d2(u,M.map.bases[u.team])<4.2){if(u.hp<u.maxHp)u.hp=Math.min(u.maxHp,u.hp+dt*45);u.energy=Math.min(100,u.energy+dt*25)}
  if(M.D.pvp&&d2(u,M.map.bases[1-u.team])<5){s.fieldAcc+=dt;while(s.fieldAcc>=.5&&!u.dead){s.fieldAcc-=.5;damage(M,u,30,null,{dot:true,color:TEAM_COL[1-u.team]})}}
}

// ---------- hero bots ----------
// Únos relikvie: the carrier runs home; the nearest allies chase an enemy carrier or return a dropped relic;
// one bot per team defends, the others go stealing or escort their own carrier.
function ctfGoal(M,u,t,d){
  const own=flagOf(M,u.team),foe=flagOf(M,1-u.team),mates=heroesOf(M,u.team).filter(x=>!x.dead);
  if(u.carry!=null)return{p:own.home};
  const nearest=p=>mates.slice().sort((a,b)=>d2(a,p)-d2(b,p)).indexOf(u);
  if(own.state==='carried'){const c=M.units.find(x=>x.id===own.carrier);if(c&&nearest(c)<2)return{p:c,target:visibleTo(u,c)?c:null}}
  if(own.state==='dropped'&&nearest(own)===0)return{p:own};
  const role=mates.filter(x=>x.ctrl==='bot').sort((a,b)=>a.id-b.id).indexOf(u);
  if(role===0&&mates.length>1){if(d2(u,own.home)>7&&(!t||d>8))return{p:own.home};return null}
  if(foe.state==='carried'){const c=M.units.find(x=>x.id===foe.carrier);if(c&&c!==u&&(!t||d>8)&&d2(u,c)>4)return{p:c};return null}
  if(!t||d>6||u.hp>u.maxHp*.5)return{p:foe};
  return null;
}
// Ovládnutí: the point a bot should be at. Points that are not ours come first, and also ours with an enemy standing on them. Bots of one team
// spread out: every teammate who is closer to a point makes it less tempting. With everything held they guard, each a different point.
function pointGoal(M,u){
  const mates=heroesOf(M,u.team).filter(x=>!x.dead&&x!==u),sign=u.team?1:-1;let best=null,bs=1e9;
  for(const p of M.points){const D=d2(u,p),foe=M.units.some(e=>e.kind==='hero'&&!e.dead&&e.team!==u.team&&d2(e,p)<p.r);if(p.own===u.team&&Math.sign(p.prog)===sign&&!foe)continue;
    const s=D+mates.filter(x=>d2(x,p)<D).length*9-(foe&&p.own===u.team?5:0);if(s<bs){bs=s;best=p}}
  return best;
}
function pickTarget(u,M){
  let best=null,bs=1e9;
  // every enemy, also one out of reach on a higher level: the bot then goes up after it
  for(const e of M.units){if(e.team===u.team||e.dead||!visibleTo(u,e))continue;const d=d2(u,e);if(d>(M.D.pvp?32:80))continue;
    const s=d+(e.hp/e.maxHp)*8+(blocked(M.map,u,e)?8:0)+(e===u.ai.target?-3:0)+(e.kind==='boss'?4:0)+(e.C.shield?-8:0);if(s<bs){bs=s;best=e}}
  return best;
}
function botSkills(M,u,t,d,aim,seen){
  const k=u.clsKey,hurt=near(friends(M,u).filter(x=>x.kind==='hero'),u,7.5).filter(a=>a.hp<a.maxHp*.6);
  if(k==='striker'){
    if(!t)return;
    if(u.ult>=100&&d<13&&seen){cast(M,u,3,aim);return}
    if(d<7&&seen&&cast(M,u,0,t))return;
    if(d<20&&seen&&cast(M,u,2,aim))return;
    if((u.hp<u.maxHp*.5&&d<10)||(d>12&&d<22&&Math.random()<.2))cast(M,u,1,aim);
  }else if(k==='guardian'){
    const n=near(foes(M,u),u,7).length;
    if(u.ult>=100&&(n>=2||(t&&d<4.5))){cast(M,u,3,u);return}
    if(t&&d>3.5&&d<9&&seen&&cast(M,u,1,t))return;
    if((hurt.length&&hurt.some(a=>a!==u))||u.hp<u.maxHp*.45){if(cast(M,u,2,u))return}
    if(t&&d<5.5&&u.hp<u.maxHp*.85)cast(M,u,0,u);
  }else if(k==='pyro'){
    if(!t)return;
    // Inferno reaches 8.5 m: with allies close one enemy in range is worth it, alone (a duel) only up close
    const n=near(foes(M,u),u,8.5).length;
    if(u.ult>=100&&(n>=2||d<6||(n>=1&&near(friends(M,u).filter(x=>x.kind==='hero'&&x!==u),u,12).length))){cast(M,u,3,u);return}
    if(d<6.5&&seen&&cast(M,u,0,aim))return;
    // the blink closes in on a target out of wave range; when low on health it escapes instead
    const l=d||1;
    if(u.hp<u.maxHp*.3&&d<6){if(cast(M,u,2,{x:u.x-(t.x-u.x)/l*7,z:u.z-(t.z-u.z)/l*7}))return}
    else if(d>8&&d<15&&seen&&u.energy>=55){if(cast(M,u,2,{x:t.x-(t.x-u.x)/l*3,z:t.z-(t.z-u.z)/l*3}))return}
    if(d<14&&cast(M,u,1,aim))return;
  }else if(k==='hook'){
    if(!t)return;
    // Vír řetězů on a group, or to finish a hurt target close by; the hook from mid range pulls the target in
    const n=near(foes(M,u),u,9).length,l=d||1;
    if(u.ult>=100&&(n>=2||(d<6&&t.hp<t.maxHp*.5))){cast(M,u,3,u);return}
    if(d>5.5&&d<16&&seen&&cast(M,u,0,{x:t.x+t.vx*.3,z:t.z+t.vz*.3}))return;
    if(d<6.5&&seen&&t.kind!=='boss'&&!t.st.tether&&cast(M,u,2,t))return;
    if(u.hp<u.maxHp*.3&&d<7){if(cast(M,u,1,{x:u.x-(t.x-u.x)/l*10,z:u.z-(t.z-u.z)/l*10}))return}
    else if(d>5&&d<11&&seen&&u.hp>u.maxHp*.55&&cast(M,u,1,{x:t.x-(t.x-u.x)/l*1.5,z:t.z-(t.z-u.z)/l*1.5}))return;
  }else if(k==='cryo'){
    if(!t)return;
    // Absolutní nula lands after 0.55 s: aim where the target will be; worth it on a group or a hurt target
    const n=near(foes(M,u),t,6).length,ahead={x:t.x+t.vx*.55,z:t.z+t.vz*.55};
    if(u.ult>=100&&d<14&&seen&&(n>=2||t.hp<t.maxHp*.6||d<8)){cast(M,u,3,ahead);return}
    // on a point or at the cart enemies move about in one place: the mine leads them less there, and the shield goes up before the fight, not after it
    const at=o=>M.mode==='control'?M.points.some(p=>d2(o,p)<p.r+1):!!M.cart&&d2(o,M.cart)<CONVOY.r,lead=at(t)?.35:.9;
    if((u.hp<u.maxHp*.55&&d<14)||hurt.some(a=>a!==u)||d<11&&at(u)&&near(friends(M,u).filter(x=>x.kind==='hero'&&x!==u),u,8).length){if(cast(M,u,1,u))return}
    if(d<7.5&&seen&&cast(M,u,0,aim))return;
    if(d<14&&seen&&cast(M,u,2,{x:t.x+t.vx*lead,z:t.z+t.vz*lead}))return;
  }else{
    if(hurt.length&&cast(M,u,1,u))return;
    // Obnova speeds up a relic carrier (own or a mate within reach) on its way home or to the goal
    if((u.carry!=null||u.ball||near(friends(M,u).filter(x=>x.kind==='hero'&&(x.carry!=null||x.ball)),u,7).length)&&cast(M,u,1,u))return;
    if(u.st.bleed&&cast(M,u,1,u))return;
    if(!t)return;
    if(u.ult>=100&&d<14){cast(M,u,3,aim);return}
    if(d<12.5&&cast(M,u,2,t))return;
    if(d<15)cast(M,u,0,t);
  }
}
function botUpdate(M,u,dt){
  const ai=u.ai,diff=M.diff;ai.think-=dt;ai.strafeT-=dt;
  if(ai.strafeT<=0){ai.strafe=Math.random()<.5?-1:1;ai.strafeT=rnd(.8,2.4)}
  let thinkNow=false;
  // a fresh team ping from a human ally: go there, or go after the marked enemy
  const ping=M.pings?.find(q=>q.team===u.team&&q.until>M.time&&q.src!==u.id);
  if(ai.think<=0){ai.think=diff.react*rnd(.6,1.4);ai.target=pickTarget(u,M);ai.err={x:rnd(-1,1)*diff.err,z:rnd(-1,1)*diff.err};thinkNow=true;
    if(ping?.tg){const e=M.units.find(x=>x.id===ping.tg);if(e&&!e.dead&&visibleTo(u,e)&&d2(u,e)<40)ai.target=e}}
  const t=ai.target&&!ai.target.dead&&visibleTo(u,ai.target)?ai.target:null;
  const d=t?d2(u,t):99,seen=t?!blocked(M.map,u,t,.2):false;
  if(u.hp<u.maxHp*.3)ai.retreat=true;if(ai.retreat&&u.hp>u.maxHp*.85)ai.retreat=false;
  let wx=0,wz=0,goal=null,hold=null;const center={x:0,z:0};
  if(ai.retreat)goal=M.map.bases[u.team];
  else if(M.relic.state==='up'){const mine=friends(M,u).filter(x=>x.kind==='hero').sort((a,b)=>d2(a,center)-d2(b,center))[0];if(mine===u&&(!t||d2(u,center)<16))goal=center}
  else if(M.mode==='control'){
    const want=pointGoal(M,u),p=want||M.points[(u.id+Math.floor(M.time/20))%M.points.length],D=d2(u,p);
    // a wanted point near by is worth more than a chase: walk onto it and fight from there
    if(!t||d>12||want&&D<18&&D>p.r-1&&d>(u.C.pref<6?4:6)){if(D>2.5)goal=p}
    // a shooter gives way to an enemy who got too close, a melee hero stays
    if(want&&D<p.r+.5&&(u.C.pref<6||d>5.5))hold=p;
  }
  // Konvoj: stay with the cart, spread a little behind it on the own side; a fight far from it is left
  // ranged heroes hold the cart and shoot from it; melee ones may step out after an enemy close by
  else if(M.cart&&(!t||d>6||d2(u,M.cart)>CONVOY.r+1.5||u.C.pref>=6&&d2(u,M.cart)>CONVOY.r-1.5)){const sp=cartSpot(M.cart,u.team),spot={x:sp.x+((u.id%3)-1)*1.6,z:sp.z};if(d2(u,spot)>1.5)goal=spot}
  if(M.flags&&!u.bomb){const g=ctfGoal(M,u,t,d);if(g){goal=g.p;if(g.target)ai.target=g.target}}
  if(M.ball&&(!ai.retreat||M.ball.carrier===u.id)){const g=ballGoal(M,u,t,d);if(g){goal=g.p;if(g.target)ai.target=g.target}}
  if(!goal&&!ai.retreat&&ping&&!ping.tg&&ping.k==='here'&&(!t||d>8)&&d2(u,ping)>3)goal=ping;
  if(!goal&&!ai.retreat&&ping&&ping.k==='danger'&&d2(u,ping)<6){const dx=u.x-ping.x,dz=u.z-ping.z,l=Math.hypot(dx,dz)||1;goal=inArena(M,{x:u.x+dx/l*6,z:u.z+dz/l*6},2)}
  // carrying Nositel's burden: run away from the rest of the team
  if(u.bomb){const fr=heroesOf(M,u.team).filter(x=>x!==u);if(fr.length){let cx=0,cz=0;for(const f of fr){cx+=f.x;cz+=f.z}cx/=fr.length;cz/=fr.length;
    const dx=u.x-cx,dz=u.z-cz,l=Math.hypot(dx,dz)||1;goal=inArena(M,{x:u.x+dx/l*10,z:u.z+dz/l*10},3)}}
  // Eliminace: keep inside the closing circle with a margin; a goal outside it is pulled in, and a bot caught outside walks in first
  if(M.elim){const lim=Math.max(1.5,M.elim.r-3),pull=(p,r)=>{const l=Math.hypot(p.x,p.z);return l<=r?p:{x:p.x/l*r,z:p.z/l*r}};
    if(Math.hypot(u.x,u.z)>lim)goal=pull(u,Math.max(0,lim-2));else if(goal)goal=pull(goal,lim)}
  if(goal){const g=navNext(M,u,goal);wx=g.x-u.x;wz=g.z-u.z;if(Math.hypot(goal.x-u.x,goal.z-u.z)<1)wx=wz=0}
  else if(t){
    const way=seen?t:navNext(M,u,t);let tx=way.x-u.x,tz=way.z-u.z;const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;const pref=u.C.pref+(t.kind==='boss'&&u.clsKey!=='guardian'?3:0);
    if(!seen||d>pref+1.5){wx+=tx;wz+=tz}else if(d<pref-2){wx-=tx;wz-=tz}
    const sf=ai.strafe*(u.clsKey==='guardian'?.25:.8);wx+=-tz*sf;wz+=tx*sf;
  }else if(M.D.pvp){
    const g={x:u.team===0?6:-6,z:ai.lane};if(d2(u,g)<3)ai.lane=rnd(-14,14);
    wx=g.x-u.x;wz=g.z-u.z;
  }else{const h=heroesOf(M,u.team).find(x=>x.ctrl==='human');if(h&&d2(u,h)>6){wx=h.x-u.x;wz=h.z-u.z}}
  // on a point that is being fought for: move about, but do not step off it
  if(hold&&!goal){const dx=hold.x-u.x,dz=hold.z-u.z,l=Math.hypot(dx,dz);if(l>hold.r-1.5){wx=wx*.35+dx/l*1.2;wz=wz*.35+dz/l*1.2}}
  if(M.D.pvp){const eb=M.map.bases[1-u.team],ebd=d2(u,eb);if(ebd<8){wx+=(u.x-eb.x)/ebd*(8-ebd)/2;wz+=(u.z-eb.z)/ebd*(8-ebd)/2}}
  [wx,wz]=steer(M,u,wx,wz);
  // levels: keep off the edge unless the way leads down (a goal or target below); strafing must not throw away high ground
  if(M.map.levels&&(wx||wz)){const map=M.map,h=heightAt(map,u.x,u.z),aim=goal||t,down=aim&&heightAt(map,aim.x,aim.z)<h-1;
    const drop=(x,z)=>heightAt(map,u.x+x*1.3,u.z+z*1.3)<h-LEVEL_STEP;
    if(!down&&drop(wx,wz)){if(!drop(wx,0))wz=0;else if(!drop(0,wz))wx=0;else{wx=-wx*.3;wz=-wz*.3}}}
  moveUnit(M,u,wx,wz,dt);
  const play=M.state==='play';
  // evade out of a warned area (boss telegraphs, blasts), more reliably on higher difficulty
  if(thinkNow&&play&&!(u.ecd>0)&&!u.dash){const g=M.danger.find(g=>g.own!==u&&g.team!==u.team&&d2(u,g)<g.r+.5);
    const will=Math.random()<({easy:.25,normal:.5,hard:.8}[M.diffKey]??.5);
    if(g&&will){let ex=u.x-g.x,ez=u.z-g.z;if(Math.hypot(ex,ez)<.5){ex=Math.cos(u.face);ez=-Math.sin(u.face)}evade(M,u,{x:ex,z:ez})}
    // in a fight: with little health and an enemy close, evade away; the Strážce bashes in to reach a shooter out of reach
    else if(will&&t){const dt2=d2(u,t),dx=t.x-u.x,dz=t.z-u.z;
      if(u.hp<u.maxHp*.35&&dt2<7&&t.kind!=='boss'&&Math.random()<.6)evade(M,u,{x:-dx+(Math.random()-.5)*dz,z:-dz+(Math.random()-.5)*dx});
      else if(u.clsKey==='guardian'&&dt2>4.5&&dt2<9&&!blocked(M.map,u,t,.3)&&Math.random()<.5)evade(M,u,{x:dx,z:dz})}}
  if(t){
    const B=u.C.basic,lead=B.speed?d/B.speed:0;
    const aim={x:t.x+t.vx*lead+ai.err.x,z:t.z+t.vz*lead+ai.err.z};
    // an enemy next to a reactor cell: a good bot shoots the cell
    if(thinkNow)ai.cell=u.kind==='hero'&&Math.random()<diff.skill*.8?cellNear(M,u,t):null;
    const cell=ai.cell&&cellReady(ai.cell)&&d2(t,ai.cell)<CELL.r?ai.cell:null;if(cell){aim.x=cell.x;aim.z=cell.z}
    u.aimX=aim.x;u.aimZ=aim.z;
    if(cell&&d2(u,cell)<B.range+(B.type==='melee'?CELL.rad:0)&&play)basic(M,u,aim);
    else if(seen&&d<B.range+(B.type==='melee'?t.radius:0)&&play)basic(M,u,aim);
    else if(!u.dash)u.face=Math.atan2(t.x-u.x,t.z-u.z);
    if(thinkNow&&!cell&&Math.random()<diff.skill&&play)botSkills(M,u,t,d,aim,seen);
    // sekundární útok: in its range and in sight
    if(thinkNow&&play&&seen&&!(u.scd>0)&&u.kind==='hero'&&Math.random()<diff.skill&&!cell&&d<({striker:24,guardian:3.8,technician:17,pyro:5,cryo:18,hook:9}[u.clsKey]||0))cast(M,u,6,aim);
    if(thinkNow&&play&&u.tcd<=0)botTactic(M,u,t,d);
  }else{
    if(!u.dash&&u.vx*u.vx+u.vz*u.vz>.5)u.face=Math.atan2(u.vx,u.vz);
    if(thinkNow&&play)botSkills(M,u,null,99,u,false);
  }
}

function botTactic(M,u,t,d){
  const s=u.st,low=u.hp<u.maxHp*.45,danger=M.danger.some(g=>g.own!==u&&d2(u,g)<g.r+.5);
  const want={dodge:danger||low&&t&&d<6,decon:!!s.nanite||!!s.bleed&&low||s.slow>0&&s.silence>0,overload:u.energy<25,barrier:low&&M.time-u.hurtT<1,beacon:!!t&&d<14&&t.hp>t.maxHp*.3}[u.tactic];
  if(want)tactical(M,u,t?{x:t.x,z:t.z}:{x:u.x,z:u.z});
}
// ---------- NPCs ----------
function npcUpdate(M,u,dt){
  if(!u.C.speed){u.vx=u.vz=0;return}
  const ai=u.ai;ai.think-=dt;ai.strafeT-=dt;
  if(ai.strafeT<=0){ai.strafe=Math.random()<.5?-1:1;ai.strafeT=rnd(1,2.5)}
  if(u.key==='repair'){
    const boss=M.units.find(x=>x.kind==='boss'&&!x.dead&&x.team===u.team);
    const tgt=boss||friends(M,u).filter(x=>x!==u&&x.hp<x.maxHp).sort((a,b)=>a.hp/a.maxHp-b.hp/b.maxHp)[0];
    let wx=0,wz=0;
    if(tgt){const d=d2(u,tgt);if(d>4){wx=tgt.x-u.x;wz=tgt.z-u.z}
      ai.acc+=dt;if(ai.acc>=.5){ai.acc-=.5;if(d<12&&tgt.hp<tgt.maxHp&&M.state==='play'){heal(M,tgt,(tgt.kind==='boss'?40:20)*.5,null,true);fx(M,{t:'beam',a:[r2(u.x),1.4,r2(u.z)],b:[r2(tgt.x),1.4,r2(tgt.z)],c:0x74ffb4,w:.05,d:.3})}}}
    [wx,wz]=steer(M,u,wx,wz);moveUnit(M,u,wx,wz,dt);return;
  }
  // Štítonoš: a shield for itself and the allies around it, every few seconds
  const SH=u.C.shield;
  if(SH&&M.state==='play'){ai.shT=(ai.shT??2)-dt;
    if(ai.shT<=0){ai.shT=SH.every;const near=friends(M,u).filter(x=>!x.dead&&x.kind!=='boss'&&d2(u,x)<SH.r);
      for(const x of near){x.shield=Math.max(x.shield,Math.round(x.maxHp*SH.frac));if(x!==u)fx(M,{t:'beam',a:[r2(u.x),1.6,r2(u.z)],b:[r2(x.x),1.2,r2(x.z)],c:0x6ad8ff,w:.06,d:.35})}
      fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.2,c:0x6ad8ff,n:24,s:SH.r,u:1,l:.5})}}
  if(ai.think<=0){ai.think=rnd(.4,.8);let best=null,bd=1e9;for(const e of foes(M,u)){if(!visibleTo(u,e))continue;const d=d2(u,e);if(d<bd){bd=d;best=e}}ai.target=best}
  const t=ai.target&&!ai.target.dead?ai.target:null;let wx=0,wz=0;
  if(t){const d=d2(u,t),seen=!blocked(M.map,u,t,.15);let tx=t.x-u.x,tz=t.z-u.z;const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
    if(!seen||d>u.C.pref+1){wx+=tx;wz+=tz}else if(d<u.C.pref-2){wx-=tx;wz-=tz}
    wx+=-tz*ai.strafe*.6;wz+=tx*ai.strafe*.6;
    const B=u.C.basic;if(B&&seen&&d<B.range+t.radius&&M.state==='play')basic(M,u,{x:t.x+rnd(-1,1),z:t.z+rnd(-1,1)});else if(!u.dash)u.face=Math.atan2(tx,tz);}
  [wx,wz]=steer(M,u,wx,wz);moveUnit(M,u,wx,wz,dt);if(u.atkCd>0)u.atkCd-=dt;
}

// ---------- bosses ----------
const BOSS_AI={
  collector(M,u,t,cd){
    if(cd.a<=0&&t){cd.a=9;const marks=u.hp<u.maxHp*.5?2:1,targets=heroesOf(M,0).sort(()=>Math.random()-.5).slice(0,marks);
      targets.forEach((tg,i)=>later(M,i*1.6,()=>{if(u.dead||tg.dead)return;const dx=tg.x-u.x,dz=tg.z-u.z,l=Math.hypot(dx,dz)||1,len=Math.min(18,l+4);
        const e=inArena(M,{x:u.x+dx/l*len,z:u.z+dz/l*len},2);u.ai.lock=1.3;
        fx(M,{t:'txt',x:r2(tg.x),z:r2(tg.z),s:'Označen',c:'info'});
        tele(M,{sh:'l',x:r2(u.x),z:r2(u.z),x2:r2(e.x),z2:r2(e.z),w:2.4},1.2,()=>{if(u.dead)return;const ddx=e.x-u.x,ddz=e.z-u.z,dl=Math.hypot(ddx,ddz)||1;
          u.dash={dx:ddx/dl,dz:ddz/dl,spd:30,t:dl/30,hits:{dmg:110*u.dmgScale,r:2.2,kb:3,set:new Set()}}})}))}
    if(cd.b<=0){cd.b=16;for(const s of [-1,1])addNpc(M,'drone',u.x+s*2.5,u.z+2,.8*u.hpScale/2,u.dmgScale);fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Drony',c:'info'})}
  },
  armor(M,u,t,cd){
    const A=u.ai;
    for(const th of [.66,.33])if(!A['f'+th]&&u.hp<u.maxHp*th){A['f'+th]=1;A.fortT=8;u.shield=u.maxHp*.2;
      fx(M,{t:'ban',ti:'Roztržení',sub:'Prolomte štít do 8 s, jinak se schovejte za sloup',col:'var(--red)',d:3})}
    if(A.fortT>0){A.fortT-=TICK;
      if(u.shield<=0){A.fortT=0;u.st.stun=3;u.vuln=M.time+6;fx(M,{t:'ban',ti:'Štít prolomen',sub:'Pancéřník je 6 s zranitelnější',col:'var(--gold)',d:2})}
      else if(A.fortT<=0){u.shield=0;fx(M,{t:'rupture',x:r2(u.x),z:r2(u.z)});
        for(const e of heroesOf(M,0))if(!blocked(M.map,u,e)){damage(M,e,260*u.dmgScale,u,{color:0xff9c5b});shoveFrom(M,e,u,3.5)}}
      return}
    if(cd.a<=0){cd.a=8;const at=restAt(M,u);A.lock=1.4;
      tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:6.5},1.4,()=>{if(u.dead)return;fx(M,{t:'slam',x:r2(at.x),z:r2(at.z),r:6.5});
        for(const e of near(foes(M,u),at,6.5)){damage(M,e,140*u.dmgScale,u,{color:0xff9c5b});e.st.stun=Math.max(e.st.stun,1);shoveFrom(M,e,at,2.4)}})}
    if(cd.b<=0){cd.b=11;for(const h of heroesOf(M,0)){const at={x:h.x,z:h.z};
      tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:3},1.3,()=>{fx(M,{t:'emp',x:r2(at.x),z:r2(at.z),r:3});for(const e of near(heroesOf(M,0),at,3))damage(M,e,90*u.dmgScale,u,{color:0xff9c5b})})}}
  },
  voice(M,u,t,cd){
    if(cd.a<=0){cd.a=9;M.rings.push({id:M.nextId++,x:u.x,z:u.z,r:1,v:9,max:M.map.r*2,dmg:70*u.dmgScale,team:u.team,src:u,hit:new Set(),color:0x6acbff});fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Vlna',c:'info'})}
    if(cd.c<=0){cd.c=15;const n=u.hp<u.maxHp*.5?2:1,a0=rnd(0,Math.PI*2),w=(Math.random()<.5?-1:1)*1.05;u.ai.lock=5.8;
      for(let k=0;k<n;k++)M.beams.push({id:M.nextId++,src:u,x:u.x,z:u.z,a:a0+k*Math.PI,w,len:M.map.r*2,t:5,warm:.9,acc:0,dps:110});
      fx(M,{t:'ban',ti:'Frekvence',sub:'Rotující paprsek · schovej se za sloup',col:'var(--cyan)',d:1.8})}
    if(cd.b<=0){cd.b=7;for(let k=0;k<10;k++){const a=k/10*Math.PI*2;shoot(M,u,{x:Math.sin(a),z:Math.cos(a)},{dmg:20*u.dmgScale,speed:18,range:30,color:0x9fd8ff,size:1.8})}}
  },
  matrona(M,u,t,cd){
    const A=u.ai,swarm=()=>M.units.some(x=>x.kind==='npc'&&x.team===u.team&&!x.dead);
    if(!A.half&&u.hp<u.maxHp*.5){A.half=1;u.invuln=true;for(let k=0;k<6;k++){const a=k/6*Math.PI*2;addNpc(M,k<4?'drone':'repair',u.x+Math.cos(a)*4,u.z+Math.sin(a)*4,u.hpScale/2.4,u.dmgScale)}
      fx(M,{t:'ban',ti:'Rozkaz roje',sub:'Matrona je nezranitelná, dokud žije roj',col:'var(--green)',d:3})}
    if(u.invuln&&!swarm()){u.invuln=false;fx(M,{t:'ban',ti:'Roj zničen',sub:'Matrona je opět zranitelná',col:'var(--gold)',d:2})}
    if(cd.a<=0){cd.a=13;for(let k=0;k<4;k++){const a=rnd(0,Math.PI*2);addNpc(M,k<3?'drone':'repair',u.x+Math.cos(a)*3.5,u.z+Math.sin(a)*3.5,u.hpScale/2.6,u.dmgScale)}}
    if(cd.b<=0){cd.b=9;for(const h of heroesOf(M,0).slice(0,3)){const at=inArena(M,{x:h.x+rnd(-1.5,1.5),z:h.z+rnd(-1.5,1.5)},2);
      tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:3.5},1.3,()=>{if(u.dead)return;M.zones.push({id:M.nextId++,x:at.x,z:at.z,r:3.5,t:5,acc:0,dps:25*u.dmgScale,src:u,team:u.team,color:0xd4ff4a,slow:true})})}}
  }
};
// shared boss moves, reused by Omega
function bossSlam(M,u,R,dmg){const at=restAt(M,u);u.ai.lock=1.4;
  tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:R},1.4,()=>{if(u.dead)return;fx(M,{t:'slam',x:r2(at.x),z:r2(at.z),r:R});
    for(const e of near(foes(M,u),at,R)){damage(M,e,dmg*u.dmgScale,u,{color:u.C.color});e.st.stun=Math.max(e.st.stun,1);shoveFrom(M,e,at,2.2)}})}
function bossVolley(M,u,n,dmg,col){for(let k=0;k<n;k++){const a=k/n*Math.PI*2+rnd(0,.3);shoot(M,u,{x:Math.sin(a),z:Math.cos(a)},{dmg:dmg*u.dmgScale,speed:18,range:32,color:col,size:1.8})}}
function bossBeams(M,u,n,warn){const a0=rnd(0,Math.PI*2),w=(Math.random()<.5?-1:1)*1.05;u.ai.lock=5.8;
  for(let k=0;k<n;k++)M.beams.push({id:M.nextId++,src:u,x:u.x,z:u.z,a:a0+k*Math.PI*2/n,w,len:M.map.r*2,t:5,warm:.9,acc:0,dps:110});
  fx(M,{t:'ban',ti:warn,sub:'Rotující paprsek · schovej se za sloup',col:'var(--cyan)',d:1.8})}
function bossCharge(M,u,tg,delay=0){later(M,delay,()=>{if(u.dead||tg.dead)return;const dx=tg.x-u.x,dz=tg.z-u.z,l=Math.hypot(dx,dz)||1,len=Math.min(18,l+4);
  const e=inArena(M,{x:u.x+dx/l*len,z:u.z+dz/l*len},2);u.ai.lock=1.3;fx(M,{t:'txt',x:r2(tg.x),z:r2(tg.z),s:'Označen',c:'info'});
  tele(M,{sh:'l',x:r2(u.x),z:r2(u.z),x2:r2(e.x),z2:r2(e.z),w:2.4},1.2,()=>{if(u.dead)return;const ddx=e.x-u.x,ddz=e.z-u.z,dl=Math.hypot(ddx,ddz)||1;
    u.dash={dx:ddx/dl,dz:ddz/dl,spd:30,t:dl/30,hits:{dmg:110*u.dmgScale,r:2.2,kb:3,set:new Set()}}})})}
Object.assign(BOSS_AI,{
  archivist(M,u,t,cd){
    const A=u.ai;
    if(A.col){A.col.t-=TICK;const tr=M.units.find(x=>x.id===A.col.tid),fs=M.units.find(x=>x.id===A.col.fid);
      if(!tr||tr.dead){if(fs&&!fs.dead){fs.remove=true;fs.dead=true}A.col=null;u.st.stun=3;u.vuln=M.time+6;
        fx(M,{t:'ban',ti:'Kolaps přerušen',sub:'Archivář je 6 s zranitelnější',col:'var(--gold)',d:2})}
      else if(fs&&fs.dead&&!A.col.boom){A.col.boom=1;fx(M,{t:'rupture',x:r2(fs.x),z:r2(fs.z)});for(const e of heroesOf(M,0))damage(M,e,80*u.dmgScale,u,{color:0xc08bff})}
      else if(A.col.t<=0){for(const x of [tr,fs])if(x&&!x.dead){x.remove=true;x.dead=true}A.col=null;fx(M,{t:'rupture',x:r2(u.x),z:r2(u.z)});
        for(const e of heroesOf(M,0))damage(M,e,200*u.dmgScale,u,{color:0xe7b2ff})}
      return}
    if(cd.a<=0){cd.a=17;const a=rnd(0,Math.PI*2),r=M.map.r*.55,hs=u.hpScale/1.6;
      const p1=inArena(M,{x:Math.cos(a)*r,z:Math.sin(a)*r},3),p2=inArena(M,{x:-Math.cos(a)*r,z:-Math.sin(a)*r},3),swap=Math.random()<.5;
      const tr=addNpc(M,'shard',...(swap?[p1.x,p1.z]:[p2.x,p2.z]),hs,1),fs=addNpc(M,'fshard',...(swap?[p2.x,p2.z]:[p1.x,p1.z]),hs,1);
      A.col={t:9,tid:tr.id,fid:fs.id};fx(M,{t:'ban',ti:'Zrcadlový kolaps',sub:'Zničte zlatý pravý střep do 9 s. Fialový je falešný.',col:'var(--gold)',d:3})}
    if(cd.b<=0){cd.b=8;bossVolley(M,u,12,18,0xe7b2ff)}
    if(cd.c<=0&&t){cd.c=11;const at={x:t.x,z:t.z};tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:3.2},1.2,()=>{fx(M,{t:'emp',x:r2(at.x),z:r2(at.z),r:3.2});for(const e of near(heroesOf(M,0),at,3.2)){damage(M,e,85*u.dmgScale,u,{color:0xe7b2ff});e.st.silence=Math.max(e.st.silence,1.5)}})}
  },
  omega(M,u,t,cd){
    const A=u.ai,ph=u.hp>u.maxHp*.66?1:u.hp>u.maxHp*.33?2:3;
    if(ph!==A.ph){if(A.ph)fx(M,{t:'ban',ti:`Omega · fáze ${ph}`,sub:ph===2?'Přidává rotující paprsky':'Výpady a roj dronů',col:'var(--red)',d:2.4});A.ph=ph;if(ph===3)cd.d=2}
    if(cd.a<=0){cd.a=ph===3?7:9;bossSlam(M,u,7,150)}
    if(cd.b<=0){cd.b=7;bossVolley(M,u,ph===3?16:12,20,0xff78e6)}
    if(ph>=2&&cd.c<=0){cd.c=16;bossBeams(M,u,ph===3?3:2,'Rozklad vazby')}
    if(ph===3&&cd.d<=0&&t){cd.d=10;heroesOf(M,0).sort(()=>Math.random()-.5).slice(0,2).forEach((h,i)=>bossCharge(M,u,h,i*1.6));
      for(const s of [-1,1])addNpc(M,'drone',u.x+s*3,u.z+2,u.hpScale/3,u.dmgScale)}
  },
  carrier(M,u,t,cd){
    const col=0xffa94d;
    for(const h of heroesOf(M,0)){if(!h.bomb)continue;
      if(M.time<h.bomb.at){M.danger.push({x:h.x,z:h.z,r:6,until:M.time+.05,own:h});continue}
      const at={x:h.x,z:h.z};h.bomb=null;fx(M,{t:'blast',x:r2(at.x),z:r2(at.z),r:6,c:col});
      damage(M,h,90*u.dmgScale,u,{color:col});
      for(const e of near(heroesOf(M,0).filter(x=>x!==h),at,6)){damage(M,e,170*u.dmgScale,u,{color:col});shoveFrom(M,e,at,2.5)}}
    if(cd.a<=0){cd.a=14;const hs=heroesOf(M,0).filter(h=>!h.bomb).sort(()=>Math.random()-.5).slice(0,u.hp<u.maxHp*.5?2:1);
      for(const h of hs){h.bomb={at:M.time+6};fx(M,{t:'txt',x:r2(h.x),z:r2(h.z),s:'Břemeno',c:'info'})}
      if(hs.length)fx(M,{t:'ban',ti:'Břemeno',sub:'Kdo ho nese, ať uteče od týmu · výbuch za 6 s',col:'var(--red)',d:2.4})}
    if(cd.b<=0){cd.b=9;bossSlam(M,u,6.5,140)}
    if(cd.c<=0){cd.c=11;for(const h of heroesOf(M,0).sort(()=>Math.random()-.5).slice(0,3)){const at=inArena(M,{x:h.x+rnd(-2,2),z:h.z+rnd(-2,2)},2);
      tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:3},1.3,()=>{if(u.dead)return;fx(M,{t:'blast',x:r2(at.x),z:r2(at.z),r:3,c:col});for(const e of near(heroesOf(M,0),at,3))damage(M,e,95*u.dmgScale,u,{color:col})})}}
  },
  manticore(M,u,t,cd){
    const A=u.ai,col=0xb6ff3d;
    if(!A.rage&&u.hp<u.maxHp*.3){A.rage=1;u.mods={...u.mods,speed:35};fx(M,{t:'ban',ti:'Zuřivost',sub:'Mantikora je rychlejší a útočí častěji',col:'var(--red)',d:2.4})}
    if(A.rage)for(const k in cd)cd[k]-=TICK*.5;
    if(cd.a<=0&&t){cd.a=8;const far=heroesOf(M,0).sort((a,b)=>d2(u,b)-d2(u,a))[0];if(far)bossCharge(M,u,far)}
    if(cd.b<=0&&t&&!(A.lock>0)){cd.b=7;const dir=aimDir(u,t),a={x:u.x,z:u.z},e=inArena(M,ahead(u,dir,12),1);A.lock=1.1;
      tele(M,{sh:'l',x:r2(a.x),z:r2(a.z),x2:r2(e.x),z2:r2(e.z),w:4.5},1,()=>{if(u.dead)return;fx(M,{t:'slash',x:r2(a.x),z:r2(a.z),f:r2(Math.atan2(dir.x,dir.z)),c:col,tl:.2});
        for(const h of heroesOf(M,0))if(segD(h,a,e)<2.25+h.radius){damage(M,h,120*u.dmgScale,u,{color:col});h.st.bleed={dps:12,t:5,acc:0,src:u}}
        M.zones.push({id:M.nextId++,x:e.x,z:e.z,r:3,t:5,acc:0,dps:22*u.dmgScale,src:u,team:u.team,color:col})})}
    if(cd.c<=0){cd.c=15;for(const h of heroesOf(M,0).slice(0,4)){const at=inArena(M,{x:h.x+rnd(-1.5,1.5),z:h.z+rnd(-1.5,1.5)},2);
      tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:3.5},1.3,()=>{if(u.dead)return;M.zones.push({id:M.nextId++,x:at.x,z:at.z,r:3.5,t:6,acc:0,dps:24*u.dmgScale,src:u,team:u.team,color:col,slow:true})})}
      fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Jedová mlha',c:'info'})}
  },
  seraph(M,u,t,cd){
    const A=u.ai,col=0xfff1a8;
    if(A.fly){A.fly.t-=TICK;A.fly.acc+=TICK;A.lock=.5;
      if(A.fly.acc>=.8){A.fly.acc-=.8;for(const h of heroesOf(M,0)){const at=inArena(M,{x:h.x+h.vx*.6+rnd(-2.5,2.5),z:h.z+h.vz*.6+rnd(-2.5,2.5)},2);
        tele(M,{sh:'c',x:r2(at.x),z:r2(at.z),r:2.6},1.1,()=>{fx(M,{t:'blast',x:r2(at.x),z:r2(at.z),r:2.6,c:col});for(const e of near(heroesOf(M,0),at,2.6))damage(M,e,80*u.dmgScale,u,{color:col})})}}
      if(A.fly.t<=0){A.fly=null;u.invuln=false;u.air=false;bossSlam(M,u,6,120)}
      return}
    for(const th of [.7,.35])if(!A['v'+th]&&u.hp<u.maxHp*th){A['v'+th]=1;A.fly={t:8,acc:0};u.invuln=true;u.air=true;u.dash=null;
      fx(M,{t:'ban',ti:'Vzlet',sub:'Serafín je ve vzduchu · uhýbej dopadům světla',col:'var(--gold)',d:2.4});return}
    if(cd.a<=0){cd.a=9;A.lock=1.2;for(const h of heroesOf(M,0).sort(()=>Math.random()-.5).slice(0,3)){const a={x:u.x,z:u.z},e=inArena(M,ahead(u,aimDir(u,h),30),1);
      tele(M,{sh:'l',x:r2(a.x),z:r2(a.z),x2:r2(e.x),z2:r2(e.z),w:2.2},1.1,()=>{if(u.dead)return;fx(M,{t:'beam',a:[r2(a.x),1.4,r2(a.z)],b:[r2(e.x),1.4,r2(e.z)],c:col,w:.5,d:.4});
        for(const x of heroesOf(M,0))if(segD(x,a,e)<1.1+x.radius)damage(M,x,120*u.dmgScale,u,{color:col})})}
      fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Kopí světla',c:'info'})}
    if(cd.b<=0){cd.b=12;M.rings.push({id:M.nextId++,x:u.x,z:u.z,r:1,v:9,max:M.map.r*2,dmg:60*u.dmgScale,team:u.team,src:u,hit:new Set(),color:col})}
  },
  archon(M,u,t,cd){
    const A=u.ai,col=0xff4d6d,R=M.map.r;
    if(!A.half&&u.hp<u.maxHp*.5){A.half=1;for(const s of [-1,1])addNpc(M,'sentinel',u.x+s*4,u.z,u.hpScale/2.5,u.dmgScale);bossBeams(M,u,2,'Soudní paprsky');return}
    if(cd.a<=0){cd.a=A.half?13:16;const a=rnd(0,Math.PI*2),nx=Math.cos(a),nz=Math.sin(a),c={x:nx*R/2,z:nz*R/2};
      tele(M,{sh:'l',x:r2(c.x+nz*R),z:r2(c.z-nx*R),x2:r2(c.x-nz*R),z2:r2(c.z+nx*R),w:R},2.4,()=>{if(u.dead)return;fx(M,{t:'blast',x:r2(c.x),z:r2(c.z),r:R/2,c:col});
        for(const e of heroesOf(M,0))if(e.x*nx+e.z*nz>-.5)damage(M,e,280*u.dmgScale,u,{color:col})});
      M.danger.push({x:c.x,z:c.z,r:R*.6,until:M.time+2.4});
      fx(M,{t:'ban',ti:'Rozsudek',sub:'Přejdi na nespálenou polovinu arény',col:'var(--red)',d:2.2})}
    if(cd.b<=0){cd.b=14;for(const h of heroesOf(M,0)){const dx=u.x-h.x,dz=u.z-h.z,d=Math.hypot(dx,dz);if(d<4.5)continue;
        h.dash={dx:dx/d,dz:dz/d,spd:20,t:Math.min(d-4,10)/20};fx(M,{t:'beam',a:[r2(u.x),1.6,r2(u.z)],b:[r2(h.x),1.2,r2(h.z)],c:col,w:.12,d:.5})}
      fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Gravitace',c:'info'});later(M,.6,()=>{if(!u.dead)bossSlam(M,u,6.5,150)})}
    if(cd.c<=0){cd.c=8;bossVolley(M,u,10,20,col)}
  }
});
const segD=(p,a,b)=>{const dx=b.x-a.x,dz=b.z-a.z,L=dx*dx+dz*dz||1,k=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/L,0,1);return Math.hypot(a.x+dx*k-p.x,a.z+dz*k-p.z)};
function bossUpdate(M,u,dt){
  const A=u.ai;for(const k in A.cd)A.cd[k]-=dt;if(A.lock>0)A.lock-=dt;
  if(u.atkCd>0)u.atkCd-=dt;
  if(M.state!=='play'||u.st.stun>0){moveUnit(M,u,0,0,dt);return}
  let t=null,best=-1;
  for(const e of foes(M,u)){if(!visibleTo(u,e))continue;const s=(u.threat[e.id]||0)-d2(u,e)*8;if(s>best||!t){best=s;t=e}}
  for(const k in u.threat)u.threat[k]*=.995;
  let wx=0,wz=0;
  if(t&&!(A.lock>0)){const d=d2(u,t);let tx=t.x-u.x,tz=t.z-u.z;const l=Math.hypot(tx,tz)||1;tx/=l;tz/=l;
    if(d>u.C.pref+u.radius)wx=tx,wz=tz;else if(d<u.C.pref-2&&u.C.pref>5)wx=-tx,wz=-tz;
    const B=u.C.basic,seen=!blocked(M.map,u,t,.2);if(seen&&d<B.range+t.radius+u.radius)basic(M,u,t);else if(!u.dash)u.face=Math.atan2(tx,tz)}
  if(!u.dash){[wx,wz]=steer(M,u,wx,wz);}
  moveUnit(M,u,wx,wz,dt);
  BOSS_AI[u.key](M,u,t,A.cd);
}

// ---------- humans ----------
// input: {seq, mx, mz, ax, az, atk, fm (face by movement), cast:[i...]}
// ---------- pings and quick messages ----------
// Pings (here, attack, danger) go to the own team only and steer bot allies for a few seconds;
// quick messages appear above the hero for everyone. Each hero may signal at most 6 times in 8 s.
export const SIGNALS={here:{name:'Sem',ping:1},attack:{name:'Útok',ping:1},danger:{name:'Pozor',ping:1},
  go:{name:'Útok!'},back:{name:'Ustupte!'},help:{name:'Potřebuju pomoc!'},hold:{name:'Bráním!'},thanks:{name:'Díky!'},gg:{name:'Dobrá hra!'},haha:{name:'Haha!'},
  // emotes: everyone sees the hero animate for d seconds (until it moves or attacks)
  wave:{name:'Pozdrav',emote:1,d:2.2},dance:{name:'Tanec',emote:1,d:3.2},cheer:{name:'Oslava',emote:1,d:2.4}};
export const SIGNAL_KEYS=Object.keys(SIGNALS);
export function signal(M,u,k,x,z){
  if(!u||u.kind!=='hero'||!Object.hasOwn(SIGNALS,k)||M.state==='end'||SIGNALS[k].emote&&u.dead)return false;
  u.sigT=(u.sigT||[]).filter(t=>M.time-t<8);if(u.sigT.length>=6)return false;u.sigT.push(M.time);
  const S=SIGNALS[k];
  if(!S.ping){fx(M,{t:'sig',k,u:u.id});return true}
  const p=inArena(M,{x:clamp(+x||0,-60,60),z:clamp(+z||0,-60,60)});
  // a ping close to a visible enemy marks that enemy
  let tg=null;if(k!=='danger'){tg=foes(M,u).filter(e=>visibleTo(u,e)&&d2(e,p)<3+e.radius).sort((a,b)=>d2(a,p)-d2(b,p))[0]||null;if(tg)k='attack';else if(k==='attack')k='here'}
  M.pings=(M.pings||[]).filter(q=>q.until>M.time&&!(q.team===u.team&&q.src===u.id));
  M.pings.push({team:u.team,src:u.id,k,x:tg?tg.x:p.x,z:tg?tg.z:p.z,tg:tg?.id||0,until:M.time+6});
  fx(M,{t:'sig',k,u:u.id,x:r2(tg?tg.x:p.x),z:r2(tg?tg.z:p.z),tg:tg?.id||0,team:u.team});
  return true;
}
export function queueInput(u,inp){
  if(u.queue.length>=4){const old=u.queue.shift();inp.cast=[...(old.cast||[]),...(inp.cast||[])]}
  u.queue.push(inp);
}
function humanUpdate(M,u,dt){
  let inp=u.queue.shift();
  // vt = the server time of the world the player was looking at when sending this input
  if(inp){u.lastSeq=inp.seq;u.input=inp;u.lag=inp.vt>0?clamp(M.time-inp.vt,0,LAG_MAX):0}else if(u.input){inp={...u.input,cast:[]};u.input=inp}else inp={mx:0,mz:0,ax:u.x,az:u.z,atk:false,cast:[]};
  let mx=+inp.mx||0,mz=+inp.mz||0;const l=Math.hypot(mx,mz);if(l>1){mx/=l;mz/=l}
  moveUnit(M,u,mx,mz,dt);
  u.aimX=clamp(+inp.ax||0,-60,60);u.aimZ=clamp(+inp.az||0,-60,60);
  if(!u.dash&&u.st.stun<=0){
    if(inp.fm){if(u.vx*u.vx+u.vz*u.vz>.5)u.face=Math.atan2(u.vx,u.vz)}
    else{const dx=u.aimX-u.x,dz=u.aimZ-u.z;if(dx*dx+dz*dz>.01)u.face=Math.atan2(dx,dz)}
  }
  const aim={x:u.aimX,z:u.aimZ};
  for(const i of (inp.cast||[]))if(i===5)evade(M,u,{x:mx,z:mz});else if((i>=0&&i<=4)||i===6)cast(M,u,i|0,aim);
  if(inp.atk&&M.state==='play')basic(M,u,aim);
}

// ---------- mode logic ----------
function updRelic(M,dt){
  const R=M.relic;if(R.state==='off')return;
  if(R.state==='wait'){R.t-=dt;if(R.t<=0){R.state='up';fx(M,{t:'relicUp'})}}
  else for(const u of M.units){if(u.dead||u.kind!=='hero'||Math.hypot(u.x,u.z)>1.7)continue;
    R.state='wait';R.t=RELIC_EVERY*(M.emod.has('relic')?.5:1);u.st.relic=20;u.relics++;M.score[u.team]++;
    if(u.clsKey==='guardian')u.shield=Math.min(maxShield(u)+150,u.shield+150);
    fx(M,{t:'feed',k:'relic',a:u.id});checkWin(M);break}
}
// ---------- Únos relikvie (capture the relic) ----------
// Each team keeps a relic on a stand in front of its base. Touching the enemy relic picks it up; the carrier is slower
// and cannot hide. Bringing it to your own stand while your relic is at home scores. A dropped relic returns home when
// its team touches it, or by itself after 15 s.
// Overtime (a draw on the clock): the next capture wins and counts even while the own relic is away.
export const CTF={pick:1.7,score:2.6,ret:15,slow:.85,overtime:90};
function ctfSetup(M){
  M.flags=M.map.bases.map((b,team)=>{const l=Math.hypot(b.x,b.z)||1,h=M.map.flags?.[team]||{x:b.x-b.x/l*10,z:b.z-b.z/l*10};
    return{team,home:{...h},x:h.x,z:h.z,state:'home',carrier:0,t:0}});
}
const flagOf=(M,team)=>M.flags?.[team];
function dropFlag(M,u){const f=M.flags?.find(f=>f.state==='carried'&&f.carrier===u.id);if(!f)return;
  f.state='dropped';f.carrier=0;f.x=u.x;f.z=u.z;f.t=CTF.ret;u.carry=null;fx(M,{t:'flag',k:'drop',team:f.team,u:u.id,x:r2(u.x),z:r2(u.z)})}
function homeFlag(M,f,by){f.state='home';f.carrier=0;f.x=f.home.x;f.z=f.home.z;fx(M,{t:'flag',k:'return',team:f.team,u:by?.id||0})}
function updFlags(M,dt){
  for(const f of M.flags){
    if(f.state==='carried'){const c=M.units.find(u=>u.id===f.carrier);if(!c||c.dead||c.remove){if(c)dropFlag(M,c);else homeFlag(M,f);continue}
      f.x=c.x;f.z=c.z;c.st.cloak=0;
      // a capture: the carrier reaches its own stand while its own relic is at home
      const own=flagOf(M,c.team);
      if((own.state==='home'||M.overtime)&&d2(c,own.home)<CTF.score&&M.state==='play'){c.carry=null;c.caps=(c.caps||0)+1;M.score[c.team]++;homeFlag(M,f);
        fx(M,{t:'flag',k:'cap',team:f.team,u:c.id});if(M.overtime)endMatch(M,c.team);else checkWin(M)}
      continue}
    if(f.state==='dropped'){f.t-=dt;if(f.t<=0){homeFlag(M,f);continue}}
    if(M.state!=='play')continue;
    for(const u of M.units){if(u.kind!=='hero'||u.dead||d2(u,f)>CTF.pick)continue;
      if(u.team===f.team){if(f.state==='dropped'){homeFlag(M,f,u);break}continue}
      if(u.carry!=null||u.st.inv>0&&u.dash)continue;
      f.state='carried';f.carrier=u.id;u.carry=f.team;u.st.cloak=0;fx(M,{t:'flag',k:'take',team:f.team,u:u.id});break}
  }
}
// Ovládnutí: a hero who stands on a point gets only half of the shield they give to themself, as at the cart; shields from teammates count in full, so a point cannot be held by shields alone
const POINT_SHIELD=.5;
function updPoints(M,dt){
  for(const u of M.units)u.onPt=u.kind==='hero'&&!u.dead&&M.points.some(p=>d2(u,p)<p.r);
  for(const p of M.points){const c=[0,0];for(const u of M.units)if(u.kind==='hero'&&!u.dead&&d2(u,p)<p.r)c[u.team]++;
    if(c[0]&&!c[1])p.prog=Math.max(-100,p.prog-dt*22*Math.sqrt(c[0]));else if(c[1]&&!c[0])p.prog=Math.min(100,p.prog+dt*22*Math.sqrt(c[1]));
    const before=p.own;
    if(p.prog<=-100)p.own=0;else if(p.prog>=100)p.own=1;else if((p.own===0&&p.prog>0)||(p.own===1&&p.prog<0))p.own=-1;
    if(p.own!==before){fx(M,{t:'point',i:M.points.indexOf(p),o:p.own});if(p.own>=0)for(const u of M.units)if(u.kind==='hero'&&!u.dead&&u.team===p.own&&d2(u,p)<p.r)u.caps=(u.caps||0)+1}}
  if(M.state!=='play')return;
  M.scoreAcc+=dt;while(M.scoreAcc>=2){M.scoreAcc-=2;for(const p of M.points)if(p.own>=0)M.score[p.own]++}
  checkWin(M);
}
// Konvoj relikvie: a hover cart starts in the middle. Its track runs across the arena, from the middle towards z = ±L
// (the line between the bases is the other way), so each end is equally far from both spawns and the defenders get no
// spawn advantage near their end. Team 0 pushes towards +L, team 1 towards −L. The cart moves while a team has more heroes
// within `r` (faster by the difference, slower while enemies are there too), stops while both have as many, and after
// `idle` seconds alone drifts back towards the middle. The score is how far it got on each side (100 = the end, a win);
// at the time limit the side it stands on wins. It slows down the further it gets (`slow` at the very end). It weighs two
// tonnes, so it gathers speed and coasts to a stop at `acc` m/s². Every 25 %
// is a checkpoint: announced, a capture for the pushers, and the cart stands still for `hold` s so the defenders can regroup.
export const CONVOY={shield:.5,r:8,spd:.45,acc:.5,extra:.2,contest:.6,slow:.35,hold:6,back:.25,idle:6,margin:12};
// The track bends smoothly around pillars standing on it: a pillar in the +z half pushes it to +x, one in the −z half
// to −x, so the track is the same for both teams (the maps are symmetric through the middle).
export function newCart(map){const b=map.bases,x0=(b[0].x+b[1].x)/2,z0=(b[0].z+b[1].z)/2,L=map.r-CONVOY.margin;
  const bumps=(map.pillars||[]).filter(([px,pz,r])=>Math.abs(px-x0)<r+1.6&&Math.abs(pz-z0)<L+r+5).map(([px,pz,r])=>{const side=Math.sign(pz-z0)||1;return{s:pz-z0,side,c:side*(px-x0)+r+1.6,w:r+4.5}});
  const C={x0,z0,L,bumps,s:0,x:x0,z:z0,push:-1,idle:0,hold:0,cp:[0,0]};cartAt(C,0,C);return C}
// world position of the track at progress s (−L … L)
export function cartAt(C,s,out={}){let o=0,side=1;for(const B of C.bumps){const d=Math.abs(s-B.s);if(d<B.w){const v=B.c*(.5+.5*Math.cos(Math.PI*d/B.w));if(v>o){o=v;side=B.side}}}
  out.x=C.x0+side*o;out.z=C.z0+s;return out}
// the point a team pushes from: just behind the cart on its own side of the track
export const cartSpot=(C,team,off=1.6)=>cartAt(C,C.s-(team?-1:1)*off);
function updCart(M,dt){
  const C=M.cart;if(M.state!=='play')return;
  // the cart's field halves shields gained next to it, so a tank cannot hold it alone forever
  const c=[0,0];for(const u of M.units){u.atCart=u.kind==='hero'&&!u.dead&&d2(u,C)<CONVOY.r;if(u.atCart)c[u.team]++}
  C.push=c[0]>c[1]?0:c[1]>c[0]?1:c[0]?2:-1;
  let v=0;if(C.hold>0){C.hold-=dt;C.idle=0}
  else if(C.push===0||C.push===1){const t=C.push,sg=t?-1:1,k=c[t]-c[1-t],prog=Math.max(0,C.s*sg/C.L);C.idle=0;
    v=sg*CONVOY.spd*(1+CONVOY.extra*(k-1))*(c[1-t]?CONVOY.contest:1)*(1-CONVOY.slow*prog)}
  else if(C.push<0){C.idle+=dt;if(C.idle>CONVOY.idle&&Math.abs(C.s)>.01)v=-Math.sign(C.s)*Math.min(Math.abs(C.s)*2,CONVOY.back)}
  else C.idle=0;
  C.v=(C.v||0)+clamp(v-(C.v||0),-CONVOY.acc*dt,CONVOY.acc*dt);C.s=clamp(C.s+C.v*dt,-C.L,C.L);
  cartAt(C,C.s,C);
  const p=C.s/C.L;M.score[0]=Math.round(Math.max(0,p)*100);M.score[1]=Math.round(Math.max(0,-p)*100);
  for(const t of [0,1]){const k=Math.floor(M.score[t]/25);if(k>C.cp[t]&&k<4){C.cp[t]=k;C.hold=CONVOY.hold;
    for(const u of M.units)if(u.kind==='hero'&&!u.dead&&u.team===t&&d2(u,C)<CONVOY.r)u.caps=(u.caps||0)+1;
    fx(M,{t:'ban',ti:`Konvoj ${k*25} %`,sub:(t?'Rudí tlačí vůz ke svému cíli':'Modří tlačí vůz ke svému cíli')+` · kontrolní bod, vůz ${CONVOY.hold} s stojí`,col:`var(--t${t})`,d:1.6})}}
  checkWin(M);
}
// Relikviobal: one relic waits in the middle. A hero who touches it carries it (a little slower, cannot cloak) and scores
// by running into the enemy goal; with the secondary attack the carrier throws it instead, and a thrown relic that lands in
// a goal scores too (also an own goal). The carrier drops it when killed or stunned, so stuns are tackles. After a goal the
// relic comes back to the middle in `reset` s. Team 0 defends the goal at −x and attacks the one at +x.
export const BALL={pick:1.5,throwSpd:24,fric:2.2,drop:3,reset:3,noPickSelf:1,noPickThrow:.45,noPickOther:.12,slow:.95,throwCd:1.2,overtime:90,carrierDmg:1.1,carrierShield:.5,burst:.45,burstT:2.5};
const newBall=()=>({state:'wait',x:0,z:0,vx:0,vz:0,carrier:0,t:0,last:0,np:{}});
// which team's goal a point is in (−1 outside both)
export function goalOf(map,x,z){const G=map.goals;if(!G||Math.abs(z)>=G.w)return -1;return x<=-G.x+.3?0:x>=G.x-.3?1:-1}
function dropBall(M,B,c){B.state='loose';B.carrier=0;
  if(c){c.ball=false;B.x=c.x;B.z=c.z;const a=rnd(0,Math.PI*2);B.vx=Math.cos(a)*BALL.drop;B.vz=Math.sin(a)*BALL.drop;B.np={[c.id]:M.time+BALL.noPickSelf};
    fx(M,{t:'txt',x:r2(c.x),z:r2(c.z),s:'Relikvie vypadla',c:'info'})}}
function throwBall(M,u,pt){const B=M.ball,dir=aimDir(u,pt);B.state='loose';B.carrier=0;u.ball=false;
  B.x=u.x+dir.x*.9;B.z=u.z+dir.z*.9;B.vx=dir.x*BALL.throwSpd;B.vz=dir.z*BALL.throwSpd;B.last=u.id;B.np={};
  for(const h of M.units)if(h.kind==='hero')B.np[h.id]=M.time+(h===u?BALL.noPickThrow:BALL.noPickOther);
  u.scd=BALL.throwCd;fx(M,{t:'atk',i:u.id,s:6});fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1.4,c:0xffc66d,n:14,s:5,u:2,l:.4});return true}
function ballGoalScored(M,B,team,by,how){
  M.score[team]++;B.state='reset';B.t=BALL.reset;B.vx=B.vz=0;
  if(B.carrier){const c=M.units.find(u=>u.id===B.carrier);if(c)c.ball=false}B.carrier=0;
  const u=M.units.find(x=>x.id===by);if(u&&u.team===team)u.caps=(u.caps||0)+1;
  fx(M,{t:'ban',ti:'GÓL!',sub:`${team?'Rudí':'Modří'}${u?' · '+u.name:''}${how==='shot'?' · hodem':''} · ${M.score[0]} : ${M.score[1]}`,col:`var(--t${team})`,d:2.4});
  fx(M,{t:'ring',x:r2(B.x),z:r2(B.z),c:team?0xff3f8e:0x3fb8ff,a:.5,b:8,d:.6});
  if(M.overtime){endMatch(M,team);return}
  checkWin(M);
}
function updBall(M,dt){
  const B=M.ball;if(M.state!=='play')return;
  if(B.state==='wait')B.state='loose';
  if(B.state==='reset'){B.t-=dt;if(B.t<=0){B.state='loose';B.x=0;B.z=0;B.vx=B.vz=0;B.np={};fx(M,{t:'ban',ti:'Relikvie je zpět ve středu',col:'var(--gold)',d:1.3})}return}
  if(B.state==='carried'){const c=M.units.find(u=>u.id===B.carrier);
    // knocked out: killed, stunned, or hit for burst × max HP within burstT seconds (so ranged heroes can win it back too)
    if(c&&c.bHits){c.bHits=c.bHits.filter(h=>h[0]>M.time-BALL.burstT)}
    const burst=c&&c.bHits&&c.bHits.reduce((a,h)=>a+h[1],0)>=c.maxHp*BALL.burst;
    if(!c||c.dead||c.remove||c.st.stun>0||burst){if(c)c.bHits=null;dropBall(M,B,c);if(!c)B.state='loose'}
    else{B.x=c.x;B.z=c.z;c.st.cloak=0;const g=goalOf(M.map,c.x,c.z);if(g>=0&&g!==c.team)ballGoalScored(M,B,c.team,c.id,'carry');return}}
  if(B.state!=='loose')return;
  // a loose relic slides, slows down and bounces off pillars and walls
  const sp=Math.hypot(B.vx,B.vz);
  if(sp>.15){const n=Math.ceil(sp*dt/.35),h=dt/n;
    for(let i=0;i<n;i++){B.x+=B.vx*h;B.z+=B.vz*h;
      for(const [px,pz,pr] of M.map.pillars){const dx=B.x-px,dz=B.z-pz,l=Math.hypot(dx,dz),min=pr+.35;if(l>=min||l<1e-6)continue;
        const nx=dx/l,nz=dz/l,vn=B.vx*nx+B.vz*nz;B.x=px+nx*min;B.z=pz+nz*min;if(vn<0){B.vx-=1.6*vn*nx;B.vz-=1.6*vn*nz}}
      const l=Math.hypot(B.x,B.z),R=M.map.r-1;if(l>R){B.x*=R/l;B.z*=R/l;B.vx=-B.vx*.6;B.vz=-B.vz*.6}}
    const k=Math.exp(-BALL.fric*dt);B.vx*=k;B.vz*=k}
  else B.vx=B.vz=0;
  const g=goalOf(M.map,B.x,B.z);if(g>=0){const u=M.units.find(x=>x.id===B.last);ballGoalScored(M,B,1-g,u&&u.team===1-g?u.id:0,'shot');return}
  for(const u of M.units){if(u.kind!=='hero'||u.dead||u.st.stun>0||u.ball||(B.np[u.id]||0)>M.time||d2(u,B)>BALL.pick)continue;
    B.state='carried';B.carrier=u.id;B.last=u.id;u.ball=true;u.bHits=null;u.st.cloak=0;fx(M,{t:'txt',x:r2(u.x),z:r2(u.z),s:'Má relikvii',c:'info'});break}
}
// rotating laser arms of a map (`sweepers`): a bar 2 × len long turning at spd rad/s; a touch deals dps, throws the unit
// 3 m along the arm's motion and stuns it for a moment (a carrier drops the relic), then 1 s of grace
export const SWEEP={w:.9,kb:3,stun:.4,grace:1};
// where a bar is at time t: centre, angle and (for a sliding gate) its velocity
export function sweepPose(S,t){if(!S.mv)return{x:S.x,z:S.z,a:S.ph+S.spd*t,vx:0,vz:0};
  const w=S.spd*t+S.ph,k=Math.sin(w),c=Math.cos(w)*S.spd;return{x:S.x+S.mv[0]*k,z:S.z+S.mv[1]*k,a:S.ang||0,vx:S.mv[0]*c,vz:S.mv[1]*c}}
export const sweepAngle=(S,t)=>sweepPose(S,t).a;
function updSweepers(M,dt){
  if(M.state!=='play')return;
  for(const S of M.map.sweepers){const P=sweepPose(S,M.time),a=P.a,cx=Math.cos(a),cz=Math.sin(a);
    for(const u of M.units){if(u.dead||u.kind==='boss'||(u.swT||0)>M.time||u.st.inv>0&&u.dash)continue;
      const dx=u.x-P.x,dz=u.z-P.z,along=dx*cx+dz*cz;if(Math.abs(along)>S.len)continue;
      const off=-dx*cz+dz*cx;if(Math.abs(off)>SWEEP.w+u.radius)continue;
      // a turning arm throws along its turn, a sliding gate along its motion
      u.swT=M.time+SWEEP.grace;const sg=S.mv?(Math.sign(-P.vx*cz+P.vz*cx)||Math.sign(off)||1):(Math.sign(along)*Math.sign(S.spd)||1),tx=-cz*sg,tz=cx*sg;
      damage(M,u,S.dps,null,{color:0x7dffb0});if(u.dead)continue;
      shove(M,u,tx,tz,SWEEP.kb);if(u.kind==='hero')u.st.stun=Math.max(u.st.stun,SWEEP.stun);
      fx(M,{t:'burst',x:r2(u.x),z:r2(u.z),y:1,c:0x7dffb0,n:16,s:5,u:2,l:.4})}}
}
// flame vents (map.vents): 0 off, 1 glowing (VENT.warn s before the fire), 2 burning; the fire deals dps in 0.5 s ticks
export const VENT={warn:1.2};
export function ventState(V,t){const k=(((t+V.ph)%V.per)+V.per)%V.per;return k<V.on?2:k>V.per-VENT.warn?1:0}
function updVents(M,dt){
  if(M.state!=='play')return;M.ventAcc=(M.ventAcc||0)+dt;const tick=M.ventAcc>=.5;if(tick)M.ventAcc-=.5;
  for(const V of M.map.vents){const s=ventState(V,M.time);if(!s)continue;M.danger.push({x:V.x,z:V.z,r:V.r,until:M.time+.05});
    if(s<2||!tick)continue;
    for(const u of M.units)if(!u.dead&&u.kind!=='boss'&&d2(u,V)<V.r+u.radius*.5){damage(M,u,V.dps*.5,null,{dot:true,color:0xff8a3d});if(!u.dead&&u.kind==='hero')u.st.cloak=0}}
}
// conveyor belts (map.belts): whoever stands on one is carried along (a jump pad flight is not)
function updBelts(M,dt){
  for(const B of M.map.belts){const b=B.b;for(const u of M.units){if(u.dead||u.kind==='boss'||u.dash?.jump)continue;
    if(u.x<b[0]||u.x>b[2]||u.z<b[1]||u.z>b[3])continue;u.x+=B.v[0]*dt;u.z+=B.v[1]*dt;collide(u,M.map)}
    // a loose relic rides along too
    const L=M.ball;if(L&&L.state==='loose'&&L.x>=b[0]&&L.x<=b[2]&&L.z>=b[1]&&L.z<=b[3]){L.x+=B.v[0]*dt;L.z+=B.v[1]*dt}}
}
// Relikviobal bots: the carrier runs for the goal and throws from close; mates run ahead of it; against an enemy carrier
// the two nearest chase it and one guards the goal; a loose relic draws the nearest two (three in the own half)
function ballGoal(M,u,t,d){
  const B=M.ball,G=M.map.goals,atk=u.team?-1:1,enemyGoal={x:atk*(G.x+1.2),z:0},ownGoal={x:-atk*(G.x-3),z:0},mates=heroesOf(M,u.team).filter(x=>!x.dead);
  const nearest=p=>mates.slice().sort((a,b)=>d2(a,p)-d2(b,p)).indexOf(u);
  if(B.state==='carried'&&B.carrier===u.id){
    if(d2(u,enemyGoal)<16&&!blocked(M.map,u,enemyGoal,.3)&&!(u.scd>0)&&Math.random()<.08)secondary(M,u,{x:enemyGoal.x,z:rnd(-2.5,2.5)});
    return{p:enemyGoal}}
  if(B.state==='carried'){const c=M.units.find(x=>x.id===B.carrier);if(!c)return null;
    if(c.team===u.team){if(t&&d<6)return null;return{p:{x:c.x+atk*5,z:c.z+((u.id%3)-1)*4}}}
    if(nearest(c)<2)return{p:c,target:visibleTo(u,c)?c:null};
    return d2(u,ownGoal)>3?{p:ownGoal}:null}
  if(B.state==='loose'){const role=mates.filter(x=>x.ctrl==='bot').sort((a,b)=>a.id-b.id).indexOf(u),n=nearest(B);
    if(n<2||B.x*atk<0&&n<3)return{p:{x:B.x,z:B.z}};
    if(role===0)return d2(u,ownGoal)>3?{p:ownGoal}:null;
    return{p:{x:B.x*.5-atk*4,z:B.z*.5}}}
  return{p:{x:-atk*6,z:((u.id%3)-1)*5}};
}
// Eliminace: rounds without respawns. A team that has nobody standing loses the round. After `shrinkAt` seconds the
// arena closes in to nothing over `shrinkTime`; outside the circle heroes burn for `burn` of their max HP per second,
// so every round ends. Between rounds the survivors are untouchable and everyone comes back for the next one.
export const ELIM={shrinkAt:40,shrinkTime:45,burn:.08,pause:4};
function updElim(M,dt){
  const E=M.elim;if(M.state!=='play')return;
  if(E.t0<0){E.t0=M.time;fx(M,{t:'ban',ti:'Kolo 1',sub:'Bez oživení · vyhrává tým, který zůstane stát',col:'var(--gold)',d:2.5})}
  if(E.state==='pause'){E.t-=dt;if(E.t>0)return;
    E.n++;E.state='fight';E.t0=M.time;E.r=M.map.r;
    M.projs=[];M.zones=[];M.beams=[];M.rings=[];M.danger=[];M.timers=[];
    for(const u of M.units)if(u.kind==='hero'){const ult=u.ult;resetUnit(u,M);u.ult=ult;fx(M,{t:'spawn',x:r2(u.x),z:r2(u.z),g:u.id})}
    fx(M,{t:'ban',ti:`Kolo ${E.n}`,sub:`${M.score[0]} : ${M.score[1]} · hraje se do ${M.D.win}`,col:'var(--gold)',d:2.5});return}
  const el=M.time-E.t0,R=M.map.r;
  E.r=el<ELIM.shrinkAt?R:Math.max(0,R*(1-(el-ELIM.shrinkAt)/ELIM.shrinkTime));
  if(el>=ELIM.shrinkAt&&el-dt<ELIM.shrinkAt)fx(M,{t:'ban',ti:'Aréna se zmenšuje',sub:'Mimo kruh to pálí, drž se uvnitř',col:'var(--red)',d:2.5});
  for(const u of M.units){if(u.kind!=='hero'||u.dead||Math.hypot(u.x,u.z)<=E.r){if(u.st)u.st.ringAcc=0;continue}
    u.st.ringAcc=(u.st.ringAcc||0)+dt;if(u.st.ringAcc>=.5){u.st.ringAcc-=.5;damage(M,u,u.maxHp*ELIM.burn*.5,null,{dot:true,color:0xff3f5e})}}
  const up=[0,1].map(t=>heroesOf(M,t).length);
  if(up[0]&&up[1])return;
  // the round is over: a point for the side still standing, nothing when both fell at once
  const w=up[0]?0:up[1]?1:-1;
  if(w>=0)M.score[w]++;
  fx(M,{t:'round',n:E.n,w});
  checkWin(M);if(M.state!=='play')return;
  E.state='pause';E.t=ELIM.pause;
  for(const u of M.units)if(u.kind==='hero'&&!u.dead){u.st.inv=ELIM.pause+.5;u.st.bleed=u.st.burn=u.st.poison=u.st.shock=u.st.nanite=null}
}
function spawnWave(M){
  const w=M.wave,h=Math.max(1,heroesOf(M,0).length+M.units.filter(x=>x.kind==='hero'&&x.dead).length);
  const hp=(1+.12*w)*(1+Math.max(0,w-16)*.08)*(.7+.15*h)*M.diff.hp,dmg=(1+.05*w)*M.diff.dmg;
  const spot=()=>{for(let k=0;k<20;k++){const a=rnd(-1.2,1.2)+(Math.random()<.25?Math.PI/2*(Math.random()<.5?1:-1):0),r=M.map.r-rnd(3,6),p={x:Math.cos(a)*r,z:Math.sin(a)*r};
    if(!M.map.pillars.some(([x,z,pr])=>Math.hypot(p.x-x,p.z-z)<pr+1.5)&&!M.map.hazards.some(z=>d2(p,z)<z.r+1))return p}return{x:M.map.r-5,z:0}};
  if(w%5===0){
    // endless draws a random boss that was not among the last few; plain waves go through them in order
    let key=M.waveBoss||BOSS_KEYS[(w/5-1)%BOSS_KEYS.length];
    if(M.D.endless){M.recent??=[];const pool=BOSS_KEYS.filter(k=>!M.recent.includes(k));key=pool[Math.floor(Math.random()*pool.length)];M.recent=[...M.recent,key].slice(-4)}
    spawnBoss(M,key,.25+.04*w);for(let k=0;k<2;k++){const p=spot();addNpc(M,'drone',p.x,p.z,hp,dmg)}}
  else{const n=3+Math.round(Math.min(w,16)*1.4)+(h-1)*2;
    // Štítonoš from wave 4: one, plus one more every 6 waves
    let wardens=w>=4?1+Math.floor((w-4)/6):0;
    for(let k=0;k<n;k++){const p=spot(),r=Math.random();const key=wardens>0&&k>=n/3&&r<.25?(wardens--,'warden'):w>=3&&r<.2?'sentinel':w>=2&&r<.45?'brute':'drone';later(M,k*.25,()=>addNpc(M,key,p.x,p.z,hp,dmg))}
    M.waveSpawnUntil=M.time+n*.25+.5}
  fx(M,{t:'wave',w,b:w%5===0?1:0});
}
function updWaves(M,dt){
  if(M.state!=='play')return;
  const left=M.units.filter(u=>u.team===1&&!u.dead&&!u.remove).length;
  if(M.waveState==='fight'){
    if(!left&&M.time>(M.waveSpawnUntil||0)){
      M.waveState='break';M.waveT=7;fx(M,{t:'waveClear',w:M.wave});
      if(M.wave%5===0)M.lives++;
      if(M.last&&M.wave>=M.last)endMatch(M,0);
    }
  }else{M.waveT-=dt;if(M.waveT<=0){M.wave++;M.waveState='fight';M.waveSpawnUntil=M.time+1;
    if(M.D.endless&&M.wave%10===0){const k=ENDLESS_MODS[M.wave/10-1];if(k&&!M.emod.has(k)){M.emod.add(k);fx(M,{t:'ban',ti:'Ozvěna sílí',sub:ECHO_MODS[k].name+' · '+ECHO_MODS[k].desc,col:'var(--red)',d:3})}}
    spawnWave(M)}}
  M.score[0]=M.wave;
}
function updLoot(M,dt){
  for(let i=M.loot.length-1;i>=0;i--){const L=M.loot[i];L.t-=dt;const o=M.units.find(u=>u.id===L.owner);
    if(o&&!o.dead&&d2(o,L)<1.8){o.bag.push(L.item);fx(M,{t:'loot',g:o.id,r:L.item.r,n:L.item.name,x:r2(L.x),z:r2(L.z)});M.loot.splice(i,1)}
    else if(L.t<=0&&o){o.bag.push(L.item);M.loot.splice(i,1)}}
}

// ---------- step ----------
export function step(M,dt=TICK){
  if(M.state==='end')return;
  M.time+=dt;
  if(M.state==='countdown'){M.countdown-=dt;if(M.countdown<=0){M.state='play';
    if(M.D.mutators)fx(M,{t:'ban',ti:'Mutace týdne',sub:[...M.emod].map(k=>MUTATORS[k]?.name).join(' + '),col:'var(--gold)',d:3.5})}}
  else if(M.state==='play'){M.timeLeft-=dt;if(M.timeLeft<=0){
    // Relikviobal and Únos relikvie: a draw on the clock goes to overtime, the next goal or capture wins (then a draw)
    if((M.ball||M.flags)&&!M.overtime&&M.score[0]===M.score[1]){M.overtime=true;M.timeLeft=M.ball?BALL.overtime:CTF.overtime;
      fx(M,{t:'ban',ti:'Prodloužení',sub:M.ball?'Další gól vyhrává':'Další únos vyhrává, vlastní relikvie nemusí být doma',col:'var(--gold)',d:2.8})}
    else{endMatch(M,M.D.pvp?undefined:1);return}}}
  for(let i=M.timers.length-1;i>=0;i--){const T=M.timers[i];T.t-=dt;if(T.t<=0){M.timers.splice(i,1);T.fn()}}
  M.danger=M.danger.filter(g=>g.until>M.time);
  for(const u of M.units){
    if(u.dead){if(u.kind==='hero'){u.respawn-=dt;if(u.respawn<=0&&M.state!=='end'){resetUnit(u,M);fx(M,{t:'spawn',x:r2(u.x),z:r2(u.z),g:u.id})}}continue}
    updStatus(M,u,dt);if(u.dead)continue;
    if(u.ctrl==='bot')botUpdate(M,u,dt);else if(u.ctrl==='human')humanUpdate(M,u,dt);else if(u.ctrl==='npc')npcUpdate(M,u,dt);else bossUpdate(M,u,dt);
  }
  separate(M);if(M.map.portals)updPortals(M,dt);if(M.map.levels)updLevels(M,dt);if(M.map.storm)updStorm(M,dt);recordHist(M);updProjs(M,dt);updZones(M,dt);updRings(M,dt);updBeams(M,dt);updCells(M,dt);updRelic(M,dt);updLoot(M,dt);
  if(M.mode==='control')updPoints(M,dt);
  if(M.cart)updCart(M,dt);
  if(M.ball)updBall(M,dt);
  if(M.map.sweepers)updSweepers(M,dt);if(M.map.vents)updVents(M,dt);if(M.map.belts)updBelts(M,dt);
  if(M.flags)updFlags(M,dt);
  if(M.elim)updElim(M,dt);
  if(M.D.waves)updWaves(M,dt);
  if(M.units.some(u=>u.remove)){M.units=M.units.filter(u=>!u.remove);M.rosterVer++}
}

// ---------- network views ----------
export function roster(M){return M.units.map(u=>({i:u.id,n:u.name,k:u.key,kind:u.kind[0],t:u.team,mh:u.maxHp,b:u.ctrl==='human'?0:1,sk:u.skin,lv:u.level}))}
export function stats(M){return M.units.filter(u=>u.kind==='hero').map(u=>({i:u.id,n:u.name,k:u.clsKey,t:u.team,b:u.ctrl==='bot'?1:0,ki:u.kills,de:u.deaths,dm:Math.round(u.dmgDealt),he:Math.round(u.healDone),re:u.relics,nk:u.npcKills,tk:Math.round(u.dmgTaken||0),cp:u.caps||0,nd:Math.round(u.naniteDmg||0),bs:u.bestStreak|0,bm:u.bestMulti|0}))}
export function matchInfo(M){return{mode:M.mode,map:M.mapKey,boss:M.bossKey,diff:M.diffKey,mission:M.mission,mods:[...M.emod],last:M.last,win:M.D.win||0,custom:M.custom}}
function flags(u){const s=u.st;return (s.stun>0?1:0)|(s.silence>0?2:0)|(s.bleed?4:0)|(s.slow>0?8:0)|(s.relic>0?16:0)|(s.cloak>0?32:0)|(s.inv>0?64:0)|(u.dash?128:0)|(u.invuln?256:0)|(u.air?512:0)|(u.bomb?1024:0)|(s.nanite?2048:0)|(s.decon>0?4096:0)|(s.marked>0?8192:0)|(s.burn?16384:0)|(s.poison?32768:0)|(s.shock?65536:0)|(s.frozen>0&&s.stun>0?131072:0)|(u.dash?.jump?262144:0)}
// Per-viewer snapshot: hides cloaked enemies far from the viewer and loot that belongs to someone else.
export function snapshotFor(M,uid,events){
  const me=M.units.find(u=>u.id===uid);
  // team pings are seen only by that team
  if(events?.some(e=>e.team!=null))events=events.filter(e=>e.team==null||(me&&e.team===me.team));
  const vis=u=>!me||u.team===me.team||u.st.cloak<=0||(!me.dead&&d2(u,me)<3.5);
  const boss=M.units.find(u=>u.kind==='boss');
  return{type:'s',t:r2(M.time),st:M.state,cd:r2(M.countdown),tl:Math.ceil(M.timeLeft),ot:M.overtime?1:0,sc:M.score,
    rl:[M.relic.state==='up'?1:0,Math.ceil(M.relic.t)],
    pt:M.points.map(p=>[p.own,Math.round(p.prog)]),lv:M.lives,cv:M.cart?[r2(M.cart.s),M.cart.push,Math.ceil(M.cart.hold)]:null,
    bl:M.ball?[{wait:0,loose:0,carried:1,reset:2}[M.ball.state],r2(M.ball.x),r2(M.ball.z),M.ball.carrier,Math.ceil(M.ball.t)]:null,
    fg:M.flags?M.flags.map(f=>[{home:0,carried:1,dropped:2}[f.state],r2(f.x),r2(f.z),f.carrier,Math.ceil(f.t)]):null,
    el:M.elim?[M.elim.n,M.elim.state==='pause'?Math.ceil(M.elim.t):0,r2(M.elim.r),heroesOf(M,0).length,heroesOf(M,1).length,Math.max(0,Math.ceil(M.elim.t0+ELIM.shrinkAt-M.time))]:null,
    wv:M.D.waves?[M.wave,M.waveState==='break'?Math.ceil(M.waveT):0,M.units.filter(u=>u.team===1).length]:null,
    bs:boss?[boss.id,Math.ceil(boss.hp),boss.maxHp,Math.round(boss.shield),boss.invuln?1:0,boss.ai.fortT>0?Math.ceil(boss.ai.fortT):0]:null,
    u:M.units.map(u=>u.dead?{i:u.id,d:Math.ceil(u.respawn)}:vis(u)?{i:u.id,x:r2(u.x),z:r2(u.z),vx:r2(u.vx),vz:r2(u.vz),f:r2(u.face),h:Math.ceil(u.hp),s:Math.round(u.shield),fl:flags(u),...(Math.hypot(u.px||0,u.pz||0)>.5?{kx:r2(u.px),kz:r2(u.pz)}:null)}:{i:u.id,hid:1}),
    p:M.projs.map(p=>[p.id,r2(p.x),r2(p.z),r2(p.vx),r2(p.vz),p.color,p.size,r2(p.h||0)]),
    zn:M.zones.map(z=>[z.id,r2(z.x),r2(z.z),z.r,r2(z.t),z.team,z.color]),
    bm:M.beams.map(b=>[b.id,r2(b.x),r2(b.z),r2(b.a),b.len,b.warm>0?1:0]),
    rg:M.rings.map(g=>[g.id,r2(g.x),r2(g.z),r2(g.r),g.color]),
    cl:M.cells.length?M.cells.map(c=>c.own>=0?-1-c.own:c.t>0?Math.ceil(c.t):100+Math.ceil(c.hp/CELL.hp*10)):null,
    lt:M.loot.filter(L=>L.owner===uid).map(L=>[L.id,r2(L.x),r2(L.z),L.item.r]),
    me:me?{i:me.id,e:Math.floor(me.energy),u:Math.floor(me.ult),c:me.cds.map(c=>Math.round(c*10)/10),am:me.ambush>0?1:0,rt:Math.ceil(me.st.relic),q:me.lastSeq,
      x:me.x,z:me.z,vx:me.vx,vz:me.vz,px:me.px||0,pz:me.pz||0,kg:massOf(me),ss:[me.st.slow,me.st.stun,me.st.cloak],spd:r2(speedOf(me)),bag:me.bag.length,sk:me.prof.skills,dr:me.drive?.n||0,tc:[me.tactic,Math.round(me.tcd*10)/10],ev:Math.round((me.ecd||0)*10)/10,sc:Math.round((me.scd||0)*10)/10,nn:me.st.nanite?me.st.nanite.hits:0}:null,
    ev:events.filter(e=>!(e.g&&me&&e.t!=='death'&&e.t!=='spawn'&&e.t!=='loot'&&!vis(M.units.find(u=>u.id===e.g)||me))&&!(e.t==='loot'&&e.g!==uid)&&!(e.only&&e.only!==uid))};
}
