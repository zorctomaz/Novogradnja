# Strežnik za obdelavo parcel (faza 1.1)

Python strežnik, ki za katerokoli parcelo naredi tisto, kar je navadna koda: zajem iz
GURS in PIS, teren, izkop, izohipse, iskalnik in izvoz. Claude prek API-ja bo kasneje
delal le presojo (OPN, zasnova, glas). Ta korak je **ogrodje**: prijava, opravila,
zapis rezultatov, objava. Prave vrste opravil (`parcela`, `teren`, `iskalnik`) pridejo v
fazah 1.2–1.4.

## Kako deluje

1. Stran (`moj.html`) pošlje `POST /opravila` z žetonom prijavljenega uporabnika:
   `{ "projekt_id": "...", "vrsta": "preizkus", "vhod": { ... } }`.
2. Strežnik preveri žeton (Supabase JWKS), prebere projekt **z uporabnikovim žetonom**
   (RLS: vidi ga le lastnik), preveri, ali naročilo vsebuje potrebno funkcijo, in
   omejitve (največ 2 hkrati, 30 na uro na projekt).
3. Opravilo zapiše v tabelo `obdelave` (stanje `cakajoce`) in vrne `202 {id}`.
4. Delavec v ozadju ga atomarno prevzame (`prevzemi_obdelavo`, zakup 15 min), izvede v
   ločeni niti (numpy/scipy) in zapiše `rezultat` (povzetek JSON) ter datoteke v zasebno
   vedro `rezultati/<projekt>/<obdelava>/`.
5. Stran bere stanje z `GET /opravila/{id}` ali neposredno iz Supabase (`obdelave`,
   `storage.from('rezultati')`); oboje vidi le lastnik.

Če se instanca ustavi sredi dela, zakup poteče in opravilo prevzame naslednja instanca
(največ 3 poskusi, nato `napaka`). Nič se ne izgubi, ker je opravilo najprej v bazi.

| Pot | Opis |
|---|---|
| `GET /zdravje` | `{"stanje":"ok"}`; `ni_nastavljeno` + seznam manjkajočih nastavitev |
| `GET /zdravje?viri=1` | dodatno `viri`: ali strežnik doseže PIS in GURS (stanje, čas ali napaka); za iskanje vzroka »ConnectError« |
| `GET /vrste` | vrste opravil in JSON shema vhoda |
| `POST /opravila` | novo opravilo (prijava obvezna) → `202` |
| `GET /opravila/{id}` | stanje, rezultat, poti datotek, napaka |

Napake vrne kot `{"napaka": "..."}` v slovenščini (401, 403, 404, 422, 429, 503).

## Zakaj Google Cloud Run

| | Cloud Run | Fly.io | Render |
|---|---|---|---|
| Mirovanje brez stroška | da (0 instanc) | da, a brez brezplačnega paketa | brezplačno se uspava, zagon ~1 min |
| Brezplačno mesečno | 240.000 vCPU-s, 450.000 GiB-s | ne | 512 MB, počasno |
| Regija ob Supabase (Frankfurt) | `europe-west3` | `fra` | `frankfurt` |
| Več RAM za velike rastre | do 32 GiB brez menjave paketa | da | višji paket |

