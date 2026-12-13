// POST { izdelek, email, soglasje_pogoji: true, soglasje_odstop: true }
// Ustvari naročilo. Cena se vedno vzame iz baze, nikoli od odjemalca.
// Simulacija: vrne { narocilo, znesek, simulacija: true }; nato placaj-simulacija.
// Stripe:     vrne { url } za Stripe Checkout; plačilo potrdi stripe-webhook.
import { cors, db, env, json, napaka, nacinPlacila, naslovStrani, q, veljavenEmail } from "../_shared/okolje.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return napaka(req, "Samo POST.", 405);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return napaka(req, "Neveljaven zahtevek."); }

  const email = typeof b.email === "string" ? b.email.trim().toLowerCase() : "";
  if (!veljavenEmail(email)) return napaka(req, "Vpišite veljaven e-mail.");
  if (b.soglasje_pogoji !== true) return napaka(req, "Potrebno je soglasje s splošnimi pogoji.");
  if (b.soglasje_odstop !== true) return napaka(req, "Potrebno je soglasje glede odstopa od pogodbe za digitalno vsebino.");

  type Izdelek = { id: string; naziv: string; cena_centi: number };
  const [izd] = await db<Izdelek[]>(
    `izdelki?id=eq.${q(String(b.izdelek ?? ""))}&aktiven=is.true&select=id,naziv,cena_centi`);
  if (!izd) return napaka(req, "Neznan izdelek.");

  const nacin = nacinPlacila();
  const zdaj = new Date().toISOString();
  let n: { id: string };
  try {
    [n] = await db<{ id: string }[]>("narocila?select=id", {
      telo: { email, izdelek: izd.id, znesek_centi: izd.cena_centi, nacin, soglasje_pogoji: zdaj, soglasje_odstop: zdaj },
    });
  } catch (e) {
    console.error("naroci insert", e);
    return napaka(req, "Naročila ni bilo mogoče shraniti.", 500);
  }

  if (nacin === "simulacija") {
    return json(req, { narocilo: n.id, znesek_centi: izd.cena_centi, naziv: izd.naziv, simulacija: true });
  }

  // Stripe Checkout (https://docs.stripe.com/api/checkout/sessions/create)
  const stran = naslovStrani();
  const p = new URLSearchParams({
    mode: "payment",
    customer_email: email,
    client_reference_id: n.id,
    "metadata[narocilo]": n.id,
    "payment_intent_data[metadata][narocilo]": n.id,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": "eur",
    "line_items[0][price_data][unit_amount]": String(izd.cena_centi),
    "line_items[0][price_data][product_data][name]": izd.naziv,
    locale: "sl",
    success_url: `${stran}/narocilo.html?placano=1&narocilo=${n.id}`,
    cancel_url: `${stran}/narocilo.html?preklicano=1&izdelek=${izd.id}`,
    // obvezno soglasje s pogoji na strani Stripe (nastavi URL pogojev v Stripe Dashboard)
    "consent_collection[terms_of_service]": "required",
  });
  const r = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env("STRIPE_SECRET_KEY")}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Idempotency-Key": n.id,
    },
    body: p,
  });
  const s = await r.json();
  if (!r.ok) {
    console.error("stripe", s);
    await db(`narocila?id=eq.${n.id}`, { method: "PATCH", telo: { stanje: "preklicano" } });
    return napaka(req, "Plačilnega sistema trenutno ni mogoče odpreti.", 502);
  }
  await db(`narocila?id=eq.${n.id}`, { method: "PATCH", telo: { stripe_seja: s.id } });
  return json(req, { narocilo: n.id, url: s.url });
});
