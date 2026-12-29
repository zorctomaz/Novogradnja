// Idejna zasnova instalacij v 3D modelu objekta: elektrika, vodovod, kanalizacija, ogrevanje, prezračevanje, sončna elektrarna.
// ogled.html ta modul vstavi v 3D stran. Ničesar ne potrebuje od Claude: prostore, stene, vrata, okna, opremo in strešine
// prebere iz prizora (kot js/oprema.js), zato deluje tudi pri že narejenih modelih. Načrt (<script id="nacrt">), če je v strani,
// da prostorom imena in namen. Trase so najkrajše poti po tlorisni mreži ob stenah, količine pa so preštete iz narisanih tras.
//   sem:  { ng:'instalacije', n:{ vklop, popis, prosojno, sloji:{…}, ogrevanje, sonce, polnilnica } }   (js/instalacije-nastavitve.js;
//           popis: izračunaj popis, tudi ko napeljave niso prikazane; paneli: sončni paneli in naprave ostanejo vidni tudi brez vklopa;
//           vidno: brez vklopa ostanejo na stenah in stropu vtičnice, stikala in luči v naravnem videzu, hiša je polna)
//   nazaj: { ng:'instalacijeStanje', popis:{ sloji, opozorila } } ali { napaka };  { ng:'instalacijeGumb', da } ob kliku na gumb »Instalacije« v pogledu
// Izvoz (js/izvoz.js, js/izvoz-instalacije.js) isto zasnovo prebere kot risbo: window.__NG_INST.nacrt(n, prizor) → tlorisi, znaki, cevi, tokokrogi, prostori.
// Modula ne sme motiti sprehod (trki), izvoz in zum: vse je v svoji skupini neposredno v prizoru.
import * as THREE from 'three';

const C = 0.05;                                   // m, celica mreže
const [ZID, STEKLO] = [1, 2];
const BARVE = { razsvetljava: '#f2c230', vticnice: '#e8632c', mocnostni: '#c0261f', hladna: '#2f7fd6', topla: '#d8344a', odtok: '#8a5a2b', zrak: '#9a8f80',
  dovod: '#d9534a', povratek: '#3f74c9', svez: '#35a97c', odpadni: '#b98a3a', sonce: '#20344f', dc: '#111111' };
const PANEL = [1.13, 1.76, 0.45];                 // m, m, kWp
const DONOS = 1120;                               // kWh/kWp na leto, jug 30°, osrednja Slovenija (PVGIS)
const STREHA = -2;                                // »etaža« napeljave, ki je vidna skupaj s streho
const W_M2 = 45;                                  // W/m², ocena toplotnih izgub novogradnje

let prizor = null, stavba = null, skupina = null, nast = null, prosojni = null;
const prej = THREE.Scene.prototype.onBeforeRender;
THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (camera && !renderer.getRenderTarget()) {
    if (!prizor) { prizor = scene; if (nast) setTimeout(uveljavi, 50); }
    if (skupina && scene === prizor) for (const g of skupina.children) if (g.userData.vzorec) g.visible = g.userData.vklop && vidna(g.userData.vzorec);
  }
  return prej.apply(this, arguments);
};
addEventListener('message', (e) => {
  if (e.source !== parent || !e.data || e.data.ng !== 'instalacije') return;
  nast = e.data.n; if (prizor) uveljavi(); else zbudi();
});
// stran zamenja materiale (kritina) ali jih skrije: prosojnost uskladimo po vsakem kliku
// (izklop lahko pride pred časovnikom, zato ta upošteva trenutno izbiro)
document.addEventListener('click', () => { if (prosojni) setTimeout(() => { prosojnost(jeProsojna()); zbudi(); }, 0); });
const jeProsojna = () => !!nast.vklop && nast.prosojno !== false;
function zbudi() { for (const t of ['pointermove', 'input']) { window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event(t)); } }
const vidna = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };

// prostori, stene, vrata in oprema za js/pohistvo.js; stavba se prebere enkrat za oba
window.__NG_STAVBA = () => { if (!prizor) throw napaka('3D model se še nalaga.'); return stavba ||= preberi(prizor); };

let zadnjiKljuc = '', popis = null;
function uveljavi() {
  if (!nast) return;
  try {
    const paneli = !!nast.paneli && nast.sonce !== 'brez' && nast.sloji.sonce !== false;
    if (nast.vklop || nast.popis || nast.vidno || paneli) {
      if (!stavba) stavba = preberi(prizor);
      // za same vtičnice, stikala in luči tras ne iščemo (to je počasni del), da se model odpre hitro
      const samoVidno = !nast.vklop && !nast.popis && !nast.paneli, izbire = JSON.stringify([nast.ogrevanje, nast.sonce, nast.polnilnica]), kljuc = (samoVidno ? 'vidno' : '') + izbire;
      if (!skupina || (kljuc !== zadnjiKljuc && !(samoVidno && zadnjiKljuc === izbire))) {
        if (skupina) { prizor.remove(skupina); skupina.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } }); }
        const Z = zasnuj(stavba, nast, samoVidno);
        skupina = narisi3D(Z, stavba); prizor.add(skupina); skupina.updateMatrixWorld(true);
        zadnjiKljuc = kljuc; popis = samoVidno ? null : Z.popis; if (popis) window.__NG_INSTALACIJE = popis;
      }
    }
    if (skupina) {
      skupina.visible = !!nast.vklop || !!nast.vidno || paneli;
      // naravni videz (vidno: 1 vtičnice, stikala in luči, 2 naprave) nadomesti barvne znake, ko instalacije niso vklopljene
      const kaze = (u) => u.vidno ? !nast.vklop && !!nast.vidno && (u.vidno === 1 || !!nast.paneli) : !!nast.vklop || (u.paneli === true && !!nast.paneli);
      for (const g of skupina.children) { g.userData.vklop = nast.sloji[g.userData.sloj] !== false && kaze(g.userData); g.visible = g.userData.vklop; }
    }
    if (stavba) prosojnost(jeProsojna());
    if (popis && (nast.vklop || nast.popis)) parent.postMessage({ ng: 'instalacijeStanje', popis }, '*');
    oznaciGumb(!!nast.vklop);
  } catch (e) {
    console.warn('instalacije', e); oznaciGumb(false);
    if (nast.vklop || nast.popis) parent.postMessage({ ng: 'instalacijeStanje', napaka: e.zaUporabnika || 'Instalacij za ta model ni bilo mogoče zasnovati.' }, '*');
  }
  zbudi();
}

// gumb »Instalacije« v desni skupini gumbov (kot »Gozdni vrt« v js/vrt-v-prizoru.js); stoji nad »Izkop«.
// Izbiro shrani konfigurator v projekt, zato gumb le sporoči klik, stanje pa dobi nazaj s sporočilom »instalacije«.
const gumb = document.createElement('button');
function oznaciGumb(da) { gumb.setAttribute('aria-pressed', da); gumb.style.background = da ? '#b35234' : '#6b4f3f'; }
if (parent !== window && !document.documentElement.classList.contains('tour')) {
  gumb.type = 'button'; gumb.textContent = 'Instalacije'; gumb.title = 'Vklop ali izklop instalacij v tem projektu';
  gumb.style.cssText = 'order:3;min-height:36px;padding:0 14px 0 12px;border-radius:999px 0 0 999px;border:0;box-shadow:0 3px 12px rgba(0,0,0,.3);color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer';
  oznaciGumb(false);
  gumb.addEventListener('click', () => { const da = gumb.getAttribute('aria-pressed') !== 'true'; oznaciGumb(da); parent.postMessage({ ng: 'instalacijeGumb', da }, '*'); });
  let g = document.getElementById('ngDesno');
  if (!g) {
    g = document.createElement('div'); g.id = 'ngDesno';
    g.style.cssText = 'position:fixed;right:0;bottom:calc(50% + 82px);z-index:2147483646;display:flex;flex-direction:column;gap:6px;align-items:flex-end;font:13px/1.35 system-ui,sans-serif';
    document.body.appendChild(g);
  }
  g.prepend(gumb);
}

// hiša postane prosojna, da se vidijo napeljave v stenah in tleh; vsak material dobi po izklopu svoje vrednosti.
// Izvirne vrednosti so v materialu samem, zato jih imajo tudi kopije, ki jih stran medtem naredi (clone), in se tudi te vrnejo.
const naMaterialih = (f) => { for (const k of stavba.koreni) k.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (m) f(m); }); };
function prosojnost(da) {
  if (!da) { if (prosojni) { prosojni.forEach(povrni); naMaterialih(povrni); } prosojni = null; return; }
  prosojni ||= new Set();
  naMaterialih((m) => {
    const s = m.userData.ngProsojno;
    if (s && m.opacity === s.nasa && m.transparent && !m.depthWrite) { prosojni.add(m); return; }
    povrni(m);  // stran je material medtem spremenila: velja njena nova vrednost
    const nasa = Math.min(m.opacity, 0.2);
    m.userData.ngProsojno = { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite, nasa };
    m.opacity = nasa; m.transparent = true; m.depthWrite = false; m.needsUpdate = true; prosojni.add(m);
  });
}
function povrni(m) {
  const s = m.userData.ngProsojno; if (!s) return;
  delete m.userData.ngProsojno; m.needsUpdate = true;
  if (m.opacity === s.nasa) { m.opacity = s.opacity; m.transparent = s.transparent; m.depthWrite = s.depthWrite; return; }
  // prosojnost je medtem nastavila stran (npr. izbira etaže)
  const bila = s.opacity < 1;
  if (m.opacity < 1) { m.transparent = true; m.depthWrite = s.depthWrite; } else { m.transparent = !bila && s.transparent; m.depthWrite = bila || s.depthWrite; }
}

// ================================================================ branje stavbe
function napaka(t) { return Object.assign(new Error(t), { zaUporabnika: t }); }
function skatla(o, inv) {
  const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
}
const prednik = (o, da) => { for (let p = o; p; p = p.parent) if (da(p)) return p; return null; };
const jeSteklo = (o) => [].concat(o.material).every((m) => m && (m.transmission > 0 || (m.transparent && m.opacity < 0.7)));

function preberi(scene) {
  scene.updateMatrixWorld(true);
  const stetje = new Map();
  scene.traverse((o) => { if (o.userData.furn || o.userData.door) { const v = prednik(o, (p) => p.parent === scene); if (v) stetje.set(v, (stetje.get(v) || 0) + 1); } });
  if (!stetje.size) throw napaka('Ta 3D model nima označenih vrat in opreme, zato prostorov za instalacije ni mogoče prepoznati. Pomaga nova obdelava modela.');
  const koreni = [...stetje.keys()], glavni = [...stetje].sort((a, b) => b[1] - a[1])[0][0], inv = glavni.matrixWorld.clone().invert();
  const deli = [], kosi = [], krila = new Map();
  for (const k of koreni) k.traverse((o) => {
    if (o.userData.furn) {
      const b = new THREE.Box3(); o.traverse((m) => { if (m.isMesh && !m.isInstancedMesh && m.geometry) b.union(skatla(m, inv)); });
      if (!b.isEmpty() && vidnaDo(o, k)) kosi.push({ ime: o.name || '', b, o });
    }
    if (!o.isMesh || o.isSprite || o.isInstancedMesh || !o.geometry.attributes.position) return;
    if (o.userData.door) { const b = skatla(o, inv); krila.has(o.parent) ? krila.get(o.parent).b.union(b) : krila.set(o.parent, { b, o: o.parent }); return; }
    if (!prednik(o, (p) => p.userData.furn)) deli.push({ o, b: skatla(o, inv), steklo: jeSteklo(o) });
  });
  const vrata = [...krila.values()];
  for (const q of window.__odprtine || []) {
    const b = new THREE.Box3(q.axis === 'x' ? new THREE.Vector3(q.l, q.y, q.c) : new THREE.Vector3(q.c, q.y, q.l), q.axis === 'x' ? new THREE.Vector3(q.r, q.y + 2, q.c) : new THREE.Vector3(q.c, q.y + 2, q.r));
    vrata.push({ b: b.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, q.par.matrixWorld)), o: q.par, prehod: true });
  }
  const nacrt = beriNacrt();
  // višine tal: vrata in prehodi, pri etaži brez vrat (odprta mansarda) pa načrt
  const tla = [], dodaj = (y) => { if (!tla.some((t) => Math.abs(t - y) < 0.3)) tla.push(y); };
  vrata.forEach((v) => dodaj(v.b.min.y));
  if (nacrt && tla.length) {
    const y = nacrt.etaze.map((e) => e.tla), kand = tla.flatMap((t) => y.map((q) => t - q));
    const zamik = kand.sort((a, b) => odmik(a) - odmik(b))[0];
    function odmik(d) { return tla.reduce((s, t) => s + Math.min(1, ...y.map((q) => Math.abs(q + d - t))), 0) + Math.abs(d) * 0.01; }
    nacrt.zamik = zamik; y.forEach((q) => dodaj(q + zamik));
  }
  tla.sort((a, b) => a - b);
  const r = [...deli.filter((d) => d.b.max.y > tla[0] && d.b.max.y - d.b.min.y > 1), ...vrata].reduce((s, d) => s.union(d.b), new THREE.Box3());
  const R = 8, M = { x0: r.min.x - R, z0: r.min.z - R }; M.nx = Math.ceil((r.max.x + R - M.x0) / C); M.nz = Math.ceil((r.max.z + R - M.z0) / C);
  if (M.nx * M.nz > 1.2e6) throw napaka('Objekt je prevelik za samodejno zasnovo instalacij.');
  M.n = M.nx * M.nz;
  M.c = (x, z) => Math.max(0, Math.min(M.nz - 1, Math.floor((z - M.z0) / C))) * M.nx + Math.max(0, Math.min(M.nx - 1, Math.floor((x - M.x0) / C)));
  M.xz = (c) => [M.x0 + (c % M.nx + 0.5) * C, M.z0 + (Math.floor(c / M.nx) + 0.5) * C];
  for (const d of deli) d.T = trikotniki(d.o, inv);
  const S = { zamikNacrta: nacrt && nacrt.zamik, scene, koreni, glavni, inv, deli, kosi, M, clip: null };
  for (const d of deli) { const m = [].concat(d.o.material)[0]; if (m && m.clippingPlanes && m.clippingPlanes.length) { S.clip = m.clippingPlanes; break; } }
  S.etaze = tla.map((f, i) => etaza(S, f, tla[i + 1], vrata, nacrt)).filter((e) => e.sobe.length);
  if (!S.etaze.length) throw napaka('V tem 3D modelu ni bilo mogoče prepoznati zaprtih prostorov, zato instalacij ni mogoče zasnovati.');
  S.etaze.forEach((e, i) => { e.i = i; });
  razvrsti(S, nacrt);
  S.teren = visineTerena(S);
  return S;
}
const vidnaDo = (o, k) => { for (let p = o; p && p !== k; p = p.parent) if (!p.visible && !p.isGroup) return false; return o.visible; };
function beriNacrt() {
  try { const n = JSON.parse(document.getElementById('nacrt').textContent); return Array.isArray(n.etaze) && n.etaze.length ? n : null; } catch { return null; }
}
function trikotniki(o, inv) {
  const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count, m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), v = new THREE.Vector3(), T = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(m); T[i * 3] = v.x; T[i * 3 + 1] = v.y; T[i * 3 + 2] = v.z; }
  return T;
}

