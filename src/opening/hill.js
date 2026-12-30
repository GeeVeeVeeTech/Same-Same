/* Marley's hill, painted once on a canvas. World units: the screen is always 900 tall, x = 0 is the middle.
   Hill.track(p, end) says where Marley's feet are and how big she is, p from 0 (hilltop) to 1 (close to us).
   end is her size when she arrives, base how far down the screen her feet are then. */
export const Hill=(()=>{
const TOP=.235,mix=(a,b,k)=>a+(b-a)*k;
const track=(p,end,base=858)=>{const s=1/((1-p)/TOP+p/end),k=(s-TOP)/(end-TOP);
 return{s,x:Math.sin(Math.min(1,p*1.12)*Math.PI)*34*(1-p*.5)+Math.sin(p*Math.PI*2)*14,y:424+(base-424)*Math.pow(k,.62)}};
let seed=7;const R=()=>{seed=seed*16807%2147483647;return seed/2147483647},r=(a,b)=>a+(b-a)*R(),pick=a=>a[R()*a.length|0];
/* height of the hill's outline at x */
const ridge=x=>{const a=Math.abs(x+8),w=x<0?1:.92;return 426+(a<120?a*a*.0006:8.6+330*(1-Math.exp(-Math.pow((a-120)/(270*w),1.35))))+Math.sin(x*.045)*3+Math.sin(x*.11)*1.5};
function paint(c,W){
 seed=7;const X0=-W/2-20,X1=W/2+20;
 const area=(f,col,to=900,step=6)=>{c.beginPath();c.moveTo(X0,to);for(let x=X0;x<=X1+step;x+=step)c.lineTo(x,f(x));c.lineTo(X1+step,to);c.closePath();c.fillStyle=col;c.fill()};
 const grad=(y0,y1,...s)=>{const g=c.createLinearGradient(0,y0,0,y1);s.forEach((v,i)=>g.addColorStop(i/(s.length-1),v));return g};
 c.lineCap=c.lineJoin='round';
 c.fillStyle=grad(0,430,'#8fbfdc','#c9dfe4','#fbe9c4');c.fillRect(X0,0,W+40,900);
 /* soft clouds */
 for(let i=0;i<7;i++){const x=-900+i*290+r(-60,60),y=r(50,150);c.fillStyle='rgba(255,250,236,.55)';for(let j=0;j<6;j++){c.beginPath();c.ellipse(x+j*34-90,y+r(-9,9),r(40,70),r(9,19),0,0,7);c.fill()}}
 area(x=>228+Math.sin(x*.0041+1)*58+Math.sin(x*.013)*16+Math.sin(x*.05)*3,grad(150,400,'#87abc4','#b5cbd0'));
 area(x=>286+Math.sin(x*.0052+3.4)*42+Math.sin(x*.021)*9,grad(230,430,'#5f8ba3','#93b2b5'));
 /* ridges of distant firs */
 for(const[y,h,col]of[[352,46,'#5c868c'],[392,66,'#41696a']]){area(x=>y+Math.sin(x*.008+y)*14,col);
  for(let x=-1500;x<1500;x+=r(9,20)){const b=y+Math.sin(x*.008+y)*14+8,t=h*r(.55,1.2),w=t*.2;c.fillStyle=col;c.beginPath();c.moveTo(x,b-t);c.lineTo(x+w,b);c.lineTo(x-w,b);c.fill()}}
 /* big pines: trunk, boughs, then bursts of needles from dark to sunlit */
 const pine=(x,base,h,w)=>{c.strokeStyle='#4a3a34';c.lineWidth=w*.075;c.beginPath();c.moveTo(x,base);c.quadraticCurveTo(x+w*.03,base-h*.5,x,base-h);c.stroke();
  const B=[];for(let i=0;i<46;i++){const t=(i+.5)/46,y=base-h*(.1+.9*t),half=w*.56*Math.pow(1-t,.62)*r(.72,1.12)+8,s=i%2?1:-1;B.push([x,y,x+s*half,y+half*.12+r(-8,10)])}
  c.lineWidth=w*.014;for(const[a,b,d,e]of B){c.beginPath();c.moveTo(a,b);c.quadraticCurveTo((a+d)/2,b-6,d,e);c.stroke()}
  for(const[pass,cols,n]of[[0,['#1f4238','#264d3e'],11],[1,['#33664a','#3d7350'],8],[2,['#5b8f55','#7ba45c'],4]])
   for(const[a,b,d,e]of B)for(let j=0;j<n;j++){const k=r(.04,1.04),px=a+(d-a)*k,py=b+(e-b)*k+r(-10,8)-pass*8,L=w*r(.05,.085);
    c.strokeStyle=pick(cols);c.lineWidth=w*(pass?.0105:.017);c.beginPath();for(let m=0;m<11;m++){const an=Math.PI*(1.04+m*.092)+(d>a?.18:-.18);c.moveTo(px,py);c.lineTo(px+Math.cos(an)*L*1.25,py+Math.sin(an)*L*.9)}c.stroke()}};
 pine(-1010,560,560,430);pine(1080,560,600,460);pine(-690,540,430,330);pine(790,560,470,360);
 pine(-262,520,520,310);pine(-440,560,640,420);pine(330,530,560,400);
 /* the plank fence */
 const fy=x=>470-(x>0?x*.012:0);
 for(const[a,b]of[[-1500,-150],[150,1500]]){for(let x=a;x<b;){const w=r(20,27);if(x+w>X0&&x<X1){c.fillStyle=pick(['#4f4549','#584c4e','#483f45','#5e5150']);c.fillRect(x,fy(x)+r(-3,3),w-1.6,190);c.fillStyle='rgba(255,226,180,.10)';c.fillRect(x+2,fy(x)+6,3,180);
    c.strokeStyle='rgba(25,18,24,.35)';c.lineWidth=1;c.beginPath();c.moveTo(x+w*.6,fy(x)+r(10,60));c.lineTo(x+w*.55,fy(x)+r(80,170));c.stroke()}else{r(0,1);pick([1])}x+=w}
  c.strokeStyle='#75645b';c.lineWidth=11;c.beginPath();c.moveTo(a,fy(a)-2);c.lineTo(b,fy(b)-2);c.stroke();c.strokeStyle='#3b3239';c.lineWidth=3;c.beginPath();c.moveTo(a,fy(a)+6);c.lineTo(b,fy(b)+6);c.stroke()}
 for(const x of[-1180,-840,-560,520,860,1200]){c.fillStyle='#6d4238';c.fillRect(x,fy(x)-16,20,210);c.fillStyle='#8a5847';c.fillRect(x,fy(x)-16,6,210)}
 /* grass blades; w is how wide the tuft spreads */
 const GOLD=['#b98a45','#cfa255','#e2bd6f','#f0d490','#a87a3e'];
 const tuft=(x,y,h,w,n,cols=GOLD)=>{for(let i=0;i<n;i++){const k=r(-1,1),bx=x+k*w*.35,L=h*r(.45,1)*(1-Math.abs(k)*.3),tx=bx+k*w*.6+r(-.1,.1)*h;c.strokeStyle=cols[Math.min(cols.length-1,i/n*cols.length|0)];c.lineWidth=Math.max(1,h*.022);c.beginPath();c.moveTo(bx,y);c.quadraticCurveTo(bx+k*w*.12,y-L*.6,tx,y-L);c.stroke();
   if(L>h*.75&&h>40){c.lineWidth=h*.045;c.beginPath();c.moveTo(tx-(tx-bx)*.12,y-L*.88);c.lineTo(tx,y-L);c.stroke()}}};
 area(x=>628+Math.sin(x*.01)*6,grad(620,900,'#d2a75e','#b98a4d'));
 for(let i=0;i<150;i++){const x=r(-1500,1500),y=r(630,690);if(Math.abs(x)>240)tuft(x,y,r(70,150),r(30,70),18)}
 /* the hill */
 area(ridge,grad(420,900,'#94714f','#7b5a43','#8c694b','#a27e58'),900,3);
 c.save();c.beginPath();c.moveTo(X0,900);for(let x=X0;x<=X1;x+=3)c.lineTo(x,ridge(x));c.lineTo(X1,900);c.clip();
 for(let i=0;i<260;i++){const x=r(-700,700),y=r(440,900),k=(y-380)/520;c.fillStyle=pick(['rgba(84,56,42,.28)','rgba(189,146,98,.24)','rgba(66,44,36,.2)','rgba(214,172,116,.2)']);c.beginPath();c.ellipse(x,y,r(20,90)*k+6,r(3,11)*k+1.5,r(-.15,.15)+Math.sign(x)*.25*(1-k),0,7);c.fill()}
 c.strokeStyle='rgba(250,214,150,.55)';c.lineWidth=5;c.beginPath();for(let x=X0;x<=X1;x+=3)c.lineTo(x,ridge(x)+3);c.stroke();
 /* the trodden path she comes down */
 /* its width follows the distance, as she does: narrow at the top of the hill, wide in front of us */
 const side=(p,k)=>{const t=track(p,.95),near=(t.y-424)/434;return[t.x+k*(mix(196*t.s,46+140*near,.5)),t.y+4]},edge=(k)=>{for(let i=0;i<=60;i++)c.lineTo(...side(k<0?i/60:1-i/60,k))};
 c.fillStyle=grad(424,900,'#b08c66','#bd9a73','#c9a881');c.beginPath();edge(-1);c.lineTo(-260,920);c.lineTo(260,920);edge(1);c.closePath();c.fill();
 for(let i=0;i<420;i++){const p=Math.pow(R(),.8),[x,y]=side(p*1.06,r(-.95,.95)),s=track(Math.min(1,p),.95).s;c.fillStyle=pick(['#a58260','#d9bd95','#8f6f54','#e6d0ab','#9b8f88']);c.beginPath();c.ellipse(x,y,r(2,8)*s+1,r(1.4,4)*s+.7,0,0,7);c.fill()}
 c.restore();
 /* stones, lit from above */
 const stone=(x,y,z)=>{const n=7,a0=r(0,6),pts=[...Array(n)].map((_,i)=>{const a=a0+i/n*6.283,q=r(.8,1.12);return[x+Math.cos(a)*z*q*1.25,y+Math.sin(a)*z*q*.8]});
  const blob=(P,col)=>{c.fillStyle=col;c.beginPath();P.forEach((p,i)=>{const q=P[(i+1)%n],m=[(p[0]+q[0])/2,(p[1]+q[1])/2];if(i)c.quadraticCurveTo(...p,...m);else c.moveTo(...m)});c.quadraticCurveTo(...P[0],(P[0][0]+P[1][0])/2,(P[0][1]+P[1][1])/2);c.fill()};
  c.fillStyle='rgba(50,30,24,.35)';c.beginPath();c.ellipse(x+z*.15,y+z*.55,z*1.4,z*.5,0,0,7);c.fill();
  const t=pick([['#a58d72','#d8c4a0','#f2e4c6'],['#94877c','#c4b8a8','#e6dccb'],['#a9875f','#dcbd8c','#f5dfb6']]);blob(pts,t[0]);blob(pts.map(p=>[x+(p[0]-x)*.9-z*.04,y+(p[1]-y)*.84-z*.13]),t[1]);blob(pts.map(p=>[x+(p[0]-x)*.52-z*.18,y+(p[1]-y)*.42-z*.34]),t[2])};
 for(let i=0;i<70;i++){const x=r(-620,620),y=ridge(x)+r(20,330);if(y<880&&Math.abs(x)>150)stone(x,y,r(2.5,8)*(y/600))}
 /* dry grass on the slopes */
 const T=[];for(let i=0;i<46;i++){const x=pick([-1,1])*r(125,640);T.push([x,ridge(x)+r(4,240)])}
 T.sort((a,b)=>a[1]-b[1]).forEach(([x,y])=>y<800&&tuft(x,y,(y-330)*r(.13,.3),(y-330)*.2,16,pick([GOLD,GOLD,['#8a6a3c','#b58a4c','#d6ad66'],['#6f7a44','#8d9350','#b4ab62']])));
 for(let i=0;i<=17;i++){const p=.03+i/17*.93,s=track(p,.95).s;for(const k of[-1,1]){if(R()<.1)continue;const[x,y]=side(p,k*r(1,1.1));stone(x,y,r(20,29)*(s*.92+.03))}}
 for(let i=0;i<34;i++){const x=pick([-1,1])*r(230,1300);tuft(x,r(790,880),r(60,130),r(40,80),20)}
}
/* Tall grass at the bottom corners, in front of her. It sways. */
function front(W){seed=31;let s='';for(const k of[-1,1])for(let j=0;j<Math.ceil(W/230);j++){const x=k*(W/2-j*95+r(-12,24)),far=1-Math.min(1,j/4)*.45;if(j&&Math.abs(x)<290)continue;let b='';
  for(let i=0;i<30;i++){const u=r(-1,1),L=r(90,225)*far*(1-Math.abs(u)*.25)*(W<620?.62:1),bx=x+u*34,tx=bx+u*46+r(-14,14);b+=`<path d="M${bx.toFixed(1)} 930Q${(bx+u*8).toFixed(1)} ${(930-L*.6).toFixed(1)} ${tx.toFixed(1)} ${(930-L).toFixed(1)}" stroke="${['#94683a','#b98a45','#d3a659','#e9c67c','#f6dfa3'][i/6|0]}" stroke-width="${r(3,6).toFixed(1)}"/>`}
  s+=`<g class="sway" style="animation-delay:${-r(0,4).toFixed(2)}s">${b}</g>`}
 return`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-W/2} 0 ${W} 900" fill="none" stroke-linecap="round" aria-hidden="true">${s}</svg>`}
return{paint,front,track};
})();
