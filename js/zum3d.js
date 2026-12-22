// Zum v 3D pogledu na katero koli točko (vrt, teren, objekt), ne le na točko, okoli katere se vrti kamera.
//   kolesce / razteg s prsti  približuje k točki pod kazalcem oziroma med prsti
//   dvoklik / dvojni dotik    kamera se približa rastlini ali točki pod kazalcem
//   NGZum.rastlina(mreza, i)  isto za gumb »Približaj« na kartici rastline (js/vrt-v-prizoru.js)
// Vstavi ga ogled.html (modela objekta in vrta), naložita pa ga tudi model.html in sadovnjak.html.
// Kontrol strani ne poznamo, zato jih prestrežemo ob njihovem dogodku »start«, ki pride pred vsakim zumom.
import * as THREE from 'three';

let kontrole = null, prizor = null;
const risanje = THREE.Scene.prototype.onBeforeRender;
THREE.Scene.prototype.onBeforeRender = function (renderer, scene, camera) {
  if (camera && !renderer.getRenderTarget()) prizor = scene;
  return risanje.apply(this, arguments);
};
const poslji = THREE.EventDispatcher.prototype.dispatchEvent;
THREE.EventDispatcher.prototype.dispatchEvent = function (e) {
  if (e.type === 'start' && this.target && this.target.isVector3 && this.object && this.object.isPerspectiveCamera && 'zoomToCursor' in this) {
    kontrole = this;
    try { pripravi(); } catch (x) { console.warn('zum', x); }
  }
  return poslji.apply(this, arguments);
};

const NAJBLIZE = 0.5;  // m do površine
const zarek = new THREE.Raycaster(), tocka = new THREE.Vector2(), v = new THREE.Vector3(), smer = new THREE.Vector3();
// sprehod izklopi kontrole, notranjost pa jih omeji na nekaj metrov: tam zuma ne spreminjamo
const zaklenjeno = () => !kontrole || !prizor || !kontrole.enabled || kontrole.maxDistance <= 5;
const viden = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const rastline = (o) => o.isInstancedMesh && (o.userData.rastline || o.userData.items);  // poenostavljene krošnje za klik

// Listi, veje in plodovi (več kot 100.000 primerkov) v iskanje niso vključeni, le krošnje za klik.
function mreze(zRastlinami) {
  const m = [];
  prizor.traverseVisible((o) => { if (o.isMesh && o.geometry && (o.isInstancedMesh ? zRastlinami && rastline(o) : !o.isSkinnedMesh)) m.push(o); });
  return m;
}
function zadetek(x, y) {
  const k = kontrole.object, r = kontrole.domElement.getBoundingClientRect();
  k.updateMatrixWorld();
  zarek.setFromCamera(tocka.set((x - r.left) / r.width * 2 - 1, -((y - r.top) / r.height) * 2 + 1), k);
  return zarek.intersectObjects(mreze(true), false)[0] || null;
}

// ---- kolesce in razteg: središče vrtenja premaknemo po osi pogleda na globino točke pod kazalcem.
// Slika se pri tem ne premakne, zum pa se ne ustavi več pri objektu.
let vhod = null, zadnji = { t: -1e9, x: 0, y: 0, uspeh: false };
const dotiki = new Map();
addEventListener('wheel', (e) => { animacija = 0; vhod = { x: e.clientX, y: e.clientY, noter: e.deltaY < 0, kolo: true }; }, { capture: true, passive: true });
addEventListener('pointerdown', (e) => {
  animacija = 0; vhod = null;
  if (e.pointerType !== 'touch') return;
  dotiki.set(e.pointerId, [e.clientX, e.clientY]);
  if (dotiki.size === 2) { const [a, b] = [...dotiki.values()]; vhod = { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2, noter: true }; }
}, { capture: true, passive: true });
addEventListener('pointermove', (e) => { if (dotiki.has(e.pointerId)) dotiki.set(e.pointerId, [e.clientX, e.clientY]); }, { capture: true, passive: true });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, (e) => dotiki.delete(e.pointerId), { capture: true, passive: true });
addEventListener('keydown', () => { animacija = 0; }, { capture: true, passive: true });