// del trikotnika v višinskem pasu nariše v mrežo
function vPas(M, T, ya, yb, G, v) {
  for (let t = 0; t < T.length; t += 9) {
    const lo = Math.min(T[t + 1], T[t + 4], T[t + 7]), hi = Math.max(T[t + 1], T[t + 4], T[t + 7]);
    if (lo > yb || hi < ya) continue;
    let p = [[T[t], T[t + 1], T[t + 2]], [T[t + 3], T[t + 4], T[t + 5]], [T[t + 6], T[t + 7], T[t + 8]]];
    for (const [y, s] of [[ya, 1], [yb, -1]]) {
      const q = [];
      p.forEach((a, i) => { const b = p[(i + 1) % p.length], da = s * (a[1] - y), db = s * (b[1] - y); if (da >= 0) q.push(a); if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const k = da / (da - db); q.push([a[0] + (b[0] - a[0]) * k, y, a[2] + (b[2] - a[2]) * k]); } });
      p = q; if (!p.length) break;
    }
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length], l = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / (C / 2)) || 1;
      for (let k = 0; k <= l; k++) G[M.c(a[0] + (b[0] - a[0]) * k / l, a[2] + (b[2] - a[2]) * k / l)] |= v;
    }
  }
}
// za vsako celico, ki jo trikotnik pokrije v tlorisu, pokliče f(celica, y, normalaY)
function poTlorisu(M, T, f) {
  for (let t = 0; t < T.length; t += 9) {
    const ax = T[t], ay = T[t + 1], az = T[t + 2], bx = T[t + 3], by = T[t + 4], bz = T[t + 5], cx = T[t + 6], cy = T[t + 7], cz = T[t + 8];
    const d = (bx - ax) * (cz - az) - (cx - ax) * (bz - az); if (Math.abs(d) < 1e-6) continue;
    const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx) - M.x0) / C - 0.5)), i1 = Math.min(M.nx - 1, Math.floor((Math.max(ax, bx, cx) - M.x0) / C - 0.5));
    const j0 = Math.max(0, Math.ceil((Math.min(az, bz, cz) - M.z0) / C - 0.5)), j1 = Math.min(M.nz - 1, Math.floor((Math.max(az, bz, cz) - M.z0) / C - 0.5));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const x = M.x0 + (i + 0.5) * C - ax, z = M.z0 + (j + 0.5) * C - az, u = (x * (cz - az) - (cx - ax) * z) / d, w = ((bx - ax) * z - x * (bz - az)) / d;
      if (u >= -1e-6 && w >= -1e-6 && u + w <= 1 + 1e-6) f(j * M.nx + i, ay + u * (by - ay) + w * (cy - ay), t);
    }
  }
}
function poplavi(M, zac, da) {
  const v = new Uint8Array(M.n), s = [zac]; v[zac] = 1;
  while (s.length) { const c = s.pop(), i = c % M.nx; for (const n of [i ? c - 1 : -1, i < M.nx - 1 ? c + 1 : -1, c - M.nx, c + M.nx]) if (n >= 0 && n < M.n && !v[n] && da(n)) { v[n] = 1; s.push(n); } }
  return v;
}
function pravokotnik(M, x0, x1, z0, z1, f) {
  const a = Math.max(0, Math.floor((x0 - M.x0) / C)), b = Math.min(M.nx - 1, Math.ceil((x1 - M.x0) / C) - 1), c = Math.max(0, Math.floor((z0 - M.z0) / C)), d = Math.min(M.nz - 1, Math.ceil((z1 - M.z0) / C) - 1);
  for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) f(j * M.nx + i);
}

function etaza(S, f, naslednja, vrata, nacrt) {
  const { M, deli } = S, E = { f, zid: new Uint8Array(M.n), tla: new Uint8Array(M.n), strop: new Float32Array(M.n).fill(99), soba: new Int16Array(M.n).fill(-1), sobe: [], vrata: [], okna: [] };
  const nizko = new Uint8Array(M.n), sredina = new Uint8Array(M.n);
  for (const d of deli) {
    if (d.b.max.y < f - 0.3 || d.b.min.y > f + 4.5) continue;
    vPas(M, d.T, f + 0.15, f + 0.6, nizko, d.steklo ? STEKLO : ZID);
    vPas(M, d.T, f + 1.2, f + 1.5, sredina, 1);
    poTlorisu(M, d.T, (c, y) => { if (y > f - 0.25 && y < f + 0.12) E.tla[c] = 1; else if (y > f + 1.2 && y < E.strop[c] && !d.steklo) E.strop[c] = y; });
    // okna (tudi strešna) za radiatorje
    const t = [d.b.max.x - d.b.min.x, d.b.max.z - d.b.min.z];
    if (d.steklo && Math.min(...t) < 0.3 && Math.max(...t) > 0.4 && d.b.min.y > f + 0.3 && d.b.min.y < f + 1.7 && d.b.max.y > f + 1.2) E.okna.push({ x: (d.b.min.x + d.b.max.x) / 2, z: (d.b.min.z + d.b.max.z) / 2, w: Math.max(...t), b: [d.b.min.x, d.b.min.z, d.b.max.x, d.b.max.z] });
  }
  // vrata in prehodi zapolnijo steno
  for (const v of vrata.filter((q) => Math.abs(q.b.min.y - f) < 0.3)) {
    const x = v.b.max.x - v.b.min.x >= v.b.max.z - v.b.min.z, [l, d] = x ? [v.b.min.x, v.b.max.x] : [v.b.min.z, v.b.max.z], c = x ? (v.b.min.z + v.b.max.z) / 2 : (v.b.min.x + v.b.max.x) / 2;
    let t = 0.1; const xz = (a, q) => x ? [a, c + q] : [c + q, a];
    for (const a of [l - 0.1, d + 0.1]) for (let q = -0.35; q <= 0.35; q += C / 2) if (nizko[M.c(...xz(a, q))]) t = Math.max(t, Math.abs(q));
    const w = { x, l, d, c, t, o: v.o, prehod: !!v.prehod, xz }; if (d - l < 0.4) continue;
    E.vrata.push(w); const [a, b] = [xz(l - 0.06, -t), xz(d + 0.06, t)];
    pravokotnik(M, a[0], b[0], a[1], b[1], (k) => { nizko[k] |= 4; });
  }
  // stena je le, kar sega tudi v višino oči (ograja in stopnice niso); steklo in okno v debelini stene štejeta
  const vs = vsote(M, sredina);
  for (let c = 0; c < M.n; c++) if (nizko[c]) E.zid[c] = nizko[c] & 4 ? 4 : vs(c % M.nx - 4, Math.floor(c / M.nx) - 4, 9, 9) ? nizko[c] & 3 : 0;
  const zunaj = poplavi(M, 0, (c) => !E.zid[c]);
  for (let c = 0; c < M.n; c++) if (!zunaj[c] && !E.zid[c] && E.soba[c] === -1) {
    const v = poplavi(M, c, (k) => !E.zid[k]), cel = []; let imaTla = 0;
    for (let k = 0; k < M.n; k++) if (v[k]) { cel.push(k); imaTla += E.tla[k]; E.soba[k] = -2; }
    const priVratih = E.vrata.some((q) => [-1, 1].some((s) => [0.06, 0.15, 0.3].some((o) => v[M.c(...q.xz((q.l + q.d) / 2, s * (q.t + o)))])));
    // zaprt žep brez vrat (pod stopnicami, jašek) ni prostor
    if (cel.length * C * C < 0.7 || imaTla < cel.length * 0.5 || (!priVratih && cel.length * C * C < 6)) continue;
    cel.forEach((k) => { E.soba[k] = E.sobe.length; }); E.sobe.push({ i: E.sobe.length, E, cel });
  }
  E.notri = new Uint8Array(M.n); for (let c = 0; c < M.n; c++) E.notri[c] = zunaj[c] ? 0 : 1;
  for (const s of E.sobe) {
    // stenska mesta: celica ob steni in smer od stene v sobo
    s.stene = []; let rob = 0, sx = 0, sz = 0;
    for (const c of s.cel) {
      const [x, z] = M.xz(c); sx += x; sz += z;
      for (const [d, nx, nz] of [[-1, 1, 0], [1, -1, 0], [-M.nx, 0, 1], [M.nx, 0, -1]]) {
        const z1 = E.zid[c + d]; if (E.soba[c + d] === s.i) continue; rob++;
        const p = nx ? M.nx : 1;  // vsaj 15 cm ravne stene
        if (z1 === ZID && [-2, -1, 1, 2].every((k) => E.zid[c + d + k * p] === ZID && E.soba[c + k * p] === s.i)) { s.stene.push({ c, x, z, nx, nz }); }
      }
    }
    s.a = s.cel.length * C * C + rob * C * C * 0.4; s.obseg = rob * C;
    s.sred = [sx / s.cel.length, sz / s.cel.length];
    const h = s.cel.map((c) => E.strop[c]).filter((y) => y < 90).sort((a, b) => a - b), vrh = Number.isFinite(naslednja) ? Math.min(f + 3.2, naslednja - 0.25 > f + 1.9 ? naslednja - 0.25 : 99) : f + 3.2;
    s.h = Math.max(1.9, Math.min(vrh, h.length ? h[Math.floor(h.length * 0.6)] : f + 2.5) - f);
  }
  E.h = Math.max(2, ...[...E.sobe].sort((a, b) => b.a - a.a).slice(0, 2).map((s) => Math.min(2.8, s.h)).slice(0, 1));
  for (const v of E.vrata) v.sobe = [-1, 1].map((k) => { for (const q of [0.06, 0.15, 0.3]) { const s = E.soba[M.c(...v.xz((v.l + v.d) / 2, k * (v.t + q)))]; if (s >= 0) return s; } return -1; });
  const vz = vrata.find((v) => Math.abs(v.b.min.y - f) < 0.3) || S.kosi.find((k) => Math.abs(k.b.min.y - f) < 0.4);
  E.vzorec = vz ? prednik(vz.o, (p) => p.parent && !p.userData.furn && !p.userData.door && !(p.parent.userData || {}).furn) : S.glavni;
  if (vz && vz.o.userData.furn) E.vzorec = vz.o.parent;
  return E;
}
function vsote(M, G) {
  const W = M.nx + 1, S = new Int32Array(W * (M.nz + 1));
  for (let j = 0; j < M.nz; j++) for (let i = 0, v = 0; i < M.nx; i++) { v += G[j * M.nx + i] ? 1 : 0; S[(j + 1) * W + i + 1] = S[j * W + i + 1] + v; }
  return (i, j, w, h) => { const a = Math.max(0, i), b = Math.max(0, j), c = Math.min(M.nx, i + w), d = Math.min(M.nz, j + h); return c <= a || d <= b ? 0 : S[d * W + c] - S[b * W + c] - S[d * W + a] + S[b * W + a]; };
}

// ---------------- namen prostorov in priključki iz opreme
const JE = { wc: /\bwc\b|straniš/i, umivalnik: /umivaln/i, tus: /\btuš|prha/i, kad: /\bkad\b|kopalna kad/i, korito: /korito|pomivaln[oi] kor/i, pomivalni: /pomivaln\S* stroj/i, pralni: /pralni/i, susilni: /sušiln\S* stroj/i,
  hladilnik: /hladil/i, stedilnik: /štediln|kuhalna|kuhališč/i, kuhinja: /kuhinj|kuhinjsk|otok/i, postelja: /postelj/i, sedezna: /sedežn|kavč|fotelj/i, luc: /svetil|luč|lestenec/i, bojler: /bojler|hranilnik|toplotn\S* črpal/i, tv: /\btv\b|televiz/i, miza: /pisaln|delovna miza/i };
