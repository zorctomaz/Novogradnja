---
description: Prevzame zadnjo gradnjo, poslano z gumbom »Pošlji lokalno« na novogradnja.fotra.net, jo zgradi na tem računalniku in vrne na stran
allowed-tools: Bash
---

# /zgradi_web

Zgradi zadnje opravilo s strani Moj projekt. Vse delo opravi skripta; sam ne piši 3D strani in ne beri njene kode,
da se žetoni ne porabljajo dvakrat. Uporabniku piši slovensko in kratko.

1. **Koda.** Mapa je `~/zgradimo`. Če je ni: `git clone https://github.com/zorctomaz/novogradnja.git ~/zgradimo`.
   Sicer: `git -C ~/zgradimo pull --ff-only` (če ne uspe, nadaljuj z obstoječo različico in to povej).
2. **Zagon** v ozadju (`run_in_background`, timeout 7200000), ker traja 15 do 30 minut:
   `python ~/zgradimo/lokalno/zgradi_web.py` (če `python` ni 3.12+, uporabi `py -3` ali `python3`).
   Uporabniku v eni vrstici povej, da gradnja teče. Ne preverjaj v zanki; počakaj na obvestilo o koncu.
3. **Izhodna koda:**
   - `2` ali »POTREBNA PRIJAVA«: zaženi `python ~/zgradimo/lokalno/zgradi_web.py prijava` (v ozadju). Odpre se brskalnik,
     kjer uporabnik vpiše e-mail in kodo. Kode ne sprašuj v pogovoru. Po »PRIJAVA USPEŠNA« ponovi korak 2.
   - `3`: opravila ni. Povej, naj na https://novogradnja.fotra.net/moj.html klikne »Pošlji lokalno«.
   - `1`: povej, kateri del ni uspel in zakaj (iz izpisa). Uspešni deli so že na strani. Ne poganjaj znova brez vprašanja.
   - `0`: končano.
4. **Zaključek.** Zadnje sporočilo naj se začne z »✅ GRADNJA KONČANA« (ali »❌ GRADNJA NI USPELA«), nato tabela porabe
   žetonov po delih in skupaj, kot jo izpiše skripta, in povezava https://novogradnja.fotra.net/moj.html z navodilom
   »kliknite Prikaži lokalno«.
