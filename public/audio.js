// Sound engine: plays the sounds computed by sounds.js. Effects are ready-made buffers in several variants, so a shot
// costs next to nothing and no two sound the same. World sounds fade, darken and get more room with distance; the room
// and the ambience follow the arena; big moments push the music down. The music is played live from baked instruments,
// in three styles, and grows with the tension of the match.
const store={get(k,d){try{const v=localStorage.getItem('rel.'+k);return v==null?d:JSON.parse(v)}catch{return d}},set(k,v){try{localStorage.setItem('rel.'+k,JSON.stringify(v))}catch{}}};
export const TRACKS={ambient:'Ambient',synth:'Synthwave',pulse:'Puls',off:'Vypnuto'};
const DEF={master:.8,music:.35,sfx:.6,amb:.5,mute:false,track:'ambient',inMatch:true,night:false};
const cfg={...DEF,...(store.get('audio2',{})||{})};
for(const k of ['master','music','sfx','amb'])if(!Number.isFinite(cfg[k])||cfg[k]<0||cfg[k]>1)cfg[k]=DEF[k];
if(!Object.hasOwn(TRACKS,cfg.track))cfg.track=DEF.track;cfg.inMatch=cfg.inMatch!==false;cfg.mute=!!cfg.mute;cfg.night=!!cfg.night;

const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=(a,b)=>a+Math.random()*(b-a),pick=a=>a[Math.floor(Math.random()*a.length)];
// phones get a lower sample rate, fewer variants and fewer voices at once
const LITE=matchMedia('(pointer: coarse)').matches,RATE=LITE?32000:44100,MAXV=LITE?18:32;
let ac=null,N=null;

// ---------- sound bank: buffers from the worker ----------
const bank=new Map(),asked=new Set();let worker=null,lib=null,began=false;
function got({name,v,ch,sr,err}){if(err||!ch)return console.warn('zvuk',name,err);
  const b=new AudioBuffer({length:ch[0].length,numberOfChannels:ch.length,sampleRate:sr});ch.forEach((c,i)=>b.copyToChannel(c,i));
  let L=bank.get(name);if(!L)bank.set(name,L=[]);L[v]=b;
  if(name.startsWith('room.'))setRoom()}
function ask(names,vars=()=>1,from=0){
  const jobs=[];for(const n of names)for(let v=from;v<vars(n);v++){const k=n+'#'+v;if(!asked.has(k)){asked.add(k);jobs.push([n,v])}}
  if(!jobs.length)return;
  if(worker)worker.postMessage({jobs,sr:RATE});else if(lib)slowRender(jobs);
}
// browsers without module workers: one sound at a time between frames
function slowRender(jobs){const [n,v]=jobs.shift();try{got({name:n,v,ch:lib.render(n,v,RATE),sr:RATE})}catch(e){console.warn(e)}if(jobs.length)setTimeout(slowRender,40,jobs)}
const MUSIC={ambient:['kickSoft','shaker','tom','impact','pad','choir','bass','sub','pluck','bell','clap'],synth:['kick','snare','hat','hatOpen','crash','riser','tom','pad','bass','pluck','bell','lead','impact'],pulse:['kick','clap','hat','hatOpen','shaker','crash','riser','pad','bass','stab','acid','impact','bell']};
async function begin(){
  if(began||cfg.mute)return;began=true;
  try{lib=await import('./sounds.js')}catch(e){console.warn(e);return}
  try{worker=new Worker(new URL('./sounds.js',import.meta.url),{type:'module'});worker.onmessage=e=>got(e.data);
    // a failed worker: everything still missing is rendered here
    worker.onerror=()=>{if(!worker)return;worker=null;const jobs=[...asked].map(k=>k.split('#')).map(([n,v])=>[n,+v]).filter(([n,v])=>!bank.get(n)?.[v]);if(jobs.length)slowRender(jobs)}}catch{worker=null}
  // first one variant of everything short, then the music, then the other variants
  const late=/^(win|lose|death\.boss|waveBoss|levelUp|thunder|loot|streak)/,vars=n=>Math.min(lib.VARIANTS(n),LITE?2:9),F=lib.LIST.fx;
  ask(['click','hover',...F.filter(n=>!late.test(n))]);if(!LITE)ask(['room.music']);askMusic();ask(F.filter(n=>late.test(n)));ask(F,vars,1);ask(lib.LIST.loops.filter(n=>n.startsWith('l.')));askSpace();
}
const askMusic=()=>{if(lib&&cfg.track!=='off'&&cfg.music>0)ask(MUSIC[cfg.track].map(n=>'m.'+n))};
const idle=()=>('requestIdleCallback' in window?requestIdleCallback(begin,{timeout:4000}):setTimeout(begin,800));
if(document.readyState==='complete')setTimeout(idle,1200);else addEventListener('load',()=>setTimeout(idle,1200));

