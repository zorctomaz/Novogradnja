// Pošiljanje e-mailov, po vrsti, kar je nastavljeno:
//   1. SMTP (npr. Google Workspace: SMTP_HOST=smtp.gmail.com, SMTP_PORT=465,
//      SMTP_UPORABNIK=projekt@fotra.net, SMTP_GESLO=geslo za aplikacijo)
//   2. Resend (RESEND_API_KEY)
//   3. Mailpit (MAILPIT_URL), samo lokalni razvoj: sporočila nikamor ne odidejo.
// Pošiljatelj: POSILJATELJ, npr. »Zgradimo <projekt@fotra.net>«.
import { env } from "./okolje.ts";
import { posljiSmtp } from "./smtp.ts";

export interface Sporocilo { za: string; zadeva: string; html: string; besedilo: string }

export async function poslji(s: Sporocilo): Promise<void> {
  const posiljatelj = env("POSILJATELJ", "Zgradimo <projekt@fotra.net>");
  const smtp = env("SMTP_HOST");
  if (smtp) {
    const m = posiljatelj.match(/^(.*?)\s*<(.+)>$/);
    const port = Number(env("SMTP_PORT", "465"));
    await posljiSmtp(
      { host: smtp, port, tls: env("SMTP_TLS", port === 465 ? "da" : "ne") === "da",
        uporabnik: env("SMTP_UPORABNIK") || undefined, geslo: env("SMTP_GESLO").replace(/\s+/g, "") || undefined },
      { odEmail: m ? m[2] : posiljatelj, odIme: m ? m[1] : undefined, za: s.za, zadeva: s.zadeva, html: s.html, besedilo: s.besedilo },
    );
    return;
  }
  const resend = env("RESEND_API_KEY");
  if (resend) {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resend}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: posiljatelj, to: [s.za], subject: s.zadeva, html: s.html, text: s.besedilo }),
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
  const html = `<!doctype html><html lang="sl"><body style="margin:0;background:#f3f1ed;font:16px/1.55 Arial,sans-serif;color:#17191c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:14px" cellpadding="0" cellspacing="0">
<tr><td style="background:#1d2124;color:#fff;padding:18px 26px;border-radius:14px 14px 0 0;font-weight:bold;font-size:18px">Zgradimo</td></tr>
<tr><td style="padding:26px">
<p style="margin:0 0 12px;font-size:20px;font-weight:bold">${naslov}</p>
<p style="margin:0 0 12px">Projekt: <b>${esc(kaj)}</b></p>
<p style="margin:0 0 22px">${esc(opis)}</p>
<p style="margin:0 0 22px"><a href="${esc(povezava)}" style="display:inline-block;background:#c4512b;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">${gumb}</a></p>
<p style="margin:0;color:#555b61;font-size:14px">${prijava}</p>
</td></tr></table>
<p style="color:#555b61;font-size:13px">novogradnja.fotra.net</p>
</td></tr></table></body></html>`;
  return { za, zadeva: `${naslov}: ${kaj}`.replace(/[\r\n]+/g, " "), html, besedilo };
}

export function sporociloKoda(o: { za: string; koda: string; izdelek: string; znesek: string; povezava: string }): Sporocilo {
  const { za, koda, izdelek, znesek, povezava } = o;
  const besedilo = [
    "Hvala za naročilo.",
    "",
    `Naročili ste: ${izdelek} (${znesek}). DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.`,
    "",
    `Vaša aktivacijska koda: ${koda}`,
    "",
    "Projekt odprete tako:",
    `1. Odprite ${povezava}`,
    "2. Prijavite se z Googlom, Facebookom ali kodo, ki jo dobite na ta e-mail.",
    "3. Vnesite aktivacijsko kodo. Projekt ostane povezan z vašim računom.",
    "",
    "Koda velja eno leto in jo lahko uporabite enkrat.",
    "",
    "Zgradimo · novogradnja.fotra.net",
  ].join("\n");
  const html = `<!doctype html><html lang="sl"><body style="margin:0;background:#f3f1ed;font:16px/1.55 Arial,sans-serif;color:#17191c">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" style="max-width:560px;background:#fff;border-radius:14px" cellpadding="0" cellspacing="0">
<tr><td style="background:#1d2124;color:#fff;padding:18px 26px;border-radius:14px 14px 0 0;font-weight:bold;font-size:18px">Zgradimo</td></tr>
<tr><td style="padding:26px">
<p style="margin:0 0 12px">Hvala za naročilo.</p>
<p style="margin:0 0 18px">Naročili ste: <b>${esc(izdelek)}</b> (${esc(znesek)}).<br><span style="color:#555b61;font-size:13px">DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.</span></p>
<p style="margin:0 0 6px;color:#555b61">Vaša aktivacijska koda</p>
<p style="margin:0 0 22px;font:bold 28px/1.2 'Courier New',monospace;letter-spacing:2px;color:#c4512b">${esc(koda)}</p>
<p style="margin:0 0 22px"><a href="${esc(povezava)}" style="display:inline-block;background:#c4512b;color:#fff;text-decoration:none;padding:13px 24px;border-radius:999px;font-weight:bold">Odprite svoj projekt</a></p>
<p style="margin:0 0 8px">Prijavite se z Googlom, Facebookom ali kodo po e-mailu in vnesite aktivacijsko kodo. Projekt ostane povezan z vašim računom.</p>
<p style="margin:0;color:#555b61;font-size:14px">Koda velja eno leto in jo lahko uporabite enkrat.</p>
</td></tr></table>
<p style="color:#555b61;font-size:13px">novogradnja.fotra.net</p>
</td></tr></table></body></html>`;
  return { za, zadeva: `Vaša koda za projekt: ${koda}`, html, besedilo };
}
