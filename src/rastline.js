// Izris rastlin gozdnega vrta: vejice z listi, debla, veje, plodovi in cvetovi (Three.js, instancirano).
// VIR: src/rastline.js. Strani so samostojne, zato je koda vanje vstavljena med oznaki RASTLINE;
// po spremembi zaženi python3 src/rastline.py. Od strani potrebuje THREE, lowP in SPC (barve plodov).
// Listi niso posamezni: ena ploskev je cela vejica z listi, zato je krošnja gosta z malo trikotniki.
const LF=lowP?.6:1,LV=lowP?1.22:1;  // telefon: manj vejic, te so malo večje, da krošnja ostane polna
let seed=12345;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
const ZLATI=2.39996;
/* teksture: prosojne pike dobijo barvo lista, da rob vejice od daleč ni črn */
function ctex(draw,barva=[196,200,150],n=256){const c=document.createElement('canvas');c.width=c.height=n;const x=c.getContext('2d',{willReadFrequently:true});x.scale(n/256,n/256);x.lineCap='round';draw(x);
 const d=new Uint8Array(x.getImageData(0,0,n,n).data);for(let i=0;i<d.length;i+=4)if(d[i+3]<8){d[i]=barva[0];d[i+1]=barva[1];d[i+2]=barva[2];}
 const t=new THREE.DataTexture(d,n,n);t.flipY=true;t.colorSpace=THREE.SRGBColorSpace;t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=4;t.needsUpdate=true;return t;}
/* en list z dnom v (X,Y), zasukan za a, dolžine L in širine w; svetlost s */
function list(x,X,Y,a,L,w,s,krpe){x.save();x.translate(X,Y);x.rotate(a);const b=(k)=>`rgb(${Math.round(214*s*k)},${Math.round(214*s*k)},${Math.round(158*s*k)})`;
 const g=x.createLinearGradient(-w,0,w,0);g.addColorStop(0,b(.74));g.addColorStop(.49,b(1.02));g.addColorStop(.51,b(1.12));g.addColorStop(1,b(.95));x.fillStyle=g;x.beginPath();
 if(krpe){for(const k of [-1.15,-.55,0,.55,1.15]){const l=L*(1-.22*Math.abs(k));x.save();x.translate(0,-L*.18);x.rotate(k);x.moveTo(0,0);x.ellipse(0,-l*.4,w*.42,l*.42,0,0,7);x.restore();}}
 else{x.moveTo(0,0);x.bezierCurveTo(w*1.25,-L*.22,w*.95,-L*.72,0,-L);x.bezierCurveTo(-w*.95,-L*.72,-w*1.25,-L*.22,0,0);}
 x.fill();x.strokeStyle='rgba(80,100,60,.4)';x.lineWidth=1.4;x.beginPath();x.moveTo(0,0);x.lineTo(0,-L*.92);x.stroke();x.restore();}
const steblo=(x,x1,y1,x2,y2,w)=>{x.strokeStyle='rgb(150,142,112)';x.lineWidth=w;x.beginPath();x.moveTo(x1,y1);x.quadraticCurveTo(x1,(y1+y2)/2,x2,y2);x.stroke();};
/* vejica: pecelj od dna do vrha, listi izmenično, spodnji bolj razprti */
function vejica(x,n,L,w,krpe){steblo(x,128,256,132,60,4);for(let i=0;i<n;i++){const t=i/(n-1),s=i%2?1:-1,y=232-t*165;list(x,128+t*3,y,s*(1.25-.85*t)+(rnd()-.5)*.35,L*(.8+rnd()*.35),w*(.85+rnd()*.3),.6+rnd()*.46,krpe);}list(x,132,68,(rnd()-.5)*.3,L*.8,w*.85,1,krpe);}
const LT={
 oval:ctex(x=>vejica(x,14,70,13.5)),
 round:ctex(x=>vejica(x,11,70,22)),
 narrow:ctex(x=>vejica(x,16,88,8)),
 lobed:ctex(x=>vejica(x,10,76,34,true)),
 compound:ctex(x=>{for(const [a,l] of [[-1.05,150],[1.05,150],[-.5,185],[.55,185],[0,225]]){x.save();x.translate(128,254);x.rotate(a);steblo(x,0,0,0,-l*.86,3);for(let i=0;i<4;i++)for(const s of [-1,1])list(x,0,-l*(.28+i*.18),s*1.1,l*.25,l*.062,.76+rnd()*.32);list(x,0,-l*.84,0,l*.22,l*.06,1);x.restore();}}),
 needle:ctex(x=>{for(const [a,l] of [[-.32,205],[.3,215],[-.12,240],[.1,246]]){x.save();x.translate(128,256);x.rotate(a);steblo(x,0,0,0,-l*.95,3);for(let i=0;i<22;i++)list(x,0,-l*(.08+i*.041),(i%2?1:-1)*(.65+rnd()*.3),36,3.6,.74+rnd()*.34);x.restore();}}),
 blade:ctex(x=>{for(let i=0;i<9;i++){const u=(i/8-.5)*2,s=.72+rnd()*.36,v=128+u*(70+rnd()*45),h=20+Math.abs(u)*70+rnd()*30;x.fillStyle=`rgb(${212*s|0},${216*s|0},${168*s|0})`;x.beginPath();x.moveTo(122+u*22,256);x.quadraticCurveTo(122+u*26,130,v,h);x.quadraticCurveTo(136+u*26,130,136+u*22,256);x.fill();}}),
 feather:ctex(x=>{for(const [a,l] of [[-.85,170],[.85,170],[-.35,215],[.4,210],[0,240]]){x.save();x.translate(128,254);x.rotate(a);x.strokeStyle='rgb(196,212,178)';x.lineWidth=3;x.beginPath();x.moveTo(0,0);x.lineTo(0,-l);x.stroke();x.lineWidth=2.6;for(let y=l*.25;y<l;y+=9){const k=(l-y)*.28+7;x.beginPath();x.moveTo(-k,-y-k*.7);x.lineTo(0,-y);x.lineTo(k,-y-k*.7);x.stroke();}x.restore();}})};
