// Izvoz 3D modela neposredno iz prizora Three.js, za 3D strani brez svojega izvoza (window.__zidanicaExport).
// js/izvoz.js ga kot modul vstavi v okvir s 3D stranjo. Objekt in etaže prepozna po gumbih strani: izbira etaže
// (data-f) skriva zgornje etaže in streho, zato iz vidnosti vemo, kateri del prizora je katera etaža.
//   window.__NG_MODEL({teren, oprema}, {scene}) → {'.dae', '.obj', '.mtl', '.glb', 'textures/…'} (metri, Z navzgor)
import * as THREE from 'three';

const cakaj = (ms) => new Promise((ok) => setTimeout(ok, ms));
const f4 = (x) => (Math.round(x * 1e4) / 1e4).toString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const vidna = (o) => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
const prednik = (o, da) => { for (let p = o; p; p = p.parent) if (da(p)) return p; return null; };

// {koren: [deli prizora z objektom], etaza: Map(del → ime)}
async function objekt(scene) {
  const gumbi = [...document.querySelectorAll('[data-f]')], vse = gumbi.find((b) => b.dataset.f === 'all'), etaze = gumbi.filter((b) => b !== vse);
  const vidni = () => { const v = new Set(); (function pojdi(o) { if (!o.visible) return; v.add(o); o.children.forEach(pojdi); })(scene); return v; };
  const skriti = (prej, zdaj) => [...prej].filter((o) => !zdaj.has(o) && !o.visible && !o.isSprite);  // le vrh skritega dela
  const imaMreze = (o) => { let n = false; o.traverse((x) => { if (x.isMesh && !x.isSprite) n = true; }); return n; };
  if (vse) { vse.click(); await cakaj(150); }
  const osnova = vidni(), vEtazi = new Map(), deli = new Set();
  if (vse) {
    for (const b of etaze) { b.click(); await cakaj(150); const v = vidni(); vEtazi.set(b, v); skriti(osnova, v).filter(imaMreze).forEach((o) => deli.add(o)); }
    vse.click(); await cakaj(150);
  }
  // »Izkop« skrije cel objekt, tudi najnižjo etažo
  const dig = document.getElementById('bDig');
  if (dig) { dig.click(); await cakaj(150); skriti(osnova, vidni()).filter(imaMreze).forEach((o) => deli.add(o)); dig.click(); await cakaj(150); }
  for (const o of [...deli]) if (prednik(o.parent, (p) => deli.has(p))) deli.delete(o);
  if (!deli.size) scene.traverse((o) => { if (o.userData.furn || o.userData.door) deli.add(o); });
  // skupni prednik pod prizorom vsebuje tudi terase, stopnice in dele, ki jih izbira etaže ne skriva
  const vrh = (o) => { let p = o; while (p.parent && p.parent !== scene) p = p.parent; return p; };
  const koren = new Set([...deli].map(vrh));
  // etaže so lahko tudi samostojne skupine v prizoru: najnižjo, ki je nič ne skrije, prepoznamo po opremi in vratih
  scene.traverse((o) => { if (o.userData.furn || o.userData.door) koren.add(vrh(o)); });
  // etaža dela je najnižja, pri kateri je viden: ta, ob kateri je vidnih najmanj delov
  const st = (b) => [...deli].filter((o) => vEtazi.get(b).has(o)).length;
  const red = etaze.filter((b) => vEtazi.has(b)).sort((a, b) => st(a) - st(b)), ime = (b) => b.textContent.trim() || b.dataset.f;
  const etaza = new Map();
  for (const o of deli) { const b = red.find((x) => vEtazi.get(x).has(o)); etaza.set(o, b ? ime(b) : red.length ? 'Streha' : 'Objekt'); }
  return { koren: [...koren], etaza, najnizja: red.length ? ime(red[0]) : 'Objekt' };
}

// škatle imajo lahko isti material zapisan za vsako ploskev posebej
const enMaterial = (o) => !Array.isArray(o.material) ? o.material : o.material.every((m) => m === o.material[0]) ? o.material[0] : null;
const jeSteklo = (m) => !!m && (m.transmission > 0.3 || (m.transparent && m.opacity < 0.75));

