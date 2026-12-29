// Izvoz projekta: slike 3D pogledov, 3D model in samostojen HTML dokument (parcela, pogoji OPN, zasnova, vrt, cene).
// Izbiro vsebine in formatov ter zapis datotek vodi js/izvoz-izbira.js, PDF sestavi js/izvoz-pdf.js, DXF in IFC js/izvoz-cad.js.
//   NGIzvoz.pogledi(html)                → kaj 3D stran ponuja (pogledi, etaže, notranjost, prerez …), prebrano iz njenih gumbov
//   NGIzvoz.zajemi3d(html, vrt, zelja)   → {slike: [{id, vrsta, naslov, src, png?}], paket: ArrayBuffer (zip) | {ime: vsebina} | null}
//   NGIzvoz.dokument({...})              → besedilo HTML dokumenta (z vodnikom za gradnjo iz js/vodnik.js, če je naložen)
// Slike naredimo v izoliranem okvirju (sandbox brez dostopa do prijave): vanj vstavimo kratek modul,
// ki prestreže renderer strani (kot js/vrt-v-prizoru.js), klika gumbe strani (Pogled, Etaža, Notranjost, Prerez …)
// in vrne posnetke platna. Če stran teh gumbov nima, kamero zavrti okoli točke, v katero gleda; če ne uporablja
// Three.js prek uvoza 'three', vrnemo vsaj privzeti pogled. 3D formate naredi izvoz v sami strani (window.__zidanicaExport),
// če ga stran nima, pa js/izvoz-prizor.js iz prizora.
(() => {
  "use strict";
  // cenik: okvirne cene na kos (vir streznik/app/sadovnjak/cenik.json, kopijo tu osveži src/cenik.py)
  const CENIK = /*CENIK*/{"opomba":"Okvirne maloprodajne cene slovenskih drevesnic in vrtnih centrov (december 2026), brez dostave in sajenja. Pred nakupom preveri pri drevesnici.","polja":["latinsko ime","cena","enota","polje izbora (kam gre vrsta, ki jo uporabnik doda)","pridelek: p = poletje, j = jesen"],"valuta":"EUR","vrste":{"Jablana bobovec":["Malus domestica 'Bobovec'",28,"drevo","visoka","j"],"Jablana boskop":["Malus domestica 'Schöner aus Boskoop'",28,"drevo","visoka","j"],"Jablana carjevič":["Malus domestica 'Carjevič'",28,"drevo","visoka","p"],"Jablana jonatan":["Malus domestica 'Jonathan'",28,"drevo","visoka","j"],"Jablana kanadka":["Malus domestica 'Kanadska reneta'",28,"drevo","visoka","j"],"Jablana krivopecelj":["Malus domestica 'Krivopecelj'",28,"drevo","visoka","j"],"Hruška tepka":["Pyrus communis 'Tepka'",30,"drevo","visoka","j"],"Hruška viljamovka":["Pyrus communis 'Williams'",30,"drevo","visoka","p"],"Češnja":["Prunus avium",32,"drevo","visoka","p"],"Češplja":["Prunus domestica",26,"drevo","visoka","j"],"Renkloda":["Prunus domestica subsp. italica",26,"drevo","visoka","p"],"Kutina":["Cydonia oblonga",26,"drevo","nizka","j"],"Vinogradniška breskev":["Prunus persica",22,"drevo","visoka","j"],"Marelica":["Prunus armeniaca",28,"drevo","visoka","p"],"Mušmula":["Mespilus germanica",25,"sadika v loncu","nizka","j"],"Goumi":["Elaeagnus multiflora",18,"sadika v loncu","nizka","p"],"Kovačnik":["Lonicera caerulea (užitno kosteničevje)",12,"sadika v loncu","nizka","p"],"Sibirska akacija":["Caragana arborescens",10,"sadika","nizka",""],"Aronija":["Aronia melanocarpa",9,"sadika v loncu","grmovnice_sonce","p"],"Črni ribez":["Ribes nigrum",7,"sadika v loncu","grmovnice_senca","p"],"Rdeči ribez":["Ribes rubrum",7,"sadika v loncu","grmovnice_senca","p"],"Josta":["Ribes × nidigrolaria",9,"sadika v loncu","grmovnice_senca","p"],"Kosmulja":["Ribes uva-crispa",8,"sadika v loncu","grmovnice_senca","p"],"Malina":["Rubus idaeus",4,"sadika","grmovnice_sonce","p"],"Robida brez trnov":["Rubus fruticosus 'Thornless'",8,"sadika v loncu","grmovnice_sonce","p"],"Črni bezeg":["Sambucus nigra",6,"sadika","ziva_meja","p"],"Dren":["Cornus mas",7,"sadika","ziva_meja","p"],"Leska":["Corylus avellana",6,"sadika","ziva_meja","j"],"Rakitovec":["Hippophae rhamnoides",9,"sadika","ziva_meja","j"],"Šipek":["Rosa canina",4,"sadika","ziva_meja","j"],"Vinska trta":["Vitis vinifera",6,"cepljenka","grmovnice_sonce","j"],"Drobnjak":["Allium schoenoprasum",3,"lonček","zacimbe_vlazne",""],"Koper":["Anethum graveolens",2,"lonček","zacimbe_vlazne",""],"Luštrek":["Levisticum officinale",4,"lonček","zacimbe_vlazne",""],"Melisa":["Melissa officinalis",3.5,"lonček","zacimbe_vlazne",""],"Meta (v koritu)":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Meta":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Origano":["Origanum vulgare",3.5,"lonček","zacimbe_suhe",""],"Peteršilj":["Petroselinum crispum",2,"lonček","zacimbe_vlazne",""],"Rožmarin":["Salvia rosmarinus",5,"lonček","zacimbe_suhe",""],"Sivka":["Lavandula angustifolia",4,"lonček","zacimbe_suhe",""],"Šetraj":["Satureja montana",3.5,"lonček","zacimbe_suhe",""],"Timijan":["Thymus vulgaris",3.5,"lonček","zacimbe_suhe",""],"Žajbelj":["Salvia officinalis",4,"lonček","zacimbe_suhe",""],"Gabez":["Symphytum officinale",6,"sadika"],"Česen":["Allium sativum",0.4,"strok"],"Narcise":["Narcissus",0.5,"čebulica"],"Bela detelja":["Trifolium repens",0.5,"seme za krog","pokrovne_sonce",""],"Boraga":["Borago officinalis",0.5,"seme za krog"],"Rman":["Achillea millefolium",3.5,"lonček","roze_sonce",""],"Gozdna jagoda":["Fragaria vesca",2.5,"lonček","zacimbe_vlazne",""],"Rabarbara":["Rheum rhabarbarum",8,"sadika","zacimbe_vlazne",""],"Ognjič":["Calendula officinalis",0.3,"seme za krog","zacimbe_suhe",""],"Kapucinka":["Tropaeolum majus",0.3,"seme za krog","zacimbe_suhe",""],"Topinambur":["Helianthus tuberosus",1,"gomolj","zacimbe_suhe",""],"Travniška kadulja":["Salvia pratensis",4,"lonček","roze_sonce",""],"Ivanjščica":["Leucanthemum vulgare",3.5,"lonček","roze_sonce",""],"Njivsko grabljišče":["Knautia arvensis",4,"lonček","roze_sonce",""],"Navadni glavinec":["Centaurea jacea",4,"lonček","roze_sonce",""],"Ameriški slamnik":["Echinacea purpurea",5,"lonček","roze_sonce",""],"Žafran":["Crocus vernus",4,"10 čebulic","roze_sonce",""],"Orlica":["Aquilegia vulgaris",4,"lonček","roze_senca",""],"Pljučnik":["Pulmonaria officinalis",4.5,"lonček","roze_senca",""],"Trobentica":["Primula vulgaris",3,"lonček","roze_senca",""],"Gozdna krvomočnica":["Geranium sylvaticum",5,"lonček","roze_senca",""],"Mali zvonček":["Galanthus nivalis",5,"10 čebulic","roze_senca",""],"Ovčja bilnica":["Festuca ovina",3.5,"lonček","trave_sonce",""],"Migalica":["Briza media",4,"lonček","trave_sonce",""],"Pokončna stoklasa":["Bromopsis erecta",4,"lonček","trave_sonce",""],"Rušnata masnica":["Deschampsia cespitosa",4.5,"lonček","trave_senca",""],"Gozdna bekica":["Luzula sylvatica",4.5,"lonček","trave_senca",""],"Gozdni šaš":["Carex sylvatica",4.5,"lonček","trave_senca",""],"Materina dušica":["Thymus serpyllum",9,"3 sadike za krog","pokrovne_sonce",""],"Navadna nokota":["Lotus corniculatus",0.5,"seme za krog","pokrovne_sonce",""],"Plazeči skrečnik":["Ajuga reptans",9,"3 sadike za krog","pokrovne_senca",""],"Dišeča perla":["Galium odoratum",9,"3 sadike za krog","pokrovne_senca",""],"Plahtica":["Alchemilla vulgaris",9,"2 sadiki za krog","pokrovne_senca",""],"Balkanska krvomočnica":["Geranium macrorrhizum",10,"2 sadiki za krog","pokrovne_senca",""],"Teloh":["Helleborus niger",9,"lonček","pas_senca",""],"Spomladanska resa":["Erica carnea",5,"lonček","pas_sonce",""],"Nizka rudbekija":["Rudbeckia fulgida",5,"lonček","pas_sonce",""],"Hermelika":["Hylotelephium telephium",5,"lonček","pas_sonce",""],"Grmičasta astra":["Symphyotrichum dumosum",4.5,"lonček","pas_sonce",""],"Vrtna krizantema":["Chrysanthemum × rubellum",5,"lonček","pas_sonce",""],"Astilba":["Astilbe × arendsii",6,"lonček","pas_senca",""],"Hosta":["Hosta",7,"lonček","pas_senca",""],"Japonska anemona":["Anemone × hybrida",6,"lonček","pas_senca",""],"Bršljanasta ciklama":["Cyclamen hederifolium",6,"3 gomolji","pas_senca",""]},"sloj":{"canopy":28,"low":18,"shrub":8,"hedge":6,"herb":3.5,"guild":1,"flower":4,"grass":4,"cover":5},"pas":{"sonce":["Spomladanska resa","Mali zvonček","Žafran","Narcise","Travniška kadulja","Sivka","Ameriški slamnik","Nizka rudbekija","Hermelika","Grmičasta astra","Vrtna krizantema","Teloh"],"senca":["Teloh","Mali zvonček","Trobentica","Narcise","Orlica","Gozdna krvomočnica","Astilba","Hosta","Japonska anemona","Bršljanasta ciklama","Vrtna krizantema","Teloh"]}}/*KONEC*/;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const varenUrl = (u) => /^https:\/\/[^\s"'<>]+$/.test(u || "") ? u : "";
  const st = (x, d = 0) => (Number(x) || 0).toLocaleString("sl-SI", { minimumFractionDigits: d, maximumFractionDigits: d });
  const eur = (v) => (Number(v) || 0).toLocaleString("sl-SI", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
  const STRAN = ["S", "SV", "V", "JV", "J", "JZ", "Z", "SZ"];
  const smer = (az) => az == null || isNaN(az) ? "" : STRAN[Math.round(((Number(az) % 360) + 360) % 360 / 45) % 8];
  const SLOJ = { canopy: "Visoka drevesa", low: "Nizka drevesa in dušikovci", shrub: "Grmovnice", herb: "Začimbnice", hedge: "Živa meja", guild: "Gilde pod drevesi", flower: "Rože", grass: "Trave", cover: "Pokrovne rastline" };

  // ------------------------------------------------ slike 3D pogledov
  // modul v okvirju: zabeleži zadnje risanje na zaslon (renderer, prizor, kamera), nato naredi izbrane poglede
  const ZAJEM = `
import * as THREE from 'three';
const zad = {};
const prej = THREE.Scene.prototype.onBeforeRender;
THREE.Scene.prototype.onBeforeRender = function (r, s, c) {
  if (c && c.isPerspectiveCamera && !r.getRenderTarget()) { zad.r = r; zad.s = s; zad.c = c; }
  return prej.apply(this, arguments);
};
const cakaj = (ms) => new Promise((ok) => setTimeout(ok, ms));
const el = (q) => document.querySelector(q);
const klik = (e) => { if (e) e.click(); return !!e; };
const vklopljen = (e) => !!e && e.getAttribute('aria-pressed') === 'true';
const W = 1800, H = 1200;
window.__NG_ZAJEM = async (zelja, napredek, poslji) => {
  for (let i = 0; i < 80 && !zad.r; i++) await cakaj(250);  // počasna naprava: počakamo na prvo risanje
  const { r, s, c } = zad;
  if (!r) return null;
  const cv = r.domElement, slike = [];
  const velikost = (w, h) => { r.setPixelRatio(1); r.setSize(w, h, false); c.aspect = w / h; c.updateProjectionMatrix(); };
  const mirno = () => velikost(300, 200);  // med pogledi stran riše majhno sliko, da počasna naprava ne zastaja
  const slika = (id, vrsta, naslov, platno) => {
    const o = { id, vrsta, naslov, src: platno.toDataURL('image/jpeg', 0.88), w: platno.width, h: platno.height };
    if (zelja.png) o.png = platno.toDataURL('image/png');
    slike.push(naslov); poslji(o); napredek(naslov);
  };
  const posnemi = (id, vrsta, naslov) => { try { velikost(W, H); r.render(s, c); slika(id, vrsta, naslov, cv); } catch (e) { console.warn('zajem', e); } mirno(); };
  // kamera se po kliku premakne mehko; počakamo, da obmiruje
  const umiri = async () => { const p = new THREE.Vector3(); for (let i = 0; i < 30; i++) { p.copy(c.position); await cakaj(100); if (i && p.distanceTo(c.position) < 1e-3) break; } };
  // točka, v katero gleda kamera: presečišče žarka iz sredine z vidnimi mrežami
  const cilj = () => {
    const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), c);
    const mreze = []; s.traverse((o) => { if (o.isMesh && o.visible && o.geometry && !o.isInstancedMesh) mreze.push(o); });
    try { const h = ray.intersectObjects(mreze, false)[0]; if (h && h.distance < 5000) return h.point.clone(); } catch { /* brez presečišča */ }
    return c.position.clone().add(new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion).multiplyScalar(40));
  };
  const pogledi = zelja.pogledi || [];
  if (vklopljen(el('#bIso'))) klik(el('#bIso'));  // slike brez plastnic

  for (const v of pogledi.filter((x) => x.startsWith('v:'))) {
    const b = [...document.querySelectorAll('[data-v]')].find((x) => x.dataset.v === v.slice(2));
    if (!klik(b)) continue;
    await umiri(); posnemi(v, 'pogled', b.textContent.trim());
  }
  const splosni = pogledi.filter((x) => x.startsWith('g:'));
  if (splosni.length) {
    const pos = c.position.clone(), q = c.quaternion.clone(), up = c.up.clone(), t = cilj(), odmik = pos.clone().sub(t), d = Math.max(5, odmik.length());
    const vod = Math.hypot(odmik.x, odmik.z) || d * 0.8, vis = Math.max(odmik.y, d * 0.35), kot0 = Math.atan2(odmik.x, odmik.z);
    const okoli = (k) => new THREE.Vector3(t.x + Math.sin(kot0 + k) * vod, t.y + vis, t.z + Math.cos(kot0 + k) * vod);
    const kam = { 'g:0': ['Privzeti pogled'], 'g:1': ['Z nasprotne strani', okoli(Math.PI)], 'g:2': ['S strani', okoli(Math.PI / 2)], 'g:3': ['Od zgoraj', new THREE.Vector3(t.x, t.y + d * 1.25, t.z), [0, 0, -1]] };
    for (const id of splosni) {
      const [naslov, p, gor] = kam[id] || []; if (!naslov) continue;
      if (p) { c.position.copy(p); c.up.set(...(gor || [0, 1, 0])); c.lookAt(t); c.updateMatrixWorld(); }
      posnemi(id, 'pogled', naslov);
      c.position.copy(pos); c.quaternion.copy(q); c.up.copy(up); c.updateMatrixWorld();
    }
  }

  // tlorisi: izbrana etaža brez zgornjih in strehe, vzporedna projekcija od zgoraj, poravnana z objektom
  if (zelja.etaze) {
    const etaze = [...document.querySelectorAll('[data-f]')].filter((b) => b.dataset.f !== 'all');
    klik(el('[data-f="all"]')); await umiri();
    const vidno = new Set(); s.traverse((o) => { if (o.visible) vidno.add(o); });
    let okvir = null;
    for (const b of etaze) {
      klik(b); await umiri();
      if (!okvir) {  // obseg objekta: deli, ki jih je izbira etaže skrila (streha, zgornje etaže)
        s.updateMatrixWorld(true);
        const skrito = []; s.traverse((o) => { if (vidno.has(o) && !o.visible && !o.isSprite && !skrito.some((x) => x.getObjectById(o.id))) skrito.push(o); });
        const os = new THREE.Vector3(1, 0, 0); if (skrito[0]) os.transformDirection(skrito[0].matrixWorld).setY(0).normalize();
        const naz = new THREE.Vector3(-os.z, 0, os.x), v = new THREE.Vector3(), m = [1e9, -1e9, 1e9, -1e9, -1e9];
        for (const g of skrito) g.traverse((o) => {
          if (!o.isMesh || o.isInstancedMesh || !o.geometry) return;
          o.geometry.computeBoundingBox(); const k = o.geometry.boundingBox;
          for (let i = 0; i < 8; i++) { v.set(i & 1 ? k.max.x : k.min.x, i & 2 ? k.max.y : k.min.y, i & 4 ? k.max.z : k.min.z).applyMatrix4(o.matrixWorld);
            const a = v.dot(os), z = v.dot(naz); m[0] = Math.min(m[0], a); m[1] = Math.max(m[1], a); m[2] = Math.min(m[2], z); m[3] = Math.max(m[3], z); m[4] = Math.max(m[4], v.y); }
        });
        if (m[0] > m[1]) { const t = cilj(); m[0] = t.x - 9; m[1] = t.x + 9; m[2] = t.z - 9; m[3] = t.z + 9; m[4] = t.y + 10; }
        okvir = { os, naz, m };
      }
      const { os, naz, m } = okvir, rob = 1.4, sx = m[1] - m[0] + 2 * rob, sz = m[3] - m[2] + 2 * rob;
      const w = W, h = Math.round(W * Math.min(1.2, Math.max(0.55, sz / sx))), pol = Math.max(sx / w, sz / h) / 2;
      const k = new THREE.OrthographicCamera(-w * pol, w * pol, h * pol, -h * pol, 0.1, 400);
      k.position.copy(os.clone().multiplyScalar((m[0] + m[1]) / 2)).add(naz.clone().multiplyScalar((m[2] + m[3]) / 2)); k.position.y = m[4] + 60;
      k.up.copy(naz).negate(); k.lookAt(k.position.x, 0, k.position.z); k.updateMatrixWorld();
      const nasadi = []; s.children.forEach((o) => { if (o.isInstancedMesh && o.visible) { nasadi.push(o); o.visible = false; } });
      try {
        velikost(w, h); r.render(s, k);
        const p = document.createElement('canvas'); p.width = w; p.height = h; const x = p.getContext('2d'); x.drawImage(cv, 0, 0);
        // merilo in smer severa
        const px = 1 / (2 * pol), dol = [10, 5, 2, 1].find((d) => d * px < w * 0.3) || 1;
        x.fillStyle = 'rgba(255,250,241,.92)'; x.fillRect(30, h - 104, dol * px + 60, 74); x.fillStyle = '#4a2f22'; x.fillRect(60, h - 58, dol * px, 8); x.fillRect(60, h - 68, 4, 28); x.fillRect(56 + dol * px, h - 68, 4, 28);
        x.font = '600 28px Inter,system-ui,sans-serif'; x.textAlign = 'center'; x.fillText(dol + ' m', 60 + dol * px / 2, h - 72);
        x.translate(w - 100, 100); x.fillStyle = 'rgba(255,250,241,.92)'; x.beginPath(); x.arc(0, 0, 66, 0, 7); x.fill();
        x.rotate(Math.atan2(-os.z, naz.z)); x.fillStyle = '#b35234'; x.beginPath(); x.moveTo(0, -32); x.lineTo(17, 34); x.lineTo(0, 22); x.lineTo(-17, 34); x.fill();
        x.fillStyle = '#4a2f22'; x.font = '700 24px Inter,system-ui,sans-serif'; x.fillText('S', 0, -38);
        slika('f:' + b.dataset.f, 'tloris', 'Tloris: ' + b.textContent.trim(), p);
      } catch (e) { console.warn('tloris', e); }
      nasadi.forEach((o) => { o.visible = true; }); mirno();
    }
    klik(el('[data-f="all"]')); await umiri();
  }
  if (zelja.prerez && klik(el('#bCut'))) { await umiri(); posnemi('prerez', 'prerez', 'Prerez'); klik(el('#bCut')); await umiri(); }
  if (zelja.izkop && klik(el('#bDig'))) { await umiri(); posnemi('izkop', 'izkop', 'Izkop (rdeče) in nasip (modro)'); klik(el('#bDig')); await umiri(); }
  if (zelja.instalacije) {  // prosojna hiša z napeljavami, kamera na obseg napeljav
    try {
      const o = window.__NG_INST.pokazi(zelja.instalacije);
      if (o && !o.isEmpty()) {
        const t = o.getCenter(new THREE.Vector3()), smer = c.position.clone().sub(cilj()).setY(0).normalize().setY(0.62).normalize(), pos = c.position.clone(), q = c.quaternion.clone();
        c.position.copy(t).addScaledVector(smer, o.getSize(new THREE.Vector3()).length() / 2 / Math.sin(c.fov * Math.PI / 360) * 0.8); c.lookAt(t); c.updateMatrixWorld();
        await cakaj(300); c.lookAt(t); c.updateMatrixWorld(); posnemi('inst', 'instalacije', 'Instalacije');
        c.position.copy(pos); c.quaternion.copy(q); c.updateMatrixWorld();
      }
    } catch (e) { console.warn('instalacije', e); }
    window.__NG_INST.pokazi(null);
  }
  if (zelja.prostori && klik(el('#bIn'))) {
    await umiri();
    const n = Math.min(14, document.querySelectorAll('#rooms button').length);
    for (let i = 0; i < n; i++) {  // stran seznam prostorov ob kliku nariše znova
      const b = document.querySelectorAll('#rooms button')[i]; if (!b) break;
      const ime = b.textContent.trim(); klik(b); await umiri(); posnemi('r:' + i, 'notranjost', ime);
    }
    if (vklopljen(el('#bIn'))) klik(el('#bIn'));
  }
  return slike.length;
};
// izvoz modela ne potrebuje risanja
window.__NG_USTAVI = () => { if (zad.r) zad.r.setAnimationLoop(null); };
window.__NG_PRIZOR = async () => { for (let i = 0; i < 80 && !zad.s; i++) await cakaj(250); return zad.s; };`;
  // klasični skript na začetku strani: platna WebGL ohranijo sliko, da jo lahko preberemo tudi brez Three.js;
  // »manj gibanja« pomeni, da kamera strani takoj skoči na izbrani pogled
  const OHRANI = `(() => { const g = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (t, o) { if (/webgl/i.test(t)) o = Object.assign({}, o, { preserveDrawingBuffer: true }); return g.call(this, t, o); };
const mm = window.matchMedia.bind(window);
window.matchMedia = (q) => /prefers-reduced-motion/.test(q) ? { matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q);
window.addEventListener('message', async (e) => {
  if (!e.data || e.data.ng !== 'zajemi') return;
  const zelja = e.data.zelja || {}, napredek = (t) => parent.postMessage({ ng: 'napredek', t }, '*');
  const poslji = (slika) => parent.postMessage({ ng: 'slika', slika }, '*');
  const utrip = setInterval(() => napredek(''), 5000);
  let paket = null, napaka = '', instalacije = null, napakaInst = '';
  if (zelja.instalacije) {
    napredek('načrt instalacij');
    try { instalacije = JSON.parse(JSON.stringify(window.__NG_INST.nacrt(zelja.instalacije, await window.__NG_PRIZOR()))); }
    catch (x) { console.warn('instalacije', x); napakaInst = x && x.zaUporabnika ? x.message : 'za ta model jih ni bilo mogoče zasnovati'; zelja.instalacije = null; }
    if (instalacije && !zelja.slike) { try { await window.__NG_ZAJEM({ instalacije: zelja.instalacije }, napredek, poslji); } catch (x) { console.warn('zajem', x); } }
  }
  if (zelja.slike) {
    let n = 0;
    try { n = window.__NG_ZAJEM ? await window.__NG_ZAJEM(zelja, napredek, poslji) : 0; } catch (x) { console.warn('zajem', x); n = 1; }
    if (!n) {
      const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      if (cv) poslji({ id: 'g:0', vrsta: 'pogled', naslov: 'Pogled', src: cv.toDataURL('image/jpeg', 0.88), png: zelja.png ? cv.toDataURL('image/png') : undefined, w: cv.width, h: cv.height });
    }
  }
  if (zelja.modeli) {
    napredek('3D model');
    if (window.__zidanicaExport) {
      try { if (window.__NG_USTAVI) window.__NG_USTAVI(); paket = await (await window.__zidanicaExport({ terr: zelja.modeli.teren, furn: zelja.modeli.oprema })).blob.arrayBuffer(); } catch (x) { console.warn('model', x); }
    }
    // stran brez svojega izvoza: model preberemo iz prizora (js/izvoz-prizor.js)
    if (!paket) {
      try { const s = await window.__NG_PRIZOR(); window.__NG_USTAVI(); paket = await window.__NG_MODEL(zelja.modeli, s); } catch (x) { console.warn('model', x); napaka = String(x && x.message || x); }
    }
  }
  clearInterval(utrip);
  parent.postMessage({ ng: 'konec', paket, napaka, instalacije, napakaInst }, '*', paket instanceof ArrayBuffer ? [paket] : []);
});
for (const t of ['pointermove', 'input', 'resize']) setTimeout(() => { try { window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event(t)); } catch {} }, 300);
})();`;

  // kaj je v 3D strani mogoče izbrati: gumbi so zapisani v njenem HTML, zato strani ni treba zagnati
  function pogledi(html) {
    const d = new DOMParser().parseFromString(html, "text/html"), ime = (b) => b.textContent.trim();
    const v = [...d.querySelectorAll("[data-v]")].map((b) => ["v:" + b.dataset.v, ime(b)]).filter((x) => x[1]);
    return {
      pogledi: v.length ? v : [["g:0", "Privzeti pogled"], ["g:1", "Z nasprotne strani"], ["g:2", "S strani"], ["g:3", "Od zgoraj"]],
      etaze: [...d.querySelectorAll("[data-f]")].filter((b) => b.dataset.f !== "all").map(ime),
      prostori: !!d.querySelector("#bIn"), prerez: !!d.querySelector("#bCut"), izkop: !!d.querySelector("#bDig"),
      // svoj izvoz strani ali izvoz iz prizora; slednji objekt prepozna po gumbih za etaže ali izkop
      modeli: html.includes("window.__zidanicaExport") || (/["']three["']\s*:/.test(html) && !!d.querySelector("[data-f], #bDig")),
    };
  }

  const vstaviNaKonec = (html, kos) => {
    const i = html.toLowerCase().lastIndexOf("</body>");
    return i >= 0 ? html.slice(0, i) + kos + html.slice(i) : html + kos;
  };
  const vstaviNaZacetek = (html, kos) => {
    const m = html.match(/<head[^>]*>/i);
    return m ? html.replace(m[0], m[0] + kos) : kos + html;
  };
  const brezKonca = (s) => s.replace(/<\/script/gi, "<\\/script");

  // oprema ne sme zapirati vrat (js/oprema.js), enako kot v ogledu
  async function zOpremo(html) {
    if (!html.includes("userData.furn")) return html;
    try {
      const r = await fetch("js/oprema.js?v=20261225a");
      return r.ok ? vstaviNaKonec(html, `<script type="module">${brezKonca(await r.text())}<\/script>`) : html;
    } catch { return html; }
  }

  // človek za merilo v starejših modelih (js/clovek.js), enako kot v ogledu
  async function sClovekom(html) {
    if (!html.includes("CapsuleGeometry")) return html;
    try {
      const r = await fetch("js/clovek.js?v=20261225a");
      return r.ok ? vstaviNaKonec(html, `<script type="module">${brezKonca(await r.text())}<\/script>`) : html;
    } catch { return html; }
  }

  // html: 3D stran; vrt: {plants, guild, swales, stats} za vrt v prizoru objekta (ali null);
  // zelja: {slike, png, pogledi: [id], etaze, prostori, prerez, izkop, modeli: {teren, oprema} | null, instalacije: izbire ali null}
  async function zajemi3d(html, vrt, zelja, obStanju) {
    let stran = vstaviNaZacetek(html, `<script>${OHRANI}<\/script>`);
    let kos = `<script type="module">${brezKonca(ZAJEM)}<\/script>`;  // pred vrtom, da vrt ohrani naš prestreznik
    if (zelja.modeli) {
      try {
        const r = await fetch("js/izvoz-prizor.js?v=20261225a");
        if (r.ok) kos += `<script type="module">${brezKonca(await r.text())}<\/script>`;
      } catch { /* ostane izvoz strani */ }
    }
    if (zelja.instalacije) {
      try {
        const r = await fetch("js/instalacije.js?v=20261229d");
        if (r.ok) kos += `<script type="module">${brezKonca(await r.text())}<\/script>`;
      } catch { /* sporočilo o napaki pride iz okvirja */ }
    }
    if (vrt) {
      try {
        const r = await fetch("js/vrt-v-prizoru.js?v=20261228f");
        if (r.ok) kos += `<script>window.__NG_VRT=${JSON.stringify(vrt).replace(/</g, "\\u003c")};<\/script><script type="module">${brezKonca(await r.text())}<\/script>`;
      } catch { /* brez vrta */ }
    }
    stran = vstaviNaKonec(stran, kos);
    // okvir mora biti viden, sicer brskalnik ne riše: prekrivni sloj s sporočilom
    const sloj = document.createElement("div");
    sloj.setAttribute("role", "status");
    sloj.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(74,47,34,.92);color:#f3efe8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:16px/1.4 Inter,system-ui,sans-serif;padding:20px;text-align:center";
    const nap = document.createElement("p"); nap.style.margin = "0"; nap.textContent = "Odpiram 3D model …";
    const okv = document.createElement("div"); okv.style.cssText = "width:min(92vw,640px);aspect-ratio:3/2;overflow:hidden;border-radius:12px;background:#4a2f22";
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts");
    f.style.cssText = "width:1200px;height:800px;border:0;transform-origin:0 0";
    okv.appendChild(f); sloj.append(nap, okv); document.body.appendChild(sloj);
    const prilagodi = () => { f.style.transform = `scale(${okv.clientWidth / 1200})`; };
    prilagodi();
    if (obStanju) obStanju("Odpiram 3D model …");
    try {
      return await new Promise((ok) => {
        let konec = false, t = 0, vrtP = null; const slike = [];
        const zakljuci = (paket, napaka, inst = null, napakaInst = "3D model se ni odzval") => { if (konec) return; konec = true; window.removeEventListener("message", sp); clearTimeout(t); ok({ slike, paket, napaka, vrt: vrtP, instalacije: inst, napakaInst }); };
        // brez odziva 90 s: nadaljujemo s slikami, ki jih že imamo
        const straza = () => { clearTimeout(t); t = setTimeout(() => zakljuci(null, "3D model se ni odzval."), 90000); };
        const sp = (e) => {
          if (e.source !== f.contentWindow || !e.data) return;
          const d = e.data, s = d.slika; straza();
          if (d.ng === "napredek" && d.t) { nap.textContent = "Pripravljam: " + String(d.t).slice(0, 80) + " …"; if (obStanju) obStanju(nap.textContent); }
          if (d.ng === "slika" && s && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s.src) && s.w > 0 && s.h > 0) slike.push({ ...s, naslov: String(s.naslov) });
          if (d.ng === "vrtPrizora" && Array.isArray(d.plants) && Array.isArray(d.guild)) {  // z rastlinami v pasu ob hiši in brez tistih v objektu
            const count = {}; for (const p of d.plants) count[p.k] = (count[p.k] || 0) + 1;
            vrtP = { plants: d.plants, guild: d.guild, stats: { ...vrt.stats, guild: d.guild.length, count: { ...(vrt.stats || {}).count, ...count } }, pasVkljucen: true };
          }
          if (d.ng === "konec") zakljuci(d.paket && typeof d.paket === "object" ? d.paket : null, String(d.napaka || ""), d.instalacije && Array.isArray(d.instalacije.etaze) ? d.instalacije : null, String(d.napakaInst || ""));
        };
        window.addEventListener("message", sp);
        straza();
        // stran pustimo nekaj sekund, da naloži knjižnice, teren in vrt, nato prosimo za posnetke
        f.addEventListener("load", () => setTimeout(() => { if (!konec) f.contentWindow.postMessage({ ng: "zajemi", zelja }, "*"); }, !zelja.slike ? 2500 : vrt ? 9000 : 6000));
        f.srcdoc = stran;
      });
    } finally { sloj.remove(); }
  }

  // ------------------------------------------------ deli dokumenta
  // [[oznaka, vrednost]] za parcelo; isto tabelo uporabi tudi PDF
  function podatkiParcele(n, opn, z3d, vrt) {
    const p = n.parcela || {}, o = opn && opn.parcela, t = (z3d && z3d.parcela) || (vrt && vrt.rezultat && vrt.rezultat.parcela) || {};
    const s = (vrt && vrt.plan && vrt.plan.stats) || {};
    const vr = [];
    vr.push(["Katastrska občina", (o && o.ko) || t.ko || p.ko]);
    vr.push(["Številka parcele", (o && o.st) || t.st || p.st]);
    if ((o && o.obcina) || p.obcina) vr.push(["Občina", (o && o.obcina) || p.obcina]);
    const pov = (o && o.povrsina_m2) || t.area || s.area;
    if (pov) vr.push(["Površina", st(pov) + " m²"]);
    if (o && o.deli && o.deli.length) vr.push(["Namenska raba (OPN)", o.deli.map((d) => `${d.raba_podrobna || d.raba} (${d.opis}) ${st(d.povrsina_m2)} m², EUP ${d.eup}${d.oppn ? ", OPPN" : ""}`).join("; ")]);
    else if (Array.isArray(t.raba) && t.raba.length) vr.push(["Namenska raba (OPN)", t.raba.map((d) => `${d.raba} ${st(d.m2)} m², EUP ${d.eup}`).join("; ")]);
    if (t.zone_m2) vr.push(["Stavbno zemljišče", st(t.zone_m2) + " m²"]);
    if (s.hmin != null && s.hmax != null) vr.push(["Nadmorska višina", `${st(s.hmin, 1)}–${st(s.hmax, 1)} m (razlika ${st(s.hmax - s.hmin, 1)} m)`]);
    const nak = s.slope ?? t.naklon, az = s.az ?? t.az;
    if (nak != null) vr.push(["Povprečni naklon", `${st(nak)} %${s.deg != null ? ` (${st(s.deg)}°)` : ""}`]);
    if (az != null) vr.push(["Lega (smer padanja)", `${smer(az)} (${st(az)}°)`]);
    return vr.filter(([, v]) => v !== undefined && v !== null && v !== "");
  }
  function delParcela(n, opn, z3d, vrt) {
    const vrst = podatkiParcele(n, opn, z3d, vrt).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
    return `<section><h2>1. Parcela</h2><table class="kv">${vrst || '<tr><td class="mut">Parcela ni vpisana.</td></tr>'}</table>
      <p class="mut small">Viri: meja in kataster GURS, namenska raba PIS (OPN), teren LiDAR DMR 1 m (ARSO).</p></section>`;
  }

  const OCENA = { ok: "✅ skladno", krsi: "❌ krši pogoj", preveri: "⚠️ preveri" };
  const SKUPNO = { "skladno": "ok", "skladno s pridržki": "preveri", "ni skladno": "krsi" };
  function delOpn(r) {
    if (!r || !r.skladnost) return `<section><h2>2. Pogoji OPN</h2><p class="mut">Pogoji OPN za ta projekt še niso bili preverjeni. V projektu kliknite »Obdelaj« in izvoz ponovite.</p></section>`;
    const sk = r.skladnost, pg = r.pogoji || {};
    const vrst = (sk.vrstice || []).map((v) => {
      const vir = varenUrl(v.url) ? `<a href="${esc(v.url)}">${esc(v.clen)}</a>` : esc(v.clen);
      return `<tr><td>${esc(v.oznaka)}</td><td>${esc(v.objekt)}</td><td>${esc(v.zahteva)}${v.clen ? `<span class="cl">${vir}${v.velja_za ? " · " + esc(v.velja_za) : ""}</span>` : ""}${v.opomba ? `<span class="cl">${esc(v.opomba)}</span>` : ""}</td><td class="nw">${OCENA[v.ocena] || OCENA.preveri}</td></tr>`;
    }).join("");
    const posebni = (pg.posebni_pogoji_parcele || []).map((x) => `<li>${esc(x)}</li>`).join("");
    const viri = (r.viri || []).map((v) => `<li>${varenUrl(v.url) ? `<a href="${esc(v.url)}">${esc(v.naslov)}</a>` : esc(v.naslov)}${v.datum ? ` <span class="mut">(velja od ${esc(new Date(v.datum).toLocaleDateString("sl-SI"))})</span>` : ""}</li>`).join("");
    const skupna = String(sk.skupna_ocena || "");
    return `<section><h2>2. Pogoji OPN in skladnost</h2>
      <p><span class="ocena ${SKUPNO[skupna] || "preveri"}">${esc(skupna.charAt(0).toUpperCase() + skupna.slice(1))}</span></p>
      ${pg.povzetek ? `<p>${esc(pg.povzetek)}</p>` : ""}
      ${pg.tip_naselja_ali_enota ? `<p class="mut small">Ureditvena enota: ${esc(pg.tip_naselja_ali_enota)}</p>` : ""}
      <table class="tab"><thead><tr><th>Parameter</th><th>Objekt</th><th>OPN (člen)</th><th>Ocena</th></tr></thead><tbody>${vrst}</tbody></table>
      ${posebni ? `<h3>Kaj morate še zagotoviti</h3><ul>${posebni}</ul>` : ""}
      ${viri ? `<h3>Viri</h3><ol class="small">${viri}</ol>` : ""}
      ${r.opozorilo || r.priporocilo ? `<p class="opozorilo">${esc(r.opozorilo)} <b>${esc(r.priporocilo)}</b></p>` : ""}</section>`;
  }

  const OBJEKT = [["vrsta", "Vrsta objekta"], ["dolzina", "Dolžina", " m"], ["sirina", "Širina", " m"], ["etaze", "Etaže"], ["streha", "Streha"], ["naklon", "Naklon strehe", "°"], ["kritina", "Kritina"], ["sleme", "Sleme"]];
  function podatkiObjekta(n) {
    const o = n.objekt || {};
    return OBJEKT.filter(([k]) => o[k] !== undefined && o[k] !== null && o[k] !== "").map(([k, oz, en]) => [oz, (typeof o[k] === "number" ? st(o[k], o[k] % 1 ? 1 : 0) : String(o[k])) + (en || "")]);
  }
  function delObjekt(n, z3d) {
    const zelje = Array.isArray(n.zelje) ? n.zelje : [];
    const vr = podatkiObjekta(n).map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
    const kdaj = z3d && z3d._konec ? new Date(z3d._konec).toLocaleDateString("sl-SI") : "";
    return `<section><h2>3. Zasnova objekta</h2>
      ${vr ? `<table class="kv">${vr}</table>` : '<p class="mut">Mere in oblika objekta niso vpisane; zasnova jih predlaga iz želja in pogojev OPN.</p>'}
      ${zelje.length ? `<h3>Vaše želje</h3><ul>${zelje.map((z) => `<li>${esc(z.besedilo)}</li>`).join("")}</ul>` : ""}
      <p class="mut small">${z3d ? `3D zasnova na dejanskem terenu${kdaj ? ", izdelana " + esc(kdaj) : ""}${z3d.opn === false ? " (pogoji OPN pri izdelavi niso bili najdeni)" : ""}.` : "3D model objekta še ni izdelan."}</p></section>`;
  }

  function delSlike(slike) {
    if (!slike || !slike.length) return "";
    return `<section class="slike"><h2>4. 3D pogledi</h2><div class="mreza">${slike.map((s, i) =>
      `<figure class="${i === 0 ? "velika" : ""}"><img src="${s.src}" alt="${esc(s.naslov)}"><figcaption>${esc(s.naslov)}</figcaption></figure>`).join("")}</div>
      <p class="mut small">Posnetki interaktivnega 3D modela. Barve in rastline so ponazoritev, ne natančen prikaz materialov.</p></section>`;
  }

  // rastline: plan.plants ({k, sp, b}) in plan.guild ([sp, x, y, z]) s cenami iz cenika
  function rastline(plan) {
    const po = {};
    const dodaj = (k, sp) => { const o = ((po[k] ??= {})[sp] ??= { n: 0 }); o.n++; };
    for (const p of plan.plants || []) dodaj(p.k, p.sp);
    for (const g of plan.guild || []) dodaj("guild", Array.isArray(g) ? g[0] : g.sp);
    const cena = (sp, k) => { const v = CENIK.vrste[sp]; return v ? { c: v[1], e: v[2], lat: v[0], oc: false } : { c: CENIK.sloj[k] || 0, e: "kos", lat: "", oc: true }; };
    let n = 0, sk = 0;
    const skupine = ["canopy", "low", "shrub", "herb", "hedge", "guild", "flower", "grass", "cover"].filter((k) => po[k]).map((k) => {
      const vrste = Object.entries(po[k]).sort((a, b) => b[1].n - a[1].n).map(([sp, o]) => { const c = cena(sp, k); n += o.n; sk += o.n * c.c; return { sp, n: o.n, ...c }; });
      return { k, vrste, vsota: vrste.reduce((a, v) => a + v.n * v.c, 0) };
    });
    return { skupine, n, sk };
  }
  function delVrt(vrt, stevilka) {
    if (!vrt || !vrt.plan) return `<section><h2>${stevilka}. Gozdni vrt</h2><p class="mut">Gozdni vrt še ni zasnovan.</p></section>`;
    const s = vrt.plan.stats || {}, iz = (vrt.rezultat && vrt.rezultat.izbor) || null, R = rastline(vrt.plan);
    const pasovi = iz && Array.isArray(iz.pasovi) ? iz.pasovi.map((p, i) => `<li><b>${["Spodnji pas", "Srednji pas", "Zgornji pas"][i] || "Pas"}:</b> ${esc([...(p.visoka || []), ...(p.nizka || [])].join(", "))}. <span class="mut">${esc(p.razlog)}</span></li>`).join("") : "";
    const tab = R.skupine.map((g) => `<tbody><tr class="skup"><th colspan="4">${esc(SLOJ[g.k] || g.k)}</th><th class="d">${eur(Math.round(g.vsota * 100) / 100)}</th></tr>${g.vrste.map((v) =>
      `<tr><td>${esc(v.sp)}${v.lat ? `<span class="cl"><i>${esc(v.lat)}</i></span>` : ""}</td><td class="d">${v.n}</td><td>${esc(v.e)}</td><td class="d">${v.oc ? "≈ " : ""}${eur(v.c)}</td><td class="d">${eur(Math.round(v.n * v.c * 100) / 100)}</td></tr>`).join("")}</tbody>`).join("");
    const cnt = s.count || {};
    const povz = [cnt.canopy && `${cnt.canopy} visokih dreves`, cnt.low && `${cnt.low} nizkih dreves`, cnt.shrub && `${cnt.shrub} grmovnic`, cnt.hedge && `${cnt.hedge} rastlin žive meje`, cnt.herb && `${cnt.herb} začimbnic`, s.guild && `${s.guild} rastlin v gildah`, cnt.cover && `${cnt.flower + cnt.grass + cnt.cover} rož, trav in pokrovnih rastlin namesto trate`, s.swales && `${s.swales} jarkov po plastnicah`].filter(Boolean).join(", ");
    return `<section><h2>${stevilka}. Gozdni vrt</h2>
      ${iz && iz.povzetek ? `<p>${esc(iz.povzetek)}</p>` : ""}
      ${povz ? `<p>Zasnova: ${esc(povz)}.${s.t1 && s.t2 ? ` Višinski pasovi: spodaj do ${st(s.t1)} m, sredina do ${st(s.t2)} m, zgoraj nad tem.` : ""}</p>` : ""}
      ${pasovi ? `<h3>Izbor po pasovih</h3><ul>${pasovi}</ul>` : ""}
      <h3 class="prelom">Seznam rastlin in okvirne cene</h3>
      <table class="tab rast"><thead><tr><th>Rastlina</th><th class="d">Kosov</th><th>Enota</th><th class="d">Cena/kos</th><th class="d">Skupaj</th></tr></thead>${tab}
      <tfoot><tr><th>Skupaj</th><th class="d">${R.n}</th><th colspan="2"></th><th class="d">${eur(Math.round(R.sk))}</th></tr></tfoot></table>
      <p class="mut small">${esc(CENIK.opomba)} Cene z znakom ≈ so ocenjene po sloju.</p></section>`;
  }

  // ------------------------------------------------ dokument
  const SLOG = `
:root{--ink:#4a2f22;--mut:#6b4f3f;--line:#e2d0b3;--brick:#b35234;--bg:#fbf6ec}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.5 Inter,system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:920px;margin:0 auto;padding:28px 22px 60px}
.orodja{position:sticky;top:0;z-index:5;background:var(--ink);color:#f3efe8;padding:10px 16px;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;font-size:14px}
.orodja button{font:600 15px Inter,system-ui,sans-serif;border:0;border-radius:999px;padding:10px 20px;background:var(--brick);color:#fff;cursor:pointer}
.orodja button.g{background:transparent;color:#f3efe8;border:2px solid #6b4f3f}
header.nasl{border-bottom:3px solid var(--brick);padding-bottom:16px;margin-bottom:8px}
header.nasl .znak{font:700 12px Inter,sans-serif;letter-spacing:.12em;text-transform:uppercase;color:var(--brick)}
h1{font:800 34px/1.15 Archivo,Inter,system-ui,sans-serif;margin:6px 0 4px}
h2{font:800 22px/1.2 Archivo,Inter,system-ui,sans-serif;margin:30px 0 10px;padding-top:6px;border-top:1px solid var(--line)}
h3{font-size:16px;margin:18px 0 6px}
p,ul,ol{margin:0 0 10px}
a{color:var(--brick)}
.mut{color:var(--mut)}.small{font-size:13px}
table{width:100%;border-collapse:collapse;margin:6px 0 10px;font-size:14px}
th,td{text-align:left;vertical-align:top;padding:6px 8px;border-bottom:1px solid var(--line)}
.kv th{width:34%;font-weight:600;color:var(--mut)}
.tab thead th{background:#f1e4cf;font-size:13px}
.tab .cl{display:block;font-size:12px;color:var(--mut)}
.d{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}.nw{white-space:nowrap}
.rast .skup th{background:#f1e4cf;padding-top:9px}
.rast tfoot th{border-top:2px solid var(--ink);font-size:15px}
.ocena{display:inline-block;padding:4px 12px;border-radius:999px;font-weight:700}
.ocena.ok{background:#dcefdc;color:#205c20}.ocena.preveri{background:#fbecc8;color:#7a5200}.ocena.krsi{background:#f8d7d3;color:#8a1f12}
.opozorilo{background:#fff;border-left:4px solid var(--brick);padding:10px 12px;font-size:13.5px}
.mreza{display:grid;grid-template-columns:1fr 1fr;gap:10px}
figure{margin:0;background:#fff;border:1px solid var(--line);border-radius:8px;overflow:hidden;break-inside:avoid}
figure.velika{grid-column:1/-1}
figure img{display:block;width:100%;height:auto}
figcaption{font-size:12.5px;color:var(--mut);padding:5px 9px}
.interaktivno{margin-top:26px;background:#fff;border:1px solid var(--line);border-radius:10px;padding:14px 16px}
.interaktivno iframe{display:block;width:100%;height:70vh;border:0;border-radius:8px;margin-top:10px;background:#4a2f22}
footer.noga{margin-top:34px;padding-top:12px;border-top:1px solid var(--line);font-size:12.5px;color:var(--mut)}
@page{size:A4;margin:16mm 14mm 18mm}
@media print{
  body{background:#fff;font-size:10.5pt}
  main{max-width:none;padding:0}
  .orodja,.interaktivno,.ni-za-tisk{display:none!important}
  h1{font-size:24pt}h2{font-size:15pt;break-after:avoid;margin-top:18pt}h3{break-after:avoid}
  section{break-inside:auto}
  table{font-size:9.5pt}tr,figure,.opozorilo{break-inside:avoid}
  thead{display:table-header-group}
  .slike,.vodnik{break-before:page}.prelom{break-before:auto}
  a{color:inherit;text-decoration:none}
  .ocena,.tab thead th,.rast .skup th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
  figure{border-color:#bbb}
  .rast td,.rast th{padding:2.5px 6px}.rast .cl{display:inline;margin-left:6px}
  .kv th,.kv td{padding:4px 8px}
}`;

  const kjeJe = (par, o) => [(o && o.st) || par.st ? `parcela ${(o && o.st) || par.st}` : "", (o && o.ko) || par.ko ? `k. o. ${(o && o.ko) || par.ko}` : "", (o && o.obcina) || par.obcina ? `Občina ${(o && o.obcina) || par.obcina}` : ""].filter(Boolean).join(", ");

  // projekt: {naziv, nastavitve}; opn: rezultat opravila opn; z3d: rezultat »zgradi« (lahko null);
  // modelHtml: besedilo 3D strani za interaktivni ogled (lahko null); vrt: {rezultat, plan} ali null; slike: [{naslov, src}]
  // deli: {parcela, opn, vrt}; česar uporabnik ni izbral (false), v dokumentu ni
  function dokument({ projekt, opn, z3d, modelHtml, vrt, slike, primer, deli = {} }) {
    const n = (projekt && projekt.nastavitve) || {}, naziv = (projekt && projekt.naziv) || "Projekt";
    const dan = new Date().toLocaleDateString("sl-SI", { day: "numeric", month: "long", year: "numeric" });
    const par = n.parcela || {}, o = opn && opn.parcela;
    const kje = kjeJe(par, o);
    const imaObjekt = (projekt && (projekt.funkcije || []).includes("model3d")) || z3d;
    const imaVrt = (projekt && (projekt.funkcije || []).includes("sadovnjak")) || vrt;
    let telo = (deli.parcela === false ? "" : delParcela(n, opn, z3d, vrt)) + (deli.opn === false ? "" : delOpn(opn));
    if (imaObjekt) telo += delObjekt(n, z3d);
    telo += delSlike(slike);
    if (imaVrt && deli.vrt !== false) telo += delVrt(vrt, slike && slike.length ? 5 : 4);
    // vodnik za gradnjo, prilagojen objektu in parceli (js/vodnik.js)
    if (imaObjekt && window.NGVodnik) {
      const t = (z3d && z3d.parcela) || {}, s = (vrt && vrt.plan && vrt.plan.stats) || {};
      telo += window.NGVodnik.izvoz({ objekt: n.objekt || {}, opn, parcela: { naklon: t.naklon ?? s.slope, area: t.area ?? s.area, zone_m2: t.zone_m2, hmax: t.hmax ?? s.hmax } });
    }
    // številke poglavij uskladimo z vrstnim redom
    let i = 0; telo = telo.replace(/<h2>\d+\. /g, () => `<h2>${++i}. `);
    const interaktivno = modelHtml ? `<section class="interaktivno ni-za-tisk"><b>Interaktivni 3D model</b>
      <p class="mut small" style="margin:4px 0 0">Model je shranjen v tem dokumentu. Za prikaz potrebuje internetno povezavo (knjižnica Three.js). Ni del natisnjene različice.</p>
      <button type="button" id="odpri3d" style="margin-top:10px;font:600 15px Inter,system-ui,sans-serif;border:2px solid var(--line);border-radius:999px;padding:9px 18px;background:#fff;cursor:pointer">Pokaži 3D model</button>
      <script type="application/json" id="model3d">${JSON.stringify(modelHtml).replace(/</g, "\\u003c")}<\/script></section>` : "";
    return `<!DOCTYPE html>
<html lang="sl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(naziv)} · Zgradimo</title>
<style>${SLOG}</style>
</head>
<body>
<div class="orodja"><span>Dokument projekta. Za PDF izberite »Shrani kot PDF« kot tiskalnik.</span><button type="button" id="natisni">Natisni ali shrani kot PDF</button></div>
<main>
<header class="nasl"><div class="znak">Zgradimo · idejna zasnova</div><h1>${esc(naziv)}</h1>
<p class="mut">${esc(kje)}${kje ? " · " : ""}izvoženo ${esc(dan)}${primer ? " · predstavitveni primer" : ""}</p></header>
${telo}
${interaktivno}
<footer class="noga">Idejna zasnova, ni projekt za gradbeno dovoljenje. Pogoje OPN pred gradnjo preverite z lokacijsko informacijo občine in s projektantom.
Viri: GURS (kataster, meja parcele), PIS (OPN), ARSO (LiDAR DMR 1 m). FOTRA, Tomaž Zorc s.p. · novogradnja.fotra.net</footer>
</main>
<script>
document.getElementById("natisni").addEventListener("click", () => window.print());
const b = document.getElementById("odpri3d");
if (b) b.addEventListener("click", () => {
  const f = document.createElement("iframe");
  f.setAttribute("sandbox", "allow-scripts");
  f.title = "Interaktivni 3D model";
  f.srcdoc = JSON.parse(document.getElementById("model3d").textContent);
  b.replaceWith(f);
});
<\/script>
</body>
</html>`;
  }

  // osnova imen datotek, brez končnice
  const imeDatoteke = (naziv) => String(naziv || "projekt").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "projekt";

  window.NGIzvoz = { zOpremo, sClovekom, pogledi, zajemi3d, dokument, rastline, podatkiParcele, podatkiObjekta, kjeJe, imeDatoteke, SLOJ, eur };
})();