const ASP={oval:.95,round:1,narrow:.95,needle:.7,blade:.8,lobed:1,compound:1,feather:.95};  // širina proti višini vejice
const VEJ={oval:3.9,round:3.9,narrow:3.4,needle:4,blade:1,lobed:3.8,compound:3.2,feather:2.2};   // velikost vejice proti velikosti lista
function cvet(x,X,Y,r,sred){x.save();x.translate(X,Y);x.rotate(rnd()*6);for(let i=0;i<5;i++){x.rotate(Math.PI*2/5);const g=x.createRadialGradient(0,-r*.5,1,0,-r*.5,r*.6);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#dedede');x.fillStyle=g;x.beginPath();x.ellipse(0,-r*.52,r*.36,r*.5,0,0,7);x.fill();}x.fillStyle=sred||'#ead27a';x.beginPath();x.arc(0,0,r*.17,0,7);x.fill();x.restore();}
const BELA=[235,235,235];
const FT={flower:ctex(x=>cvet(x,128,128,120,'#f2d040'),BELA,128),
 grozd:ctex(x=>{for(let i=0;i<9;i++){const a=i*ZLATI,r=i?26*Math.sqrt(i)+10:0;cvet(x,128+Math.cos(a)*r,128+Math.sin(a)*r,38+rnd()*8);}},BELA),
 klas:ctex(x=>{x.strokeStyle='rgb(150,160,130)';x.lineWidth=5;x.beginPath();x.moveTo(128,256);x.lineTo(128,60);x.stroke();for(let y=14;y<170;y+=15)for(const s of [-1,0,1]){const k=.72+rnd()*.28;x.fillStyle=`rgb(${255*k|0},${255*k|0},${255*k|0})`;x.beginPath();x.ellipse(128+s*17*(.6+y/260),y+Math.abs(s)*6,12,11,0,0,7);x.fill();}},BELA,128),
 umbel:ctex(x=>{x.fillStyle='#ffffff';for(let i=0;i<150;i++){const a=rnd()*6.28,r=Math.sqrt(rnd())*114;x.beginPath();x.arc(128+Math.cos(a)*r,128+Math.sin(a)*r,7+rnd()*5,0,7);x.fill();}},BELA,128)};
/* cvetovi in latje rastlin med drevjem: marjetica in slamnik (barva pripade venčnim listom), glavica z nitkami, zračna travna lat */
const kosara=(x,n,l,w,sred,r)=>{for(let i=0;i<n;i++){x.save();x.translate(128,128);x.rotate(i/n*6.283+(rnd()-.5)*.12);const s=225+rnd()*30|0;x.fillStyle=`rgb(${s},${s},${s})`;x.beginPath();x.ellipse(0,-l*.56,w,l*.46,0,0,7);x.fill();x.restore();}
 const g=x.createRadialGradient(120,118,2,128,128,r);g.addColorStop(0,sred[0]);g.addColorStop(1,sred[1]);x.fillStyle=g;x.beginPath();x.arc(128,128,r,0,7);x.fill();};
Object.assign(FT,{marjetica:ctex(x=>kosara(x,19,122,12,['#ffe066','#d99a1c'],36),BELA,128),slamnik:ctex(x=>kosara(x,14,124,17,['#e08a3c','#7a3a1c'],46),BELA,128),
 glavica:ctex(x=>{for(let i=0;i<230;i++){const a=rnd()*6.283,r=60+rnd()*62,s=170+rnd()*85|0;x.strokeStyle=`rgb(${s},${s},${s})`;x.lineWidth=5+rnd()*5;x.beginPath();x.moveTo(128+Math.cos(a)*r*.25,128+Math.sin(a)*r*.25);x.lineTo(128+Math.cos(a)*r,128+Math.sin(a)*r);x.stroke();}},BELA,128),
 lat:ctex(x=>{x.strokeStyle='rgb(200,196,176)';x.lineWidth=5;x.beginPath();x.moveTo(128,256);x.lineTo(128,14);x.stroke();for(let y=20;y<210;y+=13)for(const s of [-1,1]){const l=(10+(y-14)*.26)*(.75+rnd()*.4),X=128+s*l,Y=y-l*.35;x.lineWidth=3;x.beginPath();x.moveTo(128,y+8);x.quadraticCurveTo(128+s*l*.5,y-l*.1,X,Y);x.stroke();for(let k=0;k<4;k++){const t=.4+k*.2;x.fillStyle=`rgb(${175+rnd()*45|0},${165+rnd()*45|0},${145+rnd()*45|0})`;x.beginPath();x.ellipse(128+s*l*t,y+8-(8+l*.35)*t,5,9,s*.7,0,7);x.fill();}}},BELA,128)});
const barkT=ctex(x=>{x.fillStyle='#d3c8bc';x.fillRect(0,0,256,256);for(let i=0;i<900;i++){const X=rnd()*256,Y=rnd()*256,l=14+rnd()*46,t=rnd()<.6;x.strokeStyle=t?`rgba(70,58,48,${.08+rnd()*.22})`:`rgba(245,238,228,${.06+rnd()*.16})`;x.lineWidth=1+rnd()*3.5;for(const [a,b] of [[0,0],[256,0],[-256,0],[0,256],[0,-256]]){x.beginPath();x.moveTo(X+a,Y+b);x.quadraticCurveTo(X+a+(rnd()-.5)*8,Y+b+l/2,X+a+(rnd()-.5)*6,Y+b+l);x.stroke();}}});barkT.wrapS=barkT.wrapT=THREE.RepeatWrapping;
/* vrste: f oblika (tree/shrub/tuft/mound/tall), k kje je krošnja najširša (0 spodaj, 1 zgoraj), vod osrednje deblo do vrha,
   lt list, lc barva lista, ls velikost lista (m), fr plod, frR polmer, frN na šop, frY podolgovatost, fl cvet, flT vrsta cveta */
const SPEC={};const def=(names,o)=>names.forEach(n=>SPEC[n]=o);
def(['Jablana bobovec','Jablana kanadka','Jablana carjevič','Jablana krivopecelj','Jablana jonatan','Jablana boskop'],{f:'tree',sp:1,up:.45,tr:.36,dr:.05,lt:'oval',lc:'#5a8a3c',ls:.11,frR:.045,frN:1.4,bk:'#7a6a5a'});
def(['Hruška tepka','Hruška viljamovka'],{f:'tree',sp:.55,up:.85,tr:.42,dr:.02,lt:'oval',lc:'#3f7a34',ls:.1,frR:.04,frY:1.35,frN:1.2,bk:'#5e5048'});
def(['Češnja'],{f:'tree',sp:.85,up:.62,tr:.45,dr:.03,lt:'oval',lc:'#4f8a3a',ls:.13,frR:.014,frN:6,bk:'#6a4038'});
def(['Češplja','Renkloda'],{f:'tree',sp:.7,up:.7,tr:.38,dr:.04,lt:'oval',lc:'#4a7a48',ls:.09,frR:.022,frY:1.25,frN:3,bk:'#5a4a44'});
def(['Vinogradniška breskev'],{f:'tree',sp:1.1,up:.5,tr:.28,dr:.06,lt:'narrow',lc:'#6a9a3e',ls:.15,frR:.038,frN:1.2,bk:'#6a4a40'});
def(['Kutina'],{f:'tree',sp:1,up:.35,tr:.25,dr:.08,lt:'round',lc:'#7a9a4a',ls:.09,frR:.05,frY:1.15,frN:1,bk:'#6a5a4a'});
def(['Mušmula'],{f:'tree',sp:1,up:.3,tr:.3,dr:.1,lt:'narrow',lc:'#55803a',ls:.14,frR:.025,frN:1.5,bk:'#6a5a4a'});
def(['Sibirska akacija'],{f:'tree',multi:3,sp:.55,up:.85,tr:.2,dr:.02,lt:'compound',lc:'#8ab050',ls:.1,fl:'#f2d64b',flN:4,bk:'#6a6a50'});
def(['Goumi'],{f:'tree',multi:4,sp:.9,up:.55,tr:.12,dr:.06,lt:'narrow',lc:'#9aa88a',ls:.07,frR:.012,frY:1.4,frN:6,bk:'#6a5a48'});
def(['Kovačnik'],{f:'tree',multi:3,sp:.7,up:.75,tr:.18,dr:.03,lt:'oval',lc:'#6aa04a',ls:.07,frR:.012,frN:6,fl:'#ffffff',flN:2,bk:'#7a7a70'});
def(['Črni ribez'],{f:'shrub',n:8,tilt:.25,dr:.06,lt:'lobed',lc:'#4a7a3a',ls:.07,frR:.008,frN:7});
def(['Rdeči ribez'],{f:'shrub',n:8,tilt:.25,dr:.06,lt:'lobed',lc:'#5a8a40',ls:.07,frR:.008,frN:8});
def(['Josta'],{f:'shrub',n:8,tilt:.3,dr:.06,lt:'lobed',lc:'#4a7a3e',ls:.075,frR:.01,frN:5});
def(['Kosmulja'],{f:'shrub',n:9,tilt:.42,dr:.15,lt:'lobed',lc:'#6a9a48',ls:.05,frR:.014,frY:1.15,frN:3});
def(['Aronija'],{f:'shrub',n:7,tilt:.2,dr:.04,lt:'oval',lc:'#3e6a34',ls:.07,frR:.009,frN:8});
def(['Malina'],{f:'shrub',n:11,tilt:.3,dr:.25,lt:'compound',lc:'#5a8a44',ls:.11,frR:.012,frY:1.2,frN:3});
def(['Leska'],{f:'shrub',n:9,tilt:.25,dr:.05,lt:'round',lc:'#5f8a3c',ls:.12,frR:.012,frN:2});
def(['Dren'],{f:'shrub',n:6,tilt:.3,dr:.05,lt:'oval',lc:'#4f7f3a',ls:.08,frR:.009,frY:1.4,frN:3});
def(['Šipek'],{f:'shrub',n:10,tilt:.5,dr:.3,lt:'compound',lc:'#5a8a40',ls:.08,frR:.012,frY:1.4,frN:2,fl:'#f2a0b8',flN:2});
def(['Črni bezeg'],{f:'shrub',n:6,tilt:.35,dr:.06,lt:'compound',lc:'#486f36',ls:.15,fl:'#f4f0dc',flT:'umbel',flN:2});
def(['Rakitovec'],{f:'shrub',n:6,tilt:.25,dr:.04,lt:'narrow',lc:'#a8b09a',ls:.07,frR:.008,frN:8});
def(['Sivka'],{f:'tuft',lt:'needle',lc:'#8a9a8a',ls:.07,n:70,fl:'#8e7cc3',flT:'spike',flN:14});
def(['Rožmarin'],{f:'tuft',lt:'needle',lc:'#4f6f5a',ls:.04,n:110,fl:'#9ab0e0',flN:8});
def(['Šetraj'],{f:'tuft',lt:'narrow',lc:'#6a8a52',ls:.03,n:80,fl:'#e8d8f0',flN:10});
def(['Drobnjak','Narcise','Česen'],{f:'tuft',lt:'blade',lc:'#4f8a3a',ls:.32,n:28,fl:'#9b7bd4',flT:'ball',flN:5});
def(['Žajbelj','Melisa','Meta (v koritu)','Boraga','Gabez'],{f:'mound',lt:'oval',lc:'#9aa890',ls:.07,n:45});
def(['Timijan','Origano','Bela detelja'],{f:'mound',lt:'round',lc:'#6f8a5a',ls:.025,n:110,fl:'#d0a0c8',flN:14});
def(['Peteršilj','Rman'],{f:'mound',lt:'compound',lc:'#3f8a3a',ls:.08,n:32});
def(['Luštrek','Koper'],{f:'tall',lt:'feather',lc:'#8ab05a',ls:.14,n:22,fl:'#e8d040',flT:'umbel',flN:3});
Object.assign(SPEC['Melisa']={...SPEC['Melisa']},{lc:'#7ab04a',ls:.05});Object.assign(SPEC['Meta (v koritu)']={...SPEC['Meta (v koritu)']},{lc:'#4fa060',ls:.045});
SPEC['Žajbelj']={...SPEC['Žajbelj'],fl:'#8a7ac0',flN:6};SPEC['Boraga']={...SPEC['Boraga'],lc:'#6a8a5a',fl:'#4a7fd4',flN:8};SPEC['Gabez']={...SPEC['Gabez'],lt:'narrow',lc:'#4f7a3e',ls:.12,fl:'#7d5ba6',flN:6};
SPEC['Timijan']={...SPEC['Timijan'],lt:'narrow',ls:.02};SPEC['Origano']={...SPEC['Origano'],lc:'#6f9a4a',fl:'#e0b0d0'};SPEC['Bela detelja']={...SPEC['Bela detelja'],lc:'#5a9a44',fl:'#f4f4f0',flT:'ball'};
SPEC['Rman']={...SPEC['Rman'],lt:'feather',lc:'#7a9a5a',fl:'#f0ead0',flT:'umbel',flN:4};SPEC['Luštrek']={...SPEC['Luštrek'],lt:'compound',lc:'#4f7a34',ls:.11,fl:'#d0c060'};
SPEC['Narcise']={...SPEC['Narcise'],lc:'#5a8a4a',ls:.24,n:9,fl:'#f5d94a',flT:'flower',flN:3};SPEC['Česen']={...SPEC['Česen'],lc:'#6a9a5a',ls:.3,n:7,fl:'#e8e2f0',flN:1};
def(['Marelica'],{...SPEC['Češplja'],up:.5,lt:'round',lc:'#5f8f42',frR:.022,fc:'#f0a040'});
def(['Robida'],{...SPEC['Malina'],lc:'#4a7a3c',tilt:.5,fc:'#2a2030'});
def(['Gozdna jagoda'],{f:'mound',lt:'compound',lc:'#4f8a3c',ls:.05,n:40});
/* rože, trave in pokrovne rastline namesto trate: 'roza' = listi pri tleh in cvetovi na steblih, 'trava' = šop z latmi, 'preproga' = nizka in sklenjena */
def(['Travniška kadulja'],{f:'roza',lt:'oval',lc:'#5f8450',ls:.06,n:22,fl:'#5a4fb0',flT:'klas',flN:14,flR:.351});
def(['Ivanjščica'],{f:'roza',lt:'narrow',lc:'#5a8a42',ls:.05,n:22,fl:'#ffffff',flT:'marjetica',flN:19,flR:.101});
def(['Njivsko grabljišče'],{f:'roza',lt:'narrow',lc:'#6a9050',ls:.07,n:22,fl:'#a68fd6',flT:'glavica',flN:15,flR:.081});
def(['Navadni glavinec'],{f:'roza',lt:'narrow',lc:'#557f45',ls:.06,n:22,fl:'#b8479c',flT:'glavica',flN:17,flR:.074});
def(['Ameriški slamnik'],{f:'roza',lt:'oval',lc:'#4a7a3a',ls:.07,n:24,fl:'#dc7fb4',flT:'slamnik',flN:14,flR:.155});
def(['Orlica'],{f:'roza',lt:'lobed',lc:'#6a9468',ls:.05,n:22,fl:'#6a58b8',flT:'flower',flN:15,flR:.081});
def(['Gozdna krvomočnica'],{f:'roza',lt:'lobed',lc:'#4f8440',ls:.05,n:27,fl:'#a46ad0',flT:'flower',flN:24,flR:.068});
def(['Pljučnik'],{f:'roza',lt:'oval',lc:'#6f9470',ls:.05,n:24,fl:'#7a6ad0',flT:'grozd',flN:15,flR:.095});
def(['Trobentica'],{f:'roza',lt:'oval',lc:'#7aa04e',ls:.045,n:19,fl:'#f6ec9a',flT:'flower',flN:20,flR:.057});
def(['Žafran'],{f:'roza',lt:'needle',lc:'#5a8a4a',ls:.03,n:11,fl:'#9a78d8',flT:'flower',flN:20,flR:.074});
def(['Mali zvonček'],{f:'roza',lt:'needle',lc:'#6a9a78',ls:.03,n:11,fl:'#ffffff',flT:'flower',flN:20,flR:.047});
def(['Ovčja bilnica'],{f:'trava',lt:'blade',lc:'#8aa890',ls:.1,n:22,fl:'#d6c48e',flN:9});
def(['Migalica'],{f:'trava',lt:'blade',lc:'#7fa04e',ls:.1,n:18,fl:'#c0a08a',flN:12});
def(['Pokončna stoklasa'],{f:'trava',lt:'blade',lc:'#7a9a4a',ls:.1,n:20,fl:'#b89a6a',flN:12});
def(['Rušnata masnica'],{f:'trava',lt:'blade',lc:'#4f8038',ls:.1,n:24,fl:'#dcc88a',flN:16});
def(['Gozdna bekica'],{f:'trava',lt:'blade',lc:'#4a7a34',ls:.1,n:20,fl:'#9a7a4a',flN:6});
def(['Gozdni šaš'],{f:'trava',lt:'blade',lc:'#649040',ls:.1,n:22,fl:'#a89a5a',flN:6});
def(['Materina dušica'],{f:'preproga',lt:'round',lc:'#5f8250',ls:.03,n:42,fl:'#c678c0',flT:'umbel',flN:36,flR:.081});
def(['Bela detelja (preproga)'],{f:'preproga',lt:'lobed',lc:'#5a9a44',ls:.04,n:42,fl:'#f7f4ee',flT:'glavica',flN:22,flR:.043});
def(['Navadna nokota'],{f:'preproga',lt:'compound',lc:'#5a9244',ls:.05,n:38,fl:'#f4cc2a',flT:'grozd',flN:22,flR:.074});
def(['Plazeči skrečnik'],{f:'preproga',lt:'oval',lc:'#4a6a40',ls:.05,n:38,fl:'#4a5cc0',flT:'klas',flN:22,flR:.176});
def(['Dišeča perla'],{f:'preproga',lt:'compound',lc:'#5a9a48',ls:.05,n:42,fl:'#ffffff',flT:'umbel',flN:28,flR:.068});
def(['Plahtica'],{f:'preproga',lt:'lobed',lc:'#86aa5a',ls:.06,n:36,fl:'#d2d850',flT:'umbel',flN:20,flR:.121});
def(['Balkanska krvomočnica'],{f:'preproga',lt:'lobed',lc:'#5f9048',ls:.06,n:40,fl:'#d873a8',flT:'flower',flN:25,flR:.061});
/* rože v pasu ob hiši (vsak mesec prevladuje druga) */
def(['Narcise (pas)'],{f:'roza',lt:'needle',lc:'#5a8a4a',ls:.06,n:16,fl:'#f7d63a',flT:'flower',flN:12,flR:.1});
def(['Teloh'],{f:'roza',lt:'lobed',lc:'#3f6a3c',ls:.06,n:22,fl:'#fbf7ee',flT:'flower',flN:13,flR:.12});
def(['Spomladanska resa'],{f:'preproga',lt:'needle',lc:'#4f7a48',ls:.05,n:40,fl:'#d85f98',flT:'klas',flN:46,flR:.13});
def(['Nizka rudbekija'],{f:'roza',lt:'oval',lc:'#4a7a38',ls:.06,n:24,fl:'#f2b81e',flT:'slamnik',flN:20,flR:.12});
def(['Hermelika'],{f:'roza',lt:'round',lc:'#86a883',ls:.06,n:26,fl:'#c9587a',flT:'umbel',flN:13,flR:.17});
def(['Grmičasta astra'],{f:'roza',lt:'narrow',lc:'#4f7c40',ls:.05,n:28,fl:'#8d78d6',flT:'marjetica',flN:38,flR:.075});
def(['Vrtna krizantema'],{f:'roza',lt:'lobed',lc:'#557a48',ls:.05,n:28,fl:'#d9783a',flT:'marjetica',flN:32,flR:.09});
def(['Astilba'],{f:'roza',lt:'feather',lc:'#4a7a3c',ls:.08,n:24,fl:'#e08ab4',flT:'klas',flN:16,flR:.3});
def(['Hosta'],{f:'roza',lt:'oval',lc:'#6d9a58',ls:.1,n:26,fl:'#b7a3dc',flT:'klas',flN:11,flR:.24});
def(['Japonska anemona'],{f:'roza',lt:'lobed',lc:'#4d7c40',ls:.07,n:24,fl:'#f3c3d6',flT:'flower',flN:18,flR:.105});
def(['Bršljanasta ciklama'],{f:'roza',lt:'round',lc:'#5d8462',ls:.045,n:20,fl:'#e58ab6',flT:'flower',flN:22,flR:.06});
/* razlike v rasti: k višina najširšega dela krošnje, vod = osrednji poganjek do vrha (hruška, češnja) */
for(const [v,o] of Object.entries({Jablana:{k:.5},'Hruška':{k:.3,vod:1},'Češnja':{k:.42,vod:1},'Češplja':{k:.52},Renkloda:{k:.5},Vinogradniška:{k:.62},Marelica:{k:.58},Kutina:{k:.5},'Mušmula':{k:.48},Sibirska:{k:.66},Goumi:{k:.5},'Kovačnik':{k:.55}}))for(const n in SPEC)if(n.split(' ')[0]==v)SPEC[n]={...SPEC[n],...o};
/* drevesa okolice (niso v načrtu vrta) */
def(['Okolica 1'],{f:'tree',okolica:1,k:.45,vod:1,tr:.28,up:.7,lt:'oval',lc:'#4c7a36',ls:.2,bk:'#5e5348'});
def(['Okolica 2'],{f:'tree',okolica:1,k:.55,tr:.3,up:.5,lt:'lobed',lc:'#5a8440',ls:.2,bk:'#6b5f52'});
def(['Okolica 3'],{f:'tree',okolica:1,k:.36,vod:1,tr:.24,up:.8,lt:'round',lc:'#416d33',ls:.18,bk:'#7a7064'});
const specOf=p=>p.k=='cover'&&SPEC[p.sp+' (preproga)']||SPEC[p.sp]||SPEC[Object.keys(SPEC).find(n=>n.split(' ')[0]==String(p.sp).split(' ')[0])]||{f:p.k=='canopy'||p.k=='low'?'tree':p.k=='shrub'||p.k=='hedge'?'shrub':'mound',up:.6,tr:.35,dr:.04,tilt:.3,lt:'oval',lc:'#5a8a40',ls:.08,n:p.k=='shrub'||p.k=='hedge'?8:40};
/* deli rastlin: lokalne matrike v metrih, vezane na rastlino (pi); s = smer svetlobe (normala krošnje), dolžina = senčenost */
const PARTS={seg:[],vej:[],fruit:[],jagode:[],leaf:{},flower:{}};for(const k in LT)PARTS.leaf[k]=[];for(const k in FT)PARTS.flower[k]=[];
const V3=(x,y,z)=>new THREE.Vector3(x,y,z),_up=V3(0,1,0),_q=new THREE.Quaternion(),_v=V3(),_s=V3(),_e=new THREE.Euler(),_x=V3(),_y=V3(),_z=V3(),_m=new THREE.Matrix4();
const naklj=(k)=>V3((rnd()-.5)*k,(rnd()-.5)*k,(rnd()-.5)*k);
const ZOZ=.86;  // vsak člen veje se zoži za toliko, naslednji se začne z isto debelino, zato spojev ni videti
function addSeg(pi,a,b,r,col){const d=_v.subVectors(b,a),L=d.length();if(L<1e-4)return;_q.setFromUnitVectors(_up,d.normalize());const m=new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),_q,_s.set(r,L*1.03,r));(r>.022?PARTS.seg:PARTS.vej).push({pi,m,c:col});}
/* ukrivljena veja a→b prek c; vrne točke z debelinami */
function veja(pi,a,c,b,r,n,col,viju=0){const T=[{p:a.clone(),r}];for(let i=1;i<=n;i++){const t=i/n,u=1-t,p=a.clone().multiplyScalar(u*u).addScaledVector(c,2*u*t).addScaledVector(b,t*t);if(i<n)p.add(naklj(viju));addSeg(pi,T[i-1].p,p,T[i-1].r,col);T.push({p,r:T[i-1].r*ZOZ});}return T;}
/* vejica z listi: raste v smeri dir, ploskev gleda proti n; ao 0–1 temneje v notranjosti */
function addLeaf(pi,S,pos,dir,n,size,ao,dh=0,dl=0){const t=S.lt;_y.copy(dir).normalize();_z.copy(n).addScaledVector(_y,-n.dot(_y));if(_z.lengthSq()<1e-3)_z.set(_y.y,-_y.x,.3).addScaledVector(_y,-.3*_y.z);_z.normalize();_x.crossVectors(_y,_z);
 const sc=size*LV*(.75+rnd()*.5),m=new THREE.Matrix4().makeBasis(_x,_y,_z).scale(_s.set(sc*ASP[t],sc,sc)).setPosition(pos);
 const c=new THREE.Color(S.lc).offsetHSL(dh-.014+(rnd()-.5)*.035,-.07+(rnd()-.5)*.08,.05+dl+(rnd()-.5)*.07);PARTS.leaf[t].push({pi,m,c,s:n.clone().add(naklj(.5)).normalize().multiplyScalar(ao)});}
