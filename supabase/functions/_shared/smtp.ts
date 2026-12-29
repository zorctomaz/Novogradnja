// Minimalen odjemalec SMTP brez zunanjih knjižnic (Deno.connectTls).
// Uporaba: Google Workspace (smtp.gmail.com:465, TLS, geslo za aplikacijo).
// Supabase Edge Functions ne dovolijo izhodnih povezav na vrata 25 in 587,
// zato uporabljamo 465 (implicitni TLS). Lokalno (Mailpit) brez TLS in prijave.

export interface SmtpNastavitve {
  host: string;
  port: number;
  tls: boolean;
  uporabnik?: string;
  geslo?: string;
}

export interface SmtpSporocilo {
  odEmail: string;
  odIme?: string;
  za: string;
  zadeva: string;
  html: string;
  besedilo: string;
  odgovorNa?: string;
  priloga?: { ime: string; vrsta: string; vsebina: string };
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export const b64 = (s: string) => {
  const bytes = enc.encode(s);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
};
// MIME encoded-word za glave z ne-ASCII znaki (č, š, ž)
const glava = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${b64(s)}?=`);
// base64 telo v vrsticah po 76 znakov (nobena vrstica ne začne s piko)
const telo = (s: string) => b64(s).replace(/.{1,76}/g, "$&\r\n");

export async function posljiSmtp(n: SmtpNastavitve, s: SmtpSporocilo): Promise<void> {
  if (/[\r\n<>]/.test(s.za + s.odEmail + (s.odgovorNa ?? ""))) throw new Error("Neveljaven naslov.");
  const conn = n.tls
    ? await Deno.connectTls({ hostname: n.host, port: n.port })
    : await Deno.connect({ hostname: n.host, port: n.port });
  let buf = "";
  const beri = async (): Promise<string> => {
    // odgovor je lahko večvrstičen (250-…); konec je vrstica »kkk «
    while (true) {
      const vrstice = buf.split("\r\n");
      for (let i = 0; i < vrstice.length - 1; i++) {
        if (/^\d{3} /.test(vrstice[i]) || /^\d{3}$/.test(vrstice[i])) {
          const odg = vrstice.slice(0, i + 1).join("\n");
          buf = vrstice.slice(i + 1).join("\r\n");
          return odg;
        }
      }
      const b = new Uint8Array(4096);
      const st = await conn.read(b);
      if (st === null) throw new Error("SMTP: povezava zaprta");
      buf += dec.decode(b.subarray(0, st));
    }
  };
  const ukaz = async (u: string | null, pricakovano: number, skrij = false) => {
    if (u !== null) await conn.write(enc.encode(u + "\r\n"));
    const odg = await beri();
    const zadnja = odg.split("\n").pop() ?? "";
    if (Number(zadnja.slice(0, 3)) !== pricakovano) {
      throw new Error(`SMTP ${skrij ? "(prijava)" : (u ?? "pozdrav").split(" ")[0]}: ${odg.slice(0, 200)}`);
    }
    return odg;
  };

  try {
    await ukaz(null, 220);
    await ukaz("EHLO novogradnja.fotra.net", 250);
    if (n.uporabnik) {
      await ukaz("AUTH LOGIN", 334);
      await ukaz(b64(n.uporabnik), 334, true);
      await ukaz(b64(n.geslo ?? ""), 235, true);
    }
    await ukaz(`MAIL FROM:<${s.odEmail}>`, 250);
    await ukaz(`RCPT TO:<${s.za}>`, 250);
    await ukaz("DATA", 354);
    const meja = "ng-" + crypto.randomUUID(), zunanja = "ngp-" + crypto.randomUUID(), p = s.priloga;
    const od = s.odIme ? `${glava(s.odIme)} <${s.odEmail}>` : s.odEmail;
    const msg = [
      `From: ${od}`,
      `To: <${s.za}>`,
      ...(s.odgovorNa ? [`Reply-To: <${s.odgovorNa}>`] : []),
      `Subject: ${glava(s.zadeva)}`,
      `Date: ${new Date().toUTCString()}`,
      `Message-ID: <${crypto.randomUUID()}@${s.odEmail.split("@")[1]}>`,
      "MIME-Version: 1.0",
      ...(p ? [`Content-Type: multipart/mixed; boundary="${zunanja}"`, "", `--${zunanja}`] : []),
      `Content-Type: multipart/alternative; boundary="${meja}"`,
      "",
      `--${meja}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      telo(s.besedilo),
      `--${meja}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      telo(s.html),
      `--${meja}--`,
      ...(p ? [
        `--${zunanja}`,
        `Content-Type: ${p.vrsta}; charset=UTF-8; name="${p.ime}"`,
        `Content-Disposition: attachment; filename="${p.ime}"`,
        "Content-Transfer-Encoding: base64",
        "",
        telo(p.vsebina),
        `--${zunanja}--`,
      ] : []),
      ".",
    ].join("\r\n");
    await ukaz(msg, 250);
    await conn.write(enc.encode("QUIT\r\n")).catch(() => {});
  } finally {
    try { conn.close(); } catch { /* že zaprto */ }
  }
}
