/* Marley, the Same-same narrator, signing from recorded motion.
   Marley.draw({mood:'ready'})                              sitting, all four paws on the floor
   Marley.draw({frame: Marley.at(motion, seconds)})          sitting up and signing, from a motion file made by track.js
   Marley.draw({mood, frame, rise: 0 to 1})                  on the way up to sign, or back down
   Both return an SVG string. Marley.load(pictures) puts the pictures of the head and body in the page once, first.
   The arms, hands, mouth, brows and eyelids are drawn fresh for every frame. */

const INK='#050b26',CREAM='#fdf3df',FUR='#f1e1c2',SNOUT='#b38a66',PAD='#4d3933',CLAW='#77696a',SHADE='#dcc49b',TAN='#d3b78f';
const n1=v=>Math.round(v*10)/10,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};

/* ---------- Pictures, kept once in the page and reused by every drawing ---------- */
const PICS={body:[80,288,352,580],leg:[66,648,128,236],tail:[312,684,180,200],head:[16,30,480,354],brows:[192,144,128,56]};
const store=pics=>{const d=document.createElement('div');d.style.cssText='position:absolute;width:0;height:0;overflow:hidden';d.setAttribute('aria-hidden','true');
 d.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"><defs>${Object.entries(PICS).map(([k,[x,y,w,h]])=>`<image id="marley-${k}" href="${pics[k]}" x="${x}" y="${y}" width="${w}" height="${h}"/>`).join('')}
 <clipPath id="marley-bl"><path d="M180 130H256V215H180Z"/></clipPath><clipPath id="marley-br"><path d="M256 130H332V215H256Z"/></clipPath><clipPath id="marley-floor"><path d="M0 0H512V868H340C312 856 282 851 256 851C230 851 200 856 172 868H0Z"/></clipPath></defs></svg>`;document.body.prepend(d);return()=>d.remove()};

/* ---------- Face. Values: eyes closed, brows up, brows drawn together, jaw open, smile, lips rounded ---------- */
const MOOD={ready:[0,.25,0,0,0,0],cheer:[0,.4,0,.42,0,0],alarm:[0,.9,0,.3,0,.5],hurry:[0,.1,.7,.05,0,0],kind:[0,.4,0,.12,0,0]};
/* The upper lip and jowls never move. Only the lower jaw does: it drops with the signer's jaw and narrows when the lips are rounded. */
const LIP=[-1,1].map(k=>`M${256+k*60} 286C${256+k*63} 301.6 ${256+k*55} 312 ${256+k*43} 312C${256+k*23} 312 ${256+k*10} 300.1 256 284`);
const JOWLS=LIP.map(d=>`<path d="${d}Z" fill="${SNOUT}"/><path d="${d}" fill="none" stroke="${INK}" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/>`).join('')+`<path d="M256 272V286" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`;
function mouth(jaw,puck){
 const o=clamp((jaw-.02)*2.4,0,1);let s='';
 if(o>.03){const bot=mix(292,299+52*o,clamp(o*6,0,1)),D=Math.max(0,bot-299),c=clamp(28-puck*8,14,28),wt=52-puck*12;
  const q=(...v)=>v.map((a,i)=>n1(i%2?a:256+a)).join(' ');
  const hole=`M${q(-wt,298)}L${q(0,291)}L${q(wt,298)}C${q(wt-4,mix(298,bot,.5),wt*.66,bot,0,bot)}C${q(-wt*.66,bot,4-wt,mix(298,bot,.5),-wt,298)}Z`;
  s+=`<path d="${hole}" fill="none" stroke="${SNOUT}" stroke-width="17" stroke-linejoin="round"/><path d="${hole}" fill="${INK}" stroke="${INK}" stroke-width="5" stroke-linejoin="round"/>`;
  const tooth=(x,y,wd,h,k)=>`<path d="M${n1(x-wd/2)} ${n1(y)}v${n1(k*h)}h${wd}v${n1(-k*h)}Z" fill="#fbf7ee" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/>`;
  const fang=(x,y,wd,h,k)=>`<path d="M${n1(x-wd/2)} ${n1(y)}Q${n1(x-wd*.45)} ${n1(y+k*h*.7)} ${n1(x)} ${n1(y+k*h)}Q${n1(x+wd*.45)} ${n1(y+k*h*.7)} ${n1(x+wd/2)} ${n1(y)}Z" fill="#fffdf6" stroke="${INK}" stroke-width="1.6" stroke-linejoin="round"/>`;
  if(o>.18){const by=bot-5,rx=c*.9,ry=clamp(D*.32,3,17);
   s+=`<path d="M${q(-c-7,303)}L${q(0,294)}L${q(c+7,303)}C${q(c+5,mix(303,bot,.7),c*.7,bot-2,0,bot-2)}C${q(-c*.7,bot-2,-c-5,mix(303,bot,.7),-c-7,303)}Z" fill="#451a29"/><path d="M${q(-rx,by)}C${q(-rx,by-ry*1.4,rx,by-ry*1.4,rx,by)}Q${q(0,by+6,-rx,by)}Z" fill="#d76f77"/>`;
   if(o>.45)s+=[-13,-7.8,-2.6,2.6,7.8,13].map(x=>tooth(256+x*c/28,by+1.5-Math.abs(x)*.17,4.6,4.4,-1)).join('')+fang(256-c*.72,by-.5,6,11*o,-1)+fang(256+c*.72,by-.5,6,11*o,-1)}
  /* upper teeth sit in a level row on her own jaw and stay put; the jowls hang in front and hide most of them */
  for(const[x,y]of UPPER){const h=Math.min(9.5,bot-y-4);if(h>3)s+=tooth(256-x,y,6.2,h,1)+tooth(256+x,y,6.2,h,1)}
  const h=Math.min(25,bot-296-5);if(h>4)s+=fang(231,296,8.6,h,1)+fang(281,296,8.6,h,1)}
 return s+JOWLS}
const UPPER=[[3.4,293],[10,292.6],[16.4,292]];
const SHUT=.5;/* a relaxed eye reads up to about this on the tracker */
function lids(c){if(c<.12)return'';
 return[-1,1].map(k=>{const X=v=>n1(256+k*v),y=mix(182,222,c);
  return `<path d="M${X(76)} 208C${X(66)} 197 ${X(55)} 188 ${X(45)} 187.5C${X(36)} 187 ${X(30)} 195 ${X(27)} 207Q${X(50)} ${n1(y)} ${X(76)} 208Z" fill="#c9a67d"/><path d="M${X(74)} 208Q${X(50)} ${n1(y)} ${X(30)} 206" fill="none" stroke="${INK}" stroke-width="4.5" stroke-linecap="round"/>`}).join('')}
/* The brows always follow the signer, because they carry grammar in ASL. */
function face(b){const[shut,up,fur,jaw,smile,puck]=b,dy=n1(-up*17+fur*9),dx=n1(fur*7);
 return `<use href="#marley-head"/><g transform="translate(${dx} ${dy})"><g clip-path="url(#marley-bl)"><use href="#marley-brows"/></g></g><g transform="translate(${-dx} ${dy})"><g clip-path="url(#marley-br)"><use href="#marley-brows"/></g></g>${lids(clamp((shut-SHUT)/(.95-SHUT)*1.15,0,1))}${mouth(jaw,puck)}`}

/* ---------- Hands: 21 joints each (wrist, thumb, index, middle, ring, little) ---------- */
const FINGERS=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
/* Her hands between lines, sitting up: how a signer's hands wait, together in front of the tummy with the fingers relaxed. Recorded from video, in the motion files' units. */
const REST={R:[-0.446,0.814,0,-0.341,0.796,-0.036,-0.228,0.84,-0.085,-0.153,0.91,-0.121,-0.089,0.966,-0.157,-0.261,0.778,-0.201,-0.164,0.912,-0.269,-0.12,0.998,-0.289,-0.098,1.065,-0.295,-0.336,0.816,-0.208,-0.223,0.972,-0.28,-0.171,1.062,-0.285,-0.142,1.12,-0.284,-0.404,0.868,-0.208,-0.295,1.018,-0.259,-0.236,1.094,-0.254,-0.196,1.139,-0.245,-0.457,0.924,-0.207,-0.365,1.042,-0.242,-0.312,1.102,-0.241,-0.272,1.137,-0.238],L:[0.456,0.859,0,0.339,0.794,-0.016,0.213,0.814,-0.039,0.125,0.866,-0.053,0.047,0.894,-0.066,0.248,0.845,-0.135,0.105,0.968,-0.187,0.047,1.006,-0.191,0.043,1.011,-0.179,0.306,0.917,-0.14,0.156,1.043,-0.192,0.082,1.065,-0.176,0.082,1.055,-0.152,0.354,0.981,-0.141,0.21,1.094,-0.181,0.131,1.111,-0.158,0.114,1.093,-0.127,0.397,1.034,-0.141,0.274,1.128,-0.172,0.2,1.143,-0.161,0.172,1.126,-0.14]};
const three=h=>Array.from({length:21},(_,i)=>h.slice(i*3,i*3+3));
/* The same joints as a front paw on the floor: four toes forward, thumb tucked behind. x is towards the body, y down. */
const PLANT=[[0,0,0],[8,4,8],[8,8,8],[7,12,8],[6,16,8],...[[20,17],[7,20],[-7,20],[-20,17]].flatMap(([x,y])=>[[x,y,0],[x*1.04,y+8,-6],[x*1.06,y+14,-6],[x*1.06,y+20,-6]])];
const line=(p,w,c,cap='round')=>`<path d="M${p.map(q=>n1(q[0])+' '+n1(q[1])).join('L')}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="${cap}" stroke-linejoin="round"/>`;
const PALM=[[-.86,.1],[-.8,-.34],[-.42,-.52],[-.2,-.3],[0,-.5],[.2,-.3],[.42,-.52],[.8,-.34],[.86,.1],[.5,.42],[0,.24],[-.5,.42]];
/* Which sides of a tracked hand face the viewer, from 1 (pad side) to -1 (back): the palm, then the thumb to the little finger. Last, how open the hand is: closed fingers hide the palm. */
function sides(h,side){
 const P=Array.from({length:21},(_,i)=>h.slice(i*3,i*3+3)),flip=side==='L'?1:-1,far=(a,b)=>Math.hypot(...sub(P[a],P[b]));
 const palm=flip*unit(cross(sub(P[5],P[0]),sub(P[17],P[0])))[2],across=unit(sub(P[5],P[17]));
 /* A thumb folded over curled fingers turns its nail out, not its pad. */
 return[palm,far(4,9)<far(0,9)*.5&&far(12,0)<far(0,9)*1.25?-Math.abs(palm):palm*.9,...[8,12,16,20].map(i=>-flip*unit(cross(unit(sub(P[i],P[i-1])),across))[2]),[8,12,16,20].filter(i=>far(i,0)>far(i-3,0)*1.35).length/4]}
/* The middle value of five frames, so one badly tracked frame cannot flip a pad to the wrong side. */
const looks=new WeakMap();
function look(M,i){let c=looks.get(M);if(!c)looks.set(M,c={});if(c[i])return c[i];const o=c[i]={};
 for(const s of['R','L']){const v=[-2,-1,0,1,2].map(k=>M.frames[clamp(i+k,0,M.frames.length-1)]).filter(f=>f[s]).map(f=>sides(f[s],s));if(v.length)o[s]=v[0].map((_,k)=>v.map(x=>x[k]).sort((a,b)=>a-b)[v.length>>1])}
 return o}
function hand(P,side,size,see){
 /* The palm's skin covers the first part of each finger, past the knuckle. */
 P=P.map((p,i)=>i>4&&i%4===1?p.map((v,k)=>mix(v,P[i+1][k],.3)):p);
 const w=14.5*size,o=w+8.5,ring=[0,1,5,9,13,17].map(i=>P[i]),d='M'+ring.map(q=>n1(q[0])+' '+n1(q[1])).join('L')+'Z';
 const z=l=>l.reduce((s,i)=>s+P[i][2],0)/l.length;
 const parts=FINGERS.map((f,n)=>{const q=f.map(i=>P[i]),k=q[0],tip=q[3],root=[mix(k[0],P[0][0],.28),mix(k[1],P[0][1],.28)];
  /* When the back of the hand faces us, a curled finger's pad is behind it: show the claw. */
  const pad=n?Math.min(see[n+1],see[0]*1.2):see[1];
  let ux=tip[0]-q[2][0],uy=tip[1]-q[2][1],L=Math.hypot(ux,uy);if(L<3){ux=tip[0]-q[1][0];uy=tip[1]-q[1][1];L=Math.hypot(ux,uy)||1}ux/=L;uy/=L;
  const back=pad>0?0:3.5*clamp(-pad*2,0,1),len=clamp(L*.6,5,10),bx=tip[0]+ux*(w/2-1.5-back),by=tip[1]+uy*(w/2-1.5-back),px=-uy*3.6,py=ux*3.6;
  /* A finger folded under the hand hides its claw, unless the palm side faces us. */
  const fx=q[1][0]-k[0],fy=q[1][1]-k[1],straight=(ux*fx+uy*fy)/(Math.hypot(fx,fy)||1),nail=n?Math.max(clamp(straight*2+.2,0,1),clamp(see[0]*5-.5,0,1)):1;
  const claw=nail<.02?'':`<path opacity="${n1(nail)}" d="M${n1(bx+px)} ${n1(by+py)}Q${n1(bx+px*.9+ux*len*.6)} ${n1(by+py*.9+uy*len*.6)} ${n1(bx+ux*len)} ${n1(by+uy*len)}Q${n1(bx-px*.9+ux*len*.6)} ${n1(by-py*.9+uy*len*.6)} ${n1(bx-px)} ${n1(by-py)}Z" fill="${CLAW}" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>`;
  const show=clamp((pad-.12)*4,0,1),m=[mix(tip[0],q[2][0],.12),mix(tip[1],q[2][1],.12)];
  const bean=show?`<ellipse rx="${n1(clamp(L*.42,4,6.6))}" ry="${n1(4.7*clamp(pad*1.4,.4,1))}" transform="translate(${n1(m[0])} ${n1(m[1])}) rotate(${n1(Math.atan2(uy,ux)*57.3)})" fill="${PAD}" stroke="${INK}" stroke-width="1.6" opacity="${n1(show)}"/>`:'';
  const far=i=>Math.hypot(P[i][0]-P[0][0],P[i][1]-P[0][1]);
  const d1=Math.hypot(q[1][0]-k[0],q[1][1]-k[1])||1,j=Math.min(1,8/d1),join=n?line([root,k,[mix(k[0],q[1][0],j),mix(k[1],q[1][1],j)]],w,CREAM):'';
  return{join,z:z(f.slice(1)),bent:far(f[3])<far(f[n?1:0])*1.08,s:(pad>0?claw:'')+line(q,o,INK)+line([root,...q],w,CREAM)+bean+(pad>0?'':claw)}});
 let pads='';const seen=clamp((see[0]-.45)*5,0,1)*clamp(see[6]*4-2,0,1);
 if(seen){const e1=[(P[17][0]-P[5][0])*.62,(P[17][1]-P[5][1])*.62],mid=[(P[5][0]+P[9][0]+P[13][0]+P[17][0])/4,(P[5][1]+P[9][1]+P[13][1]+P[17][1])/4],e2=[(P[0][0]-mid[0])*.62,(P[0][1]-mid[1])*.62];
  const c=[mix(mid[0],P[0][0],.4),mix(mid[1],P[0][1],.4)],q=PALM.map(([x,y])=>[c[0]+x*e1[0]+y*e2[0],c[1]+x*e1[1]+y*e2[1]]),h=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2],s=h(q[11],q[0]);
  pads=`<path d="M${n1(s[0])} ${n1(s[1])}${q.map((p,i)=>{const e=h(p,q[(i+1)%12]);return`Q${n1(p[0])} ${n1(p[1])} ${n1(e[0])} ${n1(e[1])}`}).join('')}Z" fill="${PAD}" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" opacity="${n1(seen)}"/>`}
 parts.push({z:z([0,5,9,13,17]),s:`<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${o}" stroke-linejoin="round"/><path d="${d}" fill="${CREAM}" stroke="${CREAM}" stroke-width="${w}" stroke-linejoin="round"/>`});
 /* The palm pad lies over straight fingers' roots and under curled fingertips. */
 const thumb=parts[0],back=parts[5];parts.sort((p,q)=>q.z-p.z);
 /* When the palm faces us, the thumb is always in front of the palm and its pad. Curled fingers can still cover the thumb. */
 const facing=see[0]>.3;let rank=parts.indexOf(thumb);if(facing)parts.splice(rank,1);
 /* When the back of the hand faces us, the thumb is behind it. */
 else if(see[0]<-.3&&rank>parts.indexOf(back)){parts.splice(rank,1);parts.splice(parts.indexOf(back),0,thumb)}
 let at=0;parts.forEach((p,i)=>{if(!p.bent)at=i+1});parts.splice(at,0,{s:pads});
 if(facing)parts.splice(Math.max(rank+(rank>=at?1:0),at+1),0,thumb);
 /* A finger behind the hand still grows out of it: no edge of the hand across the knuckle. */
 const joins=parts.slice(0,parts.indexOf(back)).map(p=>p.join||'').join('');
 return parts.map(p=>p===back?p.s+joins:p.s).join('')}

