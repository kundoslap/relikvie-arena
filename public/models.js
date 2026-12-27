// Relikvie Aréna — 3D models (heroes with skins, NPCs, bosses) and map environments.
import * as THREE from 'three';
import {CLASSES,NPCS,BOSSES,MAPS,TEAM_COL,skinOf,heightAt} from './sim.js';
import {heroBody,foeBody,partGeo} from './heroes.js';
import {LOOKS,floorMaterial,floorPaint,panelMaterial,surroundings,mapEnv,lavaFrag,spotTex,rbox,prism,mergeStatic,rimLight,armorLight,shellMat,areaMat,FX_GEO,fxTime} from './gfx.js';
const PORTAL_COL=[0x7df9ff,0xff7de9];

export const HDR=(c,k=2.4)=>new THREE.Color(c).multiplyScalar(k);
export const DISC_GEO=new THREE.CircleGeometry(1,40);DISC_GEO.userData.shared=true;
const rnd=(a,b)=>a+Math.random()*(b-a);

// ---------- shared model pieces ----------
// o: optional skin finish — metal (0..1, polished armour), dark (suit colour), accent (second armour colour)
function kit(armorCol,glowCol,team,o={}){
  const metal=o.metal??0,rim=TEAM_COL[team]??glowCol,tone=(c,k)=>{const q=new THREE.Color(c),h={};q.getHSL(h);return q.setHSL(h.h,Math.min(1,h.s*1.5),Math.min(.52,Math.max(h.l*k,o.min??.21)))};
  const lit=o.vc?armorLight:(m,c,k)=>rimLight(m,c,k);
  const armor=lit(new THREE.MeshStandardMaterial({color:tone(armorCol,1.3),metalness:.22+.6*metal,roughness:.38-.2*metal,envMapIntensity:1.05+.6*metal,vertexColors:!!o.vc,transparent:true,emissive:0x000000}),rim,o.rim??.75,[1,1,0]);
  const dark=lit(new THREE.MeshStandardMaterial({color:o.dark!=null?new THREE.Color(o.dark).multiplyScalar(1.5):0x232a3a,metalness:.35,roughness:.55,envMapIntensity:.9,vertexColors:!!o.vc,transparent:true,side:o.vc?THREE.FrontSide:THREE.DoubleSide,emissive:0x000000}),rim,.5,[0,.4,1]);
  const accent=lit(new THREE.MeshStandardMaterial({color:o.accent!=null?tone(o.accent,1.35):tone(armorCol,.6).lerp(new THREE.Color(0x2b3346),.62),metalness:.45+.45*metal,roughness:.32-.15*metal,envMapIntensity:1.25+.6*metal,vertexColors:!!o.vc,transparent:true,side:o.vc?THREE.FrontSide:THREE.DoubleSide,emissive:0x000000}),rim,.75,[.6,1,0]);
  const glow=new THREE.MeshBasicMaterial({color:HDR(glowCol,2.1),transparent:true,side:THREE.DoubleSide});
  const tglow=new THREE.MeshBasicMaterial({color:HDR(TEAM_COL[team]??0xffffff,1.9),transparent:true,side:THREE.DoubleSide});
  return{armor,dark,accent,glow,tglow,mats:[armor,dark,accent,glow,tglow],flash:[armor,dark,accent]};
}
// tx, tz: how wide the lower end is compared with the upper one
function box(p,w,h,d,m,x,y,z,tx=1,tz=tx){const me=new THREE.Mesh(rbox(w,h,d,undefined,tx,tz),m);me.position.set(x,y,z);me.castShadow=true;p.add(me);return me}
function mesh(p,g,m,x=0,y=0,z=0){const me=new THREE.Mesh(g,m);me.position.set(x,y,z);me.castShadow=true;p.add(me);return me}
function common(root,K,team,scale,radius){
  const lie=(geo,mat,y,s)=>{const o=new THREE.Mesh(geo,mat);o.rotation.x=-Math.PI/2;o.position.y=y;o.scale.setScalar(s);root.add(o);return o};
  const floorGlow=(c,k,op=1)=>{const q=new THREE.MeshBasicMaterial({color:HDR(c,k),vertexColors:true,transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});K.mats.push(q);return q};
  lie(DISC_GEO,new THREE.MeshBasicMaterial({color:0,map:spotTex(),transparent:true,opacity:.6,depthWrite:false}),.03,radius*2.3);
  const ring=lie(FX_GEO.ring,floorGlow(TEAM_COL[team]??0xffffff,2),.05,radius*1.5);
  const meRing=lie(new THREE.RingGeometry(radius*1.72,radius*1.84,4,1,0,Math.PI*2),K.tglow,.05,1);meRing.geometry.dispose();
  // your own hero: four gold brackets around the feet
  meRing.geometry=(()=>{const g=new THREE.BufferGeometry(),p=[],ix=[];for(let q=0;q<4;q++)for(let i=0;i<8;i++){const at=k=>q*Math.PI/2+Math.PI/4+(k/8-.5)*.8,a=at(i),b=at(i+1),n=p.length/3,r0=radius*1.72,r1=radius*1.86;p.push(Math.cos(a)*r0,Math.sin(a)*r0,0,Math.cos(a)*r1,Math.sin(a)*r1,0,Math.cos(b)*r0,Math.sin(b)*r0,0,Math.cos(b)*r1,Math.sin(b)*r1,0);ix.push(n,n+1,n+2,n+2,n+1,n+3)}g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setIndex(ix);return g})();
  meRing.material=new THREE.MeshBasicMaterial({color:HDR(0xffc66d,2),transparent:true,side:THREE.DoubleSide});
  const bubble=new THREE.Mesh(new THREE.SphereGeometry(radius*1.9,28,18),shellMat(TEAM_COL[team]??0xffffff,2.2));bubble.position.y=1.2*scale;root.add(bubble);
  const halo=new THREE.Mesh(new THREE.TorusGeometry(.42,.045,6,24),new THREE.MeshBasicMaterial({color:HDR(0xffc66d,2.6)}));halo.rotation.x=Math.PI/2;halo.position.y=2.75*scale;root.add(halo);
  const stun=new THREE.Mesh(new THREE.TorusGeometry(.32*scale,.03,4,5),new THREE.MeshBasicMaterial({color:HDR(0xfff2a0,2.4)}));stun.rotation.x=Math.PI/2;stun.position.y=2.5*scale;root.add(stun);
  return{bubble,halo,stun,meRing,ring};
}

