# Namestitev in povezava vsega skupaj (test → produkcija)

Postopek, po katerem je bilo 16. in 17. 12. 2026 povezano vse za novogradnja.fotra.net.
Ponovi ga za produkcijo ali za nov projekt. Pri vsakem koraku je navedeno, kaj se
razlikuje med **testom** in **produkcijo (live)**.

Pravilo: skrivnosti (gesla, ključi `sk_…`, `whsec_…`, `sb_secret_…`, žetoni) vpisuješ
**sam** v GitHub, Supabase ali Google Secret Manager. Nikoli v klepet in nikoli v repo.

Pregled, kje je kaj:

| Kaj | Kje živi | Kdo ga bere |
|---|---|---|
| Javne nastavitve (URL, publishable ključ) | `js/nastavitve.js` + GitHub **Variables** | brskalnik, workflow |
| Skrivnosti | GitHub **Secrets** → workflow jih prepiše v Supabase Edge Function secrets | strežniške funkcije |
| Geslo SMTP za prijavne e-maile | Supabase → Authentication → SMTP | Supabase Auth |
| Skrivni ključ Supabase za strežnik obdelave | Google Secret Manager `supabase-service-role-key` | Cloud Run |

GitHub ob urejanju Variables ali Secrets občasno zahteva potrditev identitete
(**Confirm access → Verify via email**). To potrdiš sam s kodo iz e-maila.

---

## 1. Supabase (baza, prijava, funkcije)

| | Test | Produkcija |
|---|---|---|
| Projekt | lahko isti kot produkcija | org FOTRA, regija **Frankfurt (eu-central-1)** |
| Načrt | Free | Free zadošča za začetek; Pro (25 $/mes) za varnostne kopije in brez pavze ob neaktivnosti |

