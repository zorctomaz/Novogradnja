// Preverba izračuna pohištva: node src/pohistvo.test.js
const P = require("../js/pohistvo-izracun.js"), N = require("../js/pohistvo-nacrt.js"), assert = require("assert");
let n = 0;
const presek = (a, b) => [0, 1, 2].every((i) => Math.min(a[i] + a[i + 3], b[i] + b[i + 3]) - Math.max(a[i], b[i]) > 0.01);
function preveri(k) {
  const r = P.sestavi(k), [S, V, G] = r.kos.mere, ime = JSON.stringify(k);
  for (const q of r.deli) {
    q.b.forEach((x) => assert(Number.isFinite(x), ime + q.ime));
    [S, V, G].forEach((m, i) => assert(q.b[i] >= -0.01 && q.b[i] + q.b[i + 3] <= m + 0.01 && q.b[i + 3] > 0, `${ime}: ${q.ime} čez mere kosa ${q.b}`));
    if (q.mat !== "drog") assert(q.dol > 20 && q.sir > 20, `${ime}: ${q.ime} ${q.dol} × ${q.sir}`);
  }
  r.deli.forEach((a, i) => r.deli.slice(i + 1).forEach((b) => assert(!presek(a.b, b.b), `${ime}: ${a.ime} in ${b.ime} se prekrivata ${a.b} / ${b.b}`)));
  // podroben 3D načrt: narisano okovje se po številu ujema s popisom, seznam delov pa z deli
  const ok = N.okovje(r), ids = {};
  for (const o of ok) { assert(r.deli[o.del] && o.b.every(Number.isFinite) && o.b.slice(3).every((x) => x > 0), `${ime}: ${o.ime}`); (ids[o.ime] ||= new Set()).add(o.id); }
  for (const [i, s] of Object.entries(ids)) assert.strictEqual(s.size, (r.okovje.find((o) => o.ime === i) || {}).n, `${ime}: ${i} v načrtu in popisu`);
  assert.strictEqual(N.skupine(r).reduce((a, s) => a + s.deli.length, 0), r.deli.length);
  assert(N.mere(r, 100).every((m) => m.mm > 0), ime);
  n++; return r;
}
for (const [tip, d] of Object.entries(P.TIPI)) {
  preveri({ tip });
  for (let i = 0; i < 400; i++) preveri({ tip, mere: [0, 1, 2].map((j) => d.min[j] + Math.random() * (d.max[j] - d.min[j])), police: Math.floor(Math.random() * 9), predali: 1 + Math.floor(Math.random() * 9), vrata: Math.random() < 0.5, obesalnik: Math.random() < 0.5 });
  preveri({ tip, mere: d.min }); preveri({ tip, mere: d.max }); preveri({ tip, mere: ["", "abc", -3], police: "" });
}
// ročno preračunan primer: omara 1800 × 2300 × 600, dva razdelka, štiri vrata
const o = P.popis([{ tip: "omara", sobaIme: "Spalnica" }]), najdi = (ime) => o.plosce.filter((q) => q.ime === ime).map((q) => [q.dol, q.sir, q.n]);
assert.deepStrictEqual(najdi("Stranica"), [[2300, 577, 2]]);
assert.deepStrictEqual(najdi("Vrata"), [[2220, 447, 4]]);
assert.deepStrictEqual(najdi("Dno"), [[1764, 577, 1]]);
assert.deepStrictEqual(najdi("Polica"), [[871, 557, 5]]);  // 900 - 18 - 9 = 873, brez 2 mm zraka
// standardna postelja za ležišče 160 × 200 nima opozorila
assert.deepStrictEqual(P.sestavi({ tip: "postelja" }).opozorila, []);
// strežniška funkcija ima svojo kopijo izračuna; po spremembi: cp js/pohistvo-izracun.js supabase/functions/_shared/
const fs = require("fs"), beri = (p) => fs.readFileSync(require("path").join(__dirname, "..", p), "utf8");
assert.strictEqual(beri("supabase/functions/_shared/pohistvo-izracun.js"), beri("js/pohistvo-izracun.js"), "kopija izračuna v supabase/ ni enaka");
console.log(`Pohištvo: ${n} kosov brez prekrivanj in čez mere.`);
