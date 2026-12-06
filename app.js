{
const $=s=>document.querySelector(s);
const W=1080,H=1920,FPS=30;
const cv=$('#cv'),ctx=cv.getContext('2d');
const S={clips:[],sel:0,mode:'full',modeTouched:false,dir:'out',per:1.0,hold:0,cam:1,title:'',sub:'',film:false,filmK:1,stamp:'',playing:false,busy:false,cancel:false};
const muxP=import('./mp4-muxer.mjs').catch(e=>null);
const mini=$('#mini'),mctx=mini.getContext('2d');
let uid=0,raf=0,t0=0,resultURL=null,resultFile=null;

const frameR=()=>S.mode==='full'?{x:0,y:0,w:W,h:H}:{x:0,y:520,w:W,h:810};
const aspect=()=>{const r=frameR();return r.w/r.h};
const ease=x=>x<.5?4*x*x*x:1-Math.pow(-2*x+2,3)/2;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const msg=t=>{$('#msg').textContent=t;if(t)$('#dmsg').textContent=t;else dockMsg()};
const tick=()=>new Promise(r=>setTimeout(r,0));

/* ---------- 잘라 쓰기 ---------- */
function crop(c,a){const sw0=c.w,sh0=c.h;let sw,sh;if(sw0/sh0>a){sh=sh0;sw=sh0*a}else{sw=sw0;sh=sw0/a}
 return[(sw0-sw)*(c.fx??.5),(sh0-sh)*(c.fy??.5),sw,sh]}
const cropRatio=c=>{const a=aspect(),ca=c.w/c.h;return Math.max(ca/a,a/ca)};
function drawC(g,c,x,y,w,h,a){if(!c.w)return;const[sx,sy,sw,sh]=crop(c,a);try{g.drawImage(c.el,sx,sy,sw,sh,x,y,w,h)}catch(e){}}

/* ---------- 자리(슬롯) ---------- */
const sw=sl=>sl.s,sh=sl=>sl.free?sl.sh:sl.s,sc=sl=>Math.max(sw(sl),sh(sl));
function trackAt(c,mt){const tr=c.track;if(c.type!=='vid'||c.follow===false||!tr||tr.length<2)return[0,0];
 if(mt<=tr[0].t)return[tr[0].dx,tr[0].dy];const L=tr[tr.length-1];if(mt>=L.t)return[L.dx,L.dy];
 let i=1;while(tr[i].t<mt)i++;const A=tr[i-1],B=tr[i],k=(mt-A.t)/(B.t-A.t);return[lerp(A.dx,B.dx,k),lerp(A.dy,B.dy,k)]}
/* 앞 장면 전체(T(frame))가 화면 밖으로 나가지 않게: 크기 상한 + 위치 범위 */
function ext(sl){const R=frameR(),th=(sl.r||0)*Math.PI/180,c=Math.abs(Math.cos(th)),n=Math.abs(Math.sin(th));return[(R.w*c+R.h*n)/R.w,(R.w*n+R.h*c)/R.h]}
function fitSlot(sl){const[ax,ay]=ext(sl),mx=0,my=0,smax=.98*Math.min((1-2*mx)/ax,(1-2*my)/ay),s=sc(sl);if(s>smax){const k=smax/s;sl.s*=k;if(sl.free)sl.sh*=k}
 const hx=sc(sl)*ax/2+mx,hy=sc(sl)*ay/2+my;sl.cx=clamp(sl.cx,hx,1-hx);sl.cy=clamp(sl.cy,hy,1-hy);return sl}
function slotAt(c,mt){const[dx,dy]=trackAt(c,mt),sl={...c.slot,cx:c.slot.cx+dx,cy:c.slot.cy+dy},[ax,ay]=ext(sl),hx=sc(sl)*ax/2,hy=sc(sl)*ay/2;
 sl.cx=clamp(sl.cx,Math.min(hx,.5),Math.max(1-hx,.5));sl.cy=clamp(sl.cy,Math.min(hy,.5),Math.max(1-hy,.5));return sl}
const innerOf=i=>{const n=S.clips.length;return S.dir==='out'?(i-1+n)%n:(i+1)%n};

/* ---------- 시간 계획 ----------
 기하는 항상 '빠져나오기' 기준: 장면 j의 자리에 장면 j-1이 들어있음.
 파고들기는 순서를 뒤집고 기하 시간을 거꾸로 돌림(영상 재생은 항상 정방향). */
function plan(t){
 const n=S.clips.length,P=S.per,D=P*(1-S.hold),T=n*P,rev=S.dir==='in';
 let tg=rev?T-D-t:t;tg=((tg%T)+T)%T;
 const j=Math.floor(tg/P)%n,u=tg-Math.floor(tg/P)*P;
 const lin=u<P-D?0:(u-(P-D))/D,e=lin?(S.cam?lerp(lin,ease(lin),.4):ease(lin)):0;
 const ci=x=>{x=((x%n)+n)%n;return rev?n-1-x:x};
 const k=ci(j),nx=ci(j+1),pv=ci(j-1);
 const media=i=>{const c=S.clips[i],jj=rev?n-1-i:i,a0=jj*P-D;
  const loc=rev?(((a0+2*P+D-tg)%T)+T)%T:(((tg-a0)%T)+T)%T;
  return Math.max(0,Math.min((c.start||0)+loc,(c.dur||0)-0.05))};
 return{k,nx,pv,e,media,fade:1-clamp(lin*D/0.3,0,1),need:e>0?[pv,k,nx]:[pv,k]};
}
/* 카메라 움직임: 손으로 든 카메라처럼 아주 느리게 기울고 흘러감. 전체 길이(T) 안에서 정수 번 반복해 루프 이음새가 없음 */
function camP(R){const A=(S.cam===2?3:1.5)*Math.PI/180,B=S.cam===2?.018:.012,r=Math.max(R.h/R.w,R.w/R.h);return{A,B,z:Math.cos(A)+r*Math.sin(A)+2*B+.01}}
/* 카메라 움직임이 켜져 있으면 화면 가장자리가 잘리므로, 네모를 보이는 구역 안에만 두기 */
function camMargin(){if(!S.cam)return[0,0];const{B,z}=camP(frameR()),m=(1-1/z)/2;return[m+B,m+.6*B]}
function camMove(g,R,t){
 const n=S.clips.length,T=n*S.per,w=2*Math.PI*t/T,c1=Math.max(1,Math.round(n/2)),c2=Math.max(2,Math.round(n*.8));
 const{A,B}=camP(R);
 const rot=A*(.65*Math.sin(c1*w+.7)+.35*Math.sin(c2*w+2.1));
 const tx=B*R.w*Math.sin(c1*w+1.9),ty=B*R.h*.6*Math.sin(c2*w+.4);
 const{z}=camP(R);
 g.translate(R.w/2+tx,R.h/2+ty);g.rotate(rot);g.scale(z,z);g.translate(-R.w/2,-R.h/2);
}
function slotT(g,sl,R){g.translate(sl.cx*R.w,sl.cy*R.h);g.rotate((sl.r||0)*Math.PI/180);const s=sc(sl);g.scale(s,s);g.translate(-R.w/2,-R.h/2)}
function mask(g,sl,R,f){const s=sc(sl),mw=R.w*lerp(1,sw(sl)/s,f),mh=R.h*lerp(1,sh(sl)/s,f);g.beginPath();g.rect((R.w-mw)/2,(R.h-mh)/2,mw,mh);g.clip()}
function render(g,t){
 const R=frameR(),a=R.w/R.h,p=plan(t);
 g.fillStyle='#000';g.fillRect(0,0,W,H);
 g.save();g.beginPath();g.rect(R.x,R.y,R.w,R.h);g.clip();g.translate(R.x,R.y);
 if(S.cam)camMove(g,R,t);
 const Cn=S.clips[p.nx],Ck=S.clips[p.k],Cp=S.clips[p.pv];
 const Sl=slotAt(Cn,p.media(p.nx)),s=sc(Sl),th=(Sl.r||0)*Math.PI/180,q=1-p.e;
 /* T(z)=α(z-fc)+sc, α=s·e^{iθ}; 화면 변환 = T^{-q} (고정점 기준 회전·확대) */
 const ar=s*Math.cos(th),ai=s*Math.sin(th),fx=R.w/2,fy=R.h/2;
 const br=Sl.cx*R.w-(ar*fx-ai*fy),bi=Sl.cy*R.h-(ar*fy+ai*fx);
 const dr=1-ar,di=-ai,dd=dr*dr+di*di,px=(br*dr+bi*di)/dd,py=(bi*dr-br*di)/dd;
 const k=Math.pow(s,-q),m=new DOMMatrix().translate(px,py).rotate(-th*q*180/Math.PI).scale(k).translate(-px,-py);
 /* 회전 중간에 모서리가 비면 화면 가운데 기준으로 살짝 더 확대 */
 const iv=m.inverse(),mc=iv.transformPoint({x:fx,y:fy});let z=1;
 for(const[x,y]of[[0,0],[R.w,0],[0,R.h],[R.w,R.h]]){const P=iv.transformPoint({x,y});
  if(P.x<0&&mc.x>1)z=Math.max(z,(mc.x-P.x)/mc.x);if(P.x>R.w&&mc.x<R.w-1)z=Math.max(z,(P.x-mc.x)/(R.w-mc.x));
  if(P.y<0&&mc.y>1)z=Math.max(z,(mc.y-P.y)/mc.y);if(P.y>R.h&&mc.y<R.h-1)z=Math.max(z,(P.y-mc.y)/(R.h-mc.y))}
 g.translate(fx,fy);g.scale(z,z);g.translate(-fx,-fy);g.transform(m.a,m.b,m.c,m.d,m.e,m.f);
 if(p.e>0)drawC(g,Cn,0,0,R.w,R.h,a);
 slotT(g,Sl,R);mask(g,Sl,R,p.e);drawC(g,Ck,0,0,R.w,R.h,a);
 /* 전전 장면: 줌아웃이 시작되면 0.3초에 걸쳐 사라짐 */
 if(p.fade>0){const Sk=slotAt(Ck,p.media(p.k));slotT(g,Sk,R);mask(g,Sk,R,1);g.globalAlpha=p.fade;drawC(g,Cp,0,0,R.w,R.h,a);g.globalAlpha=1}
 g.restore();
 if(S.film)filmFx(g,R,t);
 drawText(g,R);
 if(S.stamp)stampFx(g,R,S.clips[p.e<.5?p.k:p.nx]);
 return p;
}
function drawText(g,R){
 g.textAlign='center';g.textBaseline='middle';
 const lines=S.title.trim()?S.title.trim().split('\n').slice(0,3):[];
 if(lines.length){
  const fs=S.mode==='full'?84:68,lh=fs*1.25,cy=S.mode==='full'?320:R.y-70-(lines.length-1)*lh/2;
  g.font=`${fs}px Jua, Pretendard, sans-serif`;
  lines.forEach((l,i)=>{const y=cy-(lines.length-1)*lh/2+i*lh;
   if(S.mode==='full'){g.lineJoin='round';g.lineWidth=14;g.strokeStyle='rgba(0,0,0,.55)';g.strokeText(l,W/2,y)}
   g.fillStyle='#fff';g.fillText(l,W/2,y)});
 }
 if(S.mode==='band'&&S.sub.trim()){g.font='600 38px Pretendard, sans-serif';g.fillStyle='#fff';g.fillText(S.sub.trim(),W/2,R.y+R.h+70)}
}

/* ---------- 필름 질감: 따뜻한 색, 들뜬 검정, 낮은 채도, 비네팅, 굵은 입자 ---------- */
const grain=(()=>{const g=document.createElement('canvas');g.width=g.height=384;const x=g.getContext('2d'),d=x.createImageData(384,384);let s=7;
 const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647};
 for(let i=0;i<d.data.length;i+=4){const v=128+(rnd()+rnd()+rnd()-1.5)*90;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=255}x.putImageData(d,0,0);return g})();