// ---------- mixer ----------
// effects, interface, music and ambience have their own channel. All but the interface pass the "muffle" filter (low
// health, death). The sum goes through a compressor, a limiter and a soft clipper, so it never distorts.
function init(){
  if(ac)return true;
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return false;
  try{ac=new AC({latencyHint:'interactive'})}catch{return false}
  const g=(v=1)=>{const x=ac.createGain();x.gain.value=v;return x},bq=(type,f,q=.7,db=0)=>{const x=ac.createBiquadFilter();x.type=type;x.frequency.value=f;x.Q.value=q;x.gain.value=db;return x},
    dyn=(th,kn,ra,at,re)=>{const c=ac.createDynamicsCompressor();c.threshold.value=th;c.knee.value=kn;c.ratio.value=ra;c.attack.value=at;c.release.value=re;return c},
    wire=(...n)=>{for(let i=1;i<n.length;i++)n[i-1].connect(n[i]);return n[0]};
  const clip=ac.createWaveShaper(),cv=new Float32Array(2049);for(let i=0;i<2049;i++){const x=i/1024-1,a=Math.abs(x);cv[i]=Math.sign(x)*(a<.75?a:.75+.23*Math.tanh((a-.75)/.23))}clip.curve=cv;
  N={out:g(),low:bq('lowshelf',140,.7,0),glue:dyn(-17,12,2.4,.008,.22),lim:dyn(-4,2,20,.001,.09),clip,trim:g(.62),
    muf:bq('lowpass',20000,.5),sfx:g(),ui:g(),mus:g(),amb:g(),duckM:g(),duckA:g(),verbIn:g(),verb:ac.createConvolver(),mverb:LITE?null:ac.createConvolver(),room:''};
  wire(N.out,N.low,N.glue,N.trim,N.lim,N.clip,ac.destination);N.muf.connect(N.out);N.ui.connect(N.out);
  N.sfx.connect(N.muf);wire(N.mus,N.duckM,N.muf);wire(N.amb,N.duckA,N.muf);wire(N.verbIn,bq('highpass',180),N.verb,N.sfx);
  // ping-pong echo of the music, in time with the beat
  const dl=ac.createDelay(1.5),dr=ac.createDelay(1.5),fb=g(.38),pl=ac.createStereoPanner(),pr=ac.createStereoPanner(),tone=bq('lowpass',2600);pl.pan.value=-.7;pr.pan.value=.7;
  N.echo=g(.32);N.dl=dl;N.dr=dr;wire(N.echo,tone,dl,dr,fb,tone);wire(dl,pl,N.mus);wire(dr,pr,N.mus);if(N.mverb)N.mverb.connect(N.mus);
  setRoom();applyVolumes();return true;
}
function applyVolumes(){
  if(!ac)return;const t=ac.currentTime,s=(p,v,k=.03)=>p.setTargetAtTime(v,t,k),q=x=>x*x*.6+x*.4;
  s(N.out.gain,cfg.mute?0:q(cfg.master)*.68);s(N.sfx.gain,q(cfg.sfx)*1.9);s(N.ui.gain,q(cfg.sfx)*1.9);s(N.mus.gain,q(cfg.music)*1.75,.15);s(N.amb.gain,q(cfg.amb)*2,.15);
  // night mode: less bass, and loud and quiet closer together
  s(N.low.gain,cfg.night?-10:-2.5);s(N.glue.threshold,cfg.night?-34:-17);s(N.glue.ratio,cfg.night?5:2.4);s(N.trim.gain,cfg.night?.3:.62);
}
function unlock(){if(!init())return;begin();if(ac.state==='suspended'&&!document.hidden)ac.resume().catch(()=>{});startMusic()}
for(const ev of ['pointerdown','keydown','touchend'])addEventListener(ev,unlock,{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(!ac)return;if(document.hidden)ac.suspend().catch(()=>{});else ac.resume().catch(()=>{})});
const live=()=>ac&&ac.state==='running'&&!cfg.mute;
const hold=(p,t)=>{if(p.cancelAndHoldAtTime)p.cancelAndHoldAtTime(t);else{const v=p.value;p.cancelScheduledValues(t);p.setValueAtTime(v,t)}};
function duck(depth,len){const t=ac.currentTime;for(const [n,k] of [[N.duckM,1],[N.duckA,.7]]){hold(n.gain,t);n.gain.setTargetAtTime(1-depth*k,t,.03);n.gain.setTargetAtTime(1,t+len,.45)}}

