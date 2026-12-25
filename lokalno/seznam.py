"""Seznam opravil in gradenj za namizno aplikacijo »novogradnja« (ukaz »seznam«); ničesar ne spremeni.

Izpiše eno vrstico »SEZNAM {json}«: aktivna opravila, zgodovina in pregled za administratorja (admin.py).
Izhodne kode kot delavec.py: 0 v redu, 1 napaka, 2 potreben ključ.
"""

from __future__ import annotations

import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlencode

sys.path.insert(0, str(Path(__file__).resolve().parent))

import httpx  # noqa: E402

import admin  # noqa: E402
import seja as sj  # noqa: E402
import vrsta as vr  # noqa: E402

IME = {"opn": "Pogoji OPN", "zgradi": "3D model", "sadovnjak": "Gozdni vrt"}
OGLED = "https://novogradnja.fotra.net/ogled.html?"
NAJVEC = 60  # zapisov zgodovine
TIHO = timedelta(minutes=10)  # po tem času sme opravilo prevzeti nov zagon (prevzemi_lokalno)


def _kratko(b, n: int = 160) -> str:
    b = " ".join(str(b or "").split())
    return b if len(b) <= n else b[:n].rstrip() + "…"


def opis(vhod: dict) -> str:
    """Objekt, mere in zadnja želja oziroma zahtevani popravki."""
    deli = [v for k in ("zgradi", "sadovnjak", "opn") if (v := vhod.get(k))]
    del_ = next((v for v in deli if v.get("objekt")), {})
    b, vrsta = del_.get("objekt") or {}, vr.prikazana(del_)
    d = [vrsta] if vrsta else []
    if b.get("dolzina") and b.get("sirina"):
        d.append(f"{b['dolzina']} × {b['sirina']} m".replace(".", ","))
    if b.get("etaze"):
        d.append(str(b["etaze"]))
    popravki = [p for v in deli for p in (v.get("popravek") or {}).get("popravki") or []]
    zelje = next((v["zelje"] for v in deli if v.get("zelje")), [])
    if popravki:
        d.append("popravek: " + _kratko("; ".join(popravki)))
    elif zelje:
        d.append(f"»{_kratko(zelje[-1])}«")
    return " · ".join(d)


def povezava(datoteke: dict[str, list[str]]) -> str:
    """Ista povezava kot v e-mailu ob koncu (supabase/functions/obvesti-konec)."""
    def dat(vrsta, ime):
        return next((d for d in datoteke.get(vrsta) or [] if d.endswith("/" + ime)), None)
    model, vrt = dat("zgradi", "model.html"), dat("sadovnjak", "plan.json")
    pot = model or dat("sadovnjak", "sadovnjak.html")
    if not pot:
        return ""
    return OGLED + urlencode({"pot": pot} | ({"vrt": vrt} if model and vrt else {}))


def _parcela(vhod: dict) -> dict:
    v = next(iter(vhod.values()), None) or {}
    return {"st": str(v.get("st") or ""), "ko": str(v.get("ko") or "")}


def aktivno(o: dict, obdelave: dict[str, dict], zdaj: datetime) -> dict:
    vhod, rez, napredek = o["vhod"], o["rezultati"] or {}, o["napredek"] or ""
    caka = o["stanje"] == "cakajoce"
    faze, zetoni = [], 0
    for k in (k for k in IME if k in vhod):
        b = obdelave.get((rez.get(k) or {}).get("id"))
        # prenesena prejšnja različica v tem opravilu ni porabila nič
        nova = b and o["zacetek"] and b["zacetek"] and datetime.fromisoformat(b["zacetek"]) >= datetime.fromisoformat(o["zacetek"])
        z = ((b["stroski"] or {}).get("zetoni") or 0) if nova else 0
        zetoni += z
        m = re.search(re.escape(IME[k]) + r": ([^·]+)", napredek)
        stanje = "končano" if k in rez else m[1].strip() if m else "čaka"
        faze.append({"ime": IME[k], "stanje": stanje, "zetoni": z})
    osvezeno = o["osvezeno"] and datetime.fromisoformat(o["osvezeno"])
    return _parcela(vhod) | {
        "id": o["id"], "opis": opis(vhod), "projekt": (o["projekti"] or {}).get("naziv") or "",
        "stanje": "caka" if caka else "prekinjeno" if osvezeno and zdaj - osvezeno > TIHO else "dela",
        "poslano": o["ustvarjeno"], "zacetek": o["zacetek"], "faze": faze, "zetoni": zetoni}


