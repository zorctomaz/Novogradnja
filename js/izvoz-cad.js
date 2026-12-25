// DXF (tloris po etažah) in IFC (BIM) iz 3D modela, v brskalniku. Vir je paket .zip, ki ga naredi izvoz v 3D strani
// (window.__zidanicaExport): iz njegove datoteke .dae preberemo etaže, opremo, materiale in trikotnike (metri, Z navzgor).
//   NGCad.preberi(besedilo .dae) → [{etaza, kos, material, barva, prosojnost, pos}]
//   NGCad.dxf(deli, naslov)      → DXF R12: vodoravni prerez vsake etaže 1,1 m nad tlemi, sloji STENE, OKNA, VRATA, OPREMA, KOTE, NAPISI
//   NGCad.ifc(deli, naslov)      → IFC4: etaže z elementi (stena, plošča, streha, okno, vrata, oprema) kot telesa iz trikotnikov
(() => {
  "use strict";
  const STEKLO = /stekl(?!enic|okeram)|glass/i, OKVIR = /okvir|frame/i, VRATA = /vrat|door/i, TEREN = /^teren$/i, STREHA = /streh|ostre/i;
  const f = (x) => { const s = (Math.round(x * 1e4) / 1e4).toString(); return /[.e]/.test(s) ? s : s + "."; };

  function preberi(dae) {
    const d = new DOMParser().parseFromString(dae, "text/xml");
    if (d.querySelector("parsererror")) throw new Error("3D modela ni bilo mogoče prebrati.");
    const poId = new Map(); d.querySelectorAll("geometry").forEach((g) => poId.set(g.getAttribute("id"), g));
    const barve = new Map(); d.querySelectorAll("effect").forEach((e) => {
      const c = e.querySelector("diffuse color"), t = e.querySelector("transparency float");
      const p = e.querySelector("transparent color");
      barve.set(e.getAttribute("id").replace(/^fx_/, ""), { rgb: c ? c.textContent.trim().split(/\s+/).slice(0, 3).map(Number) : null, a: t && p ? Number(p.textContent.trim().split(/\s+/)[3]) : 1 });
    });
    const deli = [];
    for (const kat of d.querySelectorAll("visual_scene > node")) for (const ig of kat.querySelectorAll("instance_geometry")) {
      const g = poId.get(ig.getAttribute("url").slice(1)); if (!g) continue;
      const kos = ig.parentElement.parentElement;  // del → kos opreme ali etaža
      const material = (ig.querySelector("instance_material").getAttribute("target") || "").replace(/^#mat_/, ""), b = barve.get(material) || {};
      deli.push({ etaza: kat.getAttribute("name"), kos: kos === kat ? "" : kos.getAttribute("name"), kljuc: kos, material, barva: b.rgb, prosojnost: b.a ?? 1,
        pos: Float64Array.from(g.querySelector("float_array").textContent.trim().split(/\s+/), Number) });
    }
    return deli;
  }
  const jeTeren = (p) => TEREN.test(p.material);
  const vrsta = (p) => p.kos ? "OPREMA" : STEKLO.test(p.material) || OKVIR.test(p.material) ? "OKNA" : VRATA.test(p.material) ? "VRATA" : "STENE";

  // etaže od spodaj navzgor s koto tal: največja vodoravna ploskev, obrnjena navzgor, v spodnjem delu etaže
  function etaze(deli) {
    const po = new Map();
    for (const p of deli) if (!jeTeren(p)) { if (!po.has(p.etaza)) po.set(p.etaza, []); po.get(p.etaza).push(p); }
    const out = [];
    for (const [ime, kosi] of po) {
      const nav = new Map(); let lo = 1e9, hi = -1e9;
      for (const { pos, kos } of kosi) for (let i = 0; i < pos.length; i += 9) {
        for (const z of [pos[i + 2], pos[i + 5], pos[i + 8]]) { lo = Math.min(lo, z); hi = Math.max(hi, z); }
        if (kos || Math.abs(pos[i + 2] - pos[i + 5]) > 1e-3 || Math.abs(pos[i + 2] - pos[i + 8]) > 1e-3) continue;
        const a = ((pos[i + 3] - pos[i]) * (pos[i + 7] - pos[i + 1]) - (pos[i + 6] - pos[i]) * (pos[i + 4] - pos[i + 1])) / 2;
        if (a > 0) { const k = Math.round(pos[i + 2] * 20) / 20; nav.set(k, (nav.get(k) || 0) + a); }
      }
      let tla = lo, naj = 0; for (const [z, a] of nav) if (z <= lo + (hi - lo) * 0.6 && a > naj * 1.02) { naj = a; tla = z; }
      out.push({ ime, kosi, tla, lo, hi, streha: STREHA.test(ime) });
    }
    return out.sort((a, b) => a.tla - b.tla);
  }

  // daljice, kjer ravnina z = h seka trikotnike
  function prerez(pos, h) {
    const out = [];
    for (let i = 0; i < pos.length; i += 9) {
      const t = [];
      for (let k = 0; k < 3; k++) {
        const a = i + k * 3, b = i + ((k + 1) % 3) * 3, za = pos[a + 2] - h, zb = pos[b + 2] - h;
        if ((za < 0) === (zb < 0)) continue;
        const u = za / (za - zb); t.push([pos[a] + (pos[b] - pos[a]) * u, pos[a + 1] + (pos[b + 1] - pos[a + 1]) * u]);
      }
      if (t.length === 2 && Math.hypot(t[0][0] - t[1][0], t[0][1] - t[1][1]) > 2e-3) out.push(t);
    }
    return out;
  }
  // enake daljice le enkrat, stične v isti smeri združene
  function zdruzi(dal) {
    const premice = new Map();
    for (const [p, q] of dal) {
      let a = Math.atan2(q[1] - p[1], q[0] - p[0]); if (a < -1e-4) a += Math.PI; if (a > Math.PI - 1e-4) a -= Math.PI;
      const c = Math.cos(a), s = Math.sin(a), o = -p[0] * s + p[1] * c, k = Math.round(a * 500) + "|" + Math.round(o * 200);
      if (!premice.has(k)) premice.set(k, { c, s, o, d: [] });
      const m = premice.get(k), u = [p[0] * m.c + p[1] * m.s, q[0] * m.c + q[1] * m.s].sort((x, y) => x - y); m.d.push(u);
    }
    const out = [];
    for (const { c, s, o, d } of premice.values()) {
      d.sort((x, y) => x[0] - y[0]); let z = null;
      const daj = () => { if (z) out.push([[z[0] * c - o * s, z[0] * s + o * c], [z[1] * c - o * s, z[1] * s + o * c]]); };
      for (const u of d) { if (z && u[0] <= z[1] + 2e-3) z[1] = Math.max(z[1], u[1]); else { daj(); z = [...u]; } }
      daj();
    }
    return out;
  }
  // konveksna ovojnica tlorisa kosa opreme
  function ovojnica(t) {
    t = t.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const pol = (v) => { const h = []; for (const p of v) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 1e-6) h.pop(); h.push(p); } h.pop(); return h; };
    return [...pol(t), ...pol(t.reverse())];
  }

  function dxf(deli, naslov) {
    const nad = etaze(deli).filter((e) => !e.streha);
    const risi = nad.map((e) => {
      const sl = { STENE: [], OKNA: [], VRATA: [] };
      for (const p of e.kosi) { const v = vrsta(p); if (v !== "OPREMA") for (const d of prerez(p.pos, e.tla + 1.1)) sl[v].push(d); }
      const oprema = new Map();
      for (const p of e.kosi) if (p.kos) { if (!oprema.has(p.kljuc)) oprema.set(p.kljuc, []); const o = oprema.get(p.kljuc); for (let i = 0; i < p.pos.length; i += 3) o.push([p.pos[i], p.pos[i + 1]]); }
      return { ...e, sl, oprema: [...oprema.values()].map(ovojnica).filter((o) => o.length > 2) };
    }).filter((e) => e.sl.STENE.length);
    if (!risi.length) throw new Error("Iz modela ni bilo mogoče narediti tlorisa.");
    // risbo poravnamo z objektom: prevladujoča smer sten (kot po modulu 90°)
    let sx = 0, sy = 0; for (const e of risi) for (const [p, q] of e.sl.STENE) { const a = Math.atan2(q[1] - p[1], q[0] - p[0]) * 4, l = Math.hypot(q[0] - p[0], q[1] - p[1]); sx += l * Math.cos(a); sy += l * Math.sin(a); }
    const kot = -Math.atan2(sy, sx) / 4, c = Math.cos(kot), s = Math.sin(kot), zas = ([x, y]) => [x * c - y * s, x * s + y * c];
    const L = [], g = (...v) => { for (let i = 0; i < v.length; i += 2) L.push(String(v[i]), String(v[i + 1])); };
    const bes = (t) => String(t).replace(/[^\x20-\x7e]/g, (z) => "\\U+" + z.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0"));
    const crta = (sloj, p, q) => g(0, "LINE", 8, sloj, 10, f(p[0]), 20, f(p[1]), 30, "0.0", 11, f(q[0]), 21, f(q[1]), 31, "0.0");
    const tekst = (sloj, x, y, v, t, r = 0) => g(0, "TEXT", 8, sloj, 10, f(x), 20, f(y), 30, "0.0", 40, f(v), 1, bes(t), 50, f(r), 72, 1, 11, f(x), 21, f(y), 31, "0.0");
    const sloji = [["STENE", 7], ["OKNA", 5], ["VRATA", 1], ["OPREMA", 8], ["KOTE", 3], ["NAPISI", 2]];
    g(0, "SECTION", 2, "HEADER", 9, "$ACADVER", 1, "AC1009", 0, "ENDSEC", 0, "SECTION", 2, "TABLES");
    g(0, "TABLE", 2, "LTYPE", 70, 1, 0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "", 72, 65, 73, 0, 40, "0.0", 0, "ENDTAB");
    g(0, "TABLE", 2, "LAYER", 70, sloji.length); for (const [n, b] of sloji) g(0, "LAYER", 2, n, 70, 0, 62, b, 6, "CONTINUOUS"); g(0, "ENDTAB", 0, "ENDSEC");
    g(0, "SECTION", 2, "ENTITIES");
    let odmik = 0, vrh = -1e9;
    for (const e of risi) {
      const stene = zdruzi(e.sl.STENE.map((d) => d.map(zas))), vse = stene.flat();
      const x0 = Math.min(...vse.map((p) => p[0])), x1 = Math.max(...vse.map((p) => p[0])), y0 = Math.min(...vse.map((p) => p[1])), y1 = Math.max(...vse.map((p) => p[1]));
      const dx = odmik - x0, dy = -y0, m = ([x, y]) => [x + dx, y + dy], w = x1 - x0, h = y1 - y0;
      for (const [p, q] of stene) crta("STENE", m(p), m(q));
      for (const sl of ["OKNA", "VRATA"]) for (const [p, q] of zdruzi(e.sl[sl].map((d) => d.map(zas)))) crta(sl, m(p), m(q));
      for (const o of e.oprema) { const t = o.map((p) => m(zas(p))); t.forEach((p, i) => crta("OPREMA", p, t[(i + 1) % t.length])); }
      // zunanji meri prereza sten
      const X0 = odmik, X1 = odmik + w, mera = (v) => v.toFixed(2).replace(".", ",");
      crta("KOTE", [X0, -1], [X1, -1]); crta("KOTE", [X0, -0.3], [X0, -1.2]); crta("KOTE", [X1, -0.3], [X1, -1.2]); tekst("KOTE", (X0 + X1) / 2, -0.9, 0.25, mera(w));
      crta("KOTE", [X0 - 1, 0], [X0 - 1, h]); crta("KOTE", [X0 - 0.3, 0], [X0 - 1.2, 0]); crta("KOTE", [X0 - 0.3, h], [X0 - 1.2, h]); tekst("KOTE", X0 - 1.1, h / 2, 0.25, mera(h), 90);
      tekst("NAPISI", (X0 + X1) / 2, -2, 0.4, `${e.ime}, kota tal ${e.tla < -0.004 ? "-" : "+"}${mera(Math.abs(e.tla))}`);
      vrh = Math.max(vrh, h); odmik += w + 5;
    }
    // sever: v modelu +y
    const n = zas([0, 1]), sr = [0.5, vrh + 2.2], k = [sr[0] + n[0] * 1.2, sr[1] + n[1] * 1.2]; crta("NAPISI", sr, k);
    for (const z of [2.7, -2.7]) crta("NAPISI", k, [k[0] + 0.35 * (n[0] * Math.cos(z) - n[1] * Math.sin(z)), k[1] + 0.35 * (n[0] * Math.sin(z) + n[1] * Math.cos(z))]);
    tekst("NAPISI", k[0] + n[0] * 0.4, k[1] + n[1] * 0.4 - 0.15, 0.3, "S");
    g(0, "TEXT", 8, "NAPISI", 10, "3.0", 20, f(vrh + 2.6), 30, "0.0", 40, "0.4", 1, bes(naslov));
    g(0, "TEXT", 8, "NAPISI", 10, "3.0", 20, f(vrh + 2), 30, "0.0", 40, "0.25", 1, bes("Idejna zasnova, enota m, vodoravni prerez 1,1 m nad tlemi"));
    g(0, "ENDSEC", 0, "EOF");
    return L.join("\r\n") + "\r\n";
  }

  // ------------------------------------------------ IFC
  // zvari oglišča (1 mm) in po želji loči nepovezane dele: vsaka stena, plošča, šipa je svoj element
  function telesa(pos, loci) {
    const vm = new Map(), V = [], T = [], st = [], koren = (i) => { while (st[i] !== i) i = st[i] = st[st[i]]; return i; };
    for (let i = 0; i < pos.length; i += 9) {
      const t = [0, 3, 6].map((o) => { const p = [pos[i + o], pos[i + o + 1], pos[i + o + 2]], k = p.map((x) => Math.round(x * 1000)).join(); if (!vm.has(k)) { vm.set(k, V.length); st.push(V.length); V.push(p); } return vm.get(k); });
      if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) continue;
      T.push(t); st[koren(t[0])] = koren(t[1]); st[koren(t[1])] = koren(t[2]);
    }
    const sk = new Map(); for (const t of T) { const k = loci ? koren(t[0]) : 0; if (!sk.has(k)) sk.set(k, []); sk.get(k).push(t); }
    return [...sk.values()].map((tr) => { const n = new Map(), v = []; const t = tr.map((q) => q.map((i) => { if (!n.has(i)) { n.set(i, v.length + 1); v.push(V[i]); } return n.get(i); })); return { v, t }; });
  }
  function ifcVrsta(p, { v }, e) {
    if (jeTeren(p)) return "TEREN";
    if (p.kos) return "IFCFURNITURE";
    if (STEKLO.test(p.material) || OKVIR.test(p.material)) return "IFCWINDOW";
    if (VRATA.test(p.material)) return "IFCDOOR";
    const m = [0, 1, 2].map((i) => { let a = 1e9, b = -1e9; for (const q of v) { a = Math.min(a, q[i]); b = Math.max(b, q[i]); } return b - a; }), vod = Math.hypot(m[0], m[1]);
    if (e.streha) return vod > 2 ? "IFCROOF" : "IFCBUILDINGELEMENTPROXY";
    if (m[2] < 0.6 && Math.min(m[0], m[1]) > 1) return "IFCSLAB";
    // debelina: najmanjša širina tlorisa v 36 smereh
    let deb = 1e9; for (let k = 0; k < 36; k++) { const c = Math.cos(k * Math.PI / 36), s = Math.sin(k * Math.PI / 36); let a = 1e9, b = -1e9; for (const q of v) { const u = q[0] * c + q[1] * s; a = Math.min(a, u); b = Math.max(b, u); } deb = Math.min(deb, b - a); }
    return m[2] > 0.25 && deb > 0.03 && deb < 0.8 && vod > 0.25 && m[2] * vod > 0.3 ? "IFCWALL" : "IFCBUILDINGELEMENTPROXY";
  }
  function ifc(deli, naslov) {
    const B = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
    const guid = () => { const r = crypto.getRandomValues(new Uint8Array(22)); return "'" + B[r[0] % 4] + [...r.slice(1)].map((x) => B[x % 64]).join("") + "'"; };
    const s = (t) => "'" + String(t ?? "").replace(/\\/g, "\\\\").replace(/'/g, "''").replace(/[^\x20-\x7e]+/g, (z) => "\\X2\\" + [...Array(z.length).keys()].map((i) => z.charCodeAt(i).toString(16).toUpperCase().padStart(4, "0")).join("") + "\\X0\\") + "'";
    const L = []; let n = 0; const d = (t) => { L.push(`#${++n}=${t};`); return "#" + n; };
    const org = d("IFCORGANIZATION($,'Zgradimo',$,$,$)"), app = d(`IFCAPPLICATION(${org},'1','Zgradimo','zgradimo')`), oseba = d("IFCPERSON($,'Zgradimo',$,$,$,$,$,$)"), po = d(`IFCPERSONANDORGANIZATION(${oseba},${org},$)`);
    const hist = d(`IFCOWNERHISTORY(${po},${app},$,.ADDED.,$,$,$,${Math.floor(Date.now() / 1000)})`);
    const o0 = d("IFCCARTESIANPOINT((0.,0.,0.))"), osi = d(`IFCAXIS2PLACEMENT3D(${o0},$,$)`), sever = d("IFCDIRECTION((0.,1.))");
    const ctx = d(`IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.E-5,${osi},${sever})`), body = d(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,${ctx},$,.MODEL_VIEW.,$)`);
    const en = [d("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)"), d("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.)"), d("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.)"), d("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.)")];
    const proj = d(`IFCPROJECT(${guid()},${hist},${s(naslov)},'Idejna zasnova',$,$,$,(${ctx}),${d(`IFCUNITASSIGNMENT((${en.join()}))`)})`);
    const lega = (z, starsi) => d(`IFCLOCALPLACEMENT(${starsi || "$"},${z ? d(`IFCAXIS2PLACEMENT3D(${d(`IFCCARTESIANPOINT((0.,0.,${f(z)}))`)},$,$)`) : osi})`);
    const l0 = lega(0), site = d(`IFCSITE(${guid()},${hist},'Parcela',$,$,${l0},$,$,.ELEMENT.,$,$,$,$,$)`), bld = d(`IFCBUILDING(${guid()},${hist},${s(naslov)},$,$,${lega(0, l0)},$,$,.ELEMENT.,$,$,$)`);
    const vs = etaze(deli), nad = vs.filter((e) => !e.streha); if (!nad.length) nad.push(...vs);
    const st = nad.map((e) => { const l = lega(e.tla, l0); return { e, l, el: [], id: d(`IFCBUILDINGSTOREY(${guid()},${hist},${s(e.ime)},$,$,${l},$,$,.ELEMENT.,${f(e.tla)})`) }; });
    d(`IFCRELAGGREGATES(${guid()},${hist},$,$,${proj},(${site}))`); d(`IFCRELAGGREGATES(${guid()},${hist},$,$,${site},(${bld}))`);
    if (st.length) d(`IFCRELAGGREGATES(${guid()},${hist},$,$,${bld},(${st.map((x) => x.id).join()}))`);
    const slogi = new Map(), slog = (p) => {
      if (!slogi.has(p.material)) { const c = (p.barva || [0.75, 0.72, 0.66]).map((x) => f(Math.min(1, Math.max(0, x)))); slogi.set(p.material, d(`IFCSURFACESTYLE(${s(p.material)},.BOTH.,(${d(`IFCSURFACESTYLERENDERING(${d(`IFCCOLOURRGB($,${c.join()})`)},${f(1 - p.prosojnost)},$,$,$,$,$,$,.NOTDEFINED.)`)}))`)); }
      return slogi.get(p.material);
    };
    const mreza = (p, t, z0) => {
      const fs = d(`IFCTRIANGULATEDFACESET(${d(`IFCCARTESIANPOINTLIST3D((${t.v.map((q) => `(${f(q[0])},${f(q[1])},${f(q[2] - z0)})`).join()}))`)},$,.F.,(${t.t.map((q) => `(${q.join()})`).join()}),$)`);
      d(`IFCSTYLEDITEM(${fs},(${slog(p)}),$)`); return fs;
    };
    const IME = { IFCWALL: "Stena", IFCSLAB: "Plošča", IFCROOF: "Streha", IFCWINDOW: "Okno", IFCDOOR: "Vrata", IFCFURNITURE: "Oprema", IFCBUILDINGELEMENTPROXY: "Element" };
    const REP = { IFCWALL: ",$", IFCSLAB: ",$", IFCROOF: ",$", IFCFURNITURE: ",$", IFCBUILDINGELEMENTPROXY: ",$", IFCWINDOW: ",$,$,$,$,$", IFCDOOR: ",$,$,$,$,$" };
    const element = (tip, ime, x, mr) => { const sh = d(`IFCPRODUCTDEFINITIONSHAPE($,$,(${d(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${mr.join()}))`)}))`);
      x.el.push(d(`${tip}(${guid()},${hist},${s(ime)},$,$,${lega(0, x.l)},${sh},$${REP[tip]})`)); };
    const kosi = new Map(), teren = [];
    for (const p of deli) {
      if (jeTeren(p)) { teren.push(...telesa(p.pos, false).map((t) => mreza(p, t, 0))); continue; }
      const e = vs.find((q) => q.ime === p.etaza), x = st.find((q) => q.e === e) || st[st.length - 1], z0 = x.e.tla;
      if (p.kos) { const k = kosi.get(p.kljuc) || { x, ime: p.kos, mr: [] }; kosi.set(p.kljuc, k); for (const t of telesa(p.pos, false)) k.mr.push(mreza(p, t, z0)); continue; }
      for (const t of telesa(p.pos, true)) { const tip = ifcVrsta(p, t, e); element(tip, `${IME[tip]} (${p.material})`, x, [mreza(p, t, z0)]); }
    }
    for (const k of kosi.values()) if (k.mr.length) element("IFCFURNITURE", k.ime, k.x, k.mr);
    for (const x of st) if (x.el.length) d(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},${hist},$,$,(${x.el.join()}),${x.id})`);
    if (teren.length) { const sh = d(`IFCPRODUCTDEFINITIONSHAPE($,$,(${d(`IFCSHAPEREPRESENTATION(${body},'Body','Tessellation',(${teren.join()}))`)}))`), t = d(`IFCGEOGRAPHICELEMENT(${guid()},${hist},'Teren',$,$,${lega(0, l0)},${sh},$,.TERRAIN.)`); d(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${guid()},${hist},$,$,(${t}),${site})`); }
    const cas = new Date().toISOString().slice(0, 19);
    return `ISO-10303-21;\r\nHEADER;\r\nFILE_DESCRIPTION(('ViewDefinition [ReferenceView_V1.2]'),'2;1');\r\nFILE_NAME(${s(naslov)},'${cas}',(''),('Zgradimo'),'Zgradimo','Zgradimo','');\r\nFILE_SCHEMA(('IFC4'));\r\nENDSEC;\r\nDATA;\r\n${L.join("\r\n")}\r\nENDSEC;\r\nEND-ISO-10303-21;\r\n`;
  }
  window.NGCad = { preberi, dxf, ifc };
})();
