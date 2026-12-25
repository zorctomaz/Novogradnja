# Znanje za aplikacijo »Zgradimo«

Namen: osnova za aplikacijo, ki bo dejansko izvajala vse funkcije s strani (pregled parcele, OPN, 3D, izkop, sadovnjak, iskalnik parcel, vodnik, pregledna plošča). Vir: učni program »Gradimo leseno hišo« (lekcije 1–3) in primer pregledne plošče za leseno hišo na bregu, december 2026. Zneski so ocene, roki in pogoji Eko sklada se spreminjajo: pred uporabo jih aplikacija preveri ali označi datum.

## 1. Model podatkov pregledne plošče

Projekt ima naslednje sklope (vsak je seznam zapisov):

- **napredek**: lekcije/koraki s stanjem (odprta, končana) in datumom.
- **opozorila**: `nujnost` (zdaj/IZ, projekt DGD/PZI, pred pogodbo), `opozorilo`, `zakaj`, `kaj narediti`. Generirajo se iz lastnosti parcele (glej §5).
- **odločitve**: `odločitev`, `rok` (IZ, DGD, PZI, pogodba, pred gradnjo, Po), `stanje` (odprto/odločeno), `opomba` (prihranek, tveganje, sklic na lekcijo).
- **stroški**: skupine z `nizko/srednje/visoko` (tisoč €, z DDV, brez parcele) + seznam prihrankov (`ukrep`, `prihranek`, `tveganje`, `kdaj`) + seznam »kje NE varčevati« + letni stroški bivanja.
- **odvisnosti sistemov**: matrika kombinacij z oceno ✅/⚠️/❌ in zahtevo za projekt.
- **vprašanja po naslovnikih**: arhitekt in projektanti, ponudniki/obrtniki, sosed/izvajalec spodnjega dela, nadzornik, občina in komunalno podjetje, Eko sklad, banka in zavarovalnica.
- **odprto za preverjanje (⚠️)**: `kaj`, `koga vprašati`, `vir`.

Kratice rokov: IZ = idejna zasnova, DGD = dokumentacija za gradbeno dovoljenje, PZI = projekt za izvedbo, PID = projekt izvedenih del, GD = gradbeno dovoljenje, UD = uporabno dovoljenje.

## 2. Etape in trajanja (ocena)

| Etapa | Vsebina | Trajanje |
|---|---|---|
| 1 Priprava | parcela, geodetski načrt, geomehanika, želje, zgornja meja proračuna | 1–2 mes. |
| 2 Projekt | IZP → DGD; odločitev sNES+ | 3–6 mes. |
| 3 Dovoljenje | mnenjedajalci, vloga na UE, komunalni prispevek (plača se pred GD), pravnomočnost | 3–6 mes. |
| 4 Priprava gradnje | ponudbe, izbira proizvajalca pred PZI, pogodbe, nadzornik, prijava začetka ≥ 8 dni prej + zakoličba | 2–4 mes. |
| 5 Gradnja | gradbišče, izkop/oporni zidovi, kanalizacija, plošča, tovarniška izdelava sten (4–8 tednov), montaža 2–5 dni, okna/fasada/kritina, instalacije, estrihi, zaključna dela, okolica | 6–10 mes. |
| 6 Zaključek | PID, uporabno dovoljenje, vpis v kataster, hišna številka, vselitev | 1–3 mes. |

Skupaj 1,5–2,5 leta. Čakalna doba pri proizvajalcu lesene hiše 6–12 mesecev.

Vloge: investitor, arhitekt (vodja projekta) + statik, strojni, elektro, gradbeni fizik, požarna študija; geodet; geomehanik; izvajalci (gradbinec, proizvajalec hiše, obrtniki); neodvisen nadzornik (pri GD obvezen); UE, občina, mnenjedajalci (elektro, vodovod/kanalizacija, upravljavec ceste, ZGS ob gozdu), gradbena inšpekcija.

## 3. Stroški (primer: lesena hiša ≈ 140 m² + garaža v bregu)

| Skupina | Nizko | Srednje | Visoko |
|---|---:|---:|---:|
| Hiša na ključ | 250 | 310 | 370 |
| Breg, temelji, garaža | 65 | 100 | 150 |
| Okolica | 25 | 35 | 50 |
| Projekti, geomehanik, elaborat, nadzornik | 24,5 | 35 | 55 |
| PV, baterija, kamin, klime | 16 | 28,5 | 45 |
| Priključki, MKČN, deževnica, komunalni prispevek | 14 | 25 | 45 |
| Kuhinja, pametna hiša, svetila | 10,5 | 22 | 46 |
| Zavarovanje gradnje, stroški kredita | 1,5 | 3,5 | 6 |
| Rezerva | 40 | 55 | 80 |
| **Skupaj** | ~446,5 | ~614 | ~847 |

