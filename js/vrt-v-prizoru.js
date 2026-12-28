// Gozdni vrt (plan.json vrste »sadovnjak«) v prizoru 3D objekta (model.html vrste »zgradi«).
// ogled.html to kodo vstavi kot modul na konec strani objekta, podatke pa v window.__NG_VRT.
// Modul uvozi isti 'three' kot stran, zato ob prvem risanju dobi njen prizor, kamero in renderer.
// Obe strani uporabljata isti teren (x = vzhod, z = jug); višino uskladimo z žarki na teren.
// Rastline so enake kot v sadovnjak.html (debla, veje, vejice z listi, plodovi, cvetovi; ob odprtju 10. leto):
// oba prikaza uporabljata isto kodo src/rastline.js. Tudi drevesa okolice narišemo z njo (okolica()).
// Ko je vrt prikazan, skrijemo vinograd strani objekta (window.__vine), ker vrt zasede isto parcelo.
import * as THREE from 'three';

let plan = window.__NG_VRT;
// Skrite rastline (»sloj/vrsta«) s plošče »Vrt« pošlje ogled.html. Skrivanje je le prikaz: načrt in cene ostanejo.
const skrite = new Set();
let obSkritih = () => {};  // nastavi dodaj(), ko je vrt v prizoru
// rože, trave in pokrovne rastline namesto trate imajo svoj gumb, ločen od gumba »Gozdni vrt«
const CVETJE = new Set(['flower', 'grass', 'cover']);
const vidno = { gozd: true, cvetje: true };
const skrita = (p) => skrite.has(p.k + '/' + p.sp) || !vidno[CVETJE.has(p.k) ? 'cvetje' : 'gozd'];
const kljucSkritih = () => vidno.gozd + '|' + vidno.cvetje + '|' + [...skrite].join('|');
addEventListener('message', (e) => {
  if (e.source !== parent || !e.data || e.data.ng !== 'prikazRastlin' || !Array.isArray(e.data.skrito)) return;
  skrite.clear(); for (const x of e.data.skrito) skrite.add(String(x));
  obSkritih();
});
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
const IME = { canopy: 'Visoko drevo', low: 'Nizko drevo', hedge: 'Živa meja', shrub: 'Grmovnica', herb: 'Začimbnica', guild: 'Gilda pod drevesom', flower: 'Roža', grass: 'Trava', cover: 'Pokrovna rastlina' };
const ZAKAJ = { flower: 'Hrana za opraševalce od pomladi do jeseni.', grass: 'Zapolni tla brez košnje; suha čez zimo ščiti tla in žuželke.', cover: 'Sklene tla, zadržuje vlago in duši plevel.' };
// cenik: okvirne cene na kos (vir streznik/app/sadovnjak/cenik.json, kopijo tu osveži src/cenik.py)
const CENIK = /*CENIK*/{"opomba":"Okvirne maloprodajne cene slovenskih drevesnic in vrtnih centrov (december 2026), brez dostave in sajenja. Pred nakupom preveri pri drevesnici.","polja":["latinsko ime","cena","enota","polje izbora (kam gre vrsta, ki jo uporabnik doda)","pridelek: p = poletje, j = jesen"],"valuta":"EUR","vrste":{"Jablana bobovec":["Malus domestica 'Bobovec'",28,"drevo","visoka","j"],"Jablana boskop":["Malus domestica 'Schöner aus Boskoop'",28,"drevo","visoka","j"],"Jablana carjevič":["Malus domestica 'Carjevič'",28,"drevo","visoka","p"],"Jablana jonatan":["Malus domestica 'Jonathan'",28,"drevo","visoka","j"],"Jablana kanadka":["Malus domestica 'Kanadska reneta'",28,"drevo","visoka","j"],"Jablana krivopecelj":["Malus domestica 'Krivopecelj'",28,"drevo","visoka","j"],"Hruška tepka":["Pyrus communis 'Tepka'",30,"drevo","visoka","j"],"Hruška viljamovka":["Pyrus communis 'Williams'",30,"drevo","visoka","p"],"Češnja":["Prunus avium",32,"drevo","visoka","p"],"Češplja":["Prunus domestica",26,"drevo","visoka","j"],"Renkloda":["Prunus domestica subsp. italica",26,"drevo","visoka","p"],"Kutina":["Cydonia oblonga",26,"drevo","nizka","j"],"Vinogradniška breskev":["Prunus persica",22,"drevo","visoka","j"],"Marelica":["Prunus armeniaca",28,"drevo","visoka","p"],"Mušmula":["Mespilus germanica",25,"sadika v loncu","nizka","j"],"Goumi":["Elaeagnus multiflora",18,"sadika v loncu","nizka","p"],"Kovačnik":["Lonicera caerulea (užitno kosteničevje)",12,"sadika v loncu","nizka","p"],"Sibirska akacija":["Caragana arborescens",10,"sadika","nizka",""],"Aronija":["Aronia melanocarpa",9,"sadika v loncu","grmovnice_sonce","p"],"Črni ribez":["Ribes nigrum",7,"sadika v loncu","grmovnice_senca","p"],"Rdeči ribez":["Ribes rubrum",7,"sadika v loncu","grmovnice_senca","p"],"Josta":["Ribes × nidigrolaria",9,"sadika v loncu","grmovnice_senca","p"],"Kosmulja":["Ribes uva-crispa",8,"sadika v loncu","grmovnice_senca","p"],"Malina":["Rubus idaeus",4,"sadika","grmovnice_sonce","p"],"Robida brez trnov":["Rubus fruticosus 'Thornless'",8,"sadika v loncu","grmovnice_sonce","p"],"Črni bezeg":["Sambucus nigra",6,"sadika","ziva_meja","p"],"Dren":["Cornus mas",7,"sadika","ziva_meja","p"],"Leska":["Corylus avellana",6,"sadika","ziva_meja","j"],"Rakitovec":["Hippophae rhamnoides",9,"sadika","ziva_meja","j"],"Šipek":["Rosa canina",4,"sadika","ziva_meja","j"],"Vinska trta":["Vitis vinifera",6,"cepljenka","grmovnice_sonce","j"],"Drobnjak":["Allium schoenoprasum",3,"lonček","zacimbe_vlazne",""],"Koper":["Anethum graveolens",2,"lonček","zacimbe_vlazne",""],"Luštrek":["Levisticum officinale",4,"lonček","zacimbe_vlazne",""],"Melisa":["Melissa officinalis",3.5,"lonček","zacimbe_vlazne",""],"Meta (v koritu)":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Meta":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Origano":["Origanum vulgare",3.5,"lonček","zacimbe_suhe",""],"Peteršilj":["Petroselinum crispum",2,"lonček","zacimbe_vlazne",""],"Rožmarin":["Salvia rosmarinus",5,"lonček","zacimbe_suhe",""],"Sivka":["Lavandula angustifolia",4,"lonček","zacimbe_suhe",""],"Šetraj":["Satureja montana",3.5,"lonček","zacimbe_suhe",""],"Timijan":["Thymus vulgaris",3.5,"lonček","zacimbe_suhe",""],"Žajbelj":["Salvia officinalis",4,"lonček","zacimbe_suhe",""],"Gabez":["Symphytum officinale",6,"sadika"],"Česen":["Allium sativum",0.4,"strok"],"Narcise":["Narcissus",0.5,"čebulica"],"Bela detelja":["Trifolium repens",0.5,"seme za krog","pokrovne_sonce",""],"Boraga":["Borago officinalis",0.5,"seme za krog"],"Rman":["Achillea millefolium",3.5,"lonček","roze_sonce",""],"Gozdna jagoda":["Fragaria vesca",2.5,"lonček","zacimbe_vlazne",""],"Rabarbara":["Rheum rhabarbarum",8,"sadika","zacimbe_vlazne",""],"Ognjič":["Calendula officinalis",0.3,"seme za krog","zacimbe_suhe",""],"Kapucinka":["Tropaeolum majus",0.3,"seme za krog","zacimbe_suhe",""],"Topinambur":["Helianthus tuberosus",1,"gomolj","zacimbe_suhe",""],"Travniška kadulja":["Salvia pratensis",4,"lonček","roze_sonce",""],"Ivanjščica":["Leucanthemum vulgare",3.5,"lonček","roze_sonce",""],"Njivsko grabljišče":["Knautia arvensis",4,"lonček","roze_sonce",""],"Navadni glavinec":["Centaurea jacea",4,"lonček","roze_sonce",""],"Ameriški slamnik":["Echinacea purpurea",5,"lonček","roze_sonce",""],"Žafran":["Crocus vernus",4,"10 čebulic","roze_sonce",""],"Orlica":["Aquilegia vulgaris",4,"lonček","roze_senca",""],"Pljučnik":["Pulmonaria officinalis",4.5,"lonček","roze_senca",""],"Trobentica":["Primula vulgaris",3,"lonček","roze_senca",""],"Gozdna krvomočnica":["Geranium sylvaticum",5,"lonček","roze_senca",""],"Mali zvonček":["Galanthus nivalis",5,"10 čebulic","roze_senca",""],"Ovčja bilnica":["Festuca ovina",3.5,"lonček","trave_sonce",""],"Migalica":["Briza media",4,"lonček","trave_sonce",""],"Pokončna stoklasa":["Bromopsis erecta",4,"lonček","trave_sonce",""],"Rušnata masnica":["Deschampsia cespitosa",4.5,"lonček","trave_senca",""],"Gozdna bekica":["Luzula sylvatica",4.5,"lonček","trave_senca",""],"Gozdni šaš":["Carex sylvatica",4.5,"lonček","trave_senca",""],"Materina dušica":["Thymus serpyllum",9,"3 sadike za krog","pokrovne_sonce",""],"Navadna nokota":["Lotus corniculatus",0.5,"seme za krog","pokrovne_sonce",""],"Plazeči skrečnik":["Ajuga reptans",9,"3 sadike za krog","pokrovne_senca",""],"Dišeča perla":["Galium odoratum",9,"3 sadike za krog","pokrovne_senca",""],"Plahtica":["Alchemilla vulgaris",9,"2 sadiki za krog","pokrovne_senca",""],"Balkanska krvomočnica":["Geranium macrorrhizum",10,"2 sadiki za krog","pokrovne_senca",""],"Teloh":["Helleborus niger",9,"lonček","pas_senca",""],"Spomladanska resa":["Erica carnea",5,"lonček","pas_sonce",""],"Nizka rudbekija":["Rudbeckia fulgida",5,"lonček","pas_sonce",""],"Hermelika":["Hylotelephium telephium",5,"lonček","pas_sonce",""],"Grmičasta astra":["Symphyotrichum dumosum",4.5,"lonček","pas_sonce",""],"Vrtna krizantema":["Chrysanthemum × rubellum",5,"lonček","pas_sonce",""],"Astilba":["Astilbe × arendsii",6,"lonček","pas_senca",""],"Hosta":["Hosta",7,"lonček","pas_senca",""],"Japonska anemona":["Anemone × hybrida",6,"lonček","pas_senca",""],"Bršljanasta ciklama":["Cyclamen hederifolium",6,"3 gomolji","pas_senca",""]},"sloj":{"canopy":28,"low":18,"shrub":8,"hedge":6,"herb":3.5,"guild":1,"flower":4,"grass":4,"cover":5},"pas":{"sonce":["Spomladanska resa","Mali zvonček","Žafran","Narcise","Travniška kadulja","Sivka","Ameriški slamnik","Nizka rudbekija","Hermelika","Grmičasta astra","Vrtna krizantema","Teloh"],"senca":["Teloh","Mali zvonček","Trobentica","Narcise","Orlica","Gozdna krvomočnica","Astilba","Hosta","Japonska anemona","Bršljanasta ciklama","Vrtna krizantema","Teloh"]}}/*KONEC*/;
const SLOJ = [['canopy', 'Visoka drevesa'], ['low', 'Nizka drevesa in dušikovci'], ['shrub', 'Grmovnice'], ['hedge', 'Živa meja'], ['herb', 'Začimbnice'], ['guild', 'Gilde pod drevesi'], ['flower', 'Rože'], ['grass', 'Trave'], ['cover', 'Pokrovne rastline']];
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

