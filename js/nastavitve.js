// Povezava strani z zaledjem (Supabase).
//
// Ko je Supabase projekt ustvarjen, sem vpiši Project URL in »publishable« ključ
// (Supabase → Project Settings → API Keys). Oba sta javna in smeta biti v kodi;
// vse skrivnosti (Stripe, Resend, Google, Facebook) so samo na strežniku.
//
// Dokler sta prazna, stran deluje v PREDSTAVITVENEM načinu: plačilo, e-mail in
// prijava se samo simulirajo v brskalniku (nič ne odide nikamor), da se tok vidi.
window.NG_NASTAVITVE = {
  supabaseUrl: "https://otgoolgshdbpsalqnnzc.supabase.co",
  supabaseKljuc: "sb_publishable_YPXQRcCRTjO_eNmysmwmgA_jgNWZjGE",
  // vklopljeni ponudniki prijave (Supabase → Authentication → Providers): "google", "facebook"
  ponudniki: ["google"],
  // e-pošta trgovine, ki dela razrez: predlagan prejemnik povpraševanja na plošči »Pohištvo«; prazno = uporabnik jo vpiše sam
  trgovina: "",
};