function addFruit(pi,S,pos,col,r){_e.set((rnd()-.5)*.4,rnd()*6.28,(rnd()-.5)*.4);_q.setFromEuler(_e);const m=new THREE.Matrix4().compose(pos,_q,_s.set(r,r*(S.frY||1),r));(r>.018?PARTS.fruit:PARTS.jagode).push({pi,m,c:new THREE.Color(col).offsetHSL((rnd()-.5)*.03,0,(rnd()-.5)*.1),f:1});}
/* lega cveta: 'gor' leži vodoravno, 'stoji' navpično, sicer poljubno */
function addFlower(pi,type,pos,size,col,lega){if(lega=='gor')_e.set(-Math.PI/2+(rnd()-.5)*.5,0,rnd()*6.28);else if(lega=='stoji')_e.set((rnd()-.5)*.4,rnd()*6.28,(rnd()-.5)*.4,'YXZ');else _e.set(rnd()*6.28,rnd()*6.28,rnd()*6.28);_q.setFromEuler(_e);_e.order='XYZ';
 PARTS.flower[type].push({pi,m:new THREE.Matrix4().compose(pos,_q,_s.setScalar(size)),c:new THREE.Color(col).offsetHSL(0,0,(rnd()-.5)*.08),f:1,s:V3(0,1,0).add(naklj(.6)).normalize()});}