// ---------------- izris rastlin (vir src/rastline.js, kopijo osveži src/rastline.py) ----------------
const lowP = matchMedia('(pointer:coarse)').matches;
const SPC={'Jablana bobovec':'#d94a3a','Jablana kanadka':'#c9a23a','Jablana carjevič':'#e8784a','Jablana krivopecelj':'#b8402e','Jablana jonatan':'#e0503f','Jablana boskop':'#b48a3c','Hruška tepka':'#a8a13a','Hruška viljamovka':'#d3c24a','Vinogradniška breskev':'#f08a6a','Renkloda':'#8fbf4a','Češnja':'#9e1b32','Češplja':'#5b3f8f','Kutina':'#e6c229','Mušmula':'#8a6a3a','Kovačnik':'#4a6fb0','Sibirska akacija':'#f2d64b','Goumi':'#c96a6a','Črni ribez':'#2e2a40','Rdeči ribez':'#c8283c','Josta':'#5a3050','Kosmulja':'#8db84a','Aronija':'#3a2f5a','Malina':'#d8456b','Leska':'#8a6a3d','Dren':'#c0392b','Šipek':'#e0604a','Črni bezeg':'#3d3550','Rakitovec':'#f39c12','Drobnjak':'#9b7bd4','Melisa':'#9fd36a','Peteršilj':'#3fa34d','Luštrek':'#6b8f3a','Koper':'#c7d65a','Meta (v koritu)':'#4fc79a','Sivka':'#8e7cc3','Žajbelj':'#9aa88a','Timijan':'#b07aa1','Origano':'#a0b05a','Šetraj':'#7f9a6a','Rožmarin':'#5f8a7a','Gabez':'#7d5ba6','Narcise':'#f5d94a','Česen':'#e8e2d0','Bela detelja':'#f0f0f0','Rman':'#e7dcc0','Boraga':'#4a7fd4'};
const KIND={canopy:{n:'Visoka drevesa',H:6.5,R:3.8,yr:14,tr:true},low:{n:'Nizka drevesa in dušikovci',H:4,R:2.3,yr:9,tr:true},shrub:{n:'Grmovnice',H:1.6,R:0.8,yr:4},hedge:{n:'Živa meja',H:2.6,R:1.1,yr:6},herb:{n:'Začimbnice',H:0.45,R:0.5,yr:2},guild:{n:'Gilde pod drevesi',H:0.3,R:0.28,yr:2},flower:{n:'Rože',H:0.5,R:0.3,yr:3},grass:{n:'Trave',H:0.6,R:0.35,yr:3},cover:{n:'Pokrovne rastline',H:0.14,R:0.65,yr:3}};
/*RASTLINE*/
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
/*KONEC RASTLINE*/

// ---------------- letni časi ----------------
// Dan v letu (1–365) določi videz vsake vrste; datumi so okvirni za nižje lege v Sloveniji (≈ 400 m).
// l: [brstenje, poln list], j: [začetek barvanja, golo], b: jesenski barvi, c: [začetek, konec cvetenja, barva cvetov
// za vrste, ki jih generator nariše brez njih], p: [zametek, zrel, obrano ali odpadlo] (čez 365 = ostane čez zimo), z: zimzelena
const RUMENA = ['#e0b93c', '#b98435'], ORANZNA = ['#e08a34', '#b8502c'], RDECA = ['#c8382c', '#8f2a34'], RJAVA = ['#c2a04a', '#8a6a3c'], SLAMA = ['#d9c284', '#b89a5c'];
const REZ = 59;  // konec februarja porežemo suha stebla trajnic in trav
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
  'Sivka': { z: 1, c: [162, 212] }, 'Rožmarin': { z: 1, c: [80, 130] }, 'Timijan': { z: 1, c: [145, 220] },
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
  // rože in trave brez košnje; s: suha stebla ostanejo čez zimo do reza konec februarja
  'Travniška kadulja': { s: 1, l: [75, 115], j: [285, 325], b: RJAVA, c: [128, 200] },
  'Ivanjščica': { s: 1, l: [70, 110], j: [290, 330], b: RJAVA, c: [140, 250] },
  'Njivsko grabljišče': { s: 1, l: [80, 120], j: [285, 325], b: RJAVA, c: [165, 270] },
  'Navadni glavinec': { s: 1, l: [80, 120], j: [285, 325], b: RJAVA, c: [160, 275] },
  'Ameriški slamnik': { s: 1, l: [100, 145], j: [275, 315], b: RJAVA, c: [185, 270] },
  'Orlica': { l: [80, 115], j: [265, 305], b: RUMENA, c: [130, 170] },
  'Pljučnik': { l: [70, 110], j: [290, 330], b: RJAVA, c: [70, 122] },
  'Trobentica': { l: [50, 85], j: [290, 330], b: RJAVA, c: [62, 118] },
  'Gozdna krvomočnica': { l: [85, 120], j: [275, 315], b: ORANZNA, c: [138, 190] },
  'Žafran': { l: [50, 70], j: [120, 145], b: RUMENA, c: [55, 88] },
  'Mali zvonček': { l: [30, 50], j: [110, 135], b: RUMENA, c: [35, 78] },
  'Ovčja bilnica': { z: 1, c: [145, 230] }, 'Gozdna bekica': { z: 1, c: [115, 175] }, 'Gozdni šaš': { z: 1, c: [125, 190] },
  'Migalica': { s: 1, l: [70, 115], j: [250, 300], b: SLAMA, c: [145, 420] },
  'Pokončna stoklasa': { s: 1, l: [70, 115], j: [250, 300], b: SLAMA, c: [145, 420] },
  'Rušnata masnica': { s: 1, l: [65, 110], j: [285, 330], b: SLAMA, c: [170, 420] },
  'Materina dušica': { z: 1, c: [150, 240] }, 'Navadna nokota': { l: [75, 115], j: [295, 335], b: RJAVA, c: [140, 255] },
  'Plazeči skrečnik': { z: 1, c: [112, 162] }, 'Dišeča perla': { l: [80, 115], j: [295, 335], b: RUMENA, c: [122, 160] },
  'Plahtica': { l: [80, 118], j: [290, 330], b: RJAVA, c: [150, 215] }, 'Balkanska krvomočnica': { z: 1, c: [135, 185] },
  // pas ob hiši: okna cvetenja so izbrana tako, da vsak mesec prevladuje vrsta iz CENIK.pas (test_pas.py)
  'Teloh': { z: 1, c: [335, 430] }, 'Spomladanska resa': { z: 1, c: [358, 460] },
  'Nizka rudbekija': { s: 1, l: [90, 135], j: [275, 315], b: RJAVA, c: [205, 255] },
  'Hermelika': { s: 1, l: [80, 130], j: [295, 335], b: RJAVA, c: [238, 280] },
  'Grmičasta astra': { l: [85, 130], j: [305, 335], b: RJAVA, c: [268, 305] },
  'Vrtna krizantema': { l: [85, 135], j: [335, 358], b: RJAVA, c: [300, 340] },
  'Astilba': { s: 1, l: [95, 135], j: [275, 315], b: RJAVA, c: [172, 225] },
  'Hosta': { l: [105, 140], j: [275, 312], b: RUMENA, c: [200, 240] },
  'Japonska anemona': { l: [100, 140], j: [290, 325], b: RJAVA, c: [235, 285] },
  'Bršljanasta ciklama': { z: 1, c: [270, 312] },
  'Boraga': { l: [115, 160], j: [270, 305], b: RJAVA, c: [162, 275] },
};
const ZIMZELENA = /^(smrek|jelk|bor(\s|$)|rdeči bor|črni bor|cipres|pacipres|klek|tis[ae]?(\s|$)|brin|pušpan|bršljan|lovor|bodik|oljk|mahonij|brusnic|zimzelen)/i;
const fenOd = (p) => FEN[p.sp] || FEN[String(p.sp).split(' ')[0]]
  || (ZIMZELENA.test(p.sp) ? { z: 1 } : p.k === 'herb' || p.k === 'guild' ? { l: [85, 130], j: [280, 320], b: RJAVA } : { l: [95, 130], j: [278, 318], b: RUMENA });