const IMENA = { dnevna: 'Dnevni prostor', kuhinja: 'Kuhinja', jedilnica: 'Jedilnica', spalnica: 'Spalnica', soba: 'Soba', kabinet: 'Kabinet', kopalnica: 'Kopalnica', wc: 'WC', hodnik: 'Hodnik', garaza: 'Garaža', klet: 'Klet', tehnika: 'Tehnični prostor', drugo: 'Prostor' };
const IME_TIP = [[/garaž/i, 'garaza'], [/kopaln/i, 'kopalnica'], [/\bwc\b|straniš/i, 'wc'], [/tehni|kurilnic|stroj/i, 'tehnika'], [/dnevn|bivaln/i, 'dnevna'], [/kuhinj/i, 'kuhinja'], [/spaln/i, 'spalnica'], [/soba/i, 'soba'], [/klet/i, 'klet'], [/hodnik|predprostor|vetrolov|veža/i, 'hodnik']];
function razvrsti(S, nacrt) {
  const { M, etaze, kosi } = S;
  for (const k of kosi) {
    k.x = (k.b.min.x + k.b.max.x) / 2; k.z = (k.b.min.z + k.b.max.z) / 2;
    k.E = [...etaze].reverse().find((e) => e.f <= k.b.min.y + 0.35) || etaze[0]; k.s = k.E.soba[M.c(k.x, k.z)];
    if (k.s < 0) k.s = (najblizja(M, k.E, k.x, k.z, (c) => k.E.soba[c] >= 0, 1) ?? -1) >= 0 ? k.E.soba[najblizja(M, k.E, k.x, k.z, (c) => k.E.soba[c] >= 0, 1)] : -1;
  }
  S.sobe = etaze.flatMap((e) => e.sobe); const st = {};
  for (const s of S.sobe) {
    s.kosi = kosi.filter((k) => k.E === s.E && k.s === s.i); const ima = (v) => s.kosi.some((k) => JE[v].test(k.ime));
    let p = null;
    if (nacrt) {
      const e = nacrt.etaze.find((q) => Math.abs(q.tla + nacrt.zamik - s.E.f) < 0.35); let naj = 0;
      if (e) for (const q of e.prostori || []) { let n = 0; for (let i = 0; i < s.cel.length; i += 7) { const [x, z] = M.xz(s.cel[i]); if (x > q.p[0] && x < q.p[2] && z > q.p[1] && z < q.p[3]) n++; } if (n > naj && n * 7 > 0.3 * s.cel.length) { naj = n; p = q; } }
    }
    if (p) { s.ime = p.ime; s.tip = { stopnisce: 'hodnik', garderoba: 'shramba', delovni: 'kabinet', odprto: 'hodnik' }[p.tip] || p.tip; if (s.tip === 'drugo') s.tip = (IME_TIP.find(([r]) => r.test(p.ime)) || [0, 'drugo'])[1]; }
    else {
      s.tip = ima('tus') || ima('kad') ? 'kopalnica' : ima('wc') ? 'wc' : ima('kuhinja') && !ima('sedezna') ? 'kuhinja' : ima('kuhinja') || ima('sedezna') ? 'dnevna' : ima('postelja') ? 'spalnica'
        : ima('bojler') || ima('pralni') ? 'tehnika' : s.kosi.some((k) => /\bsod\b|regal za vino/i.test(k.ime)) ? 'klet' : ima('miza') ? 'kabinet' : s.kosi.some((k) => /\bavto/i.test(k.ime)) ? 'garaza' : s.a < 12 ? 'hodnik' : 'drugo';
      s.ime = IMENA[s.tip]; st[s.ime] = (st[s.ime] || 0) + 1; if (st[s.ime] > 1) s.ime += ' ' + st[s.ime];
    }
    s.kuhinja = ima('kuhinja') || s.tip === 'kuhinja';
    s.ogrevan = !['garaza', 'klet', 'shramba'].includes(s.tip);
  }
}
function najblizja(M, E, x, z, da, najvec = 6) {
  const c0 = M.c(x, z); if (da(c0)) return c0;
  const i0 = c0 % M.nx, j0 = Math.floor(c0 / M.nx); let naj = null, d = Infinity;
  for (let r = 1; r <= najvec / C && r * C < d + C; r++) for (let k = -r; k <= r; k++) for (const [i, j] of [[i0 + k, j0 - r], [i0 + k, j0 + r], [i0 - r, j0 + k], [i0 + r, j0 + k]]) {
    if (i < 0 || j < 0 || i >= M.nx || j >= M.nz) continue; const c = j * M.nx + i, q = Math.hypot(i - i0, j - j0) * C; if (q < d && da(c)) { d = q; naj = c; }
  }
  return naj;
}
// višina terena v lokalnih oseh: velika vidna mreža zunaj objekta
function visineTerena(S) {
  const m = [], b = new THREE.Box3(), v = new THREE.Vector3(), ray = new THREE.Raycaster(), dol = new THREE.Vector3(0, -1, 0);
  S.scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && o.geometry && vidna(o) && !S.koreni.some((k) => prednik(o, (p) => p === k))) { b.setFromObject(o).getSize(v); if (v.x > 15 && v.z > 15 && o.geometry.attributes.position.count > 200 && !/Tube/.test(o.geometry.type)) m.push(o); } });
  return (x, z) => { ray.set(new THREE.Vector3(x, 0, z).applyMatrix4(S.glavni.matrixWorld).setY(500), dol); const h = ray.intersectObjects(m, false)[0]; return h ? h.point.applyMatrix4(S.inv).y : S.etaze[0].f; };
}

// ================================================================ trase
// najkrajše poti od izvora po tlorisni mreži; zavoj stane, da so trase ravne
function poti(M, cena, izvor) {
  const D = new Float32Array(M.n * 2).fill(Infinity), P = new Int32Array(M.n * 2).fill(-1), H = [], K = [], ZAVOJ = 10;
  const daj = (s, d) => { let i = H.length; H.push(s); K.push(d); while (i) { const p = (i - 1) >> 1; if (K[p] <= K[i]) break; [K[p], K[i]] = [K[i], K[p]]; [H[p], H[i]] = [H[i], H[p]]; i = p; } };
  const vzemi = () => { const s = H[0], d = K[0], h = H.pop(), k = K.pop(); if (H.length) { H[0] = h; K[0] = k; let i = 0; for (;;) { let a = 2 * i + 1; if (a >= H.length) break; if (a + 1 < H.length && K[a + 1] < K[a]) a++; if (K[a] >= K[i]) break; [K[a], K[i]] = [K[i], K[a]]; [H[a], H[i]] = [H[i], H[a]]; i = a; } } return [s, d]; };
  for (const o of [0, 1]) { D[izvor * 2 + o] = 0; daj(izvor * 2 + o, 0); }
  while (H.length) {
    const [s, d] = vzemi(); if (d > D[s]) continue;
    const c = s >> 1, o = s & 1, i = c % M.nx;
    for (const [n, q] of [[i ? c - 1 : -1, 0], [i < M.nx - 1 ? c + 1 : -1, 0], [c - M.nx, 1], [c + M.nx, 1]]) {
      if (n < 0 || n >= M.n || !Number.isFinite(cena[n])) continue;
      const e = d + cena[n] + (q === o ? 0 : ZAVOJ), t = n * 2 + q; if (e < D[t] - 1e-4) { D[t] = e; P[t] = s; daj(t, e); }
    }
  }
  return { doseg: (c) => Math.min(D[c * 2], D[c * 2 + 1]) < Infinity,
    // celice od cilja do izvora
    pot(c) { const v = []; let s = D[c * 2] < D[c * 2 + 1] ? c * 2 : c * 2 + 1; if (D[s] === Infinity) return v; while (s >= 0) { if (v[v.length - 1] !== s >> 1) v.push(s >> 1); s = P[s]; } return v; } };
}
// drevo ene napeljave v etaži: skupni odseki se narišejo in štejejo enkrat
class Drevo {
  constructor(M, E, cena, izvor) {
    this.M = M; this.cena = cena; this.izvor = najblizja(M, E, ...M.xz(izvor), (c) => Number.isFinite(cena[c]) && cena[c] < 20) ?? izvor;
    this.p = poti(M, cena, this.izvor); this.bilo = new Map([[this.izvor, 0]]); this.deli = [];
  }
  // vrne { pot: nove celice od cilja do obstoječega drevesa, dolzina: m od cilja do izvora }
  do(x, z) {
    const c = najblizja(this.M, null, x, z, (k) => Number.isFinite(this.cena[k]) && this.p.doseg(k), 3); if (c == null) return null;
    const cel = this.p.pot(c), nove = []; for (const k of cel) { nove.push(k); if (this.bilo.has(k)) break; }
    const zacetek = this.bilo.get(nove[nove.length - 1]) || 0;
    nove.forEach((k, i) => { if (!this.bilo.has(k)) this.bilo.set(k, zacetek + (nove.length - 1 - i) * C); });
    const del = { nove, dolzina: cel.length * C, nova: (nove.length - 1) * C }; this.deli.push(del); return del;
  }
  razdalja(c) { return this.bilo.get(c) || 0; }
}
// lomljenka iz celic; y je število ali funkcija celice
function crta(M, cel, y, dx = 0, dz = 0) {
  const p = []; let s = null;
  cel.forEach((c, i) => {
    const n = cel[i + 1], q = n == null ? null : n - c;
    if (i === 0 || n == null || q !== s) { const [x, z] = M.xz(c); p.push([x + dx, typeof y === 'function' ? y(c) : y, z + dz]); }
    s = q;
  });
  return p;
}
const dolzina = (p) => p.reduce((s, a, i) => i ? s + Math.hypot(a[0] - p[i - 1][0], a[1] - p[i - 1][1], a[2] - p[i - 1][2]) : 0, 0);

const f1 = (x) => (Math.round(x * 10) / 10).toLocaleString('sl-SI'), f0 = (x) => Math.round(x).toLocaleString('sl-SI'), m5 = (x) => Math.max(5, Math.ceil(x / 5) * 5);

