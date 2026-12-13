// Stripe pokliče ta naslov ob dogodkih plačila. Podpis preverimo s
// STRIPE_WEBHOOK_SECRET (https://docs.stripe.com/webhooks#verify-manually).
// V Stripe Dashboard → Webhooks dodaj:
//   https://<projekt>.supabase.co/functions/v1/stripe-webhook
//   dogodka: checkout.session.completed, checkout.session.async_payment_succeeded
import { db, env, q } from "../_shared/okolje.ts";
import { izpolniNarocilo } from "../_shared/izpolni.ts";

const enc = new TextEncoder();

async function preveriPodpis(telo: string, glava: string, skrivnost: string, toleranca = 300) {
  const deli = Object.fromEntries(glava.split(",").map((d) => d.split("=", 2)).filter((d) => d.length === 2).map(([k, v]) => [k, v]));
  const podpisi = glava.split(",").filter((d) => d.startsWith("v1=")).map((d) => d.slice(3));
  const t = Number(deli.t);
  if (!t || podpisi.length === 0) return false;
  if (Math.abs(Date.now() / 1000 - t) > toleranca) return false;
  const kljuc = await crypto.subtle.importKey("raw", enc.encode(skrivnost), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", kljuc, enc.encode(`${t}.${telo}`)));
  const hex = [...mac].map((x) => x.toString(16).padStart(2, "0")).join("");
  // primerjava v konstantnem času
  return podpisi.some((p) => {
    if (p.length !== hex.length) return false;
    let r = 0;
    for (let i = 0; i < p.length; i++) r |= p.charCodeAt(i) ^ hex.charCodeAt(i);
    return r === 0;
  });
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("Samo POST.", { status: 405 });
  const skrivnost = env("STRIPE_WEBHOOK_SECRET");
  if (!skrivnost) return new Response("Webhook ni nastavljen.", { status: 500 });

  const telo = await req.text();
  if (!(await preveriPodpis(telo, req.headers.get("stripe-signature") ?? "", skrivnost))) {
    return new Response("Neveljaven podpis.", { status: 400 });
  }

  const dogodek = JSON.parse(telo);
  const tip: string = dogodek.type;
  if (tip !== "checkout.session.completed" && tip !== "checkout.session.async_payment_succeeded") {
    return new Response("prezrto", { status: 200 });
  }
  const seja = dogodek.data.object;
  if (seja.payment_status !== "paid") return new Response("še ni plačano", { status: 200 });

  const narocilo: string | undefined = seja.metadata?.narocilo ?? seja.client_reference_id;
  if (!narocilo) return new Response("manjka naročilo", { status: 400 });

  // znesek in valuta se morata ujemati z naročilom
  const [n] = await db<{ znesek_centi: number; valuta: string; stripe_seja: string | null }[]>(
    `narocila?id=eq.${q(narocilo)}&select=znesek_centi,valuta,stripe_seja`).catch(() => []);
  if (!n || n.znesek_centi !== seja.amount_total || n.valuta !== seja.currency || (n.stripe_seja && n.stripe_seja !== seja.id)) {
    console.error("stripe-webhook: neujemanje", narocilo, seja.id);
    return new Response("neujemanje naročila", { status: 400 });
  }

  try {
    await izpolniNarocilo(narocilo, seja.payment_intent ?? undefined);
  } catch (e) {
    // plačilo ostane zabeleženo; Stripe bo dogodek poslal znova, koda pa se ne podvoji
    console.error("stripe-webhook: pošiljanje", e);
    return new Response("napaka pri pošiljanju", { status: 500 });
  }
  return new Response("ok", { status: 200 });
});