const rampa = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));

// stanje vrste na dan d: gostota in velikost listov, svežina, jesen, cvetenje (0/1), plodovi
function stanjeVrste(F, d) {
  const s = { gost: 1, vel: 1, svez: 0, jesen: 0, zima: 0, cvet: F.c && (d >= F.c[0] && d <= F.c[1] || d + 365 <= F.c[1]) ? 1 : 0, plod: 0, plodVel: 1, zrel: 1 };
  if (F.z) s.zima = d < 75 || d > 325 ? 1 : 0;
  else {
    const pom = rampa(d, F.l[0], F.l[1]), jes = rampa(d, F.j[0], F.j[1]);
    s.gost = pom <= 0 ? 0 : (0.35 + 0.65 * pom) * (1 - rampa(jes, 0.35, 1));
    s.vel = 0.35 + 0.65 * pom; s.jesen = jes;
    if (F.s && (jes > 0 || d < REZ)) { s.gost = jes > 0 ? Math.max(0.65, s.gost) : 0.65; s.vel = 1; s.jesen = jes > 0 ? jes : 1; }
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
const IME_MES = ['januar', 'februar', 'marec', 'april', 'maj', 'junij', 'julij', 'avgust', 'september', 'oktober', 'november', 'december'];
const mesecDneva = (d) => new Date(Date.UTC(2025, 0, d)).getUTCMonth();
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
      // in sredino vsakega drugega meseca, ker se v pasu ob hiši vsak mesec zamenja cvetoča vrsta
      for (const ime of ['25. april', '25. oktober', ...IME_MES.map((m) => '15. ' + m)]) {
        const d = danIzBesedila(ime), dnevi = [...el.options].map((o) => danIzBesedila(o.textContent) || 0);
        if (dnevi.some((x) => x && mesecDneva(x) === mesecDneva(d))) continue;
        const dek = (23.44 * Math.sin(2 * Math.PI * (284 + d) / 365)).toFixed(1);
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
  'Travniška kadulja': [2, 0.5, 0.39], 'Ivanjščica': [2, 0.55, 0.39], 'Njivsko grabljišče': [2, 0.7, 0.42], 'Navadni glavinec': [2, 0.6, 0.42],
  'Ameriški slamnik': [3, 0.85, 0.42], 'Orlica': [2, 0.6, 0.36], 'Pljučnik': [2, 0.25, 0.36], 'Trobentica': [2, 0.15, 0.25],
  'Gozdna krvomočnica': [2, 0.5, 0.48], 'Žafran': [2, 0.12, 0.28], 'Mali zvonček': [3, 0.13, 0.25],
  'Narcise': [2, 0.35, 0.22], 'Sivka': [3, 0.5, 0.4], 'Teloh': [3, 0.28, 0.32], 'Spomladanska resa': [3, 0.22, 0.4], 'Nizka rudbekija': [2, 0.6, 0.38],
  'Hermelika': [3, 0.45, 0.36], 'Grmičasta astra': [2, 0.4, 0.38], 'Vrtna krizantema': [2, 0.55, 0.38], 'Astilba': [3, 0.6, 0.38], 'Hosta': [4, 0.45, 0.42],
  'Japonska anemona': [3, 0.75, 0.38], 'Bršljanasta ciklama': [3, 0.13, 0.24],
  'Ovčja bilnica': [2, 0.35, 0.31], 'Migalica': [2, 0.45, 0.34], 'Pokončna stoklasa': [2, 0.75, 0.39],
  'Rušnata masnica': [3, 0.95, 0.59], 'Gozdna bekica': [3, 0.5, 0.50], 'Gozdni šaš': [3, 0.5, 0.50],
  'Materina dušica': [3, 0.08, 0.65], 'Bela detelja': [2, 0.14, 0.65], 'Navadna nokota': [2, 0.16, 0.65], 'Plazeči skrečnik': [3, 0.1, 0.65],
  'Dišeča perla': [3, 0.18, 0.65], 'Plahtica': [3, 0.28, 0.65], 'Balkanska krvomočnica': [3, 0.28, 0.65],
};
const DO_POLNE = { canopy: 25, low: 15, shrub: 6, hedge: 8, herb: 3, guild: 2, flower: 2, grass: 3, cover: 3 };  // za vrste, ki jih ni v tabeli
const SADIKA = { canopy: 1.4, low: 1.2, shrub: 0.4, hedge: 0.5 };                  // višina ob sajenju, m
const LETA = [0, 1, 3, 5, 10, 20, 30], LETO = 10;
const DREVO = (p) => p.k === 'canopy' || p.k === 'low';
const rastKljuc = (p) => RAST[p.sp] ? p.sp : String(p.sp).split(' ')[0];
const rastOd = (p) => p.mere || p.k !== 'guild' && RAST[rastKljuc(p)] || [DO_POLNE[p.k] || 6, KIND[p.k].H, KIND[p.k].R];
const baseH = (p) => rastOd(p)[1];
const baseR = (p) => p.k === 'cover' && p.r || rastOd(p)[2];  // pokrovna rastlina zapolni razmik iz načrta
// delež končne višine v danem letu: hitro na začetku, nato vse počasneje do polne velikosti
function delezRasti(p, leto) {
  if (p.mere) return 1;  // drevesa okolice so že odrasla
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
    const kljuc = dan + '/' + leto + '/' + kljucSkritih();
    if (kljuc === zadnji) return false;
    zadnji = kljuc;
    const vel_ = new Map(), rast = vse.map((p) => { const k = p.sp + p.k; if (!vel_.has(k)) vel_.set(k, velikost(p, leto)); return vel_.get(k); });
    for (const v of vrste.values()) v.s = stanjeVrste(v.F, dan);
    const brez = vse.map(skrita);
    for (const { im, vrsta, n, M, C, N, pi } of sloji) {
      const A = im.instanceMatrix.array, B = im.instanceColor.array, smer = im.geometry.attributes.smer;
      let k = 0;
      for (let i = 0; i < n; i++) {
        if (brez[pi[i]]) continue;
        const p = vse[pi[i]], t = rast[pi[i]], v = poRastlini[pi[i]], s = v.s, h = (i * 0.618034) % 1;  // zlati rez: enakomerno redčenje po krošnji
        let ds = t.s, dv = t.v, cilj = null, w = 0;  // merilo dela: vodoravno, navpično
        if (vrsta === 'list') {
          if (h >= s.gost * t.g) continue;
          ds = dv = s.vel * t.l;
          if (s.jesen > 0) { const q = (i * 0.754878) % 1; cilj = v.b[q < 0.6 ? 0 : 1]; w = rampa(s.jesen * 1.9, q * 0.7, q * 0.7 + 0.3) * 0.92; }
          else if (s.svez > 0) { cilj = svez; w = s.svez * 0.5; }
          else if (s.zima) { cilj = zim; w = 0.4; }
        } else if (vrsta === 'les') { if (/^(tall|roza|trava)$/.test(v.S.f) && s.gost < 0.15) continue; }
        else if (vrsta === 'cvet' || !v.S.frR) { if (!s.cvet || h >= t.r * t.g) continue; ds = dv = t.l; }  // cvetovi zelišč (klasi, glavice) so med plodovi
        else { if (h >= s.plod * t.r * t.g) continue; ds = dv = s.plodVel * 0.8; if (s.zrel < 1) { cilj = zelen; w = (1 - s.zrel) * 0.9; } }
        const a = k * 16, m = i * 16, b = k * 3, c = i * 3;
        for (let j = 0; j < 12; j += 4) { A[a + j] = M[m + j] * ds; A[a + j + 1] = M[m + j + 1] * dv; A[a + j + 2] = M[m + j + 2] * ds; }
        const x = p.p[0], y = p.p[1] + dy, z = p.p[2];  // lega dela se krči proti korenini
        A[a + 12] = x + (M[m + 12] - x) * t.s; A[a + 13] = y + (M[m + 13] - y) * t.v; A[a + 14] = z + (M[m + 14] - z) * t.s; A[a + 15] = 1;
        if (cilj) { B[b] = C[c] + (cilj.r - C[c]) * w; B[b + 1] = C[c + 1] + (cilj.g - C[c + 1]) * w; B[b + 2] = C[c + 2] + (cilj.b - C[c + 2]) * w; }
        else { B[b] = C[c]; B[b + 1] = C[c + 1]; B[b + 2] = C[c + 2]; }
        if (N) for (let j = 0; j < 3; j++) smer.array[b + j] = N[c + j];
        k++;
      }
      if (N) smer.needsUpdate = true;
      im.count = k; im.visible = k > 0;
      im.instanceMatrix.needsUpdate = im.instanceColor.needsUpdate = true;
    }
    return true;
  };
}
// sadno drevje in grmi v generatorju nimajo cvetov: dodamo jih na lege dela listov
function dodajCvetenje(vse) {
  const v = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  const F = vse.map((p) => { const f = fenOd(p), S = specOf(p); return !S.fl && f.c && f.c[2] ? { barva: new THREE.Color(f.c[2]), r: S.f === 'tree' ? 0.21 : 0.12 } : null; });
  for (const k in PARTS.leaf) PARTS.leaf[k].forEach((x, i) => {
    const f = F[x.pi];
    if (!f || (i * 0.569840) % 1 > 0.55) return;
    x.m.decompose(v, q, s);
    v.addScaledVector(x.s, f.r * 0.3);  // pred listje
    PARTS.flower.grozd.push({ pi: x.pi, m: new THREE.Matrix4().compose(v, q, s.setScalar(f.r * (0.8 + (i % 5) * 0.1))), c: f.barva, f: 1, s: x.s });
  });
}

// zgradi vse rastline v skupino vrt; vrne nevidne krošnje za klik in funkcijo za menjavo dneva v letu in leta rasti
function zgradiRastline(vrt, vse, dy) {
  // v pasu ob hiši je sadik na mesto več, zato je cvetenje gostejše
  vse.forEach((p, pi) => {
    p.pi = pi;
    p.j = { s: 0.82 + rnd() * 0.36, h: 0.85 + rnd() * 0.3, ry: rnd() * 6.283, tx: (rnd() - 0.5) * 0.1, tz: (rnd() - 0.5) * 0.1 };
    const S0 = p.pas && SPEC[p.sp + ' (pas)'] || specOf(p), S = p.pas ? { ...S0, flN: Math.max(14, S0.flN * 1.8), flR: (S0.flR || 0) * 1.35 } : S0, H = baseH(p) * p.j.h, R = baseR(p) * p.j.s;
    if (S.f == 'tree') genTree(pi, p, S, H, R); else if (S.f == 'shrub') genShrub(pi, p, S, H, R); else genHerb(pi, p, S, H, R);
  });
  dodajCvetenje(vse);
  // končne lege: rastlina na terenu, zasukana, v polni velikosti (leto rasti upošteva letniCas)
  const _qn = new THREE.Quaternion();
  const G = vse.map((p) => {
    const J = p.j;
    _e.set(J.tx, J.ry, J.tz); _q.setFromEuler(_e);
    if (p.k === 'cover' && p.n) _q.setFromAxisAngle(_up, J.ry).premultiply(_qn.setFromUnitVectors(_up, _v.set(-p.n[0], 1, -p.n[1]).normalize()));  // preproga leži po pobočju
    return new THREE.Matrix4().compose(new THREE.Vector3(p.p[0], p.p[1] + dy, p.p[2]), _q, new THREE.Vector3(1, 1, 1));
  });
  const W = new THREE.Matrix4();
  const sloji = [], tla = podlaga(vse.filter((p) => CVETJE.has(p.k)), vse.filter((p) => !CVETJE.has(p.k)));
  if (tla) vrt.add(tla.im);
  const _n = new THREE.Vector3();
  for (const [vrsta, geo, mat, L, senca, prejme] of plastiRastlin()) {
    const im = new THREE.InstancedMesh(geo, mat, L.length);
    const M = new Float32Array(L.length * 16), C = new Float32Array(L.length * 3), pi = new Uint32Array(L.length);
    const N = L[0].s ? new Float32Array(L.length * 3) : null;  // smer krošnje za osvetlitev listja
    L.forEach((x, i) => {
      W.multiplyMatrices(G[x.pi], x.m).toArray(M, i * 16); x.c.toArray(C, i * 3); pi[i] = x.pi;
      if (N) { const l = x.s.length(); _n.copy(x.s).transformDirection(G[x.pi]).multiplyScalar(l).toArray(N, i * 3); }
    });
    im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3);
    if (N) geo.setAttribute('smer', new THREE.InstancedBufferAttribute(new Float32Array(L.length * 3), 3));
    sloji.push({ im, vrsta, n: L.length, M, C, N, pi });
    L.length = 0;  // vmesnih objektov ne potrebujemo več
    im.castShadow = senca; im.receiveShadow = prejme; im.frustumCulled = false;
    mat.clippingPlanes = [];
    vrt.add(im);
  }
  // nevidne krošnje za klik na rastlino
  const klik = [], naVelikost = [], hitGeo = new THREE.IcosahedronGeometry(1, 0), M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
  for (const k of Object.keys(KIND)) {
    const L = vse.filter((p) => p.k === k);
    if (!L.length) continue;
    const cm = new THREE.InstancedMesh(hitGeo, new THREE.MeshBasicMaterial({ visible: false }), L.length);
    naVelikost.push((leto) => {
      L.forEach((p, n) => { if (skrita(p)) { cm.setMatrixAt(n, M.compose(v.set(p.p[0], p.p[1] + dy, p.p[2]), q, s.setScalar(1e-4))); return; } const g = velikost(p, leto), H = baseH(p) * g.v * p.j.h, R = baseR(p) * g.s * p.j.s; M.compose(v.set(p.p[0], p.p[1] + dy + H * 0.55, p.p[2]), q, s.set(R, H * 0.6, R)); cm.setMatrixAt(n, M); });
      cm.instanceMatrix.needsUpdate = true; cm.computeBoundingSphere();
    });
    cm.userData.rastline = L;
    vrt.add(cm);
    klik.push(cm);
  }
  const casi = letniCas(vse, sloji, dy);
  let prej = null;
  return { klik, naCas: (dan, leto) => { const kl = leto + '/' + kljucSkritih(); if (kl !== prej) { prej = kl; for (const f of naVelikost) f(leto); if (tla) tla.nastavi(leto, (p) => !skrita(p), dy); } return casi(dan, leto); } };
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

// Drevesa okolice, ki jih stran objekta nariše kot deblo in nekaj oglatih krogel, nadomestimo s pravimi krošnjami
// na istem mestu in enake velikosti. Skupine dreves ostanejo v prizoru (prazne), da jih stran lahko skriva;
// nova drevesa so otrok prve skupine, zato se skrijejo z njo. Vrne funkcijo za menjavo dneva v letu.
function okolica(scene, vrt) {
  const S = scene.children.filter((g) => g !== vrt && g.isGroup && g.children.length >= 2 && g.children.length <= 8 && g.children.every((o) => o.isMesh && !o.isInstancedMesh)
    && g.children.some((o) => /^CylinderG/.test(o.geometry.type)) && g.children.some((o) => /^(Icosahedron|Dodecahedron|Sphere)G/.test(o.geometry.type))
    && g.children.every((o) => /^(Cylinder|Icosahedron|Dodecahedron|Sphere)G/.test(o.geometry.type)));
  if (!S.length) return () => false;
  const b = new THREE.Box3(), v = new THREE.Vector3();
  const vse = S.map((g, i) => {
    b.setFromObject(g).getSize(v);
    return { k: 'okolica', sp: 'Okolica ' + (1 + (i * 7) % 3), p: [g.position.x, b.min.y, g.position.z], mere: [1, v.y, Math.max(v.x, v.z) / 2] };
  }).filter((p, i) => { const [, H, R] = p.mere, ok = H > 1.5 && H < 40 && R < 15; if (!ok) S[i] = null; return ok; });
  const D = S.filter(Boolean);
  if (!D.length) return () => false;
  const G = new THREE.Group();
  G.name = 'okolica';
  const { naCas } = zgradiRastline(G, vse, 0);
  for (const g of D) for (const o of [...g.children]) { g.remove(o); o.geometry.dispose(); }
  scene.add(G); scene.updateMatrixWorld(true); D[0].attach(G);
  return (dan) => naCas(dan, LETO);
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

// Najnižja in najvišja ploskev pod točko (x, z), kot navpičen žarek od zgoraj. Raycaster ob vsakem žarku pregleda vse
// trikotnike terena; pas rož in cvetje jih potrebujejo na tisoče, zato je telefon ob odprtju zmrznil. Tu trikotnike
// enkrat razdelimo v mrežo 1 m in pregledamo le tiste v celici. Mreža nastane ob prvi rabi, sprosti() jo pozabi.
function stolpci(mreze) {
  let T = null, celice, veliki;
  const kljuc = (i, j) => i * 65536 + j;
  const pripravi = () => {
    T = []; celice = new Map(); veliki = [];
    const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
    for (const o of mreze) {
      const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, zrcalno = o.matrixWorld.determinant() < 0 ? -1 : 1;
      if (!P || !o.material) continue;
      const kosi = Array.isArray(o.material) ? g.groups.map((k) => [k.start, k.count, o.material[k.materialIndex]]) : [[0, n, o.material]];
      for (const [zac, kolik, mat] of kosi) {
        if (!mat) continue;
        const od = Math.max(zac, g.drawRange.start), do_ = Math.min(n, zac + kolik, g.drawRange.start + g.drawRange.count);
        for (let k = od; k + 2 < do_; k += 3) {
          A.fromBufferAttribute(P, I ? I.getX(k) : k).applyMatrix4(o.matrixWorld);
          B.fromBufferAttribute(P, I ? I.getX(k + 1) : k + 1).applyMatrix4(o.matrixWorld);
          C.fromBufferAttribute(P, I ? I.getX(k + 2) : k + 2).applyMatrix4(o.matrixWorld);
          const D = (B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z);  // navzgor obrnjena ploskev ima D < 0
          if (!(Math.abs(D) > 1e-9)) continue;  // navpična
          if (mat.side !== THREE.DoubleSide && (D * zrcalno < 0) !== (mat.side === THREE.FrontSide)) continue;
          const t = T.length;
          T.push(A.x, A.y, A.z, (B.x - A.x) / D, (B.z - A.z) / D, (C.x - A.x) / D, (C.z - A.z) / D, B.y - A.y, C.y - A.y);
          const i0 = Math.floor(Math.min(A.x, B.x, C.x)), i1 = Math.floor(Math.max(A.x, B.x, C.x)), j0 = Math.floor(Math.min(A.z, B.z, C.z)), j1 = Math.floor(Math.max(A.z, B.z, C.z));
          if ((i1 - i0 + 1) * (j1 - j0 + 1) > 256) { veliki.push(t); continue; }
          for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const q = kljuc(i, j), L = celice.get(q); if (L) L.push(t); else celice.set(q, [t]); }
        }
      }
    }
  };
  const isci = (x, z, smer) => {
    if (!T) pripravi();
    let naj = null;
    for (const L of [celice.get(kljuc(Math.floor(x), Math.floor(z))), veliki]) if (L) for (const t of L) {
      const dx = x - T[t], dz = z - T[t + 2], u = dx * T[t + 6] - T[t + 5] * dz, w = T[t + 3] * dz - dx * T[t + 4];
      if (u < -1e-7 || w < -1e-7 || u + w > 1 + 1e-7) continue;
      const y = T[t + 1] + u * T[t + 7] + w * T[t + 8];
      if (y <= 2000 && (naj === null || (y - naj) * smer > 0)) naj = y;
    }
    return naj;
  };
  return { najnizja: (x, z) => isci(x, z, -1), najvisja: (x, z) => isci(x, z, 1), sprosti: () => { T = celice = veliki = null; } };
}

// Na telefonu senc ne rišemo znova ob vsakem premiku kamere (to podvoji delo grafične kartice), ampak le, ko se prizor
// lahko spremeni: ob kliku, drsniku, sporočilu ali premiku sonca, in še malo za tem zaradi vrat, ki se odpirajo.
function varcneSence(renderer, scene) {
  if (!lowP || !renderer.shadowMap.enabled) return;
  const luci = []; scene.traverse((o) => { if (o.isLight && o.castShadow) luci.push(o); });
  let do_ = performance.now() + 3000, prej = '';
  for (const t of ['click', 'input', 'change', 'keydown', 'message']) addEventListener(t, () => { do_ = performance.now() + 1500; }, { capture: true, passive: true });
  const osnova = scene.onBeforeRender;
  scene.onBeforeRender = function () {
    const zdaj = luci.map((l) => l.position.toArray() + '/' + (l.target ? l.target.position.toArray() : '') + l.visible).join();
    renderer.shadowMap.autoUpdate = !!window.__NG_USTAVI || performance.now() < do_ || zdaj !== prej;  // __NG_USTAVI: izvoz slik
    prej = zdaj;
    return osnova.apply(this, arguments);
  };
}

// Načrt vrta pozna le zazidljivi del ali okvirno mesto hiše, ne pa njene prave lege in terase (ta lahko sega tudi čez
// zazidljivi del), zato izpustimo rastline, ki bi stale v objektu, na terasi ali poti. Teren in druge velike ploskve ne štejejo, drevesa okolice tudi ne.
function brezObjekta(scene, plan, tla) {
  const drevo = (o) => { for (let g = o.parent; g && g !== scene; g = g.parent) if (g.children.length <= 8 && (g.children.some((x) => x.geometry && /^(Icosahedron|Dodecahedron)G/.test(x.geometry.type))
    || g.children.length > 1 && g.children.every((x) => x.geometry && /^(Cylinder|Sphere|Cone)G/.test(x.geometry.type)))) return true; return false; };
  const b = new THREE.Box3(), v = new THREE.Vector3(), trdno = [], okvirji = [];
  scene.updateMatrixWorld(true);
  scene.traverseVisible((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position || drevo(o)) return;
    b.setFromObject(o).getSize(v);
    if (Math.max(v.x, v.z) <= 25) { trdno.push(o); okvirji.push([b.min.x, b.max.x, b.min.z, b.max.z]); }
  });
  const vrh = stolpci(trdno);
  const dovoz = window.__dovoz;  // pot za avto (gradnik pripraviDovoz) je v nivoju terena, zato je žarek ne zazna
  const zaseda = (x, z) => {
    if (dovoz && dovoz.os.some((p) => Math.hypot(p[0] - x, p[1] - z) < dovoz.w / 2)) return true;
    if (!okvirji.some(([a, b_, c, d]) => x >= a && x <= b_ && z >= c && z <= d)) return false;  // žarek le, kjer kaj stoji
    const nad = vrh.najvisja(x, z);
    if (nad == null) return false;
    const y = tla(x, z);
    return y != null && nad > y + 0.12;
  };
  const ODMIK = { canopy: 2, low: 1.5, shrub: 0.8, hedge: 0.8, herb: 0.4, flower: 1, grass: 1, cover: 1 };  // 1 m: pred vrati ostane prehod
  scene.userData.ngZaseda = zaseda;
  scene.userData.ngSprosti = vrh.sprosti;
  const prosto = (k, x, z) => { const r = ODMIK[k] || 0.3; return ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].some(([a, c]) => zaseda(x + a, z + c)); };
  const plants = plan.plants.filter((p) => prosto(p.k, p.p[0], p.p[2]));
  // če bi odpadla večina, prizora nismo prav prepoznali: raje pokažemo cel načrt
  if (plants.length < plan.plants.length * 0.4) return plan;
  const count = {};
  for (const k of ['canopy', 'low', 'shrub', 'hedge', 'herb', ...CVETJE]) count[k] = plants.filter((p) => p.k === k).length;
  return { ...plan, plants, guild: (plan.guild || []).filter((g) => prosto('guild', g[1], g[3])), stats: { ...plan.stats, count } };
}

