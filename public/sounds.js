// Sound design: every effect, ambience bed, room and music instrument of the game is computed here, sample by sample,
// from layers (transient, body, weight, texture, tail). Nothing is downloaded. The file has no browser dependencies:
// audio.js loads it as a module worker, so rendering never blocks the game, and nastroje/zvuk.mjs runs it in node.
const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v));

// ---------- building blocks ----------
function kit(sr,seed){
  let s=(seed*2654435761+12345)>>>0;const R=()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296},rnd=(a,b)=>a+R()*(b-a);
  const buf=d=>new Float32Array(Math.max(1,Math.ceil(d*sr))),fn=x=>typeof x==='function'?x:()=>x;
  const K={sr,R,rnd,buf,
    // oscillator; f is a number or a function of time. Saw and square are band-limited (polyBLEP), so they do not alias
    osc(d,f,shape='sine',ph=0){const o=buf(d),F=fn(f);let p=ph,inc=0;
      for(let i=0;i<o.length;i++){if(!(i&7))inc=F(i/sr)/sr;
        if(shape==='sine')o[i]=Math.sin(p*TAU);
        else if(shape==='tri')o[i]=1-4*Math.abs(p-.5);
        else{const bl=x=>x<inc?(x/=inc,x+x-x*x-1):x>1-inc?(x=(x-1)/inc,x*x+x+x+1):0;
          if(shape==='saw')o[i]=2*p-1-bl(p);else{const q=(p+.5)%1;o[i]=(p<.5?1:-1)+bl(p)-bl(q)}}
        p+=inc;if(p>=1)p-=Math.floor(p)}return o},
    // frequency modulation: metal, electricity, lasers
    fm(d,f,ratio,index){const o=buf(d),F=fn(f),I=fn(index);let p=0,m=0,inc=0,x=0;for(let i=0;i<o.length;i++){if(!(i&7)){inc=F(i/sr)/sr;x=I(i/sr)}o[i]=Math.sin(p*TAU+x*Math.sin(m*TAU));p=(p+inc)%1;m=(m+inc*ratio)%1}return o},
    noise(d,color='white'){const o=buf(d);let a=0,b=0,c=0,z=0;for(let i=0;i<o.length;i++){const w=R()*2-1;
      if(color==='white')o[i]=w;else if(color==='pink'){a=.99765*a+w*.099046;b=.963*b+w*.2965164;c=.57*c+w*1.0526913;o[i]=(a+b+c+w*.1848)*.22}
      else{z=(z+w*.03)/1.005;o[i]=z*4.2}}return o},
    // state variable filter with a moving cutoff
    filt(b,type,f,q=.7){const F=fn(f);let i1=0,i2=0,g=0,a1=0,a2=0,a3=0;const k=1/q;
      for(let i=0;i<b.length;i++){if(!(i&15)){g=Math.tan(Math.PI*clamp(F(i/sr),15,sr*.45)/sr);a1=1/(1+g*(g+k));a2=g*a1;a3=g*a2}
        const v0=b[i],v3=v0-i2,v1=a1*i1+a2*v3,v2=i2+a2*i1+a3*v3;i1=2*v1-i1;i2=2*v2-i2;
        b[i]=type==='lp'?v2:type==='bp'?v1*k:v0-k*v1-v2}return b},
    amp(b,e){const E=fn(e);let g=0,g1=E(0);for(let i=0;i<b.length;i++){if(!(i&7)){g=g1;g1=E((i+8)/sr)}b[i]*=g+(g1-g)*(i&7)/8}return b},
    drive(b,g){const n=Math.tanh(g);for(let i=0;i<b.length;i++)b[i]=Math.tanh(b[i]*g)/n;return b},
    // struck solid: damped partials [frequency, level, decay in s]
    modal(d,list,at=0){const o=buf(d),i0=Math.floor(at*sr);for(const [f,a,dec] of list){if(f>sr*.45)continue;const w=TAU*f/sr,c=2*Math.cos(w),k=Math.exp(-6.9/(dec*sr));let y1=0,y2=-Math.sin(w)*a,e=1;
      for(let i=i0;i<o.length;i++){const y=c*y1-y2;y2=y1;y1=y;o[i]+=y*e;e*=k;if(e<1e-4)break}}return o},
    // many tiny pieces: debris, sparks, crackle. make(j) returns a short buffer
    grains(d,n,make,when=x=>x){const o=buf(d);for(let j=0;j<n;j++){const g=make(j),i0=Math.floor(when(R())*(d-.02)*sr),a=rnd(.3,1);for(let i=0;i<g.length&&i0+i<o.length;i++)o[i0+i]+=g[i]*a}return o},
    delay(b,t,fb,mix){const n=Math.max(1,Math.round(t*sr));for(let i=n;i<b.length;i++)b[i]+=b[i-n]*fb*mix;return b},
    flange(b,ms,rate,depth=.7){const o=b.slice();for(let i=0;i<b.length;i++){const d=(ms*(.55+.45*Math.sin(TAU*rate*i/sr)))*sr/1000,j=i-d,k=Math.floor(j);if(k>0)b[i]=(b[i]+depth*(o[k]+(o[k+1]-o[k])*(j-k)))*.7}return b},
    tick(d=.004,f=6000){return K.amp(K.filt(K.noise(d+.004),'bp',f,.8),perc(.0003,d))},
    // low punch: a sine that falls in pitch
    // (the drive adds overtones, so the punch is heard on small speakers too)
    thump(d,f0,f1,fall=.05,dr=1.4){const b=K.drive(K.amp(K.osc(d,t=>f1+(f0-f1)*Math.exp(-t/fall*2.2)),perc(.0015,d)),dr*1.25);for(let i=0;i<b.length;i++)b[i]*=.68;return b},
    air(d,color,type,f,q,e){return K.amp(K.filt(K.noise(d,color),type,f,q),e)},
    // unison: several detuned saws spread over the stereo field
    unison(out,d,f,n,cents,gain,cut,e,shape='saw'){for(let j=0;j<n;j++){const k=n>1?j/(n-1)*2-1:0,b=K.osc(d,f*2**(k*cents/1200),shape,R());out.add(K.amp(K.filt(b,'lp',cut,.8),e),0,gain/Math.sqrt(n),k*.85)}},
    out(d){const n=Math.ceil(d*sr),L=new Float32Array(n),Rr=new Float32Array(n);
      return{L,R:Rr,d,add(b,at=0,g=1,pan=0){const i0=Math.floor(at*sr),gl=g*Math.cos((pan+1)*Math.PI/4)*1.414,gr=g*Math.sin((pan+1)*Math.PI/4)*1.414;for(let i=0,m=Math.min(b.length,n-i0);i<m;i++){L[i0+i]+=b[i]*gl;Rr[i0+i]+=b[i]*gr}return this},
        // early reflections: a few dark echoes, different in each ear
        room(g,size=1){const l=L.slice(),r=Rr.slice();[[.011,.6,0],[.017,.5,1],[.029,.42,0],[.037,.36,1],[.053,.26,0],[.067,.2,1]].forEach(([t,a,side])=>{const k=Math.floor(t*size*sr),src=side?l:r,dst=side?Rr:L;let z=0;for(let i=k;i<n;i++){z+=(src[i-k]-z)*.35;dst[i]+=z*a*g}});return this}}}};
  return K;
}
// envelopes: d is the time to fall by 60 dB
const perc=(a,d)=>t=>t<a?t/a:Math.exp(-6.9*(t-a)/d);
const swell=(a,h,r)=>t=>t<a?(t/a)**2:t<a+h?1:Math.max(0,1-(t-a-h)/r)**2;
const bump=(d,peak=.45)=>t=>{const x=clamp(t/d,0,1);return x<peak?Math.sin(x/peak*Math.PI/2)**2:Math.cos((x-peak)/(1-peak)*Math.PI/2)**2};
const glide=(a,b,d,c=1)=>t=>a*(b/a)**(clamp(t/d,0,1)**c);
const hz=n=>440*2**((n-69)/12);
const BELL=(f,d,b=1)=>[[f,1,d],[f*2.0,.35*b,d*.7],[f*2.76,.3*b,d*.45],[f*5.4,.14*b,d*.22],[f*8.93,.06*b,d*.12]];
const METAL=(f,d)=>[[f,1,d],[f*1.51,.7,d*.8],[f*2.27,.6,d*.65],[f*3.41,.45,d*.5],[f*4.83,.3,d*.35],[f*6.7,.2,d*.25]];
const GLASS=(f,d)=>[[f,1,d],[f*1.71,.6,d*.7],[f*2.93,.5,d*.5],[f*4.41,.35,d*.35],[f*6.23,.2,d*.2]];