/* A paw on the floor, the same drawing as the back paws. It becomes the signing hand as she lifts it. */
const PAW=`<path d="M102 858C100 840 112 829 130 826C148 823 168 826 177 836C184 844 186 854 183 863C181 871 175 874 166 874H118C108 874 103 868 102 858Z" fill="#fef7e6" stroke="#050d24" stroke-width="7.5" stroke-linejoin="round"/><path d="M107 860C110 867 114 870 120 870H164C172 870 177 867 179 861C173 865 166 865 160 862C154 866 147 866 142 863C136 866 129 866 123 862C117 865 112 864 107 860Z" fill="#d1ad8d" opacity=".8"/><path d="M124 870C121 862 122 854 125 848M143 871C142 862 142 854 143 847M162 870C164 862 164 854 161 848" fill="none" stroke="#050d24" stroke-width="4" stroke-linecap="round"/><path d="M108.4 866Q108.6 861 113 861Q117.4 861 117.6 866L111 877ZM128.9 866Q129.1 861 133.5 861Q137.9 861 138.1 866L132.5 877ZM147.9 866Q148.1 861 152.5 861Q156.9 861 157.1 866L153.5 877ZM168.4 866Q168.6 861 173 861Q177.4 861 177.6 866L175 877Z" fill="${CLAW}" stroke="#050d24" stroke-width="3" stroke-linejoin="round"/>`;
const paw=(x,y,s,show)=>`<g transform="translate(${n1(x)} ${n1(y)}) scale(${-s*.9} .9) translate(-142.5 -877)" opacity="${n1(show)}">${PAW}</g>`;

