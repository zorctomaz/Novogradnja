// POST { narocilo }  — samo v načinu NACIN_PLACILA=simulacija.
// Označi naročilo kot plačano, ustvari kodo in jo pošlje po e-mailu.
import { cors, json, napaka, nacinPlacila, veljavenUuid } from "../_shared/okolje.ts";
import { izpolniNarocilo } from "../_shared/izpolni.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return napaka(req, "Samo POST.", 405);
  if (nacinPlacila() !== "simulacija") return napaka(req, "Simulacija plačila je izklopljena.", 403);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return napaka(req, "Neveljaven zahtevek."); }
  if (!veljavenUuid(b.narocilo)) return napaka(req, "Neveljavno naročilo.");

  try {
    const novo = await izpolniNarocilo(b.narocilo);
    return json(req, { placano: true, poslano: novo });
  } catch (e) {
    console.error("placaj-simulacija", e);
    return napaka(req, "Plačilo je zabeleženo, e-maila s kodo pa ni bilo mogoče poslati. Poskusite »Pošlji kodo znova«.", 502);
  }
});