// trikotniki po etaži, kosu opreme in materialu; (x, y, z) → (x, −z, y)
function zberi({ koren, etaza, najnizja }, scene, opt) {
  const po = new Map(), v = new THREE.Vector3(), n = new THREE.Vector3(), nm = new THREE.Matrix3(), m = new THREE.Matrix4(), obseg = new THREE.Box3();
  const dodaj = (o, mw, kat, kos, vloga, pogoj) => {
    const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index; if (!P) return;
    nm.getNormalMatrix(mw); const zrcalo = mw.determinant() < 0, mats = Array.isArray(o.material) ? o.material : [o.material], konec = I ? I.count : P.count;
    const T = [0, 1, 2].map(() => new THREE.Vector3());
    for (const s of Array.isArray(o.material) && g.groups.length ? g.groups : [{ start: 0, count: konec, materialIndex: 0 }]) {
      const mat = mats[s.materialIndex || 0]; if (!mat || mat.visible === false) continue;
      const k = `${kat}|${kos ? kos.uuid : ''}|${vloga}|${mat.uuid}`;
      let e = po.get(k); if (!e) po.set(k, e = { kat, kos, vloga, mat, pos: [], nrm: [], uv: [] });
      for (let i = s.start; i + 2 < Math.min(konec, s.start + s.count); i += 3) {
        const t = zrcalo ? [i, i + 2, i + 1] : [i, i + 1, i + 2], idx = t.map((q) => I ? I.getX(q) : q);
        idx.forEach((q, j) => T[j].fromBufferAttribute(P, q).applyMatrix4(mw));
        if (pogoj && !pogoj(T)) continue;
        idx.forEach((q, j) => {
          e.pos.push(T[j].x, -T[j].z, T[j].y);
          if (N) { n.fromBufferAttribute(N, q).applyMatrix3(nm).normalize(); e.nrm.push(n.x, -n.z, n.y); } else e.nrm.push(0, 0, 1);
          e.uv.push(U ? U.getX(q) : 0, U ? U.getY(q) : 0);
        });
      }
    }
  };
  scene.updateMatrixWorld(true);
  // okvirji oken: tanki deli, ki se dotikajo stekla
  const stekla = [], okvirji = new Set(), skatla = new THREE.Box3(), vel = new THREE.Vector3();
  const zid = (o) => o.isMesh && !o.isInstancedMesh && o.geometry && enMaterial(o) && !prednik(o, (p) => p.userData.furn || p.userData.door);
  for (const k of koren) k.traverse((o) => { if (zid(o) && jeSteklo(enMaterial(o))) stekla.push(new THREE.Box3().setFromObject(o).expandByScalar(0.03)); });
  for (const k of koren) k.traverse((o) => {
    if (!zid(o) || jeSteklo(enMaterial(o))) return;
    o.geometry.computeBoundingBox(); o.geometry.boundingBox.getSize(vel); const d = [vel.x, vel.y, vel.z].sort((a, b) => a - b);
    if (d[1] < 0.15 && stekla.some((s) => s.intersectsBox(skatla.setFromObject(o)))) okvirji.add(o);
  });
  for (const k of koren) k.traverse((o) => {
    if (!o.isMesh || !o.geometry || !vidna(o)) return;
    const kos = prednik(o, (p) => p.userData.furn); if (kos && !opt.oprema) return;
    const d = prednik(o, (p) => etaza.has(p)), kat = d ? etaza.get(d) : najnizja, vloga = prednik(o, (p) => p.userData.door) ? 'vrata' : okvirji.has(o) ? 'okvir' : '';
    if (!o.isInstancedMesh) { dodaj(o, o.matrixWorld, kat, kos, vloga); obseg.expandByObject(o); return; }
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m); dodaj(o, m.clone().premultiply(o.matrixWorld), kat, kos, vloga); }
  });
  if (!po.size) throw new Error('v 3D modelu ni bilo mogoče prepoznati objekta');
  if (opt.teren && !obseg.isEmpty()) {
    // teren je mreža zunaj objekta, ki v tlorisu pokrije največ od 60 × 60 m okoli objekta (ne cesta, sosedje ali nebo)
    const c = obseg.getCenter(new THREE.Vector3()), T = [0, 1, 2].map(() => new THREE.Vector3());
    const blizu = (t) => Math.abs((t[0].x + t[1].x + t[2].x) / 3 - c.x) < 30 && Math.abs((t[0].z + t[1].z + t[2].z) / 3 - c.z) < 30 && Math.min(t[0].y, t[1].y, t[2].y) < obseg.max.y + 30;
    let teren = null, naj = 900;
    scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry || !o.geometry.attributes.position || !vidna(o) || koren.some((k) => prednik(o, (p) => p === k))) return;
      const P = o.geometry.attributes.position, I = o.geometry.index, n = I ? I.count : P.count; let a = 0;
      for (let i = 0; i + 2 < n; i += 3) { T.forEach((t, j) => t.fromBufferAttribute(P, I ? I.getX(i + j) : i + j).applyMatrix4(o.matrixWorld)); if (blizu(T)) a += Math.abs((T[1].x - T[0].x) * (T[2].z - T[0].z) - (T[2].x - T[0].x) * (T[1].z - T[0].z)) / 2; }
      if (a > naj) { naj = a; teren = o; }
    });
    if (teren) dodaj(teren, teren.matrixWorld, 'Teren', null, '', blizu);
  }
  return [...po.values()].filter((e) => e.pos.length);
}

