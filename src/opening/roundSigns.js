/* Marley's hand movements for the end of a round, in the same format as signs.js.
   congrats: CONGRATULATIONS, both hands clasped below the chin and shaken. Made from a video of Jena signing it: see congratsMotion.js.
   niceTry: NICE (a flat hand slides along the other palm, heel to fingertips), then TRY (two fists arc down, forward and up).
   DRAFT: niceTry is posed by hand and has not been checked by a fluent signer. Recorded motion from a video can take its place.
   Units are the signer's: 1 is the width of the shoulders, 0,0 is between them, x to the viewer's right, y down, z away from the viewer. */
import{congratsMotion}from'./congratsMotion.js';
const cl=v=>Math.max(0,Math.min(1,v)),ez=v=>(v=cl(v))*v*(3-2*v),mix=(a,b,t)=>a+(b-a)*t,mixAll=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const SIZE=.56,ROOT=[[.13,.46],[.02,.48],[-.08,.46],[-.16,.41]],BONES=[[.18,.11,.1],[.21,.12,.1],[.19,.11,.09],[.14,.09,.08]];
/* thumb: its three joints and tip. bend: how far each finger joint has turned towards the palm. lean: how far each finger spreads. */
const SHAPES={
 flat:{thumb:[[.13,.1,0],[.2,.22,.01],[.23,.33,.02],[.24,.43,.02]],bend:[.05,.1,.14],lean:[.05,.01,-.04,-.1]},
 fist:{thumb:[[.14,.12,.02],[.23,.25,.05],[.24,.38,.08],[.21,.49,.1]],bend:[1.35,2.95,3.75],lean:[.03,0,-.03,-.06]}};
function joints(shape){const S=SHAPES[shape],P=[[0,0,0],...S.thumb];
 ROOT.forEach((root,i)=>{let p=[...root,0];P.push(p);BONES[i].forEach((l,j)=>{const a=S.bend[j],n=S.lean[i];p=[p[0]+Math.sin(n)*l*Math.cos(a),p[1]+Math.cos(n)*l*Math.cos(a),p[2]+l*Math.sin(a)];P.push(p)})});return P}
const unit=a=>{const l=Math.hypot(...a);return a.map(v=>v/l)};
/* A hand with its wrist at [x,y], its fingers pointing along `to` and its palm facing `palm`. Written for the right hand; left hands are mirrored. */
function pose(side,shape,[x,y],to,palm){const m=side==='L'?-1:1,n=unit(palm),d=to.reduce((s,v,i)=>s+v*n[i],0),v=unit(to.map((a,i)=>a-d*n[i])),u=[v[1]*n[2]-v[2]*n[1],v[2]*n[0]-v[0]*n[2],v[0]*n[1]-v[1]*n[0]];
 return joints(shape).flatMap(([a,b,c])=>[m*(x+(a*u[0]+b*v[0]+c*n[0])*SIZE),y+(a*u[1]+b*v[1]+c*n[1])*SIZE,(a*u[2]+b*v[2]+c*n[2])*SIZE])}
/* fn(t) gives {R, L, head, face}; each hand is {on, joints, elbow, z}, where a lower z is drawn in front */
const clip=(secs,fn)=>({fps:30,ref:{eye:-.7,mouth:-.5},frames:Array.from({length:Math.round(secs*30)+1},(_,i)=>{
 const f=fn(i/30),g={h:f.head||[0,0,0,0,0],b:f.face};
 for(const s of['R','L']){const q=f[s],m=s==='L'?-1:1;g[s]=q.joints;g['a'+s]=q.on;g['e'+s]=[m*q.elbow[0],q.elbow[1]];g['z'+s]=q.z}
 return g})});

export const congrats=congratsMotion;

export const niceTry=clip(3.4,t=>{const on=ez(t/.45),slide=ez((t-.5)/.5),go=ez((t-1.2)/.35),arc=ez((t-1.6)/.55),dip=Math.sin(Math.PI*arc)*.12;
 /* NICE */
 const palmUp=pose('L','flat',[-.32,.56],[.85,.02,-.45],[.05,-.8,-.6]);
 const over=pose('R','flat',[mix(-.18,-.62,slide),mix(.4,.44,slide)],[.8,.05,-.5],[.05,.8,.6]);
 /* TRY */
 const fist=s=>pose(s,'fist',[mix(-.36,-.5,arc),mix(.56,.44,arc)+dip],[.12,mix(-.75,-1,arc),-.5],[mix(.9,.35,arc),.1,mix(-.1,-.9,arc)]);
 return{
  R:{on,z:-6,elbow:mixAll([-.98,.8],[-1,.86],go),joints:mixAll(over,fist('R'),go)},
  L:{on,z:-4,elbow:mixAll([-.98,.86],[-1,.86],go),joints:mixAll(palmUp,fist('L'),go)},
  head:[0,.03*arc,.06*on,0,.4*arc],face:[.2,.75*on,0,.22*on,.5*on,0]}});
