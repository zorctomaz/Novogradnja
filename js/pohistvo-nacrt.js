// Podroben 3D načrt enega kosa pohištva: okno čez cel zaslon v konfiguratorju (ogled.html), odpre ga gumb »Podroben 3D načrt«
// na plošči »Pohištvo«. Riše iste plošče kot popis za razrez (js/pohistvo-izracun.js) in doda okovje, mere, odpiranje in razstavljanje.
// okovje() in skupine() sta brez DOM in brez Three.js, ker jima src/pohistvo.test.js preveri, da se število ujema s popisom.
(() => {
  const P = typeof module !== "undefined" && module.exports ? require("./pohistvo-izracun.js") : globalThis.NGPohistvoIzracun, T = P.T;
  const THREE_URL = "https://cdn.jsdelivr.net/npm/three@0.160.0/";   // ogled.html ima zanj importmap, ker ga OrbitControls uvozi kot »three«
  const spona = "Odmična spona z blažilcem", konfirmat = "Konfirmat vijak 7 × 50 mm";
  const jeVrata = (q) => q.ime === "Vrata", jeCelo = (q) => q.ime === "Čelo predala", jePredal = (q) => jeCelo(q) || / predala$/.test(q.ime);
  const enakomerno = (a, b, n) => [...Array(n)].map((_, i) => (n < 2 ? (a + b) / 2 : a + (b - a) * i / (n - 1)));

  // enaki deli so ena pozicija načrta: { st, ime, deli: [indeksi] }, isti ključ kot v popisu
  function skupine(r) {
    const v = new Map();
    r.deli.forEach((q, i) => { const k = [q.ime, q.mat, q.dol, q.sir, q.robovi].join("|"); if (!v.has(k)) v.set(k, { st: v.size + 1, ime: q.ime, deli: [] }); v.get(k).deli.push(i); });
    return [...v.values()];
  }
  // vrata imajo spone na zunanjem robu para: soda levo, liha desno (ročaj je na nasprotni strani)
  const vrataLevo = (r, i) => r.deli.filter(jeVrata).indexOf(r.deli[i]) % 2 === 0;

  // vidno okovje: { ime, id: isti kos okovja, del: plošča, s katero se premika, b: [x, y, z, dx, dy, dz], os: os valja ali -1 za kvader }
  function okovje(r) {
    const D = r.deli, k = r.kos, [S, V, G] = k.mere, v = []; let id = 0;
    const najdi = (...imena) => D.map((q, i) => i).filter((i) => imena.includes(D[i].ime));
    const daj = (ime, del, b, os = -1, isti) => v.push({ ime, id: isti ? id : ++id, del, b, os });
    // vijak skozi ploščo »del«: točka glave, os in smer
    const vijak = (del, x, y, z, os, smer) => { const c = [x, y, z], b = [x - 3.5, y - 3.5, z - 3.5, 7, 7, 7]; b[os] = smer > 0 ? c[os] : c[os] - 50; b[3 + os] = 50; daj(konfirmat, del, b, os); };
    const drsnik = (del, x, z) => daj("Drsnik za nogo", del, [x - 9, -4, z - 9, 18, 4, 18], 1);

    if (k.tip === "miza") {
      const [l, d] = najdi("Stranica"), [vez] = najdi("Hrbtna vez"), [oj] = najdi("Ojačitev pod ploščo"), t = V - T, a = D[l].b[0] + T, b = D[d].b[0], nog = "Kotnik za pritrditev mizne plošče";
      for (const i of [vez, oj]) { const q = D[i].b, y = [q[1] + 20, q[1] + q[4] - 20]; for (const h of y) { vijak(l, D[l].b[0], h, q[2] + T / 2, 0, 1); vijak(d, D[d].b[0] + T, h, q[2] + T / 2, 0, -1); } }
      const kot = (del, x, z, vb) => { daj(nog, del, [x, t - 2, z, 30, 2, 30]); daj(nog, del, vb, -1, true); };
      for (const z of enakomerno(G * 0.35, G * 0.65, 2)) { kot(l, a, z, [a, t - 30, z, 2, 28, 30]); kot(d, b - 30, z, [b - 2, t - 30, z, 2, 28, 30]); }
      for (const x of enakomerno(a + (b - a) * 0.3, a + (b - a) * 0.7 - 30, 2)) { const z = D[vez].b[2] + T, f = D[oj].b[2]; kot(vez, x, z, [x, t - 30, z, 30, 28, 2]); kot(oj, x, f - 30, [x, t - 30, f - 2, 30, 28, 2]); }
      for (const i of [l, d]) for (const z of [70, G - 70]) drsnik(i, D[i].b[0] + T / 2, z);
      return v;
    }
    if (k.tip === "postelja") {
      const [vz] = najdi("Vzglavje"), [vn] = najdi("Vznožje"), [op] = najdi("Srednja opora");
      for (const [i, z] of [[vz, T], [vn, G - T - 20]]) for (const x of [T, S - T - 20]) daj("Posteljni vezni okov (par)", i, [x, 30, z, 20, 110, 20]);
      for (const [i, z] of [[vz, T / 2], [vn, G - T / 2]]) for (const x of [60, S / 2, S - 60]) drsnik(i, x, z);
      if (op !== undefined) for (const z of [T, G - T - 30]) for (const x of [S / 2 - T / 2 - 30, S / 2 + T / 2]) daj("Kotnik za srednjo oporo", op, [x, 80, z, 30, 40, 30]);
      return v;
    }

    const stene = najdi("Stranica", "Vmesna stena"), [l, d] = najdi("Stranica"), vmes = najdi("Vmesna stena"), [vrh] = najdi("Strop", "Zgornja plošča"), [dno] = najdi("Dno"), [pod] = najdi("Podnožje");
    const s = D[l].b, z = enakomerno(s[2] + 50, s[2] + s[5] - 50, G > 400 ? 3 : 2);
    for (const h of z) {
      for (const i of D[vrh].ime === "Strop" ? [dno, vrh] : [dno]) { const y = D[i].b[1] + T / 2; vijak(l, 0, y, h, 0, 1); vijak(d, S, y, h, 0, -1); }
      if (D[vrh].ime !== "Strop") for (const i of [l, d]) vijak(vrh, D[i].b[0] + T / 2, V, h, 1, -1);
      for (const i of vmes) { const x = D[i].b[0] + T / 2; vijak(vrh, x, V, h, 1, -1); vijak(dno, x, D[dno].b[1], h, 1, 1); }
    }
    const p = D[pod].b; for (const y of [20, p[4] - 20]) { vijak(l, 0, y, p[2] + T / 2, 0, 1); vijak(d, S, y, p[2] + T / 2, 0, -1); }
    for (const i of [l, d]) for (const h of [s[2] + 40, s[2] + s[5] - 40]) drsnik(i, D[i].b[0] + T / 2, h);
    for (const i of vmes) for (const o of [-40, 40]) drsnik(pod, D[i].b[0] + T / 2 + o, p[2] + T / 2);
    if (V >= 600) for (const x of enakomerno(60, S - 100, Math.max(2, vmes.length + 2))) { const ime = "Kotnik za pritrditev v steno (proti prevrnitvi)"; daj(ime, vrh, [x, V, 0, 40, 2, 40]); daj(ime, vrh, [x, V, 0, 40, 40, 2], -1, true); }

    D.forEach((q, i) => {
      const [x, y, zq, w, h, g] = q.b;
      if (q.ime === "Polica") for (const c of [x - 1, x + w - 9]) for (const e of [zq + 60, zq + g - 60]) daj("Nosilec police", i, [c, y - 6, e - 3, 10, 6, 6], 0);
      if (q.mat === "drog") for (const c of [x - 2, x + w - 2]) daj("Nosilec droga", i, [c, y - 5, zq - 5, 4, 35, 35], 0);
      if (jeVrata(q)) {
        const levo = vrataLevo(r, i), rob = levo ? x : x + w, n = h <= 900 ? 2 : h <= 1600 ? 3 : h <= 2000 ? 4 : 5;
        const st = stene.reduce((a, b) => (Math.abs(D[b].b[0] + T / 2 - rob) < Math.abs(D[a].b[0] + T / 2 - rob) ? b : a)), px = levo ? D[st].b[0] + T : D[st].b[0] - 14;
        const police = D.filter((o) => o.ime === "Polica" && o.b[0] < x + w && o.b[0] + o.b[3] > x).map((o) => o.b[1] + T / 2);
        for (const c0 of enakomerno(y + 100, y + h - 100, n)) {
          const ob = police.find((o) => Math.abs(o - c0) < 45), c = ob === undefined ? c0 : ob + (c0 >= ob && c0 < y + h - 150 ? 45 : -45);   // spona ne sme biti v višini police
          daj(spona, i, [levo ? x + 5 : x + w - 40, c - 17.5, zq - 1, 35, 35, 13], 2);
          daj(spona, st, [px, c - 9, zq - 75, 14, 18, 72], -1, true);
        }
        const o = Math.min(160, h / 2); daj("Ročaj", i, [levo ? x + w - 42 : x + 30, y + h / 2 - Math.min(80, h / 4), zq + g, 12, o, 20]);
      }
      if (jeCelo(q)) {
        daj("Ročaj", i, [x + w / 2 - 70, y + h / 2 - 6, zq + g, 140, 12, 20]);
        // čelu v D sledijo stranici, prednja in zadnja stran ter dno istega predala
        const [a, b, c, e] = [1, 2, 3, 4].map((o) => i + o), A = D[a].b, B = D[b].b, my = A[1] + A[4] / 2, ime = r.okovje.find((o) => o.ime.startsWith("Kroglično vodilo")).ime;
        const stena = (f) => stene.find((o) => Math.abs(D[o].b[0] + T - f) < 1 || Math.abs(D[o].b[0] - f) < 1);
        daj(ime, a, [A[0] - 6, my - 20, A[2], 6, 40, A[5]]); daj(ime, stena(A[0] - 13), [A[0] - 13, my - 22, A[2], 6, 44, A[5]], -1, true);
        daj(ime, b, [B[0] + T, my - 20, B[2], 6, 40, B[5]], -1, true); daj(ime, stena(B[0] + T + 13), [B[0] + T + 7, my - 22, B[2], 6, 44, B[5]], -1, true);
        for (const o of [c, e]) for (const f of [0.25, 0.75]) { const yy = D[o].b[1] + D[o].b[4] * f, zz = D[o].b[2] + T / 2; vijak(a, A[0], yy, zz, 0, 1); vijak(b, B[0] + T, yy, zz, 0, -1); }
      }
    });
    return v;
  }

  // mere načrta: { a, b: krajišči, mm, notri: vidna samo, ko je notranjost odprta }
  function mere(r, odmik) {
    const D = r.deli, [S, V, G] = r.kos.mere, v = [], m = (a, b, notri = false) => { const mm = Math.hypot(...a.map((x, i) => x - b[i])); if (mm >= (notri ? 100 : 40)) v.push({ a, b, mm: Math.round(mm * 2) / 2, notri }); };
    m([0, 0, G + odmik], [S, 0, G + odmik]); m([-odmik, 0, G], [-odmik, V, G]); m([S + odmik, 0, 0], [S + odmik, 0, G]);
    const dno = D.find((q) => q.ime === "Dno"), cela = D.filter(jeCelo);
    if (cela.length) for (const q of cela.filter((q) => q.b[0] < 10)) m([-odmik / 2, q.b[1], G], [-odmik / 2, q.b[1] + q.b[4], G]);
    else if (dno) {
      const stene = D.filter((q) => q.ime === "Stranica" || q.ime === "Vmesna stena").sort((a, b) => a.b[0] - b.b[0]), y0 = dno.b[1] + T, zg = dno.b[2] + dno.b[5];
      stene.slice(1).forEach((s, i) => {
        const a = stene[i].b[0] + T, b = s.b[0], x = a + (b - a) * 0.22; m([a, y0 + 25, zg], [b, y0 + 25, zg], true);
        let y = y0;
        for (const q of [...D.filter((q) => (q.ime === "Polica" || q.mat === "drog") && q.b[0] >= a - 1 && q.b[0] < b), { b: [0, V - T, 0, 0, T] }].sort((p, q) => p.b[1] - q.b[1])) { m([x, y, zg], [x, q.b[1], zg], true); y = q.b[1] + q.b[4]; }
      });
    } else if (r.kos.tip === "miza") {
      const [l, d] = D.filter((q) => q.ime === "Stranica"), z = G - 30; m([l.b[0] + T, 60, z], [d.b[0], 60, z]); m([S * 0.35, 0, z], [S * 0.35, V - T, z]);
    } else { m([T, 320, G / 2], [S - T, 320, G / 2]); m([S * 0.3, 320, T], [S * 0.3, 320, G - T]); }
    return v;
  }

  // kaj mizar še potrebuje za izbrano pozicijo
  function opomba(r, ok, sk) {
    const D = r.deli, q = D[sk.deli[0]], n = (x) => P.st(Math.round(x * 2) / 2), razl = (f) => [...new Set(sk.deli.map((i) => n(f(D[i]))))].join(", ");
    const v = [];
    if (q.mat === "plosca") v.push(`Robni trak: ${P.robOpis(q.robovi)}. Letnik teče po dolžini.`);
    if (q.ime === "Polica") v.push(`Spodnji rob od tal: ${razl((d) => d.b[1])} mm.`);
    if (q.ime === "Vmesna stena") v.push(`Leva ploskev od levega roba kosa: ${razl((d) => d.b[0])} mm.`);
    if (q.mat === "drog") v.push(`Os droga od tal: ${razl((d) => d.b[1] + 12.5)} mm.`);
    if (jeVrata(q)) {
      const vis = [...new Set(sk.deli.map((i) => ok.filter((o) => o.ime === spona && o.del === i).map((o) => n(o.b[1] + 17.5 - D[i].b[1])).join(", ")))];
      v.push(`Izvrtine za spone Ø 35 mm: sredina 22,5 mm od roba, od spodnjega roba vrat ${vis.join(" oziroma ")} mm.`);
    }
    return v.join(" ");
  }

  const CSS = `
  #pnOkno{width:100vw;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;background:#fffaf1;color:#4a2f22;font:15px/1.45 system-ui,sans-serif;color-scheme:light}
  #pnOkno[open]{display:grid;grid-template:auto minmax(0,1fr) auto/minmax(0,1fr) 380px}
  #pnOkno header{grid-column:1/-1;display:flex;align-items:center;gap:4px 16px;padding:10px 16px;border-bottom:1px solid #e2d0b3;background:#f1e4cf}
  #pnOkno header div{flex:1;min-width:0}#pnOkno h2{margin:0;font-size:18px}#pnOkno h3{margin:18px 0 6px;font-size:15px}#pnOkno p{margin:0}
  #pnOkno button{min-height:44px;padding:0 14px;border:1px solid #cfb48c;border-radius:999px;background:#fffaf1;color:inherit;font:600 14px system-ui,sans-serif;cursor:pointer}
  #pnOkno header button{background:#4a2f22;border-color:#4a2f22;color:#fff}
  #pnOkno :focus-visible{outline:3px solid #b35234;outline-offset:2px}
  #pnSlika{position:relative;overflow:hidden;background:linear-gradient(#fbf6ec,#efe2cb)}#pnSlika canvas{display:block;touch-action:none}
  #pnSlika>p{position:absolute;inset:0;display:grid;place-items:center;padding:24px;text-align:center}
  #pnNapisi{position:absolute;inset:0;pointer-events:none}
  #pnNapisi span{position:absolute;left:0;top:0;padding:0 5px;border-radius:4px;background:rgba(255,250,241,.9);font:600 12px/18px system-ui,sans-serif;white-space:nowrap}
  #pnNapisi .st{min-width:22px;padding:0;border-radius:11px;background:#4a2f22;color:#fff;text-align:center;line-height:22px;box-sizing:border-box}
  #pnNapisi .iz{background:#b35234;color:#fff}
  #pnOrodja{display:flex;flex-wrap:wrap;align-items:center;gap:0 14px;padding:8px 16px;border-top:1px solid #e2d0b3}
  #pnOrodja label{display:flex;align-items:center;gap:8px;min-height:44px;cursor:pointer}#pnOrodja input{accent-color:#b35234}#pnOrodja input[type=checkbox]{width:20px;height:20px;margin:0}#pnOrodja input[type=range]{width:100px}
  #pnPogledi{display:flex;gap:6px}
  #pnSeznam{grid-row:2/4;grid-column:2;overflow:auto;padding:0 16px 20px;border-left:1px solid #e2d0b3}
  #pnSeznam ul{list-style:none;margin:0;padding:0}
  #pnSeznam li button{display:grid;grid-template-columns:26px 1fr auto;gap:2px 8px;align-items:center;width:100%;padding:7px 8px;border:0;border-bottom:1px solid #e2d0b3;border-radius:0;background:none;text-align:left;font-weight:400}
  #pnSeznam li button:hover{background:#f7ecd9}#pnSeznam li button[aria-pressed=true]{background:#f3dccd}
  #pnSeznam li b{display:grid;place-items:center;height:24px;border-radius:12px;background:#4a2f22;color:#fff;font-size:12px}
  #pnSeznam small{display:block;color:#6b4f3f;font-size:13px}#pnSeznam .op{grid-column:2/4;font-size:13px}#pnSeznam .brez{padding:7px 8px 7px 42px;border-bottom:1px solid #e2d0b3;display:flex;justify-content:space-between;gap:8px}
  @media(max-width:900px){#pnOkno[open]{grid-template:auto minmax(0,1fr) auto minmax(0,34dvh)/minmax(0,1fr)}#pnSeznam{grid-row:4;grid-column:1;border-left:0;border-top:1px solid #e2d0b3}#pnOrodja{gap:2px 14px;padding:4px 12px}#pnOrodja input[type=range]{width:84px}#pnPogledi button{padding:0 11px}}`;

  let okno = null, pocisti = null;
  function odpri(vnos, material) {
    const k = P.uredi(vnos); if (!k) return;
    if (!okno) {
      document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
      okno = Object.assign(document.createElement("dialog"), { id: "pnOkno" }); okno.setAttribute("aria-labelledby", "pnIme"); document.body.append(okno);
      okno.addEventListener("close", () => { if (pocisti) pocisti(); pocisti = null; okno.replaceChildren(); });
      okno.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); });   // Esc zapre samo načrt, plošča ostane odprta
    }
    if (pocisti) { pocisti(); pocisti = null; }
    const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const r = P.sestavi(k), ok = okovje(r), sk = skupine(r), M = P.MATERIALI[material] || P.MATERIALI.bela, vrata = r.deli.some(jeVrata), predali = r.deli.some(jeCelo);
    const narisano = new Set(ok.map((o) => o.ime)), debelina = (q) => (q.mat === "drog" ? "Ø 25" : P.st(q.deb));
    const mereDela = (q) => (q.mat === "drog" ? `Ø 25 × ${P.st(q.dol)}` : `${P.st(q.dol)} × ${P.st(q.sir)} × ${debelina(q)}`);
    okno.innerHTML = `<header><div><h2 id="pnIme">${esc(k.oznaka || P.TIPI[k.tip].ime)}</h2><p>${k.mere.map(P.st).join(" × ")} mm (š × v × g), ${esc(M.ime)}</p></div><button type="button" data-zapri>Zapri</button></header>
      <div id="pnSlika"><p role="status">Pripravljam 3D načrt …</p></div>
      <div id="pnOrodja"><div id="pnPogledi" role="group" aria-label="Pogled">${[["3d", "3D"], ["spredaj", "Spredaj"], ["stran", "S strani"], ["zgoraj", "Zgoraj"]].map(([x, t]) => `<button type="button" data-pogled="${x}">${t}</button>`).join("")}</div>
        ${vrata || predali ? `<label>${vrata ? "Odpri vrata" : "Odpri predale"}<input type="range" name="odpri" min="0" max="100" value="${vrata ? 100 : 0}"></label>` : ""}
        <label>Razstavi<input type="range" name="razstavi" min="0" max="100" value="0"></label>
        <label><input type="checkbox" name="mere" checked>Mere</label><label><input type="checkbox" name="stevilke">Številke</label><label><input type="checkbox" name="okovje" checked>Okovje</label></div>
      <div id="pnSeznam"><h3>Deli (mm)</h3><ul>${sk.map((s) => { const q = r.deli[s.deli[0]], op = opomba(r, ok, s); return `<li><button type="button" data-st="${s.st}" aria-pressed="false"><b>${s.st}</b><span>${esc(s.ime)}<small>${mereDela(q)}</small></span><span>${s.deli.length}×</span>${op ? `<span class="op" hidden>${esc(op)}</span>` : ""}</button></li>`; }).join("")}</ul>
        <h3>Okovje</h3><ul>${r.okovje.map((o) => (narisano.has(o.ime) ? `<li><button type="button" data-ok="${esc(o.ime)}" aria-pressed="false"><b aria-hidden="true">•</b><span>${esc(o.ime)}</span><span>${o.n}×</span></button></li>` : `<li class="brez"><span>${esc(o.ime)}<small>ni narisano</small></span><span>${o.n}×</span></li>`)).join("")}</ul>
        ${r.opozorila.length ? `<h3>Pozor</h3>${r.opozorila.map((o) => `<p>${esc(o)}</p>`).join("")}` : ""}</div>`;
    okno.querySelector("[data-zapri]").addEventListener("click", () => okno.close());
    if (!okno.open) okno.showModal();

    let prizor = null, izbor = null, konec = false;
    const izberi = (nov) => {   // { st } ali { ok }; ponoven klik izbor počisti
      izbor = nov && izbor && nov.st === izbor.st && nov.ok === izbor.ok ? null : nov;
      okno.querySelectorAll("#pnSeznam li button").forEach((b) => {
        const da = !!izbor && (izbor.st ? Number(b.dataset.st) === izbor.st : b.dataset.ok === izbor.ok); b.setAttribute("aria-pressed", String(da));
        const op = b.querySelector(".op"); if (op) op.hidden = !da; if (da) b.scrollIntoView({ block: "nearest" });
      });
      if (prizor) prizor.izbor(izbor);
    };
    okno.querySelector("#pnSeznam").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) izberi(b.dataset.st ? { st: Number(b.dataset.st) } : { ok: b.dataset.ok }); });
    pocisti = () => { konec = true; if (prizor) prizor.pocisti(); };
    Promise.all([import(THREE_URL + "build/three.module.js"), import(THREE_URL + "examples/jsm/controls/OrbitControls.js")]).then(([THREE, { OrbitControls }]) => {
      if (konec) return;
      prizor = narisi(THREE, OrbitControls, { r, ok, sk, barva: M.barva, izberi }); if (izbor) prizor.izbor(izbor);
    }).catch((e) => { console.warn("načrt", e); if (!konec) okno.querySelector("#pnSlika").innerHTML = '<p role="alert">3D načrta ni bilo mogoče prikazati. Preverite povezavo in poskusite znova; mere delov so na seznamu.</p>'; });
  }

  function narisi(THREE, OrbitControls, { r, ok, sk, barva, izberi }) {
    const D = r.deli, [S, V, G] = r.kos.mere, naj = Math.max(S, V, G), el = okno.querySelector("#pnSlika"), orodja = okno.querySelector("#pnOrodja"), vnos = (ime) => orodja.querySelector(`[name="${ime}"]`);
    const ren = new THREE.WebGLRenderer({ antialias: true, alpha: true }); ren.setPixelRatio(Math.min(devicePixelRatio, 2));
    const napisi = Object.assign(document.createElement("div"), { id: "pnNapisi" }); el.replaceChildren(ren.domElement, napisi);
    const scena = new THREE.Scene(), kam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, naj * 20), nadzor = new OrbitControls(kam, ren.domElement);
    scena.add(new THREE.HemisphereLight("#ffffff", "#cbb796", 2.2)); const luc = new THREE.DirectionalLight("#ffffff", 1.6); luc.position.set(0.5, 0.9, 1.4); scena.add(luc);
    const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o });
    const MAT = { plosca: mat(barva), hrbet: mat("#d8cfbf"), dno: mat("#d9bd8f"), drog: mat("#b8bcc0", { metalness: 0.4, roughness: 0.4 }), okovje: mat("#6d7478", { metalness: 0.3, roughness: 0.4 }), izbran: mat("#d2653f"), bled: mat(barva, { transparent: true, opacity: 0.13, depthWrite: false }) };
    const rob = new THREE.LineBasicMaterial({ color: "#4a2f22" }), robBled = new THREE.LineBasicMaterial({ color: "#4a2f22", transparent: true, opacity: 0.2 });
    const kocka = new THREE.BoxGeometry(1, 1, 1), robovi = new THREE.EdgesGeometry(kocka), valj = new THREE.CylinderGeometry(0.5, 0.5, 1, 20);
    const telesa = [], sredina = (b) => new THREE.Vector3(b[0] + b[3] / 2, b[1] + b[4] / 2, b[2] + b[5] / 2);
    // vsaka plošča ima svojo skupino, z njo se premika tudi pritrjeno okovje
    const skupina = D.map((q, i) => {
      const g = new THREE.Group(), s = sk.find((x) => x.deli.includes(i)); scena.add(g);
      const m = new THREE.Mesh(q.mat === "drog" ? valj : kocka, MAT[q.mat]); postavi(m, q.b, q.mat === "drog" ? 0 : -1); g.add(m);
      let c = null; if (q.mat !== "drog") { c = new THREE.LineSegments(robovi, rob); c.position.copy(m.position); c.scale.copy(m.scale); g.add(c); }
      telesa.push({ m, c, st: s.st, osnova: m.material }); m.userData = { st: s.st }; return g;
    });
    for (const o of ok) { const m = new THREE.Mesh(o.os < 0 ? kocka : valj, MAT.okovje); postavi(m, o.b, o.os); skupina[o.del].add(m); m.userData = { ok: o.ime }; telesa.push({ m, ok: o.ime, osnova: MAT.okovje }); }
    function postavi(m, b, os) { m.position.copy(sredina(b)); if (os < 0) m.scale.set(b[3], b[4], b[5]); else { m.scale.set(b[3 + (os === 1 ? 0 : 1)], b[3 + os], b[os === 2 ? 3 : 5]); if (os === 0) m.rotation.z = Math.PI / 2; if (os === 2) m.rotation.x = Math.PI / 2; } }

    // ---- mere in napisi
    const odmik = naj * 0.045 + 40, crte = [], napis = (t, kje, razred = "") => { const e = Object.assign(document.createElement("span"), { textContent: t, className: razred }); napisi.append(e); return { e, kje }; };
    const matMera = new THREE.LineBasicMaterial({ color: "#96412a", depthTest: false }), geometrije = [];
    function kota(a, b, mm, o = {}) {
      const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), s = B.clone().sub(A).normalize(), t = (Math.abs(s.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).multiplyScalar(naj * 0.009);
      const g = new THREE.BufferGeometry().setFromPoints([A, B, A.clone().add(t), A.clone().sub(t), B.clone().add(t), B.clone().sub(t)]), c = new THREE.LineSegments(g, matMera); c.renderOrder = 5; geometrije.push(g); (o.v || scena).add(c);
      return { c, A, B, ...napis(P.st(mm), A.clone().add(B).multiplyScalar(0.5), o.razred), ...o };
    }
    for (const m of mere(r, odmik)) crte.push(kota(m.a, m.b, m.mm, { notri: m.notri }));
    const vsi = D.length <= 40, stevilke = []; for (const s of sk) for (const i of vsi ? s.deli : s.deli.slice(0, 1)) stevilke.push({ ...napis(s.st, sredina(D[i].b), "st"), i });
    let izbrane = [];

    // ---- premiki: odpiranje in razstavljanje
    const predal = []; { let z = -1, n = 0; D.forEach((q, i) => { if (jeCelo(q)) { z = i; n = 0; } predal[i] = z >= 0 && jePredal(q) && n++ < 6 ? z : -1; }); }
    const cela = [...new Set(D.filter(jeCelo).map((q) => q.b[1]))].sort((a, b) => a - b);
    function premakni() {
      const od = vnos("odpri") ? vnos("odpri").value / 100 : 0, ra = vnos("razstavi").value / 100;
      D.forEach((q, i) => {
        const g = skupina[i], c = sredina(q.b), p = predal[i], o = new THREE.Vector3((c.x - S / 2) * 0.5, (c.y - V / 2) * 0.35, (c.z - G / 2) * 0.4); g.rotation.y = 0;
        if (jeVrata(q)) o.z = G * 0.9 + 150; if (q.mat === "hrbet") o.z = -G * 0.6 - 100;
        if (p >= 0) { const h = D[p].b, u = D[p + 5].b, cp = sredina(u); o.set((h[0] + h[3] / 2 - S / 2) * 0.5, (h[1] + h[4] / 2 - V / 2) * 0.6, G * 0.9 + 150).add(c.clone().sub(cp).multiply(new THREE.Vector3(0.25, 0.4, 0.35))); }
        o.multiplyScalar(ra);
        if (p >= 0) o.z += od * D[p + 5].b[5] * 0.75 * (1 - cela.indexOf(D[p].b[1]) / cela.length);   // spodnji predal najdlje, da se vidi v vse
        if (jeVrata(q)) { const levo = vrataLevo(r, i), kot = (levo ? -1 : 1) * od * Math.PI / 2, t = new THREE.Vector3(levo ? q.b[0] : q.b[0] + q.b[3], 0, q.b[2] + T); g.rotation.y = kot; o.add(t.clone().sub(t.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), kot))); }
        g.position.copy(o);
      });
      stanje();
    }
    function stanje() {
      const ra = vnos("razstavi").value > 2, kote = vnos("mere").checked && !ra, odprto = !vrataSo || vnos("odpri").value > 25, st = vnos("stevilke").checked || ra;
      for (const c of crte) { c.vidno = kote && (!c.notri || odprto) && !izbrane.length; c.c.visible = c.vidno; }
      for (const c of izbrane) c.vidno = c.c.visible = vnos("mere").checked;
      for (const s of stevilke) s.vidno = st;
      for (const t of telesa) if (t.ok) t.m.visible = vnos("okovje").checked || (trenutni && trenutni.ok === t.ok);
      zahtevaj();
    }
    const vrataSo = D.some(jeVrata); let trenutni = null;
    function izbor(n) {
      trenutni = n;
      for (const c of izbrane) { c.c.removeFromParent(); c.c.geometry.dispose(); c.e.remove(); } izbrane = [];
      for (const t of telesa) { const da = !n || (n.st ? t.st === n.st : t.ok === n.ok); t.m.material = !n ? t.osnova : da ? MAT.izbran : MAT.bled; if (t.c) t.c.material = da ? rob : robBled; }
      for (const s of stevilke) s.e.classList.toggle("iz", !!n && !!n.st && sk[n.st - 1].deli.includes(s.i));
      if (n && n.st) {   // dolžina in širina izbranega dela na njem samem
        const i = sk[n.st - 1].deli[0], q = D[i], b = q.b, a = [b[0], b[1], b[2] + b[5]], os = [0, 1, 2].filter((x) => q.mat === "drog" ? x === 0 : b[3 + x] !== q.deb || x === q.os);
        for (const x of os) { const z = [...a]; if (x === 2) z[2] = b[2]; const e = [...z]; e[x] += b[3 + x]; izbrane.push(kota(z, e, x === q.os ? q.dol : q.sir, { v: skupina[i], i, razred: "iz" })); }
      }
      stanje();
    }

    // ---- pogled
    const SMER = { "3d": [-0.55, 0.42, 1], spredaj: [0, 0, 1], stran: [1, 0, 0], zgoraj: [0, 1, 0.0001] }; let pogled = "3d";
    function prilagodi() {
      const b = new THREE.Box3(); scena.updateMatrixWorld(true); for (const g of skupina) b.expandByObject(g);
      if (vnos("mere").checked) b.expandByVector(new THREE.Vector3(odmik * 1.3, odmik * 0.4, odmik * 1.3));
      const c = b.getCenter(new THREE.Vector3()), s = new THREE.Vector3(...SMER[pogled]).normalize(); nadzor.target.copy(c); kam.position.copy(c).addScaledVector(s, naj * 8); kam.up.set(0, 1, 0); kam.zoom = 1; kam.lookAt(c); kam.updateMatrixWorld(true);
      let w = 0, h = 0; for (let i = 0; i < 8; i++) { const v = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(kam.matrixWorldInverse); w = Math.max(w, Math.abs(v.x)); h = Math.max(h, Math.abs(v.y)); }
      velikost = Math.max(h, w * el.clientHeight / Math.max(1, el.clientWidth)) * 1.06; meri(); nadzor.update();
    }
    let velikost = naj, slicica = 0;
    function meri() { const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight); ren.setSize(w, h); kam.top = velikost; kam.bottom = -velikost; kam.right = velikost * w / h; kam.left = -kam.right; kam.updateProjectionMatrix(); zahtevaj(); }
    function zahtevaj() { if (!slicica) slicica = requestAnimationFrame(izris); }
    const tocka = new THREE.Vector3(), smer = new THREE.Vector3(), NIC = new THREE.Quaternion();
    function izris() {
      slicica = 0; kam.getWorldDirection(smer); const w = el.clientWidth, h = el.clientHeight;
      for (const n of [...crte, ...stevilke, ...izbrane]) {
        // mera, ki jo gledamo vzdolž črte, je v tem pogledu brez pomena
        const vidno = n.vidno && !(n.A && Math.abs(tocka.copy(n.B).sub(n.A).normalize().applyQuaternion(n.i === undefined ? NIC : skupina[n.i].quaternion).dot(smer)) > 0.99);
        if (n.c) n.c.visible = vidno; n.e.style.display = vidno ? "" : "none"; if (!vidno) continue;
        tocka.copy(n.kje); if (n.i !== undefined) { skupina[n.i].updateMatrixWorld(); skupina[n.i].localToWorld(tocka); }; tocka.project(kam);
        n.e.style.transform = `translate(${((tocka.x + 1) / 2 * w).toFixed(1)}px,${((1 - tocka.y) / 2 * h).toFixed(1)}px) translate(-50%,-50%)`;
      }
      ren.render(scena, kam);
    }
    nadzor.addEventListener("change", zahtevaj);
    const opazuj = new ResizeObserver(prilagodi);
    orodja.addEventListener("click", (e) => { const b = e.target.closest("[data-pogled]"); if (b) { pogled = b.dataset.pogled; prilagodi(); } });
    orodja.addEventListener("input", (e) => { if (e.target.type === "range") { premakni(); prilagodi(); } else stanje(); });
    let dol = null; const zarek = new THREE.Raycaster();
    ren.domElement.addEventListener("pointerdown", (e) => { dol = [e.clientX, e.clientY]; });
    ren.domElement.addEventListener("pointerup", (e) => {
      if (!dol || Math.hypot(e.clientX - dol[0], e.clientY - dol[1]) > 5) return; const p = ren.domElement.getBoundingClientRect();
      zarek.setFromCamera(new THREE.Vector2((e.clientX - p.left) / p.width * 2 - 1, 1 - (e.clientY - p.top) / p.height * 2), kam);
      const z = zarek.intersectObjects(telesa.filter((t) => t.m.visible).map((t) => t.m))[0]; izberi(z ? z.object.userData : null);
    });
    premakni(); opazuj.observe(el); prilagodi();
    return { izbor, pocisti() { cancelAnimationFrame(slicica); slicica = 1; opazuj.disconnect(); nadzor.dispose(); for (const x of [kocka, robovi, valj, rob, robBled, matMera, ...geometrije, ...Object.values(MAT)]) x.dispose(); ren.dispose(); ren.forceContextLoss(); } };
  }

  const api = { odpri, okovje, skupine, mere };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else globalThis.NGPohistvoNacrt = api;
})();
