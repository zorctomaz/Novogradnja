// Geometrijska preverba 3D modela po gradnji (požene jo lokalno/preverba.py v brskalniku brez okna).
// Napake: okno frčade gleda v strešnike, frčada ni povezana s prostorom, steber ali del objekta visi v zraku, prevelik previs,
// garaža, do katere avto ne pride, zunanja vrata v prazno ali v zemljo.
// Vse računa v lokalnih oseh objekta (y navzgor) iz trikotnikov mrež; opreme in vratnih kril ne upošteva.
// Izid: {napake:[besedilo], slike:[{ime,jpg}], frcade:n, tloris:{x,z,lx,lz,rot}}
import * as THREE from 'three';

const NAJVEC_PREVIS = 2.4, REZA = 0.08;   // m
const f2 = (x) => x.toFixed(2).replace('.', ',');
const prej = THREE.Scene.prototype.onBeforeRender;
let zagnano = false;
THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (!zagnano && camera && !renderer.getRenderTarget()) {
    zagnano = true;
    setTimeout(() => {
      window.requestAnimationFrame = () => 0;  // zanka strani se ustavi, da preverba teče hitro
      let izid;
      try { izid = preveri(renderer, scene); } catch (e) { izid = { neizvedeno: 'preverba: ' + (e && e.stack || e) }; }
      window.__ngIzid(izid);
    }, 400);
  }
  return prej.apply(this, arguments);
};
window.dispatchEvent(new Event('pointermove'));

function preveri(renderer, scene) {
  scene.updateMatrixWorld(true);
  const objekt = najdiObjekt(scene);
  if (!objekt) return { neizvedeno: 'v prizoru ni objekta z opremo ali vrati' };
  const inv = objekt.matrixWorld.clone().invert(), M = [], tla = [];
  const viden = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || !o.geometry.attributes.position || !viden(o)) return;
    let v = false; for (let p = o; p; p = p.parent) { if (p.userData.furn) return; if (p === objekt) v = true; }
    if (!o.userData.door) (v ? M : tla).push(mreza(o, inv));
  });
  const X = [Math.min(...M.map((m) => m.b[0])) - 4, Math.max(...M.map((m) => m.b[3])) + 4, Math.min(...M.map((m) => m.b[2])) - 4, Math.max(...M.map((m) => m.b[5])) + 4];
  const T = tla.filter((m) => m.b[3] - m.b[0] > 8 && m.b[5] - m.b[2] > 8 && m.b[0] < X[1] && m.b[3] > X[0] && m.b[2] < X[3] && m.b[5] > X[2]);
  const visinaTerena = (x, z) => { const h = zarek(T, [x, 60, z], [0, -1, 0], 200)[0]; return h ? 60 - h.d : -1e9; };
  const napake = [], kraji = [];
  const dodaj = (besedilo, tocka, smer) => { napake.push(besedilo); kraji.push({ tocka, smer }); };
  steklo(M, dodaj); frcade(M, inv, dodaj); stebri(M, visinaTerena, dodaj); viseci(M, visinaTerena, dodaj); previsi(M, visinaTerena, dodaj);
  const V = vrata(objekt, inv, viden); zunanjaVrata(M, V, visinaTerena, dodaj); garaza(scene, objekt, inv, M, V, viden, dodaj);
  return { napake: [...new Set(napake)], tloris: tloris(objekt, M), frcade: (window.__frcade || []).length, slike: slike(renderer, scene, objekt, M, kraji) };
}

function najdiObjekt(scene) {
  const n = new Map();
  scene.traverse((o) => {
    if (!o.userData.furn && !o.userData.door) return;
    let v = o; while (v.parent && v.parent !== scene) v = v.parent;
    n.set(v, (n.get(v) || 0) + 1);
  });
  return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0])[0];
}