// ---------- effects ----------
// name: [loudness in dB, variants, stereo, recipe(K,O,variant)]. Loudness is the loudest 60 ms after a low cut, so all
// sounds sit on one scale: about −14 for the biggest hits, −20 for shots, −30 for small ticks.
const E={},fx=(name,db,n,stereo,d,f)=>{E[name]={db,n,stereo,d,f}};

// basic attacks, one weapon per hero
fx('shot.striker',-19,4,0,.34,(K,O)=>{const p=K.rnd(.96,1.04);
  O.add(K.tick(.003,7000),0,.7).add(K.amp(K.fm(.12,glide(2300*p,260,.085,.7),.5,t=>2.2*Math.exp(-t*40)),perc(.001,.13)),0,.55)
   .add(K.amp(K.filt(K.osc(.13,glide(620*p,95,.08),'saw'),'lp',glide(5200,500,.1),1.2),perc(.001,.14)),0,.4).add(K.thump(.13,210,58,.03),0,.75)
   .add(K.air(.28,'white','bp',glide(4200,900,.2),1.1,perc(.002,.26)),0,.2)});
fx('shot.technician',-19,4,0,.42,(K,O)=>{const p=K.rnd(.96,1.04);
  O.add(K.tick(.004,5200),0,.6).add(K.amp(K.fm(.2,glide(1500*p,420,.16),1.41,t=>5*Math.exp(-t*22)),perc(.001,.2)),0,.4)
   .add(K.amp(K.filt(K.osc(.2,t=>210*p*(1+.02*Math.sin(t*900)),'square'),'bp',glide(3600,900,.16),2.5),perc(.002,.18)),0,.5)
   .add(K.grains(.32,16,()=>K.tick(.003,K.rnd(3500,8500)),x=>x*x),.01,.28).add(K.thump(.12,170,62,.03),0,.55)});
fx('shot.pyro',-18.5,4,0,.5,(K,O)=>{const p=K.rnd(.94,1.06);let z=1;
  O.add(K.thump(.2,150*p,44,.05,2),0,.9).add(K.drive(K.air(.36,'pink','lp',glide(4200*p,320,.3),.9,t=>{z+=(K.rnd(.4,1.3)-z)*.25;return perc(.006,.34)(t)*z}),1.8),0,.75)
   .add(K.air(.14,'white','bp',glide(1500,3200,.1),1.2,perc(.004,.1)),0,.2).add(K.grains(.42,12,()=>K.tick(.004,K.rnd(1800,5200)),x=>x),.04,.2)});
fx('shot.cryo',-19.5,4,0,.5,(K,O)=>{const p=K.rnd(.95,1.05);
  O.add(K.modal(.42,GLASS(2150*p,.3)),0,.3).add(K.tick(.003,8200),0,.5).add(K.air(.16,'white','hp',glide(3500,7500,.14),.8,perc(.002,.14)),0,.28)
   .add(K.amp(K.osc(.12,glide(1250*p,300,.09)),perc(.001,.12)),0,.35).add(K.thump(.1,190,70,.025),0,.5)});
fx('shot.drone',-23,3,0,.2,(K,O)=>{const p=K.rnd(.94,1.06);O.add(K.amp(K.fm(.12,glide(1700*p,520,.1),2,t=>1.6*Math.exp(-t*30)),perc(.001,.11)),0,.5).add(K.tick(.002,5000),0,.4).add(K.thump(.07,220,90,.02),0,.35)});
fx('shot.heavy',-16,3,0,.8,(K,O)=>{const p=K.rnd(.95,1.05);
  O.add(K.tick(.006,3200),0,.7).add(K.thump(.42,150*p,34,.07,2.6),0,1).add(K.drive(K.air(.4,'pink','lp',glide(5200,220,.32),.8,perc(.002,.38)),2.4),0,.8)
   .add(K.amp(K.filt(K.osc(.3,glide(260*p,48,.2),'saw'),'lp',glide(2400,240,.24),1.5),perc(.002,.3)),0,.5).room(.5,1.3)});
fx('swing.guardian',-19,4,0,.48,(K,O)=>{const p=K.rnd(.93,1.07);
  O.add(K.air(.24,'pink','bp',t=>320*p+1500*bump(.24)(t),1.3,bump(.24,.6)),0,1.1).add(K.amp(K.osc(.22,glide(70,150,.18),'saw'),t=>.25*bump(.22)(t)),0,.25)
   .add(K.modal(.3,METAL(310*p,.16)),.1,.13).add(K.thump(.14,120,55,.04),.1,.5)});
fx('swing.hook',-19.5,4,0,.5,(K,O)=>{const p=K.rnd(.93,1.07);
  O.add(K.air(.2,'white','bp',t=>700*p+2600*bump(.2)(t),1.6,bump(.2,.6)),0,.55)
   .add(K.grains(.3,13,()=>K.modal(.07,METAL(K.rnd(1500,2900),.05)),x=>x**.7),.01,.22).add(K.tick(.006,2600),.14,.6).add(K.thump(.1,150,70,.03),.14,.4)});
fx('swing.npc',-22,3,0,.3,(K,O)=>{const p=K.rnd(.9,1.1);O.add(K.air(.18,'pink','bp',t=>400*p+1300*bump(.18)(t),1.4,bump(.18,.6)),0,1).add(K.modal(.12,METAL(900*p,.07)),.08,.12)});
fx('swing.boss',-16,3,0,.8,(K,O)=>{const p=K.rnd(.94,1.06);
  O.add(K.air(.42,'pink','bp',t=>160*p+800*bump(.42)(t),1.2,bump(.42,.6)),0,1.4).add(K.amp(K.osc(.4,glide(45,95,.3),'saw'),bump(.4)),0,.3).add(K.thump(.36,110,34,.07,2.2),.22,.9).add(K.modal(.4,METAL(170*p,.3)),.22,.18).room(.4,1.4)});

// hits: on others, by you (crisp confirmation), on you (dull and heavy)
fx('hit',-23,4,0,.22,(K,O)=>{const p=K.rnd(.9,1.1);O.add(K.thump(.1,170*p,65,.03),0,.8).add(K.air(.08,'white','lp',glide(4200,700,.06),.8,perc(.001,.07)),0,.5).add(K.modal(.16,METAL(430*p,.09)),0,.12)});
fx('hitOut',-20,4,0,.2,(K,O)=>{const p=K.rnd(.97,1.03);O.add(K.tick(.005,3600),0,.9).add(K.amp(K.osc(.06,glide(1500*p,980*p,.03)),perc(.0008,.055)),0,.3).add(K.thump(.09,210,75,.02),0,.75).add(K.modal(.1,METAL(760*p,.05)),0,.12)});
fx('hitBig',-15.5,3,0,.55,(K,O)=>{const p=K.rnd(.96,1.04);
  O.add(K.tick(.008,3000),0,1).add(K.thump(.3,190,42,.045,2.6),0,1.1).add(K.drive(K.air(.2,'white','lp',glide(6500,400,.15),.8,perc(.001,.2)),2),0,.6).add(K.modal(.45,METAL(290*p,.3)),0,.2)
   .add(K.amp(K.osc(.1,glide(1300,700,.05)),perc(.001,.09)),0,.22).room(.35)});
fx('hitIn',-17,4,0,.4,(K,O)=>{const p=K.rnd(.94,1.06);
  O.add(K.thump(.26,135*p,38,.05,2.8),0,1.1).add(K.drive(K.air(.16,'pink','lp',glide(1900,240,.13),.9,perc(.001,.16)),2.5),0,.9).add(K.modal(.25,METAL(210*p,.16)),0,.2)});