// ---------- the arena: room, ambience and what the floor is made of ----------
const SPACE={core:['city','hall','hex'],observ:['city','hall','hex'],citadel:['city','hall','hex'],bastion:['city','temple','stone'],forge:['lava','plant','plates'],archive:['wind','cave','ice'],ice:['wind','cave','ice'],
  sanctum:['temple','temple','stone'],pitch:['crowd','stadium','plates'],harbor:['machine','plant','plates'],yard:['machine','plant','plates'],refinery:['machine','plant','plates'],storm:['storm','open','plates']};
const W={map:'core',on:false,bed:null,thunder:8,muf:20000};
const sp=()=>SPACE[W.map]||SPACE.core;
function askSpace(){if(!lib)return;ask(['room.'+sp()[1]]);if(W.on&&cfg.amb>0)ask(['amb.'+sp()[0]])}
// a convolver only takes a buffer with the sample rate of the device
function fit(b){const k=b.sampleRate/ac.sampleRate;if(k===1)return b;const n=Math.floor(b.length/k),o=new AudioBuffer({length:n,numberOfChannels:b.numberOfChannels,sampleRate:ac.sampleRate});
  for(let c=0;c<b.numberOfChannels;c++){const x=b.getChannelData(c),y=o.getChannelData(c);for(let i=0;i<n;i++){const p=i*k,j=Math.floor(p);y[i]=(x[j]+((x[j+1]||0)-x[j])*(p-j))*k}}return o}
function setRoom(){if(!N)return;const n='room.'+sp()[1],b=bank.get(n)?.[0];if(b&&N.room!==n){N.verb.normalize=false;N.verb.buffer=fit(b);N.room=n}
  const m=bank.get('room.music')?.[0];if(m&&N.mverb&&!N.mverb.buffer){N.mverb.normalize=false;N.mverb.buffer=fit(m)}}
function stopBed(){if(!W.bed)return;const {s,g}=W.bed,t=ac.currentTime;hold(g.gain,t);g.gain.setTargetAtTime(0,t,.4);s.stop(t+2.5);W.bed=null}
// called every frame. map: the arena; on: a match is running; hp: 0–1; dead; tension 0–1 drives the music
export function world({map,on,hp=1,dead=false,tension=0},dt){
  if(map!==W.map||on!==W.on){if(ac&&(map!==W.map||!on))stopBed();W.map=map;W.on=on;askSpace();setRoom()}
  MU.tension=tension;if(!live())return;const t=ac.currentTime;
  const n='amb.'+sp()[0],b=bank.get(n)?.[0];
  if(on&&!W.bed&&b&&cfg.amb>0){const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;s.loop=true;g.gain.value=0;g.gain.setTargetAtTime(1,t,1.2);s.connect(g);g.connect(N.amb);s.start(t,Math.random()*b.duration);W.bed={s,g}}
  if(on&&sp()[0]==='storm'&&(W.thunder-=dt)<0){W.thunder=rnd(9,22);voice('thunder',{bus:N.amb,vol:rnd(.8,2.2),pan:rnd(-.6,.6),prio:1})}
  const f=!on?20000:dead?750:hp<.25?3200+hp*22000:20000;if(f!==W.muf){W.muf=f;N.muf.frequency.setTargetAtTime(f,t,dead?.08:.35)}
  for(const [id,E] of loops)if(E.seen<t-.3){loops.delete(id);E.g.gain.setTargetAtTime(0,t,.08);E.s.stop(t+.6)}
}
const L={x:0,z:0,on:false};
export function listener(x,z,on){L.x=x;L.z=z;L.on=on}
function spatial(p,range=42){
  if(!p||p.x==null)return{v:1,pan:0,far:0};
  const dx=p.x-L.x,dz=p.z-L.z,d=Math.hypot(dx,dz);if(d>range)return null;
  const k=1-d/range;return{v:k*k*.8+.2*k,pan:clamp(dx/22,-.85,.85),far:1-k};
}
// continuous sound of a thing in the arena (fire, laser, cart). Call it every frame; it stops by itself when you do not
const loops=new Map();
export function emit(id,name,x,z,vol=1,rate=1,range=20){
  if(!live()||!L.on)return;let E=loops.get(id);const s=spatial({x,z},range),t=ac.currentTime;if(!s){return}
  if(!E){const b=bank.get('l.'+name)?.[0];if(!b||loops.size>=(LITE?4:8))return;const src=ac.createBufferSource(),g=ac.createGain(),p=ac.createStereoPanner();src.buffer=b;src.loop=true;g.gain.value=0;src.connect(g);g.connect(p);p.connect(N.sfx);src.start(t,Math.random()*b.duration);loops.set(id,E={s:src,g,p,at:0})}
  E.seen=t;if(t-E.at<.06)return;E.at=t;E.g.gain.setTargetAtTime(vol*s.v,t,.05);E.p.pan.setTargetAtTime(s.pan,t,.05);E.s.playbackRate.setTargetAtTime(rate,t,.1);
}