const fruitCol=(p,S)=>SPC[p.sp]||S.fc||'#c0392b';
/* obris krošnje: polmer (0–1) na višini u (0–1), najširši pri k; grbine jo naredijo nesimetrično */
const obris=(u,k)=>Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(Math.min(1,Math.max(0,u)),Math.log(.5)/Math.log(k)))),.62);
function grbine(){const a=rnd()*6.28,b=rnd()*6.28,c=rnd()*6.28;return (f,u)=>1+.13*Math.sin(2*f+a+3*u)+.1*Math.sin(3*f+b-5*u)+.07*Math.sin(5*f+c+9*u);}
function genTree(pi,p,S,H,R){const bc=new THREE.Color(S.bk||'#6b5444').multiplyScalar(1.3).offsetHSL(0,0,(rnd()-.5)*.05),ns=S.multi||1,k=S.k||.5,gr=grbine(),tr=S.tr||.35;
 const y0=H*(ns>1?.14:tr*.82),hc=H-y0,r0=Math.max(.03,H*.024)/Math.sqrt(ns),ogr=[];  // ogr: točke ogrodja, iz katerih rastejo stranske veje
 const cilj=(f,u,d)=>V3(Math.cos(f)*R*.8*obris(u,k)*d*gr(f,u),y0+hc*u,Math.sin(f)*R*.8*obris(u,k)*d*gr(f,u));
 const f0=rnd()*6.28;
 if(ns>1)for(let s=0;s<ns+2;s++){const f=f0+s*ZLATI,a=V3(Math.cos(f)*R*.07,-.05,Math.sin(f)*R*.07),b=cilj(f,.72+rnd()*.2,.6);ogr.push(...veja(pi,a,V3(b.x*.3,b.y*.6,b.z*.3),b,r0,6,bc,R*.05).slice(2));}
 else{const vrh=V3((rnd()-.5)*R*.12,H*tr,(rnd()-.5)*R*.12);
  addSeg(pi,V3(0,-.12,0),V3(0,H*.022,0),r0*1.42,bc);addSeg(pi,V3(0,H*.018,0),V3(0,H*.06,0),r0*1.2,bc);  // koreninski vrat
  const deb=veja(pi,V3(0,0,0),V3((rnd()-.5)*R*.12,H*tr*.5,(rnd()-.5)*R*.12),vrh,r0*1.06,4,bc,H*.008),d=deb[4];ogr.push(d);
  if(S.vod){const b=V3(vrh.x+(rnd()-.5)*R*.2,H*.9,vrh.z+(rnd()-.5)*R*.2);ogr.push(...veja(pi,d.p,vrh.clone().lerp(b,.5).add(naklj(R*.1)),b,d.r*.92,7,bc,R*.05).slice(1));}
  const nv=S.vod?6:5+Math.floor(rnd()*2);
  for(let i=0;i<nv;i++){const f=f0+i*ZLATI,zac=S.vod?ogr[Math.min(ogr.length-3,Math.floor(i*.7))]:i%2?deb[3]:d,u=S.vod?.22+i*.1:.5+rnd()*.32,b=cilj(f,u,.68+rnd()*.14),dv=b.clone().sub(zac.p);
   ogr.push(...veja(pi,zac.p,zac.p.clone().add(V3(dv.x*.55,dv.y*(S.up>.6?.25:.12)+R*.04,dv.z*.55)),b,Math.min(zac.r*.8,r0*.62),6,bc,R*.07).slice(2));}}
 /* šopi listja po obrisu krošnje, vsak na svoji veji */
 const nc=S.okolica?15:Math.round(Math.min(46,16+R*8)),ls=S.ls*VEJ[S.lt],povr=4*Math.PI*Math.pow(R*.85,1.2)*Math.pow(hc/2,.8);
 const kos=ls*ls*ASP[S.lt]*.5,max=S.okolica?620:R>3?3600:R>1.8?2100:1100,zel=povr*(S.okolica?1.9:2.5)/kos,nl=Math.min(max,zel),vel=ls*Math.min(1.7,Math.sqrt(zel/nl)),fc=fruitCol(p,S),sred=V3(0,y0+hc*.42,0);
 for(let i=0;i<nc;i++){const u=.05+.9*(i+.5)/nc+(rnd()-.5)*.05,f=f0+i*ZLATI+(rnd()-.5)*.5,c=cilj(f,u,i%5==4?.4:.86+rnd()*.16),cr=R*(S.okolica?.34:.27)*(.75+rnd()*.5);
  let n=ogr[0],naj=1e9;for(const o of ogr){const d=o.p.distanceTo(c)+1.6*Math.max(0,o.p.y-c.y+cr*.3);if(d<naj){naj=d;n=o;}}
  const dv=c.clone().sub(n.p),r=Math.max(.007,Math.min(n.r*.7,.012+dv.length()*.014)),V=veja(pi,n.p,n.p.clone().addScaledVector(dv,.5).add(V3(0,dv.length()*(S.up-.35)*.3,0)),c,r,S.okolica?2:4,bc,R*.03);
  if(!S.okolica)for(let j=0;j<4;j++){const o=V[1+j%4>4?4:1+j%4],b=o.p.clone().add(naklj(2).normalize().multiplyScalar(cr*.8)).add(V3(0,cr*.25,0));veja(pi,o.p,o.p.clone().lerp(b,.5).add(naklj(cr*.25)),b,Math.max(.005,o.r*.6),2,bc);}
  const dh=(rnd()-.5)*.03,dl=(rnd()-.5)*.055,m=Math.round(nl/nc*LF*(.8+rnd()*.4));
  for(let j=0;j<m;j++){const d=naklj(2).normalize();if(d.y<-.35&&rnd()<.6)d.y*=-1;const q=c.clone().addScaledVector(d,cr*(.45+.6*Math.sqrt(rnd())));q.y-=d.y*cr*.18;
   const od=q.clone().sub(sred);od.x/=R;od.z/=R;od.y/=hc*.55;const e=od.length(),ao=(.42+.58*Math.min(1,Math.max(0,(e-.25)/.65)))*(.8+.2*d.y);
   addLeaf(pi,S,q,naklj(1.7).addScaledVector(d,.55).add(V3(0,.25-S.dr0,0)),od.normalize().addScaledVector(d,.75).add(V3(0,.2,0)).normalize(),vel,Math.min(1,ao),dh,dl);}
  if(S.frR&&rnd()<.85)for(let j=0;j<Math.round(S.frN*(1+rnd()*1.6)*(LF<1?.7:1));j++){const d=c.clone().sub(sred).normalize().add(naklj(1.8));d.y-=.45;addFruit(pi,S,c.clone().addScaledVector(d.normalize(),cr*(1+rnd()*.2)),fc,S.frR*1.15*(.85+rnd()*.3));}
  if(S.fl)for(let j=0;j<S.flN*3;j++)addFlower(pi,'grozd',c.clone().addScaledVector(naklj(2).normalize(),cr*1.02),.12,S.fl);}}
