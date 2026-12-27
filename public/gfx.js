// Relikvie Aréna — the graphics core shared by the models, the maps and the client: the render pipeline (MSAA, soft
// bloom, colour grading), procedural textures, bevelled geometry, rim-lit materials and the soft effect shapes.
// Everything is generated in code; there are no image files to download.
import * as THREE from 'three';
import {Pass,FullScreenQuad} from 'three/addons/postprocessing/Pass.js';

// ---------- render pipeline ----------
// scene → HDR target with MSAA → bloom chain (13-tap downsampling, tent upsampling, so the glow is round and smooth)
// → one final pass: bloom, tone mapping that keeps the hue of the neon colours, contrast, vignette and dithering.
const VS=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`;
const quadMat=(uniforms,fragmentShader,extra={})=>new THREE.ShaderMaterial({uniforms,vertexShader:VS,fragmentShader,depthTest:false,depthWrite:false,toneMapped:false,...extra});
const TONE=`vec3 tone(vec3 c){float x=min(c.r,min(c.g,c.b)),o=x<.08?x-6.25*x*x:.04;c-=o;float p=max(c.r,max(c.g,c.b));if(p<.72)return c;
  float d=.28,n=1.-d*d/(p+d-.72);c*=n/p;return mix(c,vec3(n),1.-1./(.12*(p-n)+1.));}`;
export class Pipeline{
  constructor(renderer,scene,camera,hiQ){
    this.r=renderer;this.scene=scene;this.camera=camera;this.bloom=true;this.strength=hiQ?.62:.5;this.levels=hiQ?6:5;this.pr=renderer.getPixelRatio();
    const o={type:THREE.HalfFloatType,minFilter:THREE.LinearFilter,magFilter:THREE.LinearFilter};
    // half the memory of the usual 16-bit colours, which matters most on graphics built into the processor; the picture has no alpha anyway
    const small=renderer.extensions.has('EXT_color_buffer_float'),pack=t=>{if(small){t.texture.format='RGB';t.texture.internalFormat='R11F_G11F_B10F'}return t};
    this.samples=hiQ&&this.pr<1.5?4:2;this.rt=pack(new THREE.WebGLRenderTarget(1,1,{...o,samples:this.samples}));this.mips=Array.from({length:this.levels},()=>pack(new THREE.WebGLRenderTarget(1,1,{...o,depthBuffer:false})));
    this.down=quadMat({t:{value:null},px:{value:new THREE.Vector2()},first:{value:1}},`uniform sampler2D t;uniform vec2 px;uniform float first;varying vec2 vUv;
      vec3 s(float x,float y){return min(texture2D(t,vUv+vec2(x,y)*px).rgb,vec3(24.));}
      vec3 k(vec3 c){return c/(1.+max(c.r,max(c.g,c.b))*first);}
      void main(){vec3 a=s(-2.,2.),b=s(0.,2.),c=s(2.,2.),d=s(-2.,0.),e=s(0.,0.),f=s(2.,0.),g=s(-2.,-2.),h=s(0.,-2.),i=s(2.,-2.),j=s(-1.,1.),l=s(1.,1.),m=s(-1.,-1.),n=s(1.,-1.);
        vec3 o=k((j+l+m+n)*.25)*.5+(k((a+b+d+e)*.25)+k((b+c+e+f)*.25)+k((d+e+g+h)*.25)+k((e+f+h+i)*.25))*.125;
        if(first>.5){o=o/max(.05,1.-min(.95,max(o.r,max(o.g,o.b))));float p=max(o.r,max(o.g,o.b)),q=max(0.,p-.85);o*=q/(q+.35)*min(1.,q/max(p,.001)*2.);}
        gl_FragColor=vec4(o,1.);}`);
    this.up=quadMat({t:{value:null},px:{value:new THREE.Vector2()},k:{value:1}},`uniform sampler2D t;uniform vec2 px;uniform float k;varying vec2 vUv;
      vec3 s(float x,float y){return texture2D(t,vUv+vec2(x,y)*px).rgb;}
      void main(){vec3 o=s(0.,0.)*4.+(s(-1.,0.)+s(1.,0.)+s(0.,-1.)+s(0.,1.))*2.+s(-1.,-1.)+s(1.,-1.)+s(-1.,1.)+s(1.,1.);gl_FragColor=vec4(o/16.*k,1.);}`,{blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneFactor,blendEquation:THREE.AddEquation,transparent:true});
    this.fin=quadMat({t:{value:null},b:{value:null},k:{value:0},seed:{value:0}},`uniform sampler2D t,b;uniform float k,seed;varying vec2 vUv;${TONE}
      void main(){vec3 c=texture2D(t,vUv).rgb;c+=texture2D(b,vUv).rgb*k;
        vec2 q=vUv-.5;c*=1.-dot(q,q)*.62;c=tone(c*1.22);
        c=mix(c*12.92,1.055*pow(max(c,vec3(0.)),vec3(1./2.4))-.055,step(.0031308,c));
        c=mix(c,c*c*(3.-2.*c),.22);float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.1);
        c+=(fract(sin(dot(gl_FragCoord.xy+seed,vec2(12.9898,78.233)))*43758.5453)-.5)/200.;gl_FragColor=vec4(c,1.);}`);
    this.q=new FullScreenQuad(this.fin);
  }
  setPixelRatio(p){this.pr=p}
  // smoothing of edges: at most n samples per point
  setSamples(n){n=Math.min(n,this.samples);if(this.rt.samples!==n){this.rt.samples=n;this.rt.dispose()}}
  setSize(w,h){w=Math.max(1,Math.round(w*this.pr));h=Math.max(1,Math.round(h*this.pr));this.rt.setSize(w,h);for(const m of this.mips){w=Math.max(1,w>>1);h=Math.max(1,h>>1);m.setSize(w,h)}}
  pass(mat,target,clear=true){this.q.material=mat;this.r.setRenderTarget(target);const a=this.r.autoClear;this.r.autoClear=clear;this.q.render(this.r);this.r.autoClear=a}
  render(){
    const r=this.r,M=this.mips;r.setRenderTarget(this.rt);r.render(this.scene,this.camera);
    if(this.bloom){let src=this.rt;const sh=r.shadowMap.autoUpdate;
      M.forEach((m,i)=>{const u=this.down.uniforms;u.t.value=src.texture;u.px.value.set(1/src.width,1/src.height);u.first.value=i?0:1;this.pass(this.down,m);src=m});
      for(let i=M.length-1;i>0;i--){const u=this.up.uniforms;u.t.value=M[i].texture;u.px.value.set(1/M[i].width,1/M[i].height);u.k.value=.85;this.pass(this.up,M[i-1],false)}
      r.shadowMap.autoUpdate=sh}
    const f=this.fin.uniforms;f.t.value=this.rt.texture;f.b.value=M[0].texture;f.k.value=this.bloom?this.strength/2.4:0;f.seed.value=(f.seed.value+1.7)%97;this.pass(this.fin,null);
  }
}

// ---------- looks of the maps ----------
// style: what the floor is made of; base: its colour; key: colour of the main light; hz: glow of the horizon and of the city below
export const LOOKS={
  core:{style:'hex',base:0x5a6684,key:0xe4ecff,hz:0x3f68d8},forge:{style:'plates',base:0x5e4c50,key:0xffd9b4,hz:0xd2521c},
  archive:{style:'ice',base:0x466478,key:0xeaf8ff,hz:0x4fa0dc},sanctum:{style:'stone',base:0x74485a,key:0xffd8dc,hz:0xc02850},
  observ:{style:'hex',base:0x5d5290,key:0xece6ff,hz:0x6a50e0},bastion:{style:'stone',base:0x566090,key:0xe6eaff,hz:0x5468d8},
  pitch:{style:'plates',base:0x357a6c,key:0xe4fff4,hz:0x24b48c},harbor:{style:'plates',base:0x44708e,key:0xe0f4ff,hz:0x2090d0},
  yard:{style:'plates',base:0x4e5068,key:0xffe6c4,hz:0xc87c28},refinery:{style:'plates',base:0x4c7258,key:0xf0ffe0,hz:0x5cb43c},
  ice:{style:'ice',base:0x4a6e82,key:0xf0fbff,hz:0x60c0f0},storm:{style:'plates',base:0x5a5e80,key:0xfff2d0,hz:0x8c7cd8},
  citadel:{style:'hex',base:0x406a7e,key:0xe0fcff,hz:0x2cb0b0}};

// the colour of a map tints its materials only partly; the rest stays neutral metal, so heroes and effects keep their colours
for(const L of Object.values(LOOKS)){const c=new THREE.Color(L.base),y=c.r*.2126+c.g*.7152+c.b*.0722;L.base=c.lerp(new THREE.Color(y*1.02,y,y*1.08),L.base===0x357a6c||L.base===0x4c7258?.64:.45).getHex()}

// ---------- procedural textures ----------
const rng=seed=>()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};
const canvas=n=>{const c=document.createElement('canvas');c.width=c.height=n;return[c,c.getContext('2d',{willReadFrequently:true})]};
const gray=v=>{v=Math.max(0,Math.min(255,Math.round(v)));return`rgb(${v},${v},${v})`};
// One seamless tile as three textures: colour (a light grey the material tints), normals from a height map, and a
// packed one with glow lines in red, roughness in green and metalness in blue.
const surfCache=new Map();
export function surface(style,hiQ){
  const key=style+hiQ;if(surfCache.has(key))return surfCache.get(key);
  const N=hiQ?1024:512,R=rng(style.length*7919+style.charCodeAt(0)),[ca,A]=canvas(N),[ch,H]=canvas(N),[cp,P]=canvas(N),u=N/1024;
  A.fillStyle=gray(150);A.fillRect(0,0,N,N);H.fillStyle=gray(90);H.fillRect(0,0,N,N);P.fillStyle='rgb(0,120,90)';P.fillRect(0,0,N,N);
  // draws the same thing at the opposite edges too, so the tile has no visible seam
  const wrap=(x,y,w,h,f)=>{for(const dx of [-N,0,N])for(const dy of [-N,0,N])if(x+w+dx>0&&x+dx<N&&y+h+dy>0&&y+dy<N){for(const g of [A,H,P]){g.save();g.translate(dx,dy)}f();for(const g of [A,H,P])g.restore()}};
  const poly=(g,p)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath()};
  // a slab: its own shade, a bevelled edge and a dark joint around it
  const slab=(pts,shade,rough,metal,joint=7,lift=190)=>{const k=joint*u;
    for(const [w,h] of [[k*2.6,.55],[k*1.7,.8],[k*.8,1]]){poly(H,pts);H.fillStyle=gray(90+(lift-90)*h);H.strokeStyle=gray(60+(lift-90)*(h-.5));H.lineWidth=w;H.lineJoin='round';H.stroke();if(h===1)H.fill()}
    poly(H,pts);H.fillStyle=gray(lift);H.fill();H.strokeStyle=gray(120);H.lineWidth=k*1.5;H.stroke();H.strokeStyle=gray(40);H.lineWidth=k*.7;H.stroke();
    poly(A,pts);A.fillStyle=gray(shade);A.fill();A.strokeStyle='rgba(255,255,255,.16)';A.lineWidth=k*2;A.stroke();A.strokeStyle='rgba(12,14,22,.85)';A.lineWidth=k*.9;A.stroke();
    poly(P,pts);P.fillStyle=`rgb(0,${rough},${metal})`;P.fill();P.strokeStyle='rgb(0,215,40)';P.lineWidth=k;P.stroke()};
  const glow=(pts,w=5,v=255)=>{P.beginPath();pts.forEach(([x,y],i)=>i?P.lineTo(x,y):P.moveTo(x,y));P.strokeStyle=`rgb(${v},90,40)`;P.lineWidth=w*u;P.lineCap='round';P.stroke();
    H.beginPath();pts.forEach(([x,y],i)=>i?H.lineTo(x,y):H.moveTo(x,y));H.strokeStyle=gray(50);H.lineWidth=w*2.4*u;H.lineCap='round';H.stroke();
    A.beginPath();pts.forEach(([x,y],i)=>i?A.lineTo(x,y):A.moveTo(x,y));A.strokeStyle='rgba(10,12,20,.8)';A.lineWidth=w*2.2*u;A.lineCap='round';A.stroke()};
  if(style==='hex'){const nx=6,w=N/nx,s=w/Math.sqrt(3),ny=Math.round(N/(1.5*s)/2)*2,sy=N/ny;
    for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const cx=(i+(j%2)*.5)*w,cy=j*sy,hy=sy/1.5,sh=132+R()*62,ro=78+R()*80,li=172+R()*46,lit=R()<.1;
      const pts=[[0,-hy],[w/2,-hy/2],[w/2,hy/2],[0,hy],[-w/2,hy/2],[-w/2,-hy/2]].map(([x,y])=>[cx+x*.985,cy+y*.985]);
      wrap(cx-w/2,cy-hy,w,hy*2,()=>{slab(pts,sh,ro,110,6,li);
        const inn=pts.map(([x,y])=>[cx+(x-cx)*.72,cy+(y-cy)*.72]);if(lit)glow([...inn,inn[0],inn[1]],4,210);else if(sh>172){poly(H,inn);H.strokeStyle=gray(li-46);H.lineWidth=4*u;H.stroke();poly(A,inn);A.strokeStyle='rgba(20,24,40,.35)';A.lineWidth=4*u;A.stroke()}})}}
  else if(style==='plates'){const cells=[];(function cut(x,y,w,h,d){const big=Math.max(w,h);if(d<=0||big<N*.2||big<N*.34&&R()<.4){cells.push([x,y,w,h]);return}
      if(w>=h){const q=Math.round((.35+R()*.3)*8)/8*w;cut(x,y,q,h,d-1);cut(x+q,y,w-q,h,d-1)}else{const q=Math.round((.35+R()*.3)*8)/8*h;cut(x,y,w,q,d-1);cut(x,y+q,w,h-q,d-1)}})(0,0,N,N,5);
    for(const [x,y,w,h] of cells){const g=3*u,c=14*u,sh=128+R()*66,ro=70+R()*90,X=x+w-g,Y=y+h-g,a=x+g,b=y+g,q=R();
      wrap(x,y,w,h,()=>{slab([[a+c,b],[X,b],[X,Y-c],[X-c,Y],[a,Y],[a,b+c]],sh,ro,130,7,180+R()*40);
        for(const [px,py] of [[a+c*2,b+c*1.3],[X-c*1.3,b+c*1.3],[a+c*1.3,Y-c*1.3],[X-c*2,Y-c*1.3]]){H.beginPath();H.arc(px,py,5*u,0,7);H.fillStyle=gray(236);H.fill();A.beginPath();A.arc(px,py,5*u,0,7);A.fillStyle=gray(sh+34);A.fill()}
        if(q<.24&&w>N*.12&&h>N*.12){const n=6;for(let i=0;i<n;i++){const vy=y+h*.3+h*.4*i/(n-1);for(const [G,s] of [[H,gray(50)],[A,'rgba(10,12,18,.75)']]){G.fillStyle=s;G.fillRect(x+w*.28,vy,w*.44,h*.03)}}}
        else if(q<.42){glow(w>h?[[x+w*.2,y+h*.5],[x+w*.8,y+h*.5]]:[[x+w*.5,y+h*.2],[x+w*.5,y+h*.8]],5,230)}
        else if(q<.55){A.save();poly(A,[[a+c,Y-34*u],[X-c,Y-34*u],[X-c,Y-16*u],[a+c,Y-16*u]]);A.clip();A.fillStyle='rgba(255,255,255,.4)';for(let i=x-40*u;i<x+w;i+=36*u){poly(A,[[i,Y],[i+18*u,Y],[i+42*u,Y-40*u],[i+24*u,Y-40*u]]);A.fill()}A.restore()}})}}
  else if(style==='stone'){const rows=5;for(let j=0;j<rows;j++){const y=j*N/rows,h=N/rows;let xs=[0];while(xs.at(-1)<N-.1)xs.push(Math.min(N,xs.at(-1)+N*(.14+R()*.14)));if(xs.length>2&&N-xs.at(-2)<N*.1)xs.splice(-2,1);const off=R()*N;
      for(let i=0;i<xs.length-1;i++){const x=xs[i]+off,w=xs[i+1]-xs[i],J=()=>(R()-.5)*7*u,g=4*u,sh=124+R()*70,ro=130+R()*70;
        const pts=[[x+g+J(),y+g+J()],[x+w-g+J(),y+g+J()],[x+w-g+J(),y+h-g+J()],[x+g+J(),y+h-g+J()]],cr=R()<.5?[...Array(6)].map((_,k)=>[x+w*(.15+.14*k),y+h*(.25+R()*.5)]):null,li=165+R()*50,rn=R()<.12;
        wrap(x%N,y,w,h,()=>{for(const g2 of [A,H,P])g2.translate((x%N)-x,0);slab(pts,sh,ro,30,8,li);
          if(cr){for(const [G,s,lw] of [[H,gray(70),4],[A,'rgba(14,12,20,.55)',2.5]]){G.beginPath();cr.forEach(([a,b],k)=>k?G.lineTo(a,b):G.moveTo(a,b));G.strokeStyle=s;G.lineWidth=lw*u;G.stroke()}}
          if(rn){const cx=x+w/2,cy=y+h/2,r=h*.24;glow([[cx-r,cy],[cx,cy-r],[cx+r,cy],[cx,cy+r],[cx-r,cy]],5,220);glow([[cx,cy-r*.4],[cx,cy+r*.4]],5,220)}})}}}
  else{ // ice: large smooth sheets with fine cracks and frosted patches
    A.fillStyle=gray(168);A.fillRect(0,0,N,N);P.fillStyle='rgb(0,34,20)';P.fillRect(0,0,N,N);H.fillStyle=gray(150);H.fillRect(0,0,N,N);
    for(let i=0;i<46;i++){const x=R()*N,y=R()*N,r=(60+R()*170)*u,w=R()<.55;wrap(x-r,y-r,2*r,2*r,()=>{for(const [G,a,b] of [[A,w?'rgba(255,255,255,.22)':'rgba(70,100,130,.24)','rgba(255,255,255,0)'],[P,w?'rgba(0,170,10,.55)':'rgba(0,20,30,.4)','rgba(0,90,20,0)']]){const g=G.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,a);g.addColorStop(1,b);G.fillStyle=g;G.fillRect(x-r,y-r,2*r,2*r)}})}
    const crack=(x,y,a,l,w)=>{const p=[[x,y]];let L=l;while(L>0){a+=(R()-.5)*.9;x+=Math.cos(a)*22*u;y+=Math.sin(a)*22*u;p.push([x,y]);L-=22*u;if(R()<.12&&w>1.4)crack(x,y,a+(R()<.5?.8:-.8),L*.5,w*.6)}
      const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]),x0=Math.min(...xs)-6,y0=Math.min(...ys)-6;wrap(x0,y0,Math.max(...xs)-x0+6,Math.max(...ys)-y0+6,()=>{for(const [G,s,q] of [[A,'rgba(240,252,255,.6)',w],[H,gray(80),w*1.8],[P,'rgba(70,150,20,.8)',w*1.2]]){G.beginPath();p.forEach(([a,b],i)=>i?G.lineTo(a,b):G.moveTo(a,b));G.strokeStyle=s;G.lineWidth=q*u;G.lineJoin='round';G.stroke()}})};
    for(let i=0;i<13;i++)crack(R()*N,R()*N,R()*6.28,(260+R()*420)*u,1.5+R()*2.4)}
  // fine grain and wear, then normals from the heights
  const ad=A.getImageData(0,0,N,N),hd=H.getImageData(0,0,N,N).data,pd=P.getImageData(0,0,N,N),g=style==='ice'?5:13;
  for(let i=0;i<ad.data.length;i+=4){const n=(R()-.5)*g;ad.data[i]+=n;ad.data[i+1]+=n;ad.data[i+2]+=n;pd.data[i+1]=Math.max(18,Math.min(250,pd.data[i+1]+n*1.6))}
  A.putImageData(ad,0,0);P.putImageData(pd,0,0);
  const [cn,G]=canvas(N),nd=G.createImageData(N,N),h=(x,y)=>hd[(((y+N)%N)*N+(x+N)%N)*4],k=(style==='ice'?.012:.02)*u;
  for(let y=0;y<N;y++)for(let x=0;x<N;x++){const dx=(h(x-1,y)-h(x+1,y))*k,dy=(h(x,y+1)-h(x,y-1))*k,l=1/Math.sqrt(dx*dx+dy*dy+1),i=(y*N+x)*4;nd.data[i]=(dx*l*.5+.5)*255;nd.data[i+1]=(-dy*l*.5+.5)*255;nd.data[i+2]=(l*.5+.5)*255;nd.data[i+3]=255}
  G.putImageData(nd,0,0);
  const tex=(c,srgb)=>{const t=new THREE.CanvasTexture(c);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=hiQ?8:2;if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.userData={shared:true};return t};
  const S={map:tex(ca,true),normalMap:tex(cn),pack:tex(cp)};surfCache.set(key,S);return S;
}
// a round soft spot (shadows under things, glows)
let spot=null;
export function spotTex(){if(spot)return spot;const [c,g]=canvas(128),r=g.createRadialGradient(64,64,0,64,64,64);for(const [o,a] of [[0,1],[.45,.82],[.7,.4],[.88,.1],[1,0]])r.addColorStop(o,`rgba(255,255,255,${a})`);g.fillStyle=r;g.fillRect(0,0,128,128);spot=new THREE.CanvasTexture(c);spot.userData={shared:true};return spot}

// ---------- cheaper soft shadows ----------
// The soft filter of three.js reads the shadow map 16 times for every point. Most points are wholly lit or wholly in shadow, which the four
// corners and the middle of the filter already tell; only the points on the edge of a shadow need all 16.
{const K=THREE.ShaderChunk,k='shadowmap_pars_fragment',from='uv -= f * texelSize;',s=K[k],i=s.indexOf(from,s.indexOf('SHADOWMAP_TYPE_PCF_SOFT )')),j=s.indexOf('#elif defined( SHADOWMAP_TYPE_VSM )',i);
  if(i>0&&j>i)K[k]=s.slice(0,i+from.length)+`
    float s0=texture2DCompare(shadowMap,uv+vec2(-dx,-dy),shadowCoord.z)+texture2DCompare(shadowMap,uv+vec2(2.*dx,-dy),shadowCoord.z)+texture2DCompare(shadowMap,uv+vec2(-dx,2.*dy),shadowCoord.z)+texture2DCompare(shadowMap,uv+vec2(2.*dx,2.*dy),shadowCoord.z)+texture2DCompare(shadowMap,uv,shadowCoord.z);
    if(s0<.5)shadow=0.;else if(s0>4.5)shadow=1.;else{`+s.slice(i+from.length,j)+'}\n'+s.slice(j)}

// A lamp that does not reach a point adds nothing to it, so its reflections need not be worked out. Without this every lamp of the map
// costs the same everywhere (seven of them were 2 to 2.6 ms of a frame on a graphics card built into the processor).
{const K=THREE.ShaderChunk,s=K.lights_fragment_begin,i=s.indexOf('getPointLightInfo('),j=s.indexOf('RE_Direct(',i);if(i>0&&j>i)K.lights_fragment_begin=s.slice(0,j)+'if(directLight.visible)'+s.slice(j)}
// ---------- moving lights ----------
// Shots, blasts and relics light up the floor, the pillars and the heroes around them. Real lights would make three.js
// rebuild every shader whenever their number changes, so these are a short list the client fills each frame, brightest first.
let lightN=12;
export const fxLights={p:{value:[]},c:{value:[]}};
export function setupLights(hiQ){lightN=hiQ?12:5;fxLights.p.value=Array.from({length:lightN},()=>new THREE.Vector4());fxLights.c.value=Array.from({length:lightN},()=>new THREE.Vector3());return lightN}
setupLights(true);
const litUse=s=>{s.uniforms.uLp=fxLights.p;s.uniforms.uLc=fxLights.c};
const LIT=()=>`uniform vec4 uLp[${lightN}];uniform vec3 uLc[${lightN}];
  vec3 fxLit(vec3 P,vec3 N,vec3 V,vec3 alb,float ro){vec3 o=vec3(0.);float sh=mix(140.,10.,clamp(ro,0.,1.)),sk=mix(.9,.08,clamp(ro,0.,1.));
    for(int i=0;i<${lightN};i++){float R=uLp[i].w;if(R<=0.)break;vec3 d=uLp[i].xyz-P;float r2=dot(d,d),a=max(0.,1.-r2/(R*R));if(a<=0.)continue;a*=a;vec3 l=d*inversesqrt(max(r2,.0001));
      o+=uLc[i]*a*(alb*max(0.,dot(N,l))+sk*pow(max(0.,dot(N,normalize(l+V))),sh));}
    return o;}\n`;
const LIT_ADD=`{vec3 wP=cameraPosition-(vec4(vViewPosition,0.)*viewMatrix).xyz;outgoingLight+=fxLit(wP,inverseTransformDirection(normal,viewMatrix),inverseTransformDirection(normalize(vViewPosition),viewMatrix),diffuseColor.rgb,roughnessFactor);}\n`;

// What is painted on the floor of a map: polished roads between the bases, the middle and the outer ring (green), worn
// paint along them (red), and as a second picture the light that the pillars, gates and pits throw on the ground.
export function floorPaint(map,E,hiQ,cols,accent){
  const N=hiQ?2048:1024,[cp,P]=canvas(N),[cg,G]=canvas(512),k=N/(2*E),R=map.r,at=(x,z)=>[(x+E)*k,(z+E)*k];
  P.fillStyle='#000';P.fillRect(0,0,N,N);P.globalCompositeOperation='lighter';
  const C=N/2,arc=(r,w,s,a=0,b=Math.PI*2)=>{P.beginPath();P.arc(C,C,r*k,a,b);P.strokeStyle=s;P.lineWidth=w*k;P.stroke()},bar=(x,z,w,h,s)=>{P.fillStyle=s;const[a,b]=at(x,z);P.fillRect(a,b,w*k,h*k)},Rd='rgb(255,0,0)',Dm='rgb(130,0,0)';
  if(!map.field){
    // roads: drawn as one shape so the crossings do not add up
    P.globalCompositeOperation='source-over';const Gr='rgb(0,255,0)',bx=Math.abs(map.bases[0].x);
    arc(9.4,3.6,Gr);arc(R-4.6,3,Gr);bar(-bx,-2,bx-9.4,4,Gr);bar(9.4,-2,bx-9.4,4,Gr);
    // three plans: a cross, diagonals, or both narrow; a road is a strip from the middle ring to the outer one
    const plan=map.pillars.length%3,ways=plan===0?[2,6]:plan===1?[1,3,5,7]:[1,2,3,5,6,7],ww=plan===2?1.1:1.6,way=(i,f)=>{P.save();P.translate(C,C);P.rotate(i*Math.PI/4);f((x,y,w,h,s)=>{P.fillStyle=s;P.fillRect(x*k,y*k,w*k,h*k)});P.restore()};
    for(const i of ways)way(i,b=>b(9.4,-ww,R-14,2*ww,Gr));
    P.globalCompositeOperation='lighter';
    for(const s of [-1,1]){for(const e of [-1,1]){bar(s<0?-bx+4.3:11.4,e*1.8-.05,bx-15.7,.1,Rd);}
      // chevrons lead from the base to the middle
      for(let i=0;i<4;i++){const x=s*(bx-6.2-i*1.5);P.beginPath();[[0,-1],[-.75,0],[0,1],[-.34,1],[-1.09,0],[-.34,-1]].forEach(([a,b],j)=>{const[u,v]=at(x+s*a,b);j?P.lineTo(u,v):P.moveTo(u,v)});P.closePath();P.fillStyle=`rgb(${230-i*45},0,0)`;P.fill()}}
    for(let i=0;i<8;i++){const a=i/8*Math.PI*2;arc(11.45,.12,Rd,a+.13,a+.655);arc(7.35,.08,Dm,a+.2,a+.585)}
    for(const i of ways)way(i,b=>{for(const e of [-1,1])b(11.4,e*(ww-.2)-.05,R-17.7,.1,Dm)});
    arc(R-6.3,.09,Dm);
    // the edge: hazard stripes in four sectors, small ticks all around
    for(let i=0;i<120;i++){const a=i/120*Math.PI*2;arc(R-1.35,i%5?.35:.8,Dm,a,a+.006)}
    for(let q=0;q<4;q++)for(let i=0;i<14;i++){const a=q*Math.PI/2+Math.PI/4-.21+i*.03;P.beginPath();for(const[r,d]of[[R-2.9,0],[R-2.9,.015],[R-2,.03],[R-2,.015]])P.lineTo(C+Math.cos(a+d)*r*k,C+Math.sin(a+d)*r*k);P.closePath();P.fillStyle=Rd;P.fill()}}
  else{ // a pitch: wide polished stripes across, a painted frame, corner arcs
    const {hx,hz}=map.field,n=11,w=2*hx/n;for(let i=0;i<n;i+=2)bar(-hx+i*w,-hz,w,2*hz,'rgb(0,150,0)');
    for(const s of [-1,1]){bar(-hx+.6,s*(hz-.7)-.06,2*hx-1.2,.12,Rd);for(let i=-9;i<=9;i++)bar(i*hx/10-.25,s*(hz-1.4)-.2,.5,.4,Dm);
      for(const e of [-1,1]){const[u,v]=at(s*(hx-.6),e*(hz-.7));P.beginPath();P.arc(u,v,2.6*k,s>0?(e>0?Math.PI:Math.PI/2):(e>0?-Math.PI/2:0),s>0?(e>0?1.5*Math.PI:Math.PI):(e>0?0:Math.PI/2));P.strokeStyle=Rd;P.lineWidth=.12*k;P.stroke()}}}
  // light on the ground
  const g=512/(2*E);G.fillStyle='#000';G.fillRect(0,0,512,512);G.globalCompositeOperation='lighter';
  const pool=(x,z,r,c,o)=>{const u=(x+E)*g,v=(z+E)*g,q=r*g,h=new THREE.Color(c).getStyle(),m=/rgb\((\d+),\s*(\d+),\s*(\d+)\)/.exec(h)||[0,255,255,255],f=G.createRadialGradient(u,v,0,u,v,q);for(const[t,a]of[[0,1],[.42,.85],[.6,.42],[.8,.12],[1,0]])f.addColorStop(t,`rgba(${m[1]},${m[2]},${m[3]},${a*o})`);G.fillStyle=f;G.fillRect(u-q,v-q,2*q,2*q)};
  if(!map.walls)for(const[x,z,r,wall]of map.pillars)if(!wall)pool(x,z,r*2.7,x<-1?cols[0]:x>1?cols[1]:accent,.8);
  for(const h of map.hazards||[])pool(h.x,h.z,h.r*2.3,0xff6a1a,1);
  for(const[i,pr]of(map.portals||[]).entries())for(const p of pr)pool(p.x,p.z,4.2,i%2?0xff7de9:0x7df9ff,.8);
  for(const p of map.pads||[])pool(p.x,p.z,p.r*2.6,0x5dffd8,.7);
  const tex=(c,s)=>{const t=new THREE.CanvasTexture(c);t.anisotropy=hiQ?8:2;if(s)t.colorSpace=THREE.SRGBColorSpace;return t};
  return{paint:tex(cp),glow:tex(cg,true)};
}

// The floor: tiles of the map's surface, large-scale variation so the repeat is not visible, a tint towards each base,
// running light in the joints, and the painted rings (edge, middle, bases) drawn in the same material.
const NOISE=`float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
  float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}`;
// the same kind of noise read from a small picture of random numbers: one read instead of four hashes, for shaders that cover the whole screen
const NOISE_TEX=(()=>{const a=new Uint8Array(65536);let s=20261226;for(let i=0;i<65536;i++){s=(s*1664525+1013904223)>>>0;a[i]=s>>>24}
  const t=new THREE.DataTexture(a,256,256,THREE.RedFormat);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.minFilter=t.magFilter=THREE.LinearFilter;t.needsUpdate=true;return t})();
const NOISE_T=`uniform sampler2D uN;float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return texture2D(uN,(i+f+.5)/256.).r;}`;
const WPOS=(s,v='vWp')=>{s.vertexShader=`varying vec3 ${v};\n`+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>\n${v}=(modelMatrix*vec4(transformed,1.)).xyz;`)};
export function floorMaterial(L,T,map,hiQ,u){
  const S=surface(L.style,hiQ),ice=L.style==='ice',m=new THREE.MeshStandardMaterial({color:L.base,map:S.map,normalMap:hiQ?S.normalMap:null,roughnessMap:S.pack,roughness:ice?1.3:1.45,metalness:.05,envMapIntensity:ice?.8:.6,normalScale:new THREE.Vector2(.9,.9)});
  const col=a=>new THREE.Vector3(...a);
  Object.assign(u,{uT:{value:0},uR:{value:map.r},uF:{value:map.field?1:0},cA:{value:col(T.gridA)},cB:{value:col(T.gridB)},acc:{value:new THREE.Color(T.accent)},b0:{value:new THREE.Vector2(map.bases[0].x,map.bases[0].z)},b1:{value:new THREE.Vector2(map.bases[1].x,map.bases[1].z)},t0:{value:new THREE.Color()},t1:{value:new THREE.Color()},uE:{value:1},uPaint:{value:null},uGlow:{value:null},uN:{value:NOISE_TEX}});
  m.onBeforeCompile=s=>{Object.assign(s.uniforms,u);litUse(s);WPOS(s);
    s.fragmentShader=`varying vec3 vWp;${LIT()}uniform sampler2D uPaint,uGlow;uniform float uE,uT,uR,uF;uniform vec3 cA,cB,acc,t0,t1;uniform vec2 b0,b1;${NOISE_T}
      float band(float d,float w){float a=fwidth(d);return 1.-smoothstep(w-a,w+a,abs(d));}
      vec3 pad(vec2 p,vec2 b,vec3 c){float d=length(p-b),f=smoothstep(4.05,3.95,d);vec2 q=p-b;float a=atan(q.y,q.x),seg=step(.12,fract(a/6.2832*12.+uT*.03));
        return c*(f*(.05+.3*pow(d/4.,5.))+band(d-4.,.07)*1.5+band(d-3.45,.05)*.5*seg+exp(-max(0.,d-4.)*.9)*step(4.,d)*.14);}
      `+s.fragmentShader
      .replace('#include <map_fragment>',`#include <map_fragment>
        float big=vn(vWp.xz*.075)*.6+vn(vWp.xz*.21+7.)*.4,rr=length(vWp.xz),sd=smoothstep(-24.,24.,vWp.x);
        diffuseColor.rgb*=mix(.62,1.24,big)*mix(1.,.6,smoothstep(uR*.55,uR,rr)*(1.-uF));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*(mix(cA,cB,sd)*.9+.35),.12);
        vec2 fuv=vec2(.5+vWp.x/(2.*uE),.5-vWp.z/(2.*uE));vec3 pt=texture2D(uPaint,fuv).rgb;float road=pt.g,paint=pt.r>.004?pt.r*smoothstep(.18,.55,vn(vWp.xz*2.3)*.55+vn(vWp.xz*7.)*.45):0.;
        diffuseColor.rgb*=mix(1.12,.5,road);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.62),mix(cA,cB,sd),.35),paint*.42);`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor*mix(1.,'+(ice?'.95':'.62')+',road)+paint*.2,.05,1.);')
      .replace('#include <opaque_fragment>',LIT_ADD+'#include <opaque_fragment>')
      .replace('#include <emissivemap_fragment>',`float em=texture2D(roughnessMap,vRoughnessMapUv).r;vec3 side=mix(cA,cB,sd);
        float wave=.35+.65*pow(.5+.5*sin(rr*.42-uT*1.5+big*3.),3.);
        totalEmissiveRadiance+=side*em*em*wave*.95;
        totalEmissiveRadiance+=side*(1.-uF)*(band(rr-uR+.45,.09)*1.5+exp(-abs(rr-uR+.45)*1.3)*.22);
        totalEmissiveRadiance+=acc*(1.-uF)*(band(rr-5.,.05)*.9+band(rr-5.35,.03)*.4*step(.5,fract(atan(vWp.z,vWp.x)*3.8197-uT*.05)));
        {vec3 gl=texture2D(uGlow,fuv).rgb;totalEmissiveRadiance+=gl*(diffuseColor.rgb*2.6+.012+.05*road);}
        totalEmissiveRadiance+=pad(vWp.xz,b0,t0)+pad(vWp.xz,b1,t1);`)};
  m.customProgramCacheKey=()=>'floor';return m;
}
// side panels of pillars, walls and platforms: the same surface, darker towards the ground (a cheap contact shadow)
export function panelMaterial(color,style,hiQ,o={}){
  const S=surface(style,hiQ),m=new THREE.MeshStandardMaterial({color,map:S.map,normalMap:hiQ?S.normalMap:null,roughnessMap:S.pack,roughness:1,metalness:o.metal??.35,envMapIntensity:o.env??.9,emissive:new THREE.Color(o.glow??0),transparent:!!o.opacity,opacity:o.opacity??1}),sc=o.scale??.22,H=(o.h??4).toFixed(2);
  m.onBeforeCompile=s=>{WPOS(s);litUse(s);
    // world-space mapping: the texture has the same size on every wall and never stretches
    s.vertexShader=s.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
      {vec3 wn=abs(normalize(mat3(modelMatrix)*objectNormal));vec2 tuv=(wn.y>.6?vWp.xz:wn.x>wn.z?vWp.zy:vWp.xy)*${sc.toFixed(3)};
      #ifdef USE_MAP
        vMapUv=tuv;
      #endif
      #ifdef USE_NORMALMAP
        vNormalMapUv=tuv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv=tuv;
      #endif
      }`);
    s.fragmentShader='varying vec3 vWp;\n'+LIT()+s.fragmentShader.replace('#include <map_fragment>',`#include <map_fragment>
      diffuseColor.rgb*=mix(.42,1.12,smoothstep(0.,${H},vWp.y));`)
      .replace('#include <emissivemap_fragment>',`totalEmissiveRadiance*=texture2D(roughnessMap,vRoughnessMapUv).r;`)
      .replace('#include <opaque_fragment>',`{float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),4.);outgoingLight+=diffuseColor.rgb*fr*.7;}\n${LIT_ADD}#include <opaque_fragment>`)};
  m.customProgramCacheKey=()=>'panel'+sc+H;return m;
}