function filmFx(g,R,t){
 const K=S.filmK,A=x=>Math.min(1,x*K);
 g.save();g.beginPath();g.rect(R.x,R.y,R.w,R.h);g.clip();
 g.globalCompositeOperation='saturation';g.fillStyle=`rgba(128,128,128,${A(.22)})`;g.fillRect(R.x,R.y,R.w,R.h);
 g.globalCompositeOperation='soft-light';g.fillStyle=`rgba(255,160,80,${A(.42)})`;g.fillRect(R.x,R.y,R.w,R.h);
 g.globalCompositeOperation='screen';g.fillStyle=`rgb(${Math.round(34*K)},${Math.round(26*K)},${Math.round(20*K)})`;g.fillRect(R.x,R.y,R.w,R.h);
 g.globalCompositeOperation='multiply';g.fillStyle=`rgb(255,${Math.round(255-11*K)},${Math.round(255-29*K)})`;g.fillRect(R.x,R.y,R.w,R.h);
 g.globalCompositeOperation='source-over';
 const cx=R.x+R.w/2,cy=R.y+R.h/2,rr=Math.hypot(R.w,R.h)/2,vg=g.createRadialGradient(cx,cy,rr*.45,cx,cy,rr);
 vg.addColorStop(0,'rgba(20,10,0,0)');vg.addColorStop(1,`rgba(20,10,0,${A(.42)})`);g.fillStyle=vg;g.fillRect(R.x,R.y,R.w,R.h);
 const f=Math.floor(t*24),ox=(f*137)%384,oy=(f*251)%384;
 g.globalCompositeOperation='overlay';g.globalAlpha=A(.22);
 g.translate(R.x-ox*2,R.y-oy*2);g.scale(2,2);g.fillStyle=g.createPattern(grain,'repeat');g.fillRect(0,0,R.w/2+384,R.h/2+384);
 g.restore();
}
/* ---------- 날짜 도장 5종: 필름 / 포스트잇 / 라벨 테이프 / 빨간 도장 / 흰 손글씨 ---------- */
const stampCache=new Map();
function stampArt(style,d){
 const key=style+d.join('-');if(stampCache.has(key))return stampCache.get(key);
 const cv=document.createElement('canvas'),x=cv.getContext('2d'),y4=d[0],mm=+d[1],dd=+d[2];let w,h;
 const hand='700 {s}px Gaegu, Jua, sans-serif';
 if(style==='postit'){w=330;h=270;cv.width=w+40;cv.height=h+40;x.translate(20,16);
  x.shadowColor='rgba(0,0,0,.28)';x.shadowBlur=18;x.shadowOffsetY=8;
  const gr=x.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#fff2a0');gr.addColorStop(1,'#ffe36e');x.fillStyle=gr;
  x.beginPath();x.moveTo(0,0);x.lineTo(w,0);x.lineTo(w,h-26);x.quadraticCurveTo(w-6,h-4,w-34,h);x.lineTo(0,h);x.closePath();x.fill();
  x.shadowColor='transparent';x.fillStyle='rgba(120,90,0,.08)';x.fillRect(0,0,w,34);
  x.textAlign='center';x.textBaseline='middle';x.fillStyle='#7a6326';x.font=hand.replace('{s}',46);x.fillText(y4,w/2,82);
  x.fillStyle='#3b301b';x.font=hand.replace('{s}',96);x.fillText(`${mm}월 ${dd}일`,w/2,172)}
 else if(style==='label'){const txt=`${y4}.${d[1]}.${d[2]}`;x.font='800 46px Pretendard, sans-serif';
  const sp=5,tw=[...txt].reduce((a,ch)=>a+x.measureText(ch).width+sp,0)-sp;w=tw+56;h=78;cv.width=w+24;cv.height=h+24;x.translate(12,10);
  x.shadowColor='rgba(0,0,0,.35)';x.shadowBlur=10;x.shadowOffsetY=4;x.fillStyle='#161616';x.beginPath();x.roundRect(0,0,w,h,6);x.fill();x.shadowColor='transparent';
  x.fillStyle='rgba(255,255,255,.06)';x.fillRect(0,4,w,3);x.font='800 46px Pretendard, sans-serif';x.textBaseline='middle';let px=28;
  for(const ch of txt){x.fillStyle='rgba(0,0,0,.6)';x.fillText(ch,px+1,h/2+3);x.fillStyle='#f4f4f0';x.fillText(ch,px,h/2+1);px+=x.measureText(ch).width+sp}}
 else if(style==='seal'){const r=118;w=h=r*2+20;cv.width=cv.height=w;const c0=w/2,col='rgb(204,32,38)';
  x.strokeStyle=col;x.fillStyle=col;x.lineWidth=8;x.beginPath();x.arc(c0,c0,r-4,0,7);x.stroke();x.lineWidth=3;x.beginPath();x.arc(c0,c0,r-18,0,7);x.stroke();
  x.textAlign='center';x.textBaseline='middle';x.font='800 36px Pretendard, sans-serif';x.fillText(y4,c0,c0-52);
  x.font='900 72px Pretendard, sans-serif';x.fillText(`${d[1]}.${d[2]}`,c0,c0+12);x.lineWidth=3;x.beginPath();x.moveTo(c0-62,c0+62);x.lineTo(c0+62,c0+62);x.stroke();
  /* 잉크가 덜 묻은 듯한 질감 */
  x.globalCompositeOperation='destination-out';let sd=mm*31+dd;const rnd=()=>{sd=(sd*16807)%2147483647;return sd/2147483647};
  for(let i=0;i<900;i++){x.globalAlpha=.25+rnd()*.6;x.beginPath();x.arc(rnd()*w,rnd()*h,.8+rnd()*3.2,0,7);x.fill()}
  x.globalAlpha=1;x.globalCompositeOperation='source-over'}
 else if(style==='hand'){const txt=`${y4}. ${mm}. ${dd}.`;x.font=hand.replace('{s}',84);w=x.measureText(txt).width+30;h=110;cv.width=w+20;cv.height=h+20;
  x.font=hand.replace('{s}',84);x.textBaseline='middle';x.shadowColor='rgba(0,0,0,.45)';x.shadowBlur=10;x.shadowOffsetY=3;x.fillStyle='#fff';x.fillText(txt,15,h/2+10)}
 stampCache.set(key,cv);return cv}