// ---------- voices ----------
const voices=[],last=new Map(),lastV=new Map();
function gate(key,gap){const t=ac.currentTime;if(t-(last.get(key)??-9)<gap)return false;last.set(key,t);return true}
function voice(name,{bus,vol=1,pan=0,rate=1,verb=0,cut=0,prio=1,at=0}){
  const B=bank.get(name);if(!B)return null;let list=B.filter(Boolean),b=pick(list);if(list.length>1&&b===lastV.get(name))b=list[(list.indexOf(b)+1)%list.length];lastV.set(name,b);
  // no free voice: the least important and quietest one ends, unless the new one is even less important
  if(voices.length>=MAXV){let w=voices[0];for(const v of voices)if(v.prio<w.prio||v.prio===w.prio&&v.vol<w.vol)w=v;if(w.prio>prio||w.prio===prio&&w.vol>vol)return null;
    const t=ac.currentTime;w.g.gain.setTargetAtTime(0,t,.01);w.s.stop(t+.06);voices.splice(voices.indexOf(w),1)}
  const t=ac.currentTime+at,s=ac.createBufferSource(),g=ac.createGain(),p=ac.createStereoPanner();s.buffer=b;s.playbackRate.value=rate;g.gain.value=vol;p.pan.value=clamp(pan,-1,1);
  if(cut){const f=ac.createBiquadFilter();f.type='lowpass';f.frequency.value=cut;f.Q.value=.4;s.connect(f);f.connect(g)}else s.connect(g);g.connect(p);p.connect(bus);
  if(verb){const r=ac.createGain();r.gain.value=verb;p.connect(r);r.connect(N.verbIn)}
  const V={s,g,vol,prio};voices.push(V);s.onended=()=>{const i=voices.indexOf(V);if(i>=0)voices.splice(i,1);p.disconnect()};s.start(t);return V;
}
// the sound of an event: the buffer, how much its pitch may vary, importance 0–3 and what it does to the music
const HERO=new Set(['striker','guardian','technician','pyro','cryo','hook']);
// never muffled, not even after your own death
const CLEAR=new Set(['died','ping','msg','win','lose']);
const MAP={
  shot:o=>['shot.'+(HERO.has(o.k)&&o.k!=='guardian'&&o.k!=='hook'?o.k:'drone'),.05,1],heavyShot:o=>['shot.heavy',.05,2,0,0,o.boss?.85:1.05],
  swing:o=>[o.boss?'swing.boss':o.k==='guardian'||o.k==='hook'?'swing.'+o.k:'swing.npc',.06,1],
  hit:()=>['hit',.08,0],hitOut:o=>o.big?['hitBig',.03,3]:['hitOut',.03,2],hitIn:()=>['hitIn',.05,3],
  death:o=>[o.npc?'death.npc':'death',.05,o.npc?1:2],bossDeath:()=>['death.boss',0,3,.7,1.8],died:()=>['died',0,3,.85,1.6],kill:()=>['kill',0,3,.25,.3],streak:o=>['streak.'+clamp(o.n||2,2,6),0,3,.4,.7],
  cast:o=>['cast.'+(HERO.has(o.k)?o.k:'striker'),.02,2,0,0,[1,1.122,.891][o.slot|0]||1],ult:o=>['ult.'+(HERO.has(o.k)?o.k:'striker'),.01,3,.45,.9],evade:o=>[o.k==='technician'||o.k==='guardian'?'evade.'+o.k:'evade',.05,1],
  boom:o=>{const s=o.s||1;return s<.8?['boom.s',.07,1]:s<1.9?['boom.m',.05,2,.25,.3]:['boom.l',.03,3,.5,.9]},zap:()=>['zap',.07,1],bolt:()=>['bolt',.06,2],
  step:o=>o.boss?['step.boss',.05,1]:['step.'+sp()[2],.1,0],
  relicUp:()=>['relicUp',0,3,.5,1.5],relicMine:()=>['relicMine',0,3,.6,1.3],relicFoe:()=>['relicFoe',0,3,.6,1.3],warn:()=>['warn',0,3,.3,.5],wave:o=>[o.b?'waveBoss':'wave',0,3,.6,1.4],clear:()=>['clear',0,3,.4,1],
  point:o=>[o.mine?'point.mine':'point.foe',0,2,.3,.6],loot:o=>['loot.'+clamp(o.r|0,0,5),0,2],ping:o=>[o.danger?'pingDanger':'ping',0,3],
  win:()=>['win',0,3,.95,3.5],lose:()=>['lose',0,3,.95,3.2],levelUp:()=>['levelUp',0,3,.6,1.6],go:()=>['go',0,3,.4,.8],ultReady:()=>['ultReady',0,3,.25,.5],heart:()=>['heart',0,2],
  tactic:()=>['tactic',.04,1],jump:()=>['jump',.04,1],warp:()=>['warp',.03,2],land:()=>['land',.07,1]};