// ---------- bevelled geometry ----------
// a box with rounded edges; optional taper: scale of the bottom end (tx, tz), so torsos and limbs are not plain bricks
export function rbox(w,h,d,r,tx=1,tz=tx){
  r=Math.min(w/2,h/2,d/2,r??Math.min(w,h,d)*.3);const g=new THREE.BoxGeometry(1,1,1,3,3,3),p=g.attributes.position,n=g.attributes.normal,b=[w/2-r,h/2-r,d/2-r],v=new THREE.Vector3(),q=new THREE.Vector3();
  for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);q.set(v.x-Math.sign(v.x)/6,v.y-Math.sign(v.y)/6,v.z-Math.sign(v.z)/6);for(const k of 'xyz')if(Math.abs(q[k])<1e-4)q[k]=0;q.normalize();
    const y=b[1]*Math.sign(v.y)+q.y*r,k=(y/h+.5);p.setXYZ(i,(b[0]*Math.sign(v.x)+q.x*r)*(tx+(1-tx)*k),y,(b[2]*Math.sign(v.z)+q.z*r)*(tz+(1-tz)*k));n.setXYZ(i,q.x,q.y,q.z)}
  return g;
}
// a prism with n sides and bevelled top edge (pillars, pedestals)
export function prism(rb,rt,h,n,bev=.18){const g=new THREE.LatheGeometry([[0,h],[rt-bev,h],[rt,h-bev],[rb,0]].map(([x,y])=>new THREE.Vector2(x,y)).reverse(),n).toNonIndexed();g.computeVertexNormals();return g}
// joins meshes that share a material into one (fewer draw calls); `keep` are animated parts left alone
export function mergeStatic(group,keep=new Set()){
  const by=new Map();for(const o of group.children)if(o.isMesh&&!keep.has(o)&&!o.children.length&&!Array.isArray(o.material)){if(!by.has(o.material))by.set(o.material,[]);by.get(o.material).push(o)}
  for(const [mat,list] of by){if(list.length<2)continue;const P=[],Nn=[],U=[],Cc=[],uv=list.every(o=>o.geometry.attributes.uv),vc=list.every(o=>o.geometry.attributes.color);
    for(const o of list){o.updateMatrix();let g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrix);if(o.matrix.determinant()<0){const a=g.attributes.position.array,b=g.attributes.normal.array;for(let i=0;i<a.length;i+=9)for(let k=0;k<3;k++){[a[i+k],a[i+3+k]]=[a[i+3+k],a[i+k]];[b[i+k],b[i+3+k]]=[b[i+3+k],b[i+k]]}}if(uv)U.push(g.attributes.uv.array);if(vc)Cc.push(g.attributes.color.array);
      P.push(g.attributes.position.array);Nn.push(g.attributes.normal.array);group.remove(o)}
    for(const o of list)if(!o.geometry.userData.shared)o.geometry.dispose();
    const cat=a=>{const o=new Float32Array(a.reduce((s,x)=>s+x.length,0));let i=0;for(const x of a){o.set(x,i);i+=x.length}return o},g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.BufferAttribute(cat(P),3));g.setAttribute('normal',new THREE.BufferAttribute(cat(Nn),3));if(uv)g.setAttribute('uv',new THREE.BufferAttribute(cat(U),2));if(vc)g.setAttribute('color',new THREE.BufferAttribute(cat(Cc),3));const m=new THREE.Mesh(g,mat);m.castShadow=list[0].castShadow;m.receiveShadow=list[0].receiveShadow;group.add(m)}
}

