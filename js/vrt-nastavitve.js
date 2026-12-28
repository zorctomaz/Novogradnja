// Plošča »Vrt« v konfiguratorju (moj.html): vrste rastlin, gostota zasaditve, sloji, jarki in poti gozdnega vrta.
// Nastavitve so v projektu pod nastavitve.sadovnjak = { vrste: [skupine], vrt: { zazidljivo, zasaditev, izklopljeni, jarki, poti,
// dodaj, odstrani, skrito, osnova,
// cvetje, cvetje_brez, trata, igrisce } }. Uveljavi jih koda (streznik/app/sadovnjak/nastavitve.py), zato pri že zasnovanem vrtu
// ne porabijo žetonov. dodaj in odstrani sta razliki glede na izbor zadnje zasnove (osnova = njen id).
// skrito: [»sloj/vrsta«] je le prikaz v 3D pogledu in velja takoj; »Posodobi« ali »Obdelaj vrt« skrite rastline izpusti
// tudi iz modela, njihova mesta pa ostanejo prazna. Odstranjeno vrsto (odstrani) nadomestijo druge.
(() => {
  const CENIK = /*CENIK*/{"opomba":"Okvirne maloprodajne cene slovenskih drevesnic in vrtnih centrov (december 2026), brez dostave in sajenja. Pred nakupom preveri pri drevesnici.","polja":["latinsko ime","cena","enota","polje izbora (kam gre vrsta, ki jo uporabnik doda)","pridelek: p = poletje, j = jesen"],"valuta":"EUR","vrste":{"Jablana bobovec":["Malus domestica 'Bobovec'",28,"drevo","visoka","j"],"Jablana boskop":["Malus domestica 'Schöner aus Boskoop'",28,"drevo","visoka","j"],"Jablana carjevič":["Malus domestica 'Carjevič'",28,"drevo","visoka","p"],"Jablana jonatan":["Malus domestica 'Jonathan'",28,"drevo","visoka","j"],"Jablana kanadka":["Malus domestica 'Kanadska reneta'",28,"drevo","visoka","j"],"Jablana krivopecelj":["Malus domestica 'Krivopecelj'",28,"drevo","visoka","j"],"Hruška tepka":["Pyrus communis 'Tepka'",30,"drevo","visoka","j"],"Hruška viljamovka":["Pyrus communis 'Williams'",30,"drevo","visoka","p"],"Češnja":["Prunus avium",32,"drevo","visoka","p"],"Češplja":["Prunus domestica",26,"drevo","visoka","j"],"Renkloda":["Prunus domestica subsp. italica",26,"drevo","visoka","p"],"Kutina":["Cydonia oblonga",26,"drevo","nizka","j"],"Vinogradniška breskev":["Prunus persica",22,"drevo","visoka","j"],"Marelica":["Prunus armeniaca",28,"drevo","visoka","p"],"Mušmula":["Mespilus germanica",25,"sadika v loncu","nizka","j"],"Goumi":["Elaeagnus multiflora",18,"sadika v loncu","nizka","p"],"Kovačnik":["Lonicera caerulea (užitno kosteničevje)",12,"sadika v loncu","nizka","p"],"Sibirska akacija":["Caragana arborescens",10,"sadika","nizka",""],"Aronija":["Aronia melanocarpa",9,"sadika v loncu","grmovnice_sonce","p"],"Črni ribez":["Ribes nigrum",7,"sadika v loncu","grmovnice_senca","p"],"Rdeči ribez":["Ribes rubrum",7,"sadika v loncu","grmovnice_senca","p"],"Josta":["Ribes × nidigrolaria",9,"sadika v loncu","grmovnice_senca","p"],"Kosmulja":["Ribes uva-crispa",8,"sadika v loncu","grmovnice_senca","p"],"Malina":["Rubus idaeus",4,"sadika","grmovnice_sonce","p"],"Robida brez trnov":["Rubus fruticosus 'Thornless'",8,"sadika v loncu","grmovnice_sonce","p"],"Črni bezeg":["Sambucus nigra",6,"sadika","ziva_meja","p"],"Dren":["Cornus mas",7,"sadika","ziva_meja","p"],"Leska":["Corylus avellana",6,"sadika","ziva_meja","j"],"Rakitovec":["Hippophae rhamnoides",9,"sadika","ziva_meja","j"],"Šipek":["Rosa canina",4,"sadika","ziva_meja","j"],"Vinska trta":["Vitis vinifera",6,"cepljenka","grmovnice_sonce","j"],"Drobnjak":["Allium schoenoprasum",3,"lonček","zacimbe_vlazne",""],"Koper":["Anethum graveolens",2,"lonček","zacimbe_vlazne",""],"Luštrek":["Levisticum officinale",4,"lonček","zacimbe_vlazne",""],"Melisa":["Melissa officinalis",3.5,"lonček","zacimbe_vlazne",""],"Meta (v koritu)":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Meta":["Mentha × piperita",3.5,"lonček","zacimbe_vlazne",""],"Origano":["Origanum vulgare",3.5,"lonček","zacimbe_suhe",""],"Peteršilj":["Petroselinum crispum",2,"lonček","zacimbe_vlazne",""],"Rožmarin":["Salvia rosmarinus",5,"lonček","zacimbe_suhe",""],"Sivka":["Lavandula angustifolia",4,"lonček","zacimbe_suhe",""],"Šetraj":["Satureja montana",3.5,"lonček","zacimbe_suhe",""],"Timijan":["Thymus vulgaris",3.5,"lonček","zacimbe_suhe",""],"Žajbelj":["Salvia officinalis",4,"lonček","zacimbe_suhe",""],"Gabez":["Symphytum officinale",6,"sadika"],"Česen":["Allium sativum",0.4,"strok"],"Narcise":["Narcissus",0.5,"čebulica"],"Bela detelja":["Trifolium repens",0.5,"seme za krog","pokrovne_sonce",""],"Boraga":["Borago officinalis",0.5,"seme za krog"],"Rman":["Achillea millefolium",3.5,"lonček","roze_sonce",""],"Gozdna jagoda":["Fragaria vesca",2.5,"lonček","zacimbe_vlazne",""],"Rabarbara":["Rheum rhabarbarum",8,"sadika","zacimbe_vlazne",""],"Ognjič":["Calendula officinalis",0.3,"seme za krog","zacimbe_suhe",""],"Kapucinka":["Tropaeolum majus",0.3,"seme za krog","zacimbe_suhe",""],"Topinambur":["Helianthus tuberosus",1,"gomolj","zacimbe_suhe",""],"Travniška kadulja":["Salvia pratensis",4,"lonček","roze_sonce",""],"Ivanjščica":["Leucanthemum vulgare",3.5,"lonček","roze_sonce",""],"Njivsko grabljišče":["Knautia arvensis",4,"lonček","roze_sonce",""],"Navadni glavinec":["Centaurea jacea",4,"lonček","roze_sonce",""],"Ameriški slamnik":["Echinacea purpurea",5,"lonček","roze_sonce",""],"Žafran":["Crocus vernus",4,"10 čebulic","roze_sonce",""],"Orlica":["Aquilegia vulgaris",4,"lonček","roze_senca",""],"Pljučnik":["Pulmonaria officinalis",4.5,"lonček","roze_senca",""],"Trobentica":["Primula vulgaris",3,"lonček","roze_senca",""],"Gozdna krvomočnica":["Geranium sylvaticum",5,"lonček","roze_senca",""],"Mali zvonček":["Galanthus nivalis",5,"10 čebulic","roze_senca",""],"Ovčja bilnica":["Festuca ovina",3.5,"lonček","trave_sonce",""],"Migalica":["Briza media",4,"lonček","trave_sonce",""],"Pokončna stoklasa":["Bromopsis erecta",4,"lonček","trave_sonce",""],"Rušnata masnica":["Deschampsia cespitosa",4.5,"lonček","trave_senca",""],"Gozdna bekica":["Luzula sylvatica",4.5,"lonček","trave_senca",""],"Gozdni šaš":["Carex sylvatica",4.5,"lonček","trave_senca",""],"Materina dušica":["Thymus serpyllum",9,"3 sadike za krog","pokrovne_sonce",""],"Navadna nokota":["Lotus corniculatus",0.5,"seme za krog","pokrovne_sonce",""],"Plazeči skrečnik":["Ajuga reptans",9,"3 sadike za krog","pokrovne_senca",""],"Dišeča perla":["Galium odoratum",9,"3 sadike za krog","pokrovne_senca",""],"Plahtica":["Alchemilla vulgaris",9,"2 sadiki za krog","pokrovne_senca",""],"Balkanska krvomočnica":["Geranium macrorrhizum",10,"2 sadiki za krog","pokrovne_senca",""],"Teloh":["Helleborus niger",9,"lonček","pas_senca",""],"Spomladanska resa":["Erica carnea",5,"lonček","pas_sonce",""],"Nizka rudbekija":["Rudbeckia fulgida",5,"lonček","pas_sonce",""],"Hermelika":["Hylotelephium telephium",5,"lonček","pas_sonce",""],"Grmičasta astra":["Symphyotrichum dumosum",4.5,"lonček","pas_sonce",""],"Vrtna krizantema":["Chrysanthemum × rubellum",5,"lonček","pas_sonce",""],"Astilba":["Astilbe × arendsii",6,"lonček","pas_senca",""],"Hosta":["Hosta",7,"lonček","pas_senca",""],"Japonska anemona":["Anemone × hybrida",6,"lonček","pas_senca",""],"Bršljanasta ciklama":["Cyclamen hederifolium",6,"3 gomolji","pas_senca",""]},"sloj":{"canopy":28,"low":18,"shrub":8,"hedge":6,"herb":3.5,"guild":1,"flower":4,"grass":4,"cover":5},"pas":{"sonce":["Spomladanska resa","Mali zvonček","Žafran","Narcise","Travniška kadulja","Sivka","Ameriški slamnik","Nizka rudbekija","Hermelika","Grmičasta astra","Vrtna krizantema","Teloh"],"senca":["Teloh","Mali zvonček","Trobentica","Narcise","Orlica","Gozdna krvomočnica","Astilba","Hosta","Japonska anemona","Bršljanasta ciklama","Vrtna krizantema","Teloh"]}}/*KONEC*/;
  // sloj → polja izbora rastlin; visoka in nizka drevesa so v izboru po višinskih pasovih
  const SLOJI = [["canopy", "Visoka drevesa", ["visoka"]], ["low", "Nizka drevesa in dušikovci", ["nizka"]], ["shrub", "Grmovnice", ["grmovnice_senca", "grmovnice_sonce"]],
    ["hedge", "Živa meja", ["ziva_meja"]], ["herb", "Začimbnice in zelišča", ["zacimbe_vlazne", "zacimbe_suhe"]]];
  // rože, trave in pokrovne rastline namesto trate (streznik/app/sadovnjak/cvetje.py): vrste izbere koda, uporabnik jih lahko izključi (cvetje_brez)
  const CVETJE = [["flower", "Rože", ["roze_sonce", "roze_senca"]], ["grass", "Trave", ["trave_sonce", "trave_senca"]], ["cover", "Pokrovne rastline", ["pokrovne_sonce", "pokrovne_senca"]]];
  const vrsteCvetja = (polja) => Object.keys(CENIK.vrste).filter((v) => polja.includes(CENIK.vrste[v][3]));
  const SLOJI_3D = [...SLOJI, ["guild", "Gilde pod drevesi"], ...CVETJE].map(([k, ime]) => [k, ime]);
  const SKUPINE = ["jablane", "hruške", "češnje", "slive", "orehi", "kostanj", "jagodičevje", "vinska trta", "zelišča"];
  // gostota zasaditve: odstotek polnega vrta, ki ga razume strežnik; druge vrednosti so iz starejših projektov z drsnikom
  const GOSTOTE = [[100, "Gosto", "gosta"], [60, "Srednje", "srednja"], [30, "Redko", "redka"]];
  const gostota = (z) => GOSTOTE.reduce((a, b) => Math.abs(b[0] - z) < Math.abs(a[0] - z) ? b : a);
  const PRIVZETO = { zazidljivo: false, zasaditev: 100, izklopljeni: [], jarki: true, poti: false, dodaj: [], odstrani: [], skrito: [], cvetje: true, cvetje_brez: [], trata: true, igrisce: false, pas: true };
  const MESECI = ["januar", "februar", "marec", "april", "maj", "junij", "julij", "avgust", "september", "oktober", "november", "december"];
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
  #vrtNast .vn-p{border:1px solid var(--line);border-radius:12px;padding:4px 14px 12px;margin-top:14px}
  #vrtNast .vn-p h3{margin-top:10px}
  #vrtNast .vn-p label{display:flex;align-items:center;gap:8px;min-height:36px;cursor:pointer}
  #vrtNast .vn-p summary label{font-weight:600}
  #vrtNast .vn-p input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--brick)}
  #vrtNast .vn-p .vn-k{padding:0 0 8px 28px;gap:0 12px}
  #vrtNast .vn-k{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  let el = null, obSpremembi = () => {}, shranjeno = null, n = null, r = null, izbor = {}, odprti = new Set(["canopy"]);
  let model = null, obPrikazu = () => {};  // model: { rastline: [»sloj/vrsta«], skrito: [izpuščene pri obdelavi] } odprtega 3D pogleda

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
    n = { ...v, izklopljeni: [...v.izklopljeni], dodaj: [...v.dodaj], odstrani: [...v.odstrani], skrito: [...v.skrito], cvetje_brez: [...v.cvetje_brez] };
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
    obSpremembi(); obPrikazu(n.skrito);
  }

  // ---- prikaz v 3D: kljukice za vrste in sloje, ki so v odprtem modelu ali so bile iz njega izpuščene kot skrite
  const vModelu = () => model ? [...new Set([...model.rastline, ...model.skrito])] : [];
  const vrstaIz = (x) => x.slice(x.indexOf("/") + 1);
  function prikaz() {
    const vse = vModelu();
    if (!vse.length) return "";
    const skritih = vse.filter((x) => n.skrito.includes(x)).length;
    return `<div class="vn-p"><h3>Prikaz v 3D modelu</h3>
      <p class="mut small">Kljukica takoj pokaže ali skrije rastline v 3D pogledu. Vrsta ostane v zasnovi, dokler ne kliknete »Posodobi« ali »Obdelaj vrt«: takrat skrite rastline izginejo tudi iz modela, njihova mesta pa ostanejo prazna. Pozneje jih lahko vrnete.</p>
      <div class="vn-s" style="margin:8px 0"><button type="button" data-prikaz="vse"${skritih ? "" : " disabled"}>Pokaži vse</button><button type="button" data-prikaz="nic"${skritih === vse.length ? " disabled" : ""}>Skrij vse</button></div>
      ${SLOJI_3D.map(([k, ime]) => {
        const v = vse.filter((x) => x.startsWith(k + "/")).sort((a, b) => a.localeCompare(b, "sl")), vidnih = v.filter((x) => !n.skrito.includes(x)).length;
        if (!v.length) return "";
        return `<details data-sloj="p-${k}" ${odprti.has("p-" + k) ? "open" : ""}><summary><label><input type="checkbox" name="prikaz-sloj" value="${k}" ${vidnih ? "checked" : ""} data-delno="${vidnih > 0 && vidnih < v.length}">${ime}</label><small>${vidnih} od ${v.length}</small></summary>
          <div class="vn-k">${v.map((x) => `<label><input type="checkbox" name="prikaz" value="${esc(x)}" ${n.skrito.includes(x) ? "" : "checked"}><span>${esc(vrstaIz(x))}${model.rastline.includes(x) ? "" : ` <small class="mut">(ni v modelu${n.skrito.includes(x) ? "" : ", vrne se po »Posodobi«"})</small>`}</span></label>`).join("")}</div></details>`;
      }).join("")}</div>`;
  }
  function skrij(katere, da) {
    n.skrito = n.skrito.filter((x) => !katere.includes(x));
    if (da) n.skrito.push(...katere);
  }

  const kljukica = (ime, oznaka, da) => `<label class="chk"><input type="checkbox" name="${ime}" ${da ? "checked" : ""}><span>${oznaka}</span></label>`;
  function izrisi() {
    if (!el || !n) return;
    const fokus = el.contains(document.activeElement) && (document.activeElement.dataset.vrsta || document.activeElement.dataset.cvetje || document.activeElement.dataset.gostota);
    const skupine = (shranjeno || {}).vrste || [];
    el.innerHTML = `${prikaz()}
      ${model ? '<h3 style="font-size:18px;margin-top:26px">Zasnova vrta</h3><p class="mut small">Te nastavitve spremenijo, kaj se posadi: mesto odstranjene vrste dobijo druge rastline. Veljajo po »Obdelaj vrt«.</p>' : ""}
      <h3>Kje naj bo vrt</h3>
      <div class="vn-k">${kljukica("zazidljivo", "Vrt in rože tudi na zazidljivem delu parcele", n.zazidljivo)}</div>
      <p class="mut small">Prosto ostane le mesto za hišo in dovoz. Brez kljukice je zazidljivi del prazen, razen če drugje na parceli za vrt ni prostora.</p>
      <h3 id="vnGostota">Gostota zasaditve</h3>
      <div class="vn-s" role="group" aria-labelledby="vnGostota">${GOSTOTE.map(([z, ime]) => { const da = gostota(n.zasaditev)[0] === z; return `<button type="button" data-gostota="${z}" data-st="${da ? "da" : ""}" aria-pressed="${da}">${da ? "✓ " : ""}${ime}</button>`; }).join("")}</div>
      <p class="mut small" style="margin-top:8px">Gosto je poln gozdni vrt. Pri srednji in redki zasaditvi je dreves, grmov, zelišč, rož in trav enakomerno manj, zato je vrt cenejši, tla pa se zarastejo počasneje. Živa meja ostane strnjena.</p>
      <h3>Kaj naj bo v vrtu</h3>
      <div class="vn-k">${SLOJI.map(([k, ime]) => kljukica("sloj-" + k, ime, !n.izklopljeni.includes(k))).join("")}
        ${kljukica("jarki", "Jarki za vodo (na pobočju)", n.jarki)}${n.cvetje ? "" : kljukica("poti", "Poti skozi vrt (1,2 m)", n.poti)}</div>
      <div class="vn-p"><h3>Pas rož ob hiši</h3>
        <label><input type="checkbox" name="pas" ${n.pas ? "checked" : ""}><b>Zasadi 3 m širok pas okoli hiše</b></label>
        <p class="mut small">Nizke rastline in rože, izbrane tako, da vsak mesec prevladuje druga cvetoča vrsta. Višje so ob steni, nižje spredaj, dostop do vrat ostane prost.</p>
        ${n.pas ? `<details data-sloj="pas" ${odprti.has("pas") ? "open" : ""}><summary>Kaj cveti po mesecih<small>sonce · senca</small></summary>${MESECI.map((m, i) => `<div class="vn-s" style="align-items:center;padding:3px 0"><span style="width:84px">${m}</span>${[...new Set([CENIK.pas.sonce[i], CENIK.pas.senca[i]])].map((x) => { const j = !n.cvetje_brez.includes(x);
          return `<button type="button" data-cvetje="${esc(x)}" data-st="${j ? "da" : ""}" aria-pressed="${j}">${j ? "✓ " : "+ "}${esc(x)}</button>`; }).join("")}</div>`).join("")}</details>` : ""}</div>
      <div class="vn-p"><h3>Rože in trave brez košnje</h3>
        <label><input type="checkbox" name="cvetje" ${n.cvetje ? "checked" : ""}><b>Posadi rože, trave in pokrovne rastline</b></label>
        <p class="mut small">Po načelih permakulture zapolnijo prostor med drevjem namesto trate. Suha stebla porežete enkrat na leto, konec februarja; prvi dve leti je treba pleti in zalivati.</p>
        ${n.cvetje ? `<h3>Kje se kosi</h3><div class="vn-k" style="padding-left:0">${kljukica("poti", "Poti skozi vrt (1,2 m)", n.poti)}${n.pas ? "" : kljukica("trata", "Trata ob hiši (3 m)", n.trata)}${kljukica("igrisce", "Igrišče (približno 50 m²)", n.igrisce)}</div>
        ${CVETJE.map(([k, ime, polja]) => { const v = vrsteCvetja(polja), da = v.filter((x) => !n.cvetje_brez.includes(x)).length;
          return `<details data-sloj="${k}" ${odprti.has(k) ? "open" : ""}><summary>${ime}<small>${da} od ${v.length}</small></summary><div class="vn-s">${v.map((x) => { const j = !n.cvetje_brez.includes(x);
            return `<button type="button" data-cvetje="${esc(x)}" data-st="${j ? "da" : ""}" aria-pressed="${j}" title="${{ s: "Za sonce", e: "Za polsenco" }[CENIK.vrste[x][3].endsWith("sonce") ? "s" : "e"]}">${j ? "✓ " : "+ "}${esc(x)}</button>`; }).join("")}</div></details>`; }).join("")}` : ""}</div>
      <h3>Vrste dreves, grmov in zelišč</h3>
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
    for (const i of el.querySelectorAll("[data-delno=true]")) i.indeterminate = true;
    if (fokus) { const b = [...el.querySelectorAll("[data-vrsta],[data-cvetje],[data-gostota]")].find((x) => (x.dataset.vrsta || x.dataset.cvetje || x.dataset.gostota) === fokus); if (b) b.focus(); }
  }

  function nastavi(ime, novo) {
    n.dodaj = n.dodaj.filter((x) => x !== ime); n.odstrani = n.odstrani.filter((x) => x !== ime);
    if (novo === "da" && !vZasnovi(ime)) n.dodaj.push(ime);
    if (novo === "da") n.skrito = n.skrito.filter((x) => vrstaIz(x) !== ime);  // dodana vrsta naj bo tudi vidna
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
        else if (b.dataset.cvetje) {
          const x = b.dataset.cvetje, je = n.cvetje_brez.includes(x);
          n.cvetje_brez = n.cvetje_brez.filter((y) => y !== x);
          if (!je) n.cvetje_brez.push(x); else n.skrito = n.skrito.filter((y) => !CVETJE.some(([k]) => y === k + "/" + x));
        }
        else if (b.dataset.gostota) n.zasaditev = Number(b.dataset.gostota);
        else if (b.dataset.sezona !== undefined) sezona(b.dataset.sezona);
        else if (b.dataset.skupina) { const v = (shranjeno || {}).vrste || [], s = b.dataset.skupina; shranjeno = { ...shranjeno, vrste: v.includes(s) ? v.filter((x) => x !== s) : [...v, s] }; }
        else if (b.dataset.prikaz) { skrij(vModelu(), b.dataset.prikaz === "nic"); }
        else return;
        spremenjeno(); izrisi();
      });
      element.addEventListener("change", (e) => {
        const { name, checked, value } = e.target;
        if (name === "prikaz" || name === "prikaz-sloj") {
          skrij(name === "prikaz" ? [value] : vModelu().filter((x) => x.startsWith(value + "/")), !checked);
          spremenjeno(); izrisi();
          const i = [...element.querySelectorAll(`[name="${name}"]`)].find((x) => x.value === value); if (i) i.focus();
          return;
        }
        if (["zazidljivo", "jarki", "poti", "cvetje", "trata", "igrisce", "pas"].includes(name)) {
          n[name] = checked;
          if (name === "cvetje" && checked) n.skrito = n.skrito.filter((x) => !CVETJE.some(([k]) => x.startsWith(k + "/")));  // vklopljeno naj bo tudi vidno
        } else if (name.startsWith("sloj-")) { const k = name.slice(5); n.izklopljeni = n.izklopljeni.filter((x) => x !== k); if (!checked) n.izklopljeni.push(k); else n.skrito = n.skrito.filter((x) => !x.startsWith(k + "/")); }
        else return;
        spremenjeno(); izrisi(); element.querySelector(`[name="${name}"]`).focus();
      });
      element.addEventListener("toggle", (e) => { const k = e.target.dataset.sloj; if (k) odprti[e.target.open ? "add" : "delete"](k); }, true);
    }
    el = element; obSpremembi = ob; shranjeno = sadovnjak ? JSON.parse(JSON.stringify(sadovnjak)) : null;
    uskladi(); izrisi(); obPrikazu(n.skrito);
  }
  // rastline odprtega 3D pogleda (ogled.html); null = vrta v pogledu ni
  function vPogledu(m) { model = m; izrisi(); }
  // gumb »Pokaži rastline« v 3D pogledu: vse, kar je v odprtem modelu; iz modela že izpuščene ostanejo izpuščene
  function pokaziVse() { if (!n || !model) return; skrij(model.rastline, false); spremenjeno(); izrisi(); }
  // zadnja zasnova vrta za vpisano parcelo (rezultat obdelave) ali null
  function zasnova(rezultat) {
    r = rezultat && rezultat.izbor ? rezultat : null; izbor = izIzbora(r && r.izbor);
    uskladi(); izrisi();
  }
  // v modelu ne bi ostala nobena rastlina (gilde brez dreves ne štejejo)
  const vseSkrite = () => { const v = vModelu().filter((x) => !x.startsWith("guild/")); return !!v.length && v.every((x) => n.skrito.includes(x)); };
  const zaObdelavo = (vrt = n) => { const { osnova, ...v } = { ...PRIVZETO, ...(vrt || n) }; return v; };  // brez shranjenih veljajo privzete

  // kaj je drugače kot v zadnji zasnovi, za ploščo »Moje zahteve«; prazno = nič
  function sprememba() {
    if (!r) return "";
    const p = { ...PRIVZETO, cvetje: false, ...(r.nastavitve || {}) }, d = [], ime = (k) => SLOJI.find((s) => s[0] === k)[1].toLowerCase();
    if (p.zasaditev !== n.zasaditev) d.push(gostota(n.zasaditev)[2] + " zasaditev");
    if (!!p.zazidljivo !== n.zazidljivo) d.push(n.zazidljivo ? "tudi na zazidljivem delu" : "brez zazidljivega dela");
    const vkl = p.izklopljeni.filter((k) => !n.izklopljeni.includes(k)), izk = n.izklopljeni.filter((k) => !p.izklopljeni.includes(k));
    if (vkl.length) d.push("dodan sloj: " + vkl.map(ime).join(", "));
    if (izk.length) d.push("brez sloja: " + izk.map(ime).join(", "));
    if (p.jarki !== n.jarki) d.push(n.jarki ? "z jarki" : "brez jarkov");
    if (p.poti !== n.poti) d.push(n.poti ? "s potmi" : "brez poti");
    if (p.pas !== n.pas) d.push(n.pas ? "s pasom rož ob hiši" : "brez pasu rož ob hiši");
    if (p.cvetje !== n.cvetje) d.push(n.cvetje ? "z rožami in travami" : "brez rož in trav");
    if (n.cvetje || n.pas) {
      const brez = n.cvetje_brez.filter((x) => !p.cvetje_brez.includes(x)), spet = p.cvetje_brez.filter((x) => !n.cvetje_brez.includes(x));
      if (brez.length) d.push("brez rastlin: " + brez.join(", "));
      if (spet.length) d.push("spet: " + spet.join(", "));
      if (!n.pas && p.trata !== n.trata) d.push(n.trata ? "trata ob hiši" : "brez trate ob hiši");
      if (p.igrisce !== n.igrisce) d.push(n.igrisce ? "z igriščem" : "brez igrišča");
    }
    const dodane = n.dodaj.filter((x) => !vZasnovi(x)), odstranjene = n.odstrani.filter(vZasnovi);
    if (dodane.length) d.push("dodano: " + dodane.join(", "));
    if (odstranjene.length) d.push("odstranjeno: " + odstranjene.join(", "));
    const imena = (x, brez) => [...new Set(x.filter((y) => !brez.includes(y)).map(vrstaIz))].join(", ");
    const skrite = imena(n.skrito, p.skrito), vrnjene = imena(p.skrito, n.skrito);
    if (skrite) d.push("skrito: " + skrite);
    if (vrnjene) d.push("znova prikazano: " + vrnjene);
    return d.join("; ");
  }
  window.NGVrt = { pripravi, zasnova, preberi: () => shranjeno, zaObdelavo, sprememba, vseSkrite, vPogledu, pokaziVse, obPrikazu: (f) => { obPrikazu = f; }, prazen: () => n.izklopljeni.length === SLOJI.length && !(n.cvetje && vrsteCvetja(CVETJE.flatMap((x) => x[2])).some((x) => !n.cvetje_brez.includes(x))) };
})();
