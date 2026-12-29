// Pošiljanje e-mailov, po vrsti, kar je nastavljeno:
//   1. SMTP (npr. Google Workspace: SMTP_HOST=smtp.gmail.com, SMTP_PORT=465,
//      SMTP_UPORABNIK=projekt@fotra.net, SMTP_GESLO=geslo za aplikacijo)
//   2. Resend (RESEND_API_KEY)
//   3. Mailpit (MAILPIT_URL), samo lokalni razvoj: sporočila nikamor ne odidejo.
// Pošiljatelj: POSILJATELJ, npr. »Zgradimo <projekt@fotra.net>«.
import { env } from "./okolje.ts";
import { b64, posljiSmtp } from "./smtp.ts";

export interface Sporocilo {
  za: string; zadeva: string; html: string; besedilo: string;
  /** Kam gre odgovor (Reply-To) in besedilna priloga; ime priloge samo iz črk ASCII. */
  odgovorNa?: string; priloga?: { ime: string; vrsta: string; vsebina: string };
}

export async function poslji(s: Sporocilo): Promise<void> {
  const posiljatelj = env("POSILJATELJ", "Zgradimo <projekt@fotra.net>");
  const smtp = env("SMTP_HOST");
  if (smtp) {
    const m = posiljatelj.match(/^(.*?)\s*<(.+)>$/);
    const port = Number(env("SMTP_PORT", "465"));
    await posljiSmtp(
      { host: smtp, port, tls: env("SMTP_TLS", port === 465 ? "da" : "ne") === "da",
        uporabnik: env("SMTP_UPORABNIK") || undefined, geslo: env("SMTP_GESLO").replace(/\s+/g, "") || undefined },
      { odEmail: m ? m[2] : posiljatelj, odIme: m ? m[1] : undefined, za: s.za, zadeva: s.zadeva, html: s.html, besedilo: s.besedilo, odgovorNa: s.odgovorNa, priloga: s.priloga },
    );
    return;
  }
  const resend = env("RESEND_API_KEY");
  if (resend) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: posiljatelj, to: [s.za], subject: s.zadeva, html: s.html, text: s.besedilo, reply_to: s.odgovorNa,
        attachments: s.priloga && [{ filename: s.priloga.ime, content: b64(s.priloga.vsebina) }] }),
    });
    if (!r.ok) throw new Error(`Resend ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return;
  }
  const mailpit = env("MAILPIT_URL");
  if (mailpit) {
    const m = posiljatelj.match(/^(.*?)\s*<(.+)>$/);
    const r = await fetch(`${mailpit.replace(/\/$/, "")}/api/v1/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        From: { Email: m ? m[2] : posiljatelj, Name: m ? m[1] : "" },
        To: [{ Email: s.za }],
        Subject: s.zadeva, HTML: s.html, Text: s.besedilo,
        ReplyTo: s.odgovorNa ? [{ Email: s.odgovorNa }] : undefined,
        Attachments: s.priloga && [{ Filename: s.priloga.ime, Content: b64(s.priloga.vsebina) }],
      }),
    });
    if (!r.ok) throw new Error(`Mailpit ${r.status}: ${(await r.text()).slice(0, 300)}`);
    return;
  }
  throw new Error("E-pošta ni nastavljena: manjka SMTP_HOST ali RESEND_API_KEY (ali MAILPIT_URL za lokalni razvoj).");
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));

/** Obvestilo o končani obdelavi (obvesti-konec). napaka = null pomeni uspeh. */
export function sporociloKonec(o: { za: string; projekt: string; parcela: string; napaka: string | null; povezava: string; verzija: boolean }): Sporocilo {
  const { za, napaka, povezava } = o;
  const kaj = o.projekt + (o.parcela ? `, parcela ${o.parcela}` : "");
  const naslov = napaka === null ? "Obdelava je končana" : "Obdelava ni v celoti uspela";
  const opis = napaka === null ? "Vaš projekt je pripravljen za ogled." : `Napaka: ${napaka.slice(0, 300)}`;
  const gumb = o.verzija ? "Odpri verzijo" : "Odpri projekt";
  const prijava = "Za ogled morate biti prijavljeni v svoj račun.";
  const besedilo = [`${naslov}.`, "", `Projekt: ${kaj}`, opis, "", `${gumb}: ${povezava}`, prijava, "", "Zgradimo · novogradnja.fotra.net"].join("\n");
  const html = `<!doctype html><html lang="sl"><body style="margin:0;background:#f1e4cf;font:16px/1.55 Arial,sans-serif;color:#4a2f22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:14px" cellpadding="0" cellspacing="0">
<tr><td style="background:#4a2f22;color:#fff;padding:18px 26px;border-radius:14px 14px 0 0;font-weight:bold;font-size:18px">Zgradimo</td></tr>
<tr><td style="padding:26px">
<p style="margin:0 0 12px;font-size:20px;font-weight:bold">${naslov}</p>
<p style="margin:0 0 12px">Projekt: <b>${esc(kaj)}</b></p>
<p style="margin:0 0 22px">${esc(opis)}</p>
<p style="margin:0 0 22px"><a href="${esc(povezava)}" style="display:inline-block;background:#b35234;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">${gumb}</a></p>
<p style="margin:0;color:#6b4f3f;font-size:14px">${prijava}</p>
</td></tr></table>
<p style="color:#6b4f3f;font-size:13px">novogradnja.fotra.net</p>
</td></tr></table></body></html>`;
  return { za, zadeva: `${naslov}: ${kaj}`.replace(/[\r\n]+/g, " "), html, besedilo };
}