// ---------- rim light ----------
// Heroes, NPCs and bosses get a thin light along their outline in their own colour, so they stand out from any floor.
export function rimLight(m,color,k=1){const c=new THREE.Color(color).multiplyScalar(k);
  m.onBeforeCompile=s=>{s.uniforms.uRim={value:c};litUse(s);s.fragmentShader='uniform vec3 uRim;\n'+LIT()+s.fragmentShader.replace('#include <opaque_fragment>',`{float fr=1.-saturate(dot(normal,normalize(vViewPosition)));outgoingLight+=uRim*pow(fr,3.);}\n${LIT_ADD}#include <opaque_fragment>`)};
  m.customProgramCacheKey=()=>'rim';return m}

// The armour of heroes and machines. Their vertices carry three numbers in the colour attribute: shading in the corners,
// worn edges and the shade of the part. Seams, grime and the weave of the suit come from one small texture that is laid
// over the model in its rest position, so it stays on the plates while the hero moves. pat = [seams, grime, weave].
const detailTex=new THREE.Texture();detailTex.wrapS=detailTex.wrapT=THREE.RepeatWrapping;detailTex.anisotropy=4;let detailOn=null;
export function loadDetail(on){if(detailOn!==null)return;detailOn=on;if(!on)return;const im=new Image();im.onload=()=>{detailTex.image=im;detailTex.needsUpdate=true;detailTex.userData.ready=true};im.src='/models/detail.png'}
const ready=new Uint8Array([0,0,0,255]),blankTex=new THREE.DataTexture(ready,1,1);blankTex.needsUpdate=true;
export function armorLight(m,color,k,pat){
  const c=new THREE.Color(color).multiplyScalar(k),tex={value:blankTex},p=new THREE.Vector3(...pat);m.vertexColors=true;
  m.userData.pick=()=>{if(detailTex.userData.ready)tex.value=detailTex};
  m.onBeforeCompile=s=>{s.uniforms.uRim={value:c};s.uniforms.uDet=tex;s.uniforms.uPat={value:p};litUse(s);
    s.vertexShader='varying vec3 vB,vBn;\n'+s.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvB=position;vBn=normal;');
    s.fragmentShader='uniform vec3 uRim,uPat;uniform sampler2D uDet;varying vec3 vB,vBn;\n'+LIT()+s.fragmentShader
      .replace('#include <color_fragment>',`vec3 dt=vec3(0.);
        #ifdef DETAIL
        {vec3 w=pow(abs(normalize(vBn)),vec3(6.));w/=w.x+w.y+w.z;vec3 q=vB*1.25;dt=(texture2D(uDet,q.zy).rgb*w.x+texture2D(uDet,q.xz).rgb*w.y+texture2D(uDet,q.xy).rgb*w.z)*uPat;}
        #endif
        float seam=dt.r+dt.b*.6;diffuseColor.rgb*=vColor.r*(.72+.56*vColor.b)*(1.-.68*seam)*mix(.7,1.1,smoothstep(.1,1.9,vB.y));
        diffuseColor.rgb+=(diffuseColor.rgb*.9+.035)*vColor.g;`)
      .replace('#include <roughnessmap_fragment>','#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+.32*dt.g-.12*vColor.g,.08,1.);')
      .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
        #ifdef DETAIL
        {vec3 p=-vViewPosition,sx=dFdx(p),sy=dFdy(p),r1=cross(sy,normal),r2=cross(normal,sx);float d=dot(sx,r1),h=-seam*.005;vec3 g=sign(d)*(dFdx(h)*r1+dFdy(h)*r2);normal=normalize(abs(d)*normal-g);}
        #endif`)
      // a hit lights up the outline and the edges instead of bleaching the whole body
      .replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n{float fr=1.-saturate(dot(normal,normalize(vViewPosition)));totalEmissiveRadiance*=.22+1.9*fr*fr+.8*vColor.g;}')
      .replace('#include <aomap_fragment>',`#include <aomap_fragment>
        {float o=vColor.r*vColor.r*(1.-.6*seam);reflectedLight.indirectSpecular*=o;reflectedLight.indirectDiffuse*=mix(.55,1.,vColor.r);}`)
      .replace('#include <opaque_fragment>',`{float fr=1.-saturate(dot(normal,normalize(vViewPosition)));outgoingLight+=uRim*pow(fr,3.)*(.35+.65*vColor.r)*1.1+diffuseColor.rgb*(.09+.1*smoothstep(.6,1.9,vB.y))*vColor.r;}\n${LIT_ADD}#include <opaque_fragment>`)};
  if(detailOn)m.defines={...m.defines,DETAIL:1};m.customProgramCacheKey=()=>'armor';return m;
}

