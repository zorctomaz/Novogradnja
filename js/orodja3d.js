// Konfigurator: vrstica z gumbi nad 3D pogledom (ogled.html) in stranska plošča z nastavitvami projekta.
// Nastavitve in obdelave so v moj.html; tu jo vdelamo enkrat (?vdelano=1) in ji povemo, katero ploščo
// naj pokaže. Tako vnosi in tekoče obdelave preživijo preklop med gumbi.
// Sporočila (samo isti izvor): moj.html → { ng: projekt | rezultat | obdelava | odpri | plosca | zapri | prijava | brezProjekta | iskanje | ime | instalacije | pohistvo | pohistvoNacrt },
// sem → { ng: plosca | skrito | obdelaj | osvezi | preimenuj | rastline | pokaziRastline | modelObjekta | instalacijeStanje | instalacijeVklop | pohistvoStanje }.
(() => {
  // skupine gumbov v vrstici: [ključ, ime]; ime bere bralnik zaslona, na telefonu je naslov v meniju
  const SKUPINE = [["parcela", "Parcela"], ["zasnova", "Zasnova v 3D"], ["dokumenti", "Dokumenti"], ["projekt", "Potek projekta"]];
  // [ključ, napis, funkcije projekta (ena zadošča), razlaga, skupina]
  const PLOSCE = [
    ["iskalnik", "Iskalnik parcel", ["iskalnik"], "Iskanje nepozidanih zemljišč v izbrani občini", "parcela"],
    ["opn", "OPN", ["opn"], "Pogoji občinskega prostorskega načrta", "parcela"],
    ["vrt", "Vrt", ["sadovnjak"], "Gozdni vrt: vrste rastlin, gostota zasaditve, zazidljivi del, sloji, jarki in poti", "zasnova"],
    ["instalacije", "Instalacije", ["model3d"], "Elektrika, vodovod, kanalizacija, ogrevanje, prezračevanje in sončna elektrarna v 3D: vklop, sloji in izbire", "zasnova"],
    ["pohistvo", "Pohištvo", ["model3d"], "Pohištvo po meri: kosi po prostorih, popis za razrez in povpraševanje trgovini", "zasnova"],
    ["popis", "Popis", ["model3d"], "Okviren popis materiala za instalacije, tudi za prenos (CSV)", "dokumenti"],
    ["izvoz", "Izvoz", null, "Izberite in prenesite PDF, slike ter 3D in CAD datoteke", "dokumenti"],
    ["zahteve", "Moje zahteve", null, "Vaše želje in popravki po datumu ter kaj je iz njih nastalo", "projekt"],
    ["verzije", "Verzije", null, "Vse obdelave; klik odpre verzijo. Tudi izbira projekta in zgodovina sprememb", "projekt"],
  ];
  // plošče brez gumba v vrstici: vnos parcele in želje odpreta prazen prostor (ogled.html) in plošča »Moje zahteve«
  const BREZ_GUMBA = { parcela: "Parcela in želje" };
  const naslovPlosce = (pl) => BREZ_GUMBA[pl] || (PLOSCE.find((x) => x[0] === pl) || [])[1];
  // plošče, ki imajo smisel že pred 3D modelom; ostali gumbi so do takrat neaktivni
  const BREZ_MODELA = ["iskalnik", "vrt", "zahteve", "verzije"];
  const slog = `
  :root{--or-v:52px}
  #orVrstica{position:fixed;inset:0 0 auto;height:var(--or-v);z-index:2147483647;display:flex;align-items:center;gap:6px;padding:0 0 0 10px;box-sizing:border-box;background:#f1e4cf;border-bottom:1px solid #e2d0b3;overflow-x:auto;scroll-padding-right:300px;scrollbar-width:thin}
  /* projekt in njegovo ime: vedno na desnem robu, tudi ko se gumbi na ožjem zaslonu pomikajo */
  #orProjekt{flex:none;position:sticky;right:0;z-index:1;display:flex;align-items:center;gap:6px;height:100%;margin-left:auto;padding:0 10px 0 6px;box-sizing:border-box;background:#f1e4cf}
  #orVrstica a,#orVrstica button{flex:none;display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border:0;border-radius:999px;background:#fffaf1;color:#4a2f22;font:600 14px system-ui,sans-serif;text-decoration:none;cursor:pointer;white-space:nowrap}
  #orVrstica a{background:none;color:#6b4f3f;padding:0 8px}
  #orVrstica button:hover,#orVrstica a:hover{background:#fff}
  #orVrstica button:disabled{background:transparent;color:#4a2f22;opacity:.45;cursor:not-allowed}
  #orVrstica button[aria-expanded=true]{background:#b35234;color:#fff}
  #orVrstica :focus-visible{outline:3px solid #4a2f22;outline-offset:-3px}
  /* skupina: gumbi v skupnem okvirju */
  .orSk{flex:none;display:flex;gap:2px;padding:1px;border:1px solid #dcc6a2;border-radius:999px;background:#fffaf1}
  .orSk:not(:has(button:not([hidden]))){display:none}
  .orSk b{display:none}
  #orVrstica .orSk button{padding:0 12px;background:none}
  #orVrstica .orSk button:enabled:hover{background:#f1e4cf}
  #orVrstica .orSk button[aria-expanded=true]:enabled{background:#b35234}
  #orIme{flex:none;position:relative;display:flex;align-items:center;gap:8px;color:#4a2f22;font:600 14px system-ui,sans-serif}
  #orIme[hidden]{display:none}
  #orIme input{box-sizing:border-box;width:220px;height:40px;padding:0 12px;border:1px solid #cfb48c;border-radius:10px;background:#fffaf1;color:#4a2f22;font:700 15px system-ui,sans-serif;text-overflow:ellipsis}
  @supports(field-sizing:content){#orIme input{field-sizing:content;width:auto;min-width:120px;max-width:280px}}
  @media(max-width:1100px){#orIme label{display:none}#orIme input{width:160px;max-width:160px}}
  :root #orIme.ogled label{display:block;max-width:240px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:4px 10px;border-radius:999px;background:#b35234;color:#fff}
  #orIme.ogled input{border-style:dashed}
  #orIme input:hover{background:#fff}
  #orIme input[aria-invalid=true]{border:2px solid #a3271a}
  #orImeNapaka{position:fixed;top:calc(var(--or-v) + 6px);right:12px;max-width:min(360px,calc(100vw - 24px));box-sizing:border-box;padding:8px 12px;border-radius:8px;background:#a3271a;color:#fff;font:14px/1.4 system-ui,sans-serif}
  #orImeNapaka:empty{display:none}
  #orPas{position:fixed;top:var(--or-v);right:0;bottom:0;width:min(480px,100vw);z-index:2147483646;background:#fffaf1;color-scheme:light;box-shadow:-8px 0 30px rgba(74,47,34,.25);transform:translateX(105%);visibility:hidden;transition:transform .2s ease;display:flex;flex-direction:column}
  #orPas.siroko{width:min(1240px,100vw)}
  #orPas.polno{width:100vw}
  #orPas.on{transform:none;visibility:visible}
  /* prvi zahtevek po korakih: okno na sredini (na telefonu čez cel zaslon), vse drugo je skrito */
  #orPas.sredina{inset:16px 0;margin:auto;width:min(660px,calc(100vw - 32px));height:min(640px,calc(100% - 32px));border-radius:20px;overflow:hidden;box-shadow:0 16px 60px rgba(74,47,34,.35);transform:none;transition:none}
  #orPas.sredina.siroko{width:min(1240px,calc(100vw - 32px));height:auto}
  .tel #orPas.sredina{inset:0;width:100vw;height:auto;border-radius:0}
  body:has(#orPas.sredina.on) :is(#orVrstica,#orIme,#teMeni,#sporocilo){display:none!important}
  body:has(#orPas.sredina.on) #prazno{top:0}
  #orPas header{display:flex;justify-content:space-between;align-items:center;padding:10px 16px;color:#4a2f22}
  #orPas h2{font:700 18px system-ui,sans-serif;margin:0}
  #orPas header button{border:0;background:#4a2f22;color:#fff;border-radius:8px;min-height:36px;padding:0 14px;font:600 13px system-ui,sans-serif;cursor:pointer}
  #orPas iframe{flex:1;width:100%;height:auto;border:0;background:transparent}
  @media(prefers-reduced-motion:reduce){#orPas,#pgPas{transition:none!important}}`;

  // Ime projekta na vrhu kot besedilno polje: shrani se ob Enter ali izhodu iz polja, Esc vrne prejšnje ime.
  // shrani(projekt, naziv) ime pošlje v moj.html; odgovor { projekt, naziv, napaka } dobi shranjeno().
  function imeProjekta(shrani) {
    const el = document.createElement("div");
    el.id = "orIme"; el.hidden = true;
    el.innerHTML = '<label for="orImeVnos">Projekt</label><input id="orImeVnos" type="text" maxlength="120" autocomplete="off" enterkeyhint="done"><div id="orImeNapaka" role="alert"></div>';
    const vnos = el.querySelector("input"), napaka = el.querySelector("#orImeNapaka");
    let projekt = "", naziv = "", caka = null;  // caka: poslano ime, ki še ni potrjeno
    const izpisi = (v) => { vnos.value = v; vnos.title = vnos.readOnly ? v : v + " (kliknite in prepišite ime projekta)"; };
    const javiNapako = (t) => { napaka.textContent = t; vnos.setAttribute("aria-invalid", String(!!t)); };
    function potrdi() {
      const v = vnos.value.trim();
      if (!projekt || v === (caka ?? naziv)) { if (vnos.value !== v) izpisi(v); return; }
      if (!v) { izpisi(caka ?? naziv); javiNapako(""); return; }  // projekt brez imena ne more biti
      caka = v; izpisi(v); javiNapako(""); shrani(projekt, v);
    }
    vnos.addEventListener("blur", potrdi);
    vnos.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) vnos.blur();
      else if (e.key === "Escape") { e.stopPropagation(); izpisi(caka ?? naziv); javiNapako(""); vnos.blur(); }
    });
    document.addEventListener("visibilitychange", () => { if (document.hidden) potrdi(); });
    return {
      el,
      // tuj: e-mail lastnika, kadar administrator projekt samo gleda
      pokazi(id, n, tuj) {
        vnos.readOnly = !!tuj; el.classList.toggle("ogled", !!tuj);
        el.querySelector("label").textContent = tuj ? "Samo ogled: " + tuj : "Projekt";
        const drug = id !== projekt;
        projekt = id; naziv = n || ""; el.hidden = !id;
        if (drug) { caka = null; javiNapako(""); }
        // med pisanjem, shranjevanjem in po neuspelem shranjevanju vpisano ostane
        if (drug || (caka === null && document.activeElement !== vnos && !napaka.textContent)) izpisi(naziv);
      },
      shranjeno(d) {
        if (d.projekt !== projekt) return;
        naziv = d.naziv;
        if (d.poslano !== caka) return;  // medtem je bilo poslano novejše ime
        caka = null;
        if (d.napaka) javiNapako("Ime ni shranjeno: " + d.napaka);
        else if (document.activeElement !== vnos) izpisi(naziv);
      },
    };
  }

  // moznosti: { projekt, plosca, opn, obSporocilu(podatki), obOdpiranju() }
  function pripravi(moznosti) {
    const st = document.createElement("style"); st.textContent = slog; document.head.append(st);
    const vr = document.createElement("div");
    vr.id = "orVrstica"; vr.setAttribute("role", "toolbar"); vr.setAttribute("aria-label", "Orodja projekta");
    const gumb = ([k, n, , o]) => `<button type="button" data-plosca="${k}" title="${o}" aria-expanded="false" aria-controls="orPas">${n}</button>`;
    vr.innerHTML = SKUPINE.map(([k, ime]) => `<div class="orSk" role="group" aria-label="${ime}" data-skupina="${k}"><b aria-hidden="true">${ime}</b>${PLOSCE.filter((x) => x[4] === k).map(gumb).join("")}</div>`).join("")
      + '<div id="orProjekt"><a href="moj.html" title="Seznam verzij obdelav">← Moj projekt</a></div>';
    const ime = imeProjekta((projekt, naziv) => poslji({ ng: "preimenuj", projekt, naziv }));
    const desno = vr.querySelector("#orProjekt");
    desno.append(ime.el);
    const pas = document.createElement("aside");
    pas.id = "orPas"; pas.setAttribute("aria-labelledby", "orNaslov");
    pas.innerHTML = '<header><h2 id="orNaslov"></h2><button type="button">Zapri</button></header>';
    document.body.append(vr, pas);
    let okvir = null, odprta = "", nalozen = false, vrt = null, objekt = false;  // vrt: rastline v 3D pogledu za ploščo »Vrt«
    let prvi = true;  // projekt še nima obdelave: »Parcela in želje« gre po korakih na sredini (dokler ne vemo, velja da)
    function sredina() {
      const da = prvi && odprta === "parcela";
      pas.classList.toggle("sredina", da);
      if (odprta) pas.querySelector("h2").textContent = da ? "Nov 3D model" : naslovPlosce(odprta);
      pas.querySelector("header button").textContent = da ? "Moj projekt" : "Zapri";
    }
    const vKorakih = () => pas.classList.contains("on") && pas.classList.contains("sredina");
    // stanje projekta iz moj.html; ko je prvi zahtevek poslan, se koraki zaprejo in pokaže se prazen prostor
    let znan = "";
    function projekt(d) {
      const poslan = znan === d.projekt && prvi && !d.prvi && vKorakih();
      znan = d.projekt; prvi = !!d.prvi;
      if (poslan) zapri(); else sredina();
    }

    const poslji = (p) => { if (okvir && nalozen) okvir.contentWindow.postMessage(p, location.origin); };
    function nalozi(pl) {
      if (okvir) return;
      okvir = document.createElement("iframe");
      okvir.title = "Nastavitve projekta"; okvir.allow = "microphone; downloads";
      const q = new URLSearchParams({ vdelano: "1", plosca: pl || "verzije" });
      if (moznosti.projekt) q.set("projekt", moznosti.projekt);
      if (moznosti.opn) q.set("opn", moznosti.opn);
      okvir.addEventListener("load", () => { nalozen = true; poslji({ ng: "rastline", vrt }); poslji({ ng: "modelObjekta", ima: objekt }); if (odprta) poslji({ ng: "plosca", plosca: odprta }); });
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
      sredina();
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
    // gumbi: vsi v vrstici, tudi »Vodnik« iz ogled.html
    function model(ima) {
      vr.querySelectorAll("button").forEach((b) => {
        const k = b.dataset.plosca;
        if (b.id === "teCel" || BREZ_MODELA.includes(k)) { b.disabled = false; return; }
        if (b.dataset.opis === undefined) b.dataset.opis = b.title;
        b.disabled = !ima; b.title = ima ? b.dataset.opis : "Na voljo, ko bo 3D model izdelan";
      });
    }
    vr.addEventListener("click", (e) => {
      const b = e.target.closest("[data-plosca]"); if (!b) return;
      if (odprta === b.dataset.plosca) zapri(); else odpri(b.dataset.plosca);
    });
    pas.querySelector("header button").addEventListener("click", () => {
      if (vKorakih()) location.href = "moj.html"; else zapri();  // nedokončan prvi zahtevek se v projekt ne shrani
    });
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !vKorakih()) zapri(); });
    addEventListener("message", (e) => {
      if (!okvir || e.source !== okvir.contentWindow || e.origin !== location.origin || !e.data) return;
      const d = e.data;
      if (d.ng === "zapri") return vKorakih() ? undefined : zapri();
      if (d.ng === "plosca") return odpri(d.plosca);
      if (d.ng === "ime") return ime.shranjeno(d);
      if (d.ng === "projekt") { ime.pokazi(d.projekt, d.naziv, d.samoOgled && (d.email || "drug uporabnik")); projekt(d); }
      if (d.ng === "prijava" || d.ng === "brezProjekta") ime.pokazi("", "");
      if (d.ng === "iskanje") return pas.classList.toggle("siroko", !!d.odprto);
      if (d.ng === "projekt") vr.querySelector("a").textContent = d.vec ? "← Moji projekti" : "← Moj projekt";
      if (d.ng === "projekt") vr.querySelectorAll("[data-plosca]").forEach((b) => {
        const f = PLOSCE.find((x) => x[0] === b.dataset.plosca)[2];
        b.hidden = !!f && !f.some((x) => (d.funkcije || []).includes(x));
        b.style.display = b.hidden ? "none" : "";
      });
      moznosti.obSporocilu(d);
    });
    return { vrstica: vr, desno, skupina: (k) => vr.querySelector(`[data-skupina="${k}"]`), vklopiInstalacije: (da) => poslji({ ng: "instalacijeVklop", da }), ime: ime.el, model, odpri, zapri, nalozi, odprta: () => odprta, rastline: (v) => { vrt = v; poslji({ ng: "rastline", vrt }); }, modelObjekta: (ima) => { objekt = ima; poslji({ ng: "modelObjekta", ima }); }, instalacijeStanje: (d) => poslji({ ng: "instalacijeStanje", popis: d.popis, napaka: d.napaka }), pohistvoStanje: (d) => poslji({ ng: "pohistvoStanje", sobe: d.sobe, lege: d.lege, opombe: d.opombe, napaka: d.napaka }), pokaziRastline: () => poslji({ ng: "pokaziRastline" }), obdelaj: (potrjeno) => poslji({ ng: "obdelaj", potrjeno }), osvezi: () => { if (okvir) poslji({ ng: "osvezi" }); else nalozi(); } };
  }
  window.NGOrodja = { pripravi };
})();
