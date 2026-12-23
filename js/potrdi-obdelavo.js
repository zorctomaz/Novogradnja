// Opozorilo pred obdelavo (gumb »Obdelaj«): koliko časa traja in da ob koncu pride e-mail.
// NGPotrdi({ parcela, objekt, zelje }) pred tem preveri namembnost parcele (js/namembnost.js), predlaga vrsto objekta in
// opozori, če ni v skladu z OPN. Vrne { vrsta }, če uporabnik potrdi, sicer false; šele nato stran pošlje opravilo
// (moj.html, ogled.html). Brez podatkov (projekt brez objekta) vrste ne sprašuje.
// E-mail pošlje strežniška funkcija obvesti-konec.
(() => {
  const CSS = `
  #poOkno{width:min(440px,calc(100vw - 32px));box-sizing:border-box;border:0;border-radius:16px;padding:22px 24px;background:#fffaf1;color:#4a2f22;box-shadow:0 12px 44px rgba(0,0,0,.45);font:16px/1.5 system-ui,sans-serif;text-align:left}
  #poOkno::backdrop{background:rgba(46,29,21,.6)}
  #poOkno h2{font:700 20px/1.3 system-ui,sans-serif;margin:0 0 10px}
  #poOkno p{margin:0 0 10px}
  #poOkno b{overflow-wrap:anywhere}
  #poOkno .m{font-size:14px;color:#6b4f3f}
  #poOkno label{display:block;font-weight:600;margin:0 0 10px}
  #poOkno select{display:block;width:100%;box-sizing:border-box;min-height:44px;margin-top:4px;padding:0 10px;border:1px solid #c3a785;border-radius:10px;background:#fff;color:inherit;font:16px system-ui,sans-serif}
  #poOkno .o{background:#fbe3d6;border:1px solid #b35234;border-radius:10px;padding:10px 12px;font-weight:600}
  #poOkno [hidden]{display:none}
  #poOkno button:disabled{opacity:.5;cursor:default}
  #poOkno .v{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin-top:18px}
  #poOkno button{min-height:46px;padding:0 20px;border-radius:999px;border:1px solid #4a2f22;background:none;color:#4a2f22;font:600 16px system-ui,sans-serif;cursor:pointer}
  #poOkno button[value=da]{background:#b35234;border-color:#b35234;color:#fff}
  #poOkno button:focus-visible{outline:3px solid #4a2f22;outline-offset:2px}`;
  let d = null;
  function ustvari() {
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
    d = document.createElement("dialog");
    d.id = "poOkno"; d.setAttribute("aria-labelledby", "poNaslov");
    d.innerHTML = `<form method="dialog"><h2 id="poNaslov">Obdelava traja do 30 minut</h2>
      <p>Toliko časa lahko traja, da se model pripravi, odvisno od zahtevnosti.</p>
      <div id="poObjekt"><label>Vrsta objekta<select id="poVrsta"></select></label>
      <p class="m" id="poRaba" role="status"></p><p class="o" id="poNeskladje" role="alert" hidden></p></div>
      <p>Ko bo obdelava končana, vam pošljemo obvestilo na <b id="poEmail"></b>. Stran lahko medtem zaprete.</p>
      <p class="m">Obdelava se začne, ko na računalniku v Claude Code zaženete /zgradi_web.</p>
      <div class="v"><button value="ne">Prekliči</button><button value="da" id="poZacni">Začni obdelavo</button></div></form>`;
    document.body.append(d);
  }
  const m2 = (x) => Math.round(x).toLocaleString("sl-SI") + " m²";
  const VIR = { izbrano: "Vrsta je izbrana v nastavitvah objekta.", zelje: "Vrsta je razbrana iz vaših želja.", opn: "Vrsta je predlagana po namembnosti.", privzeto: "" };
  // zaporedje: odgovor za prejšnje odprtje okna ne sme spremeniti novega
  let zaporedje = 0;
  async function pripraviVrsto({ parcela, objekt, zelje }) {
    const N = window.NGNamembnost, jaz = ++zaporedje, $ = (id) => d.querySelector("#" + id), sel = $("poVrsta"), gumb = $("poZacni");
    let raba = null, rocno = false;
    const nastavi = (vrsta) => {
      const vse = N.VRSTE.includes(vrsta) ? N.VRSTE : [vrsta, ...N.VRSTE];
      sel.replaceChildren(...vse.map((v) => new Option(v, v, false, v === vrsta)));
    };
    const opozori = () => {
      const t = N.neskladje(sel.value, raba);
      $("poNeskladje").textContent = t ? "⚠ " + t : ""; $("poNeskladje").hidden = !t;
      gumb.textContent = t ? "Vseeno začni" : "Začni obdelavo";
    };
    const vhod = { vrsta: objekt.vrsta, zelje };
    nastavi(N.izberi(vhod).vrsta); opozori();
    sel.onchange = () => { rocno = true; opozori(); };
    $("poRaba").textContent = "Preverjam namembnost parcele po OPN …";
    gumb.disabled = true;
    let napaka = false;
    try { raba = await N.poisci(parcela); } catch { napaka = true; }
    if (jaz !== zaporedje) return;
    const izbor = N.izberi({ ...vhod, raba });
    if (!rocno) nastavi(izbor.vrsta);
    $("poRaba").textContent = (napaka ? "Namembnosti parcele ni bilo mogoče preveriti. Preverite, ali je vrsta objekta prava."
      : `Namembnost po OPN: ${raba.deli.map((x) => `${x.raba} (${x.opis.toLowerCase()}) ${m2(x.m2)}`).join(", ")}.`) + (rocno || !VIR[izbor.vir] ? "" : " " + VIR[izbor.vir]);
    opozori();
    gumb.disabled = false;
  }
  window.NGPotrdi = async (projekt) => {
    const u = await window.NG.uporabnik().catch(() => null);
    if (!d) ustvari();
    if (d.open) return false;
    d.querySelector("#poEmail").textContent = (u && u.email) || "vaš e-mail";
    d.returnValue = "";  // Esc pomeni preklic
    d.querySelector("#poObjekt").hidden = !projekt;
    d.querySelector("#poZacni").disabled = false; d.querySelector("#poZacni").textContent = "Začni obdelavo";
    d.showModal();
    if (projekt) pripraviVrsto(projekt); else d.querySelector("#poZacni").focus();
    return new Promise((r) => d.addEventListener("close", () => {
      zaporedje++;
      r(d.returnValue === "da" && { vrsta: projekt ? d.querySelector("#poVrsta").value : "" });
    }, { once: true }));
  };
})();