// ================================================================ zasnova
function zasnuj(S, n, samoVidno) {
  for (const s of S.sobe) s.zank = s.rad = 0;
  const { M, etaze: ET, sobe } = S, Z = { cevi: [], znaki: [], napisi: [], ploskve: [], tokokrogi: [], zrak: [], vertikale: [], popis: { sloji: {}, opozorila: [] } };
  const pozor = (t) => { if (!Z.popis.opozorila.includes(t)) Z.popis.opozorila.push(t); };
  const cev = (sloj, E, vrsta, p, r, pod) => { if (p.length > 1) Z.cevi.push({ sloj, e: E ? E.i : -1, vrsta, p, r, pod }); return dolzina(p); };
  // znak: škatla v lokalnih oseh s smerjo od stene (nx, nz); t (vrsta simbola), o (oznaka) in tk (tokokrog) so za risbe v izvozu
  const znak = (sloj, E, vrsta, x, y, z, w, h, g, nx = 0, nz = 1, pod) => { const q = { sloj, e: E ? E.i : -1, vrsta, x: x + nx * g / 2, y, z: z + nz * g / 2, w: nx ? g : w, h, d: nx ? w : g, pod, nx, nz }; Z.znaki.push(q); return q; };
  const napis = (sloj, E, t, x, y, z) => Z.napisi.push({ sloj, e: E ? E.i : -1, t, x, y, z });
  const popis = (sloj, ime) => { const v = []; Z.popis.sloji[sloj] = { ime, vrstice: v }; return (a, b) => v.push([a, b]); };

  // cena poti po namenu: po stropu/steni, v tleh, pod stropom
  const cene = (E, vrsta) => {
    const k = new Float32Array(M.n).fill(Infinity);
    for (let c = 0; c < M.n; c++) if (E.notri[c]) {
      const z = E.zid[c], vSobi = E.soba[c] >= 0;
      if (vrsta === 'stena') k[c] = z === ZID ? 1 : z ? 1.3 : 3.5;
      else if (vrsta === 'tla') k[c] = vSobi ? (E.tla[c] ? 1.4 : 25) : z ? 1.2 : 6;
      else k[c] = vSobi ? 1 : z === STEKLO ? 6 : 2;
      if (vrsta !== 'tla' && vSobi && E.strop[c] < E.f + E.h - 0.45) k[c] += 6;  // pod poševno streho ni prostora
    }
    return k;
  };
  // mesto na steni sobe, najbližje točki; w = potrebna širina, d = najmanjša razdalja do vrat
  const obSteni = (s, x, z, prosto = 0) => {
    let naj = null, d = Infinity;
    for (const q of s.stene) { const r = Math.hypot(q.x - x, q.z - z); if (r < d && (!prosto || s.E.vrata.every((v) => { const [a, b] = v.xz(Math.max(v.l, Math.min(v.d, v.x ? q.x : q.z)), 0); return Math.hypot(a - q.x, b - q.z) > prosto; }))) { d = r; naj = q; } }
    return naj || (prosto ? obSteni(s, x, z) : null) || { x: s.sred[0], z: s.sred[1], nx: 0, nz: 1, c: M.c(...s.sred) };
  };

  // ---- priključki vode in odtoka iz opreme; prostoru brez prepoznane opreme jih predlagamo
  const prik = [];
  const dodaj = (s, tip, x, z) => { if (!prik.some((p) => p.s === s && p.tip === tip && Math.hypot(p.x - x, p.z - z) < 1)) { const q = obSteni(s, x, z); prik.push({ s, E: s.E, tip, x: q.x, z: q.z, q, ox: x, oz: z }); } };
  for (const s of sobe) {
    for (const t of ['wc', 'umivalnik', 'tus', 'kad', 'korito', 'pomivalni', 'pralni']) for (const k of s.kosi) if (JE[t].test(k.ime)) dodaj(s, t, k.x, k.z);
    const na = (i, j) => { const q = s.stene[Math.floor(s.stene.length * i / j)] || { x: s.sred[0], z: s.sred[1] }; return [q.x, q.z]; }, ima = (...t) => prik.some((p) => p.s === s && t.includes(p.tip));
    if (s.tip === 'kopalnica') { if (!ima('umivalnik')) dodaj(s, 'umivalnik', ...na(1, 6)); if (!ima('tus', 'kad')) dodaj(s, 'tus', ...na(3, 6)); if (!sobe.some((q) => q.E === s.E && q !== s && q.tip === 'wc') && !ima('wc')) dodaj(s, 'wc', ...na(5, 6)); }
    if (s.tip === 'wc') { if (!ima('wc')) dodaj(s, 'wc', ...na(1, 4)); if (!ima('umivalnik')) dodaj(s, 'umivalnik', ...na(3, 4)); }
    if (s.kuhinja && !ima('korito')) { const k = s.kosi.filter((q) => JE.kuhinja.test(q.ime) && !JE.luc.test(q.ime) && q.b.min.y < s.E.f + 1).sort((a, b) => prost(b) - prost(a))[0]; const q = k ? [k.x, k.z] : na(1, 3); dodaj(s, 'korito', ...q); }
    if (s.kuhinja && !ima('pomivalni')) { const k = prik.find((p) => p.s === s && p.tip === 'korito'), t = obSteni(s, k.x + (k.q.nz ? 0.7 : 0), k.z + (k.q.nx ? 0.7 : 0)); prik.push({ s, E: s.E, tip: 'pomivalni', x: t.x, z: t.z, q: t }); }
  }
  function prost(k) { return (k.b.max.x - k.b.min.x) * (k.b.max.z - k.b.min.z); }

  // ---- prostor za naprave: tehnika, klet, shramba, kopalnica, hodnik
  const vhod = ET.flatMap((E) => E.vrata.filter((v) => v.sobe.includes(-1) && v.sobe.some((q) => q >= 0)).map((v) => ({ v, E, s: E.sobe[v.sobe.find((q) => q >= 0)] })))
    .sort((a, b) => ocenaVhoda(b) - ocenaVhoda(a))[0];
  function ocenaVhoda(q) { return ({ hodnik: 5, dnevna: 3, kuhinja: 2, kabinet: 2, drugo: 1 }[q.s.tip] || 0) - (q.v.prehod ? 2 : 0) + (jeStekloVrata(q.v) ? -2.5 : 0); }
  function jeStekloVrata(v) { let da = false; v.o.traverse((o) => { if (o.isMesh && jeStekloPrej(o)) da = true; }); return da; }
  function jeStekloPrej(o) { return [].concat(o.material).some((m) => { const p = m && m.userData.ngProsojno; return m && (m.transmission > 0 || (p ? p.transparent && p.opacity < 0.7 : m.transparent && m.opacity < 0.7)); }); }
  const red = ['tehnika', 'klet', 'shramba', 'garaza', 'kopalnica', 'hodnik', 'wc', 'drugo', 'dnevna', 'kuhinja', 'soba', 'spalnica', 'kabinet'];
  const mokri = prik.length ? [prik.reduce((s, p) => s + p.x, 0) / prik.length, prik.reduce((s, p) => s + p.z, 0) / prik.length] : ET[0].sobe[0].sred;
  const tehnika = [...sobe].filter((s) => s.stene.length > 20).sort((a, b) => red.indexOf(a.tip) + 3 * a.E.i - red.indexOf(b.tip) - 3 * b.E.i || Math.hypot(a.sred[0] - mokri[0], a.sred[1] - mokri[1]) - Math.hypot(b.sred[0] - mokri[0], b.sred[1] - mokri[1]))[0] || sobe[0];
  if (!['tehnika', 'klet', 'shramba', 'garaza'].includes(tehnika.tip)) pozor(`V objektu ni tehničnega prostora ali shrambe. Naprave (hranilnik tople vode, prezračevalna enota) so zato narisane v prostoru »${tehnika.ime}«; predvidite zanje vsaj 1 × 2 m.`);
  const naprava = obSteni(tehnika, ...mokri, 0.5), TE = tehnika.E;

  // jašek: skupna navpičnica; stenska celica pri napravi, ki je notri v vseh etažah
  const jasek = (x, z) => { const da = (c) => ET.every((E) => E.notri[c] || !blizuNotri(E, c)); return najblizja(M, null, x, z, (c) => TE.zid[c] === ZID && da(c), 4) ?? M.c(x, z); };
  function blizuNotri(E, c) { return najblizja(M, null, ...M.xz(c), (k) => E.notri[k], 1.5) != null; }
  const J = jasek(naprava.x, naprava.z);

  // zunanja mesta: 0,6 m od stene, stran od vrat
  const E0 = ET[0], zunanje = (x, z, odmik) => najblizja(M, null, x, z, (c) => {
    const notri = (k) => ET.some((E) => E.notri[k]); if (notri(c)) return false; const [a, b] = M.xz(c); if (a < M.x0 + 0.5 || b < M.z0 + 0.5 || a > M.x0 + M.nx * C - 0.5 || b > M.z0 + M.nz * C - 0.5) return false;
    for (const [i, j] of [[odmik, 0], [-odmik, 0], [0, odmik], [0, -odmik]]) if (notri(M.c(a + i, b + j))) return false;
    return ET.every((E) => E.vrata.every((v) => { const [p, q] = v.xz((v.l + v.d) / 2, 0); return Math.hypot(p - a, q - b) > 1.6; }));
  }, 14);
  const obrisna = (E) => { const v = []; for (let c = M.nx; c < M.n - M.nx; c += 1) if (!E.notri[c] && (E.notri[c + 1] || E.notri[c - 1] || E.notri[c + M.nx] || E.notri[c - M.nx])) v.push(c); return v; };

  elektrika(); if (samoVidno) return Z;
  const izh = voda(); kanalizacija(); ogrevanje(izh); prezracevanje(); sonce();
  Z.jasek = M.xz(J); Z.prik = prik.map((p) => ({ tip: p.tip, s: p.s })); Z.popis.prostori = sobe.map((s) => ({ ime: s.ime, a: Math.round(s.a * 10) / 10 }));
  return Z;

  // ------------------------------------------------------------ elektrika
  function elektrika() {
    const sl = 'elektrika', v = popis(sl, 'Elektrika'), izb = vhod && !['kopalnica', 'wc'].includes(vhod.s.tip) ? vhod : { s: tehnika, E: TE, v: null };
    const [vx, vz] = izb.v ? izb.v.xz(izb.v.d + 0.5, 0) : [naprava.x, naprava.z], R = obSteni(izb.s, vx, vz, 0.35), RE = izb.E, yv = (E, d) => E.f + E.h - 0.3 - d;
    Object.assign(znak(sl, RE, 'mocnostni', R.x, RE.f + 1.5, R.z, 0.45, 0.7, 0.1, R.nx, R.nz), { t: 'razdelilnik', o: 'Razdelilnik' }); napis(sl, RE, 'Razdelilnik', R.x, RE.f + 2.05, R.z);
    const RC = najblizja(M, null, R.x, R.z, (c) => RE.zid[c] === ZID && ET.every((E) => E.notri[c] || !blizuNotri(E, c)), 3) ?? M.c(R.x, R.z), [rx, rz] = M.xz(RC);
    const st = { vtic: 0, stikal: 0, luci: 0, kabel: { razsvetljava: 0, vticnice: 0, mocnostni: 0 } }, krogi = { razsvetljava: 0, vticnice: 0 }, posebni = [];
    const visina = { razsvetljava: 0, vticnice: 0.05, mocnostni: 0.1 }, zamik = { razsvetljava: 0, vticnice: 0.03, mocnostni: -0.03 };
    for (const E of ET) {
      const D = {}, tocke = { razsvetljava: [], vticnice: [], mocnostni: [] }, kan = cene(E, 'stena');
      for (const s of E.sobe) {
        const L = tocke.razsvetljava, zas = [];
        // luči: obstoječe stropne svetilke ali sredina prostora
        const obst = s.kosi.filter((k) => JE.luc.test(k.ime) && k.b.max.y > E.f + 1.9), nL = Math.max(1, Math.ceil(s.a / 16));
        const luci = obst.length ? obst.map((k) => [k.x, k.z]) : mreza(s, nL); st.luci += luci.length;
        const sf = (x, z) => Math.min(s.h, (E.strop[M.c(x, z)] < 90 ? E.strop[M.c(x, z)] - E.f : s.h)) - 0.05;
        luci.forEach(([x, z]) => { const k = znak(sl, E, 'razsvetljava', x, E.f + sf(x, z), z, 0.22, 0.05, 0.22, 0, 0); k.t = 'luc'; k.obst = !!obst.length; L.push({ x, z, y: E.f + sf(x, z), s, k, luc: true }); });
        // stikala ob vratih, na strani kljuke
        const vr = E.vrata.filter((q) => q.sobe.includes(s.i)).slice(0, s.a > 20 ? 3 : 2);
        for (const q of vr) {
          const k = q.sobe[0] === s.i ? -1 : 1, kand = [q.d + 0.17, q.l - 0.17].map((a) => q.xz(a, k * (q.t + 0.03))).map(([x, z]) => ({ t: obSteni(s, x, z), x, z })).sort((a, b) => Math.hypot(a.t.x - a.x, a.t.z - a.z) - Math.hypot(b.t.x - b.x, b.t.z - b.z))[0];
          if (zas.some((o) => Math.hypot(o.x - kand.t.x, o.z - kand.t.z) < 0.3)) continue;
          zas.push(kand.t); st.stikal++; const zn = znak(sl, E, 'razsvetljava', kand.t.x, E.f + 1.1, kand.t.z, 0.08, 0.08, 0.03, kand.t.nx, kand.t.nz); zn.t = 'stikalo'; L.push({ x: kand.t.x, z: kand.t.z, y: E.f + 1.1, s, k: zn });
        }
        // vtičnice: enakomerno po stenah, prva pri postelji oziroma televizorju; v kopalnici le ob umivalniku
        const nV = s.kuhinja && s.tip === 'kuhinja' ? 3 : { dnevna: Math.max(5, Math.round(s.obseg / 3.2)), jedilnica: 3, spalnica: 5, soba: 4, kabinet: 5, kopalnica: 1, wc: 0, hodnik: Math.max(1, Math.round(s.a / 6)), garaza: 3, klet: 2, tehnika: 3, shramba: 1 }[s.tip] ?? Math.max(2, Math.round(s.obseg / 5));
        const V = [], vlaga = prik.filter((p) => p.s === s && ['tus', 'kad'].includes(p.tip));
        const na = (x, z, y) => { const q = obSteni(s, x, z); if (V.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 0.25)) return; V.push({ ...q, y }); };
        if (s.tip === 'kopalnica') { const u = prik.find((p) => p.s === s && p.tip === 'umivalnik'); if (u) na(u.x + (u.q.nz ? 0.5 : 0), u.z + (u.q.nx ? 0.5 : 0), 1.2); if (V[0] && vlaga.some((p) => Math.hypot((p.ox ?? p.x) - V[0].x, (p.oz ?? p.z) - V[0].z) < 1)) { V.length = 0; na(u.x - (u.q.nz ? 0.5 : 0), u.z - (u.q.nx ? 0.5 : 0), 1.2); } }
        else {
          for (const k of s.kosi) if (JE.postelja.test(k.ime)) { const w = k.b.max.x - k.b.min.x, g = k.b.max.z - k.b.min.z, q = obSteni(s, k.x, k.z), t = (q.nx ? g : w) / 2 + 0.25; na(k.x + (q.nx ? (q.x - k.x) : t), k.z + (q.nz ? (q.z - k.z) : t), 0.6); na(k.x + (q.nx ? (q.x - k.x) : -t), k.z + (q.nz ? (q.z - k.z) : -t), 0.6); }
          const kuh = s.kosi.filter((k) => JE.kuhinja.test(k.ime) && !JE.luc.test(k.ime) && k.b.min.y < E.f + 1 && k.b.max.y < E.f + 1.6);
          if (kuh.length) { const b = kuh.reduce((a, k) => a.union(k.b), new THREE.Box3()); for (const t of [0.12, 0.4, 0.65, 0.9]) { const dolga = b.max.x - b.min.x > b.max.z - b.min.z; na(dolga ? b.min.x + t * (b.max.x - b.min.x) : (b.min.x + b.max.x) / 2, dolga ? (b.min.z + b.max.z) / 2 : b.min.z + t * (b.max.z - b.min.z), 1.15); } }
          const skrito = (q) => s.kosi.some((k) => k.b.max.y > E.f + 0.5 && q.x > k.b.min.x - 0.15 && q.x < k.b.max.x + 0.15 && q.z > k.b.min.z - 0.15 && q.z < k.b.max.z + 0.15 && !JE.postelja.test(k.ime));
          const kand = s.stene.filter((q) => !skrito(q)), cilj = nV + (kuh.length ? 4 : 0);
          while (V.length < cilj && kand.length) { let naj = null, d = -1; for (const q of kand) { const r = V.length ? Math.min(...V.map((o) => Math.hypot(o.x - q.x, o.z - q.z))) : 1 / (1 + Math.hypot(q.x - s.sred[0], q.z - s.sred[1])); if (r > d) { d = r; naj = q; } } if (V.length && d < 0.9) break; V.push({ ...naj, y: 0.3 }); }
        }
        st.vtic += V.length;
        for (const q of V) { const k = znak(sl, E, 'vticnice', q.x, E.f + q.y, q.z, 0.16, 0.08, 0.025, q.nx, q.nz); Object.assign(k, { t: 'vticnica', v: q.y }); tocke.vticnice.push({ k, x: q.x, z: q.z, y: E.f + q.y, s, vlaga: s.tip === 'kopalnica' || (s.kuhinja && q.y > 1) }); }
        // porabniki s svojim tokokrogom
        const poseben = (ime, x, z, y, kabel) => { posebni.push([ime, kabel]); const k = znak(sl, E, 'mocnostni', x, E.f + y, z, 0.1, 0.1, 0.03, 0, 0); Object.assign(k, { t: 'poseben', o: ime, trifazni: kabel[0] === '5' }); tocke.mocnostni.push({ x, z, y: E.f + y, s, k, ime, kabel }); };
        if (s.kuhinja) {
          const k = prik.find((p) => p.s === s && p.tip === 'korito'), st0 = s.kosi.find((q) => JE.stedilnik.test(q.ime)), a = st0 ? obSteni(s, st0.x, st0.z) : obSteni(s, k.x - (k.q.nz ? 1.2 : 0), k.z - (k.q.nx ? 1.2 : 0));
          poseben('kuhalna plošča', a.x, a.z, 0.4, '5 × 2,5 mm²'); poseben('pečica', a.x + a.nz * 0.15, a.z + a.nx * 0.15, 0.4, '3 × 2,5 mm²'); const pv = prik.find((p) => p.s === s && p.tip === 'pomivalni'); if (pv) poseben('pomivalni stroj', pv.x, pv.z, 0.4, '3 × 2,5 mm²');
        }
        for (const p of prik) if (p.s === s && p.tip === 'pralni') poseben('pralni stroj', p.x, p.z, 0.8, '3 × 2,5 mm²');
        if (s === tehnika) { poseben('toplotna črpalka in hranilnik tople vode', naprava.x, naprava.z, 1.6, '5 × 2,5 mm²'); poseben('prezračevalna enota', naprava.x + naprava.nz * 0.3, naprava.z + naprava.nx * 0.3, 1.9, '3 × 1,5 mm²'); }
        if (n.polnilnica && s === (sobe.find((q) => q.tip === 'garaza') || (vhod || {}).s)) { const q = s.tip === 'garaza' ? obSteni(s, ...s.sred) : R; poseben('polnilnica za avto', q.x, q.z, 1.2, '5 × 6 mm²'); }
      }
      if (samoVidno) continue;
      for (const vrsta of Object.keys(tocke)) {
        const T = tocke[vrsta]; if (!T.length) continue;
        const Dr = D[vrsta] = new Drevo(M, E, kan, RC), y = yv(E, visina[vrsta]), dz = zamik[vrsta];
        // vtičnice po prostorih v tokokroge do 8, kopalnica in kuhinjski pult posebej; luči do 10 na tokokrog
        const kosi = []; if (vrsta === 'vticnice') { for (const sk of [T.filter((t) => t.vlaga), T.filter((t) => !t.vlaga)]) for (let i = 0; i < sk.length; i += 8) kosi.push(sk.slice(i, i + 8)); } else if (vrsta === 'razsvetljava') { for (let i = 0; i < T.length; i += 12) kosi.push(T.slice(i, i + 12)); } else T.forEach((t) => kosi.push([t]));
        if (vrsta !== 'mocnostni') krogi[vrsta] += kosi.length;
        for (const kr of kosi) {
          // dolžina kabla: vsi različni odseki tokokroga, navpični spusti in dovod iz razdelilnika
          const cel = new Set(); let spusti = 0;
          for (const t of kr) {
            const d = Dr.do(t.x, t.z); if (!d) continue;
            Dr.p.pot(najblizja(M, null, t.x, t.z, (k) => Number.isFinite(kan[k]) && Dr.p.doseg(k), 3)).forEach((c) => cel.add(c));
            const p = crta(M, d.nove, y, dz, dz); p.unshift([t.x, y, t.z]); if (Math.abs(t.y - y) > 0.05) p.unshift([t.x, t.y, t.z]);
            cev(sl, E, vrsta, p, 0.016); spusti += Math.abs(t.y - y);
          }
          const l = cel.size * C + spusti + Math.abs(y - RE.f - 1.5) + 1; st.kabel[vrsta] += l;
          const crka = { razsvetljava: 'L', vticnice: 'V', mocnostni: 'K' }[vrsta], id = crka + (Z.tokokrogi.filter((t) => t.id[0] === crka).length + 1), trif = (kr[0].kabel || '')[0] === '5';
          kr.forEach((t) => { t.k.tk = id; });
          Z.tokokrogi.push({ id, e: E.i, napaja: kr[0].ime || { razsvetljava: 'luči', vticnice: 'vtičnice' }[vrsta], prostori: [...new Set(kr.map((t) => t.s.ime))], mest: kr.filter((t) => vrsta !== 'razsvetljava' || t.luc).length,
            zascita: vrsta === 'razsvetljava' || /1,5/.test(kr[0].kabel || '') ? 'B10' : trif ? '3 × B16' : 'B16', kabel: kr[0].kabel || (vrsta === 'razsvetljava' ? '3 × 1,5 mm²' : '3 × 2,5 mm²'), m: m5(l * 1.1) });
        }
      }
      if (E !== RE) { const y = yv(E, 0.05); cev(sl, E, 'mocnostni', [[rx, RE.f + 1.5, rz], [rx, y, rz]], 0.025); }
    }
    const r05 = (s) => m5(s * 1.1);
    v('Razdelilnik', `ob vhodu (${izb.s.ime})`); v('Svetila', `${st.luci}`); v('Stikala', `${st.stikal}`); v('Dvojne vtičnice', `${st.vtic}`);
    v('Tokokrogi za luči', `${krogi.razsvetljava}, kabel 3 × 1,5 mm², ${r05(st.kabel.razsvetljava)} m`);
    v('Tokokrogi za vtičnice', `${krogi.vticnice}, kabel 3 × 2,5 mm², ${r05(st.kabel.vticnice)} m`);
    v('Samostojni tokokrogi', `${posebni.length}: ${posebni.map((p) => `${p[0]} (${p[1]})`).join(', ')}; skupaj ${r05(st.kabel.mocnostni)} m`);
    v('Zaščita', 'RCD 30 mA za vse vtičnice, kopalnico in zunanje priključke; prenapetostna zaščita v razdelilniku');
  }
  // k točk, enakomerno po prostoru (luči, šobe), odmaknjenih od sten
  function mreza(s, k) {
    if (k === 1) { const c = najblizja(M, null, ...s.sred, (q) => s.E.soba[q] === s.i, 8); return [M.xz(c)]; }
    let T = Array.from({ length: k }, (_, i) => M.xz(s.cel[Math.floor(s.cel.length * (i + 0.5) / k)]));
    for (let r = 0; r < 12; r++) {
      const v = T.map(() => [0, 0, 0]);
      for (let i = 0; i < s.cel.length; i += 5) { const [x, z] = M.xz(s.cel[i]); let b = 0, d = Infinity; T.forEach((t, j) => { const q = (t[0] - x) ** 2 + (t[1] - z) ** 2; if (q < d) { d = q; b = j; } }); v[b][0] += x; v[b][1] += z; v[b][2]++; }
      T = T.map((t, j) => v[j][2] ? [v[j][0] / v[j][2], v[j][1] / v[j][2]] : t);
    }
    return T.map(([x, z]) => M.xz(najblizja(M, null, x, z, (q) => s.E.soba[q] === s.i, 8)));
  }

  // ------------------------------------------------------------ vodovod
  function voda() {
    const sl = 'vodovod', v = popis(sl, 'Vodovod'), st = { hladna: 0, topla: 0 }, [jx, jz] = M.xz(J);
    Object.assign(znak(sl, TE, 'topla', naprava.x, TE.f + 0.95, naprava.z, 0.6, 1.7, 0.6, naprava.nx, naprava.nz), { t: 'naprava', o: 'Hranilnik tople vode' }); napis(sl, TE, 'Hranilnik tople vode', naprava.x + naprava.nx * 0.3, TE.f + 2.05, naprava.z + naprava.nz * 0.3);
    let najdlje = [0, null];
    for (const E of ET) {
      const T = prik.filter((p) => p.E === E); if (!T.length) continue;
      const kan = cene(E, 'tla'), y = E.f - 0.04;
      for (const [vrsta, d] of [['hladna', 0.03], ['topla', -0.03]]) {
        const Dr = new Drevo(M, E, kan, J);
        for (const p of T) {
          if (vrsta === 'topla' && ['wc', 'pomivalni', 'pralni'].includes(p.tip)) continue;
          const r = Dr.do(p.x, p.z); if (!r) continue;
          const h = { wc: 0.8, umivalnik: 0.55, tus: 1.1, kad: 0.7, korito: 0.55, pomivalni: 0.5, pralni: 0.8 }[p.tip], c = crta(M, r.nove, y, d, d);
          c.unshift([p.x + d, E.f + h, p.z + d], [p.x + d, y, p.z + d]); st[vrsta] += cev(sl, E, vrsta, c, r.dolzina > 6 ? 0.016 : 0.013);
          if (vrsta === 'topla' && r.dolzina > najdlje[0]) najdlje = [r.dolzina, p];
          Object.assign(znak(sl, E, vrsta, p.x + d, E.f + h, p.z + d, 0.05, 0.05, 0.04, p.q.nx, p.q.nz), { t: 'pipa', o: p.tip });
        }
        if (E !== TE) st[vrsta] += cev(sl, E, vrsta, [[jx + d, TE.f + 0.3, jz + d], [jx + d, y, jz + d]], 0.018);
        else cev(sl, E, vrsta, [[jx + d, y, jz + d], [jx + d, TE.f + 1.2, jz + d], [naprava.x + d, TE.f + 1.2, naprava.z + d]], 0.018);
      }
    }
    // dovod od zunaj: vodomerni jašek pred vhodom, cev pod nivojem zmrzovanja
    const [ux, uz] = vhod ? vhod.v.xz((vhod.v.l + vhod.v.d) / 2, 0) : [jx, jz], VJ = zunanje(ux, uz, 2.5);
    if (VJ != null) {
      const [x, z] = M.xz(VJ), t = S.teren(x, z), y = Math.min(t - 0.9, E0.f - 0.9), kan = new Float32Array(M.n).fill(1), r = new Drevo(M, E0, kan, J).do(x, z), c = crta(M, r.nove, y);
      c.push([jx, E0.f, jz], [jx, TE.f + 0.3, jz]); st.dovod = cev(sl, null, 'hladna', c, 0.022, true); Object.assign(znak(sl, null, 'hladna', x, t - 0.45, z, 0.8, 1, 0.8, 0, 0, true), { t: 'jasek', o: 'Vodomerni jašek' }); napis(sl, null, 'Vodomerni jašek', x, t + 0.5, z);
    }
    const st2 = (t) => prik.filter((p) => t.includes(p.tip)).length;
    v('Odjemna mesta', [['wc', 'WC'], ['umivalnik', 'umivalnik'], ['tus', 'tuš'], ['kad', 'kad'], ['korito', 'kuhinjsko korito'], ['pomivalni', 'pomivalni stroj'], ['pralni', 'pralni stroj']].map(([k, i]) => [st2([k]), i]).filter(([k]) => k).map(([k, i]) => `${k} × ${i}`).join(', ') || 'ni prepoznanih');
    v('Hladna voda', `večplastna cev 16–20 mm, ${m5(st.hladna * 1.1)} m`); v('Topla voda', `večplastna cev 16–20 mm z izolacijo, ${m5(st.topla * 1.1)} m`);
    if (st.dovod) v('Dovod od vodomernega jaška', `PE 32 mm, ${m5(st.dovod)} m, vkopan pod nivo zmrzovanja`);
    v('Hranilnik tople vode', `200–300 l, prostor »${tehnika.ime}«`);
    if (najdlje[0] > 10) { v('Cirkulacija tople vode', `smiselna, najdaljša veja meri ${f0(najdlje[0])} m`); pozor(`Topla voda ima do mesta »${najdlje[1].s.ime}« ${f0(najdlje[0])} m cevi, zato priteče z zamikom. Naprave postavite bliže ali dodajte cirkulacijo.`); }
    return { jx, jz };
  }

  // ------------------------------------------------------------ kanalizacija
  function kanalizacija() {
    const sl = 'kanalizacija', v = popis(sl, 'Kanalizacija'), DN = { wc: 0.055, tus: 0.025, kad: 0.025, umivalnik: 0.02, korito: 0.025, pomivalni: 0.02, pralni: 0.025 };
    if (!prik.length) { v('Odtoki', 'v modelu ni kopalnice, WC ali kuhinje'); return; }
    let s50 = 0, s110 = 0; const vert = [], NAJVEC = 3.5;
    // vertikale: najprej pri WC, vsaka zbere odtoke v bližini v vseh etažah
    for (const p of [...prik].sort((a, b) => (b.tip === 'wc') - (a.tip === 'wc') || b.E.i - a.E.i)) {
      const d = (w) => Math.hypot(w.x - p.x, w.z - p.z), w = vert.filter((q) => d(q) < NAJVEC).sort((a, b) => d(a) - d(b))[0];
      if (w) { w.p.push(p); continue; }
      const c = najblizja(M, null, p.x - p.q.nx * 0.1, p.z - p.q.nz * 0.1, (k) => p.E.zid[k] === ZID, 0.6) ?? M.c(p.x, p.z), [x, z] = M.xz(c); vert.push({ x, z, c, p: [p] });
    }
    // jašek na najnižjem terenu okoli objekta, zunaj stopinje spodnje etaže
    const rob = obrisna(E0), kand = []; for (let i = 0; i < 24; i++) { const c = rob[Math.floor(rob.length * i / 24)], [x, z] = M.xz(c), k = zunanje(x, z, 2.2); if (k != null) { const [a, b] = M.xz(k), d = Math.min(...vert.map((w) => Math.hypot(w.x - a, w.z - b))); kand.push({ k, x: a, z: b, t: S.teren(a, b), d }); } }
    const RJ = kand.sort((a, b) => a.t + a.d * 0.06 - b.t - b.d * 0.06)[0], y0 = E0.f - 0.45;
    const zem = new Float32Array(M.n).fill(1), Dz = RJ ? new Drevo(M, E0, zem, RJ.k) : null, najd = Dz ? Math.max(...vert.map((w) => Dz.p.pot(w.c).length * C)) : 0;
    // na jašku je cev najniže; od tam navzgor 2 % proti vertikalam
    const yj = RJ ? Math.min(y0 - 0.02 * najd, RJ.t - 0.8) : y0;
    vert.forEach((w, i) => {
      const najv = Math.max(...w.p.map((p) => p.E.i)), wc = w.p.some((p) => p.tip === 'wc'), r = wc ? 0.055 : 0.0375, spodaj = Dz ? Math.min(y0, yj + 0.02 * Dz.p.pot(w.c).length * C) : y0, TOP = ET[ET.length - 1];
      const vrh = Math.max(streha(w.x, w.z) + 0.5, TOP.f + 2); Z.vertikale.push({ x: w.x, z: w.z, do: najv, dn: wc ? 110 : 75, tipi: w.p.map((p) => p.tip) });
      for (const E of ET.slice(0, najv + 1)) { const nad = ET[E.i + 1]; s110 += cev(sl, E, 'odtok', [[w.x, E.i ? E.f - 0.3 : spodaj, w.z], [w.x, nad && E.i < najv ? nad.f - 0.3 : E.f + 0.3, w.z]], r); }
      cev(sl, ET[najv], 'zrak', [[w.x, ET[najv].f + 0.3, w.z], [w.x, vrh, w.z]], r * 0.8); napis(sl, ET[najv], `Vertikala ${i + 1}`, w.x, ET[najv].f + 1.5, w.z);
      for (const E of ET.slice(0, najv)) { const s = E.soba[w.c]; if (s >= 0 && E.zid[w.c] !== ZID && !obSteniBlizu(E, w.c)) pozor(`Odtočna vertikala ${i + 1} iz etaže zgoraj pride v prostor »${E.sobe[s].ime}« stran od stene. Predvidite obložen steber ali kopalnico premaknite nad mokri prostor spodaj.`); }
      for (const E of ET) {
        const T = w.p.filter((p) => p.E === E); if (!T.length) continue;
        const Dr = new Drevo(M, E, cene(E, 'tla'), w.c);
        for (const p of T.sort((a, b) => DN[b.tip] - DN[a.tip])) {
          const d = Dr.do(p.x, p.z); if (!d) continue; const nag = (c) => E.f - 0.12 - 0.02 * (NAJVEC - Math.min(NAJVEC, Dr.razdalja(c)));
          const c = crta(M, d.nove, nag); c.unshift([p.x, E.f + (p.tip === 'wc' ? 0.15 : p.tip === 'tus' || p.tip === 'kad' ? 0 : 0.45), p.z]); const l = cev(sl, E, 'odtok', c, DN[p.tip]); if (p.tip === 'wc') s110 += l; else s50 += l;
          if (p.tip === 'wc' && d.dolzina > 1.5 && E.i) pozor(`WC v prostoru »${p.s.ime}« je ${f1(d.dolzina)} m od vertikale. Odtok DN 110 s padcem 2 % potrebuje znižan strop spodaj ali inštalacijsko steno.`);
          else if (d.dolzina > 4) pozor(`Odtok (${({ korito: 'korito', umivalnik: 'umivalnik', tus: 'tuš', kad: 'kad' })[p.tip] || 'stroj'}, »${p.s.ime}«) je ${f1(d.dolzina)} m od vertikale; nad 4 m potrebuje svoj oddušnik ali večji premer.`);
        }
      }
    });
    if (Dz) {
      let l = 0; for (const w of vert) { const d = Dz.do(w.x, w.z); if (d) l += cev(sl, null, 'odtok', crta(M, d.nove, (c) => yj + 0.02 * Dz.razdalja(c)), 0.0625, true); }
      const h = Math.max(0.8, RJ.t - yj + 0.2); Object.assign(znak(sl, null, 'odtok', RJ.x, RJ.t - h / 2, RJ.z, 0.8, h, 0.8, 0, 0, true), { t: 'jasek', o: 'Revizijski jašek' }); napis(sl, null, 'Revizijski jašek', RJ.x, RJ.t + 0.5, RJ.z);
      v('Zbiralni vod pod objektom', `PVC DN 125, padec 2 %, ${m5(l)} m do jaška`); v('Revizijski jašek', `globina približno ${f1(h)} m, na nižji strani objekta`);
      if (h > 3) pozor(`Revizijski jašek bi bil globok ${f1(h)} m. Preverite koto javne kanalizacije ali male čistilne naprave.`);
    }
    v('Vertikale z oddušnikom nad streho', `${vert.length}`); v('Odtoki DN 110 (WC in vertikale)', `${m5(s110)} m`); v('Odtoki DN 50', `${m5(s50)} m`);
    v('Priključek', 'javna kanalizacija, mala čistilna naprava ali greznica po pogojih občine');
  }
  function obSteniBlizu(E, c) { return najblizja(M, null, ...M.xz(c), (k) => E.zid[k] === ZID, 0.3) != null; }
  function streha(x, z) { let y = -1e9; const c = M.c(x, z); S.vrh ||= vrhStavbe(S); if (S.vrh.y[c] > -90) y = S.vrh.y[c]; return y; }

  // ------------------------------------------------------------ ogrevanje
  function ogrevanje({ jx, jz }) {
    const sl = 'ogrevanje', v = popis(sl, 'Ogrevanje'), topli = sobe.filter((s) => s.ogrevan), A = topli.reduce((s, q) => s + q.a, 0);
    if (n.ogrevanje === 'brez') { v('Ogrevanje', 'brez centralnega ogrevanja (po izbiri)'); return; }
    if (!topli.length) { v('Ogrevanje', 'ni ogrevanih prostorov'); return; }
    let cevi = 0, zank = 0, dov = 0, rad = 0;
    for (const E of ET) {
      const T = topli.filter((s) => s.E === E); if (!T.length) continue;
      // razdelilec: hodnik ali tehnika v etaži, čim bližje jašku
      const rs = [...E.sobe].filter((s) => s.stene.length > 12).sort((a, b) => (['tehnika', 'hodnik', 'shramba', 'klet', 'kopalnica'].indexOf(a.tip) + 1 || 9) - (['tehnika', 'hodnik', 'shramba', 'klet', 'kopalnica'].indexOf(b.tip) + 1 || 9))[0] || E.sobe[0], q = obSteni(rs, jx, jz, 0.45);
      Object.assign(znak(sl, E, 'dovod', q.x, E.f + 0.6, q.z, 0.7, 0.6, 0.12, q.nx, q.nz), { t: 'naprava', o: 'Razdelilec' }); napis(sl, E, n.ogrevanje === 'radiatorji' ? 'Razdelilec' : 'Razdelilec talnega', q.x, E.f + 1.1, q.z);
      const kan = cene(E, 'tla'), Dr = new Drevo(M, E, kan, M.c(q.x, q.z)), r0 = new Drevo(M, E, kan, J).do(q.x, q.z);
      for (const [vr, d] of [['dovod', 0.08], ['povratek', 0.12]]) { if (r0) { const c = crta(M, r0.nove, E.f - 0.05, d, d); if (E !== TE) c.push([jx + d, TE.f + 0.4, jz + d]); dov += cev(sl, E, vr, c, 0.018); } }
      for (const s of T) {
        if (n.ogrevanje === 'radiatorji') {
          const W = s.a * W_M2 * (s.tip === 'kopalnica' ? 1.4 : 1), ok = E.okna.map((o) => ({ o, t: obSteni(s, o.x, o.z) })).filter((k) => Math.hypot(k.t.x - k.o.x, k.t.z - k.o.z) < 0.55 && E.soba[k.t.c] === s.i).slice(0, Math.max(1, Math.round(s.a / 14)));
          const mesta = ok.length ? ok.map((k) => k.t) : s.a > 3 ? [obSteni(s, ...s.sred, 0.7)] : [];
          for (const t of mesta) {
            const sir = Math.max(0.5, Math.min(1.8, W / mesta.length / 900)); rad++; s.rad = (s.rad || 0) + 1; znak(sl, E, 'dovod', t.x + t.nx * 0.04, E.f + 0.42, t.z + t.nz * 0.04, sir, 0.55, 0.09, t.nx, t.nz).t = 'radiator';
            for (const [vr, d] of [['dovod', 0.025], ['povratek', -0.025]]) { const Dv = Dr['_' + vr] ||= new Drevo(M, E, kan, M.c(q.x, q.z)), r = Dv.do(t.x, t.z); if (r) { const c = crta(M, r.nove, E.f - 0.03, d, d); c.unshift([t.x + d, E.f + 0.2, t.z + d], [t.x + d, E.f - 0.03, t.z + d]); cevi += cev(sl, E, vr, c, 0.01); } }
          }
          continue;
        }
        const zanke = kaca(s, s.tip === 'kopalnica' ? 0.1 : 0.15); if (!zanke.length) continue;
        for (const z of zanke) {
          const kosov = Math.ceil(dolzina(z) / 90); zank += kosov; s.zank = (s.zank || 0) + kosov;
          const l = cev(sl, E, 'dovod', z, 0.009), r = Dr.do(z[0][0], z[0][2]); cevi += l;
          if (r) { for (const [vr, d] of [['dovod', 0.02], ['povratek', -0.03]]) cev(sl, E, vr, crta(M, r.nove, E.f + 0.01, d, d), 0.009); cevi += 2 * r.dolzina * kosov; }
        }
      }
    }
    const kW = A * W_M2 / 1000, zp = zunanje(naprava.x, naprava.z, 0.45);
    // zunanja enota ob steni, čim bližje tehniki
    if (zp != null) {
      const [x, z] = M.xz(zp), t = Math.max(S.teren(x, z), -1e3), kan = new Float32Array(M.n).fill(1), r = new Drevo(M, TE, kan, J).do(x, z), nz0 = Math.abs(x - naprava.x) > Math.abs(z - naprava.z) ? [1, 0] : [0, 1];
      Object.assign(znak(sl, null, 'zrak', x, t + 0.55, z, 1.1, 0.9, 0.45, ...nz0.map((q) => q * 1e-9)), { t: 'naprava', o: 'Toplotna črpalka' }); Z.znaki[Z.znaki.length - 1].w = nz0[0] ? 0.45 : 1.1; Z.znaki[Z.znaki.length - 1].d = nz0[0] ? 1.1 : 0.45;
      napis(sl, null, 'Toplotna črpalka', x, t + 1.4, z);
      for (const [vr, d] of [['dovod', 0.05], ['povratek', -0.05]]) { const c = crta(M, r.nove, Math.min(t - 0.3, TE.f - 0.3), d, d); c.unshift([x + d, t + 0.3, z + d]); c.push([jx + d, TE.f + 0.4, jz + d]); dov += cev(sl, null, vr, c, 0.02, true); }
    }
    v('Ogrevana površina', `${f0(A)} m²`); v('Toplotna črpalka zrak–voda', `približno ${f1(Math.max(3, kW + 1))} kW (ocena ${W_M2} W/m² in topla voda)`);
    if (n.ogrevanje === 'radiatorji') { v('Nizkotemperaturni radiatorji', `${rad}`); v('Cevi do radiatorjev', `16 mm, ${m5(cevi * 1.05)} m`); } else { v('Talno ogrevanje', `${zank} zank, cev 16 mm, ${m5(cevi * 1.05)} m, razmik 15 cm (kopalnica 10 cm)`); }
    v('Razvod do razdelilcev', `${m5(dov)} m izolirane cevi 26 mm`);
  }
  // kača talnega ogrevanja: vrste vzdolž daljše strani; prostor, ki ni pravokoten, dobi več polj
  function kaca(s, korak) {
    const E = s.E, brez = s.kosi.filter((k) => (JE.kad.test(k.ime) || JE.tus.test(k.ime) || (JE.kuhinja.test(k.ime) && !JE.luc.test(k.ime))) && k.b.min.y < E.f + 0.5);
    const slabo = new Uint8Array(M.n); for (let i = 0; i < M.n; i++) slabo[i] = E.soba[i] === s.i && E.tla[i] ? 0 : 1; for (const k of brez) pravokotnik(M, k.b.min.x, k.b.max.x, k.b.min.z, k.b.max.z, (c) => { slabo[c] = 1; });
    const vs = vsote(M, slabo), da = (i, j) => !vs(i - 2, j - 2, 5, 5); let i0 = M.nx, i1 = 0, j0 = M.nz, j1 = 0;
    for (const c of s.cel) { const i = c % M.nx, j = Math.floor(c / M.nx); i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    const vX = i1 - i0 >= j1 - j0, [a0, a1, b0, b1] = vX ? [i0, i1, j0, j1] : [j0, j1, i0, i1], dk = Math.round(korak / C), polja = [], y = E.f + 0.02;
    const xyz = (a, b) => { const [x, z] = M.xz(vX ? b * M.nx + a : a * M.nx + b); return [x, y, z]; };
    for (let b = b0 + 3; b <= b1 - 2; b += dk) {
      const vrste = []; let z = -1;
      for (let a = a0; a <= a1 + 1; a++) { const d = a <= a1 && (vX ? da(a, b) : da(b, a)); if (d && z < 0) z = a; if (!d && z >= 0) { if (a - 1 - z >= 8) vrste.push([z, a - 1]); z = -1; } }
      const prosta = polja.filter((p) => p.b === b - dk);
      for (const [l, d] of vrste) {
        // vrsta se nadaljuje, če je zavoj ob isti steni (razlika do 40 cm), sicer začne novo polje
        const p = prosta.find((q) => !q.vzeto && Math.min(q.d, d) - Math.max(q.l, l) > 0.5 * Math.max(q.d - q.l, d - l) && Math.abs((q.desno ? q.d - d : q.l - l)) <= 8);
        if (p) { p.vzeto = 1; const e = p.desno ? [d, l] : [l, d]; p.t.push(xyz(e[0], b), xyz(e[1], b)); p.desno = !p.desno; Object.assign(p, { b, l, d }); }
        else polja.push({ b, l, d, desno: true, t: [xyz(l, b), xyz(d, b)] });
      }
      for (const p of polja) p.vzeto = 0;
    }
    return polja.map((p) => p.t).filter((t) => dolzina(t) > 4);
  }

  // ------------------------------------------------------------ prezračevanje
  function prezracevanje() {
    const sl = 'prezracevanje', v = popis(sl, 'Prezračevanje'), DOV = { dnevna: 60, spalnica: 40, soba: 25, kabinet: 25, jedilnica: 20, drugo: 20 }, ODV = { kopalnica: 40, kuhinja: 60, wc: 20, shramba: 15, tehnika: 15 };
    const T = sobe.flatMap((s) => [...(DOV[s.tip] ? [{ s, q: DOV[s.tip], vr: 'svez' }] : []), ...(s.kuhinja || ODV[s.tip] ? [{ s, q: s.kuhinja ? 60 : ODV[s.tip], vr: 'odpadni' }] : [])]).filter((t) => t.s.tip !== 'garaza');
    const vs = (k) => T.filter((t) => t.vr === k).reduce((s, t) => s + t.q, 0), Q = Math.max(vs('svez'), vs('odpadni')); if (!vs('svez')) { v('Prezračevanje', 'ni bivalnih prostorov za dovod zraka'); return; }
    let l75 = 0, sob = 0; const px = naprava.x + naprava.nz * 0.7, pz = naprava.z + naprava.nx * 0.7, q = obSteni(tehnika, px, pz), yE = TE.f + Math.max(1.6, tehnika.h - 0.4), ys = (E) => E.f + E.h - 0.08, [jx, jz] = M.xz(J);
    Object.assign(znak(sl, TE, 'zrak', q.x, yE, q.z, 0.8, 0.6, 0.5, q.nx, q.nz), { t: 'naprava', o: 'Prezračevalna enota' }); for (const t of T) Z.zrak.push({ e: t.s.E.i, prostor: t.s.ime, vrsta: t.vr === 'svez' ? 'dovod' : 'odvod', q: t.q }); napis(sl, TE, 'Prezračevalna enota', q.x + q.nx * 0.25, yE + 0.5, q.z + q.nz * 0.25);
    for (const E of ET) for (const [vr, d] of [['svez', 0.06], ['odpadni', -0.06]]) {
      const t = T.filter((k) => k.s.E === E && k.vr === vr); if (!t.length) continue; const kan = cene(E, 'strop'), Dr = new Drevo(M, E, kan, E === TE ? M.c(q.x, q.z) : J);
      for (const k of t) {
        // dovod sredi prostora, odvod nad kuhinjo, WC ali tušem
        const kos = vr === 'odpadni' && prik.find((p) => p.s === k.s && ['korito', 'wc', 'tus'].includes(p.tip)), cilji = kos ? [M.xz(najblizja(M, null, kos.x + kos.q.nx * 0.6, kos.z + kos.q.nz * 0.6, (c) => E.soba[c] === k.s.i, 3))] : mreza(k.s, Math.max(1, Math.round(k.q / 35))).map(([x, z]) => M.xz(najblizja(M, null, x + 0.5, z, (c) => E.soba[c] === k.s.i, 4)));
        for (const [x, z] of cilji) {
          const y = Math.min(ys(E), (E.strop[M.c(x, z)] < 90 ? E.strop[M.c(x, z)] : 99) - 0.08); sob++; Object.assign(znak(sl, E, vr, x, y - 0.05, z, 0.18, 0.04, 0.18, 0, 0), { t: 'soba', o: f0(k.q / cilji.length) });
          const r = Dr.do(x, z); if (r) { cev(sl, E, vr, [[x, y - 0.04, z], ...crta(M, r.nove, ys(E), d, d)], 0.0375); l75 += r.dolzina * Math.ceil(k.q / cilji.length / 30); }
        }
      }
      if (E !== TE) cev(sl, E, vr, [[jx + d, yE, jz + d], [jx + d, ys(E), jz + d]], 0.06); else cev(sl, E, vr, [[q.x + d, yE, q.z + d], [q.x + d, ys(E), q.z + d]], 0.06);
    }
    // zajem in izpuh na fasadi, vsaj 2 m narazen
    let l160 = 0;
    const obris = obrisna(TE).filter((c) => [1, -1, M.nx, -M.nx].some((k) => TE.zid[c + k] === ZID)), dk = Math.max(1, Math.floor(obris.length / 60));
    const mesta = obris.filter((_, i) => i % dk === 0).map((c) => { const [x, z] = M.xz(c); return { c, x, z, d: Math.hypot(x - q.x, z - q.z) + (S.teren(x, z) > yE - 0.65 ? 100 : 0) }; }).sort((x, y) => x.d - y.d);  // nad terenom
    const rob = (brez) => (mesta.find((m) => brez.every(([a, b]) => Math.hypot(a - m.x, b - m.z) > 2)) || {}).c, a = rob([]), b = a == null ? null : rob([M.xz(a)]);
    for (const [c, vr, ime] of [[a, 'svez', 'Zajem zraka'], [b, 'odpadni', 'Izpuh']]) if (c != null) { const [x, z] = M.xz(c), kan = cene(TE, 'strop'); kan[c] = 1; const r = new Drevo(M, TE, kan, M.c(q.x, q.z)).do(x, z), y = yE + 0.15; if (r) l160 += cev(sl, TE, vr, crta(M, r.nove, y), 0.08); Object.assign(znak(sl, TE, vr, x, y, z, 0.25, 0.25, 0.25, 0, 0), { t: 'soba', o: ime }); napis(sl, TE, ime, x, y + 0.35, z); if (y < S.teren(x, z) + 0.8) pozor(`${ime} prezračevanja bi bil ob tehničnem prostoru pod terenom ali tik nad njim; speljite ga višje, vsaj 0,8 m nad teren.`); }
    v('Prezračevalna enota z vračanjem toplote', `vsaj ${f0(Math.ceil(Q * 1.3 / 10) * 10)} m³/h (običajno delovanje ${f0(Q)} m³/h)`); v('Dovodne in odvodne šobe', `${sob}`);
    v('Cevi do šob', `DN 75, ${m5(l75 * 1.1)} m`); if (l160) v('Zajem in izpuh', `DN 160 z izolacijo, ${m5(l160)} m`);
  }

  // ------------------------------------------------------------ sončna elektrarna
  function sonce() {
    const sl = 'sonce', v = popis(sl, 'Sončna elektrarna'); if (n.sonce === 'brez') { v('Sončna elektrarna', 'ni izbrana'); return; }
    const najvec = Number(n.sonce) || 10, H = S.vrh ||= vrhStavbe(S), rac = H.ravnine.filter((r) => r.a > 6), svet = new THREE.Matrix3().setFromMatrix4(S.glavni.matrixWorld), izbor = [];
    for (const r of rac) {
      const nw = new THREE.Vector3(...r.n).applyMatrix3(svet).normalize(), nagib = Math.acos(Math.min(1, nw.y)) * 180 / Math.PI, az = nagib < 3 ? 0 : Math.atan2(nw.x, nw.z) * 180 / Math.PI;  // 0 = jug (+z), + = vzhod
      const k = (1 - 1.2e-4 * (nagib - 33) ** 2) * (1 - (1 - Math.cos(az * Math.PI / 180)) * 0.15 * Math.min(1.5, nagib / 30)); izbor.push({ r, k, az, nagib, p: polozi(r) });
    }
    izbor.sort((a, b) => b.k - a.k); let st = Math.floor(najvec / PANEL[2] + 0.01), kos = 0, kwh = 0, vseh = 0; const strani = []; let prvi = null;
    for (const q of izbor) { if (q.k < 0.78) continue; vseh += q.p.length; const m = q.p.slice(0, st); if (!m.length) continue; st -= m.length; kos += m.length; kwh += m.length * PANEL[2] * DONOS * q.k; prvi ||= m[0]; strani.push(`${stran(q)}, naklon ${f0(q.nagib)}°: ${m.length}`); for (const p of m) Z.ploskve.push({ sloj: sl, ...p }); }
    if (!kos) { v('Sončna elektrarna', 'na strehi ni dovolj velike sončne površine za panele'); pozor('Streha nima dovolj velike neprekinjene površine s primerno lego za sončne panele.'); return; }
    const i = obSteni(tehnika, naprava.x - naprava.nz * 0.9, naprava.z - naprava.nx * 0.9); Object.assign(znak(sl, TE, 'sonce', i.x, TE.f + 1.4, i.z, 0.45, 0.5, 0.2, i.nx, i.nz), { t: 'naprava', o: 'Razsmernik' }); napis(sl, TE, 'Razsmernik', i.x, TE.f + 1.85, i.z);
    const [jx, jz] = M.xz(J), vrhJ = Math.max(streha(jx, jz), TE.f + 2), kan = new Float32Array(M.n).fill(1), r = new Drevo(M, ET[ET.length - 1], kan, J).do(prvi.x, prvi.z);
    const l = cev(sl, { i: STREHA }, 'dc', crta(M, r.nove, (c) => { const [x, z] = M.xz(c); const y = streha(x, z); return (y > -90 ? y : vrhJ) + 0.05; }).concat([[jx, vrhJ, jz], [jx, TE.f + 1.4, jz], [i.x, TE.f + 1.4, i.z]]), 0.012);
    v('Paneli', `${kos} × ${f0(PANEL[2] * 1000)} Wp, skupaj ${f1(kos * PANEL[2])} kWp`); v('Lega panelov', strani.join('; ')); v('Letna proizvodnja', `približno ${f0(Math.round(kwh / 100) * 100)} kWh, brez upoštevanja senčenja`);
    v('Razsmernik', `${f0(Math.max(3, Math.round(kos * PANEL[2])))} kW, prostor »${tehnika.ime}«`); v('Solarni kabel', `6 mm², ${m5(l * 2)} m`); if (vseh > kos) v('Na strehi je prostora za', `${vseh} panelov (${f1(vseh * PANEL[2])} kWp)`);
  }
  function stran(q) { if (q.nagib < 3) return 'ravna streha'; const s = ['jug', 'jugovzhod', 'vzhod', 'severovzhod', 'sever', 'severozahod', 'zahod', 'jugozahod']; return s[(Math.round(q.az / 45) + 8) % 8]; }
  // mreža panelov v ravnini strešine; vsak v celoti leži na njej, brez dimnika, frčade in strešnega okna
  function polozi(r) {
    const N = new THREE.Vector3(...r.n), u = Math.abs(N.y) > 0.999 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(N.z, 0, -N.x).normalize(), w = new THREE.Vector3().crossVectors(u, N).normalize(), H = S.vrh; if (w.y > 0) w.negate();
    let u0 = 1e9, u1 = -1e9, w0 = 1e9, w1 = -1e9; const P = new THREE.Vector3(), na = new THREE.Vector3(); for (const c of r.cel) { const [x, z] = M.xz(c); P.set(x, H.y[c], z); const a = P.dot(u), b = P.dot(w); u0 = Math.min(u0, a); u1 = Math.max(u1, a); w0 = Math.min(w0, b); w1 = Math.max(w1, b); }
    let naj = []; const g = 0.02, rob = 0.3;
    for (const [pw, ph] of [[PANEL[0], PANEL[1]], [PANEL[1], PANEL[0]]]) for (const zam of [0, 0.25, 0.5]) for (const zw of [0, 0.3, 0.6]) {
      const v = [];
      for (let b = w0 + rob + zw; b + ph <= w1 - rob; b += ph + g) for (let a = u0 + rob + zam; a + pw <= u1 - rob; a += pw + g) {
        let da = true; for (let i = 0; i <= 4 && da; i++) for (let j = 0; j <= 5 && da; j++) { na.copy(N).multiplyScalar(r.d).addScaledVector(u, a - 0.2 + (pw + 0.4) * i / 4).addScaledVector(w, b - 0.2 + (ph + 0.4) * j / 5); if (H.id[M.c(na.x, na.z)] !== r.id) da = false; }
        if (da) { na.copy(N).multiplyScalar(r.d + 0.1).addScaledVector(u, a + pw / 2).addScaledVector(w, b + ph / 2); v.push({ x: na.x, y: na.y, z: na.z, u: u.toArray(), v: w.toArray(), n: N.toArray(), pw, ph, b }); }
      }
      if (v.length > naj.length) naj = v;
    }
    return naj;
  }
}
// najvišja ploskev stavbe v vsaki celici in strešine (ravnine nad stropom zgornje etaže)
function vrhStavbe(S) {
  const { M, deli, etaze } = S, y = new Float32Array(M.n).fill(-99), nr = new Int32Array(M.n).fill(-1), rav = [], id = new Int32Array(M.n).fill(-1);
  for (const d of deli) {
    if (d.b.max.y < etaze[0].f + 1.8) continue; const T = d.T, cache = new Map();
    poTlorisu(M, T, (c, h, t) => {
      if (h <= y[c] + 1e-3) return; let k = cache.get(t);
      if (k === undefined) {
        const a = [T[t + 3] - T[t], T[t + 4] - T[t + 1], T[t + 5] - T[t + 2]], b = [T[t + 6] - T[t], T[t + 7] - T[t + 1], T[t + 8] - T[t + 2]], n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...n) * (n[1] < 0 ? -1 : 1); n.forEach((q, i) => { n[i] = q / l; });
        const e = n[0] * T[t] + n[1] * T[t + 1] + n[2] * T[t + 2]; k = -1;
        if (!d.steklo && n[1] > 0.45) { k = rav.findIndex((r) => r.n[0] * n[0] + r.n[1] * n[1] + r.n[2] * n[2] > 0.9995 && Math.abs(r.d - e) < 0.06); if (k < 0) { k = rav.length; rav.push({ id: k, n, d: e, cel: [], o: d.o }); } }
        cache.set(t, k);
      }
      y[c] = h; nr[c] = k;
    });
  }
  // terasa ali balkon ni streha: ploskev mora ležati nad stropom prostorov pod njo
  for (let c = 0; c < M.n; c++) if (nr[c] >= 0) { const E = [...etaze].reverse().find((e) => e.f < y[c] - 0.5); if (!E || y[c] < E.f + 1.9) continue; id[c] = nr[c]; rav[nr[c]].cel.push(c); }
  for (const r of rav) r.a = r.cel.length * C * C / r.n[1];
  const naj = [...rav].sort((a, b) => b.a - a.a)[0]; S.streha = naj ? naj.o.parent || naj.o : etaze[etaze.length - 1].vzorec;
  return { y, id, ravnine: rav };
}