// ---------------- pas rož ob hiši ----------------
// Vsak mesec prevladuje ena vrsta (CENIK.pas, posebej za sonce in senco), druge jo dopolnjujejo: čebulice stojijo med trajnicami,
// ki jeseni in poleti prekrijejo njihovo listje, zimzelene ostanejo čez zimo. Višje so ob steni, nižje spredaj.
/*PAS*/
const PAS_ODMIK = 0.45, PAS_NAJVEC = 340, PAS_SKUPINA = 1.25;
const PAS_CEBULICE = ['Mali zvonček', 'Žafran', 'Narcise'];
const PAS_VISOKE = ['Ameriški slamnik', 'Nizka rudbekija', 'Vrtna krizantema', 'Travniška kadulja', 'Sivka', 'Japonska anemona', 'Astilba', 'Orlica'];
// deleži: kadar cvetenje dveh vrst sovpade, jih ima vodilna v mesecu več
const PAS_DELEZ = {
  sonce: { 'Spomladanska resa': 6, 'Mali zvonček': 10, 'Žafran': 11, 'Narcise': 8, 'Travniška kadulja': 5, 'Sivka': 6, 'Ameriški slamnik': 7, 'Nizka rudbekija': 8, 'Hermelika': 8, 'Grmičasta astra': 6, 'Vrtna krizantema': 6, 'Teloh': 4 },
  senca: { 'Teloh': 6, 'Mali zvonček': 8, 'Trobentica': 9, 'Narcise': 10, 'Orlica': 5, 'Gozdna krvomočnica': 6, 'Astilba': 6, 'Hosta': 6, 'Japonska anemona': 6, 'Bršljanasta ciklama': 7, 'Vrtna krizantema': 6 },
};
// mreza: {x0, z0, d, nx, nz, v: Uint8Array zasedenih celic}; prosto(x, z): ali tja sme rastlina; brez: vrste, ki jih stranka ne želi
function razporediPas(mreza, sirina, prosto, brez) {
  const { x0, z0, d, nx, nz, v } = mreza, je = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && v[j * nx + i] === 1, rob = [];
  let cx = 0, cz = 0, n = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (je(i, j)) {
    cx += i; cz += j; n++;
    if (!je(i - 1, j) || !je(i + 1, j) || !je(i, j - 1) || !je(i, j + 1)) rob.push([x0 + (i + 0.5) * d, z0 + (j + 0.5) * d]);
  }
  if (!n) return [];
  cx = x0 + (cx / n + 0.5) * d; cz = z0 + (cz / n + 0.5) * d;
  const vHisi = (x, z) => je(Math.floor((x - x0) / d), Math.floor((z - z0) / d));
  const doHise = (x, z) => { let m = 1e9; for (const r of rob) m = Math.min(m, (r[0] - x) ** 2 + (r[1] - z) ** 2); return Math.sqrt(m); };
  // senca: v 4 m proti jugu (z narašča) stoji hiša
  const senca = (x, z) => { for (let k = 0.5; k <= 4; k += 0.5) if (vHisi(x, z + k)) return true; return false; };
  const h = (i, j, s) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); };
  const tocke = (r) => {
    const T = [], X = x0 - sirina - 1, Z = z0 - sirina - 1, I = Math.ceil((nx * d + 2 * sirina + 2) / r) + 1, J = Math.ceil((nz * d + 2 * sirina + 2) / (r * 0.866)) + 1;
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
      const x = X + (i + (j % 2) / 2 + (h(i, j, 1) - 0.5) * 0.3) * r, z = Z + (j * 0.866 + (h(i, j, 2) - 0.5) * 0.3) * r;
      if (vHisi(x, z)) continue;
      const u = doHise(x, z);
      if (u >= PAS_ODMIK && u <= PAS_ODMIK + sirina && prosto(x, z)) T.push({ x, z, u });
    }
    return T;
  };
  let r = 0.62, T = tocke(r);
  if (T.length > PAS_NAJVEC) { r = Math.min(1, r * Math.sqrt(T.length / PAS_NAJVEC)); T = tocke(r); }
  // skupine: ista vrsta stoji skupaj, vrstijo pa se okoli hiše, zato mesec cveti z vseh strani
  const skupine = new Map();
  for (const t of T) {
    const a = Math.floor(t.x / PAS_SKUPINA), b = Math.floor(t.z / PAS_SKUPINA);
    let naj = 1e9, kl = '';
    for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) {
      const e = Math.hypot((i + h(i, j, 3)) * PAS_SKUPINA - t.x, (j + h(i, j, 4)) * PAS_SKUPINA - t.z);
      if (e < naj) { naj = e; kl = i + '/' + j; }
    }
    t.s = senca(t.x, t.z) ? 'senca' : 'sonce'; kl += t.s;
    if (!skupine.has(kl)) skupine.set(kl, []);
    skupine.get(kl).push(t);
  }
  const S = [...skupine.values()].map((L) => ({ L, s: L[0].s, u: L.reduce((a, t) => a + t.u, 0) / L.length, k: Math.atan2(L[0].z - cz, L[0].x - cx) })).sort((a, b) => a.k - b.k);
  const izid = [], stej = { sonce: {}, senca: {} };
  const izberi = (s, vrste, koliko, visoko) => {
    let naj = null, ocena = 1e9;
    for (const sp of vrste) {
      const o = ((stej[s][sp] || 0) + koliko / 2) / PAS_DELEZ[s][sp] * (visoko === undefined || PAS_VISOKE.includes(sp) === visoko ? 1 : 1.5);
      if (o < ocena) { ocena = o; naj = sp; }
    }
    if (naj) stej[s][naj] = (stej[s][naj] || 0) + koliko;
    return naj;
  };
  const vrsteZa = (s, ceb) => Object.keys(PAS_DELEZ[s]).filter((sp) => PAS_CEBULICE.includes(sp) === ceb && !brez.has(sp));
  const delezCebulic = (s) => { const v = (c) => vrsteZa(s, c).reduce((a, sp) => a + PAS_DELEZ[s][sp], 0); return v(false) ? v(true) / v(false) : 1; };
  const D = { sonce: delezCebulic('sonce'), senca: delezCebulic('senca') }, dolg = { sonce: 0, senca: 0 };
  for (const g of S) {
    const sp = izberi(g.s, vrsteZa(g.s, false), g.L.length, g.u < PAS_ODMIK + sirina * 0.5);
    if (sp) for (const t of g.L) izid.push({ sp, x: t.x, z: t.z, s: g.s, r });
    // čebulice med trajnicami iste skupine
    dolg[g.s] += g.L.length * D[g.s];
    const k = Math.min(g.L.length, Math.round(dolg[g.s])), cb = k > 0 && izberi(g.s, vrsteZa(g.s, true), k);
    if (!cb) continue;
    dolg[g.s] -= k;
    for (const t of g.L.slice(0, k)) {
      const x = t.x + r * 0.5, z = t.z + r * 0.29;
      izid.push(!vHisi(x, z) && doHise(x, z) >= PAS_ODMIK && prosto(x, z) ? { sp: cb, x, z, s: g.s, r } : { sp: cb, x: t.x + r * 0.12, z: t.z + r * 0.12, s: g.s, r });
    }
  }
  // na majhnih površinah skupine niso enako velike: presežek vrste, ki bi prehitela vodilno v mesecu, zamenjamo z vodilno
  for (const s of ['sonce', 'senca']) {
    const L = izid.filter((p) => p.s === s);
    for (let krog = 0, mirno = false; krog < 40 && !mirno; krog++) {
      mirno = true;
      for (let m = 0; m < 12; m++) {
        const vodja = CENIK.pas[s][m], st = brez.has(vodja) ? [] : cvetoce(L, m), V = (st.find((x) => x[0] === vodja) || [0, 0])[1];
        const visek = st.find((x) => x[0] !== vodja && x[1] >= V && x[1] > 1);
        if (!visek) continue;
        for (let i = L.length - 1, k = Math.floor((visek[1] - V) / 2) + 1; i >= 0 && k > 0; i--) if (L[i].sp === visek[0]) { L[i].sp = vodja; k--; }
        mirno = false;
      }
    }
  }
  return izid;
}
// vrste, ki cvetijo sredi meseca m (0–11), s številom rastlin, od najpogostejše
function cvetoce(rastline, m) {
  const d = Math.round((Date.UTC(2025, m, 15) - Date.UTC(2025, 0, 0)) / 864e5), st = new Map();
  for (const p of rastline) { const F = FEN[p.sp]; if (F && F.c && (d >= F.c[0] && d <= F.c[1] || d + 365 <= F.c[1])) st.set(p.sp, (st.get(p.sp) || 0) + 1); }
  return [...st].sort((a, b) => b[1] - a[1]);
}
const prevladuje = (rastline, m) => (cvetoce(rastline, m)[0] || [''])[0];
/*KONEC PAS*/

