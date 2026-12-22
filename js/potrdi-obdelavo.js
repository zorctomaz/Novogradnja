// Opozorilo pred obdelavo (gumb »Obdelaj«): koliko časa traja in da ob koncu pride e-mail.
// NGPotrdi() vrne true, če uporabnik potrdi; šele nato stran pošlje opravilo (moj.html, ogled.html).
// E-mail pošlje strežniška funkcija obvesti-konec.
(() => {
  const CSS = `
  #poOkno{width:min(440px,calc(100vw - 32px));box-sizing:border-box;border:0;border-radius:16px;padding:22px 24px;background:#fbf8f3;color:#1d2124;box-shadow:0 12px 44px rgba(0,0,0,.45);font:16px/1.5 system-ui,sans-serif;text-align:left}
  #poOkno::backdrop{background:rgba(20,23,26,.6)}
  #poOkno h2{font:700 20px/1.3 system-ui,sans-serif;margin:0 0 10px}
  #poOkno p{margin:0 0 10px}
  #poOkno b{overflow-wrap:anywhere}
  #poOkno .m{font-size:14px;color:#555b61}
  #poOkno .v{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:10px;margin-top:18px}
  #poOkno button{min-height:46px;padding:0 20px;border-radius:999px;border:1px solid #1d2124;background:none;color:#1d2124;font:600 16px system-ui,sans-serif;cursor:pointer}
  #poOkno button[value=da]{background:#c4512b;border-color:#c4512b;color:#fff}
  #poOkno button:focus-visible{outline:3px solid #1d2124;outline-offset:2px}`;
  let d = null;
  function ustvari() {
    document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
    d = document.createElement("dialog");
    d.id = "poOkno"; d.setAttribute("aria-labelledby", "poNaslov");
    d.innerHTML = `<form method="dialog"><h2 id="poNaslov">Obdelava traja do 30 minut</h2>
      <p>Toliko časa lahko traja, da se model pripravi, odvisno od zahtevnosti.</p>
      <p>Ko bo obdelava končana, vam pošljemo obvestilo na <b id="poEmail"></b>. Stran lahko medtem zaprete.</p>
      <p class="m">Obdelava se začne, ko na računalniku v Claude Code zaženete /zgradi_web.</p>
      <div class="v"><button value="ne">Prekliči</button><button value="da" autofocus>Začni obdelavo</button></div></form>`;
    document.body.append(d);
  }
  window.NGPotrdi = async () => {
    const u = await window.NG.uporabnik().catch(() => null);
    if (!d) ustvari();
    if (d.open) return false;
    d.querySelector("#poEmail").textContent = (u && u.email) || "vaš e-mail";
    d.returnValue = "";  // Esc pomeni preklic
    d.showModal();
    return new Promise((r) => d.addEventListener("close", () => r(d.returnValue === "da"), { once: true }));
  };
})();
