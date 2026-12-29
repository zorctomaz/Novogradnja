// Izvoz instalacij: konceptni načrt v PDF (besedilo A4 in risbe A3 po sistemih in etažah), iste risbe v DXF in popis v CSV.
// Podatke (tlorisi, znaki, cevi, tokokrogi, prostori) naredi js/instalacije.js v 3D strani (window.__NG_INST.nacrt), tu jih samo narišemo.
//   NGIzvozInst.pdf(nacrt, {naslov, kje, slika, izbire, primer}) → Uint8Array;  .dxf(nacrt, naslov) → besedilo;  .csv(popis, tokokrogi) → besedilo
// List je seznam osnovnih oblik v metrih objekta (x desno, z navzdol); simboli in napisi so v mm na papirju, zato so v vsakem merilu berljivi.
(() => {
  "use strict";
  const INK = "#4a2f22", MUT = "#6b4f3f", SIVA = "#8b8b8b", LINE = "#e2d0b3", BRICK = "#b35234", SOFT = "#f1e4cf", RDECA = "#a3271b";
  const f1 = (x) => (Math.round(x * 10) / 10).toLocaleString("sl-SI"), f2 = (x) => x.toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const TIPI = { wc: "WC", umivalnik: "umivalnik", tus: "tuš", kad: "kad", korito: "korito", pomivalni: "pomivalni stroj", pralni: "pralni stroj" };
  const KONCEPT = "Konceptni načrt, ni projekt za izvedbo. Mesta, moči, prerezi in premeri so ocene; določi jih pooblaščeni projektant (PZI).";

  // ------------------------------------------------ simboli: [oblika, …] v mm; o = krog, p = mnogokotnik; f = polnilo, b = rob
  const kvadrat = (a) => [[-a, -a], [a, -a], [a, a], [-a, a]], romb = (a) => [[0, -a], [a, 0], [0, a], [-a, 0]], trikDol = (a) => [[-a, -a * 0.8], [a, -a * 0.8], [0, a]];
  const SIMBOLI = {
    luc: [{ o: 1.15, f: "#f2c230", b: "#8a6a00" }],
    stikalo: [{ p: [[0, -1.2], [1.15, 0.9], [-1.15, 0.9]], f: "#ffffff", b: "#8a6a00" }],
    vticnica: [{ p: kvadrat(0.95), f: "#ffffff", b: "#c0261f" }],
    poseben: [{ p: kvadrat(0.95), f: "#f0a39c", b: "#c0261f" }],
    trifazni: [{ p: romb(1.5), f: "#c0261f", b: "#7a1410" }],
    hladna: [{ p: trikDol(1.1), f: "#2f7fd6", b: "#174a82" }],
    topla: [{ p: trikDol(1.1), f: "#d8344a", b: "#8a1424" }],
    odtok: [{ o: 1, f: "#8a5a2b", b: "#4d3010" }],
    dovod: [{ o: 1.4, f: "#d6f0e5", b: "#1f7a58" }, { o: 0.45, f: "#1f7a58", b: "#1f7a58" }],
    odvod: [{ o: 1.4, f: "#f6e6c6", b: "#8f6620" }, { p: kvadrat(0.4), f: "#8f6620", b: "#8f6620" }],
    preboj: [{ o: 2.1, f: "#ffffff", b: "#4a2f22" }],
  };
  const polmer = (s) => Math.max(...SIMBOLI[s].map((o) => o.o || Math.max(...o.p.map((q) => Math.max(Math.abs(q[0]), Math.abs(q[1]))))));

  // ------------------------------------------------ vsebina listov
  // list: { id, naslov, e, ob: [oblike], leg: [[simbol | {b, w, d}, besedilo]], bes: [[naslov, [vrstice]]] }
  // oblike: r = pravokotnik, l = lomljenka, s = simbol, t = napis (najde si prost prostor ob točki)
  function listi(D) {
    const vec = D.etaze.length > 1, L = [], B = D.barve, KOT = (E) => `${E.i ? "+" : "±"}${f2(E.f - D.etaze[0].f)}`;
    const nov = (sist, st, ime, E, dodaj) => {
      const l = { id: `${sist}${st}${vec && E ? "abcdefgh"[E.i] : ""}`, sloj: `${sist}${st}`, ime, etaza: E, naslov: E ? `${ime}, ${E.ime.toLowerCase()} ${KOT(E)}` : ime, ob: [], leg: [], bes: [] };
      const zn = (t, sl) => D.znaki.filter((k) => k.t === t && (!sl || k.sloj === sl) && E && (k.e === E.i || (k.e < 0 && E.i === 0)));
      const simbol = (s, k, napis) => { l.ob.push({ k: "s", s, x: k.x, z: k.z }); if (napis) l.ob.push({ k: "t", x: k.x, z: k.z, t: napis, o: polmer(s) }); };
      const naprava = (k, barva, polnilo) => { l.ob.push({ k: "r", r: [k.x - k.w / 2, k.z - k.d / 2, k.x + k.w / 2, k.z + k.d / 2], f: polnilo, b: barva, w: 0.35 }, { k: "t", x: k.x, z: k.z, t: k.o, o: 0, c: barva, v: 6.5, rob: [k.w / 2, k.d / 2] }); };
      const cevi = (sl, vrste, da = () => true) => { let n = 0; for (const c of D.cevi) if (c.sloj === sl && vrste[c.vrsta] && E && (c.e === E.i || (c.e < 0 && E.i === 0)) && da(c)) { const p = c.p.map((q) => [q[0], q[2]]).filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.004); if (p.length > 1) { l.ob.push({ k: "l", p, b: B[c.vrsta], w: vrste[c.vrsta], d: c.pod }); n++; } } return n; };
      const v = dodaj({ l, zn, simbol, naprava, cevi, leg: (s, t) => l.leg.push([s, t]), bes: (n, v2) => v2.length && l.bes.push([n, v2]) });
      if (v !== false && l.ob.length) L.push(l);
    };
    const tk = (E, crke) => D.tokokrogi.filter((t) => t.e === E.i && crke.includes(t.id[0])).map((t) => `${t.id}  ${t.napaja}: ${t.prostori.join(", ").toLowerCase()} (${t.zascita})`);
    const RAZD = "razdelilnik";
    for (const E of D.etaze) nov("E", 1, "Razsvetljava in stikala", E, ({ zn, simbol, naprava, leg, bes }) => {
      zn("luc").forEach((k) => simbol("luc", k, k.tk)); zn("stikalo").forEach((k) => simbol("stikalo", k)); zn(RAZD).forEach((k) => naprava(k, "#c0261f", "#f7c9c5"));
      leg("luc", "svetilka, ob njej oznaka tokokroga"); leg("stikalo", "stikalo, 110 cm nad tlemi; prižiga luči v svojem prostoru"); if (zn(RAZD).length) leg({ r: "#f7c9c5", b: "#c0261f" }, "razdelilnik");
      bes("Tokokrogi na tem listu", tk(E, "L")); bes("Opombe", ["Stikala so ob vratih. Stran kljuke je predpostavka, uskladite jo z načrtom vrat.", "V prostorih z več vrati so stikala za iste luči izmenična."]);
    });
    for (const E of D.etaze) nov("E", 2, "Vtičnice in močnostni priključki", E, ({ zn, simbol, naprava, leg, bes }) => {
      zn("vticnica").forEach((k) => simbol("vticnica", k, `${k.tk}/${Math.round(k.v * 100)}`)); const P = zn("poseben"); P.forEach((k) => simbol(k.trifazni ? "trifazni" : "poseben", k, k.tk)); zn(RAZD).forEach((k) => naprava(k, "#c0261f", "#f7c9c5"));
      leg("vticnica", "dvojna vtičnica 230 V"); if (P.some((k) => !k.trifazni)) leg("poseben", "priključek s svojim tokokrogom, 230 V"); if (P.some((k) => k.trifazni)) leg("trifazni", "trifazni priključek, 400 V"); if (zn(RAZD).length) leg({ r: "#f7c9c5", b: "#c0261f" }, "razdelilnik");
      bes("Kako brati oznako", ["V3/115 je dvojna vtičnica na tokokrogu V3, sredina 115 cm nad tlemi. Oznaka K je samostojni priključek."]); bes("Tokokrogi na tem listu", tk(E, "VK"));
      bes("Opombe", ["Vsi vtičnični tokokrogi imajo zaščitno stikalo na diferenčni tok 30 mA."]);
    });
    for (const E of D.etaze) nov("E", 3, "Razdelilnik in kabelske trase", E, ({ zn, naprava, cevi, leg, bes }) => {
      if (!cevi("elektrika", { razsvetljava: 0.3, vticnice: 0.35, mocnostni: 0.45 })) return false;
      zn(RAZD).forEach((k) => naprava(k, "#c0261f", "#f7c9c5")); leg({ b: B.razsvetljava, w: 0.5 }, "kabli za luči, 3 × 1,5 mm²"); leg({ b: B.vticnice, w: 0.5 }, "kabli za vtičnice, 3 × 2,5 mm²"); leg({ b: B.mocnostni, w: 0.6 }, "samostojni tokokrogi");
      bes("Opombe", ["Trase tečejo pod stropom in po stenah, navpično se spustijo do vtičnic in stikal. Kjer več kablov teče skupaj, je narisana ena trasa.", "Pred zapiranjem sten trase fotografirajte z metrom."]);
    });
    if (D.ploskve.length) nov("E", 4, "Sončna elektrarna, pogled na streho", null, ({ l, leg, bes }) => {
      D.streha.forEach((s, i) => s.forEach((r) => l.ob.push({ k: "r", r, f: i % 2 ? "#e3ddd4" : "#d6cec2" })));
      D.ploskve.forEach((p) => { const u = p.u.map((x) => x * p.pw / 2 * 0.97), v = p.v.map((x) => x * p.ph / 2 * 0.97), t = (a, b) => [p.x + a * u[0] + b * v[0], p.z + a * u[2] + b * v[2]]; l.ob.push({ k: "l", p: [t(-1, -1), t(1, -1), t(1, 1), t(-1, 1), t(-1, -1)], b: "#0d1826", w: 0.2, f: "#20344f" }); });
      leg({ r: "#20344f", b: "#0d1826" }, "sončni panel, 1,13 × 1,76 m"); leg({ r: "#d6cec2", b: "#d6cec2" }, "strešine");
      bes("Podatki", ((D.popis.sloji.sonce || {}).vrstice || []).map(([a, b]) => `${a}: ${b}`)); bes("Opombe", ["Paneli so narisani v tlorisni projekciji, zato so na strmi strehi videti krajši.", "Nosilnost ostrešja in snegolove preveri ponudnik strehe ali statik."]);
    });
    for (const E of D.etaze) nov("S", 1, "Prezračevanje z vračanjem toplote", E, ({ zn, simbol, naprava, cevi, leg, bes }) => {
      cevi("prezracevanje", { svez: 0.6, odpadni: 0.6, zrak: 0.6 }); const S = zn("soba", "prezracevanje"); if (!S.length) return false;
      S.forEach((k) => simbol(k.vrsta === "svez" ? "dovod" : "odvod", k, /^\d/.test(k.o) ? `${k.o} m³/h` : k.o)); zn("naprava", "prezracevanje").forEach((k) => naprava(k, "#6b6256", "#e8e2d8"));
      leg("dovod", "dovod svežega zraka"); leg("odvod", "odvod odpadnega zraka"); leg({ b: B.svez, w: 0.8 }, "cevi za svež zrak, DN 75"); leg({ b: B.odpadni, w: 0.8 }, "cevi za odpadni zrak, DN 75");
      bes("Pretoki", D.zrak.filter((z) => z.e === E.i).map((z) => `${z.prostor}: ${z.vrsta} ${z.q} m³/h`)); bes("Opombe", ["Vsaka šoba dobi svojo cev od razdelilne omarice, na trasi so narisane skupaj.", "Kuhinjska napa naj bo obtočna ali z lastnim dovodom zraka. Pod vrati pustite 1 cm reže."]);
    });
    for (const E of D.etaze) nov("S", 2, "Vodovod in kanalizacija", E, ({ l, zn, simbol, naprava, cevi, leg, bes }) => {
      cevi("kanalizacija", { odtok: 0.9 }); cevi("vodovod", { hladna: 0.45, topla: 0.45 }); const P = zn("pipa"), V = D.vertikale.filter((w) => w.do >= E.i);
      if (!l.ob.length) return false;
      zn("jasek").forEach((k) => naprava(k, k.vrsta === "odtok" ? "#8a5a2b" : "#2f7fd6", k.vrsta === "odtok" ? "#ead9c5" : "#dbe9f8")); zn("naprava", "vodovod").forEach((k) => naprava(k, "#d8344a", "#fbe0e3"));
      V.forEach((w) => simbol("odtok", w, `${D.vertikale.indexOf(w) + 1} · DN ${w.dn}`)); P.forEach((k) => simbol(k.vrsta, k, k.vrsta === "hladna" ? TIPI[k.o] : ""));
      leg("hladna", "iztočno mesto, hladna voda"); leg("topla", "iztočno mesto, topla voda"); leg({ b: B.hladna, w: 0.6 }, "hladna voda"); leg({ b: B.topla, w: 0.6 }, "topla voda, izolirana"); leg("odtok", "odtočna vertikala s številko in premerom"); leg({ b: B.odtok, w: 1 }, "odtoki"); if (E.i === 0) leg({ b: B.odtok, w: 1, d: true }, "vodi v zemlji ali pod temeljno ploščo");
      bes("Vodovod", ((D.popis.sloji.vodovod || {}).vrstice || []).map(([a, b]) => `${a}: ${b}`)); bes("Kanalizacija", ((D.popis.sloji.kanalizacija || {}).vrstice || []).map(([a, b]) => `${a}: ${b}`));
      if (E.i === 0) bes("Opombe", ["Lega vodomernega in revizijskega jaška je predpostavka. Kote določi projektant, ko je znano mesto priključka."]);
    });
    for (const E of D.etaze) nov("S", 3, "Ogrevanje", E, ({ zn, naprava, cevi, leg, bes, l }) => {
      if (!cevi("ogrevanje", { dovod: 0.3, povratek: 0.3 })) return false; const R = zn("radiator"); R.forEach((k) => l.ob.push({ k: "r", r: [k.x - k.w / 2, k.z - k.d / 2, k.x + k.w / 2, k.z + k.d / 2], f: "#d9534a", b: "#8a1f12", w: 0.2 }));
      zn("naprava", "ogrevanje").forEach((k) => naprava(k, "#8a1f12", "#fbe0dc")); leg({ b: B.dovod, w: 0.5 }, R.length ? "dovod" : "talno ogrevanje in dovod"); leg({ b: B.povratek, w: 0.5 }, "povratek"); if (R.length) leg({ r: "#d9534a", b: "#8a1f12" }, "radiator");
      bes("Zanke po prostorih", R.length ? [] : E.sobe.filter((s) => s.zank).map((s) => `${s.ime}: ${s.zank} ${s.zank === 1 ? "zanka" : s.zank === 2 ? "zanki" : s.zank < 5 ? "zanke" : "zank"}, ${f1(s.a)} m²`)); bes("Podatki", ((D.popis.sloji.ogrevanje || {}).vrstice || []).map(([a, b]) => `${a}: ${b}`));
      bes("Opombe", ["Moč toplotne črpalke je ocena. Pred nakupom naročite izračun toplotnih izgub."]);
    });
    for (const E of D.etaze) nov("P", 1, E.i ? "Preboji skozi strop spodaj" : "Preboji skozi temeljno ploščo", E, ({ l, simbol, bes, leg }) => {
      const P = preboji(D, E); if (!P.length) return false; P.forEach((p) => simbol("preboj", p)); P.forEach((p) => l.ob.push({ k: "c", x: p.x, z: p.z, t: String(p.st) }));
      leg("preboj", "preboj, številka iz seznama"); bes("Seznam prebojev", P.map((p) => `${p.st}  ${p.kaj}, ${p.mera}: a = ${f2(p.a)} m, b = ${f2(p.b)} m`));
      bes("Opombe", ["Mera a je od zunanjega roba leve stene, b od zunanjega roba zgornje stene na risbi, obe do osi cevi.", "Mere veljajo za stene iz 3D modela. Pred betoniranjem jih potrdita projektant in statik, na terenu jih zakoliči geodet."]);
    });
    return L;
  }
  function preboji(D, E) {
    const P = D.vertikale.map((w, i) => ({ w, i })).filter(({ w }) => w.do >= E.i).map(({ w, i }) => ({ x: w.x, z: w.z, kaj: `odtočna vertikala ${i + 1} (${[...new Set(w.tipi)].map((t) => TIPI[t]).join(", ")})`, mera: `DN ${w.dn}` }));
    const ima = (sl) => D.cevi.some((c) => c.sloj === sl);
    if (E.i || D.etaze.length === 1 || ima("vodovod")) P.push({ x: D.jasek[0], z: D.jasek[1], kaj: E.i ? "jašek za vodo, ogrevanje, zrak in kable" : "dovod vode in povezava s toplotno črpalko, v zaščitnih ceveh", mera: E.i ? "približno 40 × 30 cm" : "2 × DN 110" });
    return P.map((p, i) => ({ ...p, st: i + 1, a: p.x - E.okvir[0], b: p.z - E.okvir[1] }));
  }
  // tloris pod napeljavami, enak na vseh listih etaže
  function podlaga(E) {
    return [...E.oprema.map((r) => ({ k: "r", sl: "OPREMA", r, b: "#c9c9c9", w: 0.15 })), ...E.stene.map((r) => ({ k: "r", sl: "", r, f: "#b9b9b9" })), ...E.vrata.map((v) => ({ k: "r", sl: "VRATA", r: v.r, f: v.prehod ? "#ffffff" : "#f3e3cf", b: v.prehod ? "" : "#c79a66", w: 0.15 })),
      ...E.steklo.map((r) => { const s = [r[0], r[1], r[2], r[3]]; for (const i of [0, 1]) if (s[i + 2] - s[i] < 0.08) { s[i] -= 0.05; s[i + 2] += 0.05; } return { k: "r", sl: "OKNA", r: s, f: "#9cc6ea", b: "#5b93c4", w: 0.1 }; }),
      ...E.rob.map((r) => ({ k: "l", sl: "STENE", p: [[r[0], r[1]], [r[2], r[3]]], b: "#7d7d7d", w: 0.18 }))];
  }

  // ------------------------------------------------ razporeditev napisov: prvi prosti prostor ob točki (vse v mm)
  function razporedi(l, naMm, sirina) {
    const zas = [], OUT = [], trk = (r) => zas.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    for (const o of l.ob) {
      if (o.k === "s") { const [x, y] = naMm(o.x, o.z), a = polmer(o.s) + 0.1; zas.push([x - a, y - a, x + a, y + a]); }
      if (o.k === "t" && o.rob) { const [x, y] = naMm(o.x - o.rob[0], o.z - o.rob[1]), [x1, y1] = naMm(o.x + o.rob[0], o.z + o.rob[1]); zas.push([x, y, x1, y1]); }
    }
    const daj = (o, v, kand) => { const w = sirina(o.t, v) + 0.4, h = v * 0.3528 * 1.05; let naj = null;
      for (const [cx, cy] of kand(w, h)) { const r = [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]; if (!naj) naj = r; if (!trk(r)) { naj = r; break; } }
      zas.push(naj); OUT.push({ t: o.t, v, c: o.c || INK, x: (naj[0] + naj[2]) / 2, y: (naj[1] + naj[3]) / 2, w, h }); };
    const okoli = (x, y, a, b) => (w, h) => { const K = []; for (const d of [0.4, 1.6, 3.2, 5, 8]) { const X = a + w / 2 + d, Y = b + h / 2 + d; K.push([x + X, y], [x - X, y], [x, y - Y], [x, y + Y], [x + X, y - Y], [x - X, y - Y], [x + X, y + Y], [x - X, y + Y]); } return K; };
    const T = l.ob.filter((o) => o.k === "t");
    for (const o of T.filter((q) => q.rob)) { const [x, y] = naMm(o.x, o.z), [x1, y1] = naMm(o.x + o.rob[0], o.z + o.rob[1]); daj(o, o.v, okoli(x, y, x1 - x, y1 - y)); }
    for (const o of T.filter((q) => !q.rob)) { const [x, y] = naMm(o.x, o.z); daj(o, 5, okoli(x, y, o.o, o.o)); }
    for (const s of l.etaza ? l.etaza.sobe : []) { const [x, y] = naMm(s.x, s.z); daj({ t: `${s.ime.toLowerCase()} ${f1(s.a)} m²`, c: SIVA }, 6, () => { const K = []; for (let r = 0; r < 9; r++) for (const [i, j] of r ? [[0, -1], [0, 1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]] : [[0, 0]]) K.push([x + i * r * 2.5, y + j * r * 2.5]); return K; }); }
    return OUT;
  }
  function obseg(D, l) {
    const o = l.etaza ? [...l.etaza.okvir] : [1e9, 1e9, -1e9, -1e9], d = (x, z) => { o[0] = Math.min(o[0], x); o[1] = Math.min(o[1], z); o[2] = Math.max(o[2], x); o[3] = Math.max(o[3], z); };
    for (const q of l.ob) if (q.k === "l") q.p.forEach((p) => d(...p)); else if (q.k === "r") { d(q.r[0], q.r[1]); d(q.r[2], q.r[3]); } else d(q.x, q.z);
    return o;
  }

  // ================================================================ PDF
  async function pdf(D, { naslov, kje = "", slika = null, izbire = "", primer = false }) {
    const { pisave, cisto } = await window.NGIzvozPdf.osnova();
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    for (const [i, b] of pisave) { doc.addFileToVFS(i + ".ttf", b); doc.addFont(i + ".ttf", i, "normal"); }
    const N = "inter-400", K = "inter-650", H = "archivo-800", X0 = 16, SIR = 178, VRH = 20, DNO = 276, dan = new Date().toLocaleDateString("sl-SI", { day: "numeric", month: "long", year: "numeric" });
    doc.setProperties({ title: `Načrt instalacij – ${cisto(naslov)}`, subject: "Konceptni načrt", creator: "Zgradimo, novogradnja.fotra.net" });
    const L = listi(D); let y = VRH;
    const pis = (f, v, b = INK) => { doc.setFont(f, "normal"); doc.setFontSize(v); doc.setTextColor(b); }, vis = (v) => v * 0.3528 * 1.38, lomi = (t, w) => doc.splitTextToSize(cisto(t), w);
    const prostor = (h) => { if (y + h > DNO) { doc.addPage("a4", "portrait"); y = VRH; } };
    function odst(t, { f = N, v = 10, b = INK, x = X0, w = SIR, za = 2.5 } = {}) { pis(f, v, b); for (const r of lomi(t, w)) { prostor(vis(v)); pis(f, v, b); doc.text(r, x, y + vis(v) * 0.75); y += vis(v); } y += za; }
    function pogl(t, h = 40) { if (y > VRH) y += 5; prostor(h); pis(H, 15); doc.text(t, X0, y + 6); y += 9; doc.setDrawColor(BRICK); doc.setLineWidth(0.7); doc.line(X0, y, X0 + 18, y); y += 4; }
    const alineje = (v) => { for (const t of v) { prostor(6); pis(N, 9.5); doc.text("•", X0, y + 3.6); odst(t, { v: 9.5, x: X0 + 4, w: SIR - 4, za: 1.2 }); } };
    function tabela(sir, glava, vrste, v = 8.5) {
      const vr = (cel, glav) => { const P = cel.map((c, i) => { pis(glav || !i ? K : N, v); return lomi(c, sir[i] - 3); }), h = Math.max(...P.map((p) => p.length)) * vis(v) + 2.4;
        if (y + h > DNO) { doc.addPage("a4", "portrait"); y = VRH; if (!glav) vr(glava, true); }
        if (glav) { doc.setFillColor(SOFT); doc.rect(X0, y, SIR, h, "F"); }
        let x = X0; P.forEach((p, i) => { pis(glav || !i ? K : N, v); p.forEach((t, k) => doc.text(t, x + 1.5, y + 1.2 + vis(v) * (k + 0.76))); x += sir[i]; });
        y += h; doc.setDrawColor(LINE); doc.setLineWidth(0.2); doc.line(X0, y, X0 + SIR, y); };
      vr(glava, true); vrste.forEach((c) => vr(c)); y += 3;
    }

    // ---------------- povzetek
    pis(H, 26); doc.text("Načrt instalacij", X0, 28); y = 33; odst(naslov + (kje ? `, ${kje}` : ""), { v: 12, b: MUT, za: 0.5 }); odst(`${dan}${primer ? " · predstavitveni primer" : ""}`, { v: 9, b: MUT, za: 3 });
    if (slika) { const h = Math.min(95, SIR * slika.h / slika.w), w = h * slika.w / slika.h; doc.addImage(slika.src, "JPEG", X0 + (SIR - w) / 2, y, w, h, "inst3d", "FAST"); y += h + 5; }
    odst(`${KONCEPT} Po teh merah se ne betonira plošče in ne naroča hiše.`, { f: K, v: 9.5, b: RDECA });
    pogl("Kaj je v načrtu"); tabela([20, SIR - 20], ["List", "Vsebina"], L.map((l) => [l.id, l.naslov]));
    odst(`Zasnova izhaja iz 3D modela: prostori, stene, vrata, okna in oprema so prebrani iz njega.${izbire ? ` Izbrano: ${izbire}.` : ""}`, { v: 9, b: MUT });
    pogl("Glavne rešitve in količine", 60);
    for (const s of Object.values(D.popis.sloji)) { prostor(20); odst(s.ime, { f: K, v: 11, za: 1 }); tabela([52, SIR - 52], ["Postavka", "Količina ali rešitev"], s.vrstice); }
    if (D.popis.opozorila.length) { pogl("Na kaj paziti"); alineje(D.popis.opozorila); }
    pogl("Seznam tokokrogov", 60); tabela([13, 53, 54, 20, 24, 14], ["Oznaka", "Kaj napaja", "Prostori", "Zaščita", "Kabel", "Dolžina"], D.tokokrogi.map((t) => [t.id, `${t.napaja}${t.mest > 1 ? ` (${t.mest})` : ""}`, t.prostori.join(", "), t.zascita, t.kabel, `${t.m} m`]), 8);
    odst("Vse zaščite, prerezi in dolžine so ocena. Dolžina je z 10 % dodatka.", { v: 8, b: MUT });
    pogl("Tabela po prostorih", 60);
    for (const E of D.etaze) {
      if (D.etaze.length > 1) { prostor(24); odst(E.ime, { f: K, v: 11, za: 1 }); }
      tabela([31, 13, 15, 16, 36, 23, 28, 16], ["Prostor", "Luči", "Stikala", "Vtičnice", "Priključki", "Zrak, m³/h", "Voda in odtok", "Gretje"], E.sobe.map((s) => {
        const Q = s.znaki.map((i) => D.znaki[i]), st = (t) => Q.filter((k) => k.t === t).length || "–", z = D.zrak.filter((k) => k.e === E.i && k.prostor === s.ime);
        return [`${s.ime} ${f1(s.a)} m²`, st("luc"), st("stikalo"), st("vticnica"), Q.filter((k) => k.t === "poseben").map((k) => `${k.tk} ${k.o}`).join(", ") || "–", z.map((k) => `${k.vrsta} ${k.q}`).join(", ") || "–", [...new Set(s.prik)].map((t) => TIPI[t]).join(", ") || "–", s.zank ? `${s.zank} × zanka` : s.rad ? `${s.rad} × rad.` : "–"].map(String); }), 8);
    }
    const PB = D.etaze.flatMap((E) => preboji(D, E).map((p) => [`${D.etaze.length > 1 ? "P1" + "abcdefgh"[E.i] : "P1"}/${p.st}`, p.kaj, p.mera, f2(p.a), f2(p.b)]));
    if (PB.length) { pogl("Preboji, ki jih določite pred betoniranjem", 50); tabela([18, 90, 34, 18, 18], ["Preboj", "Kaj", "Mera", "a, m", "b, m"], PB); odst("Mera a je od zunanjega roba leve stene, b od zunanjega roba zgornje stene na risbi, do osi cevi. Mere so začasne, dokler projektant ne potrdi debeline sten.", { v: 8, b: MUT }); }
    pogl("Odločitve pred naročilom"); const ima = (s) => D.popis.sloji[s] && D.cevi.some((c) => c.sloj === s);
    alineje(["Od kod pridejo voda, elektrika in kanalizacija ter kje je priključni jašek.", "Priključna moč: trifazni priključek in upravljanje bremen potrdi distributer.", "Ali naprave stojijo v prostoru, ki je narisan, in ali je zanje dovolj prostora za servis.", ...(ima("ogrevanje") ? ["Mesto zunanje enote toplotne črpalke glede na hrup pri spalnicah in sosedih."] : []), ...(ima("prezracevanje") ? ["Kje se strop zniža za zračne cevi in ali viden strop ostane brez njih."] : []), ...(D.ploskve.length ? ["Velikost sončne elektrarne, baterija in njeno mesto (potrdi jo načrtovalec požarne varnosti)."] : []), "Višina stropa med etažami in smer stropnikov glede na odtoke."]);
    pogl("Česa načrt ne vsebuje"); odst("Šibkega toka (omrežje, WiFi, televizija, alarm, kamere, javljalniki), strelovoda in ozemljitve, zunanje razsvetljave, plina, cen, dimenzioniranja in izračunov. Lega čistilne naprave ali greznice in zbiralnika deževnice ni določena.", { v: 9.5 });

    // ---------------- risbe A3
    const A = { x: 16, y: 34, w: 276, h: 226 }, LX = 304, LW = 102;
    for (const l of L) {
      doc.addPage("a3", "landscape"); const o = obseg(D, l), w = o[2] - o[0], h = o[3] - o[1], M = [50, 75, 100, 125, 150, 200, 250, 500].find((m) => w * 1000 / m <= A.w - 14 && h * 1000 / m <= A.h - 14) || 1000, k = 1000 / M;
      const ox = A.x + 10 + (A.w - 10 - w * k) / 2 - o[0] * k, oy = A.y + 10 + (A.h - 10 - h * k) / 2 - o[1] * k, mm = (x, z) => [ox + x * k, oy + z * k];
      const slog = (q) => { if (q.f) doc.setFillColor(q.f); if (q.b) { doc.setDrawColor(q.b); doc.setLineWidth(q.w || 0.2); } return q.f && q.b ? "FD" : q.f ? "F" : "S"; };
      const lom = (p, st, zapri) => { const [a, ...r] = p; let z = a; doc.lines(r.map((t) => { const d = [t[0] - z[0], t[1] - z[1]]; z = t; return d; }), a[0], a[1], [1, 1], st, zapri); };
      const simbol = (s, x, yy) => { for (const q of SIMBOLI[s]) { const st = slog({ ...q, w: 0.25 }); if (q.o) doc.circle(x, yy, q.o, st); else lom(q.p.map((t) => [x + t[0], yy + t[1]]), st, true); } };
      pis(H, 15); doc.text(cisto(`${l.id}  ${l.naslov}`), 16, 17); pis(N, 9, MUT); doc.text(cisto(`${naslov}${kje ? `, ${kje}` : ""} · ${l.etaza ? `merilo 1 : ${M}` : `tlorisna projekcija, merilo 1 : ${M}`} (A3)`), 16, 23);
      doc.setLineCap("round"); doc.setLineJoin("round");
      for (const q of [...(l.etaza ? podlaga(l.etaza) : []), ...l.ob]) {
        if (q.k === "r") { const st = slog(q), [x, yy] = mm(q.r[0], q.r[1]); if (q.f || q.b) doc.rect(x, yy, (q.r[2] - q.r[0]) * k, (q.r[3] - q.r[1]) * k, st); }
        if (q.k === "l") { const st = slog(q); if (q.d) doc.setLineDashPattern([2.2, 1.6], 0); lom(q.p.map((p) => mm(...p)), st, false); if (q.d) doc.setLineDashPattern([], 0); }
      }
      for (const q of l.ob) if (q.k === "s") simbol(q.s, ...mm(q.x, q.z));
      for (const q of l.ob) if (q.k === "c") { pis(K, 7); doc.text(q.t, ...mm(q.x, q.z), { align: "center", baseline: "middle" }); }
      for (const t of razporedi(l, mm, (t, v) => { pis(N, v); return doc.getTextWidth(cisto(t)); })) { doc.setFillColor("#ffffff"); doc.saveGraphicsState(); doc.setGState(new doc.GState({ opacity: 0.8 })); doc.rect(t.x - t.w / 2, t.y - t.h / 2, t.w, t.h, "F"); doc.restoreGraphicsState(); pis(N, t.v, t.c); doc.text(cisto(t.t), t.x, t.y, { align: "center", baseline: "middle" }); }
      // zunanji meri objekta
      if (l.etaza) { const [a, b, c, d] = l.etaza.okvir, [x0, y0] = mm(a, b), [x1, y1] = mm(c, d), [vx, vy] = mm(o[0], o[1]), yy = vy - 5, xx = vx - 5; doc.setDrawColor(SIVA); doc.setLineWidth(0.15); doc.line(x0, yy, x1, yy); doc.line(xx, y0, xx, y1); for (const x of [x0, x1]) doc.line(x, yy - 1.2, x, yy + 1.2); for (const z of [y0, y1]) doc.line(xx - 1.2, z, xx + 1.2, z); pis(N, 7.5, MUT); doc.text(`${f2(c - a)} m`, (x0 + x1) / 2, yy - 1.5, { align: "center" }); doc.text(`${f2(d - b)} m`, xx - 1.5, (y0 + y1) / 2, { align: "center", angle: 90 }); }
      // sever in merilo
      { const [sx, sz] = D.sever, d = Math.hypot(sx, sz) || 1, u = [sx / d, sz / d], c = [22, 38], v = [c[0] + u[0] * 6, c[1] + u[1] * 6], r = [c[0] - u[0] * 6, c[1] - u[1] * 6], p = [-u[1], u[0]]; doc.setDrawColor(INK); doc.setFillColor(INK); doc.setLineWidth(0.35); doc.line(...r, ...v); lom([v, [v[0] - u[0] * 3 + p[0] * 1.3, v[1] - u[1] * 3 + p[1] * 1.3], [v[0] - u[0] * 3 - p[0] * 1.3, v[1] - u[1] * 3 - p[1] * 1.3]], "F", true); pis(K, 9); doc.text("S", v[0] + u[0] * 3, v[1] + u[1] * 3, { align: "center", baseline: "middle" }); }
      { const m = M <= 100 ? 5 : 10, s = m / 5; doc.setLineWidth(0.2); doc.setDrawColor(INK); for (let i = 0; i < 5; i++) { doc.setFillColor(i % 2 ? "#ffffff" : INK); doc.rect(16 + i * s * k, 272, s * k, 1.6, "FD"); } pis(N, 7.5, MUT); doc.text("0", 16, 278, { align: "center" }); doc.text(`${m} m`, 16 + m * k, 278, { align: "center" }); }
      pis(N, 7.5, RDECA); doc.text(cisto(KONCEPT), 16, 286);
      // legenda
      doc.setDrawColor(LINE); doc.setLineWidth(0.3); doc.line(LX - 6, 12, LX - 6, 286); let ly = 17; pis(K, 10); doc.text("Legenda", LX, ly); ly += 6;
      for (const [s, t] of l.leg) { const r = (pis(N, 8), lomi(t, LW - 14)); if (typeof s === "string") simbol(s, LX + 4, ly - 1); else if (s.r) { slog({ f: s.r, b: s.b }); doc.rect(LX + 1, ly - 2.6, 6, 3, "FD"); } else { doc.setDrawColor(s.b); doc.setLineWidth(s.w); if (s.d) doc.setLineDashPattern([2.2, 1.6], 0); doc.line(LX, ly - 1, LX + 8, ly - 1); doc.setLineDashPattern([], 0); } pis(N, 8); r.forEach((q, i) => doc.text(q, LX + 12, ly + i * 3.8)); ly += r.length * 3.8 + 1.8; }
      // dolg seznam dobi manjšo pisavo, da ostane na listu
      const visina = (v) => l.bes.reduce((a, [, vr]) => a + 9 + vr.reduce((b, t) => { pis(N, v); return b + lomi(t, LW).length * vis(v) + 1; }, 0), 0), v = [8, 7, 6, 5].find((q) => ly + visina(q) < 284) || 4.5;
      for (const [n, vr] of l.bes) { ly += 4; pis(K, 8.5); doc.text(cisto(n), LX, ly); ly += 4.5; for (const t of vr) { pis(N, v); for (const r of lomi(t, LW)) { doc.text(r, LX, ly); ly += vis(v); } ly += 1; } }
    }
    const st = doc.getNumberOfPages(), besedila = st - L.length;
    for (let i = 1; i <= st; i++) { doc.setPage(i); pis(N, 8, MUT); const a3 = i > besedila; if (!a3) { doc.setDrawColor(LINE); doc.setLineWidth(0.3); doc.line(X0, 284, X0 + SIR, 284); doc.text(lomi(`${naslov} · načrt instalacij, koncept · novogradnja.fotra.net`, 150)[0], X0, 289); } doc.text(`${i} / ${st}`, a3 ? 404 : X0 + SIR, a3 ? 291 : 289, { align: "right" }); }
    return new Uint8Array(doc.output("arraybuffer"));
  }

  // ================================================================ DXF R12: etaže druga ob drugi, vsak list na svojem sloju
  function dxf(D, naslov) {
    const f = (x) => { const s = (Math.round(x * 1e4) / 1e4).toString(); return /[.e]/.test(s) ? s : s + "."; }, V = [], g = (...v) => { for (let i = 0; i < v.length; i += 2) V.push(String(v[i]), String(v[i + 1])); };
    const bes = (t) => String(t).replace(/[^\x20-\x7e]/g, (z) => "\\U+" + z.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")), L = listi(D), MM = 0.05;  // 1 mm na papirju v merilu 1 : 50
    const SL = { E1: ["E1_RAZSVETLJAVA", 2], E2: ["E2_VTICNICE", 1], E3: ["E3_KABELSKE_TRASE", 30], E4: ["E4_SONCNA_ELEKTRARNA", 5], S1: ["S1_PREZRACEVANJE", 3], S2: ["S2_VODA_KANALIZACIJA", 4], S3: ["S3_OGREVANJE", 6], P1: ["P1_PREBOJI", 7] };
    const sloji = [["STENE", 7], ["OKNA", 5], ["VRATA", 32], ["OPREMA", 8], ["PROSTORI", 8], ["NAPISI", 7], ...Object.entries(SL).filter(([k]) => L.some((l) => l.sloj === k)).map(([, v]) => v)];
    // znotraj sloja ločimo cevi po barvi
    const ACI = { "#2f7fd6": 5, "#d8344a": 1, "#8a5a2b": 34, "#d9534a": 1, "#3f74c9": 5, "#35a97c": 3, "#b98a3a": 32, "#f2c230": 2, "#e8632c": 30, "#c0261f": 1 };
    g(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 0, "ENDSEC", 0, "SECTION", 2, "TABLES", 0, "TABLE", 2, "LTYPE", 70, 2, 0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "", 72, 65, 73, 0, 40, "0.0", 0, "LTYPE", 2, "DASHED", 70, 0, 3, "", 72, 65, 73, 2, 40, "0.3", 49, "0.2", 49, "-0.1", 0, "ENDTAB");
    g(0, "TABLE", 2, "LAYER", 70, sloji.length); for (const [n, b] of sloji) g(0, "LAYER", 2, n, 70, 0, 62, b, 6, "CONTINUOUS"); g(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");
    const pl = [...D.etaze.map((E) => ({ E, l: L.filter((l) => l.etaza === E) })), ...L.filter((l) => !l.etaza).map((l) => ({ l: [l] }))].filter((p) => p.l.length); let odmik = 0, vrh = 0;
    for (const p of pl) {
      const O = p.l.map((l) => obseg(D, l)), o = [0, 1, 2, 3].map((i) => Math[i < 2 ? "min" : "max"](...O.map((q) => q[i]))), t = ([x, z]) => [x - o[0] + odmik, o[3] - z];
      const crta = (sl, a, b, c, d) => { const [x, y] = t(a), [u, w] = t(b); g(0, "LINE", 8, sl, ...(d ? [6, "DASHED"] : []), ...(c ? [62, c] : []), 10, f(x), 20, f(y), 30, "0.0", 11, f(u), 21, f(w), 31, "0.0"); };
      const lom = (sl, q, c, d) => q.forEach((a, i) => i && crta(sl, q[i - 1], a, c, d)), prav = (sl, r, c) => lom(sl, [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]], [r[0], r[1]]], c);
      const napis = (sl, x, z, v, n) => { const [a, b] = t([x, z]); g(0, "TEXT", 8, sl, 10, f(a), 20, f(b), 30, "0.0", 40, f(v), 1, bes(n), 72, 1, 73, 2, 11, f(a), 21, f(b), 31, "0.0"); };
      if (p.E) { for (const q of podlaga(p.E)) if (q.sl) { if (q.k === "l") lom(q.sl, q.p); else prav(q.sl, q.r); } for (const s of p.E.sobe) napis("PROSTORI", s.x, s.z, 0.15, `${s.ime} ${f1(s.a)} m2`); }
      for (const l of p.l) {
        const sl = SL[l.sloj][0];
        for (const q of l.ob) {
          if (q.k === "l") lom(sl, q.p, ACI[q.b], q.d); if (q.k === "r" && (l.etaza || q.b)) prav(sl, q.r); if (q.k === "c") napis(sl, q.x, q.z, 0.12, q.t);
          if (q.k === "s") for (const s of SIMBOLI[q.s]) { if (s.o) { const [x, y] = t([q.x, q.z]); g(0, "CIRCLE", 8, sl, 10, f(x), 20, f(y), 30, "0.0", 40, f(s.o * MM)); } else lom(sl, [...s.p, s.p[0]].map((k) => [q.x + k[0] * MM, q.z + k[1] * MM])); }
        }
        if (l.etaza) for (const n of razporedi({ ...l, etaza: null }, (x, z) => [x / MM, z / MM], (s, v) => s.length * v * 0.3528 * 0.62)) napis(sl, n.x * MM, n.y * MM, n.v * 0.3528 * MM * 0.72, n.t);
      }
      napis("NAPISI", (o[0] + o[2]) / 2, o[3] + 1, 0.35, p.E ? p.E.ime : p.l[0].ime); vrh = Math.max(vrh, o[3] - o[1]); odmik += o[2] - o[0] + 4;
    }
    for (const [i, s] of [`${naslov}: načrt instalacij`, "Konceptni načrt, ni projekt za izvedbo. Enota meter; liste vklapljate po slojih E1 do P1."].entries()) g(0, "TEXT", 8, "NAPISI", 10, "0.0", 20, f(vrh + 2 - i * 0.6), 30, "0.0", 40, i ? "0.25" : "0.4", 1, bes(s));
    g(0, "ENDSEC", 0, "EOF"); return V.join("\r\n") + "\r\n";
  }

  // ================================================================ CSV (podpičje in BOM za Excel)
  function csv(popis, tokokrogi = []) {
    const c = (x) => '"' + String(x).replace(/"/g, '""') + '"';
    const v = [["Sistem", "Postavka", "Količina"], ...Object.values(popis.sloji).flatMap((s) => s.vrstice.map((r) => [s.ime, ...r])), ...tokokrogi.map((t) => ["Tokokrogi", `${t.id} ${t.napaja}: ${t.prostori.join(", ")}`, `${t.zascita}, ${t.kabel}, ${t.m} m`]), ...popis.opozorila.map((o) => ["Opozorilo", o, ""])];
    return "\ufeff" + v.map((r) => r.map(c).join(";")).join("\r\n");
  }
  window.NGIzvozInst = { pdf, dxf, csv };
})();