export function play(name,pos=null,o={}){
  if(!live())return;if(!gate(name+(o.key||''),o.gap??.03))return;
  const s=o.ui||!L.on?{v:1,pan:0,far:0}:spatial(pos,o.range);if(!s)return;
  const [n,vary=0,prio=2,dk=0,len=0,rate=1]=MAP[name]?.(o)||[name];
  // many sounds at once: each new one a little quieter
  const crowd=voices.length>12?1-Math.min(.35,(voices.length-12)*.02):1,vol=(o.vol??1)*s.v*(o.ui?1:crowd);if(vol<.02)return;
  const V=voice(n,{bus:o.ui&&(!L.on||o.dry||CLEAR.has(name))?N.ui:N.sfx,vol,pan:s.pan,rate:rate*(o.rate||1)*(1+rnd(-vary,vary)),verb:o.dry?0:(o.ui?.1:.16)+s.far*.5,cut:s.far>.25?18000*(1-s.far)**1.5+1400:0,prio:prio+(o.ui?1:0)});
  if(V&&dk&&s.v>.4)duck(dk*s.v,len);
}

// ---------- music ----------
// a chord per bar in A minor (two bars in ambient), eight chords in a phrase; a boss gets a darker progression
const Am=[45,52,57,60],F=[41,53,57,60],C=[48,55,60,64],G=[43,55,59,62],Dm=[38,53,57,62],Em=[40,52,55,59],Bb=[46,53,58,62],E=[40,52,56,59];
const PROG={calm:[Am,F,C,G,Am,F,Dm,Em],match:[Am,Am,F,G,Am,C,Dm,E],boss:[Am,Bb,Am,F,Am,Bb,Dm,E]};
const BPM={ambient:{calm:58,match:76,boss:84},synth:{calm:86,match:104,boss:116},pulse:{calm:98,match:122,boss:128}};
// melodies: [step in two bars, chord tone, octave up, length in steps]
const MEL=[[[0,2,1,6],[6,3,1,2],[8,1,1,8],[20,2,1,4],[24,3,1,6]],[[0,3,1,4],[4,2,1,4],[8,3,1,3],[11,1,2,5],[18,3,1,2],[20,2,1,4],[24,1,1,8]],[[2,1,2,4],[8,3,1,6],[16,2,1,3],[19,3,1,3],[22,1,2,8]]];
const ROOT={pad:57,choir:57,bass:33,sub:33,pluck:69,bell:81,lead:69,stab:57,acid:45};
const MU={on:false,want:'calm',state:'calm',silent:false,step:0,next:0,tension:0,I:.3,L:null};
export function mood(m){MU.want=m;if(MU.on&&(m==='off'||MU.silent))MU.dirty=true}
const target=()=>{let m=MU.want;if((m==='match'||m==='boss')&&!cfg.inMatch)m='off';return cfg.track==='off'?'off':m};
function startMusic(){
  if(MU.on||!ac)return;MU.on=true;const g=(v,to)=>{const x=ac.createGain();x.gain.value=v;x.connect(to);return x};
  MU.all=g(1,N.mus);MU.pump=g(1,MU.all);MU.L={pad:g(1,MU.pump),arp:g(1,MU.pump),bass:g(1,MU.pump),lead:g(1,MU.all),drums:g(1,MU.all)};
  for(const [k,v] of [['pad',.5],['arp',.35],['lead',.5],['drums',.07]])if(N.mverb)MU.L[k].connect(g(v,N.mverb));MU.L.arp.connect(N.echo);MU.L.lead.connect(N.echo);
  MU.next=ac.currentTime+.1;enter(target());setInterval(schedule,30);
}
// moves to another mood: the clock starts a new phrase
function enter(m){const was=MU.silent?'off':MU.state,t=Math.max(ac.currentTime,MU.next);MU.silent=m==='off';MU.dirty=false;
  hold(MU.all.gain,ac.currentTime);MU.all.gain.setTargetAtTime(MU.silent?0:1,ac.currentTime,MU.silent?.35:.05);if(MU.silent)return;
  if(m===MU.state&&was!=='off'&&MU.step)return;MU.state=m;MU.step=0;MU.I=m==='calm'?.3:.45;
  const beat=60/BPM[cfg.track][m];N.dl.delayTime.setTargetAtTime(beat*.75,t,.05);N.dr.delayTime.setTargetAtTime(beat*.75,t,.05);
  if(was!=='off'&&was!==m&&m!=='calm')note('drums','impact',t,0,.55)}