function genShrub(pi,p,S,H,R){const bc=new THREE.Color(S.bk||'#8a7058').offsetHSL(0,0,(rnd()-.5)*.06),fc=fruitCol(p,S),gr=grbine(),k=.62-S.dr*.5,Re=R*(.82+S.tilt*.45),f0=rnd()*6.28;
 const tocka=(f,u,d)=>{const g=1+(gr(f,u)-1)*1.5,r=Re*(.3+.7*obris(u,k))*d*g*(.55+.45*Math.min(1,u*3));return V3(Math.cos(f)*r,H*u*(.62+.36*g),Math.sin(f)*r);};
 for(let s=0;s<S.n;s++){const f=f0+s*ZLATI,a=V3(Math.cos(f)*R*.1,-.03,Math.sin(f)*R*.1),b=tocka(f,.72+rnd()*.24-S.dr*.6,.5+rnd()*.45),V=veja(pi,a,V3(b.x*.45,b.y*(.6+S.dr),b.z*.45),b,Math.max(.006,H*.0085),4,bc,R*.05);
  for(let j=1;j<5;j++){const o=V[j],g=f+(rnd()-.5)*2.6,l=R*(.3+rnd()*.3),c=o.p.clone().add(V3(Math.cos(g)*l,l*(.7-S.dr*2),Math.sin(g)*l));veja(pi,o.p,o.p.clone().lerp(c,.5).add(V3(0,l*.12,0)),c,Math.max(.004,o.r*.55),2,bc);}}
 const ls=S.ls*VEJ[S.lt],zel=2*Math.PI*Re*H*2.1/(ls*ls*ASP[S.lt]*.5),nl=Math.min(R>1?720:420,zel),vel=ls*Math.min(1.6,Math.sqrt(zel/nl)),m=Math.round(nl*LF);
 for(let i=0;i<m;i++){const u=.07+.9*Math.pow((i+rnd())/m,.85),f=rnd()*6.283,d=Math.pow(rnd(),.4),ven=rnd()<.1?1.12+rnd()*.14:1,q=tocka(f,u,d*.96*ven),n=V3(Math.cos(f)*(1.1-u*.6),u*1.3-.2,Math.sin(f)*(1.1-u*.6)).normalize(),sop=Math.sin(f*3+u*8+f0);
  addLeaf(pi,S,q,naklj(1.4).addScaledVector(n,.6).add(V3(0,.45-S.dr*2,0)),n,vel,Math.min(1,(.4+.6*d*d)*(.62+.42*u)),sop*.012,sop*.022);}
 const naPovrsju=()=>tocka(rnd()*6.283,.25+rnd()*.68,.96+rnd()*.1);
 if(S.frR)for(let i=0;i<Math.round((R>1?20:12)*LF);i++){const c=naPovrsju();for(let j=0;j<Math.min(6,S.frN);j++)addFruit(pi,S,c.clone().add(V3((rnd()-.5)*.07,-j*S.frR*1.5-rnd()*.02,(rnd()-.5)*.07)),fc,S.frR*1.25*(.85+rnd()*.3));}
 if(S.fl)for(let i=0;i<S.flN*9;i++)addFlower(pi,S.flT=='umbel'?'umbel':'flower',naPovrsju().add(V3(0,.05,0)),S.flT=='umbel'?.2:.07,S.fl,S.flT=='umbel'?'gor':'');}
