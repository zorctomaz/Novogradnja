# Lokalna gradnja (/zgradi_web)

Pogoje OPN, 3D model in gozdni vrt zgradi uporabnikov računalnik (gradnje prek strežnika na strani ni več): PIS in GURS kliče z domačega naslova,
Claude pa teče prek Claude Code (`claude -p --model claude-sonnet-5-6`; privzeti modeli so v `streznik/app/nastavitve.py`), zato poraba gre v naročnino in ne na račun Claude API.

1. Moj projekt → »Odpri konfigurator« → »Obdelaj« pokaže opozorilo (do 30 minut, ob koncu e-mail; `js/potrdi-obdelavo.js`) in po potrditvi zapiše opravilo v tabelo `lokalna_opravila` (starejše čakajoče za isto parcelo projekta nadomesti).
2. V Claude Code vpišite `/zgradi_web`. Skripta `lokalno/zgradi_web.py cakaj` vsakih 10 sekund
   preveri bazo, prevzame vsa čakajoča opravila (glej »Več opravil hkrati«) in za vsako požene iste vrste kot
   strežnik (`streznik/app/vrste`: `opn`, nato hkrati `zgradi` in `sadovnjak`).
3. Vsak končan del naloži v vedro `rezultati` in vpiše kot novo vrstico v `obdelave`, zato je takoj med verzijami.
4. Na koncu izpiše porabo žetonov in »KONČANO«; stran pod gumboma pokaže le stanje, porabe ne prikazuje. Nov model se v konfiguratorju pokaže sam.
   Nato ukaz spet čaka na naslednji klik (glej »Čakanje na zahtevke«).

## Čakanje na zahtevke

Bazo preverja skripta brez Claude, zato čakanje ne porablja žetonov. Claude se oglasi le, ko so vsa opravila končana (povzetek)
ali ko po 80 minutah brez opravila skripto zažene znova, ker sme ukaz v ozadju teči največ 2 uri. Ali naj jo zažene, pove
zadnja vrstica izpisa `NADALJUJ: da/ne`; »ne« je po ustavitvi, omejitvi naročnine ali če konca opravila ni bilo mogoče zapisati.

Ustavitev: v Claude Code napišite »ustavi« ali kjerkoli zaženite `python ~/zgradimo/lokalno/zgradi_web.py ustavi` (začete gradnje
se dokončajo); če skripto poganjate sami v terminalu, med čakanjem tudi Ctrl+C. Čaka le, dokler je Claude Code odprt in računalnik
buden; zahtevki sicer ostanejo v vrsti. Enkratno preverjanje brez čakanja: `zgradi_web.py` brez ukaza (tako dela gumb v aplikaciji).

## Poraba omejitve naročnine v odstotkih

Pred vsakim opravilom in po njem skripta (`lokalno/omejitev.py`) prebere `claude -p "/usage"`. Ukaz se izvede brez modela, traja
okoli sekunde in ne porabi žetonov. Izpis: `Okno 5 ur: Pred: 11 % / Po: 19 % (poraba 8 %)` in enako `Teden`; pri več opravilih še
vrstici `SKUPAJ …` za cel zagon. Isto je v `poraba.omejitev`, v e-mailu administratorju in v aplikaciji »novogradnja«.

Claude Code izpiše cela števila za ves račun, zato je razlika natančna na približno 1 % in vsebuje tudi drugo delo s Claude v
istem času. Pri hkratnih opravilih se odstotki po opravilih prekrivajo (`hkrati`); pravi seštevek je v vrsticah `SKUPAJ`. Če se
okno vmes ponastavi, poraba ni znana. Če Claude Code izpis spremeni ali se ne odzove, gradnja teče naprej brez odstotkov.
V Git Bash na Windows ročni klic potrebuje `MSYS_NO_PATHCONV=1`, sicer »/usage« postane pot in vprašanje dobi model.

## E-mail ob koncu

Ko opravilo preide v `koncano` ali `napaka`, sprožilec `obvesti_konec` prek `pg_net` pokliče funkcijo
`obvesti-konec`, ta pa lastniku (e-mail njegovega računa) pošlje obvestilo s povezavo na verzijo. SMTP geslo je samo v
skrivnostih Supabase, delavec na računalniku za pošto ne ve. Vsako opravilo dobi največ eno sporočilo
(`lokalna_opravila.obvesceno`). Ista funkcija pošlje še sporočilo administratorju na `novogradnja@fotra.net` (drug naslov: skrivnost
`ADMIN_EPOSTA`): stanje, parcela, projekt, uporabnik, vrsta, trajanje, žetoni, povezava in morebitna napaka; svojo oznako ima v
`obvesceno_admin`. Neuspešno pošiljanje gradnje ne ustavi, napaka je v dnevniku funkcije.