// falls and kills
fx('death',-17,3,1,1.25,(K,O)=>{const p=K.rnd(.94,1.06);let z=1;
  O.add(K.tick(.008,3500),0,.7).add(K.drive(K.air(.45,'pink','lp',glide(6000,180,.4),.8,perc(.002,.45)),2),0,.8,-.1).add(K.thump(.4,140,36,.07,2.2),0,.9)
   .add(K.amp(K.fm(.75,glide(520*p,38,.65,.8),1.5,t=>2.4*(1-t)),t=>{z+=(K.rnd(0,1.6)-z)*.12;return perc(.01,.8)(t)*z}),.05,.32,.15)
   .add(K.grains(.95,20,()=>K.modal(.1,METAL(K.rnd(700,2600),.08)),x=>.08+x*x),0,.13,-.4).add(K.grains(.95,16,()=>K.modal(.1,METAL(K.rnd(500,2000),.09)),x=>.12+x*x*.9),0,.13,.4).room(.4,1.3)});
fx('death.npc',-20.5,3,0,.6,(K,O)=>{const p=K.rnd(.9,1.12);O.add(K.tick(.005,4000),0,.7).add(K.air(.22,'pink','lp',glide(5200,300,.2),.8,perc(.001,.22)),0,.9).add(K.thump(.18,180,55,.04,2),0,.7)
   .add(K.amp(K.fm(.3,glide(900*p,90,.26),2,t=>2*(1-t*3)),perc(.003,.28)),0,.22).add(K.grains(.5,9,()=>K.modal(.06,METAL(K.rnd(1200,3200),.05)),x=>.1+x*.8),0,.16)});
fx('death.boss',-12,1,1,4,(K,O)=>{
  for(const [at,g,pan] of [[0,.7,-.3],[.28,.6,.4],[.55,.75,-.1],[.95,1.3,0]]){O.add(K.thump(.9,120,26,.12,3),at,g).add(K.drive(K.air(.9,'pink','lp',glide(7000,120,.8),.7,perc(.002,at>.9?1.6:.6)),2.4),at,g*.75,pan).add(K.tick(.01,2800),at,g*.8,pan)}
  O.add(K.air(2.8,'brown','lp',glide(900,70,2.4),.7,perc(.01,2.8)),.95,1).add(K.amp(K.fm(1.8,glide(320,24,1.6),1.5,t=>3*(1-t/1.8)),perc(.01,1.9)),.95,.3);
  for(const s of [-1,1])O.add(K.grains(2.4,34,()=>K.modal(.2,METAL(K.rnd(260,1700),.18)),x=>x**1.6),1.05,.13,s*.6);O.room(.6,2)});
fx('died',-14,1,1,2.8,(K,O)=>{
  O.add(K.thump(.9,110,28,.12,2.6),0,1).add(K.drive(K.air(.6,'pink','lp',glide(3000,120,.5),.8,perc(.002,.6)),2),0,.8);
  for(const [f,pan] of [[hz(57),-.5],[hz(52),.5],[hz(45),0]])O.add(K.amp(K.filt(K.osc(2.4,t=>f*.5**(t/2.6)*(1+.004*Math.sin(t*22)),'saw'),'lp',glide(1800,90,2.2),1),t=>swell(.03,.1,2.3)(t)),.05,.2,pan);
  O.add(K.air(2.2,'brown','lp',glide(500,60,2),.8,swell(.02,.2,2)),0,.7).room(.6,1.8)});
fx('kill',-17.5,1,1,.95,(K,O)=>{O.add(K.tick(.006,4200),0,.8).add(K.thump(.2,170,52,.035,2.4),0,.9).add(K.modal(.85,BELL(hz(81),.75)),.03,.24,-.15).add(K.modal(.8,BELL(hz(88),.6)),.09,.2,.2)
   .add(K.air(.3,'white','hp',6500,.7,perc(.004,.26)),.03,.09).room(.35)});
for(let n=2;n<=6;n++)fx('streak.'+n,-16.5,1,1,1.7,(K,O)=>{const N=[69,72,76,81,84,88];for(let i=0;i<n;i++){const at=i*.075;O.add(K.modal(.9,BELL(hz(N[i]),.6)),at,.2,(i%2?.35:-.35)).add(K.amp(K.filt(K.osc(.16,hz(N[i]-12),'saw'),'lp',glide(3800,600,.14),1.4),perc(.002,.18)),at,.2)}
  const e=n*.075;O.add(K.thump(.5,130,38,.06,2.4),e,.9).add(K.air(.9,'white','hp',glide(4000,8000,.8),.7,perc(.005,.8)),e,.1);for(const m of [57,64,69,n>3?73:72])K.unison({add:(b,a,g,p)=>O.add(b,e,g,p)},.9,hz(m),3,14,.14,glide(4200,500,.7),perc(.006,.9));O.room(.45,1.4)});

// abilities: one element per hero
fx('cast.striker',-18.5,2,0,.6,(K,O)=>{O.add(K.air(.3,'white','bp',glide(500,5200,.2),1.8,bump(.3,.6)),0,.6).add(K.amp(K.fm(.3,glide(320,1500,.16),.5,t=>3*Math.exp(-t*8)),perc(.05,.3)),0,.3).add(K.thump(.2,180,55,.04,2),.1,.8).add(K.tick(.006,5000),.1,.6)});
fx('cast.guardian',-17.5,2,0,.75,(K,O)=>{O.add(K.modal(.65,METAL(196,.5)),.03,.24).add(K.thump(.34,120,42,.06,2.2),.03,1).add(K.air(.3,'pink','bp',glide(300,1500,.2),1.2,bump(.3,.5)),0,.7).add(K.amp(K.osc(.5,hz(45),'saw'),t=>.4*perc(.03,.5)(t)),0,.12).room(.3)});
fx('cast.technician',-18.5,2,0,.7,(K,O)=>{O.add(K.amp(K.fm(.4,t=>330+t*1400,1.41,t=>4*Math.exp(-t*7)),perc(.02,.42)),0,.28).add(K.grains(.5,26,()=>K.tick(.003,K.rnd(3000,9000))),0,.3).add(K.modal(.6,BELL(hz(81),.4)),.06,.12).add(K.modal(.5,BELL(hz(88),.35)),.12,.1).add(K.thump(.16,150,60,.04),.02,.6)});
fx('cast.pyro',-17.5,2,0,.8,(K,O)=>{let z=1;O.add(K.drive(K.air(.7,'pink','lp',t=>500+3600*bump(.6,.3)(t),.9,t=>{z+=(K.rnd(.5,1.3)-z)*.2;return perc(.05,.7)(t)*z}),2),0,.9).add(K.thump(.3,130,40,.07,2.4),.04,.9).add(K.grains(.7,18,()=>K.tick(.004,K.rnd(1600,5200))),.05,.2)});
fx('cast.cryo',-18.5,2,0,.9,(K,O)=>{O.add(K.air(.45,'white','hp',glide(2500,8500,.4),.8,bump(.45,.35)),0,.3).add(K.grains(.75,17,j=>K.modal(.25,GLASS(K.rnd(1500,4200),.16)),x=>x**1.4),0,.2).add(K.modal(.8,GLASS(1320,.6)),.05,.18).add(K.thump(.18,160,60,.04),.03,.6)});
fx('cast.hook',-18,2,0,.75,(K,O)=>{O.add(K.grains(.55,24,()=>K.modal(.09,METAL(K.rnd(1100,2700),.07)),x=>x**.8),0,.24).add(K.air(.4,'pink','bp',glide(420,2200,.3),1.5,bump(.4,.6)),0,.7).add(K.thump(.24,140,48,.05,2.2),.02,.8).add(K.modal(.35,METAL(420,.25)),.3,.14)});
// the ultimate: a short charge, a hit and a chord in the key of the music
const ult=(name,body)=>fx('ult.'+name,-13.5,1,1,2.6,(K,O)=>{const h=.34;
  O.add(K.air(h+.02,'white','bp',glide(300,6500,h,1.5),1.6,t=>(t/h)**2.2),0,.7).add(K.amp(K.osc(h,glide(80,420,h,1.6),'saw'),t=>(t/h)**2),0,.22)
   .add(K.tick(.01,3000),h,1).add(K.thump(1,150,29,.09,3),h,1.25).add(K.drive(K.air(.9,'pink','lp',glide(8000,160,.7),.7,perc(.002,.9)),2.2),h,.65);
  for(const m of [45,57,64,69])K.unison({add:(b,a,g,p)=>O.add(b,h,g,p)},1.9,hz(m),3,16,.13,glide(5200,260,1.5,.7),perc(.008,2));
  body(K,O,h);O.room(.5,1.6)});
