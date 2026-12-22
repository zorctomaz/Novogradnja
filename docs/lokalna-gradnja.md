# Lokalna gradnja (/zgradi_web)

Pogoje OPN, 3D model in gozdni vrt zgradi uporabnikov računalnik (gradnje prek strežnika na strani ni več): PIS in GURS kliče z domačega naslova,
Claude pa teče prek Claude Code (`claude -p`), zato poraba gre v naročnino in ne na račun Claude API.

1. Moj projekt → »Odpri konfigurator« → »Obdelaj« pokaže opozorilo (do 30 minut, ob koncu e-mail; `js/potrdi-obdelavo.js`) in po potrditvi zapiše opravilo v tabelo `lokalna_opravila` (starejše čakajoče za isto parcelo projekta nadomesti).
2. V Claude Code vpišite `/zgradi_web`. Skripta `lokalno/zgradi_web.py` enkrat
   prevzame vsa čakajoča opravila (glej »Več opravil hkrati«) in za vsako požene iste vrste kot
   strežnik (`streznik/app/vrste`: `opn`, nato hkrati `zgradi` in `sadovnjak`).
3. Vsak končan del naloži v vedro `rezultati` in vpiše kot novo vrstico v `obdelave`, zato je takoj med verzijami.
4. Na koncu izpiše porabo žetonov in »KONČANO«; stran isto pokaže pod gumboma. Nov model se v konfiguratorju pokaže sam.
   Za naslednjo gradnjo ukaz pokličete znova. (Stikalo za kasneje: `zgradi_web.py cakaj` do 80 minut čaka na klik.)

## E-mail ob koncu

Ko opravilo preide v `koncano` ali `napaka`, sprožilec `obvesti_konec` prek `pg_net` pokliče funkcijo
`obvesti-konec`, ta pa lastniku (e-mail njegovega računa) pošlje obvestilo s povezavo na verzijo. SMTP geslo je samo v
skrivnostih Supabase, delavec na računalniku za pošto ne ve. Vsako opravilo dobi največ eno sporočilo
(`lokalna_opravila.obvesceno`); neuspešno pošiljanje gradnje ne ustavi, napaka je v dnevniku funkcije.

## Popravek iste parcele

Nova parcela pomeni polno gradnjo. Če ima projekt za isto parcelo že končano različico, delavec (`lokalno/popravek.py`)
primerja vhod opravila z vhodom zadnje različice, za vsak del posebej:

- brez razlik: del se ne gradi, v rezultate se vpiše prejšnja različica (`prenesi_lokalno`), 0 žetonov;
- 3D model: Claude dobi prejšnji `model.html` iz vedra `rezultati` (brez terena) in seznam razlik (nove ali umaknjene
  želje, spremenjene mere …), vrne pa le zamenjave besedila, ne cele strani;
- gozdni vrt: Claude vrne le spremenjena polja izbora rastlin, razporeditev naredi koda;
- pogoji OPN: preverijo se znova iz predpomnilnika na računalniku.

Preden se bere cel 3D model, kratko vprašanje presodi, katerega dela se spremembe tičejo. Polna gradnja iste parcele:
potrditveno polje »Zgradi vse znova« (`"znova": true`) ali druga vrsta objekta. Če zamenjav dvakrat ni mogoče vnesti,
del javi napako in prejšnja različica ostane; polna gradnja se nikoli ne zažene sama.

Oznake: izpis »popravek obstoječe gradnje«, `poraba.nacin` (`polna`, `popravek`, `brez_sprememb`),
`rezultat.stroski.popravek` in `rezultat.popravek` (osnova, spremembe).

## Popravki iz 3D ogleda

Gumb »Posodobi« na levi strani v `ogled.html` (`js/popravki.js`) popravek (besedilo ali govor) takoj zapiše kot opravilo. Vhod vsebuje le
popravljeni del: `zgradi` ali `sadovnjak`, kopijo vhoda odprte verzije s popravkom na koncu `zelje` in ključem
`popravek: { osnova: "<id v obdelave>", popravki: ["…"] }`. Več popravkov pred gradnjo se združi v eno opravilo. Če že
čaka polna gradnja iste parcele, se popravek doda njenim željam. Nato poženete `/zgradi_web` kot običajno.

