// Sosednje stavbe v 3D pogledu so samo tlorisni obris na terenu, brez sten in strehe.
// Nove strani obris narišejo same (predlogi zgradi/primer.html in sadovnjak/predloga.html); ta modul popravi že
// shranjene modele. Vstavita ga ogled.html in js/izvoz.js. Stavbe na sami parceli ostanejo v 3D.
import * as THREE from 'three';

const ROB = 1.5;      // m, napušč strehe čez tloris
const SIRINA = 0.3;   // m, širina črte
const NAJVEC = 200;   // toliko izrisov čakamo na sosede (strani jih lahko dodajo pozneje)

// podatki parcele so v skripti strani: const TEREN={…} oziroma const D={…}
function podatek(besedilo, kljuc) {
  const m = new RegExp(`"${kljuc}"\\s*:\\s*(?=[\\[{])`).exec(besedilo);
  if (!m) return null;
  const zac = m.index + m[0].length;
  let globina = 0;
  for (let i = zac; i < besedilo.length; i++) {
    const c = besedilo[i];
    if (c === '[' || c === '{') globina++;
    else if ((c === ']' || c === '}') && --globina === 0) { try { return JSON.parse(besedilo.slice(zac, i + 1)); } catch { return null; } }
  }
  return null;
}
const znotraj = (x, z, P) => {
  let da = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) da = !da;
  }
  return da;
};
const odRoba = (x, z, P) => Math.min(...P.map(([ax, az], i) => {
  const [bx, bz] = P[(i + 1) % P.length], dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - t * dx, z - az - t * dz);
}));

const izvor = [...document.scripts].map((s) => s.textContent).find((t) => /"bld"\s*:\s*\[/.test(t) && /"grid"\s*:\s*\{/.test(t)) || '';
const G = podatek(izvor, 'grid'), parcela = podatek(izvor, 'parcel') || [];
const naParceli = (b) => typeof b.na_parceli === 'boolean' ? b.na_parceli
  : parcela.length > 2 && znotraj(b.p.reduce((s, q) => s + q[0], 0) / b.p.length, b.p.reduce((s, q) => s + q[1], 0) / b.p.length, parcela);
const sosedje = (podatek(izvor, 'bld') || []).filter((b) => b.p && b.p.length > 2 && !naParceli(b));

function visina(x, z) {
  const fx = x - G.x0, fy = G.z0 - z;
  const i = Math.max(0, Math.min(G.nx - 2, Math.floor(fx))), j = Math.max(0, Math.min(G.ny - 2, Math.floor(fy)));
  const tx = fx - i, ty = fy - j, n = (a, b) => G.h[b * G.nx + a] / 100;
  return n(i, j) * (1 - tx) * (1 - ty) + n(i + 1, j) * tx * (1 - ty) + n(i, j + 1) * (1 - tx) * ty + n(i + 1, j + 1) * tx * ty;
}

// Stavbe, ki jih mreža riše; prazno, če kakšno oglišče sega drugam ali je mreža ploska.
const v = new THREE.Vector3(), M = new THREE.Matrix4();
function pokriva(o) {
  const p = o.geometry.attributes.position, tocke = [];
  if (!p) return [];
  for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
    if (o.isInstancedMesh) { o.getMatrixAt(k, M); M.premultiply(o.matrixWorld); } else M.copy(o.matrixWorld);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(M);
      const d = sosedje.map((b) => znotraj(v.x, v.z, b.p) ? 0 : odRoba(v.x, v.z, b.p));
      if (!(Math.min(...d) <= ROB)) return [];
      tocke.push([v.y - zamik - visina(v.x, v.z), d]);
    }
  }
  if (!tocke.length) return [];
  // stavbe se lahko dotikajo: najprej tista, ki ji pripada cela mreža, sicer je v eni mreži več stavb
  const vsota = sosedje.map((_, s) => tocke.every(([, d]) => d[s] <= ROB) ? tocke.reduce((a, [, d]) => a + d[s], 0) : Infinity);
  const ena = Math.min(...vsota);
  const skupine = new Map();
  for (const [y, d] of tocke) {
    const s = ena < Infinity ? vsota.indexOf(ena) : d.indexOf(Math.min(...d));
    skupine.set(s, [...(skupine.get(s) || []), y]);
  }
  // obris leži na terenu; stene in streha segajo nad njega ali pod njega
  return [...skupine].filter(([, y]) => y.some((q) => Math.abs(q) > 0.45)).map(([s]) => s);
}

// Strani teren prestavijo na tla objekta, zato je med mrežo višin in prizorom stalna razlika.
let zamik = 0;
function dolociZamik(scene) {
  const mreze = [], ray = new THREE.Raycaster(), dol = new THREE.Vector3(0, -1, 0), r = [];
  scene.traverse((o) => { if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.visible && o.geometry) mreze.push(o); });
  for (const [a, b] of [0.2, 0.5, 0.8].flatMap((a) => [0.2, 0.5, 0.8].map((b) => [a, b]))) {
    const x = G.x0 + Math.round(a * (G.nx - 1)), z = G.z0 - Math.round(b * (G.ny - 1));
    ray.set(new THREE.Vector3(x, 2000, z), dol);
    const h = ray.intersectObjects(mreze, false);
    if (h.length) r.push(h[h.length - 1].point.y - visina(x, z));
  }
  r.sort((a, b) => a - b);
  zamik = r.length ? r[r.length >> 1] : 0;
}

const crta = new THREE.MeshBasicMaterial({ color: '#4a2f22', side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
function obris(P) {
  const pos = [], idx = [];
  P.forEach(([ax, az], e) => {
    const [bx, bz] = P[(e + 1) % P.length], l = Math.hypot(bx - ax, bz - az);
    if (l < 0.05) return;
    const ux = (bx - ax) / l, uz = (bz - az) / l, w = SIRINA / 2, n = Math.max(1, Math.ceil(l / 0.5));
    for (let k = 0; k <= n; k++) {
      const d = -w + (l + 2 * w) * k / n;
      for (const s of [w, -w]) { const x = ax + ux * d - uz * s, z = az + uz * d + ux * s; pos.push(x, visina(x, z) + zamik + 0.12, z); }
      if (k) { const q = pos.length / 3 - 4; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  const m = new THREE.Mesh(g, crta);
  m.name = 'sosed-tloris';
  return m;
}

const narisani = new Set(), pregledani = new WeakSet();
let izrisov = 0;
function zamenjaj(scene) {
  const nove = [];
  scene.traverse((o) => { if ((o.isMesh || o.isLine) && !o.isSkinnedMesh && o.geometry && !pregledani.has(o)) nove.push(o); });
  if (!nove.length) return;
  scene.updateMatrixWorld();
  if (!narisani.size) dolociZamik(scene);
  for (const o of nove) {
    pregledani.add(o);
    const zadete = pokriva(o);
    if (!zadete.length) continue;
    o.removeFromParent();  // ne le skrijemo, da ga gumbi strani ne prižgejo znova
    for (const s of zadete) if (!narisani.has(s)) { narisani.add(s); const m = obris(sosedje[s].p); pregledani.add(m); scene.add(m); m.updateMatrixWorld(); }
  }
}

if (G && sosedje.length) {
  const risanje = THREE.Scene.prototype.onBeforeRender;
  THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
    if (izrisov < NAJVEC && camera && camera.isPerspectiveCamera && !renderer.getRenderTarget()) {
      izrisov++;
      try { zamenjaj(scene); } catch (e) { izrisov = NAJVEC; console.warn('sosedje', e); }
    }
    return risanje.apply(this, arguments);
  };
}
