// Kratko PDF poročilo projekta, sestavljeno v brskalniku (jsPDF iz js/vendor, naloži se šele ob izvozu).
// Naslovnica s parcelo in sliko, skladnost z OPN, tlorisi, pogledi, notranjost, gozdni vrt s cenami.
//   NGIzvozPdf.sestavi({projekt, opn, z3d, vrt, slike, deli, primer}) → Uint8Array
(() => {
  "use strict";
  const INK = "#4a2f22", MUT = "#6b4f3f", LINE = "#e2d0b3", BRICK = "#b35234", BG = "#fbf6ec", SOFT = "#f1e4cf";
  const X0 = 16, SIR = 178, VRH = 20, DNO = 276;  // mm, A4 pokončno
  let knjiznica = null;
  function nalozi() {
    if (!knjiznica) knjiznica = (async () => {
      if (!window.jspdf) await new Promise((ok, ne) => { const s = document.createElement("script"); s.src = "js/vendor/jspdf.umd.min.js?v=4.2.1"; s.onload = ok; s.onerror = () => ne(new Error("Knjižnice za PDF ni bilo mogoče naložiti.")); document.head.append(s); });
      return Promise.all(["inter-400", "inter-650", "archivo-800"].map(async (i) => {
        const r = await fetch(`js/vendor/${i}.ttf`); if (!r.ok) throw new Error("Pisave za PDF ni bilo mogoče naložiti.");
        let b = ""; for (const x of new Uint8Array(await r.arrayBuffer())) b += String.fromCharCode(x); return [i, btoa(b)];
      }));
    })().catch((e) => { knjiznica = null; throw e; });
    return knjiznica;
  }
  // pisavi imata latinico s šumniki; znakov, ki jih nimata (npr. emoji), ne pišemo
  const cisto = (t) => String(t ?? "").normalize("NFC").replace(/[\t\n\r]+/g, " ").replace(/[^\x20-\x7e\u00a0-\u017f\u2013\u2014\u2018-\u201a\u201c-\u201e\u2022\u2026\u20ac\u2190-\u2193\u2212\u2248\u2264\u2265]/g, "").trim();

  async function sestavi({ projekt, opn, z3d, vrt, slike = [], deli = {}, primer }) {
    const pisave = await nalozi(), I = window.NGIzvoz;
    const doc = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
    for (const [i, b] of pisave) { doc.addFileToVFS(i + ".ttf", b); doc.addFont(i + ".ttf", i, "normal"); }
    const n = projekt.nastavitve || {}, naziv = cisto(projekt.naziv) || "Projekt", o = opn && opn.parcela, kje = cisto(I.kjeJe(n.parcela || {}, o));
    const dan = new Date().toLocaleDateString("sl-SI", { day: "numeric", month: "long", year: "numeric" });
    doc.setProperties({ title: naziv, subject: "Idejna zasnova", creator: "Zgradimo, novogradnja.fotra.net" });
    let y = VRH;
    const pis = (f, v, b = INK) => { doc.setFont(f, "normal"); doc.setFontSize(v); doc.setTextColor(b); };
    const N = "inter-400", K = "inter-650", H = "archivo-800";
    const vrstice = (t, w) => doc.splitTextToSize(cisto(t), w);
    const visina = (v) => v * 0.3528 * 1.38;  // pt → mm z razmikom
    const prostor = (h) => { if (y + h > DNO) { doc.addPage(); y = VRH; } };
    function odstavek(t, { f = N, v = 10, b = INK, x = X0, w = SIR, za = 2.5 } = {}) {
      pis(f, v, b);
      for (const r of vrstice(t, w)) { prostor(visina(v)); pis(f, v, b); doc.text(r, x, y + visina(v) * 0.75); y += visina(v); }
      y += za;
    }
    // poglavje se začne na isti strani, če je zanj še dovolj prostora
    function poglavje(t, h = 50) { if (y > VRH) y += 6; prostor(h); pis(H, 17); doc.text(t, X0, y + 6); y += 9; doc.setDrawColor(BRICK); doc.setLineWidth(0.7); doc.line(X0, y, X0 + 18, y); y += 5; }
    // slika zapolni okvir, odvečno se odreže
    function slika(s, x, yy, w, h) {
      const m = Math.max(w / s.w, h / s.h), sw = s.w * m, sh = s.h * m;
      doc.saveGraphicsState(); doc.rect(x, yy, w, h, null); doc.clip(); doc.discardPath();
      doc.addImage(s.src, "JPEG", x - (sw - w) / 2, yy - (sh - h) / 2, sw, sh, s.id, "FAST");
      doc.restoreGraphicsState();
    }
    function napis(t, x, yy, w) { pis(N, 8.5, MUT); doc.text(vrstice(t, w)[0] || "", x, yy); }

    // ---------------- naslovnica
    doc.setFillColor(BG); doc.rect(0, 0, 210, 297, "F");
    const zn = (tocke, sir, b) => { doc.setDrawColor(b); doc.setLineWidth(sir * 0.16); doc.setLineCap("round"); doc.setLineJoin("round"); const [a, ...r] = tocke.map(([p, q]) => [X0 + p * 0.16, 15 + q * 0.16]); let z = a; doc.lines(r.map((t) => { const d = [t[0] - z[0], t[1] - z[1]]; z = t; return d; }), a[0], a[1], [1, 1], "S", false); };
    zn([[6, 58], [6, 27], [32, 6], [58, 27], [58, 58]], 6, INK); zn([[18, 58], [18, 33.5], [32, 22], [46, 33.5], [46, 58]], 6, INK);
    doc.setFillColor(BRICK); doc.lines([[0, -3.1], [0.8, -0.65], [0.8, 0.65], [0, 3.1]], X0 + 4.32, 24.75, [1, 1], "F", true);
    pis(H, 14); doc.text("Zgradimo", X0 + 13, 22); pis(N, 9, MUT); doc.text(`Idejna zasnova · ${dan}`, X0 + SIR, 22, { align: "right" });
    const glavna = slike.find((s) => s.vrsta === "pogled") || slike[0];
    y = 34;
    if (glavna) { slika(glavna, X0, y, SIR, 118); y += 118; }
    y += 13; pis(H, 28); const nas = doc.splitTextToSize(naziv, SIR).slice(0, 2); for (const r of nas) { doc.text(r, X0, y); y += 11; }
    y -= 3; if (kje) { pis(N, 12, MUT); doc.text(vrstice(kje, SIR)[0], X0, y); y += 8; }
    if (primer) { pis(K, 9, BRICK); doc.text("Predstavitveni primer", X0, y); y += 6; }
    // ključni podatki
    const kart = []; const sk = opn && opn.skladnost;
    if (deli.parcela !== false) kart.push(...I.podatkiParcele(n, opn, z3d, vrt).filter(([k]) => !/občina|Občina|Številka/.test(k)));
    if (deli.opn !== false && sk && sk.skupna_ocena) kart.push(["Skladnost z OPN", sk.skupna_ocena]);
    kart.push(...I.podatkiObjekta(n));
    const mesta = Math.floor((262 - y) / 15) * 2; let yk = y + 2;
    kart.slice(0, mesta).forEach(([k, v], i) => {
      const x = X0 + (i % 2) * (SIR / 2 + 2), w = SIR / 2 - 2;
      doc.setDrawColor(LINE); doc.setLineWidth(0.3); doc.line(x, yk, x + w, yk);
      pis(N, 8, MUT); doc.text(cisto(k), x, yk + 4.4); pis(K, 10); const vr = vrstice(v, w); doc.text(vr.length > 1 ? vr[0].replace(/[\s,;]*$/, "") + " …" : vr[0] || "", x, yk + 9.6);
      if (i % 2) yk += 14.5;
    });
    pis(N, 8, MUT); doc.text(vrstice("Idejna zasnova, ni projekt za gradbeno dovoljenje. Pogoje OPN pred gradnjo preverite z lokacijsko informacijo občine in s projektantom.", SIR), X0, 279);

    const nova = () => { doc.addPage(); y = VRH; }; let zacetek = true;
    const zacni = () => { if (zacetek) { nova(); zacetek = false; } };

    // ---------------- parcela in OPN
    if (deli.parcela !== false) {
      const v = I.podatkiParcele(n, opn, z3d, vrt);
      if (v.length) { zacni(); poglavje("Parcela"); tabela([44, SIR - 44], null, v.map(([k, x]) => [{ t: k, b: MUT }, { t: x }])); odstavek("Viri: meja in kataster GURS, namenska raba PIS (OPN), teren ARSO in GURS.", { v: 8, b: MUT }); }
    }
    if (deli.opn !== false) {
      zacni(); poglavje("Skladnost z OPN", 60);
      if (!sk) odstavek("Pogoji OPN za ta projekt še niso bili preverjeni.", { b: MUT });
      else {
        const OC = { ok: ["skladno", "#205c20"], krsi: ["krši pogoj", "#8a1f12"], preveri: ["preveri", "#7a5200"] }, su = cisto(sk.skupna_ocena);
        odstavek(`Skupna ocena: ${su}`, { f: K, v: 11, b: su === "skladno" ? "#205c20" : /^ni/.test(su) ? "#8a1f12" : "#7a5200" });
        if (opn.pogoji && opn.pogoji.povzetek) odstavek(opn.pogoji.povzetek);
        tabela([36, 42, 78, 22], ["Parameter", "Zasnova", "Pogoj (člen)", "Ocena"], (sk.vrstice || []).map((r) => { const [t, b] = OC[r.ocena] || OC.preveri; return [{ t: r.oznaka, f: K }, { t: r.objekt }, { t: cisto(r.zahteva) + (r.clen ? ` (${cisto(r.clen)})` : "") }, { t, b, f: K }]; }));
        const pos = (opn.pogoji && opn.pogoji.posebni_pogoji_parcele) || [];
        if (pos.length) { prostor(16); odstavek("Kaj morate še zagotoviti", { f: K, v: 10.5, za: 1 }); for (const x of pos) { prostor(6); pis(N, 9.5); doc.text("•", X0, y + 3.6); odstavek(x, { v: 9.5, x: X0 + 4, w: SIR - 4, za: 1 }); } }
      }
    }
    function tabela(sir, glava, vrst) {
      const vr = (celice, glav) => {
        const P = celice.map((c, i) => { pis(c.f || N, 9); return vrstice(c.t, sir[i] - 4); }), h = Math.max(...P.map((p) => p.length)) * visina(9) + 2.6;
        if (y + h > DNO) { doc.addPage(); y = VRH; if (glava && !glav) vr(glava.map((t) => ({ t, f: K })), true); }
        if (glav) { doc.setFillColor(SOFT); doc.rect(X0, y, SIR, h, "F"); }
        let x = X0; P.forEach((p, i) => { const c = celice[i]; pis(c.f || N, 9, c.b || INK); p.forEach((t, k) => doc.text(t, c.d ? x + sir[i] - 2 : x + 2, y + 1.3 + visina(9) * (k + 0.76), c.d ? { align: "right" } : undefined)); x += sir[i]; });
        y += h; doc.setDrawColor(LINE); doc.setLineWidth(0.2); doc.line(X0, y, X0 + SIR, y);
      };
      if (glava) vr(glava.map((t) => ({ t, f: K })), true);
      vrst.forEach((c) => vr(c)); y += 3;
    }

    // ---------------- slike
    const mreza = (naslov, sez, stolpci) => {
      if (!sez.length) return; zacni();
      const w = (SIR - (stolpci - 1) * 5) / stolpci, h = w * 2 / 3; poglavje(naslov, h + 26);
      for (let i = 0; i < sez.length; i += stolpci) { prostor(h + 8); sez.slice(i, i + stolpci).forEach((s, k) => { const x = X0 + k * (w + 5); slika(s, x, y, w, h); napis(s.naslov.replace(/^Tloris: /, ""), x, y + h + 4.2, w); }); y += h + 9; }
    };
    const tlorisi = slike.filter((s) => s.vrsta === "tloris");
    if (tlorisi.length) {
      // pokončna tlorisa gresta drug ob drugega
      if (tlorisi.length > 1 && tlorisi.every((s) => s.h / s.w > 0.85)) {
        const w = (SIR - 5) / 2, h = w * Math.max(...tlorisi.map((s) => s.h / s.w)); zacni(); poglavje("Tlorisi", h + 26);
        for (let i = 0; i < tlorisi.length; i += 2) { prostor(h + 8); tlorisi.slice(i, i + 2).forEach((s, k) => { const x = X0 + k * (w + 5), v = w * s.h / s.w; doc.addImage(s.src, "JPEG", x, y, w, v, s.id, "FAST"); napis(s.naslov.replace(/^Tloris: /, ""), x, y + v + 4.2, w); }); y += h + 9; }
        tlorisi.length = 0;
      }
    }
    if (tlorisi.length) {
      const visine = tlorisi.map((s) => Math.min(105, SIR * s.h / s.w)); zacni(); poglavje("Tlorisi", visine[0] + 26);
      tlorisi.forEach((s, i) => { const h = visine[i], w = h * s.w / s.h; prostor(h + 9); doc.addImage(s.src, "JPEG", X0, y, w, h, s.id, "FAST"); napis(s.naslov.replace(/^Tloris: /, ""), X0, y + h + 4.2, SIR); y += h + 10; });
    }
    mreza("Pogledi", slike.filter((s) => ["pogled", "prerez", "izkop"].includes(s.vrsta) && (s !== glavna || slike.length === 1)), 2);
    mreza("Notranjost", slike.filter((s) => s.vrsta === "notranjost"), 2);

    // ---------------- gozdni vrt
    if (deli.vrt !== false && vrt && vrt.plan) {
      const R = I.rastline(vrt.plan), iz = vrt.rezultat && vrt.rezultat.izbor; zacni(); poglavje("Gozdni vrt", 60);
      if (iz && iz.povzetek) odstavek(iz.povzetek);
      tabela([40, 100, 14, 24], ["Sloj", "Rastline", "Kosov", "Cena"], R.skupine.map((g) => [{ t: I.SLOJ[g.k] || g.k, f: K }, { t: g.vrste.map((v) => `${v.sp} ${v.n}×`).join(", ") }, { t: String(g.vrste.reduce((a, v) => a + v.n, 0)), d: true }, { t: I.eur(Math.round(g.vsota)), d: true }])
        .concat([[{ t: "Skupaj", f: K }, { t: "" }, { t: String(R.n), f: K, d: true }, { t: I.eur(Math.round(R.sk)), f: K, d: true }]]));
      odstavek("Cene so okvirne, brez dostave in sajenja.", { v: 8, b: MUT });
    }

    // ---------------- noga
    const st = doc.getNumberOfPages();
    for (let i = 2; i <= st; i++) { doc.setPage(i); doc.setDrawColor(LINE); doc.setLineWidth(0.3); doc.line(X0, 284, X0 + SIR, 284); pis(N, 8, MUT); doc.text(vrstice(`${naziv} · idejna zasnova · novogradnja.fotra.net`, 150)[0], X0, 289); doc.text(`${i} / ${st}`, X0 + SIR, 289, { align: "right" }); }
    return new Uint8Array(doc.output("arraybuffer"));
  }
  // knjižnica, pisave in čiščenje besedila tudi za načrt instalacij (js/izvoz-instalacije.js)
  window.NGIzvozPdf = { sestavi, osnova: async () => ({ pisave: await nalozi(), cisto }) };
})();
