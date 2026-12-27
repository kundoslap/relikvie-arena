// Relikvie Aréna — the hero models made in Blender: loading, putting a skin together and playing the animations.
// A file in /models/ holds one hero: a mesh with shading baked into the vertices, a skeleton and its clips. Phones and
// the low quality setting get the light version. All parts of a hero and of its skin are joined into one skinned mesh,
// so a hero costs five draw calls whatever it wears.
import * as THREE from 'three';
import {loadDetail} from './gfx.js';

const DIR='/models/',KEYS=['striker','guardian','technician','pyro','cryo','hook'];
const TD=new TextDecoder();
function parse(buf){
  const n=new DataView(buf).getUint32(4,true),H=JSON.parse(TD.decode(new Uint8Array(buf,8,n))),o=8+n;
  H.view=(T,[at,len])=>new T(buf,o+at,len);return H;
}
async function load(name){
  for(let i=0;;i++){
    try{const r=await fetch(DIR+name+'.bin');if(!r.ok)throw new Error(name+' '+r.status);const b=await r.arrayBuffer();if(TD.decode(new Uint8Array(b,0,4))!=='RLK1')throw new Error(name+': not a model');return parse(b)}
    catch(e){if(i>=2)throw e;await new Promise(r=>setTimeout(r,600*(i+1)))}
  }
}
const files=new Map();
const file=name=>{if(!files.has(name)){const p=load(name);p.catch(()=>files.delete(name));files.set(name,p)}return files.get(name)};
let lite=false;
// starts the download; `light` chooses the light meshes
export function preloadHeroes(light){lite=light;loadDetail(!light);file('npc').catch(()=>{});file('acc').catch(()=>{});for(const k of KEYS)file(k+(lite?'-lite':'')).catch(()=>{})}