function genHerb(pi,p,S,H,R){const fc=S.fl,krog=(d)=>{const f=rnd()*6.283,r=R*d*Math.sqrt(rnd());return V3(Math.cos(f)*r,0,Math.sin(f)*r);};
 const ven=(q,g)=>V3(q.x/R*g+(rnd()-.5)*.3,1,q.z/R*g+(rnd()-.5)*.3).normalize();
 if(S.f=='roza'||S.f=='trava'){const tr=S.f=='trava',sc=new THREE.Color(tr?'#b8b07a':'#6f8f4a');
  for(let i=0;i<Math.round(S.n*LF);i++){const q=krog(tr?.2:.5),d=ven(q,tr?1.1:1.5);addLeaf(pi,S,q,d,naklj(1).add(V3(q.x/R,.8,q.z/R)).normalize(),tr?H*.68/LV:Math.min(H*.55,S.ls*VEJ[S.lt])/LV*1.15,.55+.45*rnd());}
  for(let i=0;i<Math.round(S.flN*(.5+.5*LF));i++){const q=krog(tr?.18:.5),t=q.clone().addScaledVector(ven(q,tr?.7:.5),H*(.78+rnd()*.27)),kl=S.flT=='klas';t.y=Math.min(t.y,H*1.05);
   addSeg(pi,q,t,.0045,sc);if(!tr&&H>.35)addLeaf(pi,S,q.clone().lerp(t,.25+rnd()*.35),naklj(1.6).add(V3(0,.7,0)),V3(q.x,.6,q.z).normalize(),S.ls*2/LV,.8);
   if(tr){t.y+=H*.02;addFlower(pi,'lat',t,H*.36,fc,'stoji');}else addFlower(pi,S.flT,t,S.flR,fc,kl?'stoji':'gor');}}
 else if(S.f=='preproga'){const vel=Math.min(.42,Math.max(S.ls*VEJ[S.lt],R*.42));
  for(let i=0;i<Math.round(S.n*(.4+.6*LF));i++){const q=krog(.95),f=rnd()*6.283;q.y=H*(.15+.55*rnd());addLeaf(pi,S,q,V3(Math.cos(f),.18+rnd()*.35,Math.sin(f)),V3((rnd()-.5)*.5,1,(rnd()-.5)*.5).normalize(),vel,.62+.38*rnd());}
  for(let i=0;i<S.flN;i++){const q=krog(.9);q.y=H*(.85+rnd()*.35)+(S.flT=='klas'?S.flR*.35:0);addFlower(pi,S.flT,q,S.flR,fc,S.flT=='klas'?'stoji':'gor');}}
 else if(S.f=='tuft'){const bl=S.lt=='blade',m=Math.max(5,Math.round((bl?S.n*.5:26)*LF));for(let i=0;i<m;i++){const q=krog(bl?.22:.38),d=ven(q,bl?1:1.7);addLeaf(pi,S,q,d,naklj(1).add(V3(q.x/R,.7,q.z/R)).normalize(),H*(bl?.95:.8)/LV,.6+.4*rnd());}
  if(fc)for(let i=0;i<S.flN;i++){const q=krog(.36),t=q.clone().addScaledVector(ven(q,1.2),H*(.8+rnd()*.25));
   if(S.flT=='spike')addFlower(pi,'klas',t,.17,fc,'stoji');else if(S.flT=='ball')addFruit(pi,{},t,fc,.024);else addFlower(pi,'flower',t,S.ls>.2?.09:.035,fc,'gor');}}
 else if(S.f=='tall'){const sc=new THREE.Color('#7d9a4c');for(let s=0;s<5;s++){const b=krog(.2),t=b.clone().add(V3((rnd()-.5)*.25,H*(.85+rnd()*.4),(rnd()-.5)*.25));veja(pi,b,b.clone().lerp(t,.5),t,.008,2,sc);
   for(let i=0;i<Math.round(9*LF);i++){const u=.08+rnd()*.7,f=rnd()*6.283,n=V3(Math.cos(f),.5,Math.sin(f)).normalize();addLeaf(pi,S,b.clone().lerp(t,u),V3(Math.cos(f),.9,Math.sin(f)),n,S.ls*VEJ[S.lt]*(1.1-u*.6),.6+.4*u);}
   if(fc)addFlower(pi,'umbel',t,.13,fc,'gor');}}
 else{const drob=S.ls<.03,vel=Math.max(S.ls*VEJ[S.lt],R*.3),m=Math.round((drob?46:34)*LF);for(let i=0;i<m;i++){const q=krog(.72),e=Math.hypot(q.x,q.z)/R,n=V3(q.x/R*1.2,.9,q.z/R*1.2).normalize();q.y=H*.55*Math.sqrt(1-e*e)*Math.pow(rnd(),.6);addLeaf(pi,S,q,ven(q,1.8),n,Math.min(vel,H*.75),.5+.5*Math.min(1,q.y/(H*.5)));}
  if(fc)for(let i=0;i<S.flN;i++){const q=krog(.6);q.y=H*(.72+rnd()*.3);if(S.flT=='ball')addFruit(pi,{},q,fc,.014);else if(S.flT=='umbel')addFlower(pi,'umbel',q,.1,fc,'gor');else addFlower(pi,'flower',q,.04,fc,'gor');}}}
