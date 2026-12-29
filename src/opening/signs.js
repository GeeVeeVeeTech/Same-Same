/* Marley's hand movements for the opening, posed by hand in the same format as the motion files that track.js records from video.
   hello: an open-hand wave.
   ready: READY (crossed-finger R hands sweep apart), then PLAY (Y hands twist), with the raised brows of a yes/no question.
   Then an invitation: arms open, palms up. She holds it until Play is pressed or she asks again.
   DRAFT: "ready" has not been checked by a fluent signer. To replace it with recorded signing, use the motion file of a video
   of someone signing the line: it has the same shape as `ready` in `question` and can be passed in its place.
   Units are the signer's: 1 is the width of the shoulders, 0,0 is between them, x to the viewer's right, y down. */
const cl=v=>Math.max(0,Math.min(1,v)),ez=v=>(v=cl(v))*v*(3-2*v),mix=(a,b,t)=>a+(b-a)*t;
const SIZE=.56,CURL=[1.35,2.95,3.75];
/* a hand flat on its palm: x to the thumb side, y along the fingers, then how each finger is bent and spread */
const ROOT=[[.13,.46],[.02,.48],[-.08,.46],[-.16,.41]],BONES=[[.18,.11,.1],[.21,.12,.1],[.19,.11,.09],[.14,.09,.08]];
const SHAPES={
 open:{thumb:[[.13,.1,0],[.24,.2,.01],[.32,.29,.02],[.39,.37,.02]],f:[[.2,0],[.04,0],[-.12,0],[-.32,0]]},
 r:{thumb:[[.12,.12,.04],[.13,.27,.09],[.04,.35,.14],[-.06,.37,.15]],f:[[-.42,0,0],[.5,0,-.05],[-.04,1],[-.1,1]]},
 y:{thumb:[[.14,.1,0],[.28,.19,0],[.41,.26,0],[.53,.32,0]],f:[[.03,1],[0,1],[-.04,1],[-.42,0]]}};
function flat(shape){const S=SHAPES[shape],P=[[0,0,0],...S.thumb];
 S.f.forEach(([lean,curl,lift=0],i)=>{let p=[...ROOT[i],0];P.push(p);BONES[i].forEach((l,j)=>{const a=curl?CURL[j]:.06*(j+1);p=[p[0]+Math.sin(lean)*l*Math.cos(a),p[1]+Math.cos(lean)*l*Math.cos(a),p[2]+l*Math.sin(a)+lift];P.push(p)})});return P}
/* turn: 0 palm to the viewer, 90 palms facing each other, 180 palm to herself. tilt: fingers leaning out to the side. Left hands are mirrored. */
function pose(side,shape,x,y,turn,tilt){const t=turn/57.3,r=-tilt/57.3,m=side==='L'?-1:1,out=[];
 for(const[u,v,n]of flat(shape)){const X=(u*Math.cos(t)+n*Math.sin(t))*SIZE,Y=-v*SIZE,Z=(u*Math.sin(t)-n*Math.cos(t))*SIZE;
  out.push(m*(x+X*Math.cos(r)-Y*Math.sin(r)),y+X*Math.sin(r)+Y*Math.cos(r),Z)}return out}
/* The invitation: elbows out from her sides, and the hand lies open with its palm up and turned a little to the viewer, fingers out to the side. */
const unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
function offer(side,lift=0){const m=side==='L'?-1:1,n=unit([-.12,-.72,-.69]),a=[-.54,-.34-lift,-.76],d=a.reduce((s,v,i)=>s+v*n[i],0),v=unit(a.map((x,i)=>x-d*n[i])),u=[v[1]*n[2]-v[2]*n[1],v[2]*n[0]-v[0]*n[2],v[0]*n[1]-v[1]*n[0]];
 return flat('open').flatMap(([x,y,z])=>[m*(-.83+(x*u[0]+y*v[0]+z*n[0])*SIZE),.47-lift*.4+(x*u[1]+y*v[1]+z*n[1])*SIZE,(x*u[2]+y*v[2]+z*n[2])*SIZE])}
const ELBOW=[-.8,.72];
const clip=(secs,fn)=>({fps:30,ref:{eye:-.7,mouth:-.5},frames:Array.from({length:Math.round(secs*30)+1},(_,i)=>{
 const f=fn(i/30),g={h:f.head||[0,0,0,0,0],b:f.face};
 for(const s of['R','L']){const q=f[s];const h=q?.hand&&pose(s,...q.hand),o=q?.open?offer(s,q.lift):null;g[s]=h&&o?h.map((v,i)=>mix(v,o[i],q.open)):h||o;g['a'+s]=q?q.on:0;const m=s==='L'?-1:1,e=q?.elbow||[-.85,.85];g['e'+s]=[m*e[0],e[1]];g['z'+s]=q?-4:0}
 return g})});
export const hello=clip(2.5,t=>{const on=ez(t/.45)*ez((2.5-t)/.5),w=Math.sin((t-.4)*Math.PI*2*1.75)*cl((t-.3)*4)*cl((2.15-t)*4);
 return{R:{on,hand:['open',-.6-w*.05,.02,8,8+w*22],elbow:[-.98,.72]},head:[0,0,-.07*on+w*.012,0,0],face:[.2,.45*on,0,.4*on,0,0]}});
/* again: she already has her arms open, so she starts from there */
const ask=again=>clip(3.5,t=>{const from=again?1-ez(t/.5):0,on=again?1:ez(t/.5),open=Math.max(from,ez((t-2.85)/.6)),apart=ez((t-.6)/.5),toY=t>1.42,go=ez((t-1.2)/.35),shake=Math.sin((t-1.6)*Math.PI*2*2)*cl((t-1.5)*5)*cl((2.85-t)*4);
 const x=mix(mix(-.17,-.56,apart),-.44,go),y=mix(.42,.36,go),turn=mix(12,140+shake*42,go),tilt=mix(mix(-4,10,apart),-22+shake*6,go);
 const hand=[toY?'y':'r',x,y,turn,tilt],e=[mix(-.86,-.98,Math.max(apart,go)),.86],q={on,hand,open,elbow:e.map((v,i)=>mix(v,ELBOW[i],open))};
 return{R:q,L:q,head:[0,.03*on,.05*Math.max(from,ez((t-1.3)/.5)),0,.7*on*(1-open)],face:[.2,mix(.95*on,.8,open),0,mix((.1+.16*Math.abs(Math.sin(t*5)))*on,.3,open),0,0]}});
/* arms open, with a small welcoming lift that comes round every 1.8 seconds */
const invite=clip(1.8,t=>{const lift=.07*(1-Math.cos(t/1.8*Math.PI*2)),q={on:1,open:1,lift,elbow:ELBOW};
 return{R:q,L:q,head:[0,.03,.05,0,0],face:[.2,.8,0,.3,0,0]}});
/* The question: first time, asked again, and the pose she holds in between. */
export const question={ready:ask(false),again:ask(true),invite};
/* paws hanging, still sitting up */
export const paws=clip(.1,()=>({face:[.2,.3,0,0,0,0]}));