// ---------- geometry ----------
function unpack(H,m){
  if(m.u)return m.u;
  const q=H.view(Uint16Array,m.p),pos=new Float32Array(q.length);for(let i=0;i<q.length;i++)pos[i]=q[i]/65535*m.sc+m.lo[i%3];
  return m.u={n:m.n,pos,nor:H.view(Int8Array,m.nr),ao:H.view(Uint8Array,m.ao),et:m.et&&H.view(Uint8Array,m.et),j:H.view(Uint8Array,m.j),w:H.view(Uint8Array,m.w),ix:H.view(Uint16Array,m.ix),mt:m.mt};
}
// parts: [{u, bone (or a map of bone numbers), at, scale:[x,y,z], cape}] → one geometry with a group per material
function assemble(parts){
  const n=parts.reduce((s,p)=>s+p.u.n,0),pos=new Float32Array(n*3),nor=new Int8Array(n*4),col=new Uint8Array(n*3),si=new Uint8Array(n*4),sw=new Uint8Array(n*4),by=[[],[],[],[],[],[]];let o=0;
  for(const {u,bones,at=[0,0,0],scale=[1,1,1],cape} of parts){
    for(let i=0;i<u.n;i++){const k=o+i;for(let a=0;a<3;a++){pos[k*3+a]=u.pos[i*3+a]*scale[a]+at[a];nor[k*4+a]=u.nor[i*3+a];}const et=u.et?u.et[i]:128;col[k*3]=58+u.ao[i]*.772;col[k*3+1]=et&1?255:0;col[k*3+2]=(et>>1)*2;
      const b0=u.j[i*2],b1=u.j[i*2+1];si[k*4]=bones?bones[b0]:b0;si[k*4+1]=bones?bones[b1]:b1;sw[k*4]=u.w[i];sw[k*4+1]=255-u.w[i]}
    let at0=0;u.mt.forEach((c,m)=>{if(c)by[cape&&m===1?5:m].push([u.ix,at0,c,o]);at0+=c});o+=u.n}
  const total=by.flat().reduce((s,x)=>s+x[2],0),ix=n>65535?new Uint32Array(total):new Uint16Array(total),g=new THREE.BufferGeometry();let t=0;
  by.forEach((list,m)=>{const st=t;for(const [src,a,c,off] of list)for(let i=0;i<c;i++)ix[t++]=src[a+i]+off;if(t>st)g.addGroup(st,t-st,m)});
  g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,4,true));g.setAttribute('color',new THREE.BufferAttribute(col,3,true));
  g.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4,true));g.setIndex(new THREE.BufferAttribute(ix,1));g.userData.shared=true;return g;
}
// where each accessory sits: the bone and the anchor of the hero's body
const HEAD=['helm','mask','ears','horns','hood','crown','crest','antenna','halo','skull','tiara','wingedHelm','necklace'],COVER=['helm','hood','skull','wingedHelm','crown','crest','tiara'];
const geoCache=new Map();
function heroGeometry(k,H,A,skin){
  const accs=Array.isArray(skin.acc)?skin.acc:skin.acc?[skin.acc]:[],key=k+'|'+accs.join()+'|'+(skin.emblem||'')+'|'+(skin.cape!=null);
  if(geoCache.has(key))return geoCache.get(key);
  const b=n=>H.bones.findIndex(x=>x[0]===n),a=H.a,parts=[{u:unpack(H,H.body)}],hs=a.hr/.14,back=accs.includes('cape')||accs.includes('wings');
  const add=(m,bone,at,s=1,sc)=>{const d=A.m[m];if(d)parts.push({u:unpack(A,d),bones:Array.isArray(bone)?bone.map(b):[b(bone)],at,scale:sc||[s,s,s],cape:m==='cape'&&skin.cape!=null})};
  if(!accs.some(x=>COVER.includes(x))&&H.orn.n)parts.push({u:unpack(H,H.orn)});
  if(H.pack&&!back)parts.push({u:unpack(H,H.pack)});
  const big=a.w/.2,cs=Math.min(1.35,.7+.3*big),pc=a.cape;
  for(const x of accs){
    if(HEAD.includes(x))add(x,x==='necklace'?'neck':'head',a.head,hs);
    else if(x==='reactor'||x==='amulet')add(x,'chest',x==='amulet'?[a.chest[0],a.chest[1]+.04,a.chest[2]]:a.chest,cs);
    else if(x==='emblem')add('emblem_'+(skin.emblem||'star'),'chest',a.chest,cs);
    else if(x==='belt')add(x,'hips',[0,a.belt,0],1,[big*.98,1,big*.98]);
    else if(x==='shoulders'){const s=(a.pad/.37)**.75;add('shouldersL','padL',[a.pad,a.padY+.03,0],s);add('shouldersR','padR',[-a.pad,a.padY+.03,0],s)}
    else if(x==='quiver')add(x,'chest',a.back,1);
    else if(x==='wings'){add('wingL','wingL',[pc[0],pc[1]-.12,H.pack?pc[2]:a.back[2]],cs);add('wingR','wingR',[pc[0],pc[1]-.12,H.pack?pc[2]:a.back[2]],cs)}
    else if(x==='cape')add(x,['cape','cape2'],pc,1,[big**.9,1,1]);
  }
  const g=assemble(parts);geoCache.set(key,g);return g;
}

