// --- gradniki oblik: strehe, poševni vrhovi sten, lamele, ravnine ob objektu (lokalne osi objekta: x, z tloris, +z proti dolini, y navzgor)
// materiali sodobnih ovojev; v izvozu dobijo ime po vrstnem redu
const crniT=tex(512,512,(g,w,h)=>{const n=8,bw=w/n; for(let i=0;i<n;i++){const l=rnd()*14; g.fillStyle=`rgb(${44+l|0},${40+l|0},${37+l|0})`; g.fillRect(i*bw,0,bw,h); g.strokeStyle='rgba(150,140,130,.10)'; for(let k=0;k<10;k++){const x=i*bw+rnd()*bw; g.beginPath(); g.moveTo(x,0); g.lineTo(x+(rnd()-.5)*8,h); g.stroke();} g.fillStyle='rgba(0,0,0,.6)'; g.fillRect(i*bw,0,3,h);}});
const sivT=tex(512,512,(g,w,h)=>{const n=9,bw=w/n; for(let i=0;i<n;i++){const l=rnd()*26; g.fillStyle=`rgb(${150+l|0},${145+l|0},${136+l|0})`; g.fillRect(i*bw,0,bw,h); g.fillStyle='rgba(40,36,30,.5)'; g.fillRect(i*bw,0,3,h);}});
const zgibT=tex(512,512,(g,w,h)=>{g.fillStyle='#ffffff'; g.fillRect(0,0,w,h); for(const x of [0,w/2]){g.fillStyle='rgba(0,0,0,.45)'; g.fillRect(x,0,7,h); g.fillStyle='rgba(0,0,0,.12)'; g.fillRect(x+7,0,16,h);}});
const opazT=tex(512,512,(g,w,h)=>{const n=8,bh=h/n; for(let i=0;i<n;i++){const l=rnd()*16; g.fillStyle=`rgb(${164+l|0},${161+l|0},${154+l|0})`; g.fillRect(0,i*bh,w,bh); g.fillStyle='rgba(60,58,54,.35)'; g.fillRect(0,i*bh,w,2);}});
const mCrniLes=M({map:crniT},1.2), mSivLes=M({map:sivT},1.2), mBeton=M({map:opazT},1.6), mGrafit=M({map:zgibT,color:'#4b4f52',metalness:0.35,roughness:0.5},1.1),
 mCorten=M({map:zgibT,color:'#7d4a32',roughness:0.8},1.1), mSvetlaPl=M({map:zgibT,color:'#c4c6c2',metalness:0.3,roughness:0.5},1.1), mZelena=M({color:'#6f8150',roughness:1});
let roofPanels=[]; // vse ploskve kritine; material[0] je kritina (za izbiro kritine)
function mreza(par,tri,m){// tri: [[A,B,C,skupina],...] s točkami THREE.Vector3; UV po ravnini trikotnika, y teksture teče po strmini
 const pos=[],nor=[],uv=[],g=new THREE.BufferGeometry(), mm=Array.isArray(m)?m:[m]; let zac=0;
 for(let k=0;k<mm.length;k++){const ts=mm[k].userData.ts||1; let n0=0; for(const [A,B_,C,sk] of tri){if((sk||0)!==k) continue; const n=B_.clone().sub(A).cross(C.clone().sub(A)); if(n.lengthSq()<1e-10) continue; n.normalize();
   const t1=Math.abs(n.y)>0.999?new THREE.Vector3(1,0,0):new THREE.Vector3(0,1,0).cross(n).normalize(), t2=n.clone().cross(t1);
   for(const p of [A,B_,C]){pos.push(p.x,p.y,p.z); nor.push(n.x,n.y,n.z); uv.push(p.dot(t1)/ts,p.dot(t2)/ts);} n0+=3;}
  if(n0) g.addGroup(zac,n0,k); zac+=n0;}
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3)); g.setAttribute('normal',new THREE.Float32BufferAttribute(nor,3)); g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
 const o=new THREE.Mesh(g,mm); o.castShadow=o.receiveShadow=true; par.add(o); return o;}
