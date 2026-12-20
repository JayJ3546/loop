{
const $=i=>document.getElementById(i),T=window.THREE;
const fail=m=>{$('lt').textContent=m;document.querySelectorAll('#load i').forEach(e=>e.remove())};
let R;
try{R=new T.WebGLRenderer({canvas:$('c'),antialias:true,alpha:true,powerPreference:'high-performance'})}catch(e){}
if(!T)fail('3D 도구를 불러오지 못했어요. 새로고침해 주세요.');
else if(!R)fail('이 기기에서는 3D 화면을 열 수 없어요.');
else{
const still=matchMedia('(prefers-reduced-motion:reduce)').matches;
const {PI,sin,cos,abs,min,max,hypot,random,sqrt,atan2}=Math;
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
const rr=(a,b)=>a+(b-a)*rnd(),clamp=(v,a,b)=>min(b,max(a,v)),mix=(a,b,t)=>a+(b-a)*t;
const smooth=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
const C=h=>new T.Color(h),V=(x,y,z)=>new T.Vector3(x,y,z);
const HX=22,HZ=16,TOP=15,CR=5,JP=[-8,9,-2.5],RP=[12.5,-4.5];
const U={t:{value:0},night:{value:0}};

/* ---------- 형태 만들기 ---------- */
const M=(x=0,y=0,z=0,rx=0,ry=0,rz=0,sx=1,sy=sx,sz=sx)=>new T.Matrix4().compose(V(x,y,z),new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz)),V(sx,sy,sz));
class B{constructor(){this.p=[];this.n=[];this.c=[];this.e=[];this.base=new T.Matrix4()}
 put(g,col,m,o={}){ // col: 색 또는 (지역좌표)=>색, sway/glow: 수 또는 함수
  if(g.index)g=g.toNonIndexed();const P=g.attributes.position,N=g.attributes.normal,mm=this.base.clone();if(m)mm.multiply(m);
  const nm=new T.Matrix3().getNormalMatrix(mm),v=V(),n=V(),k=typeof col==='function'?null:C(col);
  for(let i=0;i<P.count;i++){v.fromBufferAttribute(P,i);const c=k||col(v),a=typeof o.a==='function'?o.a(v):o.a||0;
   v.applyMatrix4(mm);n.fromBufferAttribute(N,i).applyMatrix3(nm).normalize();
   this.p.push(v.x,v.y,v.z);this.n.push(n.x,n.y,n.z);this.c.push(c.r,c.g,c.b);this.e.push(a,o.glow||0)}
  return this}
 geo(){const g=new T.BufferGeometry(),f=(k,a,n)=>g.setAttribute(k,new T.Float32BufferAttribute(a,n));f('position',this.p,3);f('normal',this.n,3);f('color',this.c,3);f('ex',this.e,2);return g}}
const ball=(r=1,w=24,h=16)=>new T.SphereGeometry(r,w,h),cyl=(a,b,h,s=20,o=false)=>new T.CylinderGeometry(a,b,h,s,1,o),tor=(r,t,a=PI*2,s=32)=>new T.TorusGeometry(r,t,10,s,a);
const lathe=(pts,s=40)=>new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),s);
function grid(nu,nv,f){const p=[],ix=[];for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++)p.push(...f(i/nu,j/nv));
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;ix.push(a,b,c,b,d,c)}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setIndex(ix);g.computeVertexNormals();return g}
function tube(pts,rad,seg=14,ra=8){const cv=new T.CatmullRomCurve3(pts.map(p=>V(...p))),fr=cv.computeFrenetFrames(seg);
 return grid(ra,seg,(u,v)=>{const i=Math.round(v*seg),q=cv.getPointAt(v),r=rad(v),a=u*PI*2;return[q.x+r*(cos(a)*fr.normals[i].x+sin(a)*fr.binormals[i].x),q.y+r*(cos(a)*fr.normals[i].y+sin(a)*fr.binormals[i].y),q.z+r*(cos(a)*fr.normals[i].z+sin(a)*fr.binormals[i].z)]})}
const lerpC=(a,b,t)=>C(a).lerp(C(b),clamp(t,0,1));

/* ---------- 재질 ---------- */
const CAUS=`float caus(vec2 p,float t){vec2 q=p*1.15;for(int i=0;i<3;i++){q+=vec2(sin(q.y*1.7+t),cos(q.x*1.5-t*.8))*.5;}return pow(1.-abs(sin(q.x+q.y)*.5+sin(q.x-q.y)*.5),6.);}`;
function mat(kind,o={}){const m=new T.MeshStandardMaterial({vertexColors:true,roughness:.62,side:T.DoubleSide,...o});
 m.onBeforeCompile=s=>{s.uniforms.uT=U.t;s.uniforms.uN=U.night;
  s.vertexShader=s.vertexShader.replace('#include <common>',`#include <common>
   attribute vec2 ex;uniform float uT;varying vec3 vW;varying float vG;varying float vUp;${kind==='fish'?'attribute vec2 ph;':''}`)
  .replace('#include <begin_vertex>',`#include <begin_vertex>
   vG=ex.y;${kind==='fish'?`float k=.5-transformed.x;transformed.z+=sin(ph.x-k*2.8)*k*k*.24*ph.y+ex.x*sin(ph.x*1.3)*sign(transformed.z);`:`transformed.x+=sin(uT*1.1+transformed.y*.75+transformed.z)*ex.x;transformed.z+=cos(uT*.9+transformed.y*.6+transformed.x)*ex.x*.6;`}
   vec4 wq=vec4(transformed,1.);vec3 wn=objectNormal;
   #ifdef USE_INSTANCING
   wq=instanceMatrix*wq;wn=mat3(instanceMatrix)*wn;
   #endif
   vW=(modelMatrix*wq).xyz;vUp=normalize(mat3(modelMatrix)*wn).y;`);
  s.fragmentShader=s.fragmentShader.replace('#include <common>',`#include <common>
   uniform float uT,uN;varying vec3 vW;varying float vG;varying float vUp;${CAUS}`)
  .replace('#include <opaque_fragment>',`float up=gl_FrontFacing?vUp:-vUp;
   float cs=caus(vW.xz+vW.y*.25,uT*.7);
   outgoingLight+=diffuseColor.rgb*vec3(.75,1.,.95)*cs*smoothstep(-.1,.8,up)*mix(1.15,.22,uN);
   float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
   outgoingLight+=mix(vec3(.25,.6,.65),vec3(.18,.2,.6),uN)*rim*.35;
   outgoingLight+=diffuseColor.rgb*vG*mix(.15,1.9,uN);
   ${kind==='fish'?'outgoingLight+=diffuseColor.rgb*uN*.42;':''}
   #include <opaque_fragment>`)};
 m.customProgramCacheKey=()=>kind;return m}

/* ---------- 지형 ---------- */
const inset=(x,z)=>{ // 사각 격자를 둥근 모서리 안으로
 const ax=abs(x)-(HX-CR),az=abs(z)-(HZ-CR);if(ax>0&&az>0){const m=max(ax,az),l=hypot(ax,az);if(l>0){x=Math.sign(x)*(HX-CR+ax*m/l);z=Math.sign(z)*(HZ-CR+az*m/l)}}return[x,z]};
const ground=(x,z)=>.28+.14*sin(x*1.1+z*.6)+.1*sin(z*1.9-x*.5)+.5*smooth(-1.5,-4,z)+.3*smooth(3,5,abs(x))-.1*smooth(1.5,4,z)+smooth(8,24,hypot(x,z))*(1.1+1.2*sin(x*.23+1)*cos(z*.21)+.5*sin(x*.5+z*.4))+6*smooth(-13,-34,z)+3*smooth(19,36,abs(x));
const scene=new T.Scene(),tank=new T.Group();scene.add(tank);
let W=new B();
const sandC=v=>lerpC('#e6c98f','#f6e2b4',.5+.5*sin(v.x*2.3+sin(v.z*3)*1.2)*sin(v.z*2.1));
const far=u=>{const a=u*2-1;return Math.sign(a)*(abs(a)*.28+abs(a)**3*.72)};
W.put(grid(210,180,(u,v)=>{const x=far(u)*62,z=-far(v)*52;return[x,ground(x,z)+.022*sin(z*9+sin(x*2)*2)*smooth(14,8,hypot(x,z))+.05*sin(z*2.2+sin(x*.8)*2)*smooth(7,12,hypot(x,z)),z]}),sandC);
// 흰 석회 바위와 바위 문
const still0=[];const lime=v=>lerpC('#8fb0b8','#fffaf0',.35+v.y*.11+.18*sin(v.x*1.7+v.y*2.3)*sin(v.z*1.9));
const rock=(x,z,s,h,k)=>{const g=ball(1,56,36),p=g.attributes.position,v=V();for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i);const n=1+.16*sin(v.x*3.1+k)*sin(v.y*2.7+k*2)+.1*sin(v.z*5.3+k+v.x*4)+.06*abs(sin(v.y*9+v.x*2));p.setXYZ(i,v.x*n*s,v.y*n*h,v.z*n*s*.9)}g.computeVertexNormals();W.base=M(x,ground(x,z)+h*.25,z,0,k);W.put(g,lime);still0.push([x,ground(x,z)+h*.3,z,max(s,h*.75)*1.05]);W.base=new T.Matrix4()};
[[-18,-8,3,4.6],[-14.5,-12,3.4,6.5],[-21,0,2.4,3],[7,-14,4,5.5],[12,-15,3.2,7.5],[19,-11,3.4,5],[21,-2,2.5,3.6],[-5,-15,3.4,4],[18,8,2,2.2],[-19,9,2.2,2.6],[8.3,6.8,.9,.8],[-8.2,5.6,1,1],[6.6,-7.2,1.3,1.6],[1,-19,5,9],[-25,-16,6,10],[27,-16,6,11]].forEach((a,i)=>rock(...a,i*1.37));
W.base=M(-10.5,ground(-10.5,-7)-.4,-7,0,.5);W.put(tube([[-3.4,0,0],[-3.1,2.4,.1],[-1.9,4.6,0],[.2,5.5,-.1],[2.2,4.5,0],[3.3,2.2,.1],[3.5,0,0]],v=>1.15+.22*sin(v*17)+.14*sin(v*31)-.3*sin(v*PI),40,18),lime);W.base=new T.Matrix4();
/* ---------- 마을 ---------- */
const at=(x,z,ry=0,s=1,dy=0)=>{W.base=M(x,ground(x,z)+dy,z,0,ry,0,s)};
const WARM='#ffd36b',obst=[];
function onto(dir,rx,ry2,cy){ // 타원체 표면 위 좌표계 (+z가 바깥)
 const d=V(...dir).normalize(),p=V(d.x*rx,cy+d.y*ry2,d.z*rx),n=V(d.x/rx,d.y/ry2,d.z/rx).normalize();
 return new T.Matrix4().compose(p,new T.Quaternion().setFromRotationMatrix(new T.Matrix4().lookAt(n,V(),V(0,1,0))),V(1,1,1))}
