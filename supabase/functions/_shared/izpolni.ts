// Po potrjenem plačilu: ustvari kodo (v bazi le njen hash) in jo pošlji kupcu.
import { db, naslovStrani, q } from "./okolje.ts";
import { poslji, sporociloKoda } from "./eposta.ts";

export const evri = (centi: number) =>
  (centi / 100).toLocaleString("sl-SI", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " €";

/** Vrne true, če je bila koda ustvarjena in poslana zdaj (false, če je bilo naročilo že plačano). */
export async function izpolniNarocilo(narociloId: string, stripePlacilo?: string): Promise<boolean> {
  const koda = await db<string | null>("rpc/potrdi_placilo", {
    telo: { p_narocilo: narociloId, p_stripe_placilo: stripePlacilo ?? null },
  });
  if (!koda) return false;
  await posljiKodo(narociloId, koda);
  return true;
}

export async function posljiKodo(narociloId: string, koda: string) {
  const n = await db<{ email: string; znesek_centi: number; izdelki: { naziv: string } }>(
    `narocila?id=eq.${q(narociloId)}&select=email,znesek_centi,izdelki(naziv)`, { en: true });
  const povezava = `${naslovStrani()}/moj.html?koda=${encodeURIComponent(koda)}`;
  const kode = `aktivacijske_kode?narocilo_id=eq.${q(narociloId)}`;
  try {
    await poslji(sporociloKoda({ za: n.email, koda, izdelek: n.izdelki.naziv, znesek: evri(n.znesek_centi), povezava }));
    await db(kode, { method: "PATCH", telo: { poslano: new Date().toISOString(), napaka_posiljanja: null } });
  } catch (e) {
    await db(kode, { method: "PATCH", telo: { napaka_posiljanja: String(e).slice(0, 500) } });
    throw e;
  }
}
