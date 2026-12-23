// Vrsta objekta glede na namensko rabo parcele (OPN, PIS). Kliče samo javna WFS strežnika PIS, brez Claude.
//   NGNamembnost.poisci({ ko, st })          → { deli: [{ raba, opis, m2 }], ...razvrsti(deli) }
//   NGNamembnost.razvrsti(deli)              → { skupina, vrsta, dovoljene, opis }
//   NGNamembnost.izZelja([besedilo, …])      → vrsta, ki jo želje izrecno navajajo (velja zadnja), ali ""
//   NGNamembnost.prikazana({ objekt, zelje, izbrana }) → objekt s pravo vrsto za prikaz starejših obdelav
//   NGNamembnost.izberi({ vrsta, zelje, raba }) → { vrsta, vir: "izbrano" | "zelje" | "opn" | "privzeto" }
//   NGNamembnost.neskladje(vrsta, raba)      → opozorilo ali ""
// Pravilo: samo vinogradniška ali kmetijska parcela → zidanica, stavbno zemljišče → enodružinska hiša,
// proizvodno območje → industrijski objekt. Izbira uporabnika in želje imajo prednost, ob neskladju opozorimo.
(() => {
  const PIS = "https://pis.eprostor.gov.si/pis-common-api/featurelists/select2/municipalities";
  const WFS = "https://ipi.eprostor.gov.si/wfs-si-mnvp-pa/ows";
  const HISA = "enodružinska hiša", ZIDANICA = "zidanica", POCITNISKA = "počitniška hiša", INDUSTRIJA = "industrijski objekt";
  const VRSTE = [ZIDANICA, HISA, POCITNISKA, INDUSTRIJA, "pomožni objekt", "drugo"];
  const NAJMANJ_M2 = 2;     // manjši deli so drobci ob meji (enako kot streznik/app/opn/pis.py)

  const SKUPINE = {
    vinograd: { vrsta: ZIDANICA, dovoljene: [ZIDANICA], opis: "razpršena poselitev v vinogradniškem območju" },
    razprseno: { vrsta: HISA, dovoljene: [HISA, POCITNISKA, ZIDANICA], opis: "površine razpršene poselitve" },
    stanovanjsko: { vrsta: HISA, dovoljene: [HISA, POCITNISKA], opis: "stavbno zemljišče za bivanje" },
    pocitnisko: { vrsta: POCITNISKA, dovoljene: [POCITNISKA], opis: "površine počitniških hiš" },
    industrija: { vrsta: INDUSTRIJA, dovoljene: [INDUSTRIJA], opis: "območje proizvodnih dejavnosti" },
    posebno: { vrsta: HISA, dovoljene: [], opis: "stavbno zemljišče s posebnim namenom, ne za bivanje" },
    kmetijsko: { vrsta: ZIDANICA, dovoljene: [ZIDANICA], opis: "kmetijsko zemljišče" },
    nestavbno: { vrsta: HISA, dovoljene: [], opis: "gozdno, vodno ali drugo nestavbno zemljišče" },
  };
  // raba = oznaka z dodatno oznako občine, npr. Av (A + v), SSe, K2, IG
  function skupina(raba) {
    const r = String(raba || "").trim();
    if (/^A[vz]/.test(r)) return "vinograd";
    if (/^A/.test(r)) return "razprseno";
    if (/^SP/.test(r)) return "pocitnisko";
    if (/^(S|C)/.test(r)) return "stanovanjsko";
    if (/^I/.test(r)) return "industrija";
    if (/^K/.test(r)) return "kmetijsko";
    if (/^(G|V|L|N|f)/.test(r)) return "nestavbno";
    if (/^(P|E|O|T)/.test(r)) return "infrastruktura";  // cesta ob robu parcele ne določa vrste objekta
    return "posebno";
  }
  function razvrsti(deli) {
    const m2 = {};
    for (const d of deli) { const s = skupina(d.raba); m2[s] = (m2[s] || 0) + d.m2; }
    const najvecja = (imena) => imena.filter((s) => m2[s]).sort((a, b) => m2[b] - m2[a])[0];
    // o objektu odloča zazidljivi del, tudi če je večina parcele kmetijska
    const stavbna = ["vinograd", "razprseno", "stanovanjsko", "pocitnisko", "industrija", "posebno"].filter((s) => m2[s]);
    const s = najvecja(stavbna) || (m2.infrastruktura ? "posebno" : najvecja(["kmetijsko", "nestavbno"])) || "posebno";
    const dovoljene = [...new Set((stavbna.length ? stavbna : [s]).flatMap((x) => SKUPINE[x].dovoljene))];
    return { skupina: s, vrsta: SKUPINE[s].vrsta, opis: SKUPINE[s].opis, dovoljene };
  }

  // Samo »hiša« ne šteje: uporabniki tako rečejo tudi zidanici. Sosednji objekti niso želja.
  const OMEMBE = [
    [ZIDANICA, /\bzidanic\p{L}*/giu],
    [HISA, /(?<!\p{L})(eno)?(družinsk|stanovanjsk)\p{L}*\s+(hiš|objekt|stavb)\p{L}*/giu],
    [POCITNISKA, /(?<!\p{L})(počitnišk\p{L}*\s+(hiš|objekt)|vikend\s+hiš|vikendic)\p{L}*/giu],
    [INDUSTRIJA, /(?<!\p{L})((industrijsk|proizvodn|skladiščn)\p{L}*\s+(objekt|stavb|hal)|tovarn)\p{L}*/giu],
  ];
  const NI_ZELJA = /(sosed\p{L}*|(?<!\p{L})(ne|ni|nočem|brez|namesto))(\s+\p{L}+)?\s*$/iu;
  function izZelja(zelje) {
    for (const z of [...(zelje || [])].reverse()) {
      const t = String(z || ""), najdene = [];
      for (const [vrsta, re] of OMEMBE) for (const m of t.matchAll(re)) if (!NI_ZELJA.test(t.slice(0, m.index))) najdene.push([m.index, vrsta]);
      if (najdene.length) return najdene.sort((a, b) => a[0] - b[0])[0][1];
    }
    return "";
  }
  // Do 23. 12. 2026 je stran ob prazni izbiri zapisala »enodružinska hiša«. Izbrana je le vrsta med podatki projekta;
  // sicer velja omemba v željah, brez nje je ne prikažemo (enako kot lokalno/vrsta.py)
  function prikazana({ objekt, zelje, izbrana }) {
    const o = objekt || {};
    if (izbrana || !zelje || o.vrsta !== HISA) return objekt;
    return { ...o, vrsta: izZelja(zelje) || undefined };
  }
  function izberi({ vrsta, zelje, raba }) {
    if (vrsta) return { vrsta, vir: "izbrano" };
    const z = izZelja(zelje);
    if (z) return { vrsta: z, vir: "zelje" };
    return raba ? { vrsta: raba.vrsta, vir: "opn" } : { vrsta: HISA, vir: "privzeto" };
  }
  function neskladje(vrsta, raba) {
    if (!raba) return "";
    if (raba.skupina === "nestavbno") return `Parcela je po OPN ${raba.opis}, zato gradnja na njej praviloma ni dovoljena.`;
    if (raba.skupina === "kmetijsko") {
      return vrsta === ZIDANICA ? "Parcela je po OPN kmetijsko zemljišče brez zazidljivega dela. Zidanica je mogoča le, če jo občinski OPN tam izrecno dovoli."
        : `Parcela je po OPN kmetijsko zemljišče brez zazidljivega dela, zato ${vrsta} na njej praviloma ni dovoljena gradnja.`;
    }
    if (vrsta === "pomožni objekt" || vrsta === "drugo" || raba.dovoljene.includes(vrsta)) return "";
    return `Izbrana vrsta objekta (${vrsta}) ni v skladu z namembnostjo parcele po OPN: ${raba.opis}.`;
  }

  // ------------------------------------------------ podatki PIS
  async function json(url) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error("PIS ne odgovarja.");
    return r.json();
  }
  async function sifraKo(ko) {
    const s = String(ko).trim(), st = /^\d+/.exec(s);
    if (st) return st[0];
    const zad = (await json(`${PIS}?term=${encodeURIComponent(s)}`)).results || [];
    const tocni = zad.filter((z) => z.text.replace(/^\S+\s/, "").toLowerCase() === s.toLowerCase()), izbor = tocni.length ? tocni : zad;
    if (izbor.length !== 1) throw new Error("Katastrska občina ni enolična.");
    return izbor[0].id;
  }
  const poligoni = (g) => (g.type === "MultiPolygon" ? g.coordinates : g.type === "Polygon" ? [g.coordinates] : []);
  // sodo-liho pravilo čez vse obroče upošteva tudi luknje
  function vsebuje(poligon, x, y) {
    let da = false;
    for (const o of poligon) for (let i = 0, j = o.length - 1; i < o.length; j = i++)
      if ((o[i][1] > y) !== (o[j][1] > y) && x < (o[j][0] - o[i][0]) * (y - o[i][1]) / (o[j][1] - o[i][1]) + o[i][0]) da = !da;
    return da;
  }
  // površine rab z mrežo točk po parceli (za izbiro vrste objekta dovolj natančno, brez knjižnice)
  function povrsine(meja, rabe) {
    const P = poligoni(meja), t = P.flatMap((p) => p[0]), xs = t.map((q) => q[0]), ys = t.map((q) => q[1]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), dx = (Math.max(...xs) - x0) / 120, dy = (Math.max(...ys) - y0) / 120, m2 = new Map();
    for (let i = 0; i < 120; i++) for (let j = 0; j < 120; j++) {
      const x = x0 + (i + 0.5) * dx, y = y0 + (j + 0.5) * dy;
      if (!P.some((p) => vsebuje(p, x, y))) continue;
      const r = rabe.find((q) => q.poligoni.some((p) => vsebuje(p, x, y)));
      if (r) m2.set(r.raba, { raba: r.raba, opis: r.opis, m2: ((m2.get(r.raba) || {}).m2 || 0) + dx * dy });
    }
    return [...m2.values()].filter((d) => d.m2 >= NAJMANJ_M2).sort((a, b) => b.m2 - a.m2);
  }
  const predpomnilnik = {};
  async function prenesi(ko, st) {
    const sifra = await sifraKo(ko);
    const zad = (await json(`${PIS}/${sifra}/parcel?term=${encodeURIComponent(st)}`)).results || [];
    const parcela = zad.find((z) => String(z.id).trim() === st || String(z.text).trim() === st);
    if (!parcela) throw new Error("Parcele ni v katastru.");
    const t = poligoni(parcela.geometry).flatMap((p) => p[0]), xs = t.map((q) => q[0]), ys = t.map((q) => q[1]);
    const q = new URLSearchParams({ service: "WFS", version: "2.0.0", request: "GetFeature", typeNames: "SI.MNVP.PA:NRP_OPN", outputFormat: "application/json",
      srsName: "EPSG:3794", count: "500", bbox: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map((x) => x.toFixed(2)).join(",") + ",EPSG:3794" });
    const niz = (x) => String(x ?? "").trim();
    const rabe = ((await json(`${WFS}?${q}`)).features || []).map((f) => ({ raba: niz(f.properties.NRP_OZN) + niz(f.properties.NRP_DOZN), opis: niz(f.properties.NRP_OPIS), poligoni: poligoni(f.geometry) }));
    const deli = povrsine(parcela.geometry, rabe);
    if (!deli.length) throw new Error("Za parcelo ni podatkov OPN.");
    return { deli, ...razvrsti(deli) };
  }
  function poisci({ ko, st }) {
    const k = `${String(ko).trim().toLowerCase()}/${String(st).trim()}`;
    return predpomnilnik[k] || (predpomnilnik[k] = prenesi(ko, String(st).trim()).catch((e) => { delete predpomnilnik[k]; throw e; }));
  }
  window.NGNamembnost = { VRSTE, razvrsti, izZelja, prikazana, izberi, neskladje, poisci };
})();