// ---------- heroes ----------
// The model comes from /models/ (see heroes.js). Until it is there, a plain figure in the hero's colours stands in.
const RADIUS={striker:.68,guardian:.94,technician:.71,pyro:.76,cryo:.68,hook:.8};
export function buildHero(k,team,skinKey){
  const skin=skinOf(k,skinKey),K=kit(skin.armor,skin.glow,team,{metal:skin.metal,dark:skin.dark,accent:skin.accent,vc:true}),root=new THREE.Group(),body=new THREE.Group();root.add(body);body.scale.setScalar(1.08);
  let cape=null;if(skin.cape!=null){cape=armorLight(new THREE.MeshStandardMaterial({color:new THREE.Color(skin.cape).multiplyScalar(1.4),metalness:.1,roughness:.75,vertexColors:true,transparent:true}),TEAM_COL[team]??skin.glow,.5,[0,.6,.5]);K.mats.push(cape);K.flash.push(cape)}
  const C=common(root,K,team,1,RADIUS[k]||.7);
  const M={root,body,drone:null,hero:null,...C,mats:K.mats,flash:K.flash,height:2.4,fx:skin.fx||null};
  M.ready=bring(root,body,K,()=>heroBody(k,skin,[K.armor,K.dark,K.accent,K.glow,K.tglow,cape||K.dark],body),h=>{M.hero=h.player;M.hero.w=Math.sqrt((CLASSES[k]?.mass||100)/100);if(h.drone){M.drone=h.drone;root.add(h.drone)}});
  return M;
}

// ---------- machines ----------
// Loads a model into `body`. A plain figure stands in when that takes longer than a moment or fails, so nobody is ever
// invisible; a failed download is tried again every few seconds and the figure is then exchanged for the model.
function bring(root,body,K,load,done,w){
  let fig=null,ok=false,n=0;const show=()=>{if(!ok&&!fig)fig=standIn(body,K,w)};setTimeout(()=>{if(root.parent)show()},700);
  const go=()=>load().then(r=>{ok=true;if(fig){fig.remove();fig=null}done(r)},e=>{show();if(!n)console.error('Model se nenačetl, zkusím to znovu:',e.message);if(n++<40)setTimeout(()=>{if(root.parent)go()},3000)});
  return go();
}
// It has materials of its own: the shader of the armour needs the shading stored in the real models.
function standIn(body,K,w=.7){
  const g=new THREE.Group(),own=[K.armor,K.dark].map(m=>new THREE.MeshStandardMaterial({color:m.color,metalness:.25,roughness:.5,transparent:true})),[armor,dark]=own,glow=K.glow;K.mats.push(...own);K.flash.push(...own);body.add(g);
  box(g,w,.75,w*.6,armor,0,1.4,0,.7);box(g,.36,.36,.36,armor,0,1.98,0);box(g,.3,.06,.04,glow,0,2,.18);for(const s of [-1,1]){box(g,.22,1,.26,dark,s*w*.26,.52,0);box(g,.18,.75,.2,dark,s*w*.66,1.4,0)}
  return{remove(){body.remove(g);for(const m of own){for(const l of [K.mats,K.flash]){const i=l.indexOf(m);if(i>=0)l.splice(i,1)}m.dispose()}}};
}
// connects the bones the game turns: legs and arms swing, knees follow
function limbs(M,b){Object.assign(M,{bones:b,legL:b.legL||null,legR:b.legR||null,armL:b.armL||null,armR:b.armR||null})}
function knees(M,amp){const b=M.bones;if(!b?.shinL)return;for(const s of ['L','R']){const l=b['leg'+s].rotation.x,k=.08+Math.max(0,l)*1.1+amp*.12;b['shin'+s].rotation.x=k;b['foot'+s].rotation.x=-(k+l)*.6;b['fore'+s].rotation.x=-.28-amp*.25+Math.min(0,b['arm'+s].rotation.x+.4)*.2}}

// ---------- NPCs ----------
const NPC_SIZE={brute:[1.3,0],drone:[1,1.4],sentinel:[1,0],warden:[1,1.5],repair:[1,1.3],shard:[1,1.6],fshard:[1,1.6],dummy:[1.4,0]};
export function buildNpc(key,team){
  const C=NPCS[key],K=kit(0x3a2630,C.color,team,{vc:true,min:.15,rim:.5}),root=new THREE.Group(),body=new THREE.Group(),[scale,hover]=NPC_SIZE[key]||[1,0],crystal=key==='shard'||key==='fshard';root.add(body);
  let tg=K.tglow;
  if(crystal){tg=new THREE.MeshStandardMaterial({color:C.color,emissive:C.color,emissiveIntensity:.75,metalness:.1,roughness:.1,transparent:true,opacity:.9});K.mats.push(tg);
    const beam=mesh(root,new THREE.CylinderGeometry(.06,.06,8,6,1,true),new THREE.MeshBasicMaterial({color:HDR(C.color,1.6),transparent:true,opacity:.5}));beam.position.y=4;beam.castShadow=false}
  body.scale.setScalar(scale);body.position.y=hover;
  const M={root,body,bones:null,legL:null,legR:null,armL:null,armR:null,...common(root,K,team,scale,C.radius),mats:K.mats,flash:K.flash,hover,height:(hover?hover+.6:2.2*scale),
    anim(dt,t,sp,amp){if(hover)body.position.y=hover+Math.sin(t*3+root.id)*.12;const b=M.bones;if(!b)return;
      if(b.spin){if(key==='repair')b.spin.rotation.z+=dt*2;else b.spin.rotation.y+=dt*(key==='dummy'?.6:key==='warden'?1.2:2.6)}
      if(b.head&&key==='sentinel')b.head.rotation.y=Math.sin(t*.9+root.id)*.12*(1-(amp||0));
      knees(M,amp||0)}};
  M.ready=bring(root,body,K,()=>foeBody('npc',key==='fshard'?'shard':key,[K.armor,K.dark,K.accent,K.glow,tg],body),b=>limbs(M,b));
  return M;
}