// ================================================================ izris
function narisi3D(Z, S) {
  const G = new THREE.Group(); G.name = 'Instalacije'; G.matrixAutoUpdate = false; G.matrix.copy(S.glavni.matrixWorld);
  S.vrh ||= vrhStavbe(S);
  const deli = new Map(), osnova = (o) => Object.assign(o, { clippingPlanes: S.clip || [] });
  const del = (sloj, e) => { const k = sloj + e; if (!deli.has(k)) { const g = new THREE.Group(); g.userData = { sloj, vklop: true, vzorec: (e === STREHA ? { vzorec: S.streha } : e < 0 ? S.etaze[0] : S.etaze[e]).vzorec }; deli.set(k, g); G.add(g); } return deli.get(k); };
  const mat = (vrsta, pod) => osnova(new THREE.MeshLambertMaterial({ color: BARVE[vrsta], emissive: BARVE[vrsta], emissiveIntensity: 0.4, toneMapped: false, transparent: true, opacity: pod ? 0.85 : 1, depthTest: !pod }));
  const valj = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), krogla = new THREE.SphereGeometry(1, 8, 6), kocka = new THREE.BoxGeometry(1, 1, 1), gor = new THREE.Vector3(0, 1, 0), I = new THREE.Quaternion();
  const vec = (a) => new THREE.Vector3(...a), skupi = (v, k) => { const m = new Map(); for (const q of v) { const s = k(q); m.has(s) ? m.get(s).push(q) : m.set(s, [q]); } return m; };
  const primerki = (g, geo, m, T, pod) => { if (!T.length) return; const im = new THREE.InstancedMesh(geo, m, T.length); T.forEach((t, i) => im.setMatrixAt(i, t)); im.frustumCulled = false; im.renderOrder = pod ? 8 : 6;  // za prosojnimi stenami, da barve ne zbledijo
    g.add(im); };
  for (const [, v] of skupi(Z.cevi, (c) => [c.sloj, c.e, c.vrsta, !!c.pod].join())) {
    const { sloj, e, vrsta, pod } = v[0], m = mat(vrsta, pod), A = [], B = [];
    for (const c of v) c.p.forEach((a, i) => {
      if (i && i < c.p.length - 1) B.push(new THREE.Matrix4().compose(vec(a), I, new THREE.Vector3(c.r, c.r, c.r))); if (!i) return;
      const p = vec(c.p[i - 1]), q = vec(a), d = q.clone().sub(p), l = d.length(); if (l < 1e-4) return;
      A.push(new THREE.Matrix4().compose(p.add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(gor, d.divideScalar(l)), new THREE.Vector3(c.r, l, c.r)));
    });
    primerki(del(sloj, e), valj, m, A, pod); primerki(del(sloj, e), krogla, m, B, pod);
  }
  for (const [, v] of skupi(Z.znaki, (c) => [c.sloj, c.e, c.vrsta, !!c.pod].join())) primerki(del(v[0].sloj, v[0].e), kocka, mat(v[0].vrsta, v[0].pod), v.map((z) => new THREE.Matrix4().compose(new THREE.Vector3(z.x, z.y, z.z), I, new THREE.Vector3(z.w, z.h, z.d))), v[0].pod);
  if (Z.ploskve.length) {
    const g = new THREE.Group(); g.userData = { sloj: 'sonce', vklop: true, vzorec: S.streha, paneli: true }; G.add(g);  // del strehe: vidni tudi brez napeljav
    const lega = (p, k) => new THREE.Matrix4().makeBasis(vec(p.u).multiplyScalar(p.pw * k), vec(p.n).multiplyScalar(0.035), vec(p.v).multiplyScalar(p.ph * k)).setPosition(p.x, p.y, p.z);
    primerki(g, kocka, osnova(new THREE.MeshStandardMaterial({ color: '#16263d', roughness: 0.25, metalness: 0.4 })), Z.ploskve.map((p) => { const m = lega(p, 0.97), n = vec(p.n).multiplyScalar(0.004); return m.setPosition(p.x + n.x, p.y + n.y, p.z + n.z); }));
    primerki(g, kocka, osnova(new THREE.MeshStandardMaterial({ color: '#c9ced4', roughness: 0.4, metalness: 0.6 })), Z.ploskve.map((p) => lega(p, 1)));
  }
  naravni(Z, S, G, osnova);
  for (const q of Z.napisi) {
    const c = document.createElement('canvas'), x = c.getContext('2d'); c.height = 64; x.font = '600 34px system-ui,sans-serif'; const w = c.width = Math.ceil(x.measureText(q.t).width) + 36;
    x.font = '600 34px system-ui,sans-serif'; x.fillStyle = 'rgba(74,47,34,.92)'; x.beginPath(); x.roundRect(1, 1, w - 2, 62, 20); x.fill(); x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.fillText(q.t, 18, 34);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(0.3 * w / 64, 0.3, 1); s.position.set(q.x, q.y, q.z); s.renderOrder = 20; del(q.sloj, q.e).add(s);
  }
  return G;
}

