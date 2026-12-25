// Oprema ne sme zapirati vrat, prehodov in oken. Preverba 3D modela objekta po gradnji:
// kos, ki stoji pred vrati ali prehodom (ali omara pred oknom), se prestavi na najbližje prosto mesto v isti sobi.
// Vstavita jo ogled.html in js/izvoz.js, zato velja tudi za modele, narejene pred to preverbo; nova gradnja ni potrebna.
// Opira se na dogovor iz primera strani: kos opreme je skupina z userData.furn, krilo vrat ima mreže z userData.door,
// prehodi brez krila so v window.__odprtine (starejši modeli: prepoznani po prekladi nad prostim delom stene).
// Izid: window.__NG_OPREMA = {premaknjeno:[ime], skrito:[ime], ostalo:[{kos, ovira}]}
import * as THREE from 'three';

const C = 0.05;          // m, celica mreže
const PROSTO = 0.9;      // m prostora pred vrati na obeh straneh stene; toliko naj dobi prestavljeni kos, če gre
const NUJNO = 0.7;       // m, pod tem je vhod zaprt in je kos treba prestaviti
const VIS = 1.9;         // m, kar visi višje, ne ovira hoje
const PRITRJENO = /peč na|peč$|kamin|stopni|držal|ograj/i, VISOKO = /omar|regal|hladil|garderob|vitrin/i, NIC = /preprog|svetil/i;
const SKUPINE = [/kuhin|pult|hladil|štedil|pečic|napa/i, /postelj|nočn/i, /miza|stol|klop/i, /umival|ogledal/i];
const SAM = /stol|nočn|tabure/i, SPREDAJ = /postelj|sedež|kavč|fotelj/i;

const prej = THREE.Scene.prototype.onBeforeRender;
let gotovo = false;
THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (!gotovo && camera && !renderer.getRenderTarget()) {
    gotovo = true;
    setTimeout(() => {
      try { window.__NG_OPREMA = preveri(scene); } catch (e) { console.warn('oprema', e); }
      zbudi();
    }, 0);
  }
  return prej.apply(this, arguments);
};
function zbudi() { for (const t of ['pointermove', 'input']) { window.dispatchEvent(new Event(t)); document.dispatchEvent(new Event(t)); } }
zbudi();  // stran riše le ob spremembi

function preveri(scene) {
  const izid = { premaknjeno: [], skrito: [], ostalo: [] }, stavbe = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!o.userData.furn && !o.userData.door) return;
    let vrh = o; while (vrh.parent && vrh.parent !== scene) vrh = vrh.parent;
    if (!stavbe.has(vrh)) stavbe.set(vrh, { kosi: [], vrata: new Map() });
    const s = stavbe.get(vrh);
    if (o.userData.furn) s.kosi.push(o);
    else if (o.isMesh) s.vrata.set(o.parent, [...(s.vrata.get(o.parent) || []), o]);
  });
  for (const [vrh, s] of stavbe) if (s.kosi.length) stavba(vrh, s, izid);
  if (izid.premaknjeno.length || izid.skrito.length || izid.ostalo.length) console.info('oprema', JSON.stringify(izid));
  return izid;
}

// ---- geometrija v lokalnih oseh stavbe (stene so vzporedne z x in z)
const _v = new THREE.Vector3();
function skatla(mreza, inv) {
  const g = mreza.geometry; if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mreza.matrixWorld));
}
const pravokotnik = (b) => [b.min.x, b.max.x, b.min.z, b.max.z];
const seka = (a, b, e = 0.02) => a[0] < b[1] - e && b[0] < a[1] - e && a[2] < b[3] - e && b[2] < a[3] - e;
const unija = (r) => r.reduce((a, b) => [Math.min(a[0], b[0]), Math.max(a[1], b[1]), Math.min(a[2], b[2]), Math.max(a[3], b[3])]);
const razmik = (a, b) => Math.max(a[0] - b[1], b[0] - a[1], a[2] - b[3], b[2] - a[3]);