## Popravek iste parcele

Nova parcela pomeni polno gradnjo. Če ima projekt za isto parcelo že končano različico, delavec (`lokalno/popravek.py`)
primerja vhod opravila z vhodom zadnje različice, za vsak del posebej:

- brez razlik: del se ne gradi, v rezultate se vpiše prejšnja različica (`prenesi_lokalno`), 0 žetonov;
- 3D model: Claude dobi prejšnji `model.html` iz vedra `rezultati` (brez terena) in seznam razlik (nove ali umaknjene
  želje, spremenjene mere …), vrne pa le zamenjave besedila, ne cele strani;
- gozdni vrt: Claude vrne le spremenjena polja izbora rastlin, razporeditev naredi koda;
- pogoji OPN: preverijo se znova iz predpomnilnika na računalniku.

Popravek zamenja le posamezne dele obstoječe hiše, zato opisa nove zasnove ne more uresničiti (28. 12. 2026: opis s 3.713 znaki je
spremenil le dva napisa). Zato:

- okno »Posodobi« ima izbiro »Zasnuj hišo na novo«, ki se pri opisu nad 500 znakov vklopi sama (`DOLG_OPIS` v `js/popravki.js`). Pošlje samo
  `zgradi` z vsemi željami, novim opisom in `"znova": true`; pogoji OPN in vrt se prenesejo. Šteje med nove obdelave dnevne omejitve;
- Claude ob popravku 3D modela napiše še vrstice `IZVEDENO:` in `NI IZVEDENO:`. Zapisane so v `poraba.porocilo` in `rezultat.popravek`, stranka jih vidi v
  oknu »Posodobi« in v »Moje zahteve«. Pri `BREZ SPREMEMB` stran pove, da je model ostal nespremenjen.

Preden se bere cel 3D model, kratko vprašanje presodi, katerega dela se spremembe tičejo. Polna gradnja iste parcele:
potrditveno polje »Zgradi vse znova« ali »Zasnuj hišo na novo« (`"znova": true`), druga vrsta objekta ali nova slika primera. Če zamenjav dvakrat ni mogoče vnesti,
del javi napako in prejšnja različica ostane; polna gradnja se nikoli ne zažene sama.

Oznake: izpis »popravek obstoječe gradnje«, `poraba.nacin` (`polna`, `popravek`, `brez_sprememb`),
`rezultat.stroski.popravek` in `rezultat.popravek` (osnova, spremembe).

## Raznolike oblike in slika primera

Do 23. 12. 2026 so bili modeli podobni, ker je Claude dobil en sam primer (zidanica 861) z dvokapnico in navodilo, naj si ne
izmišljuje posebnosti; povezav in slik ni videl. Zdaj velja:

- `app/zgradi/zasnove.json`: katalog smeri zasnove, štiri naključne na polno gradnjo (izvor: `docs/primeri-novogradenj.md`).
- `app/zgradi/gradniki.js`: preizkušeni gradniki (strehe, zasteklen zatrep, kotno okno, lamele, ravnine in oporni zidovi). V
  `primer.html` jih vstavi `streznik/orodja/primer_zgradi.py`; po spremembi ga poženite znova.
- Slika primera: »Naloži sliko primera« pri »Vaše želje« (do 3). Shrani se v zasebno vedro `vzori`, pot gre v `zgradi.vzori`,
  delavec jo prenese in da Claude skupaj z nalogo. Nova slika pomeni polno gradnjo, umaknjena ne spremeni ničesar.
- Povezav gradnja ne odpira; konfigurator na to opozori.
- Na pobočju (padec čez tloris nad 0,8 m ali naklon nad 10 %) gradnja ob objektu izravna teraso z izkopom, nasipom ali opornim zidom.

## Preverba logike pred izdelavo modela

Od 28. 12. 2026 (želja: pred vsako izdelavo preveriti, ali je objekt zgrajen logično) polna gradnja poteka v dveh korakih, `app/zgradi/nacrt.py`:

1. Claude napiše le načrt s številkami: lega, etaže, prostori, vrata, okna, stopnice, stebri, terase, streha.
2. Koda ga preveri: vsak prostor je dosegljiv od vhoda in ne le skozi spalnico ali kopalnico, vrata in okna so na pravih stenah, bivalni prostori imajo okno, mere
   prostorov in stopnic so uporabne, zgornja etaža ne visi, zunanja vrata ne vodijo v prazno, streha se računsko ujema, garaža je le tam, kamor pride avto, hiša ni
   vkopana in ne lebdi, tloris ostane v ovoju lege, naklon strehe in površina sta po OPN.
