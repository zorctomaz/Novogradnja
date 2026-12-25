// Izvoz projekta: vse podatke (parcela, pogoji OPN, zasnova objekta, gozdni vrt, rastline s cenami,
// slike 3D pogledov) zapakira v en samostojen HTML dokument s tiskalnim slogom (@media print),
// ki ga brskalnik shrani kot PDF (Natisni → Shrani kot PDF). Uporablja ga moj.html (gumb »Izvozi projekt«).
//   NGIzvoz.slikaj3d(html, vrtPlan?) → [{naslov, src}]   slike pogledov iz 3D strani (model.html ali sadovnjak.html)
//   NGIzvoz.dokument({...})          → besedilo HTML dokumenta (z vodnikom za gradnjo iz js/vodnik.js, če je naložen)
// Slike naredimo v izoliranem okvirju (sandbox brez dostopa do prijave): vanj vstavimo kratek modul,
// ki prestreže renderer strani (kot js/vrt-v-prizoru.js), kamero zavrti okoli točke, v katero gleda,
// in vrne posnetke platna. Če stran ne uporablja Three.js prek uvoza 'three', vrnemo vsaj privzeti pogled.
(() => {
  "use strict";
  // cenik: okvirne cene na kos (vir streznik/app/sadovnjak/cenik.json, kopijo tu osveži src/cenik.py)
  const CENIK = /*CENIK*/{"opomba":"Okvirne maloprodajne cene slovenskih drevesnic in vrtnih centrov (december 2026), brez dostave in sajenja. Pred nakupom preveri pri drevesnici.","valuta":"EUR","vrste":{"Jablana bobovec":["Malus domestica 'Bobovec'",28,"drevo"],"Jablana boskop":["Malus domestica 'Schöner aus Boskoop'",28,"drevo"],"Jablana carjevič":["Malus domestica 'Carjevič'",28,"drevo"],"Jablana jonatan":["Malus domestica 'Jonathan'",28,"drevo"],"Jablana kanadka":["Malus domestica 'Kanadska reneta'",28,"drevo"],"Jablana krivopecelj":["Malus domestica 'Krivopecelj'",28,"drevo"],"Hruška tepka":["Pyrus communis 'Tepka'",30,"drevo"],"Hruška viljamovka":["Pyrus communis 'Williams'",30,"drevo"],"Češnja":["Prunus avium",32,"drevo"],"Češplja":["Prunus domestica",26,"drevo"],"Renkloda":["Prunus domestica subsp. italica",26,"drevo"],"Kutina":["Cydonia oblonga",26,"drevo"],"Vinogradniška breskev":["Prunus persica",22,"drevo"],"Marelica":["Prunus armeniaca",28,"drevo"],"Mušmula":["Mespilus germanica",25,"sadika v loncu"],"Goumi":["Elaeagnus multiflora",18,"sadika v loncu"],"Kovačnik":["Lonicera caerulea (užitno kosteničevje)",12,"sadika v loncu"],"Sibirska akacija":["Caragana arborescens",10,"sadika"],"Aronija":["Aronia melanocarpa",9,"sadika v loncu"],"Črni ribez":["Ribes nigrum",7,"sadika v loncu"],"Rdeči ribez":["Ribes rubrum",7,"sadika v loncu"],"Josta":["Ribes × nidigrolaria",9,"sadika v loncu"],"Kosmulja":["Ribes uva-crispa",8,"sadika v loncu"],"Malina":["Rubus idaeus",4,"sadika"],"Robida brez trnov":["Rubus fruticosus 'Thornless'",8,"sadika v loncu"],"Črni bezeg":["Sambucus nigra",6,"sadika"],"Dren":["Cornus mas",7,"sadika"],"Leska":["Corylus avellana",6,"sadika"],"Rakitovec":["Hippophae rhamnoides",9,"sadika"],"Šipek":["Rosa canina",4,"sadika"],"Vinska trta":["Vitis vinifera",6,"cepljenka"],"Drobnjak":["Allium schoenoprasum",3,"lonček"],"Koper":["Anethum graveolens",2,"lonček"],"Luštrek":["Levisticum officinale",4,"lonček"],"Melisa":["Melissa officinalis",3.5,"lonček"],"Meta (v koritu)":["Mentha × piperita",3.5,"lonček"],"Meta":["Mentha × piperita",3.5,"lonček"],"Origano":["Origanum vulgare",3.5,"lonček"],"Peteršilj":["Petroselinum crispum",2,"lonček"],"Rožmarin":["Salvia rosmarinus",5,"lonček"],"Sivka":["Lavandula angustifolia",4,"lonček"],"Šetraj":["Satureja montana",3.5,"lonček"],"Timijan":["Thymus vulgaris",3.5,"lonček"],"Žajbelj":["Salvia officinalis",4,"lonček"],"Gabez":["Symphytum officinale",6,"sadika"],"Česen":["Allium sativum",0.4,"strok"],"Narcise":["Narcissus",0.5,"čebulica"],"Bela detelja":["Trifolium repens",0.5,"seme za krog"],"Boraga":["Borago officinalis",0.5,"seme za krog"],"Rman":["Achillea millefolium",3.5,"lonček"],"Gozdna jagoda":["Fragaria vesca",2.5,"lonček"],"Rabarbara":["Rheum rhabarbarum",8,"sadika"],"Ognjič":["Calendula officinalis",0.3,"seme za krog"],"Kapucinka":["Tropaeolum majus",0.3,"seme za krog"],"Topinambur":["Helianthus tuberosus",1,"gomolj"]},"sloj":{"canopy":28,"low":18,"shrub":8,"hedge":6,"herb":3.5,"guild":1}}/*KONEC*/;

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const varenUrl = (u) => /^https:\/\/[^\s"'<>]+$/.test(u || "") ? u : "";
  const st = (x, d = 0) => (Number(x) || 0).toLocaleString("sl-SI", { minimumFractionDigits: d, maximumFractionDigits: d });
  const eur = (v) => (Number(v) || 0).toLocaleString("sl-SI", { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 }) + " €";
  const STRAN = ["S", "SV", "V", "JV", "J", "JZ", "Z", "SZ"];
  const smer = (az) => az == null || isNaN(az) ? "" : STRAN[Math.round(((Number(az) % 360) + 360) % 360 / 45) % 8];
  const SLOJ = { canopy: "Visoka drevesa", low: "Nizka drevesa in dušikovci", shrub: "Grmovnice", herb: "Začimbnice", hedge: "Živa meja", guild: "Gilde pod drevesi" };

  // ------------------------------------------------ slike 3D pogledov
  // modul v okvirju: zabeleži zadnje risanje na zaslon (renderer, prizor, kamera), nato naredi poglede
  const ZAJEM = `
import * as THREE from 'three';
const zad = {};
const prej = THREE.Scene.prototype.onBeforeRender;
THREE.Scene.prototype.onBeforeRender = function (r, s, c) {
  if (c && !r.getRenderTarget()) { zad.r = r; zad.s = s; zad.c = c; zad.t = performance.now(); }
  return prej.apply(this, arguments);
};
window.__NG_ZAJEM = () => {
  const { r, s, c } = zad;
  if (!r) return null;
  const cv = r.domElement, slike = [];
  const posnemi = (naslov) => { try { r.render(s, c); slike.push({ naslov, src: cv.toDataURL('image/jpeg', 0.86) }); } catch (e) { console.warn('zajem', e); } };
  const pos = c.position.clone(), q = c.quaternion.clone(), up = c.up.clone();
  // točka, v katero gleda kamera: presečišče žarka iz sredine z vidnimi mrežami
  const ray = new THREE.Raycaster(); ray.setFromCamera(new THREE.Vector2(0, 0), c);
  const mreze = []; s.traverse((o) => { if (o.isMesh && o.visible && o.geometry && !o.isInstancedMesh) mreze.push(o); });
  let cilj = null;
  try { const h = ray.intersectObjects(mreze, false)[0]; if (h && h.distance < 5000) cilj = h.point.clone(); } catch { /* brez presečišča */ }
  if (!cilj) cilj = pos.clone().add(new THREE.Vector3(0, 0, -1).applyQuaternion(q).multiplyScalar(40));
  const odmik = pos.clone().sub(cilj), d = Math.max(5, odmik.length());
  posnemi('Privzeti pogled');
  const pogled = (naslov, p, gor = [0, 1, 0]) => { c.position.copy(p); c.up.set(...gor); c.lookAt(cilj); c.updateMatrixWorld(); posnemi(naslov); };
  const vod = Math.hypot(odmik.x, odmik.z) || d * 0.8, vis = Math.max(odmik.y, d * 0.35), kot0 = Math.atan2(odmik.x, odmik.z);
  for (const [naslov, k] of [['Pogled z nasprotne strani', Math.PI], ['Pogled s strani (levo)', Math.PI / 2], ['Pogled s strani (desno)', -Math.PI / 2]])
    pogled(naslov, new THREE.Vector3(cilj.x + Math.sin(kot0 + k) * vod, cilj.y + vis, cilj.z + Math.cos(kot0 + k) * vod));
  pogled('Tloris (pogled od zgoraj, sever zgoraj)', new THREE.Vector3(cilj.x, cilj.y + d * 1.25, cilj.z), [0, 0, -1]);
  c.position.copy(pos); c.quaternion.copy(q); c.up.copy(up); c.updateMatrixWorld();
  try { r.render(s, c); } catch { /* naslednja slika */ }
  return slike;
};`;
  // klasični skript na začetku strani: platna WebGL ohranijo sliko, da jo lahko preberemo tudi brez Three.js
  const OHRANI = `(() => { const g = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (t, o) { if (/webgl/i.test(t)) o = Object.assign({}, o, { preserveDrawingBuffer: true }); return g.call(this, t, o); };
window.addEventListener('message', (e) => {
  if (!e.data || e.data.ng !== 'zajemi') return;
  let slike = null;
  try { slike = window.__NG_ZAJEM ? window.__NG_ZAJEM() : null; } catch (x) { console.warn('zajem', x); }
  if (!slike || !slike.length) {
    const cv = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0];
    slike = cv ? [{ naslov: 'Pogled', src: cv.toDataURL('image/jpeg', 0.86) }] : [];
  }
  parent.postMessage({ ng: 'slike', slike }, '*');
});
for (const t of ['pointermove', 'input', 'resize']) setTimeout(() => { try { window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event(t)); } catch {} }, 300);
})();`;

  const vstaviNaKonec = (html, kos) => {
    const i = html.toLowerCase().lastIndexOf("</body>");
    return i >= 0 ? html.slice(0, i) + kos + html.slice(i) : html + kos;
  };
  const vstaviNaZacetek = (html, kos) => {
    const m = html.match(/<head[^>]*>/i);
    return m ? html.replace(m[0], m[0] + kos) : kos + html;
  };
  const brezKonca = (s) => s.replace(/<\/script/gi, "<\\/script");

<<<<<<< HEAD
  // oprema ne sme zapirati vrat (js/oprema.js), enako kot v ogledu
  async function zOpremo(html) {
    if (!html.includes("userData.furn")) return html;
    try {
      const r = await fetch("js/oprema.js?v=20261225a");
      return r.ok ? vstaviNaKonec(html, `<script type="module">${brezKonca(await r.text())}<\/script>`) : html;
    } catch { return html; }
  }

  // sosednje stavbe v že narejenih modelih: samo tlorisni obris
  async function sosedje(html) {
    try {
      const r = await fetch("js/sosedje-tloris.js?v=20261225a");
      if (r.ok) return vstaviNaKonec(html, `<script type="module">${brezKonca(await r.text())}<\/script>`);
    } catch { /* ostanejo, kot jih je narisala stran */ }
    return html;
  }

=======
>>>>>>> parent of 5b045be (Merge pull request #88 from zorctomaz/claude/project-thread-8yz2jz)
  // html: 3D stran; vrt: {plants, guild, swales, stats} za vrt v prizoru objekta (ali null)
  async function slikaj3d(html, vrt, obStanju) {
    let stran = vstaviNaZacetek(html, `<script>${OHRANI}<\/script>`);
    let kos = `<script type="module">${brezKonca(ZAJEM)}<\/script>`;  // pred vrtom, da vrt ohrani naš prestreznik
    if (vrt) {
      try {
        const r = await fetch("js/vrt-v-prizoru.js?v=20261225a");
        if (r.ok) kos += `<script>window.__NG_VRT=${JSON.stringify(vrt).replace(/</g, "\\u003c")};<\/script><script type="module">${brezKonca(await r.text())}<\/script>`;
      } catch { /* brez vrta */ }
    }
    stran = vstaviNaKonec(stran, kos);
    // okvir mora biti viden, sicer brskalnik ne riše: prekrivni sloj s sporočilom
    const sloj = document.createElement("div");
    sloj.setAttribute("role", "status");
    sloj.style.cssText = "position:fixed;inset:0;z-index:9999;background:rgba(74,47,34,.92);color:#f3efe8;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;font:16px/1.4 Inter,system-ui,sans-serif;padding:20px;text-align:center";
    const nap = document.createElement("p"); nap.style.margin = "0"; nap.textContent = "Pripravljam slike 3D pogledov …";
    const okv = document.createElement("div"); okv.style.cssText = "width:min(92vw,640px);aspect-ratio:3/2;overflow:hidden;border-radius:12px;background:#4a2f22";
    const f = document.createElement("iframe");
    f.setAttribute("sandbox", "allow-scripts");
    f.style.cssText = "width:1200px;height:800px;border:0;transform-origin:0 0";
    okv.appendChild(f); sloj.append(nap, okv); document.body.appendChild(sloj);
    const prilagodi = () => { f.style.transform = `scale(${okv.clientWidth / 1200})`; };
    prilagodi();
    if (obStanju) obStanju("Pripravljam slike 3D pogledov …");
    try {
      return await new Promise((ok) => {
        let konec = false;
        const zakljuci = (v) => { if (konec) return; konec = true; window.removeEventListener("message", sp); clearTimeout(t); ok(v); };
        const sp = (e) => { if (e.source === f.contentWindow && e.data && e.data.ng === "slike") zakljuci(Array.isArray(e.data.slike) ? e.data.slike.filter((s) => /^data:image\/jpeg;base64,/.test(s.src)) : []); };
        window.addEventListener("message", sp);
        const t = setTimeout(() => zakljuci([]), 45000);
        // stran pustimo nekaj sekund, da naloži knjižnice, teren in vrt, nato prosimo za posnetke
        f.addEventListener("load", () => setTimeout(() => { if (!konec) f.contentWindow.postMessage({ ng: "zajemi" }, "*"); }, vrt ? 9000 : 6000));
        f.srcdoc = stran;
      });
    } finally { sloj.remove(); }
  }

  // ------------------------------------------------ deli dokumenta
  function delParcela(n, opn, z3d, vrt) {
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
    const vrst = vr.filter(([, v]) => v !== undefined && v !== null && v !== "").map(([k, v]) => `<tr><th>${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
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
  function delObjekt(n, z3d) {
    const o = n.objekt || {}, zelje = Array.isArray(n.zelje) ? n.zelje : [];
    const vr = OBJEKT.filter(([k]) => o[k] !== undefined && o[k] !== "").map(([k, oz, en]) => `<tr><th>${esc(oz)}</th><td>${esc(typeof o[k] === "number" ? st(o[k], o[k] % 1 ? 1 : 0) : o[k])}${en || ""}</td></tr>`).join("");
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
    const skupine = ["canopy", "low", "shrub", "herb", "hedge", "guild"].filter((k) => po[k]).map((k) => {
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
    const povz = [cnt.canopy && `${cnt.canopy} visokih dreves`, cnt.low && `${cnt.low} nizkih dreves`, cnt.shrub && `${cnt.shrub} grmovnic`, cnt.hedge && `${cnt.hedge} rastlin žive meje`, cnt.herb && `${cnt.herb} začimbnic`, s.guild && `${s.guild} rastlin v gildah`, s.swales && `${s.swales} jarkov po plastnicah`].filter(Boolean).join(", ");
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

  // projekt: {naziv, nastavitve}; opn: rezultat opravila opn; z3d: rezultat »zgradi« (lahko null);
  // modelHtml: besedilo 3D strani za interaktivni ogled (lahko null); vrt: {rezultat, plan} ali null; slike: [{naslov, src}]
  function dokument({ projekt, opn, z3d, modelHtml, vrt, slike, primer }) {
    const n = (projekt && projekt.nastavitve) || {}, naziv = (projekt && projekt.naziv) || "Projekt";
    const dan = new Date().toLocaleDateString("sl-SI", { day: "numeric", month: "long", year: "numeric" });
    const par = n.parcela || {}, o = opn && opn.parcela;
    const kje = [(o && o.st) || par.st ? `parcela ${(o && o.st) || par.st}` : "", (o && o.ko) || par.ko ? `k. o. ${(o && o.ko) || par.ko}` : "", (o && o.obcina) || par.obcina ? `Občina ${(o && o.obcina) || par.obcina}` : ""].filter(Boolean).join(", ");
    const imaObjekt = (projekt && (projekt.funkcije || []).includes("model3d")) || z3d;
    const imaVrt = (projekt && (projekt.funkcije || []).includes("sadovnjak")) || vrt;
    let telo = delParcela(n, opn, z3d, vrt) + delOpn(opn);
    if (imaObjekt) telo += delObjekt(n, z3d);
    telo += delSlike(slike);
    if (imaVrt) telo += delVrt(vrt, slike && slike.length ? 5 : 4);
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

  const imeDatoteke = (naziv) => (String(naziv || "projekt").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase() || "projekt") + ".html";

<<<<<<< HEAD
  window.NGIzvoz = { sosedje, zOpremo, slikaj3d, dokument, rastline, imeDatoteke };
=======
  window.NGIzvoz = { slikaj3d, dokument, rastline, imeDatoteke };
>>>>>>> parent of 5b045be (Merge pull request #88 from zorctomaz/claude/project-thread-8yz2jz)
})();