function kos(o, inv) {
  const deli = [];
  o.traverse((m) => { if (m.isMesh && m.geometry && !m.isInstancedMesh) deli.push(skatla(m, inv)); });
  if (!deli.length) return null;
  return { o, ime: o.name || '', deli, y0: Math.min(...deli.map((b) => b.min.y)), y1: Math.max(...deli.map((b) => b.max.y)), r: unija(deli.map(pravokotnik)) };
}

function stavba(vrh, s, izid) {
  const inv = vrh.matrixWorld.clone().invert(), stene = [];
  vrh.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.userData.door || !o.geometry.attributes.position) return;
    for (let p = o; p && p !== vrh.parent; p = p.parent) if (p.userData.furn) return;
    stene.push({ o, b: skatla(o, inv) });
  });
  const vrata = [...s.vrata.values()].map((m) => m.map((x) => skatla(x, inv)).reduce((a, b) => a.union(b)));
  const kosi = s.kosi.map((o) => kos(o, inv)).filter(Boolean);
  const javljene = (window.__odprtine || []).map((q) => {
    const b = new THREE.Box3(q.axis === 'x' ? new THREE.Vector3(q.l, q.y, q.c) : new THREE.Vector3(q.c, q.y, q.l),
      q.axis === 'x' ? new THREE.Vector3(q.r, q.y + 2, q.c) : new THREE.Vector3(q.c, q.y + 2, q.r));
    return b.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, q.par.matrixWorld));
  });
  const tla = [];
  for (const b of [...vrata, ...javljene]) if (!tla.some((y) => Math.abs(y - b.min.y) < 0.3)) tla.push(b.min.y);
  tla.sort((a, b) => a - b);
  // kos spada v najvišjo etažo, katere tla niso nad njim
  for (const k of kosi) k.f = tla.filter((y) => y <= k.y0 + 0.2).pop();
  for (const f of tla) {
    const moji = kosi.filter((k) => k.f === f && k.y0 < f + VIS);
    if (moji.length) etaza(f, moji, vrata.concat(javljene).filter((b) => Math.abs(b.min.y - f) < 0.3), stene, izid, inv);
  }
}