ult('striker',(K,O,h)=>{for(let i=0;i<3;i++)O.add(K.amp(K.fm(.3,glide(2600,180,.25,.7),.5,t=>3*Math.exp(-t*14)),perc(.001,.32)),h+i*.11,.4,[-.4,.4,0][i]).add(K.tick(.006,6000),h+i*.11,.6)});
ult('guardian',(K,O,h)=>{O.add(K.modal(2,METAL(98,1.8)),h,.4).add(K.modal(1.6,METAL(147,1.3)),h,.22,.3).add(K.grains(1.2,22,()=>K.modal(.12,[[K.rnd(180,700),1,.07],[K.rnd(700,1500),.4,.04]]),x=>x*x),h,.4)});
ult('technician',(K,O,h)=>{O.add(K.amp(K.fm(1,t=>220+180*Math.sin(t*31),1.41,t=>7*Math.exp(-t*3)),perc(.004,1.1)),h,.3);for(const s of [-1,1])O.add(K.grains(1.3,48,()=>K.tick(.004,K.rnd(2500,9000)),x=>x**1.5),h,.45,s*.6)});
ult('pyro',(K,O,h)=>{let z=1;O.add(K.drive(K.air(1.8,'pink','lp',glide(3800,300,1.7),.9,t=>{z+=(K.rnd(.4,1.4)-z)*.18;return perc(.01,1.9)(t)*z}),2),h,.9);for(const s of [-1,1])O.add(K.grains(1.7,26,()=>K.tick(.005,K.rnd(1400,4800))),h,.28,s*.5)});
ult('cryo',(K,O,h)=>{for(const s of [-1,1])O.add(K.grains(1.6,26,()=>K.modal(.35,GLASS(K.rnd(1100,4600),.25)),x=>x**1.8),h,.26,s*.6);O.add(K.air(1.6,'white','hp',glide(3000,9000,1.4),.8,perc(.02,1.6)),h,.16)});
ult('hook',(K,O,h)=>{for(const s of [-1,1])O.add(K.grains(1,34,()=>K.modal(.12,METAL(K.rnd(700,2300),.1)),x=>x**1.2),h-.1,.3,s*.5);O.add(K.modal(1.4,METAL(165,1.1)),h+.05,.3)});
fx('tactic',-19,2,0,.55,(K,O)=>{O.add(K.air(.24,'white','bp',glide(600,3800,.16),1.6,bump(.24,.5)),0,.6).add(K.amp(K.osc(.16,glide(420,840,.09),'tri'),perc(.004,.18)),.02,.3).add(K.thump(.15,150,62,.035,2),.05,.8).add(K.modal(.3,METAL(1100,.14)),.05,.1)});
fx('evade',-20,3,0,.42,(K,O)=>{const p=K.rnd(.92,1.08);O.add(K.air(.3,'pink','bp',t=>500*p+2600*bump(.3,.3)(t),1.2,bump(.3,.28)),0,1.2).add(K.thump(.1,130,60,.03),0,.5)});
fx('evade.technician',-20,2,0,.6,(K,O)=>{O.add(K.air(.26,'white','bp',glide(5000,700,.2),2,bump(.26,.2)),0,.5).add(K.amp(K.fm(.3,glide(1700,340,.18),2,t=>3*Math.exp(-t*12)),perc(.002,.3)),0,.3).add(K.modal(.45,BELL(hz(88),.35)),.05,.14)});
fx('evade.guardian',-18.5,2,0,.6,(K,O)=>{O.add(K.air(.26,'pink','bp',t=>260+1100*bump(.26,.4)(t),1.1,bump(.26,.4)),0,1.2).add(K.thump(.3,125,42,.05,2.4),.1,1).add(K.modal(.45,METAL(240,.3)),.1,.2)});
fx('warp',-18,2,1,1.1,(K,O)=>{O.add(K.flangeNoise(.5),0,.55,-.25).add(K.amp(K.osc(.42,glide(140,1150,.36,1.3)),bump(.42,.75)),0,.32).add(K.tick(.006,4500),.34,.6).add(K.thump(.3,170,48,.05,2),.34,.8);[81,88,93].forEach((m,i)=>O.add(K.modal(.7,BELL(hz(m),.5)),.34+i*.035,.12,[-.5,.5,0][i]));O.room(.4)});
fx('jump',-18,2,0,.7,(K,O)=>{O.add(K.thump(.26,90,210,.12,1.6),0,.7).add(K.air(.45,'pink','bp',glide(380,3000,.32),1.3,bump(.45,.35)),0,1).add(K.amp(K.osc(.4,glide(170,760,.3),'saw'),t=>.4*bump(.4,.4)(t)),0,.14).add(K.tick(.008,2200),0,.8)});
fx('land',-22,3,0,.3,(K,O)=>{const p=K.rnd(.9,1.1);O.add(K.thump(.18,115*p,46,.04,2),0,1).add(K.air(.1,'pink','lp',glide(2400,400,.08),.8,perc(.001,.1)),0,.7).add(K.modal(.2,METAL(260*p,.1)),0,.12)});

// steps on the four floors, and the weight of a boss
fx('step.hex',-32,5,0,.16,(K,O)=>{const p=K.rnd(.88,1.14);O.add(K.thump(.06,150*p,70,.02),0,.8).add(K.modal(.1,METAL(620*p,.05)),0,.16).add(K.tick(.004,2600*p),0,.35)});
fx('step.plates',-31,5,0,.24,(K,O)=>{const p=K.rnd(.86,1.16);O.add(K.thump(.07,140*p,64,.02),0,.8).add(K.modal(.2,METAL(370*p,.13)),0,.2).add(K.tick(.004,3200*p),0,.35).add(K.modal(.05,METAL(1500*p,.03)),.02,.08)});
fx('step.stone',-32,5,0,.14,(K,O)=>{const p=K.rnd(.88,1.14);O.add(K.thump(.06,130*p,66,.02),0,.9).add(K.air(.05,'pink','bp',1500*p,1,perc(.001,.045)),0,.9).add(K.grains(.12,4,()=>K.tick(.003,K.rnd(1800,4200))),.01,.2)});
fx('step.ice',-31,5,0,.2,(K,O)=>{const p=K.rnd(.88,1.14);O.add(K.thump(.05,150*p,72,.02),0,.6).add(K.grains(.13,12,()=>K.tick(.003,K.rnd(2600,7500))),0,.45).add(K.modal(.12,GLASS(1900*p,.06)),0,.08)});
fx('step.boss',-19,3,0,.6,(K,O)=>{const p=K.rnd(.92,1.08);O.add(K.thump(.4,85*p,31,.07,2.6),0,1.2).add(K.air(.2,'pink','lp',glide(1600,200,.16),.8,perc(.002,.2)),0,.8).add(K.modal(.4,METAL(130*p,.25)),.01,.16).add(K.grains(.35,7,()=>K.tick(.004,K.rnd(900,3000))),.03,.2).room(.3,1.3)});

// explosions in three sizes, electricity
const boom=(name,db,s,n)=>fx(name,db,n,1,.7+s*.75,(K,O)=>{const p=K.rnd(.94,1.06),d=.45+s*.65;
  O.add(K.tick(.008,3400),0,1).add(K.thump(d,(150-22*s)*p,46-7*s,.05+.03*s,3),0,1.15).add(K.drive(K.air(d*.8,'pink','lp',glide(9000,190-30*s,d*.6,.7),.7,perc(.0015,d*.8)),2.6),0,.8)
   .add(K.air(d*1.2,'brown','lp',glide(700,70,d),.7,perc(.02,d*1.3)),.02,.5+.25*s);
  for(const q of [-1,1])O.add(K.grains(d,Math.round(8+s*9),()=>K.modal(.1,[[K.rnd(240,900),1,.06],[K.rnd(900,2600),.6,.04]]),x=>.06+.9*x**1.7),0,.2,q*.55);O.room(.45,.9+s*.4)});