function stampFx(g,R,c){
 const d=(c&&c.date||'').split('-');if(d.length<3)return;
 const full=S.mode==='full',st=S.stamp;
 if(st==='film'){const txt=`'${d[0].slice(2)} ${d[1]} ${d[2]}`;
  g.save();const fs=full?55:50;g.font=`700 ${fs}px "Courier New", ui-monospace, monospace`;g.textAlign='right';g.textBaseline='alphabetic';
  const x=full?W*.855:W*.84,y=full?H*.955:Math.min(R.y+R.h-40,H*.66);
  g.shadowColor='rgba(255,120,20,.9)';g.shadowBlur=14;g.fillStyle='#ffa23a';g.fillText(txt,x,y);g.shadowBlur=0;g.globalAlpha=.85;g.fillStyle='#ffd08a';g.fillText(txt,x,y);g.restore();return}
 const art=stampArt(st,d),sc_=full?1:.8;
 /* 스타일별 기본 자리(중심)와 기울기 */
 const P={postit:[.2,.84,-5],label:[.75,.93,-2],seal:[.8,.86,-12],hand:[.7,.93,-3]}[st]||[.75,.9,0];
 const cx=W*P[0],cy=full?H*P[1]:Math.min(R.y+R.h-art.height*sc_/2-16,H*P[1]);
 g.save();g.translate(cx,cy);g.rotate(P[2]*Math.PI/180);g.scale(sc_,sc_);
 if(st==='seal'){g.globalCompositeOperation='multiply';g.globalAlpha=.92}
 g.drawImage(art,-art.width/2,-art.height/2);g.restore();
}

/* ---------- 분석용 작은 화면 ---------- */
function gray(c,aw,ah){const g=document.createElement('canvas');g.width=aw;g.height=ah;const x=g.getContext('2d',{willReadFrequently:true});
 x.fillStyle='#000';x.fillRect(0,0,aw,ah);drawC(x,c,0,0,aw,ah,aspect());const d=x.getImageData(0,0,aw,ah).data,Y=new Float32Array(aw*ah);
 for(let i=0;i<aw*ah;i++)Y[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];return Y}

/* 제목이 차지하는 세로 구간(세로 꽉 채우기일 때만 화면과 겹침) */
function titleZone(){const n=S.title.trim()?Math.min(3,S.title.trim().split('\n').length):0;if(!n||S.mode!=='full')return null;
 const lh=105,half=(n-1)*lh/2+60;return[(320-half)/H,(320+half)/H]}
