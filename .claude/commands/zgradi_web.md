---
description: Vsakih 10 sekund preveri, ali je prišel nov zahtevek, prevzame gradnje, poslane z gumbom »Obdelaj« na novogradnja.fotra.net, jih hkrati zgradi na tem računalniku in vrne na stran
argument-hint: "[največ hkratnih, 1-6]"
allowed-tools: Bash
---

# /zgradi_web

Čakaj na zahtevke (skripta vsakih 10 sekund preveri bazo), zgradi vse, kar pride (privzeto do 3 hkrati), in spet čakaj, dokler
uporabnik ne reče »ustavi«. Vse delo opravi skripta; sam ne piši 3D strani in ne beri njene kode,
da se žetoni ne porabljajo dvakrat. Uporabniku piši slovensko in kratko.

1. **Koda.** Mapa je `~/zgradimo`. Če je ni: `git clone https://github.com/zorctomaz/novogradnja.git ~/zgradimo`.
   Sicer: `git -C ~/zgradimo pull --ff-only` (če ne uspe, nadaljuj z obstoječo različico in to povej).
2. **Zagon** v ozadju (`run_in_background`, timeout 7200000), ker polna gradnja traja 15 do 30 minut, več opravil pa dlje:
   `python ~/zgradimo/lokalno/zgradi_web.py cakaj` (če `python` ni 3.12+, uporabi `py -3` ali `python3`).
   Če je uporabnik navedel število hkratnih, dodaj `--hkrati N`. Pri več kot 3 ga opozori, da se naročnina porablja hitreje.
   Skripta sama ugotovi, ali gre za novo parcelo (polna gradnja) ali popravek iste parcele (spremeni le zahtevano).
   Uporabniku v eni vrstici povej, da čakaš na zahtevke in da se ustavi z »ustavi«. Izpisa ne preverjaj sam in ne beri
   vmes, ker to porablja žetone; počakaj na obvestilo o koncu.
3. **Izhodna koda:**
   - `2` ali »POTREBEN KLJUČ«: zaženi `python ~/zgradimo/lokalno/zgradi_web.py kljuc` (v ozadju). Odpre se brskalnik
     z navodili, kjer uporabnik enkrat prilepi skrivni ključ Supabase. Ključa nikoli ne sprašuj v pogovoru in ne beri
     datoteke `~/.zgradimo/seja.json`. Po »KLJUČ SHRANJEN« ponovi korak 2.
   - `3`: v 80 minutah ni bilo zahtevka. Brez sporočila uporabniku nadaljuj s korakom 5.
   - `4`: čakanje je ustavljeno. Povej v eni vrstici in končaj.
   - `1`: povej, katero opravilo (parcela) in kateri del ni uspel in zakaj (iz izpisa). Uspešni deli so že na strani. Istega opravila ne ponavljaj sam.
   - `0`: končano.
4. **Zaključek** (kodi `0` in `1`). Naj se začne z »✅ GRADNJA KONČANA« (ali »❌ GRADNJA NI USPELA«), nato za vsako opravilo (vrstice z oznako `[n]`) parcela in v eni vrstici, ali je bila polna gradnja ali popravek
   (in kaj je popravljeno), tabela porabe žetonov po opravilih, delih in skupaj, kot jo izpiše skripta, pod njo poraba omejitve naročnine v odstotkih
   (vrstici »Okno 5 ur« in »Teden«: pred, po, poraba; če ju v izpisu ni, povej, da odstotkov ni bilo mogoče prebrati), in povezava https://novogradnja.fotra.net/moj.html z navodilom
   »odprite konfigurator, zadnji model se pokaže sam«.
   Dodaj izid preverbe načrta pred izdelavo in preverbe modela po njej (vrstice »Preverba« in »OPOZORILO«) in povezave do slik iz vrstice »Slike preverbe« (pri frčadi od zunaj in od znotraj).
   Če je v izpisu opozorilo, da so v modelu ostale napake ali da preverbe ni bilo, to povej v prvi vrstici; modela takrat ne označi za brezhibnega.
   Administrator in lastnik dobita e-mail sama od sebe (pošlje ga Supabase); tega ne delaj ti.
5. **Znova čakaj.** Če je zadnja vrstica izpisa `NADALJUJ: da`, takoj znova zaženi isti ukaz kot v koraku 2 (brez novega sporočila; novo kodo
   prevzame skripta sama). Pri `NADALJUJ: ne` ali če te vrstice ni, ne zaganjaj; povej razlog iz izpisa in končaj.
6. **Ustavitev.** Ko uporabnik reče »ustavi«, zaženi `python ~/zgradimo/lokalno/zgradi_web.py ustavi`; začete gradnje se dokončajo.
   Procesa v ozadju ne prekinjaj na silo.
