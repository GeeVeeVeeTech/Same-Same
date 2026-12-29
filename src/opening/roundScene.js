/* The end of a round: Marley is sitting on her hill, up close. She sits up and signs "Congratulations" or "Nice try", then calls onDone.
     const scene = roundScene(element, {pics, say: 'congrats' or 'niceTry', onDone(){ ...show the results... }, top, bottom});
     scene.stop();
   A tap skips to the results. top and bottom: space to leave for a notch or home bar, in pixels. Uses the opening's styles (CSS in scene.js). */
import{Hill}from'./hill.js';
import{Marley}from'./marley.js';
import{congrats,niceTry}from'./roundSigns.js';
const cl=v=>Math.max(0,Math.min(1,v)),SIGNS={congrats:[congrats,'Congratulations!'],niceTry:[niceTry,'Nice try!']};
const SIT=.35,RISE=.65,HOLD=.7;/* seconds before she gets up, getting up, and holding the last pose */
const HEAD=205,TALL=621;/* as in the opening. She is a little bigger here, because these signs stay close to her: she fills 80 to 90% of a phone's width */
export function roundScene(root,{pics,say,onDone=()=>{},top=0,bottom=0}){
const[motion,words]=SIGNS[say],length=(motion.frames.length-1)/motion.fps,TOTAL=SIT+RISE+length+HOLD;
root.classList.add('mo');
root.innerHTML='<canvas></canvas><div class="mo-dog"></div><div class="mo-front"></div><p class="mo-cap" aria-live="polite"></p>';
const[cv,dog,front,cap]=root.children,calm=matchMedia('(prefers-reduced-motion:reduce)').matches,unload=Marley.load(pics);
let W=0,k=1,end=1,base=858,t=calm?SIT+RISE:0,last=0,raf=0,over=false;
const size=()=>{const w=root.clientWidth,h=root.clientHeight;if(!w||!h)return;k=h/900;W=w/k;
 end=Math.min(1.45,W/460);const head=Math.max(HEAD,top/k+145);base=head+TALL*end;const most=900-bottom/k-46;if(end<1.05&&base>most){end=(most-head)/TALL;base=most}
 const d=Math.min(2,window.devicePixelRatio||1);cv.width=w*d;cv.height=h*d;const c=cv.getContext('2d');c.setTransform(k*d,0,0,k*d,w/2*d,0);Hill.paint(c,W);front.innerHTML=Hill.front(W);
 cap.style.cssText=`bottom:${bottom+Math.max(14,20*k)}px;font-size:${Math.max(22,Math.min(46*k,w*.082))}px`;render()};
function render(){if(!W)return;const s=t-SIT-RISE,g=Marley.at(motion,Math.max(0,s)),b=t%3.4,shut=b>3.2?1-Math.abs(b-3.3)/.1:0;
 g.f.b=[Math.max(g.f.b[0],shut),...g.f.b.slice(1)];
 const q=Hill.track(1,end,base),svg=t<SIT?Marley.stand({sit:1,shut,wag:Math.sin(t*16)*7}):Marley.draw({mood:'ready',frame:g,rise:cl((t-SIT)/RISE)});
 dog.innerHTML=svg.replace('#0c1866','#3a2216');
 dog.style.transform=`translate(${root.clientWidth/2+q.x*k}px,${q.y*k}px) scale(${q.s*k}) translate(-230px,-670px)`;
 if(s>=0&&!cap.textContent)cap.textContent=words;cap.classList.toggle('on',s>=0)}
const done=()=>{if(over)return;over=true;cancelAnimationFrame(raf);onDone()};
const tick=n=>{const d=Math.min(.05,(n-last)/1e3||0);last=n;t+=d;render();if(t>=TOTAL)done();else raf=requestAnimationFrame(tick)};
root.addEventListener('click',done);
const seen=new ResizeObserver(size);seen.observe(root);raf=requestAnimationFrame(tick);
return{stop(){over=true;cancelAnimationFrame(raf);seen.disconnect();root.removeEventListener('click',done);unload();root.innerHTML=''},
 seek(s){cancelAnimationFrame(raf);t=s;render()},TOTAL}}
