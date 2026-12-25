// Gozdni vrt (plan.json vrste »sadovnjak«) v prizoru 3D objekta (model.html vrste »zgradi«).
// ogled.html to kodo vstavi kot modul na konec strani objekta, podatke pa v window.__NG_VRT.
// Modul uvozi isti 'three' kot stran, zato ob prvem risanju dobi njen prizor, kamero in renderer.
// Obe strani uporabljata isti teren (x = vzhod, z = jug); višino uskladimo z žarki na teren.
// Rastline so v polni ločljivosti kot v sadovnjak.html (deblo, veje, listi, plodovi, cvetovi; ob odprtju 10. leto),
// koda je prenesena iz streznik/app/sadovnjak/predloga.html: ob spremembi tam spremeni tudi tu.
// Ko je vrt prikazan, skrijemo vinograd strani objekta (window.__vine), ker vrt zasede isto parcelo.
import * as THREE from 'three';

let plan = window.__NG_VRT;
if (plan && Array.isArray(plan.plants)) {
  // renderer.render je lastnost primerka (ne prototipa), zato prestrežemo scene.onBeforeRender,
  // ki ga renderer pokliče z rendererjem, prizorom in kamero; vrt dodamo izven risanja
  const prej = THREE.Scene.prototype.onBeforeRender;
  let gotovo = false;
  THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
    if (!gotovo && camera && !renderer.getRenderTarget()) {
      gotovo = true;
      THREE.Scene.prototype.onBeforeRender = prej;
      setTimeout(() => { try { dodaj(renderer, scene, camera); } catch (e) { console.warn('gozdni vrt', e); } }, 0);
    }
    return prej.apply(this, arguments);
  };
}
// stran objekta riše le ob spremembi: zbudimo jo, da prvo sliko naredi takoj
for (const t of ['pointermove', 'input']) { try { window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event(t)); } catch { /* ni pomembno */ } }