function pripravi() {
  const d = vhod; vhod = null;
  kontrole.zoomToCursor = false;
  if (!d || zaklenjeno()) return;
  if (!d.noter) { zadnji.t = -1e9; nadTlemi(); return; }  // oddaljevanje: naravnost nazaj
  // med enim vrtenjem kolesca iskanja ne ponavljamo
  const zdaj = performance.now(), isto = d.kolo && zdaj - zadnji.t < 250 && Math.hypot(d.x - zadnji.x, d.y - zadnji.y) < 8;
  if (!isto) zadnji = { t: zdaj, x: d.x, y: d.y, uspeh: sidro(d.x, d.y) };
  else zadnji.t = zdaj;
  kontrole.zoomToCursor = zadnji.uspeh;
}
function sidro(x, y) {
  const h = zadetek(x, y), k = kontrole.object;
  if (!h) return false;
  k.getWorldDirection(smer);
  const globina = v.copy(h.point).sub(k.position).dot(smer);
  if (!(globina > 0.05) || globina > kontrole.maxDistance) return false;
  kontrole.minDistance = Math.min(NAJBLIZE, globina);
  kontrole.target.copy(k.position).addScaledVector(smer, globina);
  return true;
}
// pri oddaljevanju na pobočju kamera ne sme pod teren
let caka = false;
function nadTlemi() {
  if (caka) return;
  caka = true;
  requestAnimationFrame(() => {
    caka = false;
    if (zaklenjeno()) return;
    const p = kontrole.object.position, y = tla(p.x, p.z);
    if (y != null && p.y < y + 0.5) p.y = y + 0.5;
  });
}
function tla(x, z) {
  zarek.set(v.set(x, 2000, z), smer.set(0, -1, 0));
  const h = zarek.intersectObjects(mreze(false), false);
  return h.length ? h[h.length - 1].point.y : null;  // najnižji zadetek = teren
}

// ---- dvoklik in gumb: kratek prelet do rastline ali točke
let animacija = 0;
function prelet(cilj, razdalja) {
  const k = kontrole.object, p0 = k.position.clone(), t0 = kontrole.target.clone(), t1 = cilj.clone();
  smer.copy(p0).sub(t1);
  const kot = Math.atan2(smer.x, smer.z), dvig = Math.min(1.2, Math.max(0.45, Math.atan2(smer.y, Math.hypot(smer.x, smer.z))));
  const p1 = new THREE.Vector3(Math.sin(kot) * Math.cos(dvig), Math.sin(dvig), Math.cos(kot) * Math.cos(dvig)).multiplyScalar(razdalja).add(t1);
  const y = tla(p1.x, p1.z);
  if (y != null) p1.y = Math.max(p1.y, y + 0.5);
  kontrole.minDistance = Math.min(NAJBLIZE, razdalja);
  const zbudi = () => dispatchEvent(new Event('pointermove'));  // strani rišejo le ob spremembi
  const id = animacija = Math.random() + 1, zac = performance.now(), traja = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 900;
  const korak = () => {
    if (animacija !== id || zaklenjeno()) return;
    const q = traja ? Math.min(1, (performance.now() - zac) / traja) : 1, e = q < 0.5 ? 4 * q ** 3 : 1 - (2 - 2 * q) ** 3 / 2;
    k.position.lerpVectors(p0, p1, e); kontrole.target.lerpVectors(t0, t1, e);
    zbudi();
    if (q < 1) requestAnimationFrame(korak);
  };
  korak();
}
function rastlina(mreza, i) {
  if (zaklenjeno() || !viden(mreza)) return false;
  const m = new THREE.Matrix4(), s = new THREE.Vector3(), c = new THREE.Vector3();
  mreza.getMatrixAt(i, m); m.premultiply(mreza.matrixWorld).decompose(c, new THREE.Quaternion(), s);
  const k = kontrole.object, pol = Math.max(s.x, s.y, s.z);
  prelet(c, Math.max(1.2, 1.15 * pol / Math.sin(k.fov * Math.PI / 360) / Math.min(1, k.aspect)));
  return true;
}
let dol = null, klik = null;
addEventListener('pointerdown', (e) => { dol = e.isPrimary && e.button === 0 ? [e.clientX, e.clientY] : null; if (!dol) klik = null; }, { capture: true, passive: true });
addEventListener('pointerup', (e) => {
  if (zaklenjeno() || e.target !== kontrole.domElement || !dol || Math.hypot(e.clientX - dol[0], e.clientY - dol[1]) > 8) { klik = null; return; }
  const prej = klik;
  klik = { t: performance.now(), x: e.clientX, y: e.clientY };
  if (!prej || klik.t - prej.t > 400 || Math.hypot(klik.x - prej.x, klik.y - prej.y) > 24) return;
  klik = null;
  const h = zadetek(e.clientX, e.clientY);
  if (!h) return;
  if (h.object.isInstancedMesh) rastlina(h.object, h.instanceId);
  else prelet(h.point, Math.min(kontrole.maxDistance, Math.max(3, h.distance * 0.4)));
}, { passive: true });

window.NGZum = { rastlina, zaklenjeno };