// ---------- effect shapes ----------
// Vertex colours fade the shapes: rings glow at the outer edge and fade inwards, columns fade upwards, swings trail off.
// In additive blending black is transparent, so this costs nothing in the shader.
function shade(g,f){const p=g.attributes.position,c=new Float32Array(p.count*3);for(let i=0;i<p.count;i++){const k=Math.max(0,f(p.getX(i),p.getY(i),p.getZ(i),i));c[i*3]=c[i*3+1]=c[i*3+2]=k}g.setAttribute('color',new THREE.BufferAttribute(c,3));return g}
const len=(x,y)=>Math.hypot(x,y);
function rings(stops,n=72){const pos=[],col=[],idx=[];for(const [r,k] of stops)for(let i=0;i<=n;i++){const a=i/n*Math.PI*2;pos.push(Math.cos(a)*r,Math.sin(a)*r,0);col.push(k,k,k)}
  for(let j=0;j<stops.length-1;j++)for(let i=0;i<n;i++){const a=j*(n+1)+i,b=a+n+1;idx.push(a,b,a+1,b,b+1,a+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx);return g}
export const FX_GEO={
  ring:rings([[.6,0],[.86,.1],[.945,.32],[.955,1],[.99,1],[1,.3],[1.05,0]]),
  disc:rings([[0,.1],[.5,.16],[.85,.42],[.98,.8],[1,0]]),
  column:shade(new THREE.CylinderGeometry(1,1,1,16,8,true),(x,y)=>Math.max(0,.5-y)**1.6),
  sector:shade(new THREE.RingGeometry(.3,1,28,5,-Math.PI/2-.95,1.9),(x,y)=>{const r=(len(x,y)-.3)/.7,a=(Math.atan2(y,x)+Math.PI/2+.95)/1.9;return Math.max(0,r)**2.4*Math.min(1,a*1.6)*Math.min(1,(1-a)*5+.15)*1.5}),
  bolt:(()=>{const g=new THREE.SphereGeometry(.17,20,16),p=g.attributes.position;for(let i=0;i<p.count;i++){const z=p.getZ(i);if(z<0){const k=-z/.17;p.setZ(i,z*7);p.setX(i,p.getX(i)*(1-k*.35));p.setY(i,p.getY(i)*(1-k*.35))}else p.setZ(i,z*1.5)}return shade(g,(x,y,z)=>z>0?1:Math.max(0,1+z/1.19)**2)})(),
  wall:shade(new THREE.CylinderGeometry(1,1,1.4,96,6,true),(x,y)=>(.72-y)/1.4),
};
// A material that lights up at the outline, for shields, domes and bubbles. It has `color` and `opacity` like the built-in
// materials, so the effect code can treat it the same way.
const SHELL_V=`varying vec3 vN,vV,vP;void main(){vec4 p=modelViewMatrix*vec4(position,1.);vN=normalize(normalMatrix*normal);vV=normalize(-p.xyz);vP=position;gl_Position=projectionMatrix*p;}`;
const SHELL_F=`uniform vec3 c;uniform float o,uT;varying vec3 vN,vV,vP;
  float hex(vec2 p){p*=vec2(1.,1.1547);p.y+=mod(floor(p.x),2.)*.5;p=abs(fract(p)-.5);return abs(max(p.x*1.5+p.y,p.y*2.)-1.);}
  void main(){float f=1.-abs(dot(normalize(vN),normalize(vV)));vec3 q=normalize(vP);float cell=smoothstep(.16,.03,hex(vec2(atan(q.x,q.z)*3.8197,q.y*5.)));
    float scan=.5+.5*sin(q.y*9.-uT*3.);gl_FragColor=vec4(c*o*(pow(f,2.2)*1.5+cell*(.1+.3*scan)*(.25+f)+.03),1.);}`;
const AREA_F=`uniform vec3 c;uniform float o,uT;varying vec3 vP;${NOISE}
  void main(){float r=length(vP.xy);if(r>1.)discard;float a=atan(vP.y,vP.x);vec2 p=vP.xy*3.2;float n=vn(p+vec2(uT*.5,-uT*.35)),m=vn(p*2.1-vec2(uT*.7,uT*.2)+n*2.);
    float edge=smoothstep(.93,.965,r)*smoothstep(1.,.985,r),body=(.12+.75*smoothstep(.42,.85,n*.55+m*.5))*(.35+.65*r);gl_FragColor=vec4(c*o*(body+edge*1.7+pow(r,9.)*.5),1.);}`;
export const fxTime={value:0};
function fxShader(frag,color,k){const m=new THREE.ShaderMaterial({uniforms:{c:{value:new THREE.Color(color).multiplyScalar(k)},o:{value:1},uT:fxTime},vertexShader:SHELL_V,fragmentShader:frag,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,forceSinglePass:true});
  m.color=m.uniforms.c.value;Object.defineProperty(m,'opacity',{get:()=>m.uniforms.o.value,set:v=>{m.uniforms.o.value=v},configurable:true});return m}
// a swing: streaks run along the arc, only its outer edge is solid. o also drives the sweep: the swing opens as it fades
const ARC_F=`uniform vec3 c;uniform float o,uT;varying vec3 vP;${NOISE}
  void main(){float r=length(vP.xy),q=clamp((r-.3)/.7,0.,1.),a=(atan(vP.y,vP.x)+2.5208)/1.9,n=vn(vec2(q*17.,a*2.2-uT*7.))*.65+vn(vec2(q*41.,a*4.-uT*9.))*.35;
    float ends=smoothstep(0.,.16,a)*smoothstep(1.,.84,a),edge=smoothstep(.9,.965,r)*smoothstep(1.,.985,r),body=q*q*(.05+.75*smoothstep(.42,.8,n));
    gl_FragColor=vec4((c*(body+edge*1.1)+vec3(1.)*edge*.5*o)*o*ends,1.);}`;
// a shot: a white-hot core, a coloured shell and a flickering tail
const BOLT_F=`uniform vec3 c;uniform float o,uT;varying vec3 vN,vV,vP;${NOISE}
  void main(){float f=abs(dot(normalize(vN),normalize(vV))),z=vP.z,k=clamp(-z/1.19,0.,1.),tail=(1.-k)*(1.-k),n=vn(vec2(z*7.+uT*22.,atan(vP.y,vP.x)*1.6+uT*3.));
    float fl=mix(1.,.25+1.5*n,smoothstep(0.,.45,k));gl_FragColor=vec4((c*(.18+.75*f*f)*fl+vec3(1.15)*pow(f,7.)*tail*tail)*tail*o,1.);}`;
// a flash of light, seen from any side: a bright middle and uneven rays
const FLASH_F=`uniform vec3 c;uniform float o,uT;varying vec3 vP;${NOISE}
  void main(){float r=length(vP.xy);if(r>1.)discard;float a=atan(vP.y,vP.x),s=c.r*7.+c.g*3.,ray=pow(vn(vec2(a*3.2+s,s))*.6+vn(vec2(a*8.+s,3.))*.4,2.);
    float k=(1.-r)*(1.-r);gl_FragColor=vec4((c*(k*(.35+2.4*ray))+vec3(1.)*k*k*k*1.6)*o,1.);}`;
// burnt ground: soot with embers that cool down
const SCORCH_F=`uniform vec3 c;uniform float o,uT;varying vec3 vP;uniform float seed;${NOISE}
  void main(){float r=length(vP.xy);if(r>1.)discard;vec2 p=vP.xy*3.+seed;float n=vn(p)*.55+vn(p*2.7)*.3+vn(p*6.1)*.15,m=smoothstep(1.,.15,r+(n-.5)*.9);
    float cr=smoothstep(.07,0.,abs(n-.5))*smoothstep(.95,.2,r),hot=max(0.,o*1.5-.5);gl_FragColor=vec4(c*cr*hot*hot*1.1,m*.62*min(1.,o*2.2));}`;
export const arcMat=(color,k=1)=>fxShader(ARC_F,color,k),boltMat=(color,k=1)=>fxShader(BOLT_F,color,k),flashMat=(color,k=1)=>fxShader(FLASH_F,color,k);
export function scorchMat(color,k=1){const m=fxShader(SCORCH_F,color,k);m.uniforms.seed={value:Math.random()*40};m.blending=THREE.NormalBlending;m.polygonOffset=true;m.polygonOffsetFactor=-2;return m}

// Sparks: every particle is a small quad that stretches along its flight, so fast ones are streaks and slow ones round
// motes. One draw call for all of them.
export class Sparks{
  constructor(max){this.max=max;const g=this.geo=new THREE.InstancedBufferGeometry(),q=new THREE.PlaneGeometry(2,2);g.setIndex(q.index);g.setAttribute('position',q.attributes.position);
    const at=(n,k)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(max*k),k);a.setUsage(THREE.DynamicDrawUsage);g.setAttribute(n,a);return a};
    this.pos=at('iP',4);this.vel=at('iV',3);this.col=at('iC',3);g.instanceCount=0;
    this.mesh=new THREE.Mesh(g,new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,vertexShader:`attribute vec4 iP;attribute vec3 iV,iC;varying vec2 vQ;varying vec3 vC;varying float vS;
      void main(){vec4 p=viewMatrix*vec4(iP.xyz,1.);vec2 v=(viewMatrix*vec4(iV,0.)).xy;float s=length(v);vec2 d=s>.01?v/s:vec2(0.,1.);vS=clamp((s-1.2)*.4,0.,1.);
        float w=iP.w*mix(1.,.42,vS),l=w+s*.05*iP.w*5.;p.xy+=vec2(-d.y,d.x)*position.x*w+d*position.y*l;vQ=position.xy;vC=iC;gl_Position=projectionMatrix*p;}`,
      fragmentShader:`varying vec2 vQ;varying vec3 vC;varying float vS;void main(){float r=length(vQ);if(r>1.)discard;float k=1.-r;
        float a=mix(k*k*.9,k*(.5+.5*smoothstep(-1.,.7,vQ.y)),vS);gl_FragColor=vec4(vC*a+vec3(dot(vC,vec3(.33)))*pow(k,4.)*mix(.5,1.1,vS),1.);}`}));
    this.mesh.frustumCulled=false}
  put(i,q,k){const P=this.pos.array,V=this.vel.array,C=this.col.array;P[i*4]=q.x;P[i*4+1]=q.y;P[i*4+2]=q.z;P[i*4+3]=(q.s||.16)*(.45+.55*k);V[i*3]=q.vx;V[i*3+1]=q.vy;V[i*3+2]=q.vz;C[i*3]=q.r*k;C[i*3+1]=q.g*k;C[i*3+2]=q.b*k}
  end(n){this.geo.instanceCount=n;this.mesh.visible=n>0;for(const a of [this.pos,this.vel,this.col]){a.clearUpdateRanges();a.addUpdateRange(0,n*a.itemSize);if(n)a.needsUpdate=true}}
}
export const shellMat=(color,k=1)=>fxShader(SHELL_F,color,k);
export const areaMat=(color,k=1)=>fxShader(AREA_F,color,k);

