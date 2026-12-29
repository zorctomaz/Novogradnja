// Pohištvo po meri v 3D modelu: izmeri prostore, postavi kose ob prosto steno in jih nariše iz istih plošč kot popis za razrez
// (js/pohistvo-izracun.js). ogled.html ta modul vstavi v 3D stran za js/instalacije.js, ki prebere stavbo (window.__NG_STAVBA).
//   sem:  { ng:'pohistvo', n:{ odprto, material, kosi:[…] }, premakni:{ id, kam:'stena'|'levo'|'desno' } }   (js/pohistvo-nastavitve.js)
//   nazaj: { ng:'pohistvoStanje', sobe:[{ k, ime, mere, kosi }], lege:{ id: lega }, opombe:{ id: besedilo } } ali { napaka }
// Lega je v oseh objekta (m): sredina hrbta kosa (x, z), tla (y) in smer od stene v sobo (nx, nz).
import * as THREE from 'three';

const P = window.NGPohistvoIzracun, C = 0.05;
const ZAMENLJIVO = [['postelja', /postelj/i], ['omara', /omara|garderob/i], ['regal', /regal|polic|knjižn/i], ['komoda', /komod|predalnik/i], ['omarica', /omaric|tv.?element/i], ['miza', /\bmiza\b/i]];
const NI_POHISTVO = /hladil|elektr|kopaln|umivaln|kuhinj|zgornj|viseč|razdeln|vino|sod\b/i;
let prizor = null, stanje = null, skupina = null, stenSobe = new Map(), skriti = new Map();

const prej = THREE.Scene.prototype.onBeforeRender;
THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (camera && !renderer.getRenderTarget()) {
    if (!prizor) { prizor = scene; if (stanje) setTimeout(uveljavi, 60); }
    // kos je viden skupaj s svojo etažo; opremo, ki jo nadomešča, stran sme medtem znova prikazati
    if (skupina && scene === prizor) for (const g of skupina.children) g.visible = vidna(g.userData.vzorec);
    for (const o of skriti.keys()) o.visible = false;
  }
  return prej.apply(this, arguments);
};
addEventListener('message', (e) => {
  if (e.source !== parent || !e.data || e.data.ng !== 'pohistvo') return;
  stanje = { ...e.data.n, premakni: e.data.premakni }; if (prizor) uveljavi(); else zbudi();
});
function zbudi() { for (const t of ['pointermove', 'input']) { window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event(t)); } }
const vidna = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