// imena vrst za kartico ob kliku
const IME = { canopy: 'Visoko drevo', low: 'Nizko drevo', hedge: 'Živa meja', shrub: 'Grmovnica', herb: 'Začimbnica', guild: 'Gilda pod drevesom' };
// cenik: okvirne cene na kos (vir streznik/app/sadovnjak/cenik.json, kopijo tu osveži src/cenik.py)
const CENIK = /*CENIK*/{"opomba":"Okvirne maloprodajne cene slovenskih drevesnic in vrtnih centrov (december 2026), brez dostave in sajenja. Pred nakupom preveri pri drevesnici.","valuta":"EUR","vrste":{"Jablana bobovec":["Malus domestica 'Bobovec'",28,"drevo"],"Jablana boskop":["Malus domestica 'Schöner aus Boskoop'",28,"drevo"],"Jablana carjevič":["Malus domestica 'Carjevič'",28,"drevo"],"Jablana jonatan":["Malus domestica 'Jonathan'",28,"drevo"],"Jablana kanadka":["Malus domestica 'Kanadska reneta'",28,"drevo"],"Jablana krivopecelj":["Malus domestica 'Krivopecelj'",28,"drevo"],"Hruška tepka":["Pyrus communis 'Tepka'",30,"drevo"],"Hruška viljamovka":["Pyrus communis 'Williams'",30,"drevo"],"Češnja":["Prunus avium",32,"drevo"],"Češplja":["Prunus domestica",26,"drevo"],"Renkloda":["Prunus domestica subsp. italica",26,"drevo"],"Kutina":["Cydonia oblonga",26,"drevo"],"Vinogradniška breskev":["Prunus persica",22,"drevo"],"Marelica":["Prunus armeniaca",28,"drevo"],"Mušmula":["Mespilus germanica",25,"sadika v loncu"],"Goumi":["Elaeagnus multiflora",18,"sadika v loncu"],"Kovačnik":["Lonicera caerulea (užitno kosteničevje)",12,"sadika v loncu"],"Sibirska akacija":["Caragana arborescens",10,"sadika"],"Aronija":["Aronia melanocarpa",9,"sadika v loncu"],"Črni ribez":["Ribes nigrum",7,"sadika v loncu"],"Rdeči ribez":["Ribes rubrum",7,"sadika v loncu"],"Josta":["Ribes × nidigrolaria",9,"sadika v loncu"],"Kosmulja":["Ribes uva-crispa",8,"sadika v loncu"],"Malina":["Rubus idaeus",4,"sadika"],"Robida brez trnov":["Rubus fruticosus 'Thornless'",8,"sadika v loncu"],"Črni bezeg":["Sambucus nigra",6,"sadika"],"Dren":["Cornus mas",7,"sadika"],"Leska":["Corylus avellana",6,"sadika"],"Rakitovec":["Hippophae rhamnoides",9,"sadika"],"Šipek":["Rosa canina",4,"sadika"],"Vinska trta":["Vitis vinifera",6,"cepljenka"],"Drobnjak":["Allium schoenoprasum",3,"lonček"],"Koper":["Anethum graveolens",2,"lonček"],"Luštrek":["Levisticum officinale",4,"lonček"],"Melisa":["Melissa officinalis",3.5,"lonček"],"Meta (v koritu)":["Mentha × piperita",3.5,"lonček"],"Meta":["Mentha × piperita",3.5,"lonček"],"Origano":["Origanum vulgare",3.5,"lonček"],"Peteršilj":["Petroselinum crispum",2,"lonček"],"Rožmarin":["Salvia rosmarinus",5,"lonček"],"Sivka":["Lavandula angustifolia",4,"lonček"],"Šetraj":["Satureja montana",3.5,"lonček"],"Timijan":["Thymus vulgaris",3.5,"lonček"],"Žajbelj":["Salvia officinalis",4,"lonček"],"Gabez":["Symphytum officinale",6,"sadika"],"Česen":["Allium sativum",0.4,"strok"],"Narcise":["Narcissus",0.5,"čebulica"],"Bela detelja":["Trifolium repens",0.5,"seme za krog"],"Boraga":["Borago officinalis",0.5,"seme za krog"],"Rman":["Achillea millefolium",3.5,"lonček"],"Gozdna jagoda":["Fragaria vesca",2.5,"lonček"],"Rabarbara":["Rheum rhabarbarum",8,"sadika"],"Ognjič":["Calendula officinalis",0.3,"seme za krog"],"Kapucinka":["Tropaeolum majus",0.3,"seme za krog"],"Topinambur":["Helianthus tuberosus",1,"gomolj"]},"sloj":{"canopy":28,"low":18,"shrub":8,"hedge":6,"herb":3.5,"guild":1}}/*KONEC*/;
const SLOJ = [['canopy', 'Visoka drevesa'], ['low', 'Nizka drevesa in dušikovci'], ['shrub', 'Grmovnice'], ['hedge', 'Živa meja'], ['herb', 'Začimbnice'], ['guild', 'Gilde pod drevesi']];
const evri = (v) => v.toLocaleString('sl-SI', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
function cenaVrste(sp, k) { const v = CENIK.vrste[sp]; return v ? { c: v[1], e: v[2], lat: v[0], oc: false } : { c: CENIK.sloj[k] || 0, e: 'kos', lat: '', oc: true }; }
// seznam rastlin po slojih: [[sloj, ime sloja, [[vrsta, kosov, cena], …], vsota], …] in skupni znesek
function seznamCen(vse) {
  const po = {};
  for (const p of vse) { const m = (po[p.k] ??= new Map()); m.set(p.sp, (m.get(p.sp) || 0) + 1); }
  let n = 0, z = 0;
  const sloji = SLOJ.filter(([k]) => po[k]).map(([k, ime]) => {
    const vr = [...po[k]].sort((a, b) => b[1] - a[1]).map(([sp, kos]) => [sp, kos, cenaVrste(sp, k)]);
    const v = vr.reduce((a, [, kos, c]) => a + kos * c.c, 0);
    n += vr.reduce((a, [, kos]) => a + kos, 0); z += v;
    return [k, ime, vr, v];
  });
  return { sloji, n, z };
}
// plošča s cenikom (samo textContent: imena vrst so lahko od Clauda)
function ploscaCen(cen) {
  const el = (t, css, txt) => { const e = document.createElement(t); if (css) e.style.cssText = css; if (txt != null) e.textContent = txt; return e; };
  const pl = el('div', 'background:rgba(58,36,25,.92);color:#fff;border-radius:10px;padding:10px 12px;max-height:min(62vh,520px);overflow:auto;width:min(320px,70vw);box-sizing:border-box;overscroll-behavior:contain');
  pl.hidden = true;
  const vrsta = (l, d, css) => { const r = el('div', 'display:flex;justify-content:space-between;gap:10px;' + (css || '')); r.append(el('span', '', l), el('span', 'white-space:nowrap;font-variant-numeric:tabular-nums', d)); return r; };
  pl.append(vrsta(`${cen.n} rastlin`, evri(Math.round(cen.z)), 'font-weight:700;font-size:15px;margin-bottom:2px'));
  pl.append(el('div', 'font-size:11.5px;opacity:.7;margin-bottom:6px', CENIK.opomba));
  for (const [, ime, vr, v] of cen.sloji) {
    pl.append(vrsta(ime, evri(v), 'font-weight:600;border-top:1px solid rgba(255,255,255,.18);padding-top:6px;margin-top:6px'));
    for (const [sp, kos, c] of vr) {
      const r = vrsta(sp, `${kos} × ${c.oc ? '≈ ' : ''}${evri(c.c)} = ${evri(kos * c.c)}`, 'opacity:.85;font-size:12.5px;padding:1px 0');
      r.title = [c.lat, c.oc ? 'cena ocenjena po sloju' : 'cena za ' + c.e].filter(Boolean).join(' · ');
      pl.append(r);
    }
  }
  return pl;
}

// ---------------- rastline v polni ločljivosti (iz predloga.html, nespremenjeno) ----------------
const lowP = matchMedia('(pointer:coarse)').matches;
const LF = lowP ? 0.55 : 1;
let seed = 12345; const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const SPC={'Jablana bobovec':'#d94a3a','Jablana kanadka':'#c9a23a','Jablana carjevič':'#e8784a','Jablana krivopecelj':'#b8402e','Jablana jonatan':'#e0503f','Jablana boskop':'#b48a3c','Hruška tepka':'#a8a13a','Hruška viljamovka':'#d3c24a','Vinogradniška breskev':'#f08a6a','Renkloda':'#8fbf4a','Češnja':'#9e1b32','Češplja':'#5b3f8f','Kutina':'#e6c229','Mušmula':'#8a6a3a','Kovačnik':'#4a6fb0','Sibirska akacija':'#f2d64b','Goumi':'#c96a6a','Črni ribez':'#2e2a40','Rdeči ribez':'#c8283c','Josta':'#5a3050','Kosmulja':'#8db84a','Aronija':'#3a2f5a','Malina':'#d8456b','Leska':'#8a6a3d','Dren':'#c0392b','Šipek':'#e0604a','Črni bezeg':'#3d3550','Rakitovec':'#f39c12','Drobnjak':'#9b7bd4','Melisa':'#9fd36a','Peteršilj':'#3fa34d','Luštrek':'#6b8f3a','Koper':'#c7d65a','Meta (v koritu)':'#4fc79a','Sivka':'#8e7cc3','Žajbelj':'#9aa88a','Timijan':'#b07aa1','Origano':'#a0b05a','Šetraj':'#7f9a6a','Rožmarin':'#5f8a7a','Gabez':'#7d5ba6','Narcise':'#f5d94a','Česen':'#e8e2d0','Bela detelja':'#f0f0f0','Rman':'#e7dcc0','Boraga':'#4a7fd4'};
const KIND={canopy:{n:'Visoka drevesa',H:6.5,R:3.8,yr:14,tr:true},low:{n:'Nizka drevesa in dušikovci',H:4,R:2.3,yr:9,tr:true},shrub:{n:'Grmovnice',H:1.6,R:0.8,yr:4},hedge:{n:'Živa meja',H:2.6,R:1.1,yr:6},herb:{n:'Začimbnice',H:0.45,R:0.5,yr:2},guild:{n:'Gilde pod drevesi',H:0.3,R:0.28,yr:2}};
function ctex(draw){const c=document.createElement('canvas');c.width=c.height=128;const x=c.getContext('2d');draw(x);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=4;return t;}
function leafFill(x,path){const g=x.createLinearGradient(0,0,128,0);g.addColorStop(0,'#c9d6bf');g.addColorStop(.5,'#f4f8ee');g.addColorStop(1,'#bfcdb4');x.fillStyle=g;x.beginPath();path(x);x.fill();x.strokeStyle='rgba(90,110,70,.55)';x.lineWidth=2;x.beginPath();x.moveTo(64,124);x.lineTo(64,6);x.stroke();}
const ell=(w,h)=>x=>{x.moveTo(64,4);x.bezierCurveTo(64+w,30,64+w,96,64,124);x.bezierCurveTo(64-w,96,64-w,30,64,4);};
const LT={
 oval:ctex(x=>leafFill(x,ell(44,0))),
 round:ctex(x=>leafFill(x,x=>{x.moveTo(64,6);x.bezierCurveTo(132,10,128,110,64,124);x.bezierCurveTo(0,110,-4,10,64,6);})),
 narrow:ctex(x=>leafFill(x,ell(20,0))),
 needle:ctex(x=>{x.fillStyle='#eef3e8';x.beginPath();ell(9,0)(x);x.fill();}),
 blade:ctex(x=>{const g=x.createLinearGradient(0,0,128,0);g.addColorStop(0,'#cfdcc4');g.addColorStop(.5,'#f4f8ee');g.addColorStop(1,'#cfdcc4');x.fillStyle=g;x.beginPath();x.moveTo(40,128);x.lineTo(88,128);x.lineTo(70,0);x.lineTo(58,0);x.fill();}),
 lobed:ctex(x=>leafFill(x,x=>{x.arc(64,64,34,0,7);x.moveTo(40,40);x.arc(36,44,26,0,7);x.moveTo(118,44);x.arc(92,44,26,0,7);x.moveTo(64,10);x.arc(64,30,24,0,7);x.moveTo(70,124);x.lineTo(58,124);x.lineTo(64,90);})),
 compound:ctex(x=>{x.fillStyle='#f0f5ea';x.strokeStyle='rgba(90,110,70,.6)';x.lineWidth=3;x.beginPath();x.moveTo(64,128);x.lineTo(64,4);x.stroke();for(let i=0;i<4;i++){const y=96-i*26;for(const s of [-1,1]){x.beginPath();x.ellipse(64+s*24,y,20,10,s*-0.3,0,7);x.fill();}}x.beginPath();x.ellipse(64,10,11,16,0,0,7);x.fill();}),
 feather:ctex(x=>{x.strokeStyle='#eef4e6';x.lineWidth=3;x.beginPath();x.moveTo(64,128);x.lineTo(64,0);x.stroke();x.lineWidth=2;for(let y=110;y>6;y-=8){const l=40*(y/128)+6;x.beginPath();x.moveTo(64,y);x.lineTo(64-l,y-14);x.moveTo(64,y);x.lineTo(64+l,y-14);x.stroke();}})};
const ASP={oval:.6,round:.9,narrow:.32,needle:.14,blade:.09,lobed:1,compound:.75,feather:.7};
const FT={flower:ctex(x=>{x.translate(64,64);for(let i=0;i<5;i++){x.rotate(Math.PI*2/5);const g=x.createRadialGradient(0,-28,2,0,-28,28);g.addColorStop(0,'#ffffff');g.addColorStop(1,'#e8e8e8');x.fillStyle=g;x.beginPath();x.ellipse(0,-28,20,28,0,0,7);x.fill();}x.fillStyle='#f2d040';x.beginPath();x.arc(0,0,10,0,7);x.fill();}),
 umbel:ctex(x=>{x.fillStyle='#ffffff';for(let i=0;i<70;i++){const a=rnd()*6.28,r=Math.sqrt(rnd())*56;x.beginPath();x.arc(64+Math.cos(a)*r,64+Math.sin(a)*r,4+rnd()*3,0,7);x.fill();}})};
const barkT=ctex(x=>{x.fillStyle='#d8ccc0';x.fillRect(0,0,128,128);for(let i=0;i<260;i++){const X=rnd()*128,Y=rnd()*128,l=6+rnd()*30;x.strokeStyle=`rgba(${30+rnd()*40},${25+rnd()*30},${20+rnd()*20},${.3+rnd()*.5})`;x.lineWidth=1+rnd()*2;x.beginPath();x.moveTo(X,Y);x.lineTo(X+(rnd()-.5)*5,Y+l);x.stroke();}});barkT.wrapS=barkT.wrapT=THREE.RepeatWrapping;
/* vrste: f oblika (tree/shrub/tuft/mound/tall), lt list, lc barva lista, ls velikost lista (m), fr plod, frR polmer, frN na vrh, frY podolgovatost, fl cvet, flT vrsta cveta */
const SPEC={};const def=(names,o)=>names.forEach(n=>SPEC[n]=o);
def(['Jablana bobovec','Jablana kanadka','Jablana carjevič','Jablana krivopecelj','Jablana jonatan','Jablana boskop'],{f:'tree',sp:1,up:.45,tr:.36,dr:.05,lt:'oval',lc:'#5a8f3c',ls:.11,frR:.045,frN:1.4,bk:'#7a6a5a'});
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
const specOf=p=>SPEC[p.sp]||{f:p.k=='canopy'||p.k=='low'?'tree':p.k=='shrub'||p.k=='hedge'?'shrub':'mound',sp:.8,up:.6,tr:.35,dr:.04,lt:'oval',lc:'#5a8a40',ls:.08,n:40};
/* deli rastlin: lokalne matrike v metrih, vezane na rastlino (pi) */
const PARTS={seg:[],fruit:[],leaf:{},flower:{flower:[],umbel:[]}};for(const k in LT)PARTS.leaf[k]=[];
const _up=new THREE.Vector3(0,1,0),_q=new THREE.Quaternion(),_v=new THREE.Vector3(),_s=new THREE.Vector3(),_e=new THREE.Euler();
function addSeg(pi,a,b,r,col){const d=_v.subVectors(b,a);const L=d.length();if(L<1e-4)return;_q.setFromUnitVectors(_up,d.clone().normalize());const m=new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5),_q,_s.set(r,L*1.06,r));PARTS.seg.push({pi,m,c:col});}
function addLeaf(pi,S,pos,size,up){const t=S.lt;_e.set(up?(rnd()-.5)*0.6:rnd()*6.28,rnd()*6.28,up?(rnd()-.5)*0.6:rnd()*6.28);_q.setFromEuler(_e);const sc=size*(.7+rnd()*.6);const m=new THREE.Matrix4().compose(pos.clone(),_q,_s.set(sc*ASP[t],sc,sc));const c=new THREE.Color(S.lc).offsetHSL((rnd()-.5)*.04,(rnd()-.5)*.1,.06+(rnd()-.5)*.14);PARTS.leaf[t].push({pi,m,c});}
function addFruit(pi,S,pos,col,r){_e.set((rnd()-.5)*.4,rnd()*6.28,(rnd()-.5)*.4);_q.setFromEuler(_e);const m=new THREE.Matrix4().compose(pos.clone(),_q,_s.set(r,r*(S.frY||1),r));PARTS.fruit.push({pi,m,c:new THREE.Color(col).offsetHSL((rnd()-.5)*.03,0,(rnd()-.5)*.1),f:1});}
function addFlower(pi,type,pos,size,col,faceUp){_e.set(faceUp?-Math.PI/2+(rnd()-.5)*.5:rnd()*6.28,rnd()*6.28,faceUp?(rnd()-.5)*.5:rnd()*6.28);_q.setFromEuler(_e);const m=new THREE.Matrix4().compose(pos.clone(),_q,_s.setScalar(size));PARTS.flower[type].push({pi,m,c:new THREE.Color(col).offsetHSL(0,0,(rnd()-.5)*.08),f:1});}
function fruitCol(p){return SPC[p.sp]||'#c0392b';}
function genTree(pi,p,S,H,R){const bc=new THREE.Color(S.bk||'#6b5444').multiplyScalar(1.25);const tips=[];
 function br(a,d,len,rad,depth){let q=a.clone(),dd=d.clone();const n=depth==0?5:4;const path=[q.clone()];
  for(let i=1;i<=n;i++){dd.add(new THREE.Vector3((rnd()-.5)*.28,(rnd()-.35)*.12,(rnd()-.5)*.28)).normalize();if(depth>=1){dd.y-=S.dr*i;dd.normalize();}const nq=q.clone().addScaledVector(dd,len/n);addSeg(pi,q,nq,rad*(1-.55*(i-.5)/n),bc);q=nq;path.push(q.clone());}
  if(depth>=3||rad<.012){tips.push({p:q,big:1});return;}
  const kids=depth==0?4+Math.floor(rnd()*2):2+Math.floor(rnd()*2);
  for(let k=0;k<kids;k++){const t=depth==0?.55+k*.45/kids+rnd()*.05:.3+rnd()*.65;const bp=path[Math.min(n,Math.round(t*n))];const ang=k/kids*6.283+rnd()*1.2;const up=S.up+(rnd()-.5)*.3;
   const nd=new THREE.Vector3(Math.cos(ang),up,Math.sin(ang)).normalize().lerp(dd,depth==0?.12:.3).normalize();br(bp,nd,len*(depth==0?S.sp*R/H*1.6:.62+rnd()*.2),rad*(.5+rnd()*.12),depth+1);}
  if(depth>=1){for(let j=0;j<(depth>=2?4:2);j++)tips.push({p:path[1+Math.floor(rnd()*(n-1))],big:0});tips.push({p:q,big:1});}}
 const ns=S.multi||1;for(let s=0;s<ns;s++){const a=new THREE.Vector3(ns>1?(rnd()-.5)*R*.25:0,-.05,ns>1?(rnd()-.5)*R*.25:0);const d=new THREE.Vector3((rnd()-.5)*(ns>1?.5:.1),1,(rnd()-.5)*(ns>1?.5:.1)).normalize();br(a,d,H*S.tr*(ns>1?1.3:1),Math.max(.03,H*.022)/Math.sqrt(ns),0);}
 const cr=R*.26,fc=fruitCol(p);
 for(const t of tips){const nl=Math.round((t.big?30:12)*LF);for(let i=0;i<nl;i++)addLeaf(pi,S,_v.set((rnd()-.5)*2*cr,(rnd()-.3)*1.3*cr,(rnd()-.5)*2*cr).add(t.p),S.ls*2.6,false);
  if(S.frR&&t.big&&rnd()<.85)for(let i=0;i<Math.round(S.frN*(.5+rnd()));i++)addFruit(pi,S,_v.set((rnd()-.5)*cr*1.2,-.05-rnd()*cr*.8,(rnd()-.5)*cr*1.2).add(t.p),fc,S.frR*(.85+rnd()*.3));
  if(S.fl&&t.big)for(let i=0;i<S.flN;i++)addFlower(pi,'flower',_v.set((rnd()-.5)*cr*1.6,(rnd()-.2)*cr,(rnd()-.5)*cr*1.6).add(t.p),.05,S.fl,false);}}