// ---------- animation ----------
const GAIT=Math.PI/2; // where in the running cycle the body leans over the standing leg
const LOWER=/^(hips|leg|shin|foot|coat|chain)/;
const smooth=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)};
class Player{
  constructor(H){
    this.H=H;this.N=H.bones.length;this.names=H.bones.map(b=>b[0]);this.at=n=>this.names.indexOf(n);
    this.upper=this.names.map(n=>LOWER.test(n)?0:1);this.hips=0;this.spine=this.at('spine');this.weapon=this.at('weapon');
    if(!H.c){H.c={};for(const [k,c] of Object.entries(H.clips))H.c[k]={d:c.d,l:c.l,n:c.n,b:c.b,q0:H.view(Int16Array,c.q0),q:H.view(Int16Array,c.q),h:H.view(Int16Array,c.h),w:c.w&&H.view(Int16Array,c.w)}}
    this.bones=H.bones.map(([n,p,r])=>{const b=new THREE.Bone();b.name=n;const pr=p<0?[0,0,0]:H.bones[p][2];b.position.set(r[0]-pr[0],r[1]-pr[1],r[2]-pr[2]);return b});
    H.bones.forEach(([,p],i)=>{if(p>=0)this.bones[p].add(this.bones[i])});
    this.rest=this.weapon<0?null:this.bones[this.weapon].position.clone();
    this.skeleton=new THREE.Skeleton(this.bones,H.bones.map(([,,r])=>new THREE.Matrix4().makeTranslation(-r[0],-r[1],-r[2])));
    this.q=new Float32Array(this.N*4);this.t=new Float32Array(this.N*4);this.p=[0,0,0];this.s=[0,0,0];this.s2=[0,0,0];this.reset();
  }
  reset(){this.phase=0;this.idle=Math.random();this.run=0;this.yaw=0;this.back=0;this.one=null;this.hit=1;this.stunW=0;this.stunT=0;this.emote=null;this.emW=0;this.emK=null;this.emT=0;this.die=-1;this.vx=this.vz=0;this.still=0;this.wait=5+Math.random()*7;this.sw=[0,0,0,0];this.dashW=this.dashT=this.airW=this.airT=0}
  // one-shot clips: 'atk' and 'cast' move the upper body; 'ult' and 'land' the whole hero while it stands
  play(k){if(!this.H.c[k]){if(k!=='ult')return;k='cast'}if(k==='atk'&&this.one?.k==='ult'&&this.one.t<.65)return;this.one={k,t:0}}
  hurt(){if(this.hit>.6)this.hit=0}
  // a blow or the kick of the own weapon: a sudden turn of the upper body to the side (x, z) seen from the hero
  jolt(x,z){this.sw[2]=Math.max(-5,Math.min(5,this.sw[2]+z));this.sw[3]=Math.max(-5,Math.min(5,this.sw[3]-x))}
  sample(k,f,w,mask){
    const c=this.H.c[k],T=this.t,Q=this.q,nb=c.b.length,x=Math.max(0,Math.min(1,f))*(c.n-1),i=Math.min(c.n-2,Math.floor(x)),r=x-i;
    for(let j=0;j<c.q0.length;j++)T[j]=c.q0[j]/32767;
    for(let j=0;j<nb;j++){const a=(i*nb+j)*4,b=a+nb*4,o=c.b[j]*4;for(let e=0;e<4;e++)T[o+e]=(c.q[a+e]+(c.q[b+e]-c.q[a+e])*r)/32767}
    for(let j=0;j<this.N;j++){const ww=mask?w*mask[j]:w;if(!ww)continue;const o=j*4;if(ww>=1){for(let e=0;e<4;e++)Q[o+e]=T[o+e];continue}
      const s=Q[o]*T[o]+Q[o+1]*T[o+1]+Q[o+2]*T[o+2]+Q[o+3]*T[o+3]<0?-1:1;for(let e=0;e<4;e++)Q[o+e]+=(T[o+e]*s-Q[o+e])*ww}
    if(!mask)for(let e=0;e<3;e++){const v=(c.h[i*3+e]+(c.h[i*3+3+e]-c.h[i*3+e])*r)/8000;this.p[e]+=(v-this.p[e])*w}
    for(let e=0;e<3;e++){const v=c.w?(c.w[i*3+e]+(c.w[i*3+3+e]-c.w[i*3+e])*r)/8000:0;this.s[e]+=(v-this.s[e])*w}
  }
  // turns a bone around the vertical axis of its parent
  turn(i,a){const s=Math.sin(a/2),c=Math.cos(a/2),o=i*4,Q=this.q,x=Q[o],y=Q[o+1],z=Q[o+2],w=Q[o+3];Q[o]=c*x+s*z;Q[o+1]=c*y+s*w;Q[o+2]=c*z-s*x;Q[o+3]=c*w-s*y}
  // tilts a bone around its own x and z axis by small angles
  tilt(i,ax,az){if(i<0)return;const o=i*4,Q=this.q,x=Q[o],y=Q[o+1],z=Q[o+2],w=Q[o+3],a=ax/2,b=az/2;Q[o]=x+w*a+y*b;Q[o+1]=y+z*a-x*b;Q[o+2]=z+w*b-y*a;Q[o+3]=w-x*a-z*b}
  // Weight: a sudden start, stop or turn throws the body and everything loose on it the other way; a spring brings it back.
  // `w` is the square root of the mass in units of 100 kg: the body of a heavy hero swings slower and longer.
  sway(dt,sp,dir){
    const vx=Math.sin(dir)*sp,vz=Math.cos(dir)*sp,s=this.sw,h=Math.min(dt,.04),w=this.w||1,f=Math.min(1,h*7/w);this.vx+=(vx-this.vx)*f;this.vz+=(vz-this.vz)*f;
    const tx=Math.max(-.3,Math.min(.3,(vz-this.vz)*.055)),tz=Math.max(-.3,Math.min(.3,-(vx-this.vx)*.055)),K=130/(w*w),D=13/w;
    s[2]+=((tx-s[0])*K-s[2]*D)*h;s[3]+=((tz-s[1])*K-s[3]*D)*h;
    // a heavy hero rolls from one leg to the other with every step
    const r=this.run*Math.max(0,w-.92)*.16;if(r>.004){const a=Math.sin(this.phase*Math.PI*2+GAIT)*r;this.tilt(this.spine,0,a);this.tilt(this.at('head'),0,-a*.7)}s[0]+=s[2]*h;s[1]+=s[3]*h;
    this.loose??=['cape','cape2','coat','tail','tail2','chain','mastL','mastR'].map(this.at);
    if(Math.abs(s[0])+Math.abs(s[1])>.002){this.tilt(this.spine,s[0]*.8,s[1]*.8);this.tilt(this.at('head'),-s[0]*.45,-s[1]*.45);for(const i of this.loose)this.tilt(i,-s[2]*.05+s[0]*.6,-s[3]*.05+s[1]*.6)}
  }
  // steps per metre: a sprinting hero takes longer steps instead of moving the legs too fast to see
  static cadence(sp,run){return sp/(run+.2*sp)}
  // sp: speed, dir: angle of the movement against the direction the hero faces
  // act: 1 = lunging (evade, charge), 2 = in the air
  update(dt,sp=0,dir=0,stun=false,act=0){
    const C=this.H.c,k=Math.min(1,dt*10);
    if(this.die>=0){this.die+=dt;this.q.fill(0);this.sample('die',this.die/C.die.d,1);this.apply();return}
    // the legs run where the hero goes, the chest keeps aiming; running backwards plays the steps in reverse
    let y=Math.atan2(Math.sin(dir),Math.cos(dir));const bk=sp>.6?(Math.abs(y)>(this.back?1.75:2.05)):this.back;this.back=bk;if(bk)y-=Math.sign(y)*Math.PI;
    this.yaw+=((sp>.6?Math.max(-1.3,Math.min(1.3,y)):0)-this.yaw)*Math.min(1,dt*11);this.run+=(Math.min(1,sp/3.4)-this.run)*Math.min(1,dt*12);
    this.phase=(this.phase+Player.cadence(sp,this.H.run)*dt*(bk?-1:1)+1)%1;this.idle=(this.idle+dt/C.idle.d)%1;
    this.sample('idle',this.idle,1);if(this.run>.01)this.sample('run',this.phase,this.run);
    this.dashT=act===1?Math.min(1,this.dashT+dt/.24):this.dashW<.05?0:this.dashT;this.dashW+=((act===1?1:0)-this.dashW)*Math.min(1,dt*(act===1?26:9));if(this.dashW>.02&&C.dash)this.sample('dash',this.dashT,this.dashW*(bk?.55:1));
    this.airW+=((act===2?1:0)-this.airW)*Math.min(1,dt*(act===2?12:16));if(this.airW>.02&&C.air){this.airT=(this.airT+dt/C.air.d)%1;this.sample('air',this.airT,this.airW)}
    this.stunW+=((stun?1:0)-this.stunW)*k;if(this.stunW>.02){this.stunT=(this.stunT+dt/C.stun.d)%1;this.sample('stun',this.stunT,this.stunW)}
    if(this.emote&&this.emote!==this.emK){this.emK=this.emote;this.emT=0}
    this.emW+=((this.emote?1:0)-this.emW)*k;if(this.emW>.02&&C[this.emK]){this.emT=(this.emT+dt/C[this.emK].d)%1;this.sample(this.emK,this.emT,this.emW,this.emK==='wave'?this.upper:null)}
    if(this.one){const o=this.one,d=C[o.k].d;o.t+=dt;const f=o.t/d,look=o.k==='look';if(f>=1||look&&(sp>.6||stun||this.emote))this.one=null;else{const w=smooth(o.t/(look?.3:.05))*smooth((1-f)/(look?.12:.35)),full=o.k==='ult'||o.k==='land';if(full&&this.run<.95)this.sample(o.k,f,w*(1-this.run));this.sample(o.k,f,full?w*(1-this.run*(o.k==='land'?.7:0)):w,this.upper)}}
    // standing still for a while: the hero looks around and checks the weapon
    this.still=sp>.6||act||this.one||stun||this.emote||this.hit<1?0:this.still+dt;if(this.still>this.wait){this.still=0;this.wait=7+Math.random()*9;if(C.look)this.play('look')}
    if(this.hit<1){this.hit+=dt/C.hit.d;if(!this.one)this.sample('hit',this.hit,.75*smooth((1-this.hit)*2),this.upper)}
    if(Math.abs(this.yaw)>.01){this.turn(this.hips,this.yaw);this.turn(this.spine,-this.yaw*.92)}
    this.sway(dt,sp,dir);
    this.apply();
  }
  apply(){
    const Q=this.q;this.bones.forEach((b,i)=>{const o=i*4;b.quaternion.set(Q[o],Q[o+1],Q[o+2],Q[o+3]).normalize()});
    this.bones[0].position.set(this.p[0],this.p[1],this.p[2]);
    if(this.rest){const b=this.bones[this.weapon];b.position.set(...this.s).applyQuaternion(b.quaternion).add(this.rest)}
  }
}
export const cadence=Player.cadence;