function uveljavi() {
  const n = stanje; if (!n) return;
  if (!n.odprto && !n.kosi.length && !skupina) return;
  try {
    const S = window.__NG_STAVBA(); S.sobe.forEach((s) => { s.k ??= `${s.E.i}:${s.ime}`; });
    pocisti(S);
    const lege = {}, opombe = {}, postavljeni = [];
    for (const vnos of n.kosi) {
      const k = P.uredi(vnos), s = k && S.sobe.find((q) => q.k === k.soba); if (!k) continue;
      if (!s) { if (k.soba) opombe[k.id] = 'Tega prostora v prikazanem modelu ni, zato kos ni narisan. V popisu ostane.'; continue; }
      let l = k.lega, izvirnik = null;
      if (k.zamenja) {
        izvirnik = s.kosi.filter((q) => q.ime === k.zamenja.ime).sort((a, b) => razdalja(a, k.zamenja) - razdalja(b, k.zamenja))[0];
        if (izvirnik && razdalja(izvirnik, k.zamenja) < 0.6) { skriti.set(izvirnik.o, izvirnik.o.visible); izvirnik.skrit = true; }
      }
      const premik = n.premakni && n.premakni.id === k.id ? n.premakni.kam : '';
      const drugi = postavljeni.concat(n.kosi.filter((q) => q.id !== k.id && q.soba === k.soba && q.lega && !postavljeni.some((p) => p.id === q.id)).map((q) => ({ id: q.id, r: odtis(q.lega, P.uredi(q).mere) })));
      if (l && !premik && !k.zamenja && !velja(S, s, l, k, drugi)) l = null;
      if (l && k.zamenja && S.sobe.every((q) => q !== s || q.E.soba[S.M.c(l.x + l.nx * 0.3, l.z + l.nz * 0.3)] !== q.i)) l = null;
      if (premik === 'stena' || !l) {
        const v = mesta(S, s, k, drugi); let i = 0;
        if (l && v.length) { const zdaj = v.findIndex((q) => q.nx === l.nx && q.nz === l.nz && Math.abs((q.x - l.x) * l.nx + (q.z - l.z) * l.nz) < 0.15); i = (zdaj + 1) % v.length; }
        if (v.length) l = v[i]; else if (premik) opombe[k.id] = 'Druge proste stene za ta kos v prostoru ni.'; else opombe[k.id] = 'Kos s temi merami v prostoru ne najde proste stene (vrata, okna, druga oprema), zato ni narisan. Zmanjšajte mere ali odstranite drug kos.';
      } else if (premik) {
        const d = premik === 'levo' ? -0.1 : 0.1, q = { ...l, x: l.x + l.nz * d, z: l.z - l.nx * d };   // levo in desno, kot kos gledamo iz sobe
        if (velja(S, s, q, k, drugi)) l = q; else opombe[k.id] = 'V to smer ni več prostora.';
      }
      if (!l) continue;
      lege[k.id] = l = { x: krog(l.x), z: krog(l.z), y: krog(l.y ?? tla(S, s, l.x + l.nx * 0.2, l.z + l.nz * 0.2)), nx: l.nx, nz: l.nz };
      const strop = visina(S, s, odtis(l, k.mere)) + s.E.f - l.y;
      if (k.mere[1] / 1000 > strop + 0.005) opombe[k.id] = `Kos je previsok: strop je tu na ${cm(strop)} cm.`;
      else if (k.mere[1] / 1000 > strop - 0.04 && k.tip !== 'miza') opombe[k.id] = `Do stropa ostaneta manj kot 4 cm (strop ${cm(strop)} cm), zato omare ne boste mogli postaviti pokonci. Znižajte jo ali jo sestavite stoje.`;
      postavljeni.push({ id: k.id, r: odtis(l, k.mere) }); narisi(S, s, k, l, n.material);
    }
    parent.postMessage({ ng: 'pohistvoStanje', sobe: S.sobe.map((s) => opisSobe(S, s)), lege, opombe }, '*');
  } catch (e) {
    console.warn('pohistvo', e);
    parent.postMessage({ ng: 'pohistvoStanje', napaka: (e.zaUporabnika && 'V tem 3D modelu prostorov ni mogoče izmeriti. Mere kosov lahko vpišete sami; pomaga tudi nova obdelava modela.') || 'Pohištva v tem modelu ni bilo mogoče prikazati. Mere kosov lahko vpišete sami.' }, '*');
  }
  stanje.premakni = null; zbudi();
}
const krog = (x) => Math.round(x * 1000) / 1000, cm = (x) => String(Math.round(x * 1000) / 10).replace('.', ',');
const razdalja = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
function pocisti() {
  for (const [o, v] of skriti) o.visible = v; skriti = new Map();
  for (const s of window.__NG_STAVBA().sobe) for (const k of s.kosi) k.skrit = false;
  if (skupina) { prizor.remove(skupina); skupina.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); skupina = null; }
}