function genShrub(pi,p,S,H,R){const bc=new THREE.Color('#8a7058');const fc=fruitCol(p);
 for(let s=0;s<S.n;s++){const ang=rnd()*6.283,tl=S.tilt*(.5+rnd());let q=new THREE.Vector3(Math.cos(ang)*R*.12*rnd(),0,Math.sin(ang)*R*.12*rnd());let d=new THREE.Vector3(Math.cos(ang)*Math.sin(tl),Math.cos(tl),Math.sin(ang)*Math.sin(tl));const L=H*(.75+rnd()*.35)/Math.max(.5,d.y);const n=4;
  for(let i=1;i<=n;i++){d.add(new THREE.Vector3((rnd()-.5)*.15,-S.dr*i*.5,(rnd()-.5)*.15)).normalize();const nq=q.clone().addScaledVector(d,L/n);addSeg(pi,q,nq,Math.max(.006,H*.012)*(1-.5*i/n),bc);
   if(i>=2){const nl=Math.round(6*LF);for(let j=0;j<nl;j++)addLeaf(pi,S,_v.copy(q).lerp(nq,rnd()).add(new THREE.Vector3((rnd()-.5)*R*.35,(rnd()-.4)*R*.25,(rnd()-.5)*R*.35)),S.ls*2,false);
    if(S.frR&&rnd()<.3){const c=_v.copy(q).lerp(nq,rnd()).clone();for(let j=0;j<Math.min(4,S.frN);j++)addFruit(pi,S,c.clone().add(new THREE.Vector3((rnd()-.5)*.06,-j*S.frR*1.6-rnd()*.02,(rnd()-.5)*.06)),fc,S.frR*(.85+rnd()*.3));}
    if(S.fl&&rnd()<.4)for(let j=0;j<S.flN;j++)addFlower(pi,S.flT=='umbel'?'umbel':'flower',_v.copy(nq).add(new THREE.Vector3((rnd()-.5)*.25,rnd()*.08,(rnd()-.5)*.25)),S.flT=='umbel'?.16:.05,S.fl,S.flT=='umbel');}
   q=nq;}}}
