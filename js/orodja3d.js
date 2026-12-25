// Konfigurator: vrstica z gumbi nad 3D pogledom (ogled.html) in stranska plošča z nastavitvami projekta.
// Nastavitve in obdelave so v moj.html; tu jo vdelamo enkrat (?vdelano=1) in ji povemo, katero ploščo
// naj pokaže. Tako vnosi in tekoče obdelave preživijo preklop med gumbi.
// Sporočila (samo isti izvor): moj.html → { ng: projekt | rezultat | obdelava | odpri | plosca | zapri | prijava | brezProjekta | iskanje },
// sem → { ng: plosca | skrito | obdelaj | osvezi }.
(() => {
  // [ključ, napis, funkcije projekta (ena zadošča), razlaga]
  const PLOSCE = [
    ["sadovnjak", "Sadovnjak", ["sadovnjak"], "Želje za gozdni vrt in zasnova vrta"],
    ["iskalnik", "Iskalnik", ["iskalnik"], "Iskanje nepozidanih zemljišč v izbrani občini"],
    ["opn", "OPN", ["opn"], "Pogoji občinskega prostorskega načrta"],
    ["zahteve", "Moje zahteve", null, "Vaše želje in popravki po datumu ter kaj je iz njih nastalo"],
    ["verzije", "Verzije", null, "Vse obdelave; klik odpre verzijo. Tudi ime in izbira projekta, orodja ter zgodovina sprememb"],
    ["izvoz", "Izvoz", null, "Izvoz projekta v dokument za PDF"],
  ];
  // plošče brez gumba v vrstici: vnos parcele odpreta prazen prostor (ogled.html) in plošča »Moje zahteve«
  const BREZ_GUMBA = { parcela: "Parcela in želje" };
  const naslovPlosce = (pl) => BREZ_GUMBA[pl] || (PLOSCE.find((x) => x[0] === pl) || [])[1];
  // plošče, ki imajo smisel že pred 3D modelom; ostali gumbi so do takrat neaktivni
  const BREZ_MODELA = ["iskalnik", "zahteve", "verzije"];
  const slog = `
  :root{--or-v:52px}
  #orVrstica{position:fixed;inset:0 0 auto;height:var(--or-v);z-index:2147483647;display:flex;align-items:center;gap:6px;padding:0 10px;box-sizing:border-box;background:#f1e4cf;border-bottom:1px solid #e2d0b3;overflow-x:auto;scrollbar-width:thin}
  #orVrstica a,#orVrstica button{flex:none;display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border:0;border-radius:999px;background:#fffaf1;color:#4a2f22;font:600 14px system-ui,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
  #orVrstica a{background:none;color:#6b4f3f;padding:0 8px}
  #orVrstica button:hover,#orVrstica a:hover{background:#fff}
  #orVrstica button:disabled{background:transparent;color:#4a2f22;opacity:.45;cursor:not-allowed}
  #orVrstica button[aria-expanded=true]{background:#b35234;color:#fff}
  #orVrstica :focus-visible{outline:3px solid #4a2f22;outline-offset:-3px}
  #orVrstica i{flex:none;width:1px;height:24px;background:#cfb48c;margin:0 4px}
  #orPas{position:fixed;top:var(--or-v);right:0;bottom:0;width:min(480px,100vw);z-index:2147483646;background:#fffaf1;color-scheme:light;box-shadow:-8px 0 30px rgba(74,47,34,.25);transform:translateX(105%);visibility:hidden;transition:transform .2s ease;display:flex;flex-direction:column}
  #orPas.siroko{width:min(1240px,100vw)}
  #orPas.polno{width:100vw}
  #orPas.on{transform:none;visibility:visible}
  #orPas header{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;color:#4a2f22}
  #orPas h2{font:700 18px system-ui,sans-serif;margin:0}
  #orPas header button{border:0;background:#4a2f22;color:#fff;border-radius:8px;min-height:36px;padding:0 14px;font:600 13px system-ui,sans-serif;cursor:pointer}
  #orPas iframe{flex:1;width:100%;height:auto;border:0;background:transparent}
  @media(prefers-reduced-motion:reduce){#orPas,#pgPas{transition:none!important}}`;

  // moznosti: { projekt, plosca, opn, obSporocilu(podatki), obOdpiranju() }
  function pripravi(moznosti) {
    const st = document.createElement("style"); st.textContent = slog; document.head.append(st);
    const vr = document.createElement("div");
    vr.id = "orVrstica"; vr.setAttribute("role", "toolbar"); vr.setAttribute("aria-label", "Orodja projekta");
    vr.innerHTML = '<a href="moj.html" title="Seznam verzij obdelav">← Moj projekt</a><i></i>'
      + PLOSCE.map(([k, n, , o]) => `<button type="button" data-plosca="${k}" title="${o}" aria-expanded="false" aria-controls="orPas">${n}</button>`).join("") + "<i></i>";
    const pas = document.createElement("aside");
    pas.id = "orPas"; pas.setAttribute("aria-labelledby", "orNaslov");
    pas.innerHTML = '<header><h2 id="orNaslov"></h2><button type="button">Zapri</button></header>';
    document.body.append(vr, pas);
    let okvir = null, odprta = "", nalozen = false;

    const poslji = (p) => { if (okvir && nalozen) okvir.contentWindow.postMessage(p, location.origin); };
    function nalozi(pl) {
      if (okvir) return;
      okvir = document.createElement("iframe");
      okvir.title = "Nastavitve projekta"; okvir.allow = "microphone; downloads";
      const q = new URLSearchParams({ vdelano: "1", plosca: pl || "verzije" });
      if (moznosti.projekt) q.set("projekt", moznosti.projekt);
      if (moznosti.opn) q.set("opn", moznosti.opn);
      okvir.addEventListener("load", () => { nalozen = true; if (odprta) poslji({ ng: "plosca", plosca: odprta }); });
      // GitHub Pages dovoli brskalniku 10 minut stare strani; osvežitev konfiguratorja okvirja ne preveri znova,
      // zato bi po objavi še kazal prejšnjo različico. Vsako odprtje ima svoj naslov.
      q.set("t", Date.now());
      okvir.src = "moj.html?" + q;
      pas.append(okvir);
    }
    function oznaci(pl) {
      odprta = pl;
      vr.querySelectorAll("[data-plosca]").forEach((b) => b.setAttribute("aria-expanded", String(b.dataset.plosca === pl)));
      pas.classList.toggle("on", !!pl);
      if (pl) pas.classList.toggle("polno", pl === "iskalnik");  // zemljevid takoj čez celo širino
      if (pl) pas.querySelector("h2").textContent = naslovPlosce(pl);
    }
    function odpri(pl) {
      if (!naslovPlosce(pl)) return;
      if (moznosti.obOdpiranju) moznosti.obOdpiranju();
      nalozi(pl); oznaci(pl); poslji({ ng: "plosca", plosca: pl });
    }
    function zapri() {
      if (!odprta) return;
      const b = vr.querySelector(`[data-plosca="${odprta}"]`);
      oznaci(""); poslji({ ng: "skrito" }); if (b) b.focus();
    }
    // gumbi: vsi v vrstici, tudi »Pregled projekta« in »Vodnik« iz ogled.html; vrt = projekt brez objekta, kjer je vrt izdelek
    function model(ima, vrt) {
      vr.querySelectorAll("button").forEach((b) => {
        const k = b.dataset.plosca;
        if (b.id === "teCel" || BREZ_MODELA.includes(k) || (vrt && k === "sadovnjak")) { b.disabled = false; return; }
        if (b.dataset.opis === undefined) b.dataset.opis = b.title;
        b.disabled = !ima; b.title = ima ? b.dataset.opis : "Na voljo, ko bo 3D model izdelan";
      });
    }
    vr.addEventListener("click", (e) => {
      const b = e.target.closest("[data-plosca]"); if (!b) return;
      if (odprta === b.dataset.plosca) zapri(); else odpri(b.dataset.plosca);
    });
    pas.querySelector("header button").addEventListener("click", zapri);
    addEventListener("keydown", (e) => { if (e.key === "Escape") zapri(); });
    addEventListener("message", (e) => {
      if (!okvir || e.source !== okvir.contentWindow || e.origin !== location.origin || !e.data) return;
      const d = e.data;
      if (d.ng === "zapri") return zapri();
      if (d.ng === "plosca") return odpri(d.plosca);
      if (d.ng === "iskanje") return pas.classList.toggle("siroko", !!d.odprto);
      if (d.ng === "projekt") vr.querySelector("a").textContent = d.vec ? "← Moji projekti" : "← Moj projekt";
      if (d.ng === "projekt") vr.querySelectorAll("[data-plosca]").forEach((b) => {
        const f = PLOSCE.find((x) => x[0] === b.dataset.plosca)[2];
        b.hidden = !!f && !f.some((x) => (d.funkcije || []).includes(x));
        b.style.display = b.hidden ? "none" : "";
      });
      moznosti.obSporocilu(d);
    });
    return { vrstica: vr, model, odpri, zapri, nalozi, obdelaj: (potrjeno) => poslji({ ng: "obdelaj", potrjeno }), osvezi: () => { if (okvir) poslji({ ng: "osvezi" }); else nalozi(); } };
  }
  window.NGOrodja = { pripravi };
})();
