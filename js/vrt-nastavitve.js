// Plošča »Vrt« v konfiguratorju (moj.html): vrste rastlin, gostota zasaditve, sloji, jarki in poti gozdnega vrta.
// Nastavitve so v projektu pod nastavitve.sadovnjak = { vrste: [skupine], vrt: { zasaditev, izklopljeni, jarki, poti,
// dodaj, odstrani, osnova } }. Uveljavi jih koda (streznik/app/sadovnjak/nastavitve.py), zato pri že zasnovanem vrtu
// ne porabijo žetonov. dodaj in odstrani sta razliki glede na izbor zadnje zasnove (osnova = njen id).
(() => {
  const CENIK = /*CENIK*/{"opomba":"Okvirne maloprodajne cene slovenskih drevesnic in vrtnih centrov (december 2026), brez dostave in sajenja. Pred nakupom preveri pri drevesnici.","polja":["latinsko ime","cena","enota","polje izbora (kam gre vrsta, ki jo uporabnik doda)","pridelek: p = poletje, j = jesen"],"valuta":"EUR","vrste":{"Jablana bobovec":["Malus domestica 'Bobovec'",28,"drevo","visoka","j"],"Jablana boskop":["Malus domestica 'Schöner aus Boskoop'",28,"drevo","visoka","j"],"Jablana carjevič":["Malus domestica 'Carjevič'",28,"drevo","visoka","p"],"Jablana jonatan":["Malus domestica 'Jonathan'",28,"drevo","visoka","j"],"Jablana kanadka":["Malus domestica 'Kanadska reneta'",28,"drevo","visoka","j"],"Jablana krivopecelj":["Malus domestica 'Krivopecelj'",28,"drevo","visoka","j"],"Hruška tepka":["Pyrus communis 'Tepka'",30,"drevo","visoka","j"],"Hruška viljamovka":["Pyrus communis 'Williams'",30,"drevo","visoka","p"],"Češnja":["Prunus avium",32,"drevo","visoka","p"],"Češplja":["Prunus domestica",26,"drevo","visoka","j"],"Renkloda":["Prunus domestica subsp. italica",26,"drevo","visoka","p"],"Kutina":["Cydonia oblonga",26,"drevo","nizka","j"],"Vinogradniška breskev":["Prunus persica",22,"drevo","visoka","j"],"Marelica":["Prunus armeniaca",28,"drevo","visoka","p"],"Mušmula":["Mespilus germanica",25,"sadika v loncu","nizka","j"],"Goumi":["Elaeagnus multiflora",18,"sadika v loncu","nizka","p"],"Kovačnik":["Lonicera caerulea (užitno kosteničevje)",12,"sadika v loncu","nizka","p"],"Sibirska akacija":["Caragana arborescens",10,"sadika","nizka",""],"Aronija":["Aronia melanocarpa",9,"sadika v loncu","grmovnice_sonce","p"],"Črni ribez":["Ribes nigrum",7,"sadika v loncu","grmovnice_senca","p"],"Rdeči ribez":["Ribes rubrum",7,"sadika v loncu","grmovnice_senca","p"],"Josta":["Ribes × nidigrolaria",9,"sadika v loncu","grmovnice_senca","p"],"Kosmulja":["Ribes uva-crispa",8,"sadika v loncu","grmovnice_senca","p"],"Malina":["Rubus idaeus",4,"sadika","grmovnice_sonce","p"],"Robida brez trnov":["Rubus fruticosus 'Thornless'",8,"sadika v loncu","grmovnice_sonce","p"],"Črni bezeg":["Sambucus nigra",6,"sadika","ziva_meja","p"],"Dren":["Cornus mas",7,"sadika","ziva_meja","p"],"Leska":["Corylus avellana",6,"sadika","ziva_meja","j"],"Rakitovec":["Hippophae rhamnoides",9,"sadika","ziva_meja","j"],"Šipek":["Rosa canina",4,"sadika","ziva_meja","j"],"Vinska trta":["Vitis vinifera",6,"cepljenka","grmovnice_sonce","j"],"Drobnjak":["Allium schoenoprasum",3,"lonček","zacimbe_vlazne",""],"Koper":["Anethum graveolens",2,"lonček","zacimbe_vlazne",""],"Luštrek":["Levisticum officinale",4,"lonček","zacimbe_vlazne",""],"Melisa":["Melissa officinalis",3.5,"lonček","zacimbe_vlazne",""],"Meta (v koritu)":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Meta":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Origano":["Origanum vulgare",3.5,"lonček","zacimbe_suhe",""],"Peteršilj":["Petroselinum crispum",2,"lonček","zacimbe_vlazne",""],"Rožmarin":["Salvia rosmarinus",5,"lonček","zacimbe_suhe",""],"Sivka":["Lavandula angustifolia",4,"lonček","zacimbe_suhe",""],"Šetraj":["Satureja montana",3.5,"lonček","zacimbe_suhe",""],"Timijan":["Thymus vulgaris",3.5,"lonček","zacimbe_suhe",""],"Žajbelj":["Salvia officinalis",4,"lonček","zacimbe_suhe",""],"Gabez":["Symphytum officinale",6,"sadika"],"Česen":["Allium sativum",0.4,"strok"],"Narcise":["Narcissus",0.5,"čebulica"],"Bela detelja":["Trifolium repens",0.5,"seme za krog"],"Boraga":["Borago officinalis",0.5,"seme za krog"],"Rman":["Achillea millefolium",3.5,"lonček"],"Gozdna jagoda":["Fragaria vesca",2.5,"lonček","zacimbe_vlazne",""],"Rabarbara":["Rheum rhabarbarum",8,"sadika","zacimbe_vlazne",""],"Ognjič":["Calendula officinalis",0.3,"seme za krog","zacimbe_suhe",""],"Kapucinka":["Tropaeolum majus",0.3,"seme za krog","zacimbe_suhe",""],"Topinambur":["Helianthus tuberosus",1,"gomolj","zacimbe_suhe",""]},"sloj":{"canopy":28,"low":18,"shrub":8,"hedge":6,"herb":3.5,"guild":1}}/*KONEC*/;
  // sloj → polja izbora rastlin; visoka in nizka drevesa so v izboru po višinskih pasovih
  const SLOJI = [["canopy", "Visoka drevesa", ["visoka"]], ["low", "Nizka drevesa in dušikovci", ["nizka"]], ["shrub", "Grmovnice", ["grmovnice_senca", "grmovnice_sonce"]],
    ["hedge", "Živa meja", ["ziva_meja"]], ["herb", "Začimbnice in zelišča", ["zacimbe_vlazne", "zacimbe_suhe"]]];
  const SKUPINE = ["jablane", "hruške", "češnje", "slive", "orehi", "kostanj", "jagodičevje", "vinska trta", "zelišča"];
  const PRIVZETO = { zasaditev: 100, izklopljeni: [], jarki: true, poti: false, dodaj: [], odstrani: [] };
  const CSS = `
  #vrtNast h3{font-size:16px;margin:20px 0 8px}
  #vrtNast .vn-s{display:flex;flex-wrap:wrap;gap:8px}
  #vrtNast .vn-s button{min-height:40px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:transparent;color:inherit;font:14px system-ui,sans-serif;cursor:pointer}
  #vrtNast .vn-s button[data-st=da]{background:#dfe8cf;border-color:#6d8a4a;font-weight:600}
  #vrtNast .vn-s button[data-st=ne]{color:var(--mut);text-decoration:line-through}
  #vrtNast .vn-s button:focus-visible{outline:3px solid var(--brick);outline-offset:2px}
  #vrtNast details{border-top:1px solid var(--line);padding:4px 0}
  #vrtNast summary{cursor:pointer;min-height:40px;display:flex;align-items:center;justify-content:space-between;gap:10px;font-weight:600}
  #vrtNast summary::-webkit-details-marker{display:none}
  #vrtNast summary::after{content:"▾";margin-left:0}
  #vrtNast summary small{margin-left:auto;font-weight:400;color:var(--mut)}
  #vrtNast details .vn-s{padding:6px 0 12px}
  #vrtNast input[type=range]{width:100%;min-height:36px;accent-color:var(--brick)}
  #vrtNast .vn-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let el = null, obSpremembi = () => {}, shranjeno = null, n = null, r = null, izbor = {}, odprti = new Set(["canopy"]);

  // vrste zadnje zasnove po slojih
  function izIzbora(x) {
    const d = {};
    if (!x) return d;
    for (const [k, , polja] of SLOJI) d[k] = [...new Set(polja.flatMap((p) => k === "canopy" || k === "low" ? (x.pasovi || []).flatMap((b) => b[p] || []) : x[p] || []))];
    return d;
  }
  const vZasnovi = (ime) => Object.values(izbor).some((s) => s.includes(ime));
  const stanje = (ime) => n.odstrani.includes(ime) ? "ne" : n.dodaj.includes(ime) || vZasnovi(ime) ? "da" : "";
  // vrsta je lahko v dveh slojih (kutina), prikažemo jo enkrat: v sloju iz cenika, neznano v prvem sloju zasnove
  function vrsteSloja(k, polja) {
    const cenik = Object.keys(CENIK.vrste).filter((v) => polja.includes(CENIK.vrste[v][3])), prej = SLOJI.slice(0, SLOJI.findIndex((s) => s[0] === k));
    const drugje = (v) => (CENIK.vrste[v] || [])[3] || prej.some(([p]) => (izbor[p] || []).includes(v));
    return [...cenik, ...(izbor[k] || []).filter((v) => !drugje(v))];
  }
  // Nastavitve za prikazano zasnovo. Novejša zasnova že vsebuje prejšnje spremembe vrst; če je popravek z besedilom
  // (»Posodobi«) vrsto vrnil ali odstranil, velja popravek.
  function uskladi() {
    const v = { ...PRIVZETO, ...((shranjeno || {}).vrt || {}) };
    const delez = Number((shranjeno || {}).delez);  // polje iz starejših projektov
    if (!(shranjeno || {}).vrt && delez >= 10 && delez <= 100) v.zasaditev = Math.round(delez / 5) * 5;
    n = { ...v, izklopljeni: [...v.izklopljeni], dodaj: [...v.dodaj], odstrani: [...v.odstrani] };
    if (r && n.osnova !== r._id) {
      const izklopljene = new Set(n.izklopljeni.flatMap((k) => izbor[k] || []));
      n.dodaj = n.dodaj.filter(vZasnovi);
      n.odstrani = n.odstrani.filter((x) => !vZasnovi(x) || izklopljene.has(x));
    }
  }
  function spremenjeno() {
    const { delez, jarki, meja, ...ostalo } = shranjeno || {};  // polja, ki jih je ta plošča nadomestila
    shranjeno = { ...ostalo, vrt: { ...n, ...(r && { osnova: r._id }) } };
    if (!r) delete shranjeno.vrt.osnova;
    obSpremembi();
  }

  const kljukica = (ime, oznaka, da) => `<label class="chk"><input type="checkbox" name="${ime}" ${da ? "checked" : ""}><span>${oznaka}</span></label>`;
  function izrisi() {
    if (!el || !n) return;
    const fokus = el.contains(document.activeElement) && document.activeElement.dataset.vrsta;
    const skupine = (shranjeno || {}).vrste || [];
    el.innerHTML = `
      <h3><label for="vnDelez">Gostota zasaditve: <output id="vnOut">${n.zasaditev} %</output></label></h3>
      <input type="range" id="vnDelez" name="zasaditev" min="10" max="100" step="5" value="${n.zasaditev}">
      <p class="mut small">100 % je poln gozdni vrt. Pri manj ostane enakomerno redkejša zasaditev z več trate; živa meja ostane strnjena.</p>
      <h3>Kaj naj bo v vrtu</h3>
      <div class="vn-k">${SLOJI.map(([k, ime]) => kljukica("sloj-" + k, ime, !n.izklopljeni.includes(k))).join("")}
        ${kljukica("jarki", "Jarki za vodo (na pobočju)", n.jarki)}${kljukica("poti", "Poti skozi vrt (1,2 m)", n.poti)}</div>
      <h3>Vrste rastlin</h3>
      <p class="mut small" style="margin-bottom:8px">${r ? "Zelene so v vrtu. Kliknite vrsto, da jo dodate ali odstranite." : "Vrste izbere Claude po legi parcele. Klik: vrsta naj bo v vrtu, drugi klik: naj je ne bo, tretji: po presoji."}</p>
      ${r ? "" : `<p class="small" style="margin:0 0 6px"><b>Najraje imam</b></p><div class="vn-s" style="margin-bottom:12px">${SKUPINE.map((s) => `<button type="button" data-skupina="${s}" data-st="${skupine.includes(s) ? "da" : ""}" aria-pressed="${skupine.includes(s)}">${s}</button>`).join("")}</div>`}
      <div class="vn-s" role="group" aria-label="Čas pridelka" style="margin-bottom:10px"><button type="button" data-sezona="p">Samo poletni pridelek</button><button type="button" data-sezona="j">Samo jesenski pridelek</button><button type="button" data-sezona="">Ponastavi vrste</button></div>
      ${SLOJI.filter(([k]) => !n.izklopljeni.includes(k)).map(([k, ime, polja]) => {
        const v = vrsteSloja(k, polja), da = v.filter((x) => stanje(x) === "da").length;
        return `<details data-sloj="${k}" ${odprti.has(k) ? "open" : ""}><summary>${ime}<small>${r || da ? `${da} od ${v.length}` : "po presoji"}</small></summary><div class="vn-s">${v.map((x) => {
          const s = stanje(x), viden = r && s === "ne" ? "" : s;
          return `<button type="button" data-vrsta="${esc(x)}" data-st="${viden}" aria-pressed="${s === "da"}" title="${{ da: "V vrtu", ne: "Ne bo v vrtu", "": r ? "Ni v vrtu" : "Po presoji" }[s]}">${viden === "da" ? "✓ " : viden === "ne" ? "✕ " : r ? "+ " : ""}${esc(x)}</button>`;
        }).join("")}</div></details>`;
      }).join("")}`;
    if (fokus) { const b = [...el.querySelectorAll("[data-vrsta]")].find((x) => x.dataset.vrsta === fokus); if (b) b.focus(); }
  }

  function nastavi(ime, novo) {
    n.dodaj = n.dodaj.filter((x) => x !== ime); n.odstrani = n.odstrani.filter((x) => x !== ime);
    if (novo === "da" && !vZasnovi(ime)) n.dodaj.push(ime);
    if (novo === "ne" && (!r || vZasnovi(ime))) n.odstrani.push(ime);
  }
  const prazenSloj = (k) => { const s = SLOJI.find((x) => x[0] === k); return !!r && !vrsteSloja(k, s[2]).some((x) => stanje(x) === "da"); };
  function klikVrste(ime, k) {
    const s = stanje(ime);
    nastavi(ime, r ? (s === "da" ? "ne" : "da") : { "": "da", da: "ne", ne: "" }[s]);
    // brez zadnje vrste sloja ni: izklopimo ga, vrste pa ostanejo za ponovni vklop
    if (prazenSloj(k)) { nastavi(ime, "da"); n.izklopljeni.push(k); }
  }
  // le vrste z izbranim časom pridelka; sloj, ki bi ostal brez vrst, dobi primerne iz cenika
  function sezona(s) {
    if (!s) { n.dodaj = []; n.odstrani = []; return; }
    for (const [k, , polja] of SLOJI.slice(0, 3)) {
      const v = vrsteSloja(k, polja), cas = (x) => (CENIK.vrste[x] || [])[4];
      for (const x of v) if (cas(x) && cas(x) !== s) nastavi(x, "ne"); else if (n.odstrani.includes(x)) nastavi(x, "");
      if (r && !v.some((x) => stanje(x) === "da")) v.filter((x) => cas(x) === s).forEach((x) => nastavi(x, "da"));
    }
  }

  function pripravi(element, sadovnjak, ob) {
    if (!el) {
      document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
      element.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return;
        if (b.dataset.vrsta) klikVrste(b.dataset.vrsta, b.closest("details").dataset.sloj);
        else if (b.dataset.sezona !== undefined) sezona(b.dataset.sezona);
        else if (b.dataset.skupina) { const v = (shranjeno || {}).vrste || [], s = b.dataset.skupina; shranjeno = { ...shranjeno, vrste: v.includes(s) ? v.filter((x) => x !== s) : [...v, s] }; }
        else return;
        spremenjeno(); izrisi();
      });
      element.addEventListener("input", (e) => { if (e.target.name === "zasaditev") { n.zasaditev = Number(e.target.value); element.querySelector("#vnOut").textContent = n.zasaditev + " %"; spremenjeno(); } });
      element.addEventListener("change", (e) => {
        const { name, checked } = e.target;
        if (name === "jarki" || name === "poti") n[name] = checked;
        else if (name.startsWith("sloj-")) { const k = name.slice(5); n.izklopljeni = n.izklopljeni.filter((x) => x !== k); if (!checked) n.izklopljeni.push(k); }
        else return;
        spremenjeno(); izrisi(); element.querySelector(`[name="${name}"]`).focus();
      });
      element.addEventListener("toggle", (e) => { const k = e.target.dataset.sloj; if (k) odprti[e.target.open ? "add" : "delete"](k); }, true);
    }
    el = element; obSpremembi = ob; shranjeno = sadovnjak ? JSON.parse(JSON.stringify(sadovnjak)) : null;
    uskladi(); izrisi();
  }
  // zadnja zasnova vrta za vpisano parcelo (rezultat obdelave) ali null
  function zasnova(rezultat) {
    r = rezultat && rezultat.izbor ? rezultat : null; izbor = izIzbora(r && r.izbor);
    uskladi(); izrisi();
  }
  const zaObdelavo = (vrt = n) => { if (!vrt) return null; const { osnova, ...v } = { ...PRIVZETO, ...vrt }; return v; };

  // kaj je drugače kot v zadnji zasnovi, za ploščo »Moje zahteve«; prazno = nič
  function sprememba() {
    if (!r) return "";
    const p = { ...PRIVZETO, ...(r.nastavitve || {}) }, d = [], ime = (k) => SLOJI.find((s) => s[0] === k)[1].toLowerCase();
    if (p.zasaditev !== n.zasaditev) d.push(`gostota ${n.zasaditev} %`);
    const vkl = p.izklopljeni.filter((k) => !n.izklopljeni.includes(k)), izk = n.izklopljeni.filter((k) => !p.izklopljeni.includes(k));
    if (vkl.length) d.push("dodan sloj: " + vkl.map(ime).join(", "));
    if (izk.length) d.push("brez sloja: " + izk.map(ime).join(", "));
    if (p.jarki !== n.jarki) d.push(n.jarki ? "z jarki" : "brez jarkov");
    if (p.poti !== n.poti) d.push(n.poti ? "s potmi" : "brez poti");
    const dodane = n.dodaj.filter((x) => !vZasnovi(x)), odstranjene = n.odstrani.filter(vZasnovi);
    if (dodane.length) d.push("dodano: " + dodane.join(", "));
    if (odstranjene.length) d.push("odstranjeno: " + odstranjene.join(", "));
    return d.join("; ");
  }
  window.NGVrt = { pripravi, zasnova, preberi: () => shranjeno, zaObdelavo, sprememba, prazen: () => n.izklopljeni.length === SLOJI.length };
})();