// vidni deli instalacij, kot so v dokončani hiši: bele vtičnice in stikala na steni, svetila in šobe na stropu, naprave
function naravni(Z, S, G, osnova) {
  const deli = new Map(), ray = new THREE.Raycaster(), W = S.glavni.matrixWorld, m = new THREE.Matrix4(), gor = new THREE.Vector3(0, 1, 0), naprej = new THREE.Vector3(0, 0, 1);
  const barva = (c, sij = 0) => osnova(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55, emissive: c, emissiveIntensity: sij }));
  const M = { bela: barva('#f7f6f2', 0.12), okvir: barva('#cfcac0'), temna: barva('#55524d'), naprava: barva('#e3e5e6'), sij: barva('#ffe9bd', 0.9) };
  const O = { kvader: new THREE.BoxGeometry(1, 1, 1), krog: new THREE.CylinderGeometry(1, 1, 1, 24).rotateX(Math.PI / 2), krogla: new THREE.SphereGeometry(1, 20, 12) };
  // prva ploskev stavbe (stena, strop) od točke p v smeri v (lokalne osi)
  const zadetek = (p, v, dalec) => {
    const c = p.clone().addScaledVector(v, dalec), b = new THREE.Box3().setFromPoints([p, c]).expandByScalar(0.01);
    ray.set(p.clone().applyMatrix4(W), v.clone().transformDirection(W)); ray.far = dalec;
    const h = ray.intersectObjects(S.deli.filter((d) => !d.steklo && d.b.intersectsBox(b)).map((d) => d.o), false)[0]; if (!h) return null;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld).transformDirection(S.inv); return { d: h.distance, n: n.dot(v) > 0 ? n.negate() : n };
  };
  // kos (w × h × d, m) na točki p: os z gleda v smeri n, premik je v oseh kosa
  const kos = (q, vidno, obl, mat, p, n, [w, h, d], [dx, dy, dz] = [0, 0, 0]) => {
    const e = q.e < 0 ? S.etaze[0] : S.etaze[q.e], k = [q.sloj, q.e, vidno].join(), kk = obl + mat;
    if (!deli.has(k)) { const g = new THREE.Group(); g.userData = { sloj: q.sloj, vklop: true, vidno, vzorec: e.vzorec, T: new Map() }; deli.set(k, g); G.add(g); }
    const T = deli.get(k).userData.T, r = new THREE.Quaternion().setFromUnitVectors(naprej, n);
    if (!T.has(kk)) T.set(kk, { obl, mat, v: [] });
    T.get(kk).v.push(m.clone().compose(new THREE.Vector3(dx, dy, dz).applyQuaternion(r).add(p), r, new THREE.Vector3(w, h, d)));
  };
  const ima = (re) => S.kosi.some((k) => re.test(k.ime));
  for (const q of Z.znaki) {
    if (q.pod || !q.t) continue;
    const n = new THREE.Vector3(Math.round(q.nx), 0, Math.round(q.nz)), g = q.nx ? q.w : q.d, sir = q.nx ? q.d : q.w, p = new THREE.Vector3(q.x, q.y, q.z);
    if (['vticnica', 'stikalo', 'razdelilnik', 'radiator'].includes(q.t)) {
      if (!q.nx && !q.nz) continue;
      // mreža tlorisa ima celice po 5 cm: točno lego površine da žarek proti steni
      p.addScaledVector(n, 0.12); const z = zadetek(p, n.clone().negate(), 0.4); if (z) p.addScaledVector(n, -z.d); else if (q.t === 'vticnica' || q.t === 'stikalo') continue; else p.addScaledVector(n, -0.12 - g / 2);
    }
    if (q.t === 'vticnica') {
      kos(q, 1, 'kvader', 'okvir', p, n, [0.162, 0.086, 0.008], [0, 0, 0.004]); kos(q, 1, 'kvader', 'bela', p, n, [0.152, 0.076, 0.012], [0, 0, 0.006]);
      for (const x of [-0.037, 0.037]) { kos(q, 1, 'krog', 'okvir', p, n, [0.026, 0.026, 0.002], [x, 0, 0.0125]); for (const l of [-0.0095, 0.0095]) kos(q, 1, 'krog', 'temna', p, n, [0.004, 0.004, 0.002], [x + l, 0, 0.0135]); }
    } else if (q.t === 'stikalo') {
      kos(q, 1, 'kvader', 'okvir', p, n, [0.086, 0.086, 0.008], [0, 0, 0.004]); kos(q, 1, 'kvader', 'bela', p, n, [0.076, 0.076, 0.012], [0, 0, 0.006]); kos(q, 1, 'kvader', 'okvir', p, n, [0.056, 0.056, 0.002], [0, 0, 0.012]); kos(q, 1, 'kvader', 'bela', p, n, [0.052, 0.052, 0.006], [0, 0, 0.012]);
    } else if (q.t === 'luc' || (q.t === 'soba' && q.w < 0.2)) {
      if (q.obst) continue;  // svetilka je že v modelu
      p.y -= 0.1; const z = zadetek(p, gor, 5); if (!z) continue; p.y += z.d;
      if (q.t === 'soba') { kos(q, 2, 'krog', 'okvir', p, z.n, [0.08, 0.08, 0.012], [0, 0, 0.006]); kos(q, 2, 'krog', 'bela', p, z.n, [0.055, 0.055, 0.02], [0, 0, 0.01]); }
      else if (z.d < 0.45) { kos(q, 1, 'krog', 'okvir', p, z.n, [0.15, 0.15, 0.03], [0, 0, 0.015]); kos(q, 1, 'krog', 'sij', p, z.n, [0.135, 0.135, 0.045], [0, 0, 0.0225]); }
      else { const l = z.d - 0.1, dol = new THREE.Vector3(0, -1, 0); kos(q, 1, 'krog', 'okvir', p, dol, [0.05, 0.05, 0.03], [0, 0, 0.015]); kos(q, 1, 'krog', 'temna', p, dol, [0.004, 0.004, l], [0, 0, l / 2]); kos(q, 1, 'krogla', 'sij', p, dol, [0.13, 0.13, 0.13], [0, 0, l + 0.1]); }
    } else if (q.t === 'razdelilnik') {
      kos(q, 2, 'kvader', 'okvir', p, n, [sir, q.h, 0.03], [0, 0, 0.015]); kos(q, 2, 'kvader', 'bela', p, n, [sir - 0.03, q.h - 0.03, 0.04], [0, 0, 0.02]);
    } else if (q.t === 'radiator') {
      kos(q, 2, 'kvader', 'bela', p, n, [sir, q.h, 0.07], [0, 0, 0.065]); for (let x = -sir / 2 + 0.06; x < sir / 2 - 0.03; x += 0.06) kos(q, 2, 'kvader', 'okvir', p, n, [0.006, q.h - 0.06, 0.002], [x, 0, 0.1005]);
    } else if (q.t === 'naprava') {
      if ((q.o === 'Hranilnik tople vode' && ima(/bojler|hranilnik/i)) || (q.o === 'Toplotna črpalka' && ima(/toplotn\S* črpal/i))) continue;
      const v = q.o === 'Hranilnik tople vode';
      if (v) { kos(q, 2, 'krog', 'naprava', p, gor, [q.w / 2, q.d / 2, q.h]); continue; }
      kos(q, 2, 'kvader', 'naprava', p, naprej, [q.w, q.h, q.d]);
      if (q.o === 'Toplotna črpalka') for (const k of [1, -1]) { const s = q.w > q.d ? new THREE.Vector3(0, 0, k) : new THREE.Vector3(k, 0, 0); kos(q, 2, 'krog', 'temna', p, s, [0.33, 0.33, 0.01], [0, 0, Math.min(q.w, q.d) / 2]); }
    } else if (q.t === 'soba') kos(q, 2, 'kvader', 'okvir', p, naprej, [q.w, q.h, q.d]);
  }
  for (const g of deli.values()) {
    for (const { obl, mat, v } of g.userData.T.values()) { const im = new THREE.InstancedMesh(O[obl], M[mat], v.length); v.forEach((t, i) => im.setMatrixAt(i, t)); im.frustumCulled = false; g.add(im); }
    delete g.userData.T;
  }
}

