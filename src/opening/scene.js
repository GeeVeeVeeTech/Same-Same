/* Marley's opening scene: she walks down her hill to us, sits, sits up pretty, waves hello, puts her paws down,
   and signs "Ready to play?" under a raised Let’s go! button, then opens her arms to invite us in. She asks again every few seconds until it is pressed.
     const scene = openingScene(element, {pics, onPlay(){ ...open the main menu... }, top, bottom});
     scene.stop();
   With paused: true she waits at the top of the hill until scene.start().
   A tap anywhere before the button is there skips to it. top and bottom: space to leave for a notch or home bar, in pixels. */
import{FONTS}from'./fonts.js';
import{Hill}from'./hill.js';
import{Marley}from'./marley.js';
import{BONE}from'./bone.js';
import{hello,paws,question}from'./signs.js';
const cl=v=>Math.max(0,Math.min(1,v)),ez=v=>(v=cl(v))*v*(3-2*v),length=m=>(m.frames.length-1)/m.fps;
/* the order of the scene, in seconds */
const PLAN=[['look',.9],['up',.5],['walk',5.2],['settle',.18],['sit',.62],['hold',.45],['rise',.75],['breath',.15],['hello',length(hello)],['down',.7],['ready',length(question.ready)]];
const REST=3.6,STEPS=5.5,begins=n=>{let s=0;for(const[p,d]of PLAN){if(p===n)return s;s+=d}return s},TOTAL=begins('end');
const HEAD=205,TALL=642;/* the top of her head on a screen 900 high, and how tall she is at size 1, sitting up */
export function openingScene(root,{pics,onPlay=()=>{},top=0,bottom=0,paused=false}){
root.classList.add('mo');
root.innerHTML=`<canvas></canvas><div class="mo-dust"></div><div class="mo-dog"></div><div class="mo-front"></div><p class="mo-cap" aria-live="polite"></p><button class="mo-play" type="button" hidden><span><img alt="" src="${BONE.left}"><img alt="" src="${BONE.middle}"><img alt="" src="${BONE.right}"><b>Let&rsquo;s go!</b></span></button>`;
const[cv,dust,dog,front,cap,play]=root.children,calm=matchMedia('(prefers-reduced-motion:reduce)'),unload=Marley.load(pics);
let W=0,k=1,end=1,base=858,head=HEAD,t=calm.matches?begins('breath'):0,last=0,raf=0,foot=0,over=false;
const size=()=>{const w=root.clientWidth,h=root.clientHeight;if(!w||!h)return;k=h/900;W=w/k;
 /* one size for signing and resting: her open arms stop 3 to 5% from the edges of a phone screen; on a wide screen, as close as leaves her head and hands in view */
 end=Math.min(1.45,W/576);head=Math.max(HEAD,top/k+145);base=head+TALL*end;const most=900-bottom/k-46;if(end<1.05&&base>most){end=(most-head)/TALL;base=most}
 const d=Math.min(2,window.devicePixelRatio||1);cv.width=w*d;cv.height=h*d;const c=cv.getContext('2d');c.setTransform(k*d,0,0,k*d,w/2*d,0);Hill.paint(c,W);front.innerHTML=Hill.front(W);
 const room=head-top/k,b=Math.min(98,room*.52);play.style.cssText=`top:${(top/k+(room-b)*.46)*k}px;height:${b*k}px;font-size:${b*.36*k}px`;
 cap.style.cssText=`bottom:${bottom+Math.max(14,20*k)}px;font-size:${Math.max(22,Math.min(46*k,root.clientWidth*.082))}px`;render()};
const at=()=>{let u=t;for(const[n,d]of PLAN){if(u<d)return[n,u/d,u];u-=d}u%=REST+length(question.again);return u<REST?['invite',u/REST,u]:['again',(u-REST)/length(question.again),u-REST]};
const blink=()=>{const b=t%3.4;return b>3.2?1-Math.abs(b-3.3)/.1:0};
const puff=(x,y,s)=>{if(calm.matches)return;const e=document.createElement('i');e.style.cssText=`left:${root.clientWidth/2+x*k}px;top:${y*k}px;width:${74*s*k}px;height:${30*s*k}px`;e.onanimationend=()=>e.remove();dust.append(e)};
function render(){
 if(!W)return;const[ph,f,sec]=at();let p=1,o={sit:1,shut:blink()},svg='';
 if(ph==='look'){p=0;o.look=.95*(1-ez((f-.45)/.4));o.wag=Math.sin(sec*9)*4;o.shut=f>.52&&f<.7?1:0}
 else if(ph==='up'){p=0;o.sit=1-ez(f);o.wag=Math.sin(sec*16)*9;o.jaw=.36-.06*ez(f)}
 else if(ph==='walk'){/* a short start and stop, steady in between */
  const a=.09,v=1/(1-a);p=f<a?f*f/(2*a)*v:f>1-a?1-(1-f)*(1-f)/(2*a)*v:(f-a/2)*v;
  o={...o,sit:0,step:p*STEPS+.02,stride:Math.min(1,f*9,(1-f)*9),jaw:.3+.07*Math.sin(sec*11),wag:Math.sin(sec*13)*11,brow:.4};
  const n=Math.floor(o.step*2);if(n!==foot){foot=n;const q=Hill.track(p,end,base);puff(q.x+(n%2?-62:62)*q.s,q.y,q.s)}}
 else if(ph==='settle')o={...o,sit:0,jaw:.3,dip:-8*Math.sin(f*Math.PI),wag:Math.sin(sec*13)*8};
 else if(ph==='sit'){const e=ez(f);o={...o,sit:e,jaw:.3+.06*e,dip:Math.sin(Math.PI*cl((f-.55)/.45))*11,wag:Math.sin(sec*12)*6*(1-f)}}
 else if(ph!=='hold'){const m={hello,...question}[ph]||paws,g=Marley.at(m,m===paws?0:m===question.invite?sec%length(m):sec);
  if(m!==question.ready&&m!==question.again)g.f.b=[Math.max(g.f.b[0],blink()),...g.f.b.slice(1)];
  if(m===paws&&ph!=='rise')g.f.h=[0,Math.sin(t*2.2)*.012,Math.sin(t*1.1)*.015,0,0];
  svg=Marley.draw({mood:'ready',frame:g,rise:ph==='rise'?f:1})}
 const q=Hill.track(p,end,base);dog.innerHTML=(svg||Marley.stand(o)).replace('#0c1866','#3a2216');
 dog.style.transform=`translate(${root.clientWidth/2+q.x*k}px,${q.y*k}px) scale(${q.s*k}) translate(-230px,-670px)`;
 const words=ph==='hello'?'Hello!':ph==='ready'||ph==='again'||ph==='invite'?'Ready to play?':'';if(words&&cap.textContent!==words)cap.textContent=words;cap.classList.toggle('on',!!words);
 if(play.hidden!==(t<begins('ready')))play.hidden=!play.hidden;root.dataset.phase=ph}
const tick=n=>{const d=Math.min(.05,(n-last)/1e3||0);last=n;if(!paused)t+=d;render();raf=requestAnimationFrame(tick)};
const skip=e=>{if(!paused&&play.hidden&&!play.contains(e.target))t=begins('ready')};
root.addEventListener('click',skip);
play.addEventListener('click',()=>{if(over)return;over=true;play.classList.add('down');setTimeout(onPlay,170)});
const seen=new ResizeObserver(size);seen.observe(root);raf=requestAnimationFrame(tick);
return{start(){paused=false},
 stop(){cancelAnimationFrame(raf);seen.disconnect();root.removeEventListener('click',skip);unload();root.innerHTML=''},
 seek(s){cancelAnimationFrame(raf);t=typeof s==='string'?begins(s):s;render()},begins,TOTAL}}