// ---------------------------------------------------------------- mere prostora
// razdalja do najbližje ploskve v smeri (vodoravno na dani višini ali navpično); mreža prostora je na 5 cm, žarek pa je točen
function zarek(S, x, y, z, dx, dy, dz, najvec) {
  let naj = najvec;
  for (const { T, b, steklo } of S.deli) {
    if (steklo || !seka(b, x, y, z, dx, dy, dz, naj)) continue;
    for (let t = 0; t < T.length; t += 9) {
      const e1x = T[t + 3] - T[t], e1y = T[t + 4] - T[t + 1], e1z = T[t + 5] - T[t + 2], e2x = T[t + 6] - T[t], e2y = T[t + 7] - T[t + 1], e2z = T[t + 8] - T[t + 2];
      const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-9) continue;
      const sx = x - T[t], sy = y - T[t + 1], sz = z - T[t + 2], u = (sx * px + sy * py + sz * pz) / det; if (u < -1e-6 || u > 1 + 1e-6) continue;
      const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (dx * qx + dy * qy + dz * qz) / det; if (v < -1e-6 || u + v > 1 + 1e-6) continue;
      const d = (e2x * qx + e2y * qy + e2z * qz) / det; if (d > 1e-4 && d < naj) naj = d;
    }
  }
  return naj;
}
function seka(b, x, y, z, dx, dy, dz, n) {
  for (const [o, d, a, c] of [[x, dx, b.min.x, b.max.x], [y, dy, b.min.y, b.max.y], [z, dz, b.min.z, b.max.z]]) { const e = o + d * n; if (Math.max(o, e) < a - 1e-6 || Math.min(o, e) > c + 1e-6) return false; }
  return true;
}
// ravne stene prostora: { nx, nz, p: lega ploskve, a, b: od–do vzdolž stene }
function stene(S, s) {
  if (stenSobe.has(s)) return stenSobe.get(s);
  const { M } = S, f = s.E.f, v = [], skupine = new Map();
  for (const w of s.stene) { const p = w.nx ? w.x : w.z, k = [w.nx, w.nz, Math.round(p / C)].join(); (skupine.get(k) || skupine.set(k, []).get(k)).push(w); }
  for (const g of skupine.values()) {
    const { nx, nz } = g[0], t = (w) => (nx ? w.z : w.x); g.sort((a, b) => t(a) - t(b));
    let od = 0;
    for (let i = 1; i <= g.length; i++) if (i === g.length || t(g[i]) - t(g[i - 1]) > C * 1.5) {
      const del = g.slice(od, i), sr = del[del.length >> 1], a = t(del[0]), b = t(del[del.length - 1]); od = i;
      if (b - a < 0.1) continue;
      // ploskev stene: najbližja na treh višinah (obloga ali letev štrli v prostor)
      const x = sr.x + nx * 0.2, z = sr.z + nz * 0.2, d = Math.min(...[0.3, 1, 1.35].map((h) => zarek(S, x, f + h, z, -nx, 0, -nz, 0.5)));
      if (d > 0.45) continue;
      const p = (nx ? x : z) - (nx || nz) * d;
      // konca: do prečne stene natančno, sicer do odprtine
      const kon = (smer, rob) => { const m = (a + b) / 2, l = Math.abs(rob - m), q = zarek(S, nx ? p + nx * 0.04 : m, f + 1, nx ? m : p + nz * 0.04, nx ? 0 : smer, 0, nx ? smer : 0, l + 0.3); return m + smer * (q < l + 0.29 ? q : l + C * 1.5); };
      v.push({ nx, nz, p, a: kon(-1, a), b: kon(1, b) });
    }
  }
  stenSobe.set(s, v); return v;
}
function tla(S, s, x, z) { const f = s.E.f, d = zarek(S, x, f + 0.9, z, 0, -1, 0, 1.3); return d < 1.25 ? f + 0.9 - d : f; }
// višina stropa nad odtisom (poševna mansarda: najnižja točka), merjena od tal etaže
function visina(S, s, r) {
  let h = 99; const q = 0.03;
  for (const x of [r[0] + q, (r[0] + r[1]) / 2, r[1] - q]) for (const z of [r[2] + q, (r[2] + r[3]) / 2, r[3] - q]) h = Math.min(h, 0.5 + zarek(S, x, s.E.f + 0.5, z, 0, 1, 0, 6));
  return h > 6 ? s.h : h;
}
function opisSobe(S, s) {
  const v = stene(S, s), meja = (nx, nz, f) => { const q = v.filter((w) => w.nx === nx && w.nz === nz).map((w) => w.p); return q.length ? f(...q) : null; };
  const cx = s.cel.map((c) => S.M.xz(c)), x0 = meja(1, 0, Math.min) ?? Math.min(...cx.map((q) => q[0])), x1 = meja(-1, 0, Math.max) ?? Math.max(...cx.map((q) => q[0])), z0 = meja(0, 1, Math.min) ?? Math.min(...cx.map((q) => q[1])), z1 = meja(0, -1, Math.max) ?? Math.max(...cx.map((q) => q[1]));
  const [a, b] = [x1 - x0, z1 - z0].sort((p, q) => q - p), sr = s.sred, notri = s.E.soba[S.M.c(...sr)] === s.i ? sr : S.M.xz(s.cel[s.cel.length >> 1]);
  s.visina ??= visina(S, s, [notri[0], notri[0], notri[1], notri[1]]) + s.E.f - tla(S, s, ...notri);
  const kosi = s.kosi.map((k) => {
    const t = !NI_POHISTVO.test(k.ime) && ZAMENLJIVO.find(([, r]) => r.test(k.ime)); if (!t) return null;
    const l = obSteni(v, k, t[0] === 'postelja'), sir = l.nx ? k.b.max.z - k.b.min.z : k.b.max.x - k.b.min.x, g = l.nx ? k.b.max.x - k.b.min.x : k.b.max.z - k.b.min.z;
    return { ime: k.ime, x: krog(k.x), z: krog(k.z), tip: t[0], skrit: !!k.skrit, mere: [sir, k.b.max.y - k.b.min.y, g].map((q) => Math.floor(q * 100 + 0.01) * 10), lega: { x: krog(l.x), z: krog(l.z), nx: l.nx, nz: l.nz } };
  }).filter(Boolean);
  return { k: s.k, ime: s.ime, etaza: s.E.i, mere: [a, b, s.visina].map((q) => Math.round(q * 1000)), povrsina: Math.round(s.a * 10) / 10, pravokotna: s.a > a * b * 0.93, kosi };
}
// hrbet obstoječega kosa je stran, ki je najbližja steni; v kotu odloči oblika (omara je širša kot globoka, postelja obratno)
function obSteni(v, k, postelja) {
  const { b } = k, sx = b.max.x - b.min.x, sz = b.max.z - b.min.z; let naj = null, d = Infinity;
  for (const [nx, nz, p, x, z] of [[1, 0, b.min.x, b.min.x, k.z], [-1, 0, b.max.x, b.max.x, k.z], [0, 1, b.min.z, k.x, b.min.z], [0, -1, b.max.z, k.x, b.max.z]]) for (const w of v) {
    if (w.nx !== nx || w.nz !== nz) continue; const t = nx ? z : x; if (t < w.a || t > w.b) continue;
    const q = Math.abs(p - w.p) + ((nx ? sz < sx : sx < sz) !== !!postelja ? 0.3 : 0); if (q < d) { d = q; naj = { nx, nz, x, z }; }
  }
  return naj || { nx: 0, nz: 1, x: k.x, z: b.min.z };
}