const sub=(m,n)=>m.clone().multiply(n);
function windowAt(m,r,frame){W.put(cyl(r,r,.06,24),WARM,sub(m,M(0,0,.02,PI/2)),{glow:1});W.put(tor(r,r*.2),frame,sub(m,M(0,0,.05)));W.put(cyl(.018,.018,r*2,6),frame,sub(m,M(0,0,.07)));W.put(cyl(.018,.018,r*2,6),frame,sub(m,M(0,0,.07,0,0,PI/2)))}
function doorAt(m,r,col,frame){W.put(cyl(r,r,.1,28),col,sub(m,M(0,0,.05,PI/2)));W.put(tor(r,r*.15),frame,sub(m,M(0,0,.09)));W.put(ball(r*.1),'#ffd76a',sub(m,M(r*.5,0,.13)));W.put(cyl(r*.3,r*.3,.04,18),WARM,sub(m,M(0,r*.35,.1,PI/2)),{glow:1})}
// 종류마다 제자리(0,0,0)에서 만든다. o:[중심 높이, 반지름]은 물고기가 피하는 크기, g:[x,y,z,크기]는 밤에 빛나는 곳
const STONE=v=>lerpC('#cbd3c8','#fff8e8',.5+v.y*.16+.15*sin(v.x*9+v.y*5)*sin(v.z*8));
const flute=(h,r0,top)=>grid(64,16,(u,v)=>{const a=u*PI*2,q=r0*(1-.12*v)*(.93+.07*abs(cos(a*8)));return[cos(a)*q,v*(h+(top?top*sin(a*3)+top*.6*sin(a*7):0)),-sin(a)*q]});
const TY={
column:{n:'돌기둥',o:[1.9,.6],r:.75,f(){W.put(flute(3.5,.42),STONE,M(0,.28,0));W.put(new T.BoxGeometry(1.15,.18,1.15),'#efe6d2',M(0,.06,0));W.put(tor(.43,.1),'#fff8e8',M(0,.22,0,PI/2));W.put(lathe([[.37,0],[.42,.1],[.58,.25],[.58,.3],[0,.3]]),'#fff8e8',M(0,3.75,0));W.put(new T.BoxGeometry(1.25,.2,1.25),'#f6edda',M(0,4.13,0))}},
stump:{n:'부러진 기둥',o:[.8,.55],r:.7,f(){W.put(flute(1.5,.42,.16),STONE,M(0,.28,0));W.put(lathe([[.4,0],[0,.02]],30),'#e6dcc6',M(0,1.6,0));W.put(new T.BoxGeometry(1.15,.18,1.15),'#efe6d2',M(0,.06,0));W.put(tor(.43,.1),'#fff8e8',M(0,.22,0,PI/2))}},
arch:{n:'돌문',o:[3.1,1.2],r:1.7,f(){for(const k of[1,-1]){W.put(new T.BoxGeometry(.75,2.4,.8,2,6,2),STONE,M(k*1.35,1.1,0));W.put(new T.BoxGeometry(.95,.2,1),'#fff8e8',M(k*1.35,2.38,0))}for(let i=0;i<9;i++){const a=(i+.5)/9*PI;W.put(new T.BoxGeometry(.72,.49,.78),i%2?'#f3ead6':'#fff8e8',M(cos(a)*1.35,2.48+sin(a)*1.35,0,0,0,a))}}},
jar:{n:'항아리',r:.6,f(){const m=M(0,.42,0,0,0,-1.15);W.put(lathe([[0,-.75],[.08,-.72],[.2,-.4],[.42,.1],[.45,.35],[.34,.62],[.15,.78],[.13,1.05],[.2,1.12],[.15,1.12],[.09,1.0],[0,.9]],40),v=>abs(v.y-.3)<.06||abs(v.y-.12)<.025?C('#fff0d0'):lerpC('#b8552f','#e8895a',v.y+.4),m);for(const k of[1,-1])W.put(tube([[k*.13,1,0],[k*.36,1,0],[k*.4,.8,0],[k*.32,.6,0]],()=>.04,10,8),'#c9683c',m)}},
pot:{n:'찻주전자',o:[1.7,2.3],r:1.9,f(){W.put(ball(1.75,72,54),v=>{const y=v.y/1.75,a=atan2(v.z,v.x);const sc=.1+.07*abs(sin(a*7));if(y>.38&&y<.38+sc+.06)return C('#ffffff');if(y<-.35&&y>-.45)return C('#ffffff');return lerpC('#2f9f97','#6fd8c4',y*.5+.5)},M(0,1.35,0,0,0,0,1,.82,1));
W.put(lathe([[0,0],[1.1,0],[1.15,.1],[.95,.25]]),'#ffffff',M(0,-.12,0));
W.put(lathe([[1.02,0],[1.0,.12],[.85,.32],[.45,.5],[0,.55]]),'#ff7f6b',M(0,2.42,0));W.put(tor(1.02,.09),'#ffffff',M(0,2.45,0,PI/2));W.put(ball(.24),'#ffd76a',M(0,3.12,0));
W.put(tube([[1.4,1.1,0],[2.1,1.25,0],[2.4,2.0,0],[2.85,2.5,0]],v=>mix(.46,.2,v),18,16),v=>lerpC('#4db9ad','#6fd8c4',v.y-1));W.put(tor(.2,.06),'#ffffff',M(2.85,2.5,0,0,PI/2,0).multiply(M(0,0,0,-.75)));
W.put(tube([[-1.35,2.1,0],[-2.1,2.35,0],[-2.45,1.6,0],[-2.1,.8,0],[-1.45,.7,0]],()=>.16,26,12),'#ff7f6b');
doorAt(onto([.05,-.42,1],1.75,1.435,1.35),.5,'#ff7f6b','#ffffff');
windowAt(onto([-.75,.12,.75],1.75,1.435,1.35),.25,'#ffffff');windowAt(onto([.78,.12,.68],1.75,1.435,1.35),.25,'#ffffff');windowAt(onto([.05,.33,1],1.75,1.435,1.35),.17,'#ffffff');windowAt(onto([0,.1,-1],1.75,1.435,1.35),.3,'#ffffff');}},
tower:{n:'찻잔 등대',o:[2.2,1.4],r:1.4,g:[[0,3.5,0,3.6]],f(){const cup=(y,s,r,c1,c2)=>{const m=M(0,y,0,0,r,0,s);W.put(lathe([[0,0],[.5,0],[.55,.1],[.8,.3],[.98,.75],[1.05,1.3],[.98,1.3],[.9,.75],[.7,.3],[0,.22]],48),v=>v.y>1.12||(v.y>.6&&v.y<.72)?C(c2):lerpC(c1,'#ffffff',.12*v.y),m);W.put(tube([[.98,1.05,0],[1.4,1.1,0],[1.48,.7,0],[1.15,.4,0],[.85,.42,0]],()=>.085,20,10),c2,m);
 windowAt(sub(m,M(0,.9,1.0,-.06)),.19,c2);windowAt(sub(m,M(0,.9,-1.0,.06,PI)),.19,c2)};
W.put(lathe([[0,0],[.8,0],[1.35,.16],[1.4,.22],[.8,.1],[0,.08]],44),'#fff4dc',M(0,-.02,0));
cup(.06,1,0,'#ffc94f','#fff4dc');cup(1.26,.84,2.4,'#ff7f6b','#fff4dc');cup(2.26,.68,.8,'#5cb8ea','#fff4dc');
W.put(lathe([[0,0],[.75,0],[.78,.08],[0,.1]]),'#fff4dc',M(0,3.14,0));W.put(cyl(.3,.3,.6,24),'#fff0b0',M(0,3.5,0),{glow:1.6});for(let i=0;i<6;i++)W.put(cyl(.03,.03,.62,6),'#e05a4a',M(cos(i*PI/3)*.36,3.52,sin(i*PI/3)*.36));
W.put(lathe([[.55,0],[.5,.08],[.25,.34],[0,.5]]),'#e05a4a',M(0,3.82,0));W.put(ball(.09),'#ffd76a',M(0,4.36,0));}},
conch:{n:'소라 탑',o:[2,1.2],r:1.15,f(){W.put(grid(64,110,(u,v)=>{const a=u*PI*2,b=abs(sin(PI*(v*6.5-u)))**.65,r=1.12*(1-v)**.8*(.7+.36*b);return[cos(a)*r,v*5,-sin(a)*r]}),v=>{const a=atan2(-v.z,v.x)/(PI*2),b=abs(sin(PI*(v.y/5*6.5-a)))**.65;return lerpC('#c65a8e',v.y>3.2?'#fff0dd':'#ffb3c4',b)});
doorAt(M(0,.42,1.06),.34,'#7a4fb0','#fff0dd');windowAt(M(-.18,1.55,.82,-.2,-.15),.16,'#fff0dd');windowAt(M(.14,2.5,.64,-.2,.15),.13,'#fff0dd');windowAt(M(.1,1.6,-.85,0,PI),.16,'#fff0dd');}},
sugar:{n:'설탕통 집',o:[.8,1.15],r:1.1,f(){W.put(lathe([[0,0],[.6,0],[.9,.25],[.95,.7],[.78,1.05],[.72,1.1]],48),v=>{const a=atan2(v.z,v.x);return abs(sin(a*6))>.93&&v.y>.15?C('#ffffff'):C('#8d6bd1')});
W.put(lathe([[.86,0],[.84,.1],[.5,.38],[0,.48]]),'#ffd05a',M(0,1.08,0));W.put(ball(.15),'#ff7f6b',M(0,1.64,0));for(const s of[1,-1])W.put(tor(.22,.065),'#ffd05a',M(s*1,.72,0));
doorAt(M(0,.48,.93,-.02),.32,'#ffd05a','#ffffff');windowAt(M(-.6,.66,.72,0,-.7),.14,'#ffffff');windowAt(M(.6,.66,.72,0,.7),.14,'#ffffff');}},
urchin:{n:'성게 집',o:[.6,1.05],r:1.05,f(){const c1='#ff8d5c',c2='#fff0d0';W.put(grid(60,24,(u,v)=>{const a=u*PI*2,p=v*PI*.5,r=1+.05*abs(cos(a*5));return[cos(a)*cos(p)*r,sin(p)*.95,-sin(a)*cos(p)*r]}),v=>{const a=atan2(v.z,v.x);return (abs(sin(a*5))<.16&&v.y<.88)||(abs(sin(a*5))<.4&&sin(v.y*22)>.6&&v.y<.8)?C(c2):C(c1)});
 W.put(cyl(.13,.17,.32,14),c2,M(.3,1.0,-.1));doorAt(M(0,.36,.99,-.15),.3,c2,'#ffffff');windowAt(M(-.62,.5,.7,-.3,-.72),.14,'#ffffff');windowAt(M(.62,.5,.7,-.3,.72),.14,'#ffffff')}},
clam:{n:'조개 무대',o:[.45,.95],r:1,g:[[0,.5,.1,2]],f(){const fan=(u,v)=>{const a=(u-.5)*2.7,r=v*(1+.045*cos(a*18)),d=sqrt(max(0,1-v*v));return[sin(a)*r,-.42*d+.05*cos(a*18)*v,cos(a)*r*.95-.45]};
const fc=v=>lerpC('#fff3ea','#ff9cb5',hypot(v.x,v.z+.45));W.put(grid(90,14,fan),fc,M(0,.42,0));W.put(grid(90,14,fan),fc,M(0,.46,-.45,-1.12).multiply(M(0,0,.45,0,0,PI)));W.put(ball(.27,28,20),'#fff6f0',M(0,.4,.08),{glow:.8});}},
lamp:{n:'가로등',r:.4,g:[[.36,.95,0,1.5]],f(){W.put(tube([[0,-.1,0],[.02,.7,0],[.06,1.1,0],[.24,1.25,0],[.36,1.12,0]],v=>mix(.05,.025,v),14,8),'#2f7f86');W.put(lathe([[0,.2],[.08,.18],[.13,.05],[.17,-.02]],16),'#ff9cb5',M(.36,.95,0));W.put(ball(.085,14,10),'#fff0b0',M(.36,.95,0),{glow:1.7})}},
branch:{n:'나뭇가지 산호',r:.6,f(){const col='#ff5f7e',go=(p,d,l,r,n)=>{const q=p.clone().addScaledVector(d,l),mid=p.clone().lerp(q,.5).add(V(rr(-.05,.05),0,rr(-.05,.05)));W.put(tube([p.toArray(),mid.toArray(),q.toArray()],v=>mix(r,r*.75,v),4,7),v=>lerpC(col,'#ffffff',clamp(v.y*.22,0,.5)));W.put(ball(r*.8,8,6),lerpC(col,'#ffffff',clamp(q.y*.26,0,.6)).getHex(),M(q.x,q.y,q.z));
 if(n)for(let i=0;i<(n>2?3:2);i++)go(q,d.clone().add(V(rr(-.75,.75),rr(.05,.4),rr(-.75,.75))).normalize(),l*rr(.65,.85),r*.75,n-1)};go(V(0,-.1,0),V(0,1,0),.4,.11,3)}},
tubes:{n:'대롱 산호',r:.5,f(){for(let i=0;i<7;i++){const a=i*2.4,q=sqrt(i/7)*.36,h=rr(.4,1),w=rr(.08,.13),c='#ffc23d',m=M(cos(a)*q,0,sin(a)*q,sin(a)*.2,0,-cos(a)*.2);W.put(lathe([[w*.8,-.1],[w,h*.6],[w*1.2,h],[w*.9,h],[w*.7,h-.12],[0,h-.14]],14),v=>v.y>h-.04?C('#ffffff'):v.y>h-.16&&hypot(v.x,v.z)<w*.85?C('#5a3550'):lerpC(c,'#ffffff',v.y/h*.25),m)}}},
brain:{n:'동글 산호',r:.6,f(){W.put(ball(.55,56,30),v=>lerpC('#9ad14b','#ffffff',sin(v.x*16+sin(v.z*13)*1.6)*cos(v.z*14+sin(v.y*14))>.1?.42:0),M(0,.2,0,0,0,0,1,.75,1))}},
anem:{n:'말미잘',o:[.3,.55],r:.75,f(){W.put(cyl(.5,.38,.35,26),'#b0468f',M(0,.1,0));for(let i=0;i<86;i++){const r=sqrt(i/86)*.5,a=i*2.4,l=rr(.45,.68),dx=cos(a),dz=sin(a);W.put(tube([[dx*r,.22,dz*r],[dx*r*1.35,.22+l*.6,dz*r*1.35],[dx*r*1.65,.22+l,dz*r*1.65]],v=>mix(.05,.04,v),5,6),v=>lerpC('#e86ab4','#ffd9ec',(v.y-.35)*2),0,{a:v=>max(0,v.y-.22)*.16});W.put(ball(.056,8,6),'#fff0a8',M(dx*r*1.65,.22+l,dz*r*1.65),{a:l*.16,glow:.35})}}},
kelp:{n:'큰 해초',r:.4,f(){const h=6,c='#3f9c4a',w=a=>max(0,a)*.055,lean=.2;W.put(tube([[0,-.1,0],[lean*.4,h*.35,.1],[lean,h*.7,-.05],[lean*1.2,h,0]],v=>mix(.05,.02,v),22,6),c,0,{a:v=>w(v.y)});
 for(let y=.4;y<h;y+=.34){const s=rr(.35,.6)*(1-.35*y/h),lx=lean*(y/h);W.put(grid(3,6,(u,v)=>{const t=sin(PI*min(1,v*1.02+.04))**.8*.12;return[v*s,v*s*.75-(v*v)*s*.35+.02*sin(v*9),(u-.5)*t*2]}),v=>lerpC(c,'#d8f07a',v.x*1.1),M(lx,y,0,0,y*8,0),{a:w(y)})}}},
star:{n:'불가사리',r:.35,f(){W.put(grid(60,8,(u,v)=>{const a=u*PI*2,r=v*(.14+.12*(cos(a*5)*.5+.5)**1.3);return[cos(a)*r,.07*(1-v*v)+.02,-sin(a)*r]}),v=>lerpC('#ffffff','#ff6b4a',hypot(v.x,v.z)*9))}},
spoon:{n:'숟가락',r:.35,f(){W.put(tube([[0,-.2,0],[.03,1,0],[-.02,2.1,0]],()=>.055,10,8),'#dfe8ee');W.put(ball(.36,24,16),'#f4fafc',M(-.02,2.5,0,0,0,0,1,1.35,.28));}}};
// 색 바꾸기: 흰색과 불빛은 두고 색상만 돌린다
const HUE=[0,.12,.45,.72],geos={};
function geoOf(t,v){const k=t+v;if(geos[k])return geos[k];if(!geos[t+0]){const w=W;W=new B();TY[t].f();geos[t+0]=W.geo();geos[t+0].computeBoundingSphere();W=w}if(!v)return geos[k];const g=geos[t+0].clone(),a=g.attributes.color,e=g.attributes.ex,c=new T.Color(),h={};for(let i=0;i<a.count;i++)if(e.getY(i)<.5){c.fromBufferAttribute(a,i).getHSL(h);c.setHSL((h.h+HUE[v])%1,h.s,h.l);a.setXYZ(i,c.r,c.g,c.b)}return geos[k]=g}
const DEF=[['pot',-1.75,-1.1,.32,1,0],['tower',3,-1.9,.5,1,0],['conch',.85,-3,0,1,0],['sugar',3.15,1.15,-.35,1,0],['urchin',-3.75,1.5,.5,.86,0],['urchin',1.05,.1,-.15,.68,2],['clam',-1.35,2.5,.15,.92,0],['spoon',-4.25,-1.2,.5,1,0],['anem',1.2,2.75,0,1,0],
...[[-.35,1.0],[1.55,2.35],[-2.65,2.5],[2,.35],[-.35,3.2]].map(([x,z],i)=>['lamp',x,z,i*1.3,1,0]),
...[[-4.2,2.95,0,.8],[4.2,-.5,1,.95],[-.55,-3.3,0,1.5],[4.2,2.7,3,.8],[-3.4,-3.2,1,1.5],[2.35,3.25,1,.65],[-4.3,.2,3,.85]].map(([x,z,v,k],i)=>['branch',x,z,i*1.7,k,v]),
...[[-3.1,3.25,0],[4.05,.35,2],[1.9,-3.3,3],[-2.3,-3.5,2],[3.6,2.45,0]].map(([x,z,v],i)=>['tubes',x,z,i*1.1,1,v]),
...[[-2.5,3.1,.75,0],[2.75,2.95,.6,3],[4.1,-3,1.25,0],[-4.1,-2.5,1,3],[.95,3.5,.5,1]].map(([x,z,k,v],i)=>['brain',x,z,i,k,v]),
...[[-4.35,-2.9,1.2],[-3.9,-3.4,1],[-4.5,-1.9,.85],[4.4,-2.5,1.12],[4.1,-3.4,1.25],[2.2,-3.7,.72],[-1.3,-3.75,.88],[4.5,1.2,.45],[-4.6,2.4,.42]].map(([x,z,k],i)=>['kelp',x,z,i*1.9,k,0]),
...[[.75,3.75,0],[-3.2,2.55,1],[2.6,2.3,3],[-.45,1.95,1]].map(([x,z,v],i)=>['star',x,z,i,1,v])];
DEF.push(...[[-3,-2.2,0,1.15],[-1,-2.8,0,1.15],[1,-2.8,0,1.15],[3,-2.2,0,1.05]].map(([x,z,a,k])=>['column',RP[0]+x,RP[1]+z,a,k,0]),['stump',RP[0]-3.4,RP[1]+1,0,1,0],['stump',RP[0]+3.2,RP[1]+.8,1,1.2,0],['arch',RP[0],RP[1]+.2,0,1.1,0],['jar',RP[0]-1.9,RP[1]+2.2,.4,1,0],['jar',RP[0]+1.6,RP[1]+2.5,2.4,1.2,0],['jar',RP[0]+2.5,RP[1]+1.9,4,.8,0],['jar',-6.2,3.3,1,1,0],['jar',5.8,3.4,3,.9,0],['branch',RP[0]-2.8,RP[1]+3,0,1,0],['brain',RP[0]+3.6,RP[1]+2.8,1,1.1,1],['anem',RP[0]+.2,RP[1]+3.3,2,1,3],['tubes',RP[0]-3.9,RP[1]-1,0,1.2,2],['kelp',-7,-4,1,1.2,0],['kelp',-6.3,-5,2,1,0],['kelp',7,-5.2,3,1.3,0],['branch',-6.8,1,0,1.3,1],['branch',6.6,.4,2,1.2,3],['tubes',-5.9,-.8,1,1.2,0],['star',5.4,2.2,0,1,0]);
// 조약돌 길
const road=[[-1.2,.75],[-.9,1.15],[-.45,1.45],[.1,1.6],[.65,1.55],[1.2,1.5],[1.75,1.65],[2.2,1.95],[-1.6,1.3],[-2.1,1.5],[-2.6,1.85],[.35,2.0],[.4,2.5],[.3,3.0],[.2,3.5]];
road.forEach(([x,z])=>{for(let i=0;i<4;i++){const a=x+rr(-.26,.26),b=z+rr(-.2,.2);at(a,b);W.put(ball(1,12,6),['#e9b7a0','#cfd8d8','#f6d9a8','#b9cfd6'][i],M(0,.01,0,0,rr(0,3),0,rr(.12,.2),.05,rr(.1,.16)))}});
/* ---------- 산호와 해초 ---------- */
for(let i=0;i<26;i++){const a=rr(0,6.3),x=cos(a)*rr(3.6,4.5),z=sin(a)*rr(3,3.8);const[q,w]=inset(x,z);at(q,w,rr(0,6));W.put(new T.IcosahedronGeometry(rr(.1,.28),1),['#8c7fa8','#6f8fa8','#a88f9f'][i%3],M(0,.04,0,rr(0,3),0,0,1,.7,1))}
for(let i=0;i<30;i++){const x=rr(-4.5,4.5),z=rr(2.3,3.9);if(abs(x-1.2)<.8||abs(x+1.35)<1||hypot(x-.3,z-3)<.6)continue;const[a,b]=inset(x,z);at(a,b,rr(0,6));for(let k=0;k<5;k++){const l=rr(.22,.5),d=k*1.26;W.put(grid(1,5,(u,v)=>[cos(d)*v*v*.16+(u-.5)*.07*(1-v),v*l,sin(d)*v*v*.16]),v=>lerpC('#3fa66a','#b6ec7f',v.y*2),0,{a:v=>v.y*.12})}}
W.base=new T.Matrix4();
const solid=mat('solid'),town=new T.Mesh(W.geo(),solid);town.castShadow=town.receiveShadow=true;town.frustumCulled=false;tank.add(town);
const items=[],things=new T.Group();tank.add(things);let anem=V(1.2,1,2.75),spout=null,pearl=null,towerAt=null;
function seat(i){const p=i.m.position;p.set(i.x,ground(i.x,i.z)-.02,i.z);i.m.rotation.y=i.r;i.m.scale.setScalar(i.s)}
function addItem(a){const[t,x,z,ro,k,v]=a;if(!TY[t])return null;const m=new T.Mesh(geoOf(t,v),solid);m.castShadow=m.receiveShadow=true;const i={t,x,z,r:ro,s:k,v,m,pop:0};m.userData.i=i;things.add(m);items.push(i);seat(i);return i}
const local=(i,x,y,z)=>V(x,y,z).multiplyScalar(i.s).applyAxisAngle(V(0,1,0),i.r).add(i.m.position);
function arrange(){obst.length=0;obst.push(...still0);const gp=[],gs=[];const find=t=>items.find(i=>i.t==t);for(const i of items){const y=i.m.position.y,d=TY[i.t];if(d.o)obst.push([i.x,y+d.o[0]*i.s,i.z,d.o[1]*i.s]);for(const[a,b,c,e]of d.g||[]){gp.push(...local(i,a,b,c).toArray());gs.push(e*i.s)}}
 const g=halo.geometry.attributes;for(let k=0;k<NG;k++){g.position.setXYZ(k,gp[k*3]||0,gp[k*3+1]||-9,gp[k*3+2]||0);g.s.setX(k,gs[k]||0)}g.position.needsUpdate=g.s.needsUpdate=true;
 let i=find('anem');anem=i?local(i,0,.7,0):V(1.2,1.2,2.4);i=find('pot');spout=i?local(i,2.85,2.6,0):null;i=find('clam');pearl=i?local(i,0,.5,.1):null;i=find('tower');towerAt=i?local(i,0,3.5,0):null;beam.visible=!!i;if(i){beam.position.copy(towerAt);beam.scale.setScalar(i.s);pl[1].position.copy(towerAt).add(V(-.6,.2,.9))}R.shadowMap.needsUpdate=true}
