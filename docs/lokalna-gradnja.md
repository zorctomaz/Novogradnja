# Lokalna gradnja (/zgradi_web)

Isti paket kot »Izdelaj celoten paket«, le da ga zgradi uporabnikov računalnik: PIS in GURS kliče z domačega naslova,
Claude pa teče prek Claude Code (`claude -p`), zato poraba gre v naročnino in ne na račun Claude API.

1. `moj.html` → »Pošlji lokalno« zapiše opravilo v tabelo `lokalna_opravila` (starejše čakajoče istega projekta nadomesti).
2. V Claude Code vpišite `/zgradi_web`. Skripta `lokalno/zgradi_web.py` enkrat
   preveri bazo, prevzame zadnje čakajoče opravilo in požene iste vrste kot
   strežnik (`streznik/app/vrste`: `opn`, nato hkrati `zgradi` in `sadovnjak`).
3. Vsak končan del naloži v vedro `rezultati` in vpiše kot novo vrstico v `obdelave`, zato je takoj med verzijami.
4. Na koncu izpiše porabo žetonov in »KONČANO«; stran isto pokaže pod gumboma. »Prikaži lokalno« odpre `ogled.html`.
   Za naslednjo gradnjo ukaz pokličete znova. (Stikalo za kasneje: `zgradi_web.py cakaj` do 80 minut čaka na klik.)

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

Popravek določene različice: vhod vsebuje samo popravljeni del in v njem
`"popravek": {"osnova": "<id obdelave>", "popravki": ["besedilo", …]}`.

Oznake: izpis »popravek obstoječe gradnje«, `poraba.nacin` (`polna`, `popravek`, `brez_sprememb`),
`rezultat.stroski.popravek` in `rezultat.popravek` (osnova, spremembe).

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
`zapisi_lokalno`, `zakljuci_lokalno`) sme klicati samo skrivni ključ. Delavec prevzame zadnje opravilo ne glede na
račun. Če se računalnik 10 minut ne oglasi, sme opravilo prevzeti nov zagon.

Preizkus: `pip install -r streznik/requirements-dev.txt`, nato `python -m pytest lokalno/tests`.
