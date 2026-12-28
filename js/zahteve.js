// Plošča »Moje zahteve« v konfiguratorju: kaj je uporabnik poslal v obdelavo, najnovejše na vrhu.
// Zahteva je vrstica tabele lokalna_opravila (gumba »Obdelaj« in »Posodobi«); starejše gradnje prek strežnika
// so samo v tabeli obdelave, zato je tam vsaka vrstica svoja zahteva.
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const STANJE = { cakajoce: "Čaka na obdelavo", v_teku: "V izdelavi", koncano: "Končano", napaka: "Ni uspelo", preklicano: "Nadomestila jo je novejša zahteva" };
  const edinstveni = (a) => [...new Set(a.map((x) => String(x).trim()).filter(Boolean))];
  const seznamHtml = (a) => `<ul>${a.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`;

  function izOpravila(l, verzije) {
    const deli = Object.values(l.vhod || {}), popravki = edinstveni(deli.flatMap((v) => (v.popravek && v.popravek.popravki) || []));
    return {
      ...l, popravki, zelje: edinstveni(deli.flatMap((v) => v.zelje || [])), parcela: deli[0] || {},
      objekt: ((l.vhod.zgradi || l.vhod.opn || {}).objekt) || {},
      slik: !popravki.length && ((l.vhod.zgradi || {}).vzori || []).length,
      brezSprememb: l.nacin === "brez_sprememb",
      // del brez sprememb opravilo le prenese iz prejšnje verzije; nove so samo tiste, ki so nastale po oddaji
      nastale: Object.values(l.rezultati || {}).map((r) => verzije.find((o) => o.id === r.id)).filter((o) => o && new Date(o.ustvarjeno) >= new Date(l.ustvarjeno)),
    };
  }
  const izObdelave = (o) => ({ ...o, popravki: [], zelje: edinstveni(o.zelje || []), parcela: { ko: o.ko, st: o.st, sifra_ko: o.sifra_ko },
    objekt: (o.vrsta !== "sadovnjak" && o.objekt) || {}, samo: o.vrsta, nastale: o.stanje === "koncano" ? [o] : [] });

  function mere(b) {
    const m = (x) => String(x).replace(".", ",");
    return [b.vrsta, b.dolzina && b.sirina && `${m(b.dolzina)} × ${m(b.sirina)} m`, b.etaze].filter(Boolean).join(" · ");
  }

  // opravila: lokalna opravila projekta; verzije: vse obdelave istega projekta (NG.seznamObdelav)
  function html(opravila, verzije) {
    const V = window.NGVerzije, st = V.stevilke(verzije), videne = {}, objekti = {};
    const zahteve = [...opravila.map((l) => izOpravila(l, verzije)), ...verzije.filter((o) => o.delavec !== "lokalno").map(izObdelave)]
      .sort((a, b) => new Date(a.ustvarjeno) - new Date(b.ustvarjeno));
    // Vsaka zahteva nosi vse dotedanje želje parcele, zato izpostavimo le nove. Nadomeščena zahteva ni bila
    // izdelana, zato so njene želje nove tudi v zahtevi, ki jo je nadomestila.
    for (const z of zahteve) {
      const k = V.kljuc(z.parcela, verzije), prej = videne[k] || (videne[k] = new Set()), opis = mere(z.objekt);
      z.nove = z.popravki.length ? z.popravki : z.zelje.filter((x) => !prej.has(x));
      z.stare = z.zelje.filter((x) => !z.nove.includes(x));
      z.opis = !z.popravki.length && opis !== objekti[k] ? opis : "";
      if (z.stanje !== "preklicano") { z.zelje.forEach((x) => prej.add(x)); if (opis) objekti[k] = opis; }
    }
    return zahteve.reverse().map((z) => {
      const vrsta = z.popravki.some((x) => x.startsWith("Nastavitve vrta: ") && !x.startsWith("Nastavitve vrta: prikaz rastlin")) ? "Obdelaj vrt" : z.popravki.length ? "Posodobi" : "Obdelaj", ime = z.samo ? " · " + (V.IME[z.samo] || z.samo) : "";
      const nastale = z.nastale.map((o) => {
        const napis = `${esc(V.IME[o.vrsta] || o.vrsta)} · verzija ${st[o.id]}`, href = V.povezava(o, verzije);
        return href ? `<a href="${esc(href)}">${napis}</a>` : o.vrsta === "opn" ? `<button class="povezava" type="button" data-opn="${esc(o.id)}">${napis}</button>` : napis;
      });
      const stanje = z.stanje === "koncano" && z.brezSprememb ? "Končano, brez sprememb" : STANJE[z.stanje] || z.stanje;
      const podrobno = z.stanje === "v_teku" ? z.napredek : z.stanje === "napaka" ? z.napaka : "";
      return `<li class="zh"><div class="zh-g"><b>${esc(V.kdaj(z.ustvarjeno))}</b><span class="zh-v">${vrsta}${esc(ime)}</span></div>
        ${z.nove.length ? seznamHtml(z.nove) : z.opis ? "" : '<p class="mut">Brez novih želja.</p>'}
        ${z.slik ? `<p>Priložene slike primera: ${z.slik}</p>` : ""}
        ${z.opis ? `<p>Objekt: ${esc(z.opis)}</p>` : ""}
        ${z.stare.length ? `<details class="zh-s"><summary>Prejšnje želje, ki še veljajo (${z.stare.length})</summary>${seznamHtml(z.stare)}</details>` : ""}
        <p class="${z.stanje === "napaka" ? "zh-n" : ""}"><b>${esc(stanje)}</b>${z.konec && z.stanje === "koncano" ? " " + esc(V.kdaj(z.konec)) : ""}${podrobno ? ": " + esc(podrobno) : ""}</p>
        ${z.porocilo && z.porocilo.izvedeno.length ? `<details class="zh-s"><summary>Spremenjeno v modelu (${z.porocilo.izvedeno.length})</summary>${seznamHtml(z.porocilo.izvedeno)}</details>` : ""}
        ${z.porocilo && z.porocilo.neizvedeno.length ? `<details class="zh-s" open><summary>Ni izvedeno (${z.porocilo.neizvedeno.length})</summary>${seznamHtml(z.porocilo.neizvedeno)}</details>` : ""}
        ${nastale.length ? `<p>Nastalo: ${nastale.join(", ")}</p>` : ""}
        <p class="mut small">Parcela ${esc(z.parcela.st || "–")}${z.parcela.ko ? ", k. o. " + esc(z.parcela.ko) : ""}</p></li>`;
    }).join("");
  }
  window.NGZahteve = { html };
})();
