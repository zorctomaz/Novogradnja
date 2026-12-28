# Plačilo, koda po e-mailu, prijava in moj projekt

## Kako deluje

1. **narocilo.html**: kupec izbere paket (39,99 €), zasaditev (20 €) ali iskalnik (10 €), vpiše e-mail in potrdi soglasji (pogoji, odpoved odstopu pri digitalni vsebini).
2. **Plačilo**: zaenkrat simulirano (`NACIN_PLACILA=simulacija`). S Stripom (`NACIN_PLACILA=stripe`) se odpre Stripe Checkout, plačilo pa potrdi `stripe-webhook`.
3. Po plačilu gre kupcu **en e-mail**: gumb »Odpri projekt«, ki ga prijavi (enkraten žeton Supabase Auth, velja eno uro), koda za prijavo na odprti strani in na dnu **koda projekta** `NG-XXXXX-XXXXX` za prijavo z drugim e-mailom. V bazi je shranjen le hash kode NG.
4. **moj.html**: prijava z **Googlom**, **Facebookom** ali **kodo po e-mailu** (Supabase Auth). Po plačilu je e-mail že izpolnjen in polje za kodo odprto. Nakup na potrjeni e-mail se odklene sam, nastane **projekt** v lasti kupca in odpre se vnos parcele. Kodo NG vnese le, kdor je kupil z drugim e-mailom.
5. V projektu ureja parcelo, objekt, sadovnjak in iskalnik (glede na kupljeno) ter želje z glasom ali besedilom. Vsaka shranjena sprememba gre v zgodovino in jo lahko razveljavi.
6. Funkcije, ki niso v naročilu, so zaklenjene. Stanje projekta (`prejeto` → `v_pripravi` → `pripravljeno`) nastavi izvajalec v Supabase.

Brez nastavljenega Supabasea (`js/nastavitve.js` prazen) stran deluje v **predstavitvenem načinu**. Vse se simulira v brskalniku, e-mail pa se pokaže v »testnem nabiralniku« na strani.

## Datoteke

| Datoteka | Vsebina |
|---|---|
| `narocilo.html`, `moj.html`, `pogoji.html`, `css/aplikacija.css` | strani |
| `js/nastavitve.js` | URL in javni (publishable) ključ Supabase |
| `js/zaledje.js` | vmesnik do strežnika ali predstavitveni način |
| `supabase/migrations/…sql` | tabele, pravila dostopa (RLS), `potrdi_placilo`, `aktiviraj_kodo` |
| `supabase/functions/naroci` | ustvari naročilo, cena vedno iz baze; s Stripom vrne Checkout URL |
| `supabase/functions/placaj-simulacija` | samo v simulaciji: označi plačano in pošlje kodo |
| `supabase/functions/stripe-webhook` | preveri Stripe podpis in znesek, pošlje kodo (idempotentno) |
| `supabase/functions/obvesti-konec` | e-mail lastniku in administratorju, ko je lokalna gradnja končana (kliče jo sprožilec v bazi) |
| `supabase/functions/poslji-kodo` | nova koda, če e-mail ni prišel (največ ena na 10 min) |
| `supabase/templates/prijava.html` | e-mail s kodo za prijavo |
| `.github/workflows/supabase.yml` | ob spremembi `supabase/` objavi bazo in funkcije |

Kratka pot (21. 12. 2026): na vseh straneh je v meniju gumb »Naročite · 39,99 €« in povezava »Prijava« (`js/meni.js` jo preimenuje v »Moj projekt«, ko je seja odprta). Po plačilu Stripe vrne na `narocilo.html?placano=1`, ta pa takoj na `moj.html?placano=1`. Po prijavi z istim e-mailom `aktiviraj_moje_nakupe()` (migracija `20261221150000_aktivacija_po_emailu.sql`) sama odklene plačana naročila na potrjeni e-mail; koda iz e-maila ostane rezerva.

Gumb v e-mailu in koda za prijavo sta isti zapis v Supabase Auth: raba enega porabi drugega, nova koda pa razveljavi oba. Zato stran po plačilu ne pošlje še svoje kode. Žeton je v naslovu za `#`, da ne pride v dnevnike, in nikoli v odgovoru funkcije. Če ga ni mogoče ustvariti, e-mail vseeno odide, gumb pa odpre prijavo.

