"""Strežnik za obdelavo parcel: sprejme opravilo prijavljenega lastnika projekta,
ga izvede v ozadju in rezultat zapiše v njegov projekt (Supabase).

  GET  /zdravje              stanje strežnika (za Cloud Run in nadzor); ?viri=1 preizkusi PIS/GURS
  GET  /vrste                katere vrste opravil obstajajo
  POST /opravila             nova obdelava {projekt_id, vrsta, vhod} -> 202 {id, stanje}
  GET  /opravila/{id}        stanje in rezultat (samo lastnik)

Rezultat lahko stran bere tudi neposredno iz Supabase (tabela `obdelave`, RLS).
"""

from __future__ import annotations

import asyncio
import logging
import re
from contextlib import asynccontextmanager
from typing import Any

import httpx
from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, ValidationError

from .avtentikacija import NapakaPrijave, Preverjalnik, Uporabnik
from .baza import NapakaBaze, SupabaseBaza
from .izvajalec import Izvajalec
from .nastavitve import VERZIJA, Nastavitve
from .omrezje import preveri_vire
from .vrste import VRSTE

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
UUID = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$")


class NovoOpravilo(BaseModel):
    projekt_id: str = Field(pattern=UUID.pattern)
    vrsta: str = Field(max_length=40)
    vhod: dict[str, Any] = Field(default_factory=dict)


NI_DOVOLJENO = "Generiranje je trenutno omogočeno le testnemu računu."


