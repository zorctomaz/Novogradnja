// POST { projekt, za, ime, telefon, sporocilo, storitve, material, kosi } — e-mail trgovini s popisom za razrez pohištva in kopija
// uporabniku. Potrebuje prijavo (Authorization: Bearer <žeton uporabnika>); projekt mora biti njegov. Naslov trgovine vpiše
// uporabnik, zato novo_povprasevanje() v bazi omeji število na dan.
import { cors, db, env, json, napaka, veljavenEmail, veljavenUuid } from "../_shared/okolje.ts";
import { poslji } from "../_shared/eposta.ts";
import { preberi, sporociloTrgovini } from "../_shared/povprasevanje.ts";

async function uporabnik(req: Request): Promise<{ id: string; email: string } | null> {
  const zeton = req.headers.get("authorization") ?? "";
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(zeton)) return null;
  const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/user`, { headers: { Authorization: zeton, apikey: req.headers.get("apikey") ?? "" } });
  if (!r.ok) return null;
  const u = await r.json();
  return veljavenUuid(u.id) && veljavenEmail(u.email) ? { id: u.id, email: u.email } : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return napaka(req, "Samo POST.", 405);
  let b: Record<string, unknown>;
  try {
    const t = await req.text();
    if (t.length > 60_000) return napaka(req, "Povpraševanje je preveliko.", 413);
    b = JSON.parse(t);
    if (!b || typeof b !== "object") throw 0;
  } catch { return napaka(req, "Neveljaven zahtevek."); }

  const u = await uporabnik(req).catch(() => null);
  if (!u) return napaka(req, "Prijava je potekla. Osvežite stran in se znova prijavite.", 401);
  const za = typeof b.za === "string" ? b.za.trim().toLowerCase() : "";
  if (!veljavenEmail(za) || /[<>,;"\\\p{Cc}]/u.test(za)) return napaka(req, "Vpišite veljavno e-pošto trgovine.");
  if (!veljavenUuid(b.projekt)) return napaka(req, "Neveljaven projekt.");
  const q = preberi(b);
  if (typeof q === "string") return napaka(req, q);

  let id: string;
  try {
    id = await db<string>("rpc/novo_povprasevanje", { telo: { p_uporabnik: u.id, p_projekt: b.projekt, p_za: za, p_vsebina: q } });
  } catch (e) {
    const m = String(e);
    if (m.includes("OMEJITEV_POVPRASEVANJ")) return napaka(req, "Danes ste poslali največ dovoljenih povpraševanj (5). Poskusite jutri ali pošljite CSV sami.", 429);
    if (m.includes("Projekt ne obstaja")) return napaka(req, "Projekt ne obstaja.", 404);
    console.error("poslji-povprasevanje", e);
    return napaka(req, "Povpraševanja ni bilo mogoče poslati. Poskusite znova.", 500);
  }
  try {
    await poslji(sporociloTrgovini(q, za, u.email, false));
  } catch (e) {
    console.error("poslji-povprasevanje", id, e);
    return napaka(req, "E-pošte ni bilo mogoče poslati. Preverite naslov trgovine in poskusite znova.", 502);
  }
  // e-mail je odšel: napaka pri zapisu ali kopiji ne sme povzročiti ponovnega pošiljanja
  const [, kopija] = await Promise.allSettled([
    db(`povprasevanja?id=eq.${id}`, { method: "PATCH", telo: { poslano: new Date().toISOString() } }),
    poslji(sporociloTrgovini(q, za, u.email, true)),
  ]);
  if (kopija.status === "rejected") console.error("poslji-povprasevanje kopija", id, kopija.reason);
  return json(req, { ok: true, kopija: kopija.status === "fulfilled" });
});
