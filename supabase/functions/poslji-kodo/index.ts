// POST { email } — pošlje NOVO kodo za vsa plačana, še neporabljena naročila
// na ta e-mail (stara koda s tem preneha veljati). Odgovor je vedno enak, da
// se iz njega ne da ugotoviti, ali naročilo obstaja. Omejitev: ena nova koda
// na naročilo na 10 minut (po uspešnem pošiljanju).
import { cors, db, json, napaka, q, veljavenEmail } from "../_shared/okolje.ts";
import { posljiKodo } from "../_shared/izpolni.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return napaka(req, "Samo POST.", 405);
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return napaka(req, "Neveljaven zahtevek."); }
  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!veljavenEmail(email)) return napaka(req, "Vpišite veljaven e-mail.");

  const meja = Date.now() - 10 * 60 * 1000;
  try {
    const kode = await db<{ narocilo_id: string; poslano: string | null }[]>(
      "aktivacijske_kode?select=narocilo_id,poslano,narocila!inner(email,stanje)&porabljeno=is.null" +
      `&narocila.email=eq.${q(email)}&narocila.stanje=eq.placano`);
    for (const k of kode) {
      if (k.poslano && Date.parse(k.poslano) > meja) continue;
      const koda = await db<string | null>("rpc/nova_koda", { telo: { p_narocilo: k.narocilo_id } });
      if (koda) await posljiKodo(k.narocilo_id, koda);
    }
  } catch (e) {
    console.error("poslji-kodo", e);
  }
  return json(req, { ok: true, sporocilo: "Če za ta e-mail obstaja plačano naročilo, smo vam poslali novo kodo." });
});
