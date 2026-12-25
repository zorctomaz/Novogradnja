"""Podatki za zavihek »Administrator« v namizni aplikaciji »novogradnja«; samo bere, ničesar ne spremeni.

Bere s skrivnim ključem na uporabnikovem računalniku, zato v bazi ali na javni strani ni nobenega novega dostopa.
Vsebuje e-naslove strank: gre samo v zasebno aplikacijo, ne v dnevnike.
"""

from __future__ import annotations

from collections import Counter
from datetime import datetime, timedelta

AKTIVEN = timedelta(days=30)
TIHO = timedelta(minutes=10)  # kot v prevzemi_lokalno
NAJVEC_PLACIL = 200
STRAN = 1000  # največ vrstic na odgovor (PostgREST)
STANJA = {"cakajoce": "caka", "v_teku": "dela", "koncano": "uspelo", "napaka": "napaka"}


def _cas(t):
    return datetime.fromisoformat(t) if t else None


def _zadnji(*casi):
    return max((t for t in casi if t), key=_cas, default=None)


def _vse(seja, pot: str) -> list[dict]:
    """Vse vrstice tabele; PostgREST jih na en zahtevek vrne največ STRAN."""
    v: list[dict] = []
    while True:
        d = seja.beri(f"{pot}&order=id&limit={STRAN}&offset={len(v)}")
        v += d
        if len(d) < STRAN:
            return v


def _nacin(n: dict) -> str:
    """Pravo plačilo ločeno od preizkusov: simulacija in Stripe v preizkusnem načinu nista denar."""
    if n["nacin"] == "stripe":
        return "preizkus" if (n["stripe_seja"] or "").startswith("cs_test_") else "stripe"
    return "simulacija"


def placilo(n: dict) -> dict:
    k = n["aktivacijske_kode"] or {}
    k = (k[0] if k else {}) if isinstance(k, list) else k
    return {"email": n["email"], "izdelek": (n["izdelki"] or {}).get("naziv") or n["izdelek"], "centi": n["znesek_centi"],
            "valuta": n["valuta"], "stanje": n["stanje"], "nacin": _nacin(n), "cas": n["placano"] or n["ustvarjeno"],
            "koda": "" if not k else "porabljena" if k["porabljeno"] else "ni poslana" if k["napaka_posiljanja"] or not k["poslano"]
                    else "poslana"}


def _stevci() -> dict:
    return dict.fromkeys(("skupaj", "uspelo", "napaka", "dela", "caka", "zetoni"), 0) | {"usd_api": 0.0, "usd_cenik": 0.0}


def _pristej(s: dict, o: dict) -> None:
    s["skupaj"] += 1
    s[STANJA[o["stanje"]]] += 1
    s["zetoni"] += o["zetoni"]
    s["usd_api"] += o["usd_api"]
    s["usd_cenik"] += o["usd_cenik"]


def _obdelave(seja) -> list[dict]:
    """Lokalna opravila (eno opravilo = ena obdelava) in gradnje prek strežnika (vsak del je svoja obdelava)."""
    lokalne = _vse(seja, "lokalna_opravila?select=id,lastnik,stanje,poraba,ustvarjeno,osvezeno,konec&stanje=neq.preklicano")
    strezniske = _vse(seja, "obdelave?select=id,lastnik,stanje,ustvarjeno,konec,usd:rezultat->stroski->skupaj_usd"
                            "&or=(delavec.is.null,delavec.neq.lokalno)")
    return [o | {"zetoni": (o["poraba"] or {}).get("skupaj") or 0, "usd_api": 0,
                 "usd_cenik": (o["poraba"] or {}).get("po_ceniku_usd") or 0} for o in lokalne] + [
            o | {"poraba": None, "osvezeno": None, "zetoni": 0, "usd_api": o["usd"] or 0, "usd_cenik": 0} for o in strezniske]