boom('boom.s',-18,.4,3);boom('boom.m',-15.5,1.1,3);boom('boom.l',-12.5,2.2,2);
fx('zap',-18.5,3,0,.55,(K,O)=>{let g=1;O.add(K.tick(.005,6000),0,.9).add(K.amp(K.filt(K.osc(.42,t=>95+30*Math.sin(t*140),'saw'),'bp',glide(4200,1200,.36),1.6),t=>{if(K.R()<.12)g=K.rnd(.1,1.3);return g*perc(.001,.42)(t)}),0,.9).add(K.grains(.4,26,()=>K.tick(.003,K.rnd(3000,9500)),x=>x**1.5),0,.4).add(K.thump(.2,120,48,.04,2),0,.6)});
fx('bolt',-17,3,1,.95,(K,O)=>{O.add(K.tick(.004,7500),0,1.2).add(K.drive(K.air(.1,'white','bp',3200,.7,perc(.0005,.09)),3),0,.8);for(const s of [-1,1])O.add(K.grains(.5,24,()=>K.tick(.004,K.rnd(1500,8000)),x=>x**2),0,.5,s*.5);O.add(K.thump(.5,130,34,.06,2.4),.01,.8).add(K.air(.8,'brown','lp',glide(1100,120,.7),.7,perc(.01,.8)),.02,.7).room(.4,1.4)});
fx('ventWarn',-26,1,0,.6,(K,O)=>{O.add(K.air(.55,'white','bp',glide(1800,5200,.5),2.5,t=>(t/.55)**1.5),0,.7).add(K.grains(.5,8,()=>K.tick(.004,4200)),0,.3)});
fx('ventFire',-17,2,0,.8,(K,O)=>{O.add(K.thump(.35,110,36,.08,2.4),0,1).add(K.drive(K.air(.7,'pink','lp',glide(5200,500,.6),.8,perc(.01,.7)),2),0,.9)});

// support, base, relic, points
fx('heal',-23,1,1,1.3,(K,O)=>{[76,81,84,88].forEach((m,i)=>O.add(K.amp(K.osc(.8,hz(m)),t=>perc(.05,.8)(t)),i*.07,.16,i%2?.4:-.4).add(K.modal(.7,BELL(hz(m),.5,.4)),i*.07,.07,i%2?.4:-.4));O.add(K.air(.8,'white','hp',7000,.7,bump(.8,.3)),0,.06).room(.5)});
fx('spawn',-18,1,1,1.7,(K,O)=>{O.add(K.air(.6,'white','bp',glide(250,4500,.55),1.6,t=>(t/.6)**1.8),0,.6).add(K.thump(.6,120,44,.09,2),.55,.9).add(K.tick(.008,4000),.55,.7);for(const m of [57,64,69])K.unison({add:(b,a,g,p)=>O.add(b,.4,g,p)},1.1,hz(m),2,12,.12,glide(600,3200,.4),swell(.18,.1,.8));O.add(K.modal(1,BELL(hz(81),.8)),.56,.14).room(.5,1.3)});
fx('relicUp',-16,1,1,3.2,(K,O)=>{for(const m of [45,57,64,69,71])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},2.9,hz(m),4,15,.15,t=>400+3000*bump(2.6,.35)(t),swell(.55,.5,1.8));[81,88,93,95].forEach((m,i)=>O.add(K.modal(1.8,BELL(hz(m),1.5)),.5+i*.11,.13,[-.6,.6,-.2,.2][i]));O.add(K.thump(1.2,85,33,.15,2),.5,.8).add(K.air(1.6,'white','hp',6000,.7,bump(1.6,.4)),.2,.07).room(.6,1.8)});
fx('relicMine',-15,1,1,2.8,(K,O)=>{for(const m of [45,57,64,69,73])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},2.4,hz(m),4,14,.16,glide(5200,500,2.1,.6),perc(.012,2.5));O.add(K.thump(.8,140,36,.07,2.6),0,1).add(K.tick(.01,4000),0,.8);[81,85,88,93].forEach((m,i)=>O.add(K.modal(1.3,BELL(hz(m),1)),.06+i*.07,.16,i%2?.45:-.45));O.room(.5,1.6)});
fx('relicFoe',-15.5,1,1,2.6,(K,O)=>{for(const m of [33,45,51,56])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},2.3,hz(m),4,22,.2,glide(2600,220,2,.6),perc(.012,2.4));O.add(K.thump(1,120,28,.1,3),0,1.1).add(K.amp(K.osc(1.4,glide(hz(68),hz(65),1.2)),perc(.05,1.4)),.05,.12).room(.5,1.6)});
fx('warn',-16.5,1,1,.95,(K,O)=>{for(const at of [0,.3]){for(const [f,p] of [[110,-.4],[116.5,.4]])O.add(K.drive(K.amp(K.filt(K.osc(.26,f,'saw'),'lp',glide(3200,900,.2),2),swell(.006,.14,.11)),2),at,.4,p);O.add(K.thump(.24,100,48,.05,2),at,.7).add(K.amp(K.osc(.2,hz(76),'square'),swell(.004,.09,.1)),at,.06)}O.room(.35)});
fx('wave',-15.5,1,1,2.6,(K,O)=>{for(const m of [36,48,55,60])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},2.2,hz(m),4,16,.2,t=>300+3200*bump(1.6,.18)(t),swell(.04,.5,1.6));for(const at of [0,.22,.44])O.add(K.thump(.6,105,36,.07,2.8),at,at?.8:1).add(K.air(.25,'pink','lp',glide(2600,300,.2),.8,perc(.001,.25)),at,.5);O.room(.6,1.8)});
fx('waveBoss',-14,1,1,3.6,(K,O)=>{for(const m of [33,40,45,46])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},3.2,hz(m),5,24,.22,t=>220+2400*bump(2.6,.2)(t),swell(.09,.9,2.1));for(const at of [0,.5,1])O.add(K.thump(1,95,26,.1,3),at,1.1).add(K.modal(1.4,METAL(82,1.1)),at,.16);O.add(K.air(2.6,'brown','lp',400,.7,swell(.1,1,1.5)),0,.6).room(.7,2)});
fx('clear',-17.5,1,1,2.4,(K,O)=>{[[60,0],[64,.09],[67,.18],[72,.27]].forEach(([m,at],i)=>{O.add(K.modal(1.6,BELL(hz(m+12),1.2)),at,.18,i%2?.4:-.4);K.unison({add:(b,a,g,p)=>O.add(b,at,g,p)},1.7,hz(m),3,12,.15,glide(3600,500,1.5),perc(.015,1.8))});O.add(K.thump(.5,120,40,.06,2),0,.6).room(.5,1.5)});
fx('point.mine',-18.5,1,1,1.5,(K,O)=>{[[69,0],[76,.13]].forEach(([m,at])=>{O.add(K.modal(1.2,BELL(hz(m+12),.9)),at,.26);K.unison({add:(b,a,g,p)=>O.add(b,at,g,p)},.8,hz(m),3,10,.16,glide(3600,500,.7),perc(.005,.8))});O.add(K.thump(.3,130,46,.05,2),.13,.7).room(.45)});
fx('point.foe',-19,1,1,1.4,(K,O)=>{[[64,0],[61,.15]].forEach(([m,at])=>{O.add(K.modal(1,BELL(hz(m),.8,.6)),at,.26);K.unison({add:(b,a,g,p)=>O.add(b,at,g,p)},.9,hz(m-12),3,16,.2,glide(1900,250,.8),perc(.006,.9))});O.add(K.thump(.35,105,38,.06,2),.15,.8).room(.45)});
for(let r=0;r<6;r++)fx('loot.'+r,-22+r*1.1,1,1,1+r*.28,(K,O)=>{const N=[81,84,88,93,96,100];for(let i=0;i<=Math.min(5,r+1);i++)O.add(K.modal(.9+r*.2,BELL(hz(N[i]),.6+r*.18)),i*.06,.16,i%2?.4:-.4);O.add(K.tick(.005,5200),0,.4);if(r>=2)O.add(K.air(.8,'white','hp',6500,.7,bump(.8,.25)),.05,.07);if(r>=3){O.add(K.thump(.5,120,40,.06,2),0,.7);for(const m of [57,64,69])K.unison({add:(b,a,g,p)=>O.add(b,.05,g,p)},1.2+r*.15,hz(m),3,12,.1,glide(4000,500,1.2),perc(.02,1.3+r*.15))}O.room(.5,1.4)});

