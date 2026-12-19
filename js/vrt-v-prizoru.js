// Gozdni vrt (plan.json vrste »sadovnjak«) v prizoru 3D objekta (model.html vrste »zgradi«).
// ogled.html to kodo vstavi kot modul na konec strani objekta, podatke pa v window.__NG_VRT.
// Modul uvozi isti 'three' kot stran, zato ob prvem risanju dobi njen prizor, kamero in renderer.
// Obe strani uporabljata isti teren (x = vzhod, z = jug); višino uskladimo z žarki na teren.
import * as THREE from 'three';

const plan = window.__NG_VRT;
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

// velikosti v 10. letu (kot v sadovnjak.html)
const VRSTA = {
  canopy: { n: 'Visoko drevo', H: 4.6, R: 2.7, deblo: 1.6, c: '#4f8a3a' },
  low: { n: 'Nizko drevo', H: 3.6, R: 2.0, deblo: 1.0, c: '#6a9a48' },
  hedge: { n: 'Živa meja', H: 2.4, R: 1.0, c: '#4a7a3a' },
  shrub: { n: 'Grmovnica', H: 1.3, R: 0.7, c: '#5a8a44' },
  herb: { n: 'Začimbnica', H: 0.4, R: 0.45, c: '#8a9a70' },
  guild: { n: 'Gilda pod drevesom', H: 0.25, R: 0.25, c: '#6f9a4a' },
};

function odtenek(ime, osnova) {
  let h = 0;
  for (const ch of String(ime)) h = (h * 31 + ch.charCodeAt(0)) & 0xffffff;
  return new THREE.Color(osnova).offsetHSL(((h % 100) / 100 - 0.5) * 0.06, 0, (((h >> 8) % 100) / 100 - 0.5) * 0.14);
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
  const vz = plan.plants.filter((p) => p.k === 'canopy' || p.k === 'low').slice(0, 15);
  const razlike = vz.map((p) => { const y = tla(p.p[0], p.p[2]); return y == null ? null : y - p.p[1]; }).filter((v) => v != null).sort((a, b) => a - b);
  const dy = razlike.length ? razlike[Math.floor(razlike.length / 2)] : 0;

  const vrt = new THREE.Group();
  vrt.name = 'gozdni-vrt';
  scene.add(vrt);
  const vse = plan.plants.concat((plan.guild || []).map((g) => ({ k: 'guild', sp: g[0], p: [g[1], g[2], g[3]] })));
  const krosnja = new THREE.IcosahedronGeometry(1, 1);
  const deblo = new THREE.CylinderGeometry(0.06, 0.1, 1, 6);
  deblo.translate(0, 0.5, 0);
  const klik = [];
  for (const k of Object.keys(VRSTA)) {
    const L = vse.filter((p) => p.k === k);
    if (!L.length) continue;
    const V = VRSTA[k];
    const m = new THREE.InstancedMesh(krosnja, new THREE.MeshStandardMaterial({ roughness: 0.85 }), L.length);
    const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
    L.forEach((p, i) => {
      const y = p.p[1] + dy, j = 0.85 + ((i * 7919) % 30) / 100;
      const sp = V.deblo ? y + V.deblo * j + (V.H - V.deblo) * j * 0.5 : y + V.H * j * 0.5;
      M.compose(v.set(p.p[0], sp, p.p[2]), q, s.set(V.R * j, (V.deblo ? (V.H - V.deblo) * 0.55 : V.H * 0.5) * j, V.R * j));
      m.setMatrixAt(i, M);
      m.setColorAt(i, odtenek(p.sp, V.c));
    });
    m.castShadow = true;
    m.userData.rastline = L;
    vrt.add(m);
    klik.push(m);
    if (V.deblo) {
      const d = new THREE.InstancedMesh(deblo, new THREE.MeshStandardMaterial({ color: '#6b5444', roughness: 0.95 }), L.length);
      L.forEach((p, i) => { const j = 0.85 + ((i * 7919) % 30) / 100; M.compose(v.set(p.p[0], p.p[1] + dy, p.p[2]), q, s.set(1.4, V.deblo * j + 0.4, 1.4)); d.setMatrixAt(i, M); });
      d.castShadow = true;
      vrt.add(d);
    }
  }
  // jarki po plastnicah
  const a = [];
  for (const s of plan.swales || []) for (const [A, B] of s.s) a.push(A[0], A[1] + dy, A[2], B[0], B[1] + dy, B[2]);
  if (a.length) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
    vrt.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: '#2a7fd4' })));
  }

  const risi = () => { try { renderer.render(scene, camera); } catch { /* naslednja slika */ } };
  // gumb za vklop in kartica z imenom rastline
  const c = document.createElement('div');
  c.style.cssText = 'position:fixed;right:8px;top:40px;z-index:2147483646;font:13px/1.35 system-ui,sans-serif;display:flex;flex-direction:column;gap:6px;align-items:flex-end;max-width:min(320px,70vw)';
  const st = plan.stats && plan.stats.count ? plan.stats.count : {};
  c.innerHTML = '<button type="button" aria-pressed="true" style="min-height:36px;padding:0 12px;border-radius:999px;border:0;background:#c4512b;color:#fff;font:600 13px system-ui,sans-serif;cursor:pointer">Gozdni vrt</button>'
    + '<div role="status" style="background:rgba(20,22,24,.85);color:#fff;border-radius:10px;padding:6px 10px"></div>';
  const [gumb, kart] = c.children;
  kart.textContent = `${st.canopy || 0} visokih, ${st.low || 0} nizkih dreves, ${st.shrub || 0} grmovnic, ${st.hedge || 0} v živi meji, ${st.herb || 0} gredic začimb. Kliknite rastlino.`;
  gumb.addEventListener('click', () => { vrt.visible = !vrt.visible; gumb.setAttribute('aria-pressed', vrt.visible); gumb.style.background = vrt.visible ? '#c4512b' : '#555'; risi(); });
  if (!document.documentElement.classList.contains('tour')) document.body.appendChild(c);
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
    kart.textContent = `${p.sp} · ${VRSTA[p.k].n}${p.z ? ' · ' + p.z.toFixed(1) + ' m n. m.' : ''}${p.w ? ' · ' + p.w : ''}`;
  });
  risi();
}