def pregled(seja, zdaj: datetime) -> dict:
    racuni = seja.uporabniki()
    projekti = _vse(seja, "projekti?select=id,lastnik,ustvarjeno,spremenjeno")
    narocila = _vse(seja, "narocila?select=id,email,izdelek,znesek_centi,valuta,stanje,nacin,stripe_seja,ustvarjeno,placano,"
                          "izdelki(naziv),aktivacijske_kode(poslano,napaka_posiljanja,porabljeno)")
    smejo = {d["email"] for d in seja.beri("dovoljeni_generatorji?select=email")}
    obdelave = _obdelave(seja)
    danes = seja.rpc("dnevna_poraba")[0]  # isto štetje, kot ga za omejitev uporablja poslji_lokalno

    skupno, po_lastniku = _stevci(), {u["id"]: _stevci() for u in racuni}
    zadnja: dict[str, str] = {}
    for o in obdelave:
        _pristej(skupno, o)
        _pristej(po_lastniku.setdefault(o["lastnik"], _stevci()), o)
        zadnja[o["lastnik"]] = _zadnji(zadnja.get(o["lastnik"]), o["ustvarjeno"])
    st_projektov = Counter(p["lastnik"] for p in projekti)
    for p in projekti:
        zadnja[p["lastnik"]] = _zadnji(zadnja.get(p["lastnik"]), p["spremenjeno"])

    uporabniki = []
    for u in racuni:
        email = (u.get("email") or "").lower()
        # seja na strani traja dlje kot ena prijava, zato štejejo tudi spremembe projekta in poslane obdelave
        t = _zadnji(u.get("last_sign_in_at"), zadnja.get(u["id"]))
        uporabniki.append({
            "email": email, "ponudnik": (u.get("app_metadata") or {}).get("provider") or "", "od": u["created_at"],
            "prijava": u.get("last_sign_in_at"), "zadnja": t, "aktiven": bool(t) and zdaj - _cas(t) <= AKTIVEN,
            "projekti": st_projektov[u["id"]], "generira": "*" in smejo or email in smejo, "obdelave": po_lastniku[u["id"]]})
    uporabniki.sort(key=lambda u: _cas(u["zadnja"] or u["od"]), reverse=True)

    placila = sorted((placilo(n) for n in narocila), key=lambda p: _cas(p["cas"]), reverse=True)
    prihodek = Counter()
    for p in placila:
        if p["stanje"] == "placano":
            prihodek[p["nacin"]] += p["centi"]

    v_teku = [o for o in obdelave if o["stanje"] == "v_teku"]
    cakajoce = [o["ustvarjeno"] for o in obdelave if o["stanje"] == "cakajoce"]
    merjene = [o for o in obdelave if o["konec"] and (o["poraba"] or {}).get("omejitev")]
    zadnja_merjena = max(merjene, key=lambda o: _cas(o["konec"]), default=None)
    omejitev = zadnja_merjena and zadnja_merjena["poraba"]["omejitev"]
    return {
        "dni": AKTIVEN.days, "aktivnih": sum(u["aktiven"] for u in uporabniki), "uporabniki": uporabniki,
        "placila": placila[:NAJVEC_PLACIL], "placil": len(placila), "prihodek": dict(prihodek),
        "kode_neposlane": sum(p["koda"] == "ni poslana" for p in placila),
        "projektov": len(projekti), "obdelave": skupno, "danes": danes,
        "napak_7_dni": sum(o["stanje"] == "napaka" and zdaj - _cas(o["konec"] or o["ustvarjeno"]) <= timedelta(days=7)
                           for o in obdelave),
        "vrsta": {"caka": len(cakajoce), "dela": len(v_teku), "najstarejse": min(cakajoce, key=_cas, default=None),
                  "prekinjeno": sum(bool(o["osvezeno"]) and zdaj - _cas(o["osvezeno"]) > TIHO for o in v_teku)},
        "zadnja_obdelava": _zadnji(*(o["konec"] for o in obdelave)),
        "omejitev": omejitev and {"cas": zadnja_merjena["konec"]} | {
            k: omejitev[k]["po"] for k in ("okno", "teden") if omejitev.get(k)}}
