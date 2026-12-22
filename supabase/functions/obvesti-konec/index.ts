// POST { id } — e-mail lastniku, da je lokalna gradnja (lokalna_opravila) končana ali ni uspela.
// Kliče jo sprožilec v bazi (pg_net). Funkcija je brez prijave, zato sprejme samo id: naslov in vsebino
// vzame iz baze, prevzemi_obvestilo() pa vsako opravilo vrne le enkrat, zato ponovljen klic ne pošlje nič.
import { db, json, napaka, naslovStrani, veljavenEmail, veljavenUuid } from "../_shared/okolje.ts";
import { poslji, sporociloKonec } from "../_shared/eposta.ts";

type Rezultat = { datoteke?: string[] };
type Obvestilo = {
  email: string | null; projekt_id: string; naziv: string | null; parcela: string | null;
  stanje: string; napaka: string | null; rezultati: Record<string, Rezultat>;
};

/** Ista povezava kot gumb »Prikaži zadnjo gradnjo« v moj.html (lokPovezava); brez modela odpre projekt. */
function povezava(o: Obvestilo): { url: string; verzija: boolean } {
  const dat = (k: string, ime: string) => (o.rezultati[k]?.datoteke ?? []).find((d) => d.endsWith("/" + ime));
  const m = dat("zgradi", "model.html"), v = dat("sadovnjak", "plan.json"), pot = m ?? dat("sadovnjak", "sadovnjak.html");
  const p = new URLSearchParams(pot ? { pot, ...(m && v ? { vrt: v } : {}) } : { projekt: o.projekt_id });
  return { url: `${naslovStrani()}/ogled.html?${p}`, verzija: !!pot };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return napaka(req, "Samo POST.", 405);
  let id: unknown;
  try { id = (await req.json())?.id; } catch { /* spodaj */ }
  if (!veljavenUuid(id)) return napaka(req, "Neveljaven zahtevek.");

  try {
    const [o] = await db<Obvestilo[]>("rpc/prevzemi_obvestilo", { telo: { p_id: id } });
    if (!o) return json(req, { ok: true });
    try {
      if (!veljavenEmail(o.email)) throw new Error("račun nima e-maila");
      const p = povezava(o);
      await poslji(sporociloKonec({
        za: o.email, projekt: o.naziv || "Projekt", parcela: o.parcela ?? "",
        napaka: o.stanje === "koncano" ? null : o.napaka || "neznana napaka", povezava: p.url, verzija: p.verzija,
      }));
    } catch (e) {
      // ni poslano: opravilo sprosti, da je klic mogoče ponoviti
      await db(`lokalna_opravila?id=eq.${id}`, { method: "PATCH", telo: { obvesceno: null } });
      throw e;
    }
  } catch (e) {
    console.error("obvesti-konec", id, e);
    return napaka(req, "Obvestila ni bilo mogoče poslati.", 500);
  }
  return json(req, { ok: true });
});
