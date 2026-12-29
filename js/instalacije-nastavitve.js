// Plošča »Instalacije« v konfiguratorju (moj.html): kateri sloji so vidni v 3D pogledu, izbire (ogrevanje, sončna elektrarna,
// polnilnica), ter plošča »Popis« z okvirnim popisom materiala in CSV. Zasnovo izračuna js/instalacije.js v 3D modelu, brez obdelave in brez žetonov.
// Izbire so v projektu pod nastavitve.instalacije = { vklop, sloji: {ime: false}, prosojno, vidno, ogrevanje, sonce, polnilnica }. Vklop velja za
// projekt: spremeni ga kljukica na plošči ali gumb »Instalacije« v 3D pogledu, ob ponovnem odprtju projekta ostane enak.
(() => {
  const SLOJI = [["elektrika", "Elektrika", ["#f2c230", "#e8632c", "#c0261f"], "luči, vtičnice, samostojni tokokrogi"], ["vodovod", "Vodovod", ["#2f7fd6", "#d8344a"], "hladna, topla voda"],
    ["kanalizacija", "Kanalizacija", ["#8a5a2b", "#9a8f80"], "odtoki, oddušnik"], ["ogrevanje", "Ogrevanje", ["#d9534a", "#3f74c9"], "dovod, povratek"],
    ["prezracevanje", "Prezračevanje", ["#35a97c", "#b98a3a"], "svež zrak, odpadni zrak"], ["sonce", "Sončna elektrarna", ["#20344f"], "paneli ostanejo na strehi tudi ob izklopu"]];
  const IZBIRE = [["ogrevanje", "Ogrevanje", [["talno", "Talno"], ["radiatorji", "Radiatorji"], ["brez", "Brez"]]], ["sonce", "Sončna elektrarna", [["brez", "Brez"], ["5", "Do 5 kWp"], ["10", "Do 10 kWp"], ["99", "Vsa streha"]]]];
  const PRIVZETO = { sloji: {}, prosojno: true, vidno: true, ogrevanje: "talno", sonce: "10", polnilnica: false };
  const CSS = `
  .inst h3{font-size:16px;margin:20px 0 8px}
  .inst .in-s{display:flex;flex-wrap:wrap;gap:8px}
  .inst .in-s button{min-height:40px;padding:0 14px;border:1px solid var(--line);border-radius:999px;background:transparent;color:inherit;font:14px system-ui,sans-serif;cursor:pointer}
  .inst .in-s button[aria-pressed=true]{background:#dfe8cf;border-color:#6d8a4a;font-weight:600}
  .inst button:focus-visible{outline:3px solid var(--brick);outline-offset:2px}
  .inst label{display:flex;align-items:center;gap:10px;min-height:40px;cursor:pointer}
  .inst input{width:20px;height:20px;margin:0;flex:none;accent-color:var(--brick)}
  .inst .in-b{display:inline-flex;gap:3px;flex:none}.inst .in-b i{width:14px;height:14px;border-radius:50%}
  .inst details{border-top:1px solid var(--line)}
  .inst summary{cursor:pointer;min-height:44px;display:flex;align-items:center;font-weight:600}
  .inst summary::after{content:"▾";margin-left:auto}.inst summary::-webkit-details-marker{display:none}
  .inst dl{display:grid;grid-template-columns:minmax(0,2fr) minmax(0,3fr);gap:6px 14px;margin:0 0 14px;font-size:14px}.inst dt{color:var(--mut)}.inst dd{margin:0;overflow-wrap:anywhere}
  .inst .in-o{margin:8px 0 0;padding-left:20px;font-size:14px}.inst .in-o li{margin:6px 0}
  @media(max-width:480px){.inst dl{grid-template-columns:1fr;gap:2px}.inst dd{margin-bottom:8px}}`;
  const OPOMBA = '<p class="mut small" style="margin-top:16px">Idejna zasnova po splošnih pravilih stroke. Trase, premeri in moči so ocene, lega priključkov na javno omrežje pa predpostavka. Za gradnjo jih določi pooblaščeni projektant elektro in strojnih instalacij.</p>';
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  let el = null, elP = null, shranjeno = null, n = { ...PRIVZETO }, popis = false, model = false, izid = null, obSpremembi = () => {}, poslji = () => {}, ime = () => "instalacije", odprti = new Set(), izvozi = {};

  const poslji3d = () => poslji({ ...n, vklop: !!n.vklop, popis, paneli: n.vklop !== undefined });
  function spremenjeno() { shranjeno = { ...n, sloji: { ...n.sloji } }; obSpremembi(); poslji3d(); izrisi(); }
  // izris ohrani fokus na istem polju ali gumbu
  function zFokusom(e, html) {
    const a = e.contains(document.activeElement) ? document.activeElement : null, fokus = a && (a.name ? `[name="${a.name}"]` : a.dataset.v ? `[data-v="${a.dataset.v}"][data-k="${a.dataset.k}"]` : a.id ? "#" + a.id : "");
    e.innerHTML = html;
    const f = fokus && e.querySelector(fokus); if (f) f.focus({ preventScroll: true });
  }
  const stanje = (caka) => `<div role="status">${izid && izid.napaka ? `<p class="obv err" style="margin-top:14px">${esc(izid.napaka)}</p>` : caka && model && !izid ? '<p class="mut small" style="margin-top:14px">Računam trase …</p>' : ""}</div>`;
  // načrt za izvoz: { tece, stanje, napaka }; pripravi ga moj.html (NGInstalacije.izvoz sporoča potek)
  const GUMB_IZVOZ = () => `<button type="button" data-izvozi ${model && !izvozi.tece ? "" : "disabled"}>${izvozi.tece ? "Pripravljam načrt …" : "Izvozi načrt (PDF, DXF)"}</button>`;
  const STANJE_IZVOZA = () => `<div role="status">${izvozi.napaka ? `<p class="obv err" style="margin-top:10px">${esc(izvozi.napaka)}</p>` : izvozi.stanje ? `<p class="mut small" style="margin-top:10px">${esc(izvozi.stanje)}</p>` : ""}</div>`;
  function izvoz(s) { izvozi = s; izrisi(); }
  const NI_MODELA = '<p class="mut small">Na voljo, ko je 3D model odprt.</p>';
  function izrisi() {
    if (!el) return;
    zFokusom(el, `<label><input type="checkbox" name="vklop" ${n.vklop ? "checked" : ""} ${model ? "" : "disabled"}><b>Instalacije v tem projektu</b></label>
      ${model ? '<p class="mut small">Vklopite ali izklopite jih lahko tudi z gumbom »Instalacije« desno v 3D pogledu.</p>' : NI_MODELA}${stanje(n.vklop)}
      <h3>Sloji</h3>${SLOJI.map(([k, naziv, barve, opis]) => `<label><input type="checkbox" name="sloj-${k}" ${n.sloji[k] === false ? "" : "checked"}><span class="in-b" aria-hidden="true">${barve.map((b) => `<i style="background:${b}"></i>`).join("")}</span><span>${naziv} <small class="mut">${opis}</small></span></label>`).join("")}
      <label><input type="checkbox" name="prosojno" ${n.prosojno ? "checked" : ""}><span>Prosojna hiša (napeljave v stenah in tleh se vidijo)</span></label>
      <label><input type="checkbox" name="vidno" ${n.vidno ? "checked" : ""}><span>Vtičnice, stikala, luči in naprave vidne tudi, ko so instalacije izklopljene</span></label>
      ${IZBIRE.map(([k, naziv, v]) => `<h3 id="in-${k}">${naziv}</h3><div class="in-s" role="group" aria-labelledby="in-${k}">${v.map(([x, t]) => `<button type="button" data-k="${k}" data-v="${x}" aria-pressed="${n[k] === x}">${n[k] === x ? "✓ " : ""}${t}</button>`).join("")}</div>`).join("")}
      <h3>Električni avto</h3><label><input type="checkbox" name="polnilnica" ${n.polnilnica ? "checked" : ""}><span>Priključek za polnilnico</span></label>
      <div class="in-s" style="margin-top:20px"><button type="button" id="inPopis" ${model ? "" : "disabled"}>Odpri popis</button>${GUMB_IZVOZ()}</div>${STANJE_IZVOZA()}${OPOMBA}`);
    const p = izid && izid.popis;
    zFokusom(elP, `${model ? `<p class="mut small">Izbrano: ${esc(izbire())}.</p>` : NI_MODELA}
      <div class="in-s" style="margin:12px 0 4px"><button type="button" id="inCsv" ${p ? "" : "disabled"}>Prenesi popis (CSV)</button>${GUMB_IZVOZ()}<button type="button" id="inUredi">Spremeni izbire</button></div>${STANJE_IZVOZA()}${stanje(true)}
      ${p ? `${Object.entries(p.sloji).map(([k, s]) => `<details data-s="${esc(k)}" ${odprti.has(k) ? "open" : ""}><summary>${esc(s.ime)}</summary><dl>${s.vrstice.map(([x, y]) => `<dt>${esc(x)}</dt><dd>${esc(y)}</dd>`).join("")}</dl></details>`).join("")}
      ${p.opozorila.length ? `<h3>Na kaj paziti</h3><ul class="in-o">${p.opozorila.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}` : ""}${OPOMBA}`);
  }
  const izbire = () => IZBIRE.map(([k, naziv, v]) => `${naziv.toLowerCase()}: ${v.find(([x]) => x === n[k])[1].toLowerCase().replace("kwp", "kWp")}`).join(", ") + (n.polnilnica ? ", polnilnica za avto" : "");
  function csv() {
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([window.NGIzvozInst.csv(izid.popis)], { type: "text/csv;charset=utf-8" })), download: ime().replace(/[\\/:*?"<>|]+/g, "-") + ".csv" });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // element: plošča »Instalacije«, elPopis: plošča »Popis«; ob: { spremembi(), poslji(stanje), ime(), odpri(plosca), izvozi() }
  function pripravi(element, elPopis, vrednost, ob) {
    if (!el) {
      document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
      element.addEventListener("submit", (e) => e.preventDefault());
      element.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if ("izvozi" in b.dataset) return ob.izvozi(); if (b.id === "inPopis") return ob.odpri("popis"); if (n[b.dataset.k] === b.dataset.v) return; n[b.dataset.k] = b.dataset.v; izid = null; spremenjeno(); });
      element.addEventListener("change", (e) => {
        const { name, checked } = e.target;
        if (name.startsWith("sloj-")) { if (checked) delete n.sloji[name.slice(5)]; else n.sloji[name.slice(5)] = false; } else { n[name] = checked; if (name === "polnilnica") izid = null; }
        spremenjeno();
      });
      elPopis.addEventListener("click", (e) => { const b = e.target.closest("button"); if (!b) return; if ("izvozi" in b.dataset) return ob.izvozi(); if (b.id === "inCsv") csv(); else ob.odpri("instalacije"); });
      elPopis.addEventListener("toggle", (e) => { const k = e.target.dataset.s; if (k) odprti[e.target.open ? "add" : "delete"](k); }, true);
    }
    el = element; elP = elPopis; obSpremembi = ob.spremembi; poslji = ob.poslji; ime = ob.ime; shranjeno = vrednost ? JSON.parse(JSON.stringify(vrednost)) : null;
    n = { ...PRIVZETO, ...shranjeno, sloji: { ...(shranjeno || {}).sloji } }; izid = null; if (!izvozi.tece) izvozi = {};
    izrisi(); poslji3d();
  }
  // prvo odprtje plošče instalacije v projektu vklopi; potem velja uporabnikova izbira
  function odpri() { if (model && n.vklop === undefined) vklopi(true); }
  function vklopi(da) { n.vklop = da; spremenjeno(); }
  // plošča »Popis«: izračun tudi, ko instalacije v pogledu niso vklopljene
  function odpriPopis() { if (popis) return; popis = true; poslji3d(); izrisi(); }
  // v pogledu je odprt (drug) model objekta ali ga ni
  function vPogledu(ima) { model = ima; izid = null; izrisi(); if (ima) poslji3d(); }
  function rezultat(r) { izid = r; izrisi(); }
  window.NGInstalacije = { pripravi, preberi: () => shranjeno, odpri, odpriPopis, vklopi, vPogledu, rezultat, izvoz, izbire, zaNacrt: () => ({ ...n, sloji: {} }) };
})();
