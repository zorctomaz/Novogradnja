// Plošča »Instalacije« v konfiguratorju (moj.html): kateri sloji so vidni v 3D pogledu, izbire (ogrevanje, sončna elektrarna,
// polnilnica) in okviren popis materiala s CSV. Zasnovo izračuna js/instalacije.js v 3D modelu, brez obdelave in brez žetonov.
// Izbire so v projektu pod nastavitve.instalacije = { sloji: {ime: false}, prosojno, ogrevanje, sonce, polnilnica }; vklop velja le za obisk.
(() => {
  const SLOJI = [["elektrika", "Elektrika", ["#f2c230", "#e8632c", "#c0261f"], "luči, vtičnice, samostojni tokokrogi"], ["vodovod", "Vodovod", ["#2f7fd6", "#d8344a"], "hladna, topla voda"],
    ["kanalizacija", "Kanalizacija", ["#8a5a2b", "#9a8f80"], "odtoki, oddušnik"], ["ogrevanje", "Ogrevanje", ["#d9534a", "#3f74c9"], "dovod, povratek"],
    ["prezracevanje", "Prezračevanje", ["#35a97c", "#b98a3a"], "svež zrak, odpadni zrak"], ["sonce", "Sončna elektrarna", ["#20344f"], "paneli in razsmernik"]];
  const IZBIRE = [["ogrevanje", "Ogrevanje", [["talno", "Talno"], ["radiatorji", "Radiatorji"], ["brez", "Brez"]]], ["sonce", "Sončna elektrarna", [["brez", "Brez"], ["5", "Do 5 kWp"], ["10", "Do 10 kWp"], ["99", "Vsa streha"]]]];
  const PRIVZETO = { sloji: {}, prosojno: true, ogrevanje: "talno", sonce: "10", polnilnica: false };
  const CSS = `
  #instNast h3{font-size:16px;margin:20px 0 8px}
  #instNast .in-s{display:flex;flex-wrap:wrap;gap:8px}
  #instNast .in-s button{min-height:40px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:transparent;color:inherit;font:14px system-ui,sans-serif;cursor:pointer}
  #instNast .in-s button[aria-pressed=true]{background:#dfe8cf;border-color:#6d8a4a;font-weight:600}
  #instNast button:focus-visible{outline:3px solid var(--brick);outline-offset:2px}
  #instNast label{display:flex;align-items:center;gap:10px;min-height:40px;cursor:pointer}
  #instNast input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--brick)}
  #instNast .in-b{display:inline-flex;gap:3px;flex:none}#instNast .in-b i{width:14px;height:14px;border-radius:50%}
  #instNast details{border-top:1px solid var(--line)}
  #instNast summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600}
  #instNast summary::after{content:"▾";margin-left:auto}#instNast summary::-webkit-details-marker{display:none}
  #instNast dl{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:6px 14px;margin:0 0 14px;font-size:14px}#instNast dt{color:var(--mut)}#instNast dd{margin:0;overflow-wrap:anywhere}
  #instNast .in-o{margin:8px 0 0;padding-left:20px;font-size:14px}#instNast .in-o li{margin:6px 0}
  @media(max-width:480px){#instNast dl{grid-template-columns:1fr;gap:2px}#instNast dd{margin-bottom:8px}}`;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let el = null, shranjeno = null, n = { ...PRIVZETO }, vklop = false, model = false, izid = null, obSpremembi = () => {}, poslji = () => {}, ime = () => "instalacije", odprti = new Set();

  const stanje = () => ({ ...n, vklop });
  function spremenjeno(shrani = true) { if (shrani) { shranjeno = { ...n, sloji: { ...n.sloji } }; obSpremembi(); } poslji(stanje()); izrisi(); }
  function izrisi() {
    if (!el) return;
    const a = el.contains(document.activeElement) ? document.activeElement : null, fokus = a && (a.name ? `[name="${a.name}"]` : a.dataset.v ? `[data-v="${a.dataset.v}"][data-k="${a.dataset.k}"]` : a.id ? "#" + a.id : "");
    const popis = izid && izid.popis;
    el.innerHTML = `<label><input type="checkbox" name="vklop" ${vklop ? "checked" : ""} ${model ? "" : "disabled"}><b>Pokaži instalacije v 3D modelu</b></label>
      ${model ? "" : '<p class="mut small">Na voljo, ko je 3D model odprt.</p>'}
      <h3>Sloji</h3>${SLOJI.map(([k, naziv, barve, opis]) => `<label><input type="checkbox" name="sloj-${k}" ${n.sloji[k] === false ? "" : "checked"}><span class="in-b" aria-hidden="true">${barve.map((b) => `<i style="background:${b}"></i>`).join("")}</span><span>${naziv} <small class="mut">${opis}</small></span></label>`).join("")}
      <label><input type="checkbox" name="prosojno" ${n.prosojno ? "checked" : ""}><span>Prosojna hiša (napeljave v stenah in tleh se vidijo)</span></label>
      ${IZBIRE.map(([k, naziv, v]) => `<h3 id="in-${k}">${naziv}</h3><div class="in-s" role="group" aria-labelledby="in-${k}">${v.map(([x, t]) => `<button type="button" data-k="${k}" data-v="${x}" aria-pressed="${n[k] === x}">${n[k] === x ? "✓ " : ""}${t}</button>`).join("")}</div>`).join("")}
      <h3>Električni avto</h3><label><input type="checkbox" name="polnilnica" ${n.polnilnica ? "checked" : ""}><span>Priključek za polnilnico</span></label>
      <div role="status">${izid && izid.napaka ? `<p class="obv err" style="margin-top:14px">${esc(izid.napaka)}</p>` : vklop && !izid ? '<p class="mut small" style="margin-top:14px">Računam trase …</p>' : ""}</div>
      ${popis ? `${popis.opozorila.length ? `<h3>Na kaj paziti</h3><ul class="in-o">${popis.opozorila.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      <h3>Okviren popis</h3>${Object.entries(popis.sloji).map(([k, s]) => `<details data-s="${esc(k)}" ${odprti.has(k) ? "open" : ""}><summary>${esc(s.ime)}</summary><dl>${s.vrstice.map(([x, y]) => `<dt>${esc(x)}</dt><dd>${esc(y)}</dd>`).join("")}</dl></details>`).join("")}
      <div class="in-s" style="margin-top:10px"><button type="button" id="inCsv">Prenesi popis (CSV)</button></div>` : ""}
      <p class="mut small" style="margin-top:16px">Idejna zasnova po splošnih pravilih stroke. Trase, premeri in moči so ocene, lega priključkov na javno omrežje pa predpostavka. Za gradnjo jih določi pooblaščeni projektant elektro in strojnih instalacij.</p>`;
    if (fokus) { const f = el.querySelector(fokus); if (f) f.focus({ preventScroll: true }); }
  }
  function csv() {
    const c = (x) => '"' + String(x).replace(/"/g, '""') + '"', v = [["Sistem", "Postavka", "Količina"], ...Object.values(izid.popis.sloji).flatMap((s) => s.vrstice.map((r) => [s.ime, ...r])), ...izid.popis.opozorila.map((o) => ["Opozorilo", o, ""])];
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["\ufeff" + v.map((r) => r.map(c).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" })), download: ime().replace(/[\\/:*?"<>|]+/g, "-") + ".csv" });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // ob: { spremembi(), poslji(stanje), ime() }
  function pripravi(element, vrednost, ob) {
    if (!el) {
      document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
      element.addEventListener("submit", (e) => e.preventDefault());
      element.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if (b.id === "inCsv") return csv(); if (n[b.dataset.k] === b.dataset.v) return; n[b.dataset.k] = b.dataset.v; if (vklop) izid = null; spremenjeno(); });
      element.addEventListener("change", (e) => {
        const { name, checked } = e.target;
        if (name === "vklop") { vklop = checked; return spremenjeno(false); }
        if (name.startsWith("sloj-")) { if (checked) delete n.sloji[name.slice(5)]; else n.sloji[name.slice(5)] = false; } else { n[name] = checked; if (name === "polnilnica" && vklop) izid = null; }
        spremenjeno();
      });
      element.addEventListener("toggle", (e) => { const k = e.target.dataset.s; if (k) odprti[e.target.open ? "add" : "delete"](k); }, true);
    }
    el = element; obSpremembi = ob.spremembi; poslji = ob.poslji; ime = ob.ime; shranjeno = vrednost ? JSON.parse(JSON.stringify(vrednost)) : null;
    const prej = JSON.stringify([n.ogrevanje, n.sonce, n.polnilnica]);
    n = { ...PRIVZETO, ...shranjeno, sloji: { ...(shranjeno || {}).sloji } };
    if (vklop && JSON.stringify([n.ogrevanje, n.sonce, n.polnilnica]) !== prej) izid = null;
    izrisi(); if (vklop) poslji(stanje());
  }
  // prvo odprtje plošče instalacije takoj pokaže; potem velja uporabnikova izbira
  let odprta = false;
  function odpri() { if (odprta || !model) return; odprta = vklop = true; spremenjeno(false); }
  // v pogledu je odprt (drug) model objekta ali ga ni
  function vPogledu(ima) { model = ima; izid = null; if (!ima) { vklop = odprta = false; } izrisi(); }
  function rezultat(r) { izid = r; izrisi(); }
  window.NGInstalacije = { pripravi, preberi: () => shranjeno, odpri, vPogledu, rezultat };
})();