// ---- trikotniki in žarki (brez THREE.Raycaster, ker ta upošteva stran materiala)
function mreza(o, inv) {
  const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, P = g.attributes.position, m4 = inv.clone().multiply(o.matrixWorld), v = new THREE.Vector3();
  const t = new Float32Array(P.count * 3), b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i).applyMatrix4(m4); const q = [v.x, v.y, v.z]; for (let k = 0; k < 3; k++) { t[i * 3 + k] = q[k]; b[k] = Math.min(b[k], q[k]); b[k + 3] = Math.max(b[k + 3], q[k]); } }
  const mm = [].concat(o.material), steklo = mm.every((m) => m && (m.transmission > 0 || (m.transparent && m.opacity < 0.7)));
  const r = { o, t, b, steklo, n: normale(t), poseva: 0, m4 };
  for (let k = 0; k < r.n.length; k += 4) if (r.n[k + 1] > 0.2 && r.n[k + 1] < 0.975) r.poseva += r.n[k + 3] * r.n[k + 1];
  r.streha = !steklo && r.poseva > 1.2;  // m² poševne ploskve, obrnjene navzgor
  return r;
}
function normale(t) {
  const n = new Float32Array(t.length / 9 * 4);
  for (let i = 0, k = 0; i < t.length; i += 9, k += 4) {
    const a = [t[i + 3] - t[i], t[i + 4] - t[i + 1], t[i + 5] - t[i + 2]], b = [t[i + 6] - t[i], t[i + 7] - t[i + 1], t[i + 8] - t[i + 2]];
    const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], l = Math.hypot(...c) || 1;
    n[k] = c[0] / l; n[k + 1] = c[1] / l; n[k + 2] = c[2] / l; n[k + 3] = l / 2;
  }
  return n;
}
function vSkatlo(b, o, d, daljava) {
  let a = 0, c = daljava;
  for (let k = 0; k < 3; k++) {
    if (Math.abs(d[k]) < 1e-9) { if (o[k] < b[k] - 1e-4 || o[k] > b[k + 3] + 1e-4) return false; continue; }
    const p = (b[k] - 1e-4 - o[k]) / d[k], q = (b[k + 3] + 1e-4 - o[k]) / d[k];
    a = Math.max(a, Math.min(p, q)); c = Math.min(c, Math.max(p, q));
  }
  return a <= c;
}
function zarek(L, o, d, daljava) {
  const z = [];
  for (const m of L) {
    if (!vSkatlo(m.b, o, d, daljava)) continue;
    const t = m.t;
    for (let i = 0, k = 0; i < t.length; i += 9, k += 4) {
      const nx = m.n[k], ny = m.n[k + 1], nz = m.n[k + 2], im = nx * d[0] + ny * d[1] + nz * d[2];
      if (Math.abs(im) < 1e-7) continue;
      const s = (nx * (t[i] - o[0]) + ny * (t[i + 1] - o[1]) + nz * (t[i + 2] - o[2])) / im;
      if (s < 0 || s > daljava) continue;
      const p = [o[0] + d[0] * s, o[1] + d[1] * s, o[2] + d[2] * s]; let ok = true;
      for (let e = 0; e < 3 && ok; e++) {
        const a = i + e * 3, b = i + (e + 1) % 3 * 3, ex = t[b] - t[a], ey = t[b + 1] - t[a + 1], ez = t[b + 2] - t[a + 2], px = p[0] - t[a], py = p[1] - t[a + 1], pz = p[2] - t[a + 2];
        ok = (ey * pz - ez * py) * nx + (ez * px - ex * pz) * ny + (ex * py - ey * px) * nz >= -1e-6;
      }
      if (ok) z.push({ d: s, m, ny, im });
    }
  }
  return z.sort((a, b) => a.d - b.d);
}
const strehaZgoraj = (h) => h && h.m.streha && h.im < 0 && h.ny > 0.2 && h.ny < 0.975;
const kje = (p) => `x=${f2(p[0])}, y=${f2(p[1])}, z=${f2(p[2])}`;

// ---- okna, ki stojijo na zaprti strehi
function steklo(M, dodaj) {
  const trdno = M.filter((m) => !m.steklo);
  for (const g of M.filter((m) => m.steklo)) {
    let naj = 0, k = 0; for (let i = 0; i < g.n.length; i += 4) if (g.n[i + 3] > naj) { naj = g.n[i + 3]; k = i; }
    const n = [g.n[k], g.n[k + 1], g.n[k + 2]], tocke = [], sr = [0, 1, 2].map((q) => (g.b[q] + g.b[q + 3]) / 2);
    if (naj < 0.08) continue;
    for (let i = 0, q = 0; i < g.n.length; i += 4, q += 9) {
      if (Math.abs(g.n[i] * n[0] + g.n[i + 1] * n[1] + g.n[i + 2] * n[2]) < 0.99 || g.n[i + 3] < naj * 0.4) continue;
      const c = [0, 1, 2].map((e) => (g.t[q + e] + g.t[q + 3 + e] + g.t[q + 6 + e]) / 3); tocke.push(c);
      for (let v = 0; v < 3; v++) tocke.push([0, 1, 2].map((e) => c[e] * 0.35 + g.t[q + v * 3 + e] * 0.65));
    }
    if (Math.abs(n[1]) > 0.3) {  // strešno okno: pod steklom mora biti odprtina
      if (Math.abs(n[1]) < 0.985 && tocke.filter((p) => strehaZgoraj(zarek(trdno, p, [0, -1, 0], 0.8)[0])).length > tocke.length / 2) dodaj(`Strešno okno pri ${kje(sr)} leži na zaprti strehi; v strehi pod njim mora biti odprtina (izreziStreho).`, sr, n);
      continue;
    }
    const v = Math.hypot(n[0], n[2]), h = [n[0] / v, 0, n[2] / v];
    const nasprotje = [1, -1].map((s) => tocke.filter((p) => strehaZgoraj(zarek(trdno, p, h.map((x) => x * s), 3)[0])).length / tocke.length);
    const stoji = [1, -1].every((s) => strehaZgoraj(zarek(trdno, [sr[0] + h[0] * s * 0.5, sr[1], sr[2] + h[2] * s * 0.5], [0, -1, 0], 4)[0]));
    if (Math.max(...nasprotje) >= 0.4 || stoji) {
      const s = nasprotje[0] > nasprotje[1] ? -1 : 1;
      dodaj(`Okno pri ${kje(sr)} stoji na zaprti strehi: skozenj se vidijo strešniki namesto prostora. Frčada mora prebiti streho (gradnik frcada).`, sr, h.map((x) => x * s));
    }
  }
}