/* ---------- Arms. RIG says where the body parts sit, so a sign at the signer's chin lands at Marley's chin. ---------- */
const RIG={l:108,r:292,sh:316,eye:152,mouth:224,neck:306,S:200,drop:104,paw:[55,645]};/* drop: how far she lowers to sit; paw: a front paw's place, in from the shoulder and down */
/* Sitting brings her towards the viewer, so what is in front grows: the face and front legs most, the chest a little. */
const NEAR={head:.13,leg:.17,chest:.05};
const THICK=[25,20,12.5],LEG=[29,24,20];/* shoulder, elbow and wrist: as an arm, and as a front leg */
function limb(a,ra,b,rb){const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,px=-dy/L,py=dx/L,q=(c,k)=>`${n1(c[0]+px*k)} ${n1(c[1]+py*k)}`;
 return`M${q(a,ra)}A${ra} ${ra} 0 0 1 ${q(a,-ra)}L${q(b,-rb)}A${rb} ${rb} 0 0 1 ${q(b,rb)}Z`}
function arm(a,e,w,s,R){
 const v=[w[0]-e[0],w[1]-e[1]],L=Math.hypot(...v)||1,u=[v[0]/L,v[1]/L],p=[-u[1],u[0]],k=.34,c=[e[0]+v[0]*k,e[1]+v[1]*k],W=mix(R[1],R[2],k),t=(x,b)=>`${n1(c[0]+p[0]*W*x-u[0]*b)} ${n1(c[1]+p[1]*W*x-u[1]*b)}`;
 const d=limb(a,R[0],e,R[1])+limb(e,R[1],w,R[2]),U=unit([e[0]-a[0],e[1]-a[1],0]),fn=p[1]>=0?1:-1;
 const edge=(from,to,rf,rt,n,sg,c)=>line([[from[0]+n[0]*sg*rf,from[1]+n[1]*sg*rf],[to[0]+n[0]*sg*rt,to[1]+n[1]*sg*rt]],5.5,c);
 const up=[-U[1],U[0]],m=[mix(a[0],e[0],.35),mix(a[1],e[1],.35)],f0=[mix(e[0],w[0],.52),mix(e[1],w[1],.52)],f1=[mix(e[0],w[0],.74),mix(e[1],w[1],.74)];
 return`<path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/><path d="${d}" fill="${FUR}"/><circle cx="${n1(a[0]-s*8)}" cy="${n1(a[1]-7)}" r="25" fill="${FUR}"/>`
 +edge(m,[mix(a[0],e[0],.92),mix(a[1],e[1],.92)],R[0]*.7,R[1]*.78,up,s<0?1:-1,SHADE)
 +`<path d="M${t(-1,-1)}L${t(-.8,10)}L${t(-.45,1)}L${t(-.1,15)}L${t(.3,1)}L${t(.75,11)}L${t(1,-1)}L${n1(w[0]+p[0]*R[2])} ${n1(w[1]+p[1]*R[2])}L${n1(w[0]-p[0]*R[2])} ${n1(w[1]-p[1]*R[2])}Z" fill="${CREAM}"/><circle cx="${n1(w[0])}" cy="${n1(w[1])}" r="${n1(R[2])}" fill="${CREAM}"/>`
 +edge(f0,f1,R[2]*.85,R[2]*.62,p,fn,TAN)}