// interface: short, soft and always the same
fx('click',-30,3,0,.07,(K,O)=>{O.add(K.tick(.003,3200),0,.7).add(K.amp(K.osc(.04,glide(1050,760,.02)),perc(.0008,.035)),0,.4)});
fx('hover',-38,2,0,.05,(K,O)=>{O.add(K.amp(K.osc(.03,1700),perc(.001,.025)),0,.4).add(K.tick(.002,6000),0,.25)});
fx('ready',-28,1,0,.3,(K,O)=>{O.add(K.modal(.28,BELL(hz(88),.2,.5)),0,.4).add(K.tick(.003,5200),0,.3)});
fx('ultReady',-19,1,1,1.5,(K,O)=>{[69,76,81].forEach((m,i)=>O.add(K.modal(1.1,BELL(hz(m+12),.9)),i*.06,.2,[-.4,.4,0][i]));for(const m of [57,64])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},1.2,hz(m),3,14,.16,t=>500+3600*bump(.9,.25)(t),swell(.06,.15,.9));O.add(K.thump(.3,120,48,.05,2),.1,.6).room(.4)});
fx('msg',-25,1,0,.6,(K,O)=>{O.add(K.modal(.5,BELL(hz(81),.35,.5)),0,.35).add(K.modal(.5,BELL(hz(88),.35,.5)),.08,.28)});
fx('ping',-20.5,1,0,.7,(K,O)=>{O.add(K.modal(.6,BELL(hz(84),.45)),0,.35).add(K.modal(.55,BELL(hz(91),.4)),.09,.28).add(K.tick(.004,4200),0,.4)});
fx('pingDanger',-18.5,1,0,.7,(K,O)=>{for(const at of [0,.14])O.add(K.amp(K.filt(K.osc(.12,hz(at?70:75),'square'),'lp',2600,1.2),swell(.003,.05,.07)),at,.3);O.add(K.thump(.2,110,55,.04,2),0,.6)});
fx('heart',-19,1,0,.55,(K,O)=>{O.add(K.thump(.2,74,40,.05,1.8),0,1).add(K.thump(.18,64,36,.05,1.8),.19,.75).add(K.air(.08,'pink','lp',240,.8,perc(.004,.08)),0,.5)});
fx('tick',-22,1,0,.25,(K,O)=>{O.add(K.modal(.2,BELL(hz(76),.12,.6)),0,.4).add(K.tick(.004,3000),0,.6).add(K.thump(.08,170,80,.02),0,.5)});
fx('go',-15,1,1,1.8,(K,O)=>{for(const m of [45,57,64,69])K.unison({add:(b,a,g,p)=>O.add(b,0,g,p)},1.4,hz(m),4,16,.17,glide(6500,350,1.1,.6),perc(.004,1.5));O.add(K.thump(.8,160,34,.07,2.8),0,1.1).add(K.tick(.01,4000),0,.9).add(K.air(.9,'white','hp',5000,.7,perc(.003,.9)),0,.12).room(.5,1.5)});
fx('win',-14.5,1,1,5,(K,O)=>{const add=(at,d,N,cut)=>{for(const m of N)K.unison({add:(b,a,g,p)=>O.add(b,at,g,p)},d,hz(m),4,14,.15,glide(cut,600,d,.7),perc(.012,d*1.1))};
  add(0,.5,[48,55,64],4200);add(.32,.5,[53,60,69],4200);add(.64,4,[48,60,64,67,72,76],6500);for(const at of [0,.32,.64])O.add(K.thump(at>.6?1.2:.4,140,at>.6?33:44,.07,2.8),at,at>.6?1.2:.8).add(K.tick(.008,3800),at,.7);
  O.add(K.air(2.2,'white','hp',4500,.7,perc(.004,2.2)),.64,.16);[84,88,91,96].forEach((m,i)=>O.add(K.modal(2.4,BELL(hz(m),2)),.72+i*.1,.13,i%2?.5:-.5));O.room(.6,1.8)});
fx('lose',-16,1,1,4.4,(K,O)=>{[[0,[45,57,60,64]],[.7,[41,53,57,60]],[1.4,[40,52,55,59]]].forEach(([at,N],i)=>{for(const m of N)K.unison({add:(b,a,g,p)=>O.add(b,at,g,p)},i<2?1.2:2.9,hz(m),4,18,.15,glide(1900,220,i<2?1.1:2.6,.8),swell(.04,.2,i<2?.9:2.5));O.add(K.thump(.9,95,31,.1,2.4),at,.8)});O.room(.6,1.8)});
fx('levelUp',-16,1,1,3,(K,O)=>{[60,64,67,72,76,79].forEach((m,i)=>O.add(K.modal(1.4,BELL(hz(m+12),1)),i*.065,.17,i%2?.45:-.45));for(const m of [48,60,67,72,76])K.unison({add:(b,a,g,p)=>O.add(b,.36,g,p)},2.4,hz(m),4,13,.14,glide(6000,600,2),perc(.01,2.5));O.add(K.thump(.8,140,38,.07,2.6),.36,.9).add(K.air(1.6,'white','hp',5500,.7,perc(.004,1.6)),.36,.12).room(.5,1.6)});
fx('thunder',-20,3,1,5,(K,O)=>{for(let i=0;i<5;i++){const at=i?K.rnd(.1,1.8):0;O.add(K.air(2.6,'brown','lp',glide(K.rnd(500,1100),70,2),.7,perc(K.rnd(.03,.25),K.rnd(1.6,3))),at,K.rnd(.5,1.1),K.rnd(-.8,.8))}O.room(.5,3)});

// ---------- loops ----------
// made longer and folded: the overlap fades into the start, so there is no seam. [loudness, seconds, recipe]
const LOOPS={},loop=(name,db,d,f)=>{LOOPS[name]={db,d,f}};
const slow=(K,d,lo,hi,n=5)=>{const P=Array.from({length:n},()=>K.rnd(lo,hi));return t=>{const x=(t/d%1)*n,i=Math.floor(x),k=x-i,s=k*k*(3-2*k);return P[i%n]*(1-s)+P[(i+1)%n]*s}};
const both=(O,f,at,g,w=.8)=>{O.add(f(),at,g,-w);O.add(f(),at,g,w)};
loop('amb.city',-34,11,(K,O,d,D)=>{both(O,()=>K.air(D,'brown','lp',slow(K,d,150,330),.7,1),0,.9);both(O,()=>K.air(D,'pink','bp',slow(K,d,500,1000),.6,slow(K,d,.15,.5)),0,.35);
  for(const [f,g,p] of [[55,.06,-.3],[110.3,.03,.4],[164.6,.02,0]])O.add(K.amp(K.osc(D,f),slow(K,d,.4,1)),0,g,p);
  for(let i=0;i<2;i++){const at=K.rnd(.5,d-5),f=K.rnd(90,150);O.add(K.amp(K.filt(K.osc(4,t=>f*(1.06-.03*t),'saw'),'lp',420,.8),bump(4)),at,.07,i?.6:-.6)}});
loop('amb.lava',-31,10,(K,O,d,D)=>{both(O,()=>K.drive(K.air(D,'brown','lp',slow(K,d,110,300),.9,slow(K,d,.6,1.1)),1.6),0,1);both(O,()=>K.air(D,'pink','bp',slow(K,d,400,900),.8,slow(K,d,.1,.5)),0,.3);
  for(const s of [-1,1])O.add(K.grains(D,26,()=>{const f=K.rnd(60,170);return K.amp(K.osc(.16,glide(f,f*2.4,.12)),bump(.16,.4))}),0,.22,s*.6).add(K.grains(D,40,()=>K.tick(.005,K.rnd(900,3200))),0,.05,s*.7)});
loop('amb.wind',-32,12,(K,O,d,D)=>{for(const s of [-1,1])O.add(K.air(D,'pink','bp',slow(K,d,260,900,6),2.2,slow(K,d,.3,1.1,6)),0,.8,s*.8).add(K.air(D,'pink','bp',slow(K,d,900,2400,7),5,slow(K,d,.05,.5,7)),0,.35,s*.5);O.add(K.air(D,'brown','lp',160,.7,1),0,.4).add(K.grains(D,14,()=>K.modal(.5,GLASS(K.rnd(1800,3800),.4))),0,.02,.3)});
loop('amb.machine',-31,8,(K,O,d,D)=>{both(O,()=>K.air(D,'brown','lp',240,.8,1),0,.7);for(const [f,g] of [[50,.12],[100,.07],[150,.04],[200.5,.025]])O.add(K.osc(D,f),0,g,K.rnd(-.3,.3));
  for(let i=0;i*1<D-.6;i++)O.add(K.thump(.3,75,42,.06,1.6),i,.18,-.4).add(K.air(.3,'pink','bp',i%2?1400:900,1.4,perc(.01,.26)),i+.5,.12,.5);for(const at of [2.2,6.1])O.add(K.air(1.3,'white','bp',glide(5200,2600,1.2),1,bump(1.3,.15)),at,.07,at>4?-.7:.7).add(K.modal(.9,METAL(210,.7)),at+.9,.03,.6)});
