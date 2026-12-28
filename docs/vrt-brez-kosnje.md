# Vrt brez košnje: rože, trave in pokrovne rastline

Dodatek h gozdnemu vrtu (nastavitev `vrt.cvetje`, koda `streznik/app/sadovnjak/cvetje.py`). Prostor med drevjem namesto trate zapolnijo
rastline, ki tla sklenejo. Razporedi jih koda, zato sprememba ne porabi žetonov.

## Pravila in od kod so

- **Osnova ≈ 70 %, rože ≈ 30 %.** Osnova so pokrovne rastline in trave, ki sklenejo tla (razmerje 60–70 % osnove:
  [matrix planting](https://www.outdoorplantcare.com/plants/matrix-planting-design)). Trave in nizke rastline so »zelena zastirka«
  ([Dane County](https://lwrd.danecounty.gov/documents/pdfs/Native-Gardening/Matrix-Planting.pdf)).
- **Mešanica nalog:** dušik (bela detelja, nokota), hranila (rman, gabez v gildah), hrana za opraševalce (dušica, kadulja)
  ([pokrovne rastline v gozdnem vrtu](https://growperma.com/blog/ground-cover-plants-for-food-forests-the-living-mulch-layer)).
- **Svetloba:** pod krošnjami in ob živi meji vrste za polsenco, v vrzelih vrste za sonce. Vrste so večinoma domače.
- **Zastirka ob sajenju**, dokler se rastline ne zarastejo; tla se sklenejo v 2 do 3 letih (isti vir). Prvi dve leti je treba pleti in zalivati.
- **En rez na leto, konec zime.** Suha stebla čez zimo ostanejo ([RHS](https://www.rhs.org.uk/garden-design/prairie-planting-creation-maintenance)).
- **Kosi se le** na poteh, ob hiši (3 m) in na igrišču (≈ 50 m²). Dušica in druge pokrovne rastline ne prenesejo stalne hoje
  ([dušica namesto trate](https://wildthymenorwich.co.uk/wild-thyme/creeping-thyme-lawn)).
- **Velika parcela:** največ 1400 rastlin, najbližjih hiši; ostalo je cvetoč travnik s košnjo 1–2× na leto in odstranjenim senom
  ([Kosimo, ko si opraševalci naberejo hrano](https://osilnica.si/wp-content/uploads/2022/11/Kosimo-ko-si-oprasevalci-naberejo-hrano.pdf)).

Razmik (1,05–1,5 m), odmiki, časi cvetenja, velikosti in cene so okvirne ocene. Ena rastlina v načrtu je krpa približno 1 m².

## V kodi

- `plan.json`: rastline s `k` = `flower`, `grass`, `cover`, z nagibom tal `n` in polmerom krpe `r`; `cvetje` (površine) in `igrisce`.
- Vrste so v `cenik.json` (polja `roze_*`, `trave_*`, `pokrovne_*`), oblike v `src/rastline.js`, letni časi in rast v `js/vrt-v-prizoru.js`.
- Gumb »Rože in trave« v 3D pogledu jih skrije ali pokaže, neodvisno od gumba »Gozdni vrt«. Na plošči »Vrt« jih izklopite za obdelavo.