/* 자리 자동 추천: 무늬가 적은(평평한) 곳 중 가장 큰 네모, 제목 자리는 피함 */
async function autoSlot(c){
 const a=aspect(),aw=72,ah=Math.max(20,Math.round(aw/a));
 if(c.type==='vid')await seek(c.el,c.start||0);
 const Y=gray(c,aw,ah),G=new Float32Array(aw*ah);let M=0;
 for(let y=1;y<ah-1;y++)for(let x=1;x<aw-1;x++){const i=y*aw+x,v=Math.abs(Y[i+1]-Y[i-1])+Math.abs(Y[i+aw]-Y[i-aw]);G[i]=v;M+=v}
 M/=(aw-2)*(ah-2);
 const I=new Float64Array((aw+1)*(ah+1));
 for(let y=0;y<ah;y++){let r=0;for(let x=0;x<aw;x++){r+=G[y*aw+x];I[(y+1)*(aw+1)+x+1]=I[y*(aw+1)+x+1]+r}}
 const sum=(x,y,w,h)=>I[(y+h)*(aw+1)+x+w]-I[y*(aw+1)+x+w]-I[(y+h)*(aw+1)+x]+I[y*(aw+1)+x];
 const thr=Math.min(12,Math.max(3,.45*M)),tz=titleZone(),[mx,my]=camMargin();
 let any=null;
 for(const s of[.4,.34,.28,.23,.19,.15]){
  const w=Math.max(3,Math.round(s*aw)),h=Math.max(3,Math.round(s*ah));let best=null;
  for(let y=1;y+h<ah-1;y++)for(let x=1;x+w<aw-1;x++){
   const cx=(x+w/2)/aw,cy=(y+h/2)/ah,mid=(cx>.3&&cx<.7&&cy>.38&&cy<.85)?.3*M:0;
   if(tz&&y/ah<tz[1]&&(y+h)/ah>tz[0])continue;
   if(S.mode==='full'&&((y+h)/ah>.8||(x+w)/aw>.9&&(y+h)/ah>.5))continue;
   if(x/aw<mx||(x+w)/aw>1-mx||y/ah<my||(y+h)/ah>1-my)continue;
   const sc_=sum(x,y,w,h)/(w*h)+mid;if(!best||sc_<best.v)best={v:sc_,cx,cy}}
  if(best&&best.v<thr){c.slot=fitSlot({cx:best.cx,cy:best.cy,s,r:0});c.auto='ok';return}
  if(best&&s<=.28&&(!any||best.v<any.v))any={...best,s};
 }
 if(any){c.slot=fitSlot({cx:any.cx,cy:any.cy,s:any.s,r:0});c.auto=any.v<Math.max(thr*1.8,.7*M)?'ok':'none';return}
 c.slot=fitSlot({cx:.5,cy:tz?.45:.28,s:.25,r:0});c.auto='none';
}

/* 배경 따라가기(트래킹): 자리 주변 무늬를 프레임마다 찾아 위치 이동만 추적 */
const trackKey=c=>[c.start,c.fx,c.fy,c.slot.cx,c.slot.cy,c.slot.s,c.slot.sh,c.slot.free,S.mode,S.per,S.hold].join();
async function analyze(c){
 if(c.type!=='vid'||c.follow===false||c.trackKey===trackKey(c))return;
 const P=S.per,D=P*(1-S.hold),a=aspect(),aw=160,ah=Math.round(aw/a),sl=c.slot;
 const t0s=c.start||0,t1=Math.min(c.dur-0.06,t0s+2*P+D+0.2),step=1/12;
 await seek(c.el,t0s);const Y0=gray(c,aw,ah);
 const bw=Math.round(clamp(sw(sl)*aw*1.8,28,aw-6)),bh=Math.round(clamp(sh(sl)*ah*1.8,28,ah-6));
 const tx=Math.round(clamp(sl.cx*aw-bw/2,3,aw-bw-3)),ty=Math.round(clamp(sl.cy*ah-bh/2,3,ah-bh-3));
 const pts=[];let mu=0;for(let y=0;y<bh;y+=2)for(let x=0;x<bw;x+=2){const v=Y0[(ty+y)*aw+tx+x];pts.push(x,y,v);mu+=v}
 const np=pts.length/3;mu/=np;let vr=0;for(let i=2;i<pts.length;i+=3)vr+=(pts[i]-mu)**2;c.weak=Math.sqrt(vr/np)<7;
 const sad=(Y,ox,oy,lim)=>{let s=0,n=0;for(let i=0;i<pts.length;i+=3){const X=tx+ox+pts[i],Yy=ty+oy+pts[i+1];if(X<0||Yy<0||X>=aw||Yy>=ah)continue;s+=Math.abs(Y[Yy*aw+X]-pts[i+2]);n++;if(s>lim*np)return 1e9}return n<np*.4?1e9:s/n};
 const tr=[{t:t0s,dx:0,dy:0}];let ox=0,oy=0;
 for(let t=t0s+step;t<=t1+1e-6;t+=step){
  await seek(c.el,t);const Y=gray(c,aw,ah);let best=1e9,bx=ox,by=oy;
  for(let dy=-12;dy<=12;dy+=2)for(let dx=-12;dx<=12;dx+=2){const v=sad(Y,ox+dx,oy+dy,best);if(v<best){best=v;bx=ox+dx;by=oy+dy}}
  const cx0=bx,cy0=by;for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const v=sad(Y,cx0+dx,cy0+dy,best);if(v<best){best=v;bx=cx0+dx;by=cy0+dy}}
  if(best<30){ox=bx;oy=by}
  tr.push({t,dx:ox/aw,dy:oy/ah});
 }
 c.track=tr;c.trackKey=trackKey(c);
}
async function prepTracks(bar){
 const todo=S.clips.filter(c=>c.type==='vid'&&c.follow!==false&&c.trackKey!==trackKey(c));
 for(let i=0;i<todo.length;i++){msg(`배경 움직임 따라가는 중… (${i+1}/${todo.length})`);if(bar)bar.style.width=Math.round(i/todo.length*100)+'%';await analyze(todo[i]);await tick()}
 if(todo.length)msg('');
}

/* ---------- 찍은 날짜 읽기: 사진 EXIF, 영상 메타데이터, 없으면 파일 날짜 ---------- */
const today=()=>new Date().toLocaleDateString('sv');
const ymd=d=>d&&!isNaN(d)?d.toLocaleDateString('sv'):'';
async function exifDate(f){const b=new DataView(await f.slice(0,262144).arrayBuffer());if(b.byteLength<4||b.getUint16(0)!==0xFFD8)return'';
 let o=2;while(o+4<b.byteLength){const m=b.getUint16(o),L=b.getUint16(o+2);if(m===0xFFE1&&b.getUint32(o+4)===0x45786966){const t=o+10,le=b.getUint16(t)===0x4949;
   const u16=x=>b.getUint16(x,le),u32=x=>b.getUint32(x,le),str=(x,n)=>{let r='';for(let i=0;i<n&&x+i<b.byteLength;i++)r+=String.fromCharCode(b.getUint8(x+i));return r};
   const ifd=(off,want)=>{const n=u16(t+off),out={};for(let i=0;i<n;i++){const e=t+off+2+i*12,tag=u16(e);if(want.includes(tag))out[tag]=tag===0x8769?u32(e+8):str(t+u32(e+8),19)}return out};
   const i0=ifd(u32(t+4),[0x8769,0x0132]);let s0='';if(i0[0x8769]){const ex=ifd(i0[0x8769],[0x9003,0x9004]);s0=ex[0x9003]||ex[0x9004]||''}s0=s0||i0[0x0132]||'';
   const m2=s0.match(/^(\d{4}):(\d{2}):(\d{2})/);return m2&&m2[1]!=='0000'?`${m2[1]}-${m2[2]}-${m2[3]}`:''}
  if((m&0xFF00)!==0xFF00)break;o+=2+L}return''}
async function movDate(f){let o=0;const N=f.size;
 for(let k=0;k<64&&o+8<=N;k++){const h=new DataView(await f.slice(o,o+16).arrayBuffer());let sz=h.getUint32(0);const ty=String.fromCharCode(h.getUint8(4),h.getUint8(5),h.getUint8(6),h.getUint8(7));
  if(sz===1)sz=Number(h.getBigUint64(8));else if(sz===0)sz=N-o;if(sz<8)break;
  if(ty==='moov'){if(sz>16e6)return'';const u=new Uint8Array(await f.slice(o,o+sz).arrayBuffer());let txt='';for(let i=0;i<u.length;i++)txt+=String.fromCharCode(u[i]);
   const a=txt.match(/(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}:\d{2}(?:[+-]\d{4}|Z)?/);if(a&&+a[1]>1990)return`${a[1]}-${a[2]}-${a[3]}`;
   const j=txt.indexOf('mvhd');if(j>0){const dv=new DataView(u.buffer,j+4);const v=dv.getUint8(0),sec=v===1?Number(dv.getBigUint64(4)):dv.getUint32(4);if(sec>2082844800+631152000)return ymd(new Date((sec-2082844800)*1000))}
   return''}
  o+=sz}return''}