3. Napake gredo v popravek načrta (največ dvakrat). 3D stran se piše šele nato in načrt prevzame. Če napaka ostane, obvelja načrt z najmanj napakami, izpis pa opozori.

Načrt je v strani v `<script id="nacrt">`. Ob popravku ga Claude spremeni skupaj z modelom; če bi popravek vnesel logično napako, se enkrat ponovi, nato se odda z opozorilom.
Modeli izpred te spremembe načrta nimajo, zanje velja le preverba po gradnji; načrt dobijo s polno gradnjo. Enako dela gradnja na strežniku.
Izid je v `rezultat.nacrt` (`narejen`, `napake`, `manjka` = prostori iz načrta, ki jih v kodi modela ni).

## Preverba modela po gradnji

Popravek z 25. 12. 2026 je frčado (parcela 3061) naredil kot škatlo na zaprti strehi, polna gradnja pa steber brez podpore (720/1): pravila in
gradnika za to ni bilo, modela pa po gradnji ni nihče pogledal. Zdaj velja:

- Gradniki `frcada` (odprtina v strehi, čelo, ličnici, streha, obloga, obroba, žleb), `izreziStreho` in `steber` v `gradniki.js`. Starejša
  stran jih ob popravku konstrukcije dobi samodejno (`zgradi.dodaj_gradnike`).
- `lokalno/preverba.py` vsak nov ali popravljen model odpre v Chromu ali Edgeu brez okna, `preverba.js` pa javi: okno na zaprti strehi, frčado
  brez prostora ali z oknom na napačni višini, steber ali del v zraku, previs nad 2,4 m od podpore in stran, ki se ne zažene.
- **Dostop z avtom** (28. 12. 2026: garaža na nedostopnem terenu). Vzrok: gradnja ni dobila lege cest, poti do garaže ni nihče preveril. Zdaj
  `app/zgradi/dostop.py` pred gradnjo poišče pot od ceste (GURS) do vsake možne lege: širina 3 m, naklon do 15 %, zavoji za osebni avto, škarpa do
  1,5 m, brez stavb na poti. Prednost ima lega, do katere avto pride; sicer ločena garaža ob dovozu; sicer garaže ni, legenda pove razlog. Če GURS
  ceste ob parceli ne pozna, garaže ni, razen če stranka v željah sama opiše dostop. Gradniki: `pripraviDovoz`, `poDovozu`, `narisiDovoz`, `garaznaVrata`.
- `preverba.js` zato javi tudi: garažo brez dovoza, prestrm dovoz, preoster zavoj, oviro, neurejen teren, vrata garaže na napačni višini ali preplitvo garažo,
  ter zunanja vrata, ki se odpirajo v prazno ali so zasuta.
- Preverba kot prostor za avto šteje tudi narisan avto, ne le prostor z imenom »Garaža«.
- **Vedno zadnja koda** (28. 12. 2026: 720/1 je zgradila stara koda, brez pravil o garaži, ker samodejni ponovni zagoni kode niso posodobili). `zgradi_web.py`
  pred vsakim čakanjem naredi `git pull --ff-only` (samo na veji main) in izpiše »Koda: …«; med čakanjem vsako minuto preveri GitHub in se ob
  novi kodi zažene znova, preden prevzame opravilo.
- Hiša ni vkopana, razen če stranka izrecno želi klet (želja 28. 12. 2026): padec rešijo plato in škarpa, zamik etaž ali dvignjen dolinski del.
- Napake gredo enkrat samodejno v popravek (dodatni žetoni, približno kot en popravek). Popravek, ki ima nato več napak kot prejšnja različica, se
  ne odda. Polna gradnja se odda z opozorilom. Izid je v `rezultat.preverba`.
- Slike (cel objekt, napake, frčada od zunaj in od znotraj) so v `~/.zgradimo/opravila/slike_<id>/`, poti so v izpisu.
- Brez brskalnika se gradnja odda, izpis pa opozori, da preverbe ni bilo. Drug brskalnik: `ZGRADIMO_BRSKALNIK`. Gradnja na strežniku (Cloud Run)
  te preverbe nima, dobi pa ista pravila in gradnike.
- Ročno: `python lokalno/preverba.py model.html slike/`.

## Popravki iz 3D ogleda