Varnost: naročil in kod stranka ne more brati. Projekt bere in ureja le lastnik, in še to samo `naziv` in `nastavitve`, ne kupljenih funkcij ali stanja. Po 10 napačnih kodah v eni uri je vnos zaklenjen. Ceno vedno določi baza. Stripe dogodek se sprejme le s pravim podpisom (največ 5 min star) in ujemajočim zneskom.

Projekt brez naročila (»Nov projekt« za račune v `dovoljeni_generatorji`) nastane v bazi šele ob »Obdelaj«; do takrat je vnos samo osnutek v brskalniku. Plačan projekt nastane ob aktivaciji nakupa, nedokončan vnos pa se vanj ne zapiše.

Izbris projekta (»×« na strani Moj projekt, RPC `izbrisi_projekt`) sme le lastnik, med obdelavo ni mogoč. Zgodovina, obdelave in opravila se izbrišejo z njim, naročilo in račun ostaneta. Datoteke pobriše stran prek Storage API; kar ostane (`izbrisani_projekti.ocisceno is null`), pobriše ob naslednjem odprtju. Današnje obdelave izbrisanega projekta še štejejo v dnevno omejitev.

Administrator (tabela `public.administratorji`, samo v bazi) na strani Moj projekt vidi še »Projekti drugih uporabnikov« in jih odpre v konfiguratorju samo za ogled. Pravila zanj dovolijo le branje: urejanje, »Obdelaj«, »Posodobi« in nalaganje slik baza zavrne. Dodaš ga v Supabase → SQL Editor, ko se je račun vsaj enkrat prijavil: `insert into public.administratorji (uporabnik) select id from auth.users where email = 'ime@primer.si';`. Ker administrator bere vse vrstice, mora vsaka nova poizvedba za »moje« podatke v `js/zaledje.js` izrecno omejiti lastnika ali projekt.

## Nastavitev za produkcijo (enkrat, ≈ 1–2 uri)

