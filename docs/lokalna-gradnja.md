# Lokalna gradnja (/zgradi_web)

Isti paket kot »Izdelaj celoten paket«, le da ga zgradi uporabnikov računalnik: PIS in GURS kliče z domačega naslova,
Claude pa teče prek Claude Code (`claude -p`), zato poraba gre v naročnino in ne na račun Claude API.

1. `moj.html` → »Pošlji lokalno« zapiše opravilo v tabelo `lokalna_opravila` (starejše čakajoče istega projekta nadomesti).
2. V Claude Code vpišite `/zgradi_web`. Skripta `lokalno/zgradi_web.py` prevzame zadnje opravilo in požene iste vrste kot
   strežnik (`streznik/app/vrste`: `opn`, nato hkrati `zgradi` in `sadovnjak`).
3. Vsak končan del naloži v vedro `rezultati` in vpiše kot novo vrstico v `obdelave`, zato je takoj med verzijami.
4. Na koncu izpiše porabo žetonov in »KONČANO«; stran isto pokaže pod gumboma. »Prikaži lokalno« odpre `ogled.html`.

## Prvič

- Potrebno: Claude Code (prijavljen), git, Python 3.12+. Knjižnice se namestijo same v `lokalno/.venv`.
- Ukaz: `.claude/commands/zgradi_web.md` kopirajte v `~/.claude/commands/`, da deluje v vsaki mapi. Kodo sam prenese v `~/zgradimo`.
- Prijava: ob prvem zagonu se odpre lokalna stran, kamor vpišete e-mail računa in kodo iz e-pošte.
  V `~/.zgradimo/seja.json` ostane le osvežilni žeton te prijave; skrivnega ključa Supabase na računalniku ni.
  Odjava: `python ~/zgradimo/lokalno/zgradi_web.py odjava`.

## Varnost

Vse funkcije (`poslji_lokalno`, `prevzemi_lokalno`, `napredek_lokalno`, `zapisi_lokalno`, `zakljuci_lokalno`) zahtevajo
prijavo; pošiljanje, prevzem, zapis in nalaganje pa tudi račun s seznama `dovoljeni_generatorji`. Datoteke je mogoče le
dodajati, in to samo v projekt z lokalnim opravilom v teku. Če se računalnik 10 minut ne oglasi, sme opravilo prevzeti
nov zagon.

Preizkus: `pip install -r streznik/requirements-dev.txt`, nato `python -m pytest lokalno/tests`.