loop('amb.storm',-29,12,(K,O,d,D)=>{for(const s of [-1,1])O.add(K.air(D,'pink','bp',slow(K,d,240,760,6),1.4,slow(K,d,.35,1.1,6)),0,.8,s*.8).add(K.air(D,'white','bp',5200,.5,slow(K,d,.5,1)),0,.12,s*.9).add(K.grains(D,260,()=>K.tick(.002,K.rnd(2500,8000))),0,.07,s*.7);O.add(K.air(D,'brown','lp',140,.7,slow(K,d,.5,1.2)),0,.8)});
loop('amb.crowd',-32,11,(K,O,d,D)=>{for(const s of [-1,1])for(const [f,q,g] of [[430,1.6,.7],[780,2,.5],[1500,2.2,.25],[2600,2,.12]])O.add(K.air(D,'pink','bp',slow(K,d,f*.92,f*1.08,9),q,slow(K,d,.45,1.1,9)),0,g,s*.75);O.add(K.air(D,'brown','lp',200,.7,1),0,.35)});
loop('amb.temple',-32,12,(K,O,d,D)=>{for(const [m,p] of [[33,0],[40,-.4],[45,.4],[52,-.2]]){const f=Math.round(hz(m)*d)/d;for(const e of [0,1/d])O.add(K.amp(K.filt(K.osc(D,f+e,'saw'),'bp',slow(K,d,260,620),1.6),slow(K,d,.4,1)),0,.16,p+(e?.3:-.3))}both(O,()=>K.air(D,'brown','lp',180,.7,1),0,.6);both(O,()=>K.air(D,'pink','bp',slow(K,d,600,1300),1.2,slow(K,d,.1,.45)),0,.25)});
loop('l.fire',-20,2,(K,O,d,D)=>{let z=1;O.add(K.drive(K.air(D,'pink','lp',slow(K,d,900,2400,9),.8,()=>{z+=(K.rnd(.5,1.3)-z)*.15;return z}),2),0,1).add(K.air(D,'brown','lp',160,.7,1),0,.7).add(K.grains(D,24,()=>K.tick(.004,K.rnd(1500,5000))),0,.18)});
loop('l.laser',-26,2,(K,O,d,D)=>{for(const f of [110,110.5,220,331])O.add(K.osc(D,f,'saw',K.R()),0,f>200?.12:.22);const b=K.filt(O.L.slice(),'bp',t=>1100+500*Math.sin(TAU*t*1.5),1.4);O.L.fill(0);O.R.fill(0);O.add(b,0,1).add(K.osc(D,55),0,.18).add(K.air(D,'white','bp',5600,2,.5),0,.1)});
loop('l.motor',-27,2,(K,O,d,D)=>{O.add(K.filt(K.osc(D,t=>62+1.5*Math.sin(TAU*t*2),'saw'),'lp',520,1.4),0,.5).add(K.osc(D,31,'tri'),0,.4).add(K.air(D,'pink','bp',900,1.2,t=>.5+.3*Math.sin(TAU*t*8)),0,.3)});
loop('l.belt',-31,2,(K,O,d,D)=>{O.add(K.air(D,'pink','bp',620,.9,t=>.6+.3*Math.sin(TAU*t*6)),0,.7);for(let i=0;i<D*6-1;i++)O.add(K.tick(.004,1800+300*(i%3)),i/6,.25);O.add(K.osc(D,75,'tri'),0,.12)});
loop('l.lava',-29,3,(K,O,d,D)=>{O.add(K.drive(K.air(D,'brown','lp',slow(K,d,160,420),.9,1),1.6),0,1).add(K.grains(D,16,()=>{const f=K.rnd(70,190);return K.amp(K.osc(.13,glide(f,f*2.6,.1)),bump(.13,.4))}),0,.4)});
loop('l.relic',-29,3,(K,O,d,D)=>{for(const m of [57,64,69,76]){const f=Math.round(hz(m)*d)/d;O.add(K.amp(K.osc(D,f),t=>.6+.4*Math.sin(TAU*t/d*(m%5+1))),0,.2)}O.add(K.air(D,'white','bp',6200,3,t=>.5+.4*Math.sin(TAU*t/d*2)),0,.08)});

// ---------- music instruments: one note each, played at other pitches by audio.js ----------
const INST={},inst=(name,db,stereo,d,note,f)=>{INST[name]={db,stereo,d,note,f}};
inst('m.kick',-12,0,.5,0,(K,O)=>{O.add(K.tick(.003,3500),0,.5).add(K.thump(.42,165,44,.035,2.4),0,1)});
inst('m.kickSoft',-17,0,.6,0,(K,O)=>{O.add(K.thump(.5,92,42,.05,1.3),0,1)});
inst('m.snare',-17,1,.5,0,(K,O)=>{O.add(K.amp(K.osc(.16,glide(260,175,.05)),perc(.001,.16)),0,.6);both(O,()=>K.air(.34,'white','bp',2600,.6,perc(.001,.3)),0,.5,.5);O.add(K.tick(.004,4800),0,.6).room(.6,1.2)});
inst('m.clap',-19,1,.5,0,(K,O)=>{for(const [at,p] of [[0,-.4],[.011,.4],[.023,-.1]])O.add(K.air(at>.02?.26:.02,'white','bp',1500,1.1,perc(.0008,at>.02?.24:.018)),at,.8,p);O.room(.7,1.4)});
inst('m.hat',-27,0,.09,0,(K,O)=>{O.add(K.filt(K.amp(K.fm(.07,7300,1.483,3),perc(.0005,.05)),'hp',6500,.7),0,.4).add(K.air(.07,'white','hp',8000,.8,perc(.0005,.05)),0,.6)});
inst('m.hatOpen',-27,1,.4,0,(K,O)=>{both(O,()=>K.air(.36,'white','hp',7200,.8,perc(.001,.32)),0,.5,.4);O.add(K.filt(K.amp(K.fm(.34,6900,1.483,3),perc(.001,.28)),'hp',6500,.7),0,.25)});
inst('m.shaker',-31,0,.14,0,(K,O)=>{O.add(K.air(.12,'white','bp',6200,1.2,bump(.12,.35)),0,1)});
inst('m.crash',-20,1,3,0,(K,O)=>{for(const s of [-1,1])O.add(K.air(2.8,'white','hp',glide(3200,6000,2),.7,perc(.002,2.8)),0,.5,s*.7).add(K.modal(2,Array.from({length:12},()=>[K.rnd(2500,9000),.3,K.rnd(.4,1.6)])),0,.06,s*.5)});
inst('m.tom',-15,1,.9,0,(K,O)=>{O.add(K.thump(.75,135,58,.09,2.2),0,1).add(K.air(.12,'pink','lp',2200,.8,perc(.001,.1)),0,.5).room(.7,1.8)});
inst('m.impact',-15,1,3,0,(K,O)=>{O.add(K.thump(1.8,95,28,.12,2.6),0,1.1).add(K.air(2.6,'pink','lp',glide(3800,110,2),.7,perc(.003,2.6)),0,.6).room(.8,2.4)});
inst('m.riser',-24,1,2.4,0,(K,O)=>{for(const s of [-1,1])O.add(K.air(2.35,'white','bp',glide(350,7500,2.35,1.4),1.6,t=>(t/2.35)**2.2),0,.7,s*.6);O.add(K.amp(K.filt(K.osc(2.35,glide(110,440,2.35,1.6),'saw'),'lp',glide(300,4000,2.35),1),t=>(t/2.35)**2.5),0,.2)});
inst('m.pad',-22,1,6.5,57,(K,O)=>{K.unison(O,6.5,hz(57),7,13,.7,t=>700+1500*bump(6,.4)(t),swell(.7,2.6,3.1));for(const p of [-.6,.6])O.add(K.amp(K.osc(6.5,hz(45)*(1+p*.002)),swell(.8,2.6,3)),0,.22,p)});
inst('m.choir',-24,1,6.5,57,(K,O)=>{for(let j=0;j<6;j++){const p=j/2.5-1,v=K.rnd(4.4,5.6),src=K.osc(6.5,t=>hz(57)*(1+(j-2.5)*.0022+.0035*Math.sin(TAU*v*t+j)),'saw',K.R());for(const [f,q,g] of [[520,6,1],[980,7,.5],[2500,8,.14]])O.add(K.amp(K.filt(src.slice(),'bp',f*(1+K.rnd(-.03,.03)),q),swell(.9,2.4,3.1)),0,g*.5,p)}});
inst('m.bass',-17,0,1.1,33,(K,O)=>{O.add(K.drive(K.amp(K.filt(K.osc(1.05,hz(33),'saw'),'lp',glide(1500,190,.35,.6),2.2),perc(.003,1.1)),1.8),0,.7).add(K.amp(K.osc(1.05,hz(33)),perc(.004,1.1)),0,.7)});
inst('m.sub',-19,0,4.5,33,(K,O)=>{O.add(K.amp(K.osc(4.5,hz(33)),swell(.25,2,2.2)),0,1).add(K.amp(K.osc(4.5,hz(45),'tri'),swell(.4,1.8,2.2)),0,.12)});
inst('m.pluck',-23,1,.9,69,(K,O)=>{K.unison(O,.8,hz(69),3,11,.6,glide(5200,500,.28,.6),perc(.002,.7));O.add(K.amp(K.osc(.5,hz(81)),perc(.001,.25)),0,.1)});
inst('m.bell',-24,1,3,81,(K,O)=>{O.add(K.modal(2.8,BELL(hz(81),2.4,.6)),0,.4,-.2).add(K.modal(2.8,BELL(hz(81)*1.003,2.2,.5)),0,.4,.25).add(K.amp(K.osc(2,hz(69)),perc(.01,1.6)),0,.12)});
inst('m.lead',-22,1,1.7,69,(K,O)=>{for(const [c,p] of [[-7,-.4],[7,.4],[0,0]])O.add(K.amp(K.filt(K.osc(1.6,t=>hz(69)*2**(c/1200)*(1+.004*Math.sin(TAU*5.2*t)*clamp(t*3-.6,0,1)),'saw',K.R()),'lp',t=>900+2600*Math.exp(-t*2.6),1.4),swell(.025,.7,.85)),0,.4,p)});
inst('m.stab',-22,1,.7,57,(K,O)=>{for(const n of [57,60,64])K.unison(O,.6,hz(n),3,14,.4,glide(4600,420,.3,.7),perc(.002,.55));O.room(.5,1.4)});
inst('m.acid',-23,0,.5,45,(K,O)=>{O.add(K.drive(K.amp(K.filt(K.osc(.45,hz(45),'saw'),'lp',glide(2600,280,.2),6),perc(.002,.45)),2),0,1)});