Gumb »Posodobi« na levi strani v `ogled.html` (`js/popravki.js`) popravek (besedilo ali govor) takoj zapiše kot opravilo. Vhod vsebuje le
popravljeni del: `zgradi` ali `sadovnjak`, kopijo vhoda odprte verzije s popravkom na koncu `zelje` in ključem
`popravek: { osnova: "<id v obdelave>", popravki: ["…"] }`. Več popravkov pred gradnjo se združi v eno opravilo. Če že
čaka polna gradnja iste parcele, se popravek doda njenim željam. Nato poženete `/zgradi_web` kot običajno.

## Nastavitve vrta (gumb »Vrt«)

Plošča »Vrt« (`js/vrt-nastavitve.js`) nastavi vrste rastlin, gostoto (gosto, srednje, redko = `zasaditev` 100, 60, 30), sloje, jarke in poti.
`zazidljivo` razširi vrt in rože na zazidljivi del parcele: prosto ostane le mesto za hišo in dovoz (`zemljisce()`), pri majhni
gradbeni parceli pa vrt zajame njo in okoliško parcelo. Shranijo se v projekt pod
`nastavitve.sadovnjak.vrt`, »Obdelaj vrt« pa pošlje opravilo samo za `sadovnjak` s ključem `vrt`:

- vrt za parcelo že obstaja: `popravek.popravki` vsebuje »Nastavitve vrta: …«. Delavec prejšnji izbor rastlin popravi in razporedi s
  kodo (`streznik/app/sadovnjak/nastavitve.py`), brez Claude in brez žetonov. Šteje med popravke dnevne omejitve;
- vrta še ni: Claude izbere vrste v okviru nastavitev, koda jih nato uveljavi. Šteje med nove obdelave.

»Prikaz v 3D modelu« na isti plošči (kljukice po slojih in vrstah) takoj skrije ali pokaže rastline v 3D pogledu, brez obdelave.
Shrani se v `vrt.skrito` kot »sloj/vrsta«. Ob »Posodobi« (tudi brez besedila) ali »Obdelaj vrt« koda skrite rastline izpusti iz
končnega razporeda, brez žetonov: mesta ostanejo prazna, vse drugo je enako, seznam pa ostane v `plan.json` (`skrito`), da jih je mogoče
vrniti. Odstranjena vrsta (`vrt.odstrani`) je drugo: njena mesta dobijo druge vrste. Do obdelave cene in izvoz štejejo tudi skrite rastline.
Dokler je kaj skrito, 3D pogled nad kartico vrta kaže opozorilo z gumbom »Pokaži rastline«, ki kljukice znova vklopi in shrani.

Rože, trave in pokrovne rastline namesto trate (`vrt.cvetje`, `cvetje_brez`, `trata`, `igrisce`) so opisane v
[vrt-brez-kosnje.md](vrt-brez-kosnje.md). Plošča jih privzeto vklopi; vrt brez ključa `cvetje` jih nima.

Prostor na parceli z danimi sloji se preveri pred klicem Claude. 3D model hiše se prenese nespremenjen. Kasnejši opisan popravek
(»Posodobi«) ima pri vrstah prednost pred prej dodanimi in odstranjenimi. Vrste na plošči, njihov sloj in čas pridelka so v
`cenik.json` (4. in 5. polje); po spremembi zaženite `python3 src/cenik.py`.

## Več opravil hkrati

En zagon zgradi vse, kar čaka: privzeto 3 opravila hkrati, ostala pridejo na vrsto, ko se mesto sprosti. Med gradnjo vsakih
10 sekund ujame tudi na novo poslana (prvih 80 minut). Drugo število: `zgradi_web.py --hkrati 5` ali spremenljivka
`ZGRADIMO_HKRATI` (1 do 6).

- **Poraba.** Ista meja velja za vse procese `claude -p` skupaj. Vsako opravilo porabi enako kot prej (polna gradnja okoli
  200.000 žetonov), a tri hkrati porabijo naročnino v tretjini časa. Ko Claude Code javi omejitev, delavec novih opravil
  ne prevzema več; čakajoča ostanejo v vrsti.
- **Ista parcela** se nikoli ne gradi dvakrat hkrati: `prevzemi_lokalno` jo preskoči, dokler prejšnje opravilo teče (tudi v
  drugem zagonu). Popravek, oddan med izdelavo prejšnjega popravka iste različice, se izvede na novi različici.
- **Nadomeščanje.** Novo opravilo nadomesti čakajoče istega projekta le, če gre za isto parcelo.
- **Ločeno po opravilu:** vrstice izpisa imajo oznako `[1]`, `[2]` …, dnevnik je v `~/.zgradimo/opravila/<datum>_<id>/dnevnik.txt`,
  poraba in napaka v svoji vrstici `lokalna_opravila`. Vsak klic Claude ima svojo začasno mapo. Napaka enega opravila drugih ne ustavi.