// plošča iz konveksnega ravnega poligona: tocke [[x,y,z],...] so SPODNJA ploskev, debelina deb gre navpično navzgor; m=[zgoraj, spodaj, rob]
function plosca(par,tocke,deb,m){let p=tocke.map(q=>new THREE.Vector3(q[0],q[1],q[2])).filter((q,i,a)=>q.distanceTo(a[(i+1)%a.length])>1e-4); if(p.length<3) return null; let ny=0; for(let i=0;i<p.length;i++){const a=p[i],b=p[(i+1)%p.length]; ny+=a.z*b.x-a.x*b.z;} if(ny<0) p.reverse();
 const v=p.map(q=>q.clone().setY(q.y+deb)), t=[]; for(let i=1;i<p.length-1;i++){t.push([v[0],v[i],v[i+1],0],[p[0],p[i+1],p[i],1]);} for(let i=0;i<p.length;i++){const j=(i+1)%p.length; t.push([p[i],p[j],v[j],2],[p[i],v[j],v[i],2]);}
 return mreza(par,t,m);}
// streha nad pravokotnikom x0..x1, z0..z1 (zunanji rob sten). tip: 'dvokapna' | 'enokapna' | 'ravna' | 'stirikapna'
//  os: smer slemena 'x' ali 'z'; nk: naklon v °; kap: spodnji rob strehe na steni (enokapna: na nižji steni; dvokapna: na steni z večjo prečno koordinato)
//  kap2 (dvokapna): višina druge kapi; zamik: premik slemena -0.4..0.4 širine (nesimetrična streha); obrni (enokapna): višja stran je tista z večjo koordinato
//  ovS / ovG: napušč ob kapi / ob zatrepu (0 = brez, enoten ovoj); deb: debelina; m: [kritina, podbitje, rob]; atika (ravna): višina venca
// vrne {visina(x,z): spodnji rob strehe v točki, sleme}; s tem stenaPod() zapre zid natanko do strehe
function streha(par,o){const {x0,x1,z0,z1,tip='dvokapna',os='x',nk=35,kap,zamik=0,obrni=false,ovS=0.5,ovG=0.4,deb=0.26,atika=0.35,m=[mGrafit,mPine,mFrame]}=o;
 const P=(u,v,y)=>os=='x'?[u,y,v]:[v,y,u], [u0,u1,v0,v1]=os=='x'?[x0,x1,z0,z1]:[z0,z1,x0,x1], tn=Math.tan(nk*Math.PI/180), uv_=(x,z)=>os=='x'?[x,z]:[z,x];
 const plo=(t)=>{const q=plosca(par,t,deb,m); if(q) roofPanels.push(q);}; let f, sleme=kap;
 if(tip=='ravna'){f=()=>kap; plo([P(u0-ovG,v0-ovS,kap),P(u1+ovG,v0-ovS,kap),P(u1+ovG,v1+ovS,kap),P(u0-ovG,v1+ovS,kap)]);
  if(atika>0){const a=x0-(os=='x'?ovG:ovS),b=x1+(os=='x'?ovG:ovS),c=z0-(os=='x'?ovS:ovG),d=z1+(os=='x'?ovS:ovG),y=kap+deb,t=0.18; box(par,a,b,y,y+atika,c,c+t,m[2]); box(par,a,b,y,y+atika,d-t,d,m[2]); box(par,a,a+t,y,y+atika,c+t,d-t,m[2]); box(par,b-t,b,y,y+atika,c+t,d-t,m[2]);}}
 else if(tip=='enokapna'){sleme=kap+(v1-v0)*tn; f=(u,v)=>kap+(obrni?v-v0:v1-v)*tn; const a=v0-ovS,b=v1+ovS; plo([P(u0-ovG,a,f(0,a)),P(u1+ovG,a,f(0,a)),P(u1+ovG,b,f(0,b)),P(u0-ovG,b,f(0,b))]);}
 else if(tip=='stirikapna'){const V=v1-v0,U=u1-u0,r=Math.min(U,V)/2; sleme=kap+r*tn; f=(u,v)=>kap+Math.min(u-u0,u1-u,v-v0,v1-v)*tn; const e=ovS,k=kap-e*tn,um=(u0+u1)/2,vm=(v0+v1)/2, s0=U>=V?[u0+r,vm]:[um,v0+r], s1=U>=V?[u1-r,vm]:[um,v1-r];
  const A=P(u0-e,v0-e,k),B_=P(u1+e,v0-e,k),C=P(u1+e,v1+e,k),E=P(u0-e,v1+e,k),S=P(s0[0],s0[1],sleme),T_=P(s1[0],s1[1],sleme); if(U>=V){plo([A,B_,T_,S]); plo([C,E,S,T_]); plo([E,A,S]); plo([B_,C,T_]);} else {plo([E,A,S,T_]); plo([B_,C,T_,S]); plo([A,B_,S]); plo([C,E,T_]);}}
 else {const vs=(v0+v1)/2+zamik*(v1-v0), k2=o.kap2??kap; sleme=kap+(v1-vs)*tn; const t2=(sleme-k2)/(vs-v0); f=(u,v)=>v>=vs?sleme-(v-vs)*tn:sleme-(vs-v)*t2;
  plo([P(u0-ovG,vs,sleme),P(u1+ovG,vs,sleme),P(u1+ovG,v1+ovS,f(0,v1+ovS)),P(u0-ovG,v1+ovS,f(0,v1+ovS))]); plo([P(u0-ovG,vs,sleme),P(u1+ovG,vs,sleme),P(u1+ovG,v0-ovS,f(0,v0-ovS)),P(u0-ovG,v0-ovS,f(0,v0-ovS))]);}
 return {visina:(x,z)=>f(...uv_(x,z)),sleme};}