// ---------- surroundings ----------
// Reflections in the map's own colours: a small scene with the horizon glow, soft boxes and accent strips.
export function mapEnv(renderer,L,T){
  const sc=new THREE.Scene(),hz=new THREE.Color(L.hz),top=new THREE.Color(T.sky[1]),lo=new THREE.Color(T.floor);
  const g=new THREE.SphereGeometry(20,24,16),p=g.attributes.position,c=[],q=new THREE.Color();for(let i=0;i<p.count;i++){const y=p.getY(i)/20;if(y>0)q.copy(hz).lerp(new THREE.Color(.25,.27,.34),.4).multiplyScalar(.8).lerp(top,Math.min(1,y*1.8));else q.copy(hz).multiplyScalar(.5).lerp(lo,Math.min(1,-y*4));c.push(q.r,q.g,q.b)}
  g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));sc.add(new THREE.Mesh(g,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.BackSide})));
  const lamp=(x,y,z,w,h,col,k)=>{const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({color:new THREE.Color(col).multiplyScalar(k),side:THREE.DoubleSide}));m.position.set(x,y,z);m.lookAt(0,0,0);sc.add(m)};
  lamp(4,15,3,9,6,L.key,7);lamp(-13,8,-6,5,9,0xbfd4ff,3);lamp(13,5,-9,3,11,T.accent,2.6);lamp(-6,4,15,12,1.4,T.accent,3);lamp(9,9,11,4,4,L.key,3);
  const pm=new THREE.PMREMGenerator(renderer),t=pm.fromScene(sc,.03).texture;pm.dispose();sc.traverse(o=>{o.geometry?.dispose();o.material?.dispose()});return t;
}
const skyV=`varying vec3 vW;void main(){vW=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyF=`uniform vec3 c0,c1,hz;varying vec3 vW;${NOISE}
  void main(){vec3 d=normalize(vW);float y=d.y;vec2 p=d.xz/(abs(y)+.35);float n=vn(p*1.7)*.5+vn(p*3.6+4.)*.3+vn(p*7.3)*.2;
    vec3 col=mix(c0*1.4,c1,smoothstep(-.1,.7,y));col+=hz*(exp(-abs(y)*5.5)*.42+pow(max(0.,n-.42),1.6)*smoothstep(.02,.4,y)*1.1);
    vec2 g=d.xz/(1.+abs(y))*90.,i=floor(g);float s=h21(i);vec2 f=fract(g)-.5-(vec2(h21(i+3.),h21(i+9.))-.5)*.6;col+=smoothstep(.09,0.,length(f))*step(.965,s)*smoothstep(.08,.35,y)*(.4+1.4*fract(s*77.));
    gl_FragColor=vec4(col,1.);}`;
const cityV=`attribute vec3 tint;varying vec3 vW,vL,vC,vNn;varying float vS;void main(){vec4 w=modelMatrix*instanceMatrix*vec4(position,1.);vW=w.xyz;vC=tint;vNn=normal;
  vL=position*vec3(length(instanceMatrix[0].xyz),length(instanceMatrix[1].xyz),length(instanceMatrix[2].xyz));vS=fract(instanceMatrix[3].x*3.17+instanceMatrix[3].z*1.31);gl_Position=projectionMatrix*viewMatrix*w;}`;
const cityF=`uniform vec3 hz,fogc;varying vec3 vW,vL,vC,vNn;varying float vS;${NOISE}
  void main(){float side=1.-step(.5,abs(vNn.y)),h=smoothstep(-24.,26.,vW.y);vec3 col=mix(hz*.055,hz*.02+.008,h);
    vec2 q=vec2(abs(vNn.x)>.5?vL.z:vL.x,vL.y)/vec2(.62,.86),c=floor(q),f=fract(q);float px=max(fwidth(q.x),fwidth(q.y)),on=step(.66,h21(c+floor(vS*91.)))*step(.35,h21(vec2(c.y,vS*40.)));
    float win=smoothstep(.12,.2,f.x)*smoothstep(.88,.8,f.x)*smoothstep(.2,.3,f.y)*smoothstep(.8,.7,f.y);win=mix(win,.35,smoothstep(.25,.9,px));
    vec3 wc=mix(mix(vec3(1.,.82,.58),hz+.12,.45),vC,step(.76,h21(c*1.7+vS*9.)));col+=wc*win*on*side*(.1+.3*vS)*(.35+.65*h);
    col+=(1.-side)*hz*.02;col=mix(col,vC*.9,side*step(.9,vS)*smoothstep(.06,.02,abs(fract(vL.y*.07)-.5))*.45);
    float d=length(vW.xz);col=mix(col,mix(fogc,hz,.2),smoothstep(0.,-24.,vW.y)*.6);gl_FragColor=vec4(mix(col,mix(fogc,hz,.22),smoothstep(38.,118.,d)*.86),1.);}`;
const abyssF=`uniform vec3 hz,fogc,acc;uniform float uT;varying vec3 vW;${NOISE}
  void main(){vec2 p=vW.xz;float d=length(p),n=vn(p*.05+uT*.012)*.6+vn(p*.13-uT*.02)*.4;vec2 g=abs(fract(p/9.)-.5),l=abs(fract(p/3.)-.5);
    float road=smoothstep(.47,.5,max(g.x,g.y)),blk=step(.7,h21(floor(p/1.5)))*smoothstep(.4,.2,max(abs(fract(p.x/1.5)-.5),abs(fract(p.y/1.5)-.5)));
    vec3 col=fogc*.8+hz*(.012+.07*smoothstep(.35,.8,n));col+=mix(hz,acc,h21(floor(p/9.)))*(road*.17+blk*.08)*(1.-smoothstep(.35,.75,n)*.8);
    // traffic: lights that move along the streets in both directions
    vec2 q=p/9.,lane=abs(fract(q)-.5);for(int i=0;i<2;i++){vec2 s=i==0?q:q.yx;float w=floor(s.y+.5),o=abs(s.y-w),dir=sign(s.y-w),u=s.x*2.2+dir*uT*(.35+.3*h21(vec2(w,3.)))+w*7.3,id=floor(u);
      float car=step(.55,h21(vec2(id,w*3.1+dir)))*smoothstep(.16,.0,abs(fract(u)-.5))*smoothstep(.02,.0,abs(o-.028));col+=mix(vec3(1.,.86,.62),vec3(1.,.16,.2),step(0.,dir))*car*.9;}
    gl_FragColor=vec4(mix(col,mix(fogc,hz,.22),smoothstep(45.,120.,d)),1.);}`;
// the sky, the city around the arena (one draw call) and its streets far below, so the arena floats above it
export function surroundings(L,T,R,rnd){
  const g=new THREE.Group(),hz=new THREE.Color(L.hz),fogc=new THREE.Color(T.fog),upd=[];
  const sky=new THREE.Mesh(new THREE.SphereGeometry(230,32,20),new THREE.ShaderMaterial({side:THREE.BackSide,depthWrite:false,uniforms:{c0:{value:new THREE.Color(T.sky[0])},c1:{value:new THREE.Color(T.sky[1])},hz:{value:hz}},vertexShader:skyV,fragmentShader:skyF}));sky.renderOrder=9;g.add(sky); // the sky, the streets and the city come last: what the arena covers then costs nothing

  const uA={hz:{value:hz},fogc:{value:fogc},acc:{value:new THREE.Color(T.accent)},uT:{value:0}},ab=new THREE.Mesh(new THREE.CircleGeometry(200,64),new THREE.ShaderMaterial({uniforms:uA,vertexShader:skyV,fragmentShader:abyssF}));ab.rotation.x=-Math.PI/2;ab.position.y=-24;ab.renderOrder=8;g.add(ab);upd.push((dt,t)=>uA.uT.value=t);
  const N=150,geo=new THREE.BoxGeometry(1,1,1),im=new THREE.InstancedMesh(geo,new THREE.ShaderMaterial({uniforms:{hz:{value:hz},fogc:{value:fogc}},vertexShader:cityV,fragmentShader:cityF}),N),M=new THREE.Matrix4(),q=new THREE.Quaternion(),Y=new THREE.Vector3(0,1,0),c=new THREE.Color(),tint=[];
  for(let i=0;i<N;i++){const near=i<56,a=i/(near?56:N-56)*Math.PI*2+rnd(-.05,.05),r=near?rnd(R+15,R+30):rnd(R+34,R+78),h=near?rnd(10,30):rnd(24,62),w=rnd(4,near?8:12);q.setFromAxisAngle(Y,-a+Math.round(rnd(0,3))*Math.PI/8);
    M.compose(new THREE.Vector3(Math.cos(a)*r,-24+h/2,Math.sin(a)*r),q,new THREE.Vector3(w,h,w*rnd(.7,1.3)));im.setMatrixAt(i,M);c.set(T.skyline[i%4]);tint.push(c.r,c.g,c.b)}
  geo.setAttribute('tint',new THREE.InstancedBufferAttribute(new Float32Array(tint),3));im.frustumCulled=false;im.renderOrder=7;g.add(im);
  return{group:g,upd};
}
export const lavaFrag=`uniform float t;varying vec2 vU;${NOISE}
  void main(){vec2 p=(vU-.5)*2.;float r=length(p);if(r>1.)discard;vec2 q=p*3.4;float n=vn(q+vec2(t*.22,-t*.13)),m=vn(q*2.2+n*2.4-vec2(t*.1,t*.17)),k=smoothstep(.26,.66,n*.5+m*.55);
    vec3 c=mix(vec3(1.25,.34,.035),vec3(.42,.05,.01),smoothstep(0.,.55,k));c=mix(c,vec3(.05,.017,.014),smoothstep(.5,.9,k));c+=vec3(1.1,.3,.04)*smoothstep(.8,1.,r)*.5;gl_FragColor=vec4(c,1.);}`;