const DELI: Record<string, string> = { opn: "Pogoji OPN", zgradi: "3D model", sadovnjak: "Gozdni vrt" };
const NACINI: Record<string, string> = { polna: "polna gradnja", popravek: "popravek", brez_sprememb: "brez sprememb" };

/** Poraba naročnine v odstotkih, kot jo izmeri lokalno/omejitev.py; brez meritve ni vrstic. */
function vrsticeOmejitve(omejitev: unknown): [string, string][] {
  type Meritev = { pred: number; po: number; poraba: number | null };
  const o = (omejitev ?? {}) as { okno?: Meritev; teden?: Meritev; hkrati?: boolean };
  return ([["Okno 5 ur", o.okno], ["Teden", o.teden]] as [string, Meritev | undefined][]).flatMap(([ime, m]) => {
    if (!m) return [];
    const poraba = m.poraba === null ? "okno se je vmes ponastavilo" : m.poraba ? `poraba ${m.poraba} %` : "poraba pod 1 %";
    return [[ime, `Pred: ${m.pred} % / Po: ${m.po} % (${poraba}${o.hkrati ? ", skupaj s hkratnimi opravili" : ""})`] as [string, string]];
  });
}

/** Osnovni podatki o končani gradnji za administratorja (obvesti-konec). napaka = null pomeni uspeh. */
export function sporociloAdmin(o: {
  za: string; email: string | null; naziv: string | null; parcela: string | null; ko: string | null; vrste: string[];
  napaka: string | null; poraba: Record<string, unknown> | null; ustvarjeno: string; zacetek: string | null; konec: string; povezava: string;
}): Sporocilo {
  const st = (n: unknown) => String(Number(n) || 0).replace(/\B(?=(\d{3})+$)/g, ".");
  const cas = (t: string) => new Date(t).toLocaleString("sl-SI", { timeZone: "Europe/Ljubljana", dateStyle: "medium", timeStyle: "short" });
  const p = o.poraba ?? {}, predpomnilnik = Number(p.cache_creation_input_tokens ?? 0) + Number(p.cache_read_input_tokens ?? 0);
  const s = o.zacetek ? Math.max(0, Math.round((Date.parse(o.konec) - Date.parse(o.zacetek)) / 1000)) : null;
  const stanje = o.napaka === null ? "uspešno" : "napaka";
  const vrstice: [string, string][] = [
    ["Stanje", stanje],
    ["Parcela", `${o.parcela ?? "?"}, k. o. ${o.ko ?? "?"}`],
    ["Projekt", o.naziv || "Projekt"],
    ["Uporabnik", o.email ?? "brez e-maila"],
    ["Vrsta", NACINI[String(p.nacin)] ?? "neznana"],
    ["Deli", Object.keys(DELI).filter((k) => o.vrste.includes(k)).map((k) => DELI[k]).join(", ")],
    ["Poslano", cas(o.ustvarjeno)],
    ["Končano", cas(o.konec)],
    ["Trajanje", s === null ? "neznano" : `${Math.floor(s / 60)} min ${s % 60} s`],
    ["Žetoni", o.poraba ? `${st(p.skupaj)} (vhod ${st(p.input_tokens)}, predpomnilnik ${st(predpomnilnik)}, izhod ${st(p.output_tokens)})` : "neznano"],
    ...vrsticeOmejitve(p.omejitev),
    ...(o.napaka === null ? [] : [["Napaka", o.napaka.slice(0, 1000)] as [string, string]]),
  ];
  const opomba = "Verzija se odpre samo v računu lastnika projekta.";
  const besedilo = [...vrstice.map(([k, v]) => `${k}: ${v}`), "", `Povezava: ${o.povezava}`, opomba].join("\n");
  const html = `<!doctype html><html lang="sl"><body style="margin:0;padding:20px;font:15px/1.5 Arial,sans-serif;color:#4a2f22">
<table role="presentation" cellpadding="0" cellspacing="0">
${vrstice.map(([k, v]) => `<tr><td style="padding:4px 18px 4px 0;color:#6b4f3f;vertical-align:top">${k}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>`).join("\n")}
</table>
<p><a href="${esc(o.povezava)}" style="color:#b35234">Odpri verzijo</a><br><span style="color:#6b4f3f;font-size:13px">${opomba}</span></p>
</body></html>`;
  const zadeva = `[Gradnja] ${stanje}: parcela ${o.parcela ?? "?"}, ${o.naziv || "Projekt"}`.replace(/[\r\n]+/g, " ");
  return { za: o.za, zadeva, html, besedilo };
}