/* Marley's hand against the signer's: a bigger palm and shorter fingers, so the palm is longer than the middle finger. The middle of the hand stays put. */
const HAND={palm:1.2,finger:.76};
function reshape(p){const w=p[0],q=p.map((v,i)=>{const B=p[i<5?Math.min(i,2):i-(i-1)%4];return v.map((x,k)=>w[k]+(B[k]-w[k])*HAND.palm+(x-B[k])*HAND.finger)}),d=w.map((_,k)=>p.reduce((n,v,i)=>n+v[k]-q[i][k],0)/21);return q.map(v=>v.map((x,k)=>x+d[k]))}
const UPPER_ARM=110;/* the same as when she sits with her front paws down */
function arms(f,ref,u){
 const g=RIG,cx=(g.l+g.r)/2,S=g.S;
 const ys=[[ref?ref.eye:-.7,g.eye],[ref?ref.mouth:-.5,g.mouth],[0,g.sh],[1.2,g.sh+S]];
 const Y=v=>{if(v<ys[0][0])return ys[0][1]+(v-ys[0][0])*S;for(let i=1;i<4;i++)if(v<=ys[i][0]||i===3){const[a,b]=ys[i-1],[c,d]=ys[i];return b+(v-a)/(c-a)*(d-b)}};
 return['R','L'].map(side=>{const s=side==='R'?-1:1,sx=cx+s*(g.r-cx)*(1+NEAR.chest*(1-u)),rest=reshape(three(REST[side])),ry=rest.reduce((n,p)=>n+p[1]/21,0),drop=g.drop*(1-u),foot=clamp((.12-u)*25+.5,0,1);
  let P=rest.map((p,i)=>{const q=PLANT[i];return[mix(sx-s*(g.paw[0]+q[0]*(1+NEAR.leg)),cx+p[0]*S,u),mix(g.paw[1]+q[1]*(1+NEAR.leg*.6),Y(ry)+(p[1]-ry)*S,u),mix(q[2],p[2]*S,u)]}),el=[mix(sx-s*20,sx+s*44,u),mix(546,g.sh+116,u)],t=0;
  const H0=f&&f[side],H=H0&&reshape(Array.from({length:21},(_,i)=>H0.slice(i*3,i*3+3))).flat();
  if(H&&(t=f['a'+side]*u)>0){let mx=0,my=0;for(let i=0;i<21;i++){mx+=H[i*3]/21;my+=H[i*3+1]/21}
   /* Near the face, line up the fingertips, not the palm, so contact at the chin or forehead stays there. */
   let top=9;let tip=9;for(let i=1;i<21;i++){top=Math.min(top,H0[i*3+1]);tip=Math.min(tip,H[i*3+1])}const near=clamp(top/ref.mouth,0,1);
   const ox=cx+mx*S,oy=mix(Y(my),Y(top)+(my-tip)*S,near),E=f['e'+side];
   P=P.map((p,i)=>[mix(p[0],ox+(H[i*3]-mx)*S,t),mix(p[1],oy+(H[i*3+1]-my)*S,t),mix(p[2],H[i*3+2]*S,Math.min(1,t*4))]);
   el=[mix(el[0],sx+(E[0]-s*.5)*S*.8,t),mix(el[1],g.sh+Math.min(E[1]*S*.8,116),t)]}
  /* Her upper arm keeps one length: only its direction changes, at rest, on the way up or down, and in every sign. */
  const top=[sx,g.sh+18+drop],ux=el[0]-top[0],uy=el[1]-top[1],ul=UPPER_ARM/(Math.hypot(ux,uy)||1);el=[top[0]+ux*ul,top[1]+uy*ul];
  return{z:H&&t>0?f['z'+side]||0:0,s:arm(top,el,P[0],s,THICK.map((v,i)=>mix(LEG[i],v,u)))+(foot<1?hand(P,side,1+NEAR.leg*(1-u),(f&&f.look&&f.look[side]||[-1,-1,-1,-1,-1,-1,0]).map(v=>mix(-1,v,t))):'')+(foot?paw(P[0][0],P[0][1]+54-u*80,s,foot):'')}}).sort((a,b)=>b.z-a.z).map(p=>p.s).join('')}