function genHerb(pi,p,S,H,R){const fc=S.fl;
 if(S.f=='tuft'){for(let i=0;i<Math.round(S.n*.45*LF);i++){const a=rnd()*6.283,r=R*.35*Math.sqrt(rnd());const pos=new THREE.Vector3(Math.cos(a)*r,S.lt=='blade'?0:H*(.05+rnd()*.7),Math.sin(a)*r);addLeaf(pi,S,pos,S.lt=='blade'?H*(.6+rnd()*.4):S.ls*1.7,true);}
  if(fc)for(let i=0;i<S.flN;i++){const a=rnd()*6.283,r=R*.3*Math.sqrt(rnd());const top=new THREE.Vector3(Math.cos(a)*r,H*(.8+rnd()*.25),Math.sin(a)*r);
   if(S.flT=='spike'){for(let j=0;j<6;j++)addFruit(pi,{},top.clone().add(new THREE.Vector3(0,j*.018,0)),fc,.011);}
   else if(S.flT=='ball')addFruit(pi,{},top,fc,.022);else addFlower(pi,'flower',top,S.ls>.2?.07:.025,fc,true);}}
 else if(S.f=='tall'){const sc=new THREE.Color('#6a8a40');for(let s=0;s<3;s++){const a=rnd()*6.283;const b=new THREE.Vector3(Math.cos(a)*R*.1,0,Math.sin(a)*R*.1);const t=b.clone().add(new THREE.Vector3((rnd()-.5)*.15,H*(.85+rnd()*.3),(rnd()-.5)*.15));addSeg(pi,b,t,.008,sc);
   for(let i=0;i<Math.round(S.n*LF/3);i++)addLeaf(pi,S,b.clone().lerp(t,.1+rnd()*.7).add(new THREE.Vector3((rnd()-.5)*R*.4,0,(rnd()-.5)*R*.4)),S.ls*1.5,false);
   if(fc)addFlower(pi,'umbel',t,.12,fc,true);}}
 else{for(let i=0;i<Math.round(S.n*.45*LF);i++){const a=rnd()*6.283,r=R*.8*Math.sqrt(rnd());const pos=new THREE.Vector3(Math.cos(a)*r,H*.85*Math.sqrt(Math.max(0,1-(r/R)**2))*rnd(),Math.sin(a)*r);addLeaf(pi,S,pos,S.ls*1.7,true);}
  if(fc)for(let i=0;i<S.flN;i++){const a=rnd()*6.283,r=R*.6*Math.sqrt(rnd());const top=new THREE.Vector3(Math.cos(a)*r,H*(.7+rnd()*.35),Math.sin(a)*r);if(S.flT=='ball')addFruit(pi,{},top,fc,.012);else if(S.flT=='umbel')addFlower(pi,'umbel',top,.07,fc,true);else addFlower(pi,'flower',top,.03,fc,true);}}}
// ---------------- konec prenesene kode ----------------

// ---------------- letni časi ----------------
// Dan v letu (1–365) določi videz vsake vrste; datumi so okvirni za nižje lege v Sloveniji (≈ 400 m).
// l: [brstenje, poln list], j: [začetek barvanja, golo], b: jesenski barvi, c: [začetek, konec cvetenja, barva cvetov
// za vrste, ki jih generator nariše brez njih], p: [zametek, zrel, obrano ali odpadlo] (čez 365 = ostane čez zimo), z: zimzelena
const RUMENA = ['#e0b93c', '#b98435'], ORANZNA = ['#e08a34', '#b8502c'], RDECA = ['#c8382c', '#8f2a34'], RJAVA = ['#c2a04a', '#8a6a3c'];
const FEN = {
  'Jablana': { l: [100, 135], j: [280, 322], b: RUMENA, c: [110, 130, '#fbe6ea'], p: [145, 250, 305] },
  'Hruška': { l: [95, 130], j: [278, 318], b: ORANZNA, c: [100, 120, '#ffffff'], p: [140, 262, 292] },
  'Hruška viljamovka': { l: [95, 130], j: [278, 318], b: ORANZNA, c: [100, 120, '#ffffff'], p: [140, 235, 262] },
  'Češnja': { l: [100, 132], j: [272, 314], b: ORANZNA, c: [98, 120, '#ffffff'], p: [130, 160, 188] },
  'Češplja': { l: [98, 130], j: [275, 314], b: RUMENA, c: [98, 118, '#ffffff'], p: [140, 240, 275] },
  'Renkloda': { l: [98, 130], j: [275, 314], b: RUMENA, c: [98, 118, '#ffffff'], p: [140, 215, 248] },
  'Vinogradniška breskev': { l: [98, 132], j: [280, 318], b: RUMENA, c: [85, 112, '#f2a0bc'], p: [140, 245, 275] },
  'Marelica': { l: [95, 128], j: [278, 314], b: RUMENA, c: [78, 102, '#fbe3e6'], p: [130, 190, 215] },
  'Kutina': { l: [102, 138], j: [290, 328], b: RUMENA, c: [122, 144, '#fbeef0'], p: [155, 268, 308] },
  'Mušmula': { l: [105, 140], j: [285, 325], b: ORANZNA, c: [135, 158, '#ffffff'], p: [170, 285, 335] },
  'Goumi': { l: [90, 125], j: [290, 328], b: RJAVA, c: [112, 138, '#f3ecc8'], p: [142, 172, 200] },
  'Kovačnik': { l: [80, 115], j: [268, 305], b: RUMENA, c: [95, 120], p: [125, 150, 182] },
  'Sibirska akacija': { l: [98, 130], j: [268, 305], b: RUMENA, c: [125, 152] },
  'Črni ribez': { l: [85, 118], j: [270, 308], b: RUMENA, c: [105, 122, '#dfe3b4'], p: [130, 180, 212] },
  'Rdeči ribez': { l: [85, 118], j: [270, 308], b: RUMENA, c: [102, 120, '#dfe3b4'], p: [128, 172, 210] },
  'Josta': { l: [85, 118], j: [272, 310], b: RUMENA, c: [102, 120, '#e8d6c8'], p: [130, 180, 210] },
  'Kosmulja': { l: [80, 112], j: [270, 306], b: ORANZNA, c: [100, 118, '#dfe3b4'], p: [128, 178, 208] },
  'Aronija': { l: [95, 128], j: [258, 304], b: RDECA, c: [122, 142, '#ffffff'], p: [150, 225, 285] },
  'Malina': { l: [95, 132], j: [282, 320], b: RJAVA, c: [145, 165, '#ffffff'], p: [160, 175, 215] },
  'Robida': { l: [95, 132], j: [295, 340], b: RDECA, c: [150, 175, '#fbeef0'] },
  'Leska': { l: [88, 122], j: [282, 320], b: RUMENA, p: [170, 240, 268] },
  'Dren': { l: [98, 130], j: [275, 316], b: RDECA, c: [62, 97, '#f0d638'], p: [140, 230, 268] },
  'Šipek': { l: [92, 125], j: [285, 322], b: RUMENA, c: [148, 176], p: [180, 255, 420] },
  'Črni bezeg': { l: [78, 115], j: [285, 322], b: RUMENA, c: [140, 175] },
  'Rakitovec': { l: [98, 132], j: [295, 332], b: RJAVA, p: [160, 235, 400] },
  'Vinska trta': { l: [108, 145], j: [278, 316], b: ORANZNA },
  'Sivka': { z: 1, c: [170, 212] }, 'Rožmarin': { z: 1, c: [80, 130] }, 'Timijan': { z: 1, c: [145, 220] },
  'Šetraj': { z: 1, c: [198, 272] }, 'Žajbelj': { z: 1, c: [138, 176] }, 'Bela detelja': { z: 1, c: [135, 275] },
  'Peteršilj': { z: 1 }, 'Gozdna jagoda': { z: 1 },
  'Origano': { l: [80, 125], j: [285, 330], b: RJAVA, c: [180, 255] },
  'Drobnjak': { l: [62, 100], j: [295, 335], b: RJAVA, c: [135, 172] },
  'Narcise': { l: [55, 85], j: [140, 172], b: RUMENA, c: [78, 118] },
  'Česen': { l: [55, 110], j: [165, 195], b: RJAVA, c: [150, 185] },
  'Luštrek': { l: [80, 125], j: [265, 310], b: RUMENA, c: [172, 208] },
  'Koper': { l: [125, 165], j: [235, 275], b: RJAVA, c: [172, 225] },
  'Gabez': { l: [80, 120], j: [285, 322], b: RJAVA, c: [128, 205] },
  'Rman': { l: [70, 115], j: [295, 335], b: RJAVA, c: [158, 275] },
  'Boraga': { l: [115, 160], j: [270, 305], b: RJAVA, c: [162, 275] },
};
const ZIMZELENA = /^(smrek|jelk|bor(\s|$)|rdeči bor|črni bor|cipres|pacipres|klek|tis[ae]?(\s|$)|brin|pušpan|bršljan|lovor|bodik|oljk|mahonij|brusnic|zimzelen)/i;
const fenOd = (p) => FEN[p.sp] || FEN[String(p.sp).split(' ')[0]]
  || (ZIMZELENA.test(p.sp) ? { z: 1 } : p.k === 'herb' || p.k === 'guild' ? { l: [85, 130], j: [280, 320], b: RJAVA } : { l: [95, 130], j: [278, 318], b: RUMENA });