Pravila za kalkulator:
- vsak m² več ≈ 1.800–2.600 €;
- rezerva 15 % do geomehanike in geodetskega načrta, nato 10 %; rezerva samo za presenečenja, nadgradnje na ločen seznam;
- strma parcela ≈ +25 % pri spodnjem delu; breg je največji razpon;
- DDV: dobava + vgradnja prek izvajalca 9,5 %, material sam 22 % (sam kupiti le pri ≥ 10 % popustu);
- banka: obrok ≤ 50 % dohodka (DSTI), kredit do ≈ 80 % vrednosti (LTV); lastna sredstva se porabijo prva, kredit se črpa po fazah;
- letni stroški bivanja ≈ 1.000–2.500 € + rezervni sklad 5–8 €/m² na leto.

Časovnica plačil: projekt 20–40 k€ → komunalni prispevek 5–20 k€ → avans (samo z bančno garancijo) → spodnji del 65–150 k€ → hiša po fazah 250–370 k€ → konec 40–90 k€.

Skriti stroški (pogosto niso v »na ključ«): izkop/zidovi/drenaža/plošča 40–90 k€, garaža v bregu 25–60 k€, okolica 25–50 k€, komunalni prispevek 5–20 k€, priključki 3–10 k€, MKČN 3–7 k€, nadzornik 6–15 k€, kuhinja in svetila 10–30 k€, spremembe med gradnjo, selitev in oprema.

Prihranki: Eko kredit 2 % namesto banke 3,5 % (~15,7 k€ na 100 k€/20 let), spodbuda sNES+ 12,6–23,8 k€, enostavna oblika 10–25 k€, manj velikih stekel 5–15 k€, standardne mere oken 2–5 k€, neogrevana garaža 5–15 k€, 3+ ponudbe po istem popisu 5–15 %, etapno (baterija, klime, pametna hiša) z vnaprej položenimi cevmi.

Kje NE varčevati: ovoj hiše (izolacija, parna zavora, inštalacijska ravnina), okna in vgradnja RAL, hidroizolacija in drenaža v bregu, statika in geomehanika s sondažami, nadzornik, TČ/rekuperacija/strojni projekt, kamin RLU s tlačnim stikalom, hidroizolacija kopalnic na lesu, mreže proti živalim, prazne cevi, ograje galerije, zavarovanja.

## 4. Eko sklad (stanje 11. 12. 2026, preveriti na ekosklad.si)

- sNES = zakonski minimum (PURES 2022); sNES+ = skoraj pasivna hiša.
- Pogoji sNES+ (poziv 87OB26; za 89OB26 ⚠️): QH ≤ 15 kWh/m²a (PHPP, klima Ljubljane), U stene/streha ≤ 0,15, tla/strop nad garažo ≤ 0,17, Uw ≤ 0,90 + vgradnja RAL, n50 ≤ 0,6, rekuperacija ≥ 80 %, PV (obvezna, ni upravičen strošek), električni grelci ≤ 10 %, podzemni zbiralnik deževnice ≥ 6 m³ z rabo.
- Kredit: do 100.000 €, 2 % fiksno, do 20 let; stroški 1,5 % (max 175 €), 45 €/leto, premija ~1,68 %; pri hiši na ključ prizna 50 % predračuna; izplačilo izvajalcu; rok 12 mesecev od podpisa.
- Nepovratna spodbuda (105SUB-sNESOB23): do 150 m², do 30 % stroškov; naravna izolacija + lesena okna 150/170 €/m² (QH ≤ 15/≤ 10), mineralna 110/130, stiropor 90/100.
- Vrstni red: IZ (odločitev) → DGD + PHPP → pravnomočno GD → vloga kredit + spodbuda hkrati → gradnja ≤ 12 mes. → test n50 → izplačilo. Test zrakotesnosti dvakrat (pred zaprtjem sten in na koncu).
- Izkaz energijskih lastnosti (del DGD) ≠ energetska izkaznica (ob prodaji/oddaji) ≠ elaborat PHPP.

## 5. Pravila za samodejna opozorila (iz lastnosti parcele)

