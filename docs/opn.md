# Pogoji OPN za parcelo (faza 2)

Strežnik za katerokoli parcelo ugotovi, kaj je na njej dovoljeno graditi, in primerja izbrani
objekt s pogoji. Navadna koda opravi vse, razen branja odloka, ki ga prebere Claude prek API-ja.

## Tok

| Korak | Kdo | Datoteka |
|---|---|---|
| 1. Meja parcele, občina, namenska raba po delih (m²), EUP, OPPN, veljavni akt | koda, PIS/GURS WFS | `streznik/app/opn/pis.py` |
| 2. Besedila veljavnega OPN: NPB + kasnejše spremembe + tabele EUP | koda; neznano občino poišče Claude s spletnim iskanjem | `streznik/app/opn/viri.py` |
| 3. Izbor členov za EUP, rabo in vrsto objekta (≈ 100 tisoč znakov namesto 350 tisoč) | koda | `streznik/app/opn/izvlecek.py` |
| 4. Branje izseka v enotno strukturo pogojev, z navedbo člena za vsak pogoj | Claude (`claude-opus-5-5`) | `streznik/app/opn/branje.py` |
| 5. Primerjava objekta s pogoji: ✅ skladno, ❌ krši, ⚠️ preveri | koda | `streznik/app/opn/skladnost.py` |
| 6. Prikaz v `moj.html` (razdelek »Pogoji OPN za parcelo«) | stran | `moj.html`, `js/zaledje.js` |

Opravilo se naroči kot `POST /opravila` z `vrsta: "opn"` (projekt mora imeti funkcijo `opn`):

```json
{ "projekt_id": "…", "vrsta": "opn",
  "vhod": { "ko": "1432", "st": "861",
            "objekt": { "vrsta": "zidanica", "dolzina": 8, "sirina": 6, "etaze": "K+P+M",
                        "naklon": 40, "streha": "dvokapnica" } } }
```

Rezultat (`obdelave.rezultat`) vsebuje `parcela`, `viri` (s povezavami), `pogoji` (Claude),
`skladnost` (tabela vrstic z oceno), `stroski` in `opozorilo`. Meja parcele je v datoteki
`meja.geojson` v vedru `rezultati`.

## Predpomnilnik

- `opn_viri` (ena vrstica na občino): seznam dokumentov in od kod je (`znani`, `claude_iskanje`, `rocno`).
  Seznam se osveži, ko PIS za parcelo pokaže novejši akt ali po 30 dneh. Vrstic z `vir = 'rocno'`
  strežnik ne zamenja sam: tako lahko za občino ročno vpišeš prave povezave.
- Vedro `opn`: besedila dokumentov (`<šifra občine>/<hash>.txt`), da se ne prenašajo vsakič.
- `opn_pogoji`: prebrani pogoji za (občina, viri, EUP, raba, vrsta objekta, model). Druga parcela v
  isti EUP in z isto rabo Claude ne kliče in ne stane nič. Ob spremembi navodil se poveča
  `VERZIJA_BRANJA` v `app/vrste/opn.py`.

Migracija: `supabase/migrations/20261213160000_opn.sql`. Do tabel ima dostop le strežnik.

## Viri besedil

1. **Znani viri** (`ZNANI_VIRI` v `viri.py`): Trebnje = NPB občine (do Uradni list RS, št. 44/25),
   tabele EUP in nezahtevnih/enostavnih objektov, SD OPN 6 (76/25) in SD OPN 8 (357/26).
2. **Claude s spletnim iskanjem** (`web_search` + `web_fetch`, nizek napor) za občino, ki je še ni:
   vrne povezave na NPB in kasnejše spremembe. Prenese jih koda sama, le z domen `.si`.
3. PisRS ima uradni API (`https://pisrs.si/extapi`, ključ izda Služba vlade za zakonodajo na
   prošnjo). Še ni vključen; z njim bi iskanje virov postalo zanesljivejše in brez Claude.

Notranjega iskalnika strani pisrs.si ne uporabljamo, ker je zaščiten pred roboti.

## Strošek

Cenik (december 2026): Claude Opus 5.5 4 USD na milijon vhodnih in 20 USD na milijon izhodnih
žetonov, spletno iskanje 10 USD na 1000 iskanj. Strošek vsakega klica je zapisan v rezultatu
(`stroski`) in v `opn_pogoji.strosek_usd`.

| Kaj | Ocena | Kdaj |
|---|---|---|
| Branje odloka (≈ 100 tisoč znakov ≈ 30–35 tisoč žetonov vhoda, 5–8 tisoč izhoda) | ≈ 0,25–0,30 USD | enkrat na EUP + rabo + vrsto objekta |
| Iskanje virov za novo občino | ≈ 0,05–0,30 USD | enkrat na občino (in ob novi spremembi OPN) |
| Ista EUP drugič | 0 | iz predpomnilnika |

Ocena je izračunana iz velikosti izseka za parcelo 861 (Korita); točno meritev zapiše prvi
pravi klic. Model in napor se nastavita s `OPN_MODEL` in `OPN_NAPOR` (privzeto `medium`).

## Nastavitev (enkrat)

1. Ključ za Claude API: [console.anthropic.com](https://console.anthropic.com) → API Keys
   (plačuje se po porabi, ločeno od naročnine na Claude).
2. V Cloud Shell: `bash streznik/opn-kljuc.sh <ID-projekta>` shrani ključ v Secret Manager.
3. GitHub → Settings → Secrets and variables → Actions → Variables: `ANTHROPIC_SKRIVNOST = anthropic-api-key`,
   nato Actions → Strežnik → Run workflow.
4. Naslov strežnika vpiši v `js/nastavitve.js` (`streznikUrl`). Dokler je prazen, `moj.html` v
   predstavitvenem načinu pokaže primer za parcelo 861.

## Omejitve

- Izpis je informativen. Uradne pogoje da lokacijska informacija občine; stran to vedno navede.
- Odmike, višino in smer slemena koda označi z ⚠️, dokler objekt ni postavljen na parcelo (faza 3).
- Grafičnih PIP (gradbene meje, regulacijske linije) večina občin v PIS ne vodi; kjer jih (FZ, FI,
  višine v `NRP_OPN`), gredo Claudu kot podatek.
- Skeniranih PDF brez besedila koda ne prebere; tak vir se v rezultatu navede pod `viri_napake`.
- Preverjeno na Trebnjem (parcela 861). Preverjanje na 5–10 občinah sledi, ko je ključ nastavljen.
