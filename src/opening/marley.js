/* Marley, the Same-Same narrator, in the design kit's look (happy.png), signing from recorded motion.
   Marley.draw({mood:'ready'})                              sitting, front paws on the floor
   Marley.draw({frame: Marley.at(motion, seconds)})          sitting up and signing
   Marley.draw({mood, frame, rise: 0 to 1})                  on the way up to sign, or back down
   Marley.stand({...})                                       on all fours
   All return an SVG string. Marley.load(pictures) puts the pictures of the head, body and tail in the page once, first.
   The arms, hands, mouth, brows and eyelids are drawn fresh for every frame. */

const INK='#1c1f42',EDGE='#54332a',LIGHT='#ffeccb',FUR='#f8d9a8',PAD='#f0a883',PADEDGE='#d98a66',BROWN='#a8703f';
const n1=v=>Math.round(v*10)/10,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),mix=(a,b,t)=>a+(b-a)*t;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>{const l=Math.hypot(...a)||1;return a.map(v=>v/l)};

/* ---------- Pictures, kept once in the page. Their places are in the picture's own pixels; ART brings them to Marley's size. ---------- */
const PICS={body:[297,770,1001,983],tail:[128,1253,324.1,311],head:[133.3,40.6,1362.5,868.1]};
const ART='translate(-110.2 34.9) scale(.376)';
const store=pics=>{const d=document.createElement('div');d.style.cssText='position:absolute;width:0;height:0;overflow:hidden';d.setAttribute('aria-hidden','true');
 d.innerHTML=`<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"><defs>${Object.entries(PICS).map(([k,[x,y,w,h]])=>`<image id="marley-${k}" href="${pics[k]}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="none"/>`).join('')}</defs></svg>`;document.body.prepend(d);return()=>d.remove()};

/* ---------- Face, in the picture's pixels. Values: eyes closed, brows up, brows drawn together, jaw open, smile, lips rounded ---------- */
const MOOD={ready:[0,.25,0,.36,0,0],cheer:[0,.4,0,.46,0,0],alarm:[0,.9,0,.3,0,.5],hurry:[0,.1,.7,.05,0,0],kind:[0,.4,0,.12,0,0]};
const EYES=[[682,366,1],[997,366,-1]],MX=850;
function mouth(jaw,smile,puck){
 const o=clamp((jaw-.02)*2.4,0,1.1),w=1-puck*.3+smile*.05,X=v=>n1(MX+v*w),up=smile*8,B=n1(652+o*112);let s='';
 /* the chin follows the jaw */
 s+=`<path d="M${X(-86)} ${n1(B+20)}Q${X(-50)} ${n1(B+54)} ${X(0)} ${n1(B+54)}Q${X(52)} ${n1(B+54)} ${X(90)} ${n1(B+16)}" fill="none" stroke="${BROWN}" stroke-width="8" stroke-linecap="round" opacity=".8"/>`;
 if(o>.04){const m=n1(mix(646,B,.55)),k=clamp(o*3,0,1);
  s+=`<path d="M${X(-122)} 642L${X(0)} 600L${X(116)} 642C${X(98)} ${m} ${X(58)} ${B} ${X(0)} ${B}C${X(-60)} ${B} ${X(-102)} ${m} ${X(-122)} 642Z" fill="#3b1626" stroke="${INK}" stroke-width="${n1(mix(6,14,k))}" stroke-linejoin="round"/>`;
  if(o>.22){const r=66*w*clamp(.55+o*.5,0,1),b=B-9,h=(B-640)*.74,x=v=>n1(MX-2+v*r);
   s+=`<path d="M${x(-.5)} ${n1(b-h*.16)}C${x(-1.05)} ${n1(b-h*.6)} ${x(-.75)} ${n1(b-h)} ${x(-.4)} ${n1(b-h)}Q${x(-.1)} ${n1(b-h)} ${x(0)} ${n1(b-h*.84)}Q${x(.1)} ${n1(b-h)} ${x(.4)} ${n1(b-h)}C${x(.75)} ${n1(b-h)} ${x(1.05)} ${n1(b-h*.6)} ${x(.5)} ${n1(b-h*.16)}Q${x(0)} ${n1(b+h*.1)} ${x(-.5)} ${n1(b-h*.16)}Z" fill="#ee6f67"/><path d="M${x(0)} ${n1(b-h*.82)}V${n1(b-h*.42)}" stroke="#b23f4b" stroke-width="5" stroke-linecap="round"/><path d="M${x(-.45)} ${n1(b-h*.2)}Q${x(0)} ${n1(b-h*.02)} ${x(.45)} ${n1(b-h*.2)}" fill="none" stroke="#ffb3a8" stroke-width="5" stroke-linecap="round"/>`}}
 /* the smile: always there, narrower when the lips are rounded */
 s+=`<path d="M${X(-198)} ${570-up}C${X(-178)} 622 ${X(-138)} 648 ${X(-98)} 645C${X(-50)} 641 ${X(-12)} 622 ${X(3)} 594C${X(18)} 622 ${X(52)} 641 ${X(96)} 645C${X(136)} 648 ${X(172)} 622 ${X(186)} ${570-up}M${X(3)} 596V556M${X(-212)} ${576-up}Q${X(-200)} ${559-up} ${X(-184)} ${564-up}M${X(172)} ${564-up}Q${X(188)} ${559-up} ${X(200)} ${576-up}" fill="none" stroke="${INK}" stroke-width="13" stroke-linecap="round" stroke-linejoin="round"/>`;
 return s}
const SHUT=.5;/* a relaxed eye reads up to about this on the tracker */
function lids(c){if(c<.1)return'';
 return EYES.map(([x,y,m])=>{const edge=n1(mix(-86,132,Math.min(1,c*1.05))),lash=c>.75?n1(mix(edge,66,(c-.75)*4)):edge;
  return `<g transform="translate(${x} ${y}) scale(${m} 1)"><path d="M-92 17C-62 -36 -42 -74 5 -74C56 -74 82 -30 80 18${c>.93?'C76 56 40 78 -8 76C-48 74 -74 46 -92 17Z':`Q-4 ${edge} -92 17Z`}" fill="#e9bd80"/><path d="M-88 16Q-4 ${lash} 74 18" fill="none" stroke="${INK}" stroke-width="12" stroke-linecap="round"/></g>`}).join('')}
/* The brows always follow the signer, because they carry grammar in ASL. */
function brows(up,knit){return EYES.map(([x,y,m])=>`<path transform="translate(${n1(x+m*(30+knit*20))} ${n1(y-124-up*30+knit*32)}) scale(${m} 1) rotate(${n1(knit*24-up*4)})" d="M-42 10C-34 -14 0 -22 26 -8C36 -2 38 8 34 18C30 4 14 -2 0 0C-16 2 -28 8 -42 10Z" fill="${BROWN}" stroke="${BROWN}" stroke-width="4" stroke-linejoin="round"/>`).join('')}
function face(b){const[shut,up,fur,jaw,smile,puck]=b;
 return `<use href="#marley-head"/>${brows(up,fur)}${lids(clamp((shut-SHUT)/(.95-SHUT)*1.15,0,1))}${mouth(jaw,smile,puck)}`}

/* ---------- Hands: 21 joints each (wrist, thumb, index, middle, ring, little) ---------- */
const FINGERS=[[1,2,3,4],[5,6,7,8],[9,10,11,12],[13,14,15,16],[17,18,19,20]];
/* Her hands between lines, sitting up: how a signer's hands wait, together in front of the tummy with the fingers relaxed. Recorded from video, in the motion files' units. */
const REST={R:[-0.446,0.814,0,-0.341,0.796,-0.036,-0.228,0.84,-0.085,-0.153,0.91,-0.121,-0.089,0.966,-0.157,-0.261,0.778,-0.201,-0.164,0.912,-0.269,-0.12,0.998,-0.289,-0.098,1.065,-0.295,-0.336,0.816,-0.208,-0.223,0.972,-0.28,-0.171,1.062,-0.285,-0.142,1.12,-0.284,-0.404,0.868,-0.208,-0.295,1.018,-0.259,-0.236,1.094,-0.254,-0.196,1.139,-0.245,-0.457,0.924,-0.207,-0.365,1.042,-0.242,-0.312,1.102,-0.241,-0.272,1.137,-0.238],L:[0.456,0.859,0,0.339,0.794,-0.016,0.213,0.814,-0.039,0.125,0.866,-0.053,0.047,0.894,-0.066,0.248,0.845,-0.135,0.105,0.968,-0.187,0.047,1.006,-0.191,0.043,1.011,-0.179,0.306,0.917,-0.14,0.156,1.043,-0.192,0.082,1.065,-0.176,0.082,1.055,-0.152,0.354,0.981,-0.141,0.21,1.094,-0.181,0.131,1.111,-0.158,0.114,1.093,-0.127,0.397,1.034,-0.141,0.274,1.128,-0.172,0.2,1.143,-0.161,0.172,1.126,-0.14]};
const three=h=>Array.from({length:21},(_,i)=>h.slice(i*3,i*3+3));
/* The same joints as a front paw on the floor: four toes forward, thumb tucked behind. x is towards the body, y down. */
const PLANT=[[0,0,0],[8,4,8],[8,8,8],[7,12,8],[6,16,8],...[[17,17],[6,20],[-6,20],[-17,17]].flatMap(([x,y])=>[[x,y,0],[x*1.04,y+8,-6],[x*1.06,y+14,-6],[x*1.06,y+20,-6]])];
const line=(p,w,c)=>`<path d="M${p.map(q=>n1(q[0])+' '+n1(q[1])).join('L')}" fill="none" stroke="${c}" stroke-width="${n1(w)}" stroke-linecap="round" stroke-linejoin="round"/>`;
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
/* A person's hand in Marley's fur: a palm, four fingers and a thumb that bend at every joint, and one soft round pad on the palm, as in the kit. */
const WIDE=[18.5,16.8,17.4,16.6,14.8];/* thumb to little finger */
function hand(P,side,size,see,elbow){
 /* The palm covers the first part of each finger, past the knuckle. */
 P=P.map((p,i)=>i>4&&i%4===1?p.map((v,k)=>mix(v,P[i+1][k],.22)):p);
 const out=6.4,wp=20*size,ac=[P[17][0]-P[5][0],P[17][1]-P[5][1]],al=Math.hypot(...ac)||1,heel=k=>[P[0][0]+ac[0]/al*k*size,P[0][1]+ac[1]/al*k*size],ring=[heel(8),heel(-8),...[1,5,9,13,17].map(i=>P[i])],d='M'+ring.map(q=>n1(q[0])+' '+n1(q[1])).join('L')+'Z';
 const z=l=>l.reduce((s,i)=>s+P[i][2],0)/l.length,far=i=>Math.hypot(P[i][0]-P[0][0],P[i][1]-P[0][1]);
 const parts=FINGERS.map((f,n)=>{const q=f.map(i=>P[i]),k=q[0],w=WIDE[n]*size,root=[mix(k[0],P[0][0],.28),mix(k[1],P[0][1],.28)];
  const d1=Math.hypot(q[1][0]-k[0],q[1][1]-k[1])||1,j=Math.min(1,7/d1),join=n?line([root,k,[mix(k[0],q[1][0],j),mix(k[1],q[1][1],j)]],w,LIGHT):'';
  /* a little shade down the lower side of each finger, and a lighter, slightly narrower core */
  const lit=q.map(p=>[p[0]-w*.07,p[1]-w*.1]);
  return{join,z:z(f.slice(1)),bent:far(f[3])<far(f[n?1:0])*1.08,s:line(q,w+out,EDGE)+line([root,...q],w,FUR)+line([root,...lit],w*.8,LIGHT)}});
 /* no line across the wrist: the hand grows out of the arm */
 const wv=[elbow[0]-P[0][0],elbow[1]-P[0][1]],wl=Math.hypot(...wv)||1,wrist=line([P[0],[P[0][0]+wv[0]/wl*13,P[0][1]+wv[1]/wl*13]],26*size,LIGHT);
 let pad='';const seen=clamp((see[0]-.5)*5,0,1)*clamp(see[6]*4-1,0,1);
 if(seen){const m=[5,9,13,17].reduce((s,i)=>[s[0]+P[i][0]/4,s[1]+P[i][1]/4],[0,0]),c=[mix(m[0],P[0][0],.46),mix(m[1],P[0][1],.46)],ax=[P[0][0]-m[0],P[0][1]-m[1]],L=Math.hypot(...ax)||1,wd=Math.hypot(P[17][0]-P[5][0],P[17][1]-P[5][1]);
  pad=`<ellipse rx="${n1(clamp(L*.27,4,14)*size)}" ry="${n1(clamp(wd*.36,3,14)*size)}" transform="translate(${n1(c[0])} ${n1(c[1])}) rotate(${n1(Math.atan2(ax[1],ax[0])*57.3)})" fill="${PAD}" stroke="${PADEDGE}" stroke-width="1.6" opacity="${n1(seen)}"/>`}
 parts.push({z:z([0,5,9,13,17]),s:`<path d="${d}" fill="${EDGE}" stroke="${EDGE}" stroke-width="${n1(wp+out)}" stroke-linejoin="round"/><path d="${d}" fill="${FUR}" stroke="${FUR}" stroke-width="${n1(wp)}" stroke-linejoin="round"/><path d="${d}" fill="${LIGHT}" stroke="${LIGHT}" stroke-width="${n1(wp*.8)}" stroke-linejoin="round" transform="translate(-1.2 -1.6)"/>`+wrist});
 /* The pad lies over straight fingers' roots and under curled fingertips. */
 const thumb=parts[0],back=parts[5];parts.sort((p,q)=>q.z-p.z);
 /* When the palm faces us, the thumb is always in front of the palm. Curled fingers can still cover the thumb. */
 const facing=see[0]>.3;let rank=parts.indexOf(thumb);if(facing)parts.splice(rank,1);
 /* When the back of the hand faces us, the thumb is behind it. */
 else if(see[0]<-.3&&rank>parts.indexOf(back)){parts.splice(rank,1);parts.splice(parts.indexOf(back),0,thumb)}
 let at=0;parts.forEach((p,i)=>{if(!p.bent)at=i+1});parts.splice(at,0,{s:pad});
 if(facing)parts.splice(Math.max(rank+(rank>=at?1:0),at+1),0,thumb);
 /* A finger behind the hand still grows out of it: no edge of the hand across the knuckle. */
 const joins=parts.slice(0,parts.indexOf(back)).map(p=>p.join||'').join('');
 return parts.map(p=>p===back?p.s+joins:p.s).join('')}

/* A front paw on the floor, like her back paws. It becomes the signing hand as she lifts it. x,y: the middle of its sole. */
const PAW=`<path d="M-33 -14C-36 -38 -18 -50 2 -50C24 -50 37 -36 35 -14C34 -2 26 2 14 2H-14C-26 2 -32 -4 -33 -14Z" fill="${FUR}" stroke="${INK}" stroke-width="5.4" stroke-linejoin="round"/><path d="M-29 -18C-30 -36 -16 -46 1 -46C20 -46 31 -34 30 -18C28 -9 20 -7 1 -7C-18 -7 -27 -9 -29 -18Z" fill="${LIGHT}"/><path d="M-11 0C-14 -9 -13 -17 -9 -23M12 0C15 -9 14 -17 10 -23" fill="none" stroke="${EDGE}" stroke-width="4" stroke-linecap="round"/>`;
const paw=(x,y,k,show=1)=>`<g transform="translate(${n1(x)} ${n1(y)}) scale(${n1(k*100)/100})" opacity="${n1(show)}">${PAW}</g>`;

/* ---------- Arms. RIG says where the body parts sit, so a sign at the signer's chin lands at Marley's chin. ---------- */
const RIG={l:104,r:297,sh:398,eye:172,mouth:270,neck:352,S:200,drop:26,paw:[34,648]};/* drop: how far her shoulders lower when her paws are down; paw: a front paw's place, out from the middle and down */
const NEAR=.04;/* her head comes a little closer when her paws are down */
const THICK=[36,30,20],LEG=[36,28,25];/* shoulder, elbow and wrist: as an arm, and as a front leg */
function limb(a,ra,b,rb){const dx=b[0]-a[0],dy=b[1]-a[1],L=Math.hypot(dx,dy)||1,px=-dy/L,py=dx/L,q=(c,k)=>`${n1(c[0]+px*k)} ${n1(c[1]+py*k)}`;
 return`M${q(a,ra)}A${ra} ${ra} 0 0 1 ${q(a,-ra)}L${q(b,-rb)}A${rb} ${rb} 0 0 1 ${q(b,rb)}Z`}
function arm(a,e,w,s,R){
 const d=limb(a,R[0],e,R[1])+limb(e,R[1],w,R[2]),k=.84,o=[-1,-R[1]*.14],m=p=>[p[0]+o[0],p[1]+o[1]];
 const l=limb(a,R[0]-1,m(e),R[1]*k)+limb(m(e),R[1]*k,m(w),R[2]*k);
 return`<path d="${d}" fill="${EDGE}" stroke="${EDGE}" stroke-width="7" stroke-linejoin="round"/><path d="${d}" fill="${FUR}"/><circle cx="${n1(a[0]-s*12)}" cy="${n1(a[1]-1)}" r="${n1(R[0]-1)}" fill="${LIGHT}"/><path d="${l}" fill="${LIGHT}"/>`}
/* Marley's hand against the signer's: a slightly bigger palm. The middle of the hand stays put. */
const HAND={palm:1.32,finger:1.08};
function reshape(p){const w=p[0],q=p.map((v,i)=>{const B=p[i<5?Math.min(i,2):i-(i-1)%4];return v.map((x,k)=>w[k]+(B[k]-w[k])*HAND.palm+(x-B[k])*HAND.finger)}),d=w.map((_,k)=>p.reduce((n,v,i)=>n+v[k]-q[i][k],0)/21);return q.map(v=>v.map((x,k)=>x+d[k]))}
const MOUTH={x:209,half:118,top:240,under:320};/* where her mouth is, with room for a finger's width and an open jaw */
const UPPER_ARM=110;/* the same in every pose */
function arms(f,ref,u){
 const g=RIG,cx=(g.l+g.r)/2,S=g.S;
 const ys=[[ref?ref.eye:-.7,g.eye],[ref?ref.mouth:-.5,g.mouth],[0,g.sh],[1.2,g.sh+S]];
 const Y=v=>{if(v<ys[0][0])return ys[0][1]+(v-ys[0][0])*S;for(let i=1;i<4;i++)if(v<=ys[i][0]||i===3){const[a,b]=ys[i-1],[c,d]=ys[i];return b+(v-a)/(c-a)*(d-b)}};
 const both=['R','L'].map(side=>{const s=side==='R'?-1:1,sx=s<0?g.l:g.r,rest=reshape(three(REST[side])),ry=rest.reduce((n,p)=>n+p[1]/21,0),drop=g.drop*(1-u),foot=clamp((.12-u)*25+.5,0,1);
  let P=rest.map((p,i)=>{const q=PLANT[i];return[mix(cx+s*(g.paw[0]-q[0]),cx+p[0]*S,u),mix(g.paw[1]+q[1],Y(ry)+(p[1]-ry)*S,u),mix(q[2],p[2]*S,u)]}),el=[mix(sx-s*14,sx+s*40,u),mix(540,g.sh+116,u)],t=0;
  const H0=f&&f[side],H=H0&&reshape(Array.from({length:21},(_,i)=>H0.slice(i*3,i*3+3))).flat();
  if(H&&(t=f['a'+side]*u)>0){let mx=0,my=0;for(let i=0;i<21;i++){mx+=H[i*3]/21;my+=H[i*3+1]/21}
   /* Near the face, line up the fingertips, not the palm, so contact at the chin or forehead stays there. */
   let top=9;let tip=9;for(let i=1;i<21;i++){top=Math.min(top,H0[i*3+1]);tip=Math.min(tip,H[i*3+1])}const near=clamp(top/ref.mouth,0,1);
   /* Her head is wider than a signer's, so a hand held up beside the head goes further out. */
   const wide=1+.42*clamp((.45-my)/.4,0,1)*clamp((Math.abs(mx)-.2)/.5,0,1);
   const ox=cx+mx*S*wide,oy=mix(Y(my),Y(top)+(my-tip)*S,near),E=f['e'+side];
   P=P.map((p,i)=>[mix(p[0],ox+(H[i*3]-mx)*S,t),mix(p[1],oy+(H[i*3+1]-my)*S,t),mix(p[2],H[i*3+2]*S,Math.min(1,t*4))]);
   el=[mix(el[0],sx+(E[0]-s*.5)*S*.8,t),mix(el[1],g.sh+Math.min(E[1]*S*.8,116),t)]}
  return{side,s,sx,drop,foot,P,el,t,H}});
 /* Her hands never cover her mouth. A hand that would is lowered to just under it, and the other hand goes with it: fully when the two touch, half way when they are apart. */
 const over=both.map(({P,t})=>{if(!t)return 0;let d=0;const bottom=Math.max(...P.map(p=>p[1]));for(const p of P)d=Math.max(d,(MOUTH.under-p[1])*clamp((MOUTH.half-Math.abs(p[0]-MOUTH.x))/56,0,1));return d*clamp((bottom-MOUTH.top)/30,0,1)*t});
 const mid=both.map(({P})=>[0,1].map(k=>P.reduce((n,p)=>n+p[k]/21,0))),apart=clamp((Math.hypot(mid[0][0]-mid[1][0],mid[0][1]-mid[1][1])-50)/45,0,1),with_=mix(1,.5,apart);
 const lower=[Math.max(over[0],over[1]*with_),Math.max(over[1],over[0]*with_)];
 return both.map(({side,s,sx,drop,foot,P,el,t,H},n)=>{if(t)P=P.map(p=>[p[0],p[1]+lower[n]*t,p[2]]);
  /* Her upper arm keeps one length: only its direction changes, at rest, on the way up or down, and in every sign. */
  const top=[sx,g.sh+drop],ux=el[0]-top[0],uy=el[1]-top[1],ul=UPPER_ARM/(Math.hypot(ux,uy)||1);el=[top[0]+ux*ul,top[1]+uy*ul];
  return{z:H&&t>0?f['z'+side]||0:0,s:arm(top,el,P[0],s,THICK.map((v,i)=>mix(LEG[i],v,u)))+(foot<1?hand(P,side,1,(f&&f.look&&f.look[side]||[-1,-1,-1,-1,-1,-1,0]).map(v=>mix(-1,v,t)),el):'')+(foot?paw(P[0][0],P[0][1]+48-u*80,1,foot):'')}}).sort((a,b)=>b.z-a.z).map(p=>p.s).join('')}

/* ---------- Public ---------- */
const FLOOR=691,n3=v=>Math.round(v*1e3)/1e3;
const shadow=(rx=172,ry=14)=>`<ellipse cx="198" cy="684" rx="${n1(rx)}" ry="${n1(ry)}" fill="#0c1866" opacity=".45"/>`;
const SVG='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-30 20 480 688" role="img" aria-label="Marley the dog">';
const tail=(a,x=0,y=0)=>`<g transform="${ART}"><g transform="translate(${n1(x)} ${n1(y)}) rotate(${n1(a)} 330 1450)"><use href="#marley-tail"/></g></g>`;
/* lowering her shoulders presses the body down towards the floor, so her back paws stay where they are */
const press=drop=>{const k=1-drop/(FLOOR-RIG.sh);return`translate(0 ${n1(FLOOR*(1-k))}) scale(1 ${n3(k)})`};
const headAt=(x,y,roll,k)=>`translate(${n1(x)} ${n1(y)}) rotate(${n1(roll)} 206 ${RIG.neck}) translate(206 ${RIG.neck}) scale(${n3(k)}) translate(-206 ${-RIG.neck})`;
function draw({mood='ready',frame=null,rise=frame?1:0}={}){
 const g=RIG,f=frame&&frame.f,k=clamp(rise,0,1),u=k*k*(3-2*k),drop=g.drop*(1-u),low=drop*1.1+7*Math.sin(Math.PI*u);let b=MOOD[mood]||MOOD.ready,H=[0,low,0];
 if(f){const[dx,dy,roll,yaw,pitch]=f.h.map(v=>v*u);H=[dx*g.S*.6+yaw*12,low+dy*g.S*.6+pitch*10,roll*57.3];b=b.map((v,i)=>mix(v,f.b[i],u))}
 return `${SVG}${shadow()}<g class="fig ${f?'sign':mood}">${tail(0)}<g transform="${press(drop)}"><g transform="${ART}"><use href="#marley-body"/></g></g><g transform="${headAt(...H,1+NEAR*(1-u))}"><g transform="${ART}">${face(b)}</g></g>${arms(f,frame&&frame.ref,u)}</g></svg>`}
/* The frame of a motion file at a time in seconds, eased between recorded frames. */
function at(M,t){const x=clamp(t*M.fps,0,M.frames.length-1),i=Math.floor(x),k=x-i,a=M.frames[i],b=M.frames[Math.min(i+1,M.frames.length-1)],f={};
 for(const key in a){const p=a[key],q=b[key];f[key]=p==null||q==null?(p??q):Array.isArray(p)?p.map((v,j)=>mix(v,q[j],k)):mix(p,q,k)}
 const la=look(M,i),lb=look(M,Math.min(i+1,M.frames.length-1));f.look={};for(const s of['R','L'])f.look[s]=la[s]&&lb[s]?la[s].map((v,j)=>mix(v,lb[s][j],k)):la[s]||lb[s];
 return{f,ref:M.ref}}
/* ---------- On all fours, facing us ----------
   Marley.stand({sit, step, stride, look, shut, jaw, wag})
   sit: 0 standing, 1 sitting (the same picture as draw({mood})). step: where she is in the walk, one full cycle per 1.
   stride: 0 standing still to 1 walking. look: -1 to 1, head turned to our left or right. wag: tail angle in degrees. */
function stand({sit=0,step=0,stride=0,look=0,shut=0,jaw=MOOD.ready[3],brow=.25,wag=0,dip=0}={}){
 const g=RIG,q=clamp(sit,0,1),st=stride*(1-q),T=Math.PI*2,sn=Math.sin(step*T),bob=-Math.abs(Math.cos(step*T))*9*st,sway=sn*7*st,cx=200;
 const drop=g.drop+bob+dip,low=g.drop*1.1+bob*.6+dip*1.3+Math.sin(step*T*2+.7)*3*st;
 /* one leg: 0 to .5 in the air and coming forward, .5 to 1 on the ground and sliding back */
 const leg=o=>{const p=((step+o)%1+1)%1,air=p<.5;return{lift:air?Math.sin(p*T)*st:0,fwd:(air?-Math.cos(p*T):Math.cos((p-.5)*T))*st}};
 /* her chest and tummy while standing; the clip opens out to the whole sitting body as she sits */
 const e=clamp(q*1.25,0,1),bot=mix(590,740,e),wx=v=>n1(cx+v*mix(1,2.3,e)),under=`C${wx(-118)} ${n1(bot-70)} ${wx(-80)} ${n1(bot)} ${wx(0)} ${n1(bot)}C${wx(80)} ${n1(bot)} ${wx(118)} ${n1(bot-70)} ${wx(107)} 420`,belly=`M${wx(-105)} 420${under}`;
 const hind=q<.8?[-1,1].map(s=>{const m=leg(s<0?.25:.75),hx=cx+s*mix(66,95,q)+sway*.6,fx=cx+s*(84+m.lift*4),fy=674+m.fwd*7-m.lift*26;
  return arm([hx,mix(530,590,q)],[hx+s*10,mix(590,630,q)-m.lift*12],[fx,fy-34],-s,[36,27,22])+paw(fx,fy,.9)}).join(''):'';
 const front=[-1,1].map(s=>{const m=leg(s<0?0:.5),sx=mix(cx+s*84,s<0?g.l:g.r,q)+sway,px=cx+s*mix(50-m.lift*7,g.paw[0],q)+sway*.25+mix(0,.5,q),py=mix(700,g.paw[1]+48,q)+m.fwd*9-m.lift*40,sy=g.sh+drop+m.lift*-5;
  const k=1+m.fwd*.05+m.lift*.05,top=[sx,sy],aim=[mix(mix(sx,px,.42)+s*(7+m.lift*9),sx-s*14,q),540-m.lift*20*(1-q)],ux=aim[0]-top[0],uy=aim[1]-top[1],ul=UPPER_ARM/(Math.hypot(ux,uy)||1);
  return{z:m.fwd,s:arm(top,[top[0]+ux*ul,top[1]+uy*ul],[px,py-48],s,LEG)+paw(px,py,k)}}).sort((a,b)=>a.z-b.z).map(p=>p.s).join('');
 return `${SVG}<clipPath id="marley-under"><path d="${belly}V0H-300V420Z"/></clipPath>${shadow(mix(140,172,q),mix(18,14,q))}${tail(wag,mix(250,0,q)+sway,mix(-190,0,q))}${hind}<g transform="translate(${n1(sway)} 0) ${press(drop)}"><g${e<1?' clip-path="url(#marley-under)"':''}><g transform="${ART}"><use href="#marley-body"/></g></g><path d="${belly}" fill="none" stroke="${INK}" stroke-width="5.6" opacity="${n1(1-clamp(q*5,0,1))}"/></g><g transform="${headAt(sway*1.1+look*15,low,sn*1.6*st+look*5,1+NEAR)}"><g transform="${ART}">${face([shut,brow,0,jaw,0,0])}</g></g>${front}</svg>`}
/* pics: a web address for each picture: {body, tail, head}. Call once before drawing; returns a clean-up function. */
export const Marley={draw,at,stand,load:store};