// ---------------------------------------------------------------- postavitev
function odtis(l, [S, , G]) { const s = S / 2000, g = G / 1000; return l.nx ? [Math.min(l.x, l.x + l.nx * g), Math.max(l.x, l.x + l.nx * g), l.z - s, l.z + s] : [l.x - s, l.x + s, Math.min(l.z, l.z + l.nz * g), Math.max(l.z, l.z + l.nz * g)]; }
const seKrizata = (a, b, r = 0) => Math.min(a[1], b[1]) - Math.max(a[0], b[0]) > 0.005 - r && Math.min(a[3], b[3]) - Math.max(a[2], b[2]) > 0.005 - r;
function velja(S, s, l, k, drugi) {
  const r = odtis(l, k.mere), h = k.mere[1] / 1000, { M } = S, E = s.E;
  // cel odtis v prostoru; 6 cm ob robu je lahko že celica stene
  for (let x = r[0] + 0.06; x <= r[1] - 0.06 + 1e-6; x += C) for (let z = r[2] + 0.06; z <= r[3] - 0.06 + 1e-6; z += C) if (E.soba[M.c(x, z)] !== s.i) return false;
  for (const w of stene(S, s)) { const od = w.nx ? r[0] : r[2], d = w.nx ? r[1] : r[3], a = w.nx ? r[2] : r[0], b = w.nx ? r[3] : r[1], n = w.nx || w.nz; if (Math.min(b, w.b) - Math.max(a, w.a) > 0.01 && od < w.p - 0.005 && d > w.p + 0.005 && (n > 0 ? w.p - od : d - w.p) < 0.3) return false; }
  // vrata in prehodi: prosto za krilo in hojo
  for (const v of E.vrata) { const g = Math.min(1, v.d - v.l) + v.t, a = v.xz(v.l - 0.05, -g), b = v.xz(v.d + 0.05, g); if (v.sobe.includes(s.i) && seKrizata(r, [a[0], b[0], a[1], b[1]])) return false; }
  // okno: nizek kos sme pod okno
  if (h > 0.85) for (const o of E.okna) { const w = o.w / 2; if (l.nx ? Math.abs(o.x - l.x) < 0.45 && Math.abs(o.z - l.z) < w + k.mere[0] / 2000 : Math.abs(o.z - l.z) < 0.45 && Math.abs(o.x - l.x) < w + k.mere[0] / 2000) return false; }
  for (const q of s.kosi) if (!q.skrit && q.b.min.y < E.f + h && q.b.max.y > E.f + 0.05 && seKrizata(r, [q.b.min.x, q.b.max.x, q.b.min.z, q.b.max.z])) return false;
  return !drugi.some((q) => seKrizata(r, q.r)) && visina(S, s, r) >= h - 0.005;
}
// najboljše mesto ob vsaki steni, od najboljšega; prednost ima kot in prosto pred kosom
function mesta(S, s, k, drugi) {
  const w = k.mere[0] / 1000, g = k.mere[2] / 1000, v = [];
  for (const q of stene(S, s)) {
    if (q.b - q.a < w) continue; let naj = null;
    const n = Math.max(1, Math.ceil((q.b - q.a - w) / 0.1));
    for (let i = 0; i <= n; i++) {
      const t = q.a + w / 2 + (q.b - q.a - w) * i / n, l = q.nx ? { x: q.p, z: t, nx: q.nx, nz: 0 } : { x: t, z: q.p, nx: 0, nz: q.nz };
      let c = k.tip === 'postelja' ? Math.abs(t - (q.a + q.b) / 2) : Math.min(t - w / 2 - q.a, q.b - t - w / 2); if (naj && c >= naj.c) continue;
      if (!velja(S, s, l, k, drugi)) continue;
      // 60 cm pred kosom naj bo prosto za odpiranje in hojo
      const pred = odtis({ ...l, x: l.x + l.nx * g, z: l.z + l.nz * g }, [k.mere[0], 0, 600]);
      if (drugi.some((o) => seKrizata(pred, o.r)) || s.kosi.some((o) => !o.skrit && seKrizata(pred, [o.b.min.x, o.b.max.x, o.b.min.z, o.b.max.z])) || s.E.soba[S.M.c((pred[0] + pred[1]) / 2, (pred[2] + pred[3]) / 2)] !== s.i) c += 5;
      if (!naj || c < naj.c) naj = { ...l, c };
    }
    if (naj) v.push(naj);
  }
  return v.sort((a, b) => a.c - b.c);
}