## Več opravil hkrati

En zagon zgradi vse, kar čaka: privzeto 3 opravila hkrati, ostala pridejo na vrsto, ko se mesto sprosti. Med gradnjo vsakih
15 sekund ujame tudi na novo poslana (prvih 80 minut). Drugo število: `zgradi_web.py --hkrati 5` ali spremenljivka
`ZGRADIMO_HKRATI` (1 do 6).

- **Poraba.** Ista meja velja za vse procese `claude -p` skupaj. Vsako opravilo porabi enako kot prej (polna gradnja okoli
  200.000 žetonov), a tri hkrati porabijo naročnino v tretjini časa. Ko Claude Code javi omejitev, delavec novih opravil
  ne prevzema več; čakajoča ostanejo v vrsti.
- **Ista parcela** se nikoli ne gradi dvakrat hkrati: `prevzemi_lokalno` jo preskoči, dokler prejšnje opravilo teče (tudi v
  drugem zagonu). Popravek, oddan med izdelavo prejšnjega popravka iste različice, se izvede na novi različici.
- **Nadomeščanje.** Novo opravilo nadomesti čakajoče istega projekta le, če gre za isto parcelo.
- **Ločeno po opravilu:** vrstice izpisa imajo oznako `[1]`, `[2]` …, dnevnik je v `~/.zgradimo/opravila/<datum>_<id>/dnevnik.txt`,
  poraba in napaka v svoji vrstici `lokalna_opravila`. Vsak klic Claude ima svojo začasno mapo. Napaka enega opravila drugih ne ustavi.
- Pogoje OPN bere le eno opravilo naenkrat, da naslednje v isti občini odlok dobi iz predpomnilnika.

## Aktivni projekti in zgodovina

`zgradi_web.py seznam` (`lokalno/seznam.py`) samo bere bazo in izpiše vrstico `SEZNAM {json}`. Namizna aplikacija »novogradnja«
iz nje napolni zavihka »Aktivni projekti« (čaka ali v delu, faze, dosedanja poraba) in »Zgodovina 3D projektov« (tudi starejše
gradnje prek strežnika). Ob spremembi polj popravite tudi aplikacijo.

## Prvič

- Potrebno: Claude Code (prijavljen), git, Python 3.12+. Knjižnice se namestijo same v `lokalno/.venv`.
- Ukaz: `.claude/commands/zgradi_web.md` kopirajte v `~/.claude/commands/`, da deluje v vsaki mapi. Kodo sam prenese v `~/zgradimo`.
- Ključ: ob prvem zagonu se odpre lokalna stran, kamor enkrat prilepite skrivni ključ Supabase
  (API Keys → Secret keys → nov ključ `lokalna_gradnja`). Shrani se v `~/.zgradimo/seja.json`.
  Izbris: `python ~/zgradimo/lokalno/zgradi_web.py izbrisi-kljuc`.

## Varnost

Skrivni ključ ima poln dostop do baze (obide RLS), zato ostane samo na tem računalniku: ne v git, ne v pogovor. Ker je
to svoj ključ, ga lahko v Supabase prekličete, ne da bi ustavili strežnik. Opravilo sme poslati le prijavljen račun s
seznama `dovoljeni_generatorji` (`poslji_lokalno`); funkcije delavca (`prevzemi_lokalno`, `napredek_lokalno`,
`zapisi_lokalno`, `prenesi_lokalno`, `zakljuci_lokalno`) sme klicati samo skrivni ključ. Delavec prevzame opravila ne glede na
račun. Če se računalnik 10 minut ne oglasi, sme opravilo prevzeti nov zagon.

Preizkus: `pip install -r streznik/requirements-dev.txt`, nato `python -m pytest lokalno/tests`.
