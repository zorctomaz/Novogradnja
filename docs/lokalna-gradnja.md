# Lokalna gradnja (/zgradi_web)

Isti paket kot »Izdelaj celoten paket«, le da ga zgradi uporabnikov računalnik: PIS in GURS kliče z domačega naslova,
Claude pa teče prek Claude Code (`claude -p`), zato poraba gre v naročnino in ne na račun Claude API.

1. `moj.html` → »Pošlji lokalno« zapiše opravilo v tabelo `lokalna_opravila` (starejše čakajoče istega projekta nadomesti).
2. V Claude Code vpišite `/zgradi_web`. Skripta `lokalno/zgradi_web.py` vsakih 15 s
   preveri, ali je bil gumb kliknjen (čakanje ne porablja žetonov), prevzame opravilo in požene iste vrste kot
   strežnik (`streznik/app/vrste`: `opn`, nato hkrati `zgradi` in `sadovnjak`).
3. Vsak končan del naloži v vedro `rezultati` in vpiše kot novo vrstico v `obdelave`, zato je takoj med verzijami.
4. Na koncu izpiše porabo žetonov in »KONČANO«; stran isto pokaže pod gumboma. »Prikaži lokalno« odpre `ogled.html`.
   Nato Claude Code spet čaka na naslednji klik, dokler ga ne ustavite ali zaprete.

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