// the detail texture arrives a moment after the first model; the materials pick it up before they are drawn
function armorHook(m){m.onBeforeRender=(r,s,c,g,mat)=>mat.userData.pick?.()}

// ---------- machines (enemies and bosses) ----------
// one skinned mesh as well; its bones are turned by name in models.js
function skeletonOf(list){
  const bones=list.map(([n,p,r])=>{const b=new THREE.Bone(),q=p<0?[0,0,0]:list[p][2];b.name=n;b.position.set(r[0]-q[0],r[1]-q[1],r[2]-q[2]);return b});
  list.forEach(([,p],i)=>{if(p>=0)bones[p].add(bones[i])});return new THREE.Skeleton(bones,list.map(([,,r])=>new THREE.Matrix4().makeTranslation(-r[0],-r[1],-r[2])));
}
export async function foeBody(name,key,mats,body){
  const H=await file(name),E=H.m[key],sk=skeletonOf(E.bones);E.geo??=assemble([{u:unpack(H,E.mesh)}]);
  const m=new THREE.SkinnedMesh(E.geo,mats);armorHook(m);m.add(sk.bones[0]);m.bind(sk,new THREE.Matrix4());m.castShadow=true;m.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.5,0),5);body.add(m);
  return Object.fromEntries(sk.bones.map(b=>[b.name,b]));
}
// ---------- arena parts ----------
// The parts are needed the moment a map is built, so they are loaded before the game starts. Without them (null) the
// maps fall back to plain shapes.
export const arenaFile=await file('arena').catch(e=>{console.error('Díly arén se nenačetly:',e.message);return null});
// five geometries, one per material (armour, dark, accent, glow, team glow); null where a part does not use one
export function partGeo(key){
  const d=arenaFile?.m[key];if(!d)return null;if(d.g)return d.g;
  const u=unpack(arenaFile,d);let at=0;
  return d.g=u.mt.map(c=>{const ix=u.ix.subarray(at,at+c);at+=c;if(!c)return null;
    const map=new Map(),id=new Uint16Array(c);for(let i=0;i<c;i++){let k=map.get(ix[i]);if(k==null)map.set(ix[i],k=map.size);id[i]=k}
    const n=map.size,p=new Float32Array(n*3),q=new Float32Array(n*3),col=new Float32Array(n*3);
    for(const [v,k] of map)for(let a=0;a<3;a++){p[k*3+a]=u.pos[v*3+a];q[k*3+a]=u.nor[v*3+a]/127;col[k*3+a]=.23+u.ao[v]/255*.77}
    const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(q,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setIndex(new THREE.BufferAttribute(id,1));g.userData.shared=true;return g});
}

// Puts a hero into `body`: mats = [armour, suit, accent, glow, team glow, cape]. Resolves to the player, the mesh and the drone.
export async function heroBody(k,skin,mats,body){
  const [H,A]=await Promise.all([file(k+(lite?'-lite':'')),file('acc')]),P=new Player(H),g=heroGeometry(k,H,A,skin),m=new THREE.SkinnedMesh(g,mats);
  armorHook(m);m.add(P.bones[0]);m.bind(P.skeleton,new THREE.Matrix4());m.castShadow=true;m.boundingSphere=new THREE.Sphere(new THREE.Vector3(0,1.2,0),2.6);
  let drone=null;if(H.drone){const u=unpack(H,H.drone);H.droneGeo??=assemble([{u}]);drone=new THREE.Mesh(H.droneGeo,mats);drone.castShadow=true}
  P.update(0);body.add(m);return{player:P,mesh:m,drone};
}