// ---------------------------------------------------------------- izris
function narisi(S, s, k, l, material) {
  if (!skupina) { skupina = new THREE.Group(); skupina.name = 'Pohištvo po meri'; skupina.matrixAutoUpdate = false; skupina.matrix.copy(S.glavni.matrixWorld); prizor.add(skupina); }
  const g = new THREE.Group(), clip = S.clip || [], barva = (P.MATERIALI[material] || P.MATERIALI.bela).barva; g.name = P.TIPI[k.tip].ime; g.userData.vzorec = s.E.vzorec;
  const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.65, clippingPlanes: clip, ...o });
  const M = { plosca: mat(barva), celo: mat(new THREE.Color(barva).multiplyScalar(0.94)), hrbet: mat('#d8cfbf'), dno: mat('#d9bd8f'), drog: mat('#b8bcc0', { metalness: 0.8, roughness: 0.3 }), rocaj: mat('#4a4a48', { metalness: 0.6, roughness: 0.4 }), lezisce: mat('#f4f2ee', { roughness: 0.95 }) };
  const kocka = new THREE.BoxGeometry(1, 1, 1), kvader = (b, m) => { const q = new THREE.Mesh(kocka, m); q.scale.set(b[3] / 1000, b[4] / 1000, b[5] / 1000); q.position.set((b[0] + b[3] / 2 - k.mere[0] / 2) / 1000, (b[1] + b[4] / 2) / 1000, (b[2] + b[5] / 2) / 1000); q.castShadow = q.receiveShadow = true; g.add(q); };
  const { deli } = P.sestavi(k);
  for (const q of deli) {
    const vrata = q.ime === 'Vrata', celo = q.ime === 'Čelo predala'; kvader(q.b, vrata || celo ? M.celo : M[q.mat]);
    const [x, y, z, w, h, d] = q.b;
    if (vrata) { const levo = Math.round(x / w) % 2 === 1; kvader([levo ? x + 30 : x + w - 42, y + h / 2 - Math.min(80, h / 4), z + d, 12, Math.min(160, h / 2), 20], M.rocaj); }
    if (celo) kvader([x + w / 2 - 70, y + h / 2 - 6, z + d, 140, 12, 20], M.rocaj);
  }
  if (k.tip === 'postelja') kvader([P.T + 10, 235, P.T + 10, k.mere[0] - 2 * P.T - 20, 220, k.mere[2] - 2 * P.T - 20], M.lezisce);
  g.position.set(l.x + l.nx * 0.001, l.y, l.z + l.nz * 0.001); g.rotation.y = Math.atan2(l.nx, l.nz); skupina.add(g); skupina.updateMatrixWorld(true);
}