def ustvari_aplikacijo(n: Nastavitve | None = None, http: httpx.AsyncClient | None = None) -> FastAPI:
    n = n or Nastavitve.iz_okolja()

    @asynccontextmanager
    async def zivljenje(app: FastAPI):
        odjemalec = http or httpx.AsyncClient(headers={"User-Agent": f"novogradnja-streznik/{VERZIJA}"})
        app.state.n = n
        app.state.baza = SupabaseBaza(n, odjemalec)
        app.state.preverjalnik = Preverjalnik(n, odjemalec)
        app.state.izvajalec = Izvajalec(n, app.state.baza)
        # ob zagonu poberi opravila, ki jih je morda pustila ustavljena instanca
        if not n.manjkajoce():
            app.state.izvajalec.zbudi()
        yield
        await app.state.izvajalec.pocakaj()
        if http is None:
            await odjemalec.aclose()

    app = FastAPI(title="Novogradnja – obdelava parcel", version=VERZIJA, lifespan=zivljenje,
                  docs_url=None, redoc_url=None)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=n.dovoljeni_izvori,
        allow_methods=["GET", "POST"],
        allow_headers=["Authorization", "Content-Type"],
        max_age=3600,
    )

    @app.exception_handler(HTTPException)
    async def _napaka_http(_: Request, e: HTTPException):
        telo = e.detail if isinstance(e.detail, dict) else {"napaka": str(e.detail)}
        return JSONResponse(telo, status_code=e.status_code, headers=e.headers)

    @app.exception_handler(NapakaBaze)
    async def _napaka_baze(_: Request, e: NapakaBaze):
        logging.getLogger("baza").error("%s", e)
        return JSONResponse({"napaka": "Baza trenutno ni dosegljiva. Poskusite znova."}, status_code=503)

    async def uporabnik(request: Request) -> Uporabnik:
        if n.manjkajoce():
            raise HTTPException(503, {"napaka": "Strežnik še ni nastavljen."})
        try:
            return await request.app.state.preverjalnik.preveri(request.headers.get("authorization"))
        except NapakaPrijave as e:
            raise HTTPException(401, {"napaka": str(e)})
        except httpx.HTTPError:
            raise HTTPException(503, {"napaka": "Preverjanje prijave trenutno ni mogoče."})

    @app.get("/zdravje")
    async def zdravje(request: Request, baza_preveri: int = 0, viri: int = 0):
        m = n.manjkajoce()
        odg = {"stanje": "ok" if not m else "ni_nastavljeno", "verzija": VERZIJA, "manjka": m}
        if viri:
            # ali strežnik doseže PIS in GURS (od tod, ne iz brskalnika)
            odg["viri"] = await asyncio.to_thread(preveri_vire)
        if baza_preveri and not m:
            # ali skrivni ključ deluje (objava ga preveri, da napačen ključ ne ostane neopažen)
            try:
                await request.app.state.baza.preveri_dostop()
                odg["baza"] = "ok"
            except (NapakaBaze, httpx.HTTPError) as e:
                return JSONResponse(odg | {"stanje": "baza_napaka", "baza": str(e)[:200]}, status_code=503)
        return odg

    @app.get("/vrste")
    async def vrste():
        return {k: {"funkcija": v.funkcija, "vhod": v.vhod.model_json_schema()} for k, v in VRSTE.items()}

    @app.post("/opravila", status_code=202)
    async def novo_opravilo(z: NovoOpravilo, request: Request, u: Uporabnik = Depends(uporabnik)):
        baza: SupabaseBaza = request.app.state.baza
        v = VRSTE.get(z.vrsta)
        if v is None:
            raise HTTPException(400, {"napaka": f"Neznana vrsta opravila: {z.vrsta}"})
        try:
            vhod = v.vhod.model_validate(z.vhod).model_dump(mode="json")
        except ValidationError as e:
            raise HTTPException(422, {"napaka": "Neveljavni podatki.", "podrobnosti": e.errors(include_url=False)})
        if len(str(vhod)) > 20_000:
            raise HTTPException(413, {"napaka": "Preveč podatkov."})

        if not await baza.sme_generirati(u.zeton):
            raise HTTPException(403, {"napaka": NI_DOVOLJENO, "koda": "ni_dovoljeno"})

        p = await baza.projekt_uporabnika(z.projekt_id, u.zeton)
        if p is None or p.get("lastnik") != u.id:
            raise HTTPException(404, {"napaka": "Projekt ne obstaja."})
        if v.funkcija and v.funkcija not in (p.get("funkcije") or []):
            raise HTTPException(403, {"napaka": "Ta funkcija ni vključena v naročilo."})

        if v.dovoljenje:
            dovoljeno = int(p.get(v.dovoljenje, 1) or 0)
            if await baza.porabljene(z.projekt_id, z.vrsta) >= dovoljeno:
                raise HTTPException(403, {"napaka": "Izgradnja za ta projekt je že porabljena. Za novo nam pišite "
                                                    "na novogradnja@fotra.net in jo bomo odobrili.",
                                          "koda": "porabljeno"})
        aktivne, na_uro, na_dan = await baza.stevilo_obdelav(z.projekt_id)
        if aktivne >= n.najvec_aktivnih or na_uro >= n.najvec_na_uro:
            raise HTTPException(429, {"napaka": "Preveč obdelav hkrati. Počakajte, da se prejšnje končajo."})
        if v.najvec_na_dan is not None and na_dan.get(z.vrsta, 0) >= v.najvec_na_dan:
            raise HTTPException(429, {"napaka": f"Danes ste to obdelavo zagnali že {v.najvec_na_dan}-krat. "
                                                "Poskusite znova jutri."})

        o = await baza.ustvari_obdelavo(z.projekt_id, u.id, z.vrsta, vhod)
        request.app.state.izvajalec.zbudi()
        return {"id": o["id"], "stanje": o["stanje"]}

    @app.get("/opravila/{oid}")
    async def opravilo(oid: str, request: Request, u: Uporabnik = Depends(uporabnik)):
        if not UUID.match(oid):
            raise HTTPException(404, {"napaka": "Obdelava ne obstaja."})
        o = await request.app.state.baza.obdelava_uporabnika(oid, u.zeton)
        if o is None:
            raise HTTPException(404, {"napaka": "Obdelava ne obstaja."})
        return {k: o.get(k) for k in ("id", "projekt_id", "vrsta", "stanje", "rezultat", "datoteke", "napaka",
                                      "ustvarjeno", "zacetek", "konec")}

    return app


app = ustvari_aplikacijo()