// ================================================================ risbe za izvoz
// maska celic → pravokotniki [x0, z0, x1, z1]
function pravokotniki(M, da) {
  const v = [], odprti = new Map();
  for (let j = 0; j < M.nz; j++) {
    const vrsta = new Set();
    for (let i = 0; i < M.nx; i++) {
      if (!da(j * M.nx + i)) continue; const a = i; while (i + 1 < M.nx && da(j * M.nx + i + 1)) i++;
      const k = a + '_' + i, r = odprti.get(k); vrsta.add(k);
      if (r) r[3] = M.z0 + (j + 1) * C; else { const n = [M.x0 + a * C, M.z0 + j * C, M.x0 + (i + 1) * C, M.z0 + (j + 1) * C]; odprti.set(k, n); v.push(n); }
    }
    for (const k of odprti.keys()) if (!vrsta.has(k)) odprti.delete(k);
  }
  return v.map((r) => r.map((x) => Math.round(x * 1000) / 1000));
}
// meja maske kot daljice [x0, z0, x1, z1]
function meja(M, da) {
  const v = [], smer = (na, nb, f) => { for (let b = 1; b < nb; b++) for (let a = 0; a < na; a++) { const [p, q] = f(a, b); if (da(p) === da(q)) continue; const z = a; while (a + 1 < na && ((g) => da(g[0]) !== da(g[1]))(f(a + 1, b))) a++; v.push([z, a + 1, b]); } return v.splice(0); };
  const r = (x) => Math.round(x * 1000) / 1000;
  return [...smer(M.nx, M.nz, (i, j) => [(j - 1) * M.nx + i, j * M.nx + i]).map(([a, b, j]) => [r(M.x0 + a * C), r(M.z0 + j * C), r(M.x0 + b * C), r(M.z0 + j * C)]),
    ...smer(M.nz, M.nx, (j, i) => [j * M.nx + i - 1, j * M.nx + i]).map(([a, b, i]) => [r(M.x0 + i * C), r(M.z0 + a * C), r(M.x0 + i * C), r(M.z0 + b * C)])];
}
// tloris in vse napeljave v lokalnih oseh objekta (x desno, z navzdol, metri), brez Three.js
function risba(S, Z) {
  const { M } = S, sever = new THREE.Vector3(0, 0, -1).transformDirection(S.inv), nacrt = beriNacrt(), gumbi = [...document.querySelectorAll('[data-f]')].filter((b) => b.dataset.f !== 'all').map((b) => b.textContent.trim());
  const imeEtaze = (E) => { const e = nacrt && nacrt.etaze.map((q) => [Math.abs(q.tla + (S.zamikNacrta || 0) - E.f), q.ime]).sort((a, b) => a[0] - b[0])[0]; return (e && e[0] < 0.4 && e[1]) || (gumbi.length === S.etaze.length && gumbi[E.i]) || (S.etaze.length === 1 ? 'Pritličje' : `${E.i + 1}. etaža od spodaj`); };
  const etaze = S.etaze.map((E) => {
    // okvir le iz dela s prostori (brez prostostoječih stebrov); jedro stene, ki je v modelu votla, zapolnimo
    const hisa = poplavi(M, E.sobe[0].cel[0], (c) => E.notri[c]), votlo = (c) => E.notri[c] && !E.zid[c] && E.soba[c] < 0, polno = new Uint8Array(M.n);
    for (const d of [1, M.nx]) for (let c = 0; c < M.n; c++) if (votlo(c) && !votlo(c - d)) { let n = 1; while (votlo(c + n * d)) n++; if (n * C < 0.6) for (let i = 0; i < n; i++) polno[c + i * d] = 1; }
    const stena = (c) => E.notri[c] && (E.zid[c] === ZID || polno[c]) ? 1 : 0;
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (let c = 0; c < M.n; c++) if (hisa[c]) { const [x, z] = M.xz(c); x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { i: E.i, ime: imeEtaze(E), f: E.f, okvir: [x0 - C / 2, z0 - C / 2, x1 + C / 2, z1 + C / 2],
      stene: pravokotniki(M, stena), rob: meja(M, stena), steklo: [...pravokotniki(M, (c) => E.zid[c] === STEKLO), ...E.okna.map((o) => o.b)],
      vrata: E.vrata.map((v) => { const a = v.xz(v.l, -v.t), b = v.xz(v.d, v.t); return { r: [a[0], a[1], b[0], b[1]], prehod: v.prehod }; }),
      oprema: S.kosi.filter((k) => k.E === E && k.b.min.y < E.f + 1.2 && !JE.luc.test(k.ime)).map((k) => [k.b.min.x, k.b.min.z, k.b.max.x, k.b.max.z]).filter((r) => (r[2] - r[0]) * (r[3] - r[1]) > 0.06),
      sobe: E.sobe.map((s) => { const c = najblizja(M, null, ...s.sred, (q) => E.soba[q] === s.i, 8), [x, z] = c == null ? s.sred : M.xz(c); return { ime: s.ime, tip: s.tip, a: s.a, x, z, zank: s.zank || 0, rad: s.rad || 0, prik: Z.prik.filter((p) => p.s === s).map((p) => p.tip), znaki: Z.znaki.map((k, i) => [k, i]).filter(([k]) => k.e === E.i && k.t && E.soba[M.c(k.x, k.z)] === s.i).map(([, i]) => i) }; }) };
  });
  const H = S.vrh ||= vrhStavbe(S);
  return { etaze, sever: [sever.x, sever.z], streha: H.ravnine.filter((r) => r.a > 2).map((r) => pravokotniki(M, (c) => H.id[c] === r.id)),
    cevi: Z.cevi.map((c) => ({ sloj: c.sloj, e: c.e, vrsta: c.vrsta, p: c.p, r: c.r, pod: !!c.pod })), znaki: Z.znaki, ploskve: Z.ploskve, tokokrogi: Z.tokokrogi, zrak: Z.zrak, vertikale: Z.vertikale, jasek: Z.jasek, popis: Z.popis, barve: BARVE };
}
window.__NG_INST = {
  nacrt(n, scene) { prizor = scene; stavba ||= preberi(scene); return risba(stavba, zasnuj(stavba, n)); },
  // za sliko v izvozu: napeljave v prizoru, vrne njihov obseg; pokazi(null) jih umakne
  pokazi(n) { nast = n ? { ...n, vklop: true, sloji: n.sloji || {} } : { ...nast, vklop: false, paneli: false, vidno: false }; uveljavi(); return skupina && skupina.visible ? new THREE.Box3().setFromObject(skupina) : null; },
};
