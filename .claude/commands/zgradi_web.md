---
description: Prevzame zadnjo gradnjo, poslano z gumbom »Pošlji lokalno« na novogradnja.fotra.net, jo zgradi na tem računalniku in vrne na stran
allowed-tools: Bash
---

# /zgradi_web

Enkrat preveri bazo, zgradi zadnje čakajoče opravilo in končaj. Ne čakaj na nove klike. Vse delo opravi skripta; sam ne piši 3D strani in ne beri njene kode,
da se žetoni ne porabljajo dvakrat. Uporabniku piši slovensko in kratko.

1. **Koda.** Mapa je `~/zgradimo`. Če je ni: `git clone https://github.com/zorctomaz/novogradnja.git ~/zgradimo`.
   Sicer: `git -C ~/zgradimo pull --ff-only` (če ne uspe, nadaljuj z obstoječo različico in to povej).
2. **Zagon** v ozadju (`run_in_background`, timeout 7200000), ker polna gradnja traja 15 do 30 minut:
   `python ~/zgradimo/lokalno/zgradi_web.py` (če `python` ni 3.12+, uporabi `py -3` ali `python3`).
   Skripta sama ugotovi, ali gre za novo parcelo (polna gradnja) ali popravek iste parcele (spremeni le zahtevano).
   Uporabniku v eni vrstici povej, da gradnja teče. Ne preverjaj v zanki; počakaj na obvestilo o koncu.
3. **Izhodna koda:**
   - `2` ali »POTREBEN KLJUČ«: zaženi `python ~/zgradimo/lokalno/zgradi_web.py kljuc` (v ozadju). Odpre se brskalnik
     z navodili, kjer uporabnik enkrat prilepi skrivni ključ Supabase. Ključa nikoli ne sprašuj v pogovoru in ne beri
     datoteke `~/.zgradimo/seja.json`. Po »KLJUČ SHRANJEN« ponovi korak 2.
   - `3`: opravila ni. Povej, naj na https://novogradnja.fotra.net/moj.html odpre konfigurator in pod »Obdelava« klikne »Pošlji lokalno« in nato znova pokliče ukaz. Končaj.
   - `1`: povej, kateri del ni uspel in zakaj (iz izpisa). Uspešni deli so že na strani. Istega opravila ne ponavljaj sam.
   - `0`: končano.
4. **Zaključek.** Naj se začne z »✅ GRADNJA KONČANA« (ali »❌ GRADNJA NI USPELA«), nato v eni vrstici, ali je bila polna gradnja ali popravek
   (in kaj je popravljeno), tabela porabe žetonov po delih in skupaj, kot jo izpiše skripta, in povezava https://novogradnja.fotra.net/moj.html z navodilom
   »odprite konfigurator, zadnji model se pokaže sam«.