function schedule(){
  if(!live()||cfg.music<=0||cfg.track==='off'){if(ac)MU.next=ac.currentTime+.05;if(ac&&cfg.track==='off'&&!MU.silent)enter('off');return}
  const now=ac.currentTime;if(MU.next<now)MU.next=now+.03;const m=target();if(MU.dirty||m==='off'&&!MU.silent)enter(m);
  while(MU.next<now+.22){
    if(!MU.silent){if(m!=='off'&&m!==MU.state&&MU.step%4===0)enter(m);
      if(MU.step%16===0)MU.I=MU.state==='calm'?.3:MU.I+(clamp(MU.tension,0,1)-MU.I)*.6;
      const b=60/BPM[cfg.track][MU.state]/4,sw=MU.step%2&&cfg.track==='ambient'?b*.12:0;try{SONG[cfg.track](MU.step%16,Math.floor(MU.step/16),MU.next+sw,b,MU.I,MU.state)}catch(e){console.warn(e)}
      MU.next+=b;MU.step=(MU.step+1)%4096}
    else MU.next=now+.3}
}
function note(layer,name,t,midi,gain,dur=0,{cut=0,cut2=0,pan=0}={}){
  const b=bank.get('m.'+name)?.[0];if(!b)return;const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;if(midi)s.playbackRate.value=2**((midi-ROOT[name])/12);
  let o=s;if(cut){const f=ac.createBiquadFilter();f.type='lowpass';f.Q.value=1;f.frequency.setValueAtTime(cut,t);if(cut2)f.frequency.linearRampToValueAtTime(cut2,t+(dur||1));o.connect(f);o=f}
  if(pan){const p=ac.createStereoPanner();p.pan.value=pan;o.connect(p);o=p}
  o.connect(g);g.connect(MU.L[layer]);g.gain.setValueAtTime(gain,t);s.start(t);if(dur){g.gain.setTargetAtTime(0,t+dur,.06);s.stop(t+dur+.4)}s.onended=()=>g.disconnect();
}
// the kick makes room for itself: pads and bass dip for a moment
function kick(t,g,b,depth,name='kick'){note('drums',name,t,0,g);const p=MU.pump.gain;p.setTargetAtTime(1-depth,t,.006);p.setTargetAtTime(1,t+.05,b*1.3)}
const chordOf=(st,i)=>PROG[st][i%8],deep=m=>m>=43?m-12:m;
const melody=(k,s,bar,ch,f)=>{const at=s+(bar%2)*16;for(const [x,i,o,l] of MEL[k%3])if(x===at)f(ch[i]+12*o,l)};
const SONG={
  // wide pads and glass; in a match a slow pulse of soft drums, with a boss war drums and a choir
  ambient(s,bar,t,b,I,st){
    const ch=chordOf(st,bar>>1),ph=bar>>4,boss=st==='boss',fight=st!=='calm',D=b*22;
    // every bar a new layer over the one that is fading, so the pads never stop
    if(s===0){for(const [i,m] of ch.entries())note('pad','pad',t,i?m:m+12,i?.36:.26,D,{cut:fight?1500:1900,cut2:fight?900:2600});note('bass','sub',t,deep(ch[0]),.5,D);
      if(boss||(bar>>1)%4>1||I>.7)for(const m of ch.slice(1,3))note('pad','choir',t,m+(boss?0:12),boss?.55:.3,D)}
    if((bar>>2)%2===0)melody(ph,s,bar,ch,(m,l)=>note('lead','bell',t,m+12,.34,0,{pan:(l%3-1)*.4}));
    if(!fight){if(s===8&&bar%4===3)note('arp','bell',t,ch[3]+24,.16);return}
    if(s===0||s===10&&I>.3)kick(t,boss?.95:.75,b,.22,'kickSoft');
    if(s%2===1&&I>.35)note('drums','shaker',t,0,s%4===3?.7:.4,0,{pan:.3});
    if(s%2===0&&(I>.5||boss))note('bass','bass',t,deep(ch[0]),s%8?.2:.34,b*1.7,{cut:260+500*I});
    if(I>.6&&s%2===0)note('arp','pluck',t,ch[[1,2,3,2,1,3,2,3][s>>1]]+12,.26,0,{cut:900+2200*I,pan:s%4?.4:-.4});
    if(I>.55&&s===8)note('drums','clap',t,0,.35);
    if(boss){const P=I>.6?[0,3,6,8,10,12,14]:[0,6,10,12];if(P.includes(s))note('drums','tom',t,0,s?.42:.6,0,{pan:(s%3-1)*.45});if(s===0&&bar%8===0)note('drums','impact',t,0,.5)}
  },
  // arpeggios over a driving bass, a gated snare and a lead that comes in when it gets tight
  synth(s,bar,t,b,I,st){
    const ch=chordOf(st,bar),boss=st==='boss',fight=st!=='calm',sec=bar%16,B=sec>7,fill=fight&&bar%8===7;
    if(s===0)for(const m of ch.slice(1))note('pad','pad',t,m,fight?.3:.42,b*16,{cut:fight?1300:1900,cut2:B?2600:1200});
    if(!fight){if(s===0)note('bass','bass',t,deep(ch[0]),.3,b*10,{cut:420});if(s%4===2||s%8===0)note('arp','pluck',t,ch[[1,3,2,3][(s>>2)%4]]+12,.3,0,{cut:2200,pan:s%8?.4:-.4});
      if(B)melody(bar>>4,s,bar,ch,m=>note('lead','bell',t,m+12,.26));return}
    if(s%2===0)note('bass','bass',t,deep(ch[0])+(s%8===6?12:0),s%4===2?.5:.38,b*1.6,{cut:500+1500*I});
    if(I>.25||s%2===0)note('arp','pluck',t,ch[[1,2,3,2,3,1,2,3][s%8]]+(B&&s%16>7?24:12),s%4?.22:.32,0,{cut:900+3800*I,pan:s%2?.45:-.45});
    if(s%4===0&&!(fill&&s>7)&&(boss||s%8===0||I>.4))kick(t,.62,b,.4);if(s===10&&!boss&&I>.55)kick(t,.45,b,.3);
    if(s===4||s===12)note('drums','snare',t,0,.55);if(fill&&s>9)note('drums',s%2?'snare':'tom',t,0,.2+.04*(s-9),0,{pan:(s-12)*.18});
    if(s%2===0||I>.6)note('drums','hat',t,0,s%4===2?.55:.3,0,{pan:.2});if(I>.5&&s%4===2)note('drums','hatOpen',t,0,.4,b*1.5,{pan:-.2});
    if(s===0&&sec===0)note('drums','crash',t,0,.5);if(s===0&&bar%8===6&&I>.4)note('arp','riser',t,0,.5,b*30);
    if(B&&(I>.5||boss)||I>.8)melody(1+(bar>>4),s,bar,ch,(m,l)=>note('lead','lead',t,m,.42,b*l*.95));
  },
  // four on the floor, a rolling bass, stabs and an acid line that opens up with the tension
  pulse(s,bar,t,b,I,st){
    const ch=chordOf(st,bar>>1),boss=st==='boss',fight=st!=='calm',sec=bar%16,B=sec>7,fill=fight&&bar%8===7&&s>11;
    if(s===0&&bar%2===0)for(const m of ch.slice(1))note('pad','pad',t,m,fight?.2:.36,b*32,{cut:700,cut2:B?2200:900});
    if(s%4===0&&!fill)kick(t,fight?.72:.4,b,fight?.5:.3);
    if(s%4)note('bass','bass',t,deep(ch[0]),(s%4===2?.46:.28)*(fight?1:.6),b*.9,{cut:280+900*I});
    if(!fight){if(s===8&&bar%2)note('arp','stab',t,ch[1],.16,0,{cut:1200});if(s%4===2)note('drums','shaker',t,0,.5);if(B)melody(bar>>4,s,bar,ch,m=>note('lead','bell',t,m+12,.22));return}
    if(s%4===2)note('drums','hatOpen',t,0,.5,b*1.3);if(I>.35)note('drums','hat',t,0,s%2?.4:.22,0,{pan:.25});if(s===4||s===12)note('drums','clap',t,0,.5);
    if([3,6,11].includes(s)&&(bar%2||I>.6))note('arp','stab',t,ch[1]+(boss?0:12),.3,0,{cut:900+3200*I,pan:s%2?.3:-.3});
    if((I>.55||boss)&&(s*7+bar)%5<3)note('arp','acid',t,[ch[0],ch[0]+12,ch[1],ch[0],ch[3]][(s*3+bar)%5],.3,b*.95,{cut:500+3600*I*(.5+.5*Math.sin(bar*.7+s*.2)),pan:-.15});
    if(fill)note('drums','clap',t,0,.2+.08*(s-11));if(s===0&&sec===0)note('drums','crash',t,0,.45);if(s===0&&bar%8===6&&I>.35)note('arp','riser',t,0,.55,b*30);if(s===0&&boss&&bar%8===0)note('drums','impact',t,0,.5);
  }};