- Pogoje OPN bere le eno opravilo naenkrat, da naslednje v isti občini odlok dobi iz predpomnilnika.

## Aktivni projekti in zgodovina

`zgradi_web.py seznam` (`lokalno/seznam.py`) samo bere bazo in izpiše vrstico `SEZNAM {json}`. Namizna aplikacija »novogradnja«
iz nje napolni zavihka »Aktivni projekti« (čaka ali v delu, faze, dosedanja poraba) in »Zgodovina 3D projektov« (tudi starejše
gradnje prek strežnika). Ob spremembi polj popravite tudi aplikacijo.

Polje `admin` (`lokalno/admin.py`) napolni zavihek »Administrator«: uporabniki, plačila, obdelave po uporabnikih in skupaj, čakalna
vrsta, naročnina Claude. Bere ga skrivni ključ na računalniku, zato v bazi in na strani ni novega dostopa; zapisan je le v
zasebni bazi aplikacije (`gradnja/admin`), ki jo bere samo lastnik.

- **Aktiven** je uporabnik, ki se je v zadnjih 30 dneh prijavil, spremenil projekt ali poslal obdelavo.
- **Obdelava** je eno poslano opravilo; pri starejših gradnjah prek strežnika je vsak del svoja obdelava. Preklicane ne štejejo.
- **Prihodek** so le prava plačila Stripe. Simulacije in preizkusni način Stripe so prikazani ločeno.

## Dnevna omejitev

Vsi uporabniki skupaj lahko na dan oddajo največ 10 novih obdelav (»Obdelaj«) in 100 popravkov (»Posodobi«). Dan se začne ob
polnoči po ljubljanskem času. Omejitev preveri baza v `poslji_lokalno`, kupec ob preseženju dobi sporočilo, naj poskusi jutri.
Šteje tudi neuspela gradnja, čakajoče opravilo, ki ga nadomesti novo, pa ne. »Obdelaj« na že zgrajeni parceli šteje kot nova
obdelava. Številki sta v funkciji `dnevna_poraba()`, ki daje tudi današnje stanje zavihku »Administrator« (polje `danes`).

## Prvič

- Potrebno: Claude Code (prijavljen), git, Python 3.12+. Knjižnice se namestijo same v `lokalno/.venv`.
- Ukaz: `.claude/commands/zgradi_web.md` kopirajte v `~/.claude/commands/`, da deluje v vsaki mapi. Kodo sam prenese v `~/zgradimo`.
- Ključ: ob prvem zagonu se odpre lokalna stran, kamor enkrat prilepite skrivni ključ Supabase
  (API Keys → Secret keys → nov ključ `lokalna_gradnja`). Shrani se v `~/.zgradimo/seja.json`.
  Izbris: `python ~/zgradimo/lokalno/zgradi_web.py izbrisi-kljuc`.

## Varnost

Skrivni ključ ima poln dostop do baze (obide RLS), zato ostane samo na tem računalniku: ne v git, ne v pogovor. Ker je
to svoj ključ, ga lahko v Supabase prekličete, ne da bi ustavili strežnik. Opravilo sme poslati vsak
prijavljen uporabnik za svoj projekt (`poslji_lokalno`), torej vsak kupec, gradnja pa teče na tem računalniku in porablja
njegovo naročnino Claude; funkcije delavca (`prevzemi_lokalno`, `napredek_lokalno`,
`zapisi_lokalno`, `prenesi_lokalno`, `zakljuci_lokalno`) sme klicati samo skrivni ključ. Delavec prevzame opravila ne glede na
račun. Če se računalnik 10 minut ne oglasi, sme opravilo prevzeti nov zagon.

Preizkus: `pip install -r streznik/requirements-dev.txt`, nato `python -m pytest lokalno/tests`.

## Gozdni vrt ob majhni gradbeni parceli

Gradbena parcela pod 300 m² (npr. *224/5) za vrt nima prostora, zato `teren_parcele(…, vrt=True)` poišče sosednjo
parcelo z najdaljšo skupno mejo, ki ni cesta, in vrt zasnuje na njej. Če prostora ni nikjer, del »Gozdni vrt« javi
napako in ne shrani praznega vrta. Ob spremembi pravil razporeditve povečajte `RAZPOREDITEV` v
`streznik/app/sadovnjak/__init__.py`: popravek starejšega vrta ga potem razporedi znova tudi z istimi rastlinami.