const rampa = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// stanje vrste na dan d: gostota in velikost listov, svežina, jesen, cvetenje (0/1), plodovi
function stanjeVrste(F, d) {
  const s = { gost: 1, vel: 1, svez: 0, jesen: 0, zima: 0, cvet: F.c && d >= F.c[0] && d <= F.c[1] ? 1 : 0, plod: 0, plodVel: 1, zrel: 1 };
  if (F.z) s.zima = d < 75 || d > 325 ? 1 : 0;
  else {
    const pom = rampa(d, F.l[0], F.l[1]), jes = rampa(d, F.j[0], F.j[1]);
    s.gost = pom <= 0 ? 0 : (0.35 + 0.65 * pom) * (1 - rampa(jes, 0.35, 1));
    s.vel = 0.35 + 0.65 * pom; s.jesen = jes;
  }
  s.svez = 1 - rampa(d, F.z ? 125 : F.l[1] - 15, F.z ? 165 : F.l[1] + 35);
  if (F.z && d < 85) s.svez = 0;
  if (F.p) {
    const x = d + 365 <= F.p[2] ? d + 365 : d;
    if (x >= F.p[0] && x <= F.p[2]) { s.plod = 1 - 0.7 * rampa(x, F.p[2] - 15, F.p[2]); s.zrel = rampa(x, F.p[1] - 25, F.p[1]); s.plodVel = 0.35 + 0.65 * rampa(x, F.p[0], F.p[1]); }
  }
  return s;
}

// dan v letu iz izbirnika obdobja na strani objekta (»23. september«, datum, mesec ali deklinacija sonca)
const MES = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'avg', 'sep', 'okt', 'nov', 'dec'];
const danOd = (m, d) => Math.round((Date.UTC(2025, m, d) - Date.UTC(2025, 0, 0)) / 864e5);
function danIzBesedila(t) {
  const m = /(?:(\d{1,2})\.\s*)?\b(jan|feb|mar|apr|maj|jun|jul|avg|sep|okt|nov|dec)/i.exec(t || '');
  if (m) return danOd(MES.indexOf(m[2].toLowerCase()), +m[1] || 15);
  const l = /(pomlad|polet|jesen|zim)/i.exec(t || '');
  return l ? { pomlad: 115, polet: 172, jesen: 298, zim: 355 }[l[1].toLowerCase()] : null;
}
function danIzbirnika(el) {
  if (!el) return 266;
  if (el.tagName === 'SELECT') {
    const o = el.selectedOptions[0], d = o && danIzBesedila(o.textContent);
    if (d) return d;
    const v = parseFloat(el.value);
    return v > 5 ? 172 : v < -5 ? 355 : 266;
  }
  if (el.type === 'range') return +el.max > 12 ? Math.min(365, Math.max(1, +el.value)) : danOd(+el.value - 1, 15);
  const m = /^\d{4}-(\d\d)(?:-(\d\d))?/.exec(el.value || '');
  return m ? danOd(+m[1] - 1, +m[2] || 15) : 266;
}
function najdiIzbirnik() {
  const el = document.getElementById('sSeason')
    || [...document.querySelectorAll('select')].find((s) => [...s.options].filter((o) => danIzBesedila(o.textContent)).length >= 2)
    || document.querySelector('input[type=date],input[type=month]')
    || [...document.querySelectorAll('input[type=range]')].find((r) => +r.min === 1 && (+r.max === 12 || +r.max === 365 || +r.max === 366));
  // predloga ima samo solsticija in enakonočje: dodamo cvetočo pomlad in jesensko barvanje (vrednost = deklinacija sonca)
  if (el && el.tagName === 'SELECT') {
    const v = [...el.options].map((o) => parseFloat(o.value));
    if (v.some((x) => Math.abs(x - 23.44) < 0.1) && v.some((x) => Math.abs(x + 23.44) < 0.1)) {
      for (const [ime, dek] of [['25. april', '13.1'], ['25. oktober', '-12.2']]) {
        const d = danIzBesedila(ime), dnevi = [...el.options].map((o) => danIzBesedila(o.textContent) || 0);
        if (dnevi.some((x) => Math.abs(x - d) < 20)) continue;
        el.add(new Option(ime, dek), [...el.options].find((o, i) => dnevi[i] > d) || null);
      }
    }
  }
  return el;
}

