// Pregled celotnega paketa: stroški po fazah (USD, žetoni, čas), parcela, analiza OPN,
// 3D objekt in gozdni vrt. Uporabljata ga moj.html (kartica »Celoten paket«) in ogled.html
// (stranski pas, ki se odpre z gumbom na desni strani 3D modela).
// Vhod: { opn, zgradi, sadovnjak } = zadnji uspešni rezultati obdelav (lahko null), objekt = nastavitve objekta.
// Če je naložen js/vodnik.js, pregled vsebuje tudi vodnik za gradnjo, prilagojen objektu.
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const varenUrl = (u) => /^https:\/\/[^\s"'<>]+$/.test(u || "") ? u : "";
  const st = (x) => (Number(x) || 0).toLocaleString("sl-SI");
  const usd = (x) => (Number(x) || 0).toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " USD";
  const kdaj = (t) => t ? new Date(t).toLocaleString("sl-SI", { dateStyle: "short", timeStyle: "short" }) : "";
  const zetoni = (p) => p ? { vhod: (p.input_tokens || 0) + (p.cache_creation_input_tokens || 0) + (p.cache_read_input_tokens || 0), izhod: p.output_tokens || 0 } : { vhod: 0, izhod: 0 };

  // vrstice za tabelo stroškov; cas_s iz strežnika ali iz merjenja v brskalniku (casi)
  function faze(r, casi = {}) {
    const f = [];
    const o = r.opn;
    if (o) {
      const s = o.stroski || {}, a = zetoni(s.poraba_branja), b = zetoni(s.poraba_iskanja);
      f.push({ ime: "Pogoji OPN", opis: s.pogoji_iz_predpomnilnika ? "pogoji iz predpomnilnika, brez novega branja odloka" : "iskanje odloka in branje členov",
        usd: s.skupaj_usd || 0, vhod: a.vhod + b.vhod, izhod: a.izhod + b.izhod, cas_s: casi.opn, model: o.model, kdaj: o._konec });
    } else f.push({ ime: "Pogoji OPN", manjka: true });
    const z = r.zgradi;
    f.push({ ime: "Parcela, teren in izkop", opis: "GURS, PIS in LiDAR; izračun v kodi, brez Claude", usd: 0, vhod: 0, izhod: 0, koda: true });
    if (z) {
      const s = z.stroski || {};
      f.push({ ime: "3D model objekta", opis: "Claude zasnuje objekt in napiše 3D stran", usd: s.izdelava_usd ?? s.skupaj_usd ?? 0, vhod: s.vhod, izhod: s.izhod, cas_s: s.cas_s ?? casi.zgradi, model: s.model, kdaj: z._konec });
      if (s.opn_usd > 0) f.push({ ime: "OPN ob izdelavi 3D", opis: "branje pogojev med izdelavo modela", usd: s.opn_usd, vhod: 0, izhod: 0 });
    } else f.push({ ime: "3D model objekta", manjka: true });
    const v = r.sadovnjak;
    if (v) {
      const s = v.stroski || {};
      f.push({ ime: "Gozdni vrt", opis: "Claude izbere rastline, razporeditev in stran naredi koda", usd: s.skupaj_usd || 0, vhod: s.vhod, izhod: s.izhod, cas_s: s.cas_s ?? casi.sadovnjak, model: s.model, kdaj: v._konec });
    } else f.push({ ime: "Gozdni vrt", manjka: true });
    [[o, "Pogoji OPN"], [z, "3D model objekta"], [v, "Gozdni vrt"]].forEach(([x, ime]) => {
      if (x && x.stroski && x.stroski.lokalno) { const y = f.find((k) => k.ime === ime); y.opis = "zgrajeno lokalno (naročnina Claude Code) · " + y.opis; }
    });
    return f;
  }

  function tabelaStroskov(r, casi) {
    const f = faze(r, casi);
    const sk = f.reduce((a, x) => ({ usd: a.usd + (x.usd || 0), vhod: a.vhod + (x.vhod || 0), izhod: a.izhod + (x.izhod || 0) }), { usd: 0, vhod: 0, izhod: 0 });
    const vr = f.map((x) => x.manjka
      ? `<tr class="pg-man"><td><b>${esc(x.ime)}</b><span class="pg-cl">še ni narejeno</span></td><td>–</td><td>–</td></tr>`
      : `<tr><td><b>${esc(x.ime)}</b><span class="pg-cl">${esc(x.opis || "")}${x.model ? " · " + esc(x.model) : ""}${x.cas_s ? " · " + Math.round(x.cas_s) + " s" : ""}${x.kdaj ? " · " + esc(kdaj(x.kdaj)) : ""}</span></td>
         <td class="pg-n">${x.koda ? "–" : `${st(x.vhod)} / ${st(x.izhod)}`}</td><td class="pg-n"><b>${usd(x.usd)}</b></td></tr>`).join("");
    return `<table class="pg-tab"><thead><tr><th>Faza</th><th class="pg-n">Žetoni vhod / izhod</th><th class="pg-n">Strošek</th></tr></thead>
      <tbody>${vr}</tbody><tfoot><tr><td><b>Skupaj</b></td><td class="pg-n">${st(sk.vhod)} / ${st(sk.izhod)}</td><td class="pg-n"><b>${usd(sk.usd)}</b></td></tr></tfoot></table>
      <p class="pg-mut">Strošek je poraba Claude API po uradnem ceniku (USD). Faze brez Claude (zajem parcele, teren, izkop, razporeditev rastlin) ne stanejo nič.</p>`;
  }

  const OCENA = { ok: ["✅", "skladno"], krsi: ["❌", "krši pogoj"], preveri: ["⚠️", "preveri"] };
  const SKUPNO = { "skladno": "ok", "skladno s pridržki": "preveri", "ni skladno": "krsi" };
  function opnHtml(r) {
    if (!r || !r.parcela) return '<p class="pg-mut">Pogoji OPN še niso preverjeni.</p>';
    const p = r.parcela, sk = r.skladnost || { vrstice: [] }, pg = r.pogoji || {};
    const ocena = String(sk.skupna_ocena || "preveri");
    const deli = (p.deli || []).map((d) => `${esc(d.raba_podrobna)} (${esc(d.opis)}) ${st(Math.round(d.povrsina_m2))} m² v EUP ${esc(d.eup)}${d.oppn ? ", OPPN" : ""}`).join("; ");
    const vrst = (sk.vrstice || []).map((v) => {
      const [ik, ib] = OCENA[v.ocena] || OCENA.preveri;
      const vir = varenUrl(v.url) ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.clen)}</a>` : esc(v.clen);
      return `<tr><td><b>${esc(v.oznaka)}</b><span class="pg-cl">objekt: ${esc(v.objekt)}</span></td><td>${esc(v.zahteva)}${v.clen ? `<span class="pg-cl">${vir}${v.velja_za ? " · " + esc(v.velja_za) : ""}</span>` : ""}${v.opomba ? `<span class="pg-cl">${esc(v.opomba)}</span>` : ""}</td><td class="pg-o" title="${ib}">${ik}</td></tr>`;
    }).join("");
    const posebni = (pg.posebni_pogoji_parcele || []).map((x) => `<li>${esc(x)}</li>`).join("");
    const viri = (r.viri || []).map((v) => `<li>${varenUrl(v.url) ? `<a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.naslov)}</a>` : esc(v.naslov)}${v.datum ? ` <span class="pg-mut">(velja od ${esc(new Date(v.datum).toLocaleDateString("sl-SI"))})</span>` : ""}</li>`).join("");
    return `<span class="pg-ocena ${SKUPNO[ocena] || "preveri"}">${esc(ocena[0].toUpperCase() + ocena.slice(1))}</span>
      ${pg.povzetek ? `<p>${esc(pg.povzetek)}</p>` : ""}
      <p class="pg-mut">Namenska raba: ${deli || "–"}.${pg.tip_naselja_ali_enota ? ` Ureditvena enota: ${esc(pg.tip_naselja_ali_enota)}.` : ""}</p>
      ${vrst ? `<table class="pg-tab"><thead><tr><th>Parameter</th><th>OPN (člen)</th><th></th></tr></thead><tbody>${vrst}</tbody></table>` : ""}
      ${posebni ? `<h4>Kaj morate še zagotoviti</h4><ul>${posebni}</ul>` : ""}
      ${viri ? `<h4>Viri</h4><ol>${viri}</ol>` : ""}
      ${r.opozorilo ? `<p class="pg-opoz">${esc(r.opozorilo)} <b>${esc(r.priporocilo || "")}</b></p>` : ""}`;
  }

  function html(r, casi) {
    const o = r.opn && r.opn.parcela, z = r.zgradi, v = r.sadovnjak;
    const zp = (z && z.parcela) || {};
    const par = o || zp.st ? `<p>Parcela <b>${esc((o && o.st) || zp.st)}</b>, k. o. ${esc((o && o.ko) || zp.ko)}${o && o.obcina ? ", Občina " + esc(o.obcina) : ""}, ${st(Math.round((o && o.povrsina_m2) || zp.area || 0))} m².</p>` : '<p class="pg-mut">Parcela še ni obdelana.</p>';
    const c = (v && v.stevilo) || {};
    const vrt = v ? `${v.izbor && v.izbor.povzetek ? `<p>${esc(v.izbor.povzetek)}</p>` : ""}<p class="pg-mut">${st(c.canopy)} visokih, ${st(c.low)} nizkih dreves, ${st(c.shrub)} grmovnic, ${st(c.hedge)} v živi meji, ${st(c.herb)} gredic začimb, ${st(c.jarki)} jarkov.</p>` : '<p class="pg-mut">Gozdni vrt še ni zasnovan.</p>';
    const obj = z ? `<p class="pg-mut">Zasnovan ${esc(kdaj(z._konec))}${z.opn ? ", ob upoštevanju pogojev OPN" : ", pogoji OPN niso bili najdeni"}${z.velikost_kb ? ` · stran ${st(z.velikost_kb)} kB` : ""}. Izkop in nasip sta v 3D modelu pod gumbom »Izkop«.</p>` : '<p class="pg-mut">3D model še ni izdelan.</p>';
    return `<section><h3>Stroški po fazah</h3>${tabelaStroskov(r, casi)}</section>
      <section><h3>Parcela</h3>${par}</section>
      <section><h3>Analiza OPN</h3>${opnHtml(r.opn)}</section>
      <section><h3>3D model objekta</h3>${obj}</section>
      <section><h3>Gozdni vrt</h3>${vrt}</section>
      ${window.NGVodnik ? `<section id="pgVodnik"><h3>Vodnik za gradnjo</h3>${window.NGVodnik.html({ objekt: r.objekt || {}, opn: r.opn, parcela: zp })}</section>` : ""}`;
  }

  const css = `
.pg-tab{width:100%;border-collapse:collapse;margin-top:8px;font-size:13.5px}
.pg-tab th,.pg-tab td{text-align:left;vertical-align:top;padding:7px 6px;border-bottom:1px solid var(--pg-line,rgba(127,127,127,.3))}
.pg-tab th{font-weight:600;font-size:12px;opacity:.75}
.pg-tab tfoot td{border-bottom:0;border-top:2px solid var(--pg-line,rgba(127,127,127,.45))}
.pg-n{text-align:right!important;white-space:nowrap;font-variant-numeric:tabular-nums}
.pg-o{font-size:15px;white-space:nowrap}
.pg-cl{display:block;font-size:12px;opacity:.72;margin-top:2px}
.pg-man td{opacity:.6}
.pg-mut{font-size:13px;opacity:.75}
.pg-ocena{display:inline-block;font-weight:600;font-size:13.5px;border-radius:999px;padding:3px 11px;margin:4px 0 6px}
.pg-ocena.ok{background:#e3f3ea;color:#176b3a}.pg-ocena.krsi{background:#fbe6e4;color:#b42318}.pg-ocena.preveri{background:#fff3d6;color:#7a5200}
.pg-opoz{font-size:13px;padding:10px 12px;border-radius:10px;background:var(--pg-soft,rgba(127,127,127,.12))}`;

  window.NGPregled = { faze, tabelaStroskov, opnHtml, html, css: css + (window.NGVodnik ? window.NGVodnik.css : "") };
})();