1. [supabase.com/dashboard](https://supabase.com/dashboard) → New project. Geslo baze shrani zase.
2. **Project Settings → API Keys**: kopiraj Project URL in **publishable** ključ (`sb_publishable_…`).
   Uporabljamo samo nove ključe; legacy `anon`/`service_role` bodo ukinjeni v 2027.
3. `js/nastavitve.js`: vpiši `supabaseUrl` in `supabaseKljuc` (oba sta javna). Prazen = predstavitveni način.
4. **Authentication → URL Configuration**: Site URL `https://novogradnja.fotra.net`,
   Redirect URLs `https://novogradnja.fotra.net/moj.html` (+ `/skrbnik.html`, če obstaja).
5. **Account → Access Tokens** → nov žeton → GitHub secret `SUPABASE_ACCESS_TOKEN`.
6. GitHub secret `SUPABASE_DB_PASSWORD` = geslo baze.
7. GitHub variables: `SUPABASE_PROJECT_REF` (npr. `otgoolgshdbpsalqnnzc`), `SUPABASE_URL`,
   `SUPABASE_PUBLISHABLE_KEY`, `NASLOV_STRANI` = `https://novogradnja.fotra.net`.

## 2. E-pošta prek Google Workspace (novogradnja@fotra.net)

Enako za test in produkcijo.

1. Prijavi se kot novogradnja@fotra.net. **Najprej vklopi preverjanje v dveh korakih**:
   myaccount.google.com → Varnost → Preverjanje v dveh korakih. Brez tega stran
   »Gesla za aplikacije« javi *Nastavitev, ki jo iščete, ni na voljo za vaš račun*.
   (Če ni na voljo niti 2SV: admin.google.com → Varnost → Preverjanje pristnosti → dovoli uporabnikom.)
2. [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) → ime »Supabase« → Ustvari.
   Geslo (16 črk) **Google pokaže samo enkrat**: okno pusti odprto, dokler ga ne vpišeš na obe mesti.
   Če ga izgubiš, staro izbriši in ustvari novo.
3. GitHub secret `SMTP_GESLO` = to geslo (presledki niso pomembni).
4. GitHub variables: `SMTP_HOST` = `smtp.gmail.com`, `SMTP_UPORABNIK` = `novogradnja@fotra.net`,
   `POSILJATELJ` = `Od parcele do ključa <novogradnja@fotra.net>`. `SMTP_PORT` ni potreben (privzeto 465;
   Supabase blokira 25 in 587).
5. Supabase → **Authentication → Emails → SMTP Settings** → Enable custom SMTP:
   sender `novogradnja@fotra.net`, ime `Od parcele do ključa`, host `smtp.gmail.com`, port `465`,
   username `novogradnja@fotra.net`, password = isto geslo za aplikacijo.
6. Predloge prijavnih e-mailov (koda za prijavo) nastavi workflow sam prek Management API
   (`supabase/templates/prijava.html`), ročno urejanje ni potrebno.

Napaka »535 Username and Password not accepted« = napačno ali staro geslo v `SMTP_GESLO`.
Napako pošiljanja kode vidiš v Supabase → Table Editor → `aktivacijske_kode.napaka_posiljanja`.

## 3. Stripe (plačilo s kartico)

| | Test (Sandbox) | Produkcija (Live) |
|---|---|---|
| Ključ | `sk_test_…` | `sk_live_…` |
| Webhook | ustvarjen v Sandboxu | **nov** webhook v Live načinu, svoj `whsec_…` |
| Kartice | testne (4242 4242 4242 4242, poljuben datum v prihodnosti in CVC) | prave |
| Pogoj | takoj | aktiviran račun: podatki s.p., TRR, identiteta, telefon |

1. [dashboard.stripe.com/register](https://dashboard.stripe.com/register), država **Slovenija**.
2. Produkcija: **Switch to live account** → izpolni podatke s.p. (normirani s.p., ni zavezanec za DDV),
   bančni račun za izplačila, preverjanje telefona. Šele po tem dobiš live ključe.
3. **Developers → API keys** → Secret key → GitHub secret `STRIPE_SECRET_KEY`
   (za produkcijo ga zamenjaš z `sk_live_…`).
4. **Developers → Webhooks → Add destination**:
   - Events: `checkout.session.completed` in `checkout.session.async_payment_succeeded` → Continue
   - Destination type: kartica **Webhook endpoint** → Continue
   - Endpoint URL: `https://<ref>.supabase.co/functions/v1/stripe-webhook`
   - Odpri webhook → Signing secret → GitHub secret `STRIPE_WEBHOOK_SECRET`.
5. GitHub variable `NACIN_PLACILA` = `stripe` (`simulacija` za preizkus brez Stripe).
6. Soglasje s pogoji in odstopom kupec potrdi na naši strani (`narocilo.html`), zato
   Checkout ne zahteva URL pogojev v Stripe. Po aktivaciji ga lahko vseeno vpišeš v
   Settings → Business details (`https://novogradnja.fotra.net/pogoji.html`).

Provizija (EU kartice) ≈ 1,5 % + 0,25 € na plačilo, brez mesečne naročnine.

## 4. Objava (workflow »Supabase«)

`.github/workflows/supabase.yml` se zažene ob pushu na `main` (mapa `supabase/`) ali ročno
(Actions → Supabase → Run workflow). Naredi:

1. `supabase link` in `db push` (migracije),
2. prepiše vse neprazne variables/secrets v Supabase Edge Function secrets,
3. objavi funkcije (`naroci`, `placaj-simulacija`, `poslji-kodo`, `stripe-webhook`),
4. nastavi predloge prijavnih e-mailov.

**Po vsaki spremembi Variables ali Secrets workflow zaženi znova**, sicer funkcije ne vidijo novih vrednosti.

## 5. Preizkus

1. narocilo.html → izberi izdelek, e-mail, obe soglasji → **Na plačilo** → odpre se checkout.stripe.com.
2. Test: kartica 4242 4242 4242 4242. Live: pravo plačilo najmanjšega izdelka (10 €), nato vračilo v Stripe.
3. Na e-mail pride »Vaša koda za projekt: NG-…«.
4. moj.html → prijava (koda po e-mailu) → vnesi kodo NG-… → odpre se projekt.
5. Stripe → Webhooks → dogodek mora imeti status **200**.

## 6. Strežnik za obdelavo parcel (Google Cloud Run)

Podrobno v `docs/streznik.md` (veja PR 8). Na kratko:

1. GCP projekt (organizacija fotra.net), plačilni račun in proračunsko opozorilo (5 €).
2. V Cloud Shell poženi `streznik/gcp-nastavitev.sh`; skrivni ključ Supabase (`sb_secret_…`)
   prilepiš sam, shrani se v Secret Manager kot `supabase-service-role-key`.
3. GitHub secret `GCP_SA_KEY` (ali Workload Identity Federation, če organizacija prepoveduje ključe),
   vars `GCP_PROJEKT`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; objava z workflowom »Strežnik«.

## 7. Prijava z Googlom (narejeno 17. 12. 2026)

Enako za test in produkcijo (isti odjemalec).

1. [Google Auth Platform](https://console.cloud.google.com/auth/overview?project=novogradnja-517614) → Get started:
   App name `Od parcele do ključa`, support e-mail (ponudi le tvoj naslov), Audience **External**, kontakt.
2. **Branding**: Authorized domains samo `fotra.net` (`supabase.co` Google zavrne, ni potreben);
   home page, privacy in terms URL strani.
3. **Audience → Publish app** (sicer se prijavijo le testni uporabniki).
4. **Clients → Create client** → Web application: origin `https://novogradnja.fotra.net`,
   redirect URI `https://<ref>.supabase.co/auth/v1/callback`.
5. Supabase → Authentication → Sign In / Providers → **Google**: vklopi, Client ID + Client secret, Save.
6. `js/nastavitve.js`: `ponudniki: ["google"]` (gumbi za nevklopljene ponudnike so skriti).

## 8. Prijava s Facebookom (še ni narejeno)

1. [developers.facebook.com/apps](https://developers.facebook.com/apps) → Create app, use case
   *Authenticate and request data from users with Facebook Login*, dovoljenje `email`.
2. Facebook Login → Settings → Valid OAuth Redirect URIs: `https://<ref>.supabase.co/auth/v1/callback`.
3. App settings → Basic: App domains `fotra.net`, Privacy in Terms URL, kategorija; App ID in App secret.
4. Za javno uporabo aplikacijo preklopi v **Live** (zahteva Privacy URL in morda preverjanje podjetja).
5. Supabase → Providers → **Facebook**: App ID + secret, Save.
6. `js/nastavitve.js`: `ponudniki: ["google", "facebook"]`.

## 9. Pred prodajo (produkcija)

- `pogoji.html`: dopolni naslov, matično in davčno številko, kontakt.
- Račun za vsako plačilo in **davčno potrjevanje (FURS)**: plačilo s kartico šteje za gotovinsko; preveri z računovodjo.
- **Prijava s Facebookom: še ni narejeno** (odloženo 17. 12. 2026), koraki v razdelku 8.