/* ---------- Public ---------- */
const ART='translate(-4.8 -6) scale(.8)';
const LEGS='<use href="#marley-leg"/>',BELLY=`<path d="M172 868C200 856 230 851 256 851C282 851 312 856 340 868" fill="none" stroke="${INK}" stroke-width="7.5" stroke-linecap="round"/>`;
function draw({mood='ready',frame=null,rise=frame?1:0}={}){
 const g=RIG,f=frame&&frame.f,k=clamp(rise,0,1),u=k*k*(3-2*k),drop=g.drop*(1-u),low=drop+14*(1-u)+12*Math.sin(Math.PI*u),n3=v=>Math.round(v*1e3)/1e3;let H=`translate(0 ${n1(low)})`,b=MOOD[mood]||MOOD.ready;
 if(f){const[dx,dy,roll,yaw,pitch]=f.h.map(v=>v*u);H=`translate(${n1(dx*g.S*.6+yaw*12)} ${n1(low+dy*g.S*.6+pitch*10)}) rotate(${n1(roll*57.3)} 200 ${g.neck})`;b=b.map((v,i)=>mix(v,f.b[i],u))}
 H+=` translate(200 ${g.neck}) scale(${n3(1+NEAR.head*(1-u))}) translate(-200 ${-g.neck})`;/* the head dips as she shifts her weight, then settles */
 /* Her back legs stay still. The shadow keeps its width and back edge, and reaches towards the viewer as she comes down. */
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 20 480 688" role="img" aria-label="Marley the dog"><ellipse cx="206" cy="${n1(mix(691,682,u))}" rx="178" ry="${n1(mix(17,8,u))}" fill="#0c1866" opacity=".55"/><g class="fig ${f?'sign':mood}"><g transform="${ART}"><use href="#marley-tail"/><g clip-path="url(#marley-floor)"><g transform="translate(256 ${n1(390+drop/.8)}) scale(${n3(1+NEAR.chest*(1-u))}) translate(-256 -390)"><use href="#marley-body"/></g></g>${BELLY}${LEGS}<g transform="matrix(-1 0 0 1 512 0)">${LEGS}</g></g><g transform="${H}"><g transform="${ART}">${face(b)}</g></g>${arms(f,frame&&frame.ref,u)}</g></svg>`}
/* The frame of a motion file at a time in seconds, eased between recorded frames. */
function at(M,t){const x=clamp(t*M.fps,0,M.frames.length-1),i=Math.floor(x),k=x-i,a=M.frames[i],b=M.frames[Math.min(i+1,M.frames.length-1)],f={};
 for(const key in a){const p=a[key],q=b[key];f[key]=p==null||q==null?(p??q):Array.isArray(p)?p.map((v,j)=>mix(v,q[j],k)):mix(p,q,k)}
 const la=look(M,i),lb=look(M,Math.min(i+1,M.frames.length-1));f.look={};for(const s of['R','L'])f.look[s]=la[s]&&lb[s]?la[s].map((v,j)=>mix(v,lb[s][j],k)):la[s]||lb[s];
 return{f,ref:M.ref}}
/* ---------- On all fours, facing us ----------
   Marley.stand({sit, step, stride, look, shut, jaw, wag})
   sit: 0 standing, 1 sitting (the same picture as draw({mood})). step: where she is in the walk, one full cycle per 1.
   stride: 0 standing still to 1 walking. look: -1 to 1, head turned to our left or right. wag: tail angle in degrees. */
function stand({sit=0,step=0,stride=0,look=0,shut=0,jaw=0,brow=.25,wag=0,dip=0}={}){
 const g=RIG,q=clamp(sit,0,1),st=stride*(1-q),T=Math.PI*2,sn=Math.sin(step*T),bob=-Math.abs(Math.cos(step*T))*9*st,sway=sn*7*st,cx=200;
 const drop=mix(52,g.drop,q)+bob+dip,low=mix(64,g.drop+14,q)+bob*.6+dip*1.3+Math.sin(step*T*2+.7)*3*st;
 /* one leg: 0 to .5 in the air and coming forward, .5 to 1 on the ground and sliding back */
 const leg=o=>{const p=((step+o)%1+1)%1,air=p<.5;return{lift:air?Math.sin(p*T)*st:0,fwd:(air?-Math.cos(p*T):Math.cos((p-.5)*T))*st}};
 const bot=mix(690,960,q),X=v=>n1(v+sway/.8),belly=`M${X(90)} ${n1(bot-122)}C${X(99)} ${n1(bot-34)} ${X(180)} ${n1(bot)} ${X(256)} ${n1(bot)}C${X(332)} ${n1(bot)} ${X(413)} ${n1(bot-34)} ${X(422)} ${n1(bot-122)}`;
 const hind=q<.85?[-1,1].map(s=>{const m=leg(s<0?.25:.75),hx=cx+s*mix(66,88,q)+sway*.6,hy=mix(520,600,q),fx=cx+s*(88+m.lift*4),fy=666+m.fwd*7-m.lift*26;
  return arm([hx,hy],[hx+s*16,mix(586,630,q)-m.lift*12],[fx,fy-46],s,[34,24,17])+`<g transform="translate(${n1(fx)} ${n1(fy)}) scale(.86) translate(${n1(-fx)} ${n1(-fy)})">${paw(fx,fy,s,1)}</g>`}).join(''):'';
 const front=[-1,1].map(s=>{const m=leg(s<0?0:.5),sx=cx+s*(g.r-cx)*(1+NEAR.chest)*mix(.9,1,q)+sway,px=mix(cx+s*(60-m.lift*7)+sway*.25,sx-s*g.paw[0],q),py=699+m.fwd*9-m.lift*40,sy=g.sh+18+drop+m.lift*-5;
  const k=1+m.fwd*.05+m.lift*.05,el=[mix(mix(sx,px,.42)+s*(7+m.lift*9),sx-s*20,q),mix(548-m.lift*20,546,q)];
  return{z:m.fwd,s:arm([sx,sy],el,[px,py-54],s,THICK.map((v,i)=>LEG[i]*mix([.98,.95,1][i],1,q)))+`<g transform="translate(${n1(px)} ${n1(py)}) scale(${n1(k*100)/100}) translate(${n1(-px)} ${n1(-py)})">${paw(px,py,s,1)}</g>`}}).sort((a,b)=>a.z-b.z).map(p=>p.s).join('');
 const h=clamp(q*1.5-.35,0,1),haunch=h?[1,-1].map(s=>`<g transform="${s<0?'matrix(-1 0 0 1 512 0) ':''}translate(${n1(mix(62,0,h))} ${n1(mix(20,0,h))}) translate(130 880) scale(${n1(mix(.7,1,h)*100)/100} ${n1(mix(.5,1,h)*100)/100}) translate(-130 -880)" opacity="${n1(clamp(h*4,0,1))}">${LEGS}</g>`).join(''):'';
 const roll=sn*1.6*st+look*4,H=`translate(${n1(sway*1.1+look*15)} ${n1(low)}) rotate(${n1(roll)} 200 ${g.neck}) translate(200 ${g.neck}) scale(${1+NEAR.head}) translate(-200 ${-g.neck})`;
 return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 20 480 688" role="img" aria-label="Marley the dog"><clipPath id="marley-under"><path d="${belly}L560 ${n1(bot-122)}V0H-40V${n1(bot-122)}Z"/></clipPath><ellipse cx="206" cy="${n1(mix(684,691,q))}" rx="${n1(mix(140,178,q))}" ry="${n1(mix(20,17,q))}" fill="#0c1866" opacity=".55"/>
 <g transform="${ART}"><g transform="translate(${n1(mix(6+sway,0,q))} ${n1(mix(-285,0,q))}) rotate(${n1(wag+mix(-14,0,q))} 316 838)"><use href="#marley-tail"/></g></g>${hind}
 <g transform="${ART}"><g clip-path="url(#marley-floor)"><g clip-path="url(#marley-under)"><g transform="translate(${n1(256+sway/.8)} ${n1(390+drop/.8)}) scale(${1+NEAR.chest}) translate(-256 -390)"><use href="#marley-body"/></g></g><path d="${belly}" fill="none" stroke="${INK}" stroke-width="7.5" opacity="${n1(1-q)}"/></g>${q>.9?BELLY:''}${haunch}</g>
 <g transform="${H}"><g transform="${ART}">${face([shut,brow,0,jaw,0,0])}</g></g>${front}</svg>`}
/* pics: a web address for each picture: {body, leg, tail, head, brows}. Call once before drawing; returns a clean-up function. */
export const Marley={draw,at,stand,load:store};