// material datoteke za vsak par (material prizora, vloga): vrata, okvirji in steklo dobijo svoje ime, da jih risba loči od sten
function materiali(deli) {
  const mi = new Map(), imena = new Set();
  for (const p of deli) {
    const m = p.mat, k = m.uuid + p.vloga;
    if (!mi.has(k)) {
      const pros = m.transmission > 0.3 ? 0.3 : m.transparent ? m.opacity : 1, slika = m.map && m.map.image, barvano = slika && m.color && m.color.getHex() !== 0xffffff;
      const c = new THREE.Color(m.color || '#b3b3b3').convertLinearToSRGB();
      const osnova = p.kat === 'Teren' ? 'teren' : p.vloga || (jeSteklo(m) ? 'steklo' : (m.name || 'mat').replace(/[^a-z0-9_]/gi, '_'));
      let ime = osnova, n = 1; while (imena.has(ime)) ime = `${osnova}_${++n}`; imena.add(ime);
      mi.set(k, { ime, rgb: p.kat === 'Teren' && m.vertexColors ? [0.5, 0.6, 0.27] : [c.r, c.g, c.b], pros, slika: slika && !barvano ? slika : null, dat: slika && !barvano ? `textures/${ime}.png` : null });
    }
    p.m = mi.get(k);
  }
  return [...mi.values()];
}

