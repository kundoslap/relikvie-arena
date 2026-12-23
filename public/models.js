// Relikvie Aréna — 3D models (heroes with skins, NPCs, bosses) and map environments.
import * as THREE from 'three';
import {CLASSES,NPCS,BOSSES,MAPS,TEAM_COL,skinOf,heightAt} from './sim.js';
import {LOOKS,floorMaterial,panelMaterial,surroundings,mapEnv,lavaFrag,spotTex,rbox,prism,mergeStatic,rimLight,shellMat,areaMat,FX_GEO,fxTime} from './gfx.js';
const PORTAL_COL=[0x7df9ff,0xff7de9];

export const HDR=(c,k=2.4)=>new THREE.Color(c).multiplyScalar(k);
export const DISC_GEO=new THREE.CircleGeometry(1,40);DISC_GEO.userData.shared=true;
const rnd=(a,b)=>a+Math.random()*(b-a);

// ---------- shared model pieces ----------
// o: optional skin finish — metal (0..1, polished armour), dark (suit colour), accent (second armour colour)
function kit(armorCol,glowCol,team,o={}){
  const metal=o.metal??0,rim=TEAM_COL[team]??glowCol,tone=(c,k)=>{const q=new THREE.Color(c),h={};q.getHSL(h);return q.setHSL(h.h,Math.min(1,h.s*1.12),Math.min(.52,Math.max(h.l*k,.24)))};
  const armor=rimLight(new THREE.MeshStandardMaterial({color:tone(armorCol,1.3),metalness:.22+.6*metal,roughness:.36-.2*metal,envMapIntensity:1.25+.6*metal,transparent:true,emissive:0x000000}),rim,.75);
  const dark=rimLight(new THREE.MeshStandardMaterial({color:o.dark!=null?new THREE.Color(o.dark).multiplyScalar(1.5):0x232a3a,metalness:.35,roughness:.55,envMapIntensity:.9,transparent:true,side:THREE.DoubleSide,emissive:0x000000}),rim,.5);
  const accent=rimLight(new THREE.MeshStandardMaterial({color:o.accent!=null?tone(o.accent,1.35):tone(armorCol,.6).lerp(new THREE.Color(0x2b3346),.62),metalness:.45+.45*metal,roughness:.32-.15*metal,envMapIntensity:1.25+.6*metal,transparent:true,side:THREE.DoubleSide,emissive:0x000000}),rim,.75);
  const glow=new THREE.MeshBasicMaterial({color:HDR(glowCol,2.1),transparent:true,side:THREE.DoubleSide});
  const tglow=new THREE.MeshBasicMaterial({color:HDR(TEAM_COL[team]??0xffffff,1.9),transparent:true,side:THREE.DoubleSide});
  return{armor,dark,accent,glow,tglow,mats:[armor,dark,accent,glow,tglow],flash:[armor,dark,accent]};
}
// flat shapes for chest emblems and wings
function shapeGeo(pts,depth=.02){const s=new THREE.Shape();pts.forEach(([x,y],i)=>i?s.lineTo(x,y):s.moveTo(x,y));s.closePath();return new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:false})}
const STAR=Array.from({length:10},(_,i)=>{const a=Math.PI/2+i*Math.PI/5,r=i%2?.055:.14;return[Math.cos(a)*r,Math.sin(a)*r]});
const EMBLEMS={star:STAR,diamond:[[0,.15],[.13,0],[0,-.15],[-.13,0]],bolt:[[.04,.15],[-.07,0],[0,0],[-.05,-.15],[.08,.02],[0,.02]],
  wing:[[-.2,.05],[-.06,.02],[0,.09],[.06,.02],[.2,.05],[.12,-.06],[.03,-.03],[0,-.1],[-.03,-.03],[-.12,-.06]],
  eye:[[-.15,0],[-.05,.07],[.05,.07],[.15,0],[.05,-.07],[-.05,-.07]],flame:[[0,.16],[.09,.02],[.06,-.12],[0,-.06],[-.06,-.12],[-.09,.02]]};