// ---- mreža etaže
function etaza(f, kosi, vrata, stene, izid, inv) {
  const [ax, bx, az, bz] = unija([...kosi.map((k) => k.r), ...vrata.map(pravokotnik)]), R = 2;
  const x0 = ax - R, z0 = az - R, nx = Math.ceil((bx - ax + 2 * R) / C), nz = Math.ceil((bz - az + 2 * R) / C);
  if (nx * nz > 1.5e6) return;
  const M = { x0, z0, nx, nz };
  const nizko = new Uint8Array(nx * nz), visoko = new Uint8Array(nx * nz), tla = new Uint8Array(nx * nz);
  for (const { o, b } of stene) {
    if (b.min.y > f + VIS || b.max.y < f - 0.2) continue;
    if (b.max.x < x0 || b.min.x > x0 + nx * C || b.max.z < z0 || b.min.z > z0 + nz * C) continue;
    narisi(M, o, inv, [[nizko, f + 0.15, f + 1], [visoko, f + 1, f + VIS], [tla, f - 0.18, f + 0.08]]);
  }
  const odprtine = vrata.map((b) => odprtina(M, nizko, b));
  for (const { b } of stene) {  // prehodi brez krila: preklada, pod katero je stena prekinjena
    const dx = b.max.x - b.min.x, dz = b.max.z - b.min.z, l = Math.max(dx, dz), t = Math.min(dx, dz);
    if (b.min.y < f + 1.85 || b.min.y > f + 2.4 || l < 0.6 || l > 3 || t > 0.6 || t < 0.04) continue;
    const r = pravokotnik(b), os = dx > dz ? 0 : 2, n = [...r]; n[os] += 0.12; n[os + 1] -= 0.12;
    if (odprtine.some((o) => seka(o.r, r, 0)) || celice(M, n).some((i) => nizko[i] || visoko[i])) continue;
    const ob = (a) => { const q = [...r]; q[os] = a - 0.06; q[os + 1] = a + 0.06; return celice(M, q).some((i) => nizko[i]); };
    if (ob(r[os]) && ob(r[os + 1])) odprtine.push(odprtina(M, nizko, b));
  }
  if (!odprtine.length) return;
  const okna = stene.filter(({ o, b }) => {
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    return m && (m.transmission > 0 || (m.transparent && m.opacity < 0.7)) && b.min.y < f + 1.6 && b.max.y > f + 1.2
      && Math.min(b.max.x - b.min.x, b.max.z - b.min.z) < 0.3;
  }).map(({ b }) => { const r = pravokotnik(b), x = r[1] - r[0] > r[3] - r[2]; return x ? [r[0], r[1], r[2] - 0.4, r[3] + 0.4] : [r[0] - 0.4, r[1] + 0.4, r[2], r[3]]; });

  const E = { f, M, nizko, visoko, tla, odprtine, okna, kosi };
  const ovira = (k) => {
    if (NIC.test(k.ime)) return '';
    const deli = k.deli.filter((b) => b.min.y < f + VIS && b.max.y > f + 0.08).map(pravokotnik);
    if (odprtine.some((o) => deli.some((d) => zapira(d, o)))) return 'vrata ali prehod';
    return VISOKO.test(k.ime) && k.y1 > f + 1.3 && okna.some((w) => deli.some((d) => seka(d, w, 0.25))) ? 'okno' : '';
  };
  const opravljeno = new Set();
  for (let krog = 0; krog < 12; krog++) {
    const k = kosi.find((q) => !opravljeno.has(q) && ovira(q));
    if (!k) break;
    opravljeno.add(k);
    const kaj = ovira(k), cela = skupina(k, kosi);
    if (PRITRJENO.test(k.ime)) { izid.ostalo.push({ kos: k.ime, ovira: kaj }); continue; }
    const poskusi = SAM.test(k.ime) ? [[k], cela] : [cela, [k]];
    let uspeh = false;
    for (const g of poskusi) {
      // brez spremljevalcev: nočna omarica, ki je napoti postelji, se skrije
      const umik = g.length < cela.length ? cela.filter((q) => q !== k && /nočn|svetil/i.test(q.ime)) : [];
      const nazaj = omariceKVzglavju(g, inv), m = najdi(E, g, k, umik);
      if (!m) { nazaj(); continue; }
      premakni(g, m, inv);
      g.forEach((q) => { if (!NIC.test(q.ime)) izid.premaknjeno.push(q.ime); });
      for (const q of umik) if (g.some((a) => seka(a.r, q.r)) || osamljen(q, g)) { q.o.visible = false; izid.skrito.push(q.ime); kosi.splice(kosi.indexOf(q), 1); }
      uspeh = true; break;
    }
    // stol, ki nima kam: raje manj stolov kot zaprt vhod
    if (!uspeh && SAM.test(k.ime)) { k.o.visible = false; izid.skrito.push(k.ime); kosi.splice(kosi.indexOf(k), 1); uspeh = true; }
    if (!uspeh) izid.ostalo.push({ kos: k.ime, ovira: kaj });
  }
}
const osamljen = (q, g) => g.every((a) => razmik(a.r, q.r) > 0.5);

// kosi, ki sodijo skupaj (postelja z nočnima omaricama, miza s stoli, kuhinjski niz) in luči ter preproga ob njih
function skupina(k, kosi) {
  const vz = SKUPINE.find((v) => v.test(k.ime)), g = [k];
  if (vz) for (let i = 0; i < g.length; i++) for (const q of kosi) if (!g.includes(q) && vz.test(q.ime) && razmik(g[i].r, q.r) < 0.3) g.push(q);
  const r = unija(g.map((q) => q.r)), v = (q) => [(q.r[0] + q.r[1]) / 2, (q.r[2] + q.r[3]) / 2];
  for (const q of kosi) if (!g.includes(q) && NIC.test(q.ime)) { const [x, z] = v(q); if (x > r[0] && x < r[1] && z > r[2] && z < r[3]) g.push(q); }
  return g;
}