export const CSS=FONTS+`
.mo{position:absolute;inset:0;overflow:hidden;background:#8fbfdc;color:#14161f;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-user-select:none;user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.mo canvas,.mo-front,.mo-front svg,.mo-dust{position:absolute;inset:0;width:100%;height:100%}
.mo-front,.mo-dust{pointer-events:none}
.mo-dog{position:absolute;left:0;top:0;width:480px;height:688px;transform-origin:0 0}
.mo-dog svg{display:block;width:480px;height:688px;overflow:visible}
.mo-dust i{position:absolute;transform:translate(-50%,-30%);border-radius:50%;background:#e6cba0;opacity:0;animation:mo-puff .6s ease-out}
.mo-cap{font-family:"Marley Nunito",system-ui,sans-serif;position:absolute;left:0;right:0;margin:0 auto;width:max-content;max-width:calc(100% - 32px);box-sizing:border-box;background:#fff;color:#14161f;font-weight:700;line-height:1.1;text-align:center;border-radius:.6em;padding:.3em .7em;opacity:0;transform:translateY(12px);transition:opacity .2s,transform .2s}
.mo-cap.on{opacity:1;transform:none}
.mo-play{position:absolute;left:0;right:0;margin:0 auto;width:min(82%,9.4em);min-height:52px;padding:0;border:0;background:none;color:#12162b;font-family:"Marley Baloo 2",system-ui,sans-serif;font-weight:800;line-height:1;cursor:pointer;animation:mo-pop .5s cubic-bezier(.3,1.7,.5,1) both}
.mo-play[hidden]{display:none}
.mo-play span{position:absolute;inset:0;display:flex;transition:transform .09s}
.mo-play img{display:block;height:100%;width:auto;flex:none;aspect-ratio:147/240}
.mo-play img:nth-child(2){flex:1;width:0;min-width:0;aspect-ratio:auto;margin:0 -2px;object-fit:fill}
.mo-play b{position:absolute;inset:0;display:grid;place-items:center;font-weight:inherit}
.mo-play:active span,.mo-play.down span{transform:translateY(.12em) scale(.98)}
.mo-play:focus-visible{outline:4px solid #fff;outline-offset:4px;border-radius:.8em}
.mo .sway{transform-box:fill-box;transform-origin:50% 100%;animation:mo-sway 4.4s ease-in-out infinite alternate}
@keyframes mo-sway{from{transform:skewX(-2.5deg)}to{transform:skewX(3.5deg)}}
@keyframes mo-puff{0%{opacity:.75;transform:translate(-50%,-30%) scale(.3)}100%{opacity:0;transform:translate(-50%,-30%) scale(1.25,1.5)}}
@keyframes mo-pop{from{opacity:0;transform:translateY(20px) scale(.6)}to{opacity:1;transform:none}}
@media(prefers-reduced-motion:reduce){.mo .sway,.mo-dust i,.mo-play{animation:none}}
`;
