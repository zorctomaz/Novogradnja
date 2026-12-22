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

## Popravki iz 3D ogleda

Gumb »Popravki« v `ogled.html` (`js/popravki.js`) popravek (besedilo ali govor) takoj zapiše kot opravilo. Vhod vsebuje le
popravljeni del: `zgradi` ali `sadovnjak`, kopijo vhoda odprte verzije s popravkom na koncu `zelje` in ključem
`popravek: { osnova: "<id v obdelave>", popravki: ["…"] }`. Več popravkov pred gradnjo se združi v eno opravilo. Če že
čaka polna gradnja iste parcele, se popravek doda njenim željam. Nato poženete `/zgradi_web` kot običajno.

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