const WING=[[0,0],[.25,.35],[.7,.62],[1.05,.55],[.85,.25],[.95,.05],[.6,-.05],[.7,-.3],[.35,-.25],[.25,-.45]];
// tx, tz: how wide the lower end is compared with the upper one
function box(p,w,h,d,m,x,y,z,tx=1,tz=tx){const me=new THREE.Mesh(rbox(w,h,d,undefined,tx,tz),m);me.position.set(x,y,z);me.castShadow=true;p.add(me);return me}
function mesh(p,g,m,x=0,y=0,z=0){const me=new THREE.Mesh(g,m);me.position.set(x,y,z);me.castShadow=true;p.add(me);return me}
function common(root,K,team,scale,radius){
  const lie=(geo,mat,y,s)=>{const o=new THREE.Mesh(geo,mat);o.rotation.x=-Math.PI/2;o.position.y=y;o.scale.setScalar(s);root.add(o);return o};
  const floorGlow=(c,k,op=1)=>{const q=new THREE.MeshBasicMaterial({color:HDR(c,k),vertexColors:true,transparent:true,opacity:op,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});K.mats.push(q);return q};
  lie(DISC_GEO,new THREE.MeshBasicMaterial({color:0,map:spotTex(),transparent:true,opacity:.6,depthWrite:false}),.03,radius*1.7);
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
export function buildHero(k,team,skinKey){
  const skin=skinOf(k,skinKey),K=kit(skin.armor,skin.glow,team,{metal:skin.metal,dark:skin.dark,accent:skin.accent});
  const {armor,dark,glow,tglow,accent}=K,root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const W=k==='guardian'?1.25:k==='technician'?.95:.9;
  const limb=(x,y)=>{const g=new THREE.Group();g.position.set(x,y,0);body.add(g);return g};
  const legL=limb(-.2*W,.95),legR=limb(.2*W,.95);
  for(const L of [legL,legR]){box(L,.25*W,.46,.3,armor,0,-.2,0,.78);box(L,.17*W,.3,.2,dark,0,-.42,0);box(L,.21*W,.15,.13,accent,0,-.46,.11);
    box(L,.23*W,.4,.29,armor,0,-.67,0,.82);box(L,.25*W,.15,.42,accent,0,-.875,.05);box(L,.05,.24,.03,glow,0,-.68,.145)}
  box(body,.46*W,.2,.3,dark,0,1.08,0);box(body,.54*W,.15,.36,accent,0,.98,0,.85);box(body,.13,.09,.05,glow,0,.99,.18);
  mesh(body,new THREE.CylinderGeometry(.09,.11,.16,10),dark,0,1.79,0);
  const sx=k==='guardian'?.66:.47*W,armL=limb(-sx,1.62),armR=limb(sx,1.62);
  for(const A of [armL,armR]){mesh(A,new THREE.SphereGeometry(.12*W,10,8),dark,0,0,0);box(A,.2*W,.34,.23,armor,0,-.17,0,.85);box(A,.13*W,.2,.15,dark,0,-.38,0);
    box(A,.22*W,.34,.25,armor,0,-.57,0,.78);box(A,.15*W,.15,.17,dark,0,-.79,0);box(A,.04,.2,.03,glow,0,-.56,.125)}
  let drone=null,headY=1.95;
  if(k==='striker'){
    box(body,.68,.6,.4,armor,0,1.43,0,.68,.8);box(body,.28,.3,.1,accent,0,1.46,.17,.6);box(body,.06,.5,.02,glow,-.18,1.38,.19);
    mesh(body,new THREE.OctahedronGeometry(.12),glow,0,1.45,.21);
    box(body,.38,.17,.44,armor,-.42,1.76,0).rotation.z=.35;box(body,.28,.14,.36,accent,.4,1.74,0).rotation.z=-.3;box(body,.36,.03,.44,glow,-.4,1.68,0).rotation.z=.35;
    box(body,.3,.34,.32,armor,0,1.95,0);box(body,.26,.06,.04,glow,0,1.97,.17);
    box(armR,.05,.05,1,glow,0,-.8,.42);box(armR,.2,.12,.26,armor,0,-.78,.05);
  }else if(k==='guardian'){
    box(body,1.02,.78,.6,armor,0,1.43,0,.7,.85);box(body,.5,.42,.1,accent,0,1.44,.25,.7);box(body,.7,.06,.04,glow,0,1.5,.28);box(body,.5,.06,.04,glow,0,1.3,.28);
    for(const s of [-1,1]){box(body,.46,.3,.62,armor,s*.66,1.86,0);box(body,.48,.04,.64,glow,s*.66,1.72,0)}
    box(body,.42,.42,.42,armor,0,2.08,0);box(body,.36,.07,.04,glow,0,2.1,.22);headY=2.08;
    box(armL,.1,1.05,.8,dark,-.14,-.45,.16);box(armL,.11,.06,.66,glow,-.15,-.06,.16);box(armL,.11,.06,.66,glow,-.15,-.86,.16);
    const em=mesh(armL,new THREE.OctahedronGeometry(.14),glow,-.2,-.45,.16);em.scale.set(.4,1,1);
  }else if(k==='pyro'){
    // Žhář: armored torso, two fuel tanks on the back, a burner on the right arm and a visor mask
    box(body,.66,.62,.43,armor,0,1.42,0,.72,.85);box(body,.44,.05,.04,glow,0,1.5,.21);box(body,.3,.05,.04,glow,0,1.3,.21);
    for(const s of [-1,1]){const tk=mesh(body,new THREE.CylinderGeometry(.13,.13,.62,12),dark,s*.17,1.42,-.32);
      mesh(body,new THREE.CylinderGeometry(.135,.135,.06,12),glow,s*.17,1.62,-.32);mesh(body,new THREE.SphereGeometry(.13,10,8),armor,s*.17,1.74,-.32);tk.userData.tank=1}
    box(body,.34,.36,.34,armor,0,1.95,0);box(body,.28,.1,.04,glow,0,1.97,.18);box(body,.12,.12,.06,dark,0,1.86,.19);
    for(const s of [-1,1])box(body,.3,.12,.38,armor,s*.38,1.74,0).rotation.z=s*-.3;
    mesh(armR,new THREE.CylinderGeometry(.07,.11,.5,10),dark,0,-.8,.28).rotation.x=Math.PI/2;
    mesh(armR,new THREE.TorusGeometry(.09,.025,6,16),glow,0,-.8,.54);
    box(armR,.22,.14,.28,armor,0,-.72,.05);
  }else if(k==='cryo'){
    // Kryonik: a slim coat of ice plates, crystal shards over the shoulders, a frost core in the chest and an ice staff
    box(body,.6,.62,.38,armor,0,1.43,0,.66,.8);box(body,.5,.04,.38,glow,0,1.12,0);
    const core=mesh(body,new THREE.OctahedronGeometry(.11),glow,0,1.48,.2);core.scale.set(1,1.4,.6);
    for(const s of [-1,1]){const sh=mesh(body,new THREE.OctahedronGeometry(.16),armor,s*.36,1.82,0);sh.scale.set(1,1.6,1);sh.rotation.z=s*-.4;
      const tip=mesh(body,new THREE.ConeGeometry(.05,.34,5),glow,s*.44,2.04,-.02);tip.rotation.z=s*-.45}
    box(body,.32,.34,.34,armor,0,1.95,0);box(body,.26,.06,.04,glow,0,1.97,.18);
    const crest=mesh(body,new THREE.ConeGeometry(.07,.3,4),glow,0,2.22,-.04);crest.rotation.x=-.25;
    box(body,.5,.55,.06,dark,0,1.32,-.21);
    const staff=mesh(armR,new THREE.CylinderGeometry(.03,.03,1.5,6),dark,0,-.45,.2);staff.rotation.x=.15;
    const gem=mesh(armR,new THREE.OctahedronGeometry(.12),glow,0,.32,.31);gem.scale.set(.8,1.5,.8);
  }else if(k==='hook'){
    // Hákař: a heavy plated coat, a chain slung across the chest, a hooded helm and a big hook on the right arm
    box(body,.7,.62,.44,armor,0,1.43,0,.74,.85);box(body,.05,.56,.02,glow,.16,1.4,.21);box(body,.05,.56,.02,glow,-.16,1.4,.21);
    for(let i=0;i<6;i++){const r=mesh(body,new THREE.TorusGeometry(.075,.022,5,10),glow,-.27+i*.11,1.72-i*.1,.22);r.rotation.y=i%2?Math.PI/2:0;r.rotation.z=.75}
    for(const s of [-1,1])box(body,.3,.14,.42,armor,s*.4,1.76,0).rotation.z=s*-.25;
    box(body,.34,.36,.36,armor,0,1.95,0);box(body,.28,.06,.04,glow,0,1.96,.19);box(body,.42,.14,.42,dark,0,2.13,-.02);
    box(body,.46,.5,.06,dark,0,1.34,-.22);
    box(armR,.22,.14,.28,armor,0,-.72,.05);mesh(armR,new THREE.CylinderGeometry(.035,.035,.36,6),glow,0,-.92,.08);
    const hk=mesh(armR,new THREE.TorusGeometry(.24,.055,6,18,Math.PI*1.35),glow,0,-1.22,.16);hk.rotation.y=Math.PI/2;hk.rotation.z=-.6;
    const tip=mesh(armR,new THREE.ConeGeometry(.08,.24,5),glow,0,-1.0,.38);tip.rotation.x=-.9;
    for(let i=0;i<3;i++)mesh(armL,new THREE.TorusGeometry(.13,.025,5,12),dark,0,-.35-i*.12,0).rotation.x=Math.PI/2;
  }else{
    mesh(body,new THREE.CylinderGeometry(.35,.24,.66,12),armor,0,1.42,0);
    mesh(body,new THREE.CylinderGeometry(.36,.28,.36,8,1,true),dark,0,1.9,0);
    const ring=mesh(body,new THREE.TorusGeometry(.36,.025,6,24),glow,0,2.08,0);ring.rotation.x=Math.PI/2;
    mesh(body,new THREE.SphereGeometry(.2,16,12),armor,0,1.98,0);headY=1.98;
    box(body,.24,.05,.04,glow,0,2.0,.18);
    box(body,.4,.5,.2,dark,0,1.45,-.3);box(body,.04,.4,.02,glow,-.1,1.45,-.41);box(body,.04,.4,.02,glow,.1,1.45,-.41);
    drone=mesh(root,new THREE.OctahedronGeometry(.16),glow);
  }
  let cape=null,halo=null,wings=null;
  // chest front and height per class, so emblems and reactors sit on the armour
  const chestZ={striker:.19,guardian:.29,technician:.31,pyro:.21,cryo:.19,hook:.21}[k]||.2,chestY=k==='guardian'?1.5:1.45;
  const accs=Array.isArray(skin.acc)?skin.acc:skin.acc?[skin.acc]:[];
  const capeMat=skin.cape!=null?new THREE.MeshStandardMaterial({color:skin.cape,metalness:.2,roughness:.75,transparent:true,side:THREE.DoubleSide}):dark;
  if(capeMat!==dark)K.mats.push(capeMat);
  for(const acc of accs)switch(acc){
    case 'cape':{cape=new THREE.Group();cape.position.set(0,1.75,-.22);body.add(cape);
      box(cape,.62*W,1.15,.03,capeMat,0,-.58,0);box(cape,.62*W,.04,.04,glow,0,-1.15,0);break}
    case 'helm':box(body,.4,.38,.42,armor,0,headY+.02,0);box(body,.32,.05,.03,glow,0,headY+.05,.22);break;
    case 'mask':box(body,.32,.22,.05,accent,0,headY-.02,.2);for(const s of [-1,1])box(body,.08,.035,.02,glow,s*.07,headY+.03,.23);break;
    case 'ears':for(const s of [-1,1]){const e=mesh(body,new THREE.ConeGeometry(.06,.22,4),accent,s*.12,headY+.3,0);e.rotation.z=-s*.12}break;
    case 'reactor':{const r=mesh(body,new THREE.CylinderGeometry(.09,.09,.04,20),glow,0,chestY,chestZ+.02);r.rotation.x=Math.PI/2;
      const t=mesh(body,new THREE.TorusGeometry(.12,.025,6,24),accent,0,chestY,chestZ+.02);break}
    case 'emblem':{const e=mesh(body,shapeGeo(EMBLEMS[skin.emblem]||EMBLEMS.star),glow,0,chestY,chestZ+.01);break}
    case 'wings':{wings=new THREE.Group();wings.position.set(0,1.62,-.24);body.add(wings);
      for(const s of [-1,1]){const w=mesh(wings,shapeGeo(WING,.03),accent,0,0,0);w.scale.set(s*.95,.95,1);w.rotation.y=s*.35;
        const e=mesh(wings,shapeGeo(WING.slice(0,5),.035),glow,0,0,0);e.scale.set(s*.95,.95,1);e.rotation.y=s*.35}break}
    case 'shoulders':for(const s of [-1,1]){box(body,.36,.22,.5,accent,s*(k==='guardian'?.72:.46),headY-.24,0).rotation.z=s*-.25;box(body,.37,.04,.51,glow,s*(k==='guardian'?.72:.46),headY-.33,0).rotation.z=s*-.25}break;
    case 'halo':{halo=mesh(body,new THREE.TorusGeometry(.3,.025,8,32),glow,0,headY+.18,-.2);break}
    case 'quiver':{const q=mesh(body,new THREE.CylinderGeometry(.08,.07,.6,10),dark,.12,1.55,-.28);q.rotation.z=-.4;
      for(let i=0;i<3;i++){const a=mesh(body,new THREE.CylinderGeometry(.012,.012,.3,4),glow,.24+i*.03,1.92-i*.03,-.28);a.rotation.z=-.4}break}
    case 'skull':box(body,.38,.36,.4,accent,0,headY+.02,0);for(const s of [-1,1])box(body,.09,.08,.02,dark,s*.08,headY+.05,.21);box(body,.16,.03,.02,dark,0,headY-.08,.21);break;
    case 'tiara':for(let i=-1;i<=1;i++){const t=mesh(body,new THREE.ConeGeometry(.035,i?.12:.2,4),glow,i*.09,headY+.22+(i?0:.04),.12);t.rotation.x=-.2}break;
    case 'wingedHelm':box(body,.38,.34,.4,armor,0,headY+.02,0);for(const s of [-1,1]){const w=mesh(body,shapeGeo([[0,0],[.22,.16],[.3,.12],[.2,.02]],.02),glow,s*.2,headY+.08,0);w.scale.x=s;w.rotation.y=s*.3}break;
    case 'necklace':{const n=mesh(body,new THREE.TorusGeometry(.2,.022,6,24),glow,0,headY-.2,.02);n.rotation.x=Math.PI/2.3;break}
    case 'amulet':{const a=mesh(body,new THREE.OctahedronGeometry(.08),glow,0,chestY+.12,chestZ+.04);mesh(body,new THREE.TorusGeometry(.1,.015,6,20),accent,0,chestY+.12,chestZ+.03);break}
    case 'belt':box(body,.56*W,.08,.42,accent,0,1.03,0);box(body,.12,.1,.04,glow,0,1.03,.21);break;
    case 'hood':{const h=mesh(body,new THREE.SphereGeometry(.27,16,10,0,Math.PI*2,0,Math.PI*.6),dark,0,headY-.02,-.03);h.material=dark;
      const r=mesh(body,new THREE.TorusGeometry(.22,.02,6,20),glow,0,headY-.06,.06);r.rotation.x=.3;break}
    case 'horns':for(const s of [-1,1]){const h=mesh(body,new THREE.ConeGeometry(.07,.48,6),glow,s*.2,headY+.3,0);h.rotation.z=-s*.5}break;
    case 'crest':box(body,.05,.22,.5,glow,0,headY+.3,-.02);box(body,.12,.06,.52,armor,0,headY+.2,-.02);break;
    case 'crown':{const r=mesh(body,new THREE.TorusGeometry(.2,.03,6,20),glow,0,headY+.24,0);r.rotation.x=Math.PI/2;
      for(let i=0;i<5;i++){const a=i/5*Math.PI*2;mesh(body,new THREE.ConeGeometry(.04,.18,5),glow,Math.cos(a)*.2,headY+.34,Math.sin(a)*.2)}break}
    case 'antenna':for(const s of [-1,1]){const a=mesh(body,new THREE.CylinderGeometry(.012,.012,.5,4),dark,s*.14,headY+.3,-.05);a.rotation.z=-s*.25;mesh(body,new THREE.SphereGeometry(.05,8,6),glow,s*.2,headY+.55,-.05)}break;
  }
  // slightly larger than life so the shapes read from the game camera; static pieces are joined into a few meshes
  body.scale.setScalar(1.12);mergeStatic(body,new Set([halo]));for(const p of [legL,legR,armL,armR,cape])if(p)mergeStatic(p);
  const C=common(root,K,team,1,W*.75);
  return{root,body,legL,legR,armL,armR,drone,cape,...C,mats:K.mats,flash:K.flash,height:2.3,fx:skin.fx||null,
    anim(dt,t,sp,amp){if(cape)cape.rotation.x=-.15-amp*.55+Math.sin(t*6)*.04*amp;if(halo)halo.rotation.z=t*.8;
      if(wings)wings.children.forEach((w,i)=>w.rotation.y=(i%4<2?-1:1)*(.35+Math.sin(t*3)*.08+amp*.25))}};
}

// joins the static meshes of every group of a model; `moving` are the pieces its animation turns
function joinParts(body,moving){const keep=new Set(moving),gs=[];body.traverse(o=>{if(o.isGroup)gs.push(o)});for(const g of gs)mergeStatic(g,keep)}

// ---------- NPCs ----------
export function buildNpc(key,team){
  const C=NPCS[key],K=kit(0x2a1a22,C.color,team),{armor,dark,glow}=K,root=new THREE.Group(),body=new THREE.Group();root.add(body);
  let legL=null,legR=null,armL=null,armR=null,spin=null,scale=1,hover=0;
  if(key==='drone'){hover=1.4;mesh(body,new THREE.SphereGeometry(.42,16,12),armor,0,0,0);mesh(body,new THREE.SphereGeometry(.13,10,8),glow,0,.02,.38);
    spin=mesh(body,new THREE.TorusGeometry(.6,.04,6,28),glow);spin.rotation.x=Math.PI/2;
    for(const s of [-1,1])box(body,.5,.05,.18,dark,s*.55,0,0);}
  else if(key==='brute'){scale=1.3;
    legL=new THREE.Group();legL.position.set(-.3,.9,0);body.add(legL);legR=new THREE.Group();legR.position.set(.3,.9,0);body.add(legR);
    for(const L of [legL,legR]){box(L,.32,.9,.36,armor,0,-.45,0)}
    box(body,1.2,.9,.8,armor,0,1.45,.1).rotation.x=.25;box(body,.8,.1,.05,glow,0,1.5,.55);
    box(body,.4,.36,.4,dark,0,2.0,.35);box(body,.3,.06,.04,glow,0,2.02,.56);
    armL=new THREE.Group();armL.position.set(-.8,1.75,.1);body.add(armL);armR=new THREE.Group();armR.position.set(.8,1.75,.1);body.add(armR);
    for(const A of [armL,armR]){box(A,.36,1.1,.4,armor,0,-.5,0);box(A,.46,.36,.46,dark,0,-1.15,0)}}
  else if(key==='sentinel'){
    for(let i=0;i<3;i++){const a=i/3*Math.PI*2,l=box(body,.08,1.1,.08,dark,Math.cos(a)*.35,.5,Math.sin(a)*.35);l.rotation.set(Math.sin(a)*.35,0,-Math.cos(a)*.35)}
    mesh(body,new THREE.CylinderGeometry(.35,.42,.6,8),armor,0,1.25,0);mesh(body,new THREE.SphereGeometry(.24,12,8),dark,0,1.62,0);
    const barrel=mesh(body,new THREE.CylinderGeometry(.07,.09,1.2,8),dark,0,1.62,.55);barrel.rotation.x=Math.PI/2;mesh(body,new THREE.SphereGeometry(.1,8,6),glow,0,1.62,1.17);}
  else if(key==='shard'||key==='fshard'){hover=1.6;
    const cr=mesh(body,new THREE.OctahedronGeometry(.8,0),new THREE.MeshStandardMaterial({color:C.color,emissive:C.color,emissiveIntensity:.6,metalness:.1,roughness:.1,transparent:true,opacity:.85}));cr.scale.set(.7,1.4,.7);
    spin=mesh(body,new THREE.TorusGeometry(1.1,.04,6,40),glow);spin.rotation.x=Math.PI/2;
    const beam=mesh(root,new THREE.CylinderGeometry(.06,.06,8,6,1,true),new THREE.MeshBasicMaterial({color:HDR(C.color,1.6),transparent:true,opacity:.5}));beam.position.y=4}
  else if(key==='warden'){hover=1.5;
    // shield bearer: an armoured core with a hexagonal shield frame turning around it
    mesh(body,new THREE.OctahedronGeometry(.5,0),armor,0,0,0).scale.set(1,1.3,1);mesh(body,new THREE.SphereGeometry(.16,10,8),glow,0,.05,.42);
    spin=mesh(body,new THREE.TorusGeometry(.95,.07,4,6),glow);spin.rotation.x=Math.PI/2;
    for(let i=0;i<3;i++){const p=box(body,.5,.7,.06,dark,Math.cos(i*2.1)*.75,0,Math.sin(i*2.1)*.75);p.rotation.y=-i*2.1+Math.PI/2}}
  else if(key==='dummy'){
    // training target on a post: three rings facing every way
    mesh(body,new THREE.CylinderGeometry(.08,.12,1.2,8),dark,0,.6,0);mesh(body,new THREE.CylinderGeometry(.5,.6,.12,16),armor,0,.06,0);
    const head=new THREE.Group();head.position.y=1.75;body.add(head);
    mesh(head,new THREE.CylinderGeometry(.75,.75,.1,28),armor).rotation.x=Math.PI/2;
    for(const [r,m] of [[.62,glow],[.4,dark],[.18,glow]]){const t=mesh(head,new THREE.TorusGeometry(r,.05,6,28),m);t.position.z=.06;const b=mesh(head,new THREE.TorusGeometry(r,.05,6,28),m);b.position.z=-.06}
    spin=head;scale=1.4;}
  else{hover=1.3;mesh(body,new THREE.SphereGeometry(.34,14,10),armor,0,0,0);
    box(body,.42,.12,.12,glow,0,0,.32);box(body,.12,.42,.12,glow,0,0,.32);spin=mesh(body,new THREE.TorusGeometry(.5,.03,6,24),glow);}
  body.scale.setScalar(scale);joinParts(body,[spin]);
  const CM=common(root,K,team,scale,C.radius);
  return{root,body,legL,legR,armL,armR,...CM,mats:K.mats,flash:K.flash,height:(hover?hover+.6:2.2*scale),
    anim(dt,t){if(hover)body.position.y=hover+Math.sin(t*3+root.id)*.12;if(spin&&key==='dummy')spin.rotation.y+=dt*.6;else if(spin)spin.rotation.z+=dt*3}};
}

// ---------- bosses ----------
export function buildBoss(key){
  const C=BOSSES[key],K=kit({armor:0x3a2a22,seraph:0x8a8270,carrier:0x2e2218}[key]||0x1c1a24,C.color,1),{armor,dark,glow}=K,root=new THREE.Group(),body=new THREE.Group();root.add(body);
  const parts={};let legL=null,legR=null,armL=null,armR=null,scale=1,hover=0;
  if(key==='collector'){scale=1.5;
    legL=new THREE.Group();legL.position.set(-.3,1.1,0);legR=new THREE.Group();legR.position.set(.3,1.1,0);body.add(legL,legR);
    for(const L of [legL,legR]){box(L,.26,1.1,.3,armor,0,-.55,0);box(L,.3,.12,.5,dark,0,-1.08,.1)}
    box(body,.8,1,.45,armor,0,1.7,0);box(body,.5,.08,.04,glow,0,1.9,.24);box(body,.5,.08,.04,glow,0,1.6,.24);
    mesh(body,new THREE.OctahedronGeometry(.3),dark,0,2.5,.05);
    for(let i=0;i<4;i++)mesh(body,new THREE.SphereGeometry(.05,6,6),glow,-.12+i*.08,2.55,.28);
    for(let i=0;i<5;i++){const s=box(body,.05,.7+i*.08,.05,glow,-.3+i*.15,2.3,-.3);s.rotation.x=-.5}
    armL=new THREE.Group();armL.position.set(-.6,2.1,0);armR=new THREE.Group();armR.position.set(.6,2.1,0);body.add(armL,armR);
    for(const A of [armL,armR]){box(A,.2,1.2,.22,armor,0,-.6,0);for(let i=-1;i<=1;i++){const cl=mesh(A,new THREE.ConeGeometry(.05,.6,5),glow,i*.08,-1.45,.1);cl.rotation.x=Math.PI}}}
  else if(key==='armor'){scale=1.35;
    legL=new THREE.Group();legL.position.set(-.55,1.1,0);legR=new THREE.Group();legR.position.set(.55,1.1,0);body.add(legL,legR);
    for(const L of [legL,legR]){box(L,.55,1.1,.6,armor,0,-.55,0)}
    box(body,2,1.4,1.3,armor,0,1.9,0);for(let i=0;i<4;i++)box(body,.06,1.1,.04,glow,-.6+i*.4,1.9,.66);
    box(body,.6,.4,.5,dark,0,2.8,.35);box(body,.4,.06,.04,glow,0,2.82,.61);
    for(const s of [-1,1]){const sp=mesh(body,new THREE.ConeGeometry(.2,.8,6),dark,s*.9,2.85,0);sp.rotation.z=-s*.5}
    armL=new THREE.Group();armL.position.set(-1.3,2.4,0);armR=new THREE.Group();armR.position.set(1.3,2.4,0);body.add(armL,armR);
    for(const A of [armL,armR]){box(A,.6,1.6,.7,armor,0,-.8,0);box(A,.8,.6,.8,dark,0,-1.8,0);box(A,.82,.06,.82,glow,0,-1.5,0)}}
  else if(key==='voice'){hover=2.6;scale=1.3;
    parts.core=mesh(body,new THREE.IcosahedronGeometry(.75,1),glow);
    parts.shell=mesh(body,new THREE.IcosahedronGeometry(1.05,0),new THREE.MeshStandardMaterial({color:0x10182a,metalness:.8,roughness:.25,wireframe:true,transparent:true}));
    parts.r1=mesh(body,new THREE.TorusGeometry(1.6,.05,6,48),glow);parts.r2=mesh(body,new THREE.TorusGeometry(2,.04,6,48),glow);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2,t=box(body,.05,1.6,.05,dark,Math.cos(a)*.6,-1.2,Math.sin(a)*.6);t.rotation.set(Math.sin(a)*.2,0,Math.cos(a)*.2)}}
  else if(key==='archivist'){hover=1.2;scale=1.3;
    const robe=mesh(body,new THREE.ConeGeometry(.9,2.6,8,1,true),dark,0,1.1,0);robe.material=dark;
    mesh(body,new THREE.CylinderGeometry(.42,.6,.9,8),armor,0,2.5,0);mesh(body,new THREE.SphereGeometry(.3,14,10),armor,0,3.15,0);
    box(body,.5,.07,.05,glow,0,3.17,.27);const hood=mesh(body,new THREE.ConeGeometry(.42,.7,8,1,true),dark,0,3.45,-.05);hood.material=dark;
    mesh(body,new THREE.OctahedronGeometry(.28),glow,0,2.55,.5);
    parts.books=[];for(let i=0;i<5;i++){const g=new THREE.Group();g.position.y=2.4;body.add(g);const b=box(g,.5,.7,.1,armor,1.7,0,0);box(g,.42,.04,.12,glow,1.7,.2,0);g.rotation.y=i/5*Math.PI*2;parts.books.push(g)}}
  else if(key==='omega'){scale=1.45;
    legL=new THREE.Group();legL.position.set(-.5,1.2,0);legR=new THREE.Group();legR.position.set(.5,1.2,0);body.add(legL,legR);
    for(const L of [legL,legR]){box(L,.45,1.2,.5,armor,0,-.6,0);box(L,.05,.8,.02,glow,0,-.5,.26)}
    box(body,1.5,1.3,.9,armor,0,1.95,0);mesh(body,new THREE.OctahedronGeometry(.4),glow,0,2,.5);
    for(const s of [-1,1]){const c=mesh(body,new THREE.OctahedronGeometry(.45),glow,s*1.05,2.75,0);c.scale.set(.6,1.4,.6)}
    box(body,.55,.5,.55,dark,0,2.9,0);box(body,.45,.07,.04,glow,0,2.92,.29);
    parts.r1=mesh(body,new THREE.TorusGeometry(1.1,.05,6,48),glow,0,3.4,-.3);parts.r2=mesh(body,new THREE.TorusGeometry(.8,.03,6,40),glow,0,3.4,-.3);
    armL=new THREE.Group();armL.position.set(-1,2.5,0);armR=new THREE.Group();armR.position.set(1,2.5,0);body.add(armL,armR);
    for(const A of [armL,armR]){box(A,.4,1.4,.45,armor,0,-.7,0);const bl=mesh(A,new THREE.ConeGeometry(.12,1,5),glow,0,-1.8,.15);bl.rotation.x=Math.PI}
    parts.omega=true}
  else if(key==='carrier'){scale=1.4;
    legL=new THREE.Group();legL.position.set(-.5,1,0);legR=new THREE.Group();legR.position.set(.5,1,0);body.add(legL,legR);
    for(const L of [legL,legR]){box(L,.5,1,.55,armor,0,-.5,0);box(L,.6,.14,.75,dark,0,-.95,.1)}
    const torso=box(body,1.6,1.1,1.1,armor,0,1.75,.15);torso.rotation.x=.3;box(body,1.1,.07,.05,glow,0,1.85,.75).rotation.x=.3;
    box(body,.5,.42,.5,dark,0,2.25,.75);box(body,.36,.06,.04,glow,0,2.27,1.01);
    // the burden: a caged core carried on the back
    parts.orb=mesh(body,new THREE.IcosahedronGeometry(.75,1),glow,0,2.75,-.75);
    parts.cage=mesh(body,new THREE.IcosahedronGeometry(1.05,0),new THREE.MeshStandardMaterial({color:0x2a1a10,metalness:.8,roughness:.3,wireframe:true,transparent:true}),0,2.75,-.75);
    for(const s of [-1,1]){const st=box(body,.12,1.3,.12,dark,s*.55,2.2,-.45);st.rotation.x=-.4}
    armL=new THREE.Group();armL.position.set(-1.05,2.2,.2);armR=new THREE.Group();armR.position.set(1.05,2.2,.2);body.add(armL,armR);
    for(const A of [armL,armR]){box(A,.5,1.5,.55,armor,0,-.75,0);box(A,.65,.5,.65,dark,0,-1.65,0);box(A,.67,.06,.67,glow,0,-1.4,0)}}
  else if(key==='manticore'){scale=1.3;
    const torso=mesh(body,new THREE.SphereGeometry(1,18,12),armor,0,1.5,0);torso.scale.set(.8,.7,1.6);
    for(let i=0;i<4;i++)box(body,.9-i*.1,.05,.06,glow,0,1.95-i*.03,.8-i*.5).rotation.x=-.1;
    const head=new THREE.Group();head.position.set(0,1.9,1.55);body.add(head);
    box(head,.7,.6,.7,armor,0,0,0);box(head,.5,.25,.5,dark,0,-.3,.35);for(const s of [-1,1])mesh(head,new THREE.SphereGeometry(.08,8,6),glow,s*.2,.1,.36);
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2,sp=mesh(head,new THREE.ConeGeometry(.08,.6,5),dark,Math.cos(a)*.42,Math.sin(a)*.42,-.2);sp.rotation.set(Math.PI/2,0,a-Math.PI/2)}
    parts.legs=[];for(const z of [.9,-.9])for(const s of [-1,1]){const g=new THREE.Group();g.position.set(s*.55,1.3,z);body.add(g);box(g,.26,1.3,.3,dark,0,-.6,0);box(g,.3,.1,.45,armor,0,-1.25,.1);parts.legs.push(g)}
    // segmented scorpion tail curling over the back
    parts.tail=new THREE.Group();parts.tail.position.set(0,1.8,-1.4);body.add(parts.tail);let seg=parts.tail;
    for(let i=0;i<6;i++){const g=new THREE.Group();g.position.set(0,i?.45:0,0);g.rotation.x=-.45;seg.add(g);mesh(g,new THREE.SphereGeometry(.26-i*.025,10,8),armor,0,.22,0);seg=g}
    const sting=mesh(seg,new THREE.ConeGeometry(.16,.8,6),glow,0,.7,.1);sting.rotation.x=.6}
  else if(key==='seraph'){hover=2.2;scale=1.25;
    mesh(body,new THREE.ConeGeometry(.6,2,8,1,true),dark,0,-.2,0).material=dark;
    mesh(body,new THREE.CylinderGeometry(.35,.5,1,8),armor,0,1.2,0);mesh(body,new THREE.SphereGeometry(.3,14,10),armor,0,1.95,0);
    box(body,.45,.06,.05,glow,0,1.97,.28);mesh(body,new THREE.OctahedronGeometry(.22),glow,0,1.3,.42);
    const halo=mesh(body,new THREE.TorusGeometry(.5,.05,6,32),glow,0,2.5,-.1);halo.rotation.x=Math.PI/2-.3;
    parts.wings=[];for(let i=0;i<3;i++)for(const s of [-1,1]){const g=new THREE.Group();g.position.set(s*.25,1.5+(1-i)*.45,-.25);body.add(g);
      const w=box(g,1.9-i*.3,.05,.6,armor,s*(.95-i*.15),0,0);w.rotation.z=s*(.25-i*.3);box(g,1.9-i*.3,.07,.08,glow,s*(.95-i*.15),0,.32).rotation.z=s*(.25-i*.3);
      g.userData={s,i};parts.wings.push(g)}}
  else if(key==='archon'){scale=1.5;
    legL=new THREE.Group();legL.position.set(-.4,1.2,0);legR=new THREE.Group();legR.position.set(.4,1.2,0);body.add(legL,legR);
    for(const L of [legL,legR]){box(L,.4,1.2,.45,armor,0,-.6,0);box(L,.42,.06,.47,glow,0,-.3,0)}
    const robe=mesh(body,new THREE.ConeGeometry(1,1.6,8,1,true),dark,0,1.1,0);robe.material=dark;
    box(body,1.3,1.2,.8,armor,0,2.1,0);box(body,.06,1,.04,glow,0,2.1,.41);
    for(const s of [-1,1]){box(body,.6,.25,.9,armor,s*.85,2.75,0).rotation.z=-s*.2;box(body,.62,.05,.92,glow,s*.85,2.62,0).rotation.z=-s*.2}
    box(body,.5,.55,.5,dark,0,3.0,0);box(body,.4,.06,.04,glow,0,3.02,.26);
    for(let i=0;i<5;i++){const a=(i-2)*.32;mesh(body,new THREE.ConeGeometry(.06,.45,5),glow,Math.sin(a)*.3,3.45,Math.cos(a)*.15-.05)}
    parts.r1=mesh(body,new THREE.TorusGeometry(1.4,.05,6,48),glow,0,2.6,-.7);parts.r2=mesh(body,new THREE.TorusGeometry(1,.03,6,40),glow,0,2.6,-.7);parts.omega=true;
    armL=new THREE.Group();armL.position.set(-.95,2.6,0);armR=new THREE.Group();armR.position.set(.95,2.6,0);body.add(armL,armR);
    for(const A of [armL,armR])box(A,.36,1.3,.4,armor,0,-.65,0);
    box(armR,.1,2.6,.06,glow,0,-1.6,.3);box(armR,.5,.08,.2,armor,0,-.4,.3);
    const scale2=new THREE.Group();scale2.position.set(0,-1.4,.2);armL.add(scale2);box(scale2,1,.04,.04,glow,0,0,0);
    for(const s of [-1,1])mesh(scale2,new THREE.CylinderGeometry(.22,.18,.05,10),armor,s*.48,-.35,0)}
  else{scale=1.25;
    const ab=mesh(body,new THREE.SphereGeometry(1,20,14),armor,0,1.3,-1.2);ab.scale.set(1.1,.8,1.5);
    for(let i=0;i<3;i++){const st=mesh(body,new THREE.TorusGeometry(.95-i*.12,.04,6,32),glow,0,1.3,-.7-i*.55);st.scale.set(1.15,.85,1)}
    box(body,1,.8,1,armor,0,1.6,.4);mesh(body,new THREE.SphereGeometry(.4,14,10),dark,0,2.0,1.0);
    for(const s of [-1,1])mesh(body,new THREE.SphereGeometry(.09,8,6),glow,s*.18,2.08,1.35);
    parts.legs=[];for(let i=0;i<3;i++)for(const s of [-1,1]){const g=new THREE.Group();g.position.set(s*.55,1.4,.6-i*.5);body.add(g);const l=box(g,.08,1.6,.08,dark,s*.55,-.5,0);l.rotation.z=s*.9;parts.legs.push(g)}}
  body.scale.setScalar(scale);joinParts(body,Object.values(parts).flat());
  const CM=common(root,K,1,scale,C.radius);
  return{root,body,legL,legR,armL,armR,...CM,mats:K.mats,flash:K.flash,height:(hover?hover+2:3*scale),boss:true,
    anim(dt,t,sp,amp){
      if(hover)body.position.y=hover+Math.sin(t*1.6)*.25;
      if(parts.omega){parts.r1.rotation.z=t*.9;parts.r2.rotation.z=-t*1.3}
      else if(parts.r1){parts.r1.rotation.x=t*.8;parts.r1.rotation.y=t*.5;parts.r2.rotation.y=-t*.6;parts.r2.rotation.z=t*.4;parts.shell.rotation.y=t*.3;parts.core.scale.setScalar(1+Math.sin(t*5)*.08)}
      if(parts.books)parts.books.forEach((g,i)=>{g.rotation.y=t*.7+i/5*Math.PI*2;g.position.y=2.4+Math.sin(t*2+i)*.2});
      if(parts.legs)parts.legs.forEach((g,i)=>g.rotation.x=Math.sin(t*8+i)*.35*amp);
      if(parts.orb){parts.orb.scale.setScalar(1+Math.sin(t*4)*.1);parts.cage.rotation.y=t*.6;parts.cage.rotation.x=t*.3}
      if(parts.tail){parts.tail.rotation.y=Math.sin(t*1.7)*.25;parts.tail.rotation.x=Math.sin(t*2.3)*.12}
      if(parts.wings)parts.wings.forEach(g=>g.rotation.z=g.userData.s*Math.sin(t*3+g.userData.i*.6)*.22)}};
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
  fu.t0.value.set(TEAM_COL[0]);fu.t1.value.set(TEAM_COL[1]);
  flat(tileUV(F?new THREE.PlaneGeometry(FW,FD):new THREE.CircleGeometry(R+2,96)),fm,0,0,0).receiveShadow=true;updaters.push((dt,t)=>fu.uT.value=t);
  // the platform the arena stands on, floating above the city
  const wallCol=new THREE.Color(L.base).multiplyScalar(.62),hull=panelMaterial(wallCol,L.style==='ice'?'plates':L.style,hiQ,{h:1,scale:.1});
  if(F){add(new THREE.BoxGeometry(FW,7,FD),hull,0,-3.52,0);for(const s of [-1,1]){add(new THREE.BoxGeometry(FW+.1,.12,.12),basic(T.rim,1.7),0,-.5,s*FD/2);add(new THREE.BoxGeometry(.12,.12,FD+.1),basic(T.rim,1.7),s*FW/2,-.5,0)}}
  else{add(new THREE.CylinderGeometry(R+2,R-2,7,96,1,true),hull,0,-3.5,0);for(const [y,r] of [[-.7,R+1.66],[-3.4,R+.12]]){const e=add(new THREE.TorusGeometry(r,.07,6,128),basic(T.rim,1.5),0,y,0);e.rotation.x=Math.PI/2}}
  // a soft dark spot where something stands on the floor
  const spotM=new THREE.MeshBasicMaterial({color:0,map:spotTex(),transparent:true,opacity:.62,depthWrite:false}),spotG=new THREE.PlaneGeometry(2,2),ground=(x,z,r,y=.015)=>flat(spotG,spotM,x,y,z).scale.setScalar(r);
  // pillars
  const pStyle=L.style==='ice'?'plates':L.style,pm=panelMaterial(new THREE.Color(L.base).multiplyScalar(.8),pStyle,hiQ,{h:4.5,scale:.2}),cap=new THREE.MeshStandardMaterial({color:new THREE.Color(L.base).multiplyScalar(.45),metalness:.7,roughness:.3});
  const crystalM=T.pillar==='crystal'?rimLight(new THREE.MeshStandardMaterial({color:0x9fdcf4,metalness:.1,roughness:.12,envMapIntensity:1.6,emissive:0x1c5878,flatShading:true}),0xbdf0ff,1.2):null;
  const glowOf={};const gm=(c,k=1.8)=>glowOf[c+'|'+k]??=basic(c,k,{side:THREE.DoubleSide});
  into=still;
  for(const [x,z,r,isWall] of map.pillars){if(isWall)continue;
    const c=x<-1?TEAM_COL[0]:x>1?TEAM_COL[1]:T.accent;ground(x,z,r*1.75);
    const at=(geo,mat,y,rot=0,cast=true)=>{const m=add(geo,mat,x,y,z,cast);m.rotation.y=rot;return m};
    if(T.pillar==='box'){const h=4.4,q=Math.PI/4,w=r*1.5;at(rbox(w,h,w,.16),pm,h/2,q);at(rbox(w+.16,.5,w+.16,.12),cap,.25,q);at(rbox(w+.12,.4,w+.12,.12),cap,h-.1,q);
      for(const y of [.72,3.72])at(rbox(w+.05,.09,w+.05,.03),gm(T.accent),y,q,false);
      for(const s of [-1,1])for(const k of [-1,1]){const m=at(new THREE.BoxGeometry(.07,1.7,.07),gm(c,1.6),2.2,q,false);m.position.x+=Math.cos(q)*s*w*.5+Math.sin(q)*k*w*.32;m.position.z+=-Math.sin(q)*s*w*.5+Math.cos(q)*k*w*.32}}
    else if(T.pillar==='crystal'){const main=at(new THREE.CylinderGeometry(r*.5,r*.82,4.6,6),crystalM,2.3,x);const tip=at(new THREE.ConeGeometry(r*.5,1.6,6),crystalM,5.4,x);
      for(let i=0;i<4;i++){const a=i*1.7+x,k=.5+(i%3)*.18,m=at(new THREE.ConeGeometry(r*.34,3.4*k,5),crystalM,1.35*k,a);m.position.x+=Math.cos(a)*r*.62;m.position.z+=Math.sin(a)*r*.62;m.rotation.set(Math.sin(a)*.42,a,-Math.cos(a)*.42)}
      const sh=at(new THREE.OctahedronGeometry(r*.3),gm(0x9ffcff,1.7),7.1,0,false);g.add(sh);updaters.push((dt,t)=>{sh.rotation.y+=dt;sh.position.y=7.1+Math.sin(t*1.5+x)*.25})}
    else if(T.pillar==='obelisk'){const h=6.6,q=Math.PI/4;at(prism(r*.98,r*.95,.6,4,.1),cap,0,q);at(prism(r*.86,r*.48,h,4,.08),pm,.55,q);at(new THREE.ConeGeometry(r*.48,1.1,4),gm(T.accent,1.5),h+1.1,q,false);
      for(const y of [1.5,3.4,5.3]){const k=r*(.86-(.38*y/h))+.03;at(new THREE.CylinderGeometry(k,k+.012,.1,4,1,true),gm(c,1.8),y+.55,q,false)}}
    else{const n=T.pillar==='wall'?8:6,h=T.pillar==='wall'?3.2:4.6;at(prism(r*1.06,r*1.0,.5,n,.12),cap,0);at(prism(r*.92,r*.82,h,n,.14),pm,.4);at(prism(r*.95,r*.86,.42,n,.12),cap,h+.25);
      for(const y of [.62,h-.35])at(new THREE.CylinderGeometry(r*.93,r*.945,.1,n,1,true),gm(c),y,0,false);
      const ring=at(new THREE.TorusGeometry(r*.5,.05,6,n),gm(c,1.6),h+.69,0,false);ring.rotation.set(Math.PI/2,0,n===6?Math.PI/2:Math.PI/8)}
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
      flat(FX_GEO.disc,additive(col,1.4,{vertexColors:true,opacity:.9}),P.x,.06,P.z).scale.setScalar(P.r);ground(P.x,P.z,P.r*1.3);
      const rings=[0,1,2].map(()=>{const r=add(new THREE.TorusGeometry(P.r*.8,.05,6,40),basic(col,1.8,{transparent:true,opacity:.8}),P.x,.2,P.z);r.rotation.x=Math.PI/2;return r});
      const l=new THREE.PointLight(col,12,9,1.5);l.position.set(P.x,1.2,P.z);g.add(l);
      updaters.push((dt,t)=>rings.forEach((r,i)=>{const k=(t*.8+i/3)%1;r.position.y=.2+k*3.2;r.material.opacity=.8*(1-k);r.scale.setScalar(1-k*.4)}))}
  }
  // teleport gates: each pair has its own colour, a swirling floor field, an upright spinning ring and a light
  (map.portals||[]).forEach((pair,pi)=>{const col=PORTAL_COL[pi%PORTAL_COL.length];
    for(const p of pair){ground(p.x,p.z,2.1);
      const base=add(new THREE.TorusGeometry(1.45,.16,6,40),cap,p.x,.05,p.z,true);base.rotation.x=Math.PI/2;
      const disc=flat(new THREE.CircleGeometry(1,40),areaMat(col,1.3),p.x,.08,p.z);disc.scale.setScalar(1.38);
      const ring=add(new THREE.TorusGeometry(1.25,.085,8,48),gm(col,2),p.x,1.6,p.z),film=new THREE.Mesh(new THREE.CircleGeometry(1,40),areaMat(col,.55));film.scale.setScalar(1.22);ring.add(film);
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
        for(const z of [-G.w,G.w]){add(new THREE.CylinderGeometry(.17,.17,3.6,12),gm(c,2),gx,1.8,z);add(prism(.42,.36,.5,8,.08),cap,gx,0,z,true)}
        add(new THREE.CylinderGeometry(.15,.15,2*G.w,12),gm(c,2),gx,3.6,0).rotation.x=Math.PI/2;
        const l=new THREE.PointLight(c,26,14,1.3);l.position.set(gx+sd*1.5,2.5,0);g.add(l)}}}
  // the edge of the arena: a low wall with a glowing rail and a thin energy fence above it
  if(!F){const em=panelMaterial(new THREE.Color(L.base).multiplyScalar(.7),pStyle,hiQ,{h:1.6,scale:.14});em.side=THREE.DoubleSide;
    add(new THREE.CylinderGeometry(R+1.75,R+1.55,1.2,96,1,true),em,0,.6,0).receiveShadow=true;
    flat(new THREE.RingGeometry(R+1.75,R+2.5,96),cap,0,1.2,0);
    add(new THREE.TorusGeometry(R+1.75,.08,6,128),gm(T.rim,1.8),0,1.22,0).rotation.x=Math.PI/2;
    const fence=add(FX_GEO.wall,additive(T.rim,.5,{vertexColors:true,opacity:.35}),0,2.2,0);fence.scale.set(R+1.8,1.4,R+1.8);updaters.push((dt,t)=>fence.material.opacity=.3+.07*Math.sin(t*1.3));
    into=still;for(let i=0;i<24;i++){const a=(i+.5)/24*Math.PI*2,p=add(rbox(.5,1.7,.9,.1),cap,Math.cos(a)*(R+1.95),.85,Math.sin(a)*(R+1.95));p.rotation.y=-a;const q=add(new THREE.BoxGeometry(.06,.9,.12),gm(T.rim,1.5),Math.cos(a)*(R+1.69),.85,Math.sin(a)*(R+1.69));q.rotation.y=-a}into=g}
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
  {const py=heightAt(map,0,0);ground(0,0,2.8,py+.015);add(prism(1.95,1.7,.3,6,.1),cap,0,py,0,true);const e=add(new THREE.CylinderGeometry(1.79,1.82,.06,6,1,true),gm(T.accent,1.8),0,py+.17,0);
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
    dispose(){scene.remove(g);if(env){if(scene.environment===env)scene.environment=null;env.dispose()}g.traverse(o=>{if(o.geometry&&!o.geometry.userData.shared)o.geometry.dispose();o.isInstancedMesh&&o.dispose();if(o.material)for(const mt of Array.isArray(o.material)?o.material:[o.material])mt.dispose()})}};
}