// stena s poljubnim vrhom (do strehe): axis/c/a0/a1/t/mOut/mIn/out kot wall(); vrh: število ali funkcija a=>y (npr. a=>S.visina(a,z)); lom: koordinate, kjer se vrh lomi (sleme)
//  ops: {c,w,s,t,k} kot pri wall() ali {pts:[[a,y],...]} za poljubno steklo (zasteklen zatrep, trapez); pts so absolutne višine; vsaj 0,08 m od roba stene, odprtine se ne prekrivajo
function stenaPod(par,axis,c,a0,a1,y0,vrh,t,ops,mOut,mIn,out,lom=[]){const f=typeof vrh=='number'?()=>vrh:vrh, sh=new THREE.Shape(); const vr=[a0,...lom.filter(a=>a>a0+0.01&&a<a1-0.01).sort((p,q)=>p-q),a1];
 sh.moveTo(a0,y0); sh.lineTo(a1,y0); for(const a of vr.reverse()) sh.lineTo(a,f(a)); sh.closePath(); const okna=[];
 for(const o of ops){const pts=o.pts||[[o.c-o.w/2,y0+Math.max(o.s,0.02)],[o.c+o.w/2,y0+Math.max(o.s,0.02)],[o.c+o.w/2,y0+o.t],[o.c-o.w/2,y0+o.t]]; const h=new THREE.Path(); pts.forEach((p,i)=>i?h.lineTo(p[0],p[1]):h.moveTo(p[0],p[1])); h.closePath(); sh.holes.push(h); okna.push([o,pts]);}
 const g3=new THREE.ShapeGeometry(sh), I=g3.index, Q=g3.attributes.position, tri=[], W=(a,y,d)=>axis=='x'?new THREE.Vector3(a,y,c+d):new THREE.Vector3(c+d,y,a);
 const obr=axis=='x'?1:-1, dodaj=(A,B_,C,s)=>tri.push(obr>0?[A,B_,C,s]:[A,C,B_,s]), sk=d=>(d>0)==(out>0)?0:1;
 for(let i=0;i<I.count;i+=3){const p=[0,1,2].map(k=>[Q.getX(I.getX(i+k)),Q.getY(I.getX(i+k))]); const h=t/2; dodaj(...p.map(q=>W(q[0],q[1],h)),sk(1)); dodaj(W(...p[0],-h),W(...p[2],-h),W(...p[1],-h),sk(-1));}
 const rob=(L,s)=>{let ar=0; for(let i=0;i<L.length;i++){const p=L[i],q=L[(i+1)%L.length]; ar+=p.x*q.y-q.x*p.y;} const K=(ar>0)==s?L:L.slice().reverse(); for(let i=0;i<K.length;i++){const p=K[i],q=K[(i+1)%K.length],h=t/2; if(Math.hypot(p.x-q.x,p.y-q.y)<1e-6) continue; const A=W(p.x,p.y,h),B_=W(q.x,q.y,h),C=W(q.x,q.y,-h),E=W(p.x,p.y,-h); dodaj(A,C,B_,0); dodaj(A,E,C,0);}};
 rob(sh.getPoints(),true); for(const h of sh.holes) rob(h.getPoints(),false);
 const o3=mreza(par,tri,[mOut,mIn]);
 for(const [o,pts] of okna){if(o.k=='none'){(window.__odprtine??=[]).push({par,axis,c,l:Math.min(...pts.map(p=>p[0])),r:Math.max(...pts.map(p=>p[0])),y:y0}); continue;} if(o.k=='door'||o.k=='gdoor'){door(par,axis,c,o.c-o.w/2,o.c+o.w/2,y0+0.02,y0+o.t,out,o.k=='gdoor',o.flip); continue;} steklo(par,axis,c,pts,o.deli);}
 return o3;}
