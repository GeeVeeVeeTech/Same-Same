/* Just Marley, with nothing behind her, signing one line: she sits up, signs, sits back down, then onDone is called.
     const scene = lineScene(element, {pics, motion: LINES.good.motion, onDone(){ ... }});
     scene.stop();
   She fills the element's height or width, whichever is smaller, and sits on its bottom edge. */
import{Marley}from'./marley.js';
const cl=v=>Math.max(0,Math.min(1,v)),SIT=.3,RISE=.75,LOWER=.85,END=.3;/* seconds: before she gets up, getting up, getting down, before onDone */
export function lineScene(root,{pics,motion,onDone=()=>{}}){
const length=(motion.frames.length-1)/motion.fps,up=SIT+RISE,down=up+length,calm=matchMedia('(prefers-reduced-motion:reduce)').matches,TOTAL=calm?down:down+LOWER+END,unload=Marley.load(pics);
const dog=document.createElement('div');dog.style.cssText='position:absolute;inset:0';root.append(dog);
let t=calm?up:0,last=0,raf=0,over=false;
const render=()=>{const rise=t<up?cl((t-SIT)/RISE):1-cl((t-down)/LOWER),b=t%3.4,shut=b>3.2?1-Math.abs(b-3.3)/.1:0,g=Marley.at(motion,cl((t-up)/length)*length);
 g.f.b=[Math.max(g.f.b[0],shut),...g.f.b.slice(1)];
 dog.innerHTML=Marley.draw({mood:'ready',frame:g,rise}).replace('<svg','<svg width="100%" height="100%" preserveAspectRatio="xMidYMax meet" style="display:block;overflow:visible"').replace(/<ellipse[^>]*\/>/,'')};/* the first ellipse is her floor shadow */
const tick=n=>{t+=Math.min(.05,(n-last)/1e3||0);last=n;render();if(t<TOTAL)raf=requestAnimationFrame(tick);else if(!over){over=true;onDone()}};
raf=requestAnimationFrame(tick);
return{stop(){over=true;cancelAnimationFrame(raf);unload();dog.remove()},TOTAL}}
