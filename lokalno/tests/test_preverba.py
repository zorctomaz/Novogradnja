"""Preverba modela v pravem brskalniku na primeru strani (zidanica 861) z dodanimi napakami. Brez Chroma ali Three.js se preskoči.

ZGRADIMO_THREE: naslov lokalne kopije three@0.160.0, kadar jsdelivr ni dosegljiv.
"""

import os
import re
import sys
from pathlib import Path

import pytest

KOREN = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(KOREN / "lokalno"), str(KOREN / "streznik")]
import preverba  # noqa: E402
from app import zgradi  # noqa: E402

CDN = "https://cdn.jsdelivr.net/npm/three@0.160.0/"
MANSARDA = "box(gR,-hx+te,hx-te,B.kap-0.95,B.kap-0.7,-hz+te,hz-te,fW); "
VRINI = "function setRoof(k)"


def model(koda: str) -> preverba.Izid:
    teren = re.search(r"const D0=\{[^\n]*?\};\n", (KOREN / "model.html").read_text(encoding="utf-8"))[0]
    s = re.sub(r"const D0=null;[^\n]*\n", lambda _: teren, zgradi.primer())
    assert s.count(VRINI) == 1
    s = s.replace(VRINI, koda + "\n" + VRINI).replace(CDN, os.environ.get("ZGRADIMO_THREE", CDN))
    izid = preverba.preveri(s)
    if izid.neizvedeno:
        pytest.skip(izid.neizvedeno)
    return izid


@pytest.mark.parametrize("koda, frcad", [
    ("", 0),
    ("steber(gR,0,hz+0.3,B.hK-0.02,S,mLarch);", 0),
    (MANSARDA + "frcada(gR,S,{stran:'x-',c:1.9,w:2.0,celo:-hx,h:1.8,tla:B.kap-0.7});", 1),
    (MANSARDA + "frcada(gR,S,{stran:'x-',c:1.9,w:2.4,celo:-hx+0.1,h:1.8,tip:'enokapna',tla:B.kap-0.7});"
     " frcada(gR,S,{stran:'x+',c:-1,w:1.8,celo:hx,h:1.7,tip:'ravna',tla:B.kap-0.7});", 2),
])
def test_pravilno(koda, frcad):
    izid = model(koda)
    assert izid.napake == [] and izid.frcade == frcad
    assert ("frcada-zunaj" in izid.slike and "frcada-znotraj" in izid.slike) == bool(frcad)


@pytest.mark.parametrize("koda, opis", [
    # škatla z oknom na strešnikih (parcela 3061)
    ("{const y=S.visina(-2,1.9)+0.2; box(gR,-2.2,-1.0,y+1.2,y+1.3,0.7,3.1,mFrame);"
     " steklo(gR,'z',-2.1,[[1.1,y+0.2],[2.7,y+0.2],[2.7,y+1.1],[1.1,y+1.1]]);}", "stoji na zaprti strehi"),
    # steber iz slemena, ki se konča nad vrati (parcela 720/1)
    ("box(gR,-0.08,0.08,B.hK+2.3,S.visina(0,hz+0.3),hz+0.2,hz+0.36,mLarch);", "spodaj konča v zraku"),
    ("box(gE,-0.08,0.08,B.hK-0.02,B.hK+2.6,hz+0.2,hz+0.36,mLarch);", "zgoraj konča"),
    ("box(gE,-hx,hx,B.hK-0.25,B.hK,hz+1.4,hz+4.5,mConc);", "Previs"),
    ("box(gE,5,6.5,5,5.2,0,1.5,mConc);", "visi v zraku"),
    (MANSARDA + "box(gR,-2.2,-2.1,B.kap-0.7,B.kap+2,0.5,3.4,mPine); frcada(gR,S,{stran:'x-',c:1.9,celo:-hx,h:1.8,tla:B.kap-0.7});", "ni povezana s prostorom"),
    ("neobstaja();", "se ne zažene"),
])
def test_napake(koda, opis):
    izid = model(koda)
    assert any(opis in n for n in izid.napake), izid.napake