async function readDate(f){let d='',src='file';try{d=f.type.startsWith('image')?await exifDate(f):await movDate(f);if(d)src='meta'}catch(e){d=''}
 if(!d)d=ymd(new Date(f.lastModified));
 return{date:d,sure:src==='meta'&&d!==today()}}

/* ---------- 파일 불러오기 ---------- */
$('#file').addEventListener('change',async e=>{
 const fs=[...e.target.files];e.target.value='';stop();
 msg('불러오는 중…');const added=[];
 for(const f of fs){try{const c=await load(f);Object.assign(c,await readDate(f));S.clips.push(c);added.push(c)}catch(err){msg(f.name+' 은 열 수 없었어요')}}
 if(!S.modeTouched&&S.clips.length){const port=S.clips.filter(c=>c.h>=c.w).length;S.mode=port>=S.clips.length-port?'full':'band';syncMode()}
 msg('자리 찾는 중…');for(const c of added){await autoSlot(c);thumb(c)}
 msg('');refresh();
 if(S.clips.length>=3&&!S.playing&&!S.busy)$('#play').click();
});
function load(f){return new Promise((res,rej)=>{
 const url=URL.createObjectURL(f),c={id:++uid,url,slot:{cx:.5,cy:.3,s:.25,r:0},start:0,fx:.5,fy:.5};
 if(f.type.startsWith('image')){const im=new Image();im.onload=()=>{Object.assign(c,{type:'img',el:im,w:im.naturalWidth,h:im.naturalHeight,dur:999});res(c)};im.onerror=rej;im.src=url}
 else{const v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.preload='auto';v.src=url;
  v.onloadedmetadata=()=>{Object.assign(c,{type:'vid',el:v,w:v.videoWidth,h:v.videoHeight,dur:v.duration});seek(v,Math.min(.1,v.duration/2)).then(()=>res(c))};v.onerror=rej;v.load()}
})}
function seek(v,t){return new Promise(r=>{if(Math.abs(v.currentTime-t)<.002&&v.readyState>=2)return r();let d=0;const f=()=>{if(d)return;d=1;v.removeEventListener('seeked',f);setTimeout(r,30)};v.addEventListener('seeked',f);v.currentTime=t;setTimeout(f,2000)})}
function thumb(c){const g=document.createElement('canvas');g.width=180;g.height=320;drawC(g.getContext('2d'),c,0,0,180,320,180/320);c.thumb=g.toDataURL('image/jpeg',.7)}

/* ---------- 경고 ---------- */
const freezes=c=>c.type==='vid'&&(c.dur-(c.start||0))<S.per*(2-S.hold)-0.05;
const cuts=c=>cropRatio(c)>1.6;

/* ---------- 장면 목록 ---------- */
function reel(){
 $('#reel').innerHTML=S.clips.map((c,i)=>{const tags=[c.set?'<span class="ok">자리 OK</span>':c.auto==='none'?'<span class="need">자리 필요</span>':'<span>자동</span>'];
  if(cuts(c))tags.push('<span>많이 잘림</span>');if(freezes(c))tags.push('<span>영상 짧음</span>');if(S.stamp&&!c.sure)tags.push('<span class="need">날짜 확인</span>');
  return`<div class="cl${i===S.sel?' on':''}"><button class="th" data-sel="${i}" aria-label="${i+1}번 장면 편집"><img src="${esc(c.thumb||'')}" alt=""><span class="no">${i+1}</span><span class="tags">${tags.join('')}</span></button></div>`}).join('');
}
$('#reel').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;
 if(b.dataset.sel){S.sel=+b.dataset.sel;refresh()}});
$('#sortD').onclick=()=>{const old=S.clips.slice(),cur=S.clips[S.sel];
 S.clips=S.clips.map((c,i)=>[c,i]).sort((a,b)=>(a[0].date||'9999')<(b[0].date||'9999')?-1:(a[0].date||'9999')>(b[0].date||'9999')?1:a[1]-b[1]).map(x=>x[0]);
 S.sel=Math.max(0,S.clips.indexOf(cur));refresh();toast('찍은 날짜순으로 정렬했어요',()=>{S.clips=old;S.sel=Math.max(0,old.indexOf(cur));refresh()})};
/* 되돌리기 알림 */
let undoFn=null,tTimer=0;
function toast(t,fn){undoFn=fn;$('#tmsg').textContent=t;$('#toast').hidden=false;clearTimeout(tTimer);tTimer=setTimeout(()=>{$('#toast').hidden=true;undoFn=null},5000)}
$('#undo').onclick=()=>{if(undoFn)undoFn();undoFn=null;$('#toast').hidden=true};

