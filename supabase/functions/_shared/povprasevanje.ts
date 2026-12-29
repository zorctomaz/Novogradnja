// Povpraševanje trgovini za razrez: preveri vnos in sestavi e-mail s popisom. Popis izračuna strežnik sam iz mer kosov,
// zato od uporabnika pridejo v e-mail le imena in sporočilo. pohistvo-izracun.js je kopija js/pohistvo-izracun.js
// (preveri jo src/pohistvo.test.js).
import "./pohistvo-izracun.js";
import type { Sporocilo } from "./eposta.ts";

type Kos = { tip: string; oznaka: string; sobaIme: string; mere: number[]; police?: number; predali?: number; vrata?: boolean; obesalnik?: boolean };
type Vrstica = { soba: string; kos: string; ime: string; material: string; dol: number; sir?: number; n: number; robovi: number[] };
type Popis = { material: string; plosce: Vrstica[]; drogovi: Vrstica[]; okovje: { ime: string; enota: string; n: number }[]; rob: number; povrsina: number; plosc: number };
// deno-lint-ignore no-explicit-any
const P = (globalThis as any).NGPohistvoIzracun as {
  TIPI: Record<string, unknown>; MATERIALI: Record<string, unknown>;
  uredi(k: unknown): Kos | null; popis(k: Kos[], m: string): Popis; robOpis(r: number[]): string; st(x: number): string;
};

export const STORITVE: Record<string, string> = { razrez: "razrez plošč", rob: "robljenje", vrtanje: "izvrtine za spone in nosilce", okovje: "okovje", dostava: "dostava" };
export type Povprasevanje = { ime: string; telefon: string; sporocilo: string; storitve: string[]; material: string; kosi: Kos[] };

// ena vrstica brez krmilnih znakov; brez povezav, da e-mail ni uporaben za tuja oglasna sporočila
const vrstica = (x: unknown, n: number) => (typeof x === "string" ? x : "").replace(/[\p{Cc}\p{Cf}]+/gu, " ").trim().slice(0, n);
const imaPovezavo = (s: string) => /https?:|www\.|\b[a-z0-9-]+\.(com|net|org|info|ru|xyz|top|shop|link|io|si|eu)\b/i.test(s);

/** Vrne preverjeno povpraševanje ali besedilo napake. */
export function preberi(b: Record<string, unknown>): Povprasevanje | string {
  const ime = vrstica(b.ime, 80), telefon = vrstica(b.telefon, 30).replace(/[^\d+()/ -]/g, "");
  const sporocilo = (typeof b.sporocilo === "string" ? b.sporocilo : "").replace(/\r\n?/g, "\n").replace(/[^\P{Cc}\n]/gu, " ").trim().slice(0, 1500);
  if (!ime) return "Vpišite svoje ime.";
  const storitve = Array.isArray(b.storitve) ? Object.keys(STORITVE).filter((k) => (b.storitve as unknown[]).includes(k)) : [];
  if (!storitve.length) return "Izberite vsaj eno storitev.";
  const material = typeof b.material === "string" && Object.hasOwn(P.MATERIALI, b.material) ? b.material : "bela";
  if (!Array.isArray(b.kosi) || !b.kosi.length) return "Dodajte vsaj en kos pohištva.";
  if (b.kosi.length > 40) return "V enem povpraševanju je lahko največ 40 kosov.";
  const kosi: Kos[] = [];
  for (const k of b.kosi) {
    if (!k || typeof k !== "object" || !Object.hasOwn(P.TIPI, String(k.tip))) return "Neveljaven kos pohištva.";
    const u = P.uredi({ tip: String(k.tip), mere: k.mere, police: k.police, predali: k.predali, vrata: k.vrata, obesalnik: k.obesalnik })!;
    kosi.push({ ...u, oznaka: vrstica(k.oznaka, 60) || "Kos", sobaIme: vrstica(k.sobaIme, 60) || "Prostor" });
  }
  if ([ime, sporocilo, ...kosi.flatMap((k) => [k.oznaka, k.sobaIme])].some(imaPovezavo)) return "Besedilo ne sme vsebovati spletnih povezav ali naslovov.";
  return { ime, telefon, sporocilo, storitve, material, kosi };
}