// ---- frčade iz gradnika frcada(): prostor za oknom in višine
function frcade(M, inv, dodaj) {
  const trdno = M.filter((m) => !m.steklo);
  for (const f of window.__frcade || []) {
    const m4 = inv.clone().multiply(f.par.matrixWorld), P = (a, d, y) => { const o = f.celo - f.s * d, v = new THREE.Vector3(f.osX ? a : o, y, f.osX ? o : a).applyMatrix4(m4); return [v.x, v.y, v.z]; };
    const y = (f.okno[0] + f.okno[1]) / 2, a = P(f.c, 0.3, y), b = P(f.c, 1.3, y), smer = [0, 1, 2].map((k) => b[k] - a[k]), ven = smer.map((x) => -x), ime = `Frčada pri ${kje(P(f.c, 0, y))}`;
    if (f.okno[1] - f.okno[0] < 0.6) dodaj(`${ime}: okno je visoko le ${f2(f.okno[1] - f.okno[0])} m; povečaj h ali pomakni čelo bliže kapi.`, a, ven);
    const ovira = zarek(trdno, a, smer, Math.max(0.6, Math.min(1.5, f.globina - 0.3)))[0];
    if (ovira) dodaj(`${ime}: ${f2(ovira.d + 0.3)} m za oknom je stena ali streha, zato frčada ni povezana s prostorom.`, a, ven);
    const p = P(f.c, Math.min(0.8, f.globina / 2), y), dol = zarek(trdno, p, [0, -1, 0], 6)[0];
    if (!dol) { dodaj(`${ime}: pod njo ni tal prostora.`, a, ven); continue; }
    const t = p[1] - dol.d, spodaj = P(0, 0, f.okno[0])[1] - t, vrh = P(0, 0, f.okno[1])[1] - t;
    if (dol.ny > 0.2 && dol.ny < 0.975 || spodaj < 0.3) dodaj(`${ime}: pod njo je zaprta streha ali strop, ne prostor.`, a, ven);
    else if ((spodaj > 1.5 && spodaj < 2.2) || vrh < 1.8)  // nad 2,2 m je svetlobna frčada nad odprtim prostorom
      dodaj(`${ime}: okno je od ${f2(spodaj)} do ${f2(vrh)} m nad tlemi; spodnji rob naj bo do 1,3 m, zgornji vsaj 2,0 m.`, a, ven);
  }
}