/* ---------- 자리 편집기 ---------- */
let ec=null;
function editor(){
 const ed=$('#ed'),n=S.clips.length;
 if(!n){ed.innerHTML='<p class="empty">먼저 1단계에서 영상을 올려주세요.</p>';return}
 const c=S.clips[S.sel],ii=innerOf(S.sel),inn=S.clips[ii],a=aspect(),sl=c.slot,cr=cropRatio(c),horiz=c.w/c.h>a;
 const foHtml=`<div class="row"><label for="fo">보일 부분</label><input id="fo" type="range" min="0" max="1" step="0.01" value="${horiz?c.fx:c.fy}"><output>${horiz?'좌↔우':'위↕아래'}</output></div>`;
 const warns=[];
 if(c.auto==='none'&&!c.set)warns.push('평평한 곳을 못 찾았어요. 네모를 직접 놓아주세요.');
 if(cuts(c))warns.push(`${horiz?'가로':'세로'} 영상이라 많이 잘려요. 아래 「보일 부분」으로 남길 곳을 고르세요.`);
 if(freezes(c))warns.push('영상이 짧아서 끝에서 잠깐 멈춰요. 시작 지점을 앞당기거나 장면 길이를 줄여보세요.');
if(S.dir==='in')warns.push('파고들기는 네모가 화면 가득 커지면서 들어가요. 얼굴 위는 피해서 놓으세요.');
 if(S.stamp&&!c.sure)warns.push('찍은 날짜를 사진 정보에서 못 찾았어요. 「더 조절하기」에서 날짜를 확인해 주세요.');
 if(c.type==='vid'&&c.follow!==false&&c.weak)warns.push('네모 주변에 무늬가 적어서 배경 따라가기가 잘 안 붙을 수 있어요.');
 ed.innerHTML=`<p class="hint" style="margin:0"><b>${S.sel+1}번 장면</b> 안에 <b>${ii+1}번 장면</b>이 ${S.dir==='out'?'들어갈':'보일'} 자리예요.${S.sel===(S.dir==='out'?0:n-1)&&n>2?` 마지막과 처음이 이어져서 영상이 끝없이 돌아요.`:''}${n<3?' (장면이 3개 이상이어야 돌아가요)':''}</p>
 <div class="btns" style="grid-template-columns:1fr 1fr 1fr"><button class="btn" id="mvL" ${S.sel===0?'disabled':''}>← 앞으로</button><button class="btn" id="del">장면 빼기</button><button class="btn" id="mvR" ${S.sel===n-1?'disabled':''}>뒤로 →</button></div>
 ${warns.map(w=>`<p class="warn">${w}</p>`).join('')}
 <div class="box" id="box" style="aspect-ratio:${a};max-width:${a<1?250:340}px"><canvas id="ecv"></canvas><div class="slot" id="slot"><div class="clipimg"><img src="${esc(inn.thumb||'')}" alt="" draggable="false"></div><span>${ii+1}번</span>${sl.free?'<button class="hd" id="hd" type="button" aria-label="가로세로 조절 손잡이"></button>':''}</div></div>
 <p class="hint" style="margin:0;text-align:center">한 손가락으로 옮기고, 두 손가락으로 벌리면 크기, 돌리면 각도가 바뀌어요${sl.free?'. 흰 동그라미를 끌면 가로·세로가 따로 바뀌어요':''}</p>
 <div class="btns"><button class="btn" id="re">자리 다시 추천</button><button class="btn main" id="nx">다음 장면 →</button></div>
 ${cuts(c)?foHtml:''}
 <details class="more" ${c.open||(S.stamp&&!c.sure)?'open':''}><summary>더 조절하기</summary><div class="ed" style="margin-top:12px">
 ${sl.free?`<div class="row"><label for="sw">가로</label><input id="sw" type="range" min="0.06" max="0.9" step="0.01"><output id="swO"></output></div>
 <div class="row"><label for="shh">세로</label><input id="shh" type="range" min="0.06" max="0.9" step="0.01"><output id="shO"></output></div>`
 :`<div class="row"><label for="sz">네모 크기</label><input id="sz" type="range" min="0.08" max="0.6" step="0.01"><output id="szO"></output></div>`}
 <div class="row"><label for="rt">각도</label><input id="rt" type="range" min="-45" max="45" step="1"><output id="rtO"></output></div>
 <div class="row"><label for="dt">찍은 날짜</label><input id="dt" type="date" value="${c.date||''}" style="min-height:44px;border-radius:10px;border:1px solid var(--line);background:var(--bg);padding:0 8px"><output>${c.sure?'자동':'확인'}</output></div>
 <button class="btn" id="free">${sl.free?'비율 고정하기':'비율 풀기 (가로·세로 따로)'}</button>
 ${cr>1.15&&!cuts(c)?foHtml:''}
 ${c.type==='vid'?`<div class="row"><label for="st">시작 지점</label><input id="st" type="range" min="0" max="${Math.max(0,c.dur-0.3).toFixed(2)}" step="0.05" value="${c.start}"><output id="stO">${c.start.toFixed(1)}초</output></div>
 <label class="chk"><input type="checkbox" id="fol" ${c.follow!==false?'checked':''}>배경 따라 움직이기 (흔들린 영상용)</label>`:''}
 </div></details>`;
 $('.more').ontoggle=e=>{c.open=e.target.open};
 ec=$('#ecv');const bw=$('#box').clientWidth||300;ec.width=Math.round(bw*2);ec.height=Math.round(bw*2/a);
 drawEd();placeSlot();
 const touch=()=>{c.set=1;placeSlot();kick()};
 if($('#sz'))$('#sz').oninput=e=>{sl.s=+e.target.value;touch()};
 if($('#sw'))$('#sw').oninput=e=>{sl.s=+e.target.value;touch()};
 if($('#shh'))$('#shh').oninput=e=>{sl.sh=+e.target.value;touch()};
 $('#rt').oninput=e=>{sl.r=+e.target.value;touch()};
 ['sz','sw','shh','rt'].forEach(id=>{const el=$('#'+id);if(el)el.onchange=()=>reel()});
 $('#free').onclick=()=>{if(sl.free){sl.s=clamp(sc(sl),.08,.6);delete sl.free;delete sl.sh}else{sl.free=true;sl.sh=sl.s}c.set=1;refresh()};
 $('#re').onclick=async()=>{const old={...c.slot},os=c.set,oa=c.auto;await autoSlot(c);c.set=0;refresh();toast('자리를 다시 추천했어요',()=>{c.slot=old;c.set=os;c.auto=oa;refresh()})};
 if($('#fo'))$('#fo').oninput=e=>{if(horiz)c.fx=+e.target.value;else c.fy=+e.target.value;drawEd();thumb(c);kick()};
 if($('#fo'))$('#fo').onchange=()=>reel();
 if($('#st'))$('#st').oninput=async e=>{c.start=+e.target.value;$('#stO').textContent=c.start.toFixed(1)+'초';await seek(c.el,c.start);drawEd();thumb(c)};
 if($('#st'))$('#st').onchange=()=>{reel();kick()};
 if($('#fol'))$('#fol').onchange=e=>{c.follow=e.target.checked;kick()};
 $('#dt').onchange=e=>{c.date=e.target.value;c.sure=!!c.date;refresh()};
 $('#nx').onclick=()=>{S.sel=(S.sel+1)%n;refresh();$('#ed').scrollIntoView({block:'start',behavior:'smooth'})};
 const swap=d=>{const j=S.sel+d;if(j<0||j>=n)return;[S.clips[S.sel],S.clips[j]]=[S.clips[j],S.clips[S.sel]];S.sel=j;refresh()};
 $('#mvL').onclick=()=>swap(-1);$('#mvR').onclick=()=>swap(1);
 $('#del').onclick=()=>{const i=S.sel,cc=S.clips[i];S.clips.splice(i,1);S.sel=Math.max(0,Math.min(i,S.clips.length-1));refresh();
  toast(`${i+1}번 장면을 뺐어요`,()=>{S.clips.splice(i,0,cc);S.sel=i;refresh()})};
 gestures(c);
}
async function drawEd(){const c=S.clips[S.sel];if(!ec)return;if(c.type==='vid'&&!S.playing)await seek(c.el,c.start||0);const g=ec.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,ec.width,ec.height);drawC(g,c,0,0,ec.width,ec.height,aspect())}
function placeSlot(){const c=S.clips[S.sel],el=$('#slot');if(!el)return;const sl=fitSlot(c.slot),w=sw(sl),h=sh(sl);
 Object.assign(el.style,{left:(sl.cx-w/2)*100+'%',top:(sl.cy-h/2)*100+'%',width:w*100+'%',height:h*100+'%',transform:`rotate(${sl.r||0}deg)`});
 const set=(id,v,o,t)=>{const e=$('#'+id);if(e){e.value=v;$('#'+o).textContent=t}};
 set('sz',sl.s,'szO',Math.round(sl.s*100)+'%');set('sw',sl.s,'swO',Math.round(sl.s*100)+'%');set('shh',h,'shO',Math.round(h*100)+'%');set('rt',sl.r||0,'rtO',Math.round(sl.r||0)+'°')}
