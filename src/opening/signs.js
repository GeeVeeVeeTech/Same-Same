/* Marley's hand movements for the opening, in the same format as the motion files that track.js records from video.
   hello: an open-hand wave.
   ready: READY, then PLAY, recorded from a video of Jena signing it (readyMotion.js), with the raised brows of a yes/no question.
   It ends with an invitation: arms open, palms up. She holds it until Let’s go! is pressed or she asks again.
   Units are the signer's: 1 is the width of the shoulders, 0,0 is between them, x to the viewer's right, y down. */
import{readyMotion,readyAgain}from'./readyMotion.js';
const cl=v=>Math.max(0,Math.min(1,v)),ez=v=>(v=cl(v))*v*(3-2*v);
const SIZE=.56,CURL=[1.35,2.95,3.75];
/* a hand flat on its palm: x to the thumb side, y along the fingers, then how each finger is bent and spread */
const ROOT=[[.13,.46],[.02,.48],[-.08,.46],[-.16,.41]],BONES=[[.18,.11,.1],[.21,.12,.1],[.19,.11,.09],[.14,.09,.08]];
const SHAPES={
 open:{thumb:[[.13,.1,0],[.24,.2,.01],[.32,.29,.02],[.39,.37,.02]],f:[[.2,0],[.04,0],[-.12,0],[-.32,0]]}};
function flat(shape){const S=SHAPES[shape],P=[[0,0,0],...S.thumb];
 S.f.forEach(([lean,curl,lift=0],i)=>{let p=[...ROOT[i],0];P.push(p);BONES[i].forEach((l,j)=>{const a=curl?CURL[j]:.06*(j+1);p=[p[0]+Math.sin(lean)*l*Math.cos(a),p[1]+Math.cos(lean)*l*Math.cos(a),p[2]+l*Math.sin(a)+lift];P.push(p)})});return P}
/* turn: 0 palm to the viewer, 90 palms facing each other, 180 palm to herself. tilt: fingers leaning out to the side. Left hands are mirrored. */
function pose(side,shape,x,y,turn,tilt){const t=turn/57.3,r=-tilt/57.3,m=side==='L'?-1:1,out=[];
 for(const[u,v,n]of flat(shape)){const X=(u*Math.cos(t)+n*Math.sin(t))*SIZE,Y=-v*SIZE,Z=(u*Math.sin(t)-n*Math.cos(t))*SIZE;
  out.push(m*(x+X*Math.cos(r)-Y*Math.sin(r)),y+X*Math.sin(r)+Y*Math.cos(r),Z)}return out}
const clip=(secs,fn)=>({fps:30,ref:{eye:-.7,mouth:-.5},frames:Array.from({length:Math.round(secs*30)+1},(_,i)=>{
 const f=fn(i/30),g={h:f.head||[0,0,0,0,0],b:f.face};
 for(const s of['R','L']){const q=f[s];g[s]=q?.hand?pose(s,...q.hand):undefined;g['a'+s]=q?q.on:0;const m=s==='L'?-1:1,e=q?.elbow||[-.85,.85];g['e'+s]=[m*e[0],e[1]];g['z'+s]=q?-4:0}
 return g})});
export const hello=clip(2.5,t=>{const on=ez(t/.45)*ez((2.5-t)/.5),w=Math.sin((t-.4)*Math.PI*2*1.75)*cl((t-.3)*4)*cl((2.15-t)*4);
 return{R:{on,hand:['open',-.6-w*.05,.02,8,8+w*22],elbow:[-.98,.72]},head:[0,0,-.07*on+w*.012,0,0],face:[.2,.45*on,0,.4*on,0,0]}});
/* "Ready to play?" as Jena signs it, ending with her arms open. again: she already has her arms open, so she starts from there. */
const ask=again=>({fps:30,ref:readyMotion.ref,frames:again?[...readyAgain.frames,...readyMotion.frames.slice(readyAgain.join)]:readyMotion.frames});
/* arms open, with a small welcoming lift that comes round every 1.8 seconds */
const held=readyMotion.frames[readyMotion.frames.length-1];
const invite={fps:30,ref:readyMotion.ref,frames:Array.from({length:55},(_,i)=>{const lift=.014*(1-Math.cos(i/54*Math.PI*2)),up=h=>h.map((v,k)=>k%3===1?v-lift:v);return{...held,R:up(held.R),L:up(held.L)}})};
/* The question: first time, asked again, and the pose she holds in between. */
export const question={ready:ask(false),again:ask(true),invite};
/* paws hanging, still sitting up */
export const paws=clip(.1,()=>({face:[.2,.3,0,0,0,0]}));