### 1. Supabase
1. [supabase.com](https://supabase.com) → New project, regija **Central EU (Frankfurt)**. Shrani geslo baze.
2. Project Settings → API Keys: **Project URL** in **publishable key** vpiši v `js/nastavitve.js`. Oba sta javna.
3. Account → Access Tokens → nov žeton.
4. GitHub repo → Settings → Secrets and variables → Actions:
   - *Secrets*: `SUPABASE_ACCESS_TOKEN`, `SUPABASE_DB_PASSWORD`
   - *Variables*: `SUPABASE_PROJECT_REF` (del URL-ja pred `.supabase.co`), `NACIN_PLACILA=simulacija`, `NASLOV_STRANI=https://novogradnja.fotra.net`, `POSILJATELJ=Zgradimo <projekt@fotra.net>`
5. Actions → Supabase → Run workflow. Ustvari tabele in objavi funkcije.
6. Authentication → URL Configuration: Site URL `https://novogradnja.fotra.net`, Redirect URLs `https://novogradnja.fotra.net/moj.html`.
7. Brezplačni paket se po 7 dneh brez obiska ustavi. Za produkcijo je smiseln Pro (25 $/mesec).

### 2. E-mail prek Google Workspace (izbrano 16. 12. 2026)
1. Naslov pošiljatelja (npr. `projekt@fotra.net`): vklopljeno preverjanje v dveh korakih, v Admin konzoli dovoljena gesla za aplikacije.
2. [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords) → novo geslo za aplikacijo »novogradnja«.
3. GitHub → Variables: `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_UPORABNIK=<naslov>`, `POSILJATELJ=Zgradimo <naslov>`; Secrets: `SMTP_GESLO=<geslo za aplikacijo>` → znova poženi workflow.
4. Supabase → Authentication → Emails → SMTP Settings: host `smtp.gmail.com`, port `465`, user = naslov, geslo = isto geslo za aplikacijo, sender = naslov. Nato v Templates pri **Magic link or OTP** in **Confirm sign up** prilepi `supabase/templates/prijava.html`.
5. Omejitev Gmaila: ≈ 2.000 sporočil na dan. Vrata 587 so v Supabase funkcijah zaprta, zato 465 (TLS).

### 2b. E-mail (Resend, alternativa)
1. [resend.com](https://resend.com) → Domains → Add `fotra.net`. Pri ponudniku DNS dodaj prikazane zapise (SPF, DKIM in priporočeno DMARC) in počakaj na »Verified«.
2. API Keys → nov ključ → GitHub secret `RESEND_API_KEY` → znova poženi workflow.
3. Kode za prijavo pošilja Supabase Auth: Authentication → Emails → SMTP Settings: host `smtp.resend.com`, port `465`, user `resend`, geslo = isti API ključ, pošiljatelj `projekt@fotra.net`.
4. Authentication → Emails → Templates: pri **Magic Link** in **Confirm signup** prilepi vsebino `supabase/templates/prijava.html`. Zadeva: »Koda za prijavo: Zgradimo«.

### 3. Prijava z Googlom
1. [console.cloud.google.com](https://console.cloud.google.com) → nov projekt → APIs & Services → OAuth consent screen (External, ime aplikacije, logotip, povezava na `pogoji.html`).
2. Credentials → Create OAuth client ID → Web application. Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`.
3. Client ID in Secret vpiši v Supabase → Authentication → Sign In / Providers → Google.

### 4. Prijava s Facebookom
1. [developers.facebook.com](https://developers.facebook.com) → My Apps → Create App → »Authenticate and request data from users with Facebook Login«.
2. Facebook Login → Settings → Valid OAuth Redirect URIs: `https://<ref>.supabase.co/auth/v1/callback`. Dovoljenje `email`.
3. App ID in App Secret vpiši v Supabase → Providers → Facebook.
4. Za javno uporabo: politika zasebnosti (`pogoji.html#zasebnost`), preverjanje podjetja (Business Verification) in preklop v Live. Lahko traja nekaj dni.

### 5. Stripe (ko je odločeno)
1. [stripe.com](https://stripe.com) → račun za Slovenijo, podatki s.p., bančni račun.
2. Soglasje s pogoji kupec da na naši strani (narocilo.html), zato v Stripe URL pogojev ni obvezen.
3. Developers → API keys → Secret key → GitHub secret `STRIPE_SECRET_KEY`.
4. Developers → Webhooks → Add endpoint `https://<ref>.supabase.co/functions/v1/stripe-webhook`, dogodka `checkout.session.completed` in `checkout.session.async_payment_succeeded`. Signing secret → `STRIPE_WEBHOOK_SECRET`.
5. Variable `NACIN_PLACILA=stripe` → znova poženi workflow. Najprej preizkusi s testnimi ključi (`sk_test_…`).

### 6. Pred prodajo (pravno, davčno)
- Splošne pogoje in zasebnost v `pogoji.html` dopolni (naslov, matična in davčna, e-mail) in jih daj pregledati.
- **DDV**: podjetje ni zavezanec, zato so cene brez DDV, na strani, v e-mailu in na računu pa je navedba »DDV ni obračunan na podlagi 1. odstavka 94. člena ZDDV-1.«
- **Račun in davčno potrjevanje**: FURS plačilo s kartico šteje za gotovinsko, zato je verjetno potrebno davčno potrjevanje računov. Preveri pri računovodji, kako to velja za Stripe. Samodejna izdaja računa ob plačilu še ni narejena (naslednji korak, npr. s skillom za račune ali ponudnikom z davčno blagajno).

## Upravljanje
- **Naročila in kode**: Supabase → Table Editor → `narocila`, `aktivacijske_kode`. Napaka pošiljanja je v stolpcu `napaka_posiljanja`.
- **Stanje projekta**: `projekti.stanje` nastavi na `v_pripravi` ali `pripravljeno`. Kupec to vidi v »Moj projekt«.
- **Cene**: tabela `izdelki` (`cena_centi`). Cene na predstavitvenih straneh posodobi ročno.

## Lokalni razvoj
```
supabase start                      # Docker; e-maili v Mailpit na http://127.0.0.1:54324
supabase functions serve --env-file supabase/functions/.env
python3 -m http.server 8080         # stran na http://localhost:8080
```
`supabase/functions/.env` (ni v gitu): `MAILPIT_URL=http://supabase_inbucket_novogradnja:8025`, `NACIN_PLACILA=simulacija`, `NASLOV_STRANI=http://localhost:8080`. V `js/nastavitve.js` začasno vpiši `http://127.0.0.1:54321` in lokalni publishable ključ (`supabase status`).