function celice(M, r) {
  const i0 = Math.max(0, Math.floor((r[0] - M.x0) / C + 1e-6)), i1 = Math.min(M.nx - 1, Math.ceil((r[1] - M.x0) / C - 1e-6) - 1);
  const j0 = Math.max(0, Math.floor((r[2] - M.z0) / C + 1e-6)), j1 = Math.min(M.nz - 1, Math.ceil((r[3] - M.z0) / C - 1e-6) - 1), v = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) v.push(j * M.nx + i);
  return v;
}

// tloris odprtine v steni in prosti coni pred njo; debelino stene preberemo ob podboju
function odprtina(M, nizko, b) {
  const r = pravokotnik(b), x = r[1] - r[0] >= r[3] - r[2], [l, d] = x ? [r[0], r[1]] : [r[2], r[3]], c = x ? (r[2] + r[3]) / 2 : (r[0] + r[1]) / 2;
  let t = 0.05;
  for (const a of [l - 0.1, d + 0.1]) for (let q = -0.35; q <= 0.35; q += C / 2) {
    const [px, pz] = x ? [a, c + q] : [c + q, a], i = Math.floor((px - M.x0) / C), j = Math.floor((pz - M.z0) / C);
    if (i >= 0 && j >= 0 && i < M.nx && j < M.nz && nizko[j * M.nx + i]) t = Math.max(t, Math.abs(q));
  }
  const pas = (g) => (x ? [l, d, c - t - g, c + t + g] : [c - t - g, c + t + g, l, d]);
  const pred = (s) => (x ? [(l + d) / 2, c + s * (t + 0.4)] : [c + s * (t + 0.4), (l + d) / 2]);
  return { x, r: pas(0), nujno: pas(NUJNO), prosto: pas(PROSTO), tocki: [pred(-1), pred(1)] };
}

// ob robu odprtine sme kos stati, če ostane dovolj širok prehod
function zapira(d, o) {
  if (!seka(d, o.nujno)) return false;
  const [a, b, l, r] = o.x ? [d[0], d[1], o.r[0], o.r[1]] : [d[2], d[3], o.r[2], o.r[3]];
  return Math.max(a - l, r - b) < Math.min(0.6, 0.75 * (r - l));
}

// trikotnike, obrezane na višinski pas, nariše v tlorisno mrežo
function narisi(M, o, inv, pasovi) {
  const g = o.geometry, P = g.attributes.position, I = g.index, n = I ? I.count : P.count, m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
  const T = new Float32Array(P.count * 3);
  for (let i = 0; i < P.count; i++) { _v.fromBufferAttribute(P, i).applyMatrix4(m); T.set([_v.x, _v.y, _v.z], i * 3); }
  const obrezi = (p, y, s) => p.flatMap((a, i) => {
    const b = p[(i + 1) % p.length], da = s * (a[1] - y), db = s * (b[1] - y), v = da >= 0 ? [a] : [];
    if ((da > 0 && db < 0) || (da < 0 && db > 0)) { const t = da / (da - db); v.push([a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t]); }
    return v;
  });
  const pika = (G, x, z) => { const i = Math.floor((x - M.x0) / C), j = Math.floor((z - M.z0) / C); if (i >= 0 && j >= 0 && i < M.nx && j < M.nz) G[j * M.nx + i] = 1; };
  for (let k = 0; k + 2 < n; k += 3) {
    const tri = [0, 1, 2].map((q) => { const i = (I ? I.getX(k + q) : k + q) * 3; return [T[i], T[i + 1], T[i + 2]]; });
    for (const [G, ya, yb] of pasovi) {
      if (tri.every((p) => p[1] < ya) || tri.every((p) => p[1] > yb)) continue;
      const p = obrezi(obrezi(tri, ya, 1), yb, -1);
      if (!p.length) continue;
      for (let i = 0; i < p.length; i++) {
        const a = p[i], b = p[(i + 1) % p.length], l = Math.min(4000, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / (C / 2)));
        for (let q = 0; q <= l; q++) pika(G, a[0] + (b[0] - a[0]) * (l ? q / l : 0), a[2] + (b[2] - a[2]) * (l ? q / l : 0));
      }
      let pl = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; pl += a[0] * b[2] - b[0] * a[2]; }
      if (Math.abs(pl) < C * C) continue;
      for (const c of celice(M, unija(p.map((q) => [q[0], q[0], q[2], q[2]])))) {
        const x = M.x0 + (c % M.nx + 0.5) * C, z = M.z0 + (Math.floor(c / M.nx) + 0.5) * C;
        if (p.every((a, i) => { const b = p[(i + 1) % p.length]; return ((b[0] - a[0]) * (z - a[2]) - (b[2] - a[2]) * (x - a[0])) * Math.sign(pl) >= 0; })) G[c] = 1;
      }
    }
  }
}

