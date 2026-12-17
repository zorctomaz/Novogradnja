// Predstavitveni primer rezultata opravila »opn« (Trebnje, parcela 861 k. o. 1432 Korita).
// Zgradi ga streznik/orodja/primer_opn.py; pogoje iz NPB je prepisal razvijalec, v živo jih bere strežnik.
window.NG_PRIMER_OPN = {
 "parcela": {
  "ko": 1432,
  "st": "861",
  "povrsina_m2": 2179.1,
  "obcina": "Trebnje",
  "obcina_sifra": 130,
  "deli": [
   {
    "eup": "SM015",
    "peup": "",
    "raba": "K2",
    "raba_podrobna": "K2",
    "opis": "Druga kmetijska zemljišča",
    "povrsina_m2": 2064.0,
    "oppn": false,
    "pip_graficni": {}
   },
   {
    "eup": "SM015",
    "peup": "",
    "raba": "A",
    "raba_podrobna": "Av",
    "opis": "Površine razpršene poselitve",
    "povrsina_m2": 115.1,
    "oppn": false,
    "pip_graficni": {}
   }
  ],
  "akti": [
   {
    "id_pa": 6157,
    "naziv": "Šeste spremembe in dopolnitve Občinskega prostorskega načrta Občine Trebnje – kratek postopek (SD OPN 6)",
    "vrsta_postopka": "ZUreP-3: Kratek postopek sprememb in dopolnitev OPN",
    "datum_objave": "2025-10-03",
    "datum_veljavnosti": "2025-10-11"
   }
  ]
 },
 "viri": [
  {
   "st": 1,
   "naslov": "Odlok o OPN Občine Trebnje – neuradno prečiščeno besedilo (do Uradni list RS, št. 44/25)",
   "vrsta": "npb",
   "datum": "2025-07-05",
   "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
  },
  {
   "st": 2,
   "naslov": "Priloga: Tabele 1-1 do 1-3d – enote urejanja prostora (NPB)",
   "vrsta": "tabela",
   "datum": "2025-07-05",
   "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/enote%20urejanja%20prostora.pdf"
  },
  {
   "st": 3,
   "naslov": "Priloga: Tabela 3 – nezahtevni objekti (NPB)",
   "vrsta": "tabela",
   "datum": "2025-07-05",
   "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb_priloga_tabela3.pdf"
  },
  {
   "st": 4,
   "naslov": "Priloga: Tabela 4 – enostavni objekti (NPB)",
   "vrsta": "tabela",
   "datum": "2025-07-05",
   "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb_priloga_tabela4.pdf"
  },
  {
   "st": 5,
   "naslov": "Odlok o šestih spremembah in dopolnitvah OPN Občine Trebnje (SD OPN 6), Uradni list RS, št. 76/25",
   "vrsta": "sprememba",
   "datum": "2025-10-11",
   "url": "https://pisrs.si/api/datoteke/integracije/609836651"
  },
  {
   "st": 6,
   "naslov": "Odlok o osmih spremembah in dopolnitvah OPN Občine Trebnje – kratek postopek (SD OPN 8), Uradni list RS, št. 357/26",
   "vrsta": "sprememba",
   "datum": "2026-04-29",
   "url": "https://pisrs.si/api/uradni-list/objava/u20260357.pdf"
  }
 ],
 "viri_opomba": "",
 "viri_napake": [],
 "pogoji": {
  "dopustno": "pogojno",
  "povzetek": "Na delu parcele z rabo Av (površine razpršene poselitve za zidanice in vinske kleti) je novogradnja zidanice dopustna le v okviru vinograda ali drugega trajnega nasada. Zidanica ima lahko največ 60 m² zazidane površine, podolgovat tloris, dvokapnico 30–45° in etažnost do K+P+M. Večji del parcele je kmetijsko zemljišče K2, kjer gradnja zidanice ni mogoča.",
  "tip_naselja_ali_enota": "vz – ureditvena enota zidanice",
  "pogoji": [
   {
    "parameter": "pogoj_za_gradnjo",
    "opis": "Novogradnja zidanice je dopustna v okviru vinograda ali trajnega nasada; na K2 mora biti nasad večji od 600 m² (lahko iz več parcel v istem vinogradniškem območju).",
    "min": 600.0,
    "max": null,
    "enota": "m2",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 1. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "stevilo_objektov",
    "opis": "Na gradbeni parceli je dopustna ena zidanica.",
    "min": null,
    "max": 1.0,
    "enota": null,
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 2. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "odmik_meja",
    "opis": "Odmik najmanj 2,5 m od meje parcele; manjši le s pisnim soglasjem soseda.",
    "min": 2.5,
    "max": null,
    "enota": "m",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 3. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "tloris_povrsina",
    "opis": "Zazidana površina največ 60 m²; vkopana klet je lahko večja.",
    "min": null,
    "max": 60.0,
    "enota": "m2",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 4. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "tloris_razmerje",
    "opis": "Razmerje stranic tlorisa pritličja najmanj 1 : 1,25; izzidki niso dopustni.",
    "min": 1.25,
    "max": null,
    "enota": "razmerje",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 4. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "etaznost",
    "opis": "Do K+P+M (kolenčni zid do 80 cm) ali do K+M (kolenčni zid do 180 cm).",
    "min": null,
    "max": null,
    "enota": null,
    "vrednosti": [
     "K+P+M",
     "K+M",
     "K+P"
    ],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 5. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "kota_pritlicja",
    "opis": "Kota pritličja pri vhodu največ 100 cm nad urejenim terenom (pri K+M).",
    "min": null,
    "max": 1.0,
    "enota": "m",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 5. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "streha_naklon",
    "opis": "Naklon strehe 30° do 45°.",
    "min": 30.0,
    "max": 45.0,
    "enota": "stopinje",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "streha_oblika",
    "opis": "Dvokapnica.",
    "min": null,
    "max": null,
    "enota": null,
    "vrednosti": [
     "dvokapnica"
    ],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "sleme_smer",
    "opis": "Sleme v smeri daljše stranice objekta.",
    "min": null,
    "max": null,
    "enota": null,
    "vrednosti": [
     "vzdolž daljše stranice"
    ],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "napusc",
    "opis": "Širina napušča od 60 do 100 cm.",
    "min": 0.6,
    "max": 1.0,
    "enota": "m",
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "jasnost": "jasno"
   },
   {
    "parameter": "raba_objekta",
    "opis": "V zidanicah je dopustno samo občasno bivanje.",
    "min": null,
    "max": null,
    "enota": null,
    "vrednosti": [],
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "67. člen",
    "dokument": 1,
    "jasnost": "jasno"
   }
  ],
  "posebni_pogoji_parcele": [
   "Vinograd ali trajni nasad na K2 nad 600 m² (lahko iz več parcel v istem vinogradniškem območju).",
   "Manjši odmik od meje le s pisnim soglasjem soseda."
  ],
  "manjka": [
   "Višina v metrih ni določena, le etažnost in kolenčni zid."
  ]
 },
 "skladnost": {
  "skupna_ocena": "skladno s pridržki",
  "stavbni_del_m2": 115.1,
  "vrstice": [
   {
    "parameter": "dopustnost_objekta",
    "oznaka": "Vrsta objekta",
    "objekt": "zidanica",
    "zahteva": "dopustna s pogoji",
    "clen": "",
    "dokument": null,
    "ocena": "preveri",
    "opomba": ""
   },
   {
    "parameter": "stavbni_del",
    "oznaka": "Zazidljivi del parcele",
    "objekt": "48 m²",
    "zahteva": "stavbna namenska raba na 115,1 m² od 2179,1 m²",
    "clen": "PIS – namenska raba",
    "dokument": null,
    "ocena": "preveri",
    "opomba": "Objekt mora v celoti stati na delu s stavbno rabo; preverimo pri postavitvi."
   },
   {
    "parameter": "pogoj_za_gradnjo",
    "oznaka": "Pogoj za gradnjo",
    "objekt": "–",
    "zahteva": "Novogradnja zidanice je dopustna v okviru vinograda ali trajnega nasada; na K2 mora biti nasad večji od 600 m² (lahko iz več parcel v istem vinogradniškem območju).",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 1. alineja",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Preveri ročno ali pri projektantu.",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "stevilo_objektov",
    "oznaka": "Število objektov",
    "objekt": "–",
    "zahteva": "Na gradbeni parceli je dopustna ena zidanica.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 2. alineja",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Preveri ročno ali pri projektantu.",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "odmik_meja",
    "oznaka": "Odmik od meje",
    "objekt": "–",
    "zahteva": "najmanj 2,5 m – Odmik najmanj 2,5 m od meje parcele; manjši le s pisnim soglasjem soseda.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 3. alineja",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Odmike preverimo, ko je objekt postavljen na parcelo (generator objekta).",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "kota_pritlicja",
    "oznaka": "Kota pritličja",
    "objekt": "–",
    "zahteva": "največ 1 m – Kota pritličja pri vhodu največ 100 cm nad urejenim terenom (pri K+M).",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 5. alineja",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Preveri ročno ali pri projektantu.",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "sleme_smer",
    "oznaka": "Smer slemena",
    "objekt": "pravokotno na plastnice",
    "zahteva": "Sleme v smeri daljše stranice objekta.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Smer slemena preverimo pri postavitvi objekta.",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "napusc",
    "oznaka": "Napušč",
    "objekt": "–",
    "zahteva": "0,6–1 m – Širina napušča od 60 do 100 cm.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Preveri ročno ali pri projektantu.",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "raba_objekta",
    "oznaka": "Raba objekta",
    "objekt": "–",
    "zahteva": "V zidanicah je dopustno samo občasno bivanje.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "67. člen",
    "dokument": 1,
    "ocena": "preveri",
    "opomba": "Preveri ročno ali pri projektantu.",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "tloris_povrsina",
    "oznaka": "Zazidana površina",
    "objekt": "48 m²",
    "zahteva": "največ 60 m² – Zazidana površina največ 60 m²; vkopana klet je lahko večja.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 4. alineja",
    "dokument": 1,
    "ocena": "ok",
    "opomba": "",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "tloris_razmerje",
    "oznaka": "Razmerje stranic",
    "objekt": "1 : 1,33",
    "zahteva": "najmanj 1 : 1,25 – Razmerje stranic tlorisa pritličja najmanj 1 : 1,25; izzidki niso dopustni.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 4. alineja",
    "dokument": 1,
    "ocena": "ok",
    "opomba": "",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "etaznost",
    "oznaka": "Etažnost",
    "objekt": "K+P+M",
    "zahteva": "K+P+M, K+M, K+P – Do K+P+M (kolenčni zid do 80 cm) ali do K+M (kolenčni zid do 180 cm).",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 5. alineja",
    "dokument": 1,
    "ocena": "ok",
    "opomba": "",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "streha_naklon",
    "oznaka": "Naklon strehe",
    "objekt": "40°",
    "zahteva": "30–45° – Naklon strehe 30° do 45°.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "ocena": "ok",
    "opomba": "",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   },
   {
    "parameter": "streha_oblika",
    "oznaka": "Oblika strehe",
    "objekt": "dvokapnica",
    "zahteva": "dvokapnica – Dvokapnica.",
    "velja_za": "zidanica v ureditveni enoti vz (Av)",
    "clen": "108. člen, 6. alineja",
    "dokument": 1,
    "ocena": "ok",
    "opomba": "",
    "url": "https://trebnje.si/media/uploads/2025_JAVNE%20OBJAVE%20IN%20RAZPISI/OUP/npb.pdf"
   }
  ],
  "stevilo": {
   "krsi": 0,
   "preveri": 9,
   "ok": 5
  }
 },
 "izsek": {},
 "stroski": {
  "primer": true
 },
 "opozorilo": "Informativni izpis iz neuradnih prečiščenih besedil OPN in podatkov PIS. Ni lokacijska informacija in ne nadomešča projektanta. Uradne pogoje za parcelo da lokacijska informacija občine.",
 "priporocilo": "Za uradne pogoje zaprosite Občino Trebnje za lokacijsko informacijo.",
 "model": "claude-opus-5-5",
 "verzija": "1"
};