// steklo s tankim okvirjem v poljubnem konveksnem poligonu [[a,y],...]; deli: število navpičnih polj (velika stekla ≈ 1 polje na 1,5 m)
function steklo(par,axis,c,pts,deli){const W=(a,y,d)=>axis=='x'?new THREE.Vector3(a,y,c+d):new THREE.Vector3(c+d,y,a), t=[]; for(let i=1;i<pts.length-1;i++){t.push([W(...pts[0],0),W(...pts[i],0),W(...pts[i+1],0),0],[W(...pts[0],0),W(...pts[i+1],0),W(...pts[i],0),0]);} const g=mreza(par,t,[mGlass]); g.castShadow=false;
 const preka=(p,q)=>{const A=W(...p,0),B_=W(...q,0),l=A.distanceTo(B_); if(l<0.02) return; const b=new THREE.Mesh(new THREE.BoxGeometry(0.07,l,0.1),mFrame); b.position.copy(A).add(B_).multiplyScalar(0.5); b.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),B_.clone().sub(A).normalize()); par.add(b);};
 for(let i=0;i<pts.length;i++) preka(pts[i],pts[(i+1)%pts.length]);
 const xs=pts.map(p=>p[0]), l=Math.min(...xs), r=Math.max(...xs), n=deli||Math.max(1,Math.round((r-l)/1.5)); for(let k=1;k<n;k++){const a=l+(r-l)*k/n, ys=[]; for(let i=0;i<pts.length;i++){const p=pts[i],q=pts[(i+1)%pts.length]; if((p[0]-a)*(q[0]-a)<0) ys.push(p[1]+(q[1]-p[1])*(a-p[0])/(q[0]-p[0])); else if(Math.abs(p[0]-a)<1e-6) ys.push(p[1]);} if(ys.length>1) preka([a,Math.min(...ys)],[a,Math.max(...ys)]);}}
// kotno okno brez stebra v vogalu (x,z); sx,sz = ±1 kažeta v notranjost, wx/wz širini stekel, ya..yb steklo; zida naj tam NE bo (skrajšaj steni), parapet y0..ya in preklado yb..y1 nariše sama
function kotnoOkno(par,x,z,sx,sz,wx,wz,y0,ya,yb,y1,t,m){const X=[Math.min(x,x+sx*wx),Math.max(x,x+sx*wx)], Z_=[Math.min(z,z+sz*wz),Math.max(z,z+sz*wz)], cz=z+sz*t/2, cx=x+sx*t/2;
 for(const [a,b] of [[y0,ya],[yb,y1]]){box(par,X[0],X[1],a,b,cz-t/2,cz+t/2,m); box(par,cx-t/2,cx+t/2,a,b,sz>0?Z_[0]+t:Z_[0],sz>0?Z_[1]:Z_[1]-t,m);}
 steklo(par,'x',cz,[[sx>0?cx:X[0],ya],[sx>0?X[1]:cx,ya],[sx>0?X[1]:cx,yb],[sx>0?cx:X[0],yb]]); steklo(par,'z',cx,[[sz>0?cz:Z_[0],ya],[sz>0?Z_[1]:cz,ya],[sz>0?Z_[1]:cz,yb],[sz>0?cz:Z_[0],yb]]);}
