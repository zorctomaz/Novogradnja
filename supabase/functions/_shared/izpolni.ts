// Po potrjenem plačilu: ustvari kodo (v bazi le njen hash) in jo pošlji kupcu.
import { db, naslovStrani, prijavaPoEmailu, q } from "./okolje.ts";
import { poslji, sporociloNakup } from "./eposta.ts";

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
  const stran = `${naslovStrani()}/moj.html`;
  const kode = `aktivacijske_kode?narocilo_id=eq.${q(narociloId)}`;
  try {
    // gumb v e-mailu kupca prijavi; če žetona ni mogoče dobiti, gre e-mail vseeno, gumb pa odpre stran za prijavo
    const prijava = await prijavaPoEmailu(n.email).catch((e) => { console.error("prijava za e-mail", e); return null; });
    // za # zato, da žeton ne pride v dnevnike strežnika strani
    const povezava = `${stran}#${new URLSearchParams({ ...(prijava && { prijava: prijava.zeton }), email: n.email })}`;
    await poslji(sporociloNakup({
      za: n.email, koda, izdelek: n.izdelki.naziv, znesek: evri(n.znesek_centi), povezava,
      prijavnaKoda: prijava?.koda ?? null, povezavaKoda: `${stran}?koda=${encodeURIComponent(koda)}`,
    }));
    await db(kode, { method: "PATCH", telo: { poslano: new Date().toISOString(), napaka_posiljanja: null } });
  } catch (e) {
    await db(kode, { method: "PATCH", telo: { napaka_posiljanja: String(e).slice(0, 500) } });
    throw e;
  }
}
