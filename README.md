# Zgradimo

Predstavitvena stran novogradnje z interaktivnima 3D modeloma (Three.js):

- `index.html` – pristajalna stran
- `model.html` – 3D zidanica na parceli 861, k.o. Korita (etaže, notranjost, prerez, sprehod)
- `sadovnjak.html` – 3D načrt gozdnega sadovnjaka na istem LiDAR terenu
- `narocilo.html`, `moj.html`, `pogoji.html` – naročilo s plačilom (zaenkrat simulirano), aktivacijska koda po e-mailu, prijava (Google, Facebook, e-mail koda) in nastavitve projekta; zaledje v `supabase/`, navodila v `docs/placila-prijava.md`
- `streznik/` – Python strežnik za obdelavo parcel (Cloud Run): opravila, prijava s Supabase žetonom, rezultati v projekt; navodila v `docs/streznik.md`; samodejni pogoji OPN za parcelo v `docs/opn.md`
- `src/` – `plan.py` (izračun zasaditve), `build.py`, `sadovnjak.src.html`
- Celoten paket: gumb »Izdelaj celoten paket« v `moj.html` zažene pogoje OPN, nato hkrati 3D model in gozdni vrt, in pokaže žetone in strošek (USD) po fazah. V `ogled.html` gumb »Pregled projekta« na desni strani na sredini odpre pas s stroški, parcelo, analizo OPN, objektom in vrtom (koda `js/pregled.js`).
- Verzije obdelav: seznam na vrhu `moj.html` (koda `js/verzije.js`) pokaže vse obdelave z št. parcele, opisom, datumoma in stroškom; klik odpre verzijo. Vsaka obdelava je svoja vrstica tabele `obdelave` s svojo mapo datotek, zato se verzije ne prepisujejo. Kartice projekta kažejo zadnje verzije za vpisano parcelo.
- Lokalna gradnja: »Pošlji lokalno« v `moj.html` zapiše opravilo v Supabase, ukaz `/zgradi_web` v Claude Code ga zgradi na vašem računalniku (naročnina namesto Claude API), »Prikaži lokalno« odpre rezultat; koda `lokalno/`, navodila `docs/lokalna-gradnja.md`.
- Izvoz projekta: gumb »Izvozi projekt« v `moj.html` (koda `js/izvoz.js`) zapakira parcelo, pogoje OPN, zasnovo objekta, slike 3D pogledov, gozdni vrt in rastline s cenami v en samostojen HTML s tiskalnim slogom (Natisni → Shrani kot PDF).
- Cenik rastlin: `streznik/app/sadovnjak/cenik.json` (okvirne cene na kos); seznam s cenami je v stranskem pasu gozdnega vrta in pod gumbom »Rastline in cene« v 3D modelu. Po spremembi cenika zaženi `python3 src/cenik.py`.

Objava: Settings → Pages → Deploy from a branch → `main` / root.

Viri: LiDAR DMR 1 m (ARSO), meja parcele (GURS), OPN Občine Trebnje. Idejna zasnova, ni projekt za gradbeno dovoljenje.
