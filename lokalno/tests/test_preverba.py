"""Preverba modela v pravem brskalniku na primeru strani (zidanica 861) z dodanimi napakami. Brez Chroma ali Three.js se preskoči.

ZGRADIMO_THREE: naslov lokalne kopije three@0.160.0, kadar jsdelivr ni dosegljiv.
"""

import json
import os
import re
import sys
from pathlib import Path

import pytest

KOREN = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(KOREN / "lokalno"), str(KOREN / "streznik")]
import preverba  # noqa: E402
from app import zgradi  # noqa: E402
from app.zgradi import dostop  # noqa: E402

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


# --- dostop z avtom

def pobocje(naklon):
    """Parcela 36 × 42 m, ki enakomerno pada proti jugu; ob spodnjem robu je cesta."""
    n, par = 81, [[-18, -20], [18, -20], [18, 22], [-18, 22]]
    return {"ko": "1", "st": "1", "area": 1512, "az": 180.0, "naklon": naklon * 100, "floor": 300.0, "zone_m2": 1512, "raba": [], "hmin": 290, "hmax": 320,
            "grid": {"x0": -40, "z0": 40, "nx": n, "ny": n, "h": [round(j * naklon * 100) - round(4000 * naklon) for j in range(n) for _ in range(n)]},
            "parcel": par, "zone": par, "bld": [], "roads": [{"p": [[-40, 27], [40, 27]], "w": 5}]}


def z_garazo(naklon, vozi=True):
    """Zidanica 861 na umetnem pobočju, klet je garaža; dovoz izračuna app.zgradi.dostop, narišejo ga gradniki."""
    T = pobocje(naklon)
    r = dostop.do_obstojecega(T, {"x": 0, "z": 0, "lx": 6, "lz": 8, "rot": 0})
    assert r["garaza_dovoljena"] and r["dovoz"]["stran_objekta"] == "z+"
    os_, t = r["dovoz"]["os"], r["dovoz"]["vrata_vzdolz_strani_m"]
    s = zgradi.primer()
    menjave = [
        ("let T=null, Z=null;", f"let T={json.dumps(T)}, Z=null;"),
        ("const f=Math.min(k.dnL,k.dnR)", f"const f={os_[-1][2]}-T.floor"),
        ("function hMod(x,z){let y=hNat(x,z);", f"const DOVOZ=pripraviDovoz({{os:{os_}}},D.floor);\nfunction hMod(x,z){{let y=hNat(x,z);"),
        (" if(Math.abs(lx)<3.1&&Math.abs(lz)<4.1) y=", (" y=poDovozu(y,x,z,DOVOZ);\n" if vozi else "") + " if(Math.abs(lx)<3.1&&Math.abs(lz)<4.1) y="),
        ("{c:0,w:1.4,s:0,t:2.1,k:'door'},{c:1.85,w:0.7,s:1.45,t:2.15},{c:-1.85,w:0.7,s:1.45,t:2.15}", f"{{c:{t},w:2.5,s:0,t:2.2,k:'none'}}"),
        ("wall(gK,'x',0.6,-hx+tk,hx-tk,0,hClr,0.25,[{c:-2.0,w:0.9,s:0,t:2.05,k:'none'}],mPlaster,mPlaster,1);", ""),
        ("{n:'Predprostor s stopnicami'", "{n:'Garaža'"),
        (VRINI, f"garaznaVrata(gK,'x',hz-tk/2,{t}-1.25,{t}+1.25,0,2.2); narisiDovoz(scene,DOVOZ,hMod,mConc);\n" + VRINI),
    ]
    for a, b in menjave:
        assert s.count(a) == 1, a
        s = s.replace(a, b)
    izid = preverba.preveri(s.replace(CDN, os.environ.get("ZGRADIMO_THREE", CDN)))
    if izid.neizvedeno:
        pytest.skip(izid.neizvedeno)
    return izid


@pytest.mark.parametrize("naklon", [0.05, 0.2])
def test_garaza_z_izracunanim_dovozom(naklon):
    izid = z_garazo(naklon)
    assert not [n for n in izid.napake if re.search("dovoz|garaž", n, re.I)], izid.napake


def test_dovoz_brez_urejenega_terena():
    assert any("Teren na dovozu ni urejen" in n for n in z_garazo(0.2, vozi=False).napake)


def test_garaza_brez_dovoza():
    assert any("Garaža nima dovoza" in n for n in model("const GAR=[{n:'Garaža',f:'klet'}];").napake)
    # opozorilo v legendi ali med podatki ni garaža
    assert model("LEG.def+=' Garaže ni, ker avto do hiše ne pride.'; const GF=['Garaža','ni mogoča'];").napake == []


def test_dovoz_na_strmini_in_dalec_od_ceste():
    izid = model("const GAR=[{n:'Garaža',f:'klet'}]; pripraviDovoz({os:[[24,30,D.floor-6],[14,24,D.floor-1],[8,14,D.floor+2],[...toW(0,hz),D.floor]]},D.floor);")
    b = " | ".join(izid.napake)
    assert "prestrm" in b and "Teren na dovozu ni urejen" in b and "garažnih vrat" in b


def test_vrata_v_prazno():
    izid = model("door(gE,'z',hx+0.02,-3.2,-2.3,B.hK+2.5,B.hK+4.5,1,false);")
    assert any("odpirajo v prazno" in n for n in izid.napake), izid.napake


def test_tloris_objekta():
    t = model("").tloris
    assert abs(t["x"]) < 1 and 5 < min(t["lx"], t["lz"]) < 9 and abs(t["rot"]) <= 180


def test_avto_brez_dovoza():
    assert any("Narisani avto nima dovoza" in n for n in model("function avto(x){return x;}").napake)
