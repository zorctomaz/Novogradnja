// Pohištvo po meri: iz mer kosa (mm) izračuna plošče, okovje in robne trakove. Brez DOM in brez Three.js, zato isto kodo
// uporabljajo plošča »Pohištvo« (js/pohistvo-nastavitve.js), 3D pogled (js/pohistvo.js) in testi (src/pohistvo.test.js).
// Vsak del je kvader z lego v omari, zato se popis za razrez in 3D ne moreta razlikovati: razrezna mera JE mera kvadra.
// Osi: x od leve proti desni, y od tal, z od stene v sobo. Mere so končne, z nalepljenim robnim trakom.
(() => {
  const T = 18, HRBET = 3, DNO = 6, PODNOZJE = 80, REZA = 3;   // plošča, hrbtišče, dno predala, podnožje, reža med čeli
  const PLOSCA = [2780, 2050];                                 // uporabna mera standardne iveral plošče 2800 × 2070
  const MATERIALI = {
    bela: { ime: "Iveral 18 mm, bel", barva: "#f3f1ec" }, hrast: { ime: "Iveral 18 mm, dekor hrast", barva: "#c9a273" },
    siva: { ime: "Iveral 18 mm, siv", barva: "#8f9392" }, breza: { ime: "Vezana plošča breza 18 mm", barva: "#e2c799" }, smreka: { ime: "Lepljena plošča smreka 18 mm", barva: "#dcb67c" },
  };
  const TANKE = { hrbet: "HDF 3 mm (hrbtišče)", dno: "Vezana plošča 6 mm (dno predala)" };
  // [ime, privzete mere š × v × g, najmanj, največ, izbire: police | vrata | predali | obesalnik]
  const TIPI = {
    omara: { ime: "Garderobna omara", mere: [1800, 2300, 600], min: [400, 1200, 350], max: [4000, 2780, 800], police: 4, vrata: true, obesalnik: true },
    regal: { ime: "Odprt regal", mere: [900, 2000, 300], min: [250, 300, 150], max: [4000, 2780, 600], police: 5 },
    komoda: { ime: "Komoda s predali", mere: [1200, 850, 450], min: [350, 350, 330], max: [2700, 1400, 650], predali: 4 },
    omarica: { ime: "Nizka omarica", mere: [1600, 500, 400], min: [350, 300, 250], max: [2780, 1200, 700], police: 1, vrata: true },
    miza: { ime: "Miza", mere: [1400, 750, 700], min: [600, 400, 400], max: [2400, 1100, 1100] },
    postelja: { ime: "Postelja", mere: [1656, 900, 2056], min: [856, 450, 1856], max: [2056, 1300, 2256] },
  };
  const OSI = ["š", "v", "g"], MERE = ["širina", "višina", "globina"];
  const cel = (x) => Math.round(x), med = (x, a, b) => Math.min(b, Math.max(a, x));

  // uporabnikov ali prebran vnos spravi v dovoljene meje; vrne nov kos
  function uredi(k) {
    const d = TIPI[k.tip]; if (!d) return null;
    const m = [0, 1, 2].map((i) => { const v = Number((k.mere || [])[i]); return med(cel(Number.isFinite(v) && v > 0 ? v : d.mere[i]), d.min[i], d.max[i]); });
    const n = { ...k, mere: m };
    const stevilo = (v, p, a, b) => { const x = Number(v); return med(Number.isFinite(x) && v !== "" && v != null ? cel(x) : p, a, b); };
    if (d.police !== undefined) n.police = stevilo(k.police, d.police, 0, 12); else delete n.police;
    if (d.predali !== undefined) n.predali = stevilo(k.predali, d.predali, 1, Math.max(1, Math.floor((m[1] - PODNOZJE - T) / 120))); else delete n.predali;
    if (d.vrata !== undefined) n.vrata = k.vrata === undefined ? d.vrata : !!k.vrata; else delete n.vrata;
    if (d.obesalnik !== undefined) n.obesalnik = (k.obesalnik === undefined ? d.obesalnik : !!k.obesalnik) && m[2] >= 500; else delete n.obesalnik;
    return n;
  }

  // deli: { ime, mat: plosca|hrbet|dno|drog, b: [x, y, z, dx, dy, dz], v: os dolžine (letnik), robovi: [po dolžini, po širini] }
  function sestavi(vnos) {
    const k = uredi(vnos), [S, V, G] = k.mere, deli = [], okovje = new Map(), opozorila = [];
    const del = (ime, x, y, z, dx, dy, dz, os, robovi = [0, 0], mat = "plosca") => deli.push({ ime, mat, b: [x, y, z, dx, dy, dz], os, robovi });
    const ok = (ime, n, enota = "kos") => { if (n > 0) okovje.set(ime, { ime, enota, n: ((okovje.get(ime) || {}).n || 0) + n }); };
    const vijaki = (n) => ok("Konfirmat vijak 7 × 50 mm", n), naSpoj = G > 400 ? 3 : 2;

    if (k.tip === "miza") {
      del("Mizna plošča", 0, V - T, 0, S, T, G, 0, [2, 2]);
      for (const x of [40, S - 40 - T]) del("Stranica", x, 0, 30, T, V - T, G - 60, 1, [2, 1]);
      const w = S - 80 - 2 * T;
      del("Hrbtna vez", 40 + T, V - T - 350, 60, w, 350, T, 0, [1, 0]);
      del("Ojačitev pod ploščo", 40 + T, V - T - 80, G - 120, w, 80, T, 0, [1, 0]);
      vijaki(4 * 2); ok("Kotnik za pritrditev mizne plošče", 8); ok("Vijak za les 4 × 16 mm", 32); ok("Drsnik za nogo", 4);
      if (S > 1800) opozorila.push("Miza je širša od 180 cm: 18 mm plošča se lahko povesi. Razmislite o debelejši plošči ali srednji opori.");
    } else if (k.tip === "postelja") {
      const L = S - 2 * T - 20, D = G - 2 * T - 20, opora = 220, r = 300;   // ležišče = notranja mera brez 2 cm zraka
      del("Vzglavje", 0, 0, 0, S, V, T, 0, [2, 2]);
      del("Vznožje", 0, 0, G - T, S, r, T, 0, [2, 2]);
      for (const x of [0, S - T]) del("Stranica", x, 0, T, T, r, G - 2 * T, 2, [1, 0]);
      for (const x of [T, S - 2 * T]) del("Letev za letveno dno", x, opora - 60, T, T, 60, G - 2 * T, 2);
      if (L > 1200) del("Srednja opora", S / 2 - T / 2, 0, T, T, opora, G - 2 * T, 2);
      ok("Posteljni vezni okov (par)", 4); ok("Vijak za les 4 × 35 mm", 2 * Math.ceil(G / 200)); ok("Drsnik za nogo", 6);
      if (L > 1200) ok("Kotnik za srednjo oporo", 4);
      ok(`Letveno dno za ležišče ${cel(L / 10)} × ${cel(D / 10)} cm`, 1);
      if (![900, 1200, 1400, 1600, 1800, 2000].includes(L) || ![2000, 2200].includes(D)) opozorila.push(`Ležišče bi bilo ${cel(L / 10)} × ${cel(D / 10)} cm, kar ni standardna mera. Za ležišče 160 × 200 cm vpišite širino 1656 in globino 2056 mm.`);
    } else omarast();

    function omarast() {
      const nizka = k.tip === "komoda" || k.tip === "omarica", cela = k.tip === "komoda" || k.vrata;   // čela čez korpus
      const g = cela ? G - T - 2 : G, vr = V - T;                       // globina korpusa, spodnji rob zgornje plošče
      const n = Math.ceil(S / (k.tip === "komoda" ? 1000 : 900));         // razdelki, da se police ne povesijo
      const z0 = HRBET, d = g - HRBET, sred = (i) => S * i / n;           // delitve so na sredini med čeli
      for (const x of [0, S - T]) del("Stranica", x, 0, z0, T, nizka ? vr : V, d, 1, [1, 0]);
      if (nizka) del("Zgornja plošča", 0, vr, 0, S, T, G, 0, [1, 2]); else del("Strop", T, vr, z0, S - 2 * T, T, d, 0, [1, 0]);
      del("Dno", T, PODNOZJE, z0, S - 2 * T, T, d, 0, [1, 0]);
      del("Podnožje", T, 0, g - 40 - T, S - 2 * T, PODNOZJE, T, 0);
      const y0 = PODNOZJE + T, h = vr - y0;
      for (let i = 1; i < n; i++) del("Vmesna stena", sred(i) - T / 2, y0, z0, T, h, d, 1, [1, 0]);
      const yh = nizka ? vr : V - 1; del("Hrbtišče", 1, PODNOZJE, 0, S - 2, yh - PODNOZJE, HRBET, 1, [0, 0], "hrbet");
      vijaki(naSpoj * (4 + 2 * (n - 1)) + 4); ok("Žebljiček 1,4 × 25 mm za hrbtišče", Math.ceil(2 * (S + V) / 120)); ok("Drsnik za nogo", 4 + 2 * (n - 1));
      if (V >= 600) ok("Kotnik za pritrditev v steno (proti prevrnitvi)", Math.max(2, n + 1));

      const razdelki = [...Array(n)].map((_, i) => { const a = i ? sred(i) + T / 2 : T, b = i < n - 1 ? sred(i + 1) - T / 2 : S - T; return { x: a, w: b - a }; });
      if (k.tip === "komoda") return predali(razdelki, g, d, y0, vr);
      const obes = k.obesalnik ? Math.max(1, Math.floor(n / 2)) : 0;
      razdelki.forEach((r, i) => {
        const polica = (y) => { del("Polica", r.x + 1, y, z0, r.w - 2, T, d - 20, 0, [1, 0]); ok("Nosilec police", 4); };
        if (i < obes) {
          const y = vr - 320; polica(y);
          deli.push({ ime: "Drog za obešanje", mat: "drog", b: [r.x + 2, y - 65, z0 + d / 2 - 12, r.w - 4, 25, 25], os: 0, robovi: [0, 0] });
          ok("Nosilec droga", 2);
        } else for (let p = 1; p <= k.police; p++) polica(y0 + (h - k.police * T) * p / (k.police + 1) + (p - 1) * T);
      });
      if (k.police > 0 && (h - k.police * T) / (k.police + 1) < 120) opozorila.push("Med policami je manj kot 12 cm prostora. Zmanjšajte število polic.");
      if (k.vrata) {
        const poRazd = S / n > 600 ? 2 : 1, m = n * poRazd, w = S / m - REZA, hv = (nizka ? vr : V) - PODNOZJE - (nizka ? REZA : 0);
        for (let i = 0; i < m; i++) del("Vrata", S * i / m + REZA / 2, PODNOZJE, g + 2, w, hv, T, 1, [2, 2]);
        ok("Odmična spona z blažilcem", m * (hv <= 900 ? 2 : hv <= 1600 ? 3 : hv <= 2000 ? 4 : 5)); ok("Ročaj", m);
      }
    }
    function predali(razdelki, g, d, y0, vr) {
      const N = k.predali, dol = Math.floor((d - 10) / 50) * 50, vc = (vr - PODNOZJE) / N, m = razdelki.length;   // dolžina vodila po 50 mm
      razdelki.forEach((r, i) => {
        for (let p = 0; p < N; p++) {
          const yc = PODNOZJE + vc * p, y = Math.max(y0, yc) + 12, hs = cel(Math.min(yc + vc, vr) - y - 28), x = r.x + 13, w = r.w - 26, z = g - dol;
          del("Čelo predala", S * i / m + REZA / 2, yc, g + 2, S / m - REZA, vc - REZA, T, 0, [2, 2]);
          for (const q of [x, x + w - T]) del("Stranica predala", q, y + DNO, z, T, hs - DNO, dol, 2, [1, 0]);
          for (const q of [z, g - T]) del("Prednja in zadnja stran predala", x + T, y + DNO, q, w - 2 * T, hs - DNO, T, 0, [1, 0]);
          del("Dno predala", x, y, z, w, DNO, dol, 0, [0, 0], "dno");
          ok(`Kroglično vodilo ${dol} mm (par)`, 1); ok("Ročaj", 1); vijaki(8); ok("Vijak za les 4 × 30 mm", 4); ok("Vijak za les 3 × 20 mm za dno predala", 12);
        }
      });
    }

    for (const q of deli) if (q.mat !== "drog") {
      const mere = [0, 1, 2].filter((i) => i !== debOs(q.b)), i = q.os, j = mere.find((m) => m !== i);
      q.dol = pol(q.b[3 + i]); q.sir = pol(q.b[3 + j]); q.deb = q.b[3 + debOs(q.b)];
    } else q.dol = pol(q.b[3]);
    if (deli.some((q) => q.mat === "plosca" && (Math.max(q.dol, q.sir) > PLOSCA[0] || Math.min(q.dol, q.sir) > PLOSCA[1]))) opozorila.push("En kos je večji od standardne plošče 280 × 207 cm. Zmanjšajte mere.");
    if (V >= 600 && k.tip !== "miza" && k.tip !== "postelja") opozorila.push("Pohištvo obvezno pritrdite v steno, da se ne prevrne.");
    return { kos: k, deli, okovje: [...okovje.values()], opozorila };
  }
  const debOs = (b) => [3, 4, 5].reduce((m, i) => (b[i] < b[m] ? i : m), 3) - 3;
  // na pol milimetra navzdol: neparne delitve se ne seštejejo v celo število, razrez pa je natančen na pol milimetra
  const pol = (x) => Math.floor(x * 2 + 1e-6) / 2;

  // popis več kosov skupaj: enaki deli istega kosa so ena vrstica
  function popis(kosi, material = "bela") {
    const plosce = [], drogovi = [], okovje = new Map(), opozorila = [], M = MATERIALI[material] || MATERIALI.bela;
    let rob = 0, povrsina = 0;
    kosi.forEach((vnos) => {
      const r = sestavi(vnos), oznaka = r.kos.oznaka || TIPI[r.kos.tip].ime, v = new Map();
      for (const q of r.deli) {
        const kljuc = [q.ime, q.mat, q.dol, q.sir, q.robovi].join("|"); let s = v.get(kljuc);
        if (!s) { s = { soba: r.kos.sobaIme || "", kos: oznaka, ime: q.ime, material: q.mat === "plosca" ? M.ime : TANKE[q.mat] || "Drog, cev 25 mm", dol: q.dol, sir: q.sir, n: 0, robovi: q.robovi }; v.set(kljuc, s); (q.mat === "drog" ? drogovi : plosce).push(s); }
        s.n++;
        if (q.mat === "plosca") { rob += (q.dol * q.robovi[0] + q.sir * q.robovi[1]) / 1000; povrsina += q.dol * q.sir / 1e6; }
      }
      for (const o of r.okovje) okovje.set(o.ime, { ...o, n: ((okovje.get(o.ime) || {}).n || 0) + o.n });
      for (const o of r.opozorila) opozorila.push(`${oznaka}: ${o}`);
    });
    return { material: M.ime, plosce, drogovi, okovje: [...okovje.values()], opozorila, rob: Math.ceil(rob * 1.1), povrsina: Math.round(povrsina * 100) / 100, plosc: Math.ceil(povrsina / (2.8 * 2.07 * 0.8)) };
  }
  const st = (x) => String(x).replace(".", ",");
  // »po dolžini« je rob, vzporeden s stolpcem Dolžina (smer letnika)
  const robOpis = ([a, b]) => [a && `${a}× po dolžini`, b && `${b}× po širini`].filter(Boolean).join(", ") || "brez";
  const api = { T, TIPI, MATERIALI, OSI, MERE, uredi, sestavi, popis, robOpis, st };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else globalThis.NGPohistvoIzracun = api;
})();