const setItems=l=>{while(items.length)things.remove(items.pop().m);l.forEach(addItem);arrange()};


/* ---------- 물과 유리 ---------- */
const shader=(v,f,o={})=>new T.ShaderMaterial({uniforms:{uT:U.t,uN:U.night,...o.u},vertexShader:v,fragmentShader:f,...o.m});
const VW=`varying vec3 vP,vN,vE;void main(){vP=position;vN=normalize(normalMatrix*normal);vec4 m=modelViewMatrix*vec4(position,1.);vE=-m.xyz;gl_Position=projectionMatrix*m;}`;
const SEA={value:C('#2f9fd0')},SKY={value:C('#a5ecf2')};
const dome=new T.Mesh(new T.SphereGeometry(120,32,24),shader(`varying vec3 d;void main(){d=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`varying vec3 d;uniform vec3 uA,uB;uniform float uN;void main(){vec3 n=normalize(d);vec3 c=mix(uA,uB,smoothstep(.02,.75,n.y)*.9);float s=max(0.,dot(n,normalize(vec3(-.35,.9,-.3))));c+=vec3(.5,.5,.38)*pow(s,14.)*(1.-uN*.6);gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}`,{u:{uA:SEA,uB:SKY},m:{side:T.BackSide,depthWrite:false}}));dome.renderOrder=-5;dome.frustumCulled=false;scene.add(dome);
const surf=new T.Mesh(new T.PlaneGeometry(190,190,60,60).rotateX(-PI/2).translate(0,TOP,0),shader(`uniform float uT;varying vec3 vP;varying float vD;void main(){vec3 p=position;p.y+=.14*sin(p.x*.7+uT*1.1)+.1*sin(p.z*.9-uT*.9);vP=p;vec4 m=modelViewMatrix*vec4(p,1.);vD=length(m.xyz);gl_Position=projectionMatrix*m;}`,`varying vec3 vP;varying float vD;uniform float uT,uN;${CAUS}void main(){float c=caus(vP.xz*.42,uT*.8);vec3 k=mix(mix(vec3(.25,.75,.86),vec3(1.),c),mix(vec3(.07,.14,.42),vec3(.5,.6,1.),c),uN);gl_FragColor=vec4(k,(.3+c*.6)*smoothstep(70.,14.,vD));
#include <colorspace_fragment>
}`,{m:{transparent:true,depthWrite:false,side:T.DoubleSide}}));surf.renderOrder=2;tank.add(surf);
// 햇살
const ray=new T.Mesh((()=>{const g=[];const b=new B();for(let i=0;i<22;i++){const x=-21+i*2,z=-11+((i*37)%50)/2.6,w=.6+((i*13)%5)*.22;b.put(grid(1,1,(u,v)=>[x+(u-.5)*w*(2.4-1.4*v)-(1-v)*3.4,v*TOP,z]),'#ffffff',0,{a:i})}return b.geo()})(),shader(`attribute vec2 ex;varying float vY,vI;void main(){vY=position.y/${TOP.toFixed(1)};vI=ex.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`varying float vY,vI;uniform float uT,uN;void main(){float a=pow(vY,1.6)*(.5+.5*sin(uT*.5+vI*2.1))*.11*(1.-uN*.6);gl_FragColor=vec4(mix(vec3(.8,1.,.9),vec3(.5,.6,1.),uN),a);}`,{m:{transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}}));ray.renderOrder=3;tank.add(ray);
// 빛 번짐, 등대 빛
const NG=120;
const pts=(arr,size)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(arr,3));g.setAttribute('s',new T.Float32BufferAttribute(size,1));return g};
const PX={value:1};
const halo=new T.Points(pts(Array(NG*3).fill(0),Array(NG).fill(0)),shader(`attribute float s;uniform float uP;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=s*uP/-m.z;}`,`uniform float uN;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(1.,.78,.4,pow(max(0.,1.-d),2.4)*uN*.75);}`,{u:{uP:PX},m:{transparent:true,depthWrite:false,blending:T.AdditiveBlending}}));halo.frustumCulled=false;halo.renderOrder=4;tank.add(halo);
const beam=new T.Mesh(new T.CylinderGeometry(.12,.85,4.6,24,1,true).translate(0,-2.3,0).rotateZ(PI/2),shader(`varying float vL;void main(){vL=position.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,`varying float vL;uniform float uN;void main(){gl_FragColor=vec4(1.,.85,.5,pow(1.-clamp(abs(vL)/4.6,0.,1.),1.6)*.26*uN);}`,{m:{transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending}}));beam.renderOrder=4;tank.add(beam);
// 거품과 먹이
const NB=170,bub=[...Array(NB)].map(()=>({x:0,y:-9,z:0,s:0,w:0}));let bi=0;
const bg=pts(Array(NB*3).fill(0),Array(NB).fill(0)),bubs=new T.Points(bg,shader(`attribute float s;uniform float uP;void main(){vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=s*uP/-m.z;}`,`uniform float uN;void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);if(d>1.)discard;float r=smoothstep(.55,.95,d)*smoothstep(1.,.93,d);float h=smoothstep(.3,.12,length(p-vec2(-.38,-.4)));gl_FragColor=vec4(mix(vec3(1.),vec3(.8,.88,1.),uN),r*.75+h*.9+.08);}`,{u:{uP:PX},m:{transparent:true,depthWrite:false}}));bubs.frustumCulled=false;bubs.renderOrder=5;tank.add(bubs);
const blow=(x,y,z,n=1,sp=.1)=>{for(let i=0;i<n;i++){const b=bub[bi=(bi+1)%NB];b.x=x+(random()-.5)*sp;b.y=y+(random()-.5)*sp;b.z=z+(random()-.5)*sp;b.s=.06+random()*.15;b.w=random()*6}};
const food=[],foodM=new T.InstancedMesh(ball(.06,8,6),new T.MeshStandardMaterial({color:'#ff8a3d',emissive:'#a03a10'}),40);foodM.count=0;foodM.frustumCulled=false;tank.add(foodM);

/* ---------- 해초밭, 배, 바다거북 ---------- */
{const b=new B();for(let k=0;k<9;k++){const a=k*2.4,l=.8+(k*37%10)*.07,q=.05+(k%3)*.07;b.put(grid(1,6,(u,v)=>[cos(a)*(q+v*v*.32)+(u-.5)*.085*(1-v*.8)*-sin(a),v*l-.05,sin(a)*(q+v*v*.32)+(u-.5)*.085*(1-v*.8)*cos(a)]),v=>lerpC('#1f7a52','#a6e070',v.y*.85),0,{a:v=>max(0,v.y)*.2})}
 const N=760,g=new T.InstancedMesh(b.geo(),solid,N);let n=0;for(let t=0;t<9000&&n<N;t++){const x=rr(-27,27),z=rr(-17,17),h=hypot(x,z);if(h<7.4||hypot(x-RP[0],z-RP[1])<5.2)continue;if(sin(x*.42+1)*cos(z*.38+x*.1)+rr(-.25,.25)<.12)continue;if(still0.some(o=>hypot(o[0]-x,o[2]-z)<o[3]*.95))continue;const k=rr(.8,1.6);g.setMatrixAt(n++,M(x,ground(x,z),z,0,rr(0,6),0,k,k*rr(.8,1.25),k))}g.count=n;g.frustumCulled=false;tank.add(g)}
const boats=[[-4,2.5,1.1],[13,-9,.8],[-17,-6,.7]].map(([x,z,k],i)=>{const b=new B();b.put(grid(40,14,(u,v)=>{const a=u*PI*2,p=v*PI/2,t=cos(a);return[t*cos(p)*2.6*(t>0?1.15:1),-sin(p)*.75+.35,-sin(a)*cos(p)*.95*(1-.35*max(0,t)**3)]}),v=>v.y>.02&&v.y<.2?C('#2468d8'):C('#ffffff'),M(0,0,0,0,0,0,k));b.put(new T.BoxGeometry(1,.5,.06),'#c9683c',M(-1.2*k,-.6*k,0,0,0,0,k*.5));const m=new T.Mesh(b.geo(),solid);m.position.set(x,TOP,z);m.rotation.y=i*1.9+.4;tank.add(m);return m});
const turtle=new T.Group(),fl=[];{const b=new B();b.put(ball(1,48,28),v=>{if(v.y<-.12)return C('#fff0c8');const a=atan2(v.z,v.x),q=hypot(v.x,v.z);const l=abs(sin(a*4.5))<.14||abs(q-.52)<.035||q>.95;return l?C('#f4d390'):lerpC('#9c5a2c','#d98a45',v.y)},M(0,0,0,0,0,0,1,.42,.82));b.put(ball(.3,24,16),'#e0a45c',M(1.12,.08,0,0,0,0,1.15,.85,.85));b.put(ball(.2,16,10),'#e0a45c',M(.92,.02,0));for(const k of[1,-1]){b.put(ball(.075,14,10),'#ffffff',M(1.27,.16,k*.19));b.put(ball(.05,12,8),'#15161f',M(1.3,.17,k*.225))}turtle.add(new T.Mesh(b.geo(),solid));
 for(const[x,z,l]of[[.55,.6,1.05],[.55,-.6,1.05],[-.72,.5,.55],[-.72,-.5,.55]]){const f=new B(),k=Math.sign(z);f.put(grid(8,12,(u,v)=>[-(v*v)*l*.62+(u-.5)*.46*sin(PI*min(1,v*.86+.16))*(l>1?1:.8),.02*sin(u*PI),k*v*l]),v=>lerpC('#e0a45c','#a8642f',abs(v.z)/l*.9),0);const m=new T.Mesh(f.geo(),solid);m.position.set(x,-.04,z);m.userData={k,b:l<1};turtle.add(m);fl.push(m)}tank.add(turtle)}
const tpath=new T.CatmullRomCurve3([[-6,5.5,4.5],[2,7,5.5],[9,6.5,3],[16,7.5,-1],[10,8,-8.5],[2,9.5,-6.5],[-5,8,-6],[-13,7,-3],[-12,6,3]].map(p=>V(...p)),true);
/* ---------- 빛 ---------- */
const hemi=new T.HemisphereLight('#d8ffff','#d8a880',2),sun=new T.DirectionalLight('#fff1d0',2.6),pl=[new T.PointLight('#ffb650',0,7,1.4),new T.PointLight('#ffb650',0,6,1.4),new T.PointLight('#6a7bff',0,12,1)];
sun.position.set(-9,30,14);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);Object.assign(sun.shadow.camera,{left:-20,right:20,top:17,bottom:-17,near:1,far:60});sun.shadow.bias=-.0006;sun.shadow.normalBias=.05;sun.shadow.radius=4;
pl[0].position.set(0,1.9,1.5);pl[2].position.set(0,8,2);scene.add(hemi,sun,...pl);
R.shadowMap.enabled=true;R.shadowMap.type=T.PCFSoftShadowMap;R.shadowMap.autoUpdate=false;R.shadowMap.needsUpdate=true;R.setClearColor('#2f9fd0',1);
scene.fog=new T.Fog('#2f9fd0',10,50);

/* ---------- 물고기 ---------- */
function fishGeo(o){const b=new B(),N=64,A=28;
 b.put(grid(A,N,(u,v)=>{const a=u*PI*2,h=o.h(v),w=o.w(v);return[.5-v*o.len,sin(a)*h+(o.cy?o.cy(v):0),cos(a)*w]}),p=>o.col((.5-p.x)/o.len,p.y,p.z));
 const fin=(pts,c,e,z=0,flap=0,rot)=>{const n=pts.length,cx=pts.reduce((s,p)=>s+p[0],0)/n,cy=pts.reduce((s,p)=>s+p[1],0)/n;const q=[],cc=[];const k=.8,I=p=>[cx+(p[0]-cx)*k,cy+(p[1]-cy)*k];
  for(let i=0;i<n;i++){const p=pts[i],r=pts[(i+1)%n],a=I(p),d=I(r);const add=(...t)=>t.forEach(([s,col])=>{q.push(s[0],s[1],0);cc.push(C(col))});add([[cx,cy],c],[a,c],[d,c],[a,e],[p,e],[r,e],[a,e],[r,e],[d,e])}
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(q,3));g.computeVertexNormals();let i=0;b.put(g,()=>cc[i++],rot||M(0,0,z),{a:flap?p=>flap*max(0,-p.x):0})};
 const sp=(p,n=26)=>new T.CatmullRomCurve3(p.map(a=>V(a[0],a[1],0)),true,'catmullrom',.5).getPoints(n).slice(0,-1).map(v=>[v.x,v.y]);
 for(const f of o.fins)fin(sp(f[0]),f[1],f[2]);
 for(const s of[1,-1]){fin(sp([[.02,.02],[-.2,.1],[-.27,-.02],[-.18,-.1]],18),o.pec[0],o.pec[1],0,.35,M(o.px,o.py,s*o.pz,0,s*.75,0,o.ps||1));
  const ez=o.eye[2]*s,r=o.eye[3];b.put(ball(r,18,12),'#ffffff',M(o.eye[0],o.eye[1],ez,0,0,0,1,1,.6));b.put(ball(r*.72,16,10),'#15161f',M(o.eye[0]+r*.12,o.eye[1],ez+s*r*.28,0,0,0,1,1,.6));b.put(ball(r*.24,8,6),'#ffffff',M(o.eye[0]+r*.3,o.eye[1]+r*.28,ez+s*r*.66),{glow:.5})}
 if(o.extra)o.extra(b);return b.geo()}
const prof=(H,k=.5,tail=.1)=>v=>H*max(.001,sin(PI*min(1,v**k*1.0)))**.75*(1-tail*0)+H*tail*smooth(.6,.95,v)*(v<.999?1:.4);
const band=(v,c,w)=>abs(v-c)<w;
const SP=[
{n:'흰동가리',p:'말미잘 촉수 사이에 숨어 살아요.',size:.82,sp:.9,f:5,geo:()=>fishGeo({len:.95,h:prof(.235,.75,.3),w:prof(.135,.65,.15),col:(v,y)=>{const q=v+y*y*1.2*(v<.4?-1:1)*.6;for(const[c,w]of[[.25,.05],[.54,.062],[.87,.035]]){if(band(q,c,w))return C('#ffffff');if(band(q,c,w+.02))return C('#1b1420')}return lerpC('#ff5a12','#ff8f2e',.5-y*2)},
 fins:[[[[-.0,.2],[.14,.2],[.06,.33],[-.1,.32],[-.2,.28],[-.32,.27],[-.32,.1]],'#ff6d1a','#1b1420'],[[[-.12,-.18],[-.18,-.32],[-.3,-.28],[-.32,-.1]],'#ff6d1a','#1b1420'],[[[-.4,.07],[-.58,.18],[-.68,.12],[-.7,0],[-.68,-.12],[-.58,-.18],[-.4,-.07]],'#ff6d1a','#1b1420']],pec:['#ff7d24','#1b1420'],px:.14,py:-.05,pz:.12,eye:[.33,.055,.085,.062]})},
{n:'나비고기',p:'눈을 지나는 까만 줄로 진짜 눈을 숨겨요.',size:.92,sp:.75,f:7,geo:()=>fishGeo({len:.95,h:v=>v<.14?.045+.06*v:prof(.36,1.0,.12)(clamp((v-.07)/.93,0,1))+.03,w:prof(.1,.7,.15),col:(v,y)=>{if(band(v+y*.1,.235,.035))return C('#1b1420');if(v>.86&&v<.93)return C('#1b1420');return v<.2?C('#fff6da'):abs(sin((v*9+y*7)*2.2))<.18&&v<.75?C('#f0a020'):lerpC('#fffbe8','#ffd21f',(v-.22)*2+y)},
 fins:[[[[.08,.33],[-.05,.45],[-.25,.47],[-.42,.34],[-.4,.1],[-.1,.28]],'#ffc400','#1b1420'],[[[.02,-.33],[-.15,-.46],[-.32,-.43],[-.42,-.28],[-.4,-.1],[-.1,-.28]],'#ffc400','#1b1420'],[[[-.4,.06],[-.56,.15],[-.64,.1],[-.64,-.1],[-.56,-.15],[-.4,-.06]],'#fff6da','#ffc400']],pec:['#fff2b8','#ffd21f'],px:.1,py:-.06,pz:.09,eye:[.275,.07,.05,.05]})},
{n:'파랑돔',p:'작지만 여럿이 모이면 씩씩해요.',size:.6,sp:1.25,f:22,geo:()=>fishGeo({len:.95,h:prof(.2,.8,.22),w:prof(.105,.65,.15),col:(v,y)=>v>.76?lerpC('#2b8cff','#ffe14a',(v-.76)*12):lerpC('#0b4dff','#39c4ff',.45+y*2.4),
 fins:[[[[.1,.16],[.02,.27],[-.2,.27],[-.36,.2],[-.3,.08]],'#1560ff','#59d6ff'],[[[-.05,-.16],[-.2,-.27],[-.36,-.2],[-.3,-.08]],'#1560ff','#59d6ff'],[[[-.38,.06],[-.6,.2],[-.72,.2],[-.6,0],[-.72,-.2],[-.6,-.2],[-.38,-.06]],'#ffe14a','#fff3a0']],pec:['#ffe14a','#fff3a0'],px:.12,py:-.04,pz:.09,eye:[.33,.045,.067,.052]})},
{n:'만다린피시',p:'비늘 대신 미끌미끌한 점액이 몸을 덮어요.',size:.74,sp:.45,f:3,geo:()=>fishGeo({len:.95,h:prof(.17,.62,.4),w:prof(.15,.5,.25),col:(v,y,z)=>{const q=sin(v*26+sin(y*22+v*5)*1.7+abs(z)*12);return v<.2?(sin(v*60+y*40)>.2?C('#20c4b0'):C('#ff9a2e')):q>.35?C('#ff7a1f'):q>.12?C('#123a9c'):C('#1c8dff')},
 fins:[[[[.16,.13],[.14,.36],[.06,.42],[.02,.3],[0,.13]],'#ff7a1f','#1c8dff'],[[[-.05,.12],[-.1,.3],[-.3,.32],[-.4,.18],[-.36,.06]],'#1c8dff','#ff7a1f'],[[[-.1,-.1],[-.18,-.24],[-.34,-.22],[-.36,-.06]],'#20c4b0','#1c8dff'],[[[-.38,.09],[-.55,.17],[-.7,.12],[-.74,0],[-.7,-.12],[-.55,-.17],[-.38,-.09]],'#ff7a1f','#1c8dff']],pec:['#20c4b0','#ff9a2e'],px:.16,py:-.06,pz:.13,ps:1.2,eye:[.32,.12,.085,.068]})},
{n:'복어',p:'놀라면 물을 삼켜 몸을 부풀려요. 톡 건드려 보세요.',size:.82,sp:.55,f:3,puff:1,geo:()=>fishGeo({len:.9,h:v=>prof(.3,.62,.16)(v),w:v=>prof(.28,.62,.14)(v),col:(v,y,z)=>y<-.07?C('#fff8e6'):sin(v*34+z*9)*sin(z*30+v*8+y*12)>.35?C('#8a5a2c'):lerpC('#ffe9a6','#f5b942',y*3+.3),
 fins:[[[[-.18,.2],[-.24,.34],[-.36,.32],[-.36,.14]],'#f5b942','#ffe9a6'],[[[-.2,-.18],[-.26,-.3],[-.36,-.28],[-.36,-.12]],'#f5b942','#ffe9a6'],[[[-.36,.06],[-.52,.14],[-.62,.1],[-.62,-.1],[-.52,-.14],[-.36,-.06]],'#f5b942','#ffe9a6']],pec:['#ffd978','#fff3cf'],px:.1,py:-.03,pz:.26,eye:[.27,.1,.19,.085],extra:b=>{for(let i=0;i<60;i++){const y=1-2*(i+.5)/60,r=sqrt(1-y*y),a=i*2.4,d=V(cos(a)*r,y,sin(a)*r);if(d.x>.62)continue;b.put(new T.ConeGeometry(.013,.06,5),'#fff8e6',new T.Matrix4().compose(V(.09+d.x*.33,d.y*.29,d.z*.27),new T.Quaternion().setFromUnitVectors(V(0,1,0),d),V(1,1,1)))}b.put(tor(.035,.014,PI*2,16),'#d9765a',M(.49,-.02,0,0,PI/2,0))}})},
{n:'보름달물해파리',p:'몸의 약 95퍼센트가 물이에요.',size:.95,f:8,jelly:1,s:'달해파리'},
{n:'노을해파리',p:'긴 촉수로 작은 먹이를 붙잡아요.',size:.9,f:5,jelly:2}];
const MAXN=60,fishMat=mat('fish',{roughness:.42});
// 해파리: 갓, 입다리, 촉수를 하나로 합친 형태
function jellyGeo(k){const b=new B();const c1=k==1?'#bfe4ff':'#ffb347',c2=k==1?'#ffffff':'#ff6a3d',H=k==1?.55:.78;
 b.put(grid(64,22,(u,v)=>{const a=u*PI*2,p=v*PI*.54,r=sin(p)*(1+.025*cos(a*16)*v*v);return[cos(a)*r,cos(p)*H,-sin(a)*r]}),v=>{const a=atan2(v.z,v.x),r=hypot(v.x,v.z);return k==1?lerpC(c1,c2,r>.9?1:0):(abs(sin(a*8))<.28&&r>.25?C('#d8401f'):lerpC('#ffd27a',c1,r))},0,{glow:0});
 b.put(grid(48,10,(u,v)=>{const a=u*PI*2,p=v*PI*.5,r=sin(p)*.86;return[cos(a)*r,cos(p)*H*.62-.02,-sin(a)*r]}),c1,0,{glow:0});
 if(k==1)for(let i=0;i<4;i++)b.put(tor(.17,.05,PI*1.55,22),'#ff6fae',M(cos(i*PI/2+.78)*.32,.27,sin(i*PI/2+.78)*.32,PI/2,0,-i*PI/2),{glow:1});
 const n=k==1?44:20,L=k==1?.75:3;for(let i=0;i<n;i++){const a=i/n*PI*2,l=L*(.75+.25*sin(i*5.3)),r=.97;b.put(grid(1,16,(u,v)=>[cos(a)*r+(u-.5)*.035*(1-v*.7)*-sin(a),-.06-v*l,sin(a)*r+(u-.5)*.035*(1-v*.7)*cos(a)]),k==1?'#ffffff':'#ff8a4a',0,{a:v=>-v.y,glow:.5})}
 for(let i=0;i<4;i++){const a=i*PI/2+.4,l=k==1?1.05:2.3;b.put(grid(4,36,(u,v)=>{const w=(k==1?.13:.2)*(1-v*.75),f=sin(v*34+i)*.06*(abs(u-.5)*2);return[cos(a)*(.12+.1*v)+(u-.5)*w*2*-sin(a)+f*cos(a),.1-v*l,sin(a)*(.12+.1*v)+(u-.5)*w*2*cos(a)+f*sin(a)]}),k==1?'#e6f4ff':'#fff0d8',0,{a:v=>max(0,-v.y),glow:.75})}
 return b.geo()}
const JV=`attribute vec2 ex,ph;attribute vec3 color;varying vec3 vC,vN,vE;varying float vG;uniform float uT;
void main(){vec3 p=position;float q=fract(ph.x);float c=q<.3?smoothstep(0.,.3,q):1.-smoothstep(.3,1.,q);
float rim=clamp(1.-p.y*1.4,0.,1.);float s=1.-.24*c*rim;if(p.y>-.05||ex.x<.001){p.xz*=s;p.y*=1.+.16*c;}else p.xz*=mix(.76,1.,1.-c);
float a=ex.x;p.x+=sin(uT*1.2-a*1.9+ph.y+position.z*2.)*a*.11;p.z+=cos(uT*1.0-a*1.7+ph.y+position.x*2.)*a*.11;p.y+=c*.07*min(a,1.);
vec4 m=modelViewMatrix*instanceMatrix*vec4(p,1.);vN=normalize(normalMatrix*mat3(instanceMatrix)*normal);vE=-m.xyz;vC=color;vG=ex.y;gl_Position=projectionMatrix*m;}`;
const jellyMat=shader(JV,`varying vec3 vC,vN,vE;varying float vG;uniform float uN;void main(){float f=pow(1.-abs(dot(normalize(vN),normalize(vE))),1.6);vec3 c=vC*mix(.95,1.25,uN)+vec3(.35,.5,.6)*f*.5;gl_FragColor=vec4(c,clamp(.2+f*.6+vG*.42,0.,.92));
#include <colorspace_fragment>
}`,{m:{transparent:true,depthWrite:false,side:T.DoubleSide}});
SP.forEach((s,i)=>{const g=s.jelly?jellyGeo(s.jelly):s.geo();s.ph=new T.InstancedBufferAttribute(new Float32Array(MAXN*2),2);s.ph.setUsage(T.DynamicDrawUsage);g.setAttribute('ph',s.ph);s.m=new T.InstancedMesh(g,s.jelly?jellyMat:fishMat,MAXN);s.m.count=0;s.m.frustumCulled=false;if(s.jelly)s.m.renderOrder=3+.1*i;tank.add(s.m)});
// 찻잔을 쓴 소라게
const H=new B();H.put(lathe([[0,0],[.18,0],[.3,.12],[.36,.46],[.33,.46],[0,.1]],30),v=>v.y>.36?C('#ffffff'):C('#ff7f6b'),M(0,.62,0,PI,0,.35));H.put(tor(.13,.035),'#ffffff',M(-.36,.36,0));H.put(ball(.2,18,12),'#ff9a5c',M(.16,.17,0,0,0,0,1.1,.75,1));
for(const s of[1,-1]){H.put(tube([[.26,.22,s*.08],[.31,.36,s*.1],[.32,.46,s*.1]],()=>.018,5,6),'#ff9a5c');H.put(ball(.06),'#ffffff',M(.33,.48,s*.1));H.put(ball(.038),'#15161f',M(.37,.49,s*.1));H.put(ball(.09,14,10),'#ff6b3d',M(.4,.13,s*.17,0,0,0,1.2,.8,.8));for(let i=0;i<3;i++)H.put(tube([[.1-i*.12,.14,s*.12],[.1-i*.14,.2,s*.28],[.08-i*.16,0,s*.36]],()=>.022,6,6),'#e8743d')}
const crab=new T.Mesh(H.geo(),solid);tank.add(crab);const cpath=new T.CatmullRomCurve3([[-2.4,1.75],[-1.1,1.15],[0,1.65],[1.2,1.55],[2,1.95],[1,1.75],[.35,2.4],[.2,3.4],[-.2,2.6],[-.5,1.7]].map(p=>V(p[0],0,p[1])),true);

/* ---------- 움직임 ---------- */
const acts=[];let lure=null,playT=4,focus=null,playN=0;
const FX=90,fx=[...Array(FX)].map(()=>({x:0,y:0,z:0,s:0,l:0,v:0,k:0}));let fi=0;
const fg=pts(Array(FX*3).fill(0),Array(FX).fill(0));fg.setAttribute('k',new T.Float32BufferAttribute(Array(FX*2).fill(0),2));
const fxm=new T.Points(fg,shader(`attribute float s;attribute vec2 k;varying vec2 vK;uniform float uP;void main(){vK=k;vec4 m=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*m;gl_PointSize=s*uP/-m.z;}`,`varying vec2 vK;void main(){vec2 p=(gl_PointCoord*2.-1.)*vec2(1.15,-1.15);float a;vec3 c;if(vK.x<.5){p=p*1.16+vec2(0.,.1);float q=p.x*p.x+p.y*p.y-1.;a=smoothstep(.05,-.05,q*q*q-p.x*p.x*p.y*p.y*p.y);c=vec3(1.,.28,.45);}else if(vK.x<1.5){float n=atan(p.x,p.y),d=length(p);a=smoothstep(.04,-.04,d-.62-.3*cos(n*5.));c=vec3(1.,.83,.25);}else{float d=length(p);a=pow(max(0.,1.-d),2.)*.9+smoothstep(.2,.1,d);c=vec3(1.,.95,.7);}gl_FragColor=vec4(c,a*vK.y);if(gl_FragColor.a<.02)discard;}`,{u:{uP:PX},m:{transparent:true,depthWrite:false}}));fxm.frustumCulled=false;fxm.renderOrder=7;tank.add(fxm);
const spark=(k,p,sz=.4,v=.6,l=1.5)=>{const f=fx[fi=(fi+1)%(FX-1)];Object.assign(f,{k,x:p.x+(random()-.5)*.25,y:p.y+.2,z:p.z,s:sz,v,l,m:l})};
const eggs=[],EC=['#ff9a4a','#ffd94a','#6ab8ff','#4ad0c0','#ffe08a'];const eggG={};
function eggMesh(k){if(!eggG[k]){const b=new B();for(let i=0;i<9;i++){const a=i*2.4,q=sqrt(i/9)*.26,x=cos(a)*q,z=sin(a)*q,y=.1+(i<3?.1:0);b.put(ball(.1,16,12),v=>lerpC(EC[k],'#ffffff',v.y*3+.08),M(x,y,z),{a:.015,glow:.6});for(const e of[-1,1])b.put(ball(.017,8,6),'#15161f',M(x+e*.032,y+.03,z+.09),{a:.015})}eggG[k]=b.geo()}return new T.Mesh(eggG[k],solid)}
function layEgg(k,x,z,left=30){if(eggs.length>=3)return;const e={k,x:clamp(x,-HX+4,HX-4),z:clamp(z,-HZ+4,HZ-4),left,m:eggMesh(k)};
 for(let i=0;i<30&&items.some(o=>TY[o.t].r*o.s+.3>hypot(o.x-e.x,o.z-e.z));i++){e.x=e.x+(random()-.5)*2.4;e.z+=(random()-.5)*2}e.m.position.set(e.x,ground(e.x,e.z),e.z);tank.add(e.m);eggs.push(e);return e}
function tendEggs(dt){for(const e of[...eggs]){e.left-=dt;const w=e.left<6?1+.09*sin(time*16):1+.03*sin(time*2.5);e.m.scale.set(1.5*w,1.5*(2-w),1.5*w);if(e.left<0){tank.remove(e.m);eggs.splice(eggs.indexOf(e),1);let n=0;for(let i=0;i<3&&all.length<CAP;i++){const f=spawn(e.k);grow(f,.36);f.p.set(e.x+(i-1)*.25,ground(e.x,e.z)+.6,e.z);f.age=9;f.v.set(i-1,1.2,.2);f.next=0;n++}blow(e.x,1,e.z,16,.5);for(let i=0;i<5;i++)spark(1,e.m.position.clone().add(V(0,.4,0)),.3,.8,1.3);if(n){toast('아기 '+SP[e.k].n+' '+n+'마리가 태어났어요!');count();save()}}}}
const grow=(f,g)=>{f.g=min(1,g);f.size=f.base*f.g};
const free=f=>!f.s.jelly&&!f.act&&!f.scare&&f.age>2;
const clearSpot=(p,r)=>obst.every(([x,y,z,o])=>hypot(p.x-x,(p.y-y)*.8,p.z-z)>o+r)&&p.y>ground(p.x,p.z)+.9;
function spot(p,r){const c=p.clone();for(let i=0;i<40;i++){c.x=clamp(c.x,-HX+r+.7,HX-r-.7);c.z=clamp(c.z,-HZ+r+.7,HZ-r-.7);c.y=clamp(c.y,1.2,11);if(clearSpot(c,r))return c;c.y+=.25;c.z+=.06}return V(0,6.5,1)}
const end=a=>{const i=acts.indexOf(a);if(i>=0)acts.splice(i,1);a.f.forEach(f=>{f.act=null;f.next=0})};
function start(type,n0){const fr=all.filter(free);let a=null;
 if(type=='kiss'){let bd=n0?99:4;for(const f of fr)if(f.k!=2)for(const g of fr)if(g!==f&&g.k==f.k&&f.g==1&&g.g==1){const d=f.p.distanceTo(g.p);if(d<bd){bd=d;a={type,f:[f,g]}}}if(!a)return null;const[f,g]=a.f;const c0=f.p.clone().add(g.p).multiplyScalar(.5);if(n0)c0.y=max(c0.y,4.8);a.mid=spot(c0,.9);const yw=n0?.15:view.yaw;a.d=V(cos(yw),0,-sin(yw));if(V().subVectors(g.p,f.p).dot(a.d)<0)a.f.reverse();a.user=n0;a.hold=0;a.life=n0?16:11}
 if(type=='tag'){const c=V(0,5,.6),s=fr.filter(f=>f.k!=3&&f.p.distanceTo(c)<(n0?30:9)).sort((x,y)=>x.p.distanceTo(c)-y.p.distanceTo(c)).slice(0,12).sort(()=>random()-.5).slice(0,5);if(s.length<3)return null;a={type,f:s,it:s[0],cool:1,life:19,mid:V(0,5,.6)}}
 if(type=='ring'){const c=V((random()-.5)*.8,4.7+random()*.3,1.35),s=fr.sort((x,y)=>x.p.distanceTo(c)-y.p.distanceTo(c)).slice(0,8);if(s.length<4)return null;a={type,f:s,mid:c,life:17,w:random()<.5?1:-1,rot:0};s.forEach(f=>f.ang=atan2(f.p.z-c.z,f.p.x-c.x));s.sort((x,y)=>x.ang-y.ang)}
 a.t=0;a.f.forEach(f=>f.act=a);acts.push(a);return a}
const n0Egg=a=>all.length<CAP-3&&(a.user||random()<.35);
function play3(dt){tendEggs(dt);playT-=dt;if(playT<0){playT=4+random()*6;if(!deco&&!lure&&!food.length&&acts.length<2)start(['kiss','tag','kiss','ring'][Math.floor(random()*4)])}
 for(const a of[...acts]){a.t+=dt;if(lure||food.length||a.t>a.life||a.f.some(f=>f.scare||!all.includes(f))){end(a);continue}
  if(a.type=='kiss'){const[f,g]=a.f;a.gap=(f.size+g.size)*.5;if(!a.hold&&f.p.distanceTo(g.p)<a.gap*1.22&&abs(f.p.y-g.p.y)<.13&&a.t>1){a.hold=.001;a.b=0;}
   if(a.hold){a.hold+=dt;a.b-=dt;if(a.b<0){a.b=.5;spark(0,a.mid,.2+random()*.14,.75,1.8)}if(a.hold>2.8){a.done=1;end(a);if(n0Egg(a)){const e=layEgg(a.f[0].k,a.mid.x,a.mid.z+1.4);if(e){toast('알이 생겼어요! 조금만 기다려 주세요');save()}}}}}
  if(a.type=='tag'){a.cool-=dt;a.s=(a.s||0)-dt;if(a.s<0){a.s=.22;spark(1,a.it.p,.44,.25,.7)}if(a.cool<0)for(const f of a.f)if(f!==a.it&&f.p.distanceTo(a.it.p)<(f.size+a.it.size)*.5){a.it=f;a.cool=1.5;a.n=(a.n||0)+1;blow(f.p.x,f.p.y,f.p.z,8,.4);for(let i=0;i<4;i++)spark(1,f.p,.42,.7,.9);break}}
  if(a.type=='ring')a.rot+=dt*a.w*.95}
 for(const f of fx)if(f.l>0){f.l-=dt;f.y+=f.v*dt;f.x+=sin(time*4+f.y*3)*dt*.12}}
const CAP=120,all=[],q=new T.Quaternion(),E=new T.Euler(),mx=new T.Matrix4(),sc=V(),tmp=V();
function spawn(k,drop){const s=SP[k],f={k,s,ph:random()*9,id:random()*6,base:s.size*(.85+random()*.3),g:1,puff:0,scare:0,yaw:random()*6,pit:0,amp:1,age:drop?0:9,tgt:V(),next:0,v:V(random()-.5,0,random()-.5)};
 f.size=f.base;if(drop)f.p=V(view.x+(random()-.5)*4,min(TOP-.5,view.y+4),view.z+(random()-.3)*3);else{goal(f);f.p=f.tgt.clone();f.p.x+=random()-.5}if(drop){f.v.y=-2.2;blow(f.p.x,f.p.y-.3,f.p.z,16,.7)}if(k==0&&!drop)f.p.copy(anem).add(V(random()-.5,.3+random()*.6,random()-.4));all.push(f);return f}
function goal(f){const a=random()*6.3,q=sqrt(random()),u=random();if(f.s.jelly){f.tgt.set(JP[0]+cos(a)*q*6.5,6.6+random()*5.4,JP[2]+sin(a)*q*4.6);if(u<.3)f.tgt.x+=9}
 else if(f.k==0)f.tgt.set(anem.x+cos(a)*1.4,anem.y+.15+random()*1.3,anem.z+sin(a)*.9);
 else if(f.k==3){f.tgt.set((random()-.5)*9,0,.4+random()*3.4);f.tgt.y=ground(f.tgt.x,f.tgt.z)+.6+random()*.7}
 else{const c=u<.6?[0,.5,6]:u<.82?[RP[0],RP[1]+1,4.5]:[-11,2,6];f.tgt.set(c[0]+cos(a)*q*c[2],2+random()*(f.k==2?5.5:5),c[1]+sin(a)*q*c[2]*.8);f.tgt.y=max(f.tgt.y,ground(f.tgt.x,f.tgt.z)+1)}f.next=f.k==0||f.k==3?3+random()*5:9+random()*12}
let time=0,bt=0;
function step(dt){time+=dt;play3(dt);U.t.value=time;bt-=dt;if(bt<0){bt=.28+random()*.35;if(spout)blow(spout.x,spout.y,spout.z,1,.12);if(pearl&&random()<.2)blow(pearl.x,pearl.y,pearl.z)}
 for(const f of food){if(f.y>ground(f.x,f.z)+.06)f.y-=dt*.55;else f.age+=dt;f.x+=sin(time*2+f.z*5)*dt*.08}for(let i=food.length;i--;)if(food[i].age>9)food.splice(i,1);
 // 파랑돔 무리
 let n=0;const cen=V(),cv=V();for(const f of all)if(f.k==2){cen.add(f.p);cv.add(f.v);n++}if(n){cen.divideScalar(n);cv.divideScalar(n)}let lead=null;
 for(const f of all){f.age+=dt;f.next-=dt;f.scare=max(0,f.scare-dt);const s=f.s,p=f.p,v=f.v;
  if(s.jelly){const pr=(.42+.1*sin(f.id));f.ph+=dt*pr;const a=f.ph%1,push=a<.3?1.5:.0;if(f.next<0)goal(f);if(lure){v.x+=(lure.x-p.x)*dt*.1;v.z+=(lure.z-p.z)*dt*.1}
   v.y+=(push*(p.y<f.tgt.y?1.15:.5)-.28-v.y*1.4)*dt;v.x+=(clamp((f.tgt.x-p.x)*.05,-.3,.3)+sin(time*.2+f.id)*.1-v.x*.5)*dt;v.z+=(clamp((f.tgt.z-p.z)*.05,-.3,.3)+cos(time*.17+f.id)*.1-v.z*.5)*dt;
   for(const o of all)if(o!==f&&o.s.jelly){const d=p.distanceTo(o.p);if(d<1.9&&d>.01)v.addScaledVector(tmp.subVectors(p,o.p),(1.9-d)/d*dt*.9)}
   p.addScaledVector(v,dt);p.x=clamp(p.x,-HX+1,HX-1);p.z=clamp(p.z,-HZ+1,HZ-1);p.y=clamp(p.y,s.jelly==2?4.6:3.2,TOP-1.2);continue}
  if(f.next<0)goal(f);const lead2=f.k==2&&!lead?(lead=f):0;let want=tmp.subVectors(f.tgt,p),sp=s.sp;if(want.length()<.5)f.next=min(f.next,.2);
  let eat=null,bd=f.scare?0:f.g<1?14:9;const kid=all.some(o=>o.g<1);for(const g of food){if(g.kid&&kid&&f.g==1)continue;const d=hypot(g.x-p.x,g.y-p.y,g.z-p.z);if(d<bd){bd=d;eat=g}}
  if(eat){want.set(eat.x-p.x,eat.y-p.y,eat.z-p.z);sp*=1.9;if(bd<.3*f.size+.12){food.splice(food.indexOf(eat),1);if(f.g<1){grow(f,f.g+.18);spark(0,p,.2,.7,1);if(f.g==1)toast('아기 '+s.n+'가 다 컸어요!');save()}blow(p.x,p.y,p.z,2,.1);}}
  want.normalize().multiplyScalar(sp);
  if(f.k==2&&!lead2&&!eat&&n>1){const d=V().subVectors(cen,p);want.multiplyScalar(.25).addScaledVector(d,.55).addScaledVector(cv,.6)}
  const A=f.act;let face=null,rate=1.7,solo=0;
  if(A){if(A.type=='kiss'){const sg=f===A.f[0]?-1:1,g=A.gap*.5*(A.hold?1+.035*sin(A.hold*9):A.t<2?1.5:1);want.copy(A.mid).addScaledVector(A.d,sg*g).sub(p);solo=want.length()<1.6;if(solo)face=atan2(sg*A.d.z,-sg*A.d.x);want.multiplyScalar(2.4);if(want.length()>1.7)want.setLength(1.7);rate=6}
   else if(A.type=='tag'){if(f===A.it){let g=null,m=99;for(const o of A.f)if(o!==f){const d=o.p.distanceTo(p);if(d<m){m=d;g=o}}want.subVectors(g.p,p).setLength(A.cool>0?.3:2.5);rate=3.2}else{const d=V().subVectors(p,A.it.p),l=d.length();want.copy(A.mid).sub(p).multiplyScalar(.28);want.addScaledVector(d,(l<3?1.9:.5)/max(l,.2));want.x+=sin(time*1.7+f.id)*.8;want.z+=cos(time*1.3+f.id)*.8;if(want.length()>1.9)want.setLength(1.9);rate=3}}
   else{const a=A.f.indexOf(f)/A.f.length*6.283+A.rot,r=1.05+A.f.length*.07;want.set(A.mid.x+cos(a)*r,A.mid.y+sin(a*2+time)*.16,A.mid.z+sin(a)*r).sub(p).multiplyScalar(2);want.x-=sin(a)*r*A.w*.95;want.z+=cos(a)*r*A.w*.95;if(want.length()>2.2)want.setLength(2.2);rate=5;solo=1}
   sp=max(sp,.8)}
  else if(lure&&!eat){const n=all.indexOf(f),a=n*2.4+time*.9,r=.55+(n%6)*.2;want.set(lure.x+cos(a)*r,lure.y+sin(n*1.7+time)*.5,lure.z+sin(a)*r).sub(p).multiplyScalar(1.6);if(want.length()>3.1)want.setLength(3.1);sp=max(sp,1);rate=3.4}
  if(f.scare)want.copy(v).normalize().multiplyScalar(sp*(s.puff?.5:3));
  if(!solo)for(const o of all)if(o!==f&&!o.s.jelly){const dx=p.x-o.p.x,dy=p.y-o.p.y,dz=p.z-o.p.z,d=hypot(dx,dy,dz),m=(f.size+o.size)*.55;if(d<m&&d>.001){const k=(m-d)/d*2.6;want.x+=dx*k;want.y+=dy*k;want.z+=dz*k}}
  for(const[ox,oy,oz,r]of obst){const dx=p.x-ox,dy=(p.y-oy)*.8,dz=p.z-oz,d=hypot(dx,dy,dz),m=r+.45*f.size;if(d<m+.35){const k=(m+.35-d)/d*4;want.x+=dx*k+dz*k*.35;want.y+=dy*k+.35*k;want.z+=dz*k-dx*k*.35}}
  const mg=.95;want.x+=max(0,-HX+mg-p.x)*4-max(0,p.x-HX+mg)*4;want.z+=max(0,-HZ+mg-p.z)*4-max(0,p.z-HZ+mg)*4;const fl=ground(p.x,p.z)+.45;want.y+=max(0,fl-p.y)*6-max(0,p.y-TOP+.8)*4;want.y*=.8;
  v.lerp(want,1-Math.exp(-dt*(f.scare?5:rate)));if(v.length()>sp*3.4)v.setLength(sp*3.4);p.addScaledVector(v,dt);p.x=clamp(p.x,-HX+.45,HX-.45);p.z=clamp(p.z,-HZ+.45,HZ-.45);p.y=clamp(p.y,fl-.1,TOP-.3);
  const vl=v.length();if(face!==null||hypot(v.x,v.z)>.04){let d=(face!==null?face:atan2(-v.z,v.x))-f.yaw;d=atan2(sin(d),cos(d));f.yaw+=d*(1-Math.exp(-dt*4))}f.pit+=((face!==null?0:1)*clamp(Math.asin(clamp(v.y/(vl+.15),-1,1)),-.55,.55)-f.pit)*(1-Math.exp(-dt*4));
  f.ph+=dt*(4+vl*7);f.amp+=(clamp(.55+vl*.6,0,1.7)-f.amp)*dt*4;if(s.puff)f.puff+=((f.scare>0?1:0)-f.puff)*(1-Math.exp(-dt*(f.scare>0?7:1.6)))}
 for(const b of bub)if(b.s>0){b.y+=dt*(.75+b.s*3.4);b.x+=sin(time*3+b.w)*dt*.14;b.z+=cos(time*2.6+b.w)*dt*.14;if(b.y>TOP-.02)b.s=0}}
function draw(){const c=SP.map(()=>0);
 for(const f of all){const s=f.s,i=c[f.k]++;const gr=.6+.4*smooth(0,.5,f.age);if(s.jelly)E.set(clamp(f.v.z*.5,-.35,.35),f.id,clamp(-f.v.x*.5,-.35,.35),'XYZ');else E.set(0,f.yaw,f.pit,'YZX');
  const z=f.size*gr;const bb=1+(1-f.g)*.35;sc.set(z*(1+f.puff*.35),z*bb*(1+f.puff*.75),z*bb*(1+f.puff*.85));s.m.setMatrixAt(i,mx.compose(f.p,q.setFromEuler(E),sc));s.ph.setXY(i,f.ph,s.jelly?f.id:f.amp*(1-f.puff*.6))}
 SP.forEach((s,i)=>{s.m.count=c[i];s.m.instanceMatrix.needsUpdate=s.ph.needsUpdate=true});
 const a=bg.attributes;bub.forEach((b,i)=>{a.position.setXYZ(i,b.x,b.y,b.z);a.s.setX(i,b.s)});a.position.needsUpdate=a.s.needsUpdate=true;
 {const F=fg.attributes;fx.forEach((f,i)=>{F.position.setXYZ(i,f.x,f.y,f.z);const o=f.l>0?min(1,f.l/f.m*2):0;F.s.setX(i,f.l>0?f.s*min(1,(f.m-f.l)*6+.3):0);F.k.setXY(i,f.k,o)});if(lure){F.position.setXYZ(FX-1,lure.x,lure.y,lure.z);F.s.setX(FX-1,1.1+.15*sin(time*6));F.k.setXY(FX-1,2,1)}F.position.needsUpdate=F.s.needsUpdate=F.k.needsUpdate=true}
 foodM.count=food.length;food.forEach((f,i)=>foodM.setMatrixAt(i,mx.makeTranslation(f.x,f.y,f.z)));foodM.instanceMatrix.needsUpdate=true;
 const u=(time*.009)%1,p=cpath.getPointAt(u),d=cpath.getTangentAt(u);crab.position.set(p.x,ground(p.x,p.z)+.03+abs(sin(time*7))*.025,p.z);crab.rotation.set(sin(time*7)*.04,atan2(-d.z,d.x),0);beam.rotation.y=time*.5;
 boats.forEach((b,i)=>{b.position.y=TOP+.1*sin(time*.9+i*2);b.rotation.x=.05*sin(time*.8+i);b.rotation.z=.04*sin(time*.7+i*3)});
 {const u=(time*.011)%1,p=tpath.getPointAt(u),d=tpath.getTangentAt(u),n=tpath.getTangentAt((u+.02)%1);turtle.position.copy(p);turtle.rotation.set(clamp((d.x*n.z-d.z*n.x)*2.2,-.4,.4),atan2(-d.z,d.x),Math.asin(clamp(d.y,-1,1)),'YZX');for(const f of fl)f.rotation.set(f.userData.k*(f.userData.b?.14:.5)*sin(time*1.7+(f.userData.b?1:0)),0,0)}}

/* ---------- 카메라 ---------- */
let FV=40;const tanF=()=>Math.tan(FV*PI/360);const cam=new T.PerspectiveCamera(40,1,.1,260),view={yaw:.3,pit:.1,d:24,x:0,y:5,z:0},go={...view};let vi=0,follow=null,idle=9,off=0,goOff=0;
let vw=1,vh=1,dpr=min(devicePixelRatio||1,2);
const fitD=(w,h)=>{const t=tanF(),a=vw/vh,free=document.body.classList.contains('clean')?.94:vw<760?.68:.6;return max(h/(2*t*free),w/(2*t*a))};
function setView(i,quick){vi=i;follow=null;focus=null;const p=vw<vh;const yw=a=>a+PI*2*Math.round(view.yaw/PI/2);Object.assign(go,[{yaw:yw(.22),pit:.1,d:p?21:19,x:p?.4:1.5,y:p?5.6:5,z:-1},{yaw:yw(.16),pit:.14,d:p?11.5:11,x:p?-.3:0,y:2.5,z:.4},{yaw:yw(-.22),pit:.07,d:p?13:12,x:RP[0],y:3,z:RP[1]},{yaw:yw(.5),pit:-.08,d:p?14:14,x:JP[0],y:8.6,z:JP[2]}][i]);
 if(quick)Object.assign(view,go);[...$('view').children].forEach((b,j)=>b.setAttribute('aria-pressed',j==i));$('view').style.setProperty('--i',i);document.body.classList.toggle('near',i>0)}
function size(){vw=innerWidth||1;vh=innerHeight||1;R.setPixelRatio(dpr);R.setSize(vw,vh,false);FV=vw<vh?52:40;cam.fov=FV;cam.aspect=vw/vh;cam.updateProjectionMatrix();PX.value=vh*dpr/(2*tanF())}
function camera(dt){idle+=dt;const k=1-Math.exp(-dt*(idle<.3?14:3.2));if(follow&&!all.includes(follow))follow=null;if(focus&&(!acts.includes(focus)||lure)){focus=null;setView(vi)}if(focus){const p=focus.mid;go.x=p.x;go.y=p.y;go.z=p.z;go.d=focus.type=='tag'?fitD(9,8):focus.type=='ring'?fitD(6.4,5):6;if(focus.type=='ring')go.pit=.42}else if(follow){const p=follow.p;go.x=p.x;go.y=p.y;go.z=p.z;go.d=vw<vh?6.6:7.4}else if(idle>4&&!still&&!deco)go.yaw+=dt*.045*(sin(time*.11)>-.2?1:-1);
 for(const a in view)view[a]+=(go[a]-view[a])*k;const cp=cos(view.pit);const cx=view.x+sin(view.yaw)*cp*view.d,cz=view.z+cos(view.yaw)*cp*view.d;cam.position.set(cx,clamp(view.y+sin(view.pit)*view.d,ground(cx,cz)+.6,TOP-1),cz);dome.position.copy(cam.position);cam.lookAt(view.x,view.y,view.z);
 const clean=document.body.classList.contains('clean');goOff=clean?0:vw<760?.085:.13;off+=(goOff-off)*k;cam.setViewOffset(vw,vh,0,vh*off,vw,vh);
 scene.fog.near=view.d*.55+1;scene.fog.far=view.d+36}

/* ---------- 낮과 밤 ---------- */
let night=0,nt=0;const fA=C('#2f9fd0'),fB=C('#12246e'),sA=C('#a5ecf2'),sB=C('#2a3fa0');
function light(dt){night+=(nt-night)*(1-Math.exp(-dt*2.6));U.night.value=night;hemi.intensity=mix(2.1,.95,night);hemi.color.set('#d8ffff').lerp(C('#7f8cff'),night);hemi.groundColor.set('#e0b48c').lerp(C('#3a2a78'),night);sun.intensity=mix(2.05,.45,night);sun.color.set('#fff1d0').lerp(C('#8fa6ff'),night);pl[0].intensity=night*16;pl[1].intensity=towerAt?night*14:0;pl[2].intensity=night*18;scene.fog.color.copy(fA).lerp(fB,night);SEA.value.copy(scene.fog.color);SKY.value.copy(sA).lerp(sB,night)}

/* ---------- 소리 ---------- */
let ac=null,mg=null,on=false;
async function sound(v){on=v;$('snd').setAttribute('aria-pressed',on);if(v&&!ac){try{ac=new(window.AudioContext||window.webkitAudioContext)();mg=ac.createGain();mg.gain.value=0;mg.connect(ac.destination);ac.resume();toast('음악을 불러오고 있어요');
  const a=await(await fetch('music.mp3')).arrayBuffer(),b=await new Promise((y,x)=>ac.decodeAudioData(a,y,x));
  // 곡의 끝과 처음을 겹쳐 끊김 없이 잇는다
  const x=min(6,b.duration/4);let t=ac.currentTime+.1;const next=()=>{while(t<ac.currentTime+20){const s=ac.createBufferSource(),g=ac.createGain();s.buffer=b;s.connect(g);g.connect(mg);g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(1,t+x);g.gain.setValueAtTime(1,t+b.duration-x);g.gain.linearRampToValueAtTime(0,t+b.duration);s.start(t);t+=b.duration-x}};next();setInterval(next,4000)}catch(e){toast('음악을 불러오지 못했어요');ac=null;on=false;$('snd').setAttribute('aria-pressed',false);return}}
 if(ac){if(on)ac.resume();mg.gain.setTargetAtTime(on?.8:0,ac.currentTime,.6)}}
document.addEventListener('visibilitychange',()=>{if(ac)document.hidden?ac.suspend():on&&ac.resume()});

/* ---------- 메뉴 ---------- */
const KEY='teapot-sea-1';let tid,last=null;
const pack=()=>({n:SP.map((s,k)=>all.filter(f=>f.k==k&&f.g==1).length),b:all.filter(f=>f.g<1).map(f=>[f.k,+f.g.toFixed(2)]),e:eggs.map(e=>[e.k,e.x,e.z,e.left]),it:items.map(i=>[i.t,+i.x.toFixed(2),+i.z.toFixed(2),+i.r.toFixed(2),i.s,i.v]),night:nt});
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(pack()))}catch(e){}};
function unpack(o){[...acts].forEach(end);all.length=0;food.length=0;while(eggs.length)tank.remove(eggs.pop().m);setItems(Array.isArray(o.it)?o.it:DEF);SP.forEach((s,k)=>{for(let i=0;i<min(MAXN,o.n[k]|0);i++)spawn(k)});for(const[k,g]of o.b||[])if(SP[k]&&!SP[k].jelly)grow(spawn(k),g);for(const[k,x,z,l]of o.e||[])if(EC[k])layEgg(k,x,z,l);setNight(o.night)}
const count=()=>{const n=$('num');if(n.textContent!=all.length){n.textContent=all.length;n.classList.remove('roll');void n.offsetWidth;n.classList.add('roll')}};
function toast(m,u){$('tt').textContent=m;$('undo').hidden=!u;last=u||null;$('toast').classList.add('on');clearTimeout(tid);tid=setTimeout(()=>$('toast').classList.remove('on'),u?4000:2200)}
$('undo').onclick=()=>{$('toast').classList.remove('on');if(last)last();last=null;count();save()};
function thumbs(){arrange();R.setClearColor(0,0);const s=new T.Scene(),c=new T.PerspectiveCamera(26,1.16,.1,30),n=[new T.HemisphereLight('#ffffff','#ffd9c0',2.6),new T.DirectionalLight('#ffffff',2.4)];n[1].position.set(2,4,5);s.add(...n);R.setPixelRatio(1);R.setSize(232,200,false);R.shadowMap.needsUpdate=false;
 const A=SP.map(a=>{const p=a.m.parent;s.add(a.m);a.m.count=1;a.m.setMatrixAt(0,a.jelly?M(0,a.jelly==2?.72:.35,0,.12,0,.12,a.jelly==2?.62:.8):M(.08,0,0,0,-.45,0));a.m.instanceMatrix.needsUpdate=true;a.ph.setXY(0,a.jelly?.1:1,1);a.ph.needsUpdate=true;c.position.set(0,.1,a.jelly?5.2:2.55);c.lookAt(0,0,0);R.render(s,c);const u=$('c').toDataURL();p.add(a.m);a.m.count=0;return u});const I=Object.keys(TY).map(t=>{const m=new T.Mesh(geoOf(t,0),solid),b=m.geometry.boundingSphere;s.add(m);const d=b.radius*(t=='kelp'?3.2:4.1);c.position.set(b.center.x+d*.2,b.center.y+d*.28,b.center.z+d);c.lookAt(b.center);c.updateProjectionMatrix();R.render(s,c);const u=$('c').toDataURL();s.remove(m);return u});R.setClearColor('#2f9fd0',1);return[A,I]}
const [pics,ipics]=thumbs();
$('fish').innerHTML=SP.map((s,i)=>`<button data-k="${i}" aria-label="${s.n} 넣기"><img alt="" class="${s.jelly?'j':''}" src="${pics[i]}">${s.s||s.n}</button>`).join('');
$('fish').onclick=e=>{const b=e.target.closest('button');if(!b)return;const k=+b.dataset.k;if(all.length>=CAP||all.filter(f=>f.k==k).length>=MAXN)return toast('바다가 꽉 찼어요');const f=spawn(k,true);count();save();toast(SP[k].n+' 퐁당!',()=>{const i=all.indexOf(f);if(i>=0)all.splice(i,1)})};
const tabs=['tfish','tmore'];const open=t=>{const b=$('dock'),o=b.dataset.o==t?'':t;b.dataset.o=o;tabs.forEach(i=>$(i).setAttribute('aria-pressed',i==o))};tabs.forEach(i=>$(i).onclick=()=>open(i));
$('view').onclick=e=>{const b=e.target.closest('button');if(b){idle=1;setView(+b.dataset.v);hideCard()}};
$('feed').onclick=()=>{const x=view.x+(random()-.5)*2,z=view.z+random()*2;for(let i=0;i<12&&food.length<40;i++)food.push({kid:i%3==0,x:x+(random()-.5)*2.6,y:min(TOP-.2,max(view.y,3)+3.5+random()*.6),z:z+(random()-.5)*2,age:0});toast('밥 먹자! 물고기들이 모여들어요')};
const setNight=v=>{nt=v?1:0;document.body.classList.toggle('night',!!v);$('night').setAttribute('aria-pressed',!!v);$('night').textContent=v?'낮':'밤'};
$('night').onclick=()=>{setNight(!nt);save();};
$('snd').onclick=()=>sound(!on);
$('hide').onclick=()=>{document.body.classList.add('clean');toast('톡 치면 메뉴가 돌아와요');if(!follow)setView(vi)};
const fresh=()=>({n:SP.map(s=>s.f),night:0});
$('reset').onclick=()=>{const old=pack();unpack(fresh());if(calling)$('call').click();setView(0);hideCard();count();save();toast('처음 모습으로 돌아왔어요',()=>unpack(old))};
let calling=false;const ry=new T.Raycaster(),nrm=V();let sel=null;const hideCard=()=>{$('card').classList.remove('on');sel=null};
$('cx').onclick=()=>{hideCard();if(follow)setView(vi)};
$('fol').onclick=()=>{if(!sel)return;if(follow===sel){setView(vi);$('fol').textContent='따라가기'}else{follow=sel;$('fol').textContent='그만 따라가기'}};
function show(f){sel=f;$('ci').src=pics[f.k];$('cn').textContent=(f.g<1?'아기 ':'')+f.s.n;$('cp').textContent=f.g<1?'먹이를 먹으면 무럭무럭 자라요.':f.s.p;$('fol').textContent=follow===f?'그만 따라가기':'따라가기';$('card').classList.add('on')}

/* ---------- 꾸미기 ---------- */
let deco=false,pick=null,grab=null,shT=0;const ring=new T.Mesh(tor(1,.045,PI*2,60).rotateX(PI/2),new T.MeshBasicMaterial({color:'#ffe14a',fog:false,depthTest:false,transparent:true}));ring.renderOrder=8;ring.visible=false;tank.add(ring);
const BIG=[.6,.8,1,1.25,1.5];
$('items').innerHTML=Object.keys(TY).map((t,i)=>`<button data-t="${t}" aria-label="${TY[t].n} 놓기"><img alt="" src="${ipics[i]}">${TY[t].n}</button>`).join('');
const choose=i=>{pick=i;$('deco').classList.toggle('none',!i);$('dh').textContent=i?TY[i.t].n+' 끌어서 옮기기':'아래에서 골라 놓거나, 물건을 눌러 옮겨요'};
const setDeco=v=>{deco=v;$('toast').style.top='';document.body.classList.toggle('decorating',v);choose(null);if(v){if(vi==0||vi==3)Object.assign(go,{x:0,z:.3});hideCard();follow=focus=null;if(calling)$('call').click();[...acts].forEach(end);$('toast').classList.remove('on');document.body.classList.add('near');const p=vw<vh;Object.assign(go,{yaw:.1+PI*2*Math.round(view.yaw/PI/2),pit:.62,d:p?15:14,x:go.x,y:1.6,z:go.z})}else{setView(0);save()}};
$('edit').onclick=()=>setDeco(true);$('done').onclick=()=>setDeco(false);
const keep=(i,x,z)=>{const m=1.5;x=clamp(x,-HX+m,HX-m);z=clamp(z,-HZ+m,HZ-m);[i.x,i.z]=inset(x,z);seat(i)};
$('items').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(items.length>=130)return toast('놓을 자리가 없어요. 몇 개 치워 주세요');const t=b.dataset.t;let best=[0,2.5],bd=-99;for(let n=0;n<60;n++){const x=clamp(view.x+(random()-.5)*6.4,-HX+2,HX-2),z=clamp(view.z-1+random()*4.4,-HZ+2,HZ-2);let d=9;for(const o of items)d=min(d,hypot(o.x-x,o.z-z)-TY[o.t].r*o.s);d-=hypot(x-view.x,z-view.z-1.5)*.15;if(d>bd){bd=d;best=[x,z]}}const i=addItem([t,best[0],best[1],0,TY[t].r>1?.8:1,0]);i.pop=1;arrange();choose(i);save()};
$('turn').onclick=()=>{if(pick){pick.r=(pick.r+PI/4)%(PI*2);seat(pick);arrange();save()}};
$('sizeb').onclick=()=>{if(pick){pick.s=BIG.find(b=>b>pick.s+.01)||BIG[0];seat(pick);pick.pop=.6;arrange();save()}};
$('hue').onclick=()=>{if(pick){pick.v=(pick.v+1)%HUE.length;pick.m.geometry=geoOf(pick.t,pick.v);save()}};
$('del').onclick=()=>{if(!pick)return;const i=pick;items.splice(items.indexOf(i),1);things.remove(i.m);arrange();choose(null);save();toast(TY[i.t].n+' 치웠어요',()=>{items.push(i);things.add(i.m);arrange()})};
const floorAt=(x,y,h)=>{ry.setFromCamera(new T.Vector2(x/vw*2-1,1-y/vh*2),cam);const o=ry.ray.origin,d=ry.ray.direction,t=(h-o.y)/d.y;return t>0?V(o.x+d.x*t,h,o.z+d.z*t):null};
function hitItem(x,y){if(pick){const p=floorAt(x,y,pick.m.position.y);if(p&&hypot(p.x-pick.x,p.z-pick.z)<max(.5,TY[pick.t].r*pick.s))return pick}ry.setFromCamera(new T.Vector2(x/vw*2-1,1-y/vh*2),cam);const h=ry.intersectObjects(things.children,false)[0];if(h)return h.object.userData.i;const p=floorAt(x,y,.5);let b=null,bd=.45;if(p)for(const i of items){const d=hypot(i.x-p.x,i.z-p.z);if(d<bd){bd=d;b=i}}return b}
function decoTick(dt){for(const i of items)if(i.pop>0){i.pop=max(0,i.pop-dt*2.2);const k=1+sin(i.pop*9)*.14*i.pop;i.m.scale.set(i.s*(2-k),i.s*k,i.s*(2-k))}surf.visible=cam.position.y<TOP-.2;ring.visible=deco&&!!pick;if(pick){const q=TY[pick.t].r*pick.s*(1+.03*sin(time*5));ring.position.set(pick.x,ground(pick.x,pick.z)+.1,pick.z);ring.scale.set(q,1,q)}}
/* ---------- 손가락 ---------- */
let press=0,mid2=null;const slide=(a,b)=>{follow=focus=null;idle=0;const c=cos(view.yaw),q=sin(view.yaw),up=smooth(.25,.6,view.pit);go.x=clamp(go.x+a*c-b*q*up,-HX+3,HX-3);go.z=clamp(go.z-a*q-b*c*up,-HZ+3,HZ-3);go.y=clamp(go.y+b*(1-up),1,TOP-3)};
function lead(x,y){ry.setFromCamera(new T.Vector2(x/vw*2-1,1-y/vh*2),cam);const o=ry.ray.origin,d=ry.ray.direction;nrm.set(sin(view.yaw),0,cos(view.yaw));const t=(1.2+view.x*nrm.x+view.z*nrm.z-o.dot(nrm))/d.dot(nrm),h=o.clone().addScaledVector(d,t);h.x=clamp(h.x,-HX+.8,HX-.8);h.z=clamp(h.z,-HZ+.8,HZ-.8);h.y=clamp(h.y,ground(h.x,h.z)+.7,TOP-.8);if(!lure){lure=h;}else lure.copy(h)}
const letGo=()=>{clearTimeout(press);lure=null};
$('call').onclick=()=>{calling=!calling;$('call').setAttribute('aria-pressed',calling);toast(calling?'손가락을 움직이면 물고기가 따라와요':'이제 자유롭게 헤엄쳐요')};
$('play').onclick=()=>{[...acts].forEach(end);food.length=0;const o=['kiss','tag','ring'];let a=null;for(let i=0;i<3&&!a;i++){const t=o[playN++%3];a=start(t,1)}if(!a)return toast('물고기를 더 넣어 주세요');hideCard();follow=null;focus=a;idle=1;go.yaw=.15+PI*2*Math.round(view.yaw/PI/2);go.pit=.08;document.body.classList.add('near');toast({kiss:SP[a.f[0].k].n+' 둘이 뽀뽀해요',tag:'술래잡기! 별이 뜬 물고기가 술래예요',ring:'다 같이 강강술래'}[a.type])};
const pt=new Map();let moved=0,pinch=0;const cv=$('c');
cv.addEventListener('pointerdown',e=>{cv.setPointerCapture(e.pointerId);pt.set(e.pointerId,[e.clientX,e.clientY]);clearTimeout(press);if(pt.size==1){moved=0;const x=e.clientX,y=e.clientY;if(deco){const i=hitItem(x,y);if(i){choose(i);const p=floorAt(x,y,i.m.position.y);grab={i,dx:p?i.x-p.x:0,dz:p?i.z-p.z:0,h:i.m.position.y}}}else if(calling)lead(x,y);else press=setTimeout(()=>{if(pt.size==1&&moved<=7){moved=99;const q=[...pt.values()][0];lead(q[0],q[1])}},380)}else{moved=99;letGo();if(grab){grab=null;arrange();save()}}pinch=0;mid2=null});
cv.addEventListener('pointermove',e=>{const p=pt.get(e.pointerId);if(!p)return;const dx=e.clientX-p[0],dy=e.clientY-p[1];p[0]=e.clientX;p[1]=e.clientY;
 if(pt.size==1){moved+=abs(dx)+abs(dy);if(grab){if(moved>7){const q=floorAt(p[0],p[1],grab.h);if(q){keep(grab.i,q.x+grab.dx,q.z+grab.dz);const n=performance.now();if(n-shT>120){shT=n;R.shadowMap.needsUpdate=true}}}}else if(lure)lead(p[0],p[1]);else if(moved>7){idle=0;go.yaw-=dx*.0065;go.pit=clamp(go.pit+dy*.005,-.35,.95)}}
 else{const a=[...pt.values()],d=hypot(a[0][0]-a[1][0],a[0][1]-a[1][1]);if(pinch){idle=0;go.d=clamp(go.d*pinch/d,4.5,32)}pinch=d;const mx0=(a[0][0]+a[1][0])/2,my0=(a[0][1]+a[1][1])/2;if(mid2){const k=go.d*2*tanF()/vh;slide((mid2[0]-mx0)*k,(my0-mid2[1])*k)}mid2=[mx0,my0]}});
const up=e=>{if(!pt.delete(e.pointerId))return;pinch=0;if(grab){if(moved>7){grab.i.pop=.5;arrange();save()}grab=null;return}const led=lure&&moved>7;letGo();if(led)return;if(e.type=='pointerup'&&moved<=7&&!pt.size)tap(e.clientX,e.clientY)};cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
cv.addEventListener('wheel',e=>{e.preventDefault();idle=0;e.shiftKey?slide(e.deltaY*.01+e.deltaX*.01,0):go.d=clamp(go.d*Math.exp(e.deltaY*.0012),4.5,32)},{passive:false});
function tap(x,y){if(deco)return choose(null);if(document.body.classList.contains('clean')){document.body.classList.remove('clean');return}
 let best=null,bd=1;for(const f of all){tmp.copy(f.p).project(cam);const sx=(tmp.x*.5+.5)*vw,sy=(.5-tmp.y*.5)*vh,z=cam.position.distanceTo(f.p),r=max(24,f.size*.62*vh/(z*2*tanF())),d=hypot(sx-x,sy-y)/r+z*.004;if(d<bd){bd=d;best=f}}
 tmp.copy(turtle.position).project(cam);if(!best&&hypot((tmp.x*.5+.5)*vw-x,(.5-tmp.y*.5)*vh-y)<1.2*vh/(cam.position.distanceTo(turtle.position)*2*tanF())){toast('붉은바다거북이에요. 지중해에도 살아요');blow(turtle.position.x,turtle.position.y+.4,turtle.position.z,12,.6);return}
 if(best){best.scare=best.s.puff?2.6:.55;if(best.s.jelly){best.v.y+=.9;best.ph=Math.ceil(best.ph)}blow(best.p.x,best.p.y+.2,best.p.z,5,.3);show(best);return}
 const rc=new T.Raycaster();rc.setFromCamera(new T.Vector2(x/vw*2-1,1-y/vh*2),cam);const o=rc.ray.origin,d=rc.ray.direction,n=V(sin(view.yaw),0,cos(view.yaw)),t=(view.x*n.x+view.z*n.z-o.dot(n))/d.dot(n)-1.5,h=o.clone().addScaledVector(d,t);
 if(abs(h.x)<HX&&abs(h.z)<HZ&&h.y>0&&h.y<TOP){blow(h.x,h.y,h.z,14,.55);for(const f of all)if(f.p.distanceTo(h)<2.2){f.scare=.5;f.v.subVectors(f.p,h).setLength(.8)}}hideCard()}
addEventListener('keydown',e=>{if(e.key=='Escape')document.body.classList.remove('clean')});

/* ---------- 시작 ---------- */
size();let st=null;try{st=JSON.parse(localStorage.getItem(KEY));if(!st){const o=JSON.parse(localStorage.getItem('teapot-tank-1'));if(o&&o.n)st={n:SP.map((s,k)=>max(s.f,o.n[k]|0)),night:o.night}}}catch(e){}
try{if(!st||!Array.isArray(st.n)||!st.n.some(n=>n>0))throw 0;unpack(st)}catch(e){unpack(fresh())}night=nt;
setView(0,true);count();addEventListener('resize',()=>{size();if(deco)setDeco(true);else if(!follow)setView(vi)});
for(let i=0;i<240;i++)step(1/30);
let lt=0,acc=0,slow=0,fr=0;
function render(dt){decoTick(dt);camera(dt);light(dt);draw();R.render(scene,cam)}
function loop(t){if(window.__hold)return;requestAnimationFrame(loop);const dt=clamp((t-lt)/1000,0,.05),raw=t-lt;lt=t;step(dt);render(dt);if(raw<200){slow+=raw;if(++fr==90){if(slow/90>26&&dpr>1){dpr=max(1,dpr-.25);size()}fr=slow=0}}}
render(.016);$('load').remove();requestAnimationFrame(loop);
cv.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('화면이 멈췄어요. 새로고침해 주세요')});
window.__tank={step:(s)=>{for(let i=0;i<s*30;i++){step(1/30);camera(1/30);light(1/30)}},render:()=>render(.0001),all,SP,setView,setNight,follow:f=>{follow=f},tap,cam,R,food,start,acts,items,eggs,layEgg,setDeco,play:()=>$('play').click(),lure:(x,y)=>x==null?letGo():lead(x,y),view};
}}