function gestures(c){
 const box=$('#box'),pts=new Map();let g0=null,handle=false;
 const snap=()=>{const r=box.getBoundingClientRect(),v=[...pts.values()],sl=c.slot;
  g0={L:r.left,T:r.top,bw:r.width,bh:r.height,cx:sl.cx,cy:sl.cy,s:sl.s,sh:sh(sl),r:sl.r||0,mx:v.reduce((t,p)=>t+p.x,0)/v.length,my:v.reduce((t,p)=>t+p.y,0)/v.length};
  if(v.length>1){g0.d=Math.hypot(v[1].x-v[0].x,v[1].y-v[0].y);g0.a=Math.atan2(v[1].y-v[0].y,v[1].x-v[0].x)}};
 box.addEventListener('pointerdown',e=>{e.preventDefault();try{box.setPointerCapture(e.pointerId)}catch(_){}
  handle=pts.size===0&&e.target.id==='hd';pts.set(e.pointerId,{x:e.clientX,y:e.clientY});if(pts.size<=2)snap()});
 box.addEventListener('pointermove',e=>{if(!pts.has(e.pointerId)||!g0)return;pts.set(e.pointerId,{x:e.clientX,y:e.clientY});const sl=c.slot;
  if(handle&&pts.size===1){const th=-(sl.r||0)*Math.PI/180,vx=e.clientX-(g0.L+sl.cx*g0.bw),vy=e.clientY-(g0.T+sl.cy*g0.bh);
   const lx=vx*Math.cos(th)-vy*Math.sin(th),ly=vx*Math.sin(th)+vy*Math.cos(th);sl.s=clamp(2*Math.abs(lx)/g0.bw,.06,.9);sl.sh=clamp(2*Math.abs(ly)/g0.bh,.06,.9)}
  else{const v=[...pts.values()].slice(0,2),mx=v.reduce((t,p)=>t+p.x,0)/v.length,my=v.reduce((t,p)=>t+p.y,0)/v.length;
   sl.cx=clamp(g0.cx+(mx-g0.mx)/g0.bw,0,1);sl.cy=clamp(g0.cy+(my-g0.my)/g0.bh,0,1);
   if(v.length>1&&g0.d){const k=Math.hypot(v[1].x-v[0].x,v[1].y-v[0].y)/g0.d,an=Math.atan2(v[1].y-v[0].y,v[1].x-v[0].x);
    if(sl.free){sl.s=clamp(g0.s*k,.06,.9);sl.sh=clamp(g0.sh*k,.06,.9)}else sl.s=clamp(g0.s*k,.08,.6);
    let d=(an-g0.a)*180/Math.PI;d=((d+540)%360)-180;sl.r=Math.round(clamp(g0.r+d,-45,45))}}
  c.set=1;placeSlot()});
 const end=e=>{if(!pts.delete(e.pointerId))return;handle=false;if(pts.size)snap();else{g0=null;reel();kick()}};
 box.addEventListener('pointerup',end);box.addEventListener('pointercancel',end);
}

/* ---------- 설정 ---------- */
function syncMode(){$('#mFull').setAttribute('aria-pressed',S.mode==='full');$('#mBand').setAttribute('aria-pressed',S.mode==='band');$('#subF').hidden=S.mode!=='band'}
async function setMode(m){if(S.mode===m)return;S.mode=m;S.modeTouched=true;syncMode();stop();
 msg('자리 다시 찾는 중…');for(const c of S.clips){if(!c.set)await autoSlot(c);else fitSlot(c.slot);thumb(c)}msg('');refresh()}
$('#mFull').onclick=()=>setMode('full');$('#mBand').onclick=()=>setMode('band');
function setDir(d){S.dir=d;$('#dOut').setAttribute('aria-pressed',d==='out');$('#dIn').setAttribute('aria-pressed',d==='in');refresh()}
$('#dOut').onclick=()=>setDir('out');$('#dIn').onclick=()=>setDir('in');
$('#per').oninput=e=>{S.per=+e.target.value;$('#perO').textContent=S.per.toFixed(1)+'초';holdTxt();kick()};
const holdTxt=()=>{$('#holdO').textContent=(S.per*S.hold).toFixed(2).replace(/0$/,'')+'초';const n=S.clips.length,T=n*S.per;
 $('#perH').textContent=n<3?'':`지금 ${T.toFixed(1)}초짜리 영상이에요.`+(S.per>1.5&&n>=8?' 장면이 많으면 1.5초 이하가 더 자연스러워요.':'')};
$('#hold').oninput=e=>{S.hold=+e.target.value;holdTxt();kick()};
['per','hold'].forEach(id=>$('#'+id).addEventListener('change',()=>{reel();editor()}));
function setFilm(on){S.film=on;$('#fNone').setAttribute('aria-pressed',!on);$('#fFilm').setAttribute('aria-pressed',on);$('#stampF').hidden=!on;kick()}
$('#fNone').onclick=()=>setFilm(false);$('#fFilm').onclick=()=>setFilm(true);
const stl=[['st0',''],['stFilm','film'],['stPost','postit'],['stLabel','label'],['stSeal','seal'],['stHand','hand']];
stl.forEach(([id,v])=>$('#'+id).onclick=async()=>{S.stamp=v;seg(stl,v);$('#stampOpt').hidden=!v;if(v)try{await document.fonts.load('700 84px Gaegu');await document.fonts.load('800 46px Pretendard');stampCache.clear()}catch(e){}refresh()});
const seg=(ids,on)=>ids.forEach(([id,v])=>$('#'+id).setAttribute('aria-pressed',v===on));
const fk=[['fk1',.6],['fk2',1],['fk3',1.4]];fk.forEach(([id,v])=>$('#'+id).onclick=()=>{S.filmK=v;seg(fk,v);kick()});
const cm=[['cm0',0],['cm1',1],['cm2',2]];cm.forEach(([id,v])=>$('#'+id).onclick=()=>{S.cam=v;seg(cm,v);if(v){S.hold=0;$('#hold').value=0;holdTxt()}S.clips.forEach(c=>fitSlot(c.slot));refresh()});

let tTm=0;$('#title').oninput=e=>{S.title=e.target.value;kick();clearTimeout(tTm);tTm=setTimeout(async()=>{if(S.busy||!S.clips.some(c=>!c.set))return;const was=S.playing;if(was)stop();for(const c of S.clips)if(!c.set)await autoSlot(c);refresh();if(was)$('#play').click()},900)};$('#sub').oninput=e=>{S.sub=e.target.value;kick()};

function dockMsg(){const n=S.clips.length;$('#dmsg').textContent=n<3?`장면이 ${n}개예요. 3개 이상 필요해요`:S.playing?'미리보기 중이에요':`장면 ${n}개 · 약 ${Math.round(n*S.per)}초 영상`}
function refresh(){reel();editor();holdTxt();$('#sortD').hidden=S.clips.length<2;const ok=S.clips.length>=3;$('#play').disabled=!ok||S.busy;$('#make').disabled=!ok||S.busy;$('#dmake').disabled=!ok||S.busy;
 $('#dock').hidden=!S.clips.length;document.body.classList.toggle('hasdock',S.clips.length>0);if(!$('#msg').textContent)dockMsg();$('#ph').hidden=ok;if(ok)kick();else{stop();ctx.fillStyle='#000';ctx.fillRect(0,0,W,H)}}
function kick(){if(S.clips.length<3||S.busy)return;if(!S.playing)stillFrame()}
async function stillFrame(){const p=plan(0);for(const i of p.need){const c=S.clips[i];if(c.type==='vid')await seek(c.el,p.media(i))}render(ctx,0);miniDraw()}
function miniDraw(){if(!$('#dock').hidden)mctx.drawImage(cv,0,0,84,150)}
mini.onclick=()=>$('.side').scrollIntoView({behavior:'smooth'});
$('#dmake').onclick=()=>{$('.side').scrollIntoView({behavior:'smooth'});$('#make').click()};