// navpične lamele kot ena mreža (senčilo, ograja, zaslon pred steklom); y1 je število ali funkcija a=>y; pusti: [[a0,a1],...] odprti deli
function lamele(par,axis,c,a0,a1,y0,y1,m,{korak=0.12,w=0.045,d=0.07,pusti=[]}={}){const f=typeof y1=='number'?()=>y1:y1, t=[]; for(let a=a0;a+w<=a1+1e-6;a+=korak){if(pusti.some(q=>a+w>q[0]&&a<q[1])) continue; const h=f(a+w/2); if(h-y0<0.05) continue;
  const V=(i,j,k)=>axis=='x'?new THREE.Vector3(a+i*w,y0+j*(h-y0),c+(k-.5)*d):new THREE.Vector3(c+(i-.5)*d,y0+j*(h-y0),a+k*w); const s=(A,B_,C,E)=>t.push([A,B_,C,0],[A,C,E,0]);
  s(V(0,0,1),V(1,0,1),V(1,1,1),V(0,1,1)); s(V(1,0,0),V(0,0,0),V(0,1,0),V(1,1,0)); s(V(1,0,1),V(1,0,0),V(1,1,0),V(1,1,1)); s(V(0,0,0),V(0,0,1),V(0,1,1),V(0,1,0)); s(V(0,1,1),V(1,1,1),V(1,1,0),V(0,1,0));}
 return t.length?mreza(par,t,[m]):null;}
// ravne površine ob objektu na pobočju: RAVNINE=[{x0,x1,z0,z1,y,zid:['z+'],brez}], y = kota površine; v hMod: y=izravnaj(y,lx,lz,RAVNINE)
//  brežina izkopa in nasipa ima naklon 1:1,5; na straneh v zid ('x-','x+','z-','z+') je namesto brežine oporni zid, ki ga nariše opornik()
function izravnaj(y,lx,lz,R,s=0.67){for(const r of R){const z=r.zid||[]; if((z.includes('x-')&&lx<r.x0)||(z.includes('x+')&&lx>r.x1)||(z.includes('z-')&&lz<r.z0)||(z.includes('z+')&&lz>r.z1)) continue; const d=rectDist(lx,lz,r.x0,r.x1,r.z0,r.z1); y=Math.min(Math.max(y,r.y-0.04-d*s),r.y-0.04+d*s);} return y;}
// tlak (deb 6 cm, vrh na y) in oporni zidovi ravnine; teren: (lx,lz)=>višina naravnega terena v lokalnih oseh
function opornik(par,r,teren,mTlak,mZid=mBeton){box(par,r.x0,r.x1,r.y-0.06,r.y,r.z0,r.z1,mTlak,true); const t=0.25; for(const q of r.zid||[]){const x=q[0]=='x', c=q=='x-'?r.x0-t/2:q=='x+'?r.x1+t/2:q=='z-'?r.z0-t/2:r.z1+t/2, [a,b]=x?[r.z0-t,r.z1+t]:[r.x0-t,r.x1+t]; let lo=1e9,hi=-1e9; for(let k=0;k<=8;k++){const u=a+(b-a)*k/8, h=x?teren(c,u):teren(u,c); lo=Math.min(lo,h); hi=Math.max(hi,h);}
  const dno=Math.min(lo,r.y)-0.4, vrh=Math.max(r.y,hi)+0.05; x?box(par,c-t/2,c+t/2,dno,vrh,a,b,mZid):box(par,a,b,dno,vrh,c-t/2,c+t/2,mZid);}}