for(const n in SPEC)SPEC[n].dr0=SPEC[n].dr||0;
/* listje: osvetljeno po obliki krošnje (ne po ploskvi), v notranjosti temnejše, od daleč enako gosto */
function matListja(o){const m=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,alphaTest:.42,roughness:.8,envMapIntensity:.6,...o});m.onBeforeCompile=s=>{
 s.vertexShader=s.vertexShader.replace('#include <common>','#include <common>\nattribute vec3 smer;varying float vAo;varying vec2 vTx;').replace('#include <normal_vertex>','#include <normal_vertex>\nvAo=length(smer);vTx=uv*256.;\n#ifndef FLAT_SHADED\nvNormal=normalize(normalMatrix*smer);\n#endif');
 s.fragmentShader=s.fragmentShader.replace('#include <common>','#include <common>\nvarying float vAo;varying vec2 vTx;').replace('#include <map_fragment>','#include <map_fragment>\n#if __VERSION__>=300\n{vec2 a=dFdx(vTx),b=dFdy(vTx);diffuseColor.a*=1.+.13*clamp(.5*log2(max(dot(a,a),dot(b,b))),0.,6.);}\n#endif\ndiffuseColor.rgb*=vAo;').replace('#include <normal_fragment_begin>','#include <normal_fragment_begin>\n#ifndef FLAT_SHADED\nnormal=normalize(vNormal);\n#endif');};return m;}
