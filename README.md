# Zgradimo

Predstavitvena stran novogradnje z interaktivnima 3D modeloma (Three.js):

- `index.html` – pristajalna stran
- `model.html` – 3D zidanica na parceli 861, k.o. Korita (etaže, notranjost, prerez, sprehod)
- `sadovnjak.html` – 3D načrt gozdnega sadovnjaka na istem LiDAR terenu
- `narocilo.html`, `moj.html`, `pogoji.html` – naročilo s plačilom (zaenkrat simulirano), aktivacijska koda po e-mailu, prijava (Google, Facebook, e-mail koda) in nastavitve projekta; zaledje v `supabase/`, navodila v `docs/placila-prijava.md`
- `streznik/` – Python strežnik za obdelavo parcel (Cloud Run): opravila, prijava s Supabase žetonom, rezultati v projekt; navodila v `docs/streznik.md`; samodejni pogoji OPN za parcelo v `docs/opn.md`
- `src/` – `plan.py` (izračun zasaditve), `build.py`, `sadovnjak.src.html`
- Konfigurator: `ogled.html` je 3D pogled projekta z orodji na vrhu (koda `js/orodja3d.js`): Projekt, Parcela, Objekt, Sadovnjak, Iskalnik, OPN, Moje zahteve (poslane želje in popravki po datumu, `js/zahteve.js`), Verzije, Izvoz, Pregled projekta in Vodnik; na levi strani pogleda je gumb »Posodobi« za popravke (`js/popravki.js`). Ob »Obdelaj« stran prebere namensko rabo parcele iz PIS (`js/namembnost.js`): samo vinogradniška ali kmetijska parcela pomeni zidanico, stavbno zemljišče enodružinsko hišo, proizvodno območje industrijski objekt. Izbrana vrsta in želje imajo prednost; če niso v skladu z namembnostjo, opozori pred gradnjo. `?projekt=<id>` pokaže zadnji model, brez modela je prostor prazen. Plošče so kartice iz `moj.html`, vdelane z `?vdelano=1` (atribut `data-pl` pove, na kateri plošči je del viden). Sama stran `moj.html` je le prijava, gumba »Odpri konfigurator« in »Nov projekt« ter seznam verzij izbranega projekta (pri več projektih je na vrhu izbirnik, naslov je »Moji projekti«). »Nov projekt« računu, ki je poimensko v `dovoljeni_generatorji`, ustvari prazen projekt (`ustvari_projekt`), druge pošlje na naročilo.
- Telefon (`js/telefon.js` v konfiguratorju, `js/model-telefon.js` v modelu): 3D pogled čez cel zaslon, orodja projekta v izvlečnem meniju zgoraj levo, »Posodobi« spodaj levo, kontrole modela v spodnjem listu z zavihki (gumb spodaj desno), opozorilo o odstranjeni stavbi za gumbom zgoraj. Velja za širino do 700 px in ležeče telefone; nova skupina `.grp` v vrstici `#bar` sama dobi svoj zavihek.
- Zum v 3D (`js/zum3d.js`): kolesce in razteg s prsti približujeta k točki pod kazalcem (vrt, teren ali objekt), dvoklik ali gumb »Približaj« na kartici rastline pripelje kamero do nje. Med sprehodom in v notranjosti ostane zum strani.
- Letni časi: gozdni vrt v 3D modelu (`js/vrt-v-prizoru.js`, tabela `FEN`) sledi obdobju, izbranemu pri »Sonce« (brstenje, cvetenje, plodovi, jesenske barve, goli listopadni pozimi, zimzelene ostanejo zelene). Datumi so okvirni za nižje lege.
- Rast po letih: drsnik »Rast vrta« ob »Sonce« (`js/vrt-v-prizoru.js`, tabela `RAST`) pokaže vrt ob sajenju ter v 1., 3., 5., 10., 20. in 30. letu; kartica izpiše okvirne višine in dobo do prvih plodov po vrstah. Vrednosti so okvirne ocene.
- Obdelava: gumb »Obdelaj« (v praznem prostoru konfiguratorja in na ploščah Parcela, Objekt, Sadovnjak) samodejno shrani vse, kar je vpisano ali izbrano, in pošlje pogoje OPN, 3D model in gozdni vrt v lokalno gradnjo. Gradnje prek strežnika in Claude API s strani ni več mogoče zagnati (odstranjeno 22. 12. 2026); `streznik/` ostaja, ker njegovo kodo uporablja `lokalno/`. Pregled projekta (`js/pregled.js`) pokaže stroške, parcelo, analizo OPN, objekt in vrt.
- Katastrska občina se izbere s seznama vseh 2698 k. o. (`js/katastrske-obcine.js`, podatki `js/katastrske-obcine-seznam.js`). Pri ponovljenih imenih je v oklepaju občina, v kateri k. o. leži. Seznam se osveži z `python src/katastrske_obcine.py` (vir GURS).
- Verzije obdelav: seznam na vrhu `moj.html` (koda `js/verzije.js`) pokaže vse obdelave z št. parcele, opisom, datumoma in stroškom; klik odpre verzijo. Vsaka obdelava je svoja vrstica tabele `obdelave` s svojo mapo datotek, zato se verzije ne prepisujejo. Kartice projekta kažejo zadnje verzije za vpisano parcelo.
- Lokalna gradnja: »Obdelaj« zapiše opravilo v Supabase, ukaz `/zgradi_web` v Claude Code ga zgradi na vašem računalniku (naročnina namesto Claude API), nov model se pokaže sam; koda `lokalno/`, navodila `docs/lokalna-gradnja.md`.
- Izvoz projekta: gumb »Izvozi projekt« v konfiguratorju (Izvoz) (koda `js/izvoz.js`) zapakira parcelo, pogoje OPN, zasnovo objekta, slike 3D pogledov, gozdni vrt in rastline s cenami v en samostojen HTML s tiskalnim slogom (Natisni → Shrani kot PDF).
- Cenik rastlin: `streznik/app/sadovnjak/cenik.json` (okvirne cene na kos); seznam s cenami je v stranskem pasu gozdnega vrta in pod gumbom »Rastline in cene« v 3D modelu. Po spremembi cenika zaženi `python3 src/cenik.py`.

Objava: Settings → Pages → Deploy from a branch → `main` / root.

Viri: LiDAR DMR 1 m (ARSO), meja parcele (GURS), OPN Občine Trebnje. Idejna zasnova, ni projekt za gradbeno dovoljenje.