function dae(deli, mi) {
  const L = ['<?xml version="1.0" encoding="utf-8"?>', '<COLLADA xmlns="http://www.collada.org/2005/11/COLLADASchema" version="1.4.1">',
    `<asset><contributor><authoring_tool>Zgradimo</authoring_tool></contributor><created>${new Date().toISOString()}</created><modified>${new Date().toISOString()}</modified><unit name="meter" meter="1"/><up_axis>Z_UP</up_axis></asset>`];
  L.push('<library_images>', ...mi.filter((m) => m.dat).map((m) => `<image id="img_${m.ime}"><init_from>${m.dat}</init_from></image>`), '</library_images><library_effects>');
  for (const m of mi) L.push(`<effect id="fx_${m.ime}"><profile_COMMON>${m.dat ? `<newparam sid="surf_${m.ime}"><surface type="2D"><init_from>img_${m.ime}</init_from></surface></newparam><newparam sid="samp_${m.ime}"><sampler2D><source>surf_${m.ime}</source></sampler2D></newparam>` : ''}<technique sid="common"><lambert><diffuse>${m.dat ? `<texture texture="samp_${m.ime}" texcoord="UVSET0"/>` : `<color>${m.rgb.map(f4).join(' ')} 1</color>`}</diffuse>${m.pros < 1 ? `<transparent opaque="A_ONE"><color>1 1 1 ${f4(m.pros)}</color></transparent><transparency><float>1</float></transparency>` : ''}</lambert></technique></profile_COMMON></effect>`);
  L.push('</library_effects><library_materials>', ...mi.map((m) => `<material id="mat_${m.ime}" name="${m.ime}"><instance_effect url="#fx_${m.ime}"/></material>`), '</library_materials><library_geometries>');
  const vir = (id, a, k, os) => `<source id="${id}"><float_array id="${id}a" count="${a.length}">${a.map(f4).join(' ')}</float_array><technique_common><accessor source="#${id}a" count="${a.length / k}" stride="${k}">${os.map((o) => `<param name="${o}" type="float"/>`).join('')}</accessor></technique_common></source>`;
  deli.forEach((p, i) => { const n = p.pos.length / 3; L.push(`<geometry id="g${i}"><mesh>${vir(`g${i}p`, p.pos, 3, ['X', 'Y', 'Z'])}${vir(`g${i}n`, p.nrm, 3, ['X', 'Y', 'Z'])}${vir(`g${i}t`, p.uv, 2, ['S', 'T'])}<vertices id="g${i}v"><input semantic="POSITION" source="#g${i}p"/></vertices><triangles material="m" count="${n / 3}"><input semantic="VERTEX" source="#g${i}v" offset="0"/><input semantic="NORMAL" source="#g${i}n" offset="0"/><input semantic="TEXCOORD" source="#g${i}t" offset="0" set="0"/><p>${Array.from({ length: n }, (_, k) => k).join(' ')}</p></triangles></mesh></geometry>`); });
  L.push('</library_geometries><library_visual_scenes><visual_scene id="scene" name="Objekt">');
  const kat = new Map(); deli.forEach((p, i) => { if (!kat.has(p.kat)) kat.set(p.kat, new Map()); const k = kat.get(p.kat); if (!k.has(p.kos)) k.set(p.kos, []); k.get(p.kos).push(i); });
  const del = (i) => `<node name="del${i}"><instance_geometry url="#g${i}"><bind_material><technique_common><instance_material symbol="m" target="#mat_${deli[i].m.ime}"><bind_vertex_input semantic="UVSET0" input_semantic="TEXCOORD" input_set="0"/></instance_material></technique_common></bind_material></instance_geometry></node>`;
  let c = 0; for (const [ime, kosi] of kat) { L.push(`<node id="c${c++}" name="${esc(ime)}">`); let k = 0; for (const [kos, ii] of kosi) L.push(kos ? `<node name="${esc(kos.name || 'Oprema')} ${++k}">${ii.map(del).join('')}</node>` : ii.map(del).join('')); L.push('</node>'); }
  L.push('</visual_scene></library_visual_scenes><scene><instance_visual_scene url="#scene"/></scene></COLLADA>');
  return L.join('\n');
}
function obj(deli, mi) {
  const o = ['# 3D model', 'mtllib model.mtl']; let b = 1;
  deli.forEach((p, i) => {
    const n = p.pos.length / 3; o.push(`g ${(p.kat + (p.kos ? '_' + (p.kos.name || 'Oprema') : '')).replace(/\s+/g, '_')}_${i}`, `usemtl ${p.m.ime}`);
    for (let k = 0; k < n; k++) o.push(`v ${f4(p.pos[k * 3])} ${f4(p.pos[k * 3 + 1])} ${f4(p.pos[k * 3 + 2])}`);
    for (let k = 0; k < n; k++) o.push(`vt ${f4(p.uv[k * 2])} ${f4(p.uv[k * 2 + 1])}`);
    for (let k = 0; k < n; k++) o.push(`vn ${f4(p.nrm[k * 3])} ${f4(p.nrm[k * 3 + 1])} ${f4(p.nrm[k * 3 + 2])}`);
    for (let k = b; k < b + n; k += 3) o.push(`f ${k}/${k}/${k} ${k + 1}/${k + 1}/${k + 1} ${k + 2}/${k + 2}/${k + 2}`);
    b += n;
  });
  return [o.join('\n'), mi.map((m) => `newmtl ${m.ime}\nKd ${m.rgb.map(f4).join(' ')}\nd ${f4(m.pros)}\n${m.dat ? `map_Kd ${m.dat}\n` : ''}`).join('\n')];
}
async function glb(deli) {
  const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
  const koren = new THREE.Group(), kat = new Map(); koren.name = 'Objekt';
  for (const p of deli) {
    if (!kat.has(p.kat)) { const g = new THREE.Group(); g.name = p.kat; koren.add(g); kat.set(p.kat, g); }
    const obrni = (a) => { const r = new Float32Array(a.length); for (let i = 0; i < a.length; i += 3) { r[i] = a[i]; r[i + 1] = a[i + 2]; r[i + 2] = -a[i + 1]; } return r; };
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(obrni(p.pos), 3)); g.setAttribute('normal', new THREE.BufferAttribute(obrni(p.nrm), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(p.uv), 2));
    const m = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(...p.m.rgb, THREE.SRGBColorSpace), map: p.m.slika || p.mat.map ? p.mat.map : null, roughness: p.mat.roughness ?? 1, metalness: p.mat.metalness ?? 0, transparent: p.m.pros < 1, opacity: p.m.pros, side: p.mat.side });
    m.name = p.m.ime; const o = new THREE.Mesh(g, m); o.name = p.kos ? p.kos.name || 'Oprema' : p.m.ime; kat.get(p.kat).add(o);
  }
  return new Uint8Array(await new Promise((ok, ne) => new GLTFExporter().parse(koren, ok, ne, { binary: true })));
}
const png = async (slika) => {
  const c = document.createElement('canvas'); c.width = slika.width; c.height = slika.height; c.getContext('2d').drawImage(slika, 0, 0);
  return new Uint8Array(await (await new Promise((ok) => c.toBlob(ok, 'image/png'))).arrayBuffer());
};

window.__NG_MODEL = async (opt, scene) => {
  const deli = zberi(await objekt(scene), scene, opt), mi = materiali(deli), [o, mtl] = obj(deli, mi);
  const out = { 'model.dae': dae(deli, mi), 'model.obj': o, 'model.mtl': mtl };
  for (const m of mi) if (m.dat) try { out[m.dat] = await png(m.slika); } catch (e) { console.warn('tekstura', e); }
  try { out['model.glb'] = await glb(deli); } catch (e) { console.warn('glb', e); }
  return out;
};
