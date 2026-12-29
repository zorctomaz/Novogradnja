// Plošča »Pohištvo« v konfiguratorju (moj.html): kosi po prostorih, popis za razrez (CSV) in povpraševanje trgovini.
// Plošče in okovje izračuna js/pohistvo-izracun.js, lego v 3D modelu js/pohistvo.js; brez obdelave in brez žetonov.
// V projektu: nastavitve.pohistvo = { material, kosi: [{ id, tip, soba, sobaIme, mere: [š, v, g] mm, …, lega, zamenja }], trgovina, ime, telefon }.
(() => {
  const P = window.NGPohistvoIzracun, esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const CSS = `
  .poh select,.poh input:not([type=checkbox]),.poh textarea{width:100%;height:auto;min-height:44px;box-sizing:border-box;padding:8px 10px;border:1.5px solid var(--line);border-radius:10px;background:var(--bg);color:inherit;font:inherit;font-size:16px}
  .poh label.p-v{display:grid;gap:4px;min-height:0;font-size:14px;color:var(--mut);cursor:default}
  .poh .p-m{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:8px 0}
  .poh .p-k{padding-bottom:12px}
  .poh .p-k svg{display:block;width:100%;max-height:170px;margin:4px 0 8px}
  .poh .p-t{width:100%;border-collapse:collapse;font-size:14px}.poh .p-t th,.poh .p-t td{text-align:right;padding:6px 4px;border-bottom:1px solid var(--line);vertical-align:top}
  .poh .p-t th:first-child,.poh .p-t td:first-child{text-align:left}.poh .p-t th{font-weight:600;color:var(--mut)}.poh .p-t small{display:block;color:var(--mut)}
  .poh .p-t caption{text-align:left;font-weight:600;padding:14px 0 4px}
  .poh summary small{font-weight:400;color:var(--mut);margin-left:8px}
  .poh .in-s button:disabled{opacity:.5;cursor:not-allowed}
  .poh .in-s button.btn.p{background:var(--brick);border-color:var(--brick);color:#fff;font-weight:600}
  .poh form,.poh .p-f{display:grid;gap:10px}
  .poh dialog{width:min(420px,calc(100vw - 32px));box-sizing:border-box;border:0;border-radius:16px;padding:20px;background:var(--bg);color:inherit}.poh dialog::backdrop{background:rgba(74,47,34,.5)}`;
  const STORITVE = [["razrez", "Razrez plošč"], ["rob", "Robljenje"], ["vrtanje", "Izvrtine za spone in nosilce"], ["okovje", "Okovje"], ["dostava", "Dostava"]];
  let el = null, ob = {}, n = null, model = false, odprto = false, sobe = null, napaka = "", opombe = {}, soba = "", obseg = "", odprti = new Set(), posiljam = false, izid = null, poslana = [], storitve = new Set(["razrez", "rob"]), sporocilo = "";

  const PRAZNO = () => ({ material: "bela", kosi: [] });
  const shranjeno = () => (n.kosi.length || n.trgovina || n.ime || n.telefon || n.material !== "bela" ? JSON.parse(JSON.stringify(n)) : null);
  const poslji3d = (premakni) => ob.poslji({ odprto, material: n.material, kosi: n.kosi }, premakni);
  function spremenjeno(premakni) { izid = null; ob.spremembi(); poslji3d(premakni); izrisi(); }
  const cm = (mm) => P.st(Math.round(mm) / 10), kos = (id) => n.kosi.find((k) => k.id === id);
  // popis zajame izbrani prostor ali vse; prostor je ime, ker velja tudi za kose brez 3D modela
  const imena = () => [...new Set(n.kosi.map((k) => k.sobaIme))];
  const vObsegu = () => n.kosi.filter((k) => !obseg || k.sobaIme === obseg);

  function dodaj(tip, vir) {
    const s = (sobe || []).find((q) => q.k === soba), st = n.kosi.filter((k) => k.tip === tip).reduce((m, k) => Math.max(m, k.st || 1), 0) + 1, d = P.TIPI[tip];
    const mere = vir ? [...vir.mere] : [...d.mere];
    if (s && !vir && mere[1] > s.mere[2] - 50) mere[1] = Math.floor((s.mere[2] - 50) / 10) * 10;   // da se omara lahko postavi pokonci
    const k = P.uredi({ id: Math.random().toString(36).slice(2, 10), tip, st, oznaka: d.ime + (st > 1 ? " " + st : ""), soba: s ? s.k : "", sobaIme: s ? s.ime : "Drug prostor", mere });
    if (vir) { k.zamenja = { ime: vir.ime, x: vir.x, z: vir.z }; k.lega = vir.lega; }
    n.kosi.push(k); odprti.clear(); odprti.add(k.id); spremenjeno();
    const e = el.querySelector(`[data-kos="${k.id}"]`); if (e) { e.scrollIntoView({ block: "nearest" }); e.querySelector("summary").focus({ preventScroll: true }); }
  }

  // pogled od spredaj: vrata prosojna, da se vidi notranjost
  function slika(k) {
    const { deli } = P.sestavi(k), [S, V] = k.mere, barva = P.MATERIALI[n.material].barva;
    const q = [...deli].sort((a, b) => a.b[2] + a.b[5] - b.b[2] - b.b[5]).map((d) => `<rect x="${d.b[0]}" y="${V - d.b[1] - d.b[4]}" width="${d.b[3]}" height="${d.b[4]}" fill="${d.mat === "hrbet" ? "#e9e1d3" : barva}" fill-opacity="${d.ime === "Vrata" ? 0.35 : 1}"/>`).join("");
    return `<svg viewBox="-10 -10 ${S + 20} ${V + 20}" role="img" aria-label="${esc(k.oznaka)} od spredaj, ${cm(S)} × ${cm(V)} cm"><g stroke="#4a2f22" stroke-width="1.2" vector-effect="non-scaling-stroke">${q.replace(/\/>/g, ' vector-effect="non-scaling-stroke"/>')}</g></svg>`;
  }
  function kosHtml(k) {
    const d = P.TIPI[k.tip], polje = (ime, napis, v, min, max) => `<label class="p-v">${napis}<input type="number" inputmode="numeric" name="${ime}" value="${v}" min="${min}" max="${max}" step="1"></label>`;
    const opozorila = P.sestavi(k).opozorila, op = opombe[k.id];
    return `<details class="p-k" data-kos="${k.id}" ${odprti.has(k.id) ? "open" : ""}><summary><span>${esc(k.oznaka)}<small>${esc(k.sobaIme)}, ${k.mere.map(cm).join(" × ")} cm</small></span></summary>
      ${slika(k)}<button class="btn p w" type="button" data-nacrt>Podroben 3D načrt</button><div class="p-m">${P.MERE.map((m, i) => polje("mera" + i, `${m[0].toUpperCase() + m.slice(1)} (mm)`, k.mere[i], d.min[i], d.max[i])).join("")}</div>
      ${k.police !== undefined || k.predali !== undefined ? `<div class="p-m">${k.police !== undefined ? polje("police", "Police na razdelek", k.police, 0, 12) : ""}${k.predali !== undefined ? polje("predali", "Predali v višino", k.predali, 1, 10) : ""}</div>` : ""}
      ${k.vrata !== undefined ? `<label><input type="checkbox" name="vrata" ${k.vrata ? "checked" : ""}>Vrata</label>` : ""}
      ${k.obesalnik !== undefined ? `<label><input type="checkbox" name="obesalnik" ${k.obesalnik ? "checked" : ""} ${k.mere[2] < 500 ? "disabled" : ""}><span>Drog za obešanje${k.mere[2] < 500 ? ' <small class="mut">od globine 500 mm</small>' : ""}</span></label>` : ""}
      ${k.zamenja ? `<p class="mut small">V 3D pogledu nadomešča: ${esc(k.zamenja.ime)}.</p>` : ""}
      ${op ? `<p class="obv err" style="margin:8px 0">${esc(op)}</p>` : ""}${opozorila.length ? `<ul class="in-o">${opozorila.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>` : ""}
      <div class="in-s" style="margin-top:10px">${model && sobe && k.soba ? [["levo", "← Levo"], ["desno", "Desno →"], ["stena", "Druga stena"]].map(([x, t]) => `<button type="button" data-premik="${x}">${t}</button>`).join("") : ""}
      <button type="button" data-builds>Kopiraj za 3D Builds</button><button type="button" data-odstrani>Odstrani</button></div></details>`;
  }
  function popisHtml(p) {
    const skupine = new Map(); for (const v of [...p.plosce, ...p.drogovi]) { const k = `${v.kos} · ${v.soba}`; (skupine.get(k) || skupine.set(k, []).get(k)).push(v); }
    return `${[...skupine].map(([k, v]) => `<table class="p-t"><caption>${esc(k)}</caption><thead><tr><th scope="col">Del</th><th scope="col">Kosov</th><th scope="col">Dolžina</th><th scope="col">Širina</th></tr></thead><tbody>${v.map((x) => `<tr><td>${esc(x.ime)}<small>${esc(x.material)}${x.robovi[0] || x.robovi[1] ? "; rob " + P.robOpis(x.robovi) : ""}</small></td><td>${x.n}</td><td>${P.st(x.dol)}</td><td>${x.sir ? P.st(x.sir) : ""}</td></tr>`).join("")}</tbody></table>`).join("")}
      <h3>Skupaj</h3><dl><dt>${esc(p.material)}</dt><dd>${P.st(p.povrsina)} m², približno ${p.plosc} ${p.plosc === 1 ? "plošča" : p.plosc === 2 ? "plošči" : p.plosc < 5 ? "plošče" : "plošč"} 2800 × 2070 mm</dd><dt>Robni trak</dt><dd>${p.rob} m (z 10 % rezerve)</dd>${p.okovje.map((o) => `<dt>${esc(o.ime)}</dt><dd>${o.n} ${esc(o.enota)}</dd>`).join("")}</dl>`;
  }
  function izrisi() {
    if (!el) return;
    const a = el.contains(document.activeElement) ? document.activeElement : null, kd = a && a.closest("[data-kos]");
    const fokus = a && ((kd ? `[data-kos="${kd.dataset.kos}"] ` : "") + (a.name ? `[name="${a.name}"]` : a.id ? "#" + a.id : a.dataset.premik ? `[data-premik="${a.dataset.premik}"]` : "nacrt" in a.dataset ? "[data-nacrt]" : a.tagName === "SUMMARY" ? "summary" : ""));
    if (obseg && !imena().includes(obseg)) obseg = "";
    const s = (sobe || []).find((q) => q.k === soba), vir = s ? s.kosi.filter((q) => !n.kosi.some((k) => k.soba === s.k && k.zamenja && k.zamenja.ime === q.ime && Math.hypot(k.zamenja.x - q.x, k.zamenja.z - q.z) < 0.05)) : [];
    const izbrani = vObsegu(), p = izbrani.length ? P.popis(izbrani, n.material) : null, email = ob.email();
    el.innerHTML = `<h3 style="margin-top:4px">1. Prostor</h3>
      ${sobe ? `<label class="p-v">Izmerjeno iz 3D modela<select name="soba">${sobe.map((q) => `<option value="${esc(q.k)}" ${q.k === soba ? "selected" : ""}>${esc(q.ime)}, ${cm(q.mere[0])} × ${cm(q.mere[1])} cm</option>`).join("")}<option value="" ${soba ? "" : "selected"}>Drug prostor</option></select></label>
        ${s ? `<p class="small" style="margin-top:8px">${s.pravokotna ? "" : "Največja "}${s.pravokotna ? "Dolžina" : "dolžina"} <b>${cm(s.mere[0])} cm</b>, širina <b>${cm(s.mere[1])} cm</b>, višina <b>${cm(s.mere[2])} cm</b>, površina ${P.st(s.povrsina)} m².</p>` : ""}`
        : `<p class="mut small" role="status">${esc(napaka) || (model ? "Merim prostore …" : "Ko je 3D model odprt, prostore izmerimo sami. Kose lahko dodate tudi brez njega.")}</p>`}
      <h3>2. Pohištvo</h3>
      ${vir.length ? `<p class="mut small">Kar je že v 3D modelu, naredite po meri:</p><div class="in-s" style="margin:8px 0 14px">${vir.map((q, i) => `<button type="button" data-vir="${i}">${esc(q.ime)} <small class="mut">${q.mere.map(cm).join(" × ")}</small></button>`).join("")}</div>` : ""}
      <p class="mut small">Dodajte nov kos${s ? ", postavimo ga ob prosto steno" : ""}:</p><div class="in-s" style="margin:8px 0">${Object.entries(P.TIPI).map(([k, t]) => `<button type="button" data-tip="${k}">${t.ime}</button>`).join("")}</div>
      <label class="p-v" style="margin:14px 0 8px">Material<select name="material">${Object.entries(P.MATERIALI).map(([k, m]) => `<option value="${k}" ${k === n.material ? "selected" : ""}>${m.ime}</option>`).join("")}</select></label>
      ${n.kosi.map(kosHtml).join("")}${model && n.kosi.length ? '<p class="mut small">V 3D pogledu ga vidite z gumbom »Notranjost« ali med sprehodom.</p>' : ""}
      <h3>3. Popis za razrez</h3>
      ${p ? `<label class="p-v">Prostor<select name="obseg"><option value="">Vsi prostori</option>${imena().map((q) => `<option ${q === obseg ? "selected" : ""}>${esc(q)}</option>`).join("")}</select></label>
        ${popisHtml(p)}<p class="mut small">Mere so v milimetrih in končne, z nalepljenim robnim trakom. Dolžina je v smeri letnika.</p>
        <p class="obv err" style="margin:10px 0">Pred naročilom prostor izmerite na mestu: zgrajene stene, omet in tla odstopajo od modela.</p>
        <div class="in-s"><button type="button" id="phCsv">Prenesi popis (CSV)</button></div>` : '<p class="mut small">Popis se pokaže, ko dodate prvi kos.</p>'}
      <h3>4. Povpraševanje trgovini</h3>
      ${p ? `<div class="p-f"><label class="p-v">E-pošta trgovine, ki dela razrez<input type="email" name="trgovina" autocomplete="off" value="${esc(n.trgovina)}" placeholder="razrez@trgovina.si"></label>
        <label class="p-v">Vaše ime<input name="ime" autocomplete="name" maxlength="80" value="${esc(n.ime)}"></label><label class="p-v">Telefon (neobvezno)<input type="tel" name="telefon" autocomplete="tel" maxlength="30" value="${esc(n.telefon)}"></label>
        <div role="group" aria-label="Kaj naj trgovina ponudi">${STORITVE.map(([k, t]) => `<label><input type="checkbox" name="st-${k}" ${storitve.has(k) ? "checked" : ""}>${t}</label>`).join("")}</div>
        <label class="p-v">Sporočilo (neobvezno)<textarea name="sporocilo" rows="3" maxlength="1500">${esc(sporocilo)}</textarea></label></div>
        <button class="btn p w" type="button" id="phPoslji" style="margin-top:14px" ${posiljam || ob.samoOgled() ? "disabled" : ""}>${posiljam ? "Pošiljam …" : "Pošlji povpraševanje"}</button>` : '<p class="mut small">Ko je popis pripravljen, ga od tu pošljete trgovini.</p>'}
      <div role="status">${izid ? `<p class="obv ${izid.ok ? "ok" : "err"}" style="margin-top:10px">${esc(izid.besedilo)}</p>` : ""}</div>
      ${poslana.length ? `<p class="mut small" style="margin-top:10px">Poslano: ${poslana.map((q) => `${esc(new Date(q.ustvarjeno).toLocaleString("sl-SI", { dateStyle: "short", timeStyle: "short" }))} na ${esc(q.za)}`).join("; ")}.</p>` : ""}
      <dialog id="phPotrdi" aria-labelledby="phPt"><h3 id="phPt" style="margin:0 0 10px">Pošljem povpraševanje?</h3><div id="phPv"></div><div class="in-s" style="margin-top:16px"><button type="button" id="phDa" class="btn p">Pošlji</button><button type="button" id="phNe">Prekliči</button></div></dialog>`;
    const f = fokus && el.querySelector(fokus); if (f) f.focus({ preventScroll: true });
  }

  function prenesiCsv() {
    const p = P.popis(vObsegu(), n.material), c = (x) => { x = String(x); return '"' + (/^[=+@-]/.test(x) ? "'" + x : x).replace(/"/g, '""') + '"'; };
    const v = [["Prostor", "Kos", "Del", "Material", "Kosov", "Dolžina (mm)", "Širina (mm)", "Robni trak"], ...[...p.plosce, ...p.drogovi].map((x) => [x.soba, x.kos, x.ime, x.material, x.n, P.st(x.dol), x.sir ? P.st(x.sir) : "", P.robOpis(x.robovi)]),
      [], ["", "", "Robni trak (m)", "", p.rob], ...p.okovje.map((o) => ["", "", o.ime, "", o.n])];
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["\ufeff" + v.map((r) => r.map(c).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" })), download: ("Popis za razrez " + ob.ime() + (obseg ? " " + obseg : "")).replace(/[\\/:*?"<>|]+/g, "-") + ".csv" });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  }
  // 3D Builds dela samo v klepetu Claude, zato mu kos predamo kot besedilo
  async function kopiraj(k, gumb) {
    const p = P.popis([k], n.material), t = `Uporabi 3D Builds in izdelaj model tega kosa pohištva z navodili za sestavljanje (Build it) in preizkusom nosilnosti polic.\n\n${k.oznaka}: širina ${k.mere[0]} mm, višina ${k.mere[1]} mm, globina ${k.mere[2]} mm. Material: ${p.material}.\nDeli (mm, dolžina × širina, končne mere):\n${[...p.plosce, ...p.drogovi].map((x) => `- ${x.n}× ${x.ime}: ${P.st(x.dol)}${x.sir ? " × " + P.st(x.sir) : ""}, ${x.material}`).join("\n")}\nOkovje:\n${p.okovje.map((o) => `- ${o.n}× ${o.ime}`).join("\n")}`;
    try { await navigator.clipboard.writeText(t); gumb.textContent = "Kopirano, prilepite v Claude"; } catch { gumb.textContent = "Kopiranje ni uspelo"; }
  }
  function vprasaj() {
    const v = vObsegu(), email = ob.email(), za = (n.trgovina || "").trim();
    const manjka = !/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(za) ? ["trgovina", "Vpišite e-pošto trgovine."] : !(n.ime || "").trim() ? ["ime", "Vpišite svoje ime."] : ![...storitve].length ? ["st-razrez", "Izberite vsaj eno storitev."] : null;
    if (manjka) { izid = { besedilo: manjka[1] }; izrisi(); el.querySelector(`[name="${manjka[0]}"]`).focus(); return; }
    if (izid) { izid = null; izrisi(); }
    el.querySelector("#phPv").innerHTML = `<p>Na <b>${esc(za)}</b> gre popis za ${v.map((k) => esc(k.oznaka)).join(", ")}${obseg ? ` (${esc(obseg)})` : ""}.</p><p style="margin-top:8px">Trgovina vidi vaše ime, e-pošto${n.telefon ? ", telefon" : ""} in popis, ne pa projekta in parcele. Odgovor in kopijo dobite na ${esc(email)}.</p>`;
    el.querySelector("#phPotrdi").showModal();
  }
  async function poslji() {
    el.querySelector("#phPotrdi").close(); if (posiljam) return;
    posiljam = true; izid = null; izrisi(); const za = n.trgovina.trim();
    try {
      const odg = await ob.poslano({ za, ime: n.ime.trim(), telefon: (n.telefon || "").trim(), sporocilo: sporocilo.trim(), storitve: [...storitve], material: n.material,
        kosi: vObsegu().map(({ tip, oznaka, sobaIme, mere, police, predali, vrata, obesalnik }) => ({ tip, oznaka, sobaIme, mere, police, predali, vrata, obesalnik })) });
      izid = { ok: true, besedilo: `Povpraševanje je poslano na ${za}.${odg.kopija ? ` Kopija je na poti na ${ob.email()}.` : ""}` }; poslana.unshift({ za, ustvarjeno: new Date().toISOString() }); poslana.length = Math.min(poslana.length, 5);
    } catch (e) { izid = { besedilo: (e && e.message) || "Povpraševanja ni bilo mogoče poslati." }; }
    posiljam = false; izrisi();
  }

  // ob: { spremembi(), poslji(stanje, premakni), nacrt(kos, material), ime(), email(), samoOgled(), poslano(povprasevanje), prejsnja() }
  function pripravi(element, vrednost, o) {
    if (!el) {
      document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
      element.addEventListener("click", (e) => {
        const b = e.target.closest("button"); if (!b) return; const d = b.closest("[data-kos]"), k = d && kos(d.dataset.kos);
        if (b.dataset.tip) dodaj(b.dataset.tip);
        else if (b.dataset.vir) { const s = sobe.find((q) => q.k === soba), v = s.kosi.filter((q) => !n.kosi.some((x) => x.soba === s.k && x.zamenja && x.zamenja.ime === q.ime && Math.hypot(x.zamenja.x - q.x, x.zamenja.z - q.z) < 0.05))[Number(b.dataset.vir)]; if (v) dodaj(v.tip, v); }
        else if (b.dataset.premik) spremenjeno({ id: k.id, kam: b.dataset.premik });
        else if ("odstrani" in b.dataset) { n.kosi = n.kosi.filter((q) => q !== k); delete opombe[k.id]; spremenjeno(); }
        else if ("nacrt" in b.dataset) ob.nacrt(k, n.material);
        else if ("builds" in b.dataset) kopiraj(k, b);
        else if (b.id === "phCsv") prenesiCsv(); else if (b.id === "phPoslji") vprasaj(); else if (b.id === "phDa") poslji(); else if (b.id === "phNe") el.querySelector("#phPotrdi").close();
      });
      element.addEventListener("change", (e) => {
        const { name, value, checked } = e.target, d = e.target.closest("[data-kos]"), k = d && kos(d.dataset.kos);
        if (k) {
          const m = { ...k, mere: [...k.mere] }; if (name.startsWith("mera")) m.mere[Number(name[4])] = value; else m[name] = e.target.type === "checkbox" ? checked : value;
          if (name.startsWith("mera") && !(Number(value) > 0)) return izrisi();
          n.kosi[n.kosi.indexOf(k)] = P.uredi(m); return spremenjeno();
        }
        if (name === "soba") { soba = value; return izrisi(); }
        if (name === "obseg") { obseg = value; return izrisi(); }
        if (name === "material") { n.material = value; return spremenjeno(); }
        if (name.startsWith("st-")) storitve[checked ? "add" : "delete"](name.slice(3));
      });
      element.addEventListener("input", (e) => { const { name, value } = e.target; if (name === "sporocilo") sporocilo = value; if (["trgovina", "ime", "telefon"].includes(name)) { if (value) n[name] = value; else delete n[name]; ob.spremembi(); } });
      element.addEventListener("toggle", (e) => { const id = e.target.dataset && e.target.dataset.kos; if (id) odprti[e.target.open ? "add" : "delete"](id); }, true);
    }
    el = element; ob = o;
    const v = vrednost ? JSON.parse(JSON.stringify(vrednost)) : {};
    n = { ...PRAZNO(), ...v, kosi: (Array.isArray(v.kosi) ? v.kosi : []).map(P.uredi).filter(Boolean) }; if (!P.MATERIALI[n.material]) n.material = "bela";
    const privzeta = (window.NG_NASTAVITVE || {}).trgovina; if (!n.trgovina && privzeta) n.trgovina = privzeta;
    opombe = {}; izid = null; sporocilo = ""; poslana = []; soba = ""; obseg = ""; odprti.clear(); sobe = null; napaka = "";
    izrisi(); poslji3d();
  }
  function odpri() { if (!odprto) { odprto = true; poslji3d(); } izrisi(); const jaz = n; ob.prejsnja().then((v) => { if (jaz === n && v.length) { poslana = v; izrisi(); } }).catch(() => {}); }
  function vPogledu(ima) { model = ima; sobe = null; napaka = ""; opombe = {}; izrisi(); if (ima) poslji3d(); }
  function rezultat(d) {
    napaka = d.napaka || ""; opombe = d.opombe || {};
    if (d.sobe) { const prvic = !sobe; sobe = d.sobe; if (prvic || (soba && !sobe.some((q) => q.k === soba))) soba = ([...sobe].sort((a, b) => /spaln|soba/i.test(b.ime) - /spaln|soba/i.test(a.ime) || b.povrsina - a.povrsina)[0] || {}).k || ""; }
    let novo = false;
    for (const k of n.kosi) { const l = (d.lege || {})[k.id]; if (l && JSON.stringify(l) !== JSON.stringify(k.lega)) { k.lega = l; novo = true; } }
    if (novo) ob.spremembi();
    izrisi();
  }
  window.NGPohistvo = { pripravi, preberi: shranjeno, odpri, vPogledu, rezultat };
})();