function poplavi(M, zacetek, prosto) {
  const v = new Uint8Array(M.nx * M.nz), sklad = [zacetek]; v[zacetek] = 1;
  while (sklad.length) {
    const c = sklad.pop(), i = c % M.nx;
    for (const n of [i > 0 ? c - 1 : -1, i < M.nx - 1 ? c + 1 : -1, c - M.nx, c + M.nx]) if (n >= 0 && n < v.length && !v[n] && prosto(n)) { v[n] = 1; sklad.push(n); }
  }
  return v;
}
// vsota po pravokotniku v konstantnem času
function vsote(M, slaba) {
  const W = M.nx + 1, S = new Int32Array(W * (M.nz + 1));
  for (let j = 0; j < M.nz; j++) for (let i = 0, v = 0; i < M.nx; i++) { v += slaba(j * M.nx + i) ? 1 : 0; S[(j + 1) * W + i + 1] = S[j * W + i + 1] + v; }
  return (i, j, w, h) => { const a = Math.max(0, i), b = Math.max(0, j), c = Math.min(M.nx, i + w), d = Math.min(M.nz, j + h); return c <= a || d <= b ? 0 : S[d * W + c] - S[b * W + c] - S[d * W + a] + S[b * W + a]; };
}

// stran (0 -x, 1 +x, 2 -z, 3 +z), na kateri je vzglavje ali naslonjalo; -1, če ga ni
function najvisjaStran(k) {
  const strani = (q) => [q[0] - k.r[0], k.r[1] - q[1], q[2] - k.r[2], k.r[3] - q[3]];
  const vrh = k.deli.filter((b) => b.max.y > k.y1 - 0.03 && (b.max.x - b.min.x > 0.5) !== (b.max.z - b.min.z > 0.5)).map(pravokotnik);
  if (!vrh.length) return -1;
  const s = vrh.map(strani).reduce((a, b) => (Math.min(...a) <= Math.min(...b) ? a : b));
  return s.indexOf(Math.min(...s));
}
// nočni omarici (z lučjo) sodita ob vzglavje, tudi če ju je zasnova postavila k vznožju; vrne razveljavitev
function omariceKVzglavju(g, inv) {
  const p = g.find((q) => /postelj/i.test(q.ime)), s = p && g.length > 1 ? najvisjaStran(p) : -1, vrni = [];
  if (s >= 0) for (const n of g.filter((q) => /nočn/i.test(q.ime))) {
    const d = p.r[s] - n.r[s], z = [n, ...g.filter((q) => /svetil/i.test(q.ime) && seka(q.r, n.r, 0))];
    if (Math.abs(d) < 0.15) continue;
    const pomik = (v) => z.forEach((q) => premakni([q], { k: 0, cx: 0, cz: 0, x: s < 2 ? v : 0, z: s < 2 ? 0 : v }, inv));
    pomik(d); vrni.push(() => pomik(-d));
  }
  return () => vrni.forEach((f) => f());
}