def koncano(o: dict) -> dict:
    p = o["poraba"] or {}
    return _parcela(o["vhod"]) | {
        "id": o["id"], "opis": opis(o["vhod"]), "projekt": (o["projekti"] or {}).get("naziv") or "",
        "deli": [IME[k] for k in IME if k in o["vhod"]], "stanje": o["stanje"], "napaka": _kratko(o["napaka"], 300),
        "zacetek": o["zacetek"] or o["ustvarjeno"], "konec": o["konec"], "zetoni": p.get("skupaj"),
        "usd": p.get("po_ceniku_usd"), "omejitev": p.get("omejitev"), "lokalno": True, "email": bool(o["obvesceno"]),
        "povezava": povezava({k: v.get("datoteke") for k, v in (o["rezultati"] or {}).items()})}


def s_streznika(b: dict) -> dict:
    """Starejša gradnja prek strežnika in Claude API (delavec ni »lokalno«)."""
    vhod, s = {b["vrsta"]: b["vhod"]}, b["stroski"] or {}
    return _parcela(vhod) | {
        "id": b["id"], "opis": opis(vhod), "projekt": (b["projekti"] or {}).get("naziv") or "", "deli": [IME[b["vrsta"]]],
        "stanje": b["stanje"], "napaka": _kratko(b["napaka"], 300), "zacetek": b["zacetek"] or b["ustvarjeno"],
        "konec": b["konec"], "zetoni": None, "usd": s.get("skupaj_usd"), "lokalno": False, "email": False,
        "povezava": povezava({b["vrsta"]: b["datoteke"]})}


def seznam(seja) -> dict:
    zdaj = datetime.now(timezone.utc)
    polja = "id,stanje,vhod,napredek,rezultati,poraba,napaka,ustvarjeno,zacetek,osvezeno,konec,obvesceno,projekti(naziv)"
    odprta = seja.beri(f"lokalna_opravila?select={polja}&stanje=in.(cakajoce,v_teku)&order=ustvarjeno&limit=50")
    zaprta = seja.beri(f"lokalna_opravila?select={polja}&stanje=in.(koncano,napaka)&order=konec.desc&limit={NAJVEC}")
    stara = seja.beri("obdelave?select=id,vrsta,stanje,vhod,napaka,datoteke,ustvarjeno,zacetek,konec,stroski:rezultat->stroski,"
                       "projekti(naziv)&vrsta=in.(zgradi,sadovnjak)&stanje=in.(koncano,napaka)"
                       f"&or=(delavec.is.null,delavec.neq.lokalno)&order=konec.desc&limit={NAJVEC}")
    ids = [r["id"] for o in odprta for r in (o["rezultati"] or {}).values()]
    obdelave = {b["id"]: b for b in seja.beri(
        f"obdelave?select=id,zacetek,stroski:rezultat->stroski&id=in.({','.join(ids)})")} if ids else {}
    zgodovina = [koncano(o) for o in zaprta] + [s_streznika(b) for b in stara]
    zgodovina.sort(key=lambda z: datetime.fromisoformat(z["konec"] or z["zacetek"]), reverse=True)
    return {"cas": zdaj.isoformat(), "aktivni": [aktivno(o, obdelave, zdaj) for o in odprta], "zgodovina": zgodovina[:NAJVEC]}


def za_administratorja(seja) -> dict:
    """Napaka tega dela ne sme skriti seznama projektov."""
    try:
        return admin.pregled(seja, datetime.now(timezone.utc))
    except sj.NiKljuca:
        raise
    except (sj.NapakaSupabase, httpx.HTTPError) as e:
        return {"napaka": str(e) or type(e).__name__}
    except (KeyError, TypeError, ValueError) as e:
        return {"napaka": f"nepričakovani podatki ({type(e).__name__})"}


def main() -> int:
    try:
        seja = sj.Seja()
        # ascii: izpis bere aplikacija po kosih, zato znak ne sme biti razdeljen
        print("SEZNAM " + json.dumps(seznam(seja) | {"admin": za_administratorja(seja)}), flush=True)
    except sj.NiKljuca:
        print("POTREBEN KLJUČ: zaženite »kljuc«.")
        return 2
    except (sj.NapakaSupabase, httpx.HTTPError) as e:
        print(f"NAPAKA: {e or type(e).__name__}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