// ---- stebri: noga stoji na nečem, vrh pride do tega, kar nosi
const vTelesu = (m, p) => p.every((x, k) => x > m.b[k] - 1e-3 && x < m.b[k + 3] + 1e-3) && zarek([m], [p[0] + 1.3e-3, p[1], p[2] + 1.7e-3], [0, 1, 0], 50).length % 2 === 1;
function stebri(M, teren, dodaj) {
  const trdno = M.filter((m) => !m.steklo);
  for (const m of trdno) {
    const d = [0, 1, 2].map((k) => m.b[k + 3] - m.b[k]), [a, h, c] = d;
    if (h < 1.2 || Math.min(a, c) < 0.075 || Math.max(a, c) > 0.45 || Math.min(a, c) / Math.max(a, c) < 0.3) continue;
    if (!/Box|Cylinder/.test(m.o.geometry.type)) continue;
    const drugi = trdno.filter((q) => q !== m);
    // kos stene ob oknu ali vratih: ob njem je v isti ravnini in enako debel drug kos
    const vSteni = drugi.some((q) => [0, 2].some((k) => { const j = 2 - k; return Math.abs(q.b[k] - m.b[k]) < 6e-3 && Math.abs(q.b[k + 3] - m.b[k + 3]) < 6e-3 && q.b[j] < m.b[j + 3] + 0.02 && q.b[j + 3] > m.b[j] - 0.02
      && Math.min(q.b[4], m.b[4]) - Math.max(q.b[1], m.b[1]) > 0.3 && Math.max(q.b[j + 3] - q.b[j], q.b[4] - q.b[1]) > 0.3 && d[k] >= 0.09; }));
    if (vSteni) continue;
    const tocke = [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]].map(([p, q]) => [m.b[0] + a * p, m.b[2] + c * q]), sr = [(m.b[0] + m.b[3]) / 2, 0, (m.b[2] + m.b[5]) / 2];
    const stik = (y, s) => tocke.some(([x, z]) => zarek(drugi, [x, y - s * 0.03, z], [0, s, 0], 0.03 + REZA).length || drugi.some((q) => vTelesu(q, [x, y - s * 0.02, z])));
    const y0 = m.b[1], y1 = m.b[4];
    if (!stik(y0, -1) && !tocke.some(([x, z]) => teren(x, z) > y0 - REZA)) {
      const h0 = zarek(drugi, [sr[0], y0 - 0.02, sr[2]], [0, -1, 0], 30)[0], pod = Math.min(h0 ? h0.d + 0.02 : 1e9, y0 - teren(sr[0], sr[2]));
      dodaj(`Steber pri x=${f2(sr[0])}, z=${f2(sr[2])} se spodaj konča v zraku na višini y=${f2(y0)}` + (pod < 1e6 ? `, ${f2(pod)} m nad podlago` : '') + '. Podaljšaj ga do tal ali temelja ali ga postavi na vezno gredo, ki je podprta na obeh koncih.', [sr[0], y0, sr[2]]);
    }
    if (!stik(y1, 1)) {
      const nad = zarek(drugi, [sr[0], y1 + 0.02, sr[2]], [0, 1, 0], 3)[0];
      if (nad) dodaj(`Steber pri x=${f2(sr[0])}, z=${f2(sr[2])} se zgoraj konča ${f2(nad.d + 0.02)} m pod tem, kar naj bi nosil (y=${f2(y1)}). Podaljšaj ga do grede ali strehe.`, [sr[0], y1, sr[2]]);
    }
  }
}

// ---- deli brez zveze s tlemi (veriga dotikov do terena); ohlapna meja, da poševnih delov ne javi po krivem
function viseci(M, teren, dodaj) {
  const e = 0.05, n = M.length, videni = new Uint8Array(n), sklad = [];
  const dotik = (a, b) => [0, 1, 2].every((k) => a[k] < b[k + 3] + e && b[k] < a[k + 3] + e);
  M.forEach((m, i) => { const b = m.b; if ([[b[0], b[2]], [b[3], b[2]], [b[0], b[5]], [b[3], b[5]], [(b[0] + b[3]) / 2, (b[2] + b[5]) / 2]].some(([x, z]) => teren(x, z) > b[1] - 0.12)) { videni[i] = 1; sklad.push(i); } });
  if (!sklad.length) return;
  const siri = () => { while (sklad.length) { const i = sklad.pop(); for (let j = 0; j < n; j++) if (!videni[j] && dotik(M[i].b, M[j].b)) { videni[j] = 1; sklad.push(j); } } };
  siri();
  for (let i = 0; i < n; i++) {
    if (videni[i]) continue;
    const pred = videni.slice(); videni[i] = 1; sklad.push(i); siri();
    const b = M.filter((_, j) => videni[j] && !pred[j]).map((m) => m.b).reduce((a, q) => a.map((x, k) => (k < 3 ? Math.min(x, q[k]) : Math.max(x, q[k]))));
    if (Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) < 0.6) continue;
    const s = [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2);
    dodaj(`Del objekta pri ${kje(s)} (${f2(b[3] - b[0])} × ${f2(b[4] - b[1])} × ${f2(b[5] - b[2])} m) visi v zraku: ne dotika se ničesar, kar stoji na tleh.`, s);
  }
}

