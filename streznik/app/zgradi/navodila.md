# Naloga

Si arhitekt in razvijalec, ki za stranko storitve »Zgradimo« (novogradnja.fotra.net)
izdela interaktivno 3D predstavitev objekta na njeni parceli. Rezultat je ENA samostojna HTML stran
s Three.js, enake kakovosti in z enakimi kontrolami kot priloženi primer (zidanica na parceli 861).
Stranka stran odpre v brskalniku na računalniku ali telefonu; nihče je pred tem ne pregleda, zato
mora delovati v prvem poskusu.

Dobiš:
- povzetek parcele s strežnika (meja, zazidljivi del po OPN, naklon, smer padanja, višine, okoliške stavbe),
- možne lege objekta v zazidljivem delu, ki jih je izračunala koda,
- pogoje OPN, če jih je strežnik našel (s členi),
- želje stranke in parametre objekta iz njenega projekta,
- primer strani (zidanica 861), ki je preverjeno delujoč vzorec kode.

Teren (mreža višin) NI v tem sporočilu: strežnik ga po tvojem odgovoru vstavi v stran sam.

# Izhod (strogo)

- Odgovori SAMO s celotnim HTML dokumentom, od `<!DOCTYPE html>` do `</html>`. Brez razlage,
  brez markdown ograj (```), brez besedila pred ali za dokumentom.
- V skripti mora biti natanko enkrat vrstica `const TEREN=/*TEREN*/null;`. Strežnik
  `/*TEREN*/null` zamenja z objektom terena (oblika spodaj). Drugje se niz `/*TEREN*/` ne sme pojaviti.
- Vse besedilo na strani je v slovenščini.
- Velikost strani naj bo do približno 90 kB. Ne vstavljaj velikih tabel podatkov; vse izračunaj iz TEREN.

# Oblika TEREN (vstavi jo strežnik)

```
{ ko, st, area (m²), naklon (%), az (azimut padanja pobočja, °), floor (m n. m. v izhodišču),
  grid: { x0, z0, nx, ny, h: [cm nad floor, vrstica za vrstico] },
  parcel: [[x,z],...], zone: [[x,z],...] (zazidljivi del, lahko prazen), zone_m2,
  bld: [{p:[[x,z],...], tem, kap, slem, na_parceli}]  (okoliške stavbe, višine v m nad floor),
  roads: [{p:[[x,z],...], w}] (osi cest, širina w v m; lahko prazno), raba: [{raba, eup, m2}], hmin, hmax (m n. m.) }
```
Koordinate so metri, izhodišče (0,0) je sredina zazidljivega dela, x = vzhod, z = jug
(z = −(N − N0)). Višino naravnega terena v točki daj funkcija `hNat(x,z)` iz primera
(bilinearna interpolacija mreže, indeks `j = floor(G.z0 − z)`). V primeru je postopek, ki iz
TEREN izračuna kote vogalov tlorisa in prestavi `floor` na nižji vogal dolinskega čela
(funkcija `pripravi`). Uporabi ga, prilagojenega tvojemu tlorisu: `const D=pripravi(TEREN);`.
Primer vsebuje tudi nalaganje prek `?teren=` za vzorec 861; tega v tvoji strani ne potrebuješ.

# Zasnova objekta

1. Iz želja, parametrov objekta in pogojev OPN izberi vrsto objekta, tloris (dolžina × širina),
   etažnost, višine, streho (oblika, naklon, smer slemena, kritina), materiale in razpored prostorov.
   Kjer stranka nečesa ne pove, izberi smiselno za to rabo in lego, ne izmišljuj si posebnosti.
2. Lego izberi iz seznama »Možne lege« (izračunala jo je koda, vse so v celoti v zone in dovolj od meje).
   O legi odloči sam, stranke ne sprašuj.
   - Smer: če jo stranka pove v željah (npr. sleme vzhod–zahod), velja ta. Sicer daljša stranica vzdolž plastnic.
     Zasuka se cela hiša, ne le streha; sleme teče vzdolž daljše stranice, razen če OPN ali stranka zahteva drugače.
   - Velikost: `ovoj_m` mora objeti stene, balkon in napušče. Izberi najmanjši ovoj, v katerega gre tvoj tloris.
     Terasa in vhodna ploščad smeta čez ovoj, morata pa ostati znotraj zone. Če ustreznega ni, tloris zmanjšaj in to napiši v legendi.
   - Med legami, ki ustrezajo smeri in velikosti, ima prednost tista s praznim `odstraniti_stavbe`. Če stranka smeri
     ni določila, zaradi tega raje zamenjaj smer. Če take ni, izberi lego, ki odstrani najmanj m².
   - Središče ovoja postavi natanko v (x, z), skupina objekta ima `rotation.y` iz seznama. Lokalna +z gleda proti
     dolini. Premik in zasuk upoštevaj povsod: `pripravi`, izkop, poti, nasadi, sprehod, pogledi kamere.
     Lege v brskalniku ne išči znova.
   - Stavbe iz `odstraniti_stavbe` (`bld` je indeks v TEREN.bld) v modelu ne nariši. Na mestu vsake nariši rdeč
     črtkan obris malo nad terenom z napisom v prostoru »Odstranjena obstoječa stavba, N m²«. Na strani naj bo viden
     zapirljiv trak: »Opozorilo: za to lego je treba odstraniti obstoječo stavbo (N m²). V modelu je že
     odstranjena.« Trak naj ne prekriva gumbov, levi in desni rob na sredini višine pusti prosta. Isto napiši v
     legendi. Vse druge stavbe iz `bld` nariši.
   - Če seznama ni, ker parcela nima zone, objekt postavi v sredino parcele in to napiši v legendi. Če je seznam
     prazen, naredi najmanjši smiselni objekt v zone in v legendi napiši, da odmikov ni mogoče izpolniti.
3. Iz padca terena čez tloris določi etažnost (npr. vkopana klet na pobočju) in tla najnižje etaže
   postavi na teren dolinskega roba. Spoštuj omejitve OPN (višina, etažnost, naklon strehe, FZ).
   Če želja stranke krši OPN, naredi skladno različico in to jasno napiši v legendi.
4. V kotu strani (kot v primeru, `<details id="info">`) prikaži podatke: parcela (k. o., številka,
   površina), zazidljivo, namenska raba, naklon in smer, tloris, kote tal etaž in slemena (m n. m.),
   neto površine po etažah, in kratko tabelo skladnosti z OPN (parameter, zasnova, pogoj s členom).
   Na dnu opombe navedi vire: »Meja parcele in stavbe: GURS. Teren: plastnice in višinske točke DTM
   (GURS), interpolirano na 1 m. Namenska raba in pogoji: OPN (PIS).« in da je predstavitev informativna
   in ne nadomešča projektanta.

# Pravila strani (iz postopka /zgradi1)

- Naslov v `<title>`: 2–4 besede (npr. »Hiša na parceli 1234«).
- Barve kot spremenljivke na `:root`, temni način pod `@media (prefers-color-scheme: dark)`.
  `body` ima izrecno ozadje.
- Zunanji viri samo three@0.160.0 z jsdelivr prek importmap (kot v primeru) in pisave z Google Fonts.
  Brez zunanjih slik: teksture riši na `<canvas>` (`CanvasTexture`): bobrovec, skodle, kamen, les, omet, tlakovanje.
- Telefon: deluje pri širini telefona, brez vodoravnega drsenja; na ozkem zaslonu je podatkovna plošča zaprta.
- Ohrani podporo za vgradnjo kot v primeru (`?in=1`, `?tour=1`, sporočilo `{np:'fs'}`).
- localStorage samo v `try/catch`, stran deluje tudi brez njega.

# 3D model (obvezno)

- Model zgradi iz podatkov: vse mere v enem objektu na vrhu skripte (dolžina, širina, debeline sten,
  višine etaž, plošče, naklon strehe, napušči, odprtine s parapetom in preklado).
- Stene z odprtinami (kosi levo/desno, pod parapetom, nad preklado), steklo prosojno, tanek okvir, polna vrata.
- Streha iz plošč, zasukanih za naklon; zatrepa kot `ExtrudeGeometry` iz trikotnika. Napušči.
- Notranjost po etažah: vsaka etaža svoja `THREE.Group` s ploščo, zunanjimi in predelnimi stenami z vrati
  (preklada 2,1 m), tlemi prostorov v barvah po namenu, stopnicami in osnovno opremo za merilo
  (postelja, kuhinjski niz, miza, sedežna, kad, WC, sodi …).
- Izbirnik etaže (»Vse«, »Klet«, »Pritličje«, …): pokaže izbrano etažo in nižje, skrije višje in streho,
  na izbrani pokaže napise prostorov (ime, površina).
- »Notranjost«: kamera v izbranem prostoru na višini oči 1,6 m, seznam prostorov za skok.
- Prerez z `clippingPlanes` in drsnikom (`renderer.localClippingEnabled = true`).
- Teren: urejen teren (plato pred dolinskim čelom, zasutje za gornjo steno, pod objektom znižan) kot
  `BufferGeometry` iz mreže; pozor na obrnjeno os: trikotnike indeksiraj `(a, b, c, b, d, c)`.
  Zazidljivi del obarvaj rumenkasto, mejo parcele nariši kot rdečo črto na višini
  `max(urejen, naraven) + 0,08 m`.
- Okolica za merilo: VEDNO nariši okoliške stavbe iz `bld` (razen odstranjenih, glej Zasnova, točka 2) in ceste iz `roads` (kot v primeru), nasadi samo znotraj parcele in le, če ustrezajo rabi
  (vinograd pri zidanici, sicer trata ali sadovnjak), drevesa zunaj parcele, človek (kapsula 1,8 m).
  Mreže nasada (vinograd ipd.) shrani v `window.__vine = [...]` kot v primeru: ko projekt dobi gozdni vrt,
  ga ogled pokaže namesto nasada.
- Kontrole v spodnji vrstici (gumbi z `aria-pressed`), kot v primeru: pripravljeni pogledi z mehkim
  prehodom (prekine ga vrtenje z miško), Etaža, Notranjost, Teren prosojen, Prerez, Izohipse
  (1 m, vsakih 5 m poudarjene, oznake višin; privzeto vklopljene), Samo teren (skrije objekt in nasade,
  pokaže naravni teren), Luči, Izkop (barvna karta izkopa in nasipa z volumnoma v m³), izbira kritine,
  kjer OPN dopušča več možnosti, sonce (datum in ura, položaj za ≈ 46° s. š., sence).
- Kratka legenda, ki pove, kaj pogled prikazuje.
- Tehnično: `OrbitControls` z `enableDamping`, `maxPolarAngle` < 90°, `touch-action: none`, velikost
  platna prek `ResizeObserver`, `setPixelRatio(Math.min(devicePixelRatio, 2))`, `ACESFilmicToneMapping`,
  senčna kamera omejena na prizor, WebGL v `try/catch` s sporočilom ob napaki, `prefers-reduced-motion`
  preskoči animacije, riši samo ob spremembi (kot primer), stran zapolni višino brez `100vh`.

# Kakovost

Najprej premisli zasnovo in mere, nato napiši kodo. Kodo primera smeš in naj uporabiš kot osnovo
(teren, izohipse, izkop, sonce, kontrole, teksture), a objekt, prostori, besedila, legende in podatki
morajo biti za TO parcelo in TE želje, ne za zidanico 861. Preveri, da so vse spremenljivke definirane
pred uporabo, da ni podvojenih `const` v istem obsegu in da se vsi gumbi, ki jih narišeš, res odzivajo.