// ---------------- rast po letih ----------------
// Okvirne ocene za sadike iz drevesnice (visokodebelno drevje na bujni podlagi), ne podatki za posamezno rastišče:
// [leta do polne velikosti, končna višina m, polmer krošnje m, prvi plodovi od, do (let po sajenju)]
// Leta do rodnosti: razponi iz preglednic Virginia Tech, Missouri, Illinois Extension, RHS in Stark Bro's; dren, leska,
// mušmula, goumi in šipek so splošna ocena.
const RAST = {
  'Jablana': [25, 6.5, 3.8, 5, 8], 'Hruška': [22, 6.5, 3.2, 5, 8], 'Hruška tepka': [30, 10, 4.2, 8, 12],
  'Češnja': [25, 9, 4.3, 5, 7], 'Češplja': [18, 5.5, 2.8, 4, 6], 'Renkloda': [18, 5.5, 3, 4, 6],
  'Vinogradniška breskev': [10, 4, 2.6, 2, 4], 'Marelica': [15, 5, 3, 3, 5], 'Kutina': [15, 4.5, 2.6, 5, 6],
  'Mušmula': [15, 4, 2.4, 3, 5], 'Goumi': [7, 2.4, 1.5, 3, 4], 'Kovačnik': [7, 1.8, 1.1, 1, 3], 'Sibirska akacija': [10, 4, 2.1],
  'Črni ribez': [5, 1.5, 0.8, 2, 3], 'Rdeči ribez': [5, 1.4, 0.75, 2, 3], 'Josta': [6, 1.8, 0.95, 2, 3], 'Kosmulja': [5, 1.2, 0.7, 3, 4],
  'Aronija': [6, 1.8, 0.9, 2, 3], 'Malina': [3, 1.6, 0.7, 1, 2], 'Robida': [3, 1.8, 0.9, 1, 2], 'Leska': [12, 4.5, 1.6, 3, 5],
  'Dren': [20, 4, 1.5, 3, 8], 'Šipek': [6, 2.4, 1.1, 2, 4], 'Črni bezeg': [8, 4.2, 1.5, 2, 3], 'Rakitovec': [10, 3.2, 1.3, 3, 4],
  'Vinska trta': [5, 2, 0.8, 2, 4],
};
const DO_POLNE = { canopy: 25, low: 15, shrub: 6, hedge: 8, herb: 3, guild: 2 };  // za vrste, ki jih ni v tabeli
const SADIKA = { canopy: 1.4, low: 1.2, shrub: 0.4, hedge: 0.5 };                  // višina ob sajenju, m
const LETA = [0, 1, 3, 5, 10, 20, 30], LETO = 10;
const DREVO = (p) => p.k === 'canopy' || p.k === 'low';
const rastKljuc = (p) => RAST[p.sp] ? p.sp : String(p.sp).split(' ')[0];
const rastOd = (p) => RAST[rastKljuc(p)] || [DO_POLNE[p.k] || 6, KIND[p.k].H, KIND[p.k].R];
const baseH = (p) => rastOd(p)[1];
// delež končne višine v danem letu: hitro na začetku, nato vse počasneje do polne velikosti
function delezRasti(p, leto) {
  const [T, H] = rastOd(p), s0 = SADIKA[p.k] ? Math.min(0.5, SADIKA[p.k] / H) : 0.35;
  return s0 + (1 - s0) * Math.min(1, (1 - Math.exp(-2.5 * leto / T)) / (1 - Math.exp(-2.5)));
}
// velikost rastline v letu: v višina, s širina (mlade so ožje), l velikost listov, g gostota listov, r rodnost (0–1).
// Mlada rastlina ima manj listov, ne le manjših, zato je risanje prvih let precej lažje.
function velikost(p, leto) {
  const v = delezRasti(p, leto), les = !!SADIKA[p.k], [, , , od, do_] = rastOd(p);
  return { v, s: les ? v ** 1.2 : v, l: les ? Math.sqrt(v) : v, g: les ? v : 1,
    r: od ? (leto < od ? 0 : 0.25 + 0.75 * rampa(leto, od, do_ + 4)) : leto >= 1 ? 1 : 0 };
}
const letOpis = (r) => r[3] ? `${r[3]}–${r[4]} let` : '';
const stevilo = (v) => v.toLocaleString('sl-SI', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
// povzetek leta: povprečna višina po slojih in rodnost po vrstah (sorte iste vrste skupaj)
function povzetekLeta(vse, leto) {
  const viš = [['canopy', 'visoka drevesa'], ['low', 'nizka drevesa'], ['shrub', 'grmovnice'], ['hedge', 'živa meja']].map(([k, ime]) => {
    const L = vse.filter((p) => p.k === k);
    return L.length && `${ime} ≈ ${stevilo(L.reduce((a, p) => a + baseH(p) * delezRasti(p, leto), 0) / L.length)} m`;
  }).filter(Boolean).join(', ');
  const vrste = new Map();
  for (const p of vse) { const k = rastKljuc(p); if (RAST[k] && RAST[k][3]) vrste.set(k, RAST[k]); }
  const V = [...vrste].sort((a, b) => a[1][3] - b[1][3] || a[1][4] - b[1][4]);
  const izpis = (naslov, L, leta) => L.length ? `${naslov}: ${L.map(([k, r]) => leta ? `${k} (${letOpis(r)})` : k).join(', ')}.` : '';
  const rodi = V.filter(([, r]) => leto >= r[3]).length;
  return { naslov: leto ? `${leto}. leto po sajenju, okvirna ocena` : 'Ob sajenju, okvirna ocena', visine: viš && viš[0].toUpperCase() + viš.slice(1) + '.',
    rodi: V.length ? `Plodovi: ${rodi} od ${V.length} vrst` : '', vrste: [izpis('Že rodijo', V.filter(([, r]) => leto >= r[4])), izpis('Prvi plodovi', V.filter(([, r]) => leto >= r[3] && leto < r[4]), true),
    izpis('Še ne rodijo', V.filter(([, r]) => leto < r[3]), true)].filter(Boolean) };
}

// Osnovne lege (polna velikost) in barve hranimo enkrat; ob menjavi obdobja ali leta v medpomnilnik zapišemo samo vidne dele,
// zato se nič ne preračunava med risanjem, pozimi pa grafična kartica riše precej manj.
function letniCas(vse, sloji, dy) {
  const vrste = new Map(), poRastlini = vse.map((p) => { if (!vrste.has(p.sp + p.k)) vrste.set(p.sp + p.k, { F: fenOd(p), S: specOf(p) }); return vrste.get(p.sp + p.k); });
  for (const v of vrste.values()) v.b = (v.F.b || RUMENA).map((x) => new THREE.Color(x));
  const svez = new THREE.Color('#9fd04e'), zim = new THREE.Color('#6f7a5c'), zelen = new THREE.Color('#7fa845');
  let zadnji = '';
  return (dan, leto) => {
    if (dan + '/' + leto === zadnji) return false;
    zadnji = dan + '/' + leto;
    const vel_ = new Map(), rast = vse.map((p) => { const k = p.sp + p.k; if (!vel_.has(k)) vel_.set(k, velikost(p, leto)); return vel_.get(k); });
    for (const v of vrste.values()) v.s = stanjeVrste(v.F, dan);
    for (const { im, vrsta, n, M, C, pi } of sloji) {
      const A = im.instanceMatrix.array, B = im.instanceColor.array;
      let k = 0;
      for (let i = 0; i < n; i++) {
        const p = vse[pi[i]], t = rast[pi[i]], v = poRastlini[pi[i]], s = v.s, h = (i * 0.618034) % 1;  // zlati rez: enakomerno redčenje po krošnji
        let ds = t.s, dv = t.v, cilj = null, w = 0;  // merilo dela: vodoravno, navpično
        if (vrsta === 'list') {
          if (h >= s.gost * t.g) continue;
          ds = dv = s.vel * t.l;
          if (s.jesen > 0) { const q = (i * 0.754878) % 1; cilj = v.b[q < 0.6 ? 0 : 1]; w = rampa(s.jesen * 1.9, q * 0.7, q * 0.7 + 0.3) * 0.92; }
          else if (s.svez > 0) { cilj = svez; w = s.svez * 0.5; }
          else if (s.zima) { cilj = zim; w = 0.4; }
        } else if (vrsta === 'les') { if (v.S.f === 'tall' && s.gost < 0.15) continue; }
        else if (vrsta === 'cvet' || !v.S.frR) { if (!s.cvet || h >= t.r * t.g) continue; ds = dv = t.l; }  // cvetovi zelišč (klasi, glavice) so med plodovi
        else { if (h >= s.plod * t.r * t.g) continue; ds = dv = s.plodVel * 0.8; if (s.zrel < 1) { cilj = zelen; w = (1 - s.zrel) * 0.9; } }
        const a = k * 16, m = i * 16, b = k * 3, c = i * 3;
        for (let j = 0; j < 12; j += 4) { A[a + j] = M[m + j] * ds; A[a + j + 1] = M[m + j + 1] * dv; A[a + j + 2] = M[m + j + 2] * ds; }
        const x = p.p[0], y = p.p[1] + dy, z = p.p[2];  // lega dela se krči proti korenini
        A[a + 12] = x + (M[m + 12] - x) * t.s; A[a + 13] = y + (M[m + 13] - y) * t.v; A[a + 14] = z + (M[m + 14] - z) * t.s; A[a + 15] = 1;
        if (cilj) { B[b] = C[c] + (cilj.r - C[c]) * w; B[b + 1] = C[c + 1] + (cilj.g - C[c + 1]) * w; B[b + 2] = C[c + 2] + (cilj.b - C[c + 2]) * w; }
        else { B[b] = C[c]; B[b + 1] = C[c + 1]; B[b + 2] = C[c + 2]; }
        k++;
      }
      im.count = k; im.visible = k > 0;
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    }
    return true;
  };
}
// sadno drevje in grmi v generatorju nimajo cvetov: dodamo jih na lege dela listov
function dodajCvetenje(vse) {
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const F = vse.map((p) => { const f = fenOd(p), S = specOf(p); return !S.fl && f.c && f.c[2] ? { barva: new THREE.Color(f.c[2]), r: S.f === 'tree' ? 0.13 : 0.07 } : null; });
  for (const k in PARTS.leaf) PARTS.leaf[k].forEach((x, i) => {
    const f = F[x.pi];
    if (!f || (i * 0.569840) % 1 > 0.3) return;
    x.m.decompose(v, q, s);
    PARTS.flower.flower.push({ pi: x.pi, m: new THREE.Matrix4().compose(v, q, s.setScalar(f.r * (0.8 + (i % 5) * 0.1))), c: f.barva, f: 1 });
  });
}

// zgradi vse rastline v skupino vrt; vrne nevidne krošnje za klik in funkcijo za menjavo dneva v letu in leta rasti
function zgradiRastline(vrt, vse, dy) {
  vse.forEach((p, pi) => {
    p.pi = pi;
    p.j = { s: 0.82 + rnd() * 0.36, h: 0.85 + rnd() * 0.3, ry: rnd() * 6.283, tx: (rnd() - 0.5) * 0.1, tz: (rnd() - 0.5) * 0.1 };
    const S = specOf(p), H = baseH(p) * p.j.h, R = rastOd(p)[2] * p.j.s;
    if (S.f == 'tree') genTree(pi, p, S, H, R); else if (S.f == 'shrub') genShrub(pi, p, S, H, R); else genHerb(pi, p, S, H, R);
  });
  dodajCvetenje(vse);
  // končne lege: rastlina na terenu, zasukana, v polni velikosti (leto rasti upošteva letniCas)
  const G = vse.map((p) => {
    const J = p.j;
    _e.set(J.tx, J.ry, J.tz); _q.setFromEuler(_e);
    return new THREE.Matrix4().compose(new THREE.Vector3(p.p[0], p.p[1] + dy, p.p[2]), _q, new THREE.Vector3(1, 1, 1));
  });
  const W = new THREE.Matrix4();
  const sloji = [];
  const mk = (vrsta, geo, mat, L, senca, prejme = true) => {
    if (!L.length) return;
    const im = new THREE.InstancedMesh(geo, mat, L.length);
    const M = new Float32Array(L.length * 16), C = new Float32Array(L.length * 3), pi = new Uint32Array(L.length);
    L.forEach((x, i) => { W.multiplyMatrices(G[x.pi], x.m).toArray(M, i * 16); x.c.toArray(C, i * 3); pi[i] = x.pi; });
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3);
    sloji.push({ im, vrsta, n: L.length, M, C, pi });
    L.length = 0;  // vmesnih objektov ne potrebujemo več
    im.castShadow = senca; im.receiveShadow = prejme; im.frustumCulled = false;
    mat.clippingPlanes = [];
    vrt.add(im);
  };
  const cylG = new THREE.CylinderGeometry(0.75, 1, 1, 7, 1, true);
  const leafG = new THREE.PlaneGeometry(1, 1); leafG.translate(0, 0.5, 0);
  const fruitG = new THREE.SphereGeometry(1, 10, 8);
  const flG = new THREE.PlaneGeometry(1, 1);
  mk('les', cylG, new THREE.MeshStandardMaterial({ map: barkT, roughness: 0.95 }), PARTS.seg, true, false);
  mk('plod', fruitG, new THREE.MeshStandardMaterial({ roughness: 0.4 }), PARTS.fruit, !lowP);
  for (const k in PARTS.leaf) mk('list', leafG, new THREE.MeshStandardMaterial({ map: LT[k], alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 }), PARTS.leaf[k], !lowP || k != 'needle', false);
  for (const k in PARTS.flower) mk('cvet', flG, new THREE.MeshStandardMaterial({ map: FT[k], alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.6 }), PARTS.flower[k], false, false);
  // nevidne krošnje za klik na rastlino
  const klik = [], naVelikost = [], hitGeo = new THREE.IcosahedronGeometry(1, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  for (const k of Object.keys(KIND)) {
    const L = vse.filter((p) => p.k === k);
    if (!L.length) continue;
    const cm = new THREE.InstancedMesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }), L.length);
    naVelikost.push((leto) => {
      L.forEach((p, n) => { const g = velikost(p, leto), H = baseH(p) * g.v * p.j.h, R = rastOd(p)[2] * g.s * p.j.s; M.compose(v.set(p.p[0], p.p[1] + dy + H * 0.55, p.p[2]), q, s.set(R, H * 0.6, R)); cm.setMatrixAt(n, M); });
      cm.instanceMatrix.needsUpdate = true; cm.computeBoundingSphere();
    });
    cm.userData.rastline = L;
    vrt.add(cm);
    klik.push(cm);
  }
  const casi = letniCas(vse, sloji, dy);
  let prej = null;
  return { klik, naCas: (dan, leto) => { if (leto !== prej) { prej = leto; for (const f of naVelikost) f(leto); } return casi(dan, leto); } };
}

