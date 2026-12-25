// Seznam verzij: vsaka obdelava (vrstica tabele obdelave) je svoja verzija s svojimi datotekami.
// Uporabljata ga moj.html (kartica »Verzije obdelav«) in ogled.html (pregled pripada odprti verziji).
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const IME = { opn: "Pogoji OPN", zgradi: "3D model", sadovnjak: "Gozdni vrt" };
  const niz = (x) => String(x ?? "").trim().toLowerCase();
  const usd = (x) => (Number(x) || 0).toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USD";
  const kdaj = (t) => new Date(t).toLocaleString("sl-SI", { day: "numeric", month: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const tece = (o) => o.stanje === "cakajoce" || o.stanje === "v_teku";
  const datoteka = (o, ime) => ((o && o.datoteke) || []).find((d) => d.endsWith("/" + ime));

  // Projekt ima k. o. s seznama (»1432 Korita«, »2 Suhi Vrh (Moravske Toplice)«), starejši tudi »1432« ali »Korita«, strežnik v rezultat zapiše šifro k. o.
  // Ime brez šifre razrešimo iz končanih obdelav z enakim vpisom.
  function sifraKo(ko, seznam) {
    const m = /^\d{1,4}(?!\d)|\d{3,4}/.exec(niz(ko));
    if (m) return m[0];
    const z = seznam.find((o) => o.sifra_ko && niz(o.ko) === niz(ko));
    return z ? String(z.sifra_ko) : niz(ko);
  }
  const kljuc = (o, seznam) => `${o.sifra_ko || sifraKo(o.ko, seznam)}|${niz(o.st)}`;

  // zadnja uspešna obdelava vrste za isto parcelo (brez vpisane parcele: katerakoli)
  function zadnja(seznam, projekt, vrsta, parcela) {
    const k = parcela && parcela.st ? kljuc(parcela, seznam) : null;
    return seznam.find((o) => o.projekt_id === projekt && o.vrsta === vrsta && o.stanje === "koncano" && (!k || kljuc(o, seznam) === k)) || null;
  }

  // polni rezultati izbranih vrstic { opn, zgradi, sadovnjak } in njihovo trajanje v sekundah
  async function nalozi(vrstice) {
    const r = {}, casi = {};
    await Promise.all(Object.entries(vrstice).map(async ([k, o]) => {
      r[k] = o ? await window.NG.obdelava(o.id) : null;
      if (o && o.zacetek && o.konec) casi[k] = (new Date(o.konec) - new Date(o.zacetek)) / 1000;
    }));
    return { r, casi };
  }

  function opis(o) {
    if (o.stanje === "napaka") return "Ni uspelo: " + (o.napaka || "neznana napaka");
    const d = [], b = o.objekt || {}, c = o.stevilo;
    if (o.vrsta !== "sadovnjak") {
      if (b.vrsta) d.push(b.vrsta);
      if (b.dolzina && b.sirina) d.push(`${String(b.dolzina).replace(".", ",")} × ${String(b.sirina).replace(".", ",")} m`);
      if (b.etaze) d.push(b.etaze);
    }
    if (o.ocena) d.push(o.ocena);
    if (c) d.push(`${(c.canopy || 0) + (c.low || 0)} dreves, ${c.shrub || 0} grmovnic`);
    const z = (o.zelje || []).slice(-1)[0];
    if (z) d.push(`»${z.length > 70 ? z.slice(0, 70) + "…" : z}«`);
    return d.join(" · ");
  }

  function strosek(o) {
    if (tece(o)) return "še teče";
    const s = o.stroski;
    if (s && s.lokalno) return `lokalno · ${s.popravek ? "popravek · " : ""}${(s.zetoni || 0).toLocaleString("sl-SI")} žetonov`;
    if (!s || s.skupaj_usd == null) return "ni podatka";
    return usd(s.pogoji_iz_predpomnilnika ? 0 : s.skupaj_usd);
  }

  // povezava na 3D ogled; objekt odpremo z zadnjim vrtom iste parcele
  function povezava(o, seznam) {
    const pot = datoteka(o, o.vrsta === "zgradi" ? "model.html" : "sadovnjak.html");
    if (!pot) return "";
    const plan = o.vrsta === "zgradi" && datoteka(zadnja(seznam, o.projekt_id, "sadovnjak", o), "plan.json");
    return "ogled.html?pot=" + encodeURIComponent(pot) + (plan ? "&vrt=" + encodeURIComponent(plan) : "");
  }

  // povezava na rezultat lokalnega opravila; če je izdelan le en del (popravek), drugega vzame iz zadnje verzije
  function povezavaOpravila(l, seznam) {
    const r = (l && l.rezultati) || {}, vrsta = r.zgradi ? "zgradi" : r.sadovnjak ? "sadovnjak" : "";
    const o = vrsta && seznam.find((x) => x.id === r[vrsta].id);
    if (!o) return "";
    const objekt = vrsta === "sadovnjak" && zadnja(seznam, o.projekt_id, "zgradi", o);
    return povezava(objekt || o, seznam);
  }

  // številka verzije: zaporedna za isto parcelo in vrsto obdelave (seznam je od najnovejše); neuspeli poskusi se ne štejejo
  function stevilke(seznam) {
    const st = {}, verzija = {};
    [...seznam].reverse().filter((o) => o.stanje !== "napaka").forEach((o) => { const k = `${o.projekt_id}|${o.vrsta}|${kljuc(o, seznam)}`; verzija[o.id] = st[k] = (st[k] || 0) + 1; });
    return verzija;
  }

  function html(seznam, najvec = Infinity) {
    const verzija = stevilke(seznam);
    return seznam.slice(0, najvec).map((o) => {
      const od = o.zacetek || o.ustvarjeno;
      const ko = o.ko || o.sifra_ko;
      const vsebina = `<span class="vz-p"><b>${esc(o.st || "–")}</b><small>${ko ? "k. o. " + esc(ko) : ""}</small></span>
        <span class="vz-o"><b>${esc(IME[o.vrsta] || o.vrsta)}${verzija[o.id] ? " · verzija " + verzija[o.id] : ""}</b><small>${esc(opis(o))}</small></span>
        <span class="vz-d"><small>Začetek</small> ${esc(kdaj(od))}<br><small>Konec</small> ${o.konec ? esc(kdaj(o.konec)) : o.stanje === "cakajoce" ? "čaka v vrsti" : "v teku"}</span>
        <span class="vz-s"><small class="vz-m">Strošek</small> ${esc(strosek(o))}</span>`;
      const href = o.stanje === "koncano" ? povezava(o, seznam) : "";
      if (href) return `<li><a class="vz" href="${esc(href)}" target="_blank" rel="noopener">${vsebina}</a></li>`;
      if (o.stanje === "koncano" && o.vrsta === "opn") return `<li><button class="vz" type="button" data-opn="${esc(o.id)}">${vsebina}</button></li>`;
      return `<li><div class="vz ${o.stanje === "napaka" ? "vz-n" : ""}">${vsebina}</div></li>`;
    }).join("");
  }

  window.NGVerzije = { IME, kljuc, zadnja, nalozi, povezava, povezavaOpravila, stevilke, strosek, html, tece, kdaj };
})();