// ---------- bosses ----------
const BOSS_SIZE={collector:1.5,armor:1.35,voice:1.3,archivist:1.3,omega:1.45,carrier:1.4,manticore:1.3,seraph:1.25,archon:1.5,matrona:1.25},BOSS_HOVER={voice:2.6,archivist:1.2,seraph:2.2},TAIL=[-.9,.3,.45,.5,.5,.5];
export function buildBoss(key){
  const C=BOSSES[key],K=kit({armor:0x3a2a22,seraph:0x8a8270,carrier:0x2e2218}[key]||0x242230,C.color,1,{vc:true,min:.13,rim:.45}),root=new THREE.Group(),body=new THREE.Group(),scale=BOSS_SIZE[key]||1.25,hover=BOSS_HOVER[key]||0;
  root.add(body);body.scale.setScalar(scale);body.position.y=hover;let all=[];
  const M={root,body,bones:null,legL:null,legR:null,armL:null,armR:null,...common(root,K,1,scale,C.radius),mats:K.mats,flash:K.flash,hover,height:(hover?hover+2:3*scale),boss:true,
    anim(dt,t,sp,amp){
      if(hover)body.position.y=hover+Math.sin(t*1.6)*.25;const b=M.bones;if(!b)return;knees(M,amp);
      if(key==='omega'||key==='archon'){b.r1.rotation.z=t*.5;b.r2.rotation.z=-t*.8}
      if(b.shell){b.r1.rotation.set(t*.8,t*.5,0);b.r2.rotation.set(0,-t*.6,t*.4);b.shell.rotation.y=t*.3;b.core.scale.setScalar(1+Math.sin(t*5)*.08)}
      if(b.pans)b.pans.rotation.z=Math.sin(t*1.5)*.12;
      if(b.halo)b.halo.rotation.z=t*.4;
      if(b.orb){b.orb.scale.setScalar(1+Math.sin(t*4)*.06);b.cage.rotation.y=t*.6}
      if(b.belly)b.belly.scale.setScalar(1+Math.sin(t*2.4)*.025);
      if(b.jaw)b.jaw.rotation.x=.12+.08*Math.sin(t*3)+.25*amp;
      if(b.head&&!b.shell)b.head.rotation.y=Math.sin(t*.7)*.14*(1-amp*.7);
      for(const [n,i,o] of all){
        if(n==='book'){o.rotation.y=t*.7+i/5*Math.PI*2;o.position.y=2.4+Math.sin(t*2+i)*.2}
        else if(n==='tail'){o.rotation.x=TAIL[i]+Math.sin(t*2.3-i*.5)*.06;o.rotation.z=Math.sin(t*1.7-i*.6)*.08}
        else if(n==='wing'){const s=i%2?-1:1;o.rotation.z=s*Math.sin(t*3-(i>>1)*.6)*.16;o.rotation.y=-s*(.12+.1*Math.sin(t*3-(i>>1)*.6-1))}
        else if(key==='matrona'){const q=t*8+(i%2?Math.PI:0)+(i>>1)*2.1;o.rotation.y=Math.sin(q)*.28*amp;o.rotation.z=(i%2?-1:1)*Math.max(0,Math.cos(q))*.22*amp}
        else o.rotation.x=Math.sin(t*8+(i===1||i===2?Math.PI:0))*.42*amp}}};
  M.ready=bring(root,body,K,()=>foeBody('boss-'+key,key,[K.armor,K.dark,K.accent,K.glow,K.tglow],body),b=>{limbs(M,b);all=Object.entries(b).map(([n,o])=>{const m=/^(book|tail|wing|paw)(\d)$/.exec(n);return m&&[m[1],+m[2],o]}).filter(Boolean)},1.3);
  return M;
}

// ---------- parts of the maps ----------
// puts a part made in Blender into `into`: mats = [panels, dark metal, light metal, glow, side glow]
function putPart(into,key,mats,x=0,y=0,z=0,ry=0,sx=1,sy=1,sz=sx,shadow=true){
  const G=partGeo(key);if(!G)return false;
  G.forEach((g,i)=>{if(!g||!mats[i])return;const m=new THREE.Mesh(g,mats[i]);m.position.set(x,y,z);m.rotation.y=ry;m.scale.set(sx,sy,sz);m.castShadow=m.receiveShadow=shadow&&i<3;into.add(m)});return true;
}
// the same for single objects of a match (relic, cart, traps): a group with its own neutral metals and the given light colours
const metals={};
export function partGroup(key,glow,tglow=glow,o={}){
  metals.m??=[[0x5a6684,.45,.38],[0x272e3e,.6,.5],[0x7c88a4,.7,.3]].map(([color,metalness,roughness])=>{const m=new THREE.MeshStandardMaterial({color,metalness,roughness,envMapIntensity:1.1,vertexColors:true});m.userData.shared=true;return m});
  const lit=c=>metals[c]??=(()=>{const m=new THREE.MeshBasicMaterial({color:HDR(c,o.k??2)});m.userData.shared=true;return m})(),g=new THREE.Group();
  if(!putPart(g,key,[...metals.m,lit(glow),lit(tglow)]))g.add(new THREE.Mesh(new THREE.OctahedronGeometry(.4),lit(glow)));
  if(o.s)g.scale.setScalar(o.s);return g;
}