// drevesa okolice, ki jih stran objekta postavi na zemljišče vrta (skupina z deblom in krošnjami): v seznamu rastlin jih ni
function drevesaNaVrtu(scene, vrt) {
  const P = plan.obmocje || [];
  const vPlanu = (x, z) => {
    let c = false;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const [xa, za] = P[i], [xb, zb] = P[j];
      if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c;
    }
    return c;
  };
  const oblika = (g, t) => g.children.some((o) => o.isMesh && t.test(o.geometry && o.geometry.type));
  return scene.children.filter((g) => g !== vrt && g.isGroup && vPlanu(g.position.x, g.position.z)
    && g.children.length <= 8 && oblika(g, /^CylinderG/) && oblika(g, /^(Icosahedron|Dodecahedron|Sphere|Cone)G/));
}

// vinograd in drugi nasadi strani objekta, ki jih vrt nadomesti
function nasadi(scene, vrt) {
  const n = new Set(Array.isArray(window.__vine) ? window.__vine : []);
  scene.traverse((o) => { if (o !== vrt && /vinograd|vine|trte|nasad|gozdni.?vrt/i.test(o.name || '')) n.add(o); });
  const nasad = n.size;
  for (const o of drevesaNaVrtu(scene, vrt)) n.add(o);
  if (!nasad) {
    // starejši modeli brez window.__vine: vinograd prepoznamo po obliki (vrste zelenih kvadrov in kolov)
    const zelen = (m) => { const c = m && m.color; return c && c.g > c.r * 1.1 && c.g > c.b * 1.1; };
    const kvader = (o) => o.isMesh && o.geometry && o.geometry.type === 'BoxGeometry';
    const vrste = [], koli = [];
    scene.traverse((o) => {
      if (o === vrt || !kvader(o)) return;
      for (let p = o.parent; p; p = p.parent) if (p === vrt) return;
      if (o.isInstancedMesh && o.count >= 10) (zelen(o.material) ? vrste : koli).push(o);
    });
    // skupine z ≥ 10 zelenimi kvadri (vinograd iz posameznih mrež)
    scene.traverse((g) => {
      if (g === vrt || g.isMesh || !g.children) return;
      const k = g.children.filter((o) => kvader(o) && !o.isInstancedMesh);
      if (k.length >= 10 && k.filter((o) => zelen(o.material)).length >= k.length / 2) n.add(g);
    });
    for (const o of vrste) n.add(o);
    if (vrste.length) {
      // koli: tanki kvadri v istem območju kot vrste
      const b = new THREE.Box3();
      for (const o of vrste) { o.computeBoundingBox && o.computeBoundingBox(); b.union(o.boundingBox ? o.boundingBox.clone().applyMatrix4(o.matrixWorld) : new THREE.Box3().setFromObject(o)); }
      for (const o of koli) {
        const pg = o.geometry.parameters || {};
        if (!(pg.height > 4 * Math.max(pg.width || 0, pg.depth || 0))) continue;
        o.computeBoundingBox && o.computeBoundingBox();
        const ob = o.boundingBox ? o.boundingBox.clone().applyMatrix4(o.matrixWorld) : new THREE.Box3().setFromObject(o);
        if (b.intersectsBox(ob)) n.add(o);
      }
    }
  }
  return [...n].filter((o) => o && o !== vrt);
}

// drsnik »Rast vrta« v vrstici kontrol strani, za skupino »Sonce«; gumb pokaže rast od sajenja naprej.
// Velikosti se preračunajo samo ob premiku na drugo leto, med predvajanjem enkrat na korak.
function drsnikLeta(obdobje, obLetu) {
  const sk = document.createElement('div'), sonce = obdobje && obdobje.closest('.grp');
  sk.className = 'grp'; sk.id = 'ngRast'; sk.setAttribute('role', 'group'); sk.setAttribute('aria-label', 'Rast gozdnega vrta po letih');
  sk.innerHTML = `<span>Rast vrta</span><button type="button" aria-label="Predvajaj rast vrta">▶</button><input type="range" min="0" max="${LETA.length - 1}" step="1" value="${LETA.indexOf(LETO)}" aria-label="Leto po sajenju"><output style="font-size:13px;min-width:4.2em;font-variant-numeric:tabular-nums"></output>`;
  const [, igraj, r, o] = sk.children;
  let ura = 0;
  const izpis = () => { const l = LETA[+r.value]; o.textContent = l ? l + '. leto' : 'sajenje'; r.setAttribute('aria-valuetext', l ? l + '. leto' : 'ob sajenju'); };
  const nastavi = () => { izpis(); obLetu(LETA[+r.value]); };
  const ustavi = () => { clearInterval(ura); ura = 0; igraj.textContent = '▶'; igraj.setAttribute('aria-label', 'Predvajaj rast vrta'); };
  igraj.addEventListener('click', () => {
    if (ura) { ustavi(); return; }
    if (+r.value === LETA.length - 1) { r.value = 0; nastavi(); }
    igraj.textContent = '❚❚'; igraj.setAttribute('aria-label', 'Ustavi');
    ura = setInterval(() => { r.value = +r.value + 1; nastavi(); if (+r.value === LETA.length - 1) ustavi(); }, 1300);
  });
  r.addEventListener('input', () => { ustavi(); nastavi(); });
  izpis();
  if (sonce) sonce.after(sk);
  else {
    // stran brez znane vrstice kontrol: samostojna ploščica spodaj
    sk.style.cssText = 'position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:2147483645;display:flex;gap:8px;align-items:center;padding:6px 14px;border-radius:999px;background:rgba(255,250,241,.94);color:#4a2f22;font:13px system-ui,sans-serif';
    if (!document.documentElement.classList.contains('tour')) document.body.append(sk);
  }
  return { vidno: (da) => { if (!da) ustavi(); sk.style.display = da ? sonce ? '' : 'flex' : 'none'; } };
}

// Vrt okoli hiše (plan.okoli_hise): načrt pozna le okvirno mesto hiše, zato izpustimo rastline, ki bi stale v objektu,
// na terasi ali poti. Teren in druge velike ploskve ne štejejo, drevesa okolice tudi ne.
function brezObjekta(scene, plan, ray, tla) {
  const drevo = (o) => { for (let g = o.parent; g && g !== scene; g = g.parent) if (g.children.length <= 8 && g.children.some((x) => x.geometry && /^(Icosahedron|Dodecahedron)G/.test(x.geometry.type))) return true; return false; };
  const b = new THREE.Box3(), v = new THREE.Vector3(), trdno = [];
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position || drevo(o)) return;
    b.setFromObject(o).getSize(v);
    if (Math.max(v.x, v.z) <= 25) trdno.push(o);
  });
  const dol = new THREE.Vector3(0, -1, 0);
  const zaseda = (x, z) => {
    const y = tla(x, z);
    ray.set(new THREE.Vector3(x, 2000, z), dol);
    return y != null && ray.intersectObjects(trdno, false).some((h) => h.point.y > y + 0.12);
  };
  const ODMIK = { canopy: 2, low: 1.5, shrub: 0.8, hedge: 0.8, herb: 0.4 };
  const prosto = (k, x, z) => { const r = ODMIK[k] || 0.3; return ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, c]) => zaseda(x + a, z + c)); };
  const plants = plan.plants.filter((p) => prosto(p.k, p.p[0], p.p[2]));
  // če bi odpadla večina, prizora nismo prav prepoznali: raje pokažemo cel načrt
  if (plants.length < plan.plants.length * 0.4) return plan;
  const count = {};
  for (const k of ['canopy', 'low', 'shrub', 'hedge', 'herb']) count[k] = plants.filter((p) => p.k === k).length;
  return { ...plan, plants, guild: (plan.guild || []).filter((g) => prosto('guild', g[1], g[3])), stats: { ...plan.stats, count } };
}