/**
 * Edini e-mail po plačilu: gumb, ki kupca prijavi in odpre projekt, ter koda za prijavo na odprti strani.
 * Koda NG je le rezerva za prijavo z drugim e-mailom. prijavnaKoda = null: gumb odpre stran za prijavo.
 */
export function sporociloNakup(o: {
  za: string; koda: string; izdelek: string; znesek: string; povezava: string; prijavnaKoda: string | null; povezavaKoda: string;
}): Sporocilo {
  const { za, koda, izdelek, znesek, povezava, prijavnaKoda, povezavaKoda } = o;
  const opis = prijavnaKoda
    ? "Gumb vas prijavi in odpre projekt. Velja eno uro in za eno prijavo, zato e-maila ne posredujte naprej. Pozneje se prijavite s tem e-mailom."
    : "Prijavite se s tem e-mailom in projekt se odpre sam.";
  const besedilo = [
    "Hvala za naročilo.",
    "",
    `Naročili ste: ${izdelek} (${znesek}). DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.`,
    "",
    `Odprite svoj projekt: ${povezava}`,
    opis,
    ...(prijavnaKoda ? ["", `Koda za prijavo, če imate stran že odprto: ${prijavnaKoda}`] : []),
    "",
    `Samo če se želite prijaviti z drugim e-mailom: koda projekta ${koda} (${povezavaKoda}). Velja eno leto, za eno uporabo.`,
    "",
    "Zgradimo · novogradnja.fotra.net",
  ].join("\n");
  const html = `<!doctype html><html lang="sl"><body style="margin:0;background:#f1e4cf;font:16px/1.55 Arial,sans-serif;color:#4a2f22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:14px" cellpadding="0" cellspacing="0">
<tr><td style="background:#4a2f22;color:#fff;padding:18px 26px;border-radius:14px 14px 0 0;font-weight:bold;font-size:18px">Zgradimo</td></tr>
<tr><td style="padding:26px">
<p style="margin:0 0 12px">Hvala za naročilo.</p>
<p style="margin:0 0 22px">Naročili ste: <b>${esc(izdelek)}</b> (${esc(znesek)}).<br><span style="color:#6b4f3f;font-size:13px">DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.</span></p>
<p style="margin:0 0 14px"><a href="${esc(povezava)}" style="display:inline-block;background:#b35234;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">Odpri projekt</a></p>
<p style="margin:0 0 22px;color:#6b4f3f;font-size:14px">${opis}</p>
${prijavnaKoda ? `<p style="margin:0 0 6px;color:#6b4f3f">Koda za prijavo, če imate stran že odprto</p>
<p style="margin:0 0 22px;font:bold 26px/1.2 'Courier New',monospace;letter-spacing:4px;color:#b35234">${esc(prijavnaKoda)}</p>
` : ""}<p style="margin:0;padding-top:14px;border-top:1px solid #e2d0b3;color:#6b4f3f;font-size:13px">Samo če se želite prijaviti z drugim e-mailom: <a href="${esc(povezavaKoda)}" style="color:#96412a">koda projekta ${esc(koda)}</a>. Velja eno leto, za eno uporabo.</p>
</td></tr></table>
<p style="color:#6b4f3f;font-size:13px">novogradnja.fotra.net</p>
</td></tr></table></body></html>`;
  return { za, zadeva: "Vaš projekt je odprt: Zgradimo", html, besedilo };
}