// ---------- map environments ----------
const TILE=12; // metres covered by one repeat of the floor texture
const tileUV=g=>{const p=g.attributes.position,u=g.attributes.uv;for(let i=0;i<p.count;i++)u.setXY(i,p.getX(i)/TILE,p.getY(i)/TILE);return g};
const basic=(c,k=1.8,o={})=>new THREE.MeshBasicMaterial({color:HDR(c,k),...o});
const additive=(c,k,o={})=>basic(c,k,{transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,...o});

export function buildArena(scene,mapKey,hiQ,renderer){
  const map=MAPS[mapKey],T=map.theme,L=LOOKS[mapKey]||LOOKS.core,g=new THREE.Group(),R=map.r,updaters=[];
  scene.fog.color.set(T.fog).lerp(new THREE.Color(L.hz),.1);scene.background=scene.fog.color.clone();
  const env=renderer?mapEnv(renderer,L,T):null;if(env)scene.environment=env;
  // pieces that never move are collected in `still` and joined by material at the end: a map with 150 pillars is then a few draw calls
  const still=new THREE.Group();let into=g;g.add(still);
  const add=(geo,mat,x=0,y=0,z=0,cast)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);if(cast)m.castShadow=m.receiveShadow=true;into.add(m);return m};
  const flat=(geo,mat,x,y,z)=>{const m=add(geo,mat,x,y,z);m.rotation.x=-Math.PI/2;return m};
  // lights: a strong key light from above, a coloured light from the other side that draws the outlines, soft fill
  g.add(new THREE.HemisphereLight(new THREE.Color(L.hz).lerp(new THREE.Color(0xffffff),.72),new THREE.Color(L.base).multiplyScalar(.5),1.9));
  const sun=new THREE.DirectionalLight(L.key,3.8);sun.position.set(16,32,15);
  if(hiQ){sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);const sc=sun.shadow.camera;sc.left=sc.bottom=-R-4;sc.right=sc.top=R+4;sc.near=1;sc.far=90;sun.shadow.bias=-.0006;sun.shadow.normalBias=.04;sun.shadow.radius=3}
  g.add(sun,sun.target);
  const back=new THREE.DirectionalLight(new THREE.Color(T.accent).lerp(new THREE.Color(0xe8eeff),.5),1.6);back.position.set(-14,12,-22);g.add(back,back.target);
  map.bases.forEach((b,i)=>{const l=new THREE.PointLight(TEAM_COL[i],22,18,1.2);l.position.set(b.x,5,b.z);g.add(l)});
  // floor: one material draws the tiles, the running light in the joints and the painted rings
  const F=map.field,FW=F?2*(F.hx+(map.goals?.depth||0))+4:0,FD=F?2*F.hz+4:0,fu={},fm=floorMaterial(L,T,map,hiQ,fu);
  const half=F?Math.max(FW,FD)/2:R+2,FP=floorPaint(map,half,hiQ,TEAM_COL,T.accent);fu.uE.value=half;fu.uPaint.value=FP.paint;fu.uGlow.value=FP.glow;
  fu.t0.value.set(TEAM_COL[0]);fu.t1.value.set(TEAM_COL[1]);
  const floor=flat(tileUV(F?new THREE.PlaneGeometry(FW,FD):new THREE.CircleGeometry(R+2,96)),fm,0,0,0);floor.receiveShadow=true;floor.renderOrder=2;updaters.push((dt,t)=>fu.uT.value=t); // after the things that stand on it
  // the platform the arena stands on, floating above the city
  const wallCol=new THREE.Color(L.base).multiplyScalar(.62),hull=panelMaterial(wallCol,L.style==='ice'?'plates':L.style,hiQ,{h:1,scale:.1});
  if(F){add(new THREE.BoxGeometry(FW,7,FD),hull,0,-3.52,0);for(const s of [-1,1]){add(new THREE.BoxGeometry(FW+.1,.12,.12),basic(T.rim,1.7),0,-.5,s*FD/2);add(new THREE.BoxGeometry(.12,.12,FD+.1),basic(T.rim,1.7),s*FW/2,-.5,0)}}
  else{add(new THREE.CylinderGeometry(R+2,R-2,7,96,1,true),hull,0,-3.5,0);for(const [y,r] of [[-.7,R+1.66],[-3.4,R+.12]]){const e=add(new THREE.TorusGeometry(r,.07,6,128),basic(T.rim,1.5),0,y,0);e.rotation.x=Math.PI/2}}
  // a soft dark spot where something stands on the floor
  const spotM=new THREE.MeshBasicMaterial({color:0,map:spotTex(),transparent:true,opacity:.62,depthWrite:false}),spotG=new THREE.PlaneGeometry(2,2),ground=(x,z,r,y=.015)=>flat(spotG,spotM,x,y,z).scale.setScalar(r);
  // pillars
  const pStyle=L.style==='ice'?'plates':L.style,pm=panelMaterial(new THREE.Color(L.base).multiplyScalar(.8),pStyle,hiQ,{h:4.5,scale:.2}),cap=new THREE.MeshStandardMaterial({color:new THREE.Color(L.base).multiplyScalar(.45),metalness:.7,roughness:.3});
  const crystalM=T.pillar==='crystal'?rimLight(new THREE.MeshStandardMaterial({color:0x9fdcf4,metalness:.1,roughness:.12,envMapIntensity:1.6,emissive:0x1c5878,flatShading:true}),0xbdf0ff,1.2):null;
  // the same surfaces for the parts made in Blender, with their baked shading
  const shaded=m=>{m.vertexColors=true;return m},metal=(k,r)=>shaded(new THREE.MeshStandardMaterial({color:new THREE.Color(L.base).multiplyScalar(k),metalness:.65,roughness:r,envMapIntensity:1.1}));
  const pmV=shaded(panelMaterial(new THREE.Color(L.base).multiplyScalar(1.15),pStyle,hiQ,{h:4.5,scale:.2})),capV=metal(.5,.42),trimV=metal(1.05,.3),set=(c,first=pmV)=>[first,capV,trimV,gm(T.accent,1.7),gm(c,1.8)];
  const glowOf={};const gm=(c,k=1.8)=>glowOf[c+'|'+k]??=basic(c,k,{side:THREE.DoubleSide});
  into=still;
  for(const [x,z,r,isWall] of map.pillars){if(isWall)continue;
    const c=x<-1?TEAM_COL[0]:x>1?TEAM_COL[1]:T.accent;ground(x,z,r*1.75);
    const at=(geo,mat,y,rot=0,cast=true)=>{const m=add(geo,mat,x,y,z,cast);m.rotation.y=rot;return m},q=T.pillar==='box'||T.pillar==='obelisk'?Math.PI/4:T.pillar==='crystal'?x:0;
    if(putPart(still,'pil_'+(T.pillar||'hex'),set(c,T.pillar==='crystal'?crystalM:pmV),x,0,z,q,r)){
      if(T.pillar==='crystal'){const sh=at(new THREE.OctahedronGeometry(r*.24),gm(0x9ffcff,1.7),7.1,0,false);g.add(sh);updaters.push((dt,t)=>{sh.rotation.y+=dt;sh.position.y=7.1+Math.sin(t*1.5+x)*.25})}
      continue}
    // plain shapes, only when the parts could not be loaded
    const n=T.pillar==='box'||T.pillar==='obelisk'?4:T.pillar==='wall'?8:6,h=T.pillar==='wall'?3.2:4.6;at(prism(r*.95,r*.86,h,n,.14),pm,0,q);at(new THREE.CylinderGeometry(r*.93,r*.945,.1,n,1,true),gm(c),.62,q,false);
  }
  into=g;
  // hazards
  for(const hz of map.hazards){
    const u={t:{value:0}};flat(new THREE.CircleGeometry(hz.r,48),new THREE.ShaderMaterial({uniforms:u,vertexShader:`varying vec2 vU;void main(){vU=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,fragmentShader:lavaFrag}),hz.x,.03,hz.z);updaters.push((dt,t)=>u.t.value=t+hz.x);
    ground(hz.x,hz.z,hz.r*1.35,.02);
    const rim=add(new THREE.TorusGeometry(hz.r+.12,.2,6,40),cap,hz.x,.04,hz.z);rim.rotation.x=Math.PI/2;
    const l=new THREE.PointLight(0xff6a1a,16,10,1.5);l.position.set(hz.x,1.2,hz.z);g.add(l);
  }
  // levels (Neonová citadela): solid tops with glowing edges, sloped ramps, jump pads; `solids` are what the mouse aims at
  const solids=[];
  if(map.levels){
    const side=panelMaterial(new THREE.Color(L.base).multiplyScalar(.7),L.style,hiQ,{h:3,scale:1/TILE}),top=panelMaterial(new THREE.Color(L.base).multiplyScalar(1.12),L.style,hiQ,{h:.02,scale:1/TILE,metal:.2,env:.6,glow:new THREE.Color(T.accent).multiplyScalar(.5)});
    const bars=(x0,z0,x1,z1,y,m)=>{for(const z of [z0,z1])add(new THREE.BoxGeometry(x1-x0+.1,.1,.1),m,(x0+x1)/2,y,z);for(const x of [x0,x1])add(new THREE.BoxGeometry(.1,.1,z1-z0+.1),m,x,y,(z0+z1)/2)};
    for(const L of map.levels){let m;const ec=L.h>=6||L.peak?0xffc66d:T.accent;
      if(L.c){m=add(new THREE.CylinderGeometry(L.c[2],L.c[2],L.h,72),[side,top,top],L.c[0],L.h/2,L.c[1]);
        add(new THREE.TorusGeometry(L.c[2]-.04,.08,6,96),gm(ec,1.7),L.c[0],L.h,L.c[1]).rotation.x=Math.PI/2;
        add(new THREE.TorusGeometry(L.c[2]+.01,.04,4,96),gm(T.accent,.8),L.c[0],L.h*.5,L.c[1]).rotation.x=Math.PI/2;
        if(L.peak){const glow=flat(FX_GEO.ring,additive(0xffc66d,1.4,{vertexColors:true}),L.c[0],L.h+.03,L.c[1]);glow.scale.setScalar(L.c[2]*.62);updaters.push((dt,t)=>glow.material.opacity=.45+.3*Math.sin(t*2))}}
      else{const [x0,z0,x1,z1]=L.b;m=add(new THREE.BoxGeometry(x1-x0,L.h,z1-z0),[side,side,top,side,side,side],(x0+x1)/2,L.h/2,(z0+z1)/2);bars(x0,z0,x1,z1,L.h,gm(ec,1.7))}
      m.castShadow=m.receiveShadow=true;solids.push(m)}
    // a ramp: a box whose top follows the ramp's height
    for(const R of map.ramps){const [x0,z0,x1,z1]=R.b,geo=new THREE.BoxGeometry(x1-x0,1,z1-z0,1,1,1),pos=geo.attributes.position,cx=(x0+x1)/2,cz=(z0+z1)/2,hAt=(x,z)=>Math.max(.05,heightAt({levels:[],ramps:[R]},cx+(x-cx)*.999,cz+(z-cz)*.999));
      for(let i=0;i<pos.count;i++)pos.setY(i,pos.getY(i)>0?hAt(cx+pos.getX(i),cz+pos.getZ(i)):0);
      geo.computeVertexNormals();const m=add(geo,[side,side,top,side,side,side],cx,0,cz,true);solids.push(m);
      // glowing rails along both sides of the slope
      const ax=R.a==='x',A=new THREE.Vector3(),B=new THREE.Vector3();
      for(const s of [0,1]){if(ax){const z=s?z1:z0;A.set(x0,hAt(x0,z),z);B.set(x1,hAt(x1,z),z)}else{const x=s?x1:x0;A.set(x,hAt(x,z0),z0);B.set(x,hAt(x,z1),z1)}
        const r=add(new THREE.BoxGeometry(.09,.09,A.distanceTo(B)),gm(T.accent,1.3),(A.x+B.x)/2,(A.y+B.y)/2+.02,(A.z+B.z)/2);r.lookAt(B)}
      // chevrons pointing up the ramp
      const up=R.h1>R.h0?1:-1,len=ax?x1-x0:z1-z0,cm=additive(T.accent,1.3,{opacity:.55});
      for(let k=1;k<4;k++){const f=k/4,px=ax?x0+len*f:cx,pz=ax?cz:z0+len*f,cv=flat(new THREE.RingGeometry(.35,.55,3,1),cm,px,heightAt(map,px,pz)+.08,pz);cv.rotation.z=ax?(up>0?Math.PI:0):(up>0?-Math.PI/2:Math.PI/2)}}
    for(const P of map.pads||[]){const col=0x5dffd8;
      putPart(still,'jump',set(col),P.x,0,P.z,0,P.r);flat(FX_GEO.disc,additive(col,1.2,{vertexColors:true,opacity:.7}),P.x,.14,P.z).scale.setScalar(P.r);ground(P.x,P.z,P.r*1.3);
      const rings=[0,1,2].map(()=>{const r=add(new THREE.TorusGeometry(P.r*.8,.05,6,40),basic(col,1.8,{transparent:true,opacity:.8}),P.x,.2,P.z);r.rotation.x=Math.PI/2;return r});
      const l=new THREE.PointLight(col,12,9,1.5);l.position.set(P.x,1.2,P.z);g.add(l);
      updaters.push((dt,t)=>rings.forEach((r,i)=>{const k=(t*.8+i/3)%1;r.position.y=.2+k*3.2;r.material.opacity=.8*(1-k);r.scale.setScalar(1-k*.4)}))}
  }
  // teleport gates: each pair has its own colour, a swirling floor field, an upright spinning ring and a light
  (map.portals||[]).forEach((pair,pi)=>{const col=PORTAL_COL[pi%PORTAL_COL.length];
    for(const p of pair){ground(p.x,p.z,2.1);
      if(!putPart(still,'portal',set(col),p.x,0,p.z)){const base=add(new THREE.TorusGeometry(1.45,.16,6,40),cap,p.x,.05,p.z,true);base.rotation.x=Math.PI/2}
      const disc=flat(new THREE.CircleGeometry(1,40),areaMat(col,1.3),p.x,.17,p.z);disc.scale.setScalar(1.38);
      const ring=partGeo('portal_ring')?add(new THREE.BufferGeometry(),gm(col,2),p.x,1.72,p.z):add(new THREE.TorusGeometry(1.25,.085,8,48),gm(col,2),p.x,1.6,p.z);putPart(ring,'portal_ring',set(col));const film=new THREE.Mesh(new THREE.CircleGeometry(1,40),areaMat(col,.55));film.scale.setScalar(1.22);ring.add(film);
      const inner=add(new THREE.TorusGeometry(.8,.045,6,40),basic(col,1.5,{transparent:true,opacity:.7}),p.x,1.6,p.z);
      const l=new THREE.PointLight(col,12,9,1.5);l.position.set(p.x,1.4,p.z);g.add(l);
      updaters.push((dt,t)=>{ring.rotation.y=t*1.4+pi;inner.rotation.x=t*2.1;inner.rotation.y=-t*.9})}});
  // solid walls (Neonový stadion, Neonový přístav): drawn along `walls`, the pillars under them only collide
  if(map.walls){const H=F?2.4:2.8,wm=panelMaterial(new THREE.Color(L.base).multiplyScalar(.74),pStyle,hiQ,{h:2.6,scale:.16});into=still;
    for(const [x1,z1,x2,z2] of map.walls){const len=Math.hypot(x2-x1,z2-z1),x=(x1+x2)/2,z=(z1+z2)/2,ry=-Math.atan2(z2-z1,x2-x1);
      const m=add(rbox(len+2.3,H,2.3,.14),wm,x,H/2,z,true),ft=add(rbox(len+2.46,.34,2.46,.1),cap,x,.17,z,true),sp=flat(spotG,spotM,x,.015,z);m.rotation.y=ft.rotation.y=ry;sp.rotation.z=ry;sp.scale.set(len/2+2.1,2.1,1);
      for(const s of [-1,1]){const e=add(new THREE.BoxGeometry(len+1.9,.07,.09),gm(T.accent,1.5),x-Math.sin(ry)*-s*.92,H+.02,z+Math.cos(ry)*s*.92);e.rotation.y=ry}
      const lo=add(rbox(len+2.34,.07,2.34,.02),gm(T.accent,.9),x,.42,z);lo.rotation.y=ry}
    into=g}
  if(F){
    // the field lines: the halfway line, the centre circle and a box in front of each goal
    const lm=additive(0xffffff,.8,{opacity:.5}),strip=(x,z,w,d)=>flat(new THREE.PlaneGeometry(w,d),lm,x,.03,z);
    strip(0,0,.16,2*F.hz);flat(new THREE.RingGeometry(4.42,4.58,72),lm,0,.03,0);
    if(map.goals){const G=map.goals;
      for(const sd of [-1,1]){const team=sd<0?0:1,c=TEAM_COL[team],gx=sd*G.x;
        strip(sd*(G.x-6),0,.16,2*(G.w+3));strip(sd*(G.x-3),-(G.w+3),6,.16);strip(sd*(G.x-3),G.w+3,6,.16);
        const net=flat(new THREE.PlaneGeometry(G.depth,2*G.w),additive(c,1,{opacity:.3}),gx+sd*G.depth/2,.05,0);updaters.push((dt,t)=>net.material.opacity=.24+.1*Math.sin(t*2+sd));
        const film=add(new THREE.PlaneGeometry(2*G.w,3.6),additive(c,.5,{opacity:.28}),gx,1.8,0);film.rotation.y=Math.PI/2;
        for(const z of [-G.w,G.w]){add(new THREE.CylinderGeometry(.17,.17,3.6,12),gm(c,2),gx,1.8,z);putPart(still,'goalpost',set(c),gx,0,z)}
        add(new THREE.CylinderGeometry(.15,.15,2*G.w,12),gm(c,2),gx,3.6,0).rotation.x=Math.PI/2;
        const l=new THREE.PointLight(c,26,14,1.3);l.position.set(gx+sd*1.5,2.5,0);g.add(l)}}}
  // the edge of the arena: a low wall with a glowing rail and a thin energy fence above it
  if(!F){const em=panelMaterial(new THREE.Color(L.base).multiplyScalar(.7),pStyle,hiQ,{h:1.6,scale:.14});em.side=THREE.DoubleSide;
    add(new THREE.CylinderGeometry(R+1.75,R+1.55,1.2,96,1,true),em,0,.6,0).receiveShadow=true;
    flat(new THREE.RingGeometry(R+1.75,R+2.5,96),cap,0,1.2,0);
    add(new THREE.TorusGeometry(R+1.75,.08,6,128),gm(T.rim,1.8),0,1.22,0).rotation.x=Math.PI/2;
    const fence=add(FX_GEO.wall,additive(T.rim,.5,{vertexColors:true,opacity:.35}),0,2.2,0);fence.scale.set(R+1.8,1.4,R+1.8);updaters.push((dt,t)=>fence.material.opacity=.3+.07*Math.sin(t*1.3));
    into=still;for(let i=0;i<24;i++){const a=(i+.5)/24*Math.PI*2;if(putPart(still,'edge',[pmV,capV,trimV,gm(T.rim,1.6),gm(T.rim,1.6)],Math.cos(a)*(R+1.95),0,Math.sin(a)*(R+1.95),Math.PI/2-a,1,1,1,false))continue;const p=add(rbox(.5,1.7,.9,.1),cap,Math.cos(a)*(R+1.95),.85,Math.sin(a)*(R+1.95));p.rotation.y=-a;const q=add(new THREE.BoxGeometry(.06,.9,.12),gm(T.rim,1.5),Math.cos(a)*(R+1.69),.85,Math.sin(a)*(R+1.69));q.rotation.y=-a}into=g}
  // big scenery outside the arena, on its own platforms: a gate behind each base and machines or statues on the far side,
  // where the camera never looks through them
  if(partGeo('gate')){const bigM=shaded(panelMaterial(new THREE.Color(L.base).multiplyScalar(1.7),pStyle,hiQ,{h:1,scale:.12})),stand=(x,z,r,h=9)=>add(new THREE.CylinderGeometry(r,r*.72,h,8),hull,x,-h/2-.02,z),put=(k,x,z,s,c=T.accent)=>{stand(x,z,(k==='crane'||k==='forge'?4.4:4.2)*s);putPart(still,k,[bigM,capV,trimV,gm(T.accent,1.7),gm(c,1.8)],x,0,z,Math.atan2(-x,-z),s,s,s,false)};
    if(!F)map.bases.forEach((b,i)=>{const sd=Math.sign(b.x),x=sd*(R+4.4);add(new THREE.BoxGeometry(5,2.4,11),hull,x,-1.22,0);putPart(still,'gate',set(TEAM_COL[i]),x,0,0,-sd*Math.PI/2,1.15,1.15,1.15,false)});
    const kind={core:'colossus',forge:'forge',archive:'colossus',sanctum:'colossus',observ:'dish',bastion:'colossus',pitch:'coil',harbor:'crane',yard:'crane',refinery:'tank',ice:'coil',storm:'coil',citadel:'colossus'}[mapKey]||'coil';
    if(F)for(const s of [-1,1])put(kind,s*FW*.3,-FD/2-6,1.05);
    else for(const a of mapKey==='storm'||mapKey==='sanctum'?[-.32,-.68,-.5]:[-.34,-.66])put(kind,Math.cos(a*Math.PI)*(R+9),Math.sin(a*Math.PI)*(R+9),kind==='colossus'&&a===-.5?1.5:1.2)}
  // the sky, the city and its streets below
  const SR=surroundings(L,T,F?Math.max(R,FW/2):R,rnd);g.add(SR.group);updaters.push(...SR.upd);
  // per-map landmark, floating above the arena: shown behind the menu, hidden in a match where it would cover the view
  const marks=new THREE.Group();marks.userData.marks=true;g.add(marks);const over=o=>{marks.add(o);return o};
  if(mapKey==='core'){for(const [r,w,k] of [[9,.16,1.5],[10.2,.05,1]]){const h=over(add(new THREE.TorusGeometry(r,w,8,96),basic(0xffc66d,k,{transparent:true,opacity:.7}),0,14,0));h.rotation.x=Math.PI/2;updaters.push((dt,t)=>{h.position.y=14+Math.sin(t*.6+r)*.5})}}
  if(mapKey==='forge'){for(let i=0;i<3;i++){const gear=new THREE.Group(),mt=new THREE.MeshStandardMaterial({color:0x5a3626,metalness:.8,roughness:.4,emissive:0x3a1002});gear.add(new THREE.Mesh(new THREE.TorusGeometry(7+i*2,.9,6,24),mt));
    for(let k=0;k<12;k++){const a=k/12*Math.PI*2,t=new THREE.Mesh(rbox(1.6,1.6,1.5,.2),mt);t.position.set(Math.cos(a)*(8.2+i*2),Math.sin(a)*(8.2+i*2),0);t.rotation.z=a;gear.add(t)}
    const a=i*2.1+.5;gear.position.set(Math.cos(a)*(R+26),8+i*3,Math.sin(a)*(R+26));gear.lookAt(0,6,0);g.add(gear);updaters.push(dt=>gear.rotation.z+=dt*.15*(i%2?1:-1))}}
  if(mapKey==='archive'){const ring=new THREE.Group();ring.position.y=11;over(ring);
    for(let i=0;i<48;i++){const a=i/48*Math.PI*2,c=new THREE.Mesh(new THREE.OctahedronGeometry(.42),gm(i%3?0x9ffcff:0x6acbff,1.3));c.position.set(Math.cos(a)*15,Math.sin(i)*.6,Math.sin(a)*15);ring.add(c)}
    updaters.push(dt=>ring.rotation.y+=dt*.08)}
  if(mapKey==='sanctum'){for(let i=0;i<6;i++){const a=i/6*Math.PI*2,r=add(new THREE.TorusGeometry(2.2,.1,8,40),gm(i%2?0xff527e:0xac8dff,1.6),Math.cos(a)*(R+6),9,Math.sin(a)*(R+6));updaters.push((dt,t)=>{r.rotation.y=t*.7+i;r.position.y=9+Math.sin(t+i)*.8})}}
  if(mapKey==='observ'){const dome=new THREE.Group();dome.position.y=16;over(dome);
    for(let i=0;i<3;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(8+i*3,.12,8,96),basic(i===1?0xff7de9:0x7df9ff,1.4,{transparent:true,opacity:.6}));r.rotation.x=Math.PI/2+i*.35;dome.add(r)}
    const star=new THREE.Mesh(new THREE.IcosahedronGeometry(1.4,1),basic(0xdff6ff,2.2));dome.add(star);
    updaters.push((dt,t)=>{dome.rotation.y=t*.12;dome.children.forEach((c,i)=>{if(i<3)c.rotation.z=t*(.1+i*.05)});star.rotation.x=t*.5})}
  // Bouřková elektrárna: a slowly turning ring of storm clouds that flashes now and then
  if(mapKey==='storm'){const cloud=new THREE.Group();cloud.position.y=26;over(cloud);const mats=[],cg=new THREE.PlaneGeometry(2,2);
    for(let i=0;i<22;i++){const a=i/22*Math.PI*2,mt=new THREE.MeshBasicMaterial({color:0x2a2f52,map:spotTex(),transparent:true,opacity:.4,depthWrite:false,side:THREE.DoubleSide});mats.push(mt);
      const c=new THREE.Mesh(cg,mt);c.scale.set(rnd(7,12),rnd(5,8),1);c.rotation.x=-Math.PI/2;c.position.set(Math.cos(a)*rnd(24,32),rnd(-1.5,1.5),Math.sin(a)*rnd(24,32));cloud.add(c)}
    let flash=0,next=2;
    updaters.push((dt,t)=>{cloud.rotation.y=t*.04;next-=dt;if(next<=0){flash=1;next=rnd(1.5,5)}flash=Math.max(0,flash-dt*4);
      const k=flash*flash;for(const mt of mats){mt.color.setRGB(.06+k*.94,.07+k*.9,.16+k*.7);mt.opacity=.4+k*.4}})}
  if(mapKey==='citadel'){const crown=new THREE.Group();crown.position.y=15;over(crown);
    for(let i=0;i<4;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(5+i*2.2,.1,8,96),basic(i%2?0x5dffd8:0xffc66d,1.4,{transparent:true,opacity:.55}));r.rotation.x=Math.PI/2;r.position.y=i*1.2;crown.add(r)}
    updaters.push((dt,t)=>{crown.rotation.y=t*.15;crown.children.forEach((c,i)=>c.position.y=i*1.2+Math.sin(t*.8+i)*.3)})}
  // relic pedestal in the centre
  {const py=heightAt(map,0,0);ground(0,0,2.8,py+.015);if(!putPart(still,'pedestal',set(T.accent),0,py,0))add(prism(1.95,1.7,.3,6,.1),cap,0,py,0,true);
    const d=flat(FX_GEO.disc,additive(T.accent,.7,{vertexColors:true}),0,py+.31,0);d.scale.setScalar(1.35);updaters.push((dt,t)=>d.material.opacity=.7+.3*Math.sin(t*1.8))}
  // ambient particles
  const N=hiQ?420:180,pos=new Float32Array(N*3),seed=[],snow=T.amb==='snow';
  for(let i=0;i<N;i++){const a=rnd(0,Math.PI*2),r=Math.sqrt(Math.random())*(R+8);pos[i*3]=Math.cos(a)*r;pos[i*3+1]=rnd(0,14);pos[i*3+2]=Math.sin(a)*r;seed.push(rnd(.3,1))}
  const ag=new THREE.BufferGeometry();ag.setAttribute('position',new THREE.BufferAttribute(pos,3));
  const amb=new THREE.Points(ag,new THREE.PointsMaterial({color:HDR(T.ambColor,snow?.9:1.5),map:spotTex(),size:snow?.2:.15,transparent:true,opacity:.7,depthWrite:false,blending:THREE.AdditiveBlending}));amb.frustumCulled=false;g.add(amb);
  updaters.push((dt,t)=>{for(let i=0;i<N;i++){const s=seed[i];
    if(snow){pos[i*3+1]-=dt*s*1.2;pos[i*3]+=Math.sin(t+i)*dt*.3;if(pos[i*3+1]<0)pos[i*3+1]=14}
    else if(T.amb==='embers'){pos[i*3+1]+=dt*s*1.6;pos[i*3]+=Math.sin(t*2+i)*dt*.5;if(pos[i*3+1]>14)pos[i*3+1]=0}
    else{pos[i*3+1]+=dt*s*.35;if(pos[i*3+1]>14)pos[i*3+1]=0}}ag.attributes.position.needsUpdate=true});
  mergeStatic(still);
  scene.add(g);
  return{group:g,mapKey,solids,marks,
    update(dt,t){fxTime.value=t;for(const f of updaters)f(dt,t)},
    dispose(){scene.remove(g);FP.paint.dispose();FP.glow.dispose();if(env){if(scene.environment===env)scene.environment=null;env.dispose()}g.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();o.isInstancedMesh&&o.dispose();if(o.material)for(const mt of Array.isArray(o.material)?o.material:[o.material])mt.dispose()})}};
}