// ---------- settings ----------
export const settings=()=>({...cfg});
const subs=new Set();export const onChange=f=>subs.add(f);
export function set(k,val){
  if(k==='mute'||k==='inMatch'||k==='night')cfg[k]=!!val;else if(k==='track'){if(Object.hasOwn(TRACKS,val)&&val!==cfg.track){cfg.track=val;MU.step=0;MU.dirty=true}}
  else if(k in DEF)cfg[k]=clamp(+val||0,0,1);
  store.set('audio2',cfg);applyVolumes();if(!cfg.mute&&ac)begin();askMusic();askSpace();if(ac&&cfg.amb<=0)stopBed();
  if(!cfg.mute&&ac?.state==='suspended'&&!document.hidden)ac.resume().catch(()=>{});
  for(const f of subs)f();
}
export const toggleMute=()=>set('mute',!cfg.mute);
export function panelHTML(){
  const sl=(k,n)=>`<label class="vol"><span>${n}</span><input type="range" min="0" max="100" step="5" data-vol="${k}" value="${Math.round(cfg[k]*100)}"><b>${Math.round(cfg[k]*100)}</b></label>`;
  return`<div class="sndp">${sl('master','Celkem')}${sl('sfx','Efekty')}${sl('amb','Prostředí')}${sl('music','Hudba')}
    <div class="vol"><span>Styl</span><div class="seg" data-track>${Object.entries(TRACKS).map(([k,n])=>`<button type="button" data-tr="${k}" aria-pressed="${cfg.track===k}">${n}</button>`).join('')}</div></div>
    <label class="chk"><input type="checkbox" data-snd="inMatch" ${cfg.inMatch?'checked':''}> Hudba i během zápasu</label>
    <label class="chk"><input type="checkbox" data-snd="night" ${cfg.night?'checked':''}> Noční režim: slabší basy a výbuchy</label>
    <button type="button" class="ghost sm" data-mute aria-pressed="${cfg.mute}">${cfg.mute?'Zvuk vypnutý · zapnout':'Vypnout veškerý zvuk'}</button><small class="help">Klávesa M zvuk rychle vypne a zapne.</small></div>`;
}
export function bindPanel(root){
  root.querySelectorAll('[data-vol]').forEach(i=>{i.oninput=()=>{set(i.dataset.vol,i.value/100);i.nextElementSibling.textContent=i.value};
    // a sample after moving the slider, so the volume can be judged
    i.onchange=()=>{if(i.dataset.vol==='sfx'||i.dataset.vol==='master')play('shot',null,{ui:true,k:'striker'})}});
  root.querySelectorAll('[data-tr]').forEach(b=>b.onclick=()=>{set('track',b.dataset.tr);root.querySelectorAll('[data-tr]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.tr===cfg.track))});
  root.querySelectorAll('[data-snd]').forEach(c=>c.onchange=()=>set(c.dataset.snd,c.checked));
  const m=root.querySelector('[data-mute]');if(m)m.onclick=()=>{toggleMute();m.setAttribute('aria-pressed',cfg.mute);m.textContent=cfg.mute?'Zvuk vypnutý · zapnout':'Vypnout veškerý zvuk'};
}