// objekt je skupina prizora z največ opreme in vratnih kril (enako lokalno/preverba.js)
function skupinaHise(scene) {
  const n = new Map();
  scene.traverse((o) => {
    if (!o.userData.furn && !o.userData.door) return;
    let v = o; while (v.parent && v.parent !== scene) v = v.parent;
    n.set(v, (n.get(v) || 0) + 1);
  });
  return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0];
}
// Tloris hiše s teraso in napuščem iz trikotnikov mrež, dostopi do zunanjih vrat, nato rastline okoli njega.
function dodajPas(scene, plan, ray, tla) {
  if (plan.pas === null) return null;  // na plošči »Vrt« je izklopljen; starejši načrti (undefined) ga dobijo
  const meje = plan.pas ? plan.pas.meje : plan.obmocje && !plan.vrt ? [plan.obmocje] : [], sirina = plan.pas && plan.pas.m || 3;
  const hisa = skupinaHise(scene);
  if (!hisa || !meje.length) return null;
  const vrata = [], mreze = [], b = new THREE.Box3(), d = 0.25, tr = [];
  hisa.updateMatrixWorld(true);
  hisa.traverseVisible((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position) return;
    for (let p = o; p && p !== hisa; p = p.parent) if (p.userData.furn) return;
    if (o.userData.door) { vrata.push(o); return; }
    mreze.push(o); b.expandByObject(o);
  });
  if (b.isEmpty() || Math.max(b.max.x - b.min.x, b.max.z - b.min.z) > 60) return null;
  const x0 = b.min.x - d, z0 = b.min.z - d, nx = Math.ceil((b.max.x - x0) / d) + 1, nz = Math.ceil((b.max.z - z0) / d) + 1, vrh = new Float32Array(nx * nz).fill(-1e9);
  const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3();
  for (const o of mreze) {
    const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, t = (k) => I ? I.getX(k) : k;
    for (let k = 0; k + 2 < n; k += 3) {
      A.fromBufferAttribute(P, t(k)).applyMatrix4(o.matrixWorld); B.fromBufferAttribute(P, t(k + 1)).applyMatrix4(o.matrixWorld); C.fromBufferAttribute(P, t(k + 2)).applyMatrix4(o.matrixWorld);
      const D = (B.x - A.x) * (C.z - A.z) - (C.x - A.x) * (B.z - A.z), y = Math.max(A.y, B.y, C.y);
      if (Math.abs(D) < 1e-6) continue;  // navpična ploskev, njen tloris pokrije streha ali vrh stene
      const i0 = Math.floor((Math.min(A.x, B.x, C.x) - x0) / d), i1 = Math.floor((Math.max(A.x, B.x, C.x) - x0) / d), j0 = Math.floor((Math.min(A.z, B.z, C.z) - z0) / d), j1 = Math.floor((Math.max(A.z, B.z, C.z) - z0) / d);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const c = j * nx + i; if (y <= vrh[c]) continue;
        const x = x0 + (i + 0.5) * d, z = z0 + (j + 0.5) * d, u = ((x - A.x) * (C.z - A.z) - (C.x - A.x) * (z - A.z)) / D, w = ((B.x - A.x) * (z - A.z) - (x - A.x) * (B.z - A.z)) / D;
        if (u >= -0.01 && w >= -0.01 && u + w <= 1.01) vrh[c] = y;
      }
    }
  }
  // temelji in deli pod zemljo ne štejejo; višina terena na 1 m natančno
  const vis = new Map(), teren = (x, z) => { const X = Math.round(x), Z = Math.round(z), k = X + '/' + Z; if (!vis.has(k)) vis.set(k, tla(X, Z)); return vis.get(k); };
  const v = new Uint8Array(nx * nz);
  let m2 = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const y = vrh[j * nx + i]; if (y < -1e8) continue;
    const t = teren(x0 + (i + 0.5) * d, z0 + (j + 0.5) * d);
    if (t == null || y > t + 0.1) { v[j * nx + i] = 1; m2 += d * d; }
  }
  if (m2 < 12) return null;
  const M = { x0, z0, d, nx, nz, v }, vHisi = (x, z) => { const i = Math.floor((x - x0) / d), j = Math.floor((z - z0) / d); return i >= 0 && j >= 0 && i < nx && j < nz && v[j * nx + i] === 1; };
  // zunanja vrata: od krila navzven do roba tlorisa ni stene; tam ostane prehod čez ves pas
  const krila = new Map(), prehodi = [];
  for (const o of vrata) { const k = o.parent === hisa ? o : o.parent; if (!krila.has(k)) krila.set(k, new THREE.Box3()); krila.get(k).expandByObject(o); }
  for (const k of krila.values()) {
    const s = k.getCenter(new THREE.Vector3()), v3 = k.getSize(new THREE.Vector3()), y = teren(s.x, s.z);
    if (v3.y < 1.6 || y != null && k.min.y > y + 2) continue;  // omarice in vrata v nadstropju
    // smer čez vrata v oseh hiše
    const naklon = Math.atan2(hisa.matrixWorld.elements[8], hisa.matrixWorld.elements[10]), sir = Math.max(v3.x, v3.z);
    for (let q = 0; q < 4; q++) {
      const a = naklon + q * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a);
      if (Math.abs(dx) * v3.x + Math.abs(dz) * v3.z > Math.abs(dz) * v3.x + Math.abs(dx) * v3.z + 0.05) continue;  // vzdolž krila
      let l = 0.3; while (l < 8 && vHisi(s.x + dx * l, s.z + dz * l)) l += d;
      if (l >= 8) continue;
      ray.set(new THREE.Vector3(s.x + dx * 0.2, k.min.y + 1, s.z + dz * 0.2), new THREE.Vector3(dx, 0, dz));
      if (ray.intersectObjects(mreze, false).some((h) => h.distance < l)) continue;
      prehodi.push([s.x, s.z, dx, dz, l + sirina + PAS_ODMIK + 0.5, Math.max(0.7, Math.min(sir, 6) / 2 + 0.15)]);
    }
  }
  const vPoligonu = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xa, za] = P[i], [xb, zb] = P[j]; if ((za > z) !== (zb > z) && x < (xb - xa) * (z - za) / (zb - za) + xa) c = !c; } return c; };
  const ostane = (p) => !CVETJE.has(p.k), OD = { canopy: 0.7, low: 0.7, shrub: 0.95, hedge: 1, herb: 0.75 }, rob = razdaljaDoHise(M);
  // v pasu so le nizke rastline: drevesa in grmi načrta, ki bi stali v njem, odpadejo, prav tako rože in trave vrta
  const vPasu = (x, z, m) => rob(x, z) < sirina + PAS_ODMIK + m;
  const stare = plan.plants.filter((p) => p.k === 'hedge' || p.k === 'herb' || !vPasu(p.p[0], p.p[2], ostane(p) ? 0 : 0.35)), guild = (plan.guild || []).filter((g) => !vPasu(g[1], g[3], 0.2));
  const blizu = stare.filter((p) => ostane(p) && vPasu(p.p[0], p.p[2], 1.5)), poti = (plan.paths || []).flatMap((t) => t.p.map((q) => [q[0], q[2], t.w / 2 + 0.3]));
  if (plan.igrisce) poti.push([plan.igrisce.p[0], plan.igrisce.p[2], plan.igrisce.r + 0.3]);
  const zaseda = scene.userData.ngZaseda;
  const prosto = (x, z) => meje.some((P) => vPoligonu(P, x, z)) && !blizu.some((p) => Math.hypot(p.p[0] - x, p.p[2] - z) < OD[p.k]) && !poti.some((q) => Math.hypot(q[0] - x, q[1] - z) < q[2])
    && !prehodi.some(([X, Z, dx, dz, l, w]) => { const a = (x - X) * dx + (z - Z) * dz; return a > 0 && a < l && Math.abs((x - X) * dz - (z - Z) * dx) < w; })
    && ![[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].some(([a, c]) => zaseda(x + a, z + c));
  const brez = new Set([...(plan.pas && plan.pas.brez || []), ...(plan.skrito || []).filter((x) => x.startsWith('flower/')).map((x) => x.slice(7))]);
  const nove = razporediPas(M, sirina, prosto, brez).map((q) => {
    const y = tla(q.x, q.z), n = (a, c) => { const t = tla(q.x + a, q.z + c); return t == null || Math.abs(t - y) > 0.6 ? 0 : t - y; };
    return y == null ? null : { k: 'flower', sp: q.sp, p: [q.x, y, q.z], n: [2 * n(0.5, 0), 2 * n(0, 0.5)], r: q.r * 0.62, pas: q.s };
  }).filter(Boolean);
  if (!nove.length) return null;
  const plants = [...stare, ...nove], count = {};
  for (const k of ['canopy', 'low', 'shrub', 'hedge', 'herb', ...CVETJE]) count[k] = plants.filter((p) => p.k === k).length;
  return { plan: { ...plan, plants, guild, stats: { ...plan.stats, count } } };
}
// razdalja do tlorisa hiše (0 v njem)
function razdaljaDoHise({ x0, z0, d, nx, nz, v }) {
  const R = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (v[j * nx + i] && !(i && j && i < nx - 1 && j < nz - 1 && v[j * nx + i - 1] && v[j * nx + i + 1] && v[(j - 1) * nx + i] && v[(j + 1) * nx + i])) R.push([x0 + (i + 0.5) * d, z0 + (j + 0.5) * d]);
  return (x, z) => { const i = Math.floor((x - x0) / d), j = Math.floor((z - z0) / d); if (i >= 0 && j >= 0 && i < nx && j < nz && v[j * nx + i]) return 0; let m = 1e9; for (const q of R) m = Math.min(m, (q[0] - x) ** 2 + (q[1] - z) ** 2); return Math.sqrt(m); };
}

