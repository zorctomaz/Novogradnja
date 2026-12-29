// Izbira izvoza (plošča »Izvoz« v moj.html): kaj naj bo v izvozu in v katerih datotekah, nato zapis datotek.
//   NGIzbira.izrisi(el, {html, opn, vrt, instalacije})  → kljukice glede na to, kar projekt ima (html = 3D stran ali null)
//   NGIzbira.preberi(el)                   → {zelja, deli, oblike, zip}
//   NGIzbira.datoteke({...})               → [{ime, data}] iz slik, paketa 3D modela, PDF in HTML
//   NGIzbira.prenesi(datoteke, ime, zip)   → sproži prenos (ena datoteka, .zip ali vsaka posebej)
(() => {
  "use strict";
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // [ključ, napis, razlaga, potrebuje 3D model z izvozom]
  const OBLIKE = [
    ["pdf", "PDF", "Poročilo z izbrano vsebino, za tisk in pošiljanje"],
    ["jpg", "Slike JPG", "Vsak pogled svoja slika"],
    ["png", "Slike PNG", "Brez izgube kakovosti, večje datoteke"],
    ["dae", ".dae", "COLLADA za SketchUp, Blender, 3ds Max", 1],
    ["obj", ".obj", "OBJ + MTL za Revit, Rhino, Blender, Lumion", 1],
    ["glb", ".glb", "glTF za Twinmotion, Enscape in splet", 1],
    ["dxf", ".dxf", "Tloris po etažah za AutoCAD, ArchiCAD, QCAD", 1],
    ["ifc", ".ifc", "BIM model za ArchiCAD, Revit, Allplan", 1],
    ["html", "Spletni dokument", "Ena datoteka .html z vso vsebino in vrtljivim 3D modelom"],
  ];
  const CAD = OBLIKE.filter((o) => o[3]).map((o) => o[0]);
  const css = `.iz-s{border:0;margin:20px 0 0;padding:0}.iz-s legend{font:700 16px Archivo,Inter,sans-serif;padding:0;margin-bottom:8px}
.iz-m{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:4px 14px}.iz-m .chk{min-height:40px;align-items:center}
.iz-m small{display:block;color:var(--mut);font-weight:400;font-size:13px;line-height:1.35}.iz-o .chk{align-items:start;padding:6px 0}
.iz-s input:disabled+span{opacity:.55}.iz-d{display:flex;flex-wrap:wrap;gap:8px 18px;margin-top:10px}`;
  const kljukica = (sk, k, napis, da, opis = "", ne = false) => `<label class="chk"><input type="checkbox" data-iz="${sk}" value="${esc(k)}"${da && !ne ? " checked" : ""}${ne ? " disabled" : ""}><span>${esc(napis)}${opis ? `<small>${esc(opis)}</small>` : ""}</span></label>`;

  function izrisi(el, { html, opn, vrt, instalacije = false }) {
    if (!document.getElementById("izSlog")) { const s = document.createElement("style"); s.id = "izSlog"; s.textContent = css; document.head.append(s); }
    const p = html ? window.NGIzvoz.pogledi(html) : null, brez = !p || !p.modeli;
    // že izbrano ostane izbrano, tudi ko se projekt osveži
    const prej = new Map([...el.querySelectorAll("[data-iz]:not(:disabled)")].map((i) => [i.dataset.iz + i.value, i.checked]));
    el.innerHTML = `<fieldset class="iz-s"><legend>Kaj naj bo v izvozu</legend><div class="iz-m">
      ${p ? p.pogledi.map(([k, n]) => kljukica("pogled", k, n, true)).join("") + (p.etaze.length ? kljukica("del", "etaze", "Tlorisi", true, p.etaze.join(", ")) : "")
        + (p.prostori ? kljukica("del", "prostori", "Notranjost", true, "slika vsakega prostora") : "") + (p.prerez ? kljukica("del", "prerez", "Prerez", true) : "") + (p.izkop ? kljukica("del", "izkop", "Izkop in nasip", false) : "") : ""}
      ${kljukica("del", "parcela", "Podatki o parceli", true)}${opn ? kljukica("del", "opn", "Skladnost z OPN", true) : ""}${vrt ? kljukica("del", "vrt", "Gozdni vrt", true, "rastline s cenami") : ""}${brez ? "" : kljukica("del", "instalacije", "Načrt instalacij", instalacije, "risbe po sistemih, tokokrogi in popis (PDF, DXF, CSV)")}</div></fieldset>
      <fieldset class="iz-s iz-o"><legend>Katere datoteke želite</legend><div class="iz-m">
      ${OBLIKE.map(([k, n, o, cad]) => kljukica("oblika", k, n, k === "pdf" || k === "jpg", o, cad ? brez : !p && (k === "jpg" || k === "png"))).join("")}
      ${kljukica("oblika", "skp", ".skp", false, "Ob naročilu. SketchUp odpre tudi .dae.", true)}</div>
      ${brez ? `<p class="mut small">${p ? "Za sam gozdni vrt 3D formatov ni; na voljo so, ko je izdelan 3D model objekta." : "Slike in 3D formati bodo na voljo, ko bo 3D model izdelan."}</p>` : ""}
      <div class="iz-d" data-iz-model hidden>${kljukica("model", "teren", "3D model z okoliškim terenom", true)}${kljukica("model", "oprema", "3D model z opremo", true)}</div>
      <div class="iz-d">${kljukica("nacin", "zip", "Vse v eni datoteki .zip", true)}</div></fieldset>`;
    el.querySelectorAll("[data-iz]").forEach((i) => { const k = i.dataset.iz + i.value; if (!i.disabled && prej.has(k)) i.checked = prej.get(k); });
    const osvezi = () => { const m = el.querySelector("[data-iz-model]"); m.hidden = !preberi(el).oblike.some((o) => CAD.includes(o)); };
    el.onchange = osvezi; osvezi();
  }

  function preberi(el) {
    const v = (sk) => [...el.querySelectorAll(`[data-iz="${sk}"]:checked`)].map((i) => i.value), del = v("del"), oblike = v("oblika"), m = v("model");
    const zelja = { pogledi: v("pogled"), etaze: del.includes("etaze"), prostori: del.includes("prostori"), prerez: del.includes("prerez"), izkop: del.includes("izkop"), png: oblike.includes("png") };
    const izbraneSlike = zelja.pogledi.length > 0 || zelja.etaze || zelja.prostori || zelja.prerez || zelja.izkop;
    zelja.slike = izbraneSlike && oblike.some((o) => ["pdf", "jpg", "png", "html"].includes(o));
    zelja.modeli = oblike.some((o) => CAD.includes(o)) ? { teren: m.includes("teren"), oprema: m.includes("oprema") } : null;
    return { zelja, izbraneSlike, oblike, deli: { parcela: del.includes("parcela"), opn: del.includes("opn"), vrt: del.includes("vrt"), instalacije: del.includes("instalacije") }, zip: v("nacin").includes("zip") };
  }

  // ------------------------------------------------ zip (brez stiskanja, kot ga piše izvoz v 3D strani)
  const TAB = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc32 = (b) => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = TAB[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const bajti = (d) => typeof d === "string" ? new TextEncoder().encode(d) : d;
  function zip(dat) {
    const deli = [], kaz = [], z = new Date(); let od = 0;
    const ura = z.getHours() << 11 | z.getMinutes() << 5 | z.getSeconds() >> 1, dan = (z.getFullYear() - 1980) << 9 | (z.getMonth() + 1) << 5 | z.getDate();
    for (const { ime, data } of dat) {
      const n = bajti(ime), b = bajti(data), glava = (podpis, dol, prej) => {
        const h = new DataView(new ArrayBuffer(dol)), o = prej; h.setUint32(0, podpis, true); if (o) h.setUint16(4, 20, true);
        h.setUint16(4 + o, 20, true); h.setUint16(6 + o, 0x0800, true); h.setUint16(10 + o, ura, true); h.setUint16(12 + o, dan, true);
        h.setUint32(14 + o, crc, true); h.setUint32(18 + o, b.length, true); h.setUint32(22 + o, b.length, true); h.setUint16(26 + o, n.length, true); return h;
      }, crc = crc32(b);
      deli.push(glava(0x04034b50, 30, 0).buffer, n, b);
      const c = glava(0x02014b50, 46, 2); c.setUint32(42, od, true); kaz.push(new Uint8Array(c.buffer), n); od += 30 + n.length + b.length;
    }
    const vel = kaz.reduce((a, x) => a + x.length, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, dat.length, true); e.setUint16(10, dat.length, true); e.setUint32(12, vel, true); e.setUint32(16, od, true);
    return new Blob([...deli, ...kaz, e.buffer], { type: "application/zip" });
  }
  function razpakiraj(buf) {
    const v = new DataView(buf), out = []; let i = 0;
    while (i + 30 <= buf.byteLength && v.getUint32(i, true) === 0x04034b50) {
      const vel = v.getUint32(i + 18, true), n = v.getUint16(i + 26, true), x = v.getUint16(i + 28, true);
      if (v.getUint16(i + 8, true)) throw new Error("Paketa 3D modela ni bilo mogoče prebrati.");
      out.push({ ime: new TextDecoder().decode(new Uint8Array(buf, i + 30, n)), data: new Uint8Array(buf, i + 30 + n + x, vel) }); i += 30 + n + x + vel;
    }
    return out;
  }

  const izSlike = (src) => Uint8Array.from(atob(src.slice(src.indexOf(",") + 1)), (c) => c.charCodeAt(0));
  // vrne {dat, napake}: če ena datoteka ne uspe, ostale vseeno dobimo
  async function datoteke({ ime, naslov, oblike, slike, paket, napakaModela, pdf, html, instalacije, obStanju }) {
    const dat = [], napake = [], poskusi = async (kaj, fn) => { obStanju(`Pripravljam ${kaj} …`); await new Promise((ok) => setTimeout(ok, 20)); try { await fn(); } catch (e) { console.warn(kaj, e); napake.push(`${kaj}: ${(e && e.message) || "ni uspelo"}`); } };
    if (oblike.includes("pdf")) await poskusi("PDF", async () => dat.push({ ime: `${ime}.pdf`, data: await pdf() }));
    if (oblike.includes("html")) await poskusi("spletni dokument", async () => dat.push({ ime: `${ime}.html`, data: await html() }));
    for (const k of ["jpg", "png"]) if (oblike.includes(k)) slike.forEach((s, i) => { const src = k === "jpg" ? s.src : s.png; if (src) dat.push({ ime: `slike/${ime}-${String(i + 1).padStart(2, "0")}-${window.NGIzvoz.imeDatoteke(s.naslov)}.${k}`, data: izSlike(src) }); });
    // načrt instalacij: { nacrt, napaka, pdf() } – vedno vse tri datoteke
    if (instalacije && !instalacije.nacrt) napake.push(`Načrt instalacij: ${instalacije.napaka || "ni uspel"}`);
    else if (instalacije) {
      const I = window.NGIzvozInst, D = instalacije.nacrt, m = `instalacije/${ime}-instalacije`;
      await poskusi("načrt instalacij (PDF)", async () => dat.push({ ime: m + ".pdf", data: await instalacije.pdf() }));
      await poskusi("načrt instalacij (DXF)", async () => dat.push({ ime: m + ".dxf", data: I.dxf(D, naslov) }));
      await poskusi("popis instalacij", async () => dat.push({ ime: m + "-popis.csv", data: I.csv(D.popis, D.tokokrogi) }));
    }
    if (oblike.some((o) => CAD.includes(o))) {
      if (!paket) napake.push("3D formati: " + (napakaModela || "modela ni bilo mogoče izvoziti"));
      else await poskusi("3D model", async () => {
        const p = paket instanceof ArrayBuffer ? razpakiraj(paket) : Object.entries(paket).map(([ime, d]) => ({ ime, data: bajti(d) })), najdi = (k) => p.find((x) => x.ime.toLowerCase().endsWith(k)), bes = (x) => new TextDecoder().decode(x.data);
        const teks = p.filter((x) => /^textures\/[\w.-]+$/.test(x.ime)), mapa = "3d-model/";
        const dodaj = (k, fn) => { if (!oblike.includes(k)) return; try { fn(); } catch (e) { console.warn(k, e); napake.push(`.${k}: ${(e && e.message) || "ni uspelo"}`); } };
        const nujno = (k) => { const x = najdi(k); if (!x) throw new Error("model ga ne vsebuje"); return x; };
        dodaj("dae", () => dat.push({ ime: `${mapa}${ime}.dae`, data: nujno(".dae").data }));
        dodaj("obj", () => dat.push({ ime: `${mapa}${ime}.obj`, data: bes(nujno(".obj")).replace(/^#.*$/m, `# ${naslov} – metri, Z navzgor`).replace(/^mtllib .*$/m, `mtllib ${ime}.mtl`) }, { ime: `${mapa}${ime}.mtl`, data: nujno(".mtl").data }));
        if (oblike.includes("dae") || oblike.includes("obj")) teks.forEach((x) => dat.push({ ime: mapa + x.ime, data: x.data }));
        dodaj("glb", () => dat.push({ ime: `${mapa}${ime}.glb`, data: nujno(".glb").data }));
        if (oblike.includes("dxf") || oblike.includes("ifc")) {
          let deli = null; const vir = () => deli || (deli = window.NGCad.preberi(bes(nujno(".dae"))));
          dodaj("dxf", () => dat.push({ ime: `${mapa}${ime}.dxf`, data: window.NGCad.dxf(vir(), naslov) }));
          dodaj("ifc", () => dat.push({ ime: `${mapa}${ime}.ifc`, data: window.NGCad.ifc(vir(), naslov) }));
        }
        dat.push({ ime: `${mapa}BERI.txt`, data: `${naslov}\r\n\r\nMerilo 1 : 1, enota meter, os Z kaže navzgor, sever je v smeri +Y.\r\nSketchUp: File > Import > COLLADA (*.dae), v možnostih izberite Meters. Mapa textures naj ostane poleg datotek .dae in .obj.\r\nDXF: tlorisi so vodoravni prerezi 1,1 m nad tlemi etaže, izračunani iz 3D modela.\r\nIFC: elementi so telesa iz trikotnikov (IFC4); vrsta elementa je določena samodejno, zato jo v programu preverite.\r\n\r\nIdejna zasnova, ni projekt za gradbeno dovoljenje.\r\n` });
      });
    }
    return { dat, napake };
  }
  const TIP = { pdf: "application/pdf", html: "text/html;charset=utf-8", jpg: "image/jpeg", png: "image/png" };
  async function prenesi(dat, ime, vZip) {
    const daj = (blob, n) => { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = n; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); return blob.size; };
    if (vZip && dat.length > 1) return daj(zip(dat), ime + ".zip");
    let vel = 0;
    // brskalnik več hkratnih prenosov lahko preskoči, zato so zamaknjeni
    for (const d of dat) { const n = d.ime.split("/").pop(); vel += daj(new Blob([d.data], { type: TIP[n.split(".").pop()] || "application/octet-stream" }), n); if (dat.length > 1) await new Promise((ok) => setTimeout(ok, 350)); }
    return vel;
  }
  window.NGIzbira = { izrisi, preberi, datoteke, prenesi };
})();