// najbližje primerno mesto v isti sobi: prosta tla, prosta vrata, s hrbtom ob steni, pot med vrati ostane prehodna
function najdi(E, g, glavni, umik) {
  const { M, f, nizko, visoko, tla, odprtine, okna, kosi } = E, trdi = g.filter((q) => !NIC.test(q.ime));
  const r = unija(trdi.map((q) => q.r)), cx = (r[0] + r[1]) / 2, cz = (r[2] + r[3]) / 2, visok = Math.max(...trdi.map((q) => q.y1)) > f + 1.05;
  const zid = new Uint8Array(M.nx * M.nz);
  for (let i = 0; i < zid.length; i++) zid[i] = nizko[i] || (visok && visoko[i]) ? 1 : 0;
  const pregrada = new Uint8Array(zid); for (const o of odprtine) for (const c of celice(M, o.r)) pregrada[c] = 1;
  // soba je tam, kjer je sredina glavnega kosa
  const sr = [(glavni.r[0] + glavni.r[1]) / 2, (glavni.r[2] + glavni.r[3]) / 2], od = (c) => Math.hypot(M.x0 + (c % M.nx + 0.5) * C - sr[0], M.z0 + (Math.floor(c / M.nx) + 0.5) * C - sr[1]);
  const zac = celice(M, glavni.r).filter((c) => !pregrada[c]).sort((a, b) => od(a) - od(b))[0];
  if (zac == null) return null;
  const soba = poplavi(M, zac, (c) => !pregrada[c]), imaTla = tla[zac];
  const drugi = new Uint8Array(M.nx * M.nz);
  for (const q of kosi) if (!g.includes(q) && !umik.includes(q) && !NIC.test(q.ime)) for (const b of q.deli) if (b.min.y < f + VIS) for (const c of celice(M, pravokotnik(b))) drugi[c] = 1;
  const cone = new Uint8Array(M.nx * M.nz);
  for (const o of odprtine) for (const c of celice(M, o.nujno)) cone[c] = 1;
  if (trdi.some((q) => VISOKO.test(q.ime))) for (const w of okna) for (const c of celice(M, w)) cone[c] = 1;
  const sirse = new Uint8Array(M.nx * M.nz);  // do PROSTO je zaželeno, a pomembnejše je, da kos stoji ob steni
  for (const o of odprtine) for (const c of celice(M, o.prosto)) sirse[c] = 1;
  const hoja = (c) => soba[c] && !drugi[c] && (!imaTla || tla[c]);
  const slabo = vsote(M, (c) => !hoja(c) || cone[c]), neHoja = vsote(M, (c) => !hoja(c)), stena = vsote(M, (c) => zid[c]), tesno = vsote(M, (c) => sirse[c]);

  // hrbtna stran: pri postelji in sedežni najvišji del, sicer stran, ki je bila najbližje steni (0 -x, 1 +x, 2 -z, 3 +z)
  let hrbet = SPREDAJ.test(glavni.ime) ? najvisjaStran(glavni) : -1;
  const ob = (s, i, j, w, h, d) => (s === 0 ? [i - d, j, d, h] : s === 1 ? [i + w, j, d, h] : s === 2 ? [i, j - d, w, d] : [i, j + h, w, d]);
  const w0 = Math.round((r[1] - r[0]) / C), h0 = Math.round((r[3] - r[2]) / C), i0 = Math.round((r[0] - M.x0) / C), j0 = Math.round((r[2] - M.z0) / C);
  if (hrbet < 0 && !/miza|stol/i.test(glavni.ime)) {
    const d = [0, 1, 2, 3].map((s) => stena(...ob(s, i0, j0, w0, h0, 4)) / (s < 2 ? h0 : w0)), n = Math.max(...d);
    if (n > 0.6) hrbet = d.indexOf(n);
  }
  const ZAVOJ = [[0, 1, 2, 3], [3, 2, 0, 1], [1, 0, 3, 2], [2, 3, 1, 0]];  // stran po zasuku za k·90° okoli y (x → -z)
  const postelja = trdi.some((q) => /postelj/i.test(q.ime)), izbor = [];
  let a0 = M.nx, a1 = 0, b0 = M.nz, b1 = 0;
  for (let c = 0; c < soba.length; c++) if (soba[c]) { const i = c % M.nx, j = Math.floor(c / M.nx); a0 = Math.min(a0, i); a1 = Math.max(a1, i); b0 = Math.min(b0, j); b1 = Math.max(b1, j); }
  for (let k = 0; k < 4; k++) {
    const [w, h] = k % 2 ? [h0, w0] : [w0, h0], s = hrbet < 0 ? -1 : ZAVOJ[k][hrbet];
    for (let j = b0; j + h <= b1 + 1; j++) for (let i = a0; i + w <= a1 + 1; i++) {
      if (slabo(i, j, w, h)) continue;
      const x = M.x0 + (i + w / 2) * C, z = M.z0 + (j + h / 2) * C;
      let ocena = Math.hypot(x - cx, z - cz) + (k ? 0.3 : 0) + (tesno(i, j, w, h) ? 1 : 0);
      if (s >= 0) { const q = ob(s, i, j, w, h, 2); if (stena(...q) < 0.7 * (s < 2 ? h : w)) ocena += 4; }
      if (postelja && s >= 0) {  // dostop vsaj z ene, raje z obeh dolgih strani
        const p = (s < 2 ? [2, 3] : [0, 1]).filter((t) => { const q = ob(t, i, j, w, h, 11); return neHoja(...q) < 0.1 * q[2] * q[3]; }).length;
        ocena += [2.5, 0.6, 0][p];
      }
      izbor.push({ ocena, k, i, j, w, h, x, z });
    }
  }
  izbor.sort((a, b) => a.ocena - b.ocena);
  // točke pred vrati te sobe; med njimi mora ostati 0,5 m širok prehod
  const tocke = odprtine.flatMap((o) => o.tocki).map(([x, z]) => Math.floor((z - M.z0) / C) * M.nx + Math.floor((x - M.x0) / C)).filter((c) => soba[c] && (!imaTla || tla[c]));
  const prehodno = (m) => {
    if (!tocke.length) return true;
    const kosTu = (c) => { const i = c % M.nx, j = Math.floor(c / M.nx); return m && i >= m.i && i < m.i + m.w && j >= m.j && j < m.j + m.h; };
    const ovire = vsote(M, (c) => !hoja(c) || kosTu(c)), siroko = (c) => !ovire(c % M.nx - 5, Math.floor(c / M.nx) - 5, 10, 10);
    const zacetek = tocke.find(siroko); if (zacetek == null) return false;
    const v = poplavi(M, zacetek, siroko);
    if (!tocke.every((c) => v[c])) return false;
    if (!m) return true;
    for (let j = m.j - 8; j < m.j + m.h + 8; j++) for (let i = m.i - 8; i < m.i + m.w + 8; i++) if (i >= 0 && j >= 0 && i < M.nx && j < M.nz && v[j * M.nx + i]) return true;  // do kosa se pride
    return false;
  };
  // sosednja mesta dajo isti odgovor, zato jih ne preverjamo vseh
  const videni = new Set();
  for (const m of izbor) {
    const kljuc = [m.k, m.i >> 2, m.j >> 2].join(); if (videni.has(kljuc)) continue;
    videni.add(kljuc); if (videni.size > 150) break;
    if (prehodno(m)) return { ...m, cx, cz, vSobi: (q) => celice(M, q).every((c) => soba[c]) };
  }
  return null;
}

function premakni(g, m, inv) {
  const L = new THREE.Matrix4().makeTranslation(m.x, 0, m.z).multiply(new THREE.Matrix4().makeRotationY(m.k * Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(-m.cx, 0, -m.cz));
  const S = inv.clone().invert().multiply(L).multiply(inv);
  for (const q of g) {
    if (/preprog/i.test(q.ime)) {  // preproga gre zraven le, če ne bi segla skozi steno
      const b = new THREE.Box3(new THREE.Vector3(q.r[0], 0, q.r[2]), new THREE.Vector3(q.r[1], 0, q.r[3])).applyMatrix4(L);
      if (!m.vSobi(pravokotnik(b))) continue;
    }
    const n = S.clone().multiply(q.o.matrixWorld);
    n.premultiply(q.o.parent.matrixWorld.clone().invert()).decompose(q.o.position, q.o.quaternion, q.o.scale);
    q.o.updateMatrixWorld(true);
    Object.assign(q, kos(q.o, inv));
  }
}