Cloud Run je izbran, ker nič ne stane, ko nihče ne naroča, teče v Frankfurtu ob bazi,
vzame katerokoli Docker sliko (kasneje tudi GDAL) in se sam razširi na več instanc.
Nastavljen je z `--no-cpu-throttling`, da opravila v ozadju dobijo procesor tudi po
odgovoru. Okvirno: ena obdelava z 1 vCPU in 15 min mirovanja instance porabi ~900 vCPU-s,
torej je ~250 obdelav na mesec v brezplačnem paketu, vsaka naslednja nekaj centov.
Cene preveri na [cloud.google.com/run/pricing](https://cloud.google.com/run/pricing).

## Kaj moraš narediti ti (enkrat, ≈ 30 min)

Predpogoj: Supabase iz `docs/placila-prijava.md` je že postavljen (migracija
`20261213150000_obdelave.sql` se objavi z istim workflowom »Supabase«).

1. **Google Cloud račun**: [console.cloud.google.com](https://console.cloud.google.com) →
   nov projekt (npr. `novogradnja`) → Billing: poveži plačilno kartico (zahtevano tudi
   za brezplačni paket). Priporočam Budgets & alerts: opozorilo pri 5 €.
2. **Nastavitev**: v Cloud Shell (ikona `>_` desno zgoraj) naloži
   `streznik/gcp-nastavitev.sh` in poženi `bash gcp-nastavitev.sh <ID-projekta>`.
   Vprašal bo za **Supabase skrivni ključ** (Project Settings → API Keys → Secret keys, `sb_secret_…`;
   starejši *service_role* tudi deluje); ta gre v Google Secret Manager, ne v GitHub.
3. **GitHub** → repo → Settings → Secrets and variables → Actions:
   - *Secret* `GCP_SA_KEY`: vsebina `gcp-kljuc.json`, ki ga je ustvaril skript
     (nato ga v Cloud Shell izbriši z `rm gcp-kljuc.json`).
   - *Variables*: `GCP_PROJEKT` (ID projekta), `SUPABASE_URL`
     (`https://<ref>.supabase.co`), `SUPABASE_PUBLISHABLE_KEY` (javni ključ, enak kot v
     `js/nastavitve.js`). Neobvezno: `GCP_REGIJA` (privzeto `europe-west3`),
     `DOVOLJENI_IZVORI` (privzeto `https://novogradnja.fotra.net`).
4. **Actions → Strežnik → Run workflow**. Na koncu izpiše naslov strežnika
   (`https://obdelava-parcel-….run.app`) in odgovor `/zdravje`.
5. Naslov mi pošlji, da ga v naslednjem koraku vpišem v `js/nastavitve.js`.

Če Google ne dovoli ustvariti ključa (politika organizacije
`iam.disableServiceAccountKeyCreation`), uporabi Workload Identity Federation: nastavi
spremenljivki `GCP_WIF_PROVIDER` in `GCP_SA_EMAIL` (`github-objava@<projekt>.iam.gserviceaccount.com`),
`GCP_SA_KEY` pa izpusti. Workflow to podpira.

## Lokalni razvoj

```
cd streznik
python3 -m venv .venv && . .venv/bin/activate
pip install -r requirements-dev.txt
python -m pytest -q                      # testi z lažnim Supabase, brez omrežja
SUPABASE_URL=http://127.0.0.1:54321 SUPABASE_PUBLISHABLE_KEY=... SUPABASE_SERVICE_ROLE_KEY=... \
  uvicorn app.main:app --reload --port 8090
```

## Nova vrsta opravila

`streznik/app/vrste/<ime>.py` z razredom `Vhod` (pydantic) in funkcijo
`obdelaj(vhod) -> Rezultat`, nato vrstica v `VRSTE` v `app/vrste/__init__.py` z
imenom funkcije naročila (npr. `"parcela"`). Za GIS klice na `ipi.eprostor.gov.si`
pošlji brskalniški `User-Agent`, sicer vrne 403/407.

## Model Claude po vrsti obdelave

| Vrsta | Spremenljivka | Privzeto | Napor |
|---|---|---|---|
| `opn` (branje odloka) | `OPN_MODEL` | `claude-opus-5-5` | `OPN_NAPOR` = `medium` |
| `zgradi` (3D stran) | `ZGRADI_MODEL` | `claude-opus-5-5` | `ZGRADI_NAPOR` = `low` |
| `sadovnjak` (izbor vrst) | `SADOVNJAK_MODEL` | `claude-opus-5-5` | `SADOVNJAK_NAPOR` = `low` |

Preklop: v GitHubu (Settings → Secrets and variables → Actions → Variables) dodaj npr. `ZGRADI_MODEL` =
`claude-sonnet-5-5` in ponovno poženi workflow »Strežnik«. Prazna spremenljivka = privzeto iz `app/nastavitve.py`.
Ročna sprememba v Cloud Run ne zdrži, ker objava z `--set-env-vars` zamenja vse spremenljivke.
Strošek v USD se računa po modelu, ki je dejansko odgovoril (cenik `CENIK` v `app/opn/branje.py`, tudi za nadomestne
modele ob zavrnitvi). Oba modela podpirata `thinking: adaptive`, `effort` in `fallbacks: "default"`.

## Vrsta »zgradi«: 3D stran, ki jo napiše Claude (postopek /zgradi1)

(Od 22. 12. 2026 strani strežnika ne kličejo več; isto vrsto požene lokalna gradnja, glej `lokalna-gradnja.md`.)

1. koda pripravi teren parcele (`app/gis/teren.py`, kot vrsta `parcela`) in pogoje OPN (vrsta `opn`, predpomnjeni);
2. Claude (`ZGRADI_MODEL`, privzeto `claude-opus-5-5`, napor `ZGRADI_NAPOR` = `low`) dobi navodila
   `app/zgradi/navodila.md` (prenesen postopek /zgradi1), vzorec `app/zgradi/primer.html` (zidanica 861 brez terena,
   v predpomnilniku pozivov) in podatke parcele, OPN in želje; napiše celotno stran;
3. koda preveri stran, vstavi teren na mesto `/*TEREN*/null` in v zgornji desni kot zapiše strošek
   (USD po ceniku v `app/opn/branje.py`, žetoni, model, čas); isti strošek je v povzetku obdelave in v `moj.html`;
4. `model.html` in `teren.json` gresta v vedro `rezultati/<projekt>/<obdelava>/`. »Odpri 3D model« odpre
   `ogled.html?pot=…`, ki datoteko prenese s prijavo lastnika in jo pokaže v izoliranem okvirju (`sandbox`).

Generiranje na strežniku (plačljiv Claude API, stran ga ne kliče več; gumb »Obdelaj« gre v lokalno gradnjo, ki je odprta vsem) le za dovoljene račune: `POST /opravila` sprejme opravilo samo, če prijavljeni račun vrne `true` iz
funkcije `public.smem_generirati()` (e-mail iz žetona Supabase, seznam v tabeli `public.dovoljeni_generatorji`, ki je
prek API-ja nihče ne bere). Sicer vrne 403 `ni_dovoljeno` (»Generiranje je trenutno omogočeno le testnemu računu.«).
Če preverba ne uspe, je generiranje zaprto. E-maili niso v repozitoriju.
Račun dodaš v Supabase → SQL Editor: `insert into public.dovoljeni_generatorji (email, opomba) values ('ime@primer.si', 'opomba');`,
vsem odpreš z `values ('*', 'vsi')`, odstraniš z `delete from public.dovoljeni_generatorji where email = '…';`.

Števila izgradenj na projekt ni več: stolpca `projekti.izgradnje_3d` in `projekti.zasnove_vrta` ostaneta v bazi, a se
ne uporabljata. Če generiranje odpreš drugim računom, najprej razmisli o novi omejitvi, ker vsaka obdelava stane.
Ostane varovalo pred preveč hkratnimi obdelavami in obdelavami na uro (`streznik/app/nastavitve.py`).
Ko se `model.html` bistveno spremeni, osveži vzorec: `python3 streznik/orodja/primer_zgradi.py`.