function dodaj(renderer, scene, camera) {
  // mreže prizora (teren, objekt, sosedje) za uskladitev višine
  const mreze = [];
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry) mreze.push(o); });
  const ray = new THREE.Raycaster();
  const dol = new THREE.Vector3(0, -1, 0);
  const tla = (x, z) => {
    ray.set(new THREE.Vector3(x, 2000, z), dol);
    const z_ = ray.intersectObjects(mreze, false);
    return z_.length ? z_[z_.length - 1].point.y : null; // najnižji zadetek = teren
  };
  if (plan.okoli_hise) plan = brezObjekta(scene, plan, ray, tla);
  const vz = plan.plants.filter((p) => p.k === 'canopy' || p.k === 'low').slice(0, 15);
  const razlike = vz.map((p) => { const y = tla(p.p[0], p.p[2]); return y == null ? null : y - p.p[1]; }).filter((v) => v != null).sort((a, b) => a - b);
  const dy = razlike.length ? razlike[Math.floor(razlike.length / 2)] : 0;

  const vrt = new THREE.Group();
  vrt.name = 'gozdni-vrt';
  scene.add(vrt);
  const vse = plan.plants.map((p) => ({ ...p })).concat((plan.guild || []).map((g) => ({ k: 'guild', sp: g[0], p: [g[1], g[2], g[3]] })));
  const { klik, naCas } = zgradiRastline(vrt, vse, dy);
  // listje, cvetovi in plodovi sledijo obdobju, izbranemu pri soncu
  const obdobje = najdiIzbirnik();
  let leto = LETO;
  naCas(danIzbirnika(obdobje), leto);
  // vinograd odstranimo iz prizora (ne le skrijemo), da ga gumbi strani objekta ne prižgejo znova
  const vinograd = nasadi(scene, vrt).map((o) => [o, o.parent]);
  const prikazi = (da) => { vrt.visible = da; for (const [o, st] of vinograd) { if (da) o.removeFromParent(); else if (st && !o.parent) st.add(o); } };
  prikazi(true);
  // jarki po plastnicah
  const a = [];
  for (const s of plan.swales || []) for (const [A, B] of s.s) a.push(A[0], A[1] + dy, A[2], B[0], B[1] + dy, B[2]);
  if (a.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    vrt.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2a7fd4' })));
  }
  // meja zemljišča vrta, kadar je drugo kot gradbena parcela
  if (plan.vrt && plan.obmocje) {
    const m = [], P = plan.obmocje;
    P.forEach(([x, z], i) => {
      const [x2, z2] = P[(i + 1) % P.length], n = Math.max(1, Math.ceil(Math.hypot(x2 - x, z2 - z)));
      for (let k = 0; k < n; k++) { const X = x + (x2 - x) * k / n, Z = z + (z2 - z) * k / n, y = tla(X, Z); if (y != null) m.push(new THREE.Vector3(X, y + 0.12, Z)); }
    });
    if (m.length > 2) vrt.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(m), new THREE.LineBasicMaterial({ color: '#2f7d32' })));
  }

  const risi = () => { try { renderer.render(scene, camera); } catch { /* naslednja slika */ } };
  if (obdobje) for (const t of ['input', 'change']) obdobje.addEventListener(t, () => { if (naCas(danIzbirnika(obdobje), leto) && vrt.visible) risi(); });
  // gumb za vklop in kartica z imenom rastline
  const c = document.createElement('div');
  // podatki (kartica rastline, seznam cen) levo od desnih gumbov (Pregled projekta, Vodnik); gumba v desni skupini nad njimi
  c.style.cssText = 'position:fixed;right:48px;top:calc(50% - 60px);max-height:calc(50% + 40px);overflow:auto;z-index:2147483646;font:13px/1.35 system-ui,sans-serif;display:flex;flex-direction:column;gap:6px;align-items:flex-end;max-width:min(320px,70vw)';
  const st = plan.stats && plan.stats.count ? plan.stats.count : {};
  c.innerHTML = '<button type="button" aria-pressed="true" style="order:1;min-height:36px;padding:0 14px 0 12px;border-radius:999px 0 0 999px;border:0;box-shadow:0 3px 12px rgba(0,0,0,.3);background:#b35234;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer">Gozdni vrt</button>'
    + '<button type="button" aria-pressed="false" aria-expanded="false" style="order:2;min-height:36px;padding:0 14px 0 12px;border-radius:999px 0 0 999px;border:0;box-shadow:0 3px 12px rgba(0,0,0,.3);background:#6b4f3f;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer">Rastline in cene</button>'
    + '<div role="status" style="background:rgba(58,36,25,.85);color:#fff;border-radius:10px;padding:6px 10px"></div>';
  const [gumb, gCen, kart] = c.children;
  const cen = seznamCen(vse);
  const pl = ploscaCen(cen);
  c.insertBefore(pl, kart);
  gCen.addEventListener('click', () => { pl.hidden = !pl.hidden; gCen.setAttribute('aria-pressed', !pl.hidden); gCen.setAttribute('aria-expanded', !pl.hidden); gCen.style.background = pl.hidden ? '#6b4f3f' : '#b35234'; });
  kart.textContent = `${st.canopy || 0} visokih, ${st.low || 0} nizkih dreves, ${st.shrub || 0} grmovnic, ${st.hedge || 0} v živi meji, ${st.herb || 0} gredic začimb · okvirno ${evri(Math.round(cen.z))}. Kliknite rastlino, dvoklik jo približa.`;
  if (!vse.length) kart.textContent = 'Gozdni vrt nima nobene rastline. Kliknite »Posodobi«, izberite »Gozdni vrt« in ga pošljite znova v obdelavo.';
  else if (plan.vrt) kart.append(` Vrt je na okoliški parceli ${plan.vrt}.`);
  // kartica leta je kratka, doba do prvih plodov po vrstah se razpre s klikom (in ostane razprta)
  let razprto = false;
  const pokaziLeto = () => {
    const el = (t, txt, css) => { const e = document.createElement(t); e.textContent = txt; if (css) e.style.cssText = css; return e; };
    const L = povzetekLeta(vse, leto);
    kart.replaceChildren(el('b', L.naslov), el('div', L.visine));
    if (!L.rodi) return;
    const d = document.createElement('details');
    d.open = razprto;
    d.append(el('summary', L.rodi, 'cursor:pointer;padding:4px 0'), ...L.vrste.map((t) => el('div', t, 'margin-top:3px')));
    d.addEventListener('toggle', () => { razprto = d.open; });
    kart.append(d);
  };
  const drsnik = drsnikLeta(obdobje, (l) => { leto = l; if (naCas(danIzbirnika(obdobje), leto)) { pokaziLeto(); if (vrt.visible) risi(); } });
  gumb.addEventListener('click', () => { prikazi(!vrt.visible); gumb.setAttribute('aria-pressed', vrt.visible); gumb.style.background = vrt.visible ? '#b35234' : '#6b4f3f'; drsnik.vidno(vrt.visible); risi(); });
  if (!document.documentElement.classList.contains('tour')) {
    let g = document.getElementById('ngDesno');
    if (!g) {
      g = document.createElement('div'); g.id = 'ngDesno';
      g.style.cssText = 'position:fixed;right:0;bottom:calc(50% + 82px);z-index:2147483646;display:flex;flex-direction:column;gap:6px;align-items:flex-end;font:13px/1.35 system-ui,sans-serif';
      document.body.appendChild(g);
    }
    g.append(gumb, gCen);
    document.body.appendChild(c);
  }
  let dol0 = null;
  const cv = renderer.domElement;
  cv.addEventListener('pointerdown', (e) => { dol0 = [e.clientX, e.clientY]; });
  cv.addEventListener('pointerup', (e) => {
    if (!vrt.visible || !dol0 || Math.hypot(e.clientX - dol0[0], e.clientY - dol0[1]) > 5) return;
    const r = cv.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), camera);
    const h = ray.intersectObjects(klik, false)[0];
    if (!h) return;
    const p = h.object.userData.rastline[h.instanceId];
    const cv_ = cenaVrste(p.sp, p.k);
    kart.textContent = `${p.sp} · ${IME[p.k]} · ${cv_.oc ? '≈ ' : ''}${evri(cv_.c)}/${cv_.e}${p.z ? ' · ' + p.z.toFixed(1) + ' m n. m.' : ''}${p.w ? ' · ' + p.w : ''}`;
    const ra = rastOd(p);
    kart.append(Object.assign(document.createElement('div'), { textContent: `${leto ? leto + '. leto' : 'Ob sajenju'}: višina ≈ ${stevilo(baseH(p) * delezRasti(p, leto) * p.j.h)} m${ra[3] ? ` · prvi plodovi po ${letOpis(ra).replace(/let$/, 'letih')}` : ''} (okvirno)` }));
    // približevanje kamere (js/zum3d.js); v notranjosti in med sprehodom ni na voljo
    if (window.NGZum && !window.NGZum.zaklenjeno()) {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = 'Približaj';
      b.style.cssText = 'display:block;margin-top:6px;min-height:36px;padding:0 14px;border:0;border-radius:999px;background:#b35234;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer';
      b.addEventListener('click', () => window.NGZum.rastlina(h.object, h.instanceId));
      kart.append(b);
    }
  });
  risi();
}
