// Gumb »Posodobi« v 3D ogledu (ogled.html): popravek napišete ali poveste, stran pa ga takoj zapiše kot
// opravilo za lokalno gradnjo (NG.posljiPopravek). Opravilo vsebuje le popravljeni del odprte verzije.
// Gumb stoji velik na levi strani 3D pogleda; okno je eno samo, zato menjava modela ne izbriše vpisanega.
(() => {
  const CSS = `
  #ppGumb{position:fixed;left:16px;top:50%;transform:translateY(-50%);z-index:2147483640;display:inline-flex;align-items:center;gap:12px;min-height:64px;padding:0 28px 0 22px;border:3px solid #fff;border-radius:999px;background:#b35234;color:#fff;font:700 20px system-ui,sans-serif;cursor:pointer;box-shadow:0 6px 26px rgba(0,0,0,.45)}
  #ppGumb:hover{background:#96412a}
  #ppGumb:focus-visible{outline:4px solid #4a2f22;outline-offset:2px}
  @media(max-width:600px){#ppGumb{left:10px;min-height:56px;padding:0 20px 0 16px;font-size:18px}}
  .ppUmik #ppGumb{display:none}
  #ppOkno{position:fixed;left:12px;top:calc(50% + 26px);transform:translateY(-50%);z-index:2147483647;width:min(400px,calc(100vw - 24px));max-height:calc(100vh - 76px);overflow:auto;box-sizing:border-box;background:#fffaf1;color:#4a2f22;border-radius:14px;padding:14px 16px 16px;box-shadow:0 8px 34px rgba(0,0,0,.45);font:14px/1.45 system-ui,sans-serif}
  #ppOkno[hidden]{display:none}
  #ppOkno h2{font:700 18px system-ui,sans-serif;margin:0}
  #ppOkno p{margin:8px 0}
  #ppOkno .v{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
  #ppOkno fieldset{border:0;margin:8px 0 0;padding:0;display:flex;gap:16px}
  #ppOkno #ppRast{display:flex;gap:8px;align-items:flex-start;margin-top:10px;padding:10px;border-radius:10px;background:#f1e4cf;cursor:pointer}
  #ppOkno #ppRast[hidden]{display:none}
  #ppOkno #ppNovo{display:flex;gap:8px;align-items:flex-start;padding:10px;border-radius:10px;background:#f1e4cf;cursor:pointer}
  #ppOkno #ppNovo[hidden]{display:none}
  #ppNovo input{width:20px;height:20px;margin:0;flex:none;accent-color:#b35234}
  #ppNovo small{display:block}
  #ppOkno #ppPorocilo ul{margin:4px 0 8px;padding-left:20px}
  #ppRast input[hidden]{display:none}
  #ppRast input{width:20px;height:20px;margin:0;flex:none;accent-color:#b35234}
  #ppOkno textarea{display:block;width:100%;box-sizing:border-box;min-height:96px;margin:10px 0;padding:10px;border:1px solid #c3a785;border-radius:10px;background:#fff;color:inherit;font:16px/1.4 system-ui,sans-serif;resize:vertical}
  #ppOkno button{min-height:40px;border-radius:10px;padding:8px 14px;font:600 14px system-ui,sans-serif;cursor:pointer;border:1px solid #4a2f22;background:transparent;color:#4a2f22}
  #ppOkno button:disabled{opacity:.5;cursor:default}
  #ppOkno #ppPoslji{background:#b35234;border-color:#b35234;color:#fff}
  #ppOkno #ppZapri{background:#4a2f22;color:#fff;min-height:0;padding:6px 12px}
  #ppMic[aria-pressed=true]{background:#4a2f22!important;color:#fff!important}
  #ppOkno .n{color:#a3271a;font-weight:600}
  #ppOkno a{color:#96412a;font-weight:600}
  #ppOkno [role=status]:empty,#ppOkno .n:empty{display:none}`;

  // Popravek zamenja le posamezne dele obstoječe hiše. Tako dolg opis je zasnova in ne popravek, zato zanj predlagamo novo hišo.
  const DOLG_OPIS = 500;
  let projekt = "", deli = {}, okno = null;

  // pot in vrt sta poti datotek odprtega ogleda: <projekt>/<obdelava>/<datoteka>
  // moznosti (upošteva se prvi klic): { obOdpiranju(), obPoslano(), odpriVerzijo(href), rastline() }
  // rastline(): na plošči »Vrt« skrite ali znova prikazane rastline, ki jih odprti model še nima tako: { skrito, opis } ali null;
  // skrito = null: tega ni mogoče poslati, opis pove zakaj
  async function pripravi(pot, vrt, moznosti) {
    const [p, verzija, stran] = pot.split("/"), objekt = stran === "model.html";
    projekt = p; deli = objekt ? { zgradi: verzija } : { sadovnjak: verzija };
    if (objekt && vrt) deli.sadovnjak = vrt.split("/")[1];
    if (!okno) okno = ustvari(moznosti);
    okno.osvezi();
  }
  const osveziRastline = () => { if (okno) okno.rastline(); };
  // brez modela ni česa popravljati
  const skrij = () => { if (okno) okno.skrij(); };
  const zapri = () => { if (okno) okno.zapri(); };
  // v modelu je odprta plošča na levi: gumb bi jo prekrival
  const umakni = (da) => document.documentElement.classList.toggle("ppUmik", da);

  // popravek zahteva drugo vrsto objekta, kot jo parcela po OPN dopušča; če podatkov ni, popravka ne ustavimo
  async function neskladje(verzija, besedilo) {
    const N = window.NGNamembnost, vrsta = N.izZelja([besedilo]);
    if (!vrsta) return "";
    try {
      const v = (await window.NG.seznamObdelav()).find((x) => x.id === verzija);
      return v ? N.neskladje(vrsta, await N.poisci(v)) : "";
    } catch { return ""; }
  }

  function ustvari(moznosti) {
    const NG = window.NG;
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const g = document.createElement("button");
    g.id = "ppGumb"; g.type = "button"; 
    g.innerHTML = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13 7 4 4"/></svg>Posodobi';
    g.title = "Napišite ali povejte, kaj naj popravimo";
    g.setAttribute("aria-expanded", "false"); g.setAttribute("aria-controls", "ppOkno");
    const o = document.createElement("section");
    o.id = "ppOkno"; o.hidden = true; o.setAttribute("aria-labelledby", "ppNaslov");
    o.innerHTML = `<div class="v"><h2 id="ppNaslov">Posodobi</h2><button type="button" id="ppZapri">Zapri</button></div>
      <fieldset id="ppDeli" aria-label="Kaj popravljamo"><label><input type="radio" name="ppDel" value="zgradi" checked> Objekt</label><label><input type="radio" name="ppDel" value="sadovnjak"> Gozdni vrt</label></fieldset>
      <textarea id="ppBesedilo" aria-label="Popravek" placeholder="Napišite ali povejte, kaj naj popravimo, npr. »teraso podaljšaj za 2 m proti jugu«"></textarea>
      <label id="ppNovo"><input type="checkbox"><span><b>Zasnuj hišo na novo</b><small>Za nov tloris, obliko ali daljši opis želja. Traja do 30 minut. Brez kljukice popravimo le posamezne dele sedanje hiše. Prejšnja verzija ostane shranjena.</small></span></label>
      <label id="ppRast" hidden><input type="checkbox" checked><span></span></label>
      <div class="v" style="margin-top:10px"><button type="button" id="ppMic" aria-pressed="false">🎤 <span>Govori</span></button><button type="button" id="ppPoslji">Pošlji v obdelavo</button></div>
      <p id="ppMicStanje" role="status"></p><p id="ppNapaka" class="n" role="alert"></p><p id="ppStanje" role="status"></p><div id="ppPorocilo"></div>`;
    document.body.append(g, o);
    const $ = (id) => o.querySelector("#" + id), besedilo = $("ppBesedilo");
    let govorjeno = false, tik = null, opozorjeno = "", poslano = "", izbralNovo = false;
    const novo = $("ppNovo").querySelector("input");
    novo.addEventListener("change", () => { izbralNovo = true; });
    const izbraniDel = () => Object.keys(deli).length > 1 ? o.querySelector("[name=ppDel]:checked").value : Object.keys(deli)[0];
    const osveziNovo = () => {
      $("ppNovo").hidden = izbraniDel() !== "zgradi" || (!deli.sadovnjak && oVrtu(besedilo.value) && besedilo.value.trim().length <= DOLG_OPIS);
      if (!izbralNovo) novo.checked = besedilo.value.trim().length > DOLG_OPIS;
    };

    const mic = window.NGGlas.mikrofon($("ppMic"), $("ppMicStanje"), {
      navodilo: "Govorite. Besedilo lahko pred pošiljanjem popravite.",
      niPodpore: "Popravek lahko napišete.",
      obBesedilu: (t) => { besedilo.value = (besedilo.value.trim() + " " + t.trim()).trim(); govorjeno = true; izberiDel(); $("ppMicStanje").textContent = ""; },
      obStanju: (da) => { $("ppPoslji").disabled = da; },  // da se zadnje povedane besede ne izgubijo
    });
    besedilo.addEventListener("input", () => {
      izberiDel();
      if (/https?:\/\/|www\./i.test(besedilo.value)) $("ppMicStanje").textContent = "Povezave gradnja ne more odpreti. Zgled opišite z besedami ali naložite njegovo sliko v plošči Objekt (»Naloži sliko primera«).";
    });
    // popravek o vrtu gre delu »Gozdni vrt« (rastline s seznamom in cenami), če uporabnik dela ni izbral sam
    let izbral = false;
    for (const r of o.querySelectorAll("[name=ppDel]")) r.addEventListener("change", () => { izbral = true; osveziNovo(); });
    const oVrtu = (t) => /gozdn\S*\s+(vrt|sadovnjak)|sadovnjak|zasadi|sadik/i.test(t);
    const izberiDel = () => {
      if (!izbral && deli.sadovnjak && deli.zgradi) {
        // dolg opis hiše vrt le omeni, zato ostane pri objektu
        const del = oVrtu(besedilo.value) && besedilo.value.trim().length <= DOLG_OPIS ? "sadovnjak" : "zgradi";
        o.querySelector(`[name=ppDel][value=${del}]`).checked = true;
      }
      osveziNovo();
    };
    const odpri = (da) => {
      if (da) moznosti.obOdpiranju();
      o.hidden = !da; g.setAttribute("aria-expanded", String(da));
      if (da) besedilo.focus(); else if (mic) mic.ustavi();
    };
    g.addEventListener("click", () => odpri(o.hidden));
    $("ppZapri").addEventListener("click", () => { odpri(false); g.focus(); });
    o.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); odpri(false); g.focus(); } });

    // kaj je popravek spremenil in česa ni; neizvedeno lahko uporabnik z enim klikom pošlje kot novo zasnovo
    function pokaziPorocilo(l) {
      const p = $("ppPorocilo"), r = l.porocilo;
      p.textContent = "";
      if (!r) return;
      for (const [naslov, vrstice] of [["Spremenjeno v modelu:", r.izvedeno], ["Ni izvedeno:", r.neizvedeno]]) {
        if (!vrstice || !vrstice.length) continue;
        const b = document.createElement("b"), ul = document.createElement("ul");
        b.textContent = naslov;
        for (const v of vrstice) { const li = document.createElement("li"); li.textContent = v; ul.append(li); }
        p.append(b, ul);
      }
      if (!(r.neizvedeno || []).length || !poslano) return;
      const g = document.createElement("button"), t = poslano;
      g.type = "button"; g.textContent = "Pripravi za novo zasnovo";
      g.addEventListener("click", () => {
        besedilo.value = t; izbral = izbralNovo = true; novo.checked = true;
        o.querySelector("[name=ppDel][value=zgradi]").checked = true;
        osveziNovo(); $("ppPoslji").focus();
      });
      p.append(g);
    }

    // stanje poslanega opravila; ko je končano, ponudi povezavo na novo verzijo
    async function spremljaj(id) {
      clearTimeout(tik);
      let cas = 30000;
      try {
        const l = await NG.lokalnoOpravilo(id), s = $("ppStanje");
        if (!l || l.stanje === "preklicano") { s.textContent = "To opravilo je nadomestilo novejše."; return; }
        if (l.stanje === "cakajoce") s.textContent = "✓ Popravek je poslan v obdelavo. Ko bo končan, dobite obvestilo na e-mail.";
        else if (l.stanje === "v_teku") { s.textContent = "Popravek se izdeluje. " + (l.napredek || ""); cas = 10000; }
        else if (l.stanje === "napaka") { s.textContent = ""; $("ppNapaka").textContent = "Obdelava ni uspela: " + (l.napaka || "neznana napaka"); return; }
        else {
          pokaziPorocilo(l);
          if (l.nacin === "brez_sprememb") { s.textContent = "Model je ostal nespremenjen: zahtevanega s popravkom ni bilo mogoče izvesti ali pa v modelu že velja."; return; }
          s.textContent = l.nacin === "polna" ? "✓ Nova zasnova je izdelana. " : "✓ Popravek je izdelan. ";
          const href = window.NGVerzije.povezavaOpravila(l, await NG.seznamObdelav());
          if (href) { const a = document.createElement("a"); a.href = href; a.textContent = "Odpri novo verzijo"; a.addEventListener("click", (e) => { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); moznosti.odpriVerzijo(href); }); s.append(a); }
          return;
        }
      } catch { /* kratek izpad povezave: poskusimo znova */ }
      tik = setTimeout(spremljaj, cas, id);
    }

    const zaPosiljanje = () => { const r = moznosti.rastline(); return r && r.skrito ? r : null; };
    $("ppPoslji").addEventListener("click", async () => {
      const t = besedilo.value.trim(), b = $("ppPoslji"), ras = $("ppRast").querySelector("input").checked ? zaPosiljanje() : null;
      $("ppNapaka").textContent = "";
      if (!t && !ras) { $("ppNapaka").textContent = "Najprej napišite ali povejte popravek."; besedilo.focus(); return; }
      // vrta v tej verziji še ni: želja o sadovnjaku ga zasnuje na novo, ker ga popravek 3D modela ne riše
      const novVrt = !deli.sadovnjak && oVrtu(t) && t.length <= DOLG_OPIS, del = novVrt ? "sadovnjak" : izbraniDel();
      const znova = !!t && del === "zgradi" && novo.checked;
      b.disabled = true; $("ppStanje").textContent = "Pošiljam …"; $("ppPorocilo").textContent = ""; clearTimeout(tik);
      try {
        const n = del === "zgradi" && opozorjeno !== t ? await neskladje(deli[del], t) : "";
        if (n) { opozorjeno = t; $("ppStanje").textContent = ""; $("ppNapaka").textContent = `⚠ ${n} Če želite popravek vseeno, znova kliknite »Pošlji v obdelavo«.`; return; }
        let l = ras && await NG.posljiVrt(projekt, { verzija: deli.sadovnjak, skrito: ras.skrito, besedilo: "prikaz rastlin, " + ras.opis });
        if (ras) $("ppRast").querySelector("input").checked = false;  // poslano; naslednji popravek tega ne pošlje še enkrat
        if (t) l = await NG.posljiPopravek(projekt, del, novVrt ? deli.zgradi : deli[del], t, govorjeno, novVrt, znova);
        poslano = del === "zgradi" && !znova ? t : "";
        besedilo.value = ""; govorjeno = izbral = izbralNovo = false; osveziNovo(); moznosti.obPoslano();
        await spremljaj(l.id);
      } catch (e) { $("ppStanje").textContent = ""; $("ppNapaka").textContent = (e && e.message) || "Popravka ni bilo mogoče poslati."; }
      finally { b.disabled = false; }
    });
    return {
      osvezi: () => { osveziRastline(); g.hidden = false; $("ppDeli").hidden = Object.keys(deli).length < 2; osveziNovo(); },
      rastline: () => {
        const ras = moznosti.rastline();
        const polje = $("ppRast").querySelector("input"), napis = $("ppRast").querySelector("span"), prej = napis.textContent;
        $("ppRast").hidden = !ras; polje.hidden = !!ras && !ras.skrito;
        napis.textContent = !ras ? "" : !ras.skrito ? ras.opis : `Posodobi tudi rastline v modelu (${ras.opis}). Besedilo ni potrebno, žetonov ne porabi.`;
        if (napis.textContent !== prej) polje.checked = true;
      },
      zapri: () => { if (!o.hidden) odpri(false); },
      skrij: () => { if (!o.hidden) odpri(false); g.hidden = true; },
    };
  }
  window.NGPopravki = { pripravi, skrij, zapri, umakni, osveziRastline };
})();
