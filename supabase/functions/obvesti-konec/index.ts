// POST { id } — e-mail lastniku in administratorju, da je lokalna gradnja (lokalna_opravila) končana ali ni uspela.
// Kliče jo sprožilec v bazi (pg_net). Funkcija je brez prijave, zato sprejme samo id: naslov in vsebino
// vzame iz baze, prevzemi_obvestilo() in prevzemi_obvestilo_admin() pa vsako opravilo vrne le enkrat, zato ponovljen klic ne pošlje nič.
import { db, env, json, napaka, naslovStrani, veljavenEmail, veljavenUuid } from "../_shared/okolje.ts";
import { poslji, type Sporocilo, sporociloAdmin, sporociloKonec } from "../_shared/eposta.ts";

type Rezultat = { datoteke?: string[] };
type Obvestilo = {
  email: string | null; projekt_id: string; naziv: string | null; parcela: string | null;
  stanje: string; napaka: string | null; rezultati: Record<string, Rezultat>;
};
type ObvestiloAdmin = Obvestilo & {
  ko: string | null; vrste: string[]; poraba: Record<string, unknown> | null;
  ustvarjeno: string; zacetek: string | null; konec: string;
};

/** Ista povezava kot gumb »Prikaži zadnjo gradnjo« v moj.html (lokPovezava); brez modela odpre projekt. */
function povezava(o: Obvestilo): { url: string; verzija: boolean } {
  const dat = (k: string, ime: string) => (o.rezultati[k]?.datoteke ?? []).find((d) => d.endsWith("/" + ime));
  const m = dat("zgradi", "model.html"), v = dat("sadovnjak", "plan.json"), pot = m ?? dat("sadovnjak", "sadovnjak.html");
  const p = new URLSearchParams(pot ? { pot, ...(m && v ? { vrt: v } : {}) } : { projekt: o.projekt_id });
  return { url: `${naslovStrani()}/ogled.html?${p}`, verzija: !!pot };
}

/** Podatke vzame iz baze (vsako opravilo le enkrat) in pošlje; ob napaki opravilo sprosti, da je klic mogoče ponoviti. */
async function obvesti<T extends Obvestilo>(id: string, funkcija: string, oznaka: string, sestavi: (o: T) => Sporocilo) {
  const [o] = await db<T[]>(`rpc/${funkcija}`, { telo: { p_id: id } });
  if (!o) return;
  try {
    await poslji(sestavi(o));
  } catch (e) {
    await db(`lokalna_opravila?id=eq.${id}`, { method: "PATCH", telo: { [oznaka]: null } });
    throw e;
  }
}

function lastniku(o: Obvestilo): Sporocilo {
  if (!veljavenEmail(o.email)) throw new Error("račun nima e-maila");
  const p = povezava(o);
  return sporociloKonec({
    za: o.email, projekt: o.naziv || "Projekt", parcela: o.parcela ?? "",
    napaka: o.stanje === "koncano" ? null : o.napaka || "neznana napaka", povezava: p.url, verzija: p.verzija,
  });
}

function administratorju(o: ObvestiloAdmin): Sporocilo {
  return sporociloAdmin({
    ...o, za: env("ADMIN_EPOSTA", "novogradnja@fotra.net"),
    napaka: o.stanje === "koncano" ? null : o.napaka || "neznana napaka", povezava: povezava(o).url,
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return napaka(req, "Samo POST.", 405);
  let id: unknown;
  try { id = (await req.json())?.id; } catch { /* spodaj */ }
  if (!veljavenUuid(id)) return napaka(req, "Neveljaven zahtevek.");

  // sporočili sta neodvisni: napaka pri enem drugega ne ustavi
  const izidi = await Promise.allSettled([
    obvesti<Obvestilo>(id, "prevzemi_obvestilo", "obvesceno", lastniku),
    obvesti<ObvestiloAdmin>(id, "prevzemi_obvestilo_admin", "obvesceno_admin", administratorju),
  ]);
  const napake = izidi.flatMap((i) => i.status === "rejected" ? [i.reason] : []);
  if (!napake.length) return json(req, { ok: true });
  console.error("obvesti-konec", id, ...napake);
  return napaka(req, "Obvestila ni bilo mogoče poslati.", 500);
});