| Pogoj | Opozorilo |
|---|---|
| radonsko območje (npr. Vrhnika) | protiradonska zaščita po TSG-1-007, meritev po vselitvi |
| naklon parcele velik | breg največji strošek, geomehanik s sondažami, hiša sledi terenu |
| garaža/kletna etaža v bregu | voda: bela/črna kad, drenaža, detajl terase nad garažo; garaža lahko 3. etaža → R 30 |
| ni javne kanalizacije | MKČN + ponikanje, preveriti vodovarstveno območje |
| ob gozdu | odmik (OPN, ZGS, pogosto 25 m), živali, padec drevesa, senca na PV |
| nadmorska višina ≥ ~500 m | snežna obtežba, snegobrani, vhod ne pod kapjo |
| PV na izpostavljenem mestu | ocena tveganja za strelovod (TSG-N-003) |
| dovoz ozek/strm | ogled dovoza za tovornjake do 13,6 m in avtodvigalo |
| vsaka stanovanjska stavba | prilagodljivost (GZ-1B): spalnica + kopalnica na vhodni etaži ali niša za dvigalo |
| kamin + rekuperacija | samo peč 2–5 kW neodvisna od zraka v prostoru, tlačno stikalo, napa na kroženje |

## 6. Odvisnosti sistemov (matrika)

✅ TČ zrak-voda + talno gretje · ⚠️ talno hlajenje (rosišče) · ⚠️ talno gretje + parket (tanek, lepljen) · ⚠️ mokri/suhi estrih na leseni etaži (statik) · ❌ rekuperacija + navaden kamin · ✅ kamin RLU + tlačno stikalo · ❌ kamin + napa na odvod · ❌ kamin 6–8 kW v varčni hiši · ✅ TČ + PV (+ baterija) · ⚠️ baterija v leseni hiši (LFP v betonu, SZPV 417) · ⚠️ PV + strelovod · ⚠️ TČ + polnilnica + indukcija (priključna moč) · ⚠️ rekuperacija + radon.

## 7. Učni program (33 lekcij, za vodnik v aplikaciji)

A Preden rišemo: 1 pot in vloge · 2 denar · 3 varčna hiša in Eko sklad · 4–5 tloris za življenje · 6 papirji.
B Parcela in spodnji del: 7 breg · 8 voda · 9 plošča, garaža, radon · 10 garaža/kamper · 11 priključki.
C Lesena hiša: 12 les · 13 stene in zrakotesnost · 14 streha · 15 požar in zavarovanja · 16 okna · 17 senčila · 18 fasada.
D Tehnika: 19 povezava sistemov · 20 rekuperacija · 21 kamin, hlajenje · 22 PV, baterija, polnilnica · 23 elektrika, pametna hiša · 24 zunaj in varnost · 25 kopalnice.
E Notranja dela: 26 tla · 27 stene, akustika · 28 stopnice, vrata, kuhinja · 29 zdravje in udobje.
F Pogodba in izvedba: 30 pogodba · 31 organizacija gradbišča · 32 nadzor in prevzem. G: 33 vselitev.

Oblika lekcije: primerjava iz poklica uporabnika, razlaga, »kaj to pomeni za vašo parcelo«, pasti, vprašanja po naslovnikih, odločitve z roki, kratek test, mini slovarček, viri z datumom. Zneski označeni z [ocena], nepreverjeno z ⚠️.

## 8. Prilagoditev za zidanico (vodnik na strani, 13. 12. 2026)

- Etape krajše (≈ 1–1,5 leta): lokacijska informacija → IZ/DGD → GD → izvajalec izkopa in prijava → izkop, zidana klet, lesena etaža → PID, kataster.
- Groba ocena (zidana klet + lesena etaža ≈ 77 m² neto, naklon 45 %): ≈ 150–300 k€, srednje ≈ 220 k€; skupine: objekt 125, izkop/oporni zidovi/drenaža 25, projekti in nadzor 11, elektrika/voda/odpadne vode 10, oprema kleti 10, dostop in okolica 10, komunalni prispevek 3, rezerva 15 %. Ni ponudba.
- Pogoji OPN (Trebnje, NPB 108. člen, velja tudi po SD OPN 8 iz 29. 4. 2026): vinograd/trajni nasad > 600 m² na K2 (> 3.000 m² na K1), ≤ 60 m², razmerje ≥ 1 : 1,25, dvokapnica 30–45°, sleme vzdolž daljše stranice, K+P+M (kolenčni zid 80 cm) ali K+M, odmik ≥ 2,5 m. Zidanica ni za stalno bivanje.
- Eko sklad sNES+ (kredit in spodbuda) je za stanovanjske stavbe, za zidanico praviloma ne; smiselna otočna PV in zbiralnik deževnice.
- Specifična opozorila: dostop strojev po ozki poti, voda v vkopani kleti, izkop iz 3D modela (hMod − hNat) kot vhod za stroškovnik.