const KOSENO = '#93b45a';  // pokošena trata: poti in igrišče

function dodaj(renderer, scene, camera) {
  // mreže prizora (teren, objekt, sosedje) za uskladitev višine
  const mreze = [];
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.visible && o.geometry) mreze.push(o); });
  const ray = new THREE.Raycaster();
  scene.updateMatrixWorld(true);
  const teren = stolpci(mreze), tla = teren.najnizja;  // najnižja ploskev = teren
  plan = brezObjekta(scene, plan, tla);
  let pas = null;
  try { pas = dodajPas(scene, plan, ray, tla); } catch (e) { console.warn('pas ob hiši', e); }
  if (pas) plan = pas.plan;
  const imaCvetje = plan.plants.some((p) => CVETJE.has(p.k));
  // konfigurator in izvoz dobita rastline, kakor so res v prizoru
  if (parent !== window) parent.postMessage({ ng: 'vrtPrizora', plants: plan.plants.map((p) => ({ k: p.k, sp: p.sp })), guild: (plan.guild || []).map((g) => [g[0]]) }, '*');
  const drevje = plan.plants.filter((p) => p.k === 'canopy' || p.k === 'low'), vz = (drevje.length ? drevje : plan.plants).slice(0, 15);
  const razlike = vz.filter((p) => !p.pas).map((p) => { const y = tla(p.p[0], p.p[2]); return y == null ? null : y - p.p[1]; }).filter((v) => v != null).sort((a, b) => a - b);
  const dy = razlike.length ? razlike[Math.floor(razlike.length / 2)] : 0;

  for (const p of plan.plants) if (p.pas) p.p[1] -= dy;  // ti že stojijo na terenu prizora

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
  const leGozd = [];  // skrije jih že gumb »Gozdni vrt«, čeprav rože ostanejo
  const prikazi = () => { const da = vidno.gozd || imaCvetje && vidno.cvetje; vrt.visible = da; for (const o of leGozd) o.visible = vidno.gozd; for (const [o, st] of vinograd) { if (da) o.removeFromParent(); else if (st && !o.parent) st.add(o); } };
  prikazi();
  let okol = () => false;
  try { okol = okolica(scene, vrt); okol(danIzbirnika(obdobje)); } catch (e) { console.warn('drevesa okolice', e); }
  // jarki po plastnicah
  const a = [];
  for (const s of plan.swales || []) for (const [A, B] of s.s) a.push(A[0], A[1] + dy, A[2], B[0], B[1] + dy, B[2]);
  if (a.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    vrt.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2a7fd4' })));
    leGozd.push(vrt.children[vrt.children.length - 1]);
  }
  // poti skozi vrt: trak tik nad terenom
  for (const { w, p: os } of plan.paths || []) {
    const t = [];
    os.forEach(([x, , z], i) => {
      const [x0, , z0] = os[Math.max(0, i - 1)], [x1, , z1] = os[Math.min(os.length - 1, i + 1)], L = Math.hypot(x1 - x0, z1 - z0) || 1;
      for (const s of [1, -1]) { const X = x - s * (z1 - z0) / L * w / 2, Z = z + s * (x1 - x0) / L * w / 2, y = tla(X, Z); t.push(X, (y == null ? os[i][1] + dy : y) + 0.07, Z); }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(t, 3));
    g.setIndex(os.slice(1).flatMap((_, i) => [2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 1, 2 * i + 3, 2 * i + 2]));
    g.computeVertexNormals();
    vrt.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: imaCvetje ? KOSENO : '#c9ab7c', roughness: 1, side: THREE.DoubleSide })));
  }
  // košeno igrišče: krog, položen na teren
  if (plan.igrisce) {
    const { p: [sx, sy, sz], r } = plan.igrisce, g = krogNaTleh(sx, sz, r, (x, z) => tla(x, z) ?? sy + dy);
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: KOSENO, roughness: 1, side: THREE.DoubleSide }));
    m.receiveShadow = true; vrt.add(m);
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
  if (obdobje) for (const t of ['input', 'change']) obdobje.addEventListener(t, () => { const d = danIzbirnika(obdobje), o = okol(d); if ((naCas(d, leto) && vrt.visible) || o) risi(); });
  // gumb za vklop in kartica z imenom rastline
  const c = document.createElement('div');
  // podatki (kartica rastline, seznam cen) levo od desnih gumbov (Vodnik); gumba v desni skupini nad njimi
  c.style.cssText = 'position:fixed;right:48px;top:calc(50% - 60px);max-height:calc(50% + 40px);overflow:auto;z-index:2147483646;font:13px/1.35 system-ui,sans-serif;display:flex;flex-direction:column;gap:6px;align-items:flex-end;max-width:min(320px,70vw)';
  const st = plan.stats && plan.stats.count ? plan.stats.count : {};
  c.innerHTML = '<button type="button" aria-pressed="true" style="order:1;min-height:36px;padding:0 14px 0 12px;border-radius:999px 0 0 999px;border:0;box-shadow:0 3px 12px rgba(0,0,0,.3);background:#b35234;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer">Gozdni vrt</button>'
    + '<button type="button" aria-pressed="false" aria-expanded="false" style="order:2;min-height:36px;padding:0 14px 0 12px;border-radius:999px 0 0 999px;border:0;box-shadow:0 3px 12px rgba(0,0,0,.3);background:#6b4f3f;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer">Rastline in cene</button>'
    + '<div role="status" style="background:rgba(58,36,25,.85);color:#fff;border-radius:10px;padding:6px 10px"></div>';
  const [gumb, gCen, kart] = c.children;
  // gumb »Rože in trave« je enak gumbu »Gozdni vrt«
  const gCvet = imaCvetje ? gumb.cloneNode() : null;
  if (gCvet) gCvet.textContent = 'Rože in trave';
  const cen = seznamCen(vse);
  const pl = ploscaCen(cen);
  c.insertBefore(pl, kart);
  gCen.addEventListener('click', () => { pl.hidden = !pl.hidden; gCen.setAttribute('aria-pressed', !pl.hidden); gCen.setAttribute('aria-expanded', !pl.hidden); gCen.style.background = pl.hidden ? '#6b4f3f' : '#b35234'; });
  kart.textContent = `${st.canopy || 0} visokih, ${st.low || 0} nizkih dreves, ${st.shrub || 0} grmovnic, ${st.hedge || 0} v živi meji, ${st.herb || 0} gredic začimb${imaCvetje ? `, ${(st.flower || 0) + (st.grass || 0) + (st.cover || 0)} rož, trav in pokrovnih rastlin` : ''} · okvirno ${evri(Math.round(cen.z))}. Kliknite rastlino, dvoklik jo približa.`;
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
  // opozorilo, kadar so rastline skrite na plošči »Vrt« (sicer je videti, kot da vrta ni); gumb jih tam znova vklopi
  const opoz = document.createElement('div'), opozT = document.createElement('div'), opozG = document.createElement('button');
  opoz.style.cssText = 'order:-1;background:#b35234;color:#fff;border-radius:10px;padding:8px 10px';
  opozG.type = 'button'; opozG.textContent = 'Pokaži rastline';
  opozG.style.cssText = 'display:block;margin-top:6px;min-height:36px;padding:0 14px;border:0;border-radius:999px;background:#fffaf1;color:#4a2f22;font:600 13px system-ui,sans-serif;cursor:pointer';
  opozG.addEventListener('click', () => parent.postMessage({ ng: 'pokaziRastline' }, '*'));
  opoz.append(opozT, opozG); c.append(opoz);
  const opozori = () => {
    const s = vse.filter((p) => skrite.has(p.k + '/' + p.sp)).length;  // brez slojev, ki jih izklopi gumb v pogledu
    opoz.hidden = !s || !vrt.visible;
    opozT.textContent = `${s === vse.length ? 'Vse rastline so skrite' : `Skritih je ${s} od ${vse.length} rastlin`} (plošča »Vrt«, »Prikaz v 3D modelu«).`;
  };
  // kaj ta mesec prevladuje v pasu ob hiši
  const pasT = document.createElement('div');
  pasT.style.cssText = 'background:rgba(58,36,25,.85);color:#fff;border-radius:10px;padding:6px 10px';
  const pokaziPas = () => {
    const m = mesecDneva(danIzbirnika(obdobje)), V = pas ? [...new Set(['sonce', 'senca'].map((s) => prevladuje(pas.plan.plants.filter((p) => p.pas === s && !skrita(p)), m)).filter(Boolean))] : [];
    pasT.hidden = !V.length || !vrt.visible;
    pasT.textContent = `Pas ob hiši, ${IME_MES[m]}: ${V.join(', ')}.`;
  };
  c.append(pasT); pokaziPas();
  if (obdobje) for (const t of ['input', 'change']) obdobje.addEventListener(t, pokaziPas);
  opozori();
  obSkritih = () => { opozori(); pokaziPas(); if (naCas(danIzbirnika(obdobje), leto) && vrt.visible) risi(); };
  const drsnik = drsnikLeta(obdobje, (l) => { leto = l; if (naCas(danIzbirnika(obdobje), leto)) { pokaziLeto(); if (vrt.visible) risi(); } });
  for (const [g, kaj] of [[gumb, 'gozd'], [gCvet, 'cvetje']]) if (g) g.addEventListener('click', () => {
    const da = vidno[kaj] = !vidno[kaj];
    prikazi(); naCas(danIzbirnika(obdobje), leto);
    g.setAttribute('aria-pressed', da); g.style.background = da ? '#b35234' : '#6b4f3f'; drsnik.vidno(vrt.visible); opozori(); pokaziPas(); risi();
  });
  if (!document.documentElement.classList.contains('tour')) {
    let g = document.getElementById('ngDesno');
    if (!g) {
      g = document.createElement('div'); g.id = 'ngDesno';
      g.style.cssText = 'position:fixed;right:0;bottom:calc(50% + 82px);z-index:2147483646;display:flex;flex-direction:column;gap:6px;align-items:flex-end;font:13px/1.35 system-ui,sans-serif';
      document.body.appendChild(g);
    }
    g.append(gumb, ...(gCvet ? [gCvet] : []), gCen);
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
    kart.textContent = `${p.sp} · ${IME[p.k]} · ${cv_.oc ? '≈ ' : ''}${evri(cv_.c)}/${cv_.e}${p.z ? ' · ' + p.z.toFixed(1) + ' m n. m.' : ''}${p.w || ZAKAJ[p.k] ? ' · ' + (p.w || ZAKAJ[p.k]) : ''}`;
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
  teren.sprosti(); scene.userData.ngSprosti();
  varcneSence(renderer, scene);
  risi();
}
