// Skupne nastavitve strežniških funkcij. Vse vrednosti pridejo iz skrivnosti
// projekta (Supabase → Edge Functions → Secrets), nikoli iz kode.
export const env = (k: string, privzeto = "") => Deno.env.get(k) ?? privzeto;

/** 'simulacija' (privzeto) ali 'stripe'. */
export const nacinPlacila = () => (env("NACIN_PLACILA", "simulacija") === "stripe" ? "stripe" : "simulacija");

/** Naslov strani, na katero se stranka vrne po plačilu in ki je v e-mailu. */
export const naslovStrani = () => env("NASLOV_STRANI", "https://novogradnja.fotra.net").replace(/\/$/, "");

/**
 * Skrivni ključ projekta. Supabase v funkcije vstavi nove ključe kot JSON v
 * SUPABASE_SECRET_KEYS ({"default":"sb_secret_…"}); stari service_role (JWT)
 * bo ukinjen v letu 2027 in ostaja le kot rezerva (npr. lokalni razvoj).
 */
function skrivniKljuc(): string {
  const en = env("SUPABASE_SECRET_KEY");
  if (en) return en;
  try {
    const vsi = JSON.parse(env("SUPABASE_SECRET_KEYS", "{}")) as Record<string, string>;
    const k = vsi.default ?? Object.values(vsi)[0];
    if (k) return k;
  } catch { /* ni JSON */ }
  return env("SUPABASE_SERVICE_ROLE_KEY");
}

/**
 * Klic PostgREST s ključem service_role (obide RLS, zato samo na strežniku).
 * Brez zunanjih knjižnic: funkcije nimajo odvisnosti, ki bi jih bilo treba
 * nalagati ali posodabljati.
 *   pot: npr. "narocila?id=eq.<uuid>&select=email" ali "rpc/potrdi_placilo"
 */
export async function db<T = unknown>(pot: string, o: { method?: string; telo?: unknown; en?: boolean } = {}): Promise<T> {
  const kljuc = skrivniKljuc();
  const glave: Record<string, string> = {
    apikey: kljuc,
    // novi ključi (sb_secret_…) gredo samo v apikey; stari (JWT) tudi v Authorization
    ...(kljuc.startsWith("sb_") ? {} : { Authorization: `Bearer ${kljuc}` }),
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  if (o.en) glave.Accept = "application/vnd.pgrst.object+json";
  const r = await fetch(`${env("SUPABASE_URL")}/rest/v1/${pot}`, {
    method: o.method ?? (o.telo === undefined ? "GET" : "POST"),
    headers: glave,
    body: o.telo === undefined ? undefined : JSON.stringify(o.telo),
  });
  const besedilo = await r.text();
  if (!r.ok) throw new Error(`db ${pot.split("?")[0]} ${r.status}: ${besedilo.slice(0, 300)}`);
  return (besedilo ? JSON.parse(besedilo) : null) as T;
}

/**
 * Prijava brez gesla za ta e-mail: enkraten žeton (za gumb v e-mailu) in koda, oba iz istega
 * zapisa v Supabase Auth, zato uporaba enega porabi tudi drugega. Uporabnika ustvari, če ga še ni.
 * Vrednosti smeta samo v e-mail na TA naslov, nikoli v odgovor ali dnevnik.
 */
export async function prijavaPoEmailu(email: string): Promise<{ zeton: string; koda: string }> {
  const kljuc = skrivniKljuc();
  const r = await fetch(`${env("SUPABASE_URL")}/auth/v1/admin/generate_link`, {
    method: "POST",
    headers: { apikey: kljuc, Authorization: `Bearer ${kljuc}`, "Content-Type": "application/json" },
    body: JSON.stringify({ type: "magiclink", email }),
  });
  if (!r.ok) throw new Error(`auth generate_link ${r.status}`);
  const d = await r.json();
  if (!d.hashed_token || !d.email_otp) throw new Error("auth generate_link: nepopoln odgovor");
  return { zeton: d.hashed_token, koda: d.email_otp };
}

export const q = encodeURIComponent;

const dovoljeniIzvori = () =>
  env("DOVOLJENI_IZVORI", "https://novogradnja.fotra.net,http://localhost:8080,http://127.0.0.1:8080")
    .split(",").map((s) => s.trim()).filter(Boolean);

export function cors(req: Request): Record<string, string> {
  const izvor = req.headers.get("origin") ?? "";
  const dovoljeni = dovoljeniIzvori();
  return {
    "Access-Control-Allow-Origin": dovoljeni.includes(izvor) ? izvor : dovoljeni[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

export function json(req: Request, telo: unknown, status = 200) {
  return new Response(JSON.stringify(telo), {
    status,
    headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8" },
  });
}

export const napaka = (req: Request, sporocilo: string, status = 400) => json(req, { napaka: sporocilo }, status);

export const veljavenEmail = (e: unknown): e is string =>
  typeof e === "string" && e.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

export const veljavenUuid = (s: unknown): s is string =>
  typeof s === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