/* ---------- 미리보기 ---------- */
function loop(now){const T=S.clips.length*S.per,t=((now-t0)/1000)%T,p=plan(t);
 S.clips.forEach((c,i)=>{if(c.type!=='vid')return;const v=c.el;
  if(p.need.includes(i)){const m=p.media(i);if(m>=c.dur-0.06){if(!v.paused)v.pause()}else if(v.paused){v.currentTime=m;v.play().catch(()=>{})}else if(Math.abs(v.currentTime-m)>.3)v.currentTime=m}
  else if(!v.paused)v.pause()});
 render(ctx,t);miniDraw();raf=requestAnimationFrame(loop)}
function stop(){S.playing=false;cancelAnimationFrame(raf);S.clips.forEach(c=>c.type==='vid'&&c.el.pause());$('#play').textContent='미리보기'}
$('#play').onclick=async()=>{if(S.playing){stop();return}showOut(false);
 S.busy=true;$('#play').disabled=$('#make').disabled=true;$('#bar').hidden=false;await prepTracks($('#bar i'));$('#bar').hidden=true;S.busy=false;$('#play').disabled=$('#make').disabled=false;
 S.playing=true;$('#play').textContent='멈추기';t0=performance.now();raf=requestAnimationFrame(loop)};

/* ---------- 영상 만들기 ---------- */
function showOut(on){$('#out').hidden=!on;$('#cv').hidden=on;$('#save').hidden=!on;$('#back').hidden=!on}
$('#back').onclick=()=>{showOut(false);kick()};
async function pickCodec(){if(!('VideoEncoder' in window))return null;
 for(const codec of['avc1.640028','avc1.4d0028','avc1.42e028']){try{const cfg={codec,width:W,height:H,bitrate:12e6,framerate:FPS,avc:{format:'avc'}};const r=await VideoEncoder.isConfigSupported(cfg);if(r.supported)return cfg}catch(e){}}return null}
$('#make').onclick=async()=>{
 stop();S.busy=true;S.cancel=false;refresh();$('#bar').hidden=false;$('#cancel').hidden=false;const bar=$('#bar i');bar.style.width='0';
 try{await document.fonts.load('84px Jua');await document.fonts.load('700 84px Gaegu');await document.fonts.load('800 46px Pretendard');await document.fonts.load('600 38px Pretendard')}catch(e){}
 let blob,ext='mp4';
 try{
  await prepTracks(bar);bar.style.width='0';
  const cfg=await pickCodec();
  if(cfg){
   msg('영상 만드는 중… 화면을 끄거나 다른 앱으로 가지 말아주세요');
   const mod=await muxP;if(!mod)throw Object.assign(new Error('mux'),{kind:'load'});const{Muxer,ArrayBufferTarget}=mod;
   const target=new ArrayBufferTarget(),mux=new Muxer({target,video:{codec:'avc',width:W,height:H},fastStart:'in-memory'});
   let err=null;const enc=new VideoEncoder({output:(ch,meta)=>mux.addVideoChunk(ch,meta),error:e=>{err=e}});
   enc.configure(cfg);
   const total=Math.round(S.clips.length*S.per*FPS);
   for(let f=0;f<total;f++){
    if(err)throw Object.assign(err,{kind:'enc'});if(S.cancel)throw Object.assign(new Error('c'),{kind:'cancel'});const t=f/FPS,p=plan(t);
    for(const i of p.need){const c=S.clips[i];if(c.type==='vid')await seek(c.el,p.media(i))}
    render(ctx,t);
    const vf=new VideoFrame(cv,{timestamp:Math.round(f*1e6/FPS),duration:Math.round(1e6/FPS)});
    enc.encode(vf,{keyFrame:f%60===0});vf.close();
    while(enc.encodeQueueSize>6)await new Promise(r=>setTimeout(r,10));
    if(f%3===0){const pc=Math.round(f/total*100);bar.style.width=pc+'%';$('#dmsg').textContent=`영상 만드는 중… ${pc}%`;await tick()}
   }
   try{await enc.flush()}catch(x){err=err||x}if(err)throw Object.assign(err,{kind:"enc"});mux.finalize();
   blob=new Blob([target.buffer],{type:'video/mp4'});
  }else{blob=await recordRealtime(bar);ext=blob.type.includes('mp4')?'mp4':'webm'}
  done(blob,ext);
 }catch(e){console.error(e);
  if(e.kind==='enc'&&window.MediaRecorder){try{const b=await recordRealtime(bar);done(b,b.type.includes('mp4')?'mp4':'webm')}catch(e2){console.error(e2);msg('이 폰에서 영상 만들기가 막혔어요. 장면 길이를 줄이거나, 사파리를 최신으로 올린 뒤 다시 해보세요')}}
  else if(e.kind==='cancel')msg('만들기를 멈췄어요');
  else if(e.kind==='load')msg('필요한 파일을 못 불러왔어요. 인터넷 연결을 확인하고 새로고침해 주세요');
  else msg('이 폰에서 영상 만들기가 막혔어요. 장면 길이를 줄이거나, 사파리를 최신으로 올린 뒤 다시 해보세요')}
 S.busy=false;$('#bar').hidden=true;$('#cancel').hidden=true;$('#play').disabled=$('#make').disabled=$('#dmake').disabled=false;
};
function done(blob,ext){
  $('#bar i').style.width='100%';
  if(resultURL)URL.revokeObjectURL(resultURL);resultURL=URL.createObjectURL(blob);
  resultFile=new File([blob],'loop_zoom.'+ext,{type:blob.type});
  const o=$('#out');o.src=resultURL;showOut(true);o.play().catch(()=>{});
  msg('완성! 아래 버튼으로 저장하세요');
}
$('#cancel').onclick=()=>{S.cancel=true};
async function recordRealtime(bar){
 msg('영상 만드는 중… (실시간으로 녹화돼요)');
 const types=['video/mp4;codecs=avc1','video/mp4','video/webm;codecs=vp9','video/webm'];
 const mt=types.find(t=>window.MediaRecorder&&MediaRecorder.isTypeSupported(t))||'';
 const st=cv.captureStream(FPS),rec=new MediaRecorder(st,{mimeType:mt,videoBitsPerSecond:12e6}),parts=[];
 rec.ondataavailable=e=>e.data.size&&parts.push(e.data);
 const T=S.clips.length*S.per*1000;
 await stillFrame();
 S.playing=true;t0=performance.now();rec.start(200);raf=requestAnimationFrame(loop);
 await new Promise(r=>{const iv=setInterval(()=>{const k=(performance.now()-t0)/T;bar.style.width=Math.min(99,k*100)+'%';if(k>=1){clearInterval(iv);r()}},100)});
 stop();await new Promise(r=>{rec.onstop=r;rec.stop()});
 return new Blob(parts,{type:mt.split(';')[0]||'video/webm'});
}
$('#save').onclick=async()=>{
 if(!resultFile)return;
 try{if(navigator.canShare&&navigator.canShare({files:[resultFile]})){await navigator.share({files:[resultFile]});return}}catch(e){if(e.name==='AbortError')return}
 const a=document.createElement('a');a.href=resultURL;a.download=resultFile.name;document.body.appendChild(a);a.click();a.remove();
 msg('저장이 안 되면 위 영상을 길게 눌러 저장하세요');
};
window.__S=S;window.__analyze=analyze;
}
