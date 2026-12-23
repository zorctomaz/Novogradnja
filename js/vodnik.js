// Vodnik za gradnjo, prilagojen projektu: etape, groba ocena stroškov, stroški, ki jih ponudba
// ne pokaže, Eko sklad, pasti in odločitve z roki. Vir znanja je docs/znanje-aplikacija.md
// (anonimizirano, brez imen, lokacij in financ lastnikov). Vsebina se prilagodi vrsti objekta,
// meram, etažnosti, naklonu parcele in ocenam iz analize OPN.
// Uporabljajo ga moj.html (kartica 3D modela), ogled.html (pas »Pregled projekta« ob 3D modelu)
// in js/izvoz.js (poglavje v izvoženem dokumentu za PDF).
//   NGVodnik.podatki(ctx) → {vrsta, etape, ocena, skriti, eko, pasti, odlocitve, opombe}
//   NGVodnik.html(ctx)    → HTML za stran (zložljivi razdelki)
//   NGVodnik.izvoz(ctx)   → <section> za izvoženi dokument
//   ctx = { objekt: {vrsta, dolzina, sirina, etaze, ...}, parcela: {naklon, area, zone_m2, hmax}, opn: rezultat opravila opn }
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const st = (x, d = 0) => (Number(x) || 0).toLocaleString("sl-SI", { minimumFractionDigits: d, maximumFractionDigits: d });
  const tisoc = (x) => st(Math.round(x / 1000));
  const razpon = (a, b) => `${tisoc(a)}–${tisoc(b)} tisoč €`;

  // €/m² neto za sam objekt (z DDV, brez parcele), groba ocena dec. 2026 [nizko, srednje, visoko]
  const VRSTE = {
    "zidanica": { ime: "zidanica", tozilnik: "zidanico", cena: [1400, 1700, 2200], prikljucki: [4000, 9000, 18000], bivanje: false },
    "enodružinska hiša": { ime: "enodružinska hiša", cena: [1900, 2300, 2900], prikljucki: [8000, 15000, 25000], bivanje: true },
    "počitniška hiša": { ime: "počitniška hiša", tozilnik: "počitniško hišo", cena: [1800, 2200, 2700], prikljucki: [5000, 11000, 20000], bivanje: false },
    "industrijski objekt": { ime: "industrijski objekt", cena: [900, 1300, 1900], prikljucki: [15000, 30000, 60000], bivanje: false },
    "pomožni objekt": { ime: "pomožni objekt", cena: [600, 900, 1300], prikljucki: [0, 2000, 5000], bivanje: false, majhen: true },
    "drugo": { ime: "objekt", cena: [1800, 2300, 2900], prikljucki: [5000, 12000, 22000], bivanje: false },
  };
  const vrstaIz = (v) => VRSTE[String(v || "").toLowerCase()] ? String(v).toLowerCase() : (v ? "drugo" : "enodružinska hiša");

  // etažnost: K klet, P pritličje, 1 nadstropje, M mansarda (≈ 0,6 uporabne površine)
  function etaze(e) {
    const s = String(e || "").toUpperCase();
    if (!s) return { n: 1, klet: false, opis: "" };
    let n = 0;
    for (const d of s.split("+")) n += d.trim() === "M" ? 0.6 : 1;
    return { n: n || 1, klet: /(^|\+)K(\+|$)/.test(s), opis: s };
  }

  function podatki(ctx = {}) {
    const obj = ctx.objekt || {}, par = ctx.parcela || {}, opn = ctx.opn || null;
    const kljuc = vrstaIz(obj.vrsta), V = VRSTE[kljuc];
    const E = etaze(obj.etaze);
    const naklon = Number(par.naklon ?? par.slope);
    const imaNaklon = isFinite(naklon) && naklon > 0;
    const strmo = imaNaklon && naklon > 25, nagnjeno = imaNaklon && naklon > 10;
    const hmax = Number(par.hmax);
    const vrstice = (opn && opn.skladnost && opn.skladnost.vrstice) || [];
    const krsi = vrstice.filter((v) => v.ocena === "krsi"), preveri = vrstice.filter((v) => v.ocena === "preveri");
    const zid = kljuc === "zidanica", hisa = kljuc === "enodružinska hiša", majhen = !!V.majhen;

    // ---------------- etape
    const etape = [
      { ime: "Parcela in pogoji", cas: "1–2 mes.", kaj: [
        "lokacijska informacija občine (potrdi namensko rabo in pogoje OPN)",
        "geodetski načrt" + (nagnjeno ? " in geomehansko poročilo s sondažami" : ""),
        zid ? "dokaz o vinogradu ali trajnem nasadu, kot ga zahteva OPN" : "želje, zgornja meja proračuna",
      ] },
      { ime: "Idejna zasnova", cas: "teden do mesec", kaj: [
        "3D zasnova na dejanskem terenu (ta model) in preverba skladnosti z OPN",
        "popravki z glasom, dokler zasnova ne ustreza",
        hisa ? "odločitev o varčni hiši sNES+ še pred projektom (Eko sklad)" : "izbor izvajalca za spodnji del, če je teren zahteven",
      ] },
      { ime: majhen ? "Dokumentacija" : "Projekt za gradbeno dovoljenje (DGD)", cas: majhen ? "1–2 mes." : "2–5 mes.", kaj: majhen ? [
        "preverite, ali je objekt enostaven (brez dovoljenja) ali nezahteven (poenostavljen postopek) po uredbi o razvrščanju objektov",
        "za nezahteven objekt projektant pripravi DGD v manjšem obsegu",
      ] : [
        "pooblaščeni projektant iz zasnove pripravi DGD" + (hisa ? " z izkazom energijskih lastnosti" : ""),
        "mnenja: elektro, vodovod in kanalizacija, upravljavec ceste, po potrebi gozdarji ali vode",
      ] },
      { ime: "Gradbeno dovoljenje", cas: majhen ? "0–2 mes." : "2–4 mes.", kaj: [
        "vloga na upravni enoti",
        "komunalni prispevek občini (plača se pred izdajo dovoljenja)",
        "pravnomočnost, nato prijava začetka gradnje vsaj 8 dni prej in zakoličba",
      ] },
      { ime: "Gradnja", cas: majhen ? "1–3 mes." : zid ? "4–8 mes." : "6–10 mes.", kaj: [
        nagnjeno ? `izkop, oporni zidovi, hidroizolacija in drenaža (naklon ≈ ${st(naklon)} %)` : "izkop, temelji in talna plošča",
        E.klet ? "klet: hidroizolacija in odvod vode, preden se zasuje" : "konstrukcija, streha, okna in fasada",
        "inštalacije, zaključna dela, okolica in dostop",
      ] },
      { ime: "Zaključek", cas: "1–3 mes.", kaj: [
        "projekt izvedenih del (PID) in uporabno dovoljenje" + (majhen ? ", če je bilo dovoljenje potrebno" : ""),
        "vpis v kataster stavb" + (hisa ? ", hišna številka, vselitev" : ""),
      ] },
    ];
    const skupajCas = majhen ? "≈ 3–9 mesecev" : zid ? "≈ 1–1,5 leta" : "≈ 1,5–2,5 leta";

    // ---------------- groba ocena stroškov
    let ocena = null;
    const d = Number(obj.dolzina), s = Number(obj.sirina);
    if (d > 0 && s > 0) {
      const tloris = d * s, neto = tloris * E.n * 0.8;
      const obj3 = V.cena.map((c) => neto * c);
      const spodaj = (strmo ? [0.18, 0.25, 0.35] : nagnjeno ? [0.10, 0.15, 0.22] : [0.05, 0.08, 0.12]).map((f, i) => obj3[i] * f * (E.klet ? 1.25 : 1));
      const proj = (majhen ? [0.04, 0.06, 0.09] : [0.07, 0.09, 0.12]).map((f, i) => obj3[i] * f);
      const okol = [0.04, 0.06, 0.10].map((f, i) => obj3[i] * f);
      const skupine = [
        { ime: `Objekt (≈ ${st(neto)} m² neto)`, v: obj3 },
        { ime: nagnjeno ? "Breg: izkop, oporni zidovi, drenaža, temelji" : "Izkop, temelji, talna plošča", v: spodaj },
        { ime: "Projekti, geodet, geomehanik, nadzornik", v: proj },
        { ime: V.bivanje ? "Priključki, komunalni prispevek, MKČN" : "Elektrika ali sončna elektrarna, voda, odpadne vode, komunalni prispevek", v: V.prikljucki },
        { ime: "Dostop in okolica", v: okol },
      ];
      const vsota = [0, 1, 2].map((i) => skupine.reduce((a, g) => a + g.v[i], 0));
      const rez = vsota.map((x) => x * 0.15);
      skupine.push({ ime: "Rezerva 15 % (do geomehanike in geodetskega načrta)", v: rez });
      const skupaj = vsota.map((x, i) => x + rez[i]);
      ocena = { tloris, neto, etaze: E.opis, skupine, skupaj };
    }

    // ---------------- stroški, ki jih ponudba za objekt ne pokaže
    const skriti = [];
    if (nagnjeno) skriti.push(["Izkop, odvoz zemlje in oporni zidovi na bregu", strmo ? "največja neznanka proračuna" : "odvisno od geomehanike"]);
    if (E.klet) skriti.push(["Hidroizolacija, drenaža in odvod vode vkopane kleti", "pogosto ni v ponudbi za objekt"]);
    skriti.push(["Komunalni prispevek občini", "plača se pred gradbenim dovoljenjem"]);
    skriti.push([V.bivanje ? "Priključki elektrike, vode in kanalizacije" : "Elektrika: priključek ali sončna elektrarna z baterijo", "po soglasjih upravljavcev"]);
    skriti.push([V.bivanje ? "Mala čistilna naprava, če ni javne kanalizacije" : "Voda in odpadne vode: zbiralnik deževnice, greznica ali MKČN", "preverite vodovarstveno območje"]);
    skriti.push(["Dostop strojev in dobava materiala", "ozka ali strma pot pomeni manjše stroje in več ur"]);
    skriti.push(["Geodetski načrt, geomehanika, nadzornik", "nadzornik je pri gradbenem dovoljenju obvezen"]);
    if (hisa) skriti.push(["Kuhinja, svetila, oprema in selitev", "skoraj nikoli v ceni »na ključ«"]);
    skriti.push(["Spremembe med gradnjo", "vsaka sprememba po podpisu pogodbe stane več"]);

    // ---------------- Eko sklad
    const eko = hisa
      ? { da: true, besedilo: "Za novo enodružinsko hišo sta na voljo ugoden kredit in nepovratna spodbuda za skoraj pasivno hišo sNES+, če je hiša tako zasnovana že v projektu za gradbeno dovoljenje. Odločitev sodi v idejno zasnovo, vlogo oddate po pravnomočnem dovoljenju in pred gradnjo." }
      : { da: false, besedilo: `Kredit in spodbuda Eko sklada za varčne novogradnje sta namenjena stanovanjskim stavbam, zato za ${V.tozilnik || V.ime} praviloma nista na voljo. Smiselni so sončna elektrarna, če ni priključka, in zbiralnik deževnice.` };
    eko.besedilo += " Pogoje in roke vedno preverite na ekosklad.si, ker se spreminjajo.";

    // ---------------- pasti, prilagojene parceli in analizi OPN
    const pasti = [];
    for (const v of krsi.slice(0, 4)) pasti.push(["Neskladje z OPN: " + (v.oznaka || "pogoj"), `Zasnova: ${v.objekt || "–"}; OPN: ${v.zahteva || "–"}. Popravite zasnovo pred projektom.`, "zdaj"]);
    if (!opn) pasti.push(["Risanje brez preverjenih pogojev OPN", "Najprej preverite pogoje OPN in naročite lokacijsko informacijo občine.", "zdaj"]);
    else pasti.push(["Brez lokacijske informacije", "Samodejna analiza OPN ne nadomesti uradne lokacijske informacije občine.", "zdaj"]);
    if (strmo) pasti.push([`Brez geomehanike na naklonu ≈ ${st(naklon)} %`, "Oporni zidovi in temelji so največji razpon v proračunu. Geomehanik s sondažami naj bo pred projektom.", "zdaj"]);
    else if (nagnjeno) pasti.push(["Objekt, ki ne sledi terenu", `Na naklonu ≈ ${st(naklon)} % vsak meter vkopa podraži spodnji del.`, "zasnova"]);
    if (E.klet) pasti.push(["Voda v vkopani kleti", "Hidroizolacija, drenaža za zidom in odvod vode pred vhodom sodijo v projekt, ne na gradbišče.", "projekt"]);
    if (hmax >= 500) pasti.push(["Snežna obtežba", `Teren sega do ≈ ${st(hmax)} m n. m.: snegobrani, vhod ne pod kapjo, statika strehe.`, "projekt"]);
    pasti.push(["Dostop za stroje in dobavo", "Izvajalec naj si dostop ogleda pred pogodbo; tovornjak in avtodvigalo morata priti do gradbišča.", "pogodba"]);
    if (zid) pasti.push(["Uporaba kot hiša za bivanje", "Po OPN je zidanica namenjena vinogradništvu, ne stalnemu bivanju.", "zasnova"]);
    if (kljuc === "počitniška hiša") pasti.push(["Namenska raba za počitniško hišo", "Ponekod OPN počitniških hiš ne dovoli ali jih omeji na posebna območja.", "zdaj"]);
    if (majhen) pasti.push(["Napačna vrsta objekta", "Če objekt preseže mere enostavnega ali nezahtevnega objekta, potrebuje polno gradbeno dovoljenje.", "zdaj"]);
    if (hisa) pasti.push(["Varčna hiša odločena prepozno", "Pogoje sNES+ je treba upoštevati že v DGD; kasneje spodbude ne dobite.", "zasnova"]);
    pasti.push(["Avans brez zavarovanja", "Avans plačajte le z bančno garancijo, plačila po opravljenih fazah.", "pogodba"]);

    // ---------------- odločitve z roki
    const odlocitve = [
      ["Lokacijska informacija in pogoji OPN", "zdaj", "brez nje lahko rišete objekt, ki ga ni mogoče dovoliti"],
      ["Tloris, etažnost in lega na parceli", "idejna zasnova", "odloča o izkopu, odmikih in ceni"],
    ];
    if (nagnjeno) odlocitve.push(["Geomehanika s sondažami", "pred DGD", "določi temelje, oporne zidove in rezervo"]);
    if (hisa) odlocitve.push(["sNES+ da ali ne", "idejna zasnova", "kredit in spodbuda Eko sklada"]);
    odlocitve.push(["Elektrika, voda, odpadne vode", "DGD", "soglasja in strošek priključkov"]);
    odlocitve.push(["Izbira izvajalca po enotnem popisu (vsaj 3 ponudbe)", "pred pogodbo", "primerljive cene, 5–15 % prihranka"]);
    odlocitve.push(["Nadzornik", "pred gradnjo", "neodvisen nadzor kakovosti"]);

    const opombe = [];
    if (preveri.length) opombe.push(`Za preveriti v OPN: ${preveri.map((v) => v.oznaka).filter(Boolean).slice(0, 6).join(", ")}.`);
    if (!ocena) opombe.push("Za grobo oceno stroškov vpišite dolžino, širino in etažnost objekta.");

    return { vrsta: kljuc, imeVrste: V.ime, naklon: imaNaklon ? naklon : null, etape, skupajCas, ocena, skriti, eko, pasti, odlocitve, opombe };
  }

  const NUJNO = { zdaj: "zdaj", zasnova: "zasnova", projekt: "projekt", pogodba: "pogodba" };
  const uvod = (P) => `Vodnik za vaš projekt: ${esc(P.imeVrste)}${P.ocena && P.ocena.etaze ? " " + esc(P.ocena.etaze) : ""}${P.ocena ? `, tloris ${st(P.ocena.tloris)} m²` : ""}${P.naklon != null ? `, naklon parcele ≈ ${st(P.naklon)} %` : ""}. Skupaj realno ${esc(P.skupajCas)}.`;
  const tabelaOcene = (P, cls, n = "vd-n") => !P.ocena ? "" : `<table class="${cls}"><thead><tr><th>Skupina</th><th class="${n}">Nizko</th><th class="${n}">Srednje</th><th class="${n}">Visoko</th></tr></thead>
    <tbody>${P.ocena.skupine.map((g) => `<tr><td>${esc(g.ime)}</td>${g.v.map((x) => `<td class="${n}">${tisoc(x)}</td>`).join("")}</tr>`).join("")}</tbody>
    <tfoot><tr><th>Skupaj (tisoč €)</th>${P.ocena.skupaj.map((x) => `<th class="${n}">${tisoc(x)}</th>`).join("")}</tr></tfoot></table>`;

  function html(ctx) {
    const P = podatki(ctx);
    const etape = P.etape.map((e) => `<li><b>${esc(e.ime)}</b> <span class="vd-m">${esc(e.cas)}</span><span class="vd-cl">${e.kaj.map(esc).join(" · ")}</span></li>`).join("");
    return `<div class="vd">
      <p>${uvod(P)}</p>
      <details open><summary>Šest etap</summary><ol class="vd-et">${etape}</ol></details>
      <details${P.ocena ? " open" : ""}><summary>Kam gre denar${P.ocena ? `: ≈ ${razpon(P.ocena.skupaj[0], P.ocena.skupaj[2])}` : ""}</summary>
        ${P.ocena ? `${tabelaOcene(P, "vd-tab")}<p class="vd-m">Groba ocena z DDV, brez parcele, iz cen na m² za podobno gradnjo. Ni ponudba.</p>` : '<p class="vd-m">Za oceno vpišite dolžino, širino in etažnost objekta.</p>'}</details>
      <details><summary>Stroški, ki jih ponudba ne pokaže</summary><ul class="vd-ul">${P.skriti.map(([a, b]) => `<li>${esc(a)}<span class="vd-cl">${esc(b)}</span></li>`).join("")}</ul></details>
      <details><summary>Eko sklad</summary><p class="vd-eko ${P.eko.da ? "da" : "ne"}">${esc(P.eko.besedilo)}</p></details>
      <details open><summary>Pasti za ta projekt (${P.pasti.length})</summary><ol class="vd-ul">${P.pasti.map(([a, b, n]) => `<li><b>${esc(a)}</b> <span class="vd-r ${n}">${NUJNO[n] || ""}</span><span class="vd-cl">${esc(b)}</span></li>`).join("")}</ol></details>
      <details><summary>Odločitve z roki</summary><table class="vd-tab"><thead><tr><th>Odločitev</th><th>Rok</th></tr></thead><tbody>${P.odlocitve.map(([a, r, z]) => `<tr><td>${esc(a)}<span class="vd-cl">${esc(z)}</span></td><td class="vd-nw">${esc(r)}</td></tr>`).join("")}</tbody></table></details>
      ${P.opombe.map((o) => `<p class="vd-m">${esc(o)}</p>`).join("")}
    </div>`;
  }

  function izvoz(ctx) {
    const P = podatki(ctx);
    const etape = P.etape.map((e, i) => `<tr><td><b>${i + 1}. ${esc(e.ime)}</b></td><td class="nw">${esc(e.cas)}</td><td>${e.kaj.map(esc).join("; ")}</td></tr>`).join("");
    return `<section class="vodnik"><h2>9. Vodnik za gradnjo</h2>
      <p>${uvod(P)}</p>
      <h3>Etape</h3><table class="tab"><thead><tr><th>Etapa</th><th>Trajanje</th><th>Kaj vas čaka</th></tr></thead><tbody>${etape}</tbody></table>
      <h3>Kam gre denar${P.ocena ? `: ≈ ${razpon(P.ocena.skupaj[0], P.ocena.skupaj[2])}` : ""}</h3>
      ${P.ocena ? `${tabelaOcene(P, "tab", "d")}<p class="mut small">Groba ocena z DDV, brez parcele, iz cen na m² za podobno gradnjo. Ni ponudba.</p>` : '<p class="mut">Mere objekta niso vpisane, zato groba ocena stroškov ni izračunana.</p>'}
      <h3>Stroški, ki jih ponudba za objekt ne pokaže</h3><ul>${P.skriti.map(([a, b]) => `<li>${esc(a)} <span class="mut">(${esc(b)})</span></li>`).join("")}</ul>
      <h3>Eko sklad</h3><p>${esc(P.eko.besedilo)}</p>
      <h3>Pasti za ta projekt</h3><ol>${P.pasti.map(([a, b, n]) => `<li><b>${esc(a)}</b> <span class="mut">[${NUJNO[n] || ""}]</span> ${esc(b)}</li>`).join("")}</ol>
      <h3>Odločitve z roki</h3><table class="tab"><thead><tr><th>Odločitev</th><th>Rok</th><th>Zakaj je pomembno</th></tr></thead><tbody>${P.odlocitve.map(([a, r, z]) => `<tr><td>${esc(a)}</td><td class="nw">${esc(r)}</td><td>${esc(z)}</td></tr>`).join("")}</tbody></table>
      ${P.opombe.map((o) => `<p class="mut small">${esc(o)}</p>`).join("")}
      <p class="mut small">Trajanja in zneski so ocene. Vodnik ne nadomesti projektanta, lokacijske informacije in ponudb izvajalcev.</p></section>`;
  }

  const css = `
.vd details{border-top:1px solid var(--pg-line,rgba(127,127,127,.3));padding:6px 0}
.vd summary{cursor:pointer;font-weight:600;font-size:14px;padding:4px 0}
.vd-et,.vd-ul{margin:4px 0;padding-left:20px;font-size:13.5px}
.vd-et li,.vd-ul li{margin:6px 0}
.vd-cl{display:block;font-size:12.5px;opacity:.75;margin-top:2px}
.vd-m{font-size:12.5px;opacity:.75}
.vd-tab{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0}
.vd-tab th,.vd-tab td{text-align:left;vertical-align:top;padding:5px 6px;border-bottom:1px solid var(--pg-line,rgba(127,127,127,.3))}
.vd-tab tfoot th{border-top:2px solid var(--pg-line,rgba(127,127,127,.45));border-bottom:0}
.vd-n{text-align:right!important;font-variant-numeric:tabular-nums;white-space:nowrap}.vd-nw{white-space:nowrap}
.vd-r{display:inline-block;font-size:11px;font-weight:600;border-radius:999px;padding:1px 8px;background:rgba(127,127,127,.15)}
.vd-r.zdaj{background:#fbe6e4;color:#b42318}.vd-r.zasnova{background:#fff3d6;color:#7a5200}
.vd-eko{font-size:13.5px;padding:10px 12px;border-radius:10px;background:rgba(127,127,127,.12)}.vd-eko.da{background:#e3f3ea;color:#145a31}`;

  window.NGVodnik = { podatki, html, izvoz, css };
})();