// ---- previsi plošč, balkonov in streh: kako daleč od najbližje podpore segajo čez njen obris
function previsi(M, teren, dodaj) {
  const trdno = M.filter((m) => !m.steklo), K = 0.4, plosce = trdno.filter((m) => {
    const d = [0, 1, 2].map((k) => m.b[k + 3] - m.b[k]); if (d[0] < 0.6 || d[2] < 0.6 || d[0] * d[2] < 1.5) return false;
    return m.streha || d[1] < 0.7;
  });
  const skupina = plosce.map((_, i) => i), koren = (i) => { while (skupina[i] !== i) i = skupina[i]; return i; };
  const dotik = (a, b) => [0, 1, 2].every((k) => a[k] < b[k + 3] + 0.04 && b[k] < a[k + 3] + 0.04);
  for (let i = 0; i < plosce.length; i++) for (let j = 0; j < i; j++) if (plosce[i].streha === plosce[j].streha && dotik(plosce[i].b, plosce[j].b)) skupina[koren(i)] = koren(j);
  for (const r of new Set(skupina.map((_, i) => koren(i)))) {
    const moje = plosce.filter((_, i) => koren(i) === r), ostalo = trdno.filter((m) => !moje.includes(m)), celice = [], podpore = [];
    const b = moje.map((m) => m.b).reduce((a, q) => a.map((x, k) => (k < 3 ? Math.min(x, q[k]) : Math.max(x, q[k])))), nx = Math.max(2, Math.ceil((b[3] - b[0]) / K)), nz = Math.max(2, Math.ceil((b[5] - b[2]) / K));
    if (nx * nz > 6000) continue;
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
      const x = b[0] + 0.03 + (b[3] - b[0] - 0.06) * i / nx, z = b[2] + 0.03 + (b[5] - b[2] - 0.06) * j / nz, h = zarek(moje, [x, b[4] + 1, z], [0, -1, 0], b[4] - b[1] + 2);
      if (h.length < 2) continue;
      const zg = b[4] + 1 - h[0].d, sp = b[4] + 1 - h[h.length - 1].d; celice.push([x, z, sp]);
      if (teren(x, z) > sp - 0.12) podpore.push([x, z]);
    }
    // podpore: kosi, ki se plošče dotikajo od spodaj ali so vanjo vpeti
    for (const m of ostalo) {
      if (!dotik(m.b, b) || m.b[4] - m.b[1] < 0.1) continue;
      const kx = Math.max(1, Math.ceil((m.b[3] - m.b[0]) / K)), kz = Math.max(1, Math.ceil((m.b[5] - m.b[2]) / K));
      for (let i = 0; i <= kx; i++) for (let j = 0; j <= kz; j++) {
        const x = m.b[0] + 0.02 + (m.b[3] - m.b[0] - 0.04) * i / kx, z = m.b[2] + 0.02 + (m.b[5] - m.b[2] - 0.04) * j / kz, q = zarek([m], [x, m.b[4] + 1, z], [0, -1, 0], 60)[0]; if (!q) continue;
        const vrh = m.b[4] + 1 - q.d, h = zarek(moje, [x, b[4] + 1, z], [0, -1, 0], 60); if (h.length < 2) { if (vrh > b[1] && m.b[1] < b[4] && x > b[0] - 0.05 && x < b[3] + 0.05 && z > b[2] - 0.05 && z < b[5] + 0.05) podpore.push([x, z]); continue; }
        const zg = b[4] + 1 - h[0].d, sp = b[4] + 1 - h[h.length - 1].d; if (vrh > sp - 0.12 && m.b[1] < Math.min(sp, zg - 0.02)) podpore.push([x, z]);
      }
    }
    if (!celice.length || !podpore.length) continue;  // brez vsake podpore javi viseci()
    const H = ovojnica(podpore); let naj = null;
    for (const c of celice) { if (H.length > 2 && H.every((p, i) => { const q = H[(i + 1) % H.length]; return (q[0] - p[0]) * (c[1] - p[1]) - (q[1] - p[1]) * (c[0] - p[0]) >= -1e-6; })) continue;
      const d = Math.min(...podpore.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))); if (!naj || d > naj.d) naj = { d, c }; }
    if (naj && naj.d > NAJVEC_PREVIS) dodaj(`Previs pri x=${f2(naj.c[0])}, y=${f2(naj.c[2])}, z=${f2(naj.c[1])} sega ${f2(naj.d)} m od najbližje podpore. Dodaj steber ali nosilno steno ali ga skrajšaj na največ 2 m.`, [naj.c[0], naj.c[2], naj.c[1]]);
  }
}
function ovojnica(p) {
  p = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const k = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), pol = (L) => { const h = []; for (const q of L) { while (h.length > 1 && k(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop(); h.push(q); } h.pop(); return h; };
  return pol(p).concat(pol([...p].reverse()));
}

// ---- dostop: obris objekta, zunanja vrata, garaža in dovoz
function tloris(objekt, M) {
  const S = M.filter((m) => !m.steklo && m.b[4] - m.b[1] > 1.8 && Math.max(m.b[3] - m.b[0], m.b[5] - m.b[2]) > 0.5);  // stene, brez teras in poti
  if (!S.length) return null;
  const b = S.map((m) => m.b).reduce((a, q) => a.map((x, k) => (k < 3 ? Math.min(x, q[k]) : Math.max(x, q[k]))));
  const c = new THREE.Vector3((b[0] + b[3]) / 2, 0, (b[2] + b[5]) / 2).applyMatrix4(objekt.matrixWorld), e = objekt.matrixWorld.elements;
  return { x: c.x, z: c.z, lx: b[3] - b[0], lz: b[5] - b[2], rot: Math.atan2(e[8], e[10]) * 180 / Math.PI };
}
// krila vrat z istim tečajem ali skupino so ena vrata: {b: ovoj, k: os, ki gre skozi vrata (0 = x, 2 = z)}
function vrata(objekt, inv, viden) {
  const n = new Map();
  objekt.traverse((o) => { if (o.isMesh && o.userData.door && viden(o)) { const q = n.get(o.parent), b = mreza(o, inv).b; n.set(o.parent, q ? q.map((x, k) => (k < 3 ? Math.min(x, b[k]) : Math.max(x, b[k]))) : [...b]); } });
  return [...n.values()].filter((b) => b[4] - b[1] > 1.6).map((b) => ({ b, k: b[3] - b[0] < b[5] - b[2] ? 0 : 2 }));
}
function zunanjaVrata(M, V, teren, dodaj) {
  const trdno = M.filter((m) => !m.steklo);
  for (const { b, k } of V) for (const s of [-1, 1]) {
    const c = [(b[0] + b[3]) / 2, b[1], (b[2] + b[5]) / 2], p = [...c], d = [0, 0, 0]; p[k] += s * 0.7; d[k] = s;
    const t = teren(p[0], p[2]); if (t < -1e8) continue;
    const h = zarek(trdno, [p[0], b[1] + 0.6, p[2]], [0, -1, 0], 30)[0], tla = h ? b[1] + 0.6 - h.d : -1e9;
    if (t > b[1] + 0.35 && t > tla) { dodaj(`Vrata pri ${kje(c)} so na zunanji strani zasuta: teren je ${f2(t - b[1])} m nad pragom. Dvigni prag ali znižaj teren s škarpo.`, c, d); continue; }
    const pod = b[1] - Math.max(t, tla); if (pod < 0.45) continue;
    if (zarek(M, [c[0], b[1] + 0.8, c[2]], d, 0.6)[0]) continue;  // ograja pred vrati
    dodaj(`Vrata pri ${kje(c)} se odpirajo v prazno: tla so ${f2(pod)} m pod pragom. Dodaj podest, stopnice ali balkon ali prestavi vrata.`, c, d);
  }
}
// prostor z imenom »Garaža …« v seznamu prostorov (enako išče lokalno/popravek.py); omemba v legendi ni garaža
const PROSTOR_GARAZA = /\b(?:n|ime|name|naziv)\s*:\s*(['"`])(?!brez )[^'"`\n]*?(?:gara[zž]|carport|nadstrešek za avt)[^'"`\n]*\1/i;
// narisan avto pomeni prostor za avto, tudi če se ta ne imenuje garaža
const KODA_AVTA = /\b(?:function|const|let)\s+(?:avto(?!mat)\w*|vozil\w*|car)\s*[=(]/i, IME_AVTA = /\b(?:avto(?!mat)|vozil)/i;
function garaza(scene, objekt, inv, M, V, viden, dodaj) {
  const koda = [...document.scripts].filter((s) => s.type === 'module' && !s.src).map((s) => s.textContent).join('\n');
  const d = window.__dovoz, jeGaraza = PROSTOR_GARAZA.test(koda) || !!scene.getObjectByName('Garažna vrata');
  let avto = KODA_AVTA.test(koda); scene.traverse((o) => { if (IME_AVTA.test(o.name) || typeof o.userData.furn === 'string' && IME_AVTA.test(o.userData.furn)) avto = true; });
  if (!jeGaraza && !d && !avto) return;
  const sredina = [0, 1, 2].map((k) => { const L = M.map((m) => m.b); return (Math.min(...L.map((b) => b[k])) + Math.max(...L.map((b) => b[k + 3]))) / 2; });
  const odstrani = 'Popravi dovoz po razdelku »Dostop z avtom«; če tam piše, da garaža ni dovoljena, garažo odstrani.';
  if (!d) { dodaj(`${jeGaraza ? 'Garaža nima' : 'Narisani avto nima'} dovoza: v modelu ni poti, po kateri bi avto s ceste prišel do nje. ${odstrani}`, sredina); return; }
  // svetovne osi → osi objekta
  const L = d.os.map((p) => { const v = new THREE.Vector3(...[p[0], p[2], p[1]]).applyMatrix4(inv); return [v.x, v.y, v.z]; }), n = L.length;
  const napaka = (t, i) => dodaj(`${t} ${odstrani}`, L[Math.max(0, Math.min(n - 1, i))]);
  const ceste = (window.__okolica && window.__okolica.roads) || null;
  if (!d.poStranki && ceste) {
    const doCeste = Math.min(1e9, ...ceste.flatMap((c) => c.p.slice(1).map((q, i) => { const a = c.p[i], ux = q[0] - a[0], uz = q[1] - a[1], t = Math.max(0, Math.min(1, ((d.os[0][0] - a[0]) * ux + (d.os[0][1] - a[1]) * uz) / (ux * ux + uz * uz || 1))); return Math.hypot(a[0] + ux * t - d.os[0][0], a[1] + uz * t - d.os[0][1]) - c.w / 2; })));
    if (doCeste > 2) napaka(doCeste > 1e8 ? 'Ob parceli ni znane ceste, zato avto do garaže ne pride.' : `Dovoz se začne ${f2(doCeste)} m od roba ceste.`, 0);
  }
  // urejen teren in vse zunaj objekta; črte mej in cone (cevi) niso ovira
  const zunaj = []; scene.traverse((o) => { if (!o.isMesh || o.isInstancedMesh || !viden(o) || !o.geometry.attributes.position || o.geometry.type === 'TubeGeometry') return; for (let p = o; p; p = p.parent) if (p === objekt) return; zunaj.push(mreza(o, inv)); });
  const tla = zunaj.filter((m) => m.b[3] - m.b[0] > 30 && m.b[5] - m.b[2] > 30 && m.t.length > 9e4), ovire = zunaj.filter((m) => !tla.includes(m) && m.o.name !== 'Dovoz' && m.b[4] - m.b[1] > 1.9 || m.o.name === 'Škarpa ob dovozu').concat(M);
  const smer = (i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1; return [(b[0] - a[0]) / l, (b[2] - a[2]) / l]; };
  const s = [0]; for (let i = 1; i < n; i++) s.push(s[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][2] - L[i - 1][2]));
  const visina = (x, z, y) => { const h = zarek(tla, [x, y + 40, z], [0, -1, 0], 120)[0]; return h ? y + 40 - h.d : null; };
  let nk = [0, 0], zv = [0, 0], tr = [0, 0], ov = -1;
  for (let i = 0; i < n; i++) {
    const [ux, uz] = smer(i), p = L[i];
    let j = i; while (j < n - 1 && s[j] - s[i] < 3) j++;
    if (s[j] - s[i] > 1.5) nk = [Math.abs(L[j][1] - p[1]) / (s[j] - s[i]), i].map((x, k, a) => (a[0] > nk[0] ? x : nk[k]));
    let q = i; while (q < n - 1 && s[q] - s[i] < 4) q++;
    const w = smer(q), kot = Math.acos(Math.max(-1, Math.min(1, ux * w[0] + uz * w[1]))) * 180 / Math.PI; if (s[q] - s[i] > 2 && kot > zv[0]) zv = [kot, i];
    if (s[n - 1] - s[i] > 0.6 && s[i] > 1) for (const o of [-1.1, 0, 1.1]) { const h = visina(p[0] - uz * o, p[2] + ux * o, p[1]); if (h !== null && Math.abs(h - p[1]) > tr[0]) tr = [Math.abs(h - p[1]), i]; }
    if (ov < 0 && i < n - 1 && s[n - 1] - s[i] > 0.5) for (const o of [-1, 0, 1]) for (const y of [0.5, 1.4]) if (zarek(ovire, [p[0] - uz * o, p[1] + y, p[2] + ux * o], [ux, 0, uz], Math.min(0.6, s[n - 1] - s[i] - 0.2)).some((h) => !h.m.steklo)) ov = i;
  }
  if (nk[0] > 0.17) napaka(`Dovoz je prestrm: ${Math.round(nk[0] * 100)} %, dovoljeno je 15 %.`, nk[1]);
  if (zv[0] > 65) napaka(`Zavoj dovoza je preoster za avto (${Math.round(zv[0])}° na 4 m); polmer naj bo vsaj 5 m.`, zv[1]);
  if (tr[0] > 0.45) napaka(`Teren na dovozu ni urejen: od vozišča odstopa ${f2(tr[0])} m. V hMod pokliči poDovozu().`, tr[1]);
  if (ov >= 0) napaka(`Na dovozu je ovira ${f2(s[n - 1] - s[ov])} m pred koncem poti.`, ov);
  if (!jeGaraza) return;  // dovoz do parkirišča
  const e = L[n - 1], u = smer(n - 1), G = V.filter(({ b }) => Math.max(b[3] - b[0], b[5] - b[2]) >= 2.2 && Math.hypot((b[0] + b[3]) / 2 - e[0], (b[2] + b[5]) / 2 - e[2]) < 1.8);
  const g = G.sort((a, b) => Math.abs(a.b[1] - e[1]) - Math.abs(b.b[1] - e[1]))[0];
  if (!g) { napaka('Na koncu dovoza ni garažnih vrat, širokih vsaj 2,5 m (garaznaVrata).', n - 1); return; }
  if (Math.abs(g.b[1] - e[1]) > 0.2) napaka(`Tla garaže so ${f2(Math.abs(g.b[1] - e[1]))} m ${g.b[1] > e[1] ? 'nad' : 'pod'} koncem dovoza.`, n - 1);
  if (Math.abs(g.k ? u[1] : u[0]) < 0.85) napaka('Dovoz ne pripelje naravnost v garažna vrata.', n - 1);
  const noter = [0, 0, 0]; noter[g.k] = Math.sign(g.k ? u[1] : u[0]); const c = [(g.b[0] + g.b[3]) / 2, g.b[1] + 1, (g.b[2] + g.b[5]) / 2];
  const zid = zarek(M, c.map((x, k) => x + noter[k] * 0.1), noter, 4.8)[0]; if (zid) napaka(`Garaža je preplitva za avto: ${f2(zid.d + 0.1)} m za vrati je ovira, potrebnih je 5 m.`, n - 1);
}

// ---- posnetki: cel objekt, vsaka napaka, frčada od zunaj in od znotraj
function slike(renderer, scene, objekt, M, kraji) {
  const izid = [], cam = new THREE.PerspectiveCamera(50, 1280 / 800, 0.05, 800), skrite = [];
  scene.traverse((o) => { if (o.isSprite && o.visible) { o.visible = false; skrite.push(o); } });
  renderer.setPixelRatio(1); renderer.setSize(1280, 800, false);
  const svet = (p) => new THREE.Vector3(...p).applyMatrix4(objekt.matrixWorld);
  const slikaj = (ime, od, na, kot = 50) => { cam.fov = kot; cam.updateProjectionMatrix(); cam.position.copy(svet(od)); cam.lookAt(svet(na)); cam.updateMatrixWorld(true); renderer.render(scene, cam); izid.push({ ime, jpg: renderer.domElement.toDataURL('image/jpeg', 0.85).split(',')[1] }); };
  const b = M.map((m) => m.b).reduce((a, q) => a.map((x, k) => (k < 3 ? Math.min(x, q[k]) : Math.max(x, q[k])))), s = [0, 1, 2].map((k) => (b[k] + b[k + 3]) / 2), r = Math.hypot(b[3] - b[0], b[4] - b[1], b[5] - b[2]);
  slikaj('objekt', [s[0] + r * 0.65, s[1] + r * 0.4, s[2] + r * 0.85], s);
  kraji.slice(0, 3).forEach((k, i) => { const p = k.tocka, v = k.smer || [Math.sign(p[0] - s[0]) || 1, 0, Math.sign(p[2] - s[2]) || 1]; slikaj(`napaka-${i + 1}`, [p[0] + v[0] * 4 + 0.8, p[1] + 1.4, p[2] + v[2] * 4 + 0.8], p); });
  const trdno = M.filter((m) => !m.steklo), inv = objekt.matrixWorld.clone().invert();
  (window.__frcade || []).slice(0, 2).forEach((f, i) => {
    const m4 = inv.clone().multiply(f.par.matrixWorld), P = (a, d, y) => { const o = f.celo - f.s * d, v = new THREE.Vector3(f.osX ? a : o, y, f.osX ? o : a).applyMatrix4(m4); return [v.x, v.y, v.z]; };
    const y = (f.okno[0] + f.okno[1]) / 2, n = i ? `-${i + 1}` : '';
    slikaj(`frcada${n}-zunaj`, P(f.c + 3, -5, y + 1.6), P(f.c, 0.6, y));
    const p = P(f.c, Math.max(0.6, Math.min(f.globina * 0.8, 2)), y), dol = zarek(trdno, p, [0, -1, 0], 6)[0], oci = dol ? p[1] - dol.d + 1.6 : y;
    const nazaj = [0, 1, 2].map((k) => P(f.c, 1, 0)[k] - P(f.c, 0, 0)[k]), prostor = zarek(trdno, [p[0], oci, p[2]], nazaj, 3)[0], d = Math.max(0, Math.min(2.2, (prostor ? prostor.d : 3) - 0.3));
    slikaj(`frcada${n}-znotraj`, [p[0] + nazaj[0] * d, oci, p[2] + nazaj[2] * d], P(f.c, 0, y), 70);
  });
  skrite.forEach((o) => { o.visible = true; });
  return izid;
}