const esc = (s: unknown) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** E-mail trgovini (kopija = false) ali kopija uporabniku; odgovor trgovine gre naravnost uporabniku. */
export function sporociloTrgovini(q: Povprasevanje, za: string, email: string, kopija: boolean): Sporocilo {
  const p = P.popis(q.kosi, q.material), vse = [...p.plosce, ...p.drogovi], st = P.st, celica = (x: unknown) => { const s = String(x); return '"' + (/^[=+@-]/.test(s) ? "'" + s : s).replace(/"/g, '""') + '"'; };
  const mere = (v: Vrstica) => st(v.dol) + (v.sir ? ` × ${st(v.sir)}` : ""), rob = (v: Vrstica) => (v.robovi[0] || v.robovi[1] ? P.robOpis(v.robovi) : "");
  const prosim = `Prosim za ponudbo: ${q.storitve.map((k) => STORITVE[k]).join(", ")}.`;
  const opomba = "Mere so v milimetrih in končne, z nalepljenim robnim trakom. Dolžina je v smeri letnika. Isti popis je v priloženi datoteki CSV.";
  const skupaj = `${p.material}: ${st(p.povrsina)} m² neto, ocena: ${p.plosc} × plošča 2800 × 2070 mm. Robni trak: približno ${p.rob} m.`;
  const kontakt = [q.ime, email, q.telefon].filter(Boolean).join(", ");
  const noga = `Povpraševanje je v imenu osebe ${q.ime} poslala aplikacija Zgradimo (novogradnja.fotra.net). Odgovorite na ${email}.`;
  const okovje = q.storitve.includes("okovje") ? p.okovje : [];
  const uvod = kopija ? [`Kopija povpraševanja, poslanega na ${za}.`, ""] : [];
  const besedilo = [...uvod, "Pozdravljeni,", "", prosim, ...(q.sporocilo ? ["", q.sporocilo] : []), "", skupaj, "",
    ...vse.map((v) => `${v.soba} | ${v.kos} | ${v.ime} | ${v.n}× | ${mere(v)}${rob(v) ? ` | rob ${rob(v)}` : ""} | ${v.material}`),
    ...(okovje.length ? ["", "Okovje:", ...okovje.map((o) => `${o.n} ${o.enota} ${o.ime}`)] : []), "", opomba, "", `Lep pozdrav,`, kontakt, "", noga].join("\n");
  const td = 'style="padding:5px 10px 5px 0;border-bottom:1px solid #e2d0b3;vertical-align:top"';
  const html = `<!doctype html><html lang="sl"><body style="margin:0;padding:20px;font:15px/1.5 Arial,sans-serif;color:#4a2f22">
${kopija ? `<p style="color:#6b4f3f">${esc(uvod[0])}</p>` : ""}<p>Pozdravljeni,</p><p>${esc(prosim)}</p>${q.sporocilo ? `<p>${esc(q.sporocilo).replace(/\n/g, "<br>")}</p>` : ""}
<p>${esc(skupaj)}</p>
<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14px"><tr>${["Prostor", "Kos", "Del", "Kosov", "Dolžina × širina (mm)", "Robni trak", "Material"].map((x) => `<th align="left" ${td}>${x}</th>`).join("")}</tr>
${vse.map((v) => `<tr>${[v.soba, v.kos, v.ime, v.n, mere(v), rob(v), v.material].map((x) => `<td ${td}>${esc(x)}</td>`).join("")}</tr>`).join("\n")}</table>
${okovje.length ? `<p><b>Okovje</b><br>${okovje.map((o) => `${o.n} ${esc(o.enota)} ${esc(o.ime)}`).join("<br>")}</p>` : ""}
<p>${esc(opomba)}</p><p>Lep pozdrav,<br>${esc(kontakt)}</p><p style="color:#6b4f3f;font-size:13px">${esc(noga)}</p></body></html>`;
  const csv = "\ufeff" + [["Prostor", "Kos", "Del", "Material", "Kosov", "Dolžina (mm)", "Širina (mm)", "Robni trak"],
    ...vse.map((v) => [v.soba, v.kos, v.ime, v.material, v.n, st(v.dol), v.sir ? st(v.sir) : "", rob(v)]),
    ...okovje.map((o) => ["", "", o.ime, "", o.n, "", "", ""])].map((r) => r.map(celica).join(";")).join("\r\n");
  return { za: kopija ? email : za, zadeva: `${kopija ? "Kopija: " : ""}Povpraševanje za razrez pohištva, ${q.ime}`, html, besedilo, odgovorNa: kopija ? undefined : email,
    priloga: { ime: "popis-za-razrez.csv", vrsta: "text/csv", vsebina: csv } };
}