// ---------- rooms: impulse responses. [seconds, first echo in s, brightness, damping of the tail, level] ----------
export const ROOMS={hall:[1.9,.018,.55,.75,.5],plant:[1.5,.012,.7,.6,.55],cave:[2.7,.026,.62,.55,.6],temple:[3,.03,.42,.8,.6],stadium:[2.3,.055,.45,.8,.45],open:[1.1,.04,.35,.85,.3],music:[2.8,.02,.6,.7,1]};
function room(name,sr){const [d,pre,br,damp,lv]=ROOMS[name],K=kit(sr,name.length*77+5),O=K.out(d+pre);
  for(const ch of [O.L,O.R]){let z=0,e=0;const i0=Math.floor(pre*sr);for(let k=0;k<9;k++){const i=Math.floor((pre*.3+pre*K.rnd(.2,1.6)*(1+k*.35))*sr);if(i<ch.length)ch[i]+=K.rnd(-.7,.7)*.9**k}
    for(let i=i0;i<ch.length;i++){const t=(i-i0)/sr,x=t/d,a=br*(1-damp*Math.min(1,x*1.6))+.03;z+=(K.R()*2-1-z)*a;ch[i]+=z*Math.exp(-6.9*x)*Math.min(1,t/.01)*(.6+.4/Math.sqrt(a))}e=0;for(const v of ch)e+=v*v;const g=lv/Math.sqrt(e);for(let i=0;i<ch.length;i++)ch[i]*=g}
  return[O.L,O.R]}

// ---------- finishing ----------
// loudest 60 ms of the sound after a low cut at 120 Hz (the ear hears little below), in dB
export function loud(ch,sr){const n=Math.floor(sr*.06),k=Math.exp(-TAU*120/sr);let best=0,sum=0;const L=ch[0].length,sq=new Float32Array(L);
  for(const c of ch){let x1=0,y=0;for(let i=0;i<L;i++){y=k*(y+c[i]-x1);x1=c[i];sq[i]+=y*y/ch.length}}
  for(let i=0;i<L;i++){sum+=sq[i];if(i>=n)sum-=sq[i-n];if(sum>best)best=sum}return 10*Math.log10(Math.max(1e-12,best/n))}
function finish(ch,sr,db,isLoop){
  for(const c of ch){let x1=0,y=0;const k=Math.exp(-TAU*22/sr);
    // a loop starts with the filter already settled by its own end, otherwise the ends would not meet
    if(isLoop)for(let i=Math.max(0,c.length-sr);i<c.length;i++){y=k*(y+c[i]-x1);x1=c[i]}
    for(let i=0;i<c.length;i++){const x=c[i];y=k*(y+x-x1);x1=x;c[i]=y}}
  const g=10**((db-loud(ch,sr))/20);let end=0;
  for(const c of ch)for(let i=0;i<c.length;i++){let v=c[i]*g;const a=Math.abs(v);if(a>.6)v=Math.sign(v)*(.6+.36*Math.tanh((a-.6)/.36));c[i]=v;if(a>.0004&&i>end)end=i}
  if(isLoop)return ch;
  // cut the silent end and fade the last 8 ms
  const n=Math.min(ch[0].length,end+Math.floor(sr*.012)),f=Math.floor(sr*.008);return ch.map(c=>{const o=c.slice(0,n);for(let i=0;i<f&&i<n;i++)o[n-1-i]*=i/f;return o});
}
const extra=K=>{K.flangeNoise=d=>K.flange(K.air(d,'white','bp',glide(420,5200,d*.8),1.2,bump(d,.7)),6,1.7,.8);return K};
export const VARIANTS=n=>E[n]?.n||1,NOTE=n=>INST[n]?.note||0;
export const LIST={fx:Object.keys(E),loops:Object.keys(LOOPS),inst:Object.keys(INST),rooms:Object.keys(ROOMS)};
// renders one sound: an array of one or two channels
export function render(name,v=0,sr=44100){
  if(name.startsWith('room.'))return room(name.slice(5),sr);
  let seed=v*131+7;for(let i=0;i<name.length;i++)seed=(seed*31+name.charCodeAt(i))>>>0;const K=extra(kit(sr,seed));
  const P=LOOPS[name];if(P){const x=1.2>P.d*.4?P.d*.25:1.2,D=P.d+x,O=K.out(D);P.f(K,O,P.d,D);const n=Math.floor(P.d*sr),m=Math.floor(x*sr);
    const ch=[O.L,O.R].map(c=>{const o=c.slice(0,n);for(let i=0;i<m;i++){const k=i/m*Math.PI/2;o[i]=c[i]*Math.sin(k)+(c[n+i]||0)*Math.cos(k)}return o});return finish(name.startsWith('l.')?[ch[0]]:ch,sr,P.db,true)}
  const S=E[name]||INST[name];if(!S)return null;const O=K.out(S.d+.05);S.f(K,O,v);
  if(!S.stereo){for(let i=0;i<O.L.length;i++)O.L[i]=(O.L[i]+O.R[i])*.5;return finish([O.L],sr,S.db)}
  return finish([O.L,O.R],sr,S.db);
}

// worker side: a list of [name, variant] is rendered in order and sent back one by one
if(typeof WorkerGlobalScope!=='undefined'&&self instanceof WorkerGlobalScope)self.onmessage=e=>{
  const {jobs,sr}=e.data;for(const [name,v] of jobs){try{const ch=render(name,v,sr);if(ch)self.postMessage({name,v,ch,sr},ch.map(c=>c.buffer))}catch(err){self.postMessage({name,v,err:String(err)})}}
};