/* plasti za InstancedMesh: [vrsta, geometrija, material, deli, senca, prejme senco]; deli s smerjo potrebujejo atribut smer */
function plastiRastlin(){const G=THREE,cev=(n)=>new G.CylinderGeometry(ZOZ,1,1,n,1,true),vej=new G.PlaneGeometry(1,1,2,1);vej.translate(0,.5,0);
 {const a=vej.attributes.position;for(let i=0;i<a.count;i++)a.setZ(i,(Math.abs(a.getX(i))<.01?.1:0)-(a.getY(i)>.5?.14:0));}  // vejica je rahlo prepognjena in povešena
 const les=()=>new G.MeshStandardMaterial({map:barkT,roughness:.95,envMapIntensity:.5}),pl=()=>new G.MeshStandardMaterial({roughness:.45});
 const P=[['les',cev(9),les(),PARTS.seg,true,true],['les',cev(4),les(),PARTS.vej,!lowP,false],['plod',new G.SphereGeometry(1,8,6),pl(),PARTS.fruit,!lowP,false],['plod',new G.SphereGeometry(1,5,4),pl(),PARTS.jagode,false,false]];
 for(const k in PARTS.leaf)P.push(['list',vej.clone(),matListja({map:LT[k]}),PARTS.leaf[k],true,false]);
 const cv=()=>new G.PlaneGeometry(1,1);for(const k in PARTS.flower)P.push(['cvet',cv(),matListja({map:FT[k],roughness:.6}),PARTS.flower[k],false,false]);
 return P.filter(x=>x[3].length);}
/* tla pod rožami, travami in pokrovnimi rastlinami (p.n nagib tal, p.r polmer): ob sajenju zastirka, do 3. leta jo rastline prerastejo.
   ob: druge rastline med njimi (drevesa, grmi, gilde), tudi okoli njih ni trate; nagib in vidnost vzamejo od najbližje krpe */
function podlaga(L,ob=[]){L=L.filter(p=>p.n);if(!L.length)return null;const krpe=L.slice();
 for(const o of ob){let b=null,d=2.6;for(const p of krpe){const e=(p.p[0]-o.p[0])**2+(p.p[2]-o.p[2])**2;if(e<d){d=e;b=p;}}if(b)L.push({p:o.p,n:b.n,r:.55,krpa:b});}
 const t=ctex(x=>{const g=x.createRadialGradient(128,128,84,128,128,126);g.addColorStop(0,'rgba(225,225,225,1)');g.addColorStop(1,'rgba(225,225,225,0)');x.fillStyle=g;x.fillRect(0,0,256,256);x.globalCompositeOperation='source-atop';
  for(let i=0;i<700;i++){const s=140+rnd()*115|0;x.save();x.translate(rnd()*256,rnd()*256);x.rotate(rnd()*6.28);x.fillStyle=`rgba(${s},${s},${s},.7)`;x.fillRect(-8,-2,16,4);x.restore();}},[225,225,225],128);
 const geo=new THREE.PlaneGeometry(2,2);geo.rotateX(-Math.PI/2);const mat=new THREE.MeshStandardMaterial({map:t,transparent:true,depthWrite:false,roughness:1,envMapIntensity:.3,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-4});mat.clippingPlanes=[];
 const im=new THREE.InstancedMesh(geo,mat,L.length),M=new THREE.Matrix4(),q=new THREE.Quaternion(),n=V3(),v=V3(),s=V3(),c=new THREE.Color(),zastirka=new THREE.Color('#8a6a48'),zelena=new THREE.Color('#4f6e34');
 im.receiveShadow=true;im.frustumCulled=false;im.renderOrder=1;im.name='zastirka';
 return {im,nastavi(leto,viden,dy=0){c.copy(zastirka).lerp(zelena,Math.min(1,leto/3));let k=0;for(const p of L){if(!viden(p.krpa||p))continue;q.setFromUnitVectors(_up,n.set(-p.n[0],1,-p.n[1]).normalize());
  im.setMatrixAt(k,M.compose(v.set(p.p[0],p.p[1]+dy+.03,p.p[2]),q,s.setScalar((p.r||.65)*1.5)));im.setColorAt(k++,c);}
  im.count=k;im.visible=k>0;im.instanceMatrix.needsUpdate=true;if(im.instanceColor)im.instanceColor.needsUpdate=true;}};}
/* krog, položen na teren (košeno igrišče); visina(x,z) */
function krogNaTleh(sx,sz,r,visina){const t=[],idx=[],K=5,N=36,tocka=(x,z)=>t.push(x,visina(x,z)+.05,z);tocka(sx,sz);
 for(let k=1;k<=K;k++)for(let i=0;i<N;i++)tocka(sx+Math.cos(i/N*6.28319)*r*k/K,sz+Math.sin(i/N*6.28319)*r*k/K);
 for(let i=0;i<N;i++){const j=(i+1)%N;idx.push(0,1+j,1+i);for(let k=1;k<K;k++){const a=1+(k-1)*N,b=a+N;idx.push(a+i,a+j,b+i,a+j,b+j,b+i);}}
 const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(t,3));g.setIndex(idx);g.computeVertexNormals();return g;}
