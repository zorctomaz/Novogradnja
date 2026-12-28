// Iskalnik nepozidanih zemljišč za katerokoli občino. Teče v brskalniku in bere samo javna strežnika GURS in PIS
// (brez Claude, brez našega strežnika), zato ne šteje v dnevno omejitev gradenj.
//   NGIskalnik.odpri({ kljuc, zacetno: { obcina, lega, naklonMax, povrsinaMin, cestaMax }, predlog, izberi(parcela) | null,
//                      obIskanju(pogoji), obZaprtju(), polno })
//     kljuc = projekt: ob istem ostane zadnje iskanje; predlog = občina, ki jo na zemljevidu približamo brez iskanja;
//     polno = čez celo ploščo, brez svojega gumba »Zapri« (zavihek »Iskalnik parcel«); NGIskalnik.zapri() ga umakne
// Pred iskanjem je na karti Slovenija z občinami (js/obcine-meje.json, poenostavljene meje GURS RPE); klik na občino začne iskanje.
// Imena krajev (js/kraji.json, OpenStreetMap) se na karti dodajajo s povečavo: najprej mesta, nato vasi in zaselki.
// Potek: občina (RPE) → stavbna zemljišča po OPN (PIS) → parcele in obrisi stavb po kvadratih (kataster)
//   → za najdene parcele še naklon iz plastnic in razdalja do ceste (DTM), sproti po kvadratih.
// Nepozidana = na parceli ni obrisa stavbe iz katastra; stavbna = vsaj 80 % parcele na izbrani namenski rabi
// (razpršena poselitev: vsaj 100 m²). Cesta = os ceste iz DTM, široka vsaj 3 m, brez avtocest.
(() => {
  const OSNOVA = "https://ipi.eprostor.gov.si/";
  const RPE = "wfs-si-gurs-rpe", KN = "wfs-si-gurs-kn", PA = "wfs-si-mnvp-pa";
  const KVADRAT = 2000;       // m, en klic za parcele in stavbe
  const KVADRAT_DTM = 800;    // m, en klic za plastnice in ceste
  const HKRATI = 6;           // hkratnih klicev, da javnega strežnika ne preobremenimo
  const NAJMANJ_DELEZ = 0.8;
  const NAJMANJ_RAZPRSENO = 100; // m²; pri zidanicah in razpršeni poselitvi je stavbni le manjši del parcele
  const NAJMANJ_SIRINA = 5;   // m (2·površina/obseg); ožji trakovi so poti in robovi, ne gradbene parcele
  const DOVOLJ_STAVBE = 4;    // m² obrisa na parceli; manj je netočnost risanja ob meji
  const CESTA_DO = 300;       // m, dlje razdalje do ceste ne merimo
  const SOSED_DO = 150;
  const RABE = {
    hisa: ["za hišo (stanovanjska in osrednja območja)", ["SS", "SK", "SB", "CU"]],
    zidanica: ["razpršena poselitev, tudi zidanice", ["A"]],
    pocitnice: ["počitniške hiše", ["SP"]],
    obrt: ["proizvodnja in obrt", ["IP", "IG", "IK"]],
  };
  const SMERI = ["S", "SV", "V", "JV", "J", "JZ", "Z", "SZ"];

  // ------------------------------------------------ klici
  async function json(pot, q, signal) {
    for (let i = 0; ; i++) {
      try {
        const r = await fetch(`${OSNOVA}${pot}?${new URLSearchParams(q)}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(60000)]) });
        if (!r.ok) throw new Error();
        return await r.json();
      } catch {
        signal.throwIfAborted();
        if (i === 2) throw new Error("Javni strežnik GURS/PIS trenutno ne odgovarja. Poskusite znova čez nekaj minut.");
        await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)));
      }
    }
  }
  const wfs = (s, sloj, signal, q) => json(s + "/ows", { service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: sloj, outputFormat: "application/json", srsName: "EPSG:3794", count: "20000", ...q }, signal);
  // strežnik vrne največ 20.000 zapisov; če jih je več, območje razdelimo na četrtine
  async function vObmocju(s, sloj, geom, [x0, y0, x1, y1], pogoj, lastnosti, signal) {
    const d = await wfs(s, sloj, signal, { cql_filter: `BBOX(${geom},${x0},${y0},${x1},${y1})${pogoj ? " AND " + pogoj : ""}`, propertyName: [...lastnosti, geom].join(",") });
    if (!(d.numberMatched > d.features.length)) return d.features;
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, po = new Map();
    for (const b of [[x0, y0, mx, my], [mx, y0, x1, my], [x0, my, mx, y1], [mx, my, x1, y1]])
      for (const f of await vObmocju(s, sloj, geom, b, pogoj, lastnosti, signal)) po.set(f.id, f);
    return [...po.values()];
  }
  async function dtm(sloj, [x0, y0, x1, y1], signal) {
    const w = Math.round(x1 - x0), h = Math.round(y1 - y0);
    const d = await json("wms-si-gurs-dtm/wms", { service: "WMS", version: "1.3.0", request: "GetFeatureInfo", layers: sloj, query_layers: sloj, styles: "", crs: "EPSG:3794",
      bbox: [x0, y0, x1, y1].join(","), width: w, height: h, i: w >> 1, j: h >> 1, info_format: "application/json", feature_count: "5000", buffer: Math.max(w, h) }, signal);
    return d.features || [];
  }
  async function hkrati(naloge, delo) {
    let i = 0;
    await Promise.all(Array.from({ length: HKRATI }, async () => { while (i < naloge.length) await delo(naloge[i++]); }));
  }

  // ------------------------------------------------ geometrija (EPSG:3794, m)
  const poligoni = (g) => (!g ? [] : g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : []);
  const crte = (g) => (!g ? [] : g.type === "MultiLineString" ? g.coordinates : g.type === "LineString" ? [g.coordinates] : []);
  function okvir(tocke) {
    let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
    for (const [x, y] of tocke) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; }
    return [a, b, c, d];
  }
  function vsebuje(obroci, x, y) {
    let da = false;
    for (const o of obroci) for (let i = 0, j = o.length - 1; i < o.length; j = i++)
      if ((o[i][1] > y) !== (o[j][1] > y) && x < (o[j][0] - o[i][0]) * (y - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) da = !da;
    return da;
  }
  // lik = { p: obroči, b: okvir, ...podatki }
  const lik = (p, podatki) => ({ p, b: okvir(p[0]), ...podatki });
  const vLiku = (l, x, y) => x >= l.b[0] && x <= l.b[2] && y >= l.b[1] && y <= l.b[3] && vsebuje(l.p, x, y);
  function tockaDaljica(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / l)) : 0;
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }
  const stran = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  function medDaljicama(a, b, c, d) {
    if (stran(a, b, c) * stran(a, b, d) < 0 && stran(c, d, a) * stran(c, d, b) < 0) return 0;
    return Math.min(tockaDaljica(...a, ...c, ...d), tockaDaljica(...b, ...c, ...d), tockaDaljica(...c, ...a, ...b), tockaDaljica(...d, ...a, ...b));
  }
  // prostorski indeks: celice 100 m
  class Mreza {
    constructor() { this.m = new Map(); }
    static celice([x0, y0, x1, y1], cb) { for (let i = Math.floor(x0 / 100); i <= Math.floor(x1 / 100); i++) for (let j = Math.floor(y0 / 100); j <= Math.floor(y1 / 100); j++) cb(i * 100000 + j); }
    dodaj(b, v) { Mreza.celice(b, (k) => { const s = this.m.get(k); if (s) s.push(v); else this.m.set(k, [v]); }); }
    isci([x0, y0, x1, y1], r = 0) { const s = new Set(); Mreza.celice([x0 - r, y0 - r, x1 + r, y1 + r], (k) => { for (const v of this.m.get(k) || []) s.add(v); }); return s; }
  }
  // daljica v indeksu: [a, b, odbitek] (odbitek = polovica širine ceste ali višina plastnice)
  function dodajCrto(mreza, tocke, c) {
    for (let i = 1; i < tocke.length; i++) { const a = tocke[i - 1].slice(0, 2), b = tocke[i].slice(0, 2); mreza.dodaj(okvir([a, b]), [a, b, c]); }
  }
  function razdalja(par, mreza, najvec) {
    let d = Infinity; const o = par.p[0];
    for (const r of [40, najvec]) {
      for (const [a, b, sir] of mreza.isci(par.b, r)) for (let i = 1; i < o.length && d > 0; i++) d = Math.min(d, Math.max(0, medDaljicama(o[i - 1], o[i], a, b) - sir));
      if (d <= r) return d;
    }
    return null;
  }
  // točke mreže n × n v notranjosti parcele
  function vzorec(l, n) {
    const t = [], dx = (l.b[2] - l.b[0]) / n, dy = (l.b[3] - l.b[1]) / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = l.b[0] + (i + .5) * dx, y = l.b[1] + (j + .5) * dy; if (vsebuje(l.p, x, y)) t.push([x, y]); }
    return t;
  }
  function pozidana(par, stavbe) {
    for (const s of stavbe.isci(par.b)) {
      const b = [Math.max(s.b[0], par.b[0]), Math.max(s.b[1], par.b[1]), Math.min(s.b[2], par.b[2]), Math.min(s.b[3], par.b[3])];
      if (b[0] >= b[2] || b[1] >= b[3]) continue;
      const k = Math.max(.7, Math.sqrt((b[2] - b[0]) * (b[3] - b[1])) / 40); let m2 = 0;
      for (let x = b[0] + k / 2; x < b[2]; x += k) for (let y = b[1] + k / 2; y < b[3]; y += k)
        if (vsebuje(s.p, x, y) && vsebuje(par.p, x, y) && (m2 += k * k) > DOVOLJ_STAVBE) return true;
    }
    return false;
  }
  // naklon = ravnina skozi plastnice ob parceli; če sta v bližini manj kot dve višini, pas razširimo
  function naklon(par, plastnice) {
    const [cx, cy] = par.c;
    for (const r of [15, 30, 60]) {
      const t = [], z = new Set();
      for (const [a, b, v] of plastnice.isci(par.b, r)) {
        const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3));
        for (let i = 0; i < n; i++) {
          const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
          if (vsebuje(par.p, x, y) || par.p[0].some((q, k, o) => k && tockaDaljica(x, y, ...o[k - 1], ...q) <= r)) { t.push([x - cx, y - cy, v]); z.add(v); }
        }
      }
      if (z.size < 2) continue;
      let sx = 0, sy = 0, sz = 0; for (const q of t) { sx += q[0]; sy += q[1]; sz += q[2]; }
      const n = t.length; sx /= n; sy /= n; sz /= n;
      let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0;
      for (const q of t) { const x = q[0] - sx, y = q[1] - sy, v = q[2] - sz; xx += x * x; xy += x * y; yy += y * y; xz += x * v; yz += y * v; }
      const det = xx * yy - xy * xy;
      if (det < 1e-6 * (xx + yy) ** 2) continue;
      const A = (xz * yy - yz * xy) / det, B = (yz * xx - xz * xy) / det, sl = Math.round(Math.hypot(A, B) * 1000) / 10;
      const az = (Math.atan2(-A, -B) * 180 / Math.PI + 360) % 360;
      return { sl, asp: sl < 5 ? null : SMERI[Math.floor(((az + 22.5) % 360) / 45)], z: Math.round(sz - A * sx - B * sy) };
    }
    return { sl: null, asp: null, z: null, ravno: true };   // v 60 m okolici je manj kot 5 m višinske razlike
  }

  // ------------------------------------------------ občine in naselja
  let obcineP = null;
  const naseljaP = {};
  const zapomni = (p, pozabi) => { p.catch(pozabi); return p; };
  const vedno = new AbortController().signal;
  const obcine = () => obcineP || (obcineP = zapomni(wfs(RPE, "SI.GURS.RPE:OBCINE", vedno, { propertyName: "EID_OBCINA,NAZIV" })
    .then((d) => d.features.map((f) => ({ id: f.properties.EID_OBCINA, naziv: f.properties.NAZIV })).sort((a, b) => a.naziv.localeCompare(b.naziv, "sl"))), () => { obcineP = null; }));
  const naselja = (id) => naseljaP[id] || (naseljaP[id] = zapomni(wfs(RPE, "SI.GURS.RPE:NASELJA", vedno, { cql_filter: `EID_OBCINA='${id}'`, propertyName: "EID_NASELJE,NAZIV,GEOM" })
    .then((d) => d.features.map((f) => ({ id: f.properties.EID_NASELJE, naziv: f.properties.NAZIV, liki: poligoni(f.geometry).map((p) => lik(p)) })).sort((a, b) => a.naziv.localeCompare(b.naziv, "sl"))), () => { delete naseljaP[id]; }));
  let koP = null;
  const kataster = () => koP || (koP = zapomni(wfs(KN, "SI.GURS.KN:KATASTRSKE_OBCINE", vedno, { propertyName: "KO_ID,NAZIV" })
    .then((d) => new Map(d.features.map((f) => [f.properties.KO_ID, f.properties.NAZIV]))), () => { koP = null; }));
  const lepo = (s) => String(s || "").toLowerCase().replace(/(^|[\s\-/(])(\p{L})/gu, (_, a, b) => a + b.toUpperCase());

  // ------------------------------------------------ iskanje
  // o: { obcina, naselje, raba, povrsinaMin, povrsinaMax }; ob: { podlaga(liki), stavbe(liki), najdene(parcele), dopolnjene(parcele), potek(besedilo) }
  async function isci(o, ob, signal) {
    ob.potek("Berem občino in namensko rabo …");
    const [vsa, imenaKo] = await Promise.all([naselja(o.obcina), kataster().catch(() => new Map())]);
    const izbrana = o.naselje ? vsa.filter((n) => n.id === o.naselje) : vsa;
    const obmocje = izbrana.flatMap((n) => n.liki.map((l) => ({ ...l, naziv: n.naziv })));
    if (!obmocje.length) throw new Error("Za to občino ni podatkov o naseljih.");
    const b = okvir(obmocje.flatMap((l) => [[l.b[0], l.b[1]], [l.b[2], l.b[3]]]));
    const oznake = RABE[o.raba][1];
    const nrp = await vObmocju(PA, "SI.MNVP.PA:NRP_OPN", "GEOM", b, `(NRP_OZN IN (${oznake.map((x) => `'${x}'`).join(",")}) OR NRP_OZN LIKE 'PC%')`, ["NRP_OZN", "NRP_DOZN", "NRP_OPIS", "EUP_OZN", "OPPN_P"], signal);
    signal.throwIfAborted();
    const naselje = (x, y) => obmocje.find((l) => vLiku(l, x, y));
    const stavbna = new Mreza(), celice = new Set(), pod = { stavbna: [], ceste: [] };
    for (const f of nrp) {
      const p = f.properties, cesta = String(p.NRP_OZN).startsWith("PC");
      for (const g of poligoni(f.geometry)) {
        const l = lik(g, { raba: `${p.NRP_OZN}${String(p.NRP_DOZN || "").trim()}`, opis: String(p.NRP_OPIS || "").trim(), eup: String(p.EUP_OZN || "").trim(), oppn: p.OPPN_P === "DA" });
        (cesta ? pod.ceste : pod.stavbna).push(l);
        if (cesta) continue;
        stavbna.dodaj(l.b, l);
        for (let i = Math.floor(l.b[0] / KVADRAT); i <= Math.floor(l.b[2] / KVADRAT); i++) for (let j = Math.floor(l.b[1] / KVADRAT); j <= Math.floor(l.b[3] / KVADRAT); j++) celice.add(`${i},${j}`);
      }
    }
    ob.podlaga({ obmocje, okvir: b, ...pod });
    if (!pod.stavbna.length) throw new Error("V javni evidenci PIS na tem območju ni zemljišč z izbrano namensko rabo. Občina morda še nima objavljenega OPN ali pa izberite drugo namensko rabo.");

    // 1. parcele brez stavb
    const vse = [], kv = [...celice].map((k) => k.split(",").map(Number)).map(([i, j]) => [i * KVADRAT, j * KVADRAT, (i + 1) * KVADRAT, (j + 1) * KVADRAT])
      .filter((q) => q[2] > b[0] && q[0] < b[2] && q[3] > b[1] && q[1] < b[3]);
    let koncani = 0;
    ob.potek(`Pregledujem parcele: 0 od ${kv.length} območij`);
    await hkrati(kv, async (q) => {
      const sirse = [q[0] - 300, q[1] - 300, q[2] + 300, q[3] + 300];
      const [par, stv] = await Promise.all([
        vObmocju(KN, "SI.GURS.KN:OSNOVNI_PARCELE", "GEOM", q, `POVRSINA>=${o.povrsinaMin} AND POVRSINA<=${o.povrsinaMax} AND E_CEN>=${q[0]} AND E_CEN<${q[2]} AND N_CEN>=${q[1]} AND N_CEN<${q[3]}`, ["KO_ID", "ST_PARCELE", "POVRSINA"], signal),
        vObmocju(KN, "SI.GURS.KN:STAVBE_OBRIS", "OBRIS_GEOM", sirse, "", [], signal)]);
      signal.throwIfAborted();
      const stavbe = new Mreza(), zidovi = new Mreza(), obrisi = [], najdene = [];
      for (const f of stv) for (const g of poligoni(f.geometry)) { const l = lik(g); obrisi.push(l); stavbe.dodaj(l.b, l); dodajCrto(zidovi, g[0], 0); }
      let zadnjic = performance.now();
      for (const f of par) {
        if (performance.now() - zadnjic > 40) { await new Promise((ok) => setTimeout(ok)); signal.throwIfAborted(); zadnjic = performance.now(); }
        const g = poligoni(f.geometry)[0]; if (!g) continue;
        const l = lik(g), blizu = [...stavbna.isci(l.b)]; if (!blizu.length) continue;
        const delez = (t) => t.filter(([x, y]) => blizu.some((s) => vLiku(s, x, y))).length / (t.length || 1);
        const a = f.properties.POVRSINA, razprseno = o.raba === "zidanica";
        if (!razprseno && delez(vzorec(l, 6)) < .5) continue;
        const t = vzorec(l, razprseno ? 24 : 16), d = delez(t);
        if (d < NAJMANJ_DELEZ && !(razprseno && d * a >= NAJMANJ_RAZPRSENO)) continue;
        const obseg = g[0].reduce((v, q2, i, r) => (i ? v + Math.hypot(q2[0] - r[i - 1][0], q2[1] - r[i - 1][1]) : 0), 0);
        if (2 * a / obseg < NAJMANJ_SIRINA || pozidana(l, stavbe)) continue;
        const c = t.reduce((v, q2) => [v[0] + q2[0] / t.length, v[1] + q2[1] / t.length], [0, 0]);
        const n = naselje(...c) || t.map((q2) => naselje(...q2)).find(Boolean); if (!n) continue;
        const stej = new Map(); for (const [x, y] of t) { const s = blizu.find((s2) => vLiku(s2, x, y)); if (s) stej.set(s, (stej.get(s) || 0) + 1); }
        const s = [...stej].sort((x, y) => y[1] - x[1])[0][0], ko = f.properties.KO_ID, dB = razdalja(l, zidovi, SOSED_DO);
        najdene.push({ ...l, id: `${ko}-${f.properties.ST_PARCELE}`, ko, koIme: lepo(imenaKo.get(ko)), st: f.properties.ST_PARCELE, a, c, naselje: n.naziv, raba: s.raba, opis: s.opis, eup: s.eup, oppn: s.oppn, m2: d < .95 ? Math.round(d * a / 10) * 10 : a, dB, caka: true });
      }
      vse.push(...najdene); koncani++;
      ob.stavbe(obrisi); ob.najdene(najdene);
      ob.potek(`Pregledujem parcele: ${koncani} od ${kv.length} območij`);
    });

    // evidenca PIS ne vsebuje OPN vseh občin; zadetki v okvirju so lahko le iz sosednje
    if (!vse.length && !pod.stavbna.some((l) => vzorec(l, 5).some((t) => naselje(...t))))
      throw new Error("V javni evidenci PIS na tem območju ni zemljišč z izbrano namensko rabo. Občina morda še nima objavljenega OPN ali pa izberite drugo namensko rabo.");

    // 2. naklon in cesta za najdene
    const skupine = new Map();
    for (const c of vse) { const k = `${Math.floor(c.c[0] / KVADRAT_DTM)},${Math.floor(c.c[1] / KVADRAT_DTM)}`; skupine.set(k, [...(skupine.get(k) || []), c]); }
    let gotovih = 0, brez = 0;
    ob.potek(`Računam naklon in dostop: 0 od ${vse.length} parcel`);
    await hkrati([...skupine.values()].sort((x, y) => y.length - x.length), async (sk) => {
      const m = okvir(sk.flatMap((c) => [[c.b[0], c.b[1]], [c.b[2], c.b[3]]])), q = [m[0] - 70, m[1] - 70, m[2] + 70, m[3] + 70].map(Math.round);
      try {
        const [pl, ce] = await Promise.all([dtm("SI.GURS.DTM:EL_PLASTNICE_L", q, signal), dtm("SI.GURS.DTM:TN_CESTE_L", [q[0] - 230, q[1] - 230, q[2] + 230, q[3] + 230], signal)]);
        const plastnice = new Mreza(), osi = new Mreza();
        for (const f of pl) for (const l of crte(f.geometry)) dodajCrto(plastnice, l, f.properties.Z_PLAS);
        for (const f of ce) { const sir = +f.properties.SIRCES || 0; if (sir >= 3 && !/^(AC|HC)/.test(f.properties.KAT_CES || "")) for (const l of crte(f.geometry)) dodajCrto(osi, l, Math.min(20, sir) / 2); }
        for (const c of sk) {
          const d = razdalja(c, osi, CESTA_DO);  // do 3 m je bankina: parcela je ob cesti
          Object.assign(c, naklon(c, plastnice), { dR: d === null ? null : d <= 3 ? 0 : Math.round(d), caka: false });
        }
      } catch (e) { signal.throwIfAborted(); brez += sk.length; for (const c of sk) Object.assign(c, { caka: false, neznano: true }); }
      gotovih += sk.length;
      ob.dopolnjene(sk); ob.potek(`Računam naklon in dostop: ${gotovih} od ${vse.length} parcel`);
    });
    ob.potek(brez ? `Končano. Pri ${brez} parcelah naklona in dostopa ni bilo mogoče preveriti.` : "Končano.");
    return vse;
  }

  // ------------------------------------------------ okno
  const slog = `
  .isk-d{width:min(1200px,96vw);max-width:none;max-height:94vh;border:0;border-radius:18px;padding:0;background:var(--card);color:var(--ink)}
  .isk-d::backdrop{background:rgba(0,0,0,.5)}
  .isk-hd{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:16px 18px 0}.isk-hd h2{margin:0;font-size:20px}
  .isk-f{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px 12px;padding:14px 18px 0;align-items:end}
  .isk-f label{display:grid;gap:2px;font-size:13.5px;color:var(--mut);min-width:0}
  .isk-f input:not([type=checkbox]),.isk-f select{font:500 15px Inter,sans-serif;width:100%;min-height:40px;border-radius:10px;border:1px solid var(--line);background:var(--bg);color:var(--ink);padding:0 10px;box-sizing:border-box}
  .isk-f .ck{display:flex;gap:8px;align-items:center;min-height:40px}
  .isk-p{padding:10px 18px 0;margin:0;min-height:1.5em}.isk-p.err{color:var(--err)}
  .isk-g{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:16px;padding:12px 18px 18px}
  .isk-map{position:relative;background:light-dark(#f8f0e2,#1a120d);border-radius:14px;overflow:hidden;height:min(56vh,560px)}
  .isk-map canvas{display:block;width:100%;height:100%;touch-action:none;cursor:grab}
  .isk-zb{position:absolute;right:10px;top:10px;display:grid;gap:6px}
  .isk-zb button{width:40px;height:40px;border-radius:10px;border:0;background:rgba(74,47,34,.88);color:#fff;font:700 18px Inter,sans-serif;cursor:pointer}
  .isk-r{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:0 0 8px;flex-wrap:wrap}
  .isk-l{list-style:none;margin:0;padding:0;display:grid;gap:8px;max-height:min(50vh,510px);overflow:auto}
  .isk-l li{background:var(--soft);border:2px solid transparent;border-radius:12px;display:grid}
  .isk-l li.sel{border-color:#4a7fd4}
  .isk-l .pc{text-align:left;background:none;border:0;padding:10px 12px;cursor:pointer;color:var(--ink);font:inherit;display:grid;gap:3px}
  .isk-l .pc b{display:flex;justify-content:space-between;gap:8px}
  .isk-l small{color:var(--mut);font-size:13px}
  .isk-l .iz{margin:0 12px 12px;justify-self:start}
  .isk-vec{display:none}.isk-napis{position:absolute;left:10px;top:10px;padding:6px 12px;border-radius:10px;background:rgba(74,47,34,.88);color:#fff;font:600 14px Inter,sans-serif;pointer-events:none}
  .isk-polno{position:fixed;inset:0;overflow:auto;box-sizing:border-box;width:100%;height:100%;max-height:none;margin:0;border-radius:0}
  .isk-polno .isk-hd{display:none}
  @media(min-width:761px){.isk-polno[open]{display:flex;flex-direction:column}.isk-polno .isk-g{flex:1;min-height:0;grid-template-rows:minmax(0,1fr) auto}.isk-polno .isk-g>div:first-child{display:contents}
    .isk-polno .isk-map{height:auto}.isk-polno .isk-v{grid-row:2;grid-column:1/-1;margin:0!important}.isk-polno .isk-s{display:flex;flex-direction:column;min-height:0}.isk-polno .isk-l{max-height:none;align-content:start}}
  @media(max-width:760px){.isk-vec{display:block}.isk-f:not(.vec) .dr{display:none!important}.isk-polno .isk-map{height:45vh}.isk-g{grid-template-columns:minmax(0,1fr)}.isk-g>div:first-child{display:contents}.isk-map{height:min(260px,38vh);position:sticky;top:0;z-index:1}.isk-v{order:9}.isk-l{max-height:none}.isk-f{grid-template-columns:1fr 1fr}}`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const st = (n) => n.toLocaleString("sl-SI");
  let D = null, $, S = null, izberi = null, prekini = null, V = null, narisi = () => {};

  function ustvari() {
    const s = document.createElement("style"); s.textContent = slog; document.head.append(s);
    D = document.createElement("dialog"); D.className = "isk-d"; D.setAttribute("aria-labelledby", "hIsk");
    D.innerHTML = `<div class="isk-hd"><h2 id="hIsk">Išči nepozidana zemljišča</h2><button class="btn g sm" type="button" data-e="zapri">Zapri</button></div>
      <form class="isk-f" data-e="obrazec" novalidate>
        <label>Občina<select data-e="obcina" required><option value="">nalagam …</option></select></label>
        <label>Naselje<select data-e="naselje"><option value="">vsa naselja</option></select></label>
        <label>Namenska raba<select data-e="raba">${Object.entries(RABE).map(([k, [n]]) => `<option value="${k}">${n}</option>`).join("")}</select></label>
        <label class="dr">Najmanj m²<input type="number" data-e="aMin" min="50" max="100000" step="50" value="400" inputmode="numeric"></label>
        <label class="dr">Največ m²<input type="number" data-e="aMax" min="100" max="100000" step="50" value="3000" inputmode="numeric"></label>
        <button class="btn p" type="submit" data-e="isci">Išči</button>
        <button class="btn g isk-vec" type="button" data-e="vec" aria-expanded="false">Več pogojev</button>
        <label class="dr">Lega<select data-e="lega"><option value="">vseeno</option><option value="sonce">prisojna (J, JV, JZ)</option><option value="ravno">ravnina</option></select></label>
        <label class="dr">Največji naklon %<input type="number" data-e="slMax" min="0" max="100" step="1" inputmode="numeric" placeholder="vseeno"></label>
        <label class="dr">Največ do ceste m<input type="number" data-e="rMax" min="0" max="${CESTA_DO}" step="5" inputmode="numeric" placeholder="vseeno"></label>
        <label class="dr">Razvrsti po<select data-e="red"><option value="p">primernosti</option><option value="a">velikosti</option><option value="sl">naklonu</option><option value="r">razdalji do ceste</option></select></label>
        <label class="ck dr"><input type="checkbox" data-e="oppn"> brez obveznega OPPN</label>
      </form>
      <p class="isk-p small" data-e="potek" role="status"></p>
      <div class="isk-g">
        <div><div class="isk-map"><canvas data-e="karta" role="img" aria-label="Karta z nepozidanimi zemljišči"></canvas>
          <div class="isk-zb"><button type="button" data-z="2" aria-label="Približaj">+</button><button type="button" data-z=".5" aria-label="Oddalji">−</button><button type="button" data-z="0" aria-label="Pokaži vse" style="font-size:12px">vse</button><button type="button" data-z="slo" aria-label="Vsa Slovenija, izbira druge občine" title="Druga občina" style="font-size:12px">SLO</button></div><span class="isk-napis" data-e="napis" hidden></span></div>
          <p class="mut small isk-v" style="margin-top:8px">Viri: kataster in teren GURS, namenska raba PIS, imena krajev © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>. »Nepozidano« pomeni, da na parceli ni stavbe v katastru; vsaj 80 % parcele je na izbrani namenski rabi (pri razpršeni poselitvi vsaj 100 m²). Ozkih trakov (poti) ne pokažemo. Naklon je ocena iz plastnic. Ali je parcela naprodaj, iz javnih evidenc ni razvidno.</p></div>
        <div class="isk-s"><p class="isk-r"><span><b data-e="n">–</b> <span class="mut">ustreznih parcel</span></span><button class="btn g sm" type="button" data-e="csv" disabled>Prenesi seznam (CSV)</button></p><ul class="isk-l" data-e="seznam"></ul></div>
      </div>`;
    document.body.append(D);
    $ = Object.fromEntries([...D.querySelectorAll("[data-e]")].map((e) => [e.dataset.e, e]));
    $.zapri.addEventListener("click", () => D.close());
    $.obrazec.addEventListener("submit", (e) => { e.preventDefault(); zacni(); });
    $.obcina.addEventListener("change", () => { napolniNaselja(); if (!S) pokaziVse(); });
    $.vec.addEventListener("click", () => $.vec.setAttribute("aria-expanded", String($.obrazec.classList.toggle("vec"))));
    ["lega", "slMax", "rMax", "red", "oppn"].forEach((k) => $[k].addEventListener("input", izrisi));
    $.csv.addEventListener("click", csv);
    $.seznam.addEventListener("click", (e) => {
      const li = e.target.closest("li[data-id]"); if (!li) return;
      const c = S.parcele.find((x) => x.id === li.dataset.id);
      if (e.target.closest(".iz")) { D.close(); izberi({ ko: `${c.ko} ${c.koIme}`.trim(), st: c.st, obcina: S.obcina }); } else oznaci(c, true);
    });
    pripraviKarto();
  }

  async function napolniNaselja() {
    const id = $.obcina.value;
    $.naselje.innerHTML = '<option value="">vsa naselja</option>';
    if (!id) return;
    try { const n = await naselja(id); if ($.obcina.value === id) $.naselje.insertAdjacentHTML("beforeend", n.map((x) => `<option value="${esc(x.id)}">${esc(x.naziv)}</option>`).join("")); }
    catch { /* iskanje po celi občini deluje tudi brez seznama; napako pokaže iskanje */ }
  }
  function potek(t, napaka) { $.potek.textContent = t; $.potek.classList.toggle("err", !!napaka); }

  // prekine iskanje in pokaže vso Slovenijo
  function naSlovenijo() {
    if (prekini) prekini.abort();
    prekini = null; $.isci.dataset.tece = ""; $.isci.textContent = "Išči"; S = null;
    $.obcina.value = ""; $.naselje.innerHTML = '<option value="">vsa naselja</option>';
    potek(NAMIG); izrisi(); pokaziVse();
  }

  async function zacni() {
    if (prekini) { prekini.abort(); if ($.isci.dataset.tece) { $.isci.dataset.tece = ""; $.isci.textContent = "Išči"; prekini = null; return potek("Iskanje je ustavljeno."); } }
    if (!$.obcina.value) { potek("Izberite občino.", true); return $.obcina.focus(); }
    const aMin = Math.max(50, +$.aMin.value || 400), aMax = Math.min(100000, +$.aMax.value || 3000);
    if (aMin > aMax) return potek("Najmanjša površina je večja od največje.", true);
    const p = prekini = new AbortController();
    obIskanju({ obcina: $.obcina.selectedOptions[0].textContent, lega: { sonce: "prisojna (J, JV, JZ)", ravno: "ravnina" }[$.lega.value] || "", naklonMax: $.slMax.value, povrsinaMin: aMin, cestaMax: $.rMax.value });
    S = { obcina: $.obcina.selectedOptions[0].textContent, parcele: [], podlaga: null, stavbe: [], sel: null };
    $.isci.dataset.tece = "1"; $.isci.textContent = "Ustavi"; izrisi(); pokaziVse();
    const moje = (f) => (...a) => { if (prekini === p) f(...a); };
    try {
      await isci({ obcina: $.obcina.value, naselje: $.naselje.value, raba: $.raba.value, povrsinaMin: aMin, povrsinaMax: aMax }, {
        potek: moje(potek),
        podlaga: moje((l) => { S.podlaga = { okvir: l.okvir, obmocje: pot(l.obmocje, l.okvir), stavbna: pot(l.stavbna, l.okvir), ceste: pot(l.ceste, l.okvir) }; pokaziVse(); }),
        stavbe: moje((l) => { S.stavbe.push(pot(l, S.podlaga.okvir)); }),
        najdene: moje((l) => { for (const c of l) c.pot = pot([c], S.podlaga.okvir); S.parcele.push(...l); izrisi(); }),
        dopolnjene: moje(izrisi),
      }, p.signal);
    } catch (e) { p.abort(); if (prekini === p) potek(e.message, true); }  // ustavi tudi preostale hkratne klice
    if (prekini === p) { prekini = null; $.isci.dataset.tece = ""; $.isci.textContent = "Išči"; izrisi(); }
  }

  // ------------------------------------------------ seznam
  const SONCE = ["J", "JV", "JZ"];
  function ustreza(c) {
    if ($.oppn.checked && c.oppn) return false;
    if (c.caka) return true;  // naklon in cesta še prihajata
    if (c.neznano) return !$.lega.value && $.slMax.value === "" && $.rMax.value === "";
    if ($.lega.value === "sonce" && !SONCE.includes(c.asp)) return false;
    if ($.lega.value === "ravno" && c.asp) return false;
    if ($.slMax.value !== "" && (c.sl || 0) > +$.slMax.value) return false;
    return $.rMax.value === "" || (c.dR !== null && c.dR <= +$.rMax.value);
  }
  const ocena = (c) => (c.caka || c.neznano ? 1000 : 0) + (c.sl || 0) * 2 + (c.dR ?? CESTA_DO) * .25 + (c.dB ?? SOSED_DO) * .05 + (SONCE.includes(c.asp) ? -8 : c.asp ? 0 : -4) + (c.oppn ? 15 : 0);
  const RED = { p: (a, b) => ocena(a) - ocena(b), a: (a, b) => b.a - a.a, sl: (a, b) => (a.caka || a.neznano ? 999 : a.sl || 0) - (b.caka || b.neznano ? 999 : b.sl || 0), r: (a, b) => (a.dR ?? 999) - (b.dR ?? 999) };
  const ustrezne = () => (S ? S.parcele.filter(ustreza).sort(RED[$.red.value]) : []);
  const opisNaklona = (c) => (c.asp ? `naklon ${String(c.sl).replace(".", ",")} %, lega ${c.asp}` : "ravno (pod 5 %)");
  function opisTerena(c) {
    if (c.caka) return "naklon in dostop računam …";
    if (c.neznano) return "naklon in dostop nista preverjena";
    return `${opisNaklona(c)} · ${c.dR === null ? `več kot ${CESTA_DO} m do ceste` : c.dR ? c.dR + " m do ceste" : "ob cesti"}`;
  }
  function izrisi() {
    const L = ustrezne();
    if (S) S.vidne = L;
    $.n.textContent = S ? st(L.length) : "–"; $.csv.disabled = !L.length;
    const prvi = L.slice(0, 60);
    if (S && S.sel && L.includes(S.sel) && !prvi.includes(S.sel)) prvi.unshift(S.sel);
    const y = [$.seznam.scrollTop, D.scrollTop];  // zamenjava seznama bi sicer premaknila pogled
    $.seznam.innerHTML = prvi.map((c) => `<li data-id="${esc(c.id)}" class="${S.sel === c ? "sel" : ""}"><button type="button" class="pc" aria-pressed="${S.sel === c}"><b><span>${esc(c.ko)} ${esc(c.koIme)}, parc. ${esc(c.st)}</span><span>${st(c.a)} m²</span></b><small>${esc(c.naselje)} · ${esc(opisTerena(c))}${c.oppn ? " · potreben OPPN" : ""}</small><small>${esc(c.raba)}${c.opis ? " " + esc(c.opis.toLowerCase()) : ""}${c.m2 < c.a ? ` · stavbno ≈ ${st(c.m2)} m²` : ""}${c.dB === null ? "" : c.dB < 3 ? " · tik ob stavbi" : ` · ${Math.round(c.dB)} m do stavbe`}</small></button>${izberi && S.sel === c ? '<button type="button" class="btn p sm iz">Izberi to parcelo</button>' : ""}</li>`).join("")
      + (L.length > prvi.length ? `<li class="mut small" style="padding:10px 12px">Še ${st(L.length - prvi.length)}. Zožite iskanje, tapnite na karti ali prenesite celoten seznam.</li>` : "")
      + (!S ? '<li class="mut small" style="padding:10px 12px">Tu bo seznam parcel. Kliknite občino na zemljevidu ali jo izberite zgoraj.</li>' : "")
      + (S && S.podlaga && !L.length && !prekini ? '<li class="mut small" style="padding:10px 12px">Nobena parcela ne ustreza. Omilite pogoje.</li>' : "");
    [$.seznam.scrollTop, D.scrollTop] = y;
    narisi();
  }
  function oznaci(c, priblizaj) {
    S.sel = c; const y = $.seznam.scrollTop; izrisi();
    if (priblizaj) { $.seznam.scrollTop = y; const m = Math.max(c.b[2] - c.b[0], c.b[3] - c.b[1], 40) * 5; V = { x: c.c[0], y: c.c[1], k: Math.min($.karta.clientWidth, $.karta.clientHeight) / m }; narisi(); }
    else { const li = $.seznam.querySelector("li.sel"); if (li) li.scrollIntoView({ block: "nearest" }); }
  }
  function csv() {
    const v = [["Katastrska občina", "Številka parcele", "Občina", "Naselje", "Površina m2", "Stavbni del m2", "Namenska raba", "EUP", "OPPN", "Naklon %", "Lega", "Do ceste m", "Do stavbe m", "Nadmorska višina m"],
      ...ustrezne().map((c) => [`${c.ko} ${c.koIme}`, c.st, S.obcina, c.naselje, c.a, c.m2, c.raba, c.eup, c.oppn ? "da" : "", c.caka || c.neznano ? "" : c.asp ? String(c.sl).replace(".", ",") : "pod 5", c.asp || "", c.dR ?? "", c.dB === null ? "" : Math.round(c.dB), c.z ?? ""])];
    // številko, kot je 861/1, bi Excel spremenil v datum, zato gre kot formula z besedilom
    const t = "\ufeff" + v.map((r, i) => r.map((x, j) => (i && j === 1 ? `"=""${x}"""` : `"${String(x).replace(/"/g, '""')}"`)).join(";")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([t], { type: "text/csv;charset=utf-8" }));
    a.download = `nepozidana-zemljisca-${S.obcina.toLowerCase().replace(/[^\p{L}\d]+/gu, "-")}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  // ------------------------------------------------ karta (V = središče v EPSG:3794 in merilo px/m)
  // poti so v m od zgornjega levega kota območja, da številke ostanejo majhne
  function pot(liki, o) {
    const p = new Path2D();
    for (const l of liki) for (const r of l.p) { r.forEach(([x, y], i) => (i ? p.lineTo(x - o[0], o[3] - y) : p.moveTo(x - o[0], o[3] - y))); p.closePath(); }
    return p;
  }
  let SLO = null;  // { okvir, obcine: [{ naziv, l: liki, pot, b, c }] }
  async function naloziSlovenijo() {
    if (SLO) return;
    const d = await (await fetch("js/obcine-meje.json?v=20261225a")).json(), vse = [];
    const obc = d.map(([, naziv, p]) => {
      const l = p.map((g) => lik(g.map((r) => { const t = []; for (let i = 0; i < r.length; i += 2) t.push([r[i] * 10, r[i + 1] * 10]); return t; })));
      const v = l.reduce((x, y) => ((y.b[2] - y.b[0]) * (y.b[3] - y.b[1]) > (x.b[2] - x.b[0]) * (x.b[3] - x.b[1]) ? y : x)), t = vzorec(v, 12);
      const c = t.reduce((s, q) => [s[0] + q[0] / t.length, s[1] + q[1] / t.length], [0, 0]);
      const b = okvir(l.flatMap((q) => [[q.b[0], q.b[1]], [q.b[2], q.b[3]]])); vse.push([b[0], b[1]], [b[2], b[3]]);
      return { naziv, l, b, c };
    });
    const o = okvir(vse); for (const x of obc) x.pot = pot(x.l, o);
    SLO = { okvir: o, obcine: obc, nad: null };
  }
  let KRAJI = [];  // [ime, x, y, red] po pomembnosti (js/kraji.json, src/kraji.py)
  let krajiP = null;
  const naloziKraje = () => krajiP || (krajiP = fetch("js/kraji.json?v=20261228a").then((r) => { if (!r.ok) throw new Error(); return r.json(); })
    .then((d) => { KRAJI = d.map(([ime, x, y, red]) => [ime, x * 10, y * 10, red]); narisi(); }).catch(() => { krajiP = null; }));  // brez imen karta deluje naprej
  const izbranaObcina = () => SLO && $.obcina.value && SLO.obcine.find((x) => x.naziv === $.obcina.selectedOptions[0].textContent);
  const okvirKarte = () => (S && S.podlaga ? S.podlaga.okvir : SLO && SLO.okvir);
  function pokaziVse() {
    const o = (!S || !S.podlaga) && izbranaObcina() ? izbranaObcina().b : okvirKarte(); if (!o || !$.karta.clientWidth) return;
    V = { x: (o[0] + o[2]) / 2, y: (o[1] + o[3]) / 2, k: .94 * Math.min($.karta.clientWidth / (o[2] - o[0]), $.karta.clientHeight / (o[3] - o[1])) }; narisi();
  }
  function pripraviKarto() {
    const k = $.karta, g = k.getContext("2d");
    const barva = (c) => { k.style.color = c; return getComputedStyle(k).color; };
    let caka = false;
    narisi = () => { if (!caka) { caka = true; requestAnimationFrame(() => { caka = false; risi(); }); } };
    function risi() {
      const w = k.clientWidth, h = k.clientHeight, r = devicePixelRatio || 1;
      if (k.width !== Math.round(w * r) || k.height !== Math.round(h * r)) { k.width = Math.round(w * r); k.height = Math.round(h * r); }
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, k.width, k.height);
      if (!okvirKarte() || !V || !w) return;
      if (!S || !S.podlaga) return risiSlovenijo(w, h, r);
      const o = S.podlaga.okvir, m = V.k * r;
      const naSvet = () => g.setTransform(m, 0, 0, m, k.width / 2 - (V.x - o[0]) * m, k.height / 2 - (o[3] - V.y) * m);
      naSvet();
      g.fillStyle = barva("light-dark(#f1e4cf,#241911)"); g.fill(S.podlaga.obmocje, "evenodd");
      g.strokeStyle = barva("light-dark(#cfb48c,#5e4a3b)"); g.lineWidth = 1 / V.k; g.stroke(S.podlaga.obmocje);
      g.fillStyle = barva("light-dark(#f3c9a8,#4a3026)"); g.fill(S.podlaga.stavbna, "evenodd");
      g.fillStyle = barva("light-dark(#b9a78f,#6b5646)"); g.fill(S.podlaga.ceste, "evenodd");
      if (V.k > .12) { g.fillStyle = barva("light-dark(#8a7260,#a48d7a)"); for (const p of S.stavbe) g.fill(p); }
      const opeka = barva("#b35234"), modra = "#4a7fd4";
      if (V.k > .12) for (const c of S.vidne || []) { g.fillStyle = c === S.sel ? modra : opeka; g.fill(c.pot, "evenodd"); g.strokeStyle = "#fff"; g.lineWidth = 1 / V.k; g.stroke(c.pot); }
      g.setTransform(r, 0, 0, r, 0, 0);
      const naEkran = (c) => [w / 2 + (c.c[0] - V.x) * V.k, h / 2 - (c.c[1] - V.y) * V.k];
      if (V.k <= .12) { g.fillStyle = opeka; for (const c of S.vidne || []) { const [x, y] = naEkran(c); g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); } }
      risiKraje(w, h, [], new Set());
      if (S.sel) { const [x, y] = naEkran(S.sel); g.strokeStyle = modra; g.lineWidth = 3; g.beginPath(); g.arc(x, y, V.k > .12 ? 26 : 9, 0, 7); g.stroke(); }
    }
    // imena krajev: pomembnejši prvi, napisi se ne prekrivajo; zasedeno = že porabljeni okvirji [x0, y0, x1, y1], imena = že na karti; oba dopolni
    const KRAJ_OD = [0, .003, .012, .03, .07];  // px/m, od katere povečave je viden kraj reda 0–4
    const KRAJ_PISAVA = ["700 14px", "600 13px", "500 12.5px", "500 12px", "400 11.5px"].map((p) => p + " Inter,sans-serif");
    const sirine = new Map();
    const prosto = (o, zasedeno) => !zasedeno.some((q) => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]);
    function risiKraje(w, h, zasedeno, imena, doReda = 4) {
      const napis = barva("light-dark(#33221a,#f6ead7)"), rob = barva("light-dark(rgba(255,250,240,.9),rgba(26,18,13,.9))");
      g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.lineWidth = 3; g.strokeStyle = rob; g.fillStyle = napis;
      const novi = [];  // ista imena različnih krajev (Gradišče, Dobrava) smejo biti na karti hkrati
      for (const kraj of KRAJI) {
        const [ime, x, y, red] = kraj;
        if (red > doReda || V.k < KRAJ_OD[red]) break;
        const X = w / 2 + (x - V.x) * V.k, Y = h / 2 - (y - V.y) * V.k;
        if (X < 0 || Y < 0 || X > w || Y > h || imena.has(ime)) continue;
        g.font = KRAJ_PISAVA[red];
        let s = sirine.get(kraj); if (!s) sirine.set(kraj, s = g.measureText(ime).width / 2 + 4);
        const o = [X - s, Y - 20, X + s, Y + 4];
        if (!prosto(o, zasedeno)) continue;
        zasedeno.push(o); novi.push(ime);
        g.beginPath(); g.arc(X, Y, red < 2 ? 3 : 2, 0, 7); g.stroke(); g.fill();
        g.strokeText(ime, X, Y - 11); g.fillText(ime, X, Y - 11);
      }
      for (const ime of novi) imena.add(ime);
    }
    function risiSlovenijo(w, h, r) {
      const o = SLO.okvir, m = V.k * r, iz = izbranaObcina();
      g.setTransform(m, 0, 0, m, k.width / 2 - (V.x - o[0]) * m, k.height / 2 - (o[3] - V.y) * m);
      const polje = barva("light-dark(#f1dfc4,#2c1f16)"), nad = barva("light-dark(#f3c9a8,#4a3026)"), crta = barva("light-dark(#b9986c,#7a6250)"), opeka = barva("#b35234");
      g.lineWidth = 1 / V.k; g.strokeStyle = crta;
      for (const x of SLO.obcine) { g.fillStyle = x === iz ? opeka : x === SLO.nad ? nad : polje; g.fill(x.pot, "evenodd"); g.stroke(x.pot); }
      g.setTransform(r, 0, 0, r, 0, 0);
      const napis = barva("light-dark(#4a2f22,#f1e4cf)"), zasedeno = [], imena = new Set(), blizu = V.k >= .02;
      // od daleč: največja mesta, občine, drugi kraji; od blizu kraji pred občinami, občina z istim imenom je ločen napis
      risiKraje(w, h, zasedeno, imena, blizu ? 4 : 0);
      g.font = "600 12px Inter,sans-serif"; g.textAlign = "center"; g.textBaseline = "middle";
      for (const x of SLO.obcine) {
        const X = w / 2 + (x.c[0] - V.x) * V.k, Y = h / 2 - (x.c[1] - V.y) * V.k;
        if (X < 0 || Y < 0 || X > w || Y > h) continue;
        const ime = blizu ? `občina ${x.naziv}` : x.naziv, s = g.measureText(ime).width;
        const q = [X - s / 2 - 4, Y - 9, X + s / 2 + 4, Y + 9];
        if (s > (x.b[2] - x.b[0]) * V.k * .8 || (!blizu && imena.has(x.naziv)) || !prosto(q, zasedeno)) continue;
        g.fillStyle = x === iz ? "#fff" : napis; g.fillText(ime, X, Y);
        zasedeno.push(q); if (!blizu) imena.add(x.naziv);
      }
      if (!blizu) risiKraje(w, h, zasedeno, imena);
    }
    const obcinaNa = (e) => {
      const r = k.getBoundingClientRect(), x = V.x + (e.clientX - r.left - r.width / 2) / V.k, y = V.y - (e.clientY - r.top - r.height / 2) / V.k;
      return SLO.obcine.find((q) => q.l.some((l) => vLiku(l, x, y)));
    };
    const naSloveniji = () => SLO && V && !(S && S.podlaga);
    const nad = (q) => { if (!SLO || SLO.nad === q) return; SLO.nad = q; $.napis.textContent = q ? q.naziv : ""; $.napis.hidden = !q; narisi(); };
    k.addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { const q = naSloveniji() && !S ? obcinaNa(e) || null : null; nad(q); k.style.cursor = q ? "pointer" : ""; } });
    k.addEventListener("pointerleave", () => nad(null));
    const zum = (f, px = k.clientWidth / 2, py = k.clientHeight / 2) => {
      if (!V || !okvirKarte()) return;
      const o = okvirKarte(), min = .5 * Math.min(k.clientWidth / (o[2] - o[0]), k.clientHeight / (o[3] - o[1])), k2 = Math.max(min, Math.min(8, V.k * f));
      const dx = px - k.clientWidth / 2, dy = py - k.clientHeight / 2, z = 1 / V.k - 1 / k2;
      V = { x: V.x + dx * z, y: V.y - dy * z, k: k2 }; narisi();
    };
    D.querySelector(".isk-zb").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) { if (b.dataset.z === "slo") naSlovenijo(); else if (+b.dataset.z) zum(+b.dataset.z); else pokaziVse(); } });
    k.addEventListener("wheel", (e) => { e.preventDefault(); const r = k.getBoundingClientRect(); zum(e.deltaY < 0 ? 1.25 : .8, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    const prsti = new Map(); let premik = 0;
    k.addEventListener("pointerdown", (e) => { if (!prsti.size) premik = 0; prsti.set(e.pointerId, [e.clientX, e.clientY]); k.setPointerCapture(e.pointerId); });
    k.addEventListener("pointermove", (e) => {
      const p = prsti.get(e.pointerId); if (!p || !V) return;
      const drugi = [...prsti].find(([i]) => i !== e.pointerId), n = [e.clientX, e.clientY];
      premik += Math.hypot(n[0] - p[0], n[1] - p[1]);
      const del = prsti.size; V = { ...V, x: V.x - (n[0] - p[0]) / V.k / del, y: V.y + (n[1] - p[1]) / V.k / del };
      if (drugi) { const q = drugi[1], r = k.getBoundingClientRect(), d0 = Math.hypot(p[0] - q[0], p[1] - q[1]), d1 = Math.hypot(n[0] - q[0], n[1] - q[1]); if (d0 > 10) zum(d1 / d0, (n[0] + q[0]) / 2 - r.left, (n[1] + q[1]) / 2 - r.top); }
      prsti.set(e.pointerId, n); narisi();
    });
    const konec = (e) => { prsti.delete(e.pointerId); };
    k.addEventListener("pointercancel", konec);
    k.addEventListener("pointerup", (e) => {
      konec(e); if (premik > 8 || !V || prsti.size) return;
      if (naSloveniji()) {
        const q = !S && obcinaNa(e), op = q && [...$.obcina.options].find((x) => x.value && x.textContent === q.naziv);
        if (op) { nad(null); $.obcina.value = op.value; napolniNaselja(); zacni(); }
        return;
      }
      const r = k.getBoundingClientRect(), x = V.x + (e.clientX - r.left - r.width / 2) / V.k, y = V.y - (e.clientY - r.top - r.height / 2) / V.k;
      let c = (S.vidne || []).find((q) => vLiku(q, x, y)), d = 14 / V.k;
      if (!c) for (const q of S.vidne || []) { const t = Math.hypot(q.c[0] - x, q.c[1] - y); if (t < d) { d = t; c = q; } }
      if (c) oznaci(c, false);
    });
    new ResizeObserver(() => { if (V) narisi(); else pokaziVse(); }).observe(k);
  }

  // ------------------------------------------------ odpiranje
  const NAMIG = "Kliknite občino na zemljevidu ali jo izberite s seznama. Velika občina se pregleduje do nekaj minut; z naseljem je hitreje.";
  let nazadnje = null, obIskanju = () => {};
  async function odpri({ kljuc = "", zacetno = {}, predlog = "", izberi: iz = null, obIskanju: obI = () => {}, obZaprtju = null, polno = false }) {
    if (!D) ustvari();
    if (D.open) { if (D.classList.contains("isk-polno") === polno && kljuc === nazadnje) return; D.onclose = null; D.close(); }
    D.onclose = obZaprtju; izberi = iz; obIskanju = obI;
    D.classList.toggle("isk-polno", polno);
    if (polno) D.show(); else D.showModal();
    if (kljuc !== nazadnje) {
      naSlovenijo();
      $.lega.value = /^prisojna/.test(zacetno.lega || "") ? "sonce" : zacetno.lega === "ravnina" ? "ravno" : "";
      $.slMax.value = zacetno.naklonMax ?? ""; $.rMax.value = zacetno.cestaMax === undefined ? "" : Math.min(CESTA_DO, zacetno.cestaMax);
      if (zacetno.povrsinaMin) { $.aMin.value = Math.max(50, zacetno.povrsinaMin); if (+$.aMax.value < zacetno.povrsinaMin * 2) $.aMax.value = Math.min(100000, zacetno.povrsinaMin * 3); }
    }
    izrisi();
    // zemljevid pokažemo takoj, seznam občin (za iskanje) pride vzporedno
    naloziKraje();
    const karta = naloziSlovenijo().then(() => { if (!S) pokaziVse(); }).catch(() => {});
    if ($.obcina.options.length < 2) {
      try { const o = await obcine(); if ($.obcina.options.length < 2) $.obcina.innerHTML = '<option value="">izberite občino</option>' + o.map((x) => `<option value="${esc(x.id)}">${esc(x.naziv)}</option>`).join(""); }
      catch (e) { nazadnje = null; return potek(e.message, true); }
    }
    await karta;
    if (kljuc === nazadnje || S) return;
    nazadnje = kljuc;
    const cisto = (x) => String(x || "").trim().replace(/^(mestna\s+)?občina\s+/i, "").toLowerCase();
    const najdi = (x) => x && [...$.obcina.options].find((q) => q.value && q.textContent.toLowerCase() === x);
    const o = najdi(cisto(zacetno.obcina)), p = o || najdi(cisto(predlog));
    if (!p) return;
    $.obcina.value = p.value; napolniNaselja(); pokaziVse();
    if (o) zacni(); else potek(`Občina vaše parcele je ${p.textContent}. Pritisnite »Išči« ali kliknite drugo občino.`);
  }
  const zapri = () => { if (D && D.open && D.classList.contains("isk-polno")) D.close(); };
  window.NGIskalnik = { odpri, zapri, isci, obcine };
})();
