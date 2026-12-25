// Izbira katastrske občine s seznama vseh k. o. v Sloveniji (podatki: js/katastrske-obcine-seznam.js).
//   NGKo.najdi(besedilo)          → { ko } ali { ko: null, opis }  (razume tudi starejše vpise »1432«, »1432 Korita«, »Korita«)
//   NGKo.polje({ id, ime, … })    → HTML polja z iskanjem med tipkanjem
//   NGKo.pripni(vnos, obIzbiri)   → oživi polje; obIzbiri(nova, prejšnja)
//   NGKo.nastavi(vnos, besedilo)  → izbere k. o. od zunaj (karta iskalnika)
// Vrednost polja je »šifra ime«, pri ponovljenih imenih še s krajem: »2254 Sela (Tolmin)«. Strežnik bere šifro.
(() => {
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const brezStresic = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9]+/g, " ").trim();
  const NAJVEC = 60;
  const VSE = window.NG_KO_SEZNAM.map(([sifra, ime, kraj, enolicno]) => {
    const naziv = enolicno ? ime : `${ime} (${kraj})`;
    return { sifra: String(sifra), ime, obcina: kraj.split(", ")[0], naziv, vrednost: `${sifra} ${naziv}`, iIme: brezStresic(ime), iKraj: brezStresic(kraj) };
  });
  const PO_SIFRI = new Map(VSE.map((k) => [k.sifra, k]));
  const PO_ABECEDI = VSE.slice().sort((a, b) => a.naziv.localeCompare(b.naziv, "sl"));

  function najdi(besedilo) {
    const s = String(besedilo ?? "").trim(), st = /^\d+/.exec(s);
    if (!s) return { ko: null, opis: "Izberite katastrsko občino s seznama." };
    if (st) {
      const ko = PO_SIFRI.get(String(Number(st[0])));
      return ko ? { ko } : { ko: null, opis: `Katastrske občine s šifro ${st[0]} ni. Izberite jo s seznama.` };
    }
    const q = brezStresic(s);
    let z = VSE.filter((k) => k.iIme === q || brezStresic(k.naziv) === q);
    // šumniki odločijo, če se imeni razlikujeta le po njih
    const tocni = z.filter((k) => [k.ime, k.naziv].some((x) => x.toLowerCase() === s.toLowerCase()));
    if (tocni.length) z = tocni;
    if (z.length === 1) return { ko: z[0] };
    return { ko: null, opis: z.length ? `Katastrskih občin z imenom »${z[0].ime}« je več. Izberite pravo s seznama.` : `Katastrske občine »${s}« ni. Izberite jo s seznama.` };
  }

  // vrstni red: začetek imena, začetek besede v imenu, občina
  function isci(besedilo) {
    const q = brezStresic(besedilo);
    if (!q) return PO_ABECEDI;
    const st = /^(\d+) ?(.*)$/.exec(q);  // šifra ali njen začetek, lahko tudi z imenom
    if (st) return VSE.filter((k) => k.sifra.startsWith(st[1]) && ` ${k.iIme} ${k.iKraj}`.includes(st[2] && " " + st[2]));
    const besede = q.split(" ");
    const ocena = (k) => {
      const vse = ` ${k.iIme} ${k.iKraj}`;
      if (!besede.every((b) => vse.includes(" " + b))) return 9;
      if (k.iIme === besede.join(" ")) return 0;
      if (k.iIme.startsWith(besede[0])) return 1;
      return (" " + k.iIme).includes(" " + besede[0]) ? 2 : 3;
    };
    return PO_ABECEDI.map((k) => [ocena(k), k]).filter(([o]) => o < 9).sort((a, b) => a[0] - b[0]).map(([, k]) => k);
  }

  const polje = ({ id, ime, oznaka, vrednost, namig }) => `<div class="ko-polje"><label class="f" for="${id}">${esc(oznaka)}<input type="text" maxlength="80" id="${id}" name="${ime}" value="${esc(vrednost)}" placeholder="${esc(namig)}" autocomplete="off" autocapitalize="off" spellcheck="false" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="${id}-seznam" aria-describedby="${id}-namig"></label><ul class="ko-seznam" id="${id}-seznam" role="listbox" aria-label="${esc(oznaka)}" hidden></ul><small class="ko-namig" id="${id}-namig" role="status"></small></div>`;

  function pokaziNamig(vnos) {
    const el = document.getElementById(vnos.id + "-namig"), r = najdi(vnos.value), prazno = !vnos.value.trim();
    el.textContent = prazno ? "" : r.ko ? `Šifra ${r.ko.sifra}, občina ${r.ko.obcina}` : r.opis;
    el.classList.toggle("err", !prazno && !r.ko);
    return r.ko;
  }
  function nastavi(vnos, besedilo) {
    const r = najdi(besedilo);
    vnos.value = r.ko ? r.ko.vrednost : besedilo;
    pokaziNamig(vnos);
  }

  function pripni(vnos, obIzbiri) {
    const ul = document.getElementById(vnos.id + "-seznam");
    let zadetki = [], izbrani = -1, zadnja = pokaziNamig(vnos);
    const odprt = () => !ul.hidden;
    function zapri() { ul.hidden = true; izbrani = -1; vnos.setAttribute("aria-expanded", "false"); vnos.removeAttribute("aria-activedescendant"); }
    function oznaci(i) {
      izbrani = i;
      [...ul.querySelectorAll("[role=option]")].forEach((li, j) => {
        li.setAttribute("aria-selected", String(j === i));
        if (j === i) { li.scrollIntoView({ block: "nearest" }); vnos.setAttribute("aria-activedescendant", li.id); }
      });
    }
    function odpri(iskano) {
      const vsi = isci(iskano);
      zadetki = vsi.slice(0, NAJVEC); izbrani = -1; vnos.removeAttribute("aria-activedescendant");
      ul.innerHTML = zadetki.map((k, i) => `<li role="option" id="${vnos.id}-m${i}" data-i="${i}" aria-selected="false">${esc(k.naziv)}<small>šifra ${k.sifra} · občina ${esc(k.obcina)}</small></li>`).join("")
        + (vsi.length > NAJVEC ? `<li role="presentation">Še ${vsi.length - NAJVEC} zadetkov. Tipkajte naprej.</li>` : vsi.length ? "" : '<li role="presentation">Ni zadetkov. Preverite ime ali šifro.</li>');
      ul.hidden = false; ul.scrollTop = 0; vnos.setAttribute("aria-expanded", "true");
    }
    function potrdi(ko) {
      const prej = zadnja, sprememba = vnos.value !== ko.vrednost;
      vnos.value = ko.vrednost; zapri(); pokaziNamig(vnos); zadnja = ko;
      if (prej !== ko) obIzbiri(ko, prej);
      if (sprememba || prej !== ko) vnos.dispatchEvent(new Event("change", { bubbles: true }));
    }
    // že izbrana k. o.: ob kliku se pokaže ves seznam, besedilo pa je označeno za prepis
    const pokazi = () => { const ze = najdi(vnos.value).ko; odpri(ze ? "" : vnos.value); if (ze) vnos.select(); };
    let spremenjeno = false;
    vnos.addEventListener("click", () => { if (!odprt()) pokazi(); });
    vnos.addEventListener("input", () => { spremenjeno = true; odpri(vnos.value); document.getElementById(vnos.id + "-namig").textContent = ""; });
    vnos.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (!odprt()) { pokazi(); return; }
        if (zadetki.length) oznaci(e.key === "ArrowDown" ? (izbrani + 1) % zadetki.length : (izbrani <= 0 ? zadetki.length : izbrani) - 1);
      } else if (e.key === "Enter" && odprt()) {
        e.preventDefault();
        // brez označene vrstice Enter potrdi le nedvoumen vpis
        const ko = zadetki[izbrani] || (zadetki.length === 1 ? zadetki[0] : najdi(vnos.value).ko);
        if (ko) potrdi(ko);
      } else if (e.key === "Escape" && odprt()) { e.preventDefault(); e.stopPropagation(); zapri(); }
    });
    vnos.addEventListener("blur", () => {
      zapri();
      if (!spremenjeno) return;  // starejšega vpisa brez posega ne spreminjamo
      spremenjeno = false;
      const ko = pokaziNamig(vnos);
      if (ko) potrdi(ko);
    });
    ul.addEventListener("mousedown", (e) => e.preventDefault());  // fokus ostane v polju
    ul.addEventListener("click", (e) => { const li = e.target.closest("[data-i]"); if (li) { spremenjeno = false; potrdi(zadetki[Number(li.dataset.i)]); } });
  }

  window.NGKo = { najdi, isci, polje, pripni, nastavi };
})();