## 9. Zahteva: konfiguracija z glasom (13. 12. 2026)

- Brez dolgega vprašalnika in brez pisanja: uporabnik da le številko parcele in kaj želi graditi, vse ostalo doda sproti z glasom (gumb mikrofon na telefonu, tablici, računalniku).
- Glasovni popravek → razčlenitev v spremembo parametrov modela (mere, lega vrat, kritina, naklon, oprema) → preverba skladnosti z OPN → posodobljen 3D, s kratko povratno informacijo (npr. »tloris 6 × 9 m, OPN še vedno izpolnjen«).
- Neomejeno število popravkov; zgodovina popravkov z razveljavitvijo.

## 10. Izvoz v programe za arhitekturo (zahteva)

Uporabnik zahteva, da aplikacija model izvozi v formate, ki jih uvozijo programi za arhitekturo. Model mora biti v merilu 1 : 1, v metrih in z osjo Z navzgor. Vsak element mora biti poimenovana skupina (stene, plošče, streha, okna, vrata, oprema), da ga projektant v svojem programu lahko izbere in ureja.

| Format | Programi | Stanje |
|---|---|---|
| .dae (COLLADA) s teksturami | SketchUp, Blender, 3ds Max | deluje v model.html (`window.__zidanicaExport`, zip) |
| .obj + .mtl | Revit, Rhino, Blender, Lumion | deluje (v istem zipu) |
| .glb / .gltf | Twinmotion, Enscape, splet, AR | deluje (v istem zipu); sadovnjak ga uporablja kot `zidanica.gltf.json` |
| .skp | SketchUp | ročno prek povezovalnika Trimble SketchUp; v aplikaciji samodejno |
| .dxf (tlorisi po etažah, sloji: stene, okna, vrata, prostori, kote, oprema) | AutoCAD, ArchiCAD, BricsCAD | skill autocadDXF; v aplikaciji iz istih podatkov o stenah kot 3D |
| .ifc (IFC4, IfcWall, IfcSlab, IfcRoof, IfcWindow, IfcDoor, IfcSpace) | ArchiCAD, Revit, Allplan | v pripravi (npr. web-ifc ali IfcOpenShell na strežniku) |

Pravila: izvoz vključi po izbiri teren okolice (60 × 60 m) in opremo; koordinate naj omogočajo umestitev v D96/TM (izhodišče zapisano v BERI.txt). Izvoz je del paketa; na strani je predstavljen v razdelku #izvoz.

## 11. Plačilo, koda in prijava (13. 12. 2026)

- Izdelki: paket 29,99 € (vse funkcije), zasaditev 20 € (parcela + sadovnjak), iskalnik 10 €. Enkratno, ne naročnina. Cene v tabeli `izdelki`.
- Tok: naročilo → plačilo (simulacija, kasneje Stripe Checkout + webhook) → en e-mail z gumbom, ki prijavi, in kodo za prijavo → projekt se odklene sam in odpre vnos parcele. Koda NG-XXXXX-XXXXX je le za prijavo z drugim e-mailom.
- Projekt hrani `nastavitve` (parcela, objekt, sadovnjak, iskalnik, želje z glasom) z zgodovino sprememb in razveljavitvijo. `stanje` (prejeto, v pripravi, pripravljeno) ureja izvajalec.
- Zaledje: Supabase (Postgres z RLS, Auth, Edge Functions). Podrobnosti in nastavitev: `docs/placila-prijava.md`.
- Odprto: samodejna izdaja računa in davčno potrjevanje (FURS), samodejna priprava podatkov parcele ob oddaji nastavitev.

## 12. Vodnik v aplikaciji (21. 12. 2026)

- `js/vodnik.js` (NGVodnik) sestavi vodnik za konkreten projekt: etape, groba ocena stroškov (€/m² neto po vrsti objekta, breg po naklonu, klet, projekti, priključki, okolica, rezerva 15 %), skriti stroški, Eko sklad (sNES+ samo za enodružinsko hišo), pasti (tudi iz neskladij OPN, naklona, kleti, nadmorske višine) in odločitve z roki.
- Prikaz: moj.html (kartica 3D modela, »Vodnik za gradnjo tega objekta«), ogled.html (gumb »Vodnik« ob »Pregled projekta«), izvoženi dokument (poglavje »Vodnik za gradnjo«, v PDF na novi strani). Cene na m² so ocene in jih osveži ob spremembi trga.
