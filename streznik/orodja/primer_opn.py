"""Zgradi js/primer-opn.js: predstavitveni rezultat opravila »opn« za parcelo 861, k. o. 1432 Korita.

Parcela in viri so pravi (PIS in NPB Trebnje, potrebuje omrežje); pogoje iz 108. in 67. člena NPB
je ročno prepisal razvijalec, zato ta primer ne kliče Claude. Zagon: python -m orodja.primer_opn
"""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace as NS

from app.nastavitve import Nastavitve
from app.opn.branje import Pogoj, Pogoji
from app.vrste import opn

C = "108. člen"


def P(**k):
    return Pogoj(**({"min": None, "max": None, "enota": None, "vrednosti": [], "dokument": 1, "jasnost": "jasno",
                     "velja_za": "zidanica v ureditveni enoti vz (Av)"} | k))


POGOJI = Pogoji(
    dopustno="pogojno",
    povzetek=("Na delu parcele z rabo Av (površine razpršene poselitve za zidanice in vinske kleti) je novogradnja "
              "zidanice dopustna le v okviru vinograda ali drugega trajnega nasada. Zidanica ima lahko največ 60 m² "
              "zazidane površine, podolgovat tloris, dvokapnico 30–45° in etažnost do K+P+M. Večji del parcele je "
              "kmetijsko zemljišče K2, kjer gradnja zidanice ni mogoča."),
    tip_naselja_ali_enota="vz – ureditvena enota zidanice",
    pogoji=[
        P(parameter="pogoj_za_gradnjo", opis="Novogradnja zidanice je dopustna v okviru vinograda ali trajnega nasada; "
          "na K2 mora biti nasad večji od 600 m² (lahko iz več parcel v istem vinogradniškem območju).",
          min=600, enota="m2", clen=C + ", 1. alineja"),
        P(parameter="stevilo_objektov", opis="Na gradbeni parceli je dopustna ena zidanica.", max=1, clen=C + ", 2. alineja"),
        P(parameter="odmik_meja", opis="Odmik najmanj 2,5 m od meje parcele; manjši le s pisnim soglasjem soseda.",
          min=2.5, enota="m", clen=C + ", 3. alineja"),
        P(parameter="tloris_povrsina", opis="Zazidana površina največ 60 m²; vkopana klet je lahko večja.", max=60,
          enota="m2", clen=C + ", 4. alineja"),
        P(parameter="tloris_razmerje", opis="Razmerje stranic tlorisa pritličja najmanj 1 : 1,25; izzidki niso dopustni.",
          min=1.25, enota="razmerje", clen=C + ", 4. alineja"),
        P(parameter="etaznost", opis="Do K+P+M (kolenčni zid do 80 cm) ali do K+M (kolenčni zid do 180 cm).",
          vrednosti=["K+P+M", "K+M", "K+P"], clen=C + ", 5. alineja"),
        P(parameter="kota_pritlicja", opis="Kota pritličja pri vhodu največ 100 cm nad urejenim terenom (pri K+M).",
          max=1.0, enota="m", clen=C + ", 5. alineja"),
        P(parameter="streha_naklon", opis="Naklon strehe 30° do 45°.", min=30, max=45, enota="stopinje", clen=C + ", 6. alineja"),
        P(parameter="streha_oblika", opis="Dvokapnica.", vrednosti=["dvokapnica"], clen=C + ", 6. alineja"),
        P(parameter="sleme_smer", opis="Sleme v smeri daljše stranice objekta.", vrednosti=["vzdolž daljše stranice"],
          clen=C + ", 6. alineja"),
        P(parameter="napusc", opis="Širina napušča od 60 do 100 cm.", min=0.6, max=1.0, enota="m", clen=C + ", 6. alineja"),
        P(parameter="raba_objekta", opis="V zidanicah je dopustno samo občasno bivanje.", clen="67. člen"),
    ],
    posebni_pogoji_parcele=["Vinograd ali trajni nasad na K2 nad 600 m² (lahko iz več parcel v istem vinogradniškem območju).",
                            "Manjši odmik od meje le s pisnim soglasjem soseda."],
    manjka=["Višina v metrih ni določena, le etažnost in kolenčni zid."],
)


class _Rocno:
    def parse(self, **k):
        return NS(stop_reason="end_turn", parsed_output=POGOJI, model=k["model"], usage=None)


def main() -> None:
    n = Nastavitve(supabase_url="", supabase_javni_kljuc="", supabase_skrivni_kljuc="")
    v = opn.Vhod(ko="1432", st="861", objekt={"vrsta": "zidanica", "dolzina": 8, "sirina": 6, "etaze": "K+P+M",
                                             "naklon": 40, "streha": "dvokapnica", "sleme": "pravokotno na plastnice"})
    d = opn.obdelaj(v, nastavitve=n, claude=NS(beta=NS(messages=_Rocno()))).povzetek
    d["stroski"], d["izsek"] = {"primer": True}, {}
    cilj = Path(__file__).resolve().parents[2] / "js" / "primer-opn.js"
    cilj.write_text("// Predstavitveni primer rezultata opravila »opn« (Trebnje, parcela 861 k. o. 1432 Korita).\n"
                    "// Zgradi ga streznik/orodja/primer_opn.py; pogoje iz NPB je prepisal razvijalec, v živo jih bere strežnik.\n"
                    "window.NG_PRIMER_OPN = " + json.dumps(d, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print(cilj, d["skladnost"]["skupna_ocena"])


if __name__ == "__main__":
    main()